import { MENU, TELA_INICIAL } from './navegacao';

describe('menu', () => {
  it('tem só as telas de quem estuda', () => {
    expect(MENU.map((i) => i.id)).toEqual(['hoje', 'academia', 'explorar', 'crescimento', 'conquistas', 'perfil']);
  });

  it('a tela inicial é a primeira do menu', () => {
    expect(TELA_INICIAL).toBe(MENU[0]!.rota);
  });
});
