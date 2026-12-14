// Como a voz (Antonio, neural da Microsoft) deve ler o texto. Só o áudio muda; a legenda da cena fica igual.
// A voz já fala português e os termos de TI em inglês (firewall, notebook, link) muito bem. O que ela erra:
//   - siglas em maiúsculas lidas como palavra ou grudadas ("equipe de TI" → "equipetí"): aqui viram letra por letra;
//   - endereços, IPs e nomes de código (daten-ti.com, c.Id, pedidos/4471): aqui viram "ponto", "traço", "barra";
//   - comandos do SQL em maiúsculas, que ela tenta soletrar: aqui vão em minúsculas, lidos como palavra;
//   - símbolos (→ × % = > <).
// Para corrigir uma sigla, acrescente em SIGLAS; uma palavra, em PALAVRAS.

const LETRAS = {
  a: 'á', b: 'bê', c: 'cê', d: 'dê', e: 'ê', f: 'éfe', g: 'gê', h: 'agá', i: 'í', j: 'jota', k: 'cá', l: 'éle', m: 'ême',
  n: 'ene', o: 'ó', p: 'pê', q: 'quê', r: 'érre', s: 'ésse', t: 'tê', u: 'u', v: 'vê', w: 'dáblio', x: 'xis', y: 'ípsilon', z: 'zê',
};

/** Siglas lidas letra por letra (as que se leem como palavra, como VLAN, ficam em PALAVRAS). */
const SIGLAS = [
  'TI', 'DNS', 'IIS', 'VPN', 'IP', 'TCP', 'UDP', 'ERP', 'HTTP', 'HTTPS', 'API', 'UF', 'SGBD', 'TTL', 'SMTP', 'FTP', 'SFTP', 'TLS',
  'CDN', 'PDF', 'STP', 'DHCP', 'ARP', 'HTML', 'SMS', 'SNMP', 'NTP', 'MX', 'PK', 'FK', 'NF', 'RH', 'PF', 'PJ', 'CPF', 'CNPJ', 'URL',
  'USB', 'IMAP', 'POP3', 'XML', 'CSV', 'PNG', 'JPG', 'SQL', 'BA', 'PE', 'CE', 'PR', 'AM', 'GO', 'SP', 'RJ', 'MG', 'RS', 'SC', 'ID',
  'OS', 'BR', 'IX', 'MFA', 'PIN', 'QR', 'SSO', 'MAC', 'NAT', 'SSH', 'RDP', 'LAN', 'WAN', 'ISP', 'OTP', 'TOTP', 'SSL', 'CA', 'PC',
];

/** Nomes de tabela e coluna escritos sem acento no código: com acento a voz acerta a sílaba forte. */
const ACENTOS = {
  assistencias: 'Assistências', assistencia: 'Assistência', funcionarios: 'Funcionários', funcionario: 'Funcionário',
  servico: 'Serviço', servicos: 'Serviços', numero: 'Número', posicao: 'Posição', preco: 'Preço', balcao: 'Balcão',
  codigo: 'Código', usuarios: 'Usuários', usuario: 'Usuário', descricao: 'Descrição', salarios: 'Salários', salario: 'Salário',
  endereco: 'Endereço', situacao: 'Situação', avaliacao: 'Avaliação', media: 'Média', minimo: 'Mínimo', maximo: 'Máximo',
};

/** Palavras com leitura própria (qualquer caixa). Chave em minúsculas. */
const PALAVRAS = {
  vlan: 'vê lan', vlans: 'vê lans', id: 'ái dí', ids: 'ái dís', wifi: 'wi-fi',
  kb: 'quilobaites', mb: 'megabaites', gb: 'gigabaites', tb: 'terabaites', ms: 'milissegundos',
  xlsx: 'xis éle ésse xis', xlsm: 'xis éle ésse ême', xls: 'xis éle ésse', docx: 'doc xis', txt: 'tê xis tê', exe: 'ê xis ê',
};

const SIGLA_SET = new Set(SIGLAS);

