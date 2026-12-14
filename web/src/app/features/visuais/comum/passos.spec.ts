import { PASSO_MINIMO_MS, tempoDoPasso } from './passos';

describe('tempoDoPasso', () => {
  it('nunca fica abaixo do mínimo', () => {
    expect(tempoDoPasso('')).toBe(PASSO_MINIMO_MS);
    expect(tempoDoPasso('Curto.')).toBe(PASSO_MINIMO_MS);
  });

  it('narração longa ganha tempo de leitura', () => {
    const vinte = Array.from({ length: 20 }, () => 'palavra').join(' ');
    expect(tempoDoPasso(vinte)).toBe(2500 + 20 * 400);
  });

  it('a cena só aumenta o tempo', () => {
    expect(tempoDoPasso('Curto.', 9000)).toBe(9000);
    expect(tempoDoPasso('Curto.', 1000)).toBe(PASSO_MINIMO_MS);
  });
});
