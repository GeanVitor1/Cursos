import { type Servidor, entregar, portaValida, socket } from './portas-logica';

const WEB: Servidor = {
  id: 'web', nome: 'Servidor do portal', ip: '10.0.0.10',
  portas: [{ numero: 443, servico: 'Portal', aberta: true }, { numero: 3389, servico: 'Acesso remoto', aberta: false }],
};

describe('entregar', () => {
  it('endereço leva ao servidor e porta ao programa', () => {
    const e = entregar([WEB], '10.0.0.10', 443);
    expect(e.tipo).toBe('atendido');
    if (e.tipo === 'atendido') expect(e.porta.servico).toBe('Portal');
  });

  it('porta fechada é recusada', () => {
    expect(entregar([WEB], '10.0.0.10', 3389).tipo).toBe('fechada');
  });

  it('porta sem programa: ninguém atende', () => {
    expect(entregar([WEB], '10.0.0.10', 1433).tipo).toBe('ninguem');
  });

  it('endereço que não existe na rede', () => {
    expect(entregar([WEB], '10.0.0.99', 443).tipo).toBe('sem-destino');
  });
});

describe('portas e sockets', () => {
  it('porta vai de 1 a 65535', () => {
    expect(portaValida(0)).toBe(false);
    expect(portaValida(443)).toBe(true);
    expect(portaValida(65535)).toBe(true);
    expect(portaValida(65536)).toBe(false);
  });

  it('socket é endereço:porta', () => {
    expect(socket('10.0.0.25', 51022)).toBe('10.0.0.25:51022');
  });
});
