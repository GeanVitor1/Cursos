import type { Valor } from './banco';
import { type Expr, analisarExpr } from './motor';

/**
 * Lógica da cena sql-indice: decide se o filtro consegue descer pelo índice (SARGable: a coluna sozinha de um lado
 * da comparação) e monta o modelo da árvore B e dos passos da animação (seek em 3 leituras pela árvore × scan
 * página por página). Os números de páginas seguem as lições (sql-avancado/01 e 06, sql-profissional/04).
 * Funções puras: testáveis sem navegador.
 */

export type Operador = 'Clustered Index Seek' | 'Index Seek' | 'Index Scan' | 'Clustered Index Scan';

export interface Analise {
  readonly operador: Operador;
  /** Índice percorrido (PK_Pedidos, IX_Pedidos_DataPedido). */
  readonly indice: string;
  /** Coluna da chave desse índice. */
  readonly coluna: string;
  readonly seek: boolean;
  /** Tipo de busca no seek: um valor (=) ou um trecho (>=, <, BETWEEN, LIKE 'x%'). */
  readonly busca?: 'igual' | 'intervalo';
  /** Primeiro valor procurado (onde o seek pousa na folha). */
  readonly valor?: Valor;
  /** Trecho do filtro que decide (o predicado usado, ou a função que impede o seek). */
  readonly trecho?: string;
  /** Por que o banco escolheu esse caminho, em uma frase. */
  readonly motivo: string;
}

const COMPARA = new Set(['=', '>', '>=', '<', '<=']);

function conjuncoes(e: Expr): Expr[] {
  return e.k === 'bin' && e.op.toUpperCase() === 'AND' ? [...conjuncoes(e.a), ...conjuncoes(e.b)] : [e];
}

const eCol = (e: Expr, col: string): boolean => e.k === 'col' && e.nome.toLowerCase() === col.toLowerCase();
const eConst = (e: Expr): boolean => e.k === 'lit' || e.k === 'var' || (e.k === 'neg' && eConst(e.e)) || (e.k === 'func' && e.args.every(eConst) && e.nome.toUpperCase() !== 'NEWID');

/** A expressão cita a coluna em algum lugar? */
function cita(e: Expr, col: string): boolean {
  switch (e.k) {
    case 'col': return eCol(e, col);
    case 'bin': return cita(e.a, col) || cita(e.b, col);
    case 'not': case 'neg': case 'isnull': case 'cast': return cita(e.e, col);
    case 'func': case 'fnu': return e.args.some((a) => cita(a, col));
    case 'between': return cita(e.e, col) || cita(e.a, col) || cita(e.b, col);
    case 'like': return cita(e.e, col) || cita(e.padrao, col);
    case 'in': return cita(e.e, col) || (e.lista ?? []).some((a) => cita(a, col));
    case 'case': return (e.base ? cita(e.base, col) : false) || e.quando.some((q) => cita(q.se, col) || cita(q.entao, col)) || (e.senao ? cita(e.senao, col) : false);
    default: return false;
  }
}

/** Texto de uma expressão (para acender no código e citar na explicação). */
export function textoExpr(e: Expr): string {
  switch (e.k) {
    case 'col': return e.tabela ? `${e.tabela}.${e.nome}` : e.nome;
    case 'lit': return typeof e.v === 'string' ? `'${e.v}'` : e.v === null ? 'NULL' : String(e.v);
    case 'func': case 'fnu': return `${e.nome}(${e.args.map(textoExpr).join(', ')})`;
    case 'cast': return `CAST(${textoExpr(e.e)} AS ${e.tipo})`;
    case 'bin': return `${textoExpr(e.a)} ${e.op} ${textoExpr(e.b)}`;
    case 'neg': return `-${textoExpr(e.e)}`;
    case 'var': return e.nome;
    default: return '';
  }
}

/** A menor parte da expressão que envolve a coluna (YEAR(DataPedido), Preco * 1.1). */
function envolve(e: Expr, col: string): Expr | null {
  if (e.k === 'func' || e.k === 'fnu' || e.k === 'cast' || (e.k === 'bin' && ['+', '-', '*', '/', '%'].includes(e.op))) {
    return cita(e, col) ? e : null;
  }
  if (e.k === 'bin') return envolve(e.a, col) ?? envolve(e.b, col);
  if (e.k === 'not' || e.k === 'isnull') return envolve(e.e, col);
  if (e.k === 'between') return envolve(e.e, col);
  if (e.k === 'like') return envolve(e.e, col);
  return null;
}

