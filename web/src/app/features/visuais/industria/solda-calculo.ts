import { aleatorio } from './comum';

/**
 * A física por trás da cena "solda": por que a junta boa reflete um brilho contínuo e a fria fica opaca, e quanto
 * de um terminal desalinhado fica fora do pad. Coordenadas do SVG (y cresce para baixo); ângulos em graus, no
 * sentido matemático (0° = luz vindo da direita, 90° = de cima, 180° = da esquerda).
 */

export interface Pt {
  readonly x: number;
  readonly y: number;
}

/** Curva de Bézier cúbica: a superfície de um filete visto em corte. */
export type Curva = readonly [Pt, Pt, Pt, Pt];

export interface Amostra {
  readonly p: Pt;
  /** Normal unitária, apontando para fora da solda. */
  readonly n: Pt;
}

const unit = (v: Pt): Pt => {
  const m = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / m, y: v.y / m };
};
const dot = (a: Pt, b: Pt): number => a.x * b.x + a.y * b.y;

/** Direção (unitária, em coordenadas do SVG) de um ângulo em graus. */
export function direcao(graus: number): Pt {
  const r = (graus * Math.PI) / 180;
  return { x: Math.cos(r), y: -Math.sin(r) };
}

export function pontoCurva(c: Curva, t: number): Pt {
  const u = 1 - t;
  const a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t;
  return { x: a * c[0].x + b * c[1].x + d * c[2].x + e * c[3].x, y: a * c[0].y + b * c[1].y + d * c[2].y + e * c[3].y };
}

function tangente(c: Curva, t: number): Pt {
  const u = 1 - t;
  return {
    x: 3 * u * u * (c[1].x - c[0].x) + 6 * u * t * (c[2].x - c[1].x) + 3 * t * t * (c[3].x - c[2].x),
    y: 3 * u * u * (c[1].y - c[0].y) + 6 * u * t * (c[2].y - c[1].y) + 3 * t * t * (c[3].y - c[2].y),
  };
}

/**
 * Pontos e normais ao longo da superfície. `interior` é um ponto dentro da solda: a normal escolhida aponta para o
 * lado oposto (para o ar, de onde vêm a luz e o olhar).
 */
export function amostrar(c: Curva, n: number, interior: Pt): Amostra[] {
  const out: Amostra[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const p = pontoCurva(c, t);
    const tg = tangente(c, t);
    let nn = unit({ x: tg.y, y: -tg.x });
    if (dot(nn, { x: interior.x - p.x, y: interior.y - p.y }) > 0) nn = { x: -nn.x, y: -nn.y };
    out.push({ p, n: nn });
  }
  return out;
}

/** Superfície da solda: lisa (espelho curvo) ou granulada (cada grão aponta para um lado). */
export interface Acabamento {
  /** Concentração do brilho (Phong): alto = espelho; baixo = fosco. */
  readonly brilho: number;
  /** Intensidade máxima do reflexo (0–1). */
  readonly forca: number;
  /** Quanto cada grão desvia a normal, em graus (0 = superfície lisa). */
  readonly rugosidade: number;
}

export const ACABAMENTOS = {
  /** Liga com chumbo: espelho. */
  comChumbo: { brilho: 90, forca: 1, rugosidade: 0 },
  /** Sem chumbo (a da Daten): acetinada, mas lisa e contínua. */
  semChumbo: { brilho: 26, forca: 0.78, rugosidade: 3 },
  /** Solda fria: granulada, a luz se espalha. */
  fria: { brilho: 5, forca: 0.32, rugosidade: 38 },
} as const satisfies Record<string, Acabamento>;

/** Normais de cada amostra depois da rugosidade (determinístico: mesma semente, mesmos grãos). */
export function normaisComGraos(amostras: readonly Amostra[], rugosidade: number, semente = 7): Pt[] {
  if (rugosidade <= 0) return amostras.map((a) => a.n);
  const r = aleatorio(semente);
  return amostras.map((a) => {
    const desvio = ((r() * 2 - 1) * rugosidade * Math.PI) / 180;
    const c = Math.cos(desvio), s = Math.sin(desvio);
    return { x: a.n.x * c - a.n.y * s, y: a.n.x * s + a.n.y * c };
  });
}

