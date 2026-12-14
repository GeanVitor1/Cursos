import { type Coluna, type Tabela, type Valor, formatar } from './banco';
import { Motor } from './motor';
import { limiteTexto, tipoSql } from './estrutura';

/**
 * Lógica do modo "regras" da cena sql-tabela: monta o INSERT que a pessoa pediu, confere o tamanho do texto (o
 * motor das cenas não conhece VARCHAR(n)), roda no motor com o banco inteiro (para valer PK, NOT NULL, FK e CHECK)
 * e diz qual regra barrou a linha. Funções puras: testáveis sem navegador.
 */

export type Regra = 'tipo' | 'tamanho' | 'nulo' | 'pk' | 'fk' | 'check' | 'outro';

export interface Tentativa {
  readonly chave: Regra | 'valida';
  readonly rotulo: string;
  /** Valores do formulário (texto, como a pessoa digitaria); '' = NULL (ou, na chave, "o banco gera"). */
  readonly valores: Readonly<Record<string, string>>;
}

export interface Desfecho {
  readonly sql: string;
  readonly ok: boolean;
  readonly mensagem: string;
  readonly regra?: Regra;
  readonly coluna?: string;
  /** Linhas da tabela depois da tentativa (iguais às de antes, se foi recusada). */
  readonly linhas: readonly (readonly Valor[])[];
  /** Chave da linha nova, se entrou. */
  readonly novaChave?: Valor;
}

/** Linha nova plausível de cada tabela do banco de exemplo (a "outra Ana Souza", de Campinas, da lição de chaves). */
const BASE: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  Clientes: { Nome: 'Ana Souza', Email: 'ana.souza@campinas.com', Cidade: 'Campinas', UF: 'SP', Tipo: 'PF', Ativo: '1' },
  Produtos: { Codigo: 'NB-DR16', Nome: 'Notebook DR16', Categoria: 'Notebook', Preco: '4599.00', Estoque: '12', Ativo: '1' },
  Pedidos: { ClienteId: '3', DataPedido: '2026-03-20', Status: 'Aberto', ValorTotal: '1798.00' },
  ItensPedido: { PedidoId: '106', ProdutoId: '1', Quantidade: '1', PrecoUnitario: '3899.00' },
  Pagamentos: { PedidoId: '103', Forma: 'Pix', Valor: '5499.00', Status: 'Pendente', PagoEm: '' },
  OrdensServico: {
    Numero: 'OS-0006', ClienteId: '6', ProdutoId: '4', AssistenciaId: '1', AbertaEm: '2026-03-15', FechadaEm: '', Defeito: 'Não liga',
    Status: 'Aberta', EmGarantia: '1',
  },
  Assistencias: { Nome: 'Reparo Sul', Cidade: 'Porto Alegre', UF: 'RS', Credenciada: '1' },
  Funcionarios: { Nome: 'Bianca Teles', Setor: 'Comercial', Cargo: 'Vendedora', GestorId: '5', AdmitidoEm: '2026-03-02' },
  MovimentosEstoque: { ProdutoId: '3', Tipo: 'Entrada', Quantidade: '20', Data: '2026-03-16' },
};

const numerico = (c: Coluna) => c.tipo === 'int' || c.tipo === 'dec' || c.tipo === 'bit';

/** A coluna da chave é gerada pelo banco (IDENTITY), como no motor: chave primária INT. */
export function chaveGerada(t: Tabela): string | null {
  return t.pk && t.colunas.find((c) => c.nome === t.pk)?.tipo === 'int' ? t.pk : null;
}

/** Valores de uma linha nova válida: a do exemplo da tabela, ou uma cópia da última linha. */
export function valoresBase(t: Tabela): Record<string, string> {
  const base = BASE[t.nome];
  const ultima = t.linhas[t.linhas.length - 1] ?? [];
  const gerada = chaveGerada(t);
  const out: Record<string, string> = {};
  t.colunas.forEach((c, i) => {
    if (c.nome === gerada) out[c.nome] = '';
    else out[c.nome] = base?.[c.nome] ?? (ultima[i] === null || ultima[i] === undefined ? '' : formatar(ultima[i], c.tipo));
  });
  if (!gerada && t.pk) {
    // Chave que não é gerada (ex.: Categoria): a cópia repetiria a chave. Sem exemplo próprio, a linha válida usa um valor novo.
    const pi = t.colunas.findIndex((c) => c.nome === t.pk);
    if (!base?.[t.pk] && pi >= 0) out[t.pk] = t.colunas[pi].tipo === 'texto' ? 'Nova' : String(maiorNumero(t, pi) + 1);
  }
  return out;
}

function maiorNumero(t: Tabela, ci: number): number {
  return t.linhas.reduce((m, l) => (typeof l[ci] === 'number' ? Math.max(m, l[ci] as number) : m), 0);
}

