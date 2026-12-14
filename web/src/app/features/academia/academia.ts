import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AtribuicaoResumo } from '../../core/api/tipos';
import { dataCurta, duracao, grupoOrigem, hojeSaoPaulo, origem, prazoRelativo, situacao, TITULO_GRUPO_ORIGEM, type GrupoOrigem } from '../../core/formato';
import { Roles } from '../../core/roles';
import { Sessao } from '../../core/sessao';
import { Icone } from '../../shared/icone';

interface GrupoAcademia {
  readonly slug: GrupoOrigem;
  readonly titulo: string;
  readonly trilhas: AtribuicaoResumo[];
}

/** Meus cursos: a lista da pessoa, separada pela origem (obrigatórios, atribuídos pelo gestor, escolhidos por ela). */
@Component({
  selector: 'td-academia',
  imports: [RouterLink, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head">
        <div>
          <h1 class="page-title">Meus cursos</h1>
          <p class="page-sub">As formações e os cursos que você escolheu.
            @if (podeExplorar()) { Quer fazer outro? Veja o <a class="link" routerLink="/cursos">Catálogo de cursos</a>. }
          </p>
        </div>
        <div class="seg" role="group" aria-label="Filtrar formações">
          <button type="button" [attr.aria-pressed]="filtro() === 'pendentes'" [class.is-on]="filtro() === 'pendentes'" (click)="filtro.set('pendentes')">Pendentes</button>
          <button type="button" [attr.aria-pressed]="filtro() === 'concluidas'" [class.is-on]="filtro() === 'concluidas'" (click)="filtro.set('concluidas')">Concluídas</button>
          <button type="button" [attr.aria-pressed]="filtro() === 'todas'" [class.is-on]="filtro() === 'todas'" (click)="filtro.set('todas')">Todas</button>
        </div>
      </header>

      @if (trilhas.hasValue()) {
        @for (g of grupos(); track g.slug) {
          <section class="section">
            <div class="section-head"><h2 class="section-title">{{ g.titulo }} <span class="ink-3 t-13">· {{ g.trilhas.length }}</span></h2></div>
            <div class="ac-grid">
              @for (t of g.trilhas; track t.id) {
                @let s = sit(t.situacao);
                <a class="ac-card" [routerLink]="['/trilhas', t.trilhaId]">
                  <div class="row between gap-8">
                    <span class="tag" [class]="s.classe">{{ s.rotulo }}</span>
                    @if (t.refazerPedido) { <span class="tag tag-copper">Refazer · pedido do gestor</span> }
                  </div>
                  @let o = orig(t.origem, t.atribuidaPorNome);
                  <p class="t-12 ink-3 mt-8" data-origem>{{ o.rotulo }} · Área: {{ t.academia }}{{ t.cursoAvulso ? ' · Curso avulso' : '' }}</p>
                  <h3 class="ac-card-title">{{ t.cursoAvulso ?? t.trilha }}</h3>
                  @if (t.cursoAvulso) { <p class="t-13 ink-3">Da formação {{ t.trilha }}</p> }
                  @if (t.descricao && !t.cursoAvulso) { <p class="ac-card-desc">{{ t.descricao }}</p> }
                  <div class="grow"></div>
                  <div class="meter" aria-hidden="true"><i [style.width.%]="t.percentual"></i></div>
                  <div class="row between wrap gap-8 t-13 ink-3">
                    <span class="nowrap">{{ t.cursosConcluidos }} de {{ t.totalCursos }} {{ t.totalCursos === 1 ? 'curso' : 'cursos' }}</span>
                    <span class="nowrap">{{ t.situacao === 'Concluida' ? 'Concluída em ' + data(t.concluidaEm) : prazo(t.prazo) }}</span>
                  </div>
                </a>
              }
            </div>
          </section>
        } @empty {
          <div class="empty mt-24">
            <td-icone nome="book-open" [tamanho]="28" />
            <p class="empty-title">{{ filtro() === 'concluidas' ? 'Nenhum curso concluído ainda' : 'Nenhum curso na sua lista' }}</p>
            <p class="ink-3">
              @if (podeExplorar()) { Escolha qualquer curso no <a class="link" routerLink="/cursos">Catálogo de cursos</a>, sem precisar de aprovação. }
              Escolha uma formação no catálogo e ela aparece aqui.
            </p>
          </div>
        }
      } @else if (trilhas.error()) {
        <div class="callout callout-risk mt-24">Não foi possível carregar as formações agora.</div>
      } @else {
        <div class="skel skel-bloco mt-24"></div>
      }
    </div>
  `,
})
export default class Academia {
  private readonly sessao = inject(Sessao);
  protected readonly podeExplorar = computed(() => this.sessao.tem(Roles.CatalogoVitrine));
  protected readonly trilhas = httpResource<AtribuicaoResumo[]>(() => '/api/v1/aprendizagem/trilhas');
  protected readonly filtro = signal<'pendentes' | 'concluidas' | 'todas'>('pendentes');
  private readonly dia = hojeSaoPaulo();

  protected readonly grupos = computed<GrupoAcademia[]>(() => {
    if (!this.trilhas.hasValue()) return [];
    const f = this.filtro();
    const mapa = new Map<string, GrupoAcademia>();
    for (const t of this.trilhas.value()) {
      const concluida = t.situacao === 'Concluida';
      if ((f === 'pendentes' && concluida) || (f === 'concluidas' && !concluida)) continue;
      const slug = grupoOrigem(t.origem);
      let g = mapa.get(slug);
      if (!g) {
        g = { slug, titulo: TITULO_GRUPO_ORIGEM[slug], trilhas: [] };
        mapa.set(slug, g);
      }
      g.trilhas.push(t);
    }
    // Ordem fixa: o que é obrigatório primeiro, depois o que o gestor pediu, por fim o que a pessoa escolheu.
    const ordem: GrupoOrigem[] = ['obrigatorio', 'gestor', 'escolhido'];
    return ordem.flatMap((o) => mapa.get(o) ?? []);
  });

  protected readonly sit = situacao;
  protected readonly orig = origem;
  protected readonly dur = duracao;
  protected readonly data = dataCurta;
  protected prazo(p: string | null): string {
    return prazoRelativo(p, this.dia);
  }
}
