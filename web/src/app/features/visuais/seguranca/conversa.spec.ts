import { avancarTudo, destinosQuebrados, escolhasAbertas, escolher, iniciar, podeVoltar, totalDesfechos, voltarEscolha, type MensagemConversa } from './conversa';

const SOFIA: MensagemConversa[] = [
  { de: 'eles', texto: 'Oi, aqui é a Sofia, esse é meu número novo' },
  { de: 'eles', texto: 'Faz um Pix de R$ 4.800 para um fornecedor?', sinal: 'Pedido de dinheiro', escolhas: [
    { texto: 'Fazer o Pix', vai: 'pix' },
    { texto: 'Ligar para o número antigo', vai: 'ligar', acao: true },
  ] },
  { id: 'pix', de: 'eles', texto: 'Obrigada! Faz mais um?' },
  { de: 'sistema', texto: 'R$ 4.800 enviados', fim: { tom: 'risco', titulo: 'Golpe', texto: 'O dinheiro foi para o golpista.' } },
  { id: 'ligar', de: 'sistema', texto: 'Chamando Sofia (número antigo)...' },
  { de: 'eles', texto: 'Não troquei de número!', vai: 'fim-ok' },
  { de: 'eles', texto: 'Esta mensagem nunca aparece' },
  { id: 'fim-ok', de: 'sistema', texto: 'Número denunciado', fim: { tom: 'ok', titulo: 'Golpe desmontado', texto: 'Você confirmou por outro canal.' } },
];

describe('conversa ramificada', () => {
  it('avança até a primeira escolha', () => {
    const e = avancarTudo(SOFIA, iniciar(SOFIA));
    expect(e.aguardando).toBe(true);
    expect(e.itens).toHaveLength(2);
    expect(escolhasAbertas(SOFIA, e).map((c) => c.texto)).toEqual(['Fazer o Pix', 'Ligar para o número antigo']);
  });

  it('ramo do Pix termina no desfecho de risco', () => {
    let e = avancarTudo(SOFIA, iniciar(SOFIA));
    e = avancarTudo(SOFIA, escolher(SOFIA, e, 0));
    expect(e.fim?.tom).toBe('risco');
    expect(e.itens[2]).toEqual({ tipo: 'resposta', texto: 'Fazer o Pix', acao: false });
    expect(e.desfechosVistos).toEqual([3]);
  });

  it('"vai" pula mensagens e a ação aparece como ação, não como fala', () => {
    let e = avancarTudo(SOFIA, iniciar(SOFIA));
    e = avancarTudo(SOFIA, escolher(SOFIA, e, 1));
    expect(e.fim?.tom).toBe('ok');
    expect(e.itens.some((i) => i.tipo === 'msg' && i.indice === 6)).toBe(false);
    expect(e.itens[2]).toEqual({ tipo: 'resposta', texto: 'Ligar para o número antigo', acao: true });
  });

  it('volta para a escolha e guarda os desfechos já vistos', () => {
    let e = avancarTudo(SOFIA, iniciar(SOFIA));
    expect(podeVoltar(SOFIA, e)).toBe(false);
    e = avancarTudo(SOFIA, escolher(SOFIA, e, 0));
    expect(podeVoltar(SOFIA, e)).toBe(true);
    e = voltarEscolha(SOFIA, e);
    expect(e.aguardando).toBe(true);
    expect(e.fim).toBeNull();
    expect(e.itens).toHaveLength(2);
    e = avancarTudo(SOFIA, escolher(SOFIA, e, 1));
    expect(e.desfechosVistos).toEqual([3, 7]);
    expect(totalDesfechos(SOFIA)).toBe(2);
  });

  it('acusa destinos que não existem', () => {
    expect(destinosQuebrados(SOFIA)).toEqual([]);
    expect(destinosQuebrados([{ de: 'eles', texto: 'x', escolhas: [{ texto: 'a', vai: 'nada' }] }])).toEqual(['nada']);
  });

  it('conversa vazia não quebra', () => {
    const e = avancarTudo([], iniciar([]));
    expect(e.cursor).toBeNull();
    expect(escolher([], e, 0)).toBe(e);
  });
});
