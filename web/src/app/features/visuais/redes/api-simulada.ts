/** Uma API REST de pedidos, simulada no navegador (cena rede-api). Sem rede: só regras e um estado em memória. */
export type Metodo = 'GET' | 'POST' | 'PUT' | 'DELETE';
export const METODOS: readonly Metodo[] = ['GET', 'POST', 'PUT', 'DELETE'];
export const BASE_API = 'https://api.daten.com.br';
const STATUS_PEDIDO = ['separando', 'enviado', 'entregue'];

export interface Pedido { readonly id: number; readonly cliente: string; readonly produto: string; readonly quantidade: number; readonly status: string }
export interface EstadoApi { readonly pedidos: readonly Pedido[]; readonly proximoId: number }
export interface RespostaApi { readonly status: number; readonly nome: string; readonly corpo: unknown; readonly cabecalhos?: Readonly<Record<string, string>> }

export const ESTADO_INICIAL: EstadoApi = {
  pedidos: [
    { id: 4469, cliente: 'Loja Centro', produto: 'Teclado', quantidade: 10, status: 'entregue' },
    { id: 4470, cliente: 'Loja Norte', produto: 'Mouse', quantidade: 25, status: 'enviado' },
    { id: 4471, cliente: 'Loja Centro', produto: 'Monitor 24', quantidade: 3, status: 'separando' },
  ],
  proximoId: 4480,
};

const NOMES: Record<number, string> = { 200: 'OK', 201: 'Created', 204: 'No Content', 400: 'Bad Request', 404: 'Not Found', 405: 'Method Not Allowed' };
const r = (status: number, corpo: unknown, cabecalhos?: Record<string, string>): RespostaApi => ({ status, nome: NOMES[status] ?? '', corpo, cabecalhos });

/** Tira o endereço da API, as barras do fim e as maiúsculas: "https://api.daten.com.br/Pedidos/" vira "/pedidos". */
export function normalizarCaminho(v: string): string {
  let c = v.trim().toLowerCase();
  if (c.startsWith(BASE_API)) c = c.slice(BASE_API.length);
  c = c.replace(/\/+$/, '');
  if (!c.startsWith('/')) c = '/' + c;
  return c;
}

function lerCorpo(corpo: string): { ok: true; valor: Record<string, unknown> } | { ok: false; resposta: RespostaApi } {
  try {
    const v = JSON.parse(corpo);
    if (!v || typeof v !== 'object' || Array.isArray(v)) return { ok: false, resposta: r(400, { erro: 'O corpo precisa ser um objeto JSON, entre chaves { }' }) };
    return { ok: true, valor: v };
  } catch {
    return { ok: false, resposta: r(400, { erro: 'O corpo não é um JSON válido. Confira as aspas, as vírgulas e as chaves.' }) };
  }
}

function validar(v: Record<string, unknown>, comStatus: boolean): RespostaApi | null {
  for (const campo of ['cliente', 'produto']) {
    if (typeof v[campo] !== 'string' || !(v[campo] as string).trim()) return r(400, { erro: `Falta o campo "${campo}", com um texto entre aspas` });
  }
  if (typeof v['quantidade'] !== 'number' || !Number.isInteger(v['quantidade']) || (v['quantidade'] as number) <= 0) {
    return r(400, { erro: 'O campo "quantidade" precisa ser um número inteiro maior que zero, sem aspas' });
  }
  if (comStatus && !STATUS_PEDIDO.includes(v['status'] as string)) {
    return r(400, { erro: `O campo "status" precisa ser ${STATUS_PEDIDO.map((s) => `"${s}"`).join(', ')}` });
  }
  return null;
}

/** Processa um pedido à API como o servidor faria. Devolve a resposta e o estado depois dela. */
export function chamarApi(estado: EstadoApi, metodo: Metodo, caminho: string, corpo: string): { resposta: RespostaApi; estado: EstadoApi } {
  const c = normalizarCaminho(caminho);
  const mesmo = (resposta: RespostaApi) => ({ resposta, estado });

  if (c === '/pedidos') {
    if (metodo === 'GET') return mesmo(r(200, estado.pedidos.map(({ id, cliente, status }) => ({ id, cliente, status }))));
    if (metodo === 'POST') {
      const lido = lerCorpo(corpo);
      if (!lido.ok) return mesmo(lido.resposta);
      const erro = validar(lido.valor, false);
      if (erro) return mesmo(erro);
      const novo: Pedido = { id: estado.proximoId, cliente: lido.valor['cliente'] as string, produto: lido.valor['produto'] as string, quantidade: lido.valor['quantidade'] as number, status: 'separando' };
      return { resposta: r(201, novo, { Location: `/pedidos/${novo.id}` }), estado: { pedidos: [...estado.pedidos, novo], proximoId: estado.proximoId + 1 } };
    }
    return mesmo(r(405, { erro: `/pedidos não aceita ${metodo}. Use GET para listar ou POST para criar.` }));
  }

  const m = /^\/pedidos\/(\d+)$/.exec(c);
  if (m) {
    const id = Number(m[1]);
    if (metodo === 'POST') return mesmo(r(405, { erro: `/pedidos/${id} não aceita POST. Para criar, use POST em /pedidos.` }));
    const atual = estado.pedidos.find((p) => p.id === id);
    if (!atual) return mesmo(r(404, { erro: `Pedido ${id} não encontrado` }));
    if (metodo === 'GET') return mesmo(r(200, atual));
    if (metodo === 'DELETE') return { resposta: r(204, null), estado: { ...estado, pedidos: estado.pedidos.filter((p) => p.id !== id) } };
    const lido = lerCorpo(corpo);
    if (!lido.ok) return mesmo(lido.resposta);
    const erro = validar(lido.valor, true);
    if (erro) return mesmo(erro);
    const novo: Pedido = { id, cliente: lido.valor['cliente'] as string, produto: lido.valor['produto'] as string, quantidade: lido.valor['quantidade'] as number, status: lido.valor['status'] as string };
    return { resposta: r(200, novo), estado: { ...estado, pedidos: estado.pedidos.map((p) => (p.id === id ? novo : p)) } };
  }

  return mesmo(r(404, { erro: `Rota não encontrada: ${c}` }));
}

