// Conteúdo exportado pelo td-conteudo (tools/conteudo) em public/conteudo/. Só leitura: o site é estático e o
// conteúdo muda quando você roda "dotnet run --project tools/conteudo -- exportar" e publica de novo.

export interface AcademiaJson {
  readonly id: string;
  readonly titulo: string;
  readonly descricao: string | null;
  readonly ordem: number;
}

export interface TrilhaJson {
  readonly id: string;
  readonly titulo: string;
  readonly descricao: string | null;
  readonly academia: string;
  readonly cursos: readonly string[];
}

export interface NivelCompetenciaJson {
  readonly nivel: number;
  readonly titulo: string;
  readonly trilhas: readonly string[];
}

export interface CompetenciaJson {
  readonly id: string;
  readonly titulo: string;
  readonly descricao: string | null;
  readonly ordem: number;
  readonly niveis: readonly NivelCompetenciaJson[];
}

export interface CursoResumoJson {
  readonly id: string;
  readonly titulo: string;
  readonly descricao: string | null;
  readonly duracaoMinutos: number;
  readonly xp: number;
  readonly competencias: readonly string[];
  readonly versao: string;
  readonly temProva: boolean;
  readonly modulos: readonly { readonly titulo: string; readonly telas: number }[];
}

export interface CatalogoJson {
  readonly academias: readonly AcademiaJson[];
  readonly trilhas: readonly TrilhaJson[];
  readonly competencias: readonly CompetenciaJson[];
  readonly cursos: readonly CursoResumoJson[];
}

export type TipoTelaJson = 'texto' | 'video' | 'imagem' | 'documento' | 'questao' | 'simulacao' | 'atividade';

export interface GabaritoQuestao {
  readonly alternativas: readonly { readonly id: string; readonly correta: boolean; readonly explicacao: string | null }[];
}

export interface GabaritoAtividade {
  readonly formato: string;
  readonly dicas: readonly string[];
  readonly explicacao: string;
  readonly solucao: string;
  readonly correta?: string;
  readonly verdadeiro?: boolean;
  readonly lacunas?: readonly (readonly string[])[];
  readonly ordem?: readonly string[];
  readonly pares?: Readonly<Record<string, string>>;
  readonly respostas?: readonly string[];
  readonly linha?: number;
  /** Resposta num idioma (linguagem: en...): a correção ignora pontuação e o tipo de apóstrofo. */
  readonly idioma?: boolean;
}

export interface TelaJson {
  readonly tipo: TipoTelaJson;
  readonly titulo: string;
  readonly conteudo: unknown;
  readonly gabarito: unknown;
  readonly minimoAssistido: number | null;
}

export interface QuestaoAvaliacaoJson {
  readonly id: string;
  readonly topico: string;
  readonly enunciado: unknown;
  readonly alternativas: readonly { readonly id: string; readonly texto: string; readonly correta?: boolean }[];
}

export interface AvaliacaoJson {
  readonly titulo: string;
  readonly notaMinima: number;
  readonly questoesPorTentativa: number;
  readonly embaralharQuestoes: boolean;
  readonly embaralharAlternativas: boolean;
  readonly topicos: readonly { readonly id: string; readonly titulo: string; readonly tela: number | null }[];
  readonly questoes: readonly QuestaoAvaliacaoJson[];
}

export interface CursoJson {
  readonly id: string;
  readonly versao: string;
  readonly regra: 'manter' | 'migrar';
  readonly modulos: readonly { readonly titulo: string; readonly telas: readonly TelaJson[] }[];
  readonly avaliacao: AvaliacaoJson | null;
}

/** Tela com a ordem global no curso (1 = primeira), como o player conta. */
export interface TelaOrdenada extends TelaJson {
  readonly ordem: number;
  readonly modulo: string;
}

let catalogo: Promise<CatalogoJson> | null = null;
const cursos = new Map<string, Promise<CursoJson | null>>();

async function lerJson<T>(url: string): Promise<T | null> {
  const r = await fetch(url, { cache: 'no-cache' });
  return r.ok ? ((await r.json()) as T) : null;
}

export function carregarCatalogo(): Promise<CatalogoJson> {
  catalogo ??= lerJson<CatalogoJson>('/conteudo/catalogo.json').then(
    (c) => c ?? { academias: [], trilhas: [], competencias: [], cursos: [] },
  );
  return catalogo;
}

export function carregarCurso(id: string): Promise<CursoJson | null> {
  let p = cursos.get(id);
  if (!p) {
    p = lerJson<CursoJson>(`/conteudo/cursos/${encodeURIComponent(id)}.json`);
    cursos.set(id, p);
  }
  return p;
}

export function telasDoCurso(c: CursoJson): TelaOrdenada[] {
  const saida: TelaOrdenada[] = [];
  for (const m of c.modulos) {
    for (const t of m.telas) {
      saida.push({ ...t, ordem: saida.length + 1, modulo: m.titulo });
    }
  }
  return saida;
}

export function totalTelas(c: CursoResumoJson): number {
  return c.modulos.reduce((s, m) => s + m.telas, 0);
}
