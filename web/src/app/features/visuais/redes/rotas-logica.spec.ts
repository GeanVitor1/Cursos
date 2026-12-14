import { chaveEnlace, custoDoCaminho, escolherRota, menorCaminho, type Enlace, type Rota } from './rotas-logica';

const ROTAS: Rota[] = [
  { destino: '192.168.1.0', prefixo: 24, saida: 'lan' },
  { destino: '10.20.0.0', prefixo: 16, saida: 'filial' },
  { destino: '10.20.5.0', prefixo: 24, saida: 'galpao' },
  { destino: '0.0.0.0', prefixo: 0, saida: 'provedor' },
];

const ENLACES: Enlace[] = [
  { a: 'A', b: 'B', custo: 10 }, { a: 'A', b: 'C', custo: 5 }, { a: 'B', b: 'D', custo: 10 }, { a: 'C', b: 'D', custo: 20 },
  { a: 'B', b: 'E', custo: 30 }, { a: 'D', b: 'E', custo: 5 }, { a: 'C', b: 'E', custo: 40 },
];

describe('escolherRota', () => {
  it('usa a rota mais específica', () => {
    expect(escolherRota(ROTAS, '192.168.1.40')?.saida).toBe('lan');
    expect(escolherRota(ROTAS, '10.20.3.7')?.saida).toBe('filial');
    expect(escolherRota(ROTAS, '10.20.5.9')?.saida).toBe('galpao');
  });
  it('cai na rota padrão quando nenhuma outra serve', () => {
    expect(escolherRota(ROTAS, '8.8.8.8')?.saida).toBe('provedor');
    expect(escolherRota(ROTAS, '10.30.1.1')?.saida).toBe('provedor');
    expect(escolherRota(ROTAS, '192.168.2.5')?.saida).toBe('provedor');
  });
  it('sem rota padrão, IP desconhecido fica sem rota', () => {
    expect(escolherRota(ROTAS.slice(0, 3), '8.8.8.8')).toBeNull();
  });
});

describe('menorCaminho', () => {
  it('acha o caminho mais barato', () => {
    expect(menorCaminho(ENLACES, 'A', 'E')).toEqual({ caminho: ['A', 'B', 'D', 'E'], custo: 25 });
  });
  it('recalcula quando um enlace cai', () => {
    expect(menorCaminho(ENLACES, 'A', 'E', [chaveEnlace('D', 'B')])).toEqual({ caminho: ['A', 'C', 'D', 'E'], custo: 30 });
  });
  it('sem ligação, não há caminho', () => {
    expect(menorCaminho([{ a: 'A', b: 'B', custo: 1 }], 'A', 'Z')).toBeNull();
  });
  it('soma o custo de um caminho e recusa trecho caído', () => {
    expect(custoDoCaminho(ENLACES, ['A', 'C', 'E'])).toBe(45);
    expect(custoDoCaminho(ENLACES, ['A', 'B', 'D', 'E'], ['B-D'])).toBeNull();
    expect(custoDoCaminho(ENLACES, ['A', 'D'])).toBeNull();
  });
});
