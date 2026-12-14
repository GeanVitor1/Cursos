// O que o servidor fazia para quem estuda (ServicoAprendizagem, RegrasTrilha, Progresso), agora no navegador.
// As respostas têm o mesmo formato dos DTOs da API (core/api/schema.d.ts), então as telas não mudaram.

import {
  type CatalogoJson,
  type CursoJson,
  type CursoResumoJson,
  type GabaritoAtividade,
  type GabaritoQuestao,
  type TelaOrdenada,
  type TipoTelaJson,
  type TrilhaJson,
  carregarCatalogo,
  carregarCurso,
  telasDoCurso,
  totalTelas,
} from './catalogo';
import { MAX_RESPOSTA, corrigir, tentativasAteRevelar } from './corretor';
import { type Atribuicao, type Progresso, type ProgressoTela, agoraIso, ler, novoId, salvar } from './estado';

/** Falha com o mesmo status e título que a API devolvia (o front mostra o título/detalhe). */
export class Falha extends Error {
  constructor(
    readonly status: number,
    readonly titulo: string,
    readonly detalhe: string,
  ) {
    super(detalhe);
  }
}

export const naoEncontrado = (): Falha => new Falha(404, 'Não encontrado', 'Não encontrado.');
const telaBloqueada = () => new Falha(409, 'Tela ainda não liberada', 'Conclua as telas anteriores primeiro.');

const TIPOS: Record<TipoTelaJson, string> = {
  texto: 'Texto',
  video: 'Video',
  imagem: 'Imagem',
  documento: 'Documento',
  questao: 'Questao',
  simulacao: 'Simulacao',
  atividade: 'Atividade',
};

// ---------------------------------------------------------------- regras de progresso (Domain/Entidades.cs)

export function telasVistas(p: Progresso): number {
  return p.telas.filter((t) => t.vistaEm !== null).length;
}

export function telasConcluidas(p: Progresso): boolean {
  return p.totalTelas > 0 && telasVistas(p) >= p.totalTelas;
}

export function percentual(p: Progresso): number {
  if (p.concluidoEm) return 100;
  if (p.totalTelas === 0) return 0;
  return Math.min(p.exigeProva ? 99 : 100, Math.floor((100 * telasVistas(p)) / p.totalTelas));
}

function podeAbrir(p: Progresso, ordem: number): boolean {
  return ordem >= 1 && ordem <= p.totalTelas && (p.concluidoEm !== null || ordem <= p.maiorLiberada);
}

function telaDo(p: Progresso | undefined, ordem: number): ProgressoTela | undefined {
  return p?.telas.find((t) => t.ordem === ordem);
}

function obterOuCriar(p: Progresso, ordem: number): ProgressoTela {
  let t = telaDo(p, ordem);
  if (!t) {
    t = { ordem, vistaEm: null, percentualAssistido: null, resposta: null, acertou: null, tentativas: 0 };
    p.telas.push(t);
  }
  return t;
}

export function registrarResposta(p: Progresso, ordem: number, resposta: string, correta: boolean): void {
  const t = obterOuCriar(p, ordem);
  t.resposta = resposta;
  t.acertou = correta;
  t.tentativas++;
  p.atualizadoEm = agoraIso();
}

/** Conclui a tela; devolve true se isso concluiu o curso (curso sem prova). */
function concluirTela(p: Progresso, ordem: number, assistido: number | null): boolean {
  const agora = agoraIso();
  const t = obterOuCriar(p, ordem);
  t.vistaEm ??= agora;
  if (assistido !== null) t.percentualAssistido = Math.max(t.percentualAssistido ?? 0, Math.min(100, Math.max(0, assistido)));
  p.maiorLiberada = Math.max(p.maiorLiberada, Math.min(ordem + 1, p.totalTelas));
  p.telaAtual = Math.min(ordem + 1, p.totalTelas);
  p.atualizadoEm = agora;
  if (!p.concluidoEm && !p.exigeProva && telasConcluidas(p)) {
    p.concluidoEm = agora;
    return true;
  }
  return false;
}

