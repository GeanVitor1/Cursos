import type { Linguagem } from './realce';

/**
 * Estado da cena "execucao" em cada passo, a partir dos passos escritos no conteúdo. Cada passo diz a linha que
 * está executando e só as variáveis que MUDARAM (as outras continuam com o valor anterior); a saída (PRINT,
 * mensagens) se acumula. O estado sabe, para cada variável, se é nova, se mudou e o valor de antes, e para a
 * linha, se a execução saltou (laço voltando, IF pulando um bloco, erro indo para o CATCH). Função pura.
 */

export type ValorVar = string | number | boolean | null | readonly unknown[] | Record<string, unknown>;

export interface PassoExecucao {
  /** Linha (a partir de 1) ou faixa [início, fim]. */
  readonly linha: number | readonly [number, number];
  readonly vars?: Readonly<Record<string, ValorVar>>;
  /** Linhas que aparecem na saída neste passo (PRINT, mensagens). */
  readonly saida?: readonly string[];
  readonly nota?: string;
  /** Pilha de chamadas, de fora para dentro (ex.: ["script", "usp_CancelarPedido"]). */
  readonly pilha?: readonly string[];
  /** A linha deste passo deu erro. */
  readonly erro?: boolean;
  /** Resultado de um SELECT neste passo. */
  readonly resultado?: { readonly colunas: readonly string[]; readonly linhas: readonly (readonly ValorVar[])[] };
}

export interface VarNoPasso {
  readonly nome: string;
  readonly valor: string;
  readonly antes?: string;
  readonly nova: boolean;
  readonly mudou: boolean;
}

export interface SaidaNoPasso {
  readonly texto: string;
  /** Saiu neste passo. */
  readonly agora: boolean;
  readonly erro: boolean;
}

export interface EstadoExecucao {
  readonly ini: number;
  readonly fim: number;
  readonly erro: boolean;
  readonly vars: readonly VarNoPasso[];
  readonly saidas: readonly SaidaNoPasso[];
  readonly pilha: readonly string[];
  readonly resultado?: PassoExecucao['resultado'] & { readonly agora: boolean };
  /** Linha de onde a execução veio, quando não é a anterior imediata. */
  readonly salto?: { readonly de: number; readonly para: number; readonly volta: boolean };
}

export function faixa(l: PassoExecucao['linha']): [number, number] {
  if (Array.isArray(l)) {
    const a = Math.max(1, Math.round(Number(l[0]) || 1));
    const b = Math.max(a, Math.round(Number(l[1]) || a));
    return [a, b];
  }
  const n = Math.max(1, Math.round(Number(l) || 1));
  return [n, n];
}

/** Valor como a linguagem escreveria: 'texto' em SQL, "texto" nas outras; NULL, null ou None. */
export function formatarValor(v: ValorVar | undefined, lg: Linguagem): string {
  if (v === undefined) return '';
  if (v === null) return lg === 'sql' ? 'NULL' : lg === 'python' ? 'None' : 'null';
  if (typeof v === 'boolean') return lg === 'sql' ? (v ? '1' : '0') : lg === 'python' ? (v ? 'True' : 'False') : String(v);
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') return lg === 'sql' ? `'${v.replace(/'/g, "''")}'` : lg === 'texto' ? v : JSON.stringify(v);
  return JSON.stringify(v);
}

/** Linha que não conta como "pular código": vazia, comentário ou só abre/fecha bloco. */
function neutra(l: string | undefined): boolean {
  const t = (l ?? '').trim();
  return !t || /^(--|\/\/|#)/.test(t) || /^(BEGIN|END|BEGIN\s+TRY|END\s+TRY|BEGIN\s+CATCH|END\s+CATCH|ELSE|try|else|finally|[{}])\s*[;:{}]?\s*$/i.test(t);
}

export function estadoNoPasso(passos: readonly PassoExecucao[], i: number, lg: Linguagem, codigo = ''): EstadoExecucao {
  const linhasCodigo = codigo.split('\n');
  const atual = passos[i];
  const valores = new Map<string, ValorVar>();
  let anteriores = new Map<string, ValorVar>();
  const saidas: SaidaNoPasso[] = [];
  let pilha: readonly string[] = [];
  let resultado: EstadoExecucao['resultado'];
  for (let p = 0; p <= i && p < passos.length; p++) {
    if (p === i) anteriores = new Map(valores);
    const x = passos[p];
    for (const [k, v] of Object.entries(x.vars ?? {})) valores.set(k, v);
    for (const s of x.saida ?? []) saidas.push({ texto: s, agora: p === i, erro: !!x.erro });
    if (x.pilha) pilha = x.pilha;
    if (x.resultado) resultado = { ...x.resultado, agora: p === i };
  }
  const vars: VarNoPasso[] = [...valores].map(([nome, v]) => {
    const tinha = anteriores.has(nome);
    const valor = formatarValor(v, lg);
    const antes = tinha ? formatarValor(anteriores.get(nome), lg) : undefined;
    return { nome, valor, antes: tinha && antes !== valor ? antes : undefined, nova: !tinha && i > 0, mudou: (tinha && antes !== valor) || (!tinha && i > 0) };
  });
  const [ini, fim] = atual ? faixa(atual.linha) : [1, 1];
  let salto: EstadoExecucao['salto'];
  if (i > 0 && atual) {
    const [, fimAnt] = faixa(passos[i - 1].linha);
    const [iniAnt] = faixa(passos[i - 1].linha);
    if (ini < iniAnt) salto = { de: fimAnt, para: ini, volta: true };
    else if (ini > fimAnt + 1 && !linhasCodigo.slice(fimAnt, ini - 1).every(neutra)) salto = { de: fimAnt, para: ini, volta: false };
  }
  return { ini, fim, erro: !!atual?.erro, vars, saidas, pilha, resultado, salto };
}
