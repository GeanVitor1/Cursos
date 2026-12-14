/**
 * Leitura de endereços (link ou e-mail) como uma pessoa treinada lê: o dono é quem está colado no final.
 * Usado pelas cenas de segurança (caixa-email, leitor-dominio, cofre-senhas). Sem rede: só texto.
 */

/** Terminações com duas partes (o dono é o nome logo antes delas). Lista curta, suficiente para as aulas. */
const SUFIXOS_DUPLOS = new Set([
  'com.br', 'net.br', 'org.br', 'gov.br', 'edu.br', 'ind.br', 'art.br', 'blog.br', 'app.br', 'tec.br', 'eco.br', 'emp.br',
  'co.uk', 'org.uk', 'gov.uk', 'ac.uk', 'com.ar', 'com.mx', 'com.co', 'com.pt', 'com.au', 'co.jp', 'co.za',
]);

/** Um endereço desmontado nas partes que importam para saber quem é o dono. */
export interface EnderecoLido {
  /** Texto original (sem espaços nas pontas). */
  readonly original: string;
  readonly tipo: 'link' | 'email' | 'dominio';
  /** `https://`, `http://` ou vazio. */
  readonly protocolo: string;
  /** Parte antes da @ num e-mail (`suporte@`), vazia num link. */
  readonly usuario: string;
  /** Nome completo do servidor: `www.daten.com.br.acesso-rapido.net`. */
  readonly host: string;
  /** O que o dono inventou à vontade, antes do domínio dele: `www.daten.com.br.` (com o ponto final). */
  readonly decoracao: string;
  /** Nome registrado, sem a terminação: `acesso-rapido`. */
  readonly nome: string;
  /** Terminação: `net`, `com.br`. */
  readonly terminacao: string;
  /** Domínio do dono (nome + terminação): `acesso-rapido.net`. */
  readonly dono: string;
  /** Caminho, consulta e âncora depois do host (`/login?x=1`). */
  readonly caminho: string;
  /** Porta, se houver (`:8443`). */
  readonly porta: string;
  /** Verdadeiro quando não deu para achar um domínio (texto sem ponto, IP...). */
  readonly invalido: boolean;
}