function iniciarVersao(p: Progresso, versao: string, total: number, exigeProva: boolean): void {
  p.versao = versao;
  p.exigeProva = exigeProva;
  p.totalTelas = total;
  p.telaAtual = 1;
  p.maiorLiberada = 1;
  p.atualizadoEm = agoraIso();
}

// ---------------------------------------------------------------- consultas compartilhadas

export function concluidos(): Set<string> {
  return new Set(
    ler()
      .conclusoes.filter((c) => c.arquivadaEm === null)
      .map((c) => c.cursoId),
  );
}

function atribuicoesAtivas(): Atribuicao[] {
  return ler().atribuicoes.filter((a) => a.removidaEm === null);
}

export function cursoInfo(cat: CatalogoJson, id: string): CursoResumoJson | undefined {
  return cat.cursos.find((c) => c.id === id);
}

/** Cursos da formação que existem no catálogo (a ordem do arquivo é a ordem dos níveis). */
export function cursosValidos(cat: CatalogoJson, t: TrilhaJson): CursoResumoJson[] {
  return t.cursos.map((id) => cursoInfo(cat, id)).filter((c): c is CursoResumoJson => !!c);
}

function cursosDaAtribuicao(cat: CatalogoJson, a: Atribuicao, t: TrilhaJson): CursoResumoJson[] {
  const validos = cursosValidos(cat, t);
  return a.cursoId ? validos.filter((c) => c.id === a.cursoId) : validos;
}

function nomeAtribuicao(cat: CatalogoJson, a: Atribuicao, t: TrilhaJson): string {
  return a.cursoId ? (cursoInfo(cat, a.cursoId)?.titulo ?? t.titulo) : t.titulo;
}

export function percentualCurso(c: CursoResumoJson, feitos: Set<string>): number {
  if (feitos.has(c.id)) return 100;
  const p = ler().progressos[c.id];
  return p ? percentual(p) : 0;
}

function percentualTrilha(cursos: CursoResumoJson[], feitos: Set<string>): number {
  if (cursos.length === 0) return 0;
  return Math.floor(cursos.reduce((s, c) => s + percentualCurso(c, feitos), 0) / cursos.length);
}

function academia(cat: CatalogoJson, t: TrilhaJson): string {
  return cat.academias.find((a) => a.id === t.academia)?.titulo ?? t.academia;
}

function resumir(cat: CatalogoJson, a: Atribuicao, t: TrilhaJson, feitos: Set<string>) {
  const cursos = cursosDaAtribuicao(cat, a, t);
  const proximo = cursos.find((c) => !feitos.has(c.id));
  return {
    id: a.id,
    trilhaId: t.id,
    trilha: t.titulo,
    descricao: t.descricao,
    academia: academia(cat, t),
    academiaSlug: t.academia,
    origem: a.origem,
    prazo: null,
    situacao: a.concluidaEm ? 'Concluida' : 'EmDia',
    percentual: a.concluidaEm ? 100 : percentualTrilha(cursos, feitos),
    cursosConcluidos: cursos.filter((c) => feitos.has(c.id)).length,
    totalCursos: cursos.length,
    duracaoMinutos: cursos.reduce((s, c) => s + c.duracaoMinutos, 0),
    proximoCursoId: proximo?.id ?? null,
    proximoCurso: proximo?.titulo ?? null,
    atribuidaEm: a.atribuidaEm,
    concluidaEm: a.concluidaEm,
    cursoAvulsoId: a.cursoId,
    cursoAvulso: a.cursoId ? nomeAtribuicao(cat, a, t) : null,
    refazerPedido: false,
    concluidaAntesEm: a.concluidaAntesEm,
    atribuidaPorNome: null,
  };
}

function resumos(cat: CatalogoJson, feitos: Set<string>) {
  return atribuicoesAtivas()
    .map((a) => {
      const t = cat.trilhas.find((x) => x.id === a.trilhaId);
      return t ? resumir(cat, a, t, feitos) : null;
    })
    .filter((r): r is ReturnType<typeof resumir> => r !== null);
}

