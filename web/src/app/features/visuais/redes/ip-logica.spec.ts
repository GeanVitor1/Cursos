import { describe, expect, it } from 'vitest';
import {
  abreviarIpv6, bitsDoOcteto, faixaDaRede, lerIpv4, lerIpv6, maiorSequenciaDeZeros, mascaraDoPrefixo, mesmaRede,
  numeroParaIp, octetoDosBits, prefixoParaHosts, tipoDoIp,
} from './ip-logica';

describe('ip-logica', () => {
  it('lê IPv4 e recusa inválidos', () => {
    expect(lerIpv4('192.168.1.25')).toEqual([192, 168, 1, 25]);
    expect(lerIpv4('192.168.1.256')).toBeNull();
    expect(lerIpv4('10.0.0')).toBeNull();
  });

  it('converte octeto em bits e volta', () => {
    expect(bitsDoOcteto(192)).toEqual([1, 1, 0, 0, 0, 0, 0, 0]);
    expect(octetoDosBits([1, 0, 1, 0, 1, 0, 0, 0])).toBe(168);
    expect(octetoDosBits(bitsDoOcteto(25))).toBe(25);
  });

  it('calcula máscara e faixa da rede', () => {
    expect(numeroParaIp(mascaraDoPrefixo(24))).toBe('255.255.255.0');
    expect(numeroParaIp(mascaraDoPrefixo(26))).toBe('255.255.255.192');
    const f = faixaDaRede([192, 168, 1, 25], 24);
    expect(f).toMatchObject({ rede: '192.168.1.0', primeiro: '192.168.1.1', ultimo: '192.168.1.254', broadcast: '192.168.1.255', utilizaveis: 254 });
    const g = faixaDaRede([192, 168, 1, 100], 26);
    expect(g).toMatchObject({ rede: '192.168.1.64', broadcast: '192.168.1.127', utilizaveis: 62 });
    expect(faixaDaRede([10, 0, 0, 1], 30).utilizaveis).toBe(2);
  });

  it('decide se é a mesma rede', () => {
    expect(mesmaRede([192, 168, 1, 25], [192, 168, 1, 200], 24)).toBe(true);
    expect(mesmaRede([192, 168, 1, 25], [192, 168, 2, 10], 24)).toBe(false);
    expect(mesmaRede([192, 168, 1, 25], [192, 168, 1, 100], 26)).toBe(false);
    expect(mesmaRede([10, 0, 5, 20], [10, 0, 200, 3], 16)).toBe(true);
  });

  it('escolhe o prefixo pela quantidade de aparelhos', () => {
    expect(prefixoParaHosts(100)).toBe(25);
    expect(prefixoParaHosts(50)).toBe(26);
    expect(prefixoParaHosts(20)).toBe(27);
    expect(prefixoParaHosts(2)).toBe(30);
    expect(prefixoParaHosts(500)).toBe(23);
  });

  it('classifica privado, público e especial', () => {
    expect(tipoDoIp([10, 1, 2, 3])).toBe('privado');
    expect(tipoDoIp([172, 20, 0, 1])).toBe('privado');
    expect(tipoDoIp([172, 32, 0, 1])).toBe('publico');
    expect(tipoDoIp([192, 168, 0, 10])).toBe('privado');
    expect(tipoDoIp([8, 8, 8, 8])).toBe('publico');
    expect(tipoDoIp([127, 0, 0, 1])).toBe('especial');
  });

  it('lê e abrevia IPv6', () => {
    const g = lerIpv6('2001:0db8:0000:0000:0000:ff00:0042:8329')!;
    expect(g).toHaveLength(8);
    expect(abreviarIpv6(g)).toBe('2001:db8::ff00:42:8329');
    expect(lerIpv6('2001:db8::1')).toEqual(['2001', '0db8', '0000', '0000', '0000', '0000', '0000', '0001']);
    expect(lerIpv6('1::2::3')).toBeNull();
    const h = lerIpv6('2001:0db8:0000:0000:0001:0000:0000:0000')!;
    expect(maiorSequenciaDeZeros(h)).toEqual({ inicio: 5, tamanho: 3 });
    expect(abreviarIpv6(h)).toBe('2001:db8:0:0:1::');
    expect(abreviarIpv6(lerIpv6('fe80:0000:0000:0000:0000:0000:0000:0001')!)).toBe('fe80::1');
  });
});

describe('alocarSubRedes', () => {
  it('aloca do maior para o menor, alinhado', async () => {
    const { alocarSubRedes } = await import('./ip-logica');
    expect(alocarSubRedes([25, 26, 27, 30], 24)).toEqual([
      { inicio: 0, tamanho: 128, prefixo: 25 }, { inicio: 128, tamanho: 64, prefixo: 26 },
      { inicio: 192, tamanho: 32, prefixo: 27 }, { inicio: 224, tamanho: 4, prefixo: 30 },
    ]);
    expect(alocarSubRedes([30, 26], 24)).toEqual([{ inicio: 0, tamanho: 4, prefixo: 30 }, { inicio: 64, tamanho: 64, prefixo: 26 }]);
    expect(alocarSubRedes([25, 25, 26], 24)).toBeNull();
  });
});
