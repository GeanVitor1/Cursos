/** Lógica de endereçamento IPv4 e IPv6 usada pelas cenas rede-ip, rede-subredes e rede-nat. */

/** Lê "192.168.1.25" em quatro números (null se não for um IPv4 válido). */
export function lerIpv4(ip: string): readonly number[] | null {
  const p = String(ip ?? '').trim().split('.');
  if (p.length !== 4) return null;
  const n = p.map((x) => (/^\d{1,3}$/.test(x) ? Number(x) : NaN));
  return n.every((x) => Number.isInteger(x) && x >= 0 && x <= 255) ? n : null;
}

export function ipParaNumero(o: readonly number[]): number {
  return ((o[0] << 24) >>> 0) + (o[1] << 16) + (o[2] << 8) + o[3];
}

export function numeroParaIp(n: number): string {
  const v = n >>> 0;
  return [v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255].join('.');
}

/** Os 8 bits de um octeto, do mais pesado (128) ao mais leve (1). */
export function bitsDoOcteto(v: number): readonly (0 | 1)[] {
  return Array.from({ length: 8 }, (_, i) => (((v >> (7 - i)) & 1) as 0 | 1));
}

export const PESOS = [128, 64, 32, 16, 8, 4, 2, 1] as const;

export function octetoDosBits(b: readonly (0 | 1)[]): number {
  return b.reduce<number>((s, x, i) => s + (x ? PESOS[i] : 0), 0);
}

/** Máscara em número a partir do prefixo (/24 → 255.255.255.0). */
export function mascaraDoPrefixo(prefixo: number): number {
  const p = Math.max(0, Math.min(32, Math.round(prefixo)));
  return p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0;
}

export interface FaixaRede {
  readonly rede: string;
  readonly mascara: string;
  readonly primeiro: string;
  readonly ultimo: string;
  readonly broadcast: string;
  /** Endereços que podem ir para aparelhos (tira o da rede e o de broadcast; /31 e /32 são casos especiais). */
  readonly utilizaveis: number;
  readonly total: number;
}

export function faixaDaRede(ip: readonly number[], prefixo: number): FaixaRede {
  const m = mascaraDoPrefixo(prefixo);
  const n = ipParaNumero(ip);
  const rede = (n & m) >>> 0;
  const total = 2 ** (32 - prefixo);
  const bc = (rede + total - 1) >>> 0;
  const util = prefixo >= 31 ? total : total - 2;
  return {
    rede: numeroParaIp(rede),
    mascara: numeroParaIp(m),
    primeiro: numeroParaIp(prefixo >= 31 ? rede : rede + 1),
    ultimo: numeroParaIp(prefixo >= 31 ? bc : bc - 1),
    broadcast: numeroParaIp(bc),
    utilizaveis: util,
    total,
  };
}

/** Os dois endereços estão na mesma rede, com o prefixo de quem envia? */
export function mesmaRede(a: readonly number[], b: readonly number[], prefixo: number): boolean {
  const m = mascaraDoPrefixo(prefixo);
  return ((ipParaNumero(a) & m) >>> 0) === ((ipParaNumero(b) & m) >>> 0);
}

/** O maior prefixo (a menor rede) em que ainda cabe a quantidade de aparelhos. */
export function prefixoParaHosts(hosts: number): number {
  for (let p = 30; p >= 1; p--) if (2 ** (32 - p) - 2 >= hosts) return p;
  return 1;
}

export type TipoIp = 'privado' | 'publico' | 'especial';

/** Faixas privadas (RFC 1918): 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16. 127.x e 169.254.x são especiais. */
export function tipoDoIp(o: readonly number[]): TipoIp {
  if (o[0] === 10) return 'privado';
  if (o[0] === 172 && o[1] >= 16 && o[1] <= 31) return 'privado';
  if (o[0] === 192 && o[1] === 168) return 'privado';
  if (o[0] === 127 || (o[0] === 169 && o[1] === 254)) return 'especial';
  return 'publico';
}

// ---- IPv6 ----

/** Lê um IPv6 completo ou abreviado em 8 grupos de 4 dígitos hexadecimais (null se inválido). */
export function lerIpv6(ip: string): readonly string[] | null {
  const s = String(ip ?? '').trim().toLowerCase();
  if (!/^[0-9a-f:]+$/.test(s) || (s.match(/::/g) ?? []).length > 1) return null;
  const [esq, dir] = s.includes('::') ? s.split('::') : [s, null];
  const a = esq ? esq.split(':') : [];
  const b = dir === null ? [] : dir ? dir.split(':') : [];
  const falta = 8 - a.length - b.length;
  if (dir === null ? a.length !== 8 : falta < 1) return null;
  const grupos = [...a, ...Array(dir === null ? 0 : falta).fill('0'), ...b];
  if (grupos.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return grupos.map((g) => g.padStart(4, '0'));
}

/** Regra 1: tira os zeros à esquerda de cada grupo (0db8 → db8, 0000 → 0). */
export function semZerosAEsquerda(grupos: readonly string[]): readonly string[] {
  return grupos.map((g) => g.replace(/^0+(?=.)/, ''));
}

/** A sequência mais longa de grupos zerados (pelo menos 2), a primeira em caso de empate; null se não há. */
export function maiorSequenciaDeZeros(grupos: readonly string[]): { inicio: number; tamanho: number } | null {
  let melhor: { inicio: number; tamanho: number } | null = null;
  let i = 0;
  while (i < grupos.length) {
    if (/^0+$/.test(grupos[i])) {
      let j = i;
      while (j < grupos.length && /^0+$/.test(grupos[j])) j++;
      if (j - i >= 2 && (!melhor || j - i > melhor.tamanho)) melhor = { inicio: i, tamanho: j - i };
      i = j;
    } else i++;
  }
  return melhor;
}

/** Forma curta: tira os zeros à esquerda e troca a sequência zerada mais longa por "::". */
export function abreviarIpv6(grupos: readonly string[]): string {
  const g = semZerosAEsquerda(grupos);
  const z = maiorSequenciaDeZeros(grupos);
  if (!z) return g.join(':');
  const esq = g.slice(0, z.inicio).join(':');
  const dir = g.slice(z.inicio + z.tamanho).join(':');
  return `${esq}::${dir}`;
}

export interface SubRede { readonly inicio: number; readonly tamanho: number; readonly prefixo: number }

/**
 * Põe cada sub-rede, na ordem, no primeiro espaço livre alinhado ao próprio tamanho (uma /26 começa num múltiplo de 64).
 * `inicio` e `tamanho` contam endereços a partir do começo do bloco. Devolve null se não couber no bloco.
 */
export function alocarSubRedes(prefixos: readonly number[], prefixoBloco: number): readonly SubRede[] | null {
  const totalBloco = 2 ** (32 - prefixoBloco);
  const out: SubRede[] = [];
  let pos = 0;
  for (const p of prefixos) {
    const tam = 2 ** (32 - p);
    pos = Math.ceil(pos / tam) * tam;
    if (pos + tam > totalBloco) return null;
    out.push({ inicio: pos, tamanho: tam, prefixo: p });
    pos += tam;
  }
  return out;
}
