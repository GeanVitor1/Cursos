/**
 * Motor de SQL das cenas: interpreta um subconjunto fiel de T-SQL (SQL Server) sobre o banco de exemplo, no
 * navegador, e registra o RASTRO de cada etapa lógica da consulta (FROM → JOIN → WHERE → GROUP BY → HAVING →
 * SELECT → DISTINCT → ORDER BY → TOP) para a cena animar o que o banco faz com as linhas.
 *
 * Não é um banco: é uma ferramenta de ensino. O que ele aceita (e as mensagens de erro, em português, no estilo
 * do SQL Server) foi escolhido para a trilha de SQL. Fidelidade que importa para a aula:
 * - lógica de três valores com NULL (WHERE só deixa passar TRUE; = NULL nunca é verdadeiro);
 * - divisão inteira entre inteiros (7 / 2 = 3) e AVG de inteiros truncado;
 * - texto comparado sem diferenciar maiúsculas (collation CI_AS);
 * - GETDATE() fixo em 2026-03-15 14:32:07.153 (o "hoje" das lições);
 * - DATE × DATETIME: '2026-03-15' não é igual a '2026-03-15 14:32';
 * - chave primária, NOT NULL e chaves estrangeiras conferidas em INSERT, UPDATE e DELETE.
 */
import { type Coluna, type Tabela, type TipoColuna, type Valor, formatar } from './banco';

export class ErroSql extends Error {}
/** Precedência de tipos do SQL Server (do menor para o maior), no que o motor distingue. */
const PRECEDENCIA: readonly TipoColuna[] = ['texto', 'bit', 'int', 'dec', 'data', 'datahora'];
/** Palavras que só continuam um comando: começando um, a consulta está fora de ordem. */
const CLAUSULAS_SOLTAS = ['WHERE', 'FROM', 'GROUP', 'HAVING', 'ORDER', 'OFFSET', 'FETCH', 'ON', 'JOIN', 'INNER', 'LEFT', 'RIGHT', 'FULL', 'AND', 'OR', 'VALUES', 'AS', 'UNION', 'EXCEPT', 'INTERSECT'];
/** Erro 1033 do SQL Server: ORDER BY numa consulta interna, sem TOP nem OFFSET. */
const ERRO_ORDEM_INTERNA = 'A cláusula ORDER BY não é válida em views, funções inline, tabelas derivadas, subconsultas e CTEs, a menos que TOP ou OFFSET também seja usado.';
/**
 * Violação de restrição (PRIMARY KEY, NOT NULL, FOREIGN KEY, CHECK). Como no SQL Server sem XACT_ABORT, ela
 * cancela só o comando que falhou: o script continua no próximo.
 */
export class ErroRestricao extends ErroSql {}

// ---------------------------------------------------------------------------------------------------------------
// Léxico
// ---------------------------------------------------------------------------------------------------------------

type TipoToken = 'id' | 'qid' | 'num' | 'str' | 'op' | 'var' | 'fim';
interface Token {
  readonly t: TipoToken;
  readonly v: string;
  readonly ini: number;
  readonly fim: number;
}

