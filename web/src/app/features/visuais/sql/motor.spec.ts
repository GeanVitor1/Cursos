import { describe, expect, it } from 'vitest';
import { bancoExemplo, formatar } from './banco';
import { Motor, type ResultadoConsulta, type ResultadoEfeito } from './motor';

const consultar = (sql: string, nivel = 1) => {
  const r = new Motor(bancoExemplo(nivel)).executar(sql);
  if (r.erro) throw new Error(r.erro);
  const c = r.resultados.at(-1) as ResultadoConsulta;
  return c.linhas.map((l) => l.map((v, i) => formatar(v, c.colunas[i].tipo, c.colunas[i].casas)));
};

describe('Motor de SQL', () => {
  it('SELECT com WHERE, ORDER BY e TOP', () => {
    expect(consultar('SELECT TOP 2 Nome, Preco FROM Produtos WHERE Preco > 3000 ORDER BY Preco DESC')).toEqual([
      ['Servidor R1', '18900.00'],
      ['Notebook DR15 Pro', '5499.00'],
    ]);
  });

  it('NULL: = NULL não acha nada, IS NULL acha', () => {
    expect(consultar('SELECT Nome FROM Clientes WHERE Email = NULL')).toEqual([]);
    expect(consultar('SELECT Nome FROM Clientes WHERE Email IS NULL')).toEqual([['Diego Rocha']]);
  });

  it('LEFT JOIN mantém quem não tem pedido', () => {
    const r = consultar('SELECT c.Nome, p.Id FROM Clientes c LEFT JOIN Pedidos p ON p.ClienteId = c.Id WHERE p.Id IS NULL ORDER BY c.Nome');
    expect(r).toEqual([['Carla Dias', 'NULL'], ['Diego Rocha', 'NULL']]);
  });

  it('GROUP BY com HAVING', () => {
    expect(consultar('SELECT ClienteId, COUNT(*) AS Qtd FROM Pedidos GROUP BY ClienteId HAVING COUNT(*) > 1')).toEqual([['1', '2']]);
  });

  it('coluna fora do GROUP BY é erro', () => {
    const r = new Motor(bancoExemplo()).executar('SELECT Categoria, Nome, COUNT(*) FROM Produtos GROUP BY Categoria');
    expect(r.erro).toContain("'Nome'");
  });

  it('divisão inteira e AVG de inteiros', () => {
    expect(consultar('SELECT 7 / 2, 7 / 2.0')).toEqual([['3', '3.500000']]);
    expect(consultar('SELECT AVG(Estoque) FROM Produtos')).toEqual([['44']]);
  });

  it('funções de janela', () => {
    expect(consultar('SELECT Id, ROW_NUMBER() OVER (ORDER BY ValorTotal DESC) AS Pos FROM Pedidos ORDER BY Pos').slice(0, 2)).toEqual([
      ['102', '1'],
      ['104', '2'],
    ]);
  });

  it('CTE, subconsulta e EXISTS', () => {
    expect(consultar('WITH Caros AS (SELECT * FROM Produtos WHERE Preco > 5000) SELECT COUNT(*) FROM Caros')).toEqual([['2']]);
    expect(consultar('SELECT Nome FROM Clientes c WHERE NOT EXISTS (SELECT 1 FROM Pedidos p WHERE p.ClienteId = c.Id) ORDER BY Nome')).toEqual([
      ['Carla Dias'],
      ['Diego Rocha'],
    ]);
  });

  it('datas: GETDATE, DATEDIFF, EOMONTH', () => {
    expect(consultar("SELECT DATEDIFF(DAY, '2026-02-01', '2026-02-05'), EOMONTH('2026-02-10'), CAST(GETDATE() AS DATE)")).toEqual([['4', '2026-02-28', '2026-03-15']]);
  });

  it('UPDATE sem WHERE altera tudo; transação desfaz', () => {
    const m = new Motor(bancoExemplo());
    const r = m.executar('BEGIN TRAN; UPDATE Produtos SET Preco = 1; ROLLBACK;');
    expect(r.erro).toBeUndefined();
    const ef = r.resultados[1] as ResultadoEfeito;
    expect(ef.alteradas.length).toBe(8);
    expect(m.tabela('Produtos')!.linhas[0][4]).toBe(3899);
  });

  it('chave estrangeira impede órfão', () => {
    const m = new Motor(bancoExemplo());
    expect(m.executar('DELETE FROM Clientes WHERE Id = 1').erro).toContain('FOREIGN KEY');
    expect(m.executar("INSERT INTO Pedidos (ClienteId, DataPedido, Status, ValorTotal) VALUES (99, '2026-03-20', 'Aberto', 10)").erro).toContain('FOREIGN KEY');
  });

  it('rastro registra cada etapa', () => {
    const r = new Motor(bancoExemplo()).executar('SELECT Nome FROM Produtos WHERE Estoque = 0 ORDER BY Nome');
    const c = r.resultados[0] as ResultadoConsulta;
    expect(c.rastro?.where?.passou.filter((x) => x === true).length).toBe(2);
    expect(c.rastro?.ordem).toBeDefined();
  });

  it('erros em português no estilo do SQL Server', () => {
    const m = new Motor(bancoExemplo());
    expect(m.executar('SELECT Precos FROM Produtos').erro).toBe("Nome de coluna inválido 'Precos'.");
    expect(m.executar('SELECT Nome FROM Produto').erro).toContain("Nome de objeto inválido 'Produto'");
    expect(m.executar('SELECT Id FROM Clientes c JOIN Pedidos p ON p.ClienteId = c.Id').erro).toContain('ambíguo');
  });

  it('escala decimal como no SQL Server', () => {
    expect(consultar('SELECT Preco * 1.05, Preco / 12, ROUND(Preco / 12, 2) FROM Produtos WHERE Id = 1')).toEqual([['4093.9500', '324.9166666666667', '324.9200000000000']]);
    expect(consultar('SELECT AVG(Preco) FROM Produtos WHERE Id IN (1, 2)')).toEqual([['4699.000000']]);
  });

  it('erro de CHECK cancela só o comando; o script segue até o COMMIT', () => {
    const m = new Motor(bancoExemplo());
    const r = m.executar("BEGIN TRAN; UPDATE Produtos SET Estoque = Estoque - 1 WHERE Id = 3; UPDATE Produtos SET Estoque = 1 WHERE Id = 2; COMMIT;");
    expect(r.erro).toContain('CK_Produtos_Estoque');
    expect(r.transacaoAberta).toBe(false);
    expect(m.tabela('Produtos')!.linhas[1][5]).toBe(1);
    expect(m.tabela('Produtos')!.linhas[2][5]).toBe(0);
  });

  it('IDENTITY gasto não volta (INSERT que falhou e ROLLBACK)', () => {
    const m = new Motor(bancoExemplo());
    m.executar("INSERT INTO Pedidos (ClienteId, DataPedido, Status, ValorTotal) VALUES (99, '2026-03-20', 'Aberto', 1)");
    m.executar("BEGIN TRAN; INSERT INTO Pedidos (ClienteId, DataPedido, Status, ValorTotal) VALUES (1, '2026-03-20', 'Aberto', 1); ROLLBACK;");
    m.executar("INSERT INTO Pedidos (ClienteId, DataPedido, Status, ValorTotal) VALUES (1, '2026-03-20', 'Aberto', 1)");
    const ids = m.tabela('Pedidos')!.linhas.map((l) => l[0]);
    expect(ids.at(-1)).toBe(110);
  });

  it('functions do usuário e @@ROWCOUNT', () => {
    const m = new Motor(bancoExemplo());
    m.executar('CREATE OR ALTER FUNCTION dbo.fn_Desc (@Preco DECIMAL(10,2), @Pct DECIMAL(5,2)) RETURNS DECIMAL(10,2) AS BEGIN RETURN @Preco * (1 - @Pct / 100); END;');
    m.executar('CREATE FUNCTION dbo.fn_PedidosDe (@Cliente INT) RETURNS TABLE AS RETURN (SELECT Id FROM Pedidos WHERE ClienteId = @Cliente);');
    const r1 = m.executar('SELECT dbo.fn_Desc(Preco, 10) FROM Produtos WHERE Id = 1').resultados[0] as ResultadoConsulta;
    expect(formatar(r1.linhas[0][0], r1.colunas[0].tipo, r1.colunas[0].casas)).toBe('3509.10');
    const r2 = m.executar('SELECT Id FROM dbo.fn_PedidosDe(1)').resultados[0] as ResultadoConsulta;
    expect(r2.linhas.length).toBe(2);
    const r3 = m.executar("UPDATE Clientes SET Ativo = 1 WHERE UF = 'BA'; SELECT @@ROWCOUNT AS N;").resultados[1] as ResultadoConsulta;
    expect(r3.linhas).toEqual([[3]]);
  });

  it('recusa o que o SQL Server recusa: cláusula fora de ordem, OFFSET sem ORDER BY, COALESCE com tipos que não convertem', () => {
    const m = new Motor(bancoExemplo(4));
    expect(m.executar('SELECT Nome FROM Clientes ORDER BY Nome WHERE UF = \'BA\'').erro).toMatch(/WHERE fora do lugar/);
    expect(m.executar('SELECT Nome FROM Clientes OFFSET 2 ROWS').erro).toMatch(/OFFSET/);
    expect(m.executar("SELECT COALESCE(PagoEm, 'não pago') FROM Pagamentos").erro).toMatch(/converter/);
    expect(m.executar("SELECT COALESCE(Email, '(sem e-mail)') AS E FROM Clientes WHERE Email IS NULL").erro).toBeUndefined();
    expect(m.executar("SELECT ISNULL(Estoque, '0') FROM Produtos").erro).toBeUndefined();
  });

  it('ORDER BY em CTE, tabela derivada, subconsulta e view só com TOP ou OFFSET', () => {
    const m = new Motor(bancoExemplo(5));
    const erro = /ORDER BY não é válida em views, funções inline, tabelas derivadas, subconsultas e CTEs, a menos que TOP ou OFFSET/;
    expect(m.executar('WITH T AS (SELECT Id FROM Pedidos ORDER BY Id) SELECT * FROM T').erro).toMatch(erro);
    expect(m.executar('SELECT * FROM (SELECT Id FROM Pedidos ORDER BY Id) AS T').erro).toMatch(erro);
    expect(m.executar('SELECT Nome FROM Clientes WHERE Id IN (SELECT ClienteId FROM Pedidos ORDER BY ClienteId)').erro).toMatch(erro);
    expect(m.executar('CREATE VIEW vw_P AS SELECT Id FROM Pedidos ORDER BY Id').erro).toMatch(erro);
    expect(m.executar('WITH T AS (SELECT TOP 2 Id FROM Pedidos ORDER BY ValorTotal DESC) SELECT * FROM T').erro).toBeUndefined();
    expect(m.executar('SELECT * FROM (SELECT Id FROM Pedidos ORDER BY Id OFFSET 1 ROWS) AS T').erro).toBeUndefined();
    expect(m.executar('SELECT Id FROM Pedidos ORDER BY Id').erro).toBeUndefined();
  });

  it('WITH de CTE exige ; no fim do comando anterior', () => {
    const m = new Motor(bancoExemplo(5));
    expect(m.executar('SELECT 1 AS A\nWITH T AS (SELECT Id FROM Pedidos) SELECT COUNT(*) AS N FROM T').erro).toMatch(/comando anterior precisa terminar com ponto e vírgula/);
    expect(m.executar('SELECT 1 AS A;\nWITH T AS (SELECT Id FROM Pedidos) SELECT COUNT(*) AS N FROM T').erro).toBeUndefined();
    expect(m.executar(';WITH T AS (SELECT Id FROM Pedidos) SELECT COUNT(*) AS N FROM T').erro).toBeUndefined();
  });

  it('coluna sem nome em CTE e tabela derivada', () => {
    const m = new Motor(bancoExemplo(5));
    expect(m.executar('WITH T AS (SELECT ClienteId, SUM(ValorTotal) FROM Pedidos GROUP BY ClienteId) SELECT * FROM T').erro).toBe("Nenhum nome de coluna foi especificado para a coluna 2 de 'T'.");
    expect(m.executar('SELECT * FROM (SELECT ClienteId, SUM(ValorTotal) FROM Pedidos GROUP BY ClienteId) AS X').erro).toBe("Nenhum nome de coluna foi especificado para a coluna 2 de 'X'.");
    expect(m.executar('WITH T (Cliente, Total) AS (SELECT ClienteId, SUM(ValorTotal) FROM Pedidos GROUP BY ClienteId) SELECT * FROM T').erro).toBeUndefined();
    expect(m.executar('WITH T (Cliente) AS (SELECT ClienteId, SUM(ValorTotal) FROM Pedidos GROUP BY ClienteId) SELECT * FROM T').erro).toMatch(/mais colunas/);
  });

  it('CASE e IIF: tipo de maior precedência entre os ramos; texto que não converte dá erro quando é escolhido', () => {
    const m = new Motor(bancoExemplo(5));
    expect(m.executar("SELECT Nome, CASE WHEN Estoque = 0 THEN 'esgotado' ELSE Estoque END AS E FROM Produtos").erro).toMatch(/converter o valor 'esgotado'/);
    // Sem produto esgotado escolhido, o ramo texto nunca é avaliado: roda.
    expect(m.executar("SELECT Nome, CASE WHEN Estoque = 0 THEN 'esgotado' ELSE Estoque END AS E FROM Produtos WHERE Estoque > 0").erro).toBeUndefined();
    expect(consultar("SELECT CASE WHEN 1 = 1 THEN '12' ELSE 100.5 END", 5)).toEqual([['12.0']]);
    expect(new Motor(bancoExemplo(5)).executar("SELECT IIF(Estoque = 0, 'esgotado', Estoque) FROM Produtos").erro).toMatch(/converter/);
  });

  it('ORDER BY na primeira consulta de um UNION é erro de sintaxe', () => {
    const m = new Motor(bancoExemplo(5));
    expect(m.executar('SELECT Nome FROM Clientes ORDER BY Nome UNION SELECT Nome FROM Produtos').erro).toMatch(/perto de "UNION".*ORDER BY vai uma vez só, no fim/);
    expect(m.executar('SELECT Nome FROM Clientes UNION SELECT Nome FROM Produtos ORDER BY Nome').erro).toBeUndefined();
  });

  it('UNION com tipos diferentes: tipo pela precedência, texto que não converte é erro', () => {
    const m = new Motor(bancoExemplo(5));
    expect(m.executar('SELECT Nome FROM Produtos UNION ALL SELECT Preco FROM Produtos').erro).toMatch(/converter o valor 'Notebook DR14'/);
    expect(consultar("SELECT '10' AS V UNION ALL SELECT 20.5 ORDER BY V", 5)).toEqual([['10.0'], ['20.5']]);
  });

  it('DATE + número é conflito de tipo; DATETIME + número soma dias', () => {
    const m = new Motor(bancoExemplo(5));
    expect(m.executar('SELECT DataPedido + 30 FROM Pedidos').erro).toMatch(/^Conflito de tipo de operando: date é incompatível com int/);
    expect(m.executar('SELECT Id FROM Pedidos WHERE DataPedido - 1 > \'2026-01-01\'').erro).toMatch(/date é incompatível com int/);
    expect(consultar('SELECT DATEADD(DAY, 30, DataPedido) FROM Pedidos WHERE Id = 101', 5)).toEqual([['2026-02-09']]);
    expect(consultar('SELECT CAST(GETDATE() + 1 AS DATE)', 5)).toEqual([['2026-03-16']]);
  });

  it('GROUP BY não enxerga apelido do SELECT', () => {
    const m = new Motor(bancoExemplo(5));
    expect(m.executar('SELECT MONTH(DataPedido) AS Mes, COUNT(*) AS N FROM Pedidos GROUP BY Mes').erro).toBe("Nome de coluna inválido 'Mes'.");
  });

  it('VALUES como fonte: tipos inferidos dos literais', () => {
    const r = new Motor(bancoExemplo(5)).executar("SELECT Valor, TRY_CAST(Valor AS INT) AS Q FROM (VALUES ('12'), ('abc')) AS P(Valor)");
    expect(r.erro).toBeUndefined();
    const c = r.resultados[0] as ResultadoConsulta;
    expect(c.linhas).toEqual([['12', 12], ['abc', null]]);
    expect(c.rastro?.fontes[0].nome).toBe('P');
    expect(consultar('SELECT SUM(N) AS T FROM (VALUES (1, 2.5), (2, 1.25)) AS X(N, D)', 5)).toEqual([['3']]);
    const m = new Motor(bancoExemplo(5));
    expect(m.executar("SELECT * FROM (VALUES (12), ('abc')) AS P(Valor)").erro).toMatch(/converter o valor 'abc'/);
    expect(m.executar("SELECT * FROM (VALUES ('12')) AS P").erro).toBe("Nenhum nome de coluna foi especificado para a coluna 1 de 'P'.");
  });

  it('@@TRANCOUNT conta os BEGINs; o COMMIT interno não confirma, o ROLLBACK desfaz tudo', () => {
    const m = new Motor(bancoExemplo());
    const r = m.executar('BEGIN TRAN; BEGIN TRAN; SELECT @@TRANCOUNT AS N; COMMIT; SELECT @@TRANCOUNT AS N; ROLLBACK; SELECT @@TRANCOUNT AS N;');
    const ns = r.resultados.filter((x) => x.k === 'consulta').map((x) => (x as ResultadoConsulta).linhas[0][0]);
    expect(ns).toEqual([2, 1, 0]);
    expect(r.transacaoAberta).toBe(false);
  });
});
