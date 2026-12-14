import { filtrar, normalizar, telasPaleta } from './paleta';

describe('paleta de comandos', () => {
  it('lista as telas do menu', () => {
    const rotas = telasPaleta().map((t) => t.rota);
    expect(rotas).toContain('/inicio');
    expect(rotas).toContain('/perfil');
  });

  it('busca ignora acento e maiúsculas', () => {
    expect(normalizar('Formação')).toBe('formacao');
    expect(filtrar(telasPaleta(), 'catalogo').map((t) => t.rotulo)).toEqual(['Catálogo de cursos']);
    expect(filtrar(telasPaleta(), '').length).toBe(telasPaleta().length);
  });
});
