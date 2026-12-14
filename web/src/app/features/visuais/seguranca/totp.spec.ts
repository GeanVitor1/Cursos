import { codigoTotp, conferir, formatarCodigo, janelaDe, restante } from './totp';

describe('código do autenticador', () => {
  it('tem 6 dígitos e é estável dentro da janela de 30 s', () => {
    const t = 1_700_000_010_000;
    const c = codigoTotp('marcos', janelaDe(t));
    expect(c).toMatch(/^\d{6}$/);
    expect(codigoTotp('marcos', janelaDe(t + 5_000))).toBe(c);
  });

  it('muda na janela seguinte e depende do segredo', () => {
    const j = 56_666_667;
    expect(codigoTotp('marcos', j)).not.toBe(codigoTotp('marcos', j + 1));
    expect(codigoTotp('marcos', j)).not.toBe(codigoTotp('lara', j));
  });

  it('conta os segundos que faltam', () => {
    expect(restante(0)).toBe(30);
    expect(restante(29_500)).toBe(1);
    expect(restante(30_000)).toBe(30);
  });

  it('confere certo, expirado, errado e incompleto', () => {
    const t = 1_700_000_000_000;
    const j = janelaDe(t);
    expect(conferir(codigoTotp('m', j), 'm', t)).toBe('certo');
    expect(conferir(codigoTotp('m', j - 1), 'm', t)).toBe('expirado');
    expect(conferir('12', 'm', t)).toBe('incompleto');
    const outro = codigoTotp('m', j) === '000000' ? '000001' : '000000';
    expect(['errado', 'expirado']).toContain(conferir(outro, 'm', t));
  });

  it('formata com espaço no meio', () => {
    expect(formatarCodigo('482913')).toBe('482 913');
  });
});