function valorLit(e: Expr): Valor | undefined {
  if (e.k === 'lit') return e.v;
  if (e.k === 'neg' && e.e.k === 'lit' && typeof e.e.v === 'number') return -e.e.v;
  return undefined;
}

interface Predicado {
  readonly busca: 'igual' | 'intervalo';
  readonly valor?: Valor;
  readonly texto: string;
}

/** Predicados SARGable sobre a coluna, nas conjunções do filtro. */
function predicados(cs: readonly Expr[], col: string): Predicado[] {
  const out: Predicado[] = [];
  for (const c of cs) {
    if (c.k === 'bin' && COMPARA.has(c.op)) {
      const [lado, outro, op] = eCol(c.a, col) && eConst(c.b) ? [c.a, c.b, c.op] : eCol(c.b, col) && eConst(c.a) ? [c.b, c.a, inverter(c.op)] : [null, null, ''];
      if (lado && outro) out.push({ busca: op === '=' ? 'igual' : 'intervalo', valor: op === '<' || op === '<=' ? undefined : valorLit(outro), texto: textoExpr(c) });
    } else if (c.k === 'between' && !c.neg && eCol(c.e, col) && eConst(c.a) && eConst(c.b)) {
      out.push({ busca: 'intervalo', valor: valorLit(c.a), texto: `${textoExpr(c.e)} BETWEEN ${textoExpr(c.a)} AND ${textoExpr(c.b)}` });
    } else if (c.k === 'like' && !c.neg && eCol(c.e, col) && c.padrao.k === 'lit' && typeof c.padrao.v === 'string' && !/^[%_[]/.test(c.padrao.v)) {
      out.push({ busca: 'intervalo', valor: c.padrao.v.replace(/[%_].*$/, ''), texto: `${textoExpr(c.e)} LIKE '${c.padrao.v}'` });
    } else if (c.k === 'in' && !c.neg && eCol(c.e, col) && c.lista?.every(eConst)) {
      out.push({ busca: 'igual', valor: valorLit(c.lista[0]), texto: `${textoExpr(c.e)} IN (...)` });
    }
  }
  return out;
}

function inverter(op: string): string {
  return op === '>' ? '<' : op === '<' ? '>' : op === '>=' ? '<=' : op === '<=' ? '>=' : op;
}

/**
 * Decide o caminho: seek na PK (clusterizado), seek no índice da coluna, scan do índice (a coluna está no filtro,
 * mas dentro de uma função ou conta) ou scan da tabela inteira (nenhum índice serve).
 */
export function analisar(where: string, tabela: string, pk: string, indice: string | null): Analise {
  let e: Expr;
  try {
    e = analisarExpr(where);
  } catch {
    return { operador: 'Clustered Index Scan', indice: `PK_${tabela}`, coluna: pk, seek: false, motivo: 'Isso acontece porque o filtro tem um erro de escrita, e o banco, sem conseguir entendê-lo, fica sem nenhum atalho.' };
  }
  const cs = conjuncoes(e);
  const temOu = (x: Expr): boolean => x.k === 'bin' && (x.op.toUpperCase() === 'OR' || temOu(x.a) || temOu(x.b));
  const naPk = predicados(cs, pk);
  if (naPk.length) {
    const p = naPk.find((x) => x.busca === 'igual') ?? naPk[0];
    return {
      operador: 'Clustered Index Seek', indice: `PK_${tabela}`, coluna: pk, seek: true, busca: p.busca, valor: p.valor, trecho: p.texto,
      motivo: `Isso funciona porque ${pk} é a chave do índice clusterizado, que guarda a própria tabela em ordem de ${pk}, então ele desce direto até a linha.`,
    };
  }
  if (indice) {
    const ps = predicados(cs, indice);
    if (ps.length) {
      const p = ps.find((x) => x.busca === 'igual') ?? ps.find((x) => x.valor !== undefined) ?? ps[0];
      const ini = ps.find((x) => x.valor !== undefined)?.valor;
      return {
        operador: 'Index Seek', indice: `IX_${tabela}_${indice}`, coluna: indice, seek: true, busca: p.busca, valor: p.valor ?? ini, trecho: p.texto,
        motivo: `Isso funciona porque ${indice} aparece sozinha na comparação, e o índice guarda essa coluna em ordem, então ele desce pela árvore até o primeiro valor e lê só aquele trecho.`,
      };
    }
    const f = cs.map((c) => envolve(c, indice)).find((x): x is Expr => !!x);
    if (f) {
      const t = textoExpr(f);
      return {
        operador: 'Index Scan', indice: `IX_${tabela}_${indice}`, coluna: indice, seek: false, trecho: t,
        motivo: `Isso acontece porque a coluna está dentro da conta ${t}, e o índice guarda ${indice} em ordem, não o resultado dessa conta, então ele não sabe onde começar.`,
      };
    }
    if (cs.some((c) => cita(c, indice)) && temOu(e)) {
      return { operador: 'Clustered Index Scan', indice: `PK_${tabela}`, coluna: pk, seek: false, motivo: 'Isso acontece porque há um OR entre colunas diferentes, e um índice só não cobre as duas, então nenhum atalho serve.' };
    }
  }
  return {
    operador: 'Clustered Index Scan', indice: `PK_${tabela}`, coluna: pk, seek: false,
    motivo: indice
      ? `Isso acontece porque o filtro não usa ${indice}, e nenhum outro índice começa pelas colunas dele, então ler tudo é o único jeito de não deixar nenhuma linha de fora.`
      : 'Isso acontece porque não existe índice nas colunas do filtro, então ler tudo é o único jeito de não deixar nenhuma linha de fora.',
  };
}

/** Páginas lidas de cada caminho (números das lições, na tabela de produção). */
export function paginasPadrao(a: Analise): number {
  switch (a.operador) {
    case 'Clustered Index Scan': return 21540;
    case 'Index Scan': return 10870;
    case 'Clustered Index Seek': return 3;
    default: return a.busca === 'igual' ? 4 : 190;
  }
}

// ---- A árvore desenhada ---------------------------------------------------------------------------------------------

export const FOLHAS = 48;
export const MEIOS = 6;

/** Rótulo dos ramos (intermediários) da árvore, pela coluna da chave. */
export function rotulosRamos(coluna: string, tipo: 'data' | 'int' | 'texto', maximo: number): string[] {
  if (tipo === 'data') return ['2019', '2020–21', '2022', '2023–24', '2025', '2026'];
  if (tipo === 'texto') return ['A–C', 'D–G', 'H–L', 'M–P', 'Q–T', 'U–Z'];
  const passo = maximo / MEIOS;
  return Array.from({ length: MEIOS }, (_, i) => `${abreviar(Math.floor(i * passo) + 1)}–${abreviar(Math.floor((i + 1) * passo))}`);
}

function abreviar(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  if (n >= 10_000) return `${Math.round(n / 1000)} mil`;
  return n.toLocaleString('pt-BR');
}

/** Em que folha (0 a FOLHAS-1) o valor fica, pela posição dele na ordem da chave. */
export function folhaDo(valor: Valor | undefined, tipo: 'data' | 'int' | 'texto', maximo: number): number {
  let p: number;
  if (valor === undefined || valor === null) p = 0;
  else if (tipo === 'data') {
    const m = /^(\d{4})-(\d{2})/.exec(String(valor));
    // As folhas cobrem de 2019-01 a 2026-12; os ramos de cima repartem os anos como nos rótulos.
    p = m ? Math.min(0.999, Math.max(0, ((Number(m[1]) - 2019) * 12 + Number(m[2]) - 1) / 96)) : 0;
  } else if (tipo === 'texto') {
    const c = String(valor).toUpperCase().charCodeAt(0) - 65;
    p = Math.min(0.999, Math.max(0, c / 26));
  } else {
    p = Math.min(0.999, Math.max(0, (Number(valor) - 1) / maximo));
  }
  return Math.floor(p * FOLHAS);
}

export interface Passo {
  readonly narracao: string;
  /** Nós acesos: 'raiz', 'meio' (o do ramo), 'folha' e o trecho lido; ou a varredura. */
  readonly raiz: boolean;
  readonly meio: boolean;
  readonly folha: boolean;
  readonly trecho: boolean;
  /** Varredura em andamento (0 a 1) ou completa. */
  readonly varre?: 'inicio' | 'andando' | 'fim';
  readonly lidas: number;
  readonly fim: boolean;
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Valor do jeito que se fala: datas por extenso (2026-03-01 vira 1º de março de 2026); o resto, como está. */
function falado(v: Valor): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v));
  if (!m) return String(v);
  const dia = Number(m[3]);
  return `${dia === 1 ? '1º' : dia} de ${MESES[Number(m[2]) - 1] ?? m[2]} de ${m[1]}`;
}

