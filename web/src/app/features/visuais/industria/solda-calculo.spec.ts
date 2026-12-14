import {
  ACABAMENTOS, type Curva, GEO_CHIP, amostrar, anguloMolhagem, deslocamentoPara, maisBrilhante, percentualFora, reflexos,
} from './solda-calculo';

/** Filete côncavo da junta boa (mesma curva da cena). */
const BOA: Curva = [{ x: 94, y: 176 }, { x: 118, y: 168 }, { x: 168, y: 162 }, { x: 176, y: 138 }];
const FRIA: Curva = [{ x: 124, y: 176 }, { x: 116, y: 150 }, { x: 148, y: 136 }, { x: 172, y: 146 }];
const DENTRO = { x: 170, y: 172 };
const OLHO = 135;

describe('solda: óptica do filete', () => {
  it('as normais do filete apontam para o ar (para cima e para a esquerda)', () => {
    for (const a of amostrar(BOA, 20, DENTRO)) {
      expect(a.n.y).toBeLessThan(0.01);
      expect(a.n.x).toBeLessThan(0.01);
    }
  });

  it('na junta boa o brilho é uma faixa só, que sobe pelo filete quando a luz vem mais da esquerda', () => {
    const am = amostrar(BOA, 60, DENTRO);
    const pos = [80, 110, 150].map((luz) => maisBrilhante(reflexos(am, luz, OLHO, ACABAMENTOS.comChumbo)));
    expect(pos.every((p) => p >= 0)).toBe(true);
    expect(pos[0]).toBeLessThan(pos[1]);
    expect(pos[1]).toBeLessThan(pos[2]);
    // Contínua: os pontos acesos formam um só trecho.
    const i = reflexos(am, 110, OLHO, ACABAMENTOS.comChumbo);
    const acesos = i.map((v, k) => (v > 0.2 ? k : -1)).filter((k) => k >= 0);
    expect(acesos.length).toBeGreaterThan(1);
    expect(acesos[acesos.length - 1] - acesos[0] + 1).toBe(acesos.length);
  });

  it('a solda fria espalha a luz: o pico é fraco e nenhum ângulo produz um reflexo forte', () => {
    const am = amostrar(FRIA, 60, { x: 160, y: 170 });
    for (const luz of [60, 90, 120, 150]) {
      const pico = Math.max(...reflexos(am, luz, OLHO, ACABAMENTOS.fria));
      expect(pico).toBeLessThan(0.35);
    }
    const boa = Math.max(...reflexos(amostrar(BOA, 60, DENTRO), 110, OLHO, ACABAMENTOS.comChumbo));
    expect(boa).toBeGreaterThan(0.8);
  });

  it('a liga sem chumbo é mais fosca que a com chumbo, mas ainda reflete contínuo', () => {
    const am = amostrar(BOA, 60, DENTRO);
    const com = Math.max(...reflexos(am, 110, OLHO, ACABAMENTOS.comChumbo));
    const sem = Math.max(...reflexos(am, 110, OLHO, ACABAMENTOS.semChumbo));
    expect(sem).toBeLessThan(com);
    expect(sem).toBeGreaterThan(0.5);
  });

  it('o ângulo de molhagem separa junta que molhou (< 90°) de solda embolada (> 90°)', () => {
    expect(anguloMolhagem(BOA)).toBeLessThan(30);
    expect(anguloMolhagem(FRIA)).toBeGreaterThan(90);
  });
});

describe('solda: desalinhamento', () => {
  it('centrado, nada fica fora do pad', () => {
    expect(percentualFora(0, 0)).toBe(0);
  });

  it('o deslocamento calculado para um percentual devolve o mesmo percentual', () => {
    for (const p of [10, 20, 25, 40]) expect(percentualFora(0, deslocamentoPara(p))).toBe(p);
  });

  it('o C7 girado 22° deixa cerca de 40% do terminal fora do pad (acima do limite de 25%)', () => {
    const p = percentualFora(22, 0, GEO_CHIP);
    expect(p).toBeGreaterThanOrEqual(38);
    expect(p).toBeLessThanOrEqual(42);
  });
});
