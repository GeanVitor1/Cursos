import { CAPTURA, filtrar } from './captura-logica';

describe('captura-logica', () => {
  it('vazio mostra tudo', () => {
    expect(filtrar('')?.length).toBe(CAPTURA.length);
  });
  it('filtra por protocolo', () => {
    expect(filtrar('dns')).toEqual([1, 2]);
    expect(filtrar('ARP')).toEqual([9, 10]);
    expect(filtrar('udp')).toEqual([1, 2]);
  });
  it('filtra por endereço e porta', () => {
    expect(filtrar('ip.addr == 10.0.0.20')).toEqual([11, 12, 13, 14]);
    expect(filtrar('ip.dst==10.0.0.20')).toEqual([11, 13]);
    expect(filtrar('tcp.port == 443')).toEqual([3, 4, 5, 6, 7, 8]);
  });
  it('combina com and e or', () => {
    expect(filtrar('ip.addr == 10.0.0.20 and smb')).toEqual([13, 14]);
    expect(filtrar('dns || arp')).toEqual([1, 2, 9, 10]);
  });
  it('recusa filtro que não entende', () => {
    expect(filtrar('ip.addr = 10.0.0.20')).toBeNull();
    expect(filtrar('ip.addr == portal')).toBeNull();
    expect(filtrar('dns and')).toBeNull();
  });
});
