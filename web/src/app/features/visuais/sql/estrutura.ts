import { type Coluna, type Tabela, type Valor, formatar } from './banco';
import type { Quadro } from './etapas';

/**
 * Peças comuns das cenas de estrutura do banco (sql-servidor, sql-tabela, sql-relacoes): o tipo de cada coluna
 * como o SQL Server declara (o mesmo das lições: NVARCHAR(100), DECIMAL(10,2)...), o sistema da Daten dono de
 * cada tabela, o nome de uma linha em português ("Construtora Alfa", "pedido 104") e a tabela pronta para a grade.
 * Funções puras: testáveis sem navegador.
 */

/** Tipos declarados nas lições (sql-fundamentos/02, sql-profissional/01). O resto sai do tipo da coluna. */
const TIPOS_DECLARADOS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  '*': {
    Nome: 'NVARCHAR(100)', Email: 'VARCHAR(150)', Cidade: 'NVARCHAR(60)', UF: 'VARCHAR(2)', Codigo: 'VARCHAR(20)',
    Categoria: 'VARCHAR(30)', Numero: 'VARCHAR(10)', Defeito: 'NVARCHAR(200)', Setor: 'NVARCHAR(50)', Cargo: 'NVARCHAR(60)',
    Forma: 'VARCHAR(20)',
  },
  Clientes: { Tipo: 'VARCHAR(10)' },
  Pedidos: { Status: 'VARCHAR(20)' },
  Pagamentos: { Status: 'VARCHAR(20)' },
  OrdensServico: { Status: 'NVARCHAR(20)' },
  MovimentosEstoque: { Tipo: 'VARCHAR(10)' },
};

/** Tipo da coluna como aparece num CREATE TABLE do SQL Server. */
export function tipoSql(tabela: string, c: Coluna): string {
  const d = TIPOS_DECLARADOS[tabela]?.[c.nome] ?? TIPOS_DECLARADOS['*'][c.nome];
  if (d && c.tipo === 'texto') return d;
  switch (c.tipo) {
    case 'int': return 'INT';
    case 'dec': return 'DECIMAL(10,2)';
    case 'data': return 'DATE';
    case 'datahora': return 'DATETIME2';
    case 'bit': return 'BIT';
    default: return d ?? 'NVARCHAR(100)';
  }
}

/** Limite de caracteres de um tipo texto (VARCHAR(2) → 2), ou null. */
export function limiteTexto(tipo: string): number | null {
  const m = /CHAR\((\d+)\)/i.exec(tipo);
  return m ? Number(m[1]) : null;
}

/** Em que sistema da Daten cada tabela nasce (sql-fundamentos/01, "Os dados da Daten, sistema por sistema"). */
export const SISTEMAS: readonly { readonly nome: string; readonly tabelas: readonly string[]; readonly cor: number }[] = [
  { nome: 'Vendas', tabelas: ['Clientes', 'Pedidos', 'ItensPedido'], cor: 0 },
  { nome: 'Financeiro', tabelas: ['Pagamentos'], cor: 1 },
  { nome: 'Estoque', tabelas: ['Produtos', 'MovimentosEstoque', 'MinimosCategoria'], cor: 2 },
  { nome: 'Garantia', tabelas: ['OrdensServico', 'Assistencias', 'PecasOS', 'Pecas'], cor: 3 },
  { nome: 'RH', tabelas: ['Funcionarios'], cor: 4 },
];

export function sistemaDa(tabela: string): string {
  return SISTEMAS.find((s) => s.tabelas.some((t) => t.toLowerCase() === tabela.toLowerCase()))?.nome ?? 'Outras';
}

/** Tabelas agrupadas por sistema, na ordem dos sistemas (as sem sistema vão para "Outras", no fim). */
export function agruparPorSistema(tabelas: readonly Tabela[]): { nome: string; cor: number; tabelas: Tabela[] }[] {
  const grupos = SISTEMAS.map((s) => ({ nome: s.nome, cor: s.cor, tabelas: [] as Tabela[] }));
  const outras = { nome: 'Outras', cor: 5, tabelas: [] as Tabela[] };
  for (const t of tabelas) (grupos.find((g) => g.nome === sistemaDa(t.nome)) ?? outras).tabelas.push(t);
  return [...grupos, outras].filter((g) => g.tabelas.length);
}

