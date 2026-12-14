import { type Valor, formatar } from './banco';
import type { ColunaRes, Comb, Execucao, Resultado, ResultadoConsulta, ResultadoEfeito } from './motor';

/**
 * Transforma a execução de um script (com o rastro das etapas lógicas) na sequência de quadros que a cena
 * anima: FROM → JOIN → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → TOP → resultado; e, para
 * INSERT/UPDATE/DELETE, antes → linhas alcançadas → mudança → depois. Função pura: testável sem navegador.
 *
 * As linhas têm id estável entre etapas (a mesma linha da tabela continua sendo a mesma linha na tela), para a
 * cena animar a linha saindo no WHERE, mudando de lugar no ORDER BY etc.
 */

export interface Celula {
  readonly v: string;
  readonly nulo?: boolean;
  /** Valor anterior, quando o UPDATE mudou esta célula. */
  readonly antes?: string;
}

export type EstadoLinha = 'ok' | 'fora' | 'alvo' | 'nova' | 'removida' | 'alterada' | 'sem-par';

export interface LinhaQuadro {
  readonly id: string;
  readonly celulas: readonly Celula[];
  readonly estado?: EstadoLinha;
  /** Pequena marca ao lado da linha: ✓, ✗, ?, "sem par", "repetida"... */
  readonly marca?: string;
  /** Índice do grupo (GROUP BY), para a cor da faixa. */
  readonly grupo?: number;
  /** Explicação da linha, mostrada quando a pessoa clica nela. */
  readonly porque?: string;
}

export interface ColunaQuadro {
  readonly nome: string;
  /** Apelido da tabela de onde veio (pinta o cabeçalho com a cor da tabela). */
  readonly origem?: string;
  /** Coluna que a etapa atual usa (WHERE, ORDER BY...). */
  readonly destaque?: boolean;
  /** Coluna calculada no SELECT (não existia na tabela). */
  readonly calculada?: boolean;
  readonly numerica?: boolean;
}

export interface Quadro {
  readonly titulo: string;
  readonly colunas: readonly ColunaQuadro[];
  readonly linhas: readonly LinhaQuadro[];
  /** Rótulo de cada grupo (GROUP BY). */
  readonly grupos?: readonly string[];
}

export type ChaveEtapa =
  | 'from' | 'join' | 'where' | 'group' | 'having' | 'select' | 'distinct' | 'order' | 'limit' | 'resultado'
  | 'antes' | 'alvo' | 'mudanca' | 'depois' | 'mensagem' | 'erro';

export interface Etapa {
  readonly chave: ChaveEtapa;
  /** Nome curto da etapa (aparece no trilho): FROM, WHERE, ORDER BY... */
  readonly rotulo: string;
  /** Texto do comando inteiro a que a etapa pertence (para achar no script). */
  readonly comando: string;
  /** Trecho do comando que esta etapa executa (fica aceso no código). */
  readonly trecho?: string;
  readonly narracao: string;
  readonly quadro?: Quadro;
  /** Tabelas de origem lado a lado (FROM com JOIN). */
  readonly fontes?: readonly Quadro[];
  /** Mensagem do banco (BEGIN TRAN, erro de restrição, "(2 linhas afetadas)"). */
  readonly mensagem?: string;
  readonly erro?: boolean;
}

const n = (q: number, um: string, varios: string) => `${q} ${q === 1 ? um : varios}`;
const linhas = (q: number) => n(q, 'linha', 'linhas');
/** "a única linha" ou "as 4 linhas" (evita "as 1 linha" na fala). */
const asLinhas = (q: number) => (q === 1 ? 'a única linha' : `as ${linhas(q)}`);
/** "com 8 linhas", "com 1 linha" ou "sem nenhuma linha". */
const comLinhas = (q: number) => (q === 0 ? 'sem nenhuma linha' : `com ${linhas(q)}`);
/** "devolve 3 linhas" ou "não devolve nenhuma linha". */
const devolve = (q: number) => (q === 0 ? 'não devolve nenhuma linha' : `devolve ${linhas(q)}`);
/** Palavras da contagem de um filtro: linhas no WHERE, montinhos no HAVING. */
interface PalavrasFiltro {
  readonly fem: boolean;
  readonly um: string;
  readonly varios: string;
  readonly sai1: string;
  readonly saiN: string;
}
const LINHAS_FILTRO: PalavrasFiltro = { fem: true, um: 'linha', varios: 'linhas', sai1: 'fica de fora', saiN: 'ficam de fora' };
const MONTINHOS_FILTRO: PalavrasFiltro = { fem: false, um: 'montinho', varios: 'montinhos', sai1: 'sai inteiro', saiN: 'saem inteiros' };

/** "Aqui, 3 linhas passam, e 5 ficam de fora.", com o certo para zero, um e todos. */
function contagemDoFiltro(passam: number, fora: number, p: PalavrasFiltro): string {
  const total = passam + fora;
  const nenhum = p.fem ? 'nenhuma' : 'nenhum';
  const todos = p.fem ? 'todas as' : 'todos os';
  const unico = p.fem ? 'a única' : 'o único';
  if (total === 0) return `Mas não há ${nenhum} ${p.um} para testar.`;
  if (total === 1) return passam ? `Aqui, ${unico} ${p.um} passa.` : `Aqui, ${unico} ${p.um} não passa e ${p.sai1}.`;
  if (!passam) return `Aqui, ${nenhum} ${p.um} passa, e ${todos} ${total} ${p.saiN}.`;
  if (!fora) return `Aqui, ${todos} ${total} ${p.varios} passam, e ${nenhum} ${p.fem ? 'fica de fora' : 'sai'}.`;
  return `Aqui, ${n(passam, `${p.um} passa`, `${p.varios} passam`)}, e ${fora} ${fora === 1 ? p.sai1 : p.saiN}.`;
}

