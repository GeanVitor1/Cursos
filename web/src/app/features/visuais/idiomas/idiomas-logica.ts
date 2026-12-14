/**
 * Lógica pura das cenas de idiomas (idioma-vocab, idioma-dialogo, idioma-montar): comparar frases, separar em
 * peças e embaralhar de um jeito que se repete (mesma frase, mesma ordem), para a cena não mudar a cada desenho.
 */

/** Frase reduzida para comparar: minúsculas, sem pontuação, apóstrofo reto, espaços simples. */
export function normalizarFrase(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[.,!?;:"“”()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Peças de montar: as palavras da frase, sem a pontuação do fim ("Ana." vira "Ana"). Mantém "I'm" e "twenty-one". */
export function pecasDaFrase(frase: string): string[] {
  return frase
    .split(/\s+/)
    .map((p) => p.replace(/^[“"(]+|[.,!?;:"”)]+$/g, ''))
    .filter((p) => p.length > 0);
}

/** Pontuação final da frase (para mostrar a frase certa completa depois de montada). */
export function pontuacaoFinal(frase: string): string {
  return /[.!?]$/.test(frase.trim()) ? frase.trim().slice(-1) : '';
}

/** As peças colocadas formam a frase (ou uma das aceitas)? Ignora maiúsculas e pontuação. */
export function frasesIguais(colocadas: readonly string[], certa: string, aceitas: readonly string[] = []): boolean {
  const tentativa = normalizarFrase(colocadas.join(' '));
  return [certa, ...aceitas].some((c) => normalizarFrase(c) === tentativa);
}

/** Posição (0..) da primeira peça fora do lugar em relação à frase certa, ou -1 se as colocadas batem até onde vão. */
export function primeiroErro(colocadas: readonly string[], certa: string): number {
  const alvo = pecasDaFrase(certa).map(normalizarFrase);
  for (let i = 0; i < colocadas.length; i++) {
    if (normalizarFrase(colocadas[i]) !== alvo[i]) return i;
  }
  return -1;
}

/** Número pseudoaleatório a partir de um texto (a mesma frase gera sempre a mesma ordem). */
function semente(texto: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

/** Embaralha sem deixar na ordem original (quando há mais de um item diferente). */
export function embaralhar<T>(itens: readonly T[], chave: string): T[] {
  const r = semente(chave);
  const saida = [...itens];
  for (let tentativa = 0; tentativa < 6; tentativa++) {
    for (let i = saida.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [saida[i], saida[j]] = [saida[j], saida[i]];
    }
    if (saida.some((x, i) => x !== itens[i])) return saida;
  }
  return saida.length > 1 ? [...saida.slice(1), saida[0]] : saida;
}

/** Cores dos cartões e personagens, na ordem (tokens do tema; o mesmo índice dá sempre a mesma cor). */
export const CORES = ['#2f6fe4', '#e0703a', '#1f9d6b', '#9b4fd1', '#d4405f', '#0f8fa8', '#c48a12', '#5a6b86'] as const;

export function corPorIndice(i: number, cor?: unknown): string {
  return typeof cor === 'string' && /^#[0-9a-f]{3,8}$/i.test(cor) ? cor : CORES[((i % CORES.length) + CORES.length) % CORES.length];
}

export function texto(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}

export function lista<T>(v: unknown): readonly T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}
