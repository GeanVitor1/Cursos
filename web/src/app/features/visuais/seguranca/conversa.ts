/**
 * Motor da conversa ramificada (cena conversa-celular): as mensagens seguem em ordem até uma escolha; cada escolha
 * leva a outra mensagem (`vai`), e o caminho termina num desfecho (`fim`). Puro, sem tempo nem DOM: a cena decide
 * o ritmo (digitando...) e só chama `proximo` e `escolher`.
 */

export interface LinkMensagem {
  /** Texto do link como aparece na mensagem (pode ser encurtado: bit.ly/...). */
  readonly texto: string;
  /** Para onde ele leva de verdade (aparece ao segurar o dedo). */
  readonly destino?: string;
}

export interface EscolhaConversa {
  /** Texto do botão. */
  readonly texto: string;
  /** id da mensagem para onde a conversa vai. */
  readonly vai: string;
  /** O que você fala ou escreve (padrão: o próprio texto). */
  readonly diz?: string;
  /** Ação sem fala (Desligar, Bloquear, Abrir o app do banco): aparece como nota, não como balão. */
  readonly acao?: boolean;
}

export interface FimConversa {
  readonly tom: 'ok' | 'risco' | 'aviso';
  readonly titulo: string;
  readonly texto: string;
}

export interface MensagemConversa {
  readonly id?: string;
  /** Quem fala: o outro lado, você ou o sistema (aviso do aplicativo, "chamada encerrada"). */
  readonly de: 'eles' | 'voce' | 'sistema';
  readonly texto: string;
  readonly hora?: string;
  readonly link?: LinkMensagem;
  /** Sinal de golpe nesta mensagem: aparece quando a pessoa toca no balão. */
  readonly sinal?: string;
  /** Rótulo curto do sinal (padrão: Sinal de golpe). */
  readonly rotuloSinal?: string;
  readonly escolhas?: readonly EscolhaConversa[];
  /** Pula para outra mensagem em vez da seguinte. */
  readonly vai?: string;
  readonly fim?: FimConversa;
}

export type ItemConversa =
  | { readonly tipo: 'msg'; readonly indice: number }
  | { readonly tipo: 'resposta'; readonly texto: string; readonly acao: boolean };

export interface EstadoConversa {
  readonly itens: readonly ItemConversa[];
  /** Próxima mensagem a mostrar; null quando parou numa escolha ou acabou. */
  readonly cursor: number | null;
  readonly aguardando: boolean;
  readonly fim: FimConversa | null;
  /** Índices das mensagens com fim já alcançadas (caminhos explorados). */
  readonly desfechosVistos: readonly number[];
}

function indicePorId(msgs: readonly MensagemConversa[], id: string | undefined): number {
  if (!id) return -1;
  return msgs.findIndex((m) => m.id === id);
}

export function iniciar(msgs: readonly MensagemConversa[], inicio?: string, vistos: readonly number[] = []): EstadoConversa {
  const i = indicePorId(msgs, inicio);
  return { itens: [], cursor: msgs.length === 0 ? null : i >= 0 ? i : 0, aguardando: false, fim: null, desfechosVistos: vistos };
}

/** Mostra a próxima mensagem. Para numa escolha ou num desfecho. */
export function proximo(msgs: readonly MensagemConversa[], e: EstadoConversa): EstadoConversa {
  if (e.cursor === null || e.aguardando) return e;
  const i = e.cursor;
  const m = msgs[i];
  if (!m) return { ...e, cursor: null };
  const itens = [...e.itens, { tipo: 'msg' as const, indice: i }];
  if (m.fim) {
    const vistos = e.desfechosVistos.includes(i) ? e.desfechosVistos : [...e.desfechosVistos, i];
    return { itens, cursor: null, aguardando: false, fim: m.fim, desfechosVistos: vistos };
  }
  if (m.escolhas && m.escolhas.length > 0) return { ...e, itens, cursor: null, aguardando: true };
  let prox = m.vai ? indicePorId(msgs, m.vai) : i + 1;
  if (prox < 0 || prox >= msgs.length) prox = -1;
  // A ordem do arquivo é a ordem da conversa: cada ramo termina num "fim" (ou pula com "vai") antes do próximo ramo.
  return { ...e, itens, cursor: prox >= 0 ? prox : null };
}

/** Mensagem com as escolhas abertas (a última mostrada), se houver. */
export function escolhasAbertas(msgs: readonly MensagemConversa[], e: EstadoConversa): readonly EscolhaConversa[] {
  if (!e.aguardando) return [];
  const ult = [...e.itens].reverse().find((x) => x.tipo === 'msg');
  return ult && ult.tipo === 'msg' ? msgs[ult.indice]?.escolhas ?? [] : [];
}

export function escolher(msgs: readonly MensagemConversa[], e: EstadoConversa, n: number): EstadoConversa {
  const opcoes = escolhasAbertas(msgs, e);
  const c = opcoes[n];
  if (!c) return e;
  const destino = indicePorId(msgs, c.vai);
  return {
    ...e,
    itens: [...e.itens, { tipo: 'resposta', texto: c.diz ?? c.texto, acao: !!c.acao }],
    aguardando: false,
    cursor: destino >= 0 ? destino : null,
  };
}

/** Volta para a última escolha feita, desfazendo o que veio depois (para explorar outro caminho). */
export function voltarEscolha(msgs: readonly MensagemConversa[], e: EstadoConversa): EstadoConversa {
  for (let k = e.itens.length - 1; k >= 0; k--) {
    const it = e.itens[k];
    if (it.tipo === 'msg' && msgs[it.indice]?.escolhas?.length && k < e.itens.length - 1) {
      return { ...e, itens: e.itens.slice(0, k + 1), cursor: null, aguardando: true, fim: null };
    }
  }
  return e;
}

/** Já há uma escolha feita para onde voltar? */
export function podeVoltar(msgs: readonly MensagemConversa[], e: EstadoConversa): boolean {
  return voltarEscolha(msgs, e) !== e;
}

/** Quantos desfechos a conversa tem (para "caminhos vistos x/N"). */
export function totalDesfechos(msgs: readonly MensagemConversa[]): number {
  return msgs.filter((m) => !!m.fim).length;
}

/** Destinos (`vai`) que não existem: erro de quem escreveu a conversa. */
export function destinosQuebrados(msgs: readonly MensagemConversa[]): string[] {
  const ids = new Set(msgs.map((m) => m.id).filter((x): x is string => !!x));
  const alvos = msgs.flatMap((m) => [m.vai, ...(m.escolhas ?? []).map((c) => c.vai)]).filter((x): x is string => !!x);
  return [...new Set(alvos.filter((a) => !ids.has(a)))];
}

/** Executa a conversa até parar (para testes e para quem prefere sem animação). */
export function avancarTudo(msgs: readonly MensagemConversa[], e: EstadoConversa, limite = 500): EstadoConversa {
  let atual = e;
  for (let n = 0; n < limite && atual.cursor !== null && !atual.aguardando; n++) atual = proximo(msgs, atual);
  return atual;
}