/** "A, B e C". */
const emLista = (xs: readonly string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}` : (xs[0] ?? ''));

// ---- Como a voz fala de uma coluna ou de uma conta citada na consulta ----------------------------------------

/** Nome da coluna para a fala, sem o apelido da tabela e sem colchetes: "c.Nome" vira "Nome". */
const semApelido = (c: string) => c.replace(/[[\]]/g, '').replace(/^\w+\s*\.\s*/, '').trim();

/** Um termo da fala, com o artigo à parte para a contração: "a coluna Preco", "o mês de DataPedido". */
interface Termo {
  readonly artigo: 'a' | 'o';
  readonly nome: string;
  /** Forma curta, para listas: "Preco", "mês de DataPedido". */
  readonly curto: string;
}

const FUNCOES: Record<string, readonly ['a' | 'o', string]> = {
  SUM: ['a', 'soma de'],
  COUNT: ['a', 'contagem de'],
  AVG: ['a', 'média de'],
  MAX: ['o', 'maior valor de'],
  MIN: ['o', 'menor valor de'],
  YEAR: ['o', 'ano de'],
  MONTH: ['o', 'mês de'],
  DAY: ['o', 'dia de'],
};
const ORDINAIS = ['primeira', 'segunda', 'terceira', 'quarta', 'quinta', 'sexta'];

/** Termo da fala para uma expressão do ORDER BY ou do GROUP BY; undefined quando a expressão é complexa demais. */
function termo(expr: string): Termo | undefined {
  const e = expr.replace(/\s+/g, ' ').trim();
  const f = /^(\w+) ?\( ?(?:DISTINCT )?([\w.[\]]+|\*) ?\)$/i.exec(e);
  if (f) {
    const fn = FUNCOES[f[1].toUpperCase()];
    if (!fn) return undefined;
    if (f[2] === '*') return f[1].toUpperCase() === 'COUNT' ? { artigo: 'a', nome: 'contagem de linhas', curto: 'contagem de linhas' } : undefined;
    const nome = `${fn[1]} ${semApelido(f[2])}`;
    return { artigo: fn[0], nome, curto: nome };
  }
  if (/^\d+$/.test(e)) {
    const k = Number(e);
    const nome = ORDINAIS[k - 1] ? `${ORDINAIS[k - 1]} coluna do resultado` : `coluna ${k} do resultado`;
    return { artigo: 'a', nome, curto: nome };
  }
  if (/^[\w.[\]]+$/.test(e)) return { artigo: 'a', nome: `coluna ${semApelido(e)}`, curto: semApelido(e) };
  return undefined;
}
/** Termo de reserva, quando a expressão não cabe numa fala simples. */
const TERMO_CONTA: Termo = { artigo: 'o', nome: 'cálculo escrito na consulta', curto: 'cálculo escrito na consulta' };

/** "da coluna Preco", "pelo mês de DataPedido". */
const com = (prep: 'de' | 'por', t: Termo) => `${prep === 'de' ? (t.artigo === 'a' ? 'da' : 'do') : t.artigo === 'a' ? 'pela' : 'pelo'} ${t.nome}`;

/** Itens de uma lista de SQL separados por vírgula (sem quebrar dentro de parênteses). */
const itensDaLista = (texto: string) =>
  texto
    .split(/,(?![^(]*\))/)
    .map((c) => c.replace(/\s+/g, ' ').trim())
    .filter((c) => c);

/** "um para cada valor da coluna Cidade" ou "um para cada combinação de UF e Cidade", a partir do texto do GROUP BY. */
function cadaGrupo(texto: string): string {
  const ts = itensDaLista(texto.replace(/^GROUP BY\s*/i, '')).map((c) => termo(c) ?? TERMO_CONTA);
  if (ts.length > 1) return `um para cada combinação de ${emLista(ts.map((t) => t.curto))}`;
  return `um para cada valor diferente ${com('de', ts[0] ?? TERMO_CONTA)}`;
}

/** "a coluna Preco" ou "as colunas Status e ValorTotal" (nomes repetidos contam uma vez). */
function asColunas(nomes: readonly string[]): string {
  const us = [...new Set(nomes.map(semApelido))];
  return us.length === 1 ? `a coluna ${us[0]}` : `as colunas ${emLista(us)}`;
}
/** "na coluna Preco" ou "nas colunas Status e ValorTotal". */
const nasColunas = (nomes: readonly string[]) => `n${asColunas(nomes)}`;

/** Tipo de uma coluna pelo nome (sem apelido), procurando nas listas dadas, na ordem. */
function tipoPeloNome(nome: string, ...listas: (readonly { nome: string; tipo: ColunaRes['tipo'] }[])[]): ColunaRes['tipo'] | undefined {
  const alvo = semApelido(nome).toLowerCase();
  for (const l of listas) {
    const c = l.find((x) => x.nome.toLowerCase() === alvo);
    if (c) return c.tipo;
  }
  return undefined;
}

/** "do maior para o menor", "em ordem alfabética, de A a Z"... conforme o tipo da coluna. */
function sentido(tipo: ColunaRes['tipo'] | undefined, desc: boolean): string {
  if (tipo === 'int' || tipo === 'dec') return desc ? 'do maior para o menor' : 'do menor para o maior';
  if (tipo === 'texto') return desc ? 'em ordem alfabética invertida, de Z a A' : 'em ordem alfabética, de A a Z';
  if (tipo === 'data' || tipo === 'datahora') return desc ? 'da data mais recente para a mais antiga' : 'da data mais antiga para a mais recente';
  return desc ? 'em ordem decrescente' : 'em ordem crescente';
}

/** Comparação do dia a dia para a ordenação, conforme o tipo da primeira coluna. */
function comparacaoOrdem(tipo: ColunaRes['tipo'] | undefined): string {
  if (tipo === 'dec') return 'como quem arruma uma pilha de notas pelo valor';
  if (tipo === 'int') return 'como quem arruma uma pilha de fichas pelo número escrito em cada uma';
  if (tipo === 'texto') return 'como os nomes numa lista de chamada';
  if (tipo === 'data' || tipo === 'datahora') return 'como quem arruma uma pasta de papéis pela data';
  return 'como quem arruma uma pilha de fichas';
}

/** "ligando ClienteId de Pedidos a Id de Clientes", a partir de um ON simples de igualdade; vazio nos outros casos. */
function ligacao(textoJoin: string, fontes: readonly { alias: string; nome: string }[]): string {
  const m = /\bON\s+([\w.[\]]+)\s*=\s*([\w.[\]]+)\s*$/i.exec(textoJoin.replace(/\s+/g, ' ').trim());
  if (!m) return '';
  const lado = (c: string) => {
    const p = c.replace(/[[\]]/g, '').split('.');
    const col = p[p.length - 1];
    const tab = p.length > 1 ? fontes.find((f) => f.alias.toLowerCase() === p[0].toLowerCase())?.nome : undefined;
    return tab ? `${col} de ${tab}` : col;
  };
  return `, ligando ${lado(m[1])} a ${lado(m[2])}`;
}

function celula(v: Valor, c: { tipo: ColunaRes['tipo']; casas?: number }): Celula {
  return v === null ? { v: 'NULL', nulo: true } : { v: formatar(v, c.tipo, c.casas) };
}

const numerica = (c: ColunaRes) => c.tipo === 'int' || c.tipo === 'dec';

/** Colunas citadas num trecho de SQL (para acender no cabeçalho). */
function citadas(trecho: string | undefined, nome: string): boolean {
  if (!trecho) return false;
  const simples = nome.includes('.') ? nome.split('.').pop()! : nome;
  return new RegExp(`(^|[^\\w@])${simples.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w])`, 'i').test(trecho.replace(/'[^']*'/g, "''"));
}

/** Trecho de uma cláusula no comando: da palavra-chave até a próxima cláusula. */
function clausula(sql: string, inicio: RegExp, fim: RegExp): string | undefined {
  const m = inicio.exec(sql);
  if (!m) return undefined;
  const resto = sql.slice(m.index + m[0].length);
  const f = fim.exec(resto);
  return sql.slice(m.index, m.index + m[0].length + (f ? f.index : resto.length)).trim().replace(/;$/, '');
}

const FIM_FROM = /\b(INNER|LEFT|RIGHT|FULL|CROSS|JOIN|WHERE|GROUP|HAVING|ORDER|OFFSET|UNION|EXCEPT|INTERSECT)\b|;/i;
const FIM_SELECT = /\bFROM\b|;/i;

export function etapasDaExecucao(ex: Execucao, sql: string): Etapa[] {
  const out: Etapa[] = [];
  for (const r of ex.resultados) out.push(...etapasDoResultado(r));
  if (ex.erro && !ex.resultados.some((r) => r.k === 'mensagem' && r.erro)) {
    out.push({ chave: 'erro', rotulo: 'Erro', comando: sql, narracao: 'O banco recusa este comando e para o script aqui, sem rodar nada do que vem depois. A mensagem de erro explica o motivo, e é por ela que a correção começa.', mensagem: ex.erro, erro: true });
  }
  return out;
}

export function etapasDoResultado(r: Resultado): Etapa[] {
  if (r.k === 'consulta') return etapasDaConsulta(r);
  if (r.k === 'efeito') return etapasDoEfeito(r);
  return [
    {
      chave: r.erro ? 'erro' : 'mensagem',
      rotulo: r.erro ? 'Erro' : primeiraPalavra(r.texto),
      comando: r.texto,
      trecho: r.texto,
      narracao: r.erro ? 'O banco cancela só este comando, e os outros comandos do script continuam rodando normalmente. A mensagem de erro explica por que este foi recusado.' : r.mensagem,
      mensagem: r.erro ? r.mensagem : undefined,
      erro: r.erro,
    },
  ];
}

function primeiraPalavra(t: string): string {
  return (/^\s*(\w+(\s+TRAN\w*)?)/i.exec(t)?.[1] ?? 'Comando').toUpperCase();
}

// ---------------------------------------------------------------------------------------------------------------
// SELECT
// ---------------------------------------------------------------------------------------------------------------

function etapasDaConsulta(r: ResultadoConsulta): Etapa[] {
  const rastro = r.rastro;
  const sql = r.texto;
  if (!rastro) {
    return [
      {
        chave: 'resultado',
        rotulo: 'Resultado',
        comando: sql,
        trecho: sql,
        narracao: narracaoDeConjunto(sql, r.linhas.length),
        quadro: quadroFinal(r, r.linhas.map((_, i) => `s${i}`)),
      },
    ];
  }
  const out: Etapa[] = [];
  const multi = rastro.fontes.length > 1;
  // Com várias tabelas, a linha combinada fica larga demais: mostra só as colunas que a consulta cita (as chaves
  // do ON, o filtro, o que o SELECT pede). Com SELECT *, mostra todas.
  const semTexto = sql.replace(/'(?:[^']|'')*'/g, "''");
  const todasColunas = !multi || /\*/.test(semTexto.replace(/COUNT\s*\(\s*\*\s*\)/gi, ''));
  const usada = (alias: string, col: string) => {
    if (todasColunas) return true;
    const e = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${e(alias)}\\s*\\.\\s*\\[?${e(col)}\\b`, 'i').test(semTexto) || new RegExp(`(^|[^.\\w])\\[?${e(col)}\\b(?!\\s*\\.)`, 'i').test(semTexto);
  };
  const mascara = rastro.fontes.map((f) => f.colunas.map((c) => usada(f.alias, c.nome)));
  const colsFonte = (ate: number): ColunaQuadro[] =>
    rastro.fontes
      .slice(0, ate)
      .flatMap((f, fi) => f.colunas.filter((_, ci) => mascara[fi][ci]).map((c) => ({ nome: multi ? `${f.alias}.${c.nome}` : c.nome, origem: f.alias, numerica: numerica(c) })));
  const celsComb = (comb: Comb, ate: number): Celula[] =>
    rastro.fontes.slice(0, ate).flatMap((f, fi) => f.colunas.filter((_, ci) => mascara[fi][ci]).map((c) => celula(comb[fi]?.[f.colunas.indexOf(c)] ?? null, c)));

  // FROM
  const trechoFrom = clausula(sql, /\bFROM\b/i, FIM_FROM);
  if (rastro.fontes.length) {
    const f0 = rastro.fontes[0];
    const fontes = multi
      ? rastro.fontes.map((f) => ({
          titulo: f.alias === f.nome ? f.nome : `${f.nome} (${f.alias})`,
          colunas: f.colunas.map((c) => ({ nome: c.nome, origem: f.alias, numerica: numerica(c) })),
          linhas: f.linhas.map((l, i) => ({ id: `f${f.alias}-${i}`, celulas: f.colunas.map((c, ci) => celula(l[ci], c)) })),
        }))
      : undefined;
    out.push({
      chave: 'from',
      rotulo: 'FROM',
      comando: sql,
      trecho: trechoFrom,
      narracao: multi
        ? `O banco começa pelo FROM, que diz de onde vêm os dados, e abre ${rastro.fontes
            .map((f, i) => `${i === 0 ? '' : i === rastro.fontes.length - 1 ? ', e ' : ', '}${rastro.fontes.slice(0, i).some((x) => x.nome === f.nome) ? 'de novo ' : ''}a tabela ${f.nome}, ${comLinhas(f.linhas.length)}`)
            .join('')}. Por enquanto elas estão separadas, e ${rastro.fontes.length === 2 ? 'é o JOIN que vai juntar uma à outra' : 'são os JOINs que vão juntá-las'}.`
        : `O banco começa pelo FROM, que diz de onde vêm os dados, e pega a tabela ${f0.nome} inteira, ${comLinhas(f0.linhas.length)}. O SELECT aparece primeiro no código, mas só roda mais adiante, quando as linhas já estiverem escolhidas.`,
      quadro: multi ? undefined : { titulo: f0.nome, colunas: colsFonte(1), linhas: f0.linhas.map((l, i) => ({ id: `c${i}`, celulas: celsComb([l], 1) })) },
      fontes,
    });
  } else {
    // SELECT sem FROM (SELECT 7 / 2): vai direto ao resultado.
  }

  // JOINs
  rastro.juncoes.forEach((j, ji) => {
    const k = ji + 1;
    const ate = k + 1;
    const ultimo = ji === rastro.juncoes.length - 1;
    const ids = (i: number) => (ultimo ? `c${i}` : `j${ji}-${i}`);
    const lin: LinhaQuadro[] = j.resultado.map((comb, i) => {
      const semDir = comb[k] === null;
      const semEsq = comb.slice(0, k).every((p) => p === null);
      return {
        id: ids(i),
        celulas: celsComb(comb, ate),
        estado: semDir || semEsq ? 'sem-par' : 'ok',
        marca: semDir || semEsq ? 'sem par' : undefined,
        porque: semDir || semEsq ? `Esta linha não achou par no ${j.texto.replace(/\s+/g, ' ')}. O ${j.tipo} JOIN a mantém e preenche o outro lado com NULL.` : undefined,
      };
    });
    if (j.tipo === 'INNER') {
      // As linhas que o INNER descarta aparecem apagadas, para a pessoa ver quem ficou de fora.
      const antes = ji === 0 ? rastro.fontes[0].linhas.map((l) => [l] as Comb) : rastro.juncoes[ji - 1].resultado;
      j.semParEsq.forEach((i) => {
        const comb: Comb = [...antes[i], null];
        lin.push({ id: `x${ji}-e${i}`, celulas: celsComb(comb, ate), estado: 'fora', marca: 'sem par', porque: 'Sem par do outro lado: o INNER JOIN descarta esta linha.' });
      });
      j.semParDir.forEach((i) => {
        const comb: Comb = [...Array.from({ length: k }, () => null), rastro.fontes[k].linhas[i]];
        lin.push({ id: `x${ji}-d${i}`, celulas: celsComb(comb, ate), estado: 'fora', marca: 'sem par', porque: 'Sem par do outro lado: o INNER JOIN descarta esta linha.' });
      });
    }
    // Linhas sem par que continuam no resultado: no LEFT, as da esquerda; no RIGHT, as da tabela nova; no FULL, as dos dois lados.
    const semPar = (j.tipo === 'RIGHT' ? 0 : j.semParEsq.length) + (j.tipo === 'RIGHT' || j.tipo === 'FULL' ? j.semParDir.length : 0);
    const nova = rastro.fontes[k];
    const liga = ligacao(j.texto, rastro.fontes);
    let narracao: string;
    if (j.tipo === 'CROSS') {
      const todasDaNova = nova.linhas.length === 1 ? `a única linha de ${nova.nome}` : `todas as ${linhas(nova.linhas.length)} de ${nova.nome}`;
      narracao = `O CROSS JOIN não procura par nenhum, ele combina cada linha com ${todasDaNova}, como quem monta todas as combinações de camisa e calça do armário. Por isso o resultado fica ${comLinhas(j.resultado.length)}.`;
    } else if (j.tipo === 'INNER') {
      narracao = `No INNER JOIN, cada linha procura o seu par na tabela ${nova.nome}${liga}${liga ? '.' : ', como quem junta cada meia ao seu par na gaveta.'}`;
      const fora = j.semParEsq.length + j.semParDir.length;
      const regra = 'porque o INNER JOIN só fica com o que combina dos dois lados';
      if (!j.pares.length) narracao += ` O banco não encontra nenhum par, então ${fora === 1 ? 'a linha sai' : `as ${fora} linhas saem`} e o resultado fica vazio, ${regra}.`;
      else if (!fora) narracao += ` O banco encontra ${n(j.pares.length, 'par', 'pares')}, e nenhuma linha fica sem par, então ninguém sai.`;
      else narracao += ` O banco encontra ${n(j.pares.length, 'par', 'pares')}, e ${fora === 1 ? 'a linha que ficou sem par sai' : `as ${fora} linhas que ficaram sem par saem`} do resultado, ${regra}.`;
    } else {
      const sobra = semPar ? `Aqui, ${n(semPar, 'linha ficou', 'linhas ficaram')} sem par.` : 'Aqui, toda linha achou o seu par, então nenhum NULL aparece.';
      const nulo = 'com NULL, que marca um valor vazio,';
      narracao =
        j.tipo === 'LEFT'
          ? `No LEFT JOIN, cada linha procura o seu par na tabela ${nova.nome}${liga}. Quem não acha par fica mesmo assim, ${nulo} nas colunas de ${nova.nome}. ${sobra}`
          : j.tipo === 'RIGHT'
            ? `No RIGHT JOIN, cada linha da tabela ${nova.nome} procura o seu par do outro lado${liga}. As de ${nova.nome} que não acham par ficam mesmo assim, ${nulo} no outro lado. ${sobra}`
            : `No ${j.tipo} JOIN, as linhas dos dois lados procuram o seu par${liga}. Quem não acha par fica mesmo assim, ${nulo} no lado que faltou. ${sobra}`;
    }
    out.push({ chave: 'join', rotulo: `${j.tipo} JOIN`, comando: sql, trecho: j.texto, narracao, quadro: { titulo: `Depois do ${j.tipo} JOIN`, colunas: colsFonte(ate), linhas: lin } });
  });

  const todas = rastro.fontes.length;
  const combs = rastro.combinadas;
  const cols = colsFonte(todas);
  let vivas = combs.map((_, i) => i);

  // WHERE
  if (rastro.where) {
    const w = rastro.where;
    const passam = w.passou.filter((p) => p === true).length;
    const nulos = w.passou.filter((p) => p === null).length;
    const fora = combs.length - passam;
    const colsW = cols.map((c) => ({ ...c, destaque: citadas(w.texto.replace(/^WHERE/i, ''), c.nome) }));
    const olhadas = colsW.filter((c) => c.destaque).map((c) => c.nome);
    let narracao = `O WHERE funciona como uma peneira e testa cada linha${olhadas.length ? ` pel${asColunas(olhadas)}` : ''}, deixando passar só as que atendem à condição. ${contagemDoFiltro(passam, fora, LINHAS_FILTRO)}`;
    if (nulos) {
      narracao +=
        nulos === 1
          ? ' Em 1 linha, o teste esbarra num NULL, um valor que falta, e dá desconhecido, então ela também sai.'
          : ` Em ${nulos} linhas, o teste esbarra num NULL, um valor que falta, e dá desconhecido, então elas também saem.`;
    }
    out.push({
      chave: 'where',
      rotulo: 'WHERE',
      comando: sql,
      trecho: w.texto,
      narracao,
      quadro: {
        titulo: `Testando o WHERE em ${linhas(combs.length)}`,
        colunas: colsW,
        linhas: combs.map((comb, i) => {
          const p = w.passou[i];
          const vals = colsW
            .map((c, ci) => (c.destaque ? `${c.nome} = ${celsComb(comb, todas)[ci].v}` : null))
            .filter((x) => x)
            .join(', ');
          return {
            id: `c${i}`,
            celulas: celsComb(comb, todas),
            estado: p === true ? 'ok' : 'fora',
            marca: p === true ? '✓' : p === false ? '✗' : '?',
            porque: `${vals ? vals + '. ' : ''}O teste deu ${p === true ? 'verdadeiro: a linha segue' : p === false ? 'falso: a linha sai' : 'desconhecido (há NULL na conta): a linha sai, como se fosse falso'}.`,
          };
        }),
      },
    });
    vivas = vivas.filter((i) => w.passou[i] === true);
  }

  // GROUP BY
  const g = rastro.grupos;
  if (g) {
    const ordem = g.membros.flatMap((m, gi) => m.map((i) => ({ i, gi })));
    const semGroup = /sem GROUP BY/.test(g.texto);
    out.push({
      chave: 'group',
      rotulo: semGroup ? 'Agregação' : 'GROUP BY',
      comando: sql,
      trecho: semGroup ? undefined : g.texto,
      narracao: semGroup
        ? vivas.length
          ? `Como não há GROUP BY para separar as linhas em montinhos, a agregação trata ${asLinhas(vivas.length)} como um montinho só e resume tudo numa conta. Por isso o resultado vai ter uma única linha.`
          : 'Como não há GROUP BY e nenhuma linha sobrou, a agregação faz a conta sobre um montinho vazio. Mesmo assim, o resultado ainda vai ter uma linha, porque a conta sem GROUP BY sempre responde, nem que seja com zero ou com um valor vazio.'
        : narracaoDoGrupo(vivas.length, g.membros.length, g.texto),
      quadro: {
        titulo: `${n(g.membros.length, 'grupo', 'grupos')}`,
        colunas: cols.map((c) => ({ ...c, destaque: citadas(g.texto.replace(/^GROUP BY/i, ''), c.nome) })),
        linhas: ordem.map(({ i, gi }) => ({ id: `c${i}`, celulas: celsComb(combs[i], todas), grupo: gi, porque: `Esta linha cai no grupo "${g.chaves[gi] || 'único'}".` })),
        grupos: g.chaves.map((k) => k || 'todas as linhas'),
      },
    });
    if (rastro.having) {
      const h = rastro.having;
      const passam = h.passou.filter((p) => p === true).length;
      out.push({
        chave: 'having',
        rotulo: 'HAVING',
        comando: sql,
        trecho: h.texto,
        narracao: `Agora o HAVING filtra os montinhos, já com as contas feitas. Ele funciona como uma peneira, mas olha a conta de cada montinho, e não as linhas soltas. ${contagemDoFiltro(passam, h.passou.length - passam, MONTINHOS_FILTRO)}`,
        quadro: {
          titulo: `Testando o HAVING em ${n(g.membros.length, 'grupo', 'grupos')}`,
          colunas: cols,
          linhas: ordem.map(({ i, gi }) => ({
            id: `c${i}`,
            celulas: celsComb(combs[i], todas),
            grupo: gi,
            estado: h.passou[gi] === true ? 'ok' : 'fora',
            marca: g.membros[gi][0] === i ? (h.passou[gi] === true ? '✓' : '✗') : undefined,
            porque: `O grupo "${g.chaves[gi]}" ${h.passou[gi] === true ? 'passa no HAVING' : 'não passa no HAVING e sai inteiro'}.`,
          })),
          grupos: g.chaves,
        },
      });
    }
  }

  // SELECT
  const sel = rastro.selecao;
  const idSel = (k: number) => (g ? `g${sel.origem[k]}` : `c${sel.origem[k]}`);
  const colsSel: ColunaQuadro[] = sel.colunas.map((c) => ({ nome: c.nome || '(Sem nome)', origem: c.origem, calculada: !c.origem, numerica: numerica(c) }));
  const celsSel = (k: number) => sel.linhas[k].map((v, ci) => celula(v, sel.colunas[ci]));
  const trechoSel = clausula(sql, /\bSELECT\b/i, FIM_SELECT);
  if (rastro.fontes.length) {
    const calc = colsSel.filter((c) => c.calculada).length;
    const nomes = sel.colunas.map((c) => c.nome);
    // Até quatro colunas com nome, a fala diz quais são; com mais, só quantas.
    const dizNomes = nomes.length <= 4 && nomes.every((x) => x);
    let narracao: string;
    const calculadas = calc === nomes.length ? (calc === 1 ? 'Ela é calculada' : calc === 2 ? 'As duas são calculadas' : `As ${calc} são calculadas`) : calc === 1 ? 'Uma delas é calculada' : `${calc} delas são calculadas`;
    if (g) {
      const um = g.membros.length === 1;
      narracao = `O SELECT transforma ${um ? 'o montinho' : 'cada montinho'} em uma linha só, com ${dizNomes ? asColunas(nomes) : `as ${n(nomes.length, 'coluna', 'colunas')} que a consulta pediu`}, como quem escreve o resumo ${um ? 'da pilha' : 'de cada pilha'} numa ficha.`;
      if (calc) narracao += ` ${calculadas} agora, a partir das linhas ${um ? 'do montinho' : 'de cada montinho'}.`;
    } else if (/SELECT\s+(DISTINCT\s+)?(TOP\s*\(?\s*\d+\s*\)?\s*(PERCENT\s+)?(WITH\s+TIES\s+)?)?\*/i.test(sql)) {
      narracao = 'No SELECT, o asterisco quer dizer todas as colunas. Por isso nenhuma coluna fica para trás, e cada linha vai para o resultado do jeito que está na tabela.';
      if (calc) narracao += ` ${calc === 1 ? 'Uma coluna a mais é calculada' : `${calc} colunas a mais são calculadas`} nesta hora, linha por linha.`;
    } else {
      const disp = cols.length > sel.colunas.length ? `, das ${cols.length} disponíveis` : '';
      const fica = dizNomes
        ? nomes.length === 1
          ? `Fica só a coluna ${semApelido(nomes[0])}${disp}.`
          : `Ficam ${asColunas(nomes)}${disp}.`
        : `Ficam ${n(nomes.length, 'coluna', 'colunas')}${disp}.`;
      narracao = `Só agora o SELECT entra em ação e escolhe as colunas do resultado, como quem recorta de uma planilha só o que interessa. ${fica}`;
      if (calc) narracao += ` ${calculadas} nesta hora, linha por linha, porque não ${calc === 1 ? 'existia' : 'existiam'} na tabela.`;
    }
    out.push({ chave: 'select', rotulo: 'SELECT', comando: sql, trecho: trechoSel, narracao, quadro: { titulo: 'Colunas do resultado', colunas: colsSel, linhas: sel.linhas.map((_, k) => ({ id: idSel(k), celulas: celsSel(k) })) } });
  }

  // DISTINCT
  let ordemSel = sel.linhas.map((_, k) => k);
  if (rastro.distinct) {
    const rem = new Set(rastro.distinct.removidas);
    out.push({
      chave: 'distinct',
      rotulo: 'DISTINCT',
      comando: sql,
      trecho: 'DISTINCT',
      narracao: rem.size
        ? `O DISTINCT compara as linhas do resultado e tira as repetidas, como quem separa as figurinhas duplicadas de um álbum. Aqui, ${n(rem.size, 'linha repetida sai', 'linhas repetidas saem')}, e cada combinação de valores aparece uma vez só.`
        : 'O DISTINCT compara as linhas do resultado à procura de repetidas, como quem confere as figurinhas duplicadas de um álbum. Aqui não há nenhuma, então nada sai do resultado.',
      quadro: {
        titulo: 'Tirando as repetidas',
        colunas: colsSel,
        linhas: ordemSel.map((k) => ({ id: idSel(k), celulas: celsSel(k), estado: rem.has(k) ? 'fora' : 'ok', marca: rem.has(k) ? 'repetida' : undefined })),
      },
    });
    ordemSel = ordemSel.filter((k) => !rem.has(k));
  }

  // ORDER BY
  if (rastro.ordem) {
    const o = rastro.ordem;
    ordemSel = [...o.permutacao];
    // Cada critério do ORDER BY, com o tipo (para dizer "do maior para o menor", "de A a Z"...).
    const criterios = itensDaLista(o.texto.replace(/^ORDER BY\s*/i, '')).map((item) => {
      const desc = /\sDESC$/i.test(item);
      const expr = item.replace(/\s+(ASC|DESC)$/i, '').trim();
      const t = termo(expr) ?? TERMO_CONTA;
      const f = /^(\w+)\s*\(\s*(?:DISTINCT\s+)?([\w.[\]]+|\*)\s*\)$/i.exec(expr);
      const fontesCols = rastro.fontes.flatMap((x) => x.colunas);
      const tipo: ColunaRes['tipo'] | undefined = /^\d+$/.test(expr)
        ? sel.colunas[Number(expr) - 1]?.tipo
        : f
          ? /^(MAX|MIN|SUM|AVG)$/i.test(f[1])
            ? tipoPeloNome(f[2], sel.colunas, fontesCols)
            : FUNCOES[f[1].toUpperCase()]
              ? 'int'
              : undefined
          : tipoPeloNome(expr, sel.colunas, fontesCols);
      return { t, tipo, desc, expr };
    });
    // Mesmo nome em dois critérios (ORDER BY Clientes.Id, Pedidos.Id): a fala diz de qual tabela é cada um.
    const repetidos = criterios.map((c) => c.t.nome).filter((x, i, xs) => xs.indexOf(x) !== i);
    for (const c of criterios) {
      const m = /^\[?(\w+)\]?\s*\.\s*\[?(\w+)\]?$/.exec(c.expr);
      if (m && repetidos.includes(c.t.nome)) {
        const tabela = rastro.fontes.find((f) => f.alias.toLowerCase() === m[1].toLowerCase())?.nome ?? m[1];
        c.t = { artigo: 'a', nome: `coluna ${m[2]} de ${tabela}`, curto: `${m[2]} de ${tabela}` };
      }
    }
    const [c1, ...resto] = criterios;
    const desempate = resto.map((c) => `${com('por', c.t)}, ${sentido(c.tipo, c.desc)}`);
    const narracaoOrdem = !c1
      ? 'O ORDER BY arruma as linhas do resultado numa ordem definida. Sem ele, o banco não garante ordem nenhuma.'
      : resto.length
        ? `O ORDER BY arruma o resultado primeiro ${com('por', c1.t)}, ${sentido(c1.tipo, c1.desc)}, ${comparacaoOrdem(c1.tipo)}. Quando duas linhas empatam nisso, ele desempata ${desempate.join(', e depois ')}.`
        : `O ORDER BY arruma o resultado ${com('por', c1.t)}, ${sentido(c1.tipo, c1.desc)}, ${comparacaoOrdem(c1.tipo)}. Sem ele, o banco não garante ordem nenhuma, e as linhas podem vir trocadas a cada vez.`;
    out.push({
      chave: 'order',
      rotulo: 'ORDER BY',
      comando: sql,
      trecho: o.texto,
      narracao: narracaoOrdem,
      quadro: { titulo: 'Ordenando', colunas: colsSel.map((c) => ({ ...c, destaque: citadas(o.texto.replace(/^ORDER BY/i, ''), c.nome) })), linhas: ordemSel.map((k) => ({ id: idSel(k), celulas: celsSel(k) })) },
    });
  }

  // TOP / OFFSET
  if (rastro.limite) {
    const l = rastro.limite;
    const pulo = l.pulo ?? 0;
    const fica = (pos: number) => pos >= pulo && pos < pulo + l.mantidas;
    const chaveLimite = /^TOP/i.test(l.texto) ? 'TOP' : 'OFFSET';
    const m = l.mantidas;
    const seguintes = m === 0 ? 'não sobra nenhuma depois delas' : m === 1 ? 'fica com a linha seguinte' : `fica com as ${m} linhas seguintes`;
    const primeiras = m === 0 ? 'não deixa nenhuma linha' : m === 1 ? 'deixa só a primeira linha' : `deixa só as ${m} primeiras linhas`;
    const narracaoLimite =
      chaveLimite === 'OFFSET'
        ? pulo
          ? `O OFFSET pula ${linhas(pulo)} e ${seguintes}, como quem vira a página de uma lista comprida. É assim que uma tela mostra os resultados aos poucos, uma página de cada vez.`
          : `O OFFSET não pula nenhuma linha e ${m === 0 ? 'não fica com nenhuma' : m === 1 ? 'fica só com a primeira' : `fica com as ${m} primeiras`}, como quem olha a primeira página de uma lista comprida. As páginas seguintes pulariam essas linhas.`
        : `O TOP corta o resultado e ${primeiras}, como quem pega só o topo de uma pilha. ${
            rastro.ordem
              ? `Como o ORDER BY já arrumou a pilha antes, ${m === 1 ? 'essa é mesmo a primeira' : 'essas são mesmo as primeiras'} na ordem pedida.`
              : `Sem um ORDER BY, porém, não há ordem definida, e ${m === 1 ? 'essa primeira linha pode ser qualquer uma' : 'essas primeiras linhas podem ser quaisquer'}.`
          }`;
    out.push({
      chave: 'limit',
      rotulo: chaveLimite,
      comando: sql,
      trecho: l.texto,
      narracao: narracaoLimite,
      quadro: {
        titulo: 'Cortando',
        colunas: colsSel,
        linhas: ordemSel.map((k, pos) => ({ id: idSel(k), celulas: celsSel(k), estado: fica(pos) ? 'ok' : 'fora', marca: fica(pos) ? undefined : 'cortada' })),
      },
    });
    ordemSel = ordemSel.filter((_, pos) => fica(pos));
  }

  out.push({
    chave: 'resultado',
    rotulo: 'Resultado',
    comando: sql,
    narracao: r.linhas.length
      ? `No fim, a consulta devolve ${linhas(r.linhas.length)}. Só essa lista chega à tela de quem fez a consulta, e todo o trabalho das etapas anteriores fica escondido dentro do banco.`
      : 'No fim, a consulta não devolve nenhuma linha. Isso não quer dizer que ela esteja errada, só que nenhum dado atende a todas as condições.',
    quadro: quadroFinal(r, ordemSel.length === r.linhas.length ? ordemSel.map(idSel) : r.linhas.map((_, i) => `s${i}`)),
  });
  return out;
}

