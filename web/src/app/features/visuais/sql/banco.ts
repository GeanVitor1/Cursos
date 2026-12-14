/**
 * Banco de exemplo da trilha de SQL (docs/conteudo/banco-exemplo-sql.md), o mesmo em todas as cenas: a pessoa
 * reconhece as linhas de uma lição para a outra. Mudou o documento? Mude aqui (e vice-versa).
 */

export type Valor = number | string | boolean | null;
export type TipoColuna = 'int' | 'dec' | 'texto' | 'data' | 'datahora' | 'bit';

export interface Coluna {
  readonly nome: string;
  readonly tipo: TipoColuna;
  /** Aceita NULL. */
  readonly nulo?: boolean;
}

export interface ChaveEstrangeira {
  readonly coluna: string;
  readonly tabela: string;
  readonly ref: string;
}

export interface Tabela {
  readonly nome: string;
  readonly colunas: readonly Coluna[];
  readonly linhas: readonly (readonly Valor[])[];
  /** Coluna da chave primária. */
  readonly pk?: string;
  readonly fks?: readonly ChaveEstrangeira[];
  /** Restrições CHECK: nome e condição em SQL (ex.: Estoque >= 0). */
  readonly checks?: readonly { readonly nome: string; readonly expr: string }[];
  /** O que a tabela guarda, em uma frase (aparece no explorador). */
  readonly descricao?: string;
}

const c = (nome: string, tipo: TipoColuna, nulo = false): Coluna => ({ nome, tipo, nulo });

const CLIENTES: Tabela = {
  nome: 'Clientes',
  descricao: 'Quem compra da Daten: pessoas, empresas e órgãos de governo.',
  pk: 'Id',
  colunas: [c('Id', 'int'), c('Nome', 'texto'), c('Email', 'texto', true), c('Cidade', 'texto'), c('UF', 'texto'), c('Tipo', 'texto'), c('Ativo', 'bit')],
  linhas: [
    [1, 'Ana Souza', 'ana.souza@email.com', 'Salvador', 'BA', 'PF', 1],
    [2, 'Prefeitura de Ilhéus', 'compras@ilheus.ba.gov.br', 'Ilhéus', 'BA', 'Governo', 1],
    [3, 'Bruno Lima', 'bruno.lima@email.com', 'Recife', 'PE', 'PF', 1],
    [4, 'Carla Dias', 'carla.dias@email.com', 'São Paulo', 'SP', 'PF', 0],
    [5, 'Construtora Alfa', 'ti@alfa.com.br', 'São Paulo', 'SP', 'PJ', 1],
    [6, 'Escola Estadual Sol', 'secretaria@escolasol.edu.br', 'Itabuna', 'BA', 'Governo', 1],
    [7, 'Diego Rocha', null, 'Curitiba', 'PR', 'PF', 1],
    [8, 'Mercado Bom Preço', 'contato@bompreco.com.br', 'Recife', 'PE', 'PJ', 1],
  ],
};

const PRODUTOS: Tabela = {
  nome: 'Produtos',
  descricao: 'O que a Daten fabrica e vende, com preço e estoque.',
  pk: 'Id',
  checks: [
    { nome: 'CK_Produtos_Preco', expr: 'Preco > 0' },
    { nome: 'CK_Produtos_Estoque', expr: 'Estoque >= 0' },
  ],
  colunas: [c('Id', 'int'), c('Codigo', 'texto'), c('Nome', 'texto'), c('Categoria', 'texto'), c('Preco', 'dec'), c('Estoque', 'int'), c('Ativo', 'bit')],
  linhas: [
    [1, 'NB-DR14', 'Notebook DR14', 'Notebook', 3899, 42, 1],
    [2, 'NB-DR15P', 'Notebook DR15 Pro', 'Notebook', 5499, 8, 1],
    [3, 'DT-MINI', 'Desktop Mini', 'Desktop', 2799, 0, 1],
    [4, 'DT-TORRE', 'Desktop Torre', 'Desktop', 3299, 15, 1],
    [5, 'SV-R1', 'Servidor R1', 'Servidor', 18900, 3, 1],
    [6, 'MN-24', 'Monitor 24"', 'Monitor', 899, 60, 1],
    [7, 'MN-27', 'Monitor 27"', 'Monitor', 1499, 0, 0],
    [8, 'PR-KIT', 'Kit teclado e mouse', 'Periférico', 129, 230, 1],
  ],
};

