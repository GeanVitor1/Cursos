import { processarQuadro } from './switch-logica';

const PORTAS = [1, 2, 3, 4];
const semVlan = () => 1;

describe('switch-logica', () => {
  it('aprende quem enviou e inunda quando não conhece o destino', () => {
    const r = processarQuadro([], 'A1', 1, 'B2', PORTAS, semVlan);
    expect(r.tabela).toEqual([{ mac: 'A1', porta: 1, vlan: 1 }]);
    expect(r.saidas).toEqual([2, 3, 4]);
    expect(r.inundou).toBe(true);
  });

  it('manda só para a porta conhecida', () => {
    const t = processarQuadro([], 'A1', 1, 'B2', PORTAS, semVlan).tabela;
    const r = processarQuadro(t, 'B2', 2, 'A1', PORTAS, semVlan);
    expect(r.saidas).toEqual([1]);
    expect(r.inundou).toBe(false);
    expect(r.tabela.length).toBe(2);
  });

  it('broadcast e inundação ficam na VLAN de quem enviou', () => {
    const vlan = (p: number) => (p <= 2 ? 10 : 20);
    expect(processarQuadro([], 'A1', 1, null, PORTAS, vlan).saidas).toEqual([2]);
    expect(processarQuadro([], 'C3', 3, 'A1', PORTAS, vlan).saidas).toEqual([4]);
  });

  it('não reaprende o que já sabe', () => {
    const t = processarQuadro([], 'A1', 1, null, PORTAS, semVlan).tabela;
    expect(processarQuadro(t, 'A1', 1, null, PORTAS, semVlan).aprendeu).toBe(false);
  });
});
