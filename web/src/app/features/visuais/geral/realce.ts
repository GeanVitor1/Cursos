/**
 * Realce de sintaxe por linha, sem innerHTML: o código vira uma lista de linhas, cada linha uma lista de pedaços
 * com a classe da cor (palavra-chave, texto, número, comentário, chamada de função). Serve à cena "execucao"
 * (que acende uma linha inteira) e às cenas de SQL que mostram comandos curtos (transação, injeção).
 * Função pura, testável sem navegador.
 */

export type ClasseRealce = 'kw' | 'str' | 'num' | 'com' | 'fn' | 'var' | '';

export interface Pedaco {
  readonly t: string;
  readonly c: ClasseRealce;
}

export type Linguagem = 'sql' | 'csharp' | 'js' | 'python' | 'texto';

const SQL =
  'SELECT FROM WHERE GROUP BY ORDER HAVING JOIN INNER LEFT RIGHT FULL CROSS OUTER ON UNION ALL EXCEPT INTERSECT AS AND OR NOT ' +
  'TOP DISTINCT OFFSET FETCH NEXT ROWS ONLY WHEN THEN ELSE END CASE IN IS NULL LIKE BETWEEN EXISTS SET VALUES INTO OVER PARTITION ' +
  'ASC DESC WITH INSERT UPDATE DELETE BEGIN TRAN TRANSACTION COMMIT ROLLBACK CREATE ALTER VIEW FUNCTION PROCEDURE PROC RETURNS RETURN TABLE ' +
  'INDEX PRIMARY KEY FOREIGN REFERENCES CHECK UNIQUE DEFAULT IDENTITY DECLARE EXEC EXECUTE TRY CATCH IF WHILE BREAK CONTINUE PRINT GO THROW ' +
  'RAISERROR OUTPUT INT BIT VARCHAR NVARCHAR CHAR DECIMAL DATE DATETIME MONEY ISOLATION LEVEL READ COMMITTED UNCOMMITTED NOLOCK XACT_ABORT';
const CSHARP =
  'using namespace class public private protected internal static readonly const var new return if else for foreach while do in ' +
  'switch case break continue try catch finally throw async await void int string bool decimal double long true false null this ' +
  'out ref is as record interface';
const JS =
  'const let var function return if else for while do of in new class extends import export from default async await try catch ' +
  'finally throw switch case break continue true false null undefined this typeof';
const PYTHON =
  'def return if elif else for while in not and or is None True False import from as class try except finally raise with lambda ' +
  'pass break continue print';

const PALAVRAS: Record<Exclude<Linguagem, 'texto'>, Set<string>> = {
  sql: new Set(SQL.split(' ')),
  csharp: new Set(CSHARP.split(' ')),
  js: new Set(JS.split(' ')),
  python: new Set(PYTHON.split(' ')),
};

/** Normaliza o nome da linguagem vindo do conteúdo (sql, tsql, c#, csharp, js, ts, python...). */
export function linguagemDe(v: unknown): Linguagem {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
  if (['sql', 'tsql', 't-sql', 'mssql'].includes(s)) return 'sql';
  if (['c#', 'cs', 'csharp', 'dotnet'].includes(s)) return 'csharp';
  if (['js', 'javascript', 'ts', 'typescript'].includes(s)) return 'js';
  if (['py', 'python'].includes(s)) return 'python';
  return s ? 'texto' : 'sql';
}

function expressao(l: Linguagem): RegExp {
  if (l === 'sql') return /(--[^\n]*|\/\*[\s\S]*?\*\/)|(N?'(?:[^']|'')*'?)|(\b\d+(?:\.\d+)?\b)|(@@?\w+)|([A-Za-z_#][\w#$]*)(?=\s*\()|([A-Za-z_À-ſ#][\wÀ-ſ#$]*)|(\s+)|([\s\S])/g;
  if (l === 'python') return /(#[^\n]*)|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?)|(\b\d+(?:\.\d+)?\b)|(@\w+)|([A-Za-z_][\w]*)(?=\s*\()|([A-Za-z_À-ſ][\wÀ-ſ]*)|(\s+)|([\s\S])/g;
  return /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(\$?"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|`[^`]*`?)|(\b\d+(?:\.\d+)?m?\b)|(@\w+)|([A-Za-z_$][\w$]*)(?=\s*\()|([A-Za-z_À-ſ$][\wÀ-ſ$]*)|(\s+)|([\s\S])/g;
}

/** Divide o código em linhas de pedaços coloridos. Comentário ou texto de várias linhas é cortado em cada quebra. */
export function realcar(codigo: string, linguagem: Linguagem = 'sql'): Pedaco[][] {
  const linhas: Pedaco[][] = [[]];
  if (linguagem === 'texto') return codigo.split('\n').map((t) => (t ? [{ t, c: '' as const }] : []));
  const palavras = PALAVRAS[linguagem];
  const ci = linguagem === 'sql';
  const re = expressao(linguagem);
  let m: RegExpExecArray | null;
  while ((m = re.exec(codigo))) {
    const c: ClasseRealce = m[1]
      ? 'com'
      : m[2]
        ? 'str'
        : m[3]
          ? 'num'
          : m[4]
            ? 'var'
            : m[5]
              ? palavras.has(ci ? m[5].toUpperCase() : m[5])
                ? 'kw'
                : 'fn'
              : m[6] && palavras.has(ci ? m[6].toUpperCase() : m[6])
                ? 'kw'
                : '';
    const partes = m[0].split('\n');
    partes.forEach((p, i) => {
      if (i > 0) linhas.push([]);
      if (p) linhas[linhas.length - 1].push({ t: p, c });
    });
  }
  return linhas;
}