/** As tentativas prontas que fazem sentido para a tabela, na ordem em que as regras aparecem nas lições. */
export function tentativas(t: Tabela, banco: readonly Tabela[]): Tentativa[] {
  const base = valoresBase(t);
  const com = (k: Tentativa['chave'], rotulo: string, mudar: Record<string, string>): Tentativa => ({ chave: k, rotulo, valores: { ...base, ...mudar } });
  const out: Tentativa[] = [com('valida', 'Linha válida', {})];
  const fks = new Set((t.fks ?? []).map((f) => f.coluna));
  const livres = t.colunas.filter((c) => c.nome !== t.pk && !fks.has(c.nome));

  const num = livres.find((c) => c.nome === 'Estoque' || c.nome === 'Quantidade') ?? livres.find((c) => numerico(c) && c.tipo !== 'bit');
  const bit = livres.find((c) => c.tipo === 'bit');
  if (num) out.push(com('tipo', `Texto em ${num.nome}`, { [num.nome]: 'quarenta' }));
  else if (bit) out.push(com('tipo', `Texto em ${bit.nome}`, { [bit.nome]: 'sim' }));

  const curta = livres
    .filter((c) => c.tipo === 'texto')
    .map((c) => ({ c, n: limiteTexto(tipoSql(t.nome, c)) ?? 999 }))
    .sort((a, b) => a.n - b.n)[0];
  if (curta && curta.n <= 20) {
    const v = curta.c.nome === 'UF' ? 'Bahia' : 'TEXTO-COMPRIDO-DEMAIS-PARA-A-COLUNA'.slice(0, curta.n + 6);
    out.push(com('tamanho', `${curta.c.nome} grande demais`, { [curta.c.nome]: v }));
  }

  const obrig = livres.find((c) => !c.nulo && c.tipo === 'texto') ?? livres.find((c) => !c.nulo);
  if (obrig) out.push(com('nulo', `${obrig.nome} vazio (NULL)`, { [obrig.nome]: '' }));

  if (t.pk && t.linhas.length) {
    const pi = t.colunas.findIndex((c) => c.nome === t.pk);
    const repetido = t.linhas[Math.min(2, t.linhas.length - 1)][pi];
    out.push(com('pk', `${t.pk} repetido`, { [t.pk]: formatar(repetido, t.colunas[pi].tipo) }));
  }

  const fk = (t.fks ?? []).find((f) => banco.some((b) => b.nome.toLowerCase() === f.tabela.toLowerCase()));
  if (fk) {
    const pai = banco.find((b) => b.nome.toLowerCase() === fk.tabela.toLowerCase())!;
    const ri = pai.colunas.findIndex((c) => c.nome.toLowerCase() === fk.ref.toLowerCase());
    let v = 99;
    while (pai.linhas.some((l) => l[ri] === v)) v = v * 10 + 9;
    out.push(com('fk', `${fk.coluna} que não existe`, { [fk.coluna]: String(v) }));
  }

  for (const ck of t.checks ?? []) {
    const m = /^\s*(\w+)\s*(>=|>)\s*0\s*$/.exec(ck.expr);
    if (m && t.colunas.some((c) => c.nome === m[1])) {
      out.push(com('check', `${m[1]} negativo`, { [m[1]]: m[1] === 'Preco' ? '-10.00' : '-5' }));
      break;
    }
  }
  return out;
}

/** Valor digitado → literal SQL da coluna. '' e "NULL" viram NULL; número só sem aspas em coluna numérica. */
export function literal(v: string, c: Coluna): string {
  const s = v.trim();
  if (!s || s.toUpperCase() === 'NULL') return 'NULL';
  if (numerico(c) && /^-?\d+(\.\d+)?$/.test(s)) return s;
  return `'${s.replace(/'/g, "''")}'`;
}

/** O INSERT da tentativa. Com chave escolhida à mão numa tabela IDENTITY, liga o IDENTITY_INSERT antes. */
export function montarInsert(t: Tabela, valores: Readonly<Record<string, string>>): { sql: string; colunas: Coluna[] } {
  const gerada = chaveGerada(t);
  const manual = !!gerada && !!valores[gerada]?.trim();
  const colunas = t.colunas.filter((c) => c.nome !== gerada || manual);
  const lista = colunas.map((c) => c.nome).join(', ');
  const vals = colunas.map((c) => literal(valores[c.nome] ?? '', c)).join(', ');
  const insert = `INSERT INTO ${t.nome} (${lista})\nVALUES (${vals});`;
  return { sql: manual ? `SET IDENTITY_INSERT ${t.nome} ON;\n${insert}` : insert, colunas };
}

