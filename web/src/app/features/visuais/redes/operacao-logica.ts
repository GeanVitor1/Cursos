/** Lógica das cenas do nível 7 (operação, nuvem e automação): monitor, diagnóstico, nuvem e automação. */

// ---------- monitor ----------

/** Uso da ligação de 100 Mbps da filial, em Mbps, hora a hora (0h a 23h). */
export const USO_POR_HORA: readonly number[] = [3, 2, 2, 2, 2, 3, 8, 22, 48, 62, 66, 64, 52, 60, 65, 63, 58, 70, 96, 94, 40, 18, 8, 4];

/** Horas em que o uso passa do limite (em % da ligação de 100 Mbps). */
export function horasEmAlerta(uso: readonly number[], limitePct: number): number[] {
  return uso.flatMap((u, h) => (u >= limitePct ? [h] : []));
}

export interface Conversa {
  readonly id: string;
  readonly origem: string;
  readonly quem: string;
  readonly destino: string;
  readonly onde: string;
  readonly porta: string;
  readonly mb: number;
}

/** O que passou pela ligação da filial em 5 minutos, às 18h. */
export const CONVERSAS: readonly Conversa[] = [
  { id: 'f1', origem: '10.0.0.12', quem: 'Ana', destino: '52.97.10.8', onde: 'e-mail na nuvem', porta: '443', mb: 18 },
  { id: 'f2', origem: '10.0.0.50', quem: 'servidor de backup', destino: '10.1.0.50', onde: 'matriz', porta: '445', mb: 3400 },
  { id: 'f3', origem: '10.0.0.37', quem: 'Bruno', destino: '142.250.0.10', onde: 'site de vídeos', porta: '443', mb: 420 },
  { id: 'f4', origem: '10.0.0.80', quem: 'telefone da Carla', destino: '10.1.0.80', onde: 'matriz', porta: '5060', mb: 2 },
  { id: 'f5', origem: '10.0.0.21', quem: 'caixa', destino: '10.1.0.40', onde: 'ERP', porta: '1433', mb: 35 },
  { id: 'f6', origem: '10.0.0.12', quem: 'Ana', destino: '10.1.0.20', onde: 'arquivos', porta: '445', mb: 60 },
];

export function maiorConversa(lista: readonly Conversa[]): Conversa {
  return lista.reduce((a, b) => (b.mb > a.mb ? b : a));
}

// ---------- diagnóstico ----------

export type CasoDiagnostico = 'dhcp' | 'dns';
export type IdTeste = 'cabo' | 'ipconfig' | 'gateway' | 'ip' | 'nome' | 'erp';
export type IdCausa = 'cabo' | 'dhcp' | 'dns' | 'servidor' | 'firewall';

export interface Teste {
  readonly id: IdTeste;
  readonly nome: string;
  readonly camada: string;
}
export const TESTES: readonly Teste[] = [
  { id: 'cabo', nome: 'Olhar o cabo e a luz da placa', camada: 'O cabo' },
  { id: 'ipconfig', nome: 'Ver o endereço (ipconfig)', camada: 'O endereço' },
  { id: 'gateway', nome: 'Ping no roteador, 10.0.0.1', camada: 'A rede local' },
  { id: 'ip', nome: 'Ping no servidor do ERP, 10.1.0.40', camada: 'Até o servidor' },
  { id: 'nome', nome: 'Ping pelo nome, erp.daten.local', camada: 'O nome' },
  { id: 'erp', nome: 'Abrir o ERP no navegador', camada: 'O sistema' },
];

export interface ResultadoTeste { readonly ok: boolean; readonly texto: string; }

const RESULTADOS: Record<CasoDiagnostico, Record<IdTeste, ResultadoTeste>> = {
  dhcp: {
    cabo: { ok: true, texto: 'O cabo está encaixado e a luz da placa pisca verde.' },
    ipconfig: { ok: false, texto: 'Endereço 169.254.33.7, sem roteador padrão.' },
    gateway: { ok: false, texto: 'Falha geral: o computador não tem rota para 10.0.0.1.' },
    ip: { ok: false, texto: 'Falha geral: o computador não tem rota para 10.1.0.40.' },
    nome: { ok: false, texto: 'Não foi possível encontrar erp.daten.local.' },
    erp: { ok: false, texto: 'O navegador mostra: não é possível acessar esse site.' },
  },
  dns: {
    cabo: { ok: true, texto: 'O cabo está encaixado e a luz da placa pisca verde.' },
    ipconfig: { ok: true, texto: 'Endereço 10.0.0.12, roteador padrão 10.0.0.1.' },
    gateway: { ok: true, texto: 'Resposta de 10.0.0.1: tempo 1 ms.' },
    ip: { ok: true, texto: 'Resposta de 10.1.0.40: tempo 12 ms.' },
    nome: { ok: false, texto: 'Não foi possível encontrar erp.daten.local.' },
    erp: { ok: false, texto: 'O navegador mostra: não é possível acessar esse site.' },
  },
};

export function resultadoDoTeste(caso: CasoDiagnostico, teste: IdTeste): ResultadoTeste {
  return RESULTADOS[caso][teste];
}

