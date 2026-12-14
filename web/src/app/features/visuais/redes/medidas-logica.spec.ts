import { tempoDaTarefa, textoBanda, textoTempo, vazaoMbps } from './medidas-logica';

describe('banda, latência e vazão', () => {
  it('arquivo grande depende da banda, quase nada da latência', () => {
    const tarefa = { megabytes: 4000, idasEVoltas: 3 };
    const lento = tempoDaTarefa({ bandaMbps: 50, latenciaMs: 80, pessoas: 1 }, tarefa);
    const poucaLatencia = tempoDaTarefa({ bandaMbps: 50, latenciaMs: 5, pessoas: 1 }, tarefa);
    const muitaBanda = tempoDaTarefa({ bandaMbps: 500, latenciaMs: 80, pessoas: 1 }, tarefa);
    expect(lento.total - poucaLatencia.total).toBeLessThan(1);
    expect(muitaBanda.total).toBeLessThan(lento.total / 9);
  });

  it('clique remoto depende da latência, quase nada da banda', () => {
    const clique = { megabytes: 0.03, idasEVoltas: 1 };
    const t = tempoDaTarefa({ bandaMbps: 1000, latenciaMs: 90, pessoas: 1 }, clique);
    expect(t.viagem).toBeCloseTo(0.18, 2);
    expect(t.dados).toBeLessThan(0.001);
    expect(tempoDaTarefa({ bandaMbps: 300, latenciaMs: 40, pessoas: 1 }, clique).total).toBeLessThan(0.1);
  });

  it('a vazão é a banda dividida entre quem usa', () => {
    expect(vazaoMbps({ bandaMbps: 600, latenciaMs: 10, pessoas: 6 })).toBeCloseTo(90, 5);
  });

  it('textos', () => {
    expect(textoTempo(0.083)).toBe('0,08 s');
    expect(textoTempo(200)).toBe('3 min 20 s');
    expect(textoTempo(3900)).toBe('1 h 05 min');
    expect(textoBanda(1000)).toBe('1 Gbps');
    expect(textoBanda(50)).toBe('50 Mbps');
  });
});
