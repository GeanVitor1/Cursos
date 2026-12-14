// Tudo o que é seu (progresso, provas, XP, conquistas, tempo de estudo) fica no localStorage deste navegador.
// É o papel que o banco tinha na versão com servidor. Exportar/importar o arquivo leva o estudo para outro aparelho.

export type OrigemAtribuicao = 'EscolhaPropria';

export interface Atribuicao {
  id: string;
  trilhaId: string;
  /** Só um curso da formação (avulso); null = a formação inteira. */
  cursoId: string | null;
  origem: OrigemAtribuicao;
  atribuidaEm: string;
  concluidaEm: string | null;
  concluidaAntesEm: string | null;
  removidaEm: string | null;
}

export interface ProgressoTela {
  ordem: number;
  vistaEm: string | null;
  percentualAssistido: number | null;
  resposta: string | null;
  acertou: boolean | null;
  tentativas: number;
}

export interface Progresso {
  cursoId: string;
  versao: string;
  totalTelas: number;
  telaAtual: number;
  maiorLiberada: number;
  exigeProva: boolean;
  iniciadoEm: string;
  atualizadoEm: string;
  concluidoEm: string | null;
  telas: ProgressoTela[];
}

export interface Conclusao {
  cursoId: string;
  versao: string;
  concluidaEm: string;
  arquivadaEm: string | null;
}

export interface RespostaProva {
  ordem: number;
  questaoId: string;
  topico: string;
  alternativas: string[];
  escolhida: string | null;
  correta: boolean | null;
}

export interface TentativaProva {
  id: string;
  cursoId: string;
  versao: string;
  numero: number;
  notaMinima: number;
  iniciadaEm: string;
  entregueEm: string | null;
  nota: number | null;
  aprovada: boolean | null;
  acertos: number;
  respostas: RespostaProva[];
}

export type MotivoXp = 'curso' | 'trilha' | 'missao';

export interface EventoXp {
  motivo: MotivoXp;
  referencia: string;
  pontos: number;
  descricao: string;
  em: string;
}

export interface Certificado {
  id: string;
  codigo: string;
  trilhaId: string;
  trilha: string;
  nomePessoa: string;
  cargaMinutos: number;
  concluidaEm: string;
  emitidoEm: string;
}

export interface Estado {
  versao: 1;
  nome: string;
  atribuicoes: Atribuicao[];
  progressos: Record<string, Progresso>;
  conclusoes: Conclusao[];
  tentativas: TentativaProva[];
  eventosXp: EventoXp[];
  conquistas: Record<string, string>;
  certificados: Certificado[];
  /** Segundos de estudo por dia (aaaa-mm-dd, no fuso do aparelho). */
  segundosPorDia: Record<string, number>;
}

const CHAVE = 'cursos.estado.v1';

function vazio(): Estado {
  return {
    versao: 1,
    nome: 'Estudante',
    atribuicoes: [],
    progressos: {},
    conclusoes: [],
    tentativas: [],
    eventosXp: [],
    conquistas: {},
    certificados: [],
    segundosPorDia: {},
  };
}

let cache: Estado | null = null;

export function ler(): Estado {
  if (cache) return cache;
  try {
    const bruto = localStorage.getItem(CHAVE);
    cache = bruto ? { ...vazio(), ...(JSON.parse(bruto) as Partial<Estado>) } : vazio();
  } catch {
    cache = vazio();
  }
  return cache;
}

export function salvar(): void {
  if (!cache) return;
  try {
    localStorage.setItem(CHAVE, JSON.stringify(cache));
  } catch {
    // Sem espaço ou modo privado: segue em memória até fechar a aba.
  }
}

/** Arquivo para levar o estudo para outro aparelho. */
export function exportar(): string {
  return JSON.stringify(ler(), null, 2);
}

/** Troca todo o estudo deste aparelho pelo do arquivo. Devolve false se o arquivo não for um estudo válido. */
export function importar(json: string): boolean {
  try {
    const e = JSON.parse(json) as Partial<Estado>;
    if (e.versao !== 1 || !Array.isArray(e.atribuicoes) || typeof e.progressos !== 'object') return false;
    cache = { ...vazio(), ...e };
    salvar();
    return true;
  } catch {
    return false;
  }
}

export function agoraIso(): string {
  return new Date().toISOString();
}

/** Dia no fuso do aparelho, aaaa-mm-dd. */
export function dia(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const n = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${n}`;
}

export function novoId(): string {
  return crypto.randomUUID();
}
