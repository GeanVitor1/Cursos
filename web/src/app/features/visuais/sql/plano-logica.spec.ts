import { describe, expect, it } from 'vitest';
import { NO_A, NO_L, VAO_X, VAO_Y, desenhar, espessura, estimativaErrada, explicar, ficha, lerPlanos, maisCaro } from './plano-logica';

const planos = lerPlanos([
  {
    titulo: 'Antes do INCLUDE',
    leituras: 61300,
    operadores: {
      op: 'SELECT',
      filhos: [
        {
          op: 'Nested Loops',
          custo: 2,
          linhas: 20000,
          filhos: [
            { op: 'Index Seek', objeto: 'IX_Pedidos_ClienteId', custo: 3, linhas: 20000 },
            { op: 'Key Lookup', objeto: 'PK_Pedidos', custo: 95, linhas: 20000, estimadas: 12, colunas: ['DataPedido', 'ValorTotal'] },
          ],
        },
      ],
    },
  },
  { titulo: 'Depois', operadores: ['SELECT'] },
  { titulo: 'sem operadores' },
]);

describe('Plano de execução', () => {
  it('lê os planos do YAML e ignora o que não tem operador', () => {
    expect(planos).toHaveLength(2);
    expect(planos[0].raiz.filhos[0].filhos.map((o) => o.op)).toEqual(['Index Seek', 'Key Lookup']);
    expect(planos[0].leituras).toBe(61300);
  });

  it('aceita o operador escrito como texto: "Index Seek (IX_X)"', () => {
    const [p] = lerPlanos([{ operadores: { op: 'SELECT', filhos: ['Index Seek (IX_Pedidos_DataPedido)'] } }]);
    expect(p.raiz.filhos[0]).toMatchObject({ op: 'Index Seek', objeto: 'IX_Pedidos_DataPedido' });
  });

  it('desenha como o SSMS: SELECT à esquerda, folhas à direita, pai na altura do primeiro filho', () => {
    const d = desenhar(planos[0].raiz);
    const no = (op: string) => d.nos.find((n) => n.o.op === op)!;
    expect(no('SELECT').x).toBe(0);
    expect(no('Index Seek').x).toBe(2 * (NO_L + VAO_X));
    expect(no('Key Lookup').y).toBe(NO_A + VAO_Y);
    expect(no('Nested Loops').y).toBe(no('Index Seek').y);
    expect(d.setas).toHaveLength(3);
    expect(d.largura).toBe(3 * NO_L + 2 * VAO_X);
  });

  it('seta mais grossa com mais linhas', () => {
    expect(espessura(1)).toBeLessThan(espessura(20000));
    expect(espessura(312400)).toBeLessThanOrEqual(16);
  });

  it('explica o operador e aponta a estimativa errada e o mais caro', () => {
    const lookup = planos[0].raiz.filhos[0].filhos[1];
    expect(ficha('Key Lookup').tom).toBe('atencao');
    expect(ficha('Hash Match (Aggregate)').glifo).toBe('hash');
    expect(estimativaErrada(lookup)).toBe(true);
    expect(explicar(lookup)).toContain('DataPedido, ValorTotal');
    expect(maisCaro(planos[0])?.op).toBe('Key Lookup');
  });
});