export interface MissaoApi {
  readonly pedido: string;
  readonly metodo: Metodo;
  readonly caminho: string;
  readonly status: number;
  /** Corpo que aparece no editor quando a missão começa. */
  readonly corpoInicial?: string;
  /** Condição extra sobre o estado depois da resposta. */
  readonly confere?: (e: EstadoApi) => boolean;
  readonly dica: string;
  readonly explicacao: string;
}

const json = (v: unknown) => JSON.stringify(v, null, 2);

export const MISSOES_API: Readonly<Record<'ler' | 'alterar', readonly MissaoApi[]>> = {
  ler: [
    {
      pedido: 'O sistema da expedição precisa da lista de pedidos. Liste todos.',
      metodo: 'GET', caminho: '/pedidos', status: 200,
      dica: 'Para ler, o método é GET. A coleção de pedidos fica em /pedidos.',
      explicacao: 'GET em /pedidos devolve a coleção: uma lista em JSON, entre colchetes, com um objeto por pedido.',
    },
    {
      pedido: 'Agora veja todos os detalhes do pedido 4471.',
      metodo: 'GET', caminho: '/pedidos/4471', status: 200,
      dica: 'Um pedido só fica em /pedidos seguido do número dele.',
      explicacao: 'GET em /pedidos/4471 devolve um único pedido, com todos os campos: cliente, produto, quantidade e status.',
    },
    {
      pedido: 'Um cliente pergunta pelo pedido 4472. Consulte e veja o que a API responde.',
      metodo: 'GET', caminho: '/pedidos/4472', status: 404,
      dica: 'Use o mesmo caminho de antes, trocando o número para 4472.',
      explicacao: '404: o caminho está certo, mas esse pedido não existe. A API diz isso pelo código, e o corpo explica em texto.',
    },
  ],
  alterar: [
    {
      pedido: 'A Loja Sul pediu 2 monitores. O corpo do pedido já está pronto: crie o pedido na coleção.',
      metodo: 'POST', caminho: '/pedidos', status: 201,
      corpoInicial: json({ cliente: 'Loja Sul', produto: 'Monitor 24', quantidade: 2 }),
      dica: 'Para criar, o método é POST, na coleção /pedidos (sem número: quem escolhe o número é o servidor).',
      explicacao: '201 Created: o servidor criou o pedido, escolheu o número 4480 e diz no cabeçalho Location onde ele ficou.',
    },
    {
      pedido: 'O pedido 4471 saiu para entrega. Troque o status dele de "separando" para "enviado" e mande o pedido inteiro de volta.',
      metodo: 'PUT', caminho: '/pedidos/4471', status: 200,
      corpoInicial: json({ cliente: 'Loja Centro', produto: 'Monitor 24', quantidade: 3, status: 'separando' }),
      confere: (e) => e.pedidos.find((p) => p.id === 4471)?.status === 'enviado',
      dica: 'O método que substitui um item é PUT, no endereço do pedido. No corpo, mude "separando" para "enviado", mantendo as aspas.',
      explicacao: 'PUT em /pedidos/4471 substitui o pedido pelo que você mandou. O status agora é "enviado".',
    },
    {
      pedido: 'O pedido 4480 da Loja Sul foi criado por engano. Apague.',
      metodo: 'DELETE', caminho: '/pedidos/4480', status: 204,
      confere: (e) => !e.pedidos.some((p) => p.id === 4480),
      dica: 'O método é DELETE, no endereço do pedido que você criou: /pedidos/4480.',
      explicacao: '204 No Content: apagado. Não há nada para devolver, então a resposta vem sem corpo.',
    },
  ],
};

/** O que um código de erro quer dizer, para o retorno da cena. */
export function explicarErro(status: number, metodo: Metodo): string {
  switch (status) {
    case 404: return '404: esse endereço não existe na API, ou o item não foi encontrado.';
    case 405: return `405: esse endereço existe, mas não aceita o método ${metodo}.`;
    case 400: return '400: o servidor recusou o corpo do pedido. A mensagem dele diz o que está errado.';
    default: return `${status}: a API respondeu.`;
  }
}
