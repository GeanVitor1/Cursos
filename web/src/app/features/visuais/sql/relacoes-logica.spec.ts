import { describe, expect, it } from 'vitest';
import { bancoExemplo } from './banco';
import { colunasDoCartao, ligacaoDoExemplo, ligacoes, seguir, tentarExcluirPai, tentarOrfa } from './relacoes-logica';

const banco = bancoExemplo(1);
const so = (...nomes: string[]) => banco.filter((t) => nomes.includes(t.nome));

describe('Relações entre as tabelas', () => {
  it('acha só as ligações entre as tabelas mostradas', () => {
    const ls = ligacoes(so('Clientes', 'Pedidos', 'ItensPedido'));
    expect(ls.map((l) => `${l.de}.${l.coluna}->${l.para}`)).toEqual(['Pedidos.ClienteId->Clientes', 'ItensPedido.PedidoId->Pedidos']);
  });

  it('o cartão mostra a chave, as estrangeiras e o nome', () => {
    const itens = banco.find((t) => t.nome === 'ItensPedido')!;
    expect(colunasDoCartao(itens).map((i) => itens.colunas[i].nome)).toEqual(['Id', 'PedidoId', 'ProdutoId']);
    const cli = banco.find((t) => t.nome === 'Clientes')!;
    expect(colunasDoCartao(cli).map((i) => cli.colunas[i].nome)).toEqual(['Id', 'Nome']);
  });

  it('seguir o pedido 104: o cliente dele, o item e o produto do item', () => {
    const s = seguir(so('Clientes', 'Pedidos', 'ItensPedido', 'Produtos'), 'Pedidos', 104)!;
    expect(s.acesas.get('Pedidos')?.get('104')).toBe(0);
    expect(s.acesas.get('Clientes')?.get('5')).toBe(1);
    expect(s.acesas.get('ItensPedido')?.get('4')).toBe(1);
    expect(s.acesas.get('Produtos')?.get('5')).toBe(2);
    expect(s.acesas.get('Clientes')?.size).toBe(1);
    expect(s.narracao).toContain('Construtora Alfa');
    expect(s.narracao).toContain('1 item em ItensPedido');
  });

  it('seguir a cliente Ana: os dois pedidos dela', () => {
    const s = seguir(so('Clientes', 'Pedidos'), 'Clientes', 1)!;
    expect([...s.acesas.get('Pedidos')!.keys()].sort()).toEqual(['101', '106']);
    expect(s.pares).toHaveLength(2);
  });

  it('autorreferência: o gestor e os subordinados', () => {
    const s = seguir(so('Funcionarios'), 'Funcionarios', 2)!;
    const m = s.acesas.get('Funcionarios')!;
    expect(m.get('1')).toBe(1);
    expect(m.get('3')).toBe(1);
    expect(m.get('4')).toBe(1);
  });

  it('a FK impede o órfão e a exclusão do pai', () => {
    const lg = ligacaoDoExemplo(so('Clientes', 'Pedidos'))!;
    const o = tentarOrfa(banco, lg);
    expect(o.mensagem).toContain('FOREIGN KEY');
    expect(o.sql).toContain('99');
    const p = tentarExcluirPai(banco, lg)!;
    expect(p.paiChave).toBe(1);
    expect(p.filhas).toEqual([101, 106]);
    expect(p.mensagem).toContain('FOREIGN KEY');
  });
});
