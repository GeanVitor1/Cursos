import type { Exemplo } from '../exemplos';

/** Exemplos das cenas de geral para a galeria (/dev/visuais). */
export const EXEMPLOS_GERAL: readonly Exemplo[] = [
  {
    titulo: 'fluxo: integração entre sistemas (com alternativa)',
    visual: {
      componente: 'fluxo',
      titulo: 'Do pedido no portal à nota fiscal',
      rotulo: 'Tudo no ar',
      nos: [
        { id: 'cliente', tipo: 'pessoa', rotulo: 'Cliente', x: 10, y: 50 },
        { id: 'portal', tipo: 'site', rotulo: 'Portal de pedidos', x: 35, y: 20 },
        { id: 'erp', tipo: 'servidor', rotulo: 'ERP', detalhe: 'estoque e faturamento', x: 65, y: 50 },
        { id: 'banco', tipo: 'banco-dados', rotulo: 'Banco do ERP', x: 65, y: 88 },
        { id: 'sefaz', tipo: 'nuvem', rotulo: 'SEFAZ', detalhe: 'autoriza a NF-e', x: 90, y: 20 },
      ],
      ligacoes: [{ de: 'erp', para: 'banco', tracejada: true }],
      passos: [
        { texto: 'O cliente faz o pedido no portal.', destaque: 'portal', mensagens: [{ de: 'cliente', para: 'portal', rotulo: 'pedido 8812', icone: 'arquivo' }] },
        { texto: 'O portal envia o pedido ao ERP, que reserva o estoque.', destaque: 'erp', estados: { erp: 'ativo' }, mensagens: [{ de: 'portal', para: 'erp', rotulo: 'pedido', icone: 'dados' }, { de: 'erp', para: 'banco', rotulo: 'reserva', icone: 'dados' }] },
        { texto: 'O ERP pede a autorização da nota fiscal.', destaque: 'sefaz', mensagens: [{ de: 'erp', para: 'sefaz', rotulo: 'NF-e', icone: 'arquivo' }, { de: 'sefaz', para: 'erp', rotulo: 'autorizada', icone: 'ok', tom: 'ok' }], estados: { sefaz: 'protegido' } },
      ],
      alternativas: [
        {
          rotulo: 'SEFAZ fora do ar',
          passos: [
            { texto: 'O cliente faz o pedido no portal.', destaque: 'portal', mensagens: [{ de: 'cliente', para: 'portal', rotulo: 'pedido 8812', icone: 'arquivo' }] },
            { texto: 'O ERP pede a autorização, mas a SEFAZ não responde.', destaque: 'sefaz', estados: { sefaz: 'desligado' }, cortes: ['erp>sefaz'], mensagens: [{ de: 'erp', para: 'sefaz', rotulo: 'NF-e', icone: 'arquivo', tom: 'aviso' }] },
            { texto: 'O pedido fica em contingência até a SEFAZ voltar.', destaque: 'erp', estados: { erp: 'alerta' }, detalhes: { erp: 'em contingência' } },
          ],
        },
      ],
    },
  },
  {
    titulo: 'execucao: TRY...CATCH desfaz a venda',
    visual: {
      componente: 'execucao',
      titulo: 'A venda do Desktop Mini',
      linguagem: 'sql',
      codigo:
        "SET XACT_ABORT ON;\nBEGIN TRY\n    BEGIN TRAN;\n    INSERT INTO Pedidos (ClienteId, DataPedido, Status, ValorTotal)\n    VALUES (5, '2026-03-22', 'Aberto', 2799.00);\n    UPDATE Produtos SET Estoque = Estoque - 1 WHERE Id = 3;\n    COMMIT;\nEND TRY\nBEGIN CATCH\n    IF @@TRANCOUNT > 0 ROLLBACK;\n    PRINT 'Venda cancelada: ' + ERROR_MESSAGE();\nEND CATCH;",
      passos: [
        { linha: 1, vars: { '@@TRANCOUNT': 0 }, nota: 'XACT_ABORT ligado: qualquer erro condena a transação inteira.' },
        { linha: 3, vars: { '@@TRANCOUNT': 1 }, nota: 'BEGIN TRAN abre a transação: @@TRANCOUNT passa a 1.' },
        { linha: [4, 5], saida: '(1 linha afetada)', nota: 'O pedido 110 é criado, ainda sem valer para ninguém.' },
        { linha: 6, erro: true, vars: { 'ERROR_NUMBER()': 547 }, nota: 'O Desktop Mini tem estoque 0: o CHECK barra o UPDATE. O erro não aparece na tela: ele vai para o CATCH.' },
        { linha: 10, vars: { '@@TRANCOUNT': 0 }, nota: 'O COMMIT foi pulado. Como ainda há transação aberta, o ROLLBACK desfaz também o pedido 110.' },
        {
          linha: 11,
          saida: 'Venda cancelada: O comando UPDATE conflitou com a restrição CHECK "CK_Produtos_Estoque".',
          nota: 'O CATCH avisa o que houve. Nada ficou pela metade: nem pedido sem baixa, nem baixa sem pedido.',
        },
      ],
    },
  },
  {
    titulo: 'execucao: procedure com OUTPUT (pilha)',
    visual: {
      componente: 'execucao',
      titulo: 'Cancelar o pedido 107',
      linguagem: 'sql',
      codigo:
        "DECLARE @ok BIT;\nEXEC usp_CancelarPedido @PedidoId = 107, @Cancelou = @ok OUTPUT;\nSELECT @ok AS Cancelou;\n\n-- dentro da procedure:\nCREATE OR ALTER PROCEDURE usp_CancelarPedido\n    @PedidoId INT,\n    @Cancelou BIT OUTPUT\nAS\nBEGIN\n    SET NOCOUNT ON;\n    UPDATE Pedidos SET Status = 'Cancelado'\n    WHERE Id = @PedidoId\n      AND Status IN ('Aberto', 'Faturado');\n    SET @Cancelou = CASE WHEN @@ROWCOUNT = 1 THEN 1 ELSE 0 END;\nEND;",
      passos: [
        { linha: 1, vars: { '@ok': null }, pilha: ['script'], nota: 'DECLARE cria @ok sem valor: NULL.' },
        { linha: 2, pilha: ['script'], nota: 'EXEC chama a procedure. @ok vai como OUTPUT: a procedure pode preencher.' },
        { linha: 11, pilha: ['script', 'usp_CancelarPedido'], vars: { '@PedidoId': 107, '@Cancelou': null }, nota: 'Agora a execução está dentro da procedure, com os parâmetros recebidos.' },
        { linha: [12, 14], vars: { '@@ROWCOUNT': 0 }, pilha: ['script', 'usp_CancelarPedido'], nota: 'O pedido 107 está "Entregue": nenhuma linha atende ao WHERE. @@ROWCOUNT = 0.' },
        { linha: 15, vars: { '@Cancelou': false }, pilha: ['script', 'usp_CancelarPedido'], nota: 'Como @@ROWCOUNT não é 1, @Cancelou recebe 0.' },
        { linha: 3, vars: { '@ok': false }, pilha: ['script'], resultado: { colunas: ['Cancelou'], linhas: [[0]] }, nota: 'A procedure termina e devolve @Cancelou em @ok: 0, não cancelou. A regra mora no banco.' },
      ],
    },
  },
  {
    titulo: 'execucao: laço em C#',
    visual: {
      componente: 'execucao',
      titulo: 'Somando o estoque dos notebooks',
      linguagem: 'csharp',
      codigo: 'int[] estoques = { 42, 8 };\nint total = 0;\nforeach (var e in estoques)\n{\n    total += e;\n}\nConsole.WriteLine($"Total: {total}");',
      passos: [
        { linha: 1, vars: { estoques: [42, 8] }, nota: 'O estoque do Notebook DR14 e do DR15 Pro.' },
        { linha: 2, vars: { total: 0 } },
        { linha: 3, vars: { e: 42 }, nota: 'Primeira volta: e recebe 42.' },
        { linha: 5, vars: { total: 42 } },
        { linha: 3, vars: { e: 8 }, nota: 'O laço volta para pegar o próximo: e recebe 8.' },
        { linha: 5, vars: { total: 50 } },
        { linha: 7, saida: 'Total: 50', nota: 'Acabaram os itens: o laço termina e a linha 7 escreve o total.' },
      ],
    },
  },
];