export function passos(a: Analise, total: number, retorno: string): Passo[] {
  const p = (x: Partial<Passo> & { narracao: string; lidas: number }): Passo => ({ raiz: false, meio: false, folha: false, trecho: false, fim: false, ...x });
  // O nome do operador vem junto do que ele faz, com a mesma comparação do dicionário nos dois caminhos.
  const oQueFaz = a.seek
    ? 'uma busca direta, como abrir o dicionário já na letra certa'
    : `ou seja, vai ler ${a.operador === 'Index Scan' ? 'o índice inteiro' : 'a tabela inteira'}, como quem folheia o dicionário página por página`;
  const escolha = `O banco escolhe um ${a.operador} no índice ${a.indice}, ${oQueFaz}. ${a.motivo}`;
  const lidas = total === 1 ? 'foi 1 página lida' : `foram ${total.toLocaleString('pt-BR')} páginas lidas`;
  if (a.seek) {
    const tem = a.valor !== undefined && a.valor !== null;
    const pousa = tem ? falado(a.valor as Valor) : 'o valor procurado';
    const dePousa = tem ? `de ${pousa}` : 'do valor procurado';
    const ps = [
      p({ narracao: escolha, lidas: 0 }),
      p({ narracao: `Na primeira leitura, o banco abre a raiz, que é a página do topo da árvore. Ela não guarda os dados, só indica em qual ramo fica ${pousa}, como a placa que aponta o corredor certo no mercado.`, raiz: true, lidas: 1 }),
      p({ narracao: `Depois, na segunda leitura, ele abre esse ramo, que divide os valores em faixas menores. O ramo aponta exatamente a folha onde ${pousa} começa.`, raiz: true, meio: true, lidas: 2 }),
      p({ narracao: `Com a terceira leitura, o banco chega à folha ${dePousa}, a página que guarda os valores procurados. Foram só três páginas, sem precisar olhar o resto da tabela.`, raiz: true, meio: true, folha: true, lidas: 3 }),
    ];
    if (total > 3) {
      ps.push(p({
        narracao: a.busca === 'intervalo'
          ? `Daí em diante, ele lê as folhas vizinhas, em ordem, até passar do fim do trecho procurado. Como os valores estão enfileirados, não precisa voltar à árvore, e soma ${total.toLocaleString('pt-BR')} páginas.`
          : `Como os valores iguais ficam lado a lado e continuam na página vizinha, ele lê essa página também. Assim, soma ${total} páginas no total.`,
        raiz: true, meio: true, folha: true, trecho: true, lidas: total,
      }));
    }
    ps.push(p({ narracao: `Pronto, ${lidas} no total, porque o caminho pela árvore foi curto. ${retorno}`.trim(), raiz: true, meio: true, folha: true, trecho: total > 3, lidas: total, fim: true }));
    return ps;
  }
  return [
    p({ narracao: escolha, lidas: 0 }),
    p({ narracao: 'Sem um caminho pela árvore, o banco vai direto para a primeira folha, a página do começo, e começa a ler dali. Ele não tem como pular nenhuma parte.', varre: 'inicio', lidas: 1 }),
    p({
      narracao: `Ele lê página por página, ${a.trecho ? `calculando ${a.trecho} em cada linha` : 'testando cada linha com o filtro'}. As linhas que servem são poucas, mas, como não sabe onde elas estão, o banco precisa olhar todas.`,
      varre: 'andando', lidas: total,
    }),
    p({ narracao: `Pronto, ${lidas}, ${a.operador === 'Index Scan' ? 'o índice inteiro' : 'a tabela inteira'}. É por isso que esse caminho demora muito mais que uma busca direta. ${retorno}`.trim(), varre: 'fim', lidas: total, fim: true }),
  ];
}
