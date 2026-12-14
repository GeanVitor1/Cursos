/** Captura de pacotes do notebook da Ana (192.168.1.25) e o filtro, no estilo do Wireshark, usados pela cena rede-captura. */

export interface PacoteCapturado {
  readonly n: number;
  readonly tempo: string;
  readonly origem: string;
  readonly destino: string;
  readonly proto: 'DNS' | 'TCP' | 'TLS' | 'ARP' | 'ICMP' | 'SMB2' | 'HTTP';
  readonly info: string;
  readonly mac: readonly [string, string];
  readonly ip?: readonly [string, string];
  readonly transporte?: { readonly tipo: 'TCP' | 'UDP'; readonly de: number; readonly para: number; readonly extra?: string };
  /** O que a aplicação manda, linha a linha (null: protegido por criptografia). */
  readonly conteudo: readonly string[] | null;
}

const ANA = '192.168.1.25';
const MAC_ANA = '3c:52:82:1a:9e:25';
const MAC_RT = '00:1d:aa:10:01:01';

export const CAPTURA: readonly PacoteCapturado[] = [
  { n: 1, tempo: '0.000', origem: ANA, destino: '192.168.1.1', proto: 'DNS', info: 'Pergunta: portal.daten.com.br', mac: [MAC_ANA, MAC_RT], ip: [ANA, '192.168.1.1'], transporte: { tipo: 'UDP', de: 51022, para: 53 }, conteudo: ['Qual o endereço de portal.daten.com.br?'] },
  { n: 2, tempo: '0.012', origem: '192.168.1.1', destino: ANA, proto: 'DNS', info: 'Resposta: 200.150.10.20', mac: [MAC_RT, MAC_ANA], ip: ['192.168.1.1', ANA], transporte: { tipo: 'UDP', de: 53, para: 51022 }, conteudo: ['portal.daten.com.br = 200.150.10.20'] },
  { n: 3, tempo: '0.015', origem: ANA, destino: '200.150.10.20', proto: 'TCP', info: '52144 → 443 [SYN]', mac: [MAC_ANA, MAC_RT], ip: [ANA, '200.150.10.20'], transporte: { tipo: 'TCP', de: 52144, para: 443, extra: 'SYN: quero conversar' }, conteudo: [] },
  { n: 4, tempo: '0.031', origem: '200.150.10.20', destino: ANA, proto: 'TCP', info: '443 → 52144 [SYN, ACK]', mac: [MAC_RT, MAC_ANA], ip: ['200.150.10.20', ANA], transporte: { tipo: 'TCP', de: 443, para: 52144, extra: 'SYN, ACK: pode falar' }, conteudo: [] },
  { n: 5, tempo: '0.031', origem: ANA, destino: '200.150.10.20', proto: 'TCP', info: '52144 → 443 [ACK]', mac: [MAC_ANA, MAC_RT], ip: [ANA, '200.150.10.20'], transporte: { tipo: 'TCP', de: 52144, para: 443, extra: 'ACK: combinado' }, conteudo: [] },
  { n: 6, tempo: '0.032', origem: ANA, destino: '200.150.10.20', proto: 'TLS', info: 'Client Hello (portal.daten.com.br)', mac: [MAC_ANA, MAC_RT], ip: [ANA, '200.150.10.20'], transporte: { tipo: 'TCP', de: 52144, para: 443 }, conteudo: ['Olá, quero falar com portal.daten.com.br', 'Sei usar estas criptografias: ...'] },
  { n: 7, tempo: '0.050', origem: '200.150.10.20', destino: ANA, proto: 'TLS', info: 'Server Hello, Certificate', mac: [MAC_RT, MAC_ANA], ip: ['200.150.10.20', ANA], transporte: { tipo: 'TCP', de: 443, para: 52144 }, conteudo: ['Combinado. Este é o meu certificado: *.daten.com.br'] },
  { n: 8, tempo: '0.071', origem: ANA, destino: '200.150.10.20', proto: 'TLS', info: 'Dados protegidos', mac: [MAC_ANA, MAC_RT], ip: [ANA, '200.150.10.20'], transporte: { tipo: 'TCP', de: 52144, para: 443 }, conteudo: null },
  { n: 9, tempo: '0.902', origem: MAC_ANA, destino: 'todos', proto: 'ARP', info: 'Quem tem 192.168.1.1? Responda para 192.168.1.25', mac: [MAC_ANA, 'ff:ff:ff:ff:ff:ff'], conteudo: ['Quem tem 192.168.1.1?'] },
  { n: 10, tempo: '0.903', origem: MAC_RT, destino: MAC_ANA, proto: 'ARP', info: '192.168.1.1 está em 00:1d:aa:10:01:01', mac: [MAC_RT, MAC_ANA], conteudo: ['192.168.1.1 está em 00:1d:aa:10:01:01'] },
  { n: 11, tempo: '1.050', origem: ANA, destino: '10.0.0.20', proto: 'ICMP', info: 'Ping: pedido de eco', mac: [MAC_ANA, MAC_RT], ip: [ANA, '10.0.0.20'], conteudo: ['Pedido de eco'] },
  { n: 12, tempo: '1.051', origem: '10.0.0.20', destino: ANA, proto: 'ICMP', info: 'Ping: resposta de eco', mac: [MAC_RT, MAC_ANA], ip: ['10.0.0.20', ANA], conteudo: ['Resposta de eco'] },
  { n: 13, tempo: '1.320', origem: ANA, destino: '10.0.0.20', proto: 'SMB2', info: 'Abrir \\\\arquivos\\Compras', mac: [MAC_ANA, MAC_RT], ip: [ANA, '10.0.0.20'], transporte: { tipo: 'TCP', de: 52190, para: 445 }, conteudo: ['Abrir a pasta Compras'] },
  { n: 14, tempo: '1.322', origem: '10.0.0.20', destino: ANA, proto: 'SMB2', info: 'Resposta: pasta aberta', mac: [MAC_RT, MAC_ANA], ip: ['10.0.0.20', ANA], transporte: { tipo: 'TCP', de: 445, para: 52190 }, conteudo: ['Pasta aberta: 14 arquivos'] },
  { n: 15, tempo: '2.204', origem: ANA, destino: '10.0.0.30', proto: 'HTTP', info: 'POST /login', mac: [MAC_ANA, MAC_RT], ip: [ANA, '10.0.0.30'], transporte: { tipo: 'TCP', de: 52201, para: 80 }, conteudo: ['POST /login HTTP/1.1', 'Host: ponto.daten.local', '', 'usuario=ana.lima&senha=Verao2026'] },
  { n: 16, tempo: '2.210', origem: '10.0.0.30', destino: ANA, proto: 'HTTP', info: '200 OK', mac: [MAC_RT, MAC_ANA], ip: ['10.0.0.30', ANA], transporte: { tipo: 'TCP', de: 80, para: 52201 }, conteudo: ['HTTP/1.1 200 OK', 'Bem-vinda, Ana'] },
];

