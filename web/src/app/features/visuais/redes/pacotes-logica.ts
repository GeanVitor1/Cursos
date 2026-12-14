/**
 * Roteiro da cena "rede-pacotes" (modo dividir): onde cada pacote está em cada passo. Puro, para testar.
 *
 * O arquivo é cortado em pacotes numerados; cada roteador escolhe o próximo salto; pelo caminho congestionado
 * os pacotes atrasam (e um pode ser descartado); no destino eles chegam fora de ordem e são remontados pela
 * numeração. Com perda, o destino percebe o número que falta e pede de novo só aquele pacote.
 */

export type Lugar = 'origem' | 'r1' | 'r2' | 'r3' | 'r4' | 'destino' | 'perdido';

export interface PassoPacotes {
  readonly texto: string;
  /** Lugar de cada pacote (índice 0 = pacote 1). */
  readonly lugares: readonly Lugar[];
  /** Ordem de chegada no destino (números dos pacotes), para enfileirar quem já chegou. */
  readonly chegada: readonly number[];
  readonly arquivoNaOrigem: boolean;
  readonly arquivoNoDestino: boolean;
  /** Roteador congestionado em alerta. */
  readonly congestionado: boolean;
  /** Pedido de reenvio voltando ao remetente. */
  readonly pedeDeNovo: number | null;
}

/** Pacotes que vão pelo caminho de cima (r2); os outros vão pelo de baixo (r3), congestionado. */
export function caminhoDe(n: number): 'r2' | 'r3' {
  return n % 2 === 1 ? 'r2' : 'r3';
}

/** Ordem de chegada: primeiro os do caminho livre, intercalados com os atrasados (ex.: 1, 3, 2, 5, 4, 6). */
export function ordemDeChegada(total: number, perdido: number | null): number[] {
  const cima = Array.from({ length: total }, (_, i) => i + 1).filter((n) => caminhoDe(n) === 'r2');
  const baixo = Array.from({ length: total }, (_, i) => i + 1).filter((n) => caminhoDe(n) === 'r3' && n !== perdido);
  const res: number[] = [];
  // O caminho de cima chega com um pacote de vantagem.
  res.push(...cima.slice(0, 2));
  let i = 2;
  let j = 0;
  while (i < cima.length || j < baixo.length) {
    if (j < baixo.length) res.push(baixo[j++]);
    if (i < cima.length) res.push(cima[i++]);
  }
  return res;
}

export function roteiroPacotes(arquivo: string, total: number, perda: boolean): PassoPacotes[] {
  const n = Math.max(3, Math.min(8, Math.round(total)));
  const perdido = perda ? Math.min(4, n - (n % 2 === 0 ? 0 : 1)) : null;
  const todos = (l: Lugar): Lugar[] => Array.from({ length: n }, () => l);
  const rotas = Array.from({ length: n }, (_, i) => caminhoDe(i + 1));
  const chegada = ordemDeChegada(n, perdido);
  const base = { chegada: [] as number[], arquivoNaOrigem: false, arquivoNoDestino: false, congestionado: false, pedeDeNovo: null };
  const passos: PassoPacotes[] = [
    { ...base, texto: `A Ana vai mandar ${arquivo} para o servidor de um cliente. A rede não carrega um arquivo grande de uma vez só, então o computador dela corta o arquivo em pedaços, como quem divide uma mudança em várias caixas.`, lugares: todos('origem'), arquivoNaOrigem: true },
    { ...base, texto: `Cada pedaço vira um pacote, com uma etiqueta que diz quem mandou, para quem vai e o número dele, de 1 a ${n}. É essa numeração que vai permitir montar o arquivo de novo no fim. Toque num pacote para ler a etiqueta.`, lugares: todos('origem') },
    { ...base, texto: 'Os pacotes saem um atrás do outro até o primeiro roteador, o aparelho que liga uma rede à outra e escolhe caminhos. Ele lê o destino na etiqueta de cada pacote e decide por onde mandar.', lugares: todos('r1') },
    { ...base, texto: 'Cada roteador decide sozinho o próximo salto, como caminhões da mesma mudança que pegam ruas diferentes. O caminho de cima está livre e o de baixo está congestionado, mas os dois levam ao destino, por isso parte dos pacotes vai por baixo.', lugares: rotas, congestionado: true },
  ];
  if (perdido) {
    passos.push({
      ...base, congestionado: true,
      texto: `O roteador de baixo está tão cheio que não tem onde guardar mais nada, e descarta o pacote ${perdido}. Os outros seguem viagem e chegam fora de ordem, nesta sequência: ${chegada.join(', ')}.`,
      lugares: Array.from({ length: n }, (_, i) => (i + 1 === perdido ? 'perdido' : 'destino')), chegada,
    });
    passos.push({
      ...base, congestionado: true, pedeDeNovo: perdido,
      texto: `O servidor confere a numeração e percebe que falta o pacote ${perdido}. Ele avisa o computador da Ana, que manda de novo só esse pacote, sem repetir o arquivo inteiro, e assim economiza tempo e rede.`,
      lugares: Array.from({ length: n }, (_, i) => (i + 1 === perdido ? 'origem' : 'destino')), chegada,
    });
    passos.push({
      ...base,
      texto: `Desta vez, o pacote ${perdido} chega pelo caminho livre. Agora o servidor tem todos os pacotes, do 1 ao ${n}, e nenhum pedaço do arquivo ficou faltando para a montagem.`,
      lugares: todos('destino'), chegada: [...chegada, perdido],
    });
  } else {
    passos.push({
      ...base, congestionado: true,
      texto: `Os pacotes chegam fora de ordem, nesta sequência: ${chegada.join(', ')}. Os que pegaram o caminho congestionado chegaram atrasados, mas isso não atrapalha, porque cada pacote traz o seu número na etiqueta.`,
      lugares: todos('destino'), chegada,
    });
  }
  passos.push({
    ...base,
    texto: `O servidor coloca os pacotes na ordem da numeração, como quem abre as caixas da mudança seguindo as etiquetas, e remonta ${arquivo}. O arquivo fica igualzinho ao que saiu do computador da Ana.`,
    lugares: todos('destino'), chegada: Array.from({ length: n }, (_, i) => i + 1), arquivoNoDestino: true,
  });
  return passos;
}