/** Marca como concluídas as atribuições abertas cujos cursos estão todos concluídos. Devolve os nomes. */
export function atualizarConclusoes(cat: CatalogoJson): string[] {
  const feitos = concluidos();
  const nomes: string[] = [];
  for (const a of atribuicoesAtivas().filter((x) => x.concluidaEm === null)) {
    const t = cat.trilhas.find((x) => x.id === a.trilhaId);
    if (!t) continue;
    const cursos = cursosDaAtribuicao(cat, a, t);
    if (cursos.length > 0 && cursos.every((c) => feitos.has(c.id))) {
      a.concluidaEm = agoraIso();
      nomes.push(nomeAtribuicao(cat, a, t));
    }
  }
  return nomes;
}

/** O curso acabou de ser concluído (última tela ou prova aprovada): grava a conclusão e fecha formações. */
export function registrarConclusao(cat: CatalogoJson, p: Progresso): string[] {
  const e = ler();
  if (!e.conclusoes.some((c) => c.cursoId === p.cursoId && c.versao === p.versao && c.arquivadaEm === null)) {
    e.conclusoes.push({ cursoId: p.cursoId, versao: p.versao, concluidaEm: agoraIso(), arquivadaEm: null });
  }
  const trilhas = atualizarConclusoes(cat);
  salvar();
  return trilhas;
}

/** Põe na lista, como escolha própria, a formação inteira ou só um curso dela. */
function colocarNaLista(cat: CatalogoJson, t: TrilhaJson, soCurso: string | null = null): Atribuicao {
  const e = ler();
  const ativas = atribuicoesAtivas().filter((a) => a.trilhaId === t.id);
  const existente = ativas.find((a) => a.cursoId === null) ?? ativas.find((a) => soCurso !== null && a.cursoId === soCurso);
  if (existente) return existente;
  const agora = agoraIso();
  const nova: Atribuicao = {
    id: novoId(),
    trilhaId: t.id,
    cursoId: soCurso,
    origem: 'EscolhaPropria',
    atribuidaEm: agora,
    concluidaEm: null,
    concluidaAntesEm: null,
    removidaEm: null,
  };
  e.atribuicoes.push(nova);
  if (soCurso === null) {
    // A formação inteira cobre os cursos avulsos que você tinha escolhido dela.
    for (const a of ativas.filter((x) => x.cursoId !== null && x.concluidaEm === null)) a.removidaEm = agora;
  }
  atualizarConclusoes(cat);
  salvar();
  return nova;
}

/** Acesso ao curso: pela formação na sua lista (a mais antiga), senão por qualquer formação do catálogo. */
async function acesso(cursoId: string): Promise<{ cat: CatalogoJson; trilha: TrilhaJson; curso: CursoResumoJson; naLista: boolean }> {
  const cat = await carregarCatalogo();
  const curso = cursoInfo(cat, cursoId);
  if (!curso) throw naoEncontrado();
  const naLista = atribuicoesAtivas()
    .filter((a) => a.cursoId === null || a.cursoId === cursoId)
    .sort((a, b) => a.atribuidaEm.localeCompare(b.atribuidaEm));
  for (const a of naLista) {
    const t = cat.trilhas.find((x) => x.id === a.trilhaId);
    if (t && t.cursos.includes(cursoId)) return { cat, trilha: t, curso, naLista: true };
  }
  const t = cat.trilhas.find((x) => x.cursos.includes(cursoId));
  if (!t) throw naoEncontrado();
  return { cat, trilha: t, curso, naLista: false };
}

