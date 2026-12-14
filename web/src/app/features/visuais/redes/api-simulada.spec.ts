import { ESTADO_INICIAL, MISSOES_API, chamarApi, normalizarCaminho } from './api-simulada';

describe('api-simulada', () => {
  it('normaliza o caminho', () => {
    expect(normalizarCaminho('https://api.daten.com.br/Pedidos/')).toBe('/pedidos');
    expect(normalizarCaminho('pedidos/4471')).toBe('/pedidos/4471');
  });

  it('lista, mostra e não acha', () => {
    expect(chamarApi(ESTADO_INICIAL, 'GET', '/pedidos', '').resposta.status).toBe(200);
    expect(chamarApi(ESTADO_INICIAL, 'GET', '/pedidos/4471', '').resposta.corpo).toMatchObject({ produto: 'Monitor 24' });
    expect(chamarApi(ESTADO_INICIAL, 'GET', '/pedidos/4472', '').resposta.status).toBe(404);
    expect(chamarApi(ESTADO_INICIAL, 'GET', '/pedido', '').resposta.status).toBe(404);
  });

  it('recusa método que o caminho não aceita', () => {
    expect(chamarApi(ESTADO_INICIAL, 'DELETE', '/pedidos', '').resposta.status).toBe(405);
    expect(chamarApi(ESTADO_INICIAL, 'POST', '/pedidos/4471', '{}').resposta.status).toBe(405);
  });

  it('valida o corpo', () => {
    expect(chamarApi(ESTADO_INICIAL, 'POST', '/pedidos', '{cliente: x}').resposta.status).toBe(400);
    expect(chamarApi(ESTADO_INICIAL, 'POST', '/pedidos', '{"cliente":"A","produto":"B","quantidade":"2"}').resposta.status).toBe(400);
    expect(chamarApi(ESTADO_INICIAL, 'PUT', '/pedidos/4471', '{"cliente":"A","produto":"B","quantidade":2,"status":"perdido"}').resposta.status).toBe(400);
  });

  it('as missões de alterar funcionam em sequência', () => {
    let e = ESTADO_INICIAL;
    for (const m of MISSOES_API.alterar) {
      const corpo = (m.corpoInicial ?? '').replace('"separando"', '"enviado"');
      const res = chamarApi(e, m.metodo, m.caminho, corpo);
      e = res.estado;
      expect(res.resposta.status, m.caminho).toBe(m.status);
      expect(m.confere ? m.confere(e) : true, m.caminho).toBe(true);
    }
  });

  it('as missões de ler respondem o status esperado', () => {
    for (const m of MISSOES_API.ler) expect(chamarApi(ESTADO_INICIAL, m.metodo, m.caminho, '').resposta.status).toBe(m.status);
  });
});
