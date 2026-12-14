import { type Tabela, type TabelaDados, type Valor, bancoExemplo, tabelaDeDados } from './banco';
import { AGORA_PADRAO, Motor } from './motor';

/**
 * Leitura defensiva dos dados das cenas de SQL (vêm do YAML da lição, sem garantia de tipo) e montagem do banco
 * da cena: o banco de exemplo da trilha no nível pedido, ou tabelas próprias, mais um script de preparo opcional.
 *
 * Campos comuns a todas as cenas de SQL:
 *
 * ```yaml
 * nivel: 3                  # banco de exemplo do nível (1 a 7; padrão 1). Ignorado se houver `tabelas`.
 * tabelas:                  # tabelas próprias, no lugar do banco de exemplo
 *   - nome: Notas
 *     colunas: [Id, Aluno, Nota]          # ou { nome: Nota, tipo: dec }
 *     linhas: [[1, Ana, 8.5], [2, Bruno, null]]
 *     pk: Id
 * preparar: |               # script executado antes (ex.: o INSERT da tela anterior)
 *   UPDATE Produtos SET Estoque = 0 WHERE Id = 4;
 * hoje: 2026-03-31          # data de GETDATE() (padrão 2026-03-15 14:32)
 * ```
 */

export function texto(v: unknown, padrao = ''): string {
  return typeof v === 'string' && v.trim() ? v.trim() : padrao;
}

export function numero(v: unknown, padrao: number, min = -Infinity, max = Infinity): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : padrao;
}

export function booleano(v: unknown, padrao: boolean): boolean {
  return typeof v === 'boolean' ? v : padrao;
}

export function lista(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

export function objeto(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

export function textos(v: unknown): string[] {
  return lista(v).filter((x): x is string => typeof x === 'string' && !!x.trim());
}

function valor(v: unknown): Valor {
  return typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean' ? v : null;
}

/** Tabelas próprias da cena (campo `tabelas`), ou null se não houver. */
export function tabelasDosDados(d: Record<string, unknown>): Tabela[] | null {
  const ts = lista(d['tabelas']).map(objeto).filter((t) => texto(t['nome']) && Array.isArray(t['colunas']));
  if (!ts.length) return null;
  return ts.map((t) =>
    tabelaDeDados({
      nome: texto(t['nome']),
      colunas: lista(t['colunas']).map((c) => (typeof c === 'string' ? c : { nome: texto(objeto(c)['nome'], '?'), tipo: objeto(c)['tipo'] as never })),
      linhas: lista(t['linhas']).map((l) => lista(l).map(valor)),
      pk: texto(t['pk']) || undefined,
      fks: lista(t['fks']).map(objeto).map((f) => ({ coluna: texto(f['coluna']), tabela: texto(f['tabela']), ref: texto(f['ref'], 'Id') })),
      descricao: texto(t['descricao']) || undefined,
    } satisfies TabelaDados),
  );
}

export function bancoDosDados(d: Record<string, unknown>): Tabela[] {
  return tabelasDosDados(d) ?? bancoExemplo(numero(d['nivel'], 1, 1, 7));
}

export function agoraDosDados(d: Record<string, unknown>): string {
  const h = d['hoje'];
  const s = typeof h === 'string' ? h.trim() : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return `${s} 14:32:07.153`;
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(s)) return s.replace('T', ' ');
  return AGORA_PADRAO;
}

/** Motor pronto para a cena: banco + `preparar` já executado. Erro no preparo vai para `erroPreparo`. */
export function motorDosDados(d: Record<string, unknown>): { motor: Motor; erroPreparo?: string } {
  const motor = new Motor(bancoDosDados(d), agoraDosDados(d));
  const prep = texto(d['preparar']);
  const erroPreparo = prep ? motor.executar(prep).erro : undefined;
  return { motor, erroPreparo };
}
