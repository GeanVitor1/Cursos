/** Lógica do firewall das cenas: regras lidas de cima para baixo, a primeira que combina decide, e o resto é bloqueado. */

export type Acao = 'permitir' | 'bloquear';

export interface RegraFirewall {
  readonly id: string;
  readonly acao: Acao;
  /** Zona de origem (internet, interna, dmz) ou 'qualquer'. */
  readonly de: string;
  /** Destino (nome do servidor ou zona) ou 'qualquer'. */
  readonly para: string;
  readonly porta: number | 'qualquer';
}

export interface PacoteFirewall {
  readonly de: string;
  /** Destinos que o pacote satisfaz: o nome do servidor e a zona dele. */
  readonly para: readonly string[];
  readonly porta: number;
}

export interface Veredito { readonly acao: Acao; readonly regra: RegraFirewall | null }

function combina(r: RegraFirewall, p: PacoteFirewall): boolean {
  return (r.de === 'qualquer' || r.de === p.de)
    && (r.para === 'qualquer' || p.para.includes(r.para))
    && (r.porta === 'qualquer' || r.porta === p.porta);
}

/** A primeira regra que combina decide. Se nenhuma combina, o firewall bloqueia (negar por padrão). */
export function avaliarPacote(regras: readonly RegraFirewall[], p: PacoteFirewall): Veredito {
  const regra = regras.find((r) => combina(r, p)) ?? null;
  return { acao: regra?.acao ?? 'bloquear', regra };
}

/** Troca uma regra de lugar com a vizinha (delta -1 sobe, +1 desce). */
export function moverRegra<T>(lista: readonly T[], indice: number, delta: -1 | 1): readonly T[] {
  const alvo = indice + delta;
  if (indice < 0 || indice >= lista.length || alvo < 0 || alvo >= lista.length) return lista;
  const nova = [...lista];
  [nova[indice], nova[alvo]] = [nova[alvo], nova[indice]];
  return nova;
}

export type Zona = 'dmz' | 'interna';

/**
 * Até onde chega quem invadiu um servidor, dadas as zonas e as regras entre elas: na mesma zona, chega a tudo;
 * de uma zona para a outra, só ao que uma regra permite.
 */
export function alcanceDoInvasor(
  invadido: string,
  zonas: Readonly<Record<string, Zona>>,
  permitidos: readonly { de: string; para: string }[],
): readonly string[] {
  const z = zonas[invadido];
  return Object.keys(zonas).filter((s) => s !== invadido
    && (zonas[s] === z || permitidos.some((p) => p.de === invadido && p.para === s)));
}
