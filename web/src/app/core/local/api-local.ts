import { HttpErrorResponse, HttpResponse, type HttpInterceptorFn, type HttpRequest } from '@angular/common/http';
import { from, type Observable } from 'rxjs';
import { Roles } from '../roles';
import * as A from './aprendizagem';
import * as E from './engajamento';
import * as P from './prova';
import { ler, salvar } from './estado';

/**
 * A "API" deste site: responde no próprio navegador as chamadas /api e /bff que as telas fazem, com o mesmo
 * formato da API original. Assim o front da plataforma ficou igual, sem servidor, banco ou login.
 * Qualquer outra URL (arquivos de public/, por exemplo) segue normalmente.
 */
export const apiLocalInterceptor: HttpInterceptorFn = (req, next) => {
  const url = req.url.split('?')[0]!;
  if (!url.startsWith('/api/') && !url.startsWith('/bff/')) return next(req);
  return responder(req, url);
};

type Rota = [metodo: string, padrao: RegExp, acao: (m: string[], req: HttpRequest<unknown>) => unknown];

const id = '([^/]+)';
const num = '(\\d+)';
const d = decodeURIComponent;

function corpo<T>(req: HttpRequest<unknown>): T {
  return (req.body ?? {}) as T;
}

function usuario() {
  return {
    autenticado: true,
    nome: ler().nome,
    email: null,
    roles: [Roles.TrilhaEstudar, Roles.CatalogoVitrine],
    externo: false,
    gestor: false,
    liberado: true,
    urlLogout: null,
  };
}

