import { type Tabela, type TipoColuna, type Valor, formatar } from './banco';
import { type Comando, type Corpo, type Expr, AGORA_PADRAO, Motor, analisar, chaveValor } from './motor';

/**
 * Simulação de duas sessões no mesmo banco, para a cena "sql-transacao". O motor das cenas executa os comandos de
 * verdade; aqui fica o que o motor (de uma sessão só) não faz: o isolamento entre sessões e os locks.
 *
 * Modelo (o do SQL Server em READ COMMITTED, simplificado para a aula):
 * - o banco guarda só o que foi CONFIRMADO; cada sessão com transação aberta tem um "rascunho" das linhas que
 *   alterou (por chave primária). Ela enxerga confirmado + o próprio rascunho; a outra, só o confirmado;
 * - toda linha do rascunho tem lock X (exclusivo) até o COMMIT (rascunho vai para o banco) ou o ROLLBACK
 *   (rascunho é jogado fora). Sem BEGIN TRAN, cada comando confirma sozinho (autocommit);
 * - quem precisa de uma linha trancada pela outra sessão ESPERA (o comando fica parado, e o resto do script
 *   também). Quando a outra termina, o comando roda de novo, já com os valores confirmados;
 * - linhas que um comando "toca": com WHERE pela chave primária (Id = 6, Id IN (1, 2)), só essas (busca no
 *   índice); com outro WHERE, a tabela inteira (sem índice, o banco lê e esbarra em todas);
 * - WITH (NOLOCK) ou READ UNCOMMITTED: a leitura não espera e vê o rascunho da outra sessão (leitura suja);
 *   com READ COMMITTED SNAPSHOT (opção rcsi), a leitura não espera e vê o último valor confirmado;
 * - erro de restrição cancela só aquele comando; erro de sintaxe ou de nome para o resto do script;
 * - impasse (A espera B e B espera A): o banco escolhe uma vítima, desfaz a transação dela (erro 1205) e a outra
 *   segue;
 * - IDENTITY não volta: número gasto por INSERT desfeito não é reaproveitado.
 * Função pura: testável sem navegador.
 */

export type IdSessao = 'A' | 'B';
export const SESSOES: readonly IdSessao[] = ['A', 'B'];
export const outra = (s: IdSessao): IdSessao => (s === 'A' ? 'B' : 'A');

export interface PassoTransacao {
  readonly sessao: IdSessao;
  readonly sql: string;
  readonly nota?: string;
  readonly hora?: string;
}

export interface OpcoesTransacao {
  readonly nomes?: Partial<Record<IdSessao, string>>;
  /** READ COMMITTED SNAPSHOT ligado no banco: leitura não espera e não lê sujeira. */
  readonly rcsi?: boolean;
  /** Quem perde num impasse (padrão: quem fechou o ciclo). */
  readonly vitima?: IdSessao;
  readonly agora?: string;
  /** Próximo número do IDENTITY por tabela, quando algum já foi gasto antes da cena (ex.: { Pedidos: 110 }). */
  readonly identidade?: Readonly<Record<string, number>>;
}

export type EstadoComando = 'ok' | 'erro' | 'cancelado' | 'esperando' | 'vitima' | 'ignorado';

export interface ComandoSessao {
  readonly texto: string;
  readonly estado: EstadoComando;
  readonly mensagem?: string;
  /** Passo em que o comando foi enviado. */
  readonly passo: number;
  /** Passo em que terminou (diferente de `passo` quando esperou). */
  readonly terminou?: number;
}

export interface VistaResultado {
  readonly colunas: readonly string[];
  readonly numericas: readonly boolean[];
  readonly linhas: readonly (readonly string[])[];
  /** Leu valor não confirmado da outra sessão (NOLOCK). */
  readonly suja?: boolean;
  /** Passo em que a sessão recebeu este resultado. */
  readonly passo: number;
}

export interface Recurso {
  readonly tabela: string;
  readonly chave: string;
  /** "Produtos, Id 6". */
  readonly rotulo: string;
}

export interface EstadoSessao {
  readonly emTransacao: boolean;
  readonly esperando: Recurso | null;
  readonly historico: readonly ComandoSessao[];
  readonly resultado?: VistaResultado;
}

/** Rascunho de uma sessão: tabela (minúsculas) → chave → linha nova (null = apagada). */
export type Rascunho = ReadonlyMap<string, ReadonlyMap<string, readonly Valor[] | null>>;