/** Fala do resultado de UNION, EXCEPT ou INTERSECT (a cena não mostra as etapas de cada consulta). */
function narracaoDeConjunto(sql: string, q: number): string {
  const s = sql.replace(/'(?:[^']|'')*'/g, "''");
  if (/\bUNION\s+ALL\b/i.test(s))
    return `O UNION ALL empilha os resultados das consultas numa lista só, como quem junta duas listas de chamada sem riscar os nomes repetidos. No fim, a consulta ${devolve(q)}.`;
  if (/\bUNION\b/i.test(s))
    return `O UNION junta os resultados das consultas numa lista só e tira as linhas repetidas, como quem junta duas listas de chamada riscando os nomes que aparecem duas vezes. No fim, a consulta ${devolve(q)}.`;
  if (/\bEXCEPT\b/i.test(s))
    return `O EXCEPT fica com as linhas da primeira consulta que não aparecem na segunda, como quem risca de uma lista os nomes que já estão na outra. No fim, a consulta ${devolve(q)}.`;
  if (/\bINTERSECT\b/i.test(s))
    return `O INTERSECT fica só com as linhas que aparecem nas duas consultas, como quem procura os nomes que estão nas duas listas de chamada. No fim, a consulta ${devolve(q)}.`;
  return `O banco junta os resultados das consultas numa lista só, e no fim a consulta ${devolve(q)}.`;
}

