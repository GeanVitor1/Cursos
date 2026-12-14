import { ordemDeChegada, roteiroPacotes } from './pacotes-logica';

describe('pacotes', () => {
  it('chegam fora de ordem, os do caminho livre na frente', () => {
    expect(ordemDeChegada(6, null)).toEqual([1, 3, 2, 5, 4, 6]);
  });

  it('com perda, o pacote perdido não chega na primeira leva', () => {
    expect(ordemDeChegada(6, 4)).toEqual([1, 3, 2, 5, 6]);
  });

  it('sem perda, termina com todos no destino e o arquivo remontado na ordem', () => {
    const r = roteiroPacotes('proposta.pdf', 6, false);
    const fim = r.at(-1)!;
    expect(fim.arquivoNoDestino).toBe(true);
    expect(fim.chegada).toEqual([1, 2, 3, 4, 5, 6]);
    expect(fim.lugares.every((l) => l === 'destino')).toBe(true);
  });

  it('com perda, o destino pede de novo só o pacote que faltou', () => {
    const r = roteiroPacotes('proposta.pdf', 6, true);
    const perdeu = r.find((p) => p.lugares.includes('perdido'))!;
    expect(perdeu.lugares.indexOf('perdido')).toBe(3);
    expect(r.some((p) => p.pedeDeNovo === 4)).toBe(true);
    expect(r.at(-1)!.chegada).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('o pacote perdido sempre pega o caminho congestionado', () => {
    for (const n of [3, 4, 5, 7, 8]) {
      const r = roteiroPacotes('a', n, true);
      const i = r.find((p) => p.lugares.includes('perdido'))!.lugares.indexOf('perdido');
      expect((i + 1) % 2).toBe(0);
    }
  });
});
