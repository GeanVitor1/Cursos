// Prova do curso (ServicoProvas, TentativaProva, SorteioProva), no navegador.

import type { AvaliacaoJson, QuestaoAvaliacaoJson } from './catalogo';
import { Falha, naoEncontrado, registrarConclusao, situacaoEstudo } from './aprendizagem';
import { type TentativaProva, agoraIso, ler, novoId, salvar } from './estado';

const provaBloqueada = () => new Falha(409, 'Prova ainda não liberada', 'Conclua todas as telas do curso para liberar a prova.');
const encerrada = () => new Falha(409, 'Tentativa encerrada', 'Esta tentativa já foi entregue. Comece uma nova.');
const invalida = () => new Falha(400, 'Resposta inválida', 'Resposta inválida.');

function aleatorio(n: number): number {
  return Math.floor(Math.random() * n);
}

function embaralhar<T>(lista: T[]): T[] {
  for (let i = lista.length - 1; i > 0; i--) {
    const j = aleatorio(i + 1);
    [lista[i], lista[j]] = [lista[j]!, lista[i]!];
  }
  return lista;
}

/** Sorteio por tópico: primeiro as questões que não caíram na tentativa anterior, revezando os tópicos. */
function sortear(def: AvaliacaoJson, usadas: Set<string>) {
  const banco = def.questoes;
  const quantidade = Math.min(Math.max(1, def.questoesPorTentativa || banco.length), banco.length);
  const topicos = [...new Set(banco.map((q) => q.topico))];
  const filas = embaralhar(
    topicos.map((tp) => {
      const doTopico = banco.filter((q) => q.topico === tp);
      return [...embaralhar(doTopico.filter((q) => !usadas.has(q.id))), ...embaralhar(doTopico.filter((q) => usadas.has(q.id)))];
    }),
  );
  const escolhidas: QuestaoAvaliacaoJson[] = [];
  while (escolhidas.length < quantidade) {
    for (const f of filas.filter((x) => x.length > 0)) {
      if (escolhidas.length === quantidade) break;
      escolhidas.push(f.shift()!);
    }
  }
  const ordem = def.embaralharQuestoes ? embaralhar(escolhidas) : escolhidas.sort((a, b) => banco.indexOf(a) - banco.indexOf(b));
  return ordem.map((q) => ({
    questaoId: q.id,
    topico: q.topico,
    alternativas: def.embaralharAlternativas ? embaralhar(q.alternativas.map((a) => a.id)) : q.alternativas.map((a) => a.id),
  }));
}

function doCurso(cursoId: string): TentativaProva[] {
  return ler()
    .tentativas.filter((t) => t.cursoId === cursoId)
    .sort((a, b) => a.numero - b.numero);
}

async function definicao(cursoId: string) {
  const e = await situacaoEstudo(cursoId);
  const def = e.conteudo.avaliacao;
  if (!def) throw naoEncontrado();
  return { e, def };
}

function montar(t: TentativaProva, def: AvaliacaoJson) {
  const questoes = new Map(def.questoes.map((q) => [q.id, q]));
  return {
    id: t.id,
    numero: t.numero,
    titulo: def.titulo,
    notaMinima: t.notaMinima,
    iniciadaEm: t.iniciadaEm,
    questoes: [...t.respostas]
      .sort((a, b) => a.ordem - b.ordem)
      .filter((r) => questoes.has(r.questaoId))
      .map((r) => {
        const q = questoes.get(r.questaoId)!;
        return {
          id: q.id,
          ordem: r.ordem,
          enunciado: q.enunciado,
          alternativas: r.alternativas
            .map((id) => q.alternativas.find((a) => a.id === id))
            .filter((a) => !!a)
            .map((a) => ({ id: a.id, texto: a.texto })),
          resposta: r.escolhida,
        };
      }),
  };
}

export async function obter(cursoId: string) {
  const { e, def } = await definicao(cursoId);
  const tentativas = doCurso(cursoId).filter((t) => !e.desde || t.iniciadaEm >= e.desde || t.entregueEm === null);
  const entregues = tentativas.filter((t) => t.entregueEm !== null);
  const oficial = entregues
    .filter((t) => t.aprovada === true)
    .sort((a, b) => a.entregueEm!.localeCompare(b.entregueEm!))[0];
  const notas = entregues.map((t) => t.nota ?? 0);
  return {
    cursoId,
    curso: e.curso.titulo,
    trilhaId: e.trilha.id,
    titulo: def.titulo,
    notaMinima: def.notaMinima,
    questoesPorTentativa: def.questoesPorTentativa,
    liberada: e.telasConcluidas || e.concluido,
    aprovada: !!oficial,
    notaOficial: oficial?.nota ?? null,
    melhorNota: notas.length ? Math.max(...notas) : null,
    tentativaAberta: tentativas.find((t) => t.entregueEm === null)?.id ?? null,
    tentativas: tentativas
      .map((t) => ({ id: t.id, numero: t.numero, iniciadaEm: t.iniciadaEm, entregueEm: t.entregueEm, nota: t.nota, aprovada: t.aprovada }))
      .reverse(),
  };
}

