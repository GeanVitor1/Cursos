import { type Tabela, type Valor, formatar } from './banco';
import { chaveDa, colunaRotulo, iguais, rotuloLinha, singular } from './estrutura';
import { Motor } from './motor';
import { tentarInserir, valoresBase } from './tabela-regras';

/**
 * Lógica da cena sql-relacoes: quais chaves estrangeiras ligam as tabelas mostradas, e "seguir a chave" a partir de
 * uma linha (para cima, até a linha que ela cita; para baixo, até as linhas que a citam; e, dos filhos, mais um salto
 * para cima: o pedido → os itens → os produtos dos itens). Também monta as duas tentativas que a FK impede (a linha
 * órfã e a exclusão do pai). Funções puras: testáveis sem navegador.
 */

export interface Ligacao {
  /** Tabela do lado "muitos" (tem a FK). */
  readonly de: string;
  readonly coluna: string;
  /** Tabela do lado "um" (tem a chave citada). */
  readonly para: string;
  readonly ref: string;
}

export interface Par {
  readonly ligacao: Ligacao;
  /** Chave da linha que tem a FK. */
  readonly deChave: Valor;
  /** Chave da linha citada. */
  readonly paraChave: Valor;
}

export interface Seguimento {
  /** tabela → chave (texto) → salto (0 = a escolhida, 1 = ligada direto, 2 = ligada a uma ligada). */
  readonly acesas: ReadonlyMap<string, ReadonlyMap<string, number>>;
  readonly pares: readonly Par[];
  readonly narracao: string;
}

const k = (v: Valor) => (v === null ? 'NULL' : String(v).toLowerCase());

export function acharTabela(ts: readonly Tabela[], nome: string): Tabela | undefined {
  return ts.find((t) => t.nome.toLowerCase() === nome.toLowerCase());
}

export function ligacoes(ts: readonly Tabela[]): Ligacao[] {
  const out: Ligacao[] = [];
  for (const t of ts) {
    for (const f of t.fks ?? []) {
      const pai = acharTabela(ts, f.tabela);
      if (pai) out.push({ de: t.nome, coluna: f.coluna, para: pai.nome, ref: f.ref });
    }
  }
  return out;
}

/** Colunas que o cartão mostra: chave, estrangeiras e a que dá nome à linha (até 4). */
export function colunasDoCartao(t: Tabela): number[] {
  const idx = new Set<number>();
  const pk = t.pk ? t.colunas.findIndex((c) => c.nome === t.pk) : -1;
  if (pk >= 0) idx.add(pk);
  for (const f of t.fks ?? []) {
    const i = t.colunas.findIndex((c) => c.nome === f.coluna);
    if (i >= 0) idx.add(i);
  }
  const r = colunaRotulo(t);
  const extra = r >= 0 ? r : t.colunas.findIndex((c, i) => !idx.has(i) && c.tipo === 'texto');
  if (extra >= 0 && idx.size < 4) idx.add(extra);
  if (!idx.size) t.colunas.slice(0, 3).forEach((_, i) => idx.add(i));
  return [...idx].sort((a, b) => a - b).slice(0, 4);
}

function linhaPor(t: Tabela, coluna: string, v: Valor): (readonly Valor[])[] {
  const i = t.colunas.findIndex((c) => c.nome.toLowerCase() === coluna.toLowerCase());
  return i < 0 ? [] : t.linhas.filter((l) => iguais(l[i], v));
}

function valorDe(t: Tabela, l: readonly Valor[], coluna: string): Valor {
  const i = t.colunas.findIndex((c) => c.nome.toLowerCase() === coluna.toLowerCase());
  return i < 0 ? null : l[i];
}