const PEDIDOS: Tabela = {
  nome: 'Pedidos',
  descricao: 'Cada compra fechada por um cliente.',
  pk: 'Id',
  fks: [{ coluna: 'ClienteId', tabela: 'Clientes', ref: 'Id' }],
  colunas: [c('Id', 'int'), c('ClienteId', 'int'), c('DataPedido', 'data'), c('Status', 'texto'), c('ValorTotal', 'dec')],
  linhas: [
    [101, 1, '2026-01-10', 'Entregue', 3899],
    [102, 2, '2026-01-15', 'Entregue', 77980],
    [103, 3, '2026-02-03', 'Cancelado', 5499],
    [104, 5, '2026-02-20', 'Enviado', 37800],
    [105, 6, '2026-03-01', 'Faturado', 32990],
    [106, 1, '2026-03-08', 'Aberto', 1028],
    [107, 8, '2026-03-12', 'Entregue', 4798],
  ],
};

const ITENS: Tabela = {
  nome: 'ItensPedido',
  descricao: 'Os produtos de cada pedido, com quantidade e preço praticado.',
  pk: 'Id',
  fks: [
    { coluna: 'PedidoId', tabela: 'Pedidos', ref: 'Id' },
    { coluna: 'ProdutoId', tabela: 'Produtos', ref: 'Id' },
  ],
  colunas: [c('Id', 'int'), c('PedidoId', 'int'), c('ProdutoId', 'int'), c('Quantidade', 'int'), c('PrecoUnitario', 'dec')],
  linhas: [
    [1, 101, 1, 1, 3899],
    [2, 102, 1, 20, 3899],
    [3, 103, 2, 1, 5499],
    [4, 104, 5, 2, 18900],
    [5, 105, 4, 10, 3299],
    [6, 106, 6, 1, 899],
    [7, 106, 8, 1, 129],
    [8, 107, 6, 2, 899],
    [9, 107, 4, 1, 3000],
  ],
};

const PAGAMENTOS: Tabela = {
  nome: 'Pagamentos',
  descricao: 'Pagamentos recebidos (ou tentados) de cada pedido.',
  pk: 'Id',
  fks: [{ coluna: 'PedidoId', tabela: 'Pedidos', ref: 'Id' }],
  colunas: [c('Id', 'int'), c('PedidoId', 'int'), c('Forma', 'texto'), c('Valor', 'dec'), c('Status', 'texto'), c('PagoEm', 'data', true)],
  linhas: [
    [1, 101, 'Pix', 3899, 'Pago', '2026-01-10'],
    [2, 102, 'Empenho', 77980, 'Pago', '2026-02-14'],
    [3, 104, 'Boleto', 37800, 'Pendente', null],
    [4, 105, 'Empenho', 32990, 'Pendente', null],
    [5, 107, 'Cartao', 4798, 'Pago', '2026-03-12'],
    [6, 106, 'Pix', 1028, 'Recusado', null],
  ],
};

const ASSISTENCIAS: Tabela = {
  nome: 'Assistencias',
  descricao: 'Assistências técnicas credenciadas que atendem a garantia.',
  pk: 'Id',
  colunas: [c('Id', 'int'), c('Nome', 'texto'), c('Cidade', 'texto'), c('UF', 'texto'), c('Credenciada', 'bit')],
  linhas: [
    [1, 'TecBahia', 'Salvador', 'BA', 1],
    [2, 'InfoRecife', 'Recife', 'PE', 1],
    [3, 'SP Reparos', 'São Paulo', 'SP', 1],
    [4, 'Conserta Já', 'Curitiba', 'PR', 0],
  ],
};