const SINGULAR: Readonly<Record<string, string>> = {
  Clientes: 'cliente', Produtos: 'produto', Pedidos: 'pedido', ItensPedido: 'item', Pagamentos: 'pagamento',
  Assistencias: 'assistência', OrdensServico: 'OS', Funcionarios: 'funcionário', MovimentosEstoque: 'movimento',
  MinimosCategoria: 'mínimo', PecasOS: 'peça trocada', Pecas: 'peça',
};

export function singular(tabela: string): string {
  return SINGULAR[tabela] ?? 'linha';
}

/** Coluna que dá nome à linha: Nome, Numero... (ou null: a linha é chamada pela chave, "pedido 104"). */
export function colunaRotulo(t: Tabela): number {
  for (const n of ['Nome', 'Numero', 'Categoria']) {
    const i = t.colunas.findIndex((c) => c.nome === n);
    if (i >= 0) return i;
  }
  return -1;
}

/** Nome da linha em português: "Construtora Alfa", "OS-0002", "pedido 104". */
export function rotuloLinha(t: Tabela, l: readonly Valor[]): string {
  const i = colunaRotulo(t);
  if (i >= 0 && l[i] !== null) return String(l[i]);
  const pk = t.pk ? t.colunas.findIndex((c) => c.nome === t.pk) : 0;
  return `${singular(t.nome)} ${formatar(l[Math.max(0, pk)] ?? null)}`;
}

/** Valor da chave primária da linha (ou da primeira coluna, se a tabela não tiver PK). */
export function chaveDa(t: Tabela, l: readonly Valor[]): Valor {
  const pk = t.pk ? t.colunas.findIndex((c) => c.nome === t.pk) : 0;
  return l[Math.max(0, pk)] ?? null;
}

export function iguais(a: Valor, b: Valor): boolean {
  if (a === null || b === null) return false;
  if (typeof a === 'number' || typeof b === 'number') return Number(a) === Number(b);
  return String(a).toLowerCase() === String(b).toLowerCase();
}

const numerica = (c: Coluna) => c.tipo === 'int' || c.tipo === 'dec' || c.tipo === 'bit';

/**
 * A tabela inteira na grade animada: cada linha com id estável (a chave), o que ela é ao ser clicada e, se
 * pedido, as linhas em destaque (estado "alvo") e as novas (estado "nova").
 */
export function quadroDaTabela(
  t: Tabela,
  opcoes: { readonly destaque?: readonly Valor[]; readonly novas?: readonly Valor[]; readonly titulo?: string; readonly porque?: boolean } = {},
): Quadro {
  const pkNome = t.pk;
  return {
    titulo: opcoes.titulo ?? `${t.nome}: ${t.linhas.length} ${t.linhas.length === 1 ? 'linha' : 'linhas'}`,
    colunas: t.colunas.map((c) => ({ nome: c.nome, numerica: numerica(c), destaque: c.nome === pkNome && !!opcoes.destaque?.length })),
    linhas: t.linhas.map((l, i) => {
      const k = chaveDa(t, l);
      const nova = opcoes.novas?.some((x) => iguais(x, k));
      const alvo = opcoes.destaque?.some((x) => iguais(x, k));
      return {
        id: `${t.nome}:${k ?? 'i' + i}`,
        celulas: l.map((v, ci) => (v === null ? { v: 'NULL', nulo: true } : { v: formatar(v, t.colunas[ci]?.tipo) })),
        estado: nova ? 'nova' : alvo ? 'alvo' : undefined,
        marca: nova ? 'nova' : alvo ? '▶' : undefined,
        porque: opcoes.porque === false ? undefined : descreverLinha(t, l),
      } as const;
    }),
  };
}

/** "Uma linha = um registro": tudo o que a tabela sabe sobre um item, dito em português. */
export function descreverLinha(t: Tabela, l: readonly Valor[]): string {
  const nome = rotuloLinha(t, l);
  const pedacos = t.colunas
    .map((c, i) => `${c.nome} = ${l[i] === null ? 'NULL (sem valor)' : formatar(l[i], c.tipo)}`)
    .join(' · ');
  const pk = t.pk ? ` A chave ${t.pk} = ${formatar(chaveDa(t, l))} identifica esta linha sem dúvida.` : '';
  return `Uma linha é um registro: tudo sobre ${nome}. ${pedacos}.${pk}`;
}

/** Formata número grande à brasileira: 21540 → "21.540". */
export function milhar(n: number): string {
  return Math.round(n).toLocaleString('pt-BR');
}