export const CAUSAS: readonly { id: IdCausa; nome: string }[] = [
  { id: 'cabo', nome: 'Cabo solto ou placa de rede com defeito' },
  { id: 'dhcp', nome: 'O computador não recebeu endereço do DHCP' },
  { id: 'dns', nome: 'O DNS não está achando o nome do ERP' },
  { id: 'servidor', nome: 'O servidor do ERP está fora do ar' },
  { id: 'firewall', nome: 'O firewall está bloqueando o ERP' },
];

export const CAUSA_CERTA: Record<CasoDiagnostico, IdCausa> = { dhcp: 'dhcp', dns: 'dns' };

/** Os testes que provam a causa: o primeiro que falha, de baixo para cima, e o que confirma. */
export const PROVA: Record<CasoDiagnostico, readonly IdTeste[]> = { dhcp: ['ipconfig'], dns: ['ip', 'nome'] };

/** O primeiro teste que falha, na ordem das camadas (de baixo para cima). */
export function primeiraFalha(caso: CasoDiagnostico): IdTeste | null {
  return TESTES.find((t) => !RESULTADOS[caso][t.id].ok)?.id ?? null;
}

// ---------- nuvem ----------

export type SubRede = 'publica' | 'privada';
export type IdRecurso = 'balanceador' | 'site' | 'banco';
export const SUBREDE_CERTA: Record<IdRecurso, SubRede> = { balanceador: 'publica', site: 'privada', banco: 'privada' };

export function conferirSubredes(escolha: Readonly<Record<IdRecurso, SubRede>>): IdRecurso[] {
  return (Object.keys(SUBREDE_CERTA) as IdRecurso[]).filter((r) => escolha[r] !== SUBREDE_CERTA[r]);
}

export interface OpcaoGrupo { readonly id: string; readonly texto: string; readonly certa?: boolean; readonly porque: string; }
export const GRUPOS: Record<IdRecurso, readonly OpcaoGrupo[]> = {
  balanceador: [
    { id: 'net443', texto: 'Internet, porta 443', certa: true, porque: 'Os clientes chegam ao site pela 443, e só por ela.' },
    { id: 'ninguem', texto: 'Ninguém', porque: 'Sem nenhuma entrada, nenhum cliente consegue abrir o site.' },
    { id: 'tudo', texto: 'Qualquer um, qualquer porta', porque: 'Abre todas as portas do balanceador para a internet inteira.' },
  ],
  site: [
    { id: 'lb', texto: 'Só o grupo do balanceador, porta 443', certa: true, porque: 'Os pedidos chegam sempre pelo balanceador; ninguém mais precisa falar direto com os servidores.' },
    { id: 'net443', texto: 'Internet, porta 443', porque: 'Os servidores ficariam alcançáveis direto, sem passar pelo balanceador.' },
    { id: 'tudo', texto: 'Qualquer um, qualquer porta', porque: 'Qualquer um poderia tentar qualquer serviço dos servidores.' },
  ],
  banco: [
    { id: 'site', texto: 'Só o grupo dos servidores do site, porta 1433', certa: true, porque: 'Só quem usa o banco fala com ele, e só na porta do banco.' },
    { id: 'rede', texto: 'Toda a rede da nuvem, porta 1433', porque: 'Qualquer servidor da rede, até o balanceador, poderia tentar o banco.' },
    { id: 'net1433', texto: 'Internet, porta 1433', porque: 'Qualquer um na internet poderia tentar senhas no banco.' },
  ],
};

export function conferirGrupos(escolha: Readonly<Partial<Record<IdRecurso, string>>>): IdRecurso[] {
  return (Object.keys(GRUPOS) as IdRecurso[]).filter((r) => !GRUPOS[r].find((o) => o.id === escolha[r])?.certa);
}

// ---------- automação ----------

export const SWITCHES: readonly { nome: string; ip: string }[] = Array.from({ length: 30 }, (_, i) => ({
  nome: 'sw-' + String(i + 1).padStart(2, '0'),
  ip: '10.0.10.' + (11 + i),
}));
export const NTP_NOVO = '10.0.0.6';
/** O switch que não responde na primeira vez (estava reiniciando). */
export const SWITCH_INSTAVEL = 'sw-17';

export function ipValido(texto: string): boolean {
  const p = texto.trim().split('.');
  return p.length === 4 && p.every((x) => /^\d{1,3}$/.test(x) && Number(x) <= 255);
}

export type ResultadoNtp = 'ok' | 'sem-resposta' | 'invalido';
export function testarNtp(endereco: string): ResultadoNtp {
  if (!ipValido(endereco)) return 'invalido';
  return endereco.trim() === NTP_NOVO ? 'ok' : 'sem-resposta';
}

/** Aplica nos switches pedidos; o instável falha só na primeira tentativa. */
export function aplicarEm(nomes: readonly string[], tentativa: number): Record<string, boolean> {
  return Object.fromEntries(nomes.map((n) => [n, !(n === SWITCH_INSTAVEL && tentativa === 1)]));
}