function soletrar(s) {
  return [...s.toLowerCase()].map((c) => (/\d/.test(c) ? c : (LETRAS[c] ?? c))).join(' ');
}

function palavra(w) {
  const l = w.toLowerCase();
  if (PALAVRAS[l]) return PALAVRAS[l];
  if (ACENTOS[l]) return ACENTOS[l];
  if (w === w.toUpperCase() && SIGLA_SET.has(w)) return soletrar(w);
  // CamelCase de código (ClienteId, ValorTotal, FechadaEm): separa as partes
  if (/^[A-Z]?[a-zà-ú]+(?:[A-Z][a-zà-ú]*)+$/.test(w)) return w.split(/(?=[A-Z])/).map(palavra).join(' ');
  // Palavra em maiúsculas que não é sigla (SELECT, WHERE, URGENTE): em minúsculas, para ser lida como palavra
  if (w.length > 2 && w === w.toUpperCase() && /[AEIOU]/.test(w)) return l;
  // Sigla desconhecida (até 5 letras, sem vogais para ler): soletra
  if (/^[A-Z]{2,5}$/.test(w)) return soletrar(w);
  return w;
}

const SINAIS = { '.': ' ponto ', '/': ' barra ', ':': ' dois pontos ', '@': ' arroba ', '_': ' ', '-': ' traço ' };

/** Converte um "token técnico" (IP, domínio, arquivo, c.Id, pedidos/4471, 10.0.0.25:443) em fala. */
function tecnico(tok) {
  return tok
    .split(/([./:@_-])/)
    .filter((p) => p !== '')
    .map((p) => {
      if (SINAIS[p]) return SINAIS[p];
      if (/^\d+$/.test(p)) return p;
      if (/^[A-Za-z]$/.test(p)) return LETRAS[p.toLowerCase()]; // c.Id → cê ponto ái dí
      if (SIGLA_SET.has(p.toUpperCase()) && p.length <= 3 && !PALAVRAS[p.toLowerCase()]) return soletrar(p); // .com.br → bê érre
      return palavra(p);
    })
    .join(' ');
}

export function paraFala(texto) {
  let t = ` ${texto} `;
  t = t.replace(/https?:\/\//g, '');
  // 4099.00 → 4099 ; 10.870 → 10870 (milhar)
  t = t.replace(/\b(\d+)\.00\b/g, '$1');
  t = t.replace(/(?<![\d.])(\d{1,3})\.(\d{3})(?![\d.])/g, '$1$2');
  // horários: 2h10 → 2 e 10 ; 14h → 14 horas ; 14:02 → 14 e 02
  t = t.replace(/\b(\d{1,2})h(\d{2})\b/g, '$1 e $2').replace(/\b(\d{1,2})h\b/g, '$1 horas');
  t = t.replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b(?![:.\d])/g, '$1 e $2');
  // tokens técnicos com ponto, barra, dois-pontos, arroba ou sublinhado no meio (o hífen só vale dentro deles)
  t = t.replace(/[A-Za-z0-9-]+(?:[./:@_][A-Za-z0-9-]+)+/g, (m) => tecnico(m));
  // números com unidade colada: 84KB
  t = t.replace(/\b(\d+)(KB|MB|GB|TB|ms)\b/g, (_, n, u) => `${n} ${PALAVRAS[u.toLowerCase()]}`);
  // palavras soltas
  t = t.replace(/[A-Za-zÀ-ú][A-Za-zÀ-ú0-9]*/g, (w) => palavra(w));
  // símbolos que a voz não lê bem
  t = t.replace(/\s*→\s*/g, ', ').replace(/\s*×\s*/g, ' vezes ').replace(/%/g, ' por cento').replace(/\s*=\s*/g, ' igual a ');
  t = t.replace(/\s*≠\s*/g, ' diferente de ').replace(/\s*>\s*/g, ' maior que ').replace(/\s*<\s*/g, ' menor que ').replace(/[*#`"“”]/g, '');
  return t.replace(/\s+/g, ' ').trim();
}
