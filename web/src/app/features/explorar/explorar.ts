import { HttpClient, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { CursoAvulso, VitrineTrilha } from '../../core/api/tipos';
import { duracao } from '../../core/formato';
import { Icone } from '../../shared/icone';

interface Grupo {
  readonly slug: string;
  readonly titulo: string;
  readonly trilhas: VitrineTrilha[];
}

/**
 * Explorar: o catálogo inteiro, de todas as áreas. Qualquer pessoa interna faz a trilha que quiser, sem pedir
 * aprovação a ninguém (decisão da Fase 4). Externos não veem esta tela.
 */
@Component({
  selector: 'td-explorar',
  imports: [RouterLink, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .filtros { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; }
    .filtros .input { max-width: 320px; }
  `,
  template: `
    <div class="page">
      <header class="page-head">
        <div>
          <h1 class="page-title">Catálogo de cursos</h1>
          <p class="page-sub">Todas as formações. Faça a formação completa ou só o curso que quiser, de qualquer nível.</p>
        </div>
      </header>

      <div class="seg mb-16" role="tablist" aria-label="O que explorar">
        <button type="button" role="tab" [attr.aria-selected]="visao() === 'formacoes'" [class.is-on]="visao() === 'formacoes'" (click)="visao.set('formacoes')">Formações completas</button>
        <button type="button" role="tab" [attr.aria-selected]="visao() === 'fundamentos'" [class.is-on]="visao() === 'fundamentos'" (click)="visao.set('fundamentos')" data-visao="fundamentos">Cursos avulsos</button>
      </div>

      <div class="filtros">
        <label class="sr-only" for="busca-trilha">Buscar formação</label>
        <input id="busca-trilha" class="input" type="search" placeholder="Buscar formação" autocomplete="off"
          [value]="busca()" (input)="busca.set($any($event.target).value)" />
        <div class="seg" role="group" aria-label="Filtrar formações">
          <button type="button" [attr.aria-pressed]="filtro() === 'todas'" [class.is-on]="filtro() === 'todas'" (click)="filtro.set('todas')">Todas</button>
          <button type="button" [attr.aria-pressed]="filtro() === 'novas'" [class.is-on]="filtro() === 'novas'" (click)="filtro.set('novas')">Fora da minha lista</button>
        </div>
      </div>

      @if (erro()) { <div class="callout callout-risk mt-12">{{ erro() }}</div> }
      @if (vitrine.hasValue()) {
        @for (g of grupos(); track g.slug) {
          <section class="section">
            <div class="section-head"><h2 class="section-title">{{ g.titulo }}</h2></div>
            <div class="ac-grid">
              @for (t of g.trilhas; track t.id) {
                @if (visao() === 'fundamentos') {
                  @for (e of cursosVisiveis(t); track e.id) {
                    <div class="ac-card" data-fundamentos>
                      <div class="row between gap-8">
                        @if (e.concluido) {
                          <span class="tag tag-ok">Concluído</span>
                        } @else if (e.naLista) {
                          <span class="tag tag-copper">Na sua lista</span>
                        } @else {
                          <span class="tag tag-outline">Curso avulso</span>
                        }
                        <span class="t-12 ink-3">{{ dur(e.duracaoMinutos) }}</span>
                      </div>
                      <h3 class="ac-card-title">{{ e.titulo }}</h3>
                      @if (e.descricao) { <p class="ac-card-desc">{{ e.descricao }}</p> }
                      <p class="t-12 ink-3">Nível {{ e.nivel }} da formação <a class="link" [routerLink]="['/trilhas', t.id]">{{ t.titulo }}</a></p>
                      <div class="grow"></div>
                      @if (e.percentual > 0) {
                        <div class="meter" aria-hidden="true"><i [style.width.%]="e.percentual"></i></div>
                      }
                      <button type="button" class="btn btn-sm" [disabled]="ocupado() === t.id" (click)="fazerCurso(t.id, e.id, e.naLista)">
                        <td-icone nome="play" [tamanho]="14" />{{ e.concluido ? 'Revisar' : e.percentual > 0 ? 'Continuar' : 'Fazer só este curso' }}
                      </button>
                    </div>
                  }
                } @else {
                <a class="ac-card" [routerLink]="['/trilhas', t.id]" data-vitrine>
                  <div class="row between gap-8">
                    @if (t.concluida) {
                      <span class="tag tag-ok">Concluída</span>
                    } @else if (t.origem) {
                      <span class="tag tag-copper">Na sua lista</span>
                    } @else {
                      <span class="tag tag-outline">Disponível</span>
                    }
                    <span class="t-12 ink-3">{{ t.cursos }} {{ t.cursos === 1 ? 'curso' : 'cursos' }} · {{ dur(t.duracaoMinutos) }}</span>
                  </div>
                  <h3 class="ac-card-title">{{ t.titulo }}</h3>
                  @if (t.descricao) { <p class="ac-card-desc">{{ t.descricao }}</p> }
                  <div class="grow"></div>
                  @if (t.percentual > 0) {
                    <div class="meter" aria-hidden="true"><i [style.width.%]="t.percentual"></i></div>
                    <span class="t-13 ink-3">{{ t.percentual }}% feito</span>
                  } @else {
                    <span class="t-13 link">Ver a formação <td-icone nome="arrow-right" [tamanho]="14" /></span>
                  }
                </a>
                }
              }
            </div>
          </section>
        } @empty {
          <div class="empty mt-24">
            <td-icone nome="compass" [tamanho]="28" />
            <p class="empty-title">{{ busca().trim() ? 'Nenhuma formação encontrada' : 'Nada por aqui' }}</p>
            <p class="ink-3">{{ filtro() === 'novas' ? 'Todas as formações já estão na sua lista.' : 'Ainda não há formações publicadas.' }}</p>
          </div>
        }
      } @else if (vitrine.error()) {
        <div class="callout callout-risk mt-24">Não foi possível carregar o catálogo agora.</div>
      } @else {
        <div class="skel skel-bloco mt-24"></div>
      }
    </div>
  `,
})
export default class Explorar {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  protected readonly visao = signal<'formacoes' | 'fundamentos'>('formacoes');
  protected readonly ocupado = signal('');
  protected readonly erro = signal('');

  /** Põe só este curso na lista (se ainda não está) e abre o player nele. Nenhum nível exige o anterior. */
  protected async fazerCurso(trilhaId: string, cursoId: string, naLista: boolean): Promise<void> {
    this.ocupado.set(trilhaId);
    this.erro.set('');
    try {
      if (!naLista) {
        await firstValueFrom(this.http.post(`/api/v1/aprendizagem/trilhas/${encodeURIComponent(trilhaId)}/escolher?cursoId=${encodeURIComponent(cursoId)}`, null));
      }
      await this.router.navigate(['/aprender', cursoId]);
    } catch {
      this.erro.set('Não foi possível abrir o curso agora.');
    } finally {
      this.ocupado.set('');
    }
  }

  protected readonly vitrine = httpResource<VitrineTrilha[]>(() => '/api/v1/aprendizagem/vitrine');
  protected readonly busca = signal('');
  protected readonly filtro = signal<'todas' | 'novas'>('todas');

  /** Cursos da formação que passam na busca e no filtro (aba de cursos avulsos). */
  protected cursosVisiveis(t: VitrineTrilha): CursoAvulso[] {
    const termo = this.busca().trim().toLocaleLowerCase('pt-BR');
    return (t.cursosAvulsos ?? []).filter(
      (c) =>
        !(this.filtro() === 'novas' && c.naLista) &&
        (!termo || `${c.titulo} ${c.descricao ?? ''} ${t.titulo} ${t.academia}`.toLocaleLowerCase('pt-BR').includes(termo)),
    );
  }

  protected readonly grupos = computed<Grupo[]>(() => {
    if (!this.vitrine.hasValue()) return [];
    const termo = this.busca().trim().toLocaleLowerCase('pt-BR');
    const mapa = new Map<string, Grupo>();
    for (const t of this.vitrine.value()) {
      if (this.visao() === 'fundamentos') {
        if (this.cursosVisiveis(t).length === 0) continue;
      } else {
        if (this.filtro() === 'novas' && t.origem) continue;
        if (termo && !`${t.titulo} ${t.descricao ?? ''} ${t.academia}`.toLocaleLowerCase('pt-BR').includes(termo)) continue;
      }
      let g = mapa.get(t.academiaSlug);
      if (!g) {
        g = { slug: t.academiaSlug, titulo: t.academia, trilhas: [] };
        mapa.set(t.academiaSlug, g);
      }
      g.trilhas.push(t);
    }
    return [...mapa.values()];
  });

  protected readonly dur = duracao;
}
