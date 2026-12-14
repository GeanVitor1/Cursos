/**
 * Utilidades das cenas de indústria: leitura defensiva dos dados vindos do conteúdo (YAML → JSON, sem garantia de
 * tipo), números pseudoaleatórios com semente (a textura de uma solda fria precisa ser igual a cada desenho) e
 * conversão de ponteiro para coordenadas do SVG.
 */

let sequencia = 0;

/** Prefixo único para ids de gradientes, filtros e recortes: a mesma cena pode aparecer duas vezes na página. */
export function novoPrefixo(base: string): string {
  sequencia += 1;
  return `${base}${sequencia}-`;
}

export function limitar(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function texto(v: unknown, padrao = ''): string {
  return typeof v === 'string' && v.trim() ? v.trim() : padrao;
}

export function numero(v: unknown, padrao: number, min = -Infinity, max = Infinity): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? limitar(n, min, max) : padrao;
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

/** Um valor de uma lista fechada, ou o padrão. */
export function umDe<T extends string>(v: unknown, opcoes: readonly T[], padrao: T): T {
  return typeof v === 'string' && (opcoes as readonly string[]).includes(v) ? (v as T) : padrao;
}

/** Gerador determinístico (mulberry32): mesma semente, mesmo desenho. */
export function aleatorio(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ponto do ponteiro nas coordenadas do viewBox do SVG. */
export function pontoNoSvg(svg: SVGSVGElement, e: { clientX: number; clientY: number }): { x: number; y: number } {
  const m = svg.getScreenCTM();
  if (!m) return { x: 0, y: 0 };
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  return { x: p.x, y: p.y };
}

/** A pessoa pediu menos movimento no sistema operacional. */
export function menosMovimento(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