/** Desmonta um link (`https://a.b.com/x`), um e-mail (`nome@a.b.com`) ou um domínio solto (`a.b.com`). */
export function lerEndereco(texto: string): EnderecoLido {
  const original = (texto ?? '').trim();
  let resto = original;
  let protocolo = '';
  let usuario = '';
  let tipo: EnderecoLido['tipo'] = 'dominio';

  const prot = /^([a-z][a-z0-9+.-]*:\/\/)/i.exec(resto);
  if (prot) {
    protocolo = prot[1];
    resto = resto.slice(protocolo.length);
    tipo = 'link';
  }

  // E-mail: a @ antes de qualquer barra. Num link, "usuario@host" também existe (truque antigo): tratamos igual.
  const barra = resto.search(/[/?#]/);
  const ateBarra = barra < 0 ? resto : resto.slice(0, barra);
  const arroba = ateBarra.lastIndexOf('@');
  if (arroba >= 0) {
    usuario = resto.slice(0, arroba + 1);
    resto = resto.slice(arroba + 1);
    if (!protocolo) tipo = 'email';
  }

  const fim = resto.search(/[/?#]/);
  let hostPorta = fim < 0 ? resto : resto.slice(0, fim);
  const caminho = fim < 0 ? '' : resto.slice(fim);
  if (!protocolo && caminho) tipo = 'link';

  let porta = '';
  const p = /:(\d+)$/.exec(hostPorta);
  if (p) {
    porta = p[0];
    hostPorta = hostPorta.slice(0, -porta.length);
  }
  const host = hostPorta.replace(/\.$/, '');
  const partes = host.toLowerCase().split('.').filter((x) => x.length > 0);

  if (partes.length < 2 || /^\d+$/.test(partes[partes.length - 1])) {
    return { original, tipo, protocolo, usuario, host, decoracao: '', nome: host, terminacao: '', dono: host, caminho, porta, invalido: true };
  }

  const duas = partes.slice(-2).join('.');
  const nTerm = SUFIXOS_DUPLOS.has(duas) && partes.length >= 3 ? 2 : 1;
  const terminacao = partes.slice(-nTerm).join('.');
  const nome = partes[partes.length - nTerm - 1];
  const dono = `${nome}.${terminacao}`;
  // Decoração preserva o texto original (maiúsculas incluídas) até o início do dono.
  const decoracao = host.slice(0, Math.max(0, host.length - dono.length));
  return { original, tipo, protocolo, usuario, host, decoracao, nome, terminacao, dono, caminho, porta, invalido: false };
}

/** Domínio do dono (`acesso-rapido.net`), em minúsculas. Texto vazio quando não deu para ler. */
export function donoDe(texto: string): string {
  const l = lerEndereco(texto);
  return l.invalido ? '' : l.dono.toLowerCase();
}

/** O endereço pertence ao domínio oficial? Vale para o próprio domínio e para qualquer subdomínio dele. */
export function pertenceA(texto: string, oficial: string): boolean {
  const dono = donoDe(texto);
  const of = donoDe(oficial);
  return dono !== '' && dono === of;
}

/** Uma posição da comparação letra a letra entre o domínio visto e o oficial. */
export interface LetraComparada {
  readonly visto: string;
  readonly oficial: string;
  readonly igual: boolean;
}

/**
 * Alinha dois textos letra a letra (distância de edição) para mostrar exatamente onde o sósia difere do oficial:
 * `datem` × `daten` marca só o m; `daten.com` × `daten.com.br` marca o `.br` que falta.
 */
export function compararLetras(visto: string, oficial: string): LetraComparada[] {
  const a = [...visto.toLowerCase()];
  const b = [...oficial.toLowerCase()];
  const n = a.length;
  const m = b.length;
  const d: number[][] = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  const saida: LetraComparada[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) {
      saida.push({ visto: a[i - 1], oficial: b[j - 1], igual: a[i - 1] === b[j - 1] });
      i--;
      j--;
    } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
      saida.push({ visto: a[i - 1], oficial: '', igual: false });
      i--;
    } else {
      saida.push({ visto: '', oficial: b[j - 1], igual: false });
      j--;
    }
  }
  return saida.reverse();
}

/** Arquivo desmontado: o nome que o Windows mostra com as extensões ocultas e a extensão que manda de verdade. */
export interface ArquivoLido {
  readonly nome: string;
  /** Última extensão, em minúsculas e sem ponto (`exe`). */
  readonly extensao: string;
  /** O que aparece com "ocultar extensões de tipos conhecidos": `boleto.pdf` para `boleto.pdf.exe`. */
  readonly aparente: string;
  /** Extensão que o nome aparente sugere (`pdf`), se houver uma segunda. */
  readonly disfarce: string;
  readonly risco: 'programa' | 'pagina' | 'macro' | 'compactado' | 'disco' | 'documento';
}

const PROGRAMAS = new Set(['exe', 'scr', 'com', 'bat', 'cmd', 'msi', 'js', 'vbs', 'ps1', 'jar', 'lnk', 'hta', 'wsf', 'cpl', 'pif']);
const PAGINAS = new Set(['html', 'htm', 'shtml', 'svg', 'xhtml']);
const MACROS = new Set(['docm', 'xlsm', 'pptm', 'dotm', 'xlam']);
const COMPACTADOS = new Set(['zip', 'rar', '7z', 'gz', 'tar']);
const DISCOS = new Set(['iso', 'img', 'vhd', 'vhdx']);

/** Lê um nome de arquivo e diz o que ele é de verdade. */
export function lerArquivo(nome: string): ArquivoLido {
  const limpo = (nome ?? '').trim();
  const partes = limpo.split('.');
  const extensao = partes.length > 1 ? partes[partes.length - 1].toLowerCase() : '';
  const aparente = partes.length > 1 ? partes.slice(0, -1).join('.') : limpo;
  const disfarce = partes.length > 2 ? partes[partes.length - 2].toLowerCase() : '';
  const risco: ArquivoLido['risco'] = PROGRAMAS.has(extensao) ? 'programa'
    : PAGINAS.has(extensao) ? 'pagina'
    : MACROS.has(extensao) ? 'macro'
    : COMPACTADOS.has(extensao) ? 'compactado'
    : DISCOS.has(extensao) ? 'disco'
    : 'documento';
  return { nome: limpo, extensao, aparente, disfarce, risco };
}
