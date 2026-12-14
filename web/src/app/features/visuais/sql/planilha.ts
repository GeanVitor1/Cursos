import { type Tabela, bancoExemplo } from './banco';
import { Motor } from './motor';

/**
 * Lógica da cena "planilha-conflito": duas pessoas registram vendas no estoque ao mesmo tempo.
 * - Na PLANILHA, cada uma abre a própria cópia do arquivo, altera e salva o arquivo INTEIRO por cima do que está
 *   na pasta: quem salva por último apaga o que a outra fez, e ninguém confere se o estoque ficou negativo.
 * - No BANCO, cada uma manda só a alteração (UPDATE ... SET Estoque = Estoque - 2), num lugar só, que aplica as
 *   duas sobre o valor atual e recusa a que deixaria o estoque negativo (CHECK do banco de exemplo).
 * Funções puras: a parte do banco roda no motor das cenas.
 */

export type Quem = 0 | 1;

export interface ProdutoPlanilha {
  readonly id: number;
  readonly nome: string;
  readonly estoque: number;
}

export interface Venda {
  readonly quem: Quem;
  readonly produto: number;
  readonly qtd: number;
  /** "pedido do Bruno". */
  readonly motivo: string;
}

export interface Cenario {
  readonly chave: string;
  readonly rotulo: string;
  readonly vendas: readonly [Venda, Venda];
}

/** Produtos da planilha: os do banco de exemplo, com o estoque do início da trilha. */
export const PRODUTOS_PADRAO: readonly number[] = [1, 6, 8];

export const CENARIOS: readonly Cenario[] = [
  {
    chave: 'mesmo',
    rotulo: 'Mesmo produto',
    vendas: [
      { quem: 0, produto: 6, qtd: 2, motivo: 'pedido do Bruno' },
      { quem: 1, produto: 6, qtd: 1, motivo: 'pedido da Construtora Alfa' },
    ],
  },
  {
    chave: 'diferentes',
    rotulo: 'Produtos diferentes',
    vendas: [
      { quem: 0, produto: 6, qtd: 2, motivo: 'pedido do Bruno' },
      { quem: 1, produto: 1, qtd: 3, motivo: 'pedido da Construtora Alfa' },
    ],
  },
  {
    chave: 'negativo',
    rotulo: 'Mais do que tem',
    vendas: [
      { quem: 0, produto: 6, qtd: 2, motivo: 'pedido do Bruno' },
      { quem: 1, produto: 6, qtd: 60, motivo: 'licitação da Escola Sol' },
    ],
  },
];

export function produtosDoBanco(ids: readonly number[] = PRODUTOS_PADRAO, tabelas: readonly Tabela[] = bancoExemplo(1)): ProdutoPlanilha[] {
  const t = tabelas.find((x) => x.nome === 'Produtos');
  if (!t) return [];
  const ci = (n: string) => t.colunas.findIndex((c) => c.nome === n);
  return ids.flatMap((id) => {
    const l = t.linhas.find((x) => x[ci('Id')] === id);
    return l ? [{ id, nome: String(l[ci('Nome')]), estoque: Number(l[ci('Estoque')]) }] : [];
  });
}

export type Estoque = Readonly<Record<number, number>>;

const inicial = (ps: readonly ProdutoPlanilha[]): Estoque => Object.fromEntries(ps.map((p) => [p.id, p.estoque]));

/** A cópia de cada pessoa: o arquivo como estava quando ela abriu, mais a venda que ela digitou. */
export function copia(ps: readonly ProdutoPlanilha[], v: Venda): Estoque {
  const e = { ...inicial(ps) };
  e[v.produto] = (e[v.produto] ?? 0) - v.qtd;
  return e;
}

/** O que deveria estar no estoque: o inicial menos as duas vendas. */
export function estoqueReal(ps: readonly ProdutoPlanilha[], c: Cenario): Estoque {
  const e = { ...inicial(ps) };
  for (const v of c.vendas) e[v.produto] = (e[v.produto] ?? 0) - v.qtd;
  return e;
}

export interface PassoPlanilha {
  readonly quem: Quem;
  /** O arquivo da pasta depois deste salvamento (o arquivo inteiro da pessoa). */
  readonly arquivo: Estoque;
  /** Vendas que existiam no arquivo e sumiram com este salvamento. */
  readonly apagou: readonly Venda[];
}

export interface ResultadoPlanilha {
  readonly passos: readonly PassoPlanilha[];
  readonly arquivo: Estoque;
  readonly real: Estoque;
  /** Vendas que não aparecem no arquivo final. */
  readonly perdidas: readonly Venda[];
  /** Produtos com estoque diferente do real. */
  readonly errados: readonly number[];
  /** O estoque real ficou negativo e a planilha não avisou. */
  readonly negativoEscondido: boolean;
}

export function salvarPlanilha(ps: readonly ProdutoPlanilha[], c: Cenario, ordem: readonly Quem[]): ResultadoPlanilha {
  let arquivo = inicial(ps);
  const dentro = new Set<Venda>();
  const passos: PassoPlanilha[] = [];
  for (const q of ordem) {
    const v = c.vendas[q];
    const apagou = [...dentro];
    dentro.clear();
    dentro.add(v);
    arquivo = copia(ps, v);
    passos.push({ quem: q, arquivo, apagou });
  }
  const real = estoqueReal(ps, c);
  const errados = ps.filter((p) => arquivo[p.id] !== real[p.id]).map((p) => p.id);
  const perdidas = c.vendas.filter((v) => !dentro.has(v) && ordem.includes(v.quem));
  return { passos, arquivo, real, perdidas, errados, negativoEscondido: ps.some((p) => real[p.id] < 0) };
}

export interface PassoBanco {
  readonly quem: Quem;
  readonly sql: string;
  readonly ok: boolean;
  readonly mensagem: string;
  readonly estoque: Estoque;
}

export function sqlDaVenda(v: Venda): string {
  return `UPDATE Produtos SET Estoque = Estoque - ${v.qtd} WHERE Id = ${v.produto};`;
}

export function gravarNoBanco(ps: readonly ProdutoPlanilha[], c: Cenario, ordem: readonly Quem[], tabelas: readonly Tabela[] = bancoExemplo(1)): PassoBanco[] {
  const m = new Motor(tabelas);
  const ler = (): Estoque => {
    const t = m.tabela('Produtos')!;
    const ci = (n: string) => t.colunas.findIndex((x) => x.nome === n);
    return Object.fromEntries(ps.map((p) => [p.id, Number(t.linhas.find((l) => l[ci('Id')] === p.id)?.[ci('Estoque')])]));
  };
  return ordem.map((q) => {
    const sql = sqlDaVenda(c.vendas[q]);
    const ex = m.executar(sql);
    const r = ex.resultados[0];
    const ok = !ex.erro && r?.k === 'efeito';
    return { quem: q, sql, ok, mensagem: ex.erro ?? (r && 'mensagem' in r ? r.mensagem : ''), estoque: ler() };
  });
}

export const somar = (e: Estoque, ps: readonly ProdutoPlanilha[]) => ps.reduce((s, p) => s + (e[p.id] ?? 0), 0);
