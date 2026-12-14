import { bancoExemplo } from './banco';
import { type PassoTransacao, rotuloComando, simularTransacoes, vistaTabela } from './transacao-sim';

const nomes = { A: 'Tiago', B: 'Sofia' };
const sim = (passos: PassoTransacao[], op = {}) => simularTransacoes(bancoExemplo(6), passos, { nomes, ...op });
const valor = (inst: ReturnType<typeof sim>[number], tabela: string, id: number, col: string) => {
  const t = inst.confirmado.find((x) => x.nome === tabela)!;
  const ci = t.colunas.findIndex((c) => c.nome === col);
  return t.linhas.find((l) => l[0] === id)?.[ci];
};

describe('simularTransacoes', () => {
  it('quem lê a linha trancada espera até o COMMIT e recebe o valor confirmado', () => {
    const is = sim([
      { sessao: 'A', sql: 'BEGIN TRAN; UPDATE Produtos SET Preco = 4099.00 WHERE Id = 1;' },
      { sessao: 'B', sql: 'SELECT Nome, Preco FROM Produtos WHERE Id = 1;' },
      { sessao: 'A', sql: 'COMMIT;' },
    ]);
    expect(is).toHaveLength(4);
    // Depois do UPDATE: o banco ainda mostra 3899, o rascunho de A tem 4099.
    expect(valor(is[1], 'Produtos', 1, 'Preco')).toBe(3899);
    const v1 = vistaTabela(is[1], 'Produtos', ['Id', 'Preco'], ['n1'])!;
    expect(v1.linhas[0]).toMatchObject({ dono: 'A' });
    expect(v1.linhas[0].celulas[1]).toMatchObject({ v: '3899.00', pendente: '4099.00' });
    // B espera.
    expect(is[2].sessoes.B.esperando?.rotulo).toBe('Produtos, Id 1');
    expect(is[2].sessoes.B.historico[0].estado).toBe('esperando');
    expect(vistaTabela(is[2], 'Produtos', ['Id'], ['n1'])!.linhas[0].espera).toBe('B');
    // COMMIT: B sai da espera e lê 4099.
    expect(is[3].sessoes.B.esperando).toBeNull();
    expect(is[3].sessoes.B.resultado?.linhas).toEqual([['Notebook DR14', '4099.00']]);
    expect(is[3].sessoes.B.historico[0]).toMatchObject({ estado: 'ok', passo: 1, terminou: 2 });
    expect(valor(is[3], 'Produtos', 1, 'Preco')).toBe(4099);
    expect(is[3].confirmadas.has('produtos|n1')).toBe(true);
  });

  it('ler outra linha (busca pela chave) não espera', () => {
    const is = sim([
      { sessao: 'A', sql: 'BEGIN TRAN; UPDATE Produtos SET Preco = 4099.00 WHERE Id = 1;' },
      { sessao: 'B', sql: 'SELECT Nome, Preco FROM Produtos WHERE Id = 2;' },
    ]);
    expect(is[2].sessoes.B.esperando).toBeNull();
    expect(is[2].sessoes.B.resultado?.linhas).toEqual([['Notebook DR15 Pro', '5499.00']]);
  });

  it('sem filtro pela chave, a leitura esbarra no cadeado (varre a tabela)', () => {
    const is = sim([
      { sessao: 'A', sql: 'BEGIN TRAN; UPDATE Produtos SET Preco = 4099.00 WHERE Id = 1;' },
      { sessao: 'B', sql: "SELECT Nome FROM Produtos WHERE Categoria = 'Monitor';" },
    ]);
    expect(is[2].sessoes.B.esperando?.chave).toBe('n1');
  });

  it('dois UPDATE na mesma linha: o segundo espera e não perde a baixa do primeiro', () => {
    const is = sim([
      { sessao: 'A', sql: 'BEGIN TRAN;\nUPDATE Produtos SET Estoque = Estoque - 2 WHERE Id = 6;' },
      { sessao: 'B', sql: 'UPDATE Produtos SET Estoque = Estoque - 1 WHERE Id = 6;' },
      { sessao: 'A', sql: 'COMMIT;' },
    ]);
    expect(is[2].sessoes.B.esperando).not.toBeNull();
    expect(valor(is[2], 'Produtos', 6, 'Estoque')).toBe(60);
    expect(valor(is[3], 'Produtos', 6, 'Estoque')).toBe(57);
  });

  it('ROLLBACK devolve os valores e solta quem esperava', () => {
    const is = sim([
      { sessao: 'A', sql: 'BEGIN TRAN; UPDATE Produtos SET Preco = 899.00;' },
      { sessao: 'A', sql: "SELECT Nome, Preco FROM Produtos WHERE Categoria = 'Notebook';" },
      { sessao: 'B', sql: 'SELECT Preco FROM Produtos WHERE Id = 2;' },
      { sessao: 'A', sql: 'ROLLBACK;' },
    ]);
    expect(is[2].sessoes.A.resultado?.linhas).toEqual([['Notebook DR14', '899.00'], ['Notebook DR15 Pro', '899.00']]);
    expect(is[3].sessoes.B.esperando?.chave).toBe('n2');
    expect(is[4].sessoes.B.resultado?.linhas).toEqual([['5499.00']]);
    expect(is[4].desfeitas.size).toBe(7); // o Monitor 24" já custava 899
    expect(is[4].sessoes.A.emTransacao).toBe(false);
  });

  it('erro no meio do script cancela só aquele comando; o COMMIT confirma o resto', () => {
    const is = sim([
      {
        sessao: 'A',
        sql: "BEGIN TRAN;\nINSERT INTO Pedidos (ClienteId, DataPedido, Status, ValorTotal) VALUES (5, '2026-03-22', 'Aberto', 2799.00);\nUPDATE Produtos SET Estoque = Estoque - 1 WHERE Id = 3;\nCOMMIT;",
      },
    ]);
    const h = is[1].sessoes.A.historico;
    expect(h.map((x) => x.estado)).toEqual(['ok', 'ok', 'cancelado', 'ok']);
    expect(h[2].mensagem).toMatch(/CK_Produtos_Estoque/);
    expect(valor(is[1], 'Pedidos', 108, 'Status')).toBe('Aberto');
    expect(valor(is[1], 'Produtos', 3, 'Estoque')).toBe(0);
  });

  it('impasse: a vítima é desfeita (1205) e a outra segue', () => {
    const is = sim([
      { sessao: 'A', sql: "BEGIN TRAN; UPDATE Pedidos SET Status = 'Faturado' WHERE Id = 106;" },
      { sessao: 'B', sql: 'BEGIN TRAN; UPDATE Produtos SET Estoque = Estoque - 1 WHERE Id = 6;' },
      { sessao: 'A', sql: 'UPDATE Produtos SET Estoque = Estoque - 1 WHERE Id = 6;' },
      { sessao: 'B', sql: "UPDATE Pedidos SET Status = 'Cancelado' WHERE Id = 106;" },
      { sessao: 'A', sql: 'COMMIT;' },
    ]);
    expect(is[3].sessoes.A.esperando?.chave).toBe('n6');
    // Instante extra: as duas esperando uma pela outra.
    expect(is[4]).toMatchObject({ passo: 3, deteccao: true });
    expect(is[4].sessoes.A.esperando).not.toBeNull();
    expect(is[4].sessoes.B.esperando).not.toBeNull();
    const i5 = is[5];
    expect(i5).toMatchObject({ passo: 3, impasse: true });
    expect(i5.sessoes.B.historico.at(-1)?.estado).toBe('vitima');
    expect(i5.sessoes.B.emTransacao).toBe(false);
    expect(i5.sessoes.A.esperando).toBeNull();
    expect(i5.desfeitas.has('produtos|n6')).toBe(true);
    expect(valor(is[6], 'Produtos', 6, 'Estoque')).toBe(59);
    expect(valor(is[6], 'Pedidos', 106, 'Status')).toBe('Faturado');
  });

  it('NOLOCK lê o rascunho da outra sessão (leitura suja), sem esperar', () => {
    const is = sim([
      { sessao: 'A', sql: 'BEGIN TRAN; UPDATE Produtos SET Estoque = Estoque - 30 WHERE Id = 6;' },
      { sessao: 'B', sql: 'SELECT Estoque FROM Produtos WITH (NOLOCK) WHERE Id = 6;' },
      { sessao: 'A', sql: 'ROLLBACK;' },
    ]);
    expect(is[2].sessoes.B.esperando).toBeNull();
    expect(is[2].sessoes.B.resultado).toMatchObject({ linhas: [['30']], suja: true });
    expect(valor(is[3], 'Produtos', 6, 'Estoque')).toBe(60);
  });

  it('com RCSI, a leitura não espera e vê o último valor confirmado', () => {
    const is = sim(
      [
        { sessao: 'A', sql: 'BEGIN TRAN; UPDATE Produtos SET Estoque = Estoque - 30 WHERE Id = 6;' },
        { sessao: 'B', sql: 'SELECT Estoque FROM Produtos WHERE Id = 6;' },
      ],
      { rcsi: true },
    );
    expect(is[2].sessoes.B.resultado?.linhas).toEqual([['60']]);
    expect(is[2].sessoes.B.resultado?.suja).toBeUndefined();
  });

  it('a opção identidade começa a numeração depois de um número já gasto', () => {
    const is = sim([{ sessao: 'A', sql: "INSERT INTO Pedidos (ClienteId, DataPedido, Status, ValorTotal) VALUES (5, '2026-03-22', 'Aberto', 2799.00);" }], { identidade: { Pedidos: 110 } });
    expect(valor(is[1], 'Pedidos', 110, 'Status')).toBe('Aberto');
    expect(valor(is[1], 'Pedidos', 108, 'Status')).toBeUndefined();
  });

  it('IDENTITY não volta depois do ROLLBACK', () => {
    const ins = "INSERT INTO Pedidos (ClienteId, DataPedido, Status, ValorTotal) VALUES (3, '2026-03-20', 'Aberto', 1798.00);";
    const is = sim([
      { sessao: 'A', sql: `BEGIN TRAN; ${ins}` },
      { sessao: 'A', sql: 'ROLLBACK;' },
      { sessao: 'A', sql: ins },
    ]);
    const nova = vistaTabela(is[1], 'Pedidos', ['Id'])!.linhas.find((l) => l.rascunho === 'nova');
    expect(nova?.celulas[0].v).toBe('108');
    expect(valor(is[3], 'Pedidos', 109, 'Status')).toBe('Aberto');
    expect(valor(is[3], 'Pedidos', 108, 'Status')).toBeUndefined();
  });

  it('comando para sessão que está esperando não é enviado', () => {
    const is = sim([
      { sessao: 'A', sql: 'BEGIN TRAN; UPDATE Produtos SET Preco = 4099.00 WHERE Id = 1;' },
      { sessao: 'B', sql: 'SELECT Preco FROM Produtos WHERE Id = 1;' },
      { sessao: 'B', sql: 'SELECT 1;' },
    ]);
    expect(is[3].sessoes.B.historico.at(-1)?.estado).toBe('ignorado');
  });

  it('rótulo curto do comando', () => {
    expect(rotuloComando('BEGIN TRAN; UPDATE Produtos SET Preco = 1;')).toBe('BEGIN TRAN +1');
    expect(rotuloComando('  commit;')).toBe('COMMIT');
  });
});