/** Progresso no curso, criado na primeira abertura e migrado de versão se o curso pedir. */
async function progresso(curso: CursoResumoJson): Promise<{ p: Progresso; conteudo: CursoJson }> {
  const conteudo = await carregarCurso(curso.id);
  if (!conteudo) throw naoEncontrado();
  const e = ler();
  let p = e.progressos[curso.id];
  const total = totalTelas(curso);
  if (!p) {
    const agora = agoraIso();
    p = {
      cursoId: curso.id,
      versao: curso.versao,
      totalTelas: total,
      telaAtual: 1,
      maiorLiberada: 1,
      exigeProva: curso.temProva,
      iniciadoEm: agora,
      atualizadoEm: agora,
      concluidoEm: null,
      telas: [],
    };
    e.progressos[curso.id] = p;
    salvar();
  } else if (p.versao !== curso.versao && !p.concluidoEm) {
    // Site estático: só a versão atual existe. "manter" guarda o que você já viu e ajusta o total de telas;
    // "migrar" recomeça do início, como no servidor.
    if (conteudo.regra === 'migrar') {
      p.telas = [];
      iniciarVersao(p, curso.versao, total, curso.temProva);
    } else {
      p.versao = curso.versao;
      p.totalTelas = total;
      p.exigeProva = curso.temProva;
      p.telas = p.telas.filter((t) => t.ordem <= total);
      p.maiorLiberada = Math.min(Math.max(1, p.maiorLiberada), total);
      p.telaAtual = Math.min(Math.max(1, p.telaAtual), total);
    }
    salvar();
  }
  return { p, conteudo };
}

// ---------------------------------------------------------------- endpoints de /api/v1/aprendizagem

function cursoAvulso(c: CursoResumoJson, nivel: number, feitos: Set<string>, naLista: boolean) {
  return {
    id: c.id,
    nivel,
    titulo: c.titulo,
    descricao: c.descricao,
    duracaoMinutos: c.duracaoMinutos,
    percentual: percentualCurso(c, feitos),
    concluido: feitos.has(c.id),
    naLista,
  };
}

export async function vitrine() {
  const cat = await carregarCatalogo();
  const feitos = concluidos();
  const ativas = atribuicoesAtivas();
  return cat.trilhas
    .map((t) => {
      const cursos = cursosValidos(cat, t);
      if (cursos.length === 0) return null;
      const daTrilha = ativas.filter((a) => a.trilhaId === t.id);
      return {
        id: t.id,
        titulo: t.titulo,
        descricao: t.descricao,
        academia: academia(cat, t),
        academiaSlug: t.academia,
        cursos: cursos.length,
        duracaoMinutos: cursos.reduce((s, c) => s + c.duracaoMinutos, 0),
        percentual: percentualTrilha(cursos, feitos),
        origem: daTrilha.find((a) => a.cursoId === null)?.origem ?? null,
        concluida: cursos.every((c) => feitos.has(c.id)),
        cursosAvulsos: cursos.map((c, i) =>
          cursoAvulso(c, i + 1, feitos, daTrilha.some((a) => a.cursoId === null || a.cursoId === c.id)),
        ),
      };
    })
    .filter((v) => v !== null);
}

export async function escolherTrilha(trilhaId: string, cursoId: string | null) {
  const cat = await carregarCatalogo();
  const t = cat.trilhas.find((x) => x.id === trilhaId);
  const validos = t ? cursosValidos(cat, t) : [];
  if (!t || validos.length === 0 || (cursoId && !validos.some((c) => c.id === cursoId))) throw naoEncontrado();
  const a = colocarNaLista(cat, t, cursoId);
  return resumir(cat, a, t, concluidos());
}

export async function sairDaTrilha(trilhaId: string): Promise<void> {
  const ativas = atribuicoesAtivas().filter((a) => a.trilhaId === trilhaId);
  if (ativas.length === 0) throw naoEncontrado();
  const removiveis = ativas.filter((a) => a.concluidaEm === null);
  if (removiveis.length === 0) {
    throw new Falha(409, 'Formação concluída', 'Formações concluídas ficam na lista.');
  }
  const agora = agoraIso();
  for (const a of removiveis) a.removidaEm = agora;
  salvar();
}

export async function hoje() {
  const cat = await carregarCatalogo();
  const feitos = concluidos();
  const todos = resumos(cat, feitos);
  const pendentes = todos
    .filter((r) => r.situacao !== 'Concluida')
    .sort((a, b) => a.atribuidaEm.localeCompare(b.atribuidaEm));
  return {
    continuar: continuar(cat, feitos, pendentes),
    pendentes,
    concluidas: todos.filter((r) => r.situacao === 'Concluida').length,
    atrasadas: 0,
  };
}

