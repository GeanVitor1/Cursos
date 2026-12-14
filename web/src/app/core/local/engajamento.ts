// XP, nível, meta do dia, ritmo, conquistas, certificados e competências (Engajamento e Competencias no servidor).

import { carregarCatalogo, type CatalogoJson } from './catalogo';
import { concluidos, cursoInfo, cursosValidos } from './aprendizagem';
import { type Estado, agoraIso, dia, ler, novoId, salvar } from './estado';

const XP_TRILHA = 200;
const XP_MISSAO = 20;
const MINUTOS_MISSAO = 15;
const MINUTOS_DIA_ESTUDO = 5;
const META_DIAS_SEMANA = 3;
const XP_POR_NIVEL = 500;
const SEMANAS_ANALISADAS = 53;

interface Estatisticas {
  cursosConcluidos: number;
  trilhasConcluidas: number;
  missoes: number;
  recordeSemanas: number;
  nivel: number;
}

const CONQUISTAS: readonly {
  codigo: string;
  nome: string;
  regra: string;
  categoria: string;
  meta: number;
  valor: (e: Estatisticas) => number;
}[] = [
  { codigo: 'ritmo-1', nome: 'Primeira semana de ritmo', regra: 'Cumprir a meta da semana (3 dias de estudo).', categoria: 'constancia', meta: 1, valor: (e) => e.recordeSemanas },
  { codigo: 'ritmo-6', nome: 'Seis semanas de ritmo', regra: 'Cumprir a meta da semana por 6 semanas seguidas.', categoria: 'constancia', meta: 6, valor: (e) => e.recordeSemanas },
  { codigo: 'ritmo-12', nome: 'Doze semanas de ritmo', regra: 'Cumprir a meta da semana por 12 semanas seguidas.', categoria: 'constancia', meta: 12, valor: (e) => e.recordeSemanas },
  { codigo: 'missoes-10', nome: 'Dez metas diárias', regra: 'Cumprir a meta do dia 10 vezes.', categoria: 'constancia', meta: 10, valor: (e) => e.missoes },
  { codigo: 'missoes-50', nome: 'Cinquenta metas diárias', regra: 'Cumprir a meta do dia 50 vezes.', categoria: 'constancia', meta: 50, valor: (e) => e.missoes },
  { codigo: 'curso-1', nome: 'Primeiro curso', regra: 'Concluir o primeiro curso.', categoria: 'profundidade', meta: 1, valor: (e) => e.cursosConcluidos },
  { codigo: 'cursos-10', nome: 'Dez cursos', regra: 'Concluir 10 cursos.', categoria: 'profundidade', meta: 10, valor: (e) => e.cursosConcluidos },
  { codigo: 'trilha-1', nome: 'Primeira formação', regra: 'Concluir uma formação inteira.', categoria: 'profundidade', meta: 1, valor: (e) => e.trilhasConcluidas },
  { codigo: 'trilhas-5', nome: 'Cinco formações', regra: 'Concluir 5 formações.', categoria: 'profundidade', meta: 5, valor: (e) => e.trilhasConcluidas },
  { codigo: 'nivel-5', nome: 'Nível 5', regra: 'Chegar ao nível 5.', categoria: 'evolucao', meta: 5, valor: (e) => e.nivel },
  { codigo: 'nivel-10', nome: 'Nível 10', regra: 'Chegar ao nível 10.', categoria: 'evolucao', meta: 10, valor: (e) => e.nivel },
];

function nivelXp(xp: number) {
  const saldo = Math.max(0, xp);
  const nivel = Math.floor(saldo / XP_POR_NIVEL) + 1;
  const inicio = (nivel - 1) * XP_POR_NIVEL;
  return { nivel, xp: saldo, inicio, proximo: inicio + XP_POR_NIVEL, faltam: inicio + XP_POR_NIVEL - saldo };
}

function somaXp(e: Estado): number {
  return e.eventosXp.reduce((s, x) => s + x.pontos, 0);
}

// ---------------------------------------------------------------- tempo de estudo e ritmo

let ultimoSinal = 0;

/** Sinal de uso a cada 30 s com a aba visível (core/atividade.ts). Credita no máximo 60 s por sinal. */
export function sinal(): void {
  const agora = Date.now();
  const desde = ultimoSinal && agora - ultimoSinal <= 90_000 ? Math.min(60, Math.round((agora - ultimoSinal) / 1000)) : 30;
  ultimoSinal = agora;
  const e = ler();
  const hoje = dia();
  e.segundosPorDia[hoje] = (e.segundosPorDia[hoje] ?? 0) + desde;
  salvar();
}

function segunda(d: Date): Date {
  const s = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  s.setDate(s.getDate() - ((s.getDay() + 6) % 7));
  return s;
}

