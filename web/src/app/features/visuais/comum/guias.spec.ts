import { VISUAIS } from '../registro';
import { COMPONENTES_COM_ROTEIRO, roteiroDaCena } from './guias';

/** Regra: toda cena abre com tutorial guiado (conteudo/CLAUDE.md). caixa-email expõe os próprios passos. */
const PASSOS_NO_COMPONENTE = ['caixa-email'];

describe('roteiros do tutorial guiado', () => {
  it('toda cena registrada tem roteiro', () => {
    const faltam = Object.keys(VISUAIS).filter((c) => !COMPONENTES_COM_ROTEIRO.includes(c) && !PASSOS_NO_COMPONENTE.includes(c));
    expect(faltam).toEqual([]);
  });

  it('todo roteiro tem passos com texto', () => {
    for (const c of COMPONENTES_COM_ROTEIRO) {
      const r = roteiroDaCena(c, {});
      expect(r?.passos.length ?? 0).toBeGreaterThan(0);
      for (const p of r?.passos ?? []) expect(p.texto.trim().length).toBeGreaterThan(10);
    }
  });
});
