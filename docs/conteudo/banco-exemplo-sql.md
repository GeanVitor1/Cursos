# Banco de exemplo da trilha de SQL

Toda lição da trilha `sql-e-banco-de-dados` usa este banco. São sempre as mesmas tabelas e as mesmas linhas, para a pessoa reconhecer os dados de uma lição para a outra e conferir de cabeça o resultado de cada consulta.

O contexto é o da Daten: a empresa fabrica notebooks, desktops, servidores e monitores, vende para empresas, governo e pessoas, e atende a garantia por uma rede de assistências técnicas.

**Dialeto:** SQL Server (T-SQL), o banco usado na Daten.
- Use `TOP`. Quando fizer sentido, cite `LIMIT` (MySQL e PostgreSQL) e `OFFSET ... FETCH` como alternativas.
- Datas são escritas `'2026-03-15'`.
- Texto vai entre aspas simples.
- Nomes de tabela ficam no plural e com inicial maiúscula (`Clientes`), e colunas sem acento (`Preco`, `Descricao`).

Quando uma lição precisar de mais linhas (agregações, relatórios), **acrescente** linhas coerentes com estas, nunca contradiga as que estão aqui. Mostre na tela as linhas que a consulta usa, com `:::resultado` ou uma tabela de contexto.

## Clientes

| Id | Nome | Email | Cidade | UF | Tipo | Ativo |
|---|---|---|---|---|---|---|
| 1 | Ana Souza | ana.souza@email.com | Salvador | BA | PF | 1 |
| 2 | Prefeitura de Ilhéus | compras@ilheus.ba.gov.br | Ilhéus | BA | Governo | 1 |
| 3 | Bruno Lima | bruno.lima@email.com | Recife | PE | PF | 1 |
| 4 | Carla Dias | carla.dias@email.com | São Paulo | SP | PF | 0 |
| 5 | Construtora Alfa | ti@alfa.com.br | São Paulo | SP | PJ | 1 |
| 6 | Escola Estadual Sol | secretaria@escolasol.edu.br | Itabuna | BA | Governo | 1 |
| 7 | Diego Rocha | NULL | Curitiba | PR | PF | 1 |
| 8 | Mercado Bom Preço | contato@bompreco.com.br | Recife | PE | PJ | 1 |

`Email` aceita NULL (o Diego comprou na loja e não informou e-mail).

## Produtos

| Id | Codigo | Nome | Categoria | Preco | Estoque | Ativo |
|---|---|---|---|---|---|---|
| 1 | NB-DR14 | Notebook DR14 | Notebook | 3899.00 | 42 | 1 |
| 2 | NB-DR15P | Notebook DR15 Pro | Notebook | 5499.00 | 8 | 1 |
| 3 | DT-MINI | Desktop Mini | Desktop | 2799.00 | 0 | 1 |
| 4 | DT-TORRE | Desktop Torre | Desktop | 3299.00 | 15 | 1 |
| 5 | SV-R1 | Servidor R1 | Servidor | 18900.00 | 3 | 1 |
| 6 | MN-24 | Monitor 24" | Monitor | 899.00 | 60 | 1 |
| 7 | MN-27 | Monitor 27" | Monitor | 1499.00 | 0 | 0 |
| 8 | PR-KIT | Kit teclado e mouse | Periférico | 129.00 | 230 | 1 |

O Monitor 27" saiu de linha (`Ativo = 0`).

## Pedidos

| Id | ClienteId | DataPedido | Status | ValorTotal |
|---|---|---|---|---|
| 101 | 1 | 2026-01-10 | Entregue | 3899.00 |
| 102 | 2 | 2026-01-15 | Entregue | 77980.00 |
| 103 | 3 | 2026-02-03 | Cancelado | 5499.00 |
| 104 | 5 | 2026-02-20 | Enviado | 37800.00 |
| 105 | 6 | 2026-03-01 | Faturado | 32990.00 |
| 106 | 1 | 2026-03-08 | Aberto | 1028.00 |
| 107 | 8 | 2026-03-12 | Entregue | 4798.00 |

A Ana fez dois pedidos. Carla, Diego e o cliente 4 não têm pedidos. O pedido 103 foi cancelado.

## ItensPedido

| Id | PedidoId | ProdutoId | Quantidade | PrecoUnitario |
|---|---|---|---|---|
| 1 | 101 | 1 | 1 | 3899.00 |
| 2 | 102 | 1 | 20 | 3899.00 |
| 3 | 103 | 2 | 1 | 5499.00 |
| 4 | 104 | 5 | 2 | 18900.00 |
| 5 | 105 | 4 | 10 | 3299.00 |
| 6 | 106 | 6 | 1 | 899.00 |
| 7 | 106 | 8 | 1 | 129.00 |
| 8 | 107 | 6 | 2 | 899.00 |
| 9 | 107 | 4 | 1 | 3000.00 |

No item 9, o preço unitário saiu com desconto (3000.00 em vez de 3299.00).

## Pagamentos

