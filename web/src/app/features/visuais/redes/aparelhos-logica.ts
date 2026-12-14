/**
 * Lógica pura das cenas de aparelhos de rede (rede-aparelhos): o que um hub e um switch fazem com o que chega,
 * e até onde cada meio de transmissão leva o sinal. Sem Angular, para testar.
 */

export type Central = 'hub' | 'switch';

/** Tabela do switch: em qual tomada (porta) ele já viu cada aparelho. */
export type TabelaSwitch = Readonly<Record<string, number>>;

export interface Envio {
  readonly de: string;
  readonly para: string;
}

export interface ResultadoEnvio {
  /** Quem recebeu uma cópia (inclui o destinatário, se ele recebeu). */
  readonly copias: readonly string[];
  /** Tabela depois do envio (o hub não tem tabela: sempre vazia). */
  readonly tabela: TabelaSwitch;
  /** O switch não sabia onde estava o destino e mandou para todos (como o hub faz sempre). */
  readonly inundou: boolean;
  /** Aparelho novo que o switch anotou neste envio. */
  readonly aprendeu: string | null;
}

/**
 * O que acontece quando `envio.de` manda algo para `envio.para` por um hub ou um switch.
 * - Hub: repete para todas as outras tomadas, sempre. Quem não é o destino descarta.
 * - Switch: anota a tomada de quem enviou; se já sabe a tomada do destino, entrega só nela; se não sabe, manda
 *   para todas as outras (e aprende onde o destino está quando ele responder).
 */
export function enviar(central: Central, portas: Readonly<Record<string, number>>, tabela: TabelaSwitch, envio: Envio): ResultadoEnvio {
  const outros = Object.keys(portas).filter((p) => p !== envio.de);
  if (central === 'hub') return { copias: outros, tabela: {}, inundou: true, aprendeu: null };
  const aprendeu = tabela[envio.de] === undefined && portas[envio.de] !== undefined ? envio.de : null;
  const nova: TabelaSwitch = aprendeu ? { ...tabela, [envio.de]: portas[envio.de] } : tabela;
  const sabe = nova[envio.para] !== undefined;
  return { copias: sabe ? [envio.para] : outros, tabela: nova, inundou: !sabe, aprendeu };
}

/** Executa vários envios em sequência (a tabela do switch vai se enchendo). */
export function enviarTodos(central: Central, portas: Readonly<Record<string, number>>, envios: readonly Envio[]): ResultadoEnvio[] {
  const res: ResultadoEnvio[] = [];
  let tabela: TabelaSwitch = {};
  for (const e of envios) {
    const r = enviar(central, portas, tabela, e);
    res.push(r);
    tabela = r.tabela;
  }
  return res;
}

export type Meio = 'cobre' | 'fibra' | 'sem-fio';

export interface Alcance {
  /** Até onde o sinal chega bom (metros). */
  readonly bom: number;
  /** A partir daqui não chega mais (metros). */
  readonly limite: number;
}

/**
 * Alcance típico de cada meio numa rede de empresa:
 * - cabo de cobre (par trançado, o "cabo de rede" azul): até 100 m por trecho, pela norma;
 * - fibra óptica: quilômetros (a multimodo do prédio vai a algumas centenas de metros; a monomodo do provedor, a dezenas de km);
 * - sem fio (Wi-Fi) dentro do prédio: algumas dezenas de metros, menos com paredes.
 */
export const ALCANCE: Readonly<Record<Meio, Alcance>> = {
  cobre: { bom: 100, limite: 130 },
  fibra: { bom: 10000, limite: 40000 },
  'sem-fio': { bom: 15, limite: 45 },
};

/** Cada parede de alvenaria no caminho tira, grosso modo, um terço do alcance útil do Wi-Fi. */
export const PERDA_POR_PAREDE = 1 / 3;

export type Sinal = 'bom' | 'fraco' | 'sem';

/** Qualidade do sinal de um meio a `metros` de distância, atravessando `paredes` (só pesa no sem fio). */
export function sinal(meio: Meio, metros: number, paredes = 0): Sinal {
  const a = ALCANCE[meio];
  const fator = meio === 'sem-fio' ? Math.pow(1 - PERDA_POR_PAREDE, Math.max(0, paredes)) : 1;
  if (metros <= a.bom * fator) return 'bom';
  if (metros <= a.limite * fator) return 'fraco';
  return 'sem';
}
