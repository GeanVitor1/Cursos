/**
 * Lógica da cena "rede-conversa" (sem Angular, testável): o estado de cada aparelho num passo é o acumulado dos
 * passos anteriores (estado, papel, nota, tela e os itens da pasta), como numa história que avança.
 */
export type EstadoAparelho = 'normal' | 'ativo' | 'ok' | 'erro' | 'alerta' | 'bloqueado' | 'desligado' | 'risco';

export interface TelaAparelho {
  /** planilha | navegador | pasta | video | documento | chamado | terminal | mensagem | vazia */
  readonly app?: string;
  readonly titulo?: string;
  /** Endereço na barra do navegador ou caminho da pasta. */
  readonly endereco?: string;
  readonly linhas?: readonly string[];
}

export interface PassoConversa {
  readonly texto?: string;
  readonly destaque?: string | readonly string[];
  readonly mensagens?: readonly MensagemConversa[];
  readonly estados?: Readonly<Record<string, string>>;
  readonly papeis?: Readonly<Record<string, string>>;
  readonly notas?: Readonly<Record<string, string>>;
  readonly telas?: Readonly<Record<string, TelaAparelho>>;
  /** Itens que entram na pasta/lista do aparelho neste passo. */
  readonly itens?: Readonly<Record<string, string | readonly string[]>>;
  /** Ligações que ficam cortadas a partir deste passo ("a>b": cabo rompido, porta bloqueada). */
  readonly cortes?: readonly string[];
  /** Ligações cortadas antes que voltam a funcionar neste passo. */
  readonly religar?: readonly string[];
}

export interface MensagemConversa {
  readonly de: string;
  readonly para: string;
  readonly rotulo?: string;
  /** xlsx, pdf, mp4, docx, pagina, pedido, resposta, ping, cadeado, embaralhado, erro, dados */
  readonly tipo?: string;
  readonly tamanho?: string;
  readonly tom?: string;
  /** Meio do fio desenhado só para esta mensagem (quando não há ligação declarada). */
  readonly meio?: string;
}

export interface EstadoAcumulado {
  readonly estados: Record<string, EstadoAparelho>;
  readonly papeis: Record<string, string>;
  readonly notas: Record<string, string>;
  readonly telas: Record<string, TelaAparelho>;
  readonly itens: Record<string, string[]>;
  /** Itens que entraram exatamente no passo atual (para piscar). */
  readonly novos: Record<string, string[]>;
  /** Ligações cortadas, pela chave sem direção ("a|b"). */
  readonly cortes: string[];
}

const ESTADOS: readonly EstadoAparelho[] = ['normal', 'ativo', 'ok', 'erro', 'alerta', 'bloqueado', 'desligado', 'risco'];

export function estadoValido(v: unknown): EstadoAparelho {
  return ESTADOS.includes(v as EstadoAparelho) ? (v as EstadoAparelho) : 'normal';
}

export function acumular(
  iniciais: readonly { id: string; estado?: string; papel?: string; nota?: string; tela?: TelaAparelho; itens?: readonly string[] }[],
  passos: readonly PassoConversa[],
  ate: number,
): EstadoAcumulado {
  const r: EstadoAcumulado = { estados: {}, papeis: {}, notas: {}, telas: {}, itens: {}, novos: {}, cortes: [] };
  const cortes = new Set<string>();
  for (const a of iniciais) {
    r.estados[a.id] = estadoValido(a.estado);
    if (a.papel) r.papeis[a.id] = a.papel;
    if (a.nota) r.notas[a.id] = a.nota;
    if (a.tela) r.telas[a.id] = a.tela;
    r.itens[a.id] = [...(a.itens ?? [])];
  }
  for (let i = 0; i <= ate && i < passos.length; i++) {
    const p = passos[i] ?? {};
    for (const [k, v] of Object.entries(p.estados ?? {})) r.estados[k] = estadoValido(v);
    for (const [k, v] of Object.entries(p.papeis ?? {})) r.papeis[k] = v;
    for (const [k, v] of Object.entries(p.notas ?? {})) r.notas[k] = v;
    for (const [k, v] of Object.entries(p.telas ?? {})) r.telas[k] = v;
    for (const [k, v] of Object.entries(p.itens ?? {})) {
      const lista = typeof v === 'string' ? [v] : [...v];
      r.itens[k] = [...(r.itens[k] ?? []).filter((x) => !lista.includes(x)), ...lista];
      if (i === ate) r.novos[k] = lista;
    }
    for (const c of p.cortes ?? []) cortes.add(chaveDeCorte(c));
    for (const c of p.religar ?? []) cortes.delete(chaveDeCorte(c));
  }
  r.cortes.push(...cortes);
  return r;
}

/** "a>b" (ou "a|b") vira a chave sem direção "a|b". */
export function chaveDeCorte(c: string): string {
  return String(c).split(/[>|]/).map((x) => x.trim()).sort().join("|");
}

/** Ícone e cor do cartão que viaja, pelo tipo (ou pela extensão do rótulo). */
export function estiloDaMensagem(m: MensagemConversa): { tipo: string; sigla: string; cor: string } {
  const ext = (m.rotulo ?? '').match(/\.([a-z0-9]{2,4})$/i)?.[1]?.toLowerCase();
  const tipo = (m.tipo ?? ext ?? 'dados').toLowerCase();
  const tabela: Record<string, { sigla: string; cor: string }> = {
    xlsx: { sigla: 'X', cor: '#16a34a' }, csv: { sigla: 'X', cor: '#16a34a' },
    pdf: { sigla: 'PDF', cor: '#dc2626' }, docx: { sigla: 'W', cor: '#2563eb' }, mp4: { sigla: '▶', cor: '#9333ea' },
    jpg: { sigla: 'IMG', cor: '#db2777' }, png: { sigla: 'IMG', cor: '#db2777' },
    pagina: { sigla: '</>', cor: '#0ea5e9' }, pedido: { sigla: '?', cor: '#2563eb' }, resposta: { sigla: '✓', cor: '#16a34a' },
    ping: { sigla: '•', cor: '#0891b2' }, cadeado: { sigla: '🔒', cor: '#16a34a' }, embaralhado: { sigla: '#', cor: '#64748b' },
    erro: { sigla: '!', cor: '#dc2626' }, dados: { sigla: '01', cor: '#6366f1' }, chamado: { sigla: '#', cor: '#f59e0b' }, json: { sigla: '{ }', cor: '#7c3aed' }, cookie: { sigla: '◐', cor: '#b45309' }, certificado: { sigla: '✓', cor: '#0d9488' },
  };
  const e = tabela[tipo] ?? tabela['dados'];
  return { tipo, ...e };
}

/** Cor de identidade nomeada (as mesmas do sql-servidor e da planilha-conflito). */
export const CORES: Readonly<Record<string, string>> = {
  azul: '#3b82f6', verde: '#10b981', laranja: '#f59e0b', roxo: '#a855f7', vermelho: '#ef4444', teal: '#14b8a6',
  indigo: '#6366f1', rosa: '#ec4899', ciano: '#06b6d4', cinza: '#64748b', ambar: '#d97706',
};

export function corDe(v: unknown, padrao: string): string {
  if (typeof v !== 'string' || !v) return padrao;
  return CORES[v] ?? (/^#[0-9a-f]{3,8}$/i.test(v) ? v : padrao);
}
