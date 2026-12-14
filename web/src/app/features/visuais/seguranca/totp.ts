/**
 * Código de 6 dígitos que muda a cada 30 segundos, como o de um app autenticador. DIDÁTICO: imita o comportamento
 * (o código depende só do segredo guardado no aparelho e do relógio, sem internet nem operadora), mas não é o
 * algoritmo TOTP real (que usa HMAC-SHA1). Nenhum segredo real passa por aqui.
 */

export const PERIODO_S = 30;

/** Janela de 30 s que contém o instante (ms desde 1970). */
export function janelaDe(ms: number): number {
  return Math.floor(ms / 1000 / PERIODO_S);
}

/** Segundos que faltam para o código atual expirar (1 a 30). */
export function restante(ms: number): number {
  return PERIODO_S - (Math.floor(ms / 1000) % PERIODO_S);
}

/** Código de 6 dígitos (com zeros à esquerda) para o segredo e a janela. */
export function codigoTotp(segredo: string, janela: number): string {
  // FNV-1a sobre segredo + janela, misturado com xorshift: estável, espalhado e barato.
  let h = 0x811c9dc5;
  const s = `${segredo}|${janela}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  h ^= h << 13;
  h >>>= 0;
  h ^= h >>> 17;
  h ^= h << 5;
  h >>>= 0;
  return String(h % 1_000_000).padStart(6, '0');
}

/** Resultado de conferir um código digitado contra o relógio. */
export type Conferencia = 'certo' | 'expirado' | 'errado' | 'incompleto';

export function conferir(digitado: string, segredo: string, ms: number): Conferencia {
  const d = (digitado ?? '').replace(/\D/g, '');
  if (d.length < 6) return 'incompleto';
  const j = janelaDe(ms);
  if (d === codigoTotp(segredo, j)) return 'certo';
  // Códigos de até 2 janelas atrás: quem digitou estava certo, só demorou (ou um golpista o reaproveitou).
  if (d === codigoTotp(segredo, j - 1) || d === codigoTotp(segredo, j - 2)) return 'expirado';
  return 'errado';
}

/** Formata 482913 como "482 913". */
export function formatarCodigo(c: string): string {
  return c.length === 6 ? `${c.slice(0, 3)} ${c.slice(3)}` : c;
}