/** Segue as chaves a partir da linha `chave` de `tabela`. */
export function seguir(ts: readonly Tabela[], tabela: string, chave: Valor): Seguimento | null {
  const t0 = acharTabela(ts, tabela);
  if (!t0) return null;
  const l0 = t0.linhas.find((l) => iguais(chaveDa(t0, l), chave));
  if (!l0) return null;
  const ls = ligacoes(ts);
  const acesas = new Map<string, Map<string, number>>();
  const pares: Par[] = [];
  const acender = (t: Tabela, l: readonly Valor[], salto: number) => {
    const m = acesas.get(t.nome) ?? new Map<string, number>();
    const c = k(chaveDa(t, l));
    if (!m.has(c) || m.get(c)! > salto) m.set(c, salto);
    acesas.set(t.nome, m);
  };
  acender(t0, l0, 0);

  const pais: string[] = [];
  const filhos: string[] = [];
  const subir = (t: Tabela, l: readonly Valor[], salto: number, frases?: string[], curtas?: string[]) => {
    for (const lg of ls.filter((x) => x.de === t.nome)) {
      const v = valorDe(t, l, lg.coluna);
      if (v === null) {
        frases?.push(`${lg.coluna} é NULL: não aponta para ninguém em ${lg.para}`);
        continue;
      }
      const pai = acharTabela(ts, lg.para)!;
      const lp = linhaPor(pai, lg.ref, v)[0];
      if (!lp) continue;
      if (pai === t0 && iguais(chaveDa(pai, lp), chave)) continue;
      acender(pai, lp, salto);
      pares.push({ ligacao: lg, deChave: chaveDa(t, l), paraChave: chaveDa(pai, lp) });
      frases?.push(`${lg.coluna} ${formatar(v)} → ${rotuloLinha(pai, lp)} (${lg.para})`);
      curtas?.push(rotuloLinha(pai, lp));
    }
  };
  subir(t0, l0, 1, pais);

  for (const lg of ls.filter((x) => x.para === t0.nome)) {
    const filha = acharTabela(ts, lg.de)!;
    const alvo = valorDe(t0, l0, lg.ref);
    const ds = linhaPor(filha, lg.coluna, alvo).filter((l) => !(filha === t0 && iguais(chaveDa(filha, l), chave)));
    const nomes: string[] = [];
    for (const l of ds) {
      acender(filha, l, 1);
      pares.push({ ligacao: lg, deChave: chaveDa(filha, l), paraChave: chave });
      const curtas: string[] = [];
      subir(filha, l, 2, undefined, curtas);
      nomes.push(`${rotuloLinha(filha, l)}${curtas.length ? ': ' + curtas.join(', ') : ''}`);
    }
    if (ds.length) {
      filhos.push(`${ds.length} ${ds.length === 1 ? singular(filha.nome) : 'linhas'} em ${filha.nome} (${nomes.slice(0, 4).join('; ')}${ds.length > 4 ? '...' : ''})`);
    } else if (filha !== t0) {
      filhos.push(`nada em ${filha.nome}`);
    }
  }

  const nome = rotuloLinha(t0, l0);
  const partes = [pais.length ? `${capital(nome)} aponta para: ${pais.join('; ')}.` : `${capital(nome)}.`];
  if (filhos.length) partes.push(`Apontam para ${pais.length ? 'ele' : 'esta linha'}: ${filhos.join('; ')}.`);
  return { acesas, pares, narracao: partes.join(' ') };
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export interface Impedimento {
  readonly tipo: 'orfa' | 'pai';
  readonly ligacao: Ligacao;
  readonly sql: string;
  readonly mensagem: string;
  /** Linha órfã que se tentou inserir (valores das colunas da tabela filha). */
  readonly linha?: readonly Valor[];
  /** Chave do pai que se tentou excluir e as chaves das filhas que o seguram. */
  readonly paiChave?: Valor;
  readonly filhas?: readonly Valor[];
}

/** Primeira ligação mostrada que serve para as duas tentativas (o pai precisa ter filhos). */
export function ligacaoDoExemplo(ts: readonly Tabela[], preferir?: string): Ligacao | null {
  const ls = ligacoes(ts).filter((l) => l.de !== l.para);
  return ls.find((l) => l.de.toLowerCase() === preferir?.toLowerCase() || l.para.toLowerCase() === preferir?.toLowerCase()) ?? ls[0] ?? null;
}

/** Tenta inserir na filha uma linha que aponta para um pai que não existe. `banco` é o banco inteiro. */
export function tentarOrfa(banco: readonly Tabela[], lg: Ligacao): Impedimento {
  const filha = acharTabela(banco, lg.de)!;
  const pai = acharTabela(banco, lg.para)!;
  const ri = pai.colunas.findIndex((c) => c.nome.toLowerCase() === lg.ref.toLowerCase());
  let v = 99;
  while (pai.linhas.some((l) => iguais(l[ri], v))) v = v * 10 + 9;
  const valores = { ...valoresBase(filha), [lg.coluna]: String(v) };
  const d = tentarInserir(banco, filha, valores);
  const linha = filha.colunas.map((c) => {
    if (c.nome === filha.pk && !valores[c.nome]) return null;
    const s = valores[c.nome] ?? '';
    return s === '' ? null : c.tipo === 'int' || c.tipo === 'dec' ? Number(s) : s;
  });
  return { tipo: 'orfa', ligacao: lg, sql: d.sql, mensagem: d.mensagem, linha };
}

/** Tenta excluir uma linha do pai que ainda tem filhas apontando para ela. */
export function tentarExcluirPai(banco: readonly Tabela[], lg: Ligacao): Impedimento | null {
  const filha = acharTabela(banco, lg.de)!;
  const pai = acharTabela(banco, lg.para)!;
  const fi = filha.colunas.findIndex((c) => c.nome === lg.coluna);
  // O pai com mais filhas: o exemplo fica claro (a Ana tem 2 pedidos).
  let melhor: { l: readonly Valor[]; filhas: Valor[] } | null = null;
  for (const l of pai.linhas) {
    const alvo = valorDe(pai, l, lg.ref);
    const fs = filha.linhas.filter((x) => iguais(x[fi], alvo)).map((x) => chaveDa(filha, x));
    if (fs.length && (!melhor || fs.length > melhor.filhas.length)) melhor = { l, filhas: fs };
  }
  if (!melhor || !pai.pk) return null;
  const chave = chaveDa(pai, melhor.l);
  const lit = typeof chave === 'number' ? String(chave) : `'${String(chave).replace(/'/g, "''")}'`;
  const sql = `DELETE FROM ${pai.nome}\nWHERE ${pai.pk} = ${lit};`;
  const ex = new Motor(banco).executar(sql);
  const r = ex.resultados[ex.resultados.length - 1];
  const mensagem = ex.erro ?? (r && r.k === 'mensagem' ? r.mensagem : '(1 linha afetada)');
  return { tipo: 'pai', ligacao: lg, sql, mensagem, paiChave: chave, filhas: melhor.filhas };
}
