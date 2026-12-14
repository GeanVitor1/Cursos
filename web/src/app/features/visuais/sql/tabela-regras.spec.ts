import { describe, expect, it } from 'vitest';
import { bancoExemplo } from './banco';
import { quadroDaTabela, rotuloLinha, tipoSql } from './estrutura';
import { classificar, montarInsert, tentarInserir, tentativas, valoresBase } from './tabela-regras';

const banco = bancoExemplo(1);
const tab = (n: string) => banco.find((t) => t.nome === n)!;
const tentar = (n: string, mudar: Record<string, string>) => tentarInserir(banco, tab(n), { ...valoresBase(tab(n)), ...mudar });

describe('Estrutura das tabelas (tipos, rótulos, grade)', () => {
  it('usa os tipos declarados nas lições', () => {
    const c = tab('Clientes');
    expect(c.colunas.map((x) => tipoSql('Clientes', x))).toEqual(['INT', 'NVARCHAR(100)', 'VARCHAR(150)', 'NVARCHAR(60)', 'VARCHAR(2)', 'VARCHAR(10)', 'BIT']);
    expect(tipoSql('Produtos', tab('Produtos').colunas[4])).toBe('DECIMAL(10,2)');
    expect(tipoSql('Pedidos', tab('Pedidos').colunas[2])).toBe('DATE');
  });

  it('dá nome às linhas como a lição fala delas', () => {
    expect(rotuloLinha(tab('Produtos'), tab('Produtos').linhas[4])).toBe('Servidor R1');
    expect(rotuloLinha(tab('Pedidos'), tab('Pedidos').linhas[3])).toBe('pedido 104');
    expect(rotuloLinha(tab('OrdensServico'), tab('OrdensServico').linhas[1])).toBe('OS-0002');
  });

  it('a grade tem ids estáveis e acende a linha pedida', () => {
    const q = quadroDaTabela(tab('Pedidos'), { destaque: [104] });
    expect(q.linhas).toHaveLength(7);
    expect(q.linhas.find((l) => l.estado === 'alvo')?.id).toBe('Pedidos:104');
    expect(q.linhas[0].porque).toContain('pedido 101');
  });
});

describe('Regras: o banco recusa a linha errada', () => {
  it('linha válida entra com o próximo Id (a outra Ana Souza vira o cliente 9)', () => {
    const r = tentar('Clientes', {});
    expect(r.ok).toBe(true);
    expect(r.novaChave).toBe(9);
    expect(r.linhas).toHaveLength(9);
    expect(r.sql).not.toContain('IDENTITY_INSERT');
  });

  it('texto em coluna INT: tipo', () => {
    const r = tentar('Produtos', { Estoque: 'quarenta' });
    expect(r.ok).toBe(false);
    expect(r.regra).toBe('tipo');
    expect(r.coluna).toBe('Estoque');
  });

  it('Id repetido: chave primária', () => {
    const r = tentar('Produtos', { Id: '3' });
    expect(r.sql).toContain('SET IDENTITY_INSERT Produtos ON;');
    expect(r.regra).toBe('pk');
    expect(r.coluna).toBe('Id');
  });

  it('Id novo escolhido à mão entra', () => {
    const r = tentar('Produtos', { Id: '20' });
    expect(r.ok).toBe(true);
    expect(r.novaChave).toBe(20);
  });

  it('NULL em coluna obrigatória: NOT NULL', () => {
    const r = tentar('Produtos', { Nome: '' });
    expect(r.regra).toBe('nulo');
    expect(r.coluna).toBe('Nome');
    expect(tentar('Clientes', { Email: '' }).ok).toBe(true);
  });

  it('cliente que não existe: chave estrangeira', () => {
    const r = tentar('Pedidos', { ClienteId: '99' });
    expect(r.regra).toBe('fk');
    expect(r.coluna).toBe('ClienteId');
  });

  it('preço negativo: CHECK', () => {
    const r = tentar('Produtos', { Preco: '-10.00' });
    expect(r.regra).toBe('check');
    expect(r.coluna).toBe('Preco');
  });

  it('UF "Bahia" não cabe em VARCHAR(2): tamanho', () => {
    const r = tentar('Clientes', { UF: 'Bahia' });
    expect(r.regra).toBe('tamanho');
    expect(r.mensagem).toContain("Valor truncado: 'Ba'");
  });

  it('cada tentativa pronta é barrada pela regra que promete (e a válida entra)', () => {
    for (const nome of ['Clientes', 'Produtos', 'Pedidos', 'ItensPedido', 'OrdensServico']) {
      for (const t of tentativas(tab(nome), banco)) {
        const r = tentarInserir(banco, tab(nome), t.valores);
        if (t.chave === 'valida') expect(r.ok, `${nome}: ${r.mensagem}`).toBe(true);
        else expect(r.regra, `${nome} / ${t.rotulo}: ${r.mensagem}`).toBe(t.chave);
      }
    }
  });

  it('monta literais: texto com aspas, número sem, vazio é NULL', () => {
    const { sql } = montarInsert(tab('Clientes'), { ...valoresBase(tab('Clientes')), Nome: "D'Ávila", Email: '' });
    expect(sql).toContain("'D''Ávila'");
    expect(sql).toContain('NULL');
    expect(sql).toMatch(/, 1\);$/);
    expect(classificar('Falha ao converter')).toBe('tipo');
  });
});
