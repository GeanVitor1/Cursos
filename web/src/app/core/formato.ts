import type { OrigemAtribuicao, SituacaoAtribuicao } from './api/tipos';

/** Rótulo e cor (classe .tag-*) de cada situação de atribuição. */
export function situacao(s: SituacaoAtribuicao): { rotulo: string; classe: string } {
  switch (s) {
    case 'Concluida':
      return { rotulo: 'Concluída', classe: 'tag-ok' };
    case 'Atrasada':
      return { rotulo: 'Atrasada', classe: 'tag-risk' };
    case 'PrazoProximo':
      return { rotulo: 'Prazo próximo', classe: 'tag-warn' };
    default:
      return { rotulo: 'Em dia', classe: 'tag-outline' };
  }
}

/** Grupo de "Meus cursos" e etiqueta de cada origem: de onde o curso veio para a lista da pessoa. */
export type GrupoOrigem = 'obrigatorio' | 'gestor' | 'escolhido';

export function grupoOrigem(o: OrigemAtribuicao): GrupoOrigem {
  if (o === 'ObrigatoriaSetor' || o === 'ObrigatoriaRole') return 'obrigatorio';
  return o === 'Gestor' ? 'gestor' : 'escolhido';
}

export const TITULO_GRUPO_ORIGEM: Readonly<Record<GrupoOrigem, string>> = {
  obrigatorio: 'Obrigatórios',
  gestor: 'Atribuídos pelo gestor',
  escolhido: 'Escolhidos por você',
};

/** "Obrigatório do setor", "Atribuído por Carlos Menezes", "Escolhido por você". */
export function origem(o: OrigemAtribuicao, atribuidaPor?: string | null): { rotulo: string; classe: string } {
  switch (o) {
    case 'ObrigatoriaSetor':
      return { rotulo: 'Obrigatório do setor', classe: 'tag-info' };
    case 'ObrigatoriaRole':
      return { rotulo: 'Obrigatório da função', classe: 'tag-info' };
    case 'Gestor':
      return { rotulo: atribuidaPor ? `Atribuído por ${atribuidaPor}` : 'Atribuído pelo gestor', classe: 'tag-outline' };
    default:
      return { rotulo: 'Escolhido por você', classe: 'tag-outline' };
  }
}

/** "12 min", "1 h", "1 h 30 min". */
export function duracao(minutos: number): string {
  if (minutos < 60) return `${Math.max(1, minutos)} min`;
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Data ISO (yyyy-MM-dd) sem fuso: o prazo é um dia de calendário, não um instante. */
export function dataCurta(iso: string | null | undefined): string {
  if (!iso) return '';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

/** "vence hoje", "vence em 3 dias", "venceu há 2 dias", relativo a `hoje` (yyyy-MM-dd). */
export function prazoRelativo(prazo: string | null | undefined, hoje: string): string {
  if (!prazo) return 'Sem prazo';
  const dias = Math.round((Date.parse(prazo.slice(0, 10)) - Date.parse(hoje)) / 86_400_000);
  if (dias === 0) return 'Vence hoje';
  if (dias === 1) return 'Vence amanhã';
  if (dias > 1) return `Vence em ${dias} dias`;
  return dias === -1 ? 'Venceu ontem' : `Venceu há ${-dias} dias`;
}

/** Hoje em São Paulo (o mesmo calendário do servidor), como yyyy-MM-dd. */
export function hojeSaoPaulo(agora = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora);
}

/** Tempo de uso em segundos, para o gestor: "2 h 15 min", "45 min", "menos de 1 min". */
export function tempoUso(segundos: number | null | undefined): string {
  if (segundos === null || segundos === undefined) return '–';
  const min = Math.floor(segundos / 60);
  if (min < 1) return segundos > 0 ? 'menos de 1 min' : '0 min';
  const h = Math.floor(min / 60);
  return h > 0 ? `${h} h${min % 60 ? ` ${min % 60} min` : ''}` : `${min} min`;
}

/** Número inteiro com separador de milhar brasileiro (3.240). */
export function numero(n: number | null | undefined): string {
  return Math.round(n ?? 0).toLocaleString('pt-BR');
}
