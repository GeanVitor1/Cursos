import {
  aplicarEm, CAUSA_CERTA, conferirGrupos, conferirSubredes, CONVERSAS, horasEmAlerta, ipValido, maiorConversa,
  primeiraFalha, resultadoDoTeste, SWITCH_INSTAVEL, SWITCHES, testarNtp, USO_POR_HORA,
} from './operacao-logica';

describe('operacao-logica', () => {
  it('conta as horas em alerta para cada limite', () => {
    expect(horasEmAlerta(USO_POR_HORA, 80)).toEqual([18, 19]);
    expect(horasEmAlerta(USO_POR_HORA, 100)).toEqual([]);
    expect(horasEmAlerta(USO_POR_HORA, 50).length).toBe(11);
  });

  it('acha a conversa que mais usa a ligação', () => {
    expect(maiorConversa(CONVERSAS).id).toBe('f2');
  });

  it('o primeiro teste que falha aponta a camada do problema', () => {
    expect(primeiraFalha('dhcp')).toBe('ipconfig');
    expect(primeiraFalha('dns')).toBe('nome');
    expect(resultadoDoTeste('dns', 'ip').ok).toBe(true);
    expect(CAUSA_CERTA.dhcp).toBe('dhcp');
  });

  it('confere as sub-redes e os grupos', () => {
    expect(conferirSubredes({ balanceador: 'publica', site: 'privada', banco: 'privada' })).toEqual([]);
    expect(conferirSubredes({ balanceador: 'publica', site: 'publica', banco: 'publica' })).toEqual(['site', 'banco']);
    expect(conferirGrupos({ balanceador: 'net443', site: 'lb', banco: 'site' })).toEqual([]);
    expect(conferirGrupos({ balanceador: 'net443', site: 'net443' })).toEqual(['site', 'banco']);
  });

  it('valida o endereço do servidor de hora', () => {
    expect(ipValido('10.0.0.6')).toBe(true);
    expect(ipValido('10.0.0.600')).toBe(false);
    expect(ipValido('abc')).toBe(false);
    expect(testarNtp(' 10.0.0.6 ')).toBe('ok');
    expect(testarNtp('10.0.0.60')).toBe('sem-resposta');
    expect(testarNtp('10.0.0')).toBe('invalido');
  });

  it('o switch instável falha só na primeira tentativa', () => {
    expect(SWITCHES.length).toBe(30);
    const r1 = aplicarEm(SWITCHES.map((s) => s.nome), 1);
    expect(Object.values(r1).filter((v) => !v).length).toBe(1);
    expect(r1[SWITCH_INSTAVEL]).toBe(false);
    expect(aplicarEm([SWITCH_INSTAVEL], 2)[SWITCH_INSTAVEL]).toBe(true);
  });
});