export function classificar(mensagem: string): Regra {
  if (/truncad/i.test(mensagem)) return 'tamanho';
  if (/PRIMARY KEY/i.test(mensagem)) return 'pk';
  if (/FOREIGN KEY/i.test(mensagem)) return 'fk';
  if (/CHECK/.test(mensagem)) return 'check';
  if (/valor NULL|não aceita NULL/i.test(mensagem)) return 'nulo';
  if (/converter/i.test(mensagem)) return 'tipo';
  return 'outro';
}

/** Primeira coluna da tabela citada na mensagem (a que a regra barrou). */
export function colunaCitada(t: Tabela, mensagem: string): string | undefined {
  let melhor: { nome: string; pos: number } | undefined;
  for (const c of t.colunas) {
    const m = new RegExp(`(^|[^\\w])${c.nome}([^\\w]|$)`).exec(mensagem);
    if (m && (!melhor || m.index < melhor.pos)) melhor = { nome: c.nome, pos: m.index };
  }
  return melhor?.nome;
}

/**
 * Tenta inserir a linha. `banco` é o banco inteiro (as FKs precisam das outras tabelas), com `t` no estado atual.
 */
export function tentarInserir(banco: readonly Tabela[], t: Tabela, valores: Readonly<Record<string, string>>, nomeBanco = 'Daten'): Desfecho {
  const { sql, colunas } = montarInsert(t, valores);
  const recusa = (mensagem: string, regra: Regra, coluna?: string): Desfecho => ({ sql, ok: false, mensagem, regra, coluna, linhas: t.linhas });

  // Tamanho do texto: o SQL Server recusa o que não cabe no VARCHAR(n).
  for (const c of colunas) {
    const v = (valores[c.nome] ?? '').trim();
    const lim = c.tipo === 'texto' ? limiteTexto(tipoSql(t.nome, c)) : null;
    if (lim !== null && v && v.toUpperCase() !== 'NULL' && v.length > lim) {
      return recusa(
        `Dados de cadeia de caracteres seriam truncados na tabela '${nomeBanco}.dbo.${t.nome}', coluna '${c.nome}' (${tipoSql(t.nome, c)}). Valor truncado: '${v.slice(0, lim)}'.`,
        'tamanho',
        c.nome,
      );
    }
  }

  const gerada = chaveGerada(t);
  const manual = !!gerada && !!valores[gerada]?.trim();
  // IDENTITY_INSERT ligado: no motor, a chave deixa de ser gerada (tipo decimal) e a PK continua conferida.
  const alvo: Tabela = manual ? { ...t, colunas: t.colunas.map((c) => (c.nome === gerada ? { ...c, tipo: 'dec' } : c)) } : t;
  const tabelas = [...banco.filter((b) => b.nome.toLowerCase() !== t.nome.toLowerCase()), alvo];
  const motor = new Motor(tabelas);
  const ex = motor.executar(sql.replace(/^SET IDENTITY_INSERT[^;]*;\s*/i, ''));
  const r = ex.resultados[ex.resultados.length - 1];
  const erro = ex.erro ?? (r && r.k === 'mensagem' && r.erro ? r.mensagem : undefined);
  if (erro) {
    const regra = classificar(erro);
    return recusa(erro, regra, colunaCitada(t, erro));
  }
  const depois = motor.tabela(t.nome)?.linhas ?? t.linhas;
  const nova = depois[depois.length - 1];
  const pi = t.pk ? t.colunas.findIndex((c) => c.nome === t.pk) : 0;
  return {
    sql,
    ok: true,
    mensagem: '(1 linha afetada)',
    linhas: depois.map((l) => l.map((v, i) => (manual && t.colunas[i].nome === gerada && typeof v === 'number' ? Math.round(v) : v))),
    novaChave: nova ? nova[Math.max(0, pi)] : undefined,
  };
}

/** O que cada regra protege, em uma frase (aparece quando ela barra ou deixa passar). */
export const REGRAS: readonly { readonly chave: Regra; readonly nome: string; readonly texto: string }[] = [
  { chave: 'tipo', nome: 'Tipo', texto: 'A coluna só aceita o tipo declarado: em INT, "quarenta" não é número.' },
  { chave: 'tamanho', nome: 'Tamanho', texto: 'VARCHAR(n) aceita até n caracteres. O que não cabe é recusado, não cortado.' },
  { chave: 'nulo', nome: 'NOT NULL', texto: 'Coluna obrigatória: a linha não entra sem esse valor.' },
  { chave: 'pk', nome: 'Chave primária', texto: 'Cada valor da chave identifica uma linha só: repetir é recusado.' },
  { chave: 'fk', nome: 'Chave estrangeira', texto: 'A ligação precisa apontar para uma linha que existe na outra tabela.' },
  { chave: 'check', nome: 'CHECK', texto: 'Uma condição que todo valor precisa cumprir, como Preco > 0.' },
];
