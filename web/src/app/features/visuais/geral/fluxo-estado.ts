/**
 * Estado acumulado de uma animação de fluxo (cena "fluxo"): cada passo só diz o que MUDA (um nó comprometido,
 * uma ligação cortada, um detalhe novo); o estado num passo é a soma de todos os anteriores. Puro, para testar.
 */

export type EstadoNo = 'normal' | 'ativo' | 'comprometido' | 'protegido' | 'bloqueado' | 'alerta' | 'desligado';

export const ESTADOS_NO: readonly EstadoNo[] = ['normal', 'ativo', 'comprometido', 'protegido', 'bloqueado', 'alerta', 'desligado'];

export interface PassoBase {
  /** Estado novo de nós (id → estado). Vale deste passo em diante. */
  readonly estados?: Readonly<Record<string, string>>;
  /** Ligações cortadas a partir deste passo ("origem>destino"; a direção não importa). */
  readonly cortes?: readonly string[];
  /** Ligações religadas a partir deste passo. */
  readonly religar?: readonly string[];
  /** Detalhe novo embaixo do nome do nó (id → texto). Texto vazio apaga. */
  readonly detalhes?: Readonly<Record<string, string>>;
}

export interface EstadoFluxo {
  readonly estados: Readonly<Record<string, EstadoNo>>;
  readonly cortes: ReadonlySet<string>;
  readonly detalhes: Readonly<Record<string, string>>;
}

/** Chave de uma ligação, independente da direção e do separador usado. */
export function chaveLigacao(texto: string): string {
  const [a, b] = texto.split('>').map((x) => x.trim());
  if (!a || !b) return texto.trim();
  return [a, b].sort().join('|');
}

export function chaveDe(de: string, para: string): string {
  return [de, para].sort().join('|');
}

function estadoValido(e: string | undefined): EstadoNo {
  return ESTADOS_NO.includes(e as EstadoNo) ? (e as EstadoNo) : 'normal';
}

/** Estado dos nós e ligações no passo i (0 = primeiro passo), a partir do estado inicial dos nós. */
export function estadoNoPasso(
  inicial: readonly { readonly id: string; readonly estado?: string; readonly detalhe?: string }[],
  passos: readonly PassoBase[],
  i: number,
): EstadoFluxo {
  const estados: Record<string, EstadoNo> = {};
  const detalhes: Record<string, string> = {};
  for (const n of inicial) {
    estados[n.id] = estadoValido(n.estado);
    if (n.detalhe) detalhes[n.id] = n.detalhe;
  }
  const cortes = new Set<string>();
  const ate = Math.min(i, passos.length - 1);
  for (let k = 0; k <= ate; k++) {
    const p = passos[k];
    if (!p) continue;
    for (const [id, e] of Object.entries(p.estados ?? {})) estados[id] = estadoValido(e);
    for (const c of p.cortes ?? []) cortes.add(chaveLigacao(c));
    for (const c of p.religar ?? []) cortes.delete(chaveLigacao(c));
    for (const [id, d] of Object.entries(p.detalhes ?? {})) {
      if (d) detalhes[id] = d;
      else delete detalhes[id];
    }
  }
  return { estados, cortes, detalhes };
}
