import { describe, expect, it } from 'vitest';
import { FOLHAS, analisar, folhaDo, paginasPadrao, passos } from './indice-logica';

const a = (where: string, indice: string | null = 'DataPedido') => analisar(where, 'Pedidos', 'Id', indice);

describe('Seek ou scan: o filtro desce pelo índice?', () => {
  it('intervalo com a coluna sozinha: Index Seek', () => {
    const r = a("DataPedido >= '2026-03-01' AND DataPedido < '2026-04-01'");
    expect(r.operador).toBe('Index Seek');
    expect(r.indice).toBe('IX_Pedidos_DataPedido');
    expect(r.busca).toBe('intervalo');
    expect(r.valor).toBe('2026-03-01');
    expect(paginasPadrao(r)).toBe(190);
  });

  it('função na coluna: Index Scan, e diz qual função', () => {
    const r = a('YEAR(DataPedido) = 2026 AND MONTH(DataPedido) = 3');
    expect(r.operador).toBe('Index Scan');
    expect(r.trecho).toBe('YEAR(DataPedido)');
    expect(r.motivo).toContain('YEAR(DataPedido)');
    expect(paginasPadrao(r)).toBe(10870);
  });

  it('conta na coluna também impede o seek', () => {
    expect(analisar('Preco * 1.1 > 5500', 'Produtos', 'Id', 'Preco').operador).toBe('Index Scan');
    expect(analisar('Preco > 5000', 'Produtos', 'Id', 'Preco').operador).toBe('Index Seek');
  });

  it('LIKE com curinga no fim desce; no começo, não', () => {
    expect(analisar("Codigo LIKE 'NB%'", 'Produtos', 'Id', 'Codigo').seek).toBe(true);
    expect(analisar("Codigo LIKE '%DR%'", 'Produtos', 'Id', 'Codigo').seek).toBe(false);
  });

  it('sem índice na coluna: scan da tabela; com índice: seek de igualdade em 4 páginas', () => {
    expect(a('ClienteId = 5', null).operador).toBe('Clustered Index Scan');
    expect(paginasPadrao(a('ClienteId = 5', null))).toBe(21540);
    const r = a('ClienteId = 5', 'ClienteId');
    expect(r.operador).toBe('Index Seek');
    expect(r.busca).toBe('igual');
    expect(paginasPadrao(r)).toBe(4);
  });

  it('a chave primária é o índice clusterizado', () => {
    expect(a('Id = 104').operador).toBe('Clustered Index Seek');
    expect(a("Status <> 'Cancelado'").operador).toBe('Clustered Index Scan');
  });

  it('a folha onde o seek pousa segue a ordem da chave', () => {
    expect(folhaDo('2026-03-01', 'data', 0)).toBe(Math.floor(((7 * 12 + 2) / 96) * FOLHAS));
    expect(folhaDo('2019-01-10', 'data', 0)).toBe(0);
    expect(folhaDo(5, 'int', 48000)).toBe(0);
  });

  it('seek: raiz, ramo, folha (3 leituras) e o trecho; scan: a tabela inteira', () => {
    const s = passos(a("DataPedido >= '2026-03-01' AND DataPedido < '2026-04-01'"), 190, '');
    expect(s.map((x) => x.lidas)).toEqual([0, 1, 2, 3, 190, 190]);
    const v = passos(a('YEAR(DataPedido) = 2026'), 10870, '');
    expect(v[v.length - 1].lidas).toBe(10870);
    expect(v.some((x) => x.raiz)).toBe(false);
  });
});
