/** Regras de um switch: aprende o MAC de quem envia, encaminha para a porta conhecida ou inunda; respeita as VLANs. */
export interface LinhaMac { readonly mac: string; readonly porta: number; readonly vlan: number }

export interface ResultadoQuadro {
  readonly tabela: readonly LinhaMac[];
  /** Portas para onde o quadro sai. */
  readonly saidas: readonly number[];
  readonly inundou: boolean;
  readonly aprendeu: boolean;
}

/**
 * Um quadro entra pela `portaOrigem`. `vlanDaPorta` diz a VLAN de cada porta (1 para todas, se não há VLAN).
 * `destino` null quer dizer broadcast (para todos).
 */
export function processarQuadro(
  tabela: readonly LinhaMac[], macOrigem: string, portaOrigem: number, destino: string | null,
  portas: readonly number[], vlanDaPorta: (p: number) => number,
): ResultadoQuadro {
  const vlan = vlanDaPorta(portaOrigem);
  const jaSabia = tabela.some((l) => l.mac === macOrigem && l.porta === portaOrigem && l.vlan === vlan);
  const nova = jaSabia ? tabela : [...tabela.filter((l) => l.mac !== macOrigem), { mac: macOrigem, porta: portaOrigem, vlan }];
  const mesmasVlan = portas.filter((p) => p !== portaOrigem && vlanDaPorta(p) === vlan);
  if (destino !== null) {
    const conhecida = nova.find((l) => l.mac === destino && l.vlan === vlan);
    if (conhecida) return { tabela: nova, saidas: conhecida.porta === portaOrigem ? [] : [conhecida.porta], inundou: false, aprendeu: !jaSabia };
  }
  return { tabela: nova, saidas: mesmasVlan, inundou: true, aprendeu: !jaSabia };
}
