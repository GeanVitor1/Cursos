import { enviar, enviarTodos, sinal } from './aparelhos-logica';

const PORTAS = { Ana: 1, Bruno: 2, Carla: 3, Davi: 4 };

describe('hub e switch', () => {
  it('o hub repete para todas as outras tomadas, sempre, e não guarda nada', () => {
    const [a, b] = enviarTodos('hub', PORTAS, [{ de: 'Ana', para: 'Carla' }, { de: 'Ana', para: 'Carla' }]);
    expect(a.copias).toEqual(['Bruno', 'Carla', 'Davi']);
    expect(b.copias).toEqual(['Bruno', 'Carla', 'Davi']);
    expect(b.tabela).toEqual({});
  });

  it('o switch inunda enquanto não sabe onde está o destino e aprende com quem envia', () => {
    const [ida, volta, deNovo] = enviarTodos('switch', PORTAS, [
      { de: 'Ana', para: 'Carla' }, { de: 'Carla', para: 'Ana' }, { de: 'Ana', para: 'Carla' },
    ]);
    expect(ida.inundou).toBe(true);
    expect(ida.aprendeu).toBe('Ana');
    expect(ida.copias).toEqual(['Bruno', 'Carla', 'Davi']);
    // A Carla responde: o switch já sabe onde está a Ana e aprende a tomada da Carla.
    expect(volta.inundou).toBe(false);
    expect(volta.copias).toEqual(['Ana']);
    expect(volta.tabela).toEqual({ Ana: 1, Carla: 3 });
    expect(deNovo.copias).toEqual(['Carla']);
    expect(deNovo.aprendeu).toBeNull();
  });

  it('não aprende de novo quem já está na tabela', () => {
    expect(enviar('switch', PORTAS, { Ana: 1 }, { de: 'Ana', para: 'Davi' }).aprendeu).toBeNull();
  });
});

describe('alcance dos meios', () => {
  it('cobre vai bem até 100 m', () => {
    expect(sinal('cobre', 90)).toBe('bom');
    expect(sinal('cobre', 120)).toBe('fraco');
    expect(sinal('cobre', 500)).toBe('sem');
  });

  it('fibra chega a quilômetros', () => {
    expect(sinal('fibra', 8000)).toBe('bom');
  });

  it('paredes encolhem só o alcance do sem fio', () => {
    expect(sinal('sem-fio', 12)).toBe('bom');
    expect(sinal('sem-fio', 12, 2)).toBe('fraco');
    expect(sinal('cobre', 90, 3)).toBe('bom');
  });
});