function continuar(cat: CatalogoJson, feitos: Set<string>, pendentes: ReturnType<typeof resumir>[]) {
  const emAndamento = Object.values(ler().progressos)
    .filter((p) => !p.concluidoEm)
    .sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm));
  for (const p of emAndamento) {
    for (const a of pendentes) {
      const t = cat.trilhas.find((x) => x.id === a.trilhaId)!;
      const c = cursosValidos(cat, t).find((x) => x.id === p.cursoId);
      if (c) {
        const restantes = Math.ceil(c.duracaoMinutos * (1 - percentual(p) / 100));
        return {
          cursoId: c.id,
          curso: c.titulo,
          trilhaId: t.id,
          trilha: t.titulo,
          telaAtual: p.telaAtual,
          totalTelas: p.totalTelas,
          percentual: percentual(p),
          minutosRestantes: Math.max(1, restantes),
        };
      }
    }
  }
  const primeira = pendentes.find((a) => a.proximoCursoId !== null);
  if (!primeira) return null;
  const curso = cursoInfo(cat, primeira.proximoCursoId!)!;
  return {
    cursoId: curso.id,
    curso: curso.titulo,
    trilhaId: primeira.trilhaId,
    trilha: primeira.trilha,
    telaAtual: 1,
    totalTelas: totalTelas(curso),
    percentual: 0,
    minutosRestantes: curso.duracaoMinutos,
  };
}

export async function minhasTrilhas() {
  const cat = await carregarCatalogo();
  return resumos(cat, concluidos()).sort(
    (a, b) => Number(a.concluidaEm !== null) - Number(b.concluidaEm !== null) || a.trilha.localeCompare(b.trilha),
  );
}

function licoes(telas: TelaOrdenada[], p: Progresso | undefined, cursoConcluido: boolean) {
  const saida: {
    titulo: string;
    primeiraTela: number;
    telas: number;
    exercicios: number;
    situacao: string;
    nota: number | null;
  }[] = [];
  let i = 0;
  while (i < telas.length) {
    const inicio = i;
    while (i < telas.length && telas[i]!.modulo === telas[inicio]!.modulo) i++;
    const daLicao = telas.slice(inicio, i);
    const exercicios = daLicao.filter((t) => t.tipo === 'questao' || t.tipo === 'atividade');
    const primeira = daLicao[0]!.ordem;
    const vistas = daLicao.filter((t) => telaDo(p, t.ordem)?.vistaEm).length;
    let situacao: string;
    if (cursoConcluido || vistas === daLicao.length) situacao = 'Concluida';
    else if (!p) situacao = saida.length === 0 ? 'Liberada' : 'Bloqueada';
    else if (primeira <= p.maiorLiberada) situacao = vistas > 0 || p.telaAtual >= primeira ? 'EmAndamento' : 'Liberada';
    else situacao = 'Bloqueada';
    let nota: number | null = null;
    if (situacao === 'Concluida' && exercicios.length > 0 && p) {
      const dePrimeira = exercicios.filter((t) => {
        const pt = telaDo(p, t.ordem);
        return pt?.acertou === true && pt.tentativas === 1;
      }).length;
      nota = Math.round((100 * dePrimeira) / exercicios.length);
    }
    saida.push({ titulo: daLicao[0]!.modulo, primeiraTela: primeira, telas: daLicao.length, exercicios: exercicios.length, situacao, nota });
  }
  return saida;
}