function tokenizar(sql: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const ch = sql[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '-' && sql[i + 1] === '-') {
      while (i < n && sql[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && sql[i + 1] === '*') {
      const f = sql.indexOf('*/', i + 2);
      i = f < 0 ? n : f + 2;
      continue;
    }
    const ini = i;
    if ((ch === 'N' || ch === 'n') && sql[i + 1] === "'") i++;
    if (sql[i] === "'") {
      let s = '';
      i++;
      for (;;) {
        if (i >= n) throw new ErroSql("Texto sem a aspa simples de fechamento (').");
        if (sql[i] === "'") {
          if (sql[i + 1] === "'") {
            s += "'";
            i += 2;
            continue;
          }
          i++;
          break;
        }
        s += sql[i++];
      }
      out.push({ t: 'str', v: s, ini, fim: i });
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(sql[i + 1] ?? ''))) {
      while (i < n && /[0-9.]/.test(sql[i])) i++;
      // Notação científica (0.1E0) é FLOAT: aproximado, como no SQL Server.
      if ((sql[i] === 'E' || sql[i] === 'e') && /[-+0-9]/.test(sql[i + 1] ?? '')) {
        i += 2;
        while (i < n && /[0-9]/.test(sql[i])) i++;
      }
      out.push({ t: 'num', v: sql.slice(ini, i), ini, fim: i });
      continue;
    }
    if (ch === '[') {
      const f = sql.indexOf(']', i);
      if (f < 0) throw new ErroSql('Nome entre colchetes sem o ] de fechamento.');
      out.push({ t: 'qid', v: sql.slice(i + 1, f), ini, fim: f + 1 });
      i = f + 1;
      continue;
    }
    if (ch === '"') {
      const f = sql.indexOf('"', i + 1);
      if (f < 0) throw new ErroSql('Nome entre aspas duplas sem a aspa de fechamento.');
      out.push({ t: 'qid', v: sql.slice(i + 1, f), ini, fim: f + 1 });
      i = f + 1;
      continue;
    }
    if (ch === '@') {
      i++;
      while (i < n && /[\w@#$]/.test(sql[i])) i++;
      out.push({ t: 'var', v: sql.slice(ini, i), ini, fim: i });
      continue;
    }
    if (/[A-Za-z_À-ſ#]/.test(ch)) {
      while (i < n && /[\wÀ-ſ#$]/.test(sql[i])) i++;
      out.push({ t: 'id', v: sql.slice(ini, i), ini, fim: i });
      continue;
    }
    const dois = sql.slice(i, i + 2);
    if (['<=', '>=', '<>', '!=', '!<', '!>'].includes(dois)) {
      out.push({ t: 'op', v: dois === '!=' ? '<>' : dois, ini, fim: i + 2 });
      i += 2;
      continue;
    }
    if ('=<>+-*/%(),.;'.includes(ch)) {
      out.push({ t: 'op', v: ch, ini, fim: i + 1 });
      i++;
      continue;
    }
    throw new ErroSql(`Caractere inesperado: "${ch}".`);
  }
  out.push({ t: 'fim', v: '', ini: n, fim: n });
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Árvore
// ---------------------------------------------------------------------------------------------------------------

export type Expr =
  | { readonly k: 'lit'; readonly v: Valor; readonly dec?: boolean; readonly flutuante?: boolean; readonly escala?: number }
  | { readonly k: 'col'; readonly tabela?: string; readonly nome: string }
  | { readonly k: 'estrela'; readonly tabela?: string }
  | { readonly k: 'bin'; readonly op: string; readonly a: Expr; readonly b: Expr }
  | { readonly k: 'not'; readonly e: Expr }
  | { readonly k: 'neg'; readonly e: Expr }
  | { readonly k: 'func'; readonly nome: string; readonly args: readonly Expr[]; readonly distinct?: boolean; readonly over?: Over }
  | { readonly k: 'case'; readonly base?: Expr; readonly quando: readonly { se: Expr; entao: Expr }[]; readonly senao?: Expr }
  | { readonly k: 'in'; readonly e: Expr; readonly lista?: readonly Expr[]; readonly sub?: Consulta; readonly neg: boolean }
  | { readonly k: 'between'; readonly e: Expr; readonly a: Expr; readonly b: Expr; readonly neg: boolean }
  | { readonly k: 'like'; readonly e: Expr; readonly padrao: Expr; readonly neg: boolean }
  | { readonly k: 'isnull'; readonly e: Expr; readonly neg: boolean }
  | { readonly k: 'exists'; readonly sub: Consulta }
  | { readonly k: 'sub'; readonly sub: Consulta }
  | { readonly k: 'cast'; readonly e: Expr; readonly tipo: string; readonly tentativa: boolean; readonly estilo?: Expr }
  /** Variável (@Preco, @@ROWCOUNT), com o tipo declarado quando se sabe. */
  | { readonly k: 'var'; readonly nome: string; readonly tipo?: string }
  /** Function escalar criada com CREATE FUNCTION (dbo.fn_X(...)). */
  | { readonly k: 'fnu'; readonly nome: string; readonly args: readonly Expr[] };

export interface Over {
  readonly particao: readonly Expr[];
  readonly ordem: readonly ItemOrdem[];
}
export interface ItemOrdem {
  readonly e: Expr;
  readonly desc: boolean;
}
export interface ItemSel {
  readonly e: Expr;
  readonly alias?: string;
  readonly texto: string;
}
export type Fonte =
  | { readonly k: 'tabela'; readonly nome: string; readonly alias?: string }
  | { readonly k: 'sub'; readonly q: Consulta; readonly alias: string }
  /** Construtor de tabela: FROM (VALUES ('12'), ('abc')) AS P(Valor). */
  | { readonly k: 'valores'; readonly linhas: readonly (readonly Expr[])[]; readonly alias: string; readonly colunas: readonly string[] }
  | { readonly k: 'fn'; readonly nome: string; readonly args: readonly Expr[]; readonly alias: string };
export interface Juncao {
  readonly tipo: 'INNER' | 'LEFT' | 'RIGHT' | 'FULL' | 'CROSS';
  readonly fonte: Fonte;
  readonly on?: Expr;
  readonly texto: string;
}
export interface Nucleo {
  readonly k: 'nucleo';
  readonly distinct: boolean;
  readonly top?: { readonly n: Expr; readonly pct: boolean; readonly ties: boolean; readonly texto: string };
  readonly itens: readonly ItemSel[];
  readonly from?: Fonte;
  readonly joins: readonly Juncao[];
  readonly where?: Expr;
  readonly whereTexto?: string;
  readonly groupBy: readonly Expr[];
  readonly groupTexto?: string;
  readonly having?: Expr;
  readonly havingTexto?: string;
}
export type Corpo = Nucleo | { readonly k: 'conj'; readonly op: 'UNION' | 'UNION ALL' | 'EXCEPT' | 'INTERSECT'; readonly a: Corpo; readonly b: Corpo };
export interface Consulta {
  readonly com: readonly { readonly nome: string; readonly colunas?: readonly string[]; readonly q: Consulta }[];
  readonly corpo: Corpo;
  readonly ordem: readonly ItemOrdem[];
  readonly ordemTexto?: string;
  readonly offset?: Expr;
  readonly fetch?: Expr;
  readonly paginaTexto?: string;
}

export type Comando =
  | { readonly k: 'select'; readonly q: Consulta; readonly texto: string }
  | { readonly k: 'insert'; readonly tabela: string; readonly colunas?: readonly string[]; readonly valores?: readonly (readonly Expr[])[]; readonly q?: Consulta; readonly texto: string }
  | { readonly k: 'update'; readonly alvo: string; readonly sets: readonly { col: string; e: Expr }[]; readonly from?: Fonte; readonly joins: readonly Juncao[]; readonly where?: Expr; readonly texto: string }
  | { readonly k: 'delete'; readonly alvo: string; readonly from?: Fonte; readonly joins: readonly Juncao[]; readonly where?: Expr; readonly texto: string }
  | { readonly k: 'tran'; readonly acao: 'BEGIN' | 'COMMIT' | 'ROLLBACK'; readonly texto: string }
  | { readonly k: 'view'; readonly nome: string; readonly q: Consulta; readonly texto: string }
  | {
      readonly k: 'funcao';
      readonly nome: string;
      readonly params: readonly { readonly nome: string; readonly tipo: string }[];
      /** Function escalar: tipo devolvido e a expressão do RETURN. */
      readonly retorno?: string;
      readonly corpo?: Expr;
      /** Function de tabela (inline): a consulta do RETURN. */
      readonly q?: Consulta;
      readonly texto: string;
    }
  | { readonly k: 'outro'; readonly texto: string };

const RESERVADAS = new Set(
  ('SELECT FROM WHERE GROUP ORDER HAVING JOIN INNER LEFT RIGHT FULL CROSS OUTER ON UNION EXCEPT INTERSECT AS AND OR NOT ' +
    'TOP DISTINCT BY OFFSET FETCH WHEN THEN ELSE END CASE IN IS NULL LIKE BETWEEN EXISTS SET VALUES INTO OVER PARTITION ' +
    'ASC DESC WITH LIMIT INSERT UPDATE DELETE BEGIN COMMIT ROLLBACK CREATE ALL ROWS ONLY NEXT GO').split(' '),
);

const AGREGADAS = new Set(['COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'STRING_AGG', 'COUNT_BIG']);
/** Funções cujo 1º argumento é a parte da data (DAY, MONTH...), não uma coluna. */
const COM_PARTE = new Set(['DATEDIFF', 'DATEADD', 'DATEPART', 'DATENAME']);
const JANELA = new Set(['ROW_NUMBER', 'RANK', 'DENSE_RANK', 'NTILE', 'LAG', 'LEAD', 'FIRST_VALUE', 'LAST_VALUE']);

// ---------------------------------------------------------------------------------------------------------------
// Sintaxe
// ---------------------------------------------------------------------------------------------------------------

class Analisador {
  private p = 0;
  /** Parâmetros da function sendo lida (nome → tipo), para tipar @variáveis do corpo. */
  private tiposVar?: Map<string, string>;
  constructor(
    private readonly sql: string,
    private readonly tk: Token[],
  ) {}

  private get atual(): Token {
    return this.tk[this.p];
  }
  private olhar(d = 0): Token {
    return this.tk[Math.min(this.p + d, this.tk.length - 1)];
  }
  private eh(...pal: string[]): boolean {
    const t = this.atual;
    return t.t === 'id' && pal.includes(t.v.toUpperCase());
  }
  private ehOp(v: string): boolean {
    return this.atual.t === 'op' && this.atual.v === v;
  }
  private aceitar(...pal: string[]): boolean {
    if (this.eh(...pal)) {
      this.p++;
      return true;
    }
    return false;
  }
  private aceitarOp(v: string): boolean {
    if (this.ehOp(v)) {
      this.p++;
      return true;
    }
    return false;
  }
  private exigir(pal: string): void {
    if (!this.aceitar(pal)) throw this.erro(`Esperava ${pal}`);
  }
  private exigirOp(v: string): void {
    if (!this.aceitarOp(v)) throw this.erro(`Esperava "${v}"`);
  }
  private erro(msg: string): ErroSql {
    const t = this.atual;
    return new ErroSql(t.t === 'fim' ? `${msg}, mas a consulta terminou.` : `${msg} perto de "${t.v || this.sql.slice(t.ini, t.fim)}".`);
  }
  private texto(ini: number): string {
    const fim = this.tk[this.p - 1]?.fim ?? ini;
    return this.sql.slice(ini, fim).trim();
  }
  private nome(): string {
    const t = this.atual;
    if (t.t === 'qid' || (t.t === 'id' && !RESERVADAS.has(t.v.toUpperCase()))) {
      this.p++;
      return t.v;
    }
    throw this.erro('Esperava um nome');
  }
  /** Nome possivelmente qualificado (dbo.Clientes → Clientes). */
  private nomeObjeto(): string {
    let n = this.nome();
    while (this.aceitarOp('.')) n = this.nome();
    return n;
  }

  script(): Comando[] {
    const out: Comando[] = [];
    // O comando anterior terminou com ";" (ou GO)? Sem isso, o WITH de uma CTE é lido como continuação dele.
    let separado = true;
    while (this.atual.t !== 'fim') {
      if (this.aceitarOp(';') || this.aceitar('GO')) {
        separado = true;
        continue;
      }
      if (this.eh('WITH') && !separado) {
        throw new ErroSql('Sintaxe incorreta perto de "WITH". Se este comando é uma CTE, o comando anterior precisa terminar com ponto e vírgula (;).');
      }
      out.push(this.comando());
      separado = false;
    }
    return out;
  }

  private comando(): Comando {
    const ini = this.atual.ini;
    // CREATE OR ALTER VIEW/FUNCTION: na cena, igual a CREATE.
    if (this.eh('CREATE') && this.olhar(1).v.toUpperCase() === 'OR' && this.olhar(2).v.toUpperCase() === 'ALTER') this.p += 2;
    if (this.eh('SELECT', 'WITH') || this.ehOp('(')) {
      const q = this.consulta();
      return { k: 'select', q, texto: this.texto(ini) };
    }
    if (this.aceitar('INSERT')) {
      this.aceitar('INTO');
      const tabela = this.nomeObjeto();
      let colunas: string[] | undefined;
      if (this.ehOp('(') && !(this.olhar(1).t === 'id' && this.olhar(1).v.toUpperCase() === 'SELECT')) {
        this.p++;
        colunas = [this.nome()];
        while (this.aceitarOp(',')) colunas.push(this.nome());
        this.exigirOp(')');
      }
      if (this.aceitar('VALUES')) {
        const valores: Expr[][] = [];
        do {
          this.exigirOp('(');
          const linha = [this.expr()];
          while (this.aceitarOp(',')) linha.push(this.expr());
          this.exigirOp(')');
          valores.push(linha);
        } while (this.aceitarOp(','));
        return { k: 'insert', tabela, colunas, valores, texto: this.texto(ini) };
      }
      const q = this.consulta();
      return { k: 'insert', tabela, colunas, q, texto: this.texto(ini) };
    }
    if (this.aceitar('UPDATE')) {
      const alvo = this.nomeObjeto();
      this.exigir('SET');
      const sets: { col: string; e: Expr }[] = [];
      do {
        let col = this.nome();
        if (this.aceitarOp('.')) col = this.nome();
        this.exigirOp('=');
        sets.push({ col, e: this.expr() });
      } while (this.aceitarOp(','));
      let from: Fonte | undefined;
      let joins: Juncao[] = [];
      if (this.aceitar('FROM')) ({ from, joins } = this.fromCompleto());
      const where = this.aceitar('WHERE') ? this.expr() : undefined;
      return { k: 'update', alvo, sets, from, joins, where, texto: this.texto(ini) };
    }
    if (this.aceitar('DELETE')) {
      this.aceitar('FROM');
      const alvo = this.nomeObjeto();
      let from: Fonte | undefined;
      let joins: Juncao[] = [];
      if (this.aceitar('FROM')) ({ from, joins } = this.fromCompleto());
      const where = this.aceitar('WHERE') ? this.expr() : undefined;
      return { k: 'delete', alvo, from, joins, where, texto: this.texto(ini) };
    }
    if (this.eh('BEGIN') || this.eh('COMMIT') || this.eh('ROLLBACK')) {
      const acao = this.atual.v.toUpperCase() as 'BEGIN' | 'COMMIT' | 'ROLLBACK';
      this.p++;
      this.aceitar('TRAN', 'TRANSACTION', 'WORK');
      if (this.atual.t === 'id' && !RESERVADAS.has(this.atual.v.toUpperCase())) this.p++;
      return { k: 'tran', acao, texto: this.texto(ini) };
    }
    if (this.eh('CREATE', 'ALTER') && this.olhar(1).t === 'id' && this.olhar(1).v.toUpperCase() === 'VIEW') {
      this.p += 2;
      const nome = this.nomeObjeto();
      this.exigir('AS');
      const q = this.interna();
      return { k: 'view', nome, q, texto: this.texto(ini) };
    }
    if (this.eh('CREATE', 'ALTER') && this.olhar(1).t === 'id' && this.olhar(1).v.toUpperCase() === 'FUNCTION') {
      this.p += 2;
      const nome = this.nomeObjeto();
      this.exigirOp('(');
      const params: { nome: string; tipo: string }[] = [];
      if (!this.ehOp(')')) {
        do {
          const v = this.atual;
          if (v.t !== 'var') throw this.erro('Esperava um parâmetro (@Nome TIPO)');
          this.p++;
          params.push({ nome: v.v, tipo: this.tipoDado() });
        } while (this.aceitarOp(','));
      }
      this.exigirOp(')');
      this.exigir('RETURNS');
      this.tiposVar = new Map(params.map((x) => [x.nome.toLowerCase(), x.tipo]));
      try {
        if (this.aceitar('TABLE')) {
          this.exigir('AS');
          this.exigir('RETURN');
          const paren = this.aceitarOp('(');
          const q = this.interna();
          if (paren) this.exigirOp(')');
          return { k: 'funcao', nome, params, q, texto: this.texto(ini) };
        }
        const retorno = this.tipoDado();
        this.exigir('AS');
        const bloco = this.aceitar('BEGIN');
        this.exigir('RETURN');
        const corpo = this.expr();
        this.aceitarOp(';');
        if (bloco) this.exigir('END');
        return { k: 'funcao', nome, params, retorno, corpo, texto: this.texto(ini) };
      } finally {
        this.tiposVar = undefined;
      }
    }
    // Cláusula fora do lugar (ORDER BY antes do WHERE, WHERE depois do GROUP BY...): sobra um pedaço que não
    // começa comando nenhum. O SQL Server recusa o lote inteiro.
    if (this.eh(...CLAUSULAS_SOLTAS)) throw this.erro(`Sintaxe incorreta: ${this.atual.v.toUpperCase()} fora do lugar. A ordem é SELECT, FROM, WHERE, GROUP BY, HAVING, ORDER BY`);
    // Outros comandos (CREATE INDEX, PRINT...): a cena só registra, sem executar.
    while (this.atual.t !== 'fim' && !this.ehOp(';') && !this.eh('GO')) this.p++;
    return { k: 'outro', texto: this.texto(ini) };
  }

  consulta(): Consulta {
    const com: { nome: string; colunas?: string[]; q: Consulta }[] = [];
    if (this.aceitar('WITH')) {
      do {
        const nome = this.nome();
        let colunas: string[] | undefined;
        if (this.aceitarOp('(')) {
          colunas = [this.nome()];
          while (this.aceitarOp(',')) colunas.push(this.nome());
          this.exigirOp(')');
        }
        this.exigir('AS');
        this.exigirOp('(');
        const q = this.interna();
        this.exigirOp(')');
        com.push({ nome, colunas, q });
      } while (this.aceitarOp(','));
    }
    const corpo = this.corpo();
    let ordem: ItemOrdem[] = [];
    let ordemTexto: string | undefined;
    let offset: Expr | undefined;
    let fetch: Expr | undefined;
    let paginaTexto: string | undefined;
    if (this.eh('ORDER')) {
      const ini = this.atual.ini;
      this.p++;
      this.exigir('BY');
      ordem = this.listaOrdem();
      ordemTexto = this.texto(ini);
      if (this.eh('OFFSET')) {
        const iniP = this.atual.ini;
        this.p++;
        offset = this.expr();
        this.aceitar('ROWS', 'ROW');
        if (this.aceitar('FETCH')) {
          this.aceitar('NEXT', 'FIRST');
          fetch = this.expr();
          this.aceitar('ROWS', 'ROW');
          this.exigir('ONLY');
        }
        paginaTexto = this.texto(iniP);
      }
    }
    if (this.eh('LIMIT')) throw this.erro('LIMIT é do MySQL e do PostgreSQL. No SQL Server, use TOP ou OFFSET ... FETCH');
    if (this.eh('OFFSET')) throw this.erro('Sintaxe incorreta: OFFSET ... FETCH só existe depois de um ORDER BY');
    // ORDER BY na primeira consulta de um UNION: o SQL Server para no UNION, que não pode vir depois do ORDER BY.
    if (ordem.length && this.eh('UNION', 'EXCEPT', 'INTERSECT')) {
      throw new ErroSql(`Sintaxe incorreta perto de "${this.atual.v.toUpperCase()}". Com UNION, EXCEPT ou INTERSECT, o ORDER BY vai uma vez só, no fim, depois da última consulta.`);
    }
    return { com, corpo, ordem, ordemTexto, offset, fetch, paginaTexto };
  }

  /**
   * Consulta interna (CTE, tabela derivada, subconsulta, view, function de tabela): ORDER BY só vale com TOP ou
   * OFFSET, que dão a ele uma função (escolher as linhas). Sem eles, a ordem de dentro não garante a de fora.
   */
  private interna(): Consulta {
    const q = this.consulta();
    if (q.ordem.length && q.offset === undefined && !(q.corpo.k === 'nucleo' && q.corpo.top)) throw new ErroSql(ERRO_ORDEM_INTERNA);
    return q;
  }

  private listaOrdem(): ItemOrdem[] {
    const out: ItemOrdem[] = [];
    do {
      const e = this.expr();
      const desc = this.aceitar('DESC');
      if (!desc) this.aceitar('ASC');
      out.push({ e, desc });
    } while (this.aceitarOp(','));
    return out;
  }

  private corpo(): Corpo {
    let a: Corpo = this.termoConj();
    for (;;) {
      let op: 'UNION' | 'UNION ALL' | 'EXCEPT' | 'INTERSECT' | null = null;
      if (this.aceitar('UNION')) op = this.aceitar('ALL') ? 'UNION ALL' : 'UNION';
      else if (this.aceitar('EXCEPT')) op = 'EXCEPT';
      else if (this.aceitar('INTERSECT')) op = 'INTERSECT';
      if (!op) return a;
      a = { k: 'conj', op, a, b: this.termoConj() };
    }
  }

  private termoConj(): Corpo {
    if (this.aceitarOp('(')) {
      const q = this.consulta();
      this.exigirOp(')');
      return q.corpo;
    }
    return this.nucleo();
  }

  private nucleo(): Nucleo {
    this.exigir('SELECT');
    const distinct = this.aceitar('DISTINCT');
    this.aceitar('ALL');
    let top: Nucleo['top'];
    if (this.eh('TOP')) {
      const ini = this.atual.ini;
      this.p++;
      const paren = this.aceitarOp('(');
      const n = paren ? this.expr() : this.primario();
      if (paren) this.exigirOp(')');
      const pct = this.aceitar('PERCENT');
      const ties = this.aceitar('WITH') ? (this.exigir('TIES'), true) : false;
      top = { n, pct, ties, texto: this.texto(ini) };
    }
    const itens: ItemSel[] = [];
    do {
      const ini = this.atual.ini;
      // alias = expr (estilo T-SQL)
      if ((this.atual.t === 'id' || this.atual.t === 'qid') && this.olhar(1).t === 'op' && this.olhar(1).v === '=' && !RESERVADAS.has(this.atual.v.toUpperCase())) {
        const alias = this.nome();
        this.p++;
        const e = this.expr();
        itens.push({ e, alias, texto: this.texto(ini) });
        continue;
      }
      const e = this.expr(true);
      let alias: string | undefined;
      if (this.aceitar('AS')) alias = this.atual.t === 'str' ? this.tk[this.p++].v : this.nome();
      else if (this.atual.t === 'qid' || this.atual.t === 'str' || (this.atual.t === 'id' && !RESERVADAS.has(this.atual.v.toUpperCase()))) alias = this.tk[this.p++].v;
      itens.push({ e, alias, texto: this.texto(ini) });
    } while (this.aceitarOp(','));
    if (this.eh('INTO')) throw this.erro('SELECT INTO não é usado nesta cena');
    let from: Fonte | undefined;
    let joins: Juncao[] = [];
    if (this.aceitar('FROM')) ({ from, joins } = this.fromCompleto());
    let where: Expr | undefined;
    let whereTexto: string | undefined;
    if (this.eh('WHERE')) {
      const ini = this.atual.ini;
      this.p++;
      where = this.expr();
      whereTexto = this.texto(ini);
    }
    const groupBy: Expr[] = [];
    let groupTexto: string | undefined;
    if (this.eh('GROUP')) {
      const ini = this.atual.ini;
      this.p++;
      this.exigir('BY');
      do groupBy.push(this.expr());
      while (this.aceitarOp(','));
      groupTexto = this.texto(ini);
    }
    let having: Expr | undefined;
    let havingTexto: string | undefined;
    if (this.eh('HAVING')) {
      const ini = this.atual.ini;
      this.p++;
      having = this.expr();
      havingTexto = this.texto(ini);
    }
    return { k: 'nucleo', distinct, top, itens, from, joins, where, whereTexto, groupBy, groupTexto, having, havingTexto };
  }

  private fromCompleto(): { from: Fonte; joins: Juncao[] } {
    const from = this.fonte();
    const joins: Juncao[] = [];
    for (;;) {
      const ini = this.atual.ini;
      if (this.aceitarOp(',')) {
        joins.push({ tipo: 'CROSS', fonte: this.fonte(), texto: this.texto(ini) });
        continue;
      }
      let tipo: Juncao['tipo'] | null = null;
      if (this.aceitar('JOIN')) tipo = 'INNER';
      else if (this.aceitar('INNER')) {
        this.exigir('JOIN');
        tipo = 'INNER';
      } else if (this.aceitar('LEFT')) {
        this.aceitar('OUTER');
        this.exigir('JOIN');
        tipo = 'LEFT';
      } else if (this.aceitar('RIGHT')) {
        this.aceitar('OUTER');
        this.exigir('JOIN');
        tipo = 'RIGHT';
      } else if (this.aceitar('FULL')) {
        this.aceitar('OUTER');
        this.exigir('JOIN');
        tipo = 'FULL';
      } else if (this.aceitar('CROSS')) {
        this.exigir('JOIN');
        tipo = 'CROSS';
      }
      if (!tipo) return { from, joins };
      const fonte = this.fonte();
      let on: Expr | undefined;
      if (tipo !== 'CROSS') {
        this.exigir('ON');
        on = this.expr();
      }
      joins.push({ tipo, fonte, on, texto: this.texto(ini) });
    }
  }

  private fonte(): Fonte {
    if (this.aceitarOp('(')) {
      if (this.aceitar('VALUES')) {
        // Construtor de tabela: (VALUES (...), (...)) AS Nome(Coluna, ...). A lista de colunas é obrigatória.
        const linhas: Expr[][] = [];
        do {
          this.exigirOp('(');
          const linha = [this.expr()];
          while (this.aceitarOp(',')) linha.push(this.expr());
          this.exigirOp(')');
          linhas.push(linha);
        } while (this.aceitarOp(','));
        this.exigirOp(')');
        this.aceitar('AS');
        const alias = this.nome();
        if (!this.aceitarOp('(')) throw new ErroSql(`Nenhum nome de coluna foi especificado para a coluna 1 de '${alias}'.`);
        const colunas = [this.nome()];
        while (this.aceitarOp(',')) colunas.push(this.nome());
        this.exigirOp(')');
        return { k: 'valores', linhas, alias, colunas };
      }
      const q = this.interna();
      this.exigirOp(')');
      this.aceitar('AS');
      return { k: 'sub', q, alias: this.nome() };
    }
    const nome = this.nomeObjeto();
    let args: Expr[] | undefined;
    if (this.aceitarOp('(')) {
      // Function de tabela: FROM dbo.fn_X(1)
      args = [];
      if (!this.ehOp(')')) do args.push(this.expr()); while (this.aceitarOp(','));
      this.exigirOp(')');
    }
    let alias: string | undefined;
    if (this.aceitar('AS')) alias = this.nome();
    else if (this.atual.t === 'qid' || (this.atual.t === 'id' && !RESERVADAS.has(this.atual.v.toUpperCase()))) alias = this.nome();
    if (this.eh('WITH') && this.olhar(1).t === 'op' && this.olhar(1).v === '(') {
      // dica de tabela: WITH (NOLOCK) etc. A cena ignora.
      this.p++;
      while (!this.aceitarOp(')')) this.p++;
    }
    if (args) return { k: 'fn', nome, args, alias: alias ?? nome };
    return { k: 'tabela', nome, alias };
  }

  // Expressões, da menor para a maior precedência.
  expr(permitirEstrela = false): Expr {
    if (permitirEstrela && this.ehOp('*')) {
      this.p++;
      return { k: 'estrela' };
    }
    if (permitirEstrela && (this.atual.t === 'id' || this.atual.t === 'qid') && this.olhar(1).v === '.' && this.olhar(2).v === '*') {
      const tabela = this.atual.v;
      this.p += 3;
      return { k: 'estrela', tabela };
    }
    return this.ou();
  }
  private ou(): Expr {
    let a = this.e();
    while (this.aceitar('OR')) a = { k: 'bin', op: 'OR', a, b: this.e() };
    return a;
  }
  private e(): Expr {
    let a = this.nao();
    while (this.aceitar('AND')) a = { k: 'bin', op: 'AND', a, b: this.nao() };
    return a;
  }
  private nao(): Expr {
    if (this.aceitar('NOT')) return { k: 'not', e: this.nao() };
    return this.comparacao();
  }
  private comparacao(): Expr {
    if (this.aceitar('EXISTS')) {
      this.exigirOp('(');
      const sub = this.interna();
      this.exigirOp(')');
      return { k: 'exists', sub };
    }
    const a = this.soma();
    if (this.atual.t === 'op' && ['=', '<>', '<', '>', '<=', '>=', '!<', '!>'].includes(this.atual.v)) {
      const op = this.tk[this.p++].v;
      if ((this.eh('ALL', 'ANY', 'SOME')) && this.olhar(1).v === '(') throw this.erro('ALL/ANY não são usados nesta cena; use IN ou EXISTS');
      return { k: 'bin', op: op === '!<' ? '>=' : op === '!>' ? '<=' : op, a, b: this.soma() };
    }
    const neg = this.aceitar('NOT');
    if (this.aceitar('IN')) {
      this.exigirOp('(');
      if (this.eh('SELECT', 'WITH')) {
        const sub = this.interna();
        this.exigirOp(')');
        return { k: 'in', e: a, sub, neg };
      }
      const lista = [this.expr()];
      while (this.aceitarOp(',')) lista.push(this.expr());
      this.exigirOp(')');
      return { k: 'in', e: a, lista, neg };
    }
    if (this.aceitar('BETWEEN')) {
      const x = this.soma();
      this.exigir('AND');
      return { k: 'between', e: a, a: x, b: this.soma(), neg };
    }
    if (this.aceitar('LIKE')) return { k: 'like', e: a, padrao: this.soma(), neg };
    if (neg) throw this.erro('Depois de NOT, esperava IN, BETWEEN ou LIKE');
    if (this.aceitar('IS')) {
      const n = this.aceitar('NOT');
      this.exigir('NULL');
      return { k: 'isnull', e: a, neg: n };
    }
    return a;
  }
  private soma(): Expr {
    let a = this.produto();
    while (this.ehOp('+') || this.ehOp('-')) {
      const op = this.tk[this.p++].v;
      a = { k: 'bin', op, a, b: this.produto() };
    }
    return a;
  }
  private produto(): Expr {
    let a = this.unario();
    while (this.ehOp('*') || this.ehOp('/') || this.ehOp('%')) {
      const op = this.tk[this.p++].v;
      a = { k: 'bin', op, a, b: this.unario() };
    }
    return a;
  }
  private unario(): Expr {
    if (this.aceitarOp('-')) {
      const e = this.unario();
      return e.k === 'lit' && typeof e.v === 'number' ? { ...e, v: -e.v } : { k: 'neg', e };
    }
    if (this.aceitarOp('+')) return this.unario();
    return this.primario();
  }
  primario(): Expr {
    const t = this.atual;
    if (t.t === 'num') {
      this.p++;
      return { k: 'lit', v: Number(t.v), dec: t.v.includes('.'), flutuante: /e/i.test(t.v), escala: t.v.includes('.') ? t.v.split('.')[1].replace(/e.*/i, '').length : undefined };
    }
    if (t.t === 'str') {
      this.p++;
      return { k: 'lit', v: t.v };
    }
    if (t.t === 'var') {
      this.p++;
      const tipo = ['@@ROWCOUNT', '@@TRANCOUNT'].includes(t.v.toUpperCase()) ? 'INT' : this.tiposVar?.get(t.v.toLowerCase());
      return { k: 'var', nome: t.v, tipo };
    }
    if (t.t === 'id' && this.olhar(1).v === '.' && this.olhar(2).t === 'id' && this.olhar(3).v === '(') {
      // Function escalar do usuário: dbo.fn_X(...)
      const nome = this.olhar(2).v;
      this.p += 4;
      const args: Expr[] = [];
      if (!this.ehOp(')')) do args.push(this.expr()); while (this.aceitarOp(','));
      this.exigirOp(')');
      return { k: 'fnu', nome, args };
    }
    if (this.aceitarOp('(')) {
      if (this.eh('SELECT', 'WITH')) {
        const sub = this.interna();
        this.exigirOp(')');
        return { k: 'sub', sub };
      }
      const e = this.expr();
      this.exigirOp(')');
      return e;
    }
    if (this.aceitar('NULL')) return { k: 'lit', v: null };
    if (this.aceitar('CASE')) {
      const base = this.eh('WHEN') ? undefined : this.expr();
      const quando: { se: Expr; entao: Expr }[] = [];
      while (this.aceitar('WHEN')) {
        const se = this.expr();
        this.exigir('THEN');
        quando.push({ se, entao: this.expr() });
      }
      if (!quando.length) throw this.erro('CASE precisa de ao menos um WHEN');
      const senao = this.aceitar('ELSE') ? this.expr() : undefined;
      this.exigir('END');
      return { k: 'case', base, quando, senao };
    }
    if (t.t === 'id' && (t.v.toUpperCase() === 'CAST' || t.v.toUpperCase() === 'TRY_CAST') && this.olhar(1).v === '(') {
      this.p += 2;
      const e = this.expr();
      this.exigir('AS');
      const tipo = this.tipoDado();
      this.exigirOp(')');
      return { k: 'cast', e, tipo, tentativa: t.v.toUpperCase() === 'TRY_CAST' };
    }
    if (t.t === 'id' && (t.v.toUpperCase() === 'CONVERT' || t.v.toUpperCase() === 'TRY_CONVERT') && this.olhar(1).v === '(') {
      this.p += 2;
      const tipo = this.tipoDado();
      this.exigirOp(',');
      const e = this.expr();
      const estilo = this.aceitarOp(',') ? this.expr() : undefined;
      this.exigirOp(')');
      return { k: 'cast', e, tipo, tentativa: t.v.toUpperCase() === 'TRY_CONVERT', estilo };
    }
    if ((t.t === 'id' || t.t === 'qid') && this.olhar(1).v === '(' && t.t === 'id' && !['IN', 'EXISTS'].includes(t.v.toUpperCase())) {
      const nome = t.v.toUpperCase();
      this.p += 2;
      if (nome === 'COUNT' || nome === 'COUNT_BIG') {
        if (this.aceitarOp('*')) {
          this.exigirOp(')');
          return this.talvezOver({ k: 'func', nome: 'COUNT', args: [] });
        }
      }
      const distinct = this.aceitar('DISTINCT');
      const args: Expr[] = [];
      if (!this.ehOp(')')) {
        do args.push(this.expr());
        while (this.aceitarOp(','));
      }
      this.exigirOp(')');
      if (nome === 'STRING_AGG' && this.aceitar('WITHIN')) {
        this.exigir('GROUP');
        this.exigirOp('(');
        this.exigir('ORDER');
        this.exigir('BY');
        this.listaOrdem();
        this.exigirOp(')');
      }
      return this.talvezOver({ k: 'func', nome, args, distinct });
    }
    if (t.t === 'id' || t.t === 'qid') {
      if (t.t === 'id' && RESERVADAS.has(t.v.toUpperCase())) throw this.erro('Esperava um valor ou uma coluna');
      this.p++;
      if (this.aceitarOp('.')) {
        if (this.ehOp('*')) throw this.erro('Use tabela.* só na lista do SELECT');
        const nome = this.nome();
        if (this.aceitarOp('.')) return { k: 'col', tabela: nome, nome: this.nome() };
        return { k: 'col', tabela: t.v, nome };
      }
      return { k: 'col', nome: t.v };
    }
    throw this.erro('Esperava um valor ou uma coluna');
  }

  private talvezOver(f: Expr & { k: 'func' }): Expr {
    if (!this.aceitar('OVER')) return f;
    this.exigirOp('(');
    const particao: Expr[] = [];
    let ordem: ItemOrdem[] = [];
    if (this.aceitar('PARTITION')) {
      this.exigir('BY');
      do particao.push(this.expr());
      while (this.aceitarOp(','));
    }
    if (this.aceitar('ORDER')) {
      this.exigir('BY');
      ordem = this.listaOrdem();
    }
    if (this.aceitar('ROWS', 'RANGE')) {
      while (!this.ehOp(')') && this.atual.t !== 'fim') this.p++;
    }
    this.exigirOp(')');
    return { ...f, over: { particao, ordem } };
  }

  private tipoDado(): string {
    let tipo = this.nome().toUpperCase();
    if (this.aceitarOp('(')) {
      const partes: string[] = [];
      do partes.push(this.atual.t === 'id' ? this.tk[this.p++].v.toUpperCase() : this.tk[this.p++].v);
      while (this.aceitarOp(','));
      this.exigirOp(')');
      tipo += `(${partes.join(',')})`;
    }
    return tipo;
  }
}

/** Lê um script (um ou mais comandos). Lança ErroSql com mensagem em português. */
export function analisar(sql: string): Comando[] {
  return new Analisador(sql, tokenizar(sql)).script();
}

/** Lê uma expressão solta (ex.: a condição de um CHECK). */
export function analisarExpr(sql: string): Expr {
  const a = new Analisador(sql, tokenizar(sql));
  return a.expr();
}

// ---------------------------------------------------------------------------------------------------------------
// Execução
// ---------------------------------------------------------------------------------------------------------------

export interface ColunaRes {
  readonly nome: string;
  readonly tipo: TipoColuna;
  /** Casas decimais como o SQL Server mostraria (-1 = número aproximado, FLOAT). */
  readonly casas?: number;
  /** Tabela (alias) de onde a coluna veio, quando é uma coluna direta. */
  readonly origem?: string;
}

/** Uma linha combinada: uma parte por fonte do FROM/JOIN (null = lado sem par num OUTER JOIN). */
export type Comb = readonly (readonly Valor[] | null)[];

export interface FonteRastro {
  readonly alias: string;
  readonly nome: string;
  readonly colunas: readonly ColunaRes[];
  readonly linhas: readonly (readonly Valor[])[];
}

/** O que cada etapa lógica fez com as linhas, para a cena animar. */
export interface Rastro {
  readonly fontes: readonly FonteRastro[];
  readonly juncoes: readonly {
    readonly tipo: Juncao['tipo'];
    readonly texto: string;
    /** [índice da linha combinada antes da junção, índice da linha da tabela nova]. */
    readonly pares: readonly (readonly [number, number])[];
    readonly semParEsq: readonly number[];
    readonly semParDir: readonly number[];
    /** Linhas combinadas depois desta junção. */
    readonly resultado: readonly Comb[];
  }[];
  /** Linhas combinadas depois do FROM e de todos os JOINs. */
  readonly combinadas: readonly Comb[];
  readonly where?: { readonly texto: string; readonly passou: readonly (boolean | null)[] };
  readonly grupos?: { readonly texto: string; readonly chaves: readonly string[]; readonly membros: readonly (readonly number[])[] };
  readonly having?: { readonly texto: string; readonly passou: readonly (boolean | null)[] };
  /** Resultado antes de DISTINCT, ORDER BY e TOP; origem = índice da linha combinada (ou do grupo). */
  readonly selecao: { readonly colunas: readonly ColunaRes[]; readonly linhas: readonly (readonly Valor[])[]; readonly origem: readonly number[] };
  readonly distinct?: { readonly removidas: readonly number[] };
  readonly ordem?: { readonly texto: string; readonly permutacao: readonly number[] };
  readonly limite?: { readonly texto: string; readonly mantidas: number; readonly pulo?: number };
}

export interface ResultadoConsulta {
  readonly k: 'consulta';
  readonly texto: string;
  readonly colunas: readonly ColunaRes[];
  readonly linhas: readonly (readonly Valor[])[];
  readonly rastro?: Rastro;
}
export interface ResultadoEfeito {
  readonly k: 'efeito';
  readonly comando: 'INSERT' | 'UPDATE' | 'DELETE';
  readonly texto: string;
  readonly tabela: string;
  readonly colunas: readonly ColunaRes[];
  readonly antes: readonly (readonly Valor[])[];
  readonly depois: readonly (readonly Valor[])[];
  /** Índices em `depois`. */
  readonly inseridas: readonly number[];
  /** Índice em `depois` e as colunas alteradas. */
  readonly alteradas: readonly { readonly linha: number; readonly colunas: readonly number[] }[];
  /** Índices em `antes`. */
  readonly removidas: readonly number[];
  readonly mensagem: string;
}
export interface ResultadoMensagem {
  readonly k: 'mensagem';
  readonly texto: string;
  readonly mensagem: string;
  /** O comando falhou numa restrição e foi cancelado; o script seguiu. */
  readonly erro?: boolean;
}
export type Resultado = ResultadoConsulta | ResultadoEfeito | ResultadoMensagem;

export interface Execucao {
  readonly resultados: readonly Resultado[];
  /** Primeiro erro do script. Erro de sintaxe ou de nome para tudo; erro de restrição cancela só o comando. */
  readonly erro?: string;
  /** Há uma transação aberta (BEGIN sem COMMIT/ROLLBACK). */
  readonly transacaoAberta: boolean;
}

interface TabelaViva {
  nome: string;
  colunas: Coluna[];
  linhas: Valor[][];
  pk?: string;
  fks: { coluna: string; tabela: string; ref: string }[];
  checks: { nome: string; texto: string; e: Expr }[];
  /** Próximo IDENTITY. Como no SQL Server, número gasto não volta: nem com ROLLBACK, nem com INSERT que falhou. */
  proxId: number;
}

interface Rel {
  readonly alias: string;
  readonly nome: string;
  readonly colunas: readonly ColunaRes[];
  readonly linhas: readonly (readonly Valor[])[];
}

interface Ctx {
  readonly fontes: readonly Rel[];
  readonly comb: Comb;
  readonly pai?: Ctx;
  readonly grupo?: readonly Comb[];
  /** Colunas do resultado (ORDER BY pode citar o apelido). */
  readonly saida?: { readonly nomes: readonly string[]; readonly valores: readonly Valor[] };
  readonly janela?: Map<Expr, Valor>;
  readonly ctes: Map<string, Rel>;
  /** Parâmetros de uma function em execução (nome em minúsculas → valor). */
  readonly vars?: ReadonlyMap<string, Valor>;
}

const COLL = new Intl.Collator('pt-BR', { sensitivity: 'accent' });
export const AGORA_PADRAO = '2026-03-15 14:32:07.153';

export class Motor {
  private tabelas = new Map<string, TabelaViva>();
  private views = new Map<string, Consulta>();
  private funcoes = new Map<string, Comando & { k: 'funcao' }>();
  /** @@ROWCOUNT: linhas do último comando. */
  private linhasAfetadas = 0;
  private snapshot: Map<string, TabelaViva> | null = null;
  /** @@TRANCOUNT: BEGINs abertos. */
  private nivelTran = 0;

  constructor(
    tabelas: readonly Tabela[],
    private readonly agora = AGORA_PADRAO,
  ) {
    for (const t of tabelas) {
      this.tabelas.set(t.nome.toLowerCase(), {
        nome: t.nome,
        colunas: [...t.colunas],
        linhas: t.linhas.map((l) => [...l]),
        pk: t.pk,
        fks: [...(t.fks ?? [])],
        checks: (t.checks ?? []).map((k) => ({ nome: k.nome, texto: k.expr, e: analisarExpr(k.expr) })),
        proxId: proximoId(t),
      });
    }
  }

  /** Estado atual de uma tabela (depois dos comandos já executados). */
  tabela(nome: string): Tabela | undefined {
    const t = this.tabelas.get(nome.toLowerCase());
    return t && { nome: t.nome, colunas: t.colunas, linhas: t.linhas.map((l) => [...l]), pk: t.pk, fks: t.fks };
  }

  get emTransacao(): boolean {
    return this.snapshot !== null;
  }

  /**
   * Executa um script, como o SSMS: erro de sintaxe ou de nome para o script (os comandos anteriores ficam
   * valendo); erro de restrição cancela só aquele comando e o script segue.
   */
  executar(sql: string): Execucao {
    const resultados: Resultado[] = [];
    let comandos: Comando[];
    try {
      comandos = analisar(sql);
    } catch (e) {
      return { resultados, erro: msg(e), transacaoAberta: this.emTransacao };
    }
    if (!comandos.length) return { resultados, erro: 'Escreva um comando SQL.', transacaoAberta: this.emTransacao };
    let erro: string | undefined;
    for (const c of comandos) {
      try {
        const r = this.comando(c);
        resultados.push(r);
        this.linhasAfetadas = r.k === 'consulta' ? r.linhas.length : r.k === 'efeito' ? r.inseridas.length + r.alteradas.length + r.removidas.length : 0;
      } catch (e) {
        this.linhasAfetadas = 0;
        if (!(e instanceof ErroRestricao)) return { resultados, erro: erro ?? msg(e), transacaoAberta: this.emTransacao };
        erro ??= e.message;
        resultados.push({ k: 'mensagem', texto: c.texto, mensagem: e.message, erro: true });
      }
    }
    return { resultados, erro, transacaoAberta: this.emTransacao };
  }

  private comando(c: Comando): Resultado {
    switch (c.k) {
      case 'select': {
        const r = this.consulta(c.q, undefined, new Map(), true);
        return { k: 'consulta', texto: c.texto, colunas: r.colunas, linhas: r.linhas, rastro: r.rastro };
      }
      case 'insert':
        return this.insert(c);
      case 'update':
        return this.update(c);
      case 'delete':
        return this.delete(c);
      case 'tran':
        if (c.acao === 'BEGIN') {
          if (!this.snapshot) this.snapshot = this.copia();
          this.nivelTran++;
          return { k: 'mensagem', texto: c.texto, mensagem: 'Transação aberta. As mudanças ainda podem ser desfeitas.' };
        }
        if (!this.snapshot) throw new ErroSql(`${c.acao} sem BEGIN TRAN: não há transação aberta.`);
        // COMMIT interno só baixa o contador (@@TRANCOUNT); quem confirma de verdade é o último. ROLLBACK desfaz tudo.
        if (c.acao === 'COMMIT' && this.nivelTran > 1) {
          this.nivelTran--;
          return { k: 'mensagem', texto: c.texto, mensagem: `COMMIT interno: @@TRANCOUNT caiu para ${this.nivelTran}. Nada é confirmado até o último COMMIT.` };
        }
        this.nivelTran = 0;
        if (c.acao === 'ROLLBACK') {
          for (const [k, t] of this.snapshot) t.proxId = this.tabelas.get(k)?.proxId ?? t.proxId;
          this.tabelas = this.snapshot;
        }
        this.snapshot = null;
        return {
          k: 'mensagem',
          texto: c.texto,
          mensagem: c.acao === 'COMMIT' ? 'Transação confirmada: as mudanças agora são definitivas.' : 'Transação desfeita: tudo voltou a como estava antes do BEGIN.',
        };
      case 'view':
        this.views.set(c.nome.toLowerCase(), c.q);
        return { k: 'mensagem', texto: c.texto, mensagem: `View ${c.nome} criada. Ela guarda a consulta, não os dados.` };
      case 'funcao':
        this.funcoes.set(c.nome.toLowerCase(), c);
        return { k: 'mensagem', texto: c.texto, mensagem: `Function ${c.nome} criada. Agora ela pode ser chamada como dbo.${c.nome}(...).` };
      case 'outro':
        return { k: 'mensagem', texto: c.texto, mensagem: 'Comando registrado (esta cena não o executa).' };
    }
  }

  private copia(): Map<string, TabelaViva> {
    const m = new Map<string, TabelaViva>();
    for (const [k, t] of this.tabelas) m.set(k, { ...t, linhas: t.linhas.map((l) => [...l]) });
    return m;
  }

  // ----- Consultas -------------------------------------------------------------------------------------------

  private consulta(q: Consulta, pai: Ctx | undefined, ctesPai: Map<string, Rel>, rastrear = false): { colunas: ColunaRes[]; linhas: Valor[][]; rastro?: Rastro } {
    const ctes = new Map(ctesPai);
    for (const w of q.com) {
      const r = this.consulta(w.q, pai, ctes);
      if (w.colunas) conferirQtdColunas(w.nome, r.colunas.length, w.colunas.length);
      else conferirNomes(w.nome, r.colunas);
      const colunas = w.colunas ? r.colunas.map((c, i) => ({ ...c, nome: w.colunas![i] ?? c.nome })) : r.colunas;
      ctes.set(w.nome.toLowerCase(), { alias: w.nome, nome: w.nome, colunas, linhas: r.linhas });
    }
    if (q.corpo.k === 'nucleo') return this.nucleo(q.corpo, q, pai, ctes, rastrear);
    const r = this.corpo(q.corpo, pai, ctes);
    let linhas = r.linhas;
    if (q.ordem.length) {
      const idx = linhas.map((_, i) => i);
      const chaves = linhas.map((l) => q.ordem.map((o) => this.avaliarOrdemConj(o.e, r.colunas, l)));
      idx.sort((a, b) => compararChaves(chaves[a], chaves[b], q.ordem));
      linhas = idx.map((i) => linhas[i]);
    }
    linhas = this.paginar(q, linhas);
    return { colunas: r.colunas, linhas };
  }

  private avaliarOrdemConj(e: Expr, colunas: readonly ColunaRes[], linha: readonly Valor[]): Valor {
    if (e.k === 'lit' && typeof e.v === 'number') return linha[e.v - 1] ?? null;
    if (e.k === 'col') {
      const i = colunas.findIndex((c) => c.nome.toLowerCase() === e.nome.toLowerCase());
      if (i >= 0) return linha[i];
    }
    throw new ErroSql('Com UNION, EXCEPT ou INTERSECT, o ORDER BY usa os nomes das colunas do resultado.');
  }

  private corpo(c: Corpo, pai: Ctx | undefined, ctes: Map<string, Rel>): { colunas: ColunaRes[]; linhas: Valor[][] } {
    if (c.k === 'nucleo') return this.nucleo(c, undefined, pai, ctes, false);
    const a = this.corpo(c.a, pai, ctes);
    const b = this.corpo(c.b, pai, ctes);
    if (a.colunas.length !== b.colunas.length) {
      throw new ErroSql(`Todas as consultas de um ${c.op} precisam ter o mesmo número de colunas (${a.colunas.length} e ${b.colunas.length}).`);
    }
    // Cada coluna da pilha tem um tipo só: o de maior precedência entre as consultas. Texto que não converte para
    // ele dá erro (Nome empilhado com Preco tenta virar número).
    const colunas: ColunaRes[] = a.colunas.map((x, i) => {
      const y = b.colunas[i];
      const tipo = maiorTipo([x.tipo, y.tipo]);
      const casas = x.tipo === y.tipo ? (x.casas !== undefined && y.casas !== undefined ? Math.max(x.casas, y.casas) : (x.casas ?? y.casas)) : x.tipo === tipo ? x.casas : y.casas;
      return { ...x, tipo, casas };
    });
    const ajustar = (lado: { colunas: ColunaRes[]; linhas: Valor[][] }) =>
      lado.colunas.every((x, i) => x.tipo === colunas[i].tipo) ? lado.linhas : lado.linhas.map((l) => l.map((v, i) => (lado.colunas[i].tipo === colunas[i].tipo ? v : paraTipoValor(v, colunas[i].tipo))));
    const la = ajustar(a);
    const lb = ajustar(b);
    const chave = (l: readonly Valor[]) => l.map((v) => (v === null ? '\u0000' : String(v).toLowerCase())).join('\u0001');
    let linhas: Valor[][];
    if (c.op === 'UNION ALL') linhas = [...la, ...lb];
    else if (c.op === 'UNION') linhas = unicas([...la, ...lb], chave);
    else {
      const emB = new Set(lb.map(chave));
      linhas = unicas(la.filter((l) => (c.op === 'INTERSECT' ? emB.has(chave(l)) : !emB.has(chave(l)))), chave);
    }
    return { colunas, linhas };
  }

  private paginar(q: Consulta, linhas: Valor[][]): Valor[][] {
    if (q.offset === undefined) return linhas;
    const ctx = this.ctxVazio(new Map());
    const off = Number(this.avaliar(q.offset, ctx) ?? 0);
    const qtd = q.fetch !== undefined ? Number(this.avaliar(q.fetch, ctx) ?? 0) : Infinity;
    return linhas.slice(off, off + qtd);
  }

  private ctxVazio(ctes: Map<string, Rel>, pai?: Ctx): Ctx {
    return { fontes: [], comb: [], ctes, pai };
  }

  private relacao(f: Fonte, pai: Ctx | undefined, ctes: Map<string, Rel>): Rel {
    if (f.k === 'fn') {
      const fn = this.funcaoDoUsuario(f.nome, f.args.length, true);
      const base = this.ctxVazio(ctes, pai);
      const vars = new Map(fn.params.map((p, i) => [p.nome.toLowerCase(), converter(this.avaliar(f.args[i], base), p.tipo, false)] as const));
      const r = this.consulta(fn.q!, { fontes: [], comb: [], ctes: new Map(), vars }, new Map());
      return { alias: f.alias, nome: f.nome, colunas: r.colunas.map((c) => ({ ...c, origem: f.alias })), linhas: r.linhas };
    }
    if (f.k === 'sub') {
      const r = this.consulta(f.q, pai, ctes);
      conferirNomes(f.alias, r.colunas);
      return { alias: f.alias, nome: f.alias, colunas: r.colunas.map((c) => ({ ...c, origem: f.alias })), linhas: r.linhas };
    }
    if (f.k === 'valores') return this.valores(f, pai, ctes);
    const chave = f.nome.toLowerCase();
    const alias = f.alias ?? f.nome;
    const cte = ctes.get(chave);
    if (cte) return { ...cte, alias, colunas: cte.colunas.map((c) => ({ ...c, origem: alias })) };
    const view = this.views.get(chave);
    if (view) {
      const r = this.consulta(view, undefined, new Map());
      return { alias, nome: f.nome, colunas: r.colunas.map((c) => ({ ...c, origem: alias })), linhas: r.linhas };
    }
    const t = this.tabelas.get(chave);
    if (!t) throw new ErroSql(`Nome de objeto inválido '${f.nome}'. Essa tabela não existe neste banco.`);
    return { alias, nome: t.nome, colunas: t.colunas.map((c) => ({ nome: c.nome, tipo: c.tipo, origem: alias })), linhas: t.linhas };
  }

  /**
   * Construtor de tabela (VALUES): cada coluna tem o tipo de maior precedência entre as linhas, e um valor que não
   * converte para ele dá erro, como no SQL Server. ('12'), ('abc') é texto; (12), ('abc') falha no 'abc'.
   */
  private valores(f: Fonte & { k: 'valores' }, pai: Ctx | undefined, ctes: Map<string, Rel>): Rel {
    const largura = f.linhas[0].length;
    if (f.linhas.some((l) => l.length !== largura)) throw new ErroSql('Todas as linhas de um VALUES precisam ter o mesmo número de valores.');
    conferirQtdColunas(f.alias, largura, f.colunas.length);
    const ctx = this.ctxVazio(ctes, pai);
    const exprs = (i: number) => f.linhas.map((l) => l[i]).filter((x) => !(x.k === 'lit' && x.v === null));
    const tipos = f.colunas.map((_, i) => maiorTipo(exprs(i).map((x) => this.tipoDe(x, []))));
    const colunas: ColunaRes[] = f.colunas.map((nome, i) => {
      const casas = tipos[i] === 'dec' ? exprs(i).map((x) => this.casasDe(x, [])).filter((c): c is number => c !== undefined) : [];
      return { nome, tipo: tipos[i], casas: casas.length ? Math.max(...casas) : undefined, origem: f.alias };
    });
    const linhas = f.linhas.map((l) => l.map((x, i) => this.paraTipo(this.avaliar(x, ctx), x, tipos[i], ctx)));
    return { alias: f.alias, nome: f.alias, colunas, linhas };
  }

  /** FROM + JOINs: as linhas combinadas e o rastro de cada junção. */
  private combinar(from: Fonte | undefined, joins: readonly Juncao[], pai: Ctx | undefined, ctes: Map<string, Rel>) {
    if (!from) return { fontes: [] as Rel[], combs: [[]] as Comb[], juncoes: [] as Rastro['juncoes'][number][] };
    const fontes: Rel[] = [this.relacao(from, pai, ctes)];
    let combs: Comb[] = fontes[0].linhas.map((l) => [l]);
    const juncoes: Rastro['juncoes'][number][] = [];
    for (const j of joins) {
      const rel = this.relacao(j.fonte, pai, ctes);
      if (fontes.some((f) => f.alias.toLowerCase() === rel.alias.toLowerCase())) {
        throw new ErroSql(`O nome '${rel.alias}' aparece duas vezes no FROM. Dê um apelido diferente a cada tabela (ex.: ${rel.nome} AS g).`);
      }
      fontes.push(rel);
      const pares: [number, number][] = [];
      const casouDir = new Set<number>();
      const semParEsq: number[] = [];
      const novas: Comb[] = [];
      combs.forEach((cb, i) => {
        let achou = false;
        rel.linhas.forEach((l, k) => {
          const cand: Comb = [...cb, l];
          const ok = j.tipo === 'CROSS' || this.avaliar(j.on!, { fontes, comb: cand, pai, ctes }) === true;
          if (ok) {
            achou = true;
            casouDir.add(k);
            pares.push([i, k]);
            novas.push(cand);
          }
        });
        if (!achou) {
          semParEsq.push(i);
          if (j.tipo === 'LEFT' || j.tipo === 'FULL') novas.push([...cb, null]);
        }
      });
      const semParDir = rel.linhas.map((_, k) => k).filter((k) => !casouDir.has(k));
      if (j.tipo === 'RIGHT' || j.tipo === 'FULL') {
        for (const k of semParDir) novas.push([...fontes.slice(0, -1).map(() => null), rel.linhas[k]]);
      }
      combs = novas;
      juncoes.push({ tipo: j.tipo, texto: j.texto, pares, semParEsq, semParDir, resultado: combs });
    }
    return { fontes, combs, juncoes };
  }

  private nucleo(n: Nucleo, q: Consulta | undefined, pai: Ctx | undefined, ctes: Map<string, Rel>, rastrear: boolean): { colunas: ColunaRes[]; linhas: Valor[][]; rastro?: Rastro } {
    const { fontes, combs, juncoes } = this.combinar(n.from, n.joins, pai, ctes);
    const ctxDe = (comb: Comb): Ctx => ({ fontes, comb, pai, ctes });

    // Itens do SELECT, com * expandido.
    const itens: ItemSel[] = [];
    for (const it of n.itens) {
      if (it.e.k !== 'estrela') {
        itens.push(it);
        continue;
      }
      const alvo = it.e.tabela?.toLowerCase();
      const fs = alvo ? fontes.filter((f) => f.alias.toLowerCase() === alvo) : fontes;
      if (alvo && !fs.length) throw new ErroSql(`O nome '${it.e.tabela}' não corresponde a nenhuma tabela do FROM.`);
      if (!fontes.length) throw new ErroSql('SELECT * precisa de um FROM.');
      for (const f of fs) for (const c of f.colunas) itens.push({ e: { k: 'col', tabela: f.alias, nome: c.nome }, texto: `${f.alias}.${c.nome}` });
    }
    // Confere as colunas citadas já aqui (erro claro mesmo sem linhas).
    for (const it of itens) this.conferir(it.e, fontes, pai, ctes);
    if (n.where) this.conferir(n.where, fontes, pai, ctes);
    // GROUP BY e HAVING vêm antes do SELECT: apelido do SELECT ainda não existe neles.
    for (const g of n.groupBy) this.conferir(g, fontes, pai, ctes);
    if (n.having) this.conferir(n.having, fontes, pai, ctes);
    for (const e of [...itens.map((i) => i.e), ...(n.where ? [n.where] : []), ...n.groupBy, ...(n.having ? [n.having] : [])]) this.conferirOperandos(e, fontes);

    // WHERE
    let passou: (boolean | null)[] | undefined;
    let filtradas = combs.map((_, i) => i);
    if (n.where) {
      if (temAgregada(n.where)) throw new ErroSql('Uma função de agregação (SUM, COUNT...) não pode aparecer no WHERE. Para filtrar grupos, use HAVING.');
      passou = combs.map((cb) => asBool(this.avaliar(n.where!, ctxDe(cb))));
      filtradas = filtradas.filter((i) => passou![i] === true);
    }

    // GROUP BY / agregação
    const agrupado = n.groupBy.length > 0 || itens.some((i) => temAgregada(i.e)) || (n.having !== undefined);
    let unidades: { comb: Comb; grupo?: Comb[]; origem: number }[];
    let grupos: Rastro['grupos'];
    let havingPassou: (boolean | null)[] | undefined;
    if (agrupado) {
      for (const it of itens) this.conferirAgrupado(it.e, n.groupBy, it.texto);
      if (n.having) this.conferirAgrupado(n.having, n.groupBy, 'HAVING');
      const mapa = new Map<string, number[]>();
      for (const i of filtradas) {
        const chave = n.groupBy.map((g) => chaveValor(this.avaliar(g, ctxDe(combs[i])))).join('\u0001');
        const l = mapa.get(chave);
        if (l) l.push(i);
        else mapa.set(chave, [i]);
      }
      if (!n.groupBy.length && !mapa.size) mapa.set('', []);
      const chaves = [...mapa.keys()];
      const membros = chaves.map((k) => mapa.get(k)!);
      // Sem ORDER BY, o SQL Server costuma devolver os grupos na ordem da chave (agregação por fluxo ordenado);
      // as aulas mostram assim. Quem precisa de ordem garantida usa ORDER BY (e a aula ensina isso).
      if (n.groupBy.length) {
        const valores = (m: number[]) => n.groupBy.map((g) => this.avaliar(g, ctxDe(combs[m[0]])));
        const asc = n.groupBy.map((e) => ({ e, desc: false }));
        membros.sort((x, y) => compararChaves(valores(x), valores(y), asc));
      }
      grupos = {
        texto: n.groupTexto ?? '(sem GROUP BY: a tabela inteira vira um grupo)',
        chaves: membros.map((m) => (m.length ? n.groupBy.map((g) => formatar(this.avaliar(g, ctxDe(combs[m[0]])))).join(' · ') : '')),
        membros,
      };
      unidades = membros.map((m, gi) => ({ comb: m.length ? combs[m[0]] : fontes.map(() => null), grupo: m.map((i) => combs[i]), origem: gi }));
      if (n.having) {
        havingPassou = unidades.map((u) => asBool(this.avaliar(n.having!, { ...ctxDe(u.comb), grupo: u.grupo })));
        unidades = unidades.filter((_, i) => havingPassou![i] === true);
      }
    } else {
      unidades = filtradas.map((i) => ({ comb: combs[i], origem: i }));
    }

    // Funções de janela
    const janelas = new Map<Expr, Valor[]>();
    const exprsJanela: (Expr & { k: 'func' })[] = [];
    for (const it of itens) coletarJanela(it.e, exprsJanela);
    for (const o of q?.ordem ?? []) coletarJanela(o.e, exprsJanela);
    for (const w of exprsJanela) janelas.set(w, this.calcularJanela(w, unidades, fontes, pai, ctes));
    const ctxUnidade = (u: (typeof unidades)[number], idx: number): Ctx => {
      const janela = new Map<Expr, Valor>();
      for (const [e, vals] of janelas) janela.set(e, vals[idx]);
      return { fontes, comb: u.comb, grupo: u.grupo, pai, ctes, janela };
    };

    // SELECT
    const colunas: ColunaRes[] = itens.map((it) => ({
      nome: it.alias ?? (it.e.k === 'col' ? it.e.nome : ''),
      tipo: this.tipoDe(it.e, fontes),
      casas: this.casasDe(it.e, fontes),
      origem: it.e.k === 'col' ? (it.e.tabela ?? fontes.find((f) => f.colunas.some((c) => c.nome.toLowerCase() === (it.e as { nome: string }).nome.toLowerCase()))?.alias) : undefined,
    }));
    let linhas: Valor[][] = unidades.map((u, idx) => itens.map((it) => this.avaliar(it.e, ctxUnidade(u, idx))));
    const selecao = { colunas, linhas, origem: unidades.map((u) => u.origem) };

    // Sem ORDER BY, a saída segue a ordenação que a função de janela exigiu (partição, depois a ordem do OVER).
    let idxs = linhas.map((_, i) => i);
    const w0 = exprsJanela[0];
    if (w0 && !q?.ordem.length && (w0.over!.particao.length || w0.over!.ordem.length)) {
      const crit = [...w0.over!.particao.map((e) => ({ e, desc: false })), ...w0.over!.ordem];
      const ch = idxs.map((i) => crit.map((c) => this.avaliar(c.e, ctxUnidade(unidades[i], i))));
      idxs.sort((a, b) => compararChaves(ch[a], ch[b], crit) || a - b);
    }

    // DISTINCT
    let distinct: Rastro['distinct'];
    if (n.distinct) {
      const vistos = new Set<string>();
      const removidas: number[] = [];
      idxs = idxs.filter((i) => {
        const k = linhas[i].map(chaveValor).join('\u0001');
        if (vistos.has(k)) {
          removidas.push(i);
          return false;
        }
        vistos.add(k);
        return true;
      });
      distinct = { removidas };
    }

    // ORDER BY (pode citar apelidos do SELECT, a posição ou colunas das tabelas)
    let ordem: Rastro['ordem'];
    if (q?.ordem.length) {
      if (n.distinct) {
        for (const o of q.ordem) {
          const ok = (o.e.k === 'lit' && typeof o.e.v === 'number') || itens.some((it) => mesmaExpr(it.e, o.e) || (o.e.k === 'col' && !o.e.tabela && it.alias?.toLowerCase() === o.e.nome.toLowerCase()));
          if (!ok) throw new ErroSql('Com SELECT DISTINCT, os itens do ORDER BY precisam aparecer na lista do SELECT.');
        }
      }
      const nomes = colunas.map((c) => c.nome.toLowerCase());
      const chaves = new Map<number, Valor[]>();
      for (const i of idxs) {
        const u = unidades[i];
        const ctx: Ctx = { ...ctxUnidade(u, i), saida: { nomes, valores: linhas[i] } };
        chaves.set(i, q.ordem.map((o) => (o.e.k === 'lit' && typeof o.e.v === 'number' ? (linhas[i][o.e.v - 1] ?? null) : this.avaliar(o.e, ctx))));
      }
      const antes = [...idxs];
      idxs.sort((a, b) => compararChaves(chaves.get(a)!, chaves.get(b)!, q.ordem) || antes.indexOf(a) - antes.indexOf(b));
      ordem = { texto: q.ordemTexto ?? 'ORDER BY', permutacao: [...idxs] };
    }

    // TOP / OFFSET-FETCH
    let limite: Rastro['limite'];
    let finais = idxs.map((i) => linhas[i]);
    if (n.top) {
      const v = Number(this.avaliar(n.top.n, this.ctxVazio(ctes, pai)) ?? 0);
      let qtd = n.top.pct ? Math.ceil((finais.length * v) / 100) : v;
      if (n.top.ties && q?.ordem.length && qtd > 0 && qtd < finais.length) {
        const nomes = colunas.map((c) => c.nome.toLowerCase());
        const chave = (i: number) =>
          q.ordem.map((o) => chaveValor(o.e.k === 'lit' && typeof o.e.v === 'number' ? linhas[i][o.e.v - 1] : this.avaliar(o.e, { ...ctxUnidade(unidades[i], i), saida: { nomes, valores: linhas[i] } }))).join('|');
        const ref = chave(idxs[qtd - 1]);
        while (qtd < idxs.length && chave(idxs[qtd]) === ref) qtd++;
      }
      finais = finais.slice(0, qtd);
      limite = { texto: n.top.texto, mantidas: finais.length };
    }
    if (q) {
      finais = this.paginar(q, finais);
      if (q.offset !== undefined) limite = { texto: q.paginaTexto ?? 'OFFSET', mantidas: finais.length, pulo: Number(this.avaliar(q.offset, this.ctxVazio(ctes, pai)) ?? 0) };
    }
    linhas = finais.map((l) => [...l]);

    const rastro: Rastro | undefined = rastrear
      ? {
          fontes: fontes.map((f) => ({ alias: f.alias, nome: f.nome, colunas: f.colunas, linhas: f.linhas })),
          juncoes,
          combinadas: combs,
          where: n.where ? { texto: n.whereTexto ?? 'WHERE', passou: passou! } : undefined,
          grupos: agrupado ? grupos : undefined,
          having: n.having ? { texto: n.havingTexto ?? 'HAVING', passou: havingPassou! } : undefined,
          selecao,
          distinct,
          ordem,
          limite,
        }
      : undefined;
    return { colunas, linhas, rastro };
  }

  /** Coluna citada existe? (erro no estilo do SQL Server antes de executar). */
  private conferir(e: Expr, fontes: readonly Rel[], pai: Ctx | undefined, ctes: Map<string, Rel>): void {
    visitar(e, (x) => {
      if (x.k === 'col') this.resolver(x, { fontes, comb: fontes.map(() => null), pai, ctes }, true);
    });
  }

  /**
   * DATE com número não soma: DataPedido + 30 é conflito de tipo (o certo é DATEADD). DATETIME + 30 vale e soma
   * dias, como no SQL Server.
   */
  private conferirOperandos(e: Expr, fontes: readonly Rel[]): void {
    const nomes: Partial<Record<TipoColuna, string>> = { int: 'int', dec: 'decimal', bit: 'bit' };
    visitar(e, (x) => {
      if (x.k !== 'bin' || (x.op !== '+' && x.op !== '-')) return;
      const a = this.tipoDe(x.a, fontes);
      const b = this.tipoDe(x.b, fontes);
      if (a === 'data' && nomes[b]) throw new ErroSql(`Conflito de tipo de operando: date é incompatível com ${nomes[b]}. Para somar dias a uma data, use DATEADD.`);
      if (b === 'data' && nomes[a]) throw new ErroSql(`Conflito de tipo de operando: ${nomes[a]} é incompatível com date. Para somar dias a uma data, use DATEADD.`);
    });
  }

  /** Em consulta agrupada, coluna fora de agregação precisa estar no GROUP BY. */
  private conferirAgrupado(e: Expr, groupBy: readonly Expr[], onde: string): void {
    const ok = (x: Expr): void => {
      if (groupBy.some((g) => mesmaExpr(g, x))) return;
      if (x.k === 'func' && (AGREGADAS.has(x.nome) || x.over)) return;
      if (x.k === 'sub' || x.k === 'exists' || (x.k === 'in' && x.sub)) return;
      if (x.k === 'col') {
        throw new ErroSql(`A coluna '${x.tabela ? x.tabela + '.' : ''}${x.nome}' é inválida em ${onde === 'HAVING' ? 'HAVING' : `"${onde}"`}: ela não está numa função de agregação nem no GROUP BY.`);
      }
      filhos(x).forEach(ok);
    };
    ok(e);
  }

  private resolver(e: Expr & { k: 'col' }, ctx: Ctx, soConferir = false): Valor {
    const nome = e.nome.toLowerCase();
    if (!e.tabela && ctx.saida) {
      const i = ctx.saida.nomes.indexOf(nome);
      if (i >= 0) return ctx.saida.valores[i];
    }
    let achados: { fi: number; ci: number }[] = [];
    ctx.fontes.forEach((f, fi) => {
      if (e.tabela && f.alias.toLowerCase() !== e.tabela.toLowerCase()) return;
      const ci = f.colunas.findIndex((c) => c.nome.toLowerCase() === nome);
      if (ci >= 0) achados.push({ fi, ci });
    });
    if (e.tabela && !ctx.fontes.some((f) => f.alias.toLowerCase() === e.tabela!.toLowerCase())) achados = [];
    if (achados.length > 1) throw new ErroSql(`Nome de coluna ambíguo '${e.nome}': ele existe em mais de uma tabela. Diga de qual: ${achados.map((a) => ctx.fontes[a.fi].alias + '.' + e.nome).join(' ou ')}.`);
    if (achados.length === 1) {
      if (soConferir) return null;
      const parte = ctx.comb[achados[0].fi];
      return parte ? parte[achados[0].ci] : null;
    }
    if (ctx.pai) return this.resolver(e, ctx.pai, soConferir);
    if (e.tabela && !ctx.fontes.some((f) => f.alias.toLowerCase() === e.tabela!.toLowerCase())) {
      throw new ErroSql(`O identificador '${e.tabela}.${e.nome}' não pôde ser associado: '${e.tabela}' não é uma tabela nem um apelido do FROM.`);
    }
    throw new ErroSql(`Nome de coluna inválido '${e.nome}'.`);
  }

  private tipoDe(e: Expr, fontes: readonly Rel[]): TipoColuna {
    switch (e.k) {
      case 'lit':
        return e.v === null ? 'texto' : typeof e.v === 'number' ? (e.dec || !Number.isInteger(e.v) ? 'dec' : 'int') : typeof e.v === 'boolean' ? 'bit' : 'texto';
      case 'col': {
        for (const f of fontes) {
          if (e.tabela && f.alias.toLowerCase() !== e.tabela.toLowerCase()) continue;
          const c = f.colunas.find((x) => x.nome.toLowerCase() === e.nome.toLowerCase());
          if (c) return c.tipo;
        }
        return 'texto';
      }
      case 'neg':
        return this.tipoDe(e.e, fontes);
      case 'bin': {
        if (['AND', 'OR', '=', '<>', '<', '>', '<=', '>='].includes(e.op)) return 'bit';
        const a = this.tipoDe(e.a, fontes);
        const b = this.tipoDe(e.b, fontes);
        if (e.op === '+' && (a === 'texto' || b === 'texto')) return 'texto';
        if (a === 'dec' || b === 'dec') return 'dec';
        if (a === 'data' || a === 'datahora') return a;
        return 'int';
      }
      case 'func': {
        const arg = e.args[0] ? this.tipoDe(e.args[0], fontes) : 'int';
        switch (e.nome) {
          case 'COUNT': case 'COUNT_BIG': case 'ROW_NUMBER': case 'RANK': case 'DENSE_RANK': case 'NTILE': case 'LEN': case 'CHARINDEX':
          case 'YEAR': case 'MONTH': case 'DAY': case 'DATEDIFF': case 'DATEPART':
            return 'int';
          case 'SUM': case 'AVG': case 'MIN': case 'MAX': case 'LAG': case 'LEAD': case 'FIRST_VALUE': case 'LAST_VALUE': case 'ABS': case 'CEILING': case 'FLOOR':
            return arg;
          case 'ROUND':
            return arg === 'int' ? 'int' : 'dec';
          case 'ISNULL': case 'NULLIF':
            return arg;
          case 'COALESCE':
            return this.tipoDosRamos(e.args, fontes);
          case 'IIF':
            return this.tipoDosRamos(e.args.slice(1), fontes);
          case 'GETDATE': case 'SYSDATETIME':
            return 'datahora';
          case 'DATEADD':
            return e.args[2] ? this.tipoDe(e.args[2], fontes) : 'data';
          case 'EOMONTH': case 'DATEFROMPARTS':
            return 'data';
          case 'POWER': case 'SQRT':
            return 'dec';
          default:
            return 'texto';
        }
      }
      case 'case':
        return this.tipoDosRamos(ramosCase(e), fontes);
      case 'cast':
        return tipoDoCast(e.tipo);
      case 'var':
        return e.tipo ? tipoDoCast(e.tipo) : 'texto';
      case 'fnu': {
        const f = this.funcoes.get(e.nome.toLowerCase());
        return f?.retorno ? tipoDoCast(f.retorno) : 'texto';
      }
      case 'sub':
        return this.tipoSub(e.sub);
      default:
        return 'bit';
    }
  }

  /** Tipo de CASE, IIF e COALESCE: o de maior precedência entre os ramos (NULL não conta). */
  private tipoDosRamos(ramos: readonly Expr[], fontes: readonly Rel[]): TipoColuna {
    return maiorTipo(ramos.filter((x) => !(x.k === 'lit' && x.v === null)).map((x) => this.tipoDe(x, fontes)));
  }

  /** Tipo da 1ª coluna de uma subconsulta, sem executá-la. */
  private tipoSub(q: Consulta): TipoColuna {
    return this.infoSub(q)?.tipo ?? 'texto';
  }

  private infoSub(q: Consulta): { tipo: TipoColuna; casas?: number } | null {
    if (q.corpo.k !== 'nucleo' || !q.corpo.itens.length) return null;
    try {
      const n = q.corpo;
      const fontes = n.from ? [n.from, ...n.joins.map((j) => j.fonte)].map((f) => this.relacao(f, undefined, new Map())) : [];
      return { tipo: this.tipoDe(n.itens[0].e, fontes), casas: this.casasDe(n.itens[0].e, fontes) };
    } catch {
      return null;
    }
  }

  /** Conta exata (DECIMAL/INT) ou aproximada (FLOAT)? Só a exata é arredondada. */
  private exato(e: Expr): boolean {
    let flut = false;
    visitar(e, (x) => {
      if ((x.k === 'lit' && x.flutuante) || (x.k === 'cast' && /^(FLOAT|REAL)/.test(x.tipo))) flut = true;
    });
    return !flut;
  }

  /**
   * Casas decimais do resultado, pelas regras de precisão e escala do SQL Server: DECIMAL(10,2) mostra 2;
   * Preco * 1.05 mostra 4; 7 / 2.0 mostra 6; Preco / 12 mostra 13; AVG de decimal mostra 6; MONEY mostra 4;
   * FLOAT (-1) mostra o número aproximado.
   */
  casasDe(e: Expr, fontes: readonly Rel[]): number | undefined {
    if (!this.exato(e)) return -1;
    if (this.tipoDe(e, fontes) !== 'dec') return undefined;
    const p = this.precisao(e, fontes);
    return p && !p.int ? p.s : undefined;
  }

  /** Precisão e escala de uma expressão numérica exata (int = INT, tratado como DECIMAL(10,0) nas contas). */
  private precisao(e: Expr, fontes: readonly Rel[]): { p: number; s: number; int?: boolean } | undefined {
    const INT = { p: 10, s: 0, int: true };
    const dec = (p: number, s: number) => ({ p, s });
    switch (e.k) {
      case 'lit': {
        if (typeof e.v !== 'number') return undefined;
        if (!e.dec) return INT;
        const s = e.escala ?? 0;
        const inteiro = Math.trunc(Math.abs(e.v));
        return dec(Math.max(1, (inteiro ? String(inteiro).length : 0) + s), s);
      }
      case 'col': {
        const t = this.tipoDe(e, fontes);
        return t === 'int' ? INT : t === 'dec' ? dec(10, 2) : undefined;
      }
      case 'neg':
        return this.precisao(e.e, fontes);
      case 'cast': {
        const m = /^(DECIMAL|NUMERIC)(?:\((\d+)(?:,(\d+))?\))?/.exec(e.tipo);
        if (m) return dec(Number(m[2] ?? 18), Number(m[3] ?? 0));
        if (/^SMALLMONEY/.test(e.tipo)) return dec(10, 4);
        if (/^MONEY/.test(e.tipo)) return dec(19, 4);
        if (/^(INT|SMALLINT|TINYINT|BIGINT|BIT)/.test(e.tipo)) return INT;
        return undefined;
      }
      case 'bin': {
        const a = this.precisao(e.a, fontes);
        const b = this.precisao(e.b, fontes);
        if (!a || !b) return a ?? b;
        if (a.int && b.int) return INT;
        let p: number;
        let s: number;
        if (e.op === '*') {
          p = a.p + b.p + 1;
          s = a.s + b.s;
        } else if (e.op === '/') {
          s = Math.max(6, a.s + b.p + 1);
          p = a.p - a.s + b.s + s;
        } else if (e.op === '%') {
          s = Math.max(a.s, b.s);
          p = Math.min(a.p - a.s, b.p - b.s) + s;
        } else {
          s = Math.max(a.s, b.s);
          p = s + Math.max(a.p - a.s, b.p - b.s) + 1;
        }
        if (p > 38) {
          // Passou de 38 dígitos: o SQL Server sacrifica casas decimais, mas guarda ao menos 6.
          s = Math.min(s, Math.max(6, 38 - (p - s)));
          p = 38;
        }
        return dec(p, s);
      }
      case 'func': {
        const a = e.args[0] ? this.precisao(e.args[0], fontes) : undefined;
        switch (e.nome) {
          case 'AVG':
            return a?.int ? INT : a && dec(38, Math.max(6, a.s));
          case 'SUM':
            return a?.int ? INT : a && dec(38, a.s);
          case 'MIN': case 'MAX': case 'ROUND': case 'ABS': case 'LAG': case 'LEAD': case 'FIRST_VALUE': case 'LAST_VALUE': case 'NULLIF':
            return a;
          case 'ISNULL':
            return a ?? (e.args[1] && this.precisao(e.args[1], fontes));
          case 'COALESCE': {
            const ps = e.args.map((x) => this.precisao(x, fontes)).filter((x) => !!x);
            if (!ps.length) return undefined;
            if (ps.every((x) => x.int)) return INT;
            const s = Math.max(...ps.map((x) => x.s));
            return dec(Math.max(...ps.map((x) => x.p - x.s)) + s, s);
          }
          case 'CEILING': case 'FLOOR':
            return a && (a.int ? INT : dec(a.p, 0));
          case 'IIF':
            return e.args.length === 3 ? this.precisao({ k: 'case', quando: [{ se: e.args[0], entao: e.args[1] }], senao: e.args[2] }, fontes) : undefined;
          case 'COUNT': case 'LEN': case 'YEAR': case 'MONTH': case 'DAY': case 'DATEDIFF': case 'DATEPART': case 'ROW_NUMBER': case 'RANK': case 'DENSE_RANK': case 'NTILE':
            return INT;
          default:
            return undefined;
        }
      }
      case 'case': {
        const ps = [...e.quando.map((q) => q.entao), ...(e.senao ? [e.senao] : [])].map((x) => this.precisao(x, fontes)).filter((x) => !!x);
        if (!ps.length) return undefined;
        if (ps.every((x) => x.int)) return INT;
        const s = Math.max(...ps.map((x) => x.s));
        return dec(Math.max(...ps.map((x) => x.p - x.s)) + s, s);
      }
      case 'var':
        return e.tipo ? this.precisao({ k: 'cast', e: { k: 'lit', v: null }, tipo: e.tipo, tentativa: false }, fontes) : undefined;
      case 'fnu': {
        const f = this.funcoes.get(e.nome.toLowerCase());
        return f?.retorno ? this.precisao({ k: 'cast', e: { k: 'lit', v: null }, tipo: f.retorno, tentativa: false }, fontes) : undefined;
      }
      case 'sub': {
        const i = this.infoSub(e.sub);
        return i?.tipo === 'int' ? INT : i?.tipo === 'dec' && i.casas !== undefined && i.casas >= 0 ? dec(38, i.casas) : undefined;
      }
      default:
        return undefined;
    }
  }

  private calcularJanela(w: Expr & { k: 'func' }, unidades: readonly { comb: Comb; grupo?: Comb[] }[], fontes: readonly Rel[], pai: Ctx | undefined, ctes: Map<string, Rel>): Valor[] {
    const over = w.over!;
    const ctx = (i: number): Ctx => ({ fontes, comb: unidades[i].comb, grupo: unidades[i].grupo, pai, ctes });
    const part = new Map<string, number[]>();
    unidades.forEach((_, i) => {
      const k = over.particao.map((p) => chaveValor(this.avaliar(p, ctx(i)))).join('\u0001');
      const l = part.get(k);
      if (l) l.push(i);
      else part.set(k, [i]);
    });
    const out: Valor[] = new Array(unidades.length).fill(null);
    for (const membros of part.values()) {
      const chaves = new Map(membros.map((i) => [i, over.ordem.map((o) => this.avaliar(o.e, ctx(i)))]));
      const ord = [...membros].sort((a, b) => compararChaves(chaves.get(a)!, chaves.get(b)!, over.ordem) || a - b);
      const igual = (a: number, b: number) => compararChaves(chaves.get(a)!, chaves.get(b)!, over.ordem) === 0;
      const arg = (i: number, n = 0) => (w.args[n] ? this.avaliar(w.args[n], ctx(i)) : null);
      ord.forEach((i, pos) => {
        switch (w.nome) {
          case 'ROW_NUMBER':
            out[i] = pos + 1;
            break;
          case 'RANK': {
            let r = pos;
            while (r > 0 && igual(ord[r - 1], i)) r--;
            out[i] = r + 1;
            break;
          }
          case 'DENSE_RANK': {
            let d = 1;
            for (let k = 1; k <= pos; k++) if (!igual(ord[k - 1], ord[k])) d++;
            out[i] = d;
            break;
          }
          case 'NTILE': {
            const nt = Number(arg(i) ?? 1);
            const tam = ord.length;
            const base = Math.floor(tam / nt);
            const resto = tam % nt;
            let acc = 0;
            for (let g = 1; g <= nt; g++) {
              acc += base + (g <= resto ? 1 : 0);
              if (pos < acc) {
                out[i] = g;
                break;
              }
            }
            break;
          }
          case 'LAG': case 'LEAD': {
            const desl = w.args[1] ? Number(this.avaliar(w.args[1], ctx(i)) ?? 1) : 1;
            const alvo = w.nome === 'LAG' ? pos - desl : pos + desl;
            out[i] = alvo >= 0 && alvo < ord.length ? arg(ord[alvo]) : w.args[2] ? arg(i, 2) : null;
            break;
          }
          case 'FIRST_VALUE':
            out[i] = arg(ord[0]);
            break;
          case 'LAST_VALUE': {
            let f = pos;
            while (f + 1 < ord.length && igual(ord[f + 1], i)) f++;
            out[i] = arg(ord[f]);
            break;
          }
          default: {
            if (!AGREGADAS.has(w.nome)) throw new ErroSql(`A função ${w.nome} não aceita OVER.`);
            // Agregada com OVER: com ORDER BY, acumulada até a linha atual (e as empatadas); sem, a partição inteira.
            let fim = ord.length - 1;
            if (over.ordem.length) {
              fim = pos;
              while (fim + 1 < ord.length && igual(ord[fim + 1], i)) fim++;
            }
            const janela = ord.slice(0, fim + 1);
            out[i] = this.agregar(w, janela.map((k) => ctx(k)));
          }
        }
      });
    }
    return out;
  }

  private agregar(f: Expr & { k: 'func' }, ctxs: readonly Ctx[]): Valor {
    if (f.nome === 'COUNT' && !f.args.length) return ctxs.length;
    let vals = ctxs.map((c) => this.avaliar(f.args[0], c)).filter((v) => v !== null);
    if (f.distinct) vals = unicas(vals.map((v) => [v]), (l) => chaveValor(l[0])).map((l) => l[0]);
    switch (f.nome) {
      case 'COUNT': case 'COUNT_BIG':
        return vals.length;
      case 'SUM':
        return vals.length ? arred(vals.reduce<number>((s, v) => s + num(v), 0)) : null;
      case 'AVG': {
        if (!vals.length) return null;
        const s = vals.reduce<number>((acc, v) => acc + num(v), 0) / vals.length;
        const tipo = this.tipoDe(f.args[0], ctxs[0]?.fontes ?? []);
        return tipo === 'int' ? Math.trunc(s) : arred(s, 6);
      }
      case 'MIN':
        return vals.length ? vals.reduce((a, b) => (comparar(a, b) <= 0 ? a : b)) : null;
      case 'MAX':
        return vals.length ? vals.reduce((a, b) => (comparar(a, b) >= 0 ? a : b)) : null;
      case 'STRING_AGG': {
        const sep = String(this.avaliar(f.args[1], ctxs[0] ?? this.ctxVazio(new Map())) ?? '');
        return vals.length ? vals.map((v) => formatar(v)).join(sep) : null;
      }
      default:
        throw new ErroSql(`Função de agregação desconhecida: ${f.nome}.`);
    }
  }

  avaliar(e: Expr, ctx: Ctx): Valor {
    switch (e.k) {
      case 'lit':
        return e.v;
      case 'col':
        return this.resolver(e, ctx);
      case 'estrela':
        throw new ErroSql('* só pode aparecer na lista do SELECT ou em COUNT(*).');
      case 'neg': {
        const v = this.avaliar(e.e, ctx);
        return v === null ? null : -num(v);
      }
      case 'not': {
        const v = asBool(this.avaliar(e.e, ctx));
        return v === null ? null : !v;
      }
      case 'bin':
        return this.binario(e, ctx);
      case 'case': {
        // O CASE tem um tipo só (o de maior precedência entre os ramos): um ramo texto escolhido precisa converter.
        const alvo = this.tipoDe(e, ctx.fontes);
        const base = e.base ? this.avaliar(e.base, ctx) : undefined;
        for (const w of e.quando) {
          const ok = base !== undefined ? igualdade(base, this.avaliar(w.se, ctx)) : asBool(this.avaliar(w.se, ctx));
          if (ok === true) return this.paraTipo(this.avaliar(w.entao, ctx), w.entao, alvo, ctx);
        }
        return e.senao ? this.paraTipo(this.avaliar(e.senao, ctx), e.senao, alvo, ctx) : null;
      }
      case 'in': {
        const v = this.avaliar(e.e, ctx);
        const lista = e.sub ? this.subconsulta(e.sub, ctx, true).map((l) => l[0]) : e.lista!.map((x) => this.avaliar(x, ctx));
        if (v === null) return null;
        let temNulo = false;
        for (const x of lista) {
          if (x === null) temNulo = true;
          else if (igualdade(v, x)) return !e.neg;
        }
        // NOT IN com um NULL na lista nunca é verdadeiro (armadilha clássica).
        return temNulo ? null : e.neg;
      }
      case 'between': {
        const v = this.avaliar(e.e, ctx);
        const a = this.avaliar(e.a, ctx);
        const b = this.avaliar(e.b, ctx);
        if (v === null || a === null || b === null) return null;
        const dentro = comparar(v, a) >= 0 && comparar(v, b) <= 0;
        return e.neg ? !dentro : dentro;
      }
      case 'like': {
        const v = this.avaliar(e.e, ctx);
        const p = this.avaliar(e.padrao, ctx);
        if (v === null || p === null) return null;
        const ok = regexLike(String(p)).test(formatar(v));
        return e.neg ? !ok : ok;
      }
      case 'isnull': {
        const v = this.avaliar(e.e, ctx);
        return e.neg ? v !== null : v === null;
      }
      case 'exists':
        return this.subconsulta(e.sub, ctx, false).length > 0;
      case 'sub': {
        const r = this.subconsulta(e.sub, ctx, true);
        if (r.length > 1) throw new ErroSql('A subconsulta devolveu mais de um valor, mas foi usada onde cabe um valor só (=, <, >...). Use IN, ou garanta uma linha só.');
        return r[0]?.[0] ?? null;
      }
      case 'cast':
        return converter(this.avaliar(e.e, ctx), e.tipo, e.tentativa, e.estilo ? Number(this.avaliar(e.estilo, ctx)) : undefined);
      case 'func':
        return this.funcao(e, ctx);
      case 'var':
        return this.variavel(e.nome, ctx);
      case 'fnu': {
        const f = this.funcaoDoUsuario(e.nome, e.args.length, false);
        const vars = new Map(f.params.map((p, i) => [p.nome.toLowerCase(), converter(this.avaliar(e.args[i], ctx), p.tipo, false)] as const));
        return converter(this.avaliar(f.corpo!, { fontes: [], comb: [], ctes: new Map(), vars }), f.retorno!, false);
      }
    }
  }

  /** Converte o valor escolhido por ISNULL/COALESCE/CASE/IIF para o tipo do resultado, quando o tipo do argumento é outro. */
  private paraTipo(v: Valor, arg: Expr, alvo: TipoColuna, ctx: Ctx): Valor {
    if (v === null || alvo === 'texto' || typeof v !== 'string') return v;
    if (this.tipoDe(arg, ctx.fontes) === alvo) return v;
    return paraTipoValor(v, alvo);
  }

  private variavel(nome: string, ctx: Ctx): Valor {
    if (nome.toUpperCase() === '@@ROWCOUNT') return this.linhasAfetadas;
    if (nome.toUpperCase() === '@@TRANCOUNT') return this.nivelTran;
    for (let c: Ctx | undefined = ctx; c; c = c.pai) {
      if (c.vars?.has(nome.toLowerCase())) return c.vars.get(nome.toLowerCase())!;
    }
    throw new ErroSql(`É preciso declarar a variável escalar "${nome}".`);
  }

  private funcaoDoUsuario(nome: string, nArgs: number, tabela: boolean): Comando & { k: 'funcao' } {
    const f = this.funcoes.get(nome.toLowerCase());
    if (!f || !!f.q !== tabela) {
      throw new ErroSql(tabela ? `Nome de objeto inválido '${nome}'. Essa function de tabela não existe neste banco.` : `Não foi encontrada a function "dbo.${nome}". Crie-a com CREATE FUNCTION antes de usar.`);
    }
    if (f.params.length !== nArgs) throw new ErroSql(`A function ${f.nome} espera ${f.params.length} argumento(s) e recebeu ${nArgs}.`);
    return f;
  }

  private subconsulta(q: Consulta, ctx: Ctx, umaColuna: boolean): Valor[][] {
    const r = this.consulta(q, ctx, ctx.ctes);
    if (umaColuna && r.colunas.length !== 1) throw new ErroSql('Esta subconsulta precisa devolver uma coluna só.');
    return r.linhas;
  }

  private binario(e: Expr & { k: 'bin' }, ctx: Ctx): Valor {
    if (e.op === 'AND' || e.op === 'OR') {
      const a = asBool(this.avaliar(e.a, ctx));
      if (e.op === 'AND' && a === false) return false;
      if (e.op === 'OR' && a === true) return true;
      const b = asBool(this.avaliar(e.b, ctx));
      if (e.op === 'AND') return a === true && b === true ? true : b === false ? false : null;
      return b === true ? true : a === false && b === false ? false : null;
    }
    const a = this.avaliar(e.a, ctx);
    const b = this.avaliar(e.b, ctx);
    if (a === null || b === null) return null;
    switch (e.op) {
      case '=':
        return igualdade(a, b);
      case '<>':
        return !igualdade(a, b);
      case '<':
        return comparar(a, b) < 0;
      case '>':
        return comparar(a, b) > 0;
      case '<=':
        return comparar(a, b) <= 0;
      case '>=':
        return comparar(a, b) >= 0;
      case '+':
        if (typeof a === 'string' && typeof b === 'string') return a + b;
        if (typeof a === 'string' && !eNumerico(a)) {
          if (ehData(a)) return somarDias(a, num(b));
          throw new ErroSql(`Falha ao converter o texto '${a}' para número. Para juntar texto com número, converta o número: CAST(... AS VARCHAR).`);
        }
        if (typeof b === 'string' && !eNumerico(b)) throw new ErroSql(`Falha ao converter o texto '${b}' para número. Para juntar texto com número, converta o número: CAST(... AS VARCHAR).`);
        return this.exato(e) ? arred(num(a) + num(b)) : num(a) + num(b);
      case '-':
        if (typeof a === 'string' && ehData(a)) return somarDias(a, -num(b));
        return this.exato(e) ? arred(num(a) - num(b)) : num(a) - num(b);
      case '*':
        return this.exato(e) ? arred(num(a) * num(b)) : num(a) * num(b);
      case '/': {
        if (num(b) === 0) throw new ErroSql('Erro de divisão por zero.');
        const inteiros = this.tipoDe(e.a, ctx.fontes) === 'int' && this.tipoDe(e.b, ctx.fontes) === 'int';
        return inteiros ? Math.trunc(num(a) / num(b)) : this.exato(e) ? arred(num(a) / num(b), this.casasDe(e, ctx.fontes) ?? 6) : num(a) / num(b);
      }
      case '%':
        return num(a) % num(b);
    }
    throw new ErroSql(`Operador desconhecido: ${e.op}.`);
  }

  private funcao(e: Expr & { k: 'func' }, ctx: Ctx): Valor {
    if (e.over) {
      if (!ctx.janela?.has(e)) throw new ErroSql('Funções de janela (OVER) só podem aparecer no SELECT ou no ORDER BY.');
      return ctx.janela.get(e)!;
    }
    if (AGREGADAS.has(e.nome)) {
      if (!ctx.grupo) throw new ErroSql(`${e.nome} é uma agregação: ela só pode aparecer no SELECT, no HAVING ou no ORDER BY.`);
      return this.agregar(e, ctx.grupo.map((comb) => ({ ...ctx, comb, grupo: undefined })));
    }
    if (JANELA.has(e.nome)) throw new ErroSql(`A função ${e.nome} precisa de OVER (...).`);
    const parte = () => {
      const p = e.args[0];
      if (p?.k !== 'col' || p.tabela) throw new ErroSql(`${e.nome} começa com a parte da data: DAY, MONTH, YEAR...`);
      return parteData(p.nome);
    };
    const a = (i: number) => (e.args[i] ? this.avaliar(e.args[i], ctx) : null);
    const n = e.args.length;
    const exigir = (min: number, max = min) => {
      if (n < min || n > max) throw new ErroSql(`A função ${e.nome} espera ${min === max ? min : `de ${min} a ${max}`} argumento(s).`);
    };
    switch (e.nome) {
      case 'UPPER': exigir(1); return mapNulo(a(0), (v) => formatar(v).toUpperCase());
      case 'LOWER': exigir(1); return mapNulo(a(0), (v) => formatar(v).toLowerCase());
      case 'LEN': exigir(1); return mapNulo(a(0), (v) => formatar(v).replace(/\s+$/, '').length);
      case 'DATALENGTH': exigir(1); return mapNulo(a(0), (v) => formatar(v).length);
      case 'LTRIM': exigir(1); return mapNulo(a(0), (v) => formatar(v).replace(/^\s+/, ''));
      case 'RTRIM': exigir(1); return mapNulo(a(0), (v) => formatar(v).replace(/\s+$/, ''));
      case 'TRIM': exigir(1); return mapNulo(a(0), (v) => formatar(v).trim());
      case 'LEFT': exigir(2); return mapNulo(a(0), (v) => formatar(v).slice(0, Math.max(0, num(a(1)))));
      case 'RIGHT': exigir(2); return mapNulo(a(0), (v) => { const s = formatar(v); const k = Math.max(0, num(a(1))); return k ? s.slice(-k) : ''; });
      case 'SUBSTRING': exigir(3); return mapNulo(a(0), (v) => { const ini = num(a(1)); const len = num(a(2)); const s = formatar(v); const de = Math.max(1, ini); const ate = ini + len; return s.slice(de - 1, Math.max(de - 1, ate - 1)); });
      case 'REPLACE': exigir(3); return mapNulo(a(0), (v) => { const de = String(a(1) ?? ''); return de ? formatar(v).replace(new RegExp(escapar(de), 'gi'), String(a(2) ?? '')) : formatar(v); });
      case 'REPLICATE': exigir(2); return mapNulo(a(0), (v) => formatar(v).repeat(Math.max(0, num(a(1)))));
      case 'REVERSE': exigir(1); return mapNulo(a(0), (v) => [...formatar(v)].reverse().join(''));
      case 'CHARINDEX': exigir(2, 3); { const p = a(0); const s = a(1); if (p === null || s === null) return null; return formatar(s).toLowerCase().indexOf(formatar(p).toLowerCase(), Math.max(0, num(a(2) ?? 1) - 1)) + 1; }
      case 'CONCAT': return e.args.map((_, i) => { const v = a(i); return v === null ? '' : formatar(v, this.tipoDe(e.args[i], ctx.fontes)); }).join('');
      case 'CONCAT_WS': { const sep = formatar(a(0) ?? ''); return e.args.slice(1).map((_, i) => a(i + 1)).filter((v) => v !== null).map((v) => formatar(v)).join(sep); }
      // O resultado tem um tipo só: o do 1º argumento no ISNULL, o de maior precedência no COALESCE. Um texto que
      // não converte para esse tipo dá erro (COALESCE(PagoEm, 'não pago') falha na conversão para data).
      case 'ISNULL': exigir(2); { const v = a(0); return v === null ? this.paraTipo(a(1), e.args[1], this.tipoDe(e.args[0], ctx.fontes), ctx) : v; }
      case 'COALESCE': {
        const alvo = this.tipoDe(e, ctx.fontes);
        for (let i = 0; i < n; i++) { const v = a(i); if (v !== null) return this.paraTipo(v, e.args[i], alvo, ctx); }
        return null;
      }
      case 'NULLIF': exigir(2); { const x = a(0); const y = a(1); return x !== null && y !== null && igualdade(x, y) ? null : x; }
      case 'IIF': exigir(3); { const k = asBool(a(0)) === true ? 1 : 2; return this.paraTipo(a(k), e.args[k], this.tipoDe(e, ctx.fontes), ctx); }
      case 'ROUND': exigir(2, 3); return mapNulo(a(0), (v) => { const d = num(a(1)); const f = 10 ** d; return a(2) ? Math.trunc(num(v) * f) / f : Math.round(num(v) * f + Number.EPSILON * Math.sign(num(v))) / f; });
      case 'ABS': exigir(1); return mapNulo(a(0), (v) => Math.abs(num(v)));
      case 'CEILING': exigir(1); return mapNulo(a(0), (v) => Math.ceil(num(v)));
      case 'FLOOR': exigir(1); return mapNulo(a(0), (v) => Math.floor(num(v)));
      case 'POWER': exigir(2); return mapNulo(a(0), (v) => num(v) ** num(a(1)));
      case 'SQRT': exigir(1); return mapNulo(a(0), (v) => Math.sqrt(num(v)));
      case 'SIGN': exigir(1); return mapNulo(a(0), (v) => Math.sign(num(v)));
      case 'GETDATE': case 'SYSDATETIME': case 'CURRENT_TIMESTAMP': exigir(0); return this.agora;
      case 'YEAR': exigir(1); return mapNulo(a(0), (v) => partes(v).a);
      case 'MONTH': exigir(1); return mapNulo(a(0), (v) => partes(v).m);
      case 'DAY': exigir(1); return mapNulo(a(0), (v) => partes(v).d);
      case 'DATEPART': exigir(2); { const p = parte(); return mapNulo(a(1), (v) => valorParte(v, p)); }
      case 'DATENAME': exigir(2); { const p = parte(); return mapNulo(a(1), (v) => (p === 'month' ? MESES[partes(v).m - 1] : p === 'weekday' ? DIAS[diaSemana(v)] : String(valorParte(v, p)))); }
      case 'DATEDIFF': exigir(3); { const p = parte(); const x = a(1); const y = a(2); if (x === null || y === null) return null; return diferenca(p, String(x), String(y)); }
      case 'DATEADD': exigir(3); { const p = parte(); const q = a(1); const d = a(2); if (q === null || d === null) return null; return somar(p, num(q), String(d)); }
      case 'EOMONTH': exigir(1, 2); return mapNulo(a(0), (v) => { const { a: y, m } = partes(v); const k = num(a(1) ?? 0); const dt = new Date(Date.UTC(y, m + k, 0)); return isoData(dt); });
      case 'DATEFROMPARTS': exigir(3); return isoData(new Date(Date.UTC(num(a(0)), num(a(1)) - 1, num(a(2)))));
      case 'FORMAT': exigir(2, 3); return mapNulo(a(0), (v) => formatarComo(v, String(a(1) ?? '')));
      default:
        throw new ErroSql(`'${e.nome}' não é uma função conhecida nesta cena.`);
    }
  }

  // ----- Alterações ------------------------------------------------------------------------------------------

  private viva(nome: string): TabelaViva {
    const t = this.tabelas.get(nome.toLowerCase());
    if (!t) throw new ErroSql(`Nome de objeto inválido '${nome}'. Essa tabela não existe neste banco.`);
    return t;
  }

  private insert(c: Comando & { k: 'insert' }): ResultadoEfeito {
    const t = this.viva(c.tabela);
    const antes = t.linhas.map((l) => [...l]);
    const identidade = t.pk && t.colunas.find((x) => x.nome === t.pk)?.tipo === 'int' ? t.pk : undefined;
    const alvo = c.colunas ?? t.colunas.filter((x) => x.nome !== identidade).map((x) => x.nome);
    const idx = alvo.map((nome) => {
      const i = t.colunas.findIndex((x) => x.nome.toLowerCase() === nome.toLowerCase());
      if (i < 0) throw new ErroSql(`Nome de coluna inválido '${nome}' na tabela ${t.nome}.`);
      if (identidade && t.colunas[i].nome === identidade) throw new ErroSql(`A coluna ${identidade} é IDENTITY: o banco gera o número sozinho. Tire-a da lista do INSERT.`);
      return i;
    });
    const ctx = this.ctxVazio(new Map());
    const valores = c.valores ? c.valores.map((l) => l.map((x) => this.avaliar(x, ctx))) : this.consulta(c.q!, undefined, new Map()).linhas;
    const novas: Valor[][] = [];
    for (const v of valores) {
      if (v.length !== idx.length) {
        throw new ErroSql(`O INSERT tem ${idx.length} coluna(s) e ${v.length} valor(es). Cada coluna da lista precisa de um valor, na mesma ordem.`);
      }
      const linha: Valor[] = t.colunas.map(() => null);
      idx.forEach((ci, k) => (linha[ci] = converterPara(v[k], t.colunas[ci])));
      if (identidade) {
        const pi = t.colunas.findIndex((x) => x.nome === identidade);
        linha[pi] = t.proxId++;
      }
      novas.push(linha);
    }
    for (const l of novas) this.validarLinha(t, l, [...t.linhas, ...novas.filter((x) => x !== l)]);
    t.linhas.push(...novas);
    const ins = novas.map((_, k) => antes.length + k);
    return {
      k: 'efeito', comando: 'INSERT', texto: c.texto, tabela: t.nome, colunas: colunasRes(t), antes, depois: t.linhas.map((l) => [...l]),
      inseridas: ins, alteradas: [], removidas: [], mensagem: `(${novas.length} linha${novas.length === 1 ? '' : 's'} afetada${novas.length === 1 ? '' : 's'})`,
    };
  }

  /** Linhas de `t` que o WHERE (e o FROM/JOIN opcional do UPDATE/DELETE) alcança, com o contexto de cada uma. */
  private alcancadas(t: TabelaViva, alvo: string, from: Fonte | undefined, joins: readonly Juncao[], where: Expr | undefined): { i: number; ctx: Ctx }[] {
    const ctes = new Map<string, Rel>();
    if (!from) {
      const rel: Rel = { alias: t.nome, nome: t.nome, colunas: colunasRes(t), linhas: t.linhas };
      if (where) this.conferir(where, [rel], undefined, ctes);
      return t.linhas
        .map((l, i) => ({ i, ctx: { fontes: [rel], comb: [l], ctes } as Ctx }))
        .filter((x) => !where || asBool(this.avaliar(where, x.ctx)) === true);
    }
    const { fontes, combs } = this.combinar(from, joins, undefined, ctes);
    const fi = fontes.findIndex((f) => f.alias.toLowerCase() === alvo.toLowerCase() || f.nome.toLowerCase() === alvo.toLowerCase());
    if (fi < 0) throw new ErroSql(`'${alvo}' precisa aparecer no FROM.`);
    const vistos = new Set<number>();
    const out: { i: number; ctx: Ctx }[] = [];
    for (const comb of combs) {
      const ctx: Ctx = { fontes, comb, ctes };
      if (where && asBool(this.avaliar(where, ctx)) !== true) continue;
      const i = t.linhas.indexOf(comb[fi] as Valor[]);
      if (i >= 0 && !vistos.has(i)) {
        vistos.add(i);
        out.push({ i, ctx });
      }
    }
    return out;
  }

  private update(c: Comando & { k: 'update' }): ResultadoEfeito {
    const nomeTabela = c.from ? this.nomeDoAlvo(c.alvo, c.from, c.joins) : c.alvo;
    const t = this.viva(nomeTabela);
    const antes = t.linhas.map((l) => [...l]);
    const sets = c.sets.map((s) => {
      const ci = t.colunas.findIndex((x) => x.nome.toLowerCase() === s.col.toLowerCase());
      if (ci < 0) throw new ErroSql(`Nome de coluna inválido '${s.col}' na tabela ${t.nome}.`);
      if (t.pk && t.colunas[ci].nome === t.pk) throw new ErroSql(`Não é possível alterar a coluna ${t.pk}: ela é a chave primária (IDENTITY).`);
      return { ci, e: s.e };
    });
    const alvo = this.alcancadas(t, c.alvo, c.from, c.joins, c.where);
    const novas = alvo.map(({ i, ctx }) => {
      const l = [...t.linhas[i]];
      for (const s of sets) l[s.ci] = converterPara(this.avaliar(s.e, ctx), t.colunas[s.ci]);
      return { i, l };
    });
    const depois = t.linhas.map((l) => [...l]);
    for (const x of novas) depois[x.i] = x.l;
    for (const x of novas) this.validarLinha(t, x.l, depois.filter((_, k) => k !== x.i));
    this.validarReferencias(t, antes, depois);
    t.linhas = depois;
    const alteradas = novas.map((x) => ({ linha: x.i, colunas: sets.map((s) => s.ci).filter((ci) => !igualEstrito(antes[x.i][ci], x.l[ci])) }));
    return {
      k: 'efeito', comando: 'UPDATE', texto: c.texto, tabela: t.nome, colunas: colunasRes(t), antes, depois: t.linhas.map((l) => [...l]),
      inseridas: [], alteradas, removidas: [], mensagem: `(${novas.length} linha${novas.length === 1 ? '' : 's'} afetada${novas.length === 1 ? '' : 's'})`,
    };
  }

  private nomeDoAlvo(alvo: string, from: Fonte, joins: readonly Juncao[]): string {
    for (const f of [from, ...joins.map((j) => j.fonte)]) {
      if (f.k === 'tabela' && ((f.alias ?? f.nome).toLowerCase() === alvo.toLowerCase() || f.nome.toLowerCase() === alvo.toLowerCase())) return f.nome;
    }
    return alvo;
  }

  private delete(c: Comando & { k: 'delete' }): ResultadoEfeito {
    const nomeTabela = c.from ? this.nomeDoAlvo(c.alvo, c.from, c.joins) : c.alvo;
    const t = this.viva(nomeTabela);
    const antes = t.linhas.map((l) => [...l]);
    const removidas = this.alcancadas(t, c.alvo, c.from, c.joins, c.where).map((x) => x.i).sort((a, b) => a - b);
    const depois = antes.filter((_, i) => !removidas.includes(i));
    this.validarReferencias(t, antes, depois);
    t.linhas = depois.map((l) => [...l]);
    return {
      k: 'efeito', comando: 'DELETE', texto: c.texto, tabela: t.nome, colunas: colunasRes(t), antes, depois: t.linhas.map((l) => [...l]),
      inseridas: [], alteradas: [], removidas, mensagem: `(${removidas.length} linha${removidas.length === 1 ? '' : 's'} afetada${removidas.length === 1 ? '' : 's'})`,
    };
  }

  /** NOT NULL, chave primária única, CHECK e chaves estrangeiras da própria linha. */
  private validarLinha(t: TabelaViva, l: readonly Valor[], outras: readonly (readonly Valor[])[]): void {
    t.colunas.forEach((col, i) => {
      if (l[i] === null && !col.nulo) throw new ErroRestricao(`Não é possível inserir o valor NULL na coluna '${col.nome}' da tabela ${t.nome}: a coluna não aceita NULL.`);
    });
    if (t.pk) {
      const pi = t.colunas.findIndex((x) => x.nome === t.pk);
      if (outras.some((o) => igualEstrito(o[pi], l[pi]))) throw new ErroRestricao(`Violação da restrição PRIMARY KEY: já existe uma linha com ${t.pk} = ${formatar(l[pi])} em ${t.nome}.`);
    }
    const rel: Rel = { alias: t.nome, nome: t.nome, colunas: colunasRes(t), linhas: [l] };
    for (const k of t.checks) {
      // CHECK recusa só o FALSE: NULL passa (desconhecido não viola).
      if (asBool(this.avaliar(k.e, { fontes: [rel], comb: [l], ctes: new Map() })) === false) {
        throw new ErroRestricao(`O comando conflitou com a restrição CHECK "${k.nome}" (${k.texto}) da tabela ${t.nome}. Nenhuma linha foi alterada por este comando.`);
      }
    }
    for (const fk of t.fks) {
      const ci = t.colunas.findIndex((x) => x.nome === fk.coluna);
      const v = l[ci];
      if (v === null) continue;
      const pai = this.tabelas.get(fk.tabela.toLowerCase());
      if (!pai) continue;
      const ri = pai.colunas.findIndex((x) => x.nome === fk.ref);
      const fonte = pai === t ? [...outras, l] : pai.linhas;
      if (!fonte.some((p) => igualEstrito(p[ri], v))) {
        throw new ErroRestricao(`O comando conflitou com a restrição FOREIGN KEY: ${t.nome}.${fk.coluna} = ${formatar(v)} não existe em ${pai.nome}.${fk.ref}.`);
      }
    }
  }

  /** Quem aponta para linhas removidas/alteradas desta tabela? (o banco impede órfãos). */
  private validarReferencias(t: TabelaViva, antes: readonly (readonly Valor[])[], depois: readonly (readonly Valor[])[]): void {
    for (const filha of this.tabelas.values()) {
      for (const fk of filha.fks) {
        if (fk.tabela.toLowerCase() !== t.nome.toLowerCase()) continue;
        const ri = t.colunas.findIndex((x) => x.nome === fk.ref);
        const ci = filha.colunas.findIndex((x) => x.nome === fk.coluna);
        const existentes = new Set(depois.map((l) => chaveValor(l[ri])));
        const sumidos = antes.filter((l) => !existentes.has(chaveValor(l[ri])));
        const linhasFilha = filha === t ? depois : filha.linhas;
        const orfa = linhasFilha.find((l) => l[ci] !== null && sumidos.some((s) => igualEstrito(s[ri], l[ci])));
        if (orfa) {
          throw new ErroRestricao(`O comando conflitou com a restrição FOREIGN KEY: ${filha.nome}.${fk.coluna} = ${formatar(orfa[ci])} ainda aponta para essa linha de ${t.nome}. Trate os registros de ${filha.nome} antes.`);
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Utilitários
// ---------------------------------------------------------------------------------------------------------------

function msg(e: unknown): string {
  return e instanceof ErroSql ? e.message : e instanceof Error ? `Erro inesperado: ${e.message}` : 'Erro inesperado.';
}

function proximoId(t: Tabela): number {
  const pi = t.pk ? t.colunas.findIndex((x) => x.nome === t.pk) : -1;
  if (pi < 0 || t.colunas[pi].tipo !== 'int') return 1;
  return Math.max(0, ...t.linhas.map((l) => Number(l[pi]) || 0)) + 1;
}

function colunasRes(t: TabelaViva): ColunaRes[] {
  return t.colunas.map((c) => ({ nome: c.nome, tipo: c.tipo, origem: t.nome }));
}

function filhos(e: Expr): Expr[] {
  switch (e.k) {
    case 'bin': return [e.a, e.b];
    case 'fnu': return [...e.args];
    case 'not': case 'neg': return [e.e];
    case 'func': return [...(COM_PARTE.has(e.nome) ? e.args.slice(1) : e.args), ...(e.over ? [...e.over.particao, ...e.over.ordem.map((o) => o.e)] : [])];
    case 'case': return [...(e.base ? [e.base] : []), ...e.quando.flatMap((w) => [w.se, w.entao]), ...(e.senao ? [e.senao] : [])];
    case 'in': return [e.e, ...(e.lista ?? [])];
    case 'between': return [e.e, e.a, e.b];
    case 'like': return [e.e, e.padrao];
    case 'isnull': return [e.e];
    case 'cast': return [e.e, ...(e.estilo ? [e.estilo] : [])];
    default: return [];
  }
}

function visitar(e: Expr, f: (x: Expr) => void): void {
  f(e);
  // Não desce em agregadas/janela para conferir colunas: elas são conferidas do mesmo jeito.
  filhos(e).forEach((x) => visitar(x, f));
}

function temAgregada(e: Expr): boolean {
  if (e.k === 'func' && AGREGADAS.has(e.nome) && !e.over) return true;
  if (e.k === 'sub' || e.k === 'exists') return false;
  return filhos(e).some(temAgregada);
}

function coletarJanela(e: Expr, out: (Expr & { k: 'func' })[]): void {
  if (e.k === 'func' && e.over) out.push(e);
  filhos(e).forEach((x) => coletarJanela(x, out));
}

function mesmaExpr(a: Expr, b: Expr): boolean {
  if (a.k === 'col' && b.k === 'col') {
    return a.nome.toLowerCase() === b.nome.toLowerCase() && (!a.tabela || !b.tabela || a.tabela.toLowerCase() === b.tabela.toLowerCase());
  }
  return JSON.stringify(normal(a)) === JSON.stringify(normal(b));
}

function normal(e: unknown): unknown {
  if (Array.isArray(e)) return e.map(normal);
  if (e && typeof e === 'object') {
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(e)) o[k] = typeof v === 'string' && (k === 'nome' || k === 'tabela') ? v.toLowerCase() : normal(v);
    return o;
  }
  return e;
}

function unicas<T>(l: readonly T[], chave: (x: T) => string): T[] {
  const vistos = new Set<string>();
  return l.filter((x) => {
    const k = chave(x);
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}

export function chaveValor(v: Valor): string {
  if (v === null) return '\u0000';
  if (typeof v === 'number') return 'n' + v;
  if (typeof v === 'boolean') return 'n' + (v ? 1 : 0);
  return eNumerico(v) ? 'n' + Number(v) : 's' + v.toLowerCase();
}

function asBool(v: Valor): boolean | null {
  if (v === null) return null;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  throw new ErroSql(`Esperava uma condição (verdadeiro ou falso) e veio o valor '${v}'.`);
}

function eNumerico(s: string): boolean {
  return /^\s*-?\d+(\.\d+)?\s*$/.test(s);
}

function ehData(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}/.test(s);
}

function num(v: Valor): number {
  if (v === null) return 0;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (eNumerico(v)) return Number(v);
  throw new ErroSql(`Falha ao converter o valor '${v}' para número.`);
}

function arred(n: number, casas = 4): number {
  const f = 10 ** casas;
  return Math.round(n * f) / f;
}

function comparar(a: Valor, b: Valor): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? -1 : 1;
  if (typeof a === 'number' || typeof b === 'number' || typeof a === 'boolean' || typeof b === 'boolean') {
    if (typeof a === 'string' && !eNumerico(a)) throw new ErroSql(`Falha ao converter o texto '${a}' para número na comparação.`);
    if (typeof b === 'string' && !eNumerico(b)) throw new ErroSql(`Falha ao converter o texto '${b}' para número na comparação.`);
    return num(a) - num(b);
  }
  if (ehData(a) && ehData(b)) {
    const x = a.length === 10 ? a + ' 00:00:00.000' : a;
    const y = b.length === 10 ? b + ' 00:00:00.000' : b;
    return x < y ? -1 : x > y ? 1 : 0;
  }
  return COLL.compare(a.replace(/\s+$/, ''), b.replace(/\s+$/, ''));
}

function igualdade(a: Valor, b: Valor): boolean | null {
  if (a === null || b === null) return null;
  return comparar(a, b) === 0;
}

function igualEstrito(a: Valor, b: Valor): boolean {
  return a === null || b === null ? a === b : comparar(a, b) === 0;
}

function compararChaves(a: readonly Valor[], b: readonly Valor[], ordem: readonly ItemOrdem[]): number {
  for (let i = 0; i < ordem.length; i++) {
    // NULL vem primeiro no ASC (como no SQL Server).
    const c = comparar(a[i], b[i]);
    if (c !== 0) return ordem[i].desc ? -c : c;
  }
  return 0;
}

function regexLike(p: string): RegExp {
  let r = '';
  for (let i = 0; i < p.length; i++) {
    const ch = p[i];
    if (ch === '%') r += '.*';
    else if (ch === '_') r += '.';
    else if (ch === '[') {
      const f = p.indexOf(']', i);
      if (f < 0) r += '\\[';
      else {
        const dentro = p.slice(i + 1, f);
        r += dentro.startsWith('^') ? `[^${escaparClasse(dentro.slice(1))}]` : `[${escaparClasse(dentro)}]`;
        i = f;
      }
    } else r += escapar(ch);
  }
  return new RegExp(`^${r}$`, 'is');
}

function escapar(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

function escaparClasse(s: string): string {
  return s.replace(/[\\\]]/g, '\\$&');
}

function mapNulo(v: Valor, f: (v: Valor) => Valor): Valor {
  return v === null ? null : f(v);
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

type Parte = 'year' | 'quarter' | 'month' | 'day' | 'week' | 'weekday' | 'hour' | 'minute' | 'second';
function parteData(nome: string): Parte {
  const n = nome.toLowerCase();
  const m: Record<string, Parte> = {
    year: 'year', yy: 'year', yyyy: 'year', quarter: 'quarter', qq: 'quarter', q: 'quarter', month: 'month', mm: 'month', m: 'month',
    day: 'day', dd: 'day', d: 'day', dayofyear: 'day', dy: 'day', y: 'day', week: 'week', wk: 'week', ww: 'week', weekday: 'weekday', dw: 'weekday',
    hour: 'hour', hh: 'hour', minute: 'minute', mi: 'minute', n: 'minute', second: 'second', ss: 'second', s: 'second',
  };
  const p = m[n];
  if (!p) throw new ErroSql(`'${nome}' não é uma parte de data reconhecida (use DAY, MONTH, YEAR...).`);
  return p;
}

function partes(v: Valor): { a: number; m: number; d: number; h: number; mi: number; s: number } {
  const s = String(v);
  const r = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
  if (!r) throw new ErroSql(`Falha ao converter '${s}' para data.`);
  return { a: +r[1], m: +r[2], d: +r[3], h: +(r[4] ?? 0), mi: +(r[5] ?? 0), s: +(r[6] ?? 0) };
}

function paraDate(v: string): Date {
  const p = partes(v);
  return new Date(Date.UTC(p.a, p.m - 1, p.d, p.h, p.mi, p.s));
}

function isoData(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function diaSemana(v: Valor): number {
  return paraDate(String(v)).getUTCDay();
}

function valorParte(v: Valor, p: Parte): number {
  const x = partes(v);
  switch (p) {
    case 'year': return x.a;
    case 'quarter': return Math.floor((x.m - 1) / 3) + 1;
    case 'month': return x.m;
    case 'day': return x.d;
    case 'week': { const d = paraDate(String(v)); const ini = Date.UTC(x.a, 0, 1); const dia0 = new Date(ini).getUTCDay(); return Math.floor((Math.floor((d.getTime() - ini) / 86400000) + dia0) / 7) + 1; }
    case 'weekday': return diaSemana(v) + 1;
    case 'hour': return x.h;
    case 'minute': return x.mi;
    case 'second': return x.s;
  }
}

function diferenca(p: Parte, a: string, b: string): number {
  const x = partes(a);
  const y = partes(b);
  switch (p) {
    case 'year': return y.a - x.a;
    case 'quarter': return (y.a - x.a) * 4 + (Math.floor((y.m - 1) / 3) - Math.floor((x.m - 1) / 3));
    case 'month': return (y.a - x.a) * 12 + (y.m - x.m);
    case 'day': case 'weekday': return Math.round((Date.UTC(y.a, y.m - 1, y.d) - Date.UTC(x.a, x.m - 1, x.d)) / 86400000);
    case 'week': return Math.floor((Date.UTC(y.a, y.m - 1, y.d) - Date.UTC(x.a, x.m - 1, x.d)) / (7 * 86400000));
    case 'hour': return Math.round((paraDate(b).getTime() - paraDate(a).getTime()) / 3600000);
    case 'minute': return Math.round((paraDate(b).getTime() - paraDate(a).getTime()) / 60000);
    case 'second': return Math.round((paraDate(b).getTime() - paraDate(a).getTime()) / 1000);
  }
}

function somar(p: Parte, n: number, d: string): string {
  const x = partes(d);
  const temHora = d.length > 10;
  let dt: Date;
  switch (p) {
    case 'year': dt = ajustarFimMes(x.a + n, x.m - 1, x.d); break;
    case 'quarter': dt = ajustarFimMes(x.a, x.m - 1 + 3 * n, x.d); break;
    case 'month': dt = ajustarFimMes(x.a, x.m - 1 + n, x.d); break;
    case 'week': dt = new Date(Date.UTC(x.a, x.m - 1, x.d + 7 * n)); break;
    case 'hour': dt = new Date(paraDate(d).getTime() + n * 3600000); break;
    case 'minute': dt = new Date(paraDate(d).getTime() + n * 60000); break;
    case 'second': dt = new Date(paraDate(d).getTime() + n * 1000); break;
    default: dt = new Date(Date.UTC(x.a, x.m - 1, x.d + n));
  }
  if (!temHora) return isoData(dt);
  const resto = p === 'hour' || p === 'minute' || p === 'second' ? dt.toISOString().slice(11, 19) : d.slice(11, 19);
  return `${isoData(dt)} ${resto}${d.slice(19)}`;
}

function ajustarFimMes(a: number, m: number, d: number): Date {
  const ultimo = new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(a, m, Math.min(d, ultimo)));
}

function somarDias(d: string, n: number): string {
  return somar('day', n, d);
}

function tipoDoCast(tipo: string): TipoColuna {
  const t = tipo.replace(/\(.*/, '');
  if (['INT', 'BIGINT', 'SMALLINT', 'TINYINT'].includes(t)) return 'int';
  if (['DECIMAL', 'NUMERIC', 'MONEY', 'FLOAT', 'REAL', 'SMALLMONEY'].includes(t)) return 'dec';
  if (t === 'DATE') return 'data';
  if (['DATETIME', 'DATETIME2', 'SMALLDATETIME'].includes(t)) return 'datahora';
  if (t === 'BIT') return 'bit';
  return 'texto';
}

/** O tipo de maior precedência da lista (texto, se vazia). */
function maiorTipo(tipos: readonly TipoColuna[]): TipoColuna {
  return tipos.reduce<TipoColuna>((m, t) => (PRECEDENCIA.indexOf(t) > PRECEDENCIA.indexOf(m) ? t : m), 'texto');
}

/** Converte um texto para o tipo do resultado (CASE, COALESCE, UNION, VALUES): o que não converte dá erro. */
function paraTipoValor(v: Valor, alvo: TipoColuna): Valor {
  if (v === null || alvo === 'texto' || typeof v !== 'string') return v;
  const cast = { int: 'INT', dec: 'DECIMAL', data: 'DATE', datahora: 'DATETIME', bit: 'INT' }[alvo as string];
  return cast ? converter(v, cast, false) : v;
}

function ramosCase(e: Expr & { k: 'case' }): Expr[] {
  return [...e.quando.map((w) => w.entao), ...(e.senao ? [e.senao] : [])];
}

/** CTE e tabela derivada: toda coluna precisa de nome (a consulta de fora se refere a ela pelo nome). */
function conferirNomes(fonte: string, colunas: readonly ColunaRes[]): void {
  const i = colunas.findIndex((c) => !c.nome);
  if (i >= 0) throw new ErroSql(`Nenhum nome de coluna foi especificado para a coluna ${i + 1} de '${fonte}'.`);
}

/** Lista de colunas de CTE ou VALUES (Nome(A, B)) com a mesma quantidade da consulta. */
function conferirQtdColunas(fonte: string, tem: number, lista: number): void {
  if (tem > lista) throw new ErroSql(`'${fonte}' tem mais colunas do que as especificadas na lista de colunas.`);
  if (tem < lista) throw new ErroSql(`'${fonte}' tem menos colunas do que as especificadas na lista de colunas.`);
}

function converter(v: Valor, tipo: string, tentativa: boolean, estilo?: number): Valor {
  if (v === null) return null;
  const alvo = tipoDoCast(tipo);
  const falha = (): Valor => {
    if (tentativa) return null;
    throw new ErroSql(`Falha ao converter o valor '${formatar(v)}' para ${tipo}.`);
  };
  switch (alvo) {
    case 'int': {
      if (typeof v === 'number') return Math.trunc(v);
      if (typeof v === 'boolean') return v ? 1 : 0;
      return /^\s*-?\d+\s*$/.test(v) ? Number(v) : falha();
    }
    case 'dec': {
      if (typeof v === 'number') {
        const casas = /,(\d+)\)/.exec(tipo)?.[1];
        return casas !== undefined ? arred(v, Number(casas)) : v;
      }
      if (typeof v === 'boolean') return v ? 1 : 0;
      if (!eNumerico(v)) return falha();
      const casas = /,(\d+)\)/.exec(tipo)?.[1];
      return casas !== undefined ? arred(Number(v), Number(casas)) : Number(v);
    }
    case 'data':
    case 'datahora': {
      const s = String(v);
      const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
      const iso = br ? `${br[3]}-${br[2]}-${br[1]}` : s;
      if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return falha();
      const p = partes(iso);
      const dt = new Date(Date.UTC(p.a, p.m - 1, p.d));
      if (dt.getUTCMonth() !== p.m - 1) return falha();
      return alvo === 'data' ? iso.slice(0, 10) : iso.length > 10 ? iso : `${iso} 00:00:00.000`;
    }
    case 'bit':
      return num(v) ? 1 : 0;
    default: {
      let s = formatar(v);
      if (estilo === 103 && typeof v === 'string' && ehData(v)) s = `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}`;
      const tam = /\((\d+)\)/.exec(tipo)?.[1];
      return tam ? s.slice(0, Number(tam)) : s;
    }
  }
}

function converterPara(v: Valor, col: Coluna): Valor {
  if (v === null) return null;
  switch (col.tipo) {
    case 'int':
    case 'dec':
    case 'bit':
      if (typeof v === 'string' && !eNumerico(v)) throw new ErroSql(`Falha ao converter '${v}' para número na coluna ${col.nome}.`);
      return col.tipo === 'int' ? Math.trunc(num(v)) : num(v);
    case 'data':
      return converter(v, 'DATE', false);
    case 'datahora':
      return converter(v, 'DATETIME', false);
    default:
      return typeof v === 'string' ? v : formatar(v);
  }
}

function formatarComo(v: Valor, f: string): string {
  if (typeof v === 'number') {
    const casas = /^[NnCc](\d)?$/.exec(f);
    if (casas) {
      const n = v.toLocaleString('pt-BR', { minimumFractionDigits: Number(casas[1] ?? 2), maximumFractionDigits: Number(casas[1] ?? 2) });
      return f[0].toUpperCase() === 'C' ? `R$ ${n}` : n;
    }
    return String(v);
  }
  if (typeof v === 'string' && ehData(v)) {
    const p = partes(v);
    const dois = (x: number) => String(x).padStart(2, '0');
    return f
      .replace('yyyy', String(p.a))
      .replace('MMMM', MESES[p.m - 1])
      .replace('MM', dois(p.m))
      .replace('dd', dois(p.d))
      .replace('HH', dois(p.h))
      .replace('mm', dois(p.mi));
  }
  return formatar(v);
}