export async function iniciar(cursoId: string) {
  const { e, def } = await definicao(cursoId);
  if (!e.telasConcluidas && !e.concluido) throw provaBloqueada();
  const todas = doCurso(cursoId);
  const aberta = todas.find((t) => t.entregueEm === null);
  if (aberta) return montar(aberta, def);
  const anterior = todas[todas.length - 1];
  const sorteadas = sortear(def, new Set(anterior?.respostas.map((r) => r.questaoId) ?? []));
  const nova: TentativaProva = {
    id: novoId(),
    cursoId,
    versao: e.curso.versao,
    numero: (anterior?.numero ?? 0) + 1,
    notaMinima: def.notaMinima,
    iniciadaEm: agoraIso(),
    entregueEm: null,
    nota: null,
    aprovada: null,
    acertos: 0,
    respostas: sorteadas.map((q, i) => ({ ordem: i + 1, ...q, escolhida: null, correta: null })),
  };
  ler().tentativas.push(nova);
  salvar();
  return montar(nova, def);
}

function carregar(cursoId: string, tentativaId: string): TentativaProva {
  const t = ler().tentativas.find((x) => x.id === tentativaId && x.cursoId === cursoId);
  if (!t) throw naoEncontrado();
  return t;
}

export async function tentativa(cursoId: string, tentativaId: string) {
  const { def } = await definicao(cursoId);
  const t = carregar(cursoId, tentativaId);
  if (t.entregueEm) throw encerrada();
  return montar(t, def);
}

function marcar(t: TentativaProva, questaoId: string, alternativa: string): boolean {
  const r = t.respostas.find((x) => x.questaoId === questaoId);
  if (!r || !r.alternativas.includes(alternativa)) return false;
  r.escolhida = alternativa;
  return true;
}

export async function responder(cursoId: string, tentativaId: string, questaoId: string, alternativa: string): Promise<void> {
  await definicao(cursoId);
  const t = carregar(cursoId, tentativaId);
  if (t.entregueEm) throw encerrada();
  if (!marcar(t, questaoId, alternativa)) throw invalida();
  salvar();
}

function resultado(t: TentativaProva, def: AvaliacaoJson, primeira: boolean, concluido: boolean, trilhas: string[]) {
  const erros = new Map<string, number>();
  for (const r of t.respostas.filter((x) => x.correta === false)) erros.set(r.topico, (erros.get(r.topico) ?? 0) + 1);
  const revisar = [...erros.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([topico, n]) => {
      const tp = def.topicos.find((x) => x.id === topico);
      return { id: topico, titulo: tp?.titulo ?? topico, tela: tp?.tela ?? null, erros: n };
    });
  return {
    tentativaId: t.id,
    cursoId: t.cursoId,
    numero: t.numero,
    nota: t.nota ?? 0,
    notaMinima: t.notaMinima,
    aprovada: t.aprovada === true,
    acertos: t.acertos,
    total: t.respostas.length,
    revisar,
    primeiraAprovacao: primeira,
    cursoConcluido: concluido,
    trilhasConcluidas: trilhas,
  };
}

export async function entregar(cursoId: string, tentativaId: string, respostas: Record<string, string> | null) {
  const { e, def } = await definicao(cursoId);
  const t = carregar(cursoId, tentativaId);
  if (t.entregueEm) throw encerrada();
  if (!e.telasConcluidas && !e.concluido) throw provaBloqueada();
  for (const [q, a] of Object.entries(respostas ?? {})) {
    if (!marcar(t, q, a)) throw invalida();
  }
  if (t.respostas.some((r) => r.escolhida === null)) {
    salvar();
    throw new Falha(422, 'Questões sem resposta', 'Responda todas as questões antes de entregar.');
  }
  const corretas = new Map(def.questoes.map((q) => [q.id, q.alternativas.find((a) => a.correta)?.id]));
  for (const r of t.respostas) r.correta = r.escolhida === corretas.get(r.questaoId);
  t.acertos = t.respostas.filter((r) => r.correta).length;
  t.nota = Math.round((100 * t.acertos) / t.respostas.length);
  t.aprovada = t.nota >= t.notaMinima;
  t.entregueEm = agoraIso();
  const desde = e.desde ?? '';
  const primeira =
    t.aprovada && !ler().tentativas.some((x) => x.cursoId === cursoId && x.id !== t.id && x.aprovada === true && x.iniciadaEm >= desde);
  let trilhas: string[] = [];
  if (t.aprovada && !e.concluido) {
    e.p.concluidoEm = agoraIso();
    e.p.atualizadoEm = e.p.concluidoEm;
    trilhas = registrarConclusao(e.cat, e.p);
  }
  salvar();
  return resultado(t, def, primeira, e.concluido || t.aprovada, trilhas);
}

export async function resultadoTentativa(cursoId: string, tentativaId: string) {
  const { e, def } = await definicao(cursoId);
  const t = carregar(cursoId, tentativaId);
  if (!t.entregueEm) throw naoEncontrado();
  const desde = e.desde ?? '';
  const primeira =
    t.aprovada === true &&
    !ler().tentativas.some(
      (x) => x.cursoId === cursoId && x.aprovada === true && x.entregueEm !== null && x.entregueEm < t.entregueEm! && x.iniciadaEm >= desde,
    );
  return resultado(t, def, primeira, e.concluido, []);
}