| Id | PedidoId | Forma | Valor | Status | PagoEm |
|---|---|---|---|---|---|
| 1 | 101 | Pix | 3899.00 | Pago | 2026-01-10 |
| 2 | 102 | Empenho | 77980.00 | Pago | 2026-02-14 |
| 3 | 104 | Boleto | 37800.00 | Pendente | NULL |
| 4 | 105 | Empenho | 32990.00 | Pendente | NULL |
| 5 | 107 | Cartao | 4798.00 | Pago | 2026-03-12 |
| 6 | 106 | Pix | 1028.00 | Recusado | NULL |

## Assistencias

Assistências técnicas credenciadas que atendem a garantia.

| Id | Nome | Cidade | UF | Credenciada |
|---|---|---|---|---|
| 1 | TecBahia | Salvador | BA | 1 |
| 2 | InfoRecife | Recife | PE | 1 |
| 3 | SP Reparos | São Paulo | SP | 1 |
| 4 | Conserta Já | Curitiba | PR | 0 |

## OrdensServico

Chamados de garantia e de manutenção.

| Id | Numero | ClienteId | ProdutoId | AssistenciaId | AbertaEm | FechadaEm | Defeito | Status | EmGarantia |
|---|---|---|---|---|---|---|---|---|---|
| 1 | OS-0001 | 1 | 1 | 1 | 2026-02-01 | 2026-02-05 | Bateria não carrega | Concluída | 1 |
| 2 | OS-0002 | 2 | 1 | 1 | 2026-02-10 | NULL | Tela com manchas | Aguardando peça | 1 |
| 3 | OS-0003 | 5 | 5 | 3 | 2026-03-02 | NULL | Fonte queimada | Em reparo | 1 |
| 4 | OS-0004 | 3 | 2 | 2 | 2026-03-05 | 2026-03-06 | Teclado falhando | Concluída | 0 |
| 5 | OS-0005 | 8 | 4 | NULL | 2026-03-14 | NULL | Não liga | Aberta | 1 |

A OS-0005 ainda não tem assistência designada (`AssistenciaId` NULL).

## Funcionarios

| Id | Nome | Setor | Cargo | GestorId | AdmitidoEm |
|---|---|---|---|---|---|
| 1 | Marina Costa | Diretoria | Diretora | NULL | 2015-03-02 |
| 2 | Paulo Mendes | Tecnologia | Gerente de TI | 1 | 2018-07-16 |
| 3 | Júlia Ramos | Tecnologia | Desenvolvedora | 2 | 2022-01-10 |
| 4 | Rafael Alves | Tecnologia | Analista de dados | 2 | 2023-05-02 |
| 5 | Sofia Nunes | Comercial | Gerente comercial | 1 | 2019-09-09 |
| 6 | Tiago Melo | Comercial | Vendedor | 5 | 2024-02-19 |
| 7 | Lara Pires | Pós-venda | Coordenadora de garantia | 1 | 2020-11-03 |

`GestorId` aponta para outro funcionário. Serve para autojunção (SELF JOIN) nos níveis Relacionamentos e Avançado.

## MovimentosEstoque (a partir do nível Profissional)

| Id | ProdutoId | Tipo | Quantidade | Data |
|---|---|---|---|---|
| 1 | 1 | Entrada | 60 | 2026-01-05 |
| 2 | 1 | Saida | 21 | 2026-01-15 |
| 3 | 4 | Entrada | 30 | 2026-02-01 |
| 4 | 4 | Saida | 11 | 2026-03-01 |
| 5 | 6 | Saida | 3 | 2026-03-12 |

## Linhas acrescentadas nos níveis Avançado e Profissional

Estas linhas aparecem a partir do nível 6. Não reutilize estes Ids para outra coisa.

- **Pedido 108**: Bruno Lima (3), 2026-03-20, 1798.00. Tem o item 10 (produto 6, 2 × 899.00).
  - No nível 6, ele é criado dentro de uma transação, com Status `Aberto`.
  - No nível 7, já está `Faturado` e sem pagamento.
- **Pedido 109**: Construtora Alfa (5), 2026-03-25, `Faturado`, 11697.00. Tem o item 11 (produto 1, 3 × 3899.00) e dois pagamentos por boleto:
  - Pagamento 7: 5000.00, `Pago`, em 2026-03-25.
  - Pagamento 8: 5000.00, `Pendente`.
- **Pedido 110**: usado no nível 6 só como exemplo de ROLLBACK. Ele nunca existe de fato.
- **MovimentosEstoque 6 a 11**, **OS-0006 a OS-0009**, e as tabelas `MinimosCategoria`, `Pecas` e `PecasOS`: só no nível 7, mostradas na própria lição.

## Chaves e relacionamentos

- `Pedidos.ClienteId` → `Clientes.Id`
- `ItensPedido.PedidoId` → `Pedidos.Id`
- `ItensPedido.ProdutoId` → `Produtos.Id`
- `Pagamentos.PedidoId` → `Pedidos.Id`
- `OrdensServico.ClienteId` → `Clientes.Id`
- `OrdensServico.ProdutoId` → `Produtos.Id`
- `OrdensServico.AssistenciaId` → `Assistencias.Id` (pode ser NULL)
- `Funcionarios.GestorId` → `Funcionarios.Id` (pode ser NULL)
- `MovimentosEstoque.ProdutoId` → `Produtos.Id`
