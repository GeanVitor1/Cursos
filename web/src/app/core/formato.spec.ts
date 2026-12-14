import { deveSinalizar, JANELA_INTERACAO_MS } from './atividade';
import { urlEmbed } from './conteudo';
import { dataCurta, duracao, grupoOrigem, hojeSaoPaulo, origem, prazoRelativo, situacao, tempoUso } from './formato';

describe('formato', () => {
  it('prazo relativo conta dias de calendário', () => {
    expect(prazoRelativo('2026-12-03', '2026-12-03')).toBe('Vence hoje');
    expect(prazoRelativo('2026-12-04', '2026-12-03')).toBe('Vence amanhã');
    expect(prazoRelativo('2026-12-10', '2026-12-03')).toBe('Vence em 7 dias');
    expect(prazoRelativo('2026-12-02', '2026-12-03')).toBe('Venceu ontem');
    expect(prazoRelativo('2026-11-30', '2026-12-03')).toBe('Venceu há 3 dias');
    expect(prazoRelativo(null, '2026-12-03')).toBe('Sem prazo');
  });

  it('data curta não sofre com fuso', () => {
    expect(dataCurta('2026-01-01')).toBe('01/01/2026');
  });

  it('duração em minutos e horas', () => {
    expect(duracao(8)).toBe('8 min');
    expect(duracao(60)).toBe('1 h');
    expect(duracao(95)).toBe('1 h 35 min');
  });

  it('hoje usa o calendário de São Paulo', () => {
    // 02:00 UTC de 4/12 ainda é 3/12 em São Paulo (UTC-3).
    expect(hojeSaoPaulo(new Date('2026-12-04T02:00:00Z'))).toBe('2026-12-03');
  });

  it('situação tem rótulo e cor', () => {
    expect(situacao('Atrasada')).toEqual({ rotulo: 'Atrasada', classe: 'tag-risk' });
    expect(situacao('EmDia').rotulo).toBe('Em dia');
  });
});

describe('vídeo incorporado', () => {
  it('YouTube sem cookies com a API de mensagens', () => {
    const u = new URL(urlEmbed({ provedor: 'youtube', id: 'dQw4w9WgXcQ', url: '' }, 'https://treinamentos.daten.com.br'));
    expect(u.origin).toBe('https://www.youtube-nocookie.com');
    expect(u.pathname).toBe('/embed/dQw4w9WgXcQ');
    expect(u.searchParams.get('enablejsapi')).toBe('1');
  });

  it('Vimeo com hash de privacidade', () => {
    expect(urlEmbed({ provedor: 'vimeo', id: '76979871', h: 'abc123', url: '' }, 'x')).toBe(
      'https://player.vimeo.com/video/76979871?dnt=1&playsinline=1&h=abc123',
    );
  });

  it('id fora do formato não vira iframe', () => {
    expect(urlEmbed({ provedor: 'youtube', id: '../../evil', url: '' }, 'x')).toBe('about:blank');
    expect(urlEmbed({ provedor: 'vimeo', id: '1/../x', url: '' }, 'x')).toBe('about:blank');
  });
});

describe('sinal de tempo de uso', () => {
  it('só com a aba visível e interação recente', () => {
    const agora = 1_000_000;
    expect(deveSinalizar(true, agora, agora - 1000)).toBe(true);
    expect(deveSinalizar(false, agora, agora - 1000)).toBe(false);
    expect(deveSinalizar(true, agora, agora - JANELA_INTERACAO_MS - 1)).toBe(false);
  });
});

describe('tempo de uso', () => {
  it('formata em horas e minutos', () => {
    expect(tempoUso(null)).toBe('–');
    expect(tempoUso(0)).toBe('0 min');
    expect(tempoUso(30)).toBe('menos de 1 min');
    expect(tempoUso(45 * 60)).toBe('45 min');
    expect(tempoUso(2 * 3600)).toBe('2 h');
    expect(tempoUso(2 * 3600 + 15 * 60)).toBe('2 h 15 min');
  });
});

describe('origem do curso na lista', () => {
  it('diz de onde o curso veio', () => {
    expect(origem('ObrigatoriaSetor').rotulo).toBe('Obrigatório do setor');
    expect(origem('Gestor', 'Carlos Menezes').rotulo).toBe('Atribuído por Carlos Menezes');
    expect(origem('Gestor', null).rotulo).toBe('Atribuído pelo gestor');
    expect(origem('EscolhaPropria').rotulo).toBe('Escolhido por você');
  });

  it('agrupa obrigatórios do setor e da função juntos', () => {
    expect(grupoOrigem('ObrigatoriaSetor')).toBe('obrigatorio');
    expect(grupoOrigem('ObrigatoriaRole')).toBe('obrigatorio');
    expect(grupoOrigem('Gestor')).toBe('gestor');
    expect(grupoOrigem('EscolhaPropria')).toBe('escolhido');
  });
});