const OS: Tabela = {
  nome: 'OrdensServico',
  descricao: 'Chamados de garantia e de manutenção.',
  pk: 'Id',
  fks: [
    { coluna: 'ClienteId', tabela: 'Clientes', ref: 'Id' },
    { coluna: 'ProdutoId', tabela: 'Produtos', ref: 'Id' },
    { coluna: 'AssistenciaId', tabela: 'Assistencias', ref: 'Id' },
  ],
  colunas: [
    c('Id', 'int'), c('Numero', 'texto'), c('ClienteId', 'int'), c('ProdutoId', 'int'), c('AssistenciaId', 'int', true),
    c('AbertaEm', 'data'), c('FechadaEm', 'data', true), c('Defeito', 'texto'), c('Status', 'texto'), c('EmGarantia', 'bit'),
  ],
  linhas: [
    [1, 'OS-0001', 1, 1, 1, '2026-02-01', '2026-02-05', 'Bateria não carrega', 'Concluída', 1],
    [2, 'OS-0002', 2, 1, 1, '2026-02-10', null, 'Tela com manchas', 'Aguardando peça', 1],
    [3, 'OS-0003', 5, 5, 3, '2026-03-02', null, 'Fonte queimada', 'Em reparo', 1],
    [4, 'OS-0004', 3, 2, 2, '2026-03-05', '2026-03-06', 'Teclado falhando', 'Concluída', 0],
    [5, 'OS-0005', 8, 4, null, '2026-03-14', null, 'Não liga', 'Aberta', 1],
  ],
};

const FUNCIONARIOS: Tabela = {
  nome: 'Funcionarios',
  descricao: 'Quem trabalha na Daten e a quem responde (GestorId).',
  pk: 'Id',
  fks: [{ coluna: 'GestorId', tabela: 'Funcionarios', ref: 'Id' }],
  colunas: [c('Id', 'int'), c('Nome', 'texto'), c('Setor', 'texto'), c('Cargo', 'texto'), c('GestorId', 'int', true), c('AdmitidoEm', 'data')],
  linhas: [
    [1, 'Marina Costa', 'Diretoria', 'Diretora', null, '2015-03-02'],
    [2, 'Paulo Mendes', 'Tecnologia', 'Gerente de TI', 1, '2018-07-16'],
    [3, 'Júlia Ramos', 'Tecnologia', 'Desenvolvedora', 2, '2022-01-10'],
    [4, 'Rafael Alves', 'Tecnologia', 'Analista de dados', 2, '2023-05-02'],
    [5, 'Sofia Nunes', 'Comercial', 'Gerente comercial', 1, '2019-09-09'],
    [6, 'Tiago Melo', 'Comercial', 'Vendedor', 5, '2024-02-19'],
    [7, 'Lara Pires', 'Pós-venda', 'Coordenadora de garantia', 1, '2020-11-03'],
  ],
};

const MOVIMENTOS: Tabela = {
  nome: 'MovimentosEstoque',
  descricao: 'Entradas e saídas de cada produto no estoque.',
  pk: 'Id',
  fks: [{ coluna: 'ProdutoId', tabela: 'Produtos', ref: 'Id' }],
  colunas: [c('Id', 'int'), c('ProdutoId', 'int'), c('Tipo', 'texto'), c('Quantidade', 'int'), c('Data', 'data')],
  linhas: [
    [1, 1, 'Entrada', 60, '2026-01-05'],
    [2, 1, 'Saida', 21, '2026-01-15'],
    [3, 4, 'Entrada', 30, '2026-02-01'],
    [4, 4, 'Saida', 11, '2026-03-01'],
    [5, 6, 'Saida', 3, '2026-03-12'],
  ],
};

/** Tabelas do banco de exemplo, na ordem em que aparecem no explorador. */
export const TABELAS_EXEMPLO: readonly Tabela[] = [CLIENTES, PRODUTOS, PEDIDOS, ITENS, PAGAMENTOS, ASSISTENCIAS, OS, FUNCIONARIOS, MOVIMENTOS];

/**
 * O banco como está no início de cada nível (documento do banco, "Linhas acrescentadas").
 * - Até o nível 6, o banco base. O pedido 108 nasce DENTRO da lição de transações do nível 6 (a cena cria).
 * - Nível 7: pedido 108 já Faturado, pedido 109 com dois pagamentos, MovimentosEstoque 6 a 11, OS-0006 a
 *   OS-0009, MinimosCategoria e PecasOS (as tabelas que as lições do nível 7 mostram).
 */
