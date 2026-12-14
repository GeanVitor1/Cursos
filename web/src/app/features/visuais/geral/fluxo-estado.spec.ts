import { chaveDe, chaveLigacao, estadoNoPasso, type PassoBase } from './fluxo-estado';

const NOS = [
  { id: 'voce', detalhe: 'Outlook' },
  { id: 'golpista', estado: 'alerta' },
  { id: 'banco-dados' },
];

describe('estadoNoPasso', () => {
  const passos: PassoBase[] = [
    { estados: { voce: 'ativo' } },
    { estados: { voce: 'comprometido' }, detalhes: { voce: 'senha roubada' }, cortes: ['voce>banco-dados'] },
    { estados: { golpista: 'bloqueado', 'banco-dados': 'inexistente' }, religar: ['banco-dados>voce'], detalhes: { voce: '' } },
  ];

  it('começa pelo estado inicial dos nós', () => {
    const e = estadoNoPasso(NOS, passos, -1);
    expect(e.estados).toEqual({ voce: 'normal', golpista: 'alerta', 'banco-dados': 'normal' });
    expect(e.detalhes).toEqual({ voce: 'Outlook' });
  });

  it('acumula estados, detalhes e cortes', () => {
    const e = estadoNoPasso(NOS, passos, 1);
    expect(e.estados['voce']).toBe('comprometido');
    expect(e.detalhes['voce']).toBe('senha roubada');
    expect(e.cortes.has(chaveDe('banco-dados', 'voce'))).toBe(true);
  });

  it('religa, apaga detalhe e trata estado desconhecido como normal', () => {
    const e = estadoNoPasso(NOS, passos, 2);
    expect(e.cortes.size).toBe(0);
    expect(e.detalhes['voce']).toBeUndefined();
    expect(e.estados['banco-dados']).toBe('normal');
    expect(e.estados['golpista']).toBe('bloqueado');
  });

  it('passo além do fim fica no último', () => {
    expect(estadoNoPasso(NOS, passos, 99).estados['golpista']).toBe('bloqueado');
  });

  it('chave de ligação não depende da direção e aceita ids com hífen', () => {
    expect(chaveLigacao('a-b>c-d')).toBe(chaveLigacao('c-d > a-b'));
  });
});
