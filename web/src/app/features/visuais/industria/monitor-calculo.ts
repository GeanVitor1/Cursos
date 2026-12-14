/**
 * A física da cena "monitor-padroes": cor de cada padrão de teste em cada ponto da tela e quanto cada defeito
 * aparece em cada padrão. Um defeito só aparece quando contrasta com o fundo: o ponto apagado some no preto, o
 * subpixel preso some onde a cor dele já estaria acesa. Coordenadas no viewBox 1000×680 (o mesmo do cenário
 * "monitor" da simulação), área ativa [90, 44, 910, 504].
 */

export const TELA = { x: 90, y: 44, l: 820, a: 460 } as const;
/** Tamanho de um pixel no desenho (a lupa mostra os três subpixels a partir de 4×). */
export const PIXEL = 2.5;

export const PADROES = ['branco', 'preto', 'vermelho', 'verde', 'azul', 'cinza', 'gradiente', 'grade'] as const;
export type Padrao = (typeof PADROES)[number];

export const TIPOS_DEFEITO_TELA = ['morto', 'preso', 'vazamento', 'mura', 'banding', 'poeira', 'reflexo', 'dedo'] as const;
export type TipoDefeitoTela = (typeof TIPOS_DEFEITO_TELA)[number];

export type Rgb = readonly [number, number, number];
export type CorSubpixel = 'vermelho' | 'verde' | 'azul';

const CORES: Record<Exclude<Padrao, 'gradiente'>, Rgb> = {
  branco: [255, 255, 255], preto: [0, 0, 0], vermelho: [255, 0, 0], verde: [0, 255, 0], azul: [0, 0, 255], cinza: [128, 128, 128], grade: [0, 0, 0],
};

export const TITULO_PADRAO: Record<Padrao, string> = {
  branco: 'Branco', preto: 'Preto', vermelho: 'Vermelho', verde: 'Verde', azul: 'Azul', cinza: 'Cinza 50%', gradiente: 'Gradiente', grade: 'Grade',
};

/** Defeitos do painel × o que está sobre a tela (não reprova). */
export const DO_PAINEL: Record<TipoDefeitoTela, boolean> = {
  morto: true, preso: true, vazamento: true, mura: true, banding: true, poeira: false, reflexo: false, dedo: false,
};

/** O padrão que a sequência da cabine usa para cada defeito (e os distratores: qualquer um). */
export const PADRAO_CERTO: Record<TipoDefeitoTela, Padrao | null> = {
  morto: 'branco', preso: 'preto', vazamento: 'preto', mura: 'cinza', banding: 'gradiente', poeira: null, reflexo: null, dedo: null,
};

/** Cor do fundo no ponto x (o gradiente vai do preto à esquerda ao branco à direita). */
export function corEm(p: Padrao, x: number): Rgb {
  if (p === 'gradiente') {
    const v = Math.round(Math.max(0, Math.min(255, ((x - TELA.x) / TELA.l) * 255)));
    return [v, v, v];
  }
  return CORES[p];
}

/** Luminância relativa (0–1) de uma cor. */
export function luminancia(c: Rgb): number {
  return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
}

const CANAL: Record<CorSubpixel, 0 | 1 | 2> = { vermelho: 0, verde: 1, azul: 2 };

/** Cor que o pixel preso mostra: a do fundo com o subpixel preso sempre aceso. */
export function corPreso(fundo: Rgb, cor: CorSubpixel): Rgb {
  const c = [fundo[0], fundo[1], fundo[2]] as [number, number, number];
  c[CANAL[cor]] = 255;
  return c;
}

/** Nome da cor que o pixel preso mostra sobre um fundo de cor pura (o que a pessoa vê). */
export function nomeCor(c: Rgb): string {
  const [r, g, b] = c.map((v) => v > 200) as [boolean, boolean, boolean];
  if (r && g && b) return 'branco';
  if (r && g) return 'amarelo';
  if (g && b) return 'ciano';
  if (r && b) return 'magenta';
  if (r) return 'vermelho';
  if (g) return 'verde';
  if (b) return 'azul';
  return 'escuro';
}

export interface Condicoes {
  /** Luz da cabine acesa: esconde vazamento e aumenta reflexo. */
  readonly luzCabine?: boolean;
  /** Tela limpa: poeira e marca de dedo saíram. */
  readonly limpa?: boolean;
  /** Cor do subpixel preso. */
  readonly corPreso?: CorSubpixel;
  /** Posição do defeito (para o gradiente, que muda ao longo da tela). */
  readonly x?: number;
}

const r2 = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 100) / 100;

/**
 * Quanto um defeito aparece (0 = invisível, 1 = evidente) num padrão. É o que a cena desenha e o que o modo
 * "qual padrão revela?" confere.
 */
export function visibilidade(tipo: TipoDefeitoTela, p: Padrao, c: Condicoes = {}): number {
  const x = c.x ?? POSICOES[tipo].x;
  const fundo = corEm(p, x);
  const L = luminancia(fundo);
  switch (tipo) {
    case 'morto':
      // Ponto apagado contra o fundo: o que conta é o quanto o fundo acende (o azul puro também acende).
      return r2((Math.max(...fundo) / 255) * 1.1);
    case 'preso': {
      const ch = CANAL[c.corPreso ?? 'verde'];
      return r2((255 - fundo[ch]) / 255);
    }
    case 'vazamento': {
      const v = Math.pow(1 - luminancia(corEm(p, TELA.x + 60)), 1.6);
      return r2(c.luzCabine ? v * 0.25 : v);
    }
    case 'mura':
      return ({ cinza: 1, gradiente: 0.4, branco: 0.25, vermelho: 0.3, verde: 0.25, azul: 0.35 } as Partial<Record<Padrao, number>>)[p] ?? 0;
    case 'banding':
      return p === 'gradiente' ? 1 : 0;
    case 'poeira':
      return c.limpa ? 0 : 1;
    case 'reflexo':
      return r2((0.3 + 0.55 * Math.pow(1 - L, 1.4)) * (c.luzCabine ? 1.6 : 1));
    case 'dedo':
      return c.limpa ? 0 : r2((0.2 + 0.5 * (1 - L)) * (c.luzCabine ? 1.4 : 1));
  }
}

/** O padrão revela o defeito? (painel: aparece com clareza; distrator: aparece igual em todos.) */
export function revela(tipo: TipoDefeitoTela, p: Padrao, c: Condicoes = {}): boolean {
  return visibilidade(tipo, p, c) >= 0.75;
}

/** Posições padrão (as mesmas do cenário "monitor" da simulação da unidade 0418). */
export const POSICOES: Record<TipoDefeitoTela, { x: number; y: number }> = {
  morto: { x: 323.75, y: 190.25 },
  preso: { x: 706.25, y: 140.25 },
  vazamento: { x: 150, y: 462 },
  mura: { x: 562, y: 330 },
  banding: { x: 650, y: 274 },
  poeira: { x: 240, y: 379 },
  reflexo: { x: 845, y: 95 },
  dedo: { x: 430, y: 236 },
};

/** Zona central (demonstrativa): metade da largura e metade da altura, no meio da tela. */
export const ZONA_CENTRAL = { x: TELA.x + TELA.l / 4, y: TELA.y + TELA.a / 4, l: TELA.l / 2, a: TELA.a / 2 } as const;

export function naZonaCentral(x: number, y: number): boolean {
  const z = ZONA_CENTRAL;
  return x >= z.x && x <= z.x + z.l && y >= z.y && y <= z.y + z.a;
}
