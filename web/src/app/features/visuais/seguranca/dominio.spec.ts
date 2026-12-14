import { compararLetras, donoDe, lerArquivo, lerEndereco, pertenceA } from './dominio';

describe('lerEndereco', () => {
  it('link com o domínio verdadeiro usado de enfeite', () => {
    const l = lerEndereco('https://www.daten.com.br.acesso-rapido.net/login');
    expect(l.tipo).toBe('link');
    expect(l.protocolo).toBe('https://');
    expect(l.dono).toBe('acesso-rapido.net');
    expect(l.nome).toBe('acesso-rapido');
    expect(l.terminacao).toBe('net');
    expect(l.decoracao).toBe('www.daten.com.br.');
    expect(l.caminho).toBe('/login');
  });

  it('terminação de duas partes (.com.br)', () => {
    const l = lerEndereco('https://fiscal.daten.com.br/notas');
    expect(l.dono).toBe('daten.com.br');
    expect(l.terminacao).toBe('com.br');
    expect(l.decoracao).toBe('fiscal.');
  });

  it('e-mail: o domínio vem depois da @', () => {
    const l = lerEndereco('rh@daten.com.br.beneficios-online.net');
    expect(l.tipo).toBe('email');
    expect(l.usuario).toBe('rh@');
    expect(l.dono).toBe('beneficios-online.net');
  });

  it('a .co imita o .com', () => {
    expect(donoDe('https://login.microsoftonline.com.verifica-conta.co/office365/renovar')).toBe('verifica-conta.co');
  });

  it('usuario@host num link engana quem lê da esquerda', () => {
    expect(donoDe('https://portal.daten.com.br@golpe.net/entrar')).toBe('golpe.net');
  });

  it('endereço sem domínio é inválido', () => {
    expect(lerEndereco('localhost').invalido).toBe(true);
    expect(donoDe('')).toBe('');
  });

  it('pertenceA aceita subdomínios do oficial e recusa sósias', () => {
    expect(pertenceA('https://portal.daten.com.br/entrar', 'daten.com.br')).toBe(true);
    expect(pertenceA('https://portal.daten.com.br.acesso-seguro.net/entrar', 'daten.com.br')).toBe(false);
    expect(pertenceA('https://datem.com.br/entrar', 'daten.com.br')).toBe(false);
    expect(pertenceA('https://daten.com/entrar', 'daten.com.br')).toBe(false);
  });
});

describe('compararLetras', () => {
  it('marca só a letra trocada', () => {
    const c = compararLetras('datem.com.br', 'daten.com.br');
    expect(c.filter((x) => !x.igual)).toEqual([{ visto: 'm', oficial: 'n', igual: false }]);
  });

  it('mostra o que falta na terminação', () => {
    const c = compararLetras('daten.com', 'daten.com.br');
    expect(c.filter((x) => !x.igual).map((x) => x.oficial).join('')).toBe('.br');
  });

  it('rn no lugar de m', () => {
    const c = compararLetras('rnicrosoft.com', 'microsoft.com');
    expect(c.filter((x) => !x.igual).length).toBe(2);
  });
});

describe('lerArquivo', () => {
  it('dupla extensão: parece PDF, é programa', () => {
    const a = lerArquivo('Comprovante_Pix_0912.pdf.exe');
    expect(a.extensao).toBe('exe');
    expect(a.aparente).toBe('Comprovante_Pix_0912.pdf');
    expect(a.disfarce).toBe('pdf');
    expect(a.risco).toBe('programa');
  });

  it('classifica página, macro, compactado e disco', () => {
    expect(lerArquivo('NF-2291.html').risco).toBe('pagina');
    expect(lerArquivo('pedido.docm').risco).toBe('macro');
    expect(lerArquivo('comprovante.zip').risco).toBe('compactado');
    expect(lerArquivo('curriculo.iso').risco).toBe('disco');
    expect(lerArquivo('NotaFiscal_8812.pdf').risco).toBe('documento');
  });
});
