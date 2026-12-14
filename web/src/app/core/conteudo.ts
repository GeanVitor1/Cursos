// Formato do conteúdo das telas, gerado no servidor pelo ConversorMarkdown (Catalogo.Infrastructure/Pacotes).
// O front nunca recebe HTML: cada bloco é renderizado por componente, com texto interpolado (sem innerHTML).

export interface Trecho {
  readonly texto: string;
  readonly negrito?: boolean;
  readonly italico?: boolean;
  readonly codigo?: boolean;
  /** Sempre https (validado na importação). */
  readonly link?: string;
}

export interface ItemLista {
  readonly nivel: number;
  readonly trechos: readonly Trecho[];
}

export type Bloco =
  | { readonly tipo: 'paragrafo'; readonly trechos: readonly Trecho[] }
  | { readonly tipo: 'titulo'; readonly nivel: number; readonly trechos: readonly Trecho[] }
  | { readonly tipo: 'lista'; readonly ordenada: boolean; readonly itens: readonly ItemLista[] }
  | { readonly tipo: 'citacao'; readonly trechos: readonly Trecho[] }
  | { readonly tipo: 'codigo'; readonly texto: string; readonly linguagem?: string }
  | { readonly tipo: 'caixa'; readonly estilo: EstiloCaixa; readonly titulo?: string; readonly blocos: readonly Bloco[] }
  | {
      readonly tipo: 'tabela';
      readonly cabecalho: readonly (readonly Trecho[])[];
      readonly linhas: readonly (readonly (readonly Trecho[])[])[];
    }
  | { readonly tipo: 'imagem'; readonly midia: string; readonly alt: string };

/** Caixas de explicação (:::estilo no Markdown). */
export type EstiloCaixa =
  | 'objetivos'
  | 'conceito'
  | 'retoma'
  | 'nota'
  | 'dica'
  | 'atencao'
  | 'erro-comum'
  | 'destaque'
  | 'vida-real'
  | 'resultado'
  | 'leitura';

export type FormatoAtividade = 'escolha' | 'verdadeiro-falso' | 'completar' | 'ordenar' | 'pares' | 'escrever' | 'achar-erro';

export interface ItemAtividade {
  readonly id: string;
  readonly texto: string;
}

/** Parte pública de uma atividade: sem gabarito (itens embaralhados, ids opacos). */
export interface AtividadePublica {
  readonly formato: FormatoAtividade;
  readonly totalDicas: number;
  readonly linguagem?: string;
  readonly alternativas?: readonly ItemAtividade[];
  /** completar: texto e lacunas (índice 0..n-1) intercalados. */
  readonly partes?: readonly ({ readonly texto: string } | { readonly lacuna: number; readonly tamanho: number })[];
  readonly itens?: readonly ItemAtividade[];
  readonly esquerda?: readonly ItemAtividade[];
  readonly direita?: readonly ItemAtividade[];
  readonly esqueleto?: string;
  readonly linhas?: readonly string[];
}

export interface VideoConteudo {
  readonly provedor: 'youtube' | 'vimeo';
  readonly id: string;
  /** Hash de privacidade do Vimeo (vídeos não listados). */
  readonly h?: string | null;
  readonly url: string;
}

export interface ConteudoTela {
  readonly blocos?: readonly Bloco[];
  readonly video?: VideoConteudo;
  readonly imagem?: { readonly midia: string; readonly alt: string; readonly legenda?: string | null };
  readonly documento?: { readonly midia: string; readonly nome: string; readonly tamanho: number };
  readonly alternativas?: readonly { readonly id: string; readonly texto: string }[];
  readonly simulacao?: SimulacaoPublica;
  readonly atividade?: AtividadePublica;
  /** Experiência visual da tela (features/visuais). No modo leitura, o texto da tela a substitui. */
  readonly visual?: VisualTela;
}

/** visual: do cabeçalho da tela — o componente e os dados que ele desenha (validados na importação, Visuais.cs). */
export interface VisualTela {
  readonly componente: string;
  readonly [dado: string]: unknown;
}

/** Endereço de uma imagem/PDF do curso (exige atribuição ativa no servidor). */
export function urlMidia(cursoId: string, hash: string): string {
  return `/api/v1/aprendizagem/cursos/${encodeURIComponent(cursoId)}/midia/${encodeURIComponent(hash)}`;
}

/** Endereço do player incorporado. YouTube sem cookies; ambos com a API de mensagens ligada para medir o progresso. */
export function urlEmbed(v: VideoConteudo, origem: string): string {
  // Defesa em profundidade: a importação já validou, mas o iframe só recebe ids no formato de cada provedor.
  if (v.provedor === 'youtube' && /^[A-Za-z0-9_-]{11}$/.test(v.id)) {
    const q = new URLSearchParams({ enablejsapi: '1', rel: '0', modestbranding: '1', playsinline: '1', origin: origem });
    return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.id)}?${q}`;
  }
  if (v.provedor === 'vimeo' && /^\d{1,12}$/.test(v.id)) {
    const q = new URLSearchParams({ dnt: '1', playsinline: '1' });
    if (v.h && /^[0-9a-f]{6,20}$/.test(v.h)) q.set('h', v.h);
    return `https://player.vimeo.com/video/${v.id}?${q}`;
  }
  return 'about:blank';
}

// ---------------------------------------------------------------------------------------------------------------
// Simulação (motor "inspecao"): só a parte pública. Posições dos defeitos e gabarito ficam no servidor.
// ---------------------------------------------------------------------------------------------------------------

export interface ClasseSimulacao {
  readonly id: string;
  readonly titulo: string;
  readonly curto: string;
  readonly aceitavel: boolean;
}

export interface VarianteSimulacao {
  readonly id: string;
  readonly titulo?: string | null;
  readonly cor?: string | null;
  readonly imagem?: string | null;
  readonly dica?: string | null;
}

export interface PalcoSimulacao {
  readonly cenario?: 'placa' | 'monitor' | null;
  /** Hash da imagem do palco (palco por imagem). */
  readonly imagem?: string | null;
  readonly largura: number;
  readonly altura: number;
  /** [x1, y1, x2, y2] onde vale marcar. */
  readonly area: readonly number[];
  readonly lupa: readonly number[];
  readonly foraDaArea: string;
  readonly variantes?: readonly VarianteSimulacao[] | null;
}

export interface SimulacaoPublica {
  readonly tipo: 'inspecao';
  readonly titulo: string;
  readonly subtitulo?: string | null;
  readonly minutos: number;
  readonly palco: PalcoSimulacao;
  readonly permitirCaixa: boolean;
  readonly classes: readonly ClasseSimulacao[];
  readonly criterios: readonly { readonly classe: string; readonly titulo: string; readonly texto: string }[];
  readonly totalDefeitos: number;
  readonly notaMinima: number;
  readonly decisao?: {
    readonly pergunta: string;
    readonly acoes: readonly { readonly id: string; readonly texto: string }[];
    readonly porques?: readonly { readonly id: string; readonly texto: string }[] | null;
  } | null;
}