export async function trilha(trilhaId: string) {
  const cat = await carregarCatalogo();
  const t = cat.trilhas.find((x) => x.id === trilhaId);
  if (!t) throw naoEncontrado();
  const feitos = concluidos();
  const ativas = atribuicoesAtivas().filter((a) => a.trilhaId === trilhaId);
  const completa = ativas.find((a) => a.cursoId === null);
  const avulsas = ativas.filter((a) => a.cursoId !== null).sort((a, b) => a.atribuidaEm.localeCompare(b.atribuidaEm));
  const a = completa ?? avulsas[0];
  const cursos = cursosValidos(cat, t);
  if (!a && cursos.length === 0) throw naoEncontrado();
  const resumo = a ? resumir(cat, a, t, feitos) : null;
  const concluida = cursos.length > 0 && cursos.every((c) => feitos.has(c.id));
  const progressos = ler().progressos;
  const lista = [];
  for (const c of cursos) {
    const conteudo = await carregarCurso(c.id);
    lista.push({
      id: c.id,
      titulo: c.titulo,
      descricao: c.descricao,
      duracaoMinutos: c.duracaoMinutos,
      xp: c.xp,
      situacao: feitos.has(c.id) ? 'Concluido' : progressos[c.id] ? 'EmAndamento' : 'NaoIniciado',
      percentual: percentualCurso(c, feitos),
      disponivel: true,
      bloqueado: false,
      licoes: conteudo ? licoes(telasDoCurso(conteudo), progressos[c.id], feitos.has(c.id)) : [],
      temProva: c.temProva,
    });
  }
  return {
    trilhaId: t.id,
    titulo: t.titulo,
    descricao: t.descricao,
    academia: academia(cat, t),
    prazo: null,
    situacao: resumo?.situacao ?? (concluida ? 'Concluida' : 'EmDia'),
    percentual: completa ? resumo!.percentual : percentualTrilha(cursos, feitos),
    cursos: lista,
    origem: a?.origem ?? null,
    podeSair: completa ? completa.concluidaEm === null : avulsas.some((x) => x.concluidaEm === null),
    formacaoNaLista: !!completa,
    cursosAvulsosNaLista: avulsas.map((x) => x.cursoId!),
    atribuidaPorNome: null,
  };
}

export async function curso(cursoId: string) {
  const { cat, trilha: t, curso: c, naLista } = await acesso(cursoId);
  if (!naLista) colocarNaLista(cat, t);
  const { p, conteudo } = await progresso(c);
  return {
    cursoId: c.id,
    titulo: c.titulo,
    duracaoMinutos: c.duracaoMinutos,
    xp: c.xp,
    versao: 1,
    telaAtual: p.telaAtual,
    maiorLiberada: p.concluidoEm ? p.totalTelas : p.maiorLiberada,
    concluido: p.concluidoEm !== null,
    trilhaId: t.id,
    trilha: t.titulo,
    telas: telasDoCurso(conteudo).map((x) => ({
      ordem: x.ordem,
      modulo: x.modulo,
      tipo: TIPOS[x.tipo],
      titulo: x.titulo,
      vista: !!telaDo(p, x.ordem)?.vistaEm,
      minimoAssistido: x.minimoAssistido,
    })),
    exigeProva: p.exigeProva,
    telasConcluidas: telasConcluidas(p),
  };
}

function corrigirQuestao(g: GabaritoQuestao, escolhida: string) {
  return {
    alternativa: escolhida,
    correta: g.alternativas.some((a) => a.id === escolhida && a.correta),
    explicacoes: g.alternativas
      .filter((a) => a.id === escolhida || a.correta)
      .map((a) => ({ alternativa: a.id, correta: a.correta, explicacao: a.explicacao })),
  };
}

/** Cada erro libera a próxima dica; esgotadas as dicas, o erro seguinte mostra a resposta e a explicação. */
function estadoAtividade(g: GabaritoAtividade, t: ProgressoTela | undefined) {
  const tentativas = t?.tentativas ?? 0;
  const acertou = t?.acertou === true;
  const erros = tentativas - (acertou ? 1 : 0);
  const resolvida = acertou || erros >= tentativasAteRevelar(g);
  return {
    resolvida,
    correta: acertou,
    dePrimeira: acertou && tentativas === 1,
    tentativas,
    totalDicas: g.dicas.length,
    dicas: g.dicas.slice(0, Math.min(erros, g.dicas.length)),
    explicacao: resolvida ? g.explicacao : null,
    solucao: resolvida ? g.solucao : null,
  };
}

