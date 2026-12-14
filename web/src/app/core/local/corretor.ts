import type { GabaritoAtividade } from './catalogo';

// Correção das atividades: a mesma regra do CorretorAtividade (tools/conteudo/Compartilhado/Atividades.cs), que o
// validador usa para testar o gabarito. Mudou uma, mude a outra.

export const MAX_RESPOSTA = 4000;

/** Erros até mostrar a resposta (e liberar o "Continuar"): uma dica por erro, depois a solução. */
export function tentativasAteRevelar(g: GabaritoAtividade): number {
  return Math.max(g.dicas.length, 1) + 1;
}

export function corrigir(g: GabaritoAtividade, resposta: unknown): boolean {
  switch (g.formato) {
    case 'escolha':
      return typeof resposta === 'string' && resposta === g.correta;
    case 'verdadeiro-falso':
      return typeof resposta === 'boolean' && resposta === g.verdadeiro;
    case 'completar':
      return lacunas(g, resposta);
    case 'ordenar':
      return (
        Array.isArray(resposta) &&
        !!g.ordem &&
        resposta.length === g.ordem.length &&
        resposta.every((r, i) => r === g.ordem![i])
      );
    case 'pares':
      return pares(g, resposta);
    case 'escrever':
      return typeof resposta === 'string' && aceita(g.respostas ?? [], resposta, g.idioma === true);
    case 'achar-erro':
      return typeof resposta === 'number' && Number.isInteger(resposta) && resposta === g.linha;
    default:
      return false;
  }
}

/**
 * Compara código/texto sem se prender a detalhes que não mudam o sentido: maiúsculas, espaços, quebras de linha,
 * espaço em volta de vírgula/parênteses/operadores e o ";" final. Entre aspas simples só os espaços são mantidos.
 */
export function normalizar(texto: string): string {
  const partes = texto.trim().split("'");
  let s = '';
  partes.forEach((p, i) => {
    if (i > 0) s += "'";
    s += i % 2 === 0 ? foraDeAspas(p) : p.toLowerCase();
  });
  return s.trim().replace(/;+$/, '').trim();
}

export function aceita(aceitas: readonly string[], resposta: string, idioma = false): boolean {
  if (resposta.length > MAX_RESPOSTA) return false;
  const norm = idioma ? normalizarIdioma : normalizar;
  const r = norm(resposta);
  return aceitas.some((a) => norm(a) === r);
}

/**
 * Frase num idioma: maiúsculas, pontuação (. , ! ? ; : aspas), tipo de apóstrofo (’ do celular = ') e espaços extras
 * não mudam o sentido. "I’m fine, thanks." = "i'm fine thanks".
 */
export function normalizarIdioma(texto: string): string {
  return texto
    .toLowerCase()
    .replace(/[\u2019\u2018`\u00b4]/g, "'")
    .replace(/[.,!?;:"\u201c\u201d()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function foraDeAspas(s: string): string {
  return s
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\s*([,()=<>+\-*/;.])\s*/g, '$1');
}

function lacunas(g: GabaritoAtividade, resposta: unknown): boolean {
  if (!Array.isArray(resposta) || !g.lacunas) return false;
  const dadas = resposta.map((d) => (typeof d === 'string' ? d : ''));
  return dadas.length === g.lacunas.length && dadas.every((d, i) => aceita(g.lacunas![i]!, d, g.idioma === true));
}

function pares(g: GabaritoAtividade, resposta: unknown): boolean {
  if (!resposta || typeof resposta !== 'object' || Array.isArray(resposta) || !g.pares) return false;
  const dados = resposta as Record<string, unknown>;
  const esperados = Object.entries(g.pares);
  return Object.keys(dados).length === esperados.length && esperados.every(([k, v]) => dados[k] === v);
}