function somarDias(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function ritmo(e: Estado) {
  const hoje = new Date();
  const limite = MINUTOS_DIA_ESTUDO * 60;
  const semanas: { segunda: Date; dias: boolean[]; n: number; cumprida: boolean }[] = [];
  for (let s = somarDias(segunda(hoje), -7 * (SEMANAS_ANALISADAS - 1)); s <= hoje; s = somarDias(s, 7)) {
    const dias = Array.from({ length: 7 }, (_, i) => (e.segundosPorDia[dia(somarDias(s, i))] ?? 0) >= limite);
    const n = dias.filter(Boolean).length;
    semanas.push({ segunda: s, dias, n, cumprida: n >= META_DIAS_SEMANA });
  }
  let recorde = 0;
  let corrida = 0;
  for (const s of semanas) {
    corrida = s.cumprida ? corrida + 1 : 0;
    recorde = Math.max(recorde, corrida);
  }
  const atualSemana = semanas[semanas.length - 1]!;
  let atual = 0;
  for (let i = semanas.length - (atualSemana.cumprida ? 1 : 2); i >= 0 && semanas[i]!.cumprida; i--) atual++;
  return {
    semanas: atual,
    recorde,
    metaDias: META_DIAS_SEMANA,
    minutosPorDia: MINUTOS_DIA_ESTUDO,
    diasNaSemana: atualSemana.n,
    semanaCumprida: atualSemana.cumprida,
    dias: atualSemana.dias,
    hojeIndice: (hoje.getDay() + 6) % 7,
  };
}

// ---------------------------------------------------------------- atualização (XP, certificados, conquistas)

/** Formações concluídas: atribuições fechadas (ou já fechadas antes de refazer). */
function trilhasConcluidas(e: Estado): { trilhaId: string; em: string }[] {
  const vistas = new Map<string, string>();
  for (const a of e.atribuicoes.filter((x) => x.cursoId === null)) {
    const em = a.concluidaEm ?? a.concluidaAntesEm;
    if (em && !vistas.has(a.trilhaId)) vistas.set(a.trilhaId, em);
  }
  return [...vistas.entries()].map(([trilhaId, em]) => ({ trilhaId, em }));
}

function cursosConcluidos(e: Estado): { cursoId: string; em: string }[] {
  const vistos = new Map<string, string>();
  for (const c of [...e.conclusoes].sort((a, b) => a.concluidaEm.localeCompare(b.concluidaEm))) {
    if (!vistos.has(c.cursoId)) vistos.set(c.cursoId, c.concluidaEm);
  }
  return [...vistos.entries()].map(([cursoId, em]) => ({ cursoId, em }));
}

function estatisticas(e: Estado): Estatisticas {
  return {
    cursosConcluidos: cursosConcluidos(e).length,
    trilhasConcluidas: trilhasConcluidas(e).length,
    missoes: e.eventosXp.filter((x) => x.motivo === 'missao').length,
    recordeSemanas: ritmo(e).recorde,
    nivel: nivelXp(somaXp(e)).nivel,
  };
}

function codigoCertificado(): string {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const s = [...bytes].map((b) => letras[b % letras.length]).join('');
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}

function atualizar(cat: CatalogoJson): void {
  const e = ler();
  const agora = agoraIso();
  const ja = new Set(e.eventosXp.map((x) => `${x.motivo}:${x.referencia}`));
  for (const c of cursosConcluidos(e)) {
    if (ja.has(`curso:${c.cursoId}`)) continue;
    const info = cursoInfo(cat, c.cursoId);
    e.eventosXp.push({ motivo: 'curso', referencia: c.cursoId, pontos: info?.xp ?? 0, descricao: info?.titulo ?? 'Curso', em: c.em });
  }
  for (const t of trilhasConcluidas(e)) {
    const info = cat.trilhas.find((x) => x.id === t.trilhaId);
    if (!ja.has(`trilha:${t.trilhaId}`)) {
      e.eventosXp.push({ motivo: 'trilha', referencia: t.trilhaId, pontos: XP_TRILHA, descricao: info?.titulo ?? 'Formação', em: t.em });
    }
    if (info && !e.certificados.some((c) => c.trilhaId === t.trilhaId)) {
      e.certificados.push({
        id: novoId(),
        codigo: codigoCertificado(),
        trilhaId: t.trilhaId,
        trilha: info.titulo,
        nomePessoa: e.nome,
        cargaMinutos: cursosValidos(cat, info).reduce((s, c) => s + c.duracaoMinutos, 0),
        concluidaEm: t.em,
        emitidoEm: agora,
      });
    }
  }
  const hoje = dia();
  for (const [d, segundos] of Object.entries(e.segundosPorDia)) {
    if (segundos >= MINUTOS_MISSAO * 60 && !ja.has(`missao:${d}`)) {
      e.eventosXp.push({ motivo: 'missao', referencia: d, pontos: XP_MISSAO, descricao: 'Meta do dia', em: d === hoje ? agora : `${d}T21:00:00.000Z` });
    }
  }
  const est = estatisticas(e);
  for (const c of CONQUISTAS) {
    if (!e.conquistas[c.codigo] && c.valor(est) >= c.meta) e.conquistas[c.codigo] = agora;
  }
  salvar();
}

function conquistasDaPessoa(e: Estado) {
  const est = estatisticas(e);
  const semana = Date.now() - 7 * 86_400_000;
  return CONQUISTAS.map((d) => {
    const em = e.conquistas[d.codigo] ?? null;
    return {
      codigo: d.codigo,
      nome: d.nome,
      regra: d.regra,
      categoria: d.categoria,
      meta: d.meta,
      valor: em ? d.meta : Math.min(d.valor(est), d.meta),
      obtidaEm: em,
      nova: !!em && Date.parse(em) > semana,
    };
  });
}

function certificadoDto(c: Estado['certificados'][number]) {
  return {
    id: c.id,
    codigo: c.codigo,
    trilha: c.trilha,
    nomePessoa: c.nomePessoa,
    cargaMinutos: c.cargaMinutos,
    concluidaEm: c.concluidaEm,
    emitidoEm: c.emitidoEm,
  };
}

// ---------------------------------------------------------------- endpoints de /api/v1/engajamento

export async function resumo() {
  atualizar(await carregarCatalogo());
  const e = ler();
  const minutosHoje = Math.floor((e.segundosPorDia[dia()] ?? 0) / 60);
  const conquistas = conquistasDaPessoa(e);
  const proxima =
    conquistas
      .filter((c) => !c.obtidaEm)
      .sort((a, b) => b.valor / b.meta - a.valor / a.meta || a.meta - b.meta)[0] ?? null;
  return {
    nivel: nivelXp(somaXp(e)),
    missao: { metaMinutos: MINUTOS_MISSAO, minutosHoje, cumprida: minutosHoje >= MINUTOS_MISSAO, xp: XP_MISSAO },
    ritmo: ritmo(e),
    proximaConquista: proxima,
    conquistas: conquistas.filter((c) => c.obtidaEm).length,
    totalConquistas: conquistas.length,
    certificados: e.certificados.length,
  };
}

export async function crescimento() {
  atualizar(await carregarCatalogo());
  const e = ler();
  const eventos = [...e.eventosXp].sort((a, b) => b.em.localeCompare(a.em));
  const hoje = new Date();
  const primeiro = new Date(hoje.getFullYear(), hoje.getMonth() - 11, 1);
  const xpPorMes = Array.from({ length: 12 }, (_, i) => {
    const m = new Date(primeiro.getFullYear(), primeiro.getMonth() + i, 1);
    const xp = eventos
      .filter((x) => {
        const d = new Date(x.em);
        return d.getFullYear() === m.getFullYear() && d.getMonth() === m.getMonth();
      })
      .reduce((s, x) => s + x.pontos, 0);
    return { ano: m.getFullYear(), mes: m.getMonth() + 1, xp };
  });
  const limite12 = dia(somarDias(hoje, -364));
  const segundos = Object.entries(e.segundosPorDia)
    .filter(([d]) => d >= limite12)
    .reduce((s, [, v]) => s + v, 0);
  const marcos = [
    ...eventos
      .filter((x) => x.motivo !== 'missao')
      .map((x) => ({
        tipo: 'xp',
        titulo: x.motivo === 'trilha' ? `Formação concluída: ${x.descricao}` : `Curso concluído: ${x.descricao}`,
        detalhe: null,
        xp: x.pontos,
        em: x.em,
        certificadoId: null,
      })),
    ...Object.entries(e.conquistas).flatMap(([codigo, em]) => {
      const d = CONQUISTAS.find((c) => c.codigo === codigo);
      return d ? [{ tipo: 'conquista', titulo: `Conquista: ${d.nome}`, detalhe: d.regra, xp: null, em, certificadoId: null }] : [];
    }),
    ...e.certificados.map((c) => ({ tipo: 'certificado', titulo: `Certificado: ${c.trilha}`, detalhe: c.codigo, xp: null, em: c.emitidoEm, certificadoId: c.id })),
  ]
    .sort((a, b) => b.em.localeCompare(a.em))
    .slice(0, 50);
  return {
    nivel: nivelXp(somaXp(e)),
    cursosConcluidos: cursosConcluidos(e).length,
    trilhasConcluidas: trilhasConcluidas(e).length,
    segundosEstudo12Meses: segundos,
    missoes: e.eventosXp.filter((x) => x.motivo === 'missao').length,
    xpPorMes,
    historico: marcos,
  };
}

export async function conquistas() {
  atualizar(await carregarCatalogo());
  const e = ler();
  return {
    conquistas: conquistasDaPessoa(e),
    certificados: [...e.certificados].sort((a, b) => b.concluidaEm.localeCompare(a.concluidaEm)).map(certificadoDto),
  };
}

export async function recompensa(cursoId: string) {
  atualizar(await carregarCatalogo());
  const e = ler();
  const curso = e.eventosXp.find((x) => x.motivo === 'curso' && x.referencia === cursoId);
  if (!curso) return null;
  const janela = 60_000;
  const emCurso = Date.parse(curso.em);
  const trilhas = e.eventosXp.filter((x) => x.motivo === 'trilha' && Math.abs(Date.parse(x.em) - emCurso) <= janela);
  const ganhos = [
    { descricao: `Curso concluído: ${curso.descricao}`, xp: curso.pontos },
    ...trilhas.map((t) => ({ descricao: `Formação concluída: ${t.descricao}`, xp: t.pontos })),
  ];
  const ganho = ganhos.reduce((s, g) => s + g.xp, 0);
  const antes = e.eventosXp.filter((x) => Date.parse(x.em) < emCurso && !trilhas.includes(x)).reduce((s, x) => s + x.pontos, 0);
  const obtidas = Object.entries(e.conquistas).filter(([, em]) => {
    const t = Date.parse(em);
    return t >= emCurso - janela && t <= emCurso + 10 * janela;
  });
  const ids = new Set(trilhas.map((t) => t.referencia));
  return {
    xpGanho: ganho,
    ganhos,
    antes: nivelXp(antes),
    depois: nivelXp(antes + ganho),
    conquistas: obtidas.flatMap(([codigo, em]) => {
      const d = CONQUISTAS.find((c) => c.codigo === codigo);
      return d ? [{ codigo: d.codigo, nome: d.nome, regra: d.regra, categoria: d.categoria, meta: d.meta, valor: d.meta, obtidaEm: em, nova: true }] : [];
    }),
    certificados: e.certificados.filter((c) => ids.has(c.trilhaId)).map(certificadoDto),
  };
}

// ---------------------------------------------------------------- competências

export async function competencias() {
  const cat = await carregarCatalogo();
  const e = ler();
  const feitas = new Set(trilhasConcluidas(e).filter((t) => e.atribuicoes.some((a) => a.trilhaId === t.trilhaId && a.concluidaEm)).map((t) => t.trilhaId));
  const feitos = concluidos();
  const naLista = new Set(e.atribuicoes.filter((a) => a.removidaEm === null).map((a) => a.trilhaId));
  const iniciados = new Set(Object.keys(e.progressos));
  return cat.competencias
    .map((c) => {
      // Nível = o mais alto cujas formações (e as dos níveis anteriores) estão todas concluídas.
      let nivel = 0;
      for (const n of [...c.niveis].sort((a, b) => a.nivel - b.nivel)) {
        const trilhas = n.trilhas.filter((t) => cat.trilhas.some((x) => x.id === t));
        const completas = trilhas.every((t) => {
          const info = cat.trilhas.find((x) => x.id === t)!;
          return feitas.has(t) || cursosValidos(cat, info).every((cu) => feitos.has(cu.id));
        });
        if (!completas) break;
        nivel = n.nivel;
      }
      const envolvida =
        nivel > 0 ||
        c.niveis.some((n) =>
          n.trilhas.some((t) => naLista.has(t) || (cat.trilhas.find((x) => x.id === t)?.cursos.some((cu) => iniciados.has(cu)) ?? false)),
        );
      if (!envolvida) return null;
      return {
        id: c.id,
        slug: c.id,
        titulo: c.titulo,
        descricao: c.descricao,
        nivel,
        nivelTitulo: c.niveis.find((n) => n.nivel === nivel)?.titulo ?? null,
        totalNiveis: c.niveis.length,
        niveis: c.niveis.map((n) => ({
          nivel: n.nivel,
          titulo: n.titulo,
          alcancado: n.nivel <= nivel,
          trilhas: n.trilhas
            .map((t) => cat.trilhas.find((x) => x.id === t))
            .filter((t) => !!t)
            .map((t) => ({ id: t.id, titulo: t.titulo, concluida: feitas.has(t.id) || cursosValidos(cat, t).every((cu) => feitos.has(cu.id)) })),
        })),
        atualizadoEm: null,
      };
    })
    .filter((c) => c !== null);
}
