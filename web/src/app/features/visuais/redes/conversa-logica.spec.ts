import { acumular, chaveDeCorte, corDe, estiloDaMensagem, type PassoConversa } from './conversa-logica';
import { saidaDaCaixa } from './rede-conversa';

describe('rede-conversa: lógica', () => {
  const aps = [{ id: 'ana', tela: { app: 'planilha' } }, { id: 'srv', itens: ['precos.xlsx'] }];
  const passos: PassoConversa[] = [
    { estados: { ana: 'ativo' }, papeis: { ana: 'host' } },
    { itens: { srv: 'pedidos.xlsx' }, estados: { srv: 'ok' }, notas: { srv: 'guardou' } },
    { telas: { ana: { app: 'navegador' } }, estados: { ana: 'xyz' } },
  ];

  it('acumula estado, papel, nota e tela até o passo pedido', () => {
    const e0 = acumular(aps, passos, 0);
    expect(e0.estados['ana']).toBe('ativo');
    expect(e0.papeis['ana']).toBe('host');
    expect(e0.itens['srv']).toEqual(['precos.xlsx']);
    const e2 = acumular(aps, passos, 2);
    expect(e2.estados['srv']).toBe('ok');
    expect(e2.notas['srv']).toBe('guardou');
    expect(e2.telas['ana']?.app).toBe('navegador');
    expect(e2.estados['ana']).toBe('normal');
  });

  it('marca como novo só o item que entrou no passo atual', () => {
    expect(acumular(aps, passos, 1).novos['srv']).toEqual(['pedidos.xlsx']);
    expect(acumular(aps, passos, 2).novos['srv']).toBeUndefined();
    expect(acumular(aps, passos, 2).itens['srv']).toEqual(['precos.xlsx', 'pedidos.xlsx']);
  });

  it('escolhe o ícone pelo tipo ou pela extensão do arquivo', () => {
    expect(estiloDaMensagem({ de: 'a', para: 'b', rotulo: 'pedidos.xlsx' }).sigla).toBe('X');
    expect(estiloDaMensagem({ de: 'a', para: 'b', rotulo: 'proposta.pdf' }).sigla).toBe('PDF');
    expect(estiloDaMensagem({ de: 'a', para: 'b', rotulo: 'oi', tipo: 'pedido' }).sigla).toBe('?');
    expect(estiloDaMensagem({ de: 'a', para: 'b', rotulo: 'oi' }).tipo).toBe('dados');
  });

  it('aceita cor pelo nome ou em hexadecimal', () => {
    expect(corDe('verde', '#000')).toBe('#10b981');
    expect(corDe('#123456', '#000')).toBe('#123456');
    expect(corDe('qualquer', '#000')).toBe('#000');
  });

  it('acha onde o fio sai do cartão de origem', () => {
    const t = saidaDaCaixa({ x: 50, y: 50 }, { x: 250, y: 50 }, { x: 0, y: 0, w: 100, h: 100 });
    expect(t).toBeCloseTo(0.25);
  });

  it("corta e religa ligações sem importar a direção", () => {
    const ps: PassoConversa[] = [{ cortes: ["a>b"] }, { cortes: ["c>a"] }, { religar: ["b>a"] }];
    expect(acumular([], ps, 0).cortes).toEqual(["a|b"]);
    expect(acumular([], ps, 1).cortes).toEqual(["a|b", "a|c"]);
    expect(acumular([], ps, 2).cortes).toEqual(["a|c"]);
    expect(chaveDeCorte("sw-2>sw-1")).toBe("sw-1|sw-2");
  });
});