/** Fala do GROUP BY: em quantos montinhos as linhas se separam, por qual coluna, e o que cada montinho vira. */
function narracaoDoGrupo(qLinhas: number, qGrupos: number, texto: string): string {
  const cada = cadaGrupo(texto);
  if (!qLinhas) return `O GROUP BY separaria as linhas em montinhos, ${cada}, mas nenhuma linha chegou até aqui. Sem montinho nenhum, o resultado fica vazio.`;
  if (qLinhas === 1) return `Agora o GROUP BY separa as linhas em montinhos, ${cada}. Como só sobrou uma linha, ela forma um montinho sozinha, que vai virar uma linha no resultado.`;
  if (qGrupos === 1) return `Agora o GROUP BY separa ${asLinhas(qLinhas)} em montinhos, ${cada}. Como todas têm ${itensDaLista(texto.replace(/^GROUP BY\s*/i, '')).length > 1 ? 'a mesma combinação' : 'o mesmo valor'}, elas caem num montinho só, que vai virar uma única linha no resultado.`;
  return `Agora o GROUP BY separa ${asLinhas(qLinhas)} em ${qGrupos} montinhos, ${cada}. Cada montinho vai virar uma linha só no resultado, e é dentro dele que as contas são feitas.`;
}

function quadroFinal(r: ResultadoConsulta, ids: readonly string[]): Quadro {
  return {
    titulo: `Resultado (${linhas(r.linhas.length)})`,
    colunas: r.colunas.map((c) => ({ nome: c.nome || '(Sem nome)', numerica: numerica(c) })),
    linhas: r.linhas.map((l, i) => ({ id: ids[i], celulas: l.map((v, ci) => celula(v, r.colunas[ci])) })),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// INSERT / UPDATE / DELETE
// ---------------------------------------------------------------------------------------------------------------

function etapasDoEfeito(r: ResultadoEfeito): Etapa[] {
  const cols: ColunaQuadro[] = r.colunas.map((c) => ({ nome: c.nome, origem: r.tabela, numerica: numerica(c) }));
  const cels = (l: readonly Valor[]) => l.map((v, ci) => celula(v, r.colunas[ci]));
  const sql = r.texto;
  const semWhere = r.comando !== 'INSERT' && !/\bWHERE\b/i.test(sql);
  const out: Etapa[] = [];
  out.push({
    chave: 'antes',
    rotulo: r.tabela,
    comando: sql,
    trecho: new RegExp(`\\b${r.tabela}\\b`, 'i').exec(sql)?.[0],
    narracao: `${
      r.comando === 'INSERT'
        ? `O INSERT vai acrescentar linhas novas na tabela ${r.tabela}`
        : r.comando === 'UPDATE'
          ? `O UPDATE vai mudar valores em linhas que já existem na tabela ${r.tabela}`
          : `O DELETE vai apagar linhas da tabela ${r.tabela}`
    }, que antes do comando ${r.antes.length ? `tem ${linhas(r.antes.length)}` : 'está vazia'}. Esta é a foto de antes, para comparar com o que muda.`,
    quadro: { titulo: `${r.tabela}, antes`, colunas: cols, linhas: r.antes.map((l, i) => ({ id: `t${i}`, celulas: cels(l) })) },
  });

  if (r.comando === 'INSERT') {
    const novas = new Set(r.inseridas);
    out.push({
      chave: 'mudanca',
      rotulo: 'INSERT',
      comando: sql,
      trecho: clausula(sql, /\bVALUES\b|\bSELECT\b/i, /;$/),
      narracao: novas.size
        ? `${n(novas.size, 'linha nova entra', 'linhas novas entram')} no fim da tabela, ${novas.size === 1 ? 'como uma ficha nova guardada' : 'como fichas novas guardadas'} no fim do arquivo.${
            /IDENTITY|Id/i.test(cols[0]?.nome ?? '') ? ' Quem gera o Id é o próprio banco, então ninguém precisa escolher o número na mão.' : ''
          }`
        : 'Nenhuma linha nova entra na tabela, e ela continua exatamente como estava.',
      quadro: { titulo: `${r.tabela}, depois`, colunas: cols, linhas: r.depois.map((l, i) => ({ id: novas.has(i) ? `n${i}` : `t${i}`, celulas: cels(l), estado: novas.has(i) ? 'nova' : undefined, marca: novas.has(i) ? 'nova' : undefined })) },
    });
  } else {
    const alvo = new Set(r.comando === 'UPDATE' ? r.alteradas.map((a) => a.linha) : r.removidas);
    const where = clausula(sql, /\bWHERE\b/i, /;/);
    out.push({
      chave: 'alvo',
      rotulo: semWhere ? 'Sem WHERE' : 'WHERE',
      comando: sql,
      trecho: where,
      narracao: narracaoDoAlvo(r.comando, semWhere, alvo.size, r.antes.length, cols.filter((c) => citadas(where?.replace(/^WHERE/i, ''), c.nome)).map((c) => c.nome)),
      quadro: {
        titulo: `${n(alvo.size, 'linha alcançada', 'linhas alcançadas')}`,
        colunas: cols.map((c) => ({ ...c, destaque: citadas(where?.replace(/^WHERE/i, ''), c.nome) })),
        linhas: r.antes.map((l, i) => ({ id: `t${i}`, celulas: cels(l), estado: alvo.has(i) ? 'alvo' : undefined, marca: alvo.has(i) ? '●' : undefined })),
      },
    });
    if (r.comando === 'UPDATE') {
      const mudou = new Map(r.alteradas.map((a) => [a.linha, new Set(a.colunas)]));
      const set = clausula(sql, /\bSET\b/i, /\b(FROM|WHERE)\b|;/i);
      const qtdCel = r.alteradas.reduce((s, a) => s + a.colunas.length, 0);
      out.push({
        chave: 'mudanca',
        rotulo: 'SET',
        comando: sql,
        trecho: set,
        narracao: narracaoDoSet(
          set,
          r.colunas.filter((_, ci) => r.alteradas.some((a) => a.colunas.includes(ci))).map((c) => c.nome),
          qtdCel,
          alvo.size,
        ),
        quadro: {
          titulo: `${r.tabela}, depois`,
          colunas: cols.map((c, ci) => ({ ...c, destaque: r.alteradas.some((a) => a.colunas.includes(ci)) })),
          linhas: r.depois.map((l, i) => ({
            id: `t${i}`,
            estado: mudou.has(i) ? 'alterada' : undefined,
            celulas: l.map((v, ci) => (mudou.get(i)?.has(ci) ? { ...celula(v, r.colunas[ci]), antes: celula(r.antes[i][ci], r.colunas[ci]).v } : celula(v, r.colunas[ci]))),
          })),
        },
      });
    } else {
      out.push({
        chave: 'mudanca',
        rotulo: 'DELETE',
        comando: sql,
        trecho: /^\s*DELETE(\s+FROM)?\s+\S+/i.exec(sql)?.[0],
        narracao: alvo.size
          ? `O DELETE apaga ${linhas(alvo.size)} da tabela, e não existe lixeira para ${alvo.size === 1 ? 'ela' : 'elas'}, como papel que vai direto para o triturador. Como não há uma transação aberta, não tem como voltar atrás.`
          : 'O DELETE não apaga nenhuma linha, porque nenhuma foi alcançada, e a tabela continua igual.',
        quadro: { titulo: `${r.tabela}, depois`, colunas: cols, linhas: r.antes.map((l, i) => ({ id: `t${i}`, celulas: cels(l), estado: alvo.has(i) ? 'removida' : undefined })) },
      });
    }
  }
  out.push({
    chave: 'depois',
    rotulo: 'Depois',
    comando: sql,
    narracao: `Agora a tabela ${r.tabela} ${r.depois.length ? `tem ${linhas(r.depois.length)}` : 'ficou vazia'}, e o banco confirma o que fez com o aviso de ${r.mensagem.replace(/^\(|\)$/g, '')}. É por esse número que se confere se o comando mexeu só no que devia.`,
    mensagem: r.mensagem,
    quadro: { titulo: `${r.tabela}, depois`, colunas: cols, linhas: r.depois.map((l, i) => ({ id: r.inseridas.includes(i) ? `n${i}` : `t${r.comando === 'DELETE' ? indiceAntes(r, i) : i}`, celulas: cels(l) })) },
  });
  return out;
}

/** Fala da etapa que escolhe as linhas do UPDATE ou do DELETE (com ou sem WHERE). */
function narracaoDoAlvo(comando: string, semWhere: boolean, alcancadas: number, total: number, olhadas: readonly string[]): string {
  const verbo = comando === 'DELETE' ? 'apagar' : 'mudar';
  if (semWhere) {
    const todas = total === 1 ? 'a única linha da tabela' : total === 0 ? 'a tabela inteira, que está vazia' : `todas as ${linhas(total)} da tabela, sem exceção`;
    return `Como não tem WHERE para escolher as linhas, o ${comando} vale para ${todas}. Esquecer o WHERE num ${comando} é um dos erros mais caros que se pode cometer num banco.`;
  }
  const olhando = olhadas.length ? `, olhando ${asColunas(olhadas)}` : '';
  if (!alcancadas)
    return `O WHERE procura as linhas que o ${comando} vai ${verbo}${olhando}, mas não encontra nenhuma. A tabela fica como está, e o banco não acusa erro, só avisa que nenhuma linha foi afetada.`;
  const resto = alcancadas === total ? (total === 1 ? 'e ela é a única da tabela' : 'e nenhuma fica de fora') : 'e as outras ficam como estão';
  return `O WHERE funciona como uma peneira e escolhe as linhas que o ${comando} vai ${verbo}${olhando}. ${n(alcancadas, 'linha é alcançada', 'linhas são alcançadas')}, ${resto}.`;
}

/** Fala do SET do UPDATE: em qual coluna grava, e quantas células mudam. */
function narracaoDoSet(set: string | undefined, colunas: readonly string[], celulas: number, alcancadas: number): string {
  if (!celulas) {
    return alcancadas
      ? 'O SET grava o valor novo nas linhas alcançadas, mas ele é igual ao que já estava lá, então nenhuma célula muda de fato.'
      : 'O SET gravaria o valor novo nas linhas alcançadas, mas, como nenhuma linha foi alcançada, nenhuma célula muda.';
  }
  const onde = colunas.length ? ` ${nasColunas(colunas)}` : '';
  // Valor novo calculado (Preco * 1.05, Estoque - 1...) ou fixo (Status = 'Pago')?
  const conta = /=\s*[^,]*?([+\-*/]|\w\s*\()/.test((set ?? '').replace(/'(?:[^']|'')*'/g, "''").replace(/^SET\s*/i, ''));
  const como = conta ? 'A conta usa os valores da própria linha, então cada uma pode mudar de um jeito.' : 'O valor que estava lá antes é trocado pelo novo.';
  return `O SET grava o valor novo${onde} de cada linha alcançada. ${como} Ao todo, ${n(celulas, 'célula muda', 'células mudam')}.`;
}

/** No DELETE, a linha i de `depois` era qual em `antes`? (para manter o id e a linha não "pular"). */
function indiceAntes(r: ResultadoEfeito, i: number): number {
  const rem = [...r.removidas].sort((a, b) => a - b);
  let k = i;
  for (const x of rem) if (x <= k) k++;
  return k;
}