async function telaLiberada(cursoId: string, ordem: number) {
  const ctx = await acesso(cursoId);
  const { p, conteudo } = await progresso(ctx.curso);
  if (!podeAbrir(p, ordem)) throw ordem >= 1 && ordem <= p.totalTelas ? telaBloqueada() : naoEncontrado();
  const tela = telasDoCurso(conteudo).find((t) => t.ordem === ordem);
  if (!tela) throw naoEncontrado();
  return { ...ctx, p, tela };
}

export async function tela(cursoId: string, ordem: number) {
  const { p, tela: t } = await telaLiberada(cursoId, ordem);
  p.telaAtual = ordem;
  p.atualizadoEm = agoraIso();
  salvar();
  const pt = telaDo(p, ordem);
  return {
    ordem: t.ordem,
    modulo: t.modulo,
    tipo: TIPOS[t.tipo],
    titulo: t.titulo,
    minimoAssistido: t.minimoAssistido,
    vista: !!pt?.vistaEm,
    conteudo: t.conteudo,
    resposta: t.tipo === 'questao' && pt?.resposta ? corrigirQuestao(t.gabarito as GabaritoQuestao, pt.resposta) : null,
    simulacaoAprovada: t.tipo === 'simulacao' && pt?.acertou === true,
    atividade: t.tipo === 'atividade' ? estadoAtividade(t.gabarito as GabaritoAtividade, pt) : null,
  };
}

export async function concluirTelaPlayer(cursoId: string, ordem: number, assistido: number | null) {
  const { cat, p, tela: t } = await telaLiberada(cursoId, ordem);
  const pt = telaDo(p, ordem);
  const jaVista = !!pt?.vistaEm;
  if (!jaVista && t.tipo === 'video' && t.minimoAssistido !== null && (assistido ?? 0) < t.minimoAssistido) {
    throw new Falha(409, 'Vídeo incompleto', 'Assista ao vídeo até o mínimo pedido para continuar.');
  }
  if (!jaVista && t.tipo === 'questao' && !pt?.resposta) {
    throw new Falha(409, 'Questão sem resposta', 'Responda a questão para continuar.');
  }
  if (!jaVista && t.tipo === 'simulacao' && pt?.acertou !== true) {
    throw new Falha(409, 'Simulação pendente', 'Seja aprovado na simulação para continuar.');
  }
  if (!jaVista && t.tipo === 'atividade' && !estadoAtividade(t.gabarito as GabaritoAtividade, pt).resolvida) {
    throw new Falha(409, 'Atividade pendente', 'Resolva a atividade para continuar.');
  }
  const concluiuAgora = concluirTela(p, ordem, assistido);
  const trilhas = concluiuAgora ? registrarConclusao(cat, p) : [];
  salvar();
  return {
    proxima: ordem < p.totalTelas ? ordem + 1 : null,
    cursoConcluido: p.concluidoEm !== null,
    trilhasConcluidas: trilhas,
    provaPendente: p.exigeProva && !p.concluidoEm && telasConcluidas(p),
  };
}

export async function responder(cursoId: string, ordem: number, alternativa: string) {
  const { p, tela: t } = await telaLiberada(cursoId, ordem);
  if (t.tipo !== 'questao') throw new Falha(400, 'Resposta inválida', 'Alternativa inválida.');
  const g = t.gabarito as GabaritoQuestao;
  if (!g.alternativas.some((a) => a.id === alternativa)) throw new Falha(400, 'Resposta inválida', 'Alternativa inválida.');
  const r = corrigirQuestao(g, alternativa);
  registrarResposta(p, ordem, alternativa, r.correta);
  salvar();
  return r;
}

export async function tentar(cursoId: string, ordem: number, resposta: unknown) {
  const { p, tela: t } = await telaLiberada(cursoId, ordem);
  if (t.tipo !== 'atividade') throw new Falha(400, 'Resposta inválida', 'Resposta inválida.');
  if (resposta === undefined || resposta === null || JSON.stringify(resposta).length > MAX_RESPOSTA) {
    throw new Falha(400, 'Resposta inválida', 'Resposta inválida.');
  }
  const g = t.gabarito as GabaritoAtividade;
  const pronto = estadoAtividade(g, telaDo(p, ordem));
  if (pronto.resolvida) return pronto;
  const correta = corrigir(g, resposta);
  registrarResposta(p, ordem, correta ? 'ok' : 'x', correta);
  salvar();
  return estadoAtividade(g, telaDo(p, ordem));
}

