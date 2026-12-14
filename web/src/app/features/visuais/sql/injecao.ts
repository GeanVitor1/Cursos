import { type ClasseRealce, realcar } from '../geral/realce';

/**
 * Lógica da cena "sql-injecao": monta a consulta como o código do sistema monta (colando o texto digitado dentro
 * do SQL) e descobre, caractere a caractere, o que o banco vai ler como DADO (dentro das aspas), como CÓDIGO
 * (fora delas) e como COMENTÁRIO. É isso que a cena pinta: o trecho digitado que escapou das aspas virou código.
 * Também monta a versão com parâmetro, em que o valor vai separado e nunca é lido como SQL. Funções puras.
 */

export const MARCA = '{valor}';

export type Papel = 'codigo' | 'dado' | 'comentario';

export interface Trecho {
  readonly t: string;
  /** Classe de cor do realce de sintaxe. */
  readonly c: ClasseRealce;
  /** Veio do que a pessoa digitou. */
  readonly digitado: boolean;
  readonly papel: Papel;
}

export interface Montagem {
  readonly sql: string;
  readonly trechos: readonly Trecho[];
  /** Algum caractere digitado (que não é espaço) saiu das aspas e virou código. */
  readonly virouCodigo: boolean;
  /** O resto do comando escrito pelo sistema virou comentário (o -- digitado "engoliu" a aspa final). */
  readonly comentouResto: boolean;
  /** Ficou uma aspa aberta: o comando nem chega a rodar (erro de sintaxe). */
  readonly aspaAberta: boolean;
}

/** Papel de cada caractere do SQL: código, dado (texto entre aspas) ou comentário. */
export function papeis(sql: string): Papel[] {
  const out: Papel[] = new Array(sql.length);
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    if (ch === '-' && sql[i + 1] === '-') {
      while (i < sql.length && sql[i] !== '\n') out[i++] = 'comentario';
      continue;
    }
    if (ch === '/' && sql[i + 1] === '*') {
      const f = sql.indexOf('*/', i + 2);
      const fim = f < 0 ? sql.length : f + 2;
      while (i < fim) out[i++] = 'comentario';
      continue;
    }
    if (ch === "'") {
      // A aspa de abertura e a de fechamento contam como código; o miolo é dado. '' dentro do texto é uma aspa.
      out[i++] = 'codigo';
      while (i < sql.length) {
        if (sql[i] === "'" && sql[i + 1] === "'") {
          out[i++] = 'dado';
          out[i++] = 'dado';
          continue;
        }
        if (sql[i] === "'") {
          out[i++] = 'codigo';
          break;
        }
        out[i++] = 'dado';
      }
      continue;
    }
    out[i++] = 'codigo';
  }
  return out;
}

function aspaFechada(sql: string): boolean {
  const p = papeis(sql);
  let aberta = false;
  for (let i = 0; i < sql.length; i++) {
    if (p[i] !== 'codigo' || sql[i] !== "'") continue;
    aberta = !aberta;
  }
  return !aberta;
}

/** Monta a consulta por concatenação: o texto digitado entra no lugar de {valor}, sem nenhum tratamento. */
export function concatenar(modelo: string, valor: string): Montagem {
  const i = modelo.indexOf(MARCA);
  const antes = i >= 0 ? modelo.slice(0, i) : modelo;
  const depois = i >= 0 ? modelo.slice(i + MARCA.length) : '';
  const sql = antes + valor + depois;
  const ini = antes.length;
  const fim = ini + valor.length;
  const ps = papeis(sql);

  // Corta os pedaços do realce nas fronteiras de origem (digitado ou não) e de papel.
  const trechos: Trecho[] = [];
  let pos = 0;
  const linhas = realcar(sql, 'sql');
  linhas.forEach((linha, li) => {
    if (li > 0) {
      trechos.push({ t: '\n', c: '', digitado: pos >= ini && pos < fim, papel: ps[pos] ?? 'codigo' });
      pos++;
    }
    for (const p of linha) {
      let a = 0;
      for (let j = 1; j <= p.t.length; j++) {
        const x = pos + j;
        const fronteira = j === p.t.length || (x >= ini && x < fim) !== (x - 1 >= ini && x - 1 < fim) || ps[x] !== ps[x - 1];
        if (fronteira) {
          const y = pos + a;
          trechos.push({ t: p.t.slice(a, j), c: p.c, digitado: y >= ini && y < fim, papel: ps[y] ?? 'codigo' });
          a = j;
        }
      }
      pos += p.t.length;
    }
  });

  let virouCodigo = false;
  for (let x = ini; x < fim; x++) if (ps[x] === 'codigo' && sql[x].trim()) virouCodigo = true;
  let comentouResto = false;
  for (let x = fim; x < sql.length; x++) if (ps[x] === 'comentario' && sql[x].trim()) comentouResto = true;
  return { sql, trechos: juntar(trechos), virouCodigo, comentouResto, aspaAberta: !aspaFechada(sql) };
}

function juntar(ts: Trecho[]): Trecho[] {
  const out: Trecho[] = [];
  for (const t of ts) {
    const u = out[out.length - 1];
    // O trecho digitado vira um bloco só por papel (a cor do papel vale mais que a do realce).
    const mesmo = u && u.digitado === t.digitado && u.papel === t.papel && (t.digitado || u.c === t.c) && t.t !== '\n' && u.t !== '\n';
    if (mesmo) out[out.length - 1] = { ...u, t: u.t + t.t, c: t.digitado ? '' : u.c };
    else if (t.digitado) out.push({ ...t, c: '' });
    else out.push(t);
  }
  return out;
}

/** O comando da versão com parâmetro: '{valor}' (com as aspas) vira @Parametro. */
export function comandoParametrizado(modelo: string, parametro: string): string {
  return modelo.replace(`N'${MARCA}'`, parametro).replace(`'${MARCA}'`, parametro).replace(MARCA, parametro);
}

/** O que o banco executa, em efeito, com o parâmetro: o valor inteiro como um texto só (aspas dobradas). */
export function execucaoParametrizada(modelo: string, valor: string): string {
  const literal = `'${valor.replace(/'/g, "''")}'`;
  return modelo.replace(`N'${MARCA}'`, literal).replace(`'${MARCA}'`, literal).replace(MARCA, literal);
}

/** O código C# que monta a consulta, para mostrar onde a concatenação acontece. */
export function codigoCsharp(modelo: string, variavel: string, parametro?: string): string[] {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\s*\n\s*/g, ' ');
  if (parametro) {
    return [`var sql = "${esc(comandoParametrizado(modelo, parametro))}";`, `cmd.Parameters.Add("${parametro}", SqlDbType.VarChar, 200).Value = ${variavel};`];
  }
  const i = modelo.indexOf(MARCA);
  if (i < 0) return [`var sql = "${esc(modelo)}";`];
  const antes = esc(modelo.slice(0, i));
  const depois = esc(modelo.slice(i + MARCA.length));
  return [`var sql = "${antes}" + ${variavel}${depois ? ` + "${depois}"` : ''};`];
}
