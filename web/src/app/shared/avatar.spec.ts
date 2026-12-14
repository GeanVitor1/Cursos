import { iniciais, tomDoNome } from './avatar';

describe('avatar', () => {
  it('usa primeira e última inicial', () => {
    expect(iniciais('Marina Costa')).toBe('MC');
    expect(iniciais('Carlos Eduardo Menezes')).toBe('CM');
    expect(iniciais('helena')).toBe('H');
    expect(iniciais('')).toBe('?');
  });

  it('tom é estável e fica entre 0 e 5', () => {
    expect(tomDoNome('Marina Costa')).toBe(tomDoNome('Marina Costa'));
    for (const n of ['A', 'Bruno Alfa', 'Helena Duarte']) {
      expect(tomDoNome(n)).toBeGreaterThanOrEqual(0);
      expect(tomDoNome(n)).toBeLessThan(6);
    }
  });
});
