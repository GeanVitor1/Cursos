import type { Exemplo } from '../exemplos';

/** Exemplos das cenas de sql para a galeria (/dev/visuais). */
export const EXEMPLOS_SQL: readonly Exemplo[] = [
  {
    titulo: 'sql-consulta: WHERE, ORDER BY e TOP',
    visual: {
      componente: 'sql-consulta',
      titulo: 'Os 3 produtos mais caros acima de R$ 1.000',
      consulta: 'SELECT TOP 3 Nome, Preco\nFROM Produtos\nWHERE Preco > 1000\nORDER BY Preco DESC;',
      editavel: true,
    },
  },
  {
    titulo: 'sql-consulta: = NULL × IS NULL',
    visual: {
      componente: 'sql-consulta',
      titulo: 'Quem não tem e-mail?',
      consulta: 'SELECT Nome, Email\nFROM Clientes\nWHERE Email = NULL;',
      rotulo: '= NULL',
      nota: 'Nenhuma linha: comparar com NULL dá desconhecido, e o WHERE só deixa passar o verdadeiro.',
      variacoes: [{ rotulo: 'IS NULL', consulta: 'SELECT Nome, Email\nFROM Clientes\nWHERE Email IS NULL;', nota: 'IS NULL é o teste certo: acha o Diego.' }],
    },
  },
  {
    titulo: 'sql-consulta: LEFT JOIN',
    visual: {
      componente: 'sql-consulta',
      titulo: 'Clientes que nunca compraram',
      nivel: 3,
      consulta: 'SELECT c.Nome, p.Id AS Pedido\nFROM Clientes c\nLEFT JOIN Pedidos p ON p.ClienteId = c.Id\nWHERE p.Id IS NULL;',
      variacoes: [{ rotulo: 'INNER JOIN', consulta: 'SELECT c.Nome, p.Id AS Pedido\nFROM Clientes c\nINNER JOIN Pedidos p ON p.ClienteId = c.Id;' }],
      rotulo: 'LEFT JOIN',
    },
  },
  {
    titulo: 'sql-consulta: GROUP BY e HAVING',
    visual: {
      componente: 'sql-consulta',
      nivel: 4,
      consulta: 'SELECT Categoria, COUNT(*) AS Qtd, SUM(Estoque) AS Estoque\nFROM Produtos\nGROUP BY Categoria\nHAVING COUNT(*) > 1;',
    },
  },
  {
    titulo: 'sql-consulta: UPDATE com e sem WHERE',
    visual: {
      componente: 'sql-consulta',
      titulo: 'Reajuste de 5% nos notebooks',
      nivel: 2,
      consulta: "UPDATE Produtos\nSET Preco = Preco * 1.05\nWHERE Categoria = 'Notebook';",
      rotulo: 'Com WHERE',
      variacoes: [{ rotulo: 'Sem WHERE', consulta: 'UPDATE Produtos\nSET Preco = Preco * 1.05;', nota: 'Sem WHERE, todos os produtos foram reajustados. Por isso: BEGIN TRAN antes de alterar à mão.' }],
    },
  },
  {
    titulo: 'sql-consulta: erro de restrição no meio do script',
    visual: {
      componente: 'sql-consulta',
      nivel: 6,
      consulta:
        "BEGIN TRAN;\nINSERT INTO Pedidos (ClienteId, DataPedido, Status, ValorTotal)\nVALUES (5, '2026-03-22', 'Aberto', 2799.00);\nUPDATE Produtos SET Estoque = Estoque - 1 WHERE Id = 3;\nCOMMIT;",
    },
  },
  {
    titulo: 'sql-transacao: bloqueio até o COMMIT',
    visual: {
      componente: 'sql-transacao',
      titulo: 'A tela de estoque congelou',
      nivel: 6,
      tabela: 'Produtos',
      colunas: ['Id', 'Nome', 'Preco'],
      linhas: [1, 2, 6],
      passos: [
        { sessao: 'A', hora: '12:00', sql: 'BEGIN TRAN;' },
        { sessao: 'A', hora: '12:00', sql: 'UPDATE Produtos SET Preco = 4099.00 WHERE Id = 1;', nota: 'O Tiago altera o preço do Notebook DR14 e sai para almoçar, sem COMMIT. A linha fica trancada.' },
        { sessao: 'B', hora: '12:01', sql: 'SELECT Nome, Preco FROM Produtos WHERE Id = 2;', nota: 'A Sofia consulta outro produto: a linha 2 está livre, a resposta vem na hora.' },
        { sessao: 'B', hora: '12:02', sql: 'SELECT Nome, Preco FROM Produtos WHERE Id = 1;', nota: 'Agora a Sofia consulta o Notebook DR14. A linha está trancada pelo Tiago: a tela dela congela, sem erro.' },
        { sessao: 'A', hora: '13:10', sql: 'COMMIT;', nota: 'O Tiago volta e confirma. O cadeado é solto e a Sofia recebe 4099.00, o valor já confirmado, depois de 68 minutos.' },
      ],
    },
  },
  {
    titulo: 'sql-transacao: ROLLBACK devolve os valores',
    visual: {
      componente: 'sql-transacao',
      titulo: 'O UPDATE sem WHERE',
      nivel: 6,
      tabela: 'Produtos',
      colunas: ['Id', 'Nome', 'Preco'],
      sessoes: [{ nome: 'Tiago', papel: 'corrigindo um preço', id: 52 }, { nome: 'Sofia', papel: 'no relatório de vendas', id: 58 }],
      passos: [
        { sessao: 'A', sql: 'BEGIN TRAN;' },
        { sessao: 'A', sql: 'UPDATE Produtos SET Preco = 899.00;', nota: 'O Tiago esqueceu o WHERE: as 8 linhas mudaram, mas só no rascunho dele. Todas ficam trancadas.' },
        { sessao: 'B', sql: "SELECT Nome, Preco FROM Produtos WHERE Categoria = 'Notebook';", nota: 'O relatório da Sofia lê a tabela e esbarra nos cadeados: espera.' },
        { sessao: 'A', sql: 'ROLLBACK;', nota: 'O Tiago viu "(8 linhas afetadas)" e desfez. Os preços voltam, os cadeados saem e o relatório recebe os valores certos.' },
      ],
    },
  },
  {
    titulo: 'sql-transacao: erro no meio do script',
    visual: {
      componente: 'sql-transacao',
      titulo: 'A armadilha do erro no meio',
      nivel: 6,
      tabela: ['Pedidos', 'Produtos'],
      colunas: { Pedidos: ['Id', 'ClienteId', 'Status', 'ValorTotal'], Produtos: ['Id', 'Nome', 'Estoque'] },
      linhas: { Pedidos: [106, 107, 108], Produtos: [3, 6] },
      sessoes: [{ nome: 'Júlia', papel: 'no sistema de vendas', id: 61 }, { nome: 'Sofia', papel: 'na tela de pedidos', id: 58 }],
      passos: [
        { sessao: 'A', sql: 'BEGIN TRAN;' },
        { sessao: 'A', sql: "INSERT INTO Pedidos (ClienteId, DataPedido, Status, ValorTotal)\nVALUES (5, '2026-03-22', 'Aberto', 2799.00);" },
        { sessao: 'A', sql: 'UPDATE Produtos SET Estoque = Estoque - 1 WHERE Id = 3;', nota: 'O Desktop Mini tem estoque 0: o CHECK barra o UPDATE. Só esse comando é cancelado; a transação continua aberta.' },
        { sessao: 'A', sql: 'COMMIT;', nota: 'O COMMIT confirma o que sobrou: o pedido 108 fica valendo, sem a baixa no estoque. A transação só é tudo ou nada se você mandar desfazer.' },
        { sessao: 'B', sql: 'SELECT Id, Status FROM Pedidos WHERE Id = 108;' },
      ],
    },
  },
  {
    titulo: 'sql-transacao: impasse (deadlock)',
    visual: {
      componente: 'sql-transacao',
      titulo: 'Faturamento × baixa de estoque',
      nivel: 6,
      tabela: ['Pedidos', 'Produtos'],
      colunas: { Pedidos: ['Id', 'Status'], Produtos: ['Id', 'Nome', 'Estoque'] },
      linhas: { Pedidos: [106], Produtos: [6] },
      sessoes: ['Faturamento, procedure', 'Estoque, procedure'],
      passos: [
        { sessao: 'A', sql: "BEGIN TRAN;\nUPDATE Pedidos SET Status = 'Faturado' WHERE Id = 106;" },
        { sessao: 'B', sql: 'BEGIN TRAN;\nUPDATE Produtos SET Estoque = Estoque - 1 WHERE Id = 6;' },
        { sessao: 'A', sql: 'UPDATE Produtos SET Estoque = Estoque - 1 WHERE Id = 6;' },
        { sessao: 'B', sql: "UPDATE Pedidos SET Status = 'Enviado' WHERE Id = 106;" },
        { sessao: 'A', sql: 'COMMIT;' },
      ],
    },
  },
  {
    titulo: 'sql-transacao: NOLOCK e a leitura suja',
    visual: {
      componente: 'sql-transacao',
      titulo: 'O relatório com NOLOCK',
      nivel: 6,
      tabela: 'Produtos',
      colunas: ['Id', 'Nome', 'Estoque'],
      linhas: [6],
      passos: [
        { sessao: 'A', sql: 'BEGIN TRAN;\nUPDATE Produtos SET Estoque = Estoque - 30 WHERE Id = 6;' },
        { sessao: 'B', sql: 'SELECT Estoque FROM Produtos WITH (NOLOCK) WHERE Id = 6;' },
        { sessao: 'A', sql: 'ROLLBACK;', nota: 'O cliente desistiu e a venda foi desfeita. O relatório já tinha mostrado 30: um estoque que nunca existiu.' },
      ],
    },
  },
  // ---- sql-servidor, sql-tabela, sql-relacoes, sql-indice, sql-plano ----
  { titulo: 'sql-servidor: do servidor à linha', visual: { componente: 'sql-servidor' } },
  { titulo: 'sql-servidor: aberto na tabela Pedidos', visual: { componente: 'sql-servidor', tabela: 'Pedidos', destaque: 104 } },
  { titulo: 'sql-tabela: anatomia de Produtos', visual: { componente: 'sql-tabela', tabela: 'Produtos', foco: 'valor' } },
  { titulo: 'sql-tabela: chaves de Pedidos', visual: { componente: 'sql-tabela', tabela: 'Pedidos', modo: 'chaves' } },
  { titulo: 'sql-tabela: o banco recusa (Clientes)', visual: { componente: 'sql-tabela', tabela: 'Clientes', modo: 'regras' } },
  { titulo: 'sql-tabela: NULL nas ordens de serviço', visual: { componente: 'sql-tabela', tabela: 'OrdensServico', modos: ['anatomia'], foco: 'nulo', colunas: ['Numero', 'AbertaEm', 'FechadaEm', 'AssistenciaId', 'Status'] } },
  {
    titulo: 'sql-relacoes: seguir o pedido 104',
    visual: { componente: 'sql-relacoes', tabelas: ['Clientes', 'Pedidos', 'ItensPedido', 'Produtos'], seguir: { tabela: 'Pedidos', id: 104 } },
  },
  { titulo: 'sql-relacoes: pedidos e pagamentos', visual: { componente: 'sql-relacoes', tabelas: ['Clientes', 'Pedidos', 'Pagamentos'] } },
  { titulo: 'sql-relacoes: autojunção (gestor)', visual: { componente: 'sql-relacoes', tabelas: ['Funcionarios'], seguir: { tabela: 'Funcionarios', id: 2 }, impedir: false } },
  { titulo: 'sql-indice: função na coluna × intervalo', visual: { componente: 'sql-indice', indice: 'DataPedido' } },
  {
    titulo: 'sql-indice: ClienteId sem e com índice',
    visual: {
      componente: 'sql-indice',
      colunas: 'Id, DataPedido, ValorTotal',
      filtros: [
        { rotulo: 'Sem índice', where: 'ClienteId = 5', indice: 'nenhum' },
        { rotulo: 'Com IX_Pedidos_ClienteId', where: 'ClienteId = 5', indice: 'ClienteId' },
      ],
    },
  },
  {
    titulo: 'sql-plano: Key Lookup × INCLUDE',
    visual: {
      componente: 'sql-plano',
      planos: [
        {
          titulo: 'Índice (ClienteId)',
          consulta: 'SELECT DataPedido, ValorTotal\nFROM Pedidos\nWHERE ClienteId = 2;',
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
                  { op: 'Key Lookup', objeto: 'PK_Pedidos', custo: 95, linhas: 20000, colunas: ['DataPedido', 'ValorTotal'] },
                ],
              },
            ],
          },
        },
        {
          titulo: 'Com INCLUDE',
          consulta: 'SELECT DataPedido, ValorTotal\nFROM Pedidos\nWHERE ClienteId = 2;',
          leituras: 85,
          operadores: { op: 'SELECT', filhos: [{ op: 'Index Seek', objeto: 'IX_Pedidos_ClienteId', custo: 100, linhas: 20000 }] },
        },
      ],
    },
  },
  {
    titulo: 'sql-plano: estatística velha (estimado × real)',
    visual: {
      componente: 'sql-plano',
      planos: [
        {
          titulo: 'Depois da carga de madrugada',
          operadores: {
            op: 'SELECT',
            filhos: [
              {
                op: 'Nested Loops',
                custo: 4,
                linhas: 312400,
                estimadas: 12,
                filhos: [
                  { op: 'Index Seek', objeto: 'IX_Pedidos_ClienteId', custo: 6, linhas: 312400, estimadas: 12 },
                  { op: 'Key Lookup', objeto: 'PK_Pedidos', custo: 90, linhas: 312400, estimadas: 12, colunas: ['DataPedido', 'ValorTotal'] },
                ],
              },
            ],
          },
        },
        {
          titulo: 'Depois do UPDATE STATISTICS',
          operadores: {
            op: 'SELECT',
            filhos: [
              {
                op: 'Hash Match',
                custo: 38,
                linhas: 312400,
                estimadas: 309000,
                filhos: [
                  { op: 'Clustered Index Scan', objeto: 'PK_Clientes', custo: 1, linhas: 8, estimadas: 8 },
                  { op: 'Clustered Index Scan', objeto: 'PK_Pedidos', custo: 61, linhas: 312400, estimadas: 309000 },
                ],
              },
            ],
          },
        },
      ],
    },
  },
  { titulo: 'sql-injecao: a busca da Júlia (concatenada)', visual: { componente: 'sql-injecao', entrada: "' OR 1=1 --" } },
  { titulo: 'sql-injecao: concatenado × parâmetro', visual: { componente: 'sql-injecao', modo: 'comparar', entrada: "' OR 1=1 --" } },
  {
    titulo: 'sql-injecao: acompanhamento de OS',
    visual: {
      componente: 'sql-injecao',
      titulo: 'O número da OS vira comando?',
      tela: 'Acompanhamento de OS',
      campo: 'Número da OS',
      consulta: "SELECT Numero, Defeito, Status FROM OrdensServico WHERE ClienteId = 1 AND Numero = '{valor}'",
      variavel: 'numero',
      parametro: '@Numero',
      entrada: 'OS-0001',
      sugestoes: [
        { rotulo: 'OS da cliente', valor: 'OS-0001' },
        { rotulo: "' OR 1=1 --", valor: "' OR 1=1 --" },
      ],
    },
  },
  { titulo: 'planilha-conflito: a planilha que não deu conta', visual: { componente: 'planilha-conflito' } },
  { titulo: 'planilha-conflito: no banco, com a regra', visual: { componente: 'planilha-conflito', modo: 'banco', cenario: 'negativo' } },
];