/**
 * Brilho especular (Blinn-Phong) visto pelo olho em cada ponto: alto onde a normal fica a meio caminho entre a luz
 * e o olho. Num espelho curvo isso acontece numa faixa só, que corre pela superfície quando a luz muda de ângulo.
 */
export function reflexos(amostras: readonly Amostra[], luzGraus: number, olhoGraus: number, a: Acabamento, semente = 7): number[] {
  const l = direcao(luzGraus);
  const v = direcao(olhoGraus);
  const h = unit({ x: l.x + v.x, y: l.y + v.y });
  return normaisComGraos(amostras, a.rugosidade, semente).map((n) => {
    if (dot(n, l) <= 0 || dot(n, v) <= 0) return 0;
    return a.forca * Math.pow(Math.max(0, dot(n, h)), a.brilho);
  });
}

/** Índice do ponto mais brilhante (ou -1 se nenhum brilha). */
export function maisBrilhante(i: readonly number[], minimo = 0.05): number {
  let m = -1;
  for (let k = 0; k < i.length; k++) if (i[k] >= minimo && (m < 0 || i[k] > i[m])) m = k;
  return m;
}

/** Direção em que a luz sai refletida num ponto de normal n (luz vindo da direção l). */
export function refletida(n: Pt, luzGraus: number): Pt {
  const l = direcao(luzGraus);
  const d = 2 * dot(n, l);
  return unit({ x: d * n.x - l.x, y: d * n.y - l.y });
}

/**
 * Ângulo de molhagem (de contato) no pé do filete: entre a superfície do pad (que segue para dentro da solda) e a
 * tangente da solda. Menor que 90°: a solda molhou e se espalhou. Maior: a solda "embolou" sem molhar.
 */
export function anguloMolhagem(c: Curva, dentroDaSolda: 1 | -1 = 1): number {
  const t = { x: c[1].x - c[0].x, y: c[1].y - c[0].y };
  const graus = (Math.atan2(-t.y, t.x * dentroDaSolda) * 180) / Math.PI;
  return Math.round(graus);
}

/** Geometria do desalinhamento (vista de cima). Componente horizontal, pads acima e abaixo do eixo. */
export interface GeoDesalinhamento {
  /** Centro do componente sem deslocamento. */
  readonly cx: number;
  readonly cy: number;
  /** Comprimento e largura do componente (a largura é a do terminal). */
  readonly comprimento: number;
  readonly largura: number;
  /** Comprimento de cada terminal (capa metálica) ao longo do eixo. */
  readonly terminal: number;
  /** Meia altura do pad (o pad é um pouco mais largo que o terminal). */
  readonly meioPad: number;
}

export const GEO_CHIP: GeoDesalinhamento = { cx: 150, cy: 120, comprimento: 180, largura: 64, terminal: 34, meioPad: 38 };

/** Deslocamento lateral (em unidades do desenho) que deixa `percentual` do terminal fora do pad, sem giro. */
export function deslocamentoPara(percentual: number, g: GeoDesalinhamento = GEO_CHIP): number {
  if (percentual <= 0) return 0;
  return g.meioPad - g.largura / 2 + (percentual / 100) * g.largura;
}

/** Cantos dos dois terminais depois do giro (graus) e do deslocamento lateral. */
export function cantosTerminais(giro: number, desloc: number, g: GeoDesalinhamento = GEO_CHIP): Pt[] {
  const r = (giro * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const meio = g.comprimento / 2, w = g.largura / 2;
  const xs = [-meio, -meio + g.terminal, meio - g.terminal, meio];
  const out: Pt[] = [];
  for (const x of xs) for (const y of [-w, w]) out.push({ x: g.cx + x * c - y * s, y: g.cy + desloc + x * s + y * c });
  return out;
}

/**
 * Quanto da largura do terminal ficou fora do pad (%), pela maior saliência lateral de qualquer canto de terminal.
 * É o número que o critério da linha compara com o limite (25% na CTRL-07).
 */
export function percentualFora(giro: number, desloc: number, g: GeoDesalinhamento = GEO_CHIP): number {
  const topo = g.cy - g.meioPad, base = g.cy + g.meioPad;
  let max = 0;
  for (const p of cantosTerminais(giro, desloc, g)) max = Math.max(max, topo - p.y, p.y - base);
  return Math.round((Math.max(0, max) / g.largura) * 100);
}
