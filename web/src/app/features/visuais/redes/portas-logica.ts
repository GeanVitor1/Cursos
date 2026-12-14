/**
 * Lógica pura da cena "rede-portas": o endereço IP leva ao aparelho (o prédio) e a porta leva ao programa dentro
 * dele (a sala). Sem Angular, para testar.
 */

export interface PortaServidor {
  readonly numero: number;
  readonly servico: string;
  readonly aberta: boolean;
  /** Por que está fechada (aparece no retorno). */
  readonly motivo?: string;
}

export interface Servidor {
  readonly id: string;
  readonly nome: string;
  readonly ip: string;
  readonly portas: readonly PortaServidor[];
}

export type Entrega =
  | { readonly tipo: 'atendido'; readonly servidor: Servidor; readonly porta: PortaServidor }
  | { readonly tipo: 'fechada'; readonly servidor: Servidor; readonly porta: PortaServidor }
  | { readonly tipo: 'ninguem'; readonly servidor: Servidor; readonly numero: number }
  | { readonly tipo: 'sem-destino'; readonly ip: string; readonly numero: number };

/** Para onde vai um envio a `ip`:`numero`. */
export function entregar(servidores: readonly Servidor[], ip: string, numero: number): Entrega {
  const servidor = servidores.find((s) => s.ip === ip.trim());
  if (!servidor) return { tipo: 'sem-destino', ip, numero };
  const porta = servidor.portas.find((p) => p.numero === numero);
  if (!porta) return { tipo: 'ninguem', servidor, numero };
  return porta.aberta ? { tipo: 'atendido', servidor, porta } : { tipo: 'fechada', servidor, porta };
}

/** Porta válida: de 1 a 65535 (a porta 0 é reservada). */
export function portaValida(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= 65535;
}

/** Texto de um socket: o endereço da ponta mais a porta (ex.: 10.0.0.10:443). */
export function socket(ip: string, porta: number): string {
  return `${ip}:${porta}`;
}
