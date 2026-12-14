/**
 * Contas da cena "rede-medidas": quanto tempo uma tarefa leva numa conexão, separando o tempo de viagem
 * (latência) do tempo de passar os dados (banda e vazão). Puro, para testar.
 *
 * Simplificações (ditas na tela): a vazão é a banda dividida entre quem usa ao mesmo tempo, com ~10% gastos com as
 * etiquetas e o controle dos pacotes; cada ida e volta custa duas vezes a latência.
 */

export interface Conexao {
  /** Banda contratada, em megabits por segundo. */
  readonly bandaMbps: number;
  /** Latência de ida, em milissegundos. */
  readonly latenciaMs: number;
  /** Pessoas usando a mesma conexão ao mesmo tempo. */
  readonly pessoas: number;
}

export interface Tarefa {
  /** Total de dados, em megabytes. */
  readonly megabytes: number;
  /** Quantas idas e voltas (pedido → resposta) a tarefa precisa. */
  readonly idasEVoltas: number;
}

/** Parte da banda que sobra para os dados (o resto vai com as etiquetas e o controle dos pacotes). */
export const APROVEITAMENTO = 0.9;

/** Vazão de cada pessoa, em megabits por segundo. */
export function vazaoMbps(c: Conexao): number {
  return (Math.max(0.1, c.bandaMbps) * APROVEITAMENTO) / Math.max(1, Math.round(c.pessoas));
}

export interface Tempo {
  /** Segundos esperando a viagem (latência × idas e voltas). */
  readonly viagem: number;
  /** Segundos passando os dados pelo cano. */
  readonly dados: number;
  readonly total: number;
}

export function tempoDaTarefa(c: Conexao, t: Tarefa): Tempo {
  const viagem = (2 * Math.max(0, c.latenciaMs) * Math.max(0, t.idasEVoltas)) / 1000;
  const dados = (Math.max(0, t.megabytes) * 8) / vazaoMbps(c);
  return { viagem, dados, total: viagem + dados };
}

/** Tempo em linguagem do dia a dia: "0,08 s", "12 s", "3 min 20 s", "1 h 05 min". */
export function textoTempo(seg: number): string {
  if (!Number.isFinite(seg)) return '—';
  if (seg < 1) return `${seg.toLocaleString('pt-BR', { maximumFractionDigits: 2, minimumFractionDigits: 2 })} s`;
  if (seg < 60) return `${seg.toLocaleString('pt-BR', { maximumFractionDigits: seg < 10 ? 1 : 0 })} s`;
  const s = Math.round(seg);
  if (s < 3600) return `${Math.floor(s / 60)} min${s % 60 ? ` ${String(s % 60).padStart(2, '0')} s` : ''}`;
  return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')} min`;
}

/** Banda em texto: 0,5 Mbps, 50 Mbps, 1 Gbps. */
export function textoBanda(mbps: number): string {
  if (mbps >= 1000) return `${(mbps / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} Gbps`;
  return `${mbps.toLocaleString('pt-BR', { maximumFractionDigits: mbps < 10 ? 1 : 0 })} Mbps`;
}