export interface Instante {
  /** -1 = antes do primeiro passo. */
  readonly passo: number;
  readonly sessao?: IdSessao;
  readonly sql?: string;
  readonly hora?: string;
  readonly narracao: string;
  /** O que o banco fez neste passo, em frases (a narração usa a nota do conteúdo, se houver). */
  readonly registro: string;
  readonly confirmado: readonly Tabela[];
  readonly rascunhos: Readonly<Record<IdSessao, Rascunho>>;
  readonly sessoes: Readonly<Record<IdSessao, EstadoSessao>>;
  /** "tabela|chave" que passaram a valer neste passo (COMMIT ou autocommit). */
  readonly confirmadas: ReadonlySet<string>;
  /** "tabela|chave" desfeitas neste passo (ROLLBACK ou vítima). */
  readonly desfeitas: ReadonlySet<string>;
  readonly impasse?: boolean;
  /** Instante extra, antes da resolução do impasse: as duas sessões esperando uma pela outra. */
  readonly deteccao?: boolean;
}

// ---------------------------------------------------------------------------------------------------------------

type RascunhoVivo = Map<string, Map<string, Valor[] | null>>;

interface Sessao {
  emTransacao: boolean;
  rascunho: RascunhoVivo;
  esperando: Recurso | null;
  /** Comandos que ainda vão rodar (o primeiro pode ser o que está esperando). */
  fila: { texto: string; entrada: number }[];
  historico: { texto: string; estado: EstadoComando; mensagem?: string; passo: number; terminou?: number }[];
  resultado?: VistaResultado;
  lerSujo: boolean;
}

const k = (tabela: string, chave: string) => `${tabela.toLowerCase()}|${chave}`;

function pkIndice(t: Tabela): number {
  return t.pk ? t.colunas.findIndex((c) => c.nome.toLowerCase() === t.pk!.toLowerCase()) : -1;
}

function chaveLinha(t: Tabela, l: readonly Valor[], i: number): string {
  const pi = pkIndice(t);
  return pi >= 0 ? chaveValor(l[pi]) : `#${i}`;
}

/** Valor exibível de uma chave ("n6" → "6"). */
export function rotuloChave(chave: string): string {
  return chave.startsWith('n') ? chave.slice(1) : chave.startsWith('s') ? chave.slice(1) : chave;
}

/** O banco confirmado com um rascunho aplicado por cima. */
export function aplicar(base: readonly Tabela[], r: Rascunho): Tabela[] {
  if (!r.size) return base as Tabela[];
  return base.map((t) => {
    const d = r.get(t.nome.toLowerCase());
    if (!d || !d.size) return t;
    const vistas = new Set<string>();
    const linhas: Valor[][] = [];
    t.linhas.forEach((l, i) => {
      const ch = chaveLinha(t, l, i);
      vistas.add(ch);
      if (!d.has(ch)) linhas.push([...l]);
      else if (d.get(ch)) linhas.push([...d.get(ch)!]);
    });
    for (const [ch, l] of d) if (!vistas.has(ch) && l) linhas.push([...l]);
    return { ...t, linhas };
  });
}