const ROTAS: Rota[] = [
  ['GET', /^\/bff\/user$/, () => usuario()],

  // Aprendizagem
  ['GET', /^\/api\/v1\/aprendizagem\/vitrine$/, () => A.vitrine()],
  ['GET', /^\/api\/v1\/aprendizagem\/hoje$/, () => A.hoje()],
  ['GET', /^\/api\/v1\/aprendizagem\/trilhas$/, () => A.minhasTrilhas()],
  ['GET', new RegExp(`^/api/v1/aprendizagem/trilhas/${id}$`), (m) => A.trilha(d(m[1]!))],
  [
    'POST',
    new RegExp(`^/api/v1/aprendizagem/trilhas/${id}/escolher$`),
    (m, req) => A.escolherTrilha(d(m[1]!), req.params.get('cursoId') ?? new URL(req.urlWithParams, location.origin).searchParams.get('cursoId')),
  ],
  ['DELETE', new RegExp(`^/api/v1/aprendizagem/trilhas/${id}/escolher$`), (m) => A.sairDaTrilha(d(m[1]!))],
  ['POST', new RegExp(`^/api/v1/aprendizagem/trilhas/${id}/refazer$`), (m) => A.refazerTrilha(d(m[1]!))],
  ['GET', new RegExp(`^/api/v1/aprendizagem/cursos/${id}$`), (m) => A.curso(d(m[1]!))],
  ['GET', new RegExp(`^/api/v1/aprendizagem/cursos/${id}/telas/${num}$`), (m) => A.tela(d(m[1]!), Number(m[2]))],
  [
    'POST',
    new RegExp(`^/api/v1/aprendizagem/cursos/${id}/telas/${num}/concluir$`),
    (m, req) => A.concluirTelaPlayer(d(m[1]!), Number(m[2]), corpo<{ percentualAssistido?: number | null }>(req).percentualAssistido ?? null),
  ],
  [
    'POST',
    new RegExp(`^/api/v1/aprendizagem/cursos/${id}/telas/${num}/responder$`),
    (m, req) => A.responder(d(m[1]!), Number(m[2]), corpo<{ alternativa?: string }>(req).alternativa ?? ''),
  ],
  [
    'POST',
    new RegExp(`^/api/v1/aprendizagem/cursos/${id}/telas/${num}/tentar$`),
    (m, req) => A.tentar(d(m[1]!), Number(m[2]), corpo<{ resposta?: unknown }>(req).resposta),
  ],
  ['GET', new RegExp(`^/api/v1/aprendizagem/cursos/${id}/conclusao$`), (m) => A.conclusao(d(m[1]!))],
  ['POST', new RegExp(`^/api/v1/aprendizagem/cursos/${id}/refazer$`), (m) => A.refazer(d(m[1]!))],
  ['GET', /^\/api\/v1\/aprendizagem\/competencias$/, () => E.competencias()],

  // Prova
  ['GET', new RegExp(`^/api/v1/avaliacao/cursos/${id}/prova$`), (m) => P.obter(d(m[1]!))],
  ['POST', new RegExp(`^/api/v1/avaliacao/cursos/${id}/prova/tentativas$`), (m) => P.iniciar(d(m[1]!))],
  ['GET', new RegExp(`^/api/v1/avaliacao/cursos/${id}/prova/tentativas/${id}$`), (m) => P.tentativa(d(m[1]!), d(m[2]!))],
  [
    'PUT',
    new RegExp(`^/api/v1/avaliacao/cursos/${id}/prova/tentativas/${id}/respostas/${id}$`),
    (m, req) => P.responder(d(m[1]!), d(m[2]!), d(m[3]!), corpo<{ alternativa?: string }>(req).alternativa ?? ''),
  ],
  [
    'POST',
    new RegExp(`^/api/v1/avaliacao/cursos/${id}/prova/tentativas/${id}/entregar$`),
    (m, req) => P.entregar(d(m[1]!), d(m[2]!), corpo<{ respostas?: Record<string, string> | null }>(req).respostas ?? null),
  ],
  ['GET', new RegExp(`^/api/v1/avaliacao/cursos/${id}/prova/tentativas/${id}/resultado$`), (m) => P.resultadoTentativa(d(m[1]!), d(m[2]!))],

  // Engajamento e tempo de estudo
  ['GET', /^\/api\/v1\/engajamento\/resumo$/, () => E.resumo()],
  ['GET', /^\/api\/v1\/engajamento\/crescimento$/, () => E.crescimento()],
  ['GET', /^\/api\/v1\/engajamento\/conquistas$/, () => E.conquistas()],
  [
    'GET',
    new RegExp(`^/api/v1/engajamento/cursos/${id}/recompensa$`),
    async (m) => (await E.recompensa(d(m[1]!))) ?? Promise.reject(A.naoEncontrado()),
  ],
  ['POST', /^\/api\/v1\/atividade\/sinal$/, () => E.sinal()],

  // Perfil local: só o nome que aparece no topo e nos certificados.
  ['GET', /^\/api\/v1\/me\/perfil$/, () => ({ nome: ler().nome })],
  [
    'PUT',
    /^\/api\/v1\/me\/perfil$/,
    (_m, req) => {
      const nome = (corpo<{ nome?: string }>(req).nome ?? '').trim();
      if (nome) {
        ler().nome = nome.slice(0, 80);
        salvar();
      }
      return { nome: ler().nome };
    },
  ],
  ['GET', /^\/api\/v1\/me\/notificacoes\/nao-lidas$/, () => ({ naoLidas: 0 })],
];

function responder(req: HttpRequest<unknown>, url: string): Observable<HttpResponse<unknown>> {
  return from(
    (async () => {
      for (const [metodo, padrao, acao] of ROTAS) {
        const m = metodo === req.method ? padrao.exec(url) : null;
        if (!m) continue;
        try {
          const valor = await acao(m, req);
          const vazio = valor === undefined;
          return new HttpResponse({ status: vazio ? 204 : 200, body: vazio ? null : structuredClone(valor), url: req.url });
        } catch (e) {
          throw erro(req, e);
        }
      }
      throw erro(req, A.naoEncontrado());
    })(),
  );
}

function erro(req: HttpRequest<unknown>, e: unknown): HttpErrorResponse {
  const f = e instanceof A.Falha ? e : new A.Falha(500, 'Erro', e instanceof Error ? e.message : 'Erro inesperado.');
  if (!(e instanceof A.Falha)) console.error(e);
  return new HttpErrorResponse({
    status: f.status,
    statusText: f.titulo,
    url: req.url,
    error: { type: 'about:blank', title: f.titulo, status: f.status, detail: f.detalhe },
  });
}
