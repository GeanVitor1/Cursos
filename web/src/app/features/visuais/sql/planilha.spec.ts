import { CENARIOS, gravarNoBanco, produtosDoBanco, salvarPlanilha, somar } from './planilha';

const ps = produtosDoBanco();
const cen = (k: string) => CENARIOS.find((c) => c.chave === k)!;

describe('planilha-conflito', () => {
  it('lê os produtos do banco de exemplo', () => {
    expect(ps.map((p) => [p.nome, p.estoque])).toEqual([
      ['Notebook DR14', 42],
      ['Monitor 24"', 60],
      ['Kit teclado e mouse', 230],
    ]);
  });

  it('mesmo produto: quem salva por último apaga a baixa do outro', () => {
    const r = salvarPlanilha(ps, cen('mesmo'), [0, 1]);
    expect(r.arquivo[6]).toBe(59);
    expect(r.real[6]).toBe(57);
    expect(r.perdidas.map((v) => v.quem)).toEqual([0]);
    expect(r.passos[1].apagou.map((v) => v.quem)).toEqual([0]);
    expect(salvarPlanilha(ps, cen('mesmo'), [1, 0]).arquivo[6]).toBe(58);
  });

  it('produtos diferentes: o arquivo inteiro é substituído, e a outra linha volta ao valor antigo', () => {
    const r = salvarPlanilha(ps, cen('diferentes'), [1, 0]);
    expect(r.arquivo).toMatchObject({ 1: 42, 6: 58 });
    expect(r.errados).toEqual([1]);
    expect(somar(r.arquivo, ps)).toBe(330);
    expect(somar(r.real, ps)).toBe(327);
  });

  it('venda maior que o estoque: a planilha não percebe', () => {
    const r = salvarPlanilha(ps, cen('negativo'), [0, 1]);
    expect(r.arquivo[6]).toBe(0);
    expect(r.real[6]).toBe(-2);
    expect(r.negativoEscondido).toBe(true);
  });

  it('no banco, as duas vendas valem, em qualquer ordem', () => {
    for (const ordem of [[0, 1], [1, 0]] as const) {
      const r = gravarNoBanco(ps, cen('mesmo'), ordem);
      expect(r.every((x) => x.ok)).toBe(true);
      expect(r[1].estoque[6]).toBe(57);
    }
  });

  it('no banco, a venda sem estoque é recusada pela regra', () => {
    const r = gravarNoBanco(ps, cen('negativo'), [0, 1]);
    expect(r.map((x) => x.ok)).toEqual([true, false]);
    expect(r[1].mensagem).toMatch(/CK_Produtos_Estoque/);
    expect(r[1].estoque[6]).toBe(58);
    const s = gravarNoBanco(ps, cen('negativo'), [1, 0]);
    expect(s.map((x) => x.ok)).toEqual([true, false]);
    expect(s[1].estoque[6]).toBe(0);
  });
});