function mesmaLinha(a: readonly Valor[], b: readonly Valor[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/** O que mudou de `antes` para o estado do motor, linha a linha (por chave). */
function diferenca(antes: readonly Tabela[], m: Motor): RascunhoVivo {
  const out: RascunhoVivo = new Map();
  for (const t of antes) {
    const depois = m.tabela(t.nome);
    if (!depois) continue;
    const a = new Map(t.linhas.map((l, i) => [chaveLinha(t, l, i), l] as const));
    const d = new Map(depois.linhas.map((l, i) => [chaveLinha(t, l, i), l] as const));
    const mud = new Map<string, Valor[] | null>();
    for (const [ch, l] of d) if (!a.has(ch) || !mesmaLinha(a.get(ch)!, l)) mud.set(ch, [...l]);
    for (const ch of a.keys()) if (!d.has(ch)) mud.set(ch, null);
    if (mud.size) out.set(t.nome.toLowerCase(), mud);
  }
  return out;
}

function mesclar(alvo: RascunhoVivo, r: RascunhoVivo): void {
  for (const [t, d] of r) {
    const x = alvo.get(t) ?? new Map<string, Valor[] | null>();
    for (const [ch, l] of d) x.set(ch, l);
    alvo.set(t, x);
  }
}

function copiaRascunho(r: RascunhoVivo): Rascunho {
  return new Map([...r].map(([t, d]) => [t, new Map(d)] as const));
}

/** Nomes das tabelas lidas por uma consulta (FROM e JOIN; subconsultas ficam de fora). */
function tabelasDoCorpo(c: Corpo): { nome: string; where?: Expr; unica: boolean }[] {
  if (c.k === 'conj') return [...tabelasDoCorpo(c.a), ...tabelasDoCorpo(c.b)];
  const fs = [c.from, ...c.joins.map((j) => j.fonte)].filter((f): f is { k: 'tabela'; nome: string; alias?: string } => !!f && f.k === 'tabela');
  return fs.map((f) => ({ nome: f.nome, where: c.where, unica: fs.length === 1 }));
}

/** Chaves que um WHERE alcança pela chave primária (Id = 6, Id IN (1, 2)), ou null se não for busca pela chave. */
function busca(t: Tabela, where: Expr | undefined): string[] | null {
  if (!where || !t.pk) return null;
  const pk = t.pk.toLowerCase();
  const lit = (e: Expr): Valor | undefined => (e.k === 'lit' ? e.v : e.k === 'neg' && e.e.k === 'lit' && typeof e.e.v === 'number' ? -e.e.v : undefined);
  const ehPk = (e: Expr) => e.k === 'col' && e.nome.toLowerCase() === pk;
  if (where.k === 'bin' && where.op === '=') {
    const [col, v] = ehPk(where.a) ? [where.a, lit(where.b)] : ehPk(where.b) ? [where.b, lit(where.a)] : [null, undefined];
    if (col && v !== undefined) return [chaveValor(v)];
  }
  if (where.k === 'in' && !where.neg && ehPk(where.e) && where.lista) {
    const vs = where.lista.map(lit);
    if (vs.every((v) => v !== undefined)) return vs.map((v) => chaveValor(v as Valor));
  }
  return null;
}

/** Linhas que o comando vai tocar (ler ou alterar), por tabela. */
function alcance(c: Comando, vista: readonly Tabela[]): { tabela: Tabela; chaves: string[] }[] {
  const acha = (n: string) => vista.find((t) => t.nome.toLowerCase() === n.toLowerCase());
  const todas = (t: Tabela) => t.linhas.map((l, i) => chaveLinha(t, l, i));
  const itens: { nome: string; where?: Expr; unica: boolean }[] =
    c.k === 'select'
      ? tabelasDoCorpo(c.q.corpo)
      : c.k === 'update' || c.k === 'delete'
        ? [{ nome: c.alvo, where: c.where, unica: !c.from && !c.joins.length }]
        : [];
  const out: { tabela: Tabela; chaves: string[] }[] = [];
  for (const it of itens) {
    const t = acha(it.nome);
    if (!t) continue;
    out.push({ tabela: t, chaves: (it.unica ? busca(t, it.where) : null) ?? todas(t) });
  }
  return out;
}

function vistaResultado(colunas: readonly { nome: string; tipo: TipoColuna; casas?: number }[], linhas: readonly (readonly Valor[])[], passo: number, suja: boolean): VistaResultado {
  return {
    colunas: colunas.map((c) => c.nome),
    numericas: colunas.map((c) => c.tipo === 'int' || c.tipo === 'dec'),
    linhas: linhas.map((l) => l.map((v, i) => formatar(v, colunas[i]?.tipo, colunas[i]?.casas))),
    suja: suja || undefined,
    passo,
  };
}

const ISOLAMENTO = /^\s*SET\s+TRANSACTION\s+ISOLATION\s+LEVEL\s+(READ\s+UNCOMMITTED|READ\s+COMMITTED|REPEATABLE\s+READ|SNAPSHOT|SERIALIZABLE)\s*;?\s*$/i;
const NOLOCK = /WITH\s*\(\s*(NOLOCK|READUNCOMMITTED)\s*\)/i;

/** Primeira palavra útil do comando, para rótulos (BEGIN TRAN, UPDATE, SELECT...). */
export function rotuloComando(sql: string): string {
  const cmds = sql
    .replace(/--[^\n]*/g, '')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
  const um = (s: string) => {
    const p = s.split(/\s+/).map((x) => x.toUpperCase());
    if (p[0] === 'BEGIN' && /^TRAN/.test(p[1] ?? '')) return 'BEGIN TRAN';
    if (p[0] === 'SET' && p[1] === 'TRANSACTION') return 'ISOLAMENTO';
    return p[0] ?? '';
  };
  if (!cmds.length) return '';
  return cmds.length === 1 ? um(cmds[0]) : `${um(cmds[0])} +${cmds.length - 1}`;
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function simularTransacoes(tabelas: readonly Tabela[], passos: readonly PassoTransacao[], op: OpcoesTransacao = {}): Instante[] {
  const nome = (s: IdSessao) => op.nomes?.[s] || (s === 'A' ? 'Sessão A' : 'Sessão B');
  // Na fala, a sessão vai com artigo sem depender do gênero do nome: "a sessão de Tiago", "a Sessão A".
  const quem = (s: IdSessao) => (/^sess[aã]o\b/i.test(nome(s)) ? `a ${nome(s)}` : `a sessão de ${nome(s)}`);
  const Quem = (s: IdSessao) => quem(s).charAt(0).toUpperCase() + quem(s).slice(1);
  const daSessao = (s: IdSessao) => `d${quem(s)}`;
  /** Na segunda frase seguida da mesma sessão, "Ela" no lugar do nome. */
  const QuemOuEla = (s: IdSessao) => (frases.at(-1)?.startsWith(Quem(s)) ? 'Ela' : Quem(s));
  /** "a linha com Id 6 da tabela Produtos", a partir do rótulo "Produtos, Id 6". */
  const linhaFalada = (r: Recurso) => {
    const resto = r.rotulo.slice(r.tabela.length + 2);
    return `${resto.startsWith('linha ') ? `a linha ${resto.slice(6)}` : `a linha com ${resto}`} da tabela ${r.tabela}`;
  };
  /**
   * Termos já explicados na fala desta cena: a explicação vem só na primeira vez que o termo aparece. Passo com nota
   * do conteúdo não fala as frases (elas só vão para a faixa "No banco:"), então não conta como explicado.
   */
  const explicados = new Set<string>();
  const primeira = (termo: string): boolean => {
    if (explicados.has(termo)) return false;
    if (!passoObj?.nota?.trim()) explicados.add(termo);
    return true;
  };
  const agora = op.agora ?? AGORA_PADRAO;
  let confirmado: Tabela[] = tabelas.map((t) => ({ ...t, linhas: t.linhas.map((l) => [...l]) }));
  const ses: Record<IdSessao, Sessao> = {
    A: { emTransacao: false, rascunho: new Map(), esperando: null, fila: [], historico: [], lerSujo: false },
    B: { emTransacao: false, rascunho: new Map(), esperando: null, fila: [], historico: [], lerSujo: false },
  };
  // IDENTITY: próximo número de cada tabela, que nunca volta.
  const identidade = new Map<string, number>();
  for (const t of confirmado) {
    const pi = pkIndice(t);
    if (pi >= 0 && t.colunas[pi].tipo === 'int') identidade.set(t.nome.toLowerCase(), Math.max(0, ...t.linhas.map((l) => Number(l[pi]) || 0)) + 1);
  }
  for (const [n, v] of Object.entries(op.identidade ?? {})) if (identidade.has(n.toLowerCase()) && v > identidade.get(n.toLowerCase())!) identidade.set(n.toLowerCase(), v);

  const instantes: Instante[] = [];
  let frases: string[] = [];
  let confirmadas = new Set<string>();
  let desfeitas = new Set<string>();
  let impasse = false;
  let passoAtual = -1;
  let passoObj: PassoTransacao | undefined;

  const travada = (dono: IdSessao, tabela: string, chave: string) => !!ses[dono].rascunho.get(tabela.toLowerCase())?.has(chave);

  const fechar = (s: IdSessao, acao: 'COMMIT' | 'ROLLBACK') => {
    const x = ses[s];
    const chaves = [...x.rascunho].flatMap(([t, d]) => [...d.keys()].map((ch) => k(t, ch)));
    if (acao === 'COMMIT') {
      confirmado = aplicar(confirmado, x.rascunho);
      chaves.forEach((c) => confirmadas.add(c));
    } else chaves.forEach((c) => desfeitas.add(c));
    x.rascunho = new Map();
    x.emTransacao = false;
    return chaves.length;
  };

  const acordar = (s: IdSessao) => {
    const x = ses[s];
    if (!x.esperando || travada(outra(s), x.esperando.tabela, x.esperando.chave)) return;
    frases.push(`${Quem(s)} sai da espera, e o comando que estava parado roda agora, já com os valores confirmados.`);
    x.esperando = null;
    rodarFila(s);
  };

  /** Executa um comando. Devolve o recurso que bloqueou, 'abortar' (erro que para o script) ou null. */
  const executar = (s: IdSessao, texto: string, entrada: number): Recurso | 'abortar' | null => {
    const x = ses[s];
    const o = outra(s);
    const h = x.historico[entrada];
    const fim = (estado: EstadoComando, mensagem?: string) => {
      h.estado = estado;
      h.mensagem = mensagem;
      if (h.passo !== passoAtual) h.terminou = passoAtual;
    };
    if (ISOLAMENTO.test(texto)) {
      const nivel = ISOLAMENTO.exec(texto)![1].replace(/\s+/g, ' ').toUpperCase();
      x.lerSujo = nivel === 'READ UNCOMMITTED';
      fim('ok', `Nível de isolamento: ${nivel}.`);
      frases.push(
        x.lerSujo
          ? `${Quem(s)} passa para o nível READ UNCOMMITTED, um modo em que a leitura não espera ninguém. Fica mais rápido, mas ela pode enxergar mudanças que a outra sessão ainda não confirmou e que podem ser desfeitas.`
          : `${Quem(s)} muda o nível de isolamento para ${nivel}. O nível de isolamento é a regra que diz o quanto uma sessão enxerga do trabalho ainda não confirmado da outra, e quando ela precisa esperar.`,
      );
      return null;
    }
    let c: Comando;
    try {
      c = analisar(texto)[0];
    } catch (e) {
      fim('erro', e instanceof Error ? e.message : String(e));
      frases.push(`O comando ${daSessao(s)} tem um erro, como uma palavra ou um nome que o banco não reconhece, e não roda. O resto do script também para, para não seguir com metade do trabalho feito.`);
      return 'abortar';
    }
    if (!c) return null;
    if (c.k === 'tran') {
      if (c.acao === 'BEGIN') {
        if (x.emTransacao) {
          fim('ok', 'Transação aninhada: só o COMMIT mais externo confirma de verdade.');
          return null;
        }
        x.emTransacao = true;
        fim('ok', 'Transação aberta. As mudanças ainda podem ser desfeitas.');
        frases.push(
          primeira('transacao')
            ? `${Quem(s)} abre uma transação, que funciona como um rascunho: nada do que ela fizer daqui em diante é definitivo até a confirmação.`
            : `${Quem(s)} abre a sua transação, um rascunho só dela, que ainda pode ser desfeito.`,
        );
        return null;
      }
      if (!x.emTransacao) {
        fim('erro', `${c.acao} sem BEGIN TRAN: não há transação aberta.`);
        frases.push(`${Quem(s)} manda um ${c.acao}, mas não existe nenhuma transação aberta para ${c.acao === 'COMMIT' ? 'confirmar' : 'desfazer'}. Por isso o banco recusa o comando e avisa do erro.`);
        return null;
      }
      const n = fechar(s, c.acao);
      if (c.acao === 'COMMIT') {
        fim('ok', 'Transação confirmada: as mudanças agora são definitivas.');
        frases.push(
          n
            ? `${Quem(s)} confirma a transação com o COMMIT, que torna o rascunho definitivo. Agora ${plural(n, 'linha passa', 'linhas passam')} a valer para todos, e os cadeados são soltos, liberando as linhas para a outra sessão.`
            : `${Quem(s)} confirma a transação com o COMMIT, mas não havia nada alterado no rascunho. A transação só é encerrada, sem mudar nenhuma linha.`,
        );
      } else {
        fim('ok', 'Transação desfeita: tudo voltou a como estava antes do BEGIN.');
        frases.push(
          n
            ? `${Quem(s)} desfaz a transação com o ROLLBACK, que joga o rascunho fora. ${n === 1 ? 'A linha volta a ficar como estava' : `As ${n} linhas voltam a ficar como estavam`} antes do BEGIN TRAN, e os cadeados são soltos.`
            : `${Quem(s)} desfaz a transação com o ROLLBACK, mas não havia nada alterado no rascunho. A transação só é encerrada, e nenhuma linha muda.`,
        );
      }
      acordar(o);
      return null;
    }

    const sujo = c.k === 'select' && (x.lerSujo || NOLOCK.test(texto));
    const base = sujo ? aplicar(confirmado, ses[o].rascunho) : confirmado;
    const vista = aplicar(base, x.rascunho);
    const lerSemEsperar = c.k === 'select' && (sujo || op.rcsi);

    // Conflito antes de executar (SELECT, UPDATE, DELETE): alguma linha tocada está trancada pela outra?
    if (!lerSemEsperar) {
      for (const a of alcance(c, vista)) {
        const ch = a.chaves.find((ch) => travada(o, a.tabela.nome, ch));
        if (ch) return { tabela: a.tabela.nome, chave: ch, rotulo: `${a.tabela.nome}, ${a.tabela.pk ?? 'linha'} ${rotuloChave(ch)}` };
      }
    }

    const m = new Motor(vista, agora);
    const ex = m.executar(texto);
    const r = ex.resultados[0];
    if (!r) {
      fim('erro', ex.erro ?? 'Comando não executado.');
      frases.push(`O comando ${daSessao(s)} tem um erro, como uma palavra ou um nome que o banco não reconhece, e não roda. O resto do script também para, para não seguir com metade do trabalho feito.`);
      return 'abortar';
    }
    if (r.k === 'mensagem' && r.erro) {
      fim('cancelado', r.mensagem);
      frases.push(
        `O comando ${daSessao(s)} esbarra numa regra da tabela e é cancelado, só ele, para o banco não gravar um dado inválido. ${x.fila.length > 1 ? 'O script segue para o próximo comando' : 'O que veio antes continua valendo'}${x.emTransacao ? ', e a transação continua aberta' : ''}.`,
      );
      return null;
    }
    if (r.k === 'consulta') {
      const tocadas = alcance(c, vista);
      const leuRascunho = sujo && tocadas.some((a) => a.chaves.some((ch) => travada(o, a.tabela.nome, ch)));
      x.resultado = vistaResultado(r.colunas, r.linhas, passoAtual, leuRascunho);
      fim('ok', `(${plural(r.linhas.length, 'linha', 'linhas')})`);
      const lidas = r.linhas.length ? plural(r.linhas.length, 'linha', 'linhas') : 'nenhuma linha';
      const temRascunhoAlheio = ses[o].emTransacao && tocadas.some((a) => ses[o].rascunho.get(a.tabela.nome.toLowerCase())?.size);
      frases.push(
        leuRascunho
          ? `${Quem(s)} lê ${NOLOCK.test(texto) ? 'com o NOLOCK, uma opção que não espera nenhum cadeado' : 'sem esperar nenhum cadeado, por causa do READ UNCOMMITTED'}, e vê o valor que ${quem(o)} ainda não confirmou. Isso é uma leitura suja: se a outra desfizer, esse valor nunca terá existido de verdade.`
          : op.rcsi && temRascunhoAlheio
            ? `${Quem(s)} lê sem esperar, porque o banco guarda uma versão confirmada de cada linha. Ela recebe essa última versão, então o que ${quem(o)} ainda não confirmou não aparece, e ninguém fica parado.`
            : x.emTransacao && [...x.rascunho.values()].some((d) => d.size)
              ? `${QuemOuEla(s)} faz a leitura, recebe ${lidas} e já vê as próprias mudanças, mesmo sem ter confirmado, como quem relê o próprio rascunho.`
              : `${QuemOuEla(s)} faz a leitura e recebe ${lidas}, só com o que já foi confirmado e vale para todos.`,
      );
      return null;
    }
    if (r.k === 'efeito') {
      const d = diferenca(vista, m);
      // IDENTITY: INSERT sem a coluna da chave recebe o próximo número, que nunca volta.
      if (c.k === 'insert') {
        const t = vista.find((x) => x.nome.toLowerCase() === c.tabela.toLowerCase());
        const tn = c.tabela.toLowerCase();
        const pi = t ? pkIndice(t) : -1;
        const explicita = !c.colunas || c.colunas.some((col) => col.toLowerCase() === t?.pk?.toLowerCase());
        const mud = d.get(tn);
        if (t && mud && pi >= 0 && identidade.has(tn) && !explicita) {
          const novo = new Map<string, Valor[] | null>();
          for (const [ch, l] of mud) {
            if (l && !t.linhas.some((x, i) => chaveLinha(t, x, i) === ch)) {
              const id = identidade.get(tn)!;
              identidade.set(tn, id + 1);
              const linha = [...l];
              linha[pi] = id;
              novo.set(chaveValor(id), linha);
            } else novo.set(ch, l);
          }
          d.set(tn, novo);
        }
        for (const [ch, l] of d.get(tn) ?? []) {
          if (l && pi >= 0 && typeof l[pi] === 'number') identidade.set(tn, Math.max(identidade.get(tn) ?? 1, (l[pi] as number) + 1));
          if (t && travada(o, t.nome, ch)) return { tabela: t.nome, chave: ch, rotulo: `${t.nome}, ${t.pk ?? 'linha'} ${rotuloChave(ch)}` };
        }
      }
      const n = r.inseridas.length + r.alteradas.length + r.removidas.length;
      const verbo = r.comando === 'INSERT' ? 'insere' : r.comando === 'UPDATE' ? 'altera' : 'apaga';
      if (x.emTransacao) {
        mesclar(x.rascunho, d);
        frases.push(
          n
            ? primeira('cadeado')
              ? `${QuemOuEla(s)} ${verbo} ${plural(n, 'linha', 'linhas')} em ${r.tabela} e ${n === 1 ? 'tranca essa linha' : 'tranca essas linhas'} com um cadeado, o lock X. Até o fim da transação, a outra sessão não consegue mexer ${n === 1 ? 'nela' : 'nelas'}, e só quem trancou vê a mudança.`
              : `${QuemOuEla(s)} ${verbo} ${plural(n, 'linha', 'linhas')} em ${r.tabela} dentro da transação, e ${n === 1 ? 'a linha fica trancada' : 'as linhas ficam trancadas'} com um cadeado até a confirmação.`
            : `${QuemOuEla(s)} roda o ${r.comando}, mas nenhuma linha atende ao WHERE${primeira('where') ? ', o filtro que diz quais linhas mudar' : ''}. Então nada muda, e nenhuma linha fica trancada.`,
        );
      } else {
        confirmado = aplicar(confirmado, d);
        for (const [t, dd] of d) for (const ch of dd.keys()) confirmadas.add(k(t, ch));
        frases.push(
          n
            ? `${QuemOuEla(s)} ${verbo} ${plural(n, 'linha', 'linhas')} em ${r.tabela}. Como não há transação aberta, a mudança se confirma sozinha e já vale para todos na mesma hora, sem chance de desfazer.`
            : `${QuemOuEla(s)} roda o ${r.comando}, mas nenhuma linha atende ao WHERE${primeira('where') ? ', o filtro que diz quais linhas mudar' : ''}. Então nada muda na tabela.`,
        );
      }
      fim('ok', r.mensagem);
      return null;
    }
    fim('ok', r.mensagem);
    return null;
  };

  const rodarFila = (s: IdSessao) => {
    const x = ses[s];
    while (x.fila.length && !x.esperando) {
      const item = x.fila[0];
      const r = executar(s, item.texto, item.entrada);
      if (r === 'abortar') {
        for (const resto of x.fila.slice(1)) {
          const h = x.historico[resto.entrada];
          h.estado = 'ignorado';
          h.mensagem = 'Não executado: o erro anterior parou o script.';
        }
        x.fila = [];
        return;
      }
      if (r) {
        x.esperando = r;
        const h = x.historico[item.entrada];
        h.estado = 'esperando';
        h.mensagem = `Esperando ${r.rotulo}, trancada por ${nome(outra(s))}.`;
        frases.push(`${Quem(s)} precisa d${linhaFalada(r)}, que ${quem(outra(s))} trancou. Então ela fica parada na porta, sem erro, esperando o COMMIT ou o ROLLBACK da outra soltar o cadeado.`);
        verificarImpasse(s);
        return;
      }
      x.fila.shift();
    }
  };

  const verificarImpasse = (s: IdSessao) => {
    const o = outra(s);
    const eo = ses[o].esperando;
    if (!ses[s].esperando || !eo || !travada(s, eo.tabela, eo.chave)) return;
    // Antes de resolver, um instante com as duas esperando uma pela outra: é o impasse que a pessoa precisa ver.
    frases.push(`Agora as duas esperam uma pela outra, como dois carros parados numa ponte estreita, cada um esperando o outro dar ré. Esse impasse sem saída é o que o banco chama de deadlock.`);
    instantes.push(foto(passoAtual, passoObj, true));
    frases = [];
    impasse = true;
    const v = op.vitima ?? s;
    const sobrevivente = outra(v);
    const xv = ses[v];
    const entrada = xv.fila[0]?.entrada;
    if (entrada !== undefined) {
      xv.historico[entrada].estado = 'vitima';
      xv.historico[entrada].mensagem = 'Msg 1205: a transação ficou num impasse (deadlock) com outro processo e foi escolhida como vítima. Rode a transação de novo.';
      if (xv.historico[entrada].passo !== passoAtual) xv.historico[entrada].terminou = passoAtual;
    }
    for (const resto of xv.fila.slice(1)) {
      xv.historico[resto.entrada].estado = 'ignorado';
      xv.historico[resto.entrada].mensagem = 'Não executado: a transação foi desfeita pelo impasse.';
    }
    xv.fila = [];
    xv.esperando = null;
    fechar(v, 'ROLLBACK');
    frases.push(
      `Em poucos segundos, o banco percebe o deadlock e, para destravar a ponte, escolhe ${quem(v)} como vítima. Ele desfaz a transação inteira dela, com o erro 1205, e ${quem(sobrevivente)} segue em frente.`,
    );
    acordar(sobrevivente);
  };

  const foto = (p: number, passo?: PassoTransacao, deteccao = false): Instante => ({
    passo: p,
    sessao: passo?.sessao,
    sql: passo?.sql,
    hora: passo?.hora,
    narracao:
      (!deteccao && passo?.nota?.trim()) ||
      frases.join(' ') ||
      'Cada sessão é uma conexão diferente com o mesmo banco, e nenhuma delas executou nada ainda. Por isso a tabela mostra só os valores já confirmados, que valem para todo mundo.',
    registro: frases.join(' '),
    confirmado,
    rascunhos: { A: copiaRascunho(ses.A.rascunho), B: copiaRascunho(ses.B.rascunho) },
    sessoes: {
      A: { emTransacao: ses.A.emTransacao, esperando: ses.A.esperando, historico: ses.A.historico.map((h) => ({ ...h })), resultado: ses.A.resultado },
      B: { emTransacao: ses.B.emTransacao, esperando: ses.B.esperando, historico: ses.B.historico.map((h) => ({ ...h })), resultado: ses.B.resultado },
    },
    confirmadas,
    desfeitas,
    impasse: impasse || undefined,
    deteccao: deteccao || undefined,
  });

  instantes.push(foto(-1));
  passos.forEach((p, i) => {
    passoAtual = i;
    passoObj = p;
    frases = [];
    confirmadas = new Set();
    desfeitas = new Set();
    impasse = false;
    const x = ses[p.sessao];
    if (x.esperando) {
      x.historico.push({ texto: p.sql.trim(), estado: 'ignorado', mensagem: 'A sessão ainda está esperando o comando anterior: este não foi enviado.', passo: i });
      frases.push(`${Quem(p.sessao)} ainda está esperando o comando anterior, então este nem chega a ser enviado. Uma sessão parada não aceita outro comando até sair da espera.`);
    } else {
      let textos: string[];
      try {
        textos = analisar(p.sql).map((c) => c.texto.trim());
      } catch (e) {
        textos = [];
        x.historico.push({ texto: p.sql.trim(), estado: 'erro', mensagem: e instanceof Error ? e.message : String(e), passo: i });
        frases.push(`O script ${daSessao(p.sessao)} tem um erro de sintaxe, ou seja, algo escrito fora das regras do SQL. Como o banco não consegue entender o script, nenhum comando dele roda.`);
      }
      x.fila = textos.map((texto) => {
        x.historico.push({ texto, estado: 'ok', passo: i });
        return { texto, entrada: x.historico.length - 1 };
      });
      rodarFila(p.sessao);
    }
    instantes.push(foto(i, p));
  });
  return instantes;
}

// ---------------------------------------------------------------------------------------------------------------
// Vista de uma tabela do banco, para a cena: o valor confirmado de cada linha, o rascunho (e o dono) e quem espera.
// ---------------------------------------------------------------------------------------------------------------

export interface CelulaBanco {
  readonly v: string;
  readonly nulo?: boolean;
  /** Valor no rascunho do dono do cadeado, quando diferente do confirmado. */
  readonly pendente?: string;
}

export interface LinhaBanco {
  readonly chave: string;
  readonly celulas: readonly CelulaBanco[];
  /** Sessão que tem o lock X desta linha. */
  readonly dono?: IdSessao;
  /** A linha só existe no rascunho (INSERT não confirmado) ou foi apagada no rascunho. */
  readonly rascunho?: 'nova' | 'apagada';
  readonly espera?: IdSessao;
  readonly confirmada?: boolean;
  readonly desfeita?: boolean;
}

export interface TabelaBanco {
  readonly nome: string;
  readonly colunas: readonly { readonly nome: string; readonly numerica: boolean }[];
  readonly linhas: readonly LinhaBanco[];
}

export function vistaTabela(inst: Instante, nomeTabela: string, colunas?: readonly string[], chaves?: readonly string[]): TabelaBanco | null {
  const t = inst.confirmado.find((x) => x.nome.toLowerCase() === nomeTabela.toLowerCase());
  if (!t) return null;
  const tn = t.nome.toLowerCase();
  const idx = (colunas?.length ? colunas : t.colunas.map((c) => c.nome))
    .map((n) => t.colunas.findIndex((c) => c.nome.toLowerCase() === n.toLowerCase()))
    .filter((i) => i >= 0);
  const cols = idx.map((i) => ({ nome: t.colunas[i].nome, numerica: t.colunas[i].tipo === 'int' || t.colunas[i].tipo === 'dec' }));
  const fmt = (v: Valor, i: number) => formatar(v, t.colunas[i].tipo);
  const donoDe = (ch: string): IdSessao | undefined => SESSOES.find((s) => inst.rascunhos[s].get(tn)?.has(ch));
  const esperaDe = (ch: string): IdSessao | undefined => SESSOES.find((s) => inst.sessoes[s].esperando?.tabela.toLowerCase() === tn && inst.sessoes[s].esperando?.chave === ch);
  const filtro = chaves?.length ? new Set(chaves) : null;

  const linhas: LinhaBanco[] = [];
  const vistas = new Set<string>();
  t.linhas.forEach((l, li) => {
    const ch = chaveLinha(t, l, li);
    vistas.add(ch);
    if (filtro && !filtro.has(ch)) return;
    const dono = donoDe(ch);
    const r = dono ? inst.rascunhos[dono].get(tn)!.get(ch) : undefined;
    linhas.push({
      chave: ch,
      dono,
      rascunho: dono && r === null ? 'apagada' : undefined,
      espera: esperaDe(ch),
      confirmada: inst.confirmadas.has(k(tn, ch)) || undefined,
      desfeita: inst.desfeitas.has(k(tn, ch)) || undefined,
      celulas: idx.map((i) => {
        const v = l[i];
        const p = r ? r[i] : undefined;
        return { v: fmt(v, i), nulo: v === null || undefined, pendente: r && p !== v ? fmt(p ?? null, i) : undefined };
      }),
    });
  });
  // Linhas que só existem no rascunho de alguém (INSERT ainda não confirmado).
  for (const s of SESSOES) {
    for (const [ch, l] of inst.rascunhos[s].get(tn) ?? []) {
      if (vistas.has(ch) || !l || (filtro && !filtro.has(ch))) continue;
      linhas.push({ chave: ch, dono: s, rascunho: 'nova', espera: esperaDe(ch), celulas: idx.map((i) => ({ v: fmt(l[i], i), nulo: l[i] === null || undefined })) });
    }
  }
  return { nome: t.nome, colunas: cols, linhas };
}
