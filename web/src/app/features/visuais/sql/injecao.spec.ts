import { bancoExemplo } from './banco';
import { codigoCsharp, comandoParametrizado, concatenar, execucaoParametrizada } from './injecao';
import { Motor } from './motor';

const MODELO = "SELECT Id, Nome FROM Clientes WHERE Email = '{valor}'";
const rodar = (sql: string) => new Motor(bancoExemplo(1)).executar(sql);
const digitado = (m: ReturnType<typeof concatenar>, papel: string) =>
  m.trechos
    .filter((t) => t.digitado && t.papel === papel)
    .map((t) => t.t)
    .join('');

describe('sql-injecao', () => {
  it('e-mail comum fica inteiro dentro das aspas: é só dado', () => {
    const m = concatenar(MODELO, 'ana.souza@email.com');
    expect(m.sql).toBe("SELECT Id, Nome FROM Clientes WHERE Email = 'ana.souza@email.com'");
    expect(m.virouCodigo).toBe(false);
    expect(digitado(m, 'dado')).toBe('ana.souza@email.com');
    expect(rodar(m.sql).resultados[0]).toMatchObject({ k: 'consulta', linhas: [[1, 'Ana Souza']] });
  });

  it("' OR 1=1 -- escapa das aspas, vira código e comenta o resto", () => {
    const m = concatenar(MODELO, "' OR 1=1 --");
    expect(m.sql).toBe("SELECT Id, Nome FROM Clientes WHERE Email = '' OR 1=1 --'");
    expect(m.virouCodigo).toBe(true);
    expect(m.comentouResto).toBe(true);
    expect(m.aspaAberta).toBe(false);
    expect(digitado(m, 'codigo')).toBe("' OR 1=1 ");
    expect(digitado(m, 'comentario')).toBe('--');
    const r = rodar(m.sql).resultados[0];
    expect(r.k === 'consulta' && r.linhas.length).toBe(8);
  });

  it('com parâmetro, o mesmo texto é só um valor e não acha ninguém', () => {
    expect(comandoParametrizado(MODELO, '@Email')).toBe('SELECT Id, Nome FROM Clientes WHERE Email = @Email');
    const sql = execucaoParametrizada(MODELO, "' OR 1=1 --");
    expect(sql).toBe("SELECT Id, Nome FROM Clientes WHERE Email = ''' OR 1=1 --'");
    const r = rodar(sql).resultados[0];
    expect(r.k === 'consulta' && r.linhas.length).toBe(0);
    expect(concatenar("SELECT 1 WHERE 'x' = '{valor}'", "'' OR 1=1 --").virouCodigo).toBe(false);
  });

  it('apóstrofo legítimo quebra a consulta concatenada, mas não a parametrizada', () => {
    const m = concatenar(MODELO, "d'avila@email.com");
    expect(m.aspaAberta).toBe(true);
    expect(rodar(m.sql).erro).toBeTruthy();
    expect(rodar(execucaoParametrizada(MODELO, "d'avila@email.com")).erro).toBeUndefined();
  });

  it('UNION lê outra tabela; ; UPDATE altera dados', () => {
    const u = rodar(concatenar(MODELO, "' UNION SELECT Id, Nome + ' (' + Cargo + ')' FROM Funcionarios --").sql);
    expect(u.erro).toBeUndefined();
    const r = u.resultados[0];
    expect(r.k === 'consulta' && r.linhas.some((l) => String(l[1]).includes('Gerente de TI'))).toBe(true);
    const w = rodar(concatenar(MODELO, "'; UPDATE Produtos SET Preco = 1 --").sql);
    expect(w.resultados.map((x) => x.k)).toEqual(['consulta', 'efeito']);
  });

  it('código C# mostra onde a concatenação acontece', () => {
    expect(codigoCsharp(MODELO, 'email')).toEqual([`var sql = "SELECT Id, Nome FROM Clientes WHERE Email = '" + email + "'";`]);
    expect(codigoCsharp(MODELO, 'email', '@Email')[1]).toContain('Parameters.Add("@Email"');
  });
});
