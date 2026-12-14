import { estadoNoPasso, faixa, formatarValor, type PassoExecucao } from './execucao-estado';
import { linguagemDe, realcar } from './realce';

const CODIGO = [
  'DECLARE @i INT = 1;',
  'WHILE @i <= 2',
  'BEGIN',
  "    PRINT 'Volta ' + CAST(@i AS VARCHAR);",
  '    SET @i = @i + 1;',
  'END',
  "PRINT 'Fim';",
].join('\n');

const PASSOS: PassoExecucao[] = [
  { linha: 1, vars: { '@i': 1 } },
  { linha: 2 },
  { linha: 4, saida: ['Volta 1'] },
  { linha: 5, vars: { '@i': 2 } },
  { linha: 2 },
  { linha: 7, saida: ['Fim'] },
];

describe('estadoNoPasso', () => {
  it('acumula as variáveis e marca o que mudou', () => {
    const e = estadoNoPasso(PASSOS, 3, 'sql', CODIGO);
    expect(e.vars).toEqual([{ nome: '@i', valor: '2', antes: '1', nova: false, mudou: true }]);
    expect(estadoNoPasso(PASSOS, 2, 'sql', CODIGO).vars[0]).toMatchObject({ valor: '1', mudou: false });
  });

  it('acumula a saída e marca a do passo atual', () => {
    const e = estadoNoPasso(PASSOS, 5, 'sql', CODIGO);
    expect(e.saidas.map((s) => [s.texto, s.agora])).toEqual([
      ['Volta 1', false],
      ['Fim', true],
    ]);
  });

  it('detecta o laço voltando e o salto que pula código, mas não o BEGIN', () => {
    expect(estadoNoPasso(PASSOS, 4, 'sql', CODIGO).salto).toEqual({ de: 5, para: 2, volta: true });
    expect(estadoNoPasso(PASSOS, 2, 'sql', CODIGO).salto).toBeUndefined(); // 2 → 4 só passa pelo BEGIN
    expect(estadoNoPasso(PASSOS, 5, 'sql', CODIGO).salto).toEqual({ de: 2, para: 7, volta: false });
  });

  it('variável nova aparece como nova', () => {
    const e = estadoNoPasso([{ linha: 1 }, { linha: 2, vars: { x: 'a' } }], 1, 'python');
    expect(e.vars[0]).toMatchObject({ valor: '"a"', nova: true, mudou: true });
  });

  it('formata valores pela linguagem', () => {
    expect(formatarValor(null, 'sql')).toBe('NULL');
    expect(formatarValor(null, 'python')).toBe('None');
    expect(formatarValor("d'avila", 'sql')).toBe("'d''avila'");
    expect(formatarValor(true, 'csharp')).toBe('true');
    expect(faixa([3, 1])).toEqual([3, 3]);
  });
});

describe('realce', () => {
  it('normaliza a linguagem e separa linhas', () => {
    expect(linguagemDe('C#')).toBe('csharp');
    expect(linguagemDe(undefined)).toBe('sql');
    const ls = realcar("SELECT 1; -- a\n/* b\nc */ PRINT 'x'", 'sql');
    expect(ls).toHaveLength(3);
    expect(ls[0][0]).toEqual({ t: 'SELECT', c: 'kw' });
    expect(ls[1].map((p) => p.c)).toEqual(['com']);
    expect(ls[2].find((p) => p.t === "'x'")?.c).toBe('str');
  });

  it('variáveis e funções no C#', () => {
    const [l] = realcar('var total = Somar(a, 2);', 'csharp');
    expect(l.find((p) => p.t === 'var')?.c).toBe('kw');
    expect(l.find((p) => p.t === 'Somar')?.c).toBe('fn');
  });
});