export async function conclusao(cursoId: string) {
  const { cat, trilha: t, curso: c } = await acesso(cursoId);
  const p = ler().progressos[cursoId];
  if (!p?.concluidoEm) throw naoEncontrado();
  const conteudo = await carregarCurso(cursoId);
  const telas = conteudo ? telasDoCurso(conteudo) : [];
  const feitos = concluidos();
  const ativas = atribuicoesAtivas();
  let proximo = null;
  for (const tr of [t, ...cat.trilhas.filter((x) => x.id !== t.id)]) {
    if (!ativas.some((a) => a.trilhaId === tr.id)) continue;
    const prox = cursosValidos(cat, tr).find((x) => !feitos.has(x.id));
    if (prox) {
      proximo = { cursoId: prox.id, curso: prox.titulo, trilhaId: tr.id, trilha: tr.titulo };
      break;
    }
  }
  const tipo = (ordem: number) => telas.find((x) => x.ordem === ordem)?.tipo;
  return {
    cursoId: c.id,
    curso: c.titulo,
    xp: c.xp,
    duracaoMinutos: c.duracaoMinutos,
    concluidoEm: p.concluidoEm,
    telas: p.totalTelas,
    acertos: p.telas.filter(
      (x) => x.acertou === true && (tipo(x.ordem) === 'questao' || (tipo(x.ordem) === 'atividade' && x.tentativas === 1)),
    ).length,
    questoes: telas.filter((x) => x.tipo === 'questao' || x.tipo === 'atividade').length,
    proximo,
  };
}

/** Refaz do zero: progresso volta à primeira tela e as conclusões viram histórico. */
function zerar(cat: CatalogoJson, cursos: CursoResumoJson[]): boolean {
  const e = ler();
  const ids = new Set(cursos.map((c) => c.id));
  const doZero = e.conclusoes.filter((c) => c.arquivadaEm === null && ids.has(c.cursoId));
  if (doZero.length === 0) return false;
  const agora = agoraIso();
  for (const c of doZero) c.arquivadaEm = agora;
  for (const c of cursos) {
    const p = e.progressos[c.id];
    if (!p) continue;
    p.telas = [];
    p.concluidoEm = null;
    p.iniciadoEm = agora;
    iniciarVersao(p, c.versao, totalTelas(c), c.temProva);
  }
  const feitos = concluidos();
  for (const a of atribuicoesAtivas().filter((x) => x.concluidaEm !== null)) {
    const t = cat.trilhas.find((x) => x.id === a.trilhaId);
    const doTrecho = t ? cursosDaAtribuicao(cat, a, t) : [];
    if (doTrecho.length > 0 && !doTrecho.every((c) => feitos.has(c.id))) {
      a.concluidaAntesEm ??= a.concluidaEm;
      a.concluidaEm = null;
    }
  }
  salvar();
  return true;
}

export async function refazer(cursoId: string): Promise<void> {
  const { cat, curso: c } = await acesso(cursoId);
  if (!zerar(cat, [c])) throw naoEncontrado();
}

export async function refazerTrilha(trilhaId: string): Promise<void> {
  const cat = await carregarCatalogo();
  const t = cat.trilhas.find((x) => x.id === trilhaId);
  if (!t || !zerar(cat, cursosValidos(cat, t))) throw naoEncontrado();
}

/** Para a prova: situação do estudo do curso (SituacaoEstudo no servidor). */
export async function situacaoEstudo(cursoId: string) {
  const ctx = await acesso(cursoId);
  const { p, conteudo } = await progresso(ctx.curso);
  const refeito = ler().conclusoes.some((c) => c.cursoId === cursoId && c.arquivadaEm !== null);
  return {
    ...ctx,
    p,
    conteudo,
    concluido: p.concluidoEm !== null,
    telasConcluidas: telasConcluidas(p),
    desde: refeito ? p.iniciadoEm : null,
  };
}
