import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiLocalInterceptor } from './api-local';
import { aceita, corrigir } from './corretor';

// Curso mínimo no formato que o td-conteudo exporta: texto, atividade (escrever), questão e prova.
const catalogo = {
  academias: [{ id: 'idiomas', titulo: 'Idiomas', descricao: null, ordem: 1 }],
  trilhas: [{ id: 'ingles', titulo: 'Inglês', descricao: null, academia: 'idiomas', cursos: ['ingles-a1'] }],
  competencias: [{ id: 'ingles', titulo: 'Inglês', descricao: null, ordem: 1, niveis: [{ nivel: 1, titulo: 'A1', trilhas: ['ingles'] }] }],
  cursos: [
    {
      id: 'ingles-a1',
      titulo: 'Inglês · Nível 1',
      descricao: null,
      duracaoMinutos: 10,
      xp: 50,
      competencias: ['ingles'],
      versao: 'v1',
      temProva: true,
      modulos: [{ titulo: 'Saudações', telas: 3 }],
    },
  ],
};

const curso = {
  id: 'ingles-a1',
  versao: 'v1',
  regra: 'manter',
  modulos: [
    {
      titulo: 'Saudações',
      telas: [
        { tipo: 'texto', titulo: 'Oi', conteudo: { blocos: [] }, gabarito: null, minimoAssistido: null },
        {
          tipo: 'atividade',
          titulo: 'Escreva',
          conteudo: { blocos: [], atividade: { formato: 'escrever', totalDicas: 1 } },
          gabarito: { formato: 'escrever', dicas: ['Começa com H.'], explicacao: 'Hello é oi.', solucao: 'Hello', respostas: ['Hello', 'Hi'] },
          minimoAssistido: null,
        },
        {
          tipo: 'questao',
          titulo: 'Escolha',
          conteudo: { blocos: [], alternativas: [{ id: 'a', texto: 'Bye' }, { id: 'b', texto: 'Hi' }] },
          gabarito: { alternativas: [{ id: 'a', correta: false, explicacao: 'É tchau.' }, { id: 'b', correta: true, explicacao: 'É oi.' }] },
          minimoAssistido: null,
        },
      ],
    },
  ],
  avaliacao: {
    titulo: 'Prova',
    notaMinima: 50,
    questoesPorTentativa: 2,
    embaralharQuestoes: false,
    embaralharAlternativas: false,
    topicos: [{ id: 'oi', titulo: 'Saudações', tela: 1 }],
    questoes: [
      { id: 'q1', topico: 'oi', enunciado: [], alternativas: [{ id: 'a', texto: 'Hi', correta: true }, { id: 'b', texto: 'Bye' }] },
      { id: 'q2', topico: 'oi', enunciado: [], alternativas: [{ id: 'a', texto: 'Bye' }, { id: 'b', texto: 'Hello', correta: true }] },
    ],
  },
};

describe('corretor', () => {
  it('ignora maiúsculas, espaços e ; final, mas não o texto entre aspas', () => {
    expect(aceita(['SELECT Nome FROM Produtos;'], 'select  nome\nfrom produtos')).toBe(true);
    expect(aceita(["WHERE x = 'São Paulo'"], "where x='são paulo'")).toBe(true);
    expect(aceita(["WHERE x = 'São Paulo'"], "where x='SãoPaulo'")).toBe(false);
  });

  it('corrige cada formato', () => {
    const base = { dicas: [], explicacao: '', solucao: '' };
    expect(corrigir({ ...base, formato: 'escolha', correta: 'b' }, 'b')).toBe(true);
    expect(corrigir({ ...base, formato: 'verdadeiro-falso', verdadeiro: false }, false)).toBe(true);
    expect(corrigir({ ...base, formato: 'ordenar', ordem: ['x', 'y'] }, ['y', 'x'])).toBe(false);
    expect(corrigir({ ...base, formato: 'pares', pares: { a: '1', b: '2' } }, { b: '2', a: '1' })).toBe(true);
    expect(corrigir({ ...base, formato: 'completar', lacunas: [['am', "'m"]] }, ["'m"])).toBe(true);
    expect(corrigir({ ...base, formato: 'achar-erro', linha: 2 }, 2)).toBe(true);
  });

  it('em idioma, ignora pontuação, vírgula e o apóstrofo do celular', () => {
    const base = { dicas: [], explicacao: '', solucao: '', idioma: true };
    expect(corrigir({ ...base, formato: 'escrever', respostas: ["I'm fine, thanks."] }, 'i’m fine thanks')).toBe(true);
    expect(corrigir({ ...base, formato: 'escrever', respostas: ['My name is Lucas.'] }, 'My name is Lucas')).toBe(true);
    expect(corrigir({ ...base, formato: 'escrever', respostas: ['My name is Lucas.'] }, 'My name Lucas')).toBe(false);
    expect(corrigir({ ...base, formato: 'completar', lacunas: [['your']] }, ['Your'])).toBe(true);
    expect(corrigir({ ...base, idioma: false, formato: 'escrever', respostas: ['My name is Lucas.'] }, 'My name is Lucas')).toBe(false);
  });
});

