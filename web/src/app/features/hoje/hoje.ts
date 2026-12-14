import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { CompetenciaPessoa, Hoje as HojeDto, Missao, NivelXp, ResumoEngajamento } from '../../core/api/tipos';
import { duracao, hojeSaoPaulo, numero, origem, prazoRelativo, situacao } from '../../core/formato';
import { Roles } from '../../core/roles';
import { Sessao } from '../../core/sessao';
import { Competencias } from '../../shared/competencias';
import { Icone } from '../../shared/icone';
import { Medalha } from '../../shared/medalha';
import { fracaoNivel, Nivel } from '../../shared/nivel';

/** Hoje: missão do dia, nível, ritmo e próxima conquista (Fase 5); o que continuar e as trilhas pendentes. */
@Component({
  selector: 'td-hoje',
  imports: [RouterLink, Icone, Competencias, Nivel, Medalha],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page page-wide page-hoje">
      <header class="page-head">
        <div>
          <h1 class="page-title">Olá, {{ sessao.primeiroNome() }}</h1>
          @if (hoje.hasValue()) {
            @let h = hoje.value();
            <p class="page-sub">
              @if (h.atrasadas > 0) {
                Você tem {{ h.atrasadas === 1 ? '1 formação atrasada' : h.atrasadas + ' formações atrasadas' }}. Vamos começar por ela.
              } @else if (h.pendentes.length > 0) {
                {{ h.pendentes.length === 1 ? '1 formação' : h.pendentes.length + ' formações' }} para fazer. Um pouco por dia já resolve.
              } @else {
                Nada pendente por aqui.
              }
            </p>
          }
        </div>
        @if (eng.hasValue()) {
          @let e = eng.value();
          <div class="hx-head-chips" aria-label="Seu ritmo">
            @if (e.ritmo.semanas > 0) {
              <span class="streak-chip" title="Semanas seguidas com a meta cumprida"><td-icone nome="flame" [tamanho]="14" />{{ semanas(e.ritmo.semanas) }}</span>
            }
            <span class="xp-chip"><td-icone nome="zap" [tamanho]="14" />{{ num(e.nivel.xp) }} pontos</span>
            <a class="hx-lvl-chip" routerLink="/meu-progresso">Nível {{ e.nivel.nivel }}</a>
          </div>
        }
      </header>

      @if (eng.hasValue()) {
        @let e = eng.value();
        <div class="hx-eng rise">
          <section class="hx-block hx-missao" [class.is-complete]="e.missao.cumprida" aria-labelledby="hx-missao-t">
            <span class="eyebrow">Meta de hoje</span>
            <h2 class="hx-block-title" id="hx-missao-t">
              @if (e.missao.cumprida) { Meta de hoje cumprida. Bom trabalho. } @else { Estude {{ e.missao.metaMinutos }} minutos hoje }
            </h2>
            <div class="meter meter-xp mt-12" role="progressbar" aria-valuemin="0" [attr.aria-valuemax]="e.missao.metaMinutos"
              [attr.aria-valuenow]="minutosMissao(e.missao)" aria-label="Minutos de estudo hoje">
              <i [style.width.%]="(minutosMissao(e.missao) / e.missao.metaMinutos) * 100"></i>
            </div>
            <div class="hx-block-foot">
              <span class="t-13 ink-3">{{ minutosMissao(e.missao) }} de {{ e.missao.metaMinutos }} min · qualquer curso conta</span>
              <span class="xp-chip">{{ e.missao.cumprida ? '' : '+' }}{{ e.missao.xp }} pontos</span>
            </div>
          </section>

          <a class="hx-block hx-nivel" routerLink="/meu-progresso" aria-label="Seu nível: ver Meu progresso">
            <td-nivel [nivel]="e.nivel" [tamanho]="64" />
            <div class="grow">
              <span class="eyebrow">Nível atual</span>
              <div class="hx-nivel-n">Nível {{ e.nivel.nivel }}</div>
              <div class="meter meter-xp mt-8" aria-hidden="true"><i [style.width.%]="fracao(e.nivel) * 100"></i></div>
              <div class="t-12 ink-3 mt-4">Faltam {{ num(e.nivel.faltam) }} pontos para o nível {{ e.nivel.nivel + 1 }}</div>
            </div>
          </a>

          <section class="hx-block hx-ritmo" aria-labelledby="hx-ritmo-t">
            <span class="eyebrow" id="hx-ritmo-t">Dias seguidos estudando</span>
            <div class="hx-block-title">
              @if (e.ritmo.semanas > 0) { {{ semanas(e.ritmo.semanas) }} seguidas } @else { Comece sua sequência }
            </div>
            <ol class="hx-week" aria-label="Dias com estudo nesta semana">
              @for (d of e.ritmo.dias; track $index) {
                <li [class.is-on]="d" [class.is-today]="$index === e.ritmo.hojeIndice" [attr.aria-label]="diasSemana[$index] + (d ? ': estudou' : ': sem estudo')">
                  {{ diasSemana[$index].charAt(0) }}
                </li>
              }
            </ol>
            <div class="t-12 ink-3">
              Meta da semana: {{ e.ritmo.diasNaSemana }} de {{ e.ritmo.metaDias }} dias{{ e.ritmo.semanaCumprida ? ' · cumprida' : '' }}
              <span class="hx-info" tabindex="0" role="img" [attr.title]="dica(e.ritmo.minutosPorDia)" [attr.aria-label]="dica(e.ritmo.minutosPorDia)">
                <td-icone nome="info" [tamanho]="13" />
              </span>
            </div>
          </section>

          @if (e.proximaConquista; as q) {
            <a class="hx-block hx-ach" routerLink="/certificados" aria-label="Próxima conquista: ver Certificados e conquistas">
              <td-medalha [categoria]="q.categoria" [tamanho]="44" />
              <div class="grow">
                <span class="eyebrow">Próxima conquista</span>
                <div class="hx-ach-name">{{ q.nome }}</div>
                <div class="meter meter-xp mt-8" aria-hidden="true"><i [style.width.%]="(q.valor / q.meta) * 100"></i></div>
                <div class="t-12 ink-3 mt-4">{{ q.valor }} de {{ q.meta }} · {{ q.regra }}</div>
              </div>
            </a>
          }
        </div>
      }

      @if (hoje.hasValue()) {
        @let h = hoje.value();
        @if (h.continuar; as c) {
          <a class="hx-continue rise" [routerLink]="['/aprender', c.cursoId]" data-acao="continuar">
            <div class="hx-continue-txt">
              <span class="eyebrow">Continue de onde parou</span>
              <span class="hx-continue-title">{{ c.curso }}</span>
              <span class="t-13 ink-3">{{ c.trilha }} · tela {{ c.telaAtual }} de {{ c.totalTelas }} · faltam {{ dur(c.minutosRestantes) }}</span>
              <div class="meter mt-12" role="progressbar" [attr.aria-valuenow]="c.percentual" aria-valuemin="0" aria-valuemax="100"
                [attr.aria-label]="'Progresso do curso: ' + c.percentual + '%'">
                <i [style.width.%]="c.percentual"></i>
              </div>
            </div>
            <span class="btn btn-primary hx-continue-btn"><td-icone nome="play" [tamanho]="16" />Continuar</span>
          </a>
        }

        @if (h.pendentes.length > 0) {
          <section class="section">
            <div class="section-head"><h2 class="section-title">Seus cursos pendentes</h2></div>
            <ul class="hx-list">
              @for (t of h.pendentes; track t.id) {
                @let s = sit(t.situacao);
                <li>
                  <a class="hx-item" [routerLink]="['/trilhas', t.trilhaId]">
                    <div class="grow">
                      <div class="row gap-8 wrap">
                        <span class="hx-item-title">{{ t.cursoAvulso ?? t.trilha }}</span>
                        <span class="tag" [class]="s.classe">{{ s.rotulo }}</span>
                        @let o = orig(t.origem, t.atribuidaPorNome);
                        <span class="tag" [class]="o.classe" data-origem>{{ o.rotulo }}</span>
                        @if (t.cursoAvulso) { <span class="tag tag-outline">Curso avulso</span> }
                        @if (t.refazerPedido) { <span class="tag tag-copper" title="Seu gestor pediu para você refazer, para relembrar">Refazer · pedido do gestor</span> }
                      </div>
                      <div class="t-13 ink-3 mt-4">
                        @if (t.cursoAvulso) { Da formação {{ t.trilha }} · } @else { {{ t.cursosConcluidos }} de {{ t.totalCursos }} {{ t.totalCursos === 1 ? 'curso' : 'cursos' }} · }{{ prazo(t.prazo) }}
                      </div>
                      <div class="meter mt-8" aria-hidden="true"><i [style.width.%]="t.percentual"></i></div>
                    </div>
                    <td-icone nome="chevron-right" />
                  </a>
                </li>
              }
            </ul>
          </section>
        } @else {
          <div class="empty mt-24">
            <td-icone nome="check-circle" [tamanho]="28" />
            <p class="empty-title">Tudo em dia</p>
            <p class="ink-3">
              {{ h.concluidas > 0 ? 'Você concluiu ' + h.concluidas + (h.concluidas === 1 ? ' formação.' : ' formações.') : 'Quando uma formação entrar na sua lista, ela aparece aqui.' }}
              @if (podeExplorar()) { <a class="link" routerLink="/cursos">Escolha uma formação no Catálogo de cursos</a>. }
            </p>
          </div>
        }

        @if (h.concluidas > 0 && h.pendentes.length > 0) {
          <p class="t-13 ink-3 mt-24"><a class="link" routerLink="/meus-cursos">{{ h.concluidas === 1 ? 'Ver todos os seus cursos, inclusive o que você já concluiu' : 'Ver todos os seus cursos, inclusive os ' + h.concluidas + ' concluídos' }}</a></p>
        }
        @if (competencias.value().length) {
          <section class="section">
            <div class="section-head"><h2 class="section-title">Suas competências</h2></div>
            <td-competencias [competencias]="competencias.value()" />
          </section>
        }
      } @else if (hoje.error()) {
        <div class="callout callout-risk mt-24">Não foi possível carregar suas formações agora. Tente de novo em instantes.</div>
      } @else {
        <div class="skel skel-bloco mt-24"></div>
        <div class="skel skel-linha mt-16"></div>
      }
    </div>
  `,
})
export default class Hoje {
  protected readonly sessao = inject(Sessao);
  protected readonly podeExplorar = computed(() => this.sessao.tem(Roles.CatalogoVitrine));
  protected readonly hoje = httpResource<HojeDto>(() => '/api/v1/aprendizagem/hoje');
  protected readonly competencias = httpResource<CompetenciaPessoa[]>(() => '/api/v1/aprendizagem/competencias', { defaultValue: [] });
  private readonly dia = hojeSaoPaulo();

  protected readonly sit = situacao;
  protected readonly orig = origem;
  protected readonly dur = duracao;
  protected prazo(p: string | null): string {
    return prazoRelativo(p, this.dia);
  }

  /** Nível, missão, ritmo e próxima conquista. Se falhar, a tela segue sem esse bloco. */
  protected readonly eng = httpResource<ResumoEngajamento>(() => '/api/v1/engajamento/resumo');
  protected readonly diasSemana = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
  protected readonly num = numero;
  protected readonly fracao = (n: NivelXp) => fracaoNivel(n);

  protected minutosMissao(m: Missao): number {
    return Math.min(m.minutosHoje, m.metaMinutos);
  }

  protected dica(minutos: number): string {
    return `Um dia conta com ${minutos} minutos de estudo. Cumprir a meta da semana mantém a sequência.`;
  }

  protected semanas(n: number): string {
    return n === 1 ? '1 semana' : `${n} semanas`;
  }
}