export function bancoExemplo(nivel = 1): Tabela[] {
  const t: Tabela[] = TABELAS_EXEMPLO.map((x) => ({ ...x, linhas: x.linhas.map((l) => [...l]) }));
  if (nivel < 7) return t;
  const pega = (n: string) => t.find((x) => x.nome === n)!.linhas as Valor[][];
  pega('Pedidos').push([108, 3, '2026-03-20', 'Faturado', 1798], [109, 5, '2026-03-25', 'Faturado', 11697]);
  pega('ItensPedido').push([10, 108, 6, 2, 899], [11, 109, 1, 3, 3899]);
  pega('Pagamentos').push([7, 109, 'Boleto', 5000, 'Pago', '2026-03-25'], [8, 109, 'Boleto', 5000, 'Pendente', null]);
  pega('MovimentosEstoque').push(
    [6, 2, 'Entrada', 10, '2026-01-20'],
    [7, 2, 'Saida', 2, '2026-02-25'],
    [8, 5, 'Entrada', 5, '2026-02-10'],
    [9, 5, 'Saida', 2, '2026-02-20'],
    [10, 6, 'Entrada', 63, '2026-01-08'],
    [11, 8, 'Entrada', 230, '2025-11-10'],
  );
  pega('OrdensServico').push(
    [6, 'OS-0006', 6, 4, 1, '2026-03-03', '2026-03-10', 'Não liga', 'Concluída', 1],
    [7, 'OS-0007', 2, 1, 1, '2026-03-09', '2026-03-12', 'Bateria não carrega', 'Concluída', 1],
    [8, 'OS-0008', 8, 6, 2, '2026-03-16', '2026-03-20', 'Pixel morto', 'Concluída', 1],
    [9, 'OS-0009', 2, 1, 1, '2026-03-18', null, 'Bateria não carrega', 'Em reparo', 1],
  );
  t.push(
    {
      nome: 'MinimosCategoria',
      descricao: 'Estoque mínimo de cada categoria: abaixo dele, é preciso repor.',
      pk: 'Categoria',
      colunas: [c('Categoria', 'texto'), c('Minimo', 'int')],
      linhas: [['Notebook', 10], ['Desktop', 5], ['Servidor', 2], ['Monitor', 20], ['Periférico', 50]],
    },
    {
      nome: 'PecasOS',
      descricao: 'Peças trocadas em cada ordem de serviço (uma linha por peça).',
      fks: [{ coluna: 'OrdemServicoId', tabela: 'OrdensServico', ref: 'Id' }],
      colunas: [c('OrdemServicoId', 'int'), c('PecaId', 'int'), c('Quantidade', 'int')],
      linhas: [[1, 1, 1], [2, 2, 1], [2, 3, 1], [3, 4, 1]],
    },
  );
  return t;
}

/** Tabela escrita no próprio visual: (tela que mostra uma tabela que não está no banco base). */
export interface TabelaDados {
  readonly nome: string;
  readonly colunas: readonly (string | { readonly nome: string; readonly tipo?: TipoColuna })[];
  readonly linhas: readonly (readonly Valor[])[];
  readonly pk?: string;
  readonly fks?: readonly ChaveEstrangeira[];
  readonly descricao?: string;
}

/** Converte uma tabela vinda do conteúdo, deduzindo o tipo das colunas pelos valores quando não informado. */
export function tabelaDeDados(d: TabelaDados): Tabela {
  const colunas = d.colunas.map((col, i): Coluna => {
    const nome = typeof col === 'string' ? col : col.nome;
    const tipo = typeof col === 'string' ? undefined : col.tipo;
    return { nome, tipo: tipo ?? deduzirTipo(d.linhas.map((l) => l[i] ?? null)), nulo: d.linhas.some((l) => l[i] === null) };
  });
  return { nome: d.nome, colunas, linhas: d.linhas.map((l) => [...l]), pk: d.pk, fks: d.fks, descricao: d.descricao };
}

function deduzirTipo(vals: readonly Valor[]): TipoColuna {
  const v = vals.filter((x) => x !== null);
  if (v.length && v.every((x) => typeof x === 'number')) return v.some((x) => !Number.isInteger(x)) ? 'dec' : 'int';
  if (v.length && v.every((x) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x))) return 'data';
  if (v.length && v.every((x) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(x))) return 'datahora';
  return 'texto';
}

/** Formata um valor como o SQL Server mostraria no resultado. */
export function formatar(v: Valor, tipo?: TipoColuna, casas?: number): string {
  if (v === null) return 'NULL';
  if (typeof v === 'boolean') return v ? '1' : '0';
  if (typeof v === 'number') {
    if (casas === -1) return String(v);
    if (casas !== undefined && casas >= 0) return v.toFixed(casas);
    if (tipo === 'dec' || (!Number.isInteger(v) && tipo !== 'int')) return v.toFixed(2);
    return String(v);
  }
  return v;
}
