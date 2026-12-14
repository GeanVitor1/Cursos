import { describe, expect, it } from 'vitest';
import { bancoExemplo } from './banco';
import { etapasDaExecucao } from './etapas';
import { Motor } from './motor';

const etapas = (sql: string, nivel = 1) => etapasDaExecucao(new Motor(bancoExemplo(nivel)).executar(sql), sql);

describe('Etapas da cena de consulta', () => {
  it('segue a ordem lógica, não a escrita', () => {
    const es = etapas('SELECT TOP 2 Nome, Preco FROM Produtos WHERE Preco > 1000 ORDER BY Preco DESC');
    expect(es.map((e) => e.chave)).toEqual(['from', 'where', 'select', 'order', 'limit', 'resultado']);
    expect(es[0].trecho).toBe('FROM Produtos');
    expect(es[1].trecho).toBe('WHERE Preco > 1000');
  });

  it('a mesma linha mantém o id do FROM ao resultado', () => {
    const es = etapas('SELECT Nome FROM Produtos WHERE Estoque = 0 ORDER BY Nome DESC');
    const ids = (k: string) => es.find((e) => e.chave === k)!.quadro!.linhas.map((l) => l.id);
    expect(ids('where')).toHaveLength(8);
    expect(ids('resultado').every((id) => ids('where').includes(id))).toBe(true);
    expect(ids('order')).toEqual(ids('resultado'));
  });

  it('WHERE marca quem sai e explica o NULL', () => {
    const es = etapas('SELECT Nome FROM Clientes WHERE Email = NULL');
    const w = es.find((e) => e.chave === 'where')!;
    expect(w.quadro!.linhas.every((l) => l.estado === 'fora')).toBe(true);
    expect(w.narracao).toContain('desconhecido');
  });

  it('INNER JOIN mostra a linha sem par apagada', () => {
    const es = etapas('SELECT c.Nome, p.Id FROM Clientes c INNER JOIN Pedidos p ON p.ClienteId = c.Id');
    const j = es.find((e) => e.chave === 'join')!;
    expect(j.quadro!.linhas.filter((l) => l.estado === 'fora').length).toBe(2);
    expect(es[0].fontes).toHaveLength(2);
  });

  it('GROUP BY pinta os grupos', () => {
    const es = etapas('SELECT Categoria, COUNT(*) FROM Produtos GROUP BY Categoria HAVING COUNT(*) > 1');
    const g = es.find((e) => e.chave === 'group')!;
    expect(g.quadro!.grupos!.length).toBeGreaterThan(1);
    expect(es.some((e) => e.chave === 'having')).toBe(true);
  });

  it('UPDATE mostra antes → depois na célula', () => {
    const es = etapas("UPDATE Produtos SET Preco = Preco * 1.05 WHERE Categoria = 'Notebook'");
    expect(es.map((e) => e.chave)).toEqual(['antes', 'alvo', 'mudanca', 'depois']);
    const m = es[2].quadro!.linhas.find((l) => l.estado === 'alterada')!;
    expect(m.celulas.find((c) => c.antes)).toEqual({ v: '4093.95', antes: '3899.00' });
  });

  it('erro de nome vira etapa de erro', () => {
    const es = etapas('SELECT Precos FROM Produtos');
    expect(es.at(-1)!.erro).toBe(true);
    expect(es.at(-1)!.mensagem).toContain('Precos');
  });
});

describe('Narração das etapas', () => {
  it('ORDER BY diz por qual coluna e em que sentido ordena', () => {
    const o = etapas('SELECT Nome, Preco FROM Produtos ORDER BY Preco DESC').find((e) => e.chave === 'order')!;
    expect(o.narracao).toContain('pela coluna Preco, do maior para o menor');
    const t = etapas('SELECT Nome FROM Produtos ORDER BY Nome').find((e) => e.chave === 'order')!;
    expect(t.narracao).toContain('pela coluna Nome, em ordem alfabética, de A a Z');
  });

  it('ORDER BY com dois critérios explica o desempate', () => {
    const o = etapas('SELECT Categoria, Nome, Preco FROM Produtos ORDER BY Categoria, Preco DESC').find((e) => e.chave === 'order')!;
    expect(o.narracao).toContain('primeiro pela coluna Categoria');
    expect(o.narracao).toContain('desempata pela coluna Preco, do maior para o menor');
  });

  it('GROUP BY fala em montinhos e diz a coluna', () => {
    const g = etapas('SELECT Categoria, COUNT(*) FROM Produtos GROUP BY Categoria').find((e) => e.chave === 'group')!;
    expect(g.narracao).toMatch(/^Agora o GROUP BY separa as \d+ linhas em \d+ montinhos, um para cada valor diferente da coluna Categoria\./);
  });

  it('WHERE diz qual coluna olha e acerta o plural', () => {
    const w = etapas('SELECT Nome FROM Produtos WHERE Preco > 1000').find((e) => e.chave === 'where')!;
    expect(w.narracao).toContain('testa cada linha pela coluna Preco');
    expect(w.narracao).toMatch(/Aqui, \d+ linhas? passam?, e \d+ ficam? de fora\./);
  });

  it('TOP e resultado no singular', () => {
    const es = etapas('SELECT TOP 1 Nome FROM Produtos ORDER BY Preco DESC');
    expect(es.find((e) => e.chave === 'limit')!.narracao).toContain('deixa só a primeira linha');
    expect(es.find((e) => e.chave === 'limit')!.narracao).toContain('essa é mesmo a primeira');
    expect(es.at(-1)!.narracao).toMatch(/^No fim, a consulta devolve 1 linha\./);
  });

  it('nenhuma fala usa parênteses, aspas ou símbolos', () => {
    const sqls = [
      'SELECT TOP 2 Nome, Preco FROM Produtos WHERE Preco > 1000 ORDER BY Preco DESC',
      'SELECT Categoria, COUNT(*) FROM Produtos GROUP BY Categoria HAVING COUNT(*) > 1',
      'SELECT c.Nome, p.Id FROM Clientes c INNER JOIN Pedidos p ON p.ClienteId = c.Id',
      "UPDATE Produtos SET Preco = Preco * 1.05 WHERE Categoria = 'Notebook'",
    ];
    for (const s of sqls) for (const e of etapas(s)) expect(e.narracao).not.toMatch(/[()"→≠=/×@%]/);
  });
});