type Teste = (p: PacoteCapturado) => boolean;

function termo(t: string): Teste | null {
  const s = t.trim().toLowerCase();
  const protos: Record<string, Teste> = {
    dns: (p) => p.proto === 'DNS', arp: (p) => p.proto === 'ARP', icmp: (p) => p.proto === 'ICMP', http: (p) => p.proto === 'HTTP',
    tls: (p) => p.proto === 'TLS', smb: (p) => p.proto === 'SMB2', smb2: (p) => p.proto === 'SMB2',
    tcp: (p) => p.transporte?.tipo === 'TCP', udp: (p) => p.transporte?.tipo === 'UDP', ip: (p) => !!p.ip,
  };
  if (protos[s]) return protos[s];
  const m = /^(ip\.addr|ip\.src|ip\.dst|tcp\.port|udp\.port|tcp\.srcport|tcp\.dstport)\s*(==|eq)\s*([\w.]+)$/.exec(s);
  if (!m) return null;
  const [, campo, , valor] = m;
  if (campo.startsWith('ip.')) {
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(valor)) return null;
    if (campo === 'ip.src') return (p) => p.ip?.[0] === valor;
    if (campo === 'ip.dst') return (p) => p.ip?.[1] === valor;
    return (p) => p.ip?.[0] === valor || p.ip?.[1] === valor;
  }
  const n = Number(valor);
  if (!Number.isInteger(n)) return null;
  const tipo = campo.startsWith('tcp') ? 'TCP' : 'UDP';
  if (campo === 'tcp.srcport') return (p) => p.transporte?.tipo === 'TCP' && p.transporte.de === n;
  if (campo === 'tcp.dstport') return (p) => p.transporte?.tipo === 'TCP' && p.transporte.para === n;
  return (p) => p.transporte?.tipo === tipo && (p.transporte.de === n || p.transporte.para === n);
}

/**
 * Lê um filtro como os do Wireshark: nomes de protocolo (dns, tcp...), ip.addr/ip.src/ip.dst == IP,
 * tcp.port/udp.port == número, unidos por and/&& e or/||. Vazio mostra tudo; inválido devolve null.
 */
export function lerFiltro(texto: string): Teste | null {
  const s = String(texto ?? '').trim();
  if (!s) return () => true;
  const ou = s.split(/\s+(?:or)\s+|\s*\|\|\s*/i);
  const grupos: Teste[][] = [];
  for (const g of ou) {
    const partes = g.split(/\s+(?:and)\s+|\s*&&\s*/i);
    const ts = partes.map(termo);
    if (ts.some((t) => t === null)) return null;
    grupos.push(ts as Teste[]);
  }
  return (p) => grupos.some((g) => g.every((t) => t(p)));
}

/** Os números dos pacotes que passam no filtro (null se o filtro for inválido). */
export function filtrar(texto: string, pacotes: readonly PacoteCapturado[] = CAPTURA): readonly number[] | null {
  const f = lerFiltro(texto);
  return f ? pacotes.filter(f).map((p) => p.n) : null;
}
