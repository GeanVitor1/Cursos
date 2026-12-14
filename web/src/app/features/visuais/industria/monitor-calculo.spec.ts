import { PADRAO_CERTO, PADROES, TIPOS_DEFEITO_TELA, corEm, corPreso, naZonaCentral, nomeCor, revela, visibilidade } from './monitor-calculo';

describe('monitor: cada defeito no seu padrão', () => {
  it('o padrão certo de cada defeito do painel o revela', () => {
    for (const t of TIPOS_DEFEITO_TELA) {
      const p = PADRAO_CERTO[t];
      if (p) expect(revela(t, p), `${t} no ${p}`).toBe(true);
    }
  });

  it('pixel morto aparece no branco e some no preto', () => {
    expect(visibilidade('morto', 'branco')).toBe(1);
    expect(visibilidade('morto', 'preto')).toBe(0);
    expect(visibilidade('morto', 'grade')).toBe(0);
  });

  it('pixel preso verde some no branco e no verde, aparece no preto', () => {
    expect(visibilidade('preso', 'branco')).toBe(0);
    expect(visibilidade('preso', 'verde')).toBe(0);
    expect(visibilidade('preso', 'preto')).toBe(1);
  });

  it('o preso verde vira amarelo no vermelho e ciano no azul; o vermelho some no vermelho', () => {
    expect(nomeCor(corPreso(corEm('vermelho', 500), 'verde'))).toBe('amarelo');
    expect(nomeCor(corPreso(corEm('azul', 500), 'verde'))).toBe('ciano');
    expect(nomeCor(corPreso(corEm('preto', 500), 'verde'))).toBe('verde');
    expect(visibilidade('preso', 'vermelho', { corPreso: 'vermelho' })).toBe(0);
  });

  it('vazamento aparece no escuro e quase some com a luz da cabine acesa', () => {
    expect(revela('vazamento', 'preto')).toBe(true);
    expect(revela('vazamento', 'branco')).toBe(false);
    expect(visibilidade('vazamento', 'preto', { luzCabine: true })).toBeLessThan(0.3);
  });

  it('mura só se destaca no cinza; banding só no gradiente', () => {
    for (const p of PADROES) {
      expect(revela('mura', p)).toBe(p === 'cinza');
      expect(revela('banding', p)).toBe(p === 'gradiente');
    }
  });

  it('poeira é igual em todos os padrões e sai com a limpeza', () => {
    for (const p of PADROES) expect(visibilidade('poeira', p)).toBe(1);
    expect(visibilidade('poeira', 'branco', { limpa: true })).toBe(0);
  });

  it('a zona central é o meio da tela', () => {
    expect(naZonaCentral(500, 274)).toBe(true);
    expect(naZonaCentral(706.25, 140.25)).toBe(false);
  });
});
