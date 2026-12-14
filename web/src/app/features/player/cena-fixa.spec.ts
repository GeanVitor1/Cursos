import { topoDaCena } from './cena-fixa';

describe('cena que acompanha a rolagem', () => {
  it('cena que cabe na janela gruda logo abaixo da barra do topo', () => {
    expect(topoDaCena(900, 500)).toBe(80);
  });

  it('cena mais alta que a janela gruda pelo pé, acima do rodapé, para nada ficar escondido', () => {
    // janela 800, rodapé 88, cena 1000: o topo sobe 288 px e o pé da cena fica logo acima do rodapé.
    expect(topoDaCena(800, 1000)).toBe(-288);
  });
});