describe('API local', () => {
  let http: HttpClient;
  const base = '/api/v1/aprendizagem/cursos/ingles-a1';

  beforeAll(() => {
    localStorage.clear();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const corpo = url.endsWith('catalogo.json') ? catalogo : url.endsWith('ingles-a1.json') ? curso : null;
        return { ok: corpo !== null, json: async () => corpo } as Response;
      }),
    );
  });

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([apiLocalInterceptor]))] });
    http = TestBed.inject(HttpClient);
  });

  afterAll(() => vi.unstubAllGlobals());

  const get = <T>(url: string) => firstValueFrom(http.get<T>(url));
  const post = <T>(url: string, corpo: unknown = {}) => firstValueFrom(http.post<T>(url, corpo));

  it('percorre o curso: tela travada, atividade com dica, questão, prova e conclusão', async () => {
    const c = await get<{ telas: { tipo: string }[]; maiorLiberada: number }>(base);
    expect(c.telas.map((t) => t.tipo)).toEqual(['Texto', 'Atividade', 'Questao']);
    expect(c.maiorLiberada).toBe(1);

    // Tela 2 ainda não abre.
    await expect(get(`${base}/telas/2`)).rejects.toMatchObject({ status: 409 });
    await post(`${base}/telas/1/concluir`);

    // Atividade: erro libera a dica, acerto resolve; sem resolver, o Continuar não passa.
    await expect(post(`${base}/telas/2/concluir`)).rejects.toMatchObject({ status: 409 });
    const erro = await post<{ dicas: string[]; resolvida: boolean }>(`${base}/telas/2/tentar`, { resposta: 'Bye' });
    expect(erro).toMatchObject({ resolvida: false, dicas: ['Começa com H.'] });
    const certo = await post<{ resolvida: boolean; dePrimeira: boolean }>(`${base}/telas/2/tentar`, { resposta: ' hi ' });
    expect(certo).toMatchObject({ resolvida: true, dePrimeira: false });
    await post(`${base}/telas/2/concluir`);

    const r = await post<{ correta: boolean }>(`${base}/telas/3/responder`, { alternativa: 'b' });
    expect(r.correta).toBe(true);
    const avanco = await post<{ cursoConcluido: boolean; provaPendente: boolean }>(`${base}/telas/3/concluir`);
    expect(avanco).toMatchObject({ cursoConcluido: false, provaPendente: true });

    // Prova: reprova, depois aprova e conclui o curso e a formação.
    const pr = '/api/v1/avaliacao/cursos/ingles-a1/prova';
    const t1 = await post<{ id: string; questoes: { id: string }[] }>(`${pr}/tentativas`);
    expect(t1.questoes.map((q) => q.id)).toEqual(['q1', 'q2']);
    const ruim = await post<{ aprovada: boolean; revisar: { tela: number }[] }>(`${pr}/tentativas/${t1.id}/entregar`, {
      respostas: { q1: 'b', q2: 'a' },
    });
    expect(ruim).toMatchObject({ aprovada: false, revisar: [{ tela: 1 }] });
    const t2 = await post<{ id: string }>(`${pr}/tentativas`);
    const bom = await post<{ aprovada: boolean; cursoConcluido: boolean; trilhasConcluidas: string[] }>(
      `${pr}/tentativas/${t2.id}/entregar`,
      { respostas: { q1: 'a', q2: 'b' } },
    );
    expect(bom).toMatchObject({ aprovada: true, cursoConcluido: true, trilhasConcluidas: ['Inglês'] });

    // XP do curso + bônus da formação, certificado e nível da competência.
    const rec = await get<{ xpGanho: number; certificados: unknown[] }>('/api/v1/engajamento/cursos/ingles-a1/recompensa');
    expect(rec.xpGanho).toBe(250);
    expect(rec.certificados).toHaveLength(1);
    const comps = await get<{ nivel: number }[]>('/api/v1/aprendizagem/competencias');
    expect(comps[0]!.nivel).toBe(1);

    // Refazer zera o curso e reabre a formação.
    await post(`${base}/refazer`);
    const hoje = await get<{ pendentes: { percentual: number }[] }>('/api/v1/aprendizagem/hoje');
    expect(hoje.pendentes[0]!.percentual).toBe(0);
  });

  it('URL desconhecida da API responde 404', async () => {
    await expect(get('/api/v1/equipe/pessoas')).rejects.toMatchObject({ status: 404 });
  });
});
