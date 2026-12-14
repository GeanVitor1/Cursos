import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import type { VisualTela } from '../../core/conteudo';
import { TemaService } from '../../core/tema';
import { EXEMPLOS } from './exemplos';
import { Visual } from './visual';

/**
 * Galeria de cenas (só em desenvolvimento: /dev/visuais). Abre cada componente com dados de exemplo, sem login e
 * sem banco, e deixa editar os dados (o mesmo objeto do "visual:" da tela, em JSON) para testar antes de usar
 * numa lição. ?e=<n> abre o exemplo n.
 */
@Component({
  selector: 'td-galeria-visuais',
  imports: [Visual, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="gal">
      <aside class="gal-lista">
        <div class="gal-cab">
          <strong>Cenas</strong>
          <button type="button" class="btn btn-sm btn-quiet" (click)="tema.alternar()">Tema</button>
        </div>
        @for (e of exemplos; track $index) {
          <button type="button" class="gal-item" [class.on]="$index === indice()" (click)="abrir($index)">
            <span class="t-12 ink-3">{{ e.visual.componente }}</span>
            <span>{{ e.titulo }}</span>
          </button>
        }
      </aside>
      <main class="gal-main">
        @if (atual(); as v) {
          <div class="pl-stage" [style.max-width.px]="980">
            <h1 class="pl-title">{{ exemplos[indice()].titulo }}</h1>
            <td-visual #vis [visual]="v" />
            <p class="gal-exercicio" data-teste="exercicio">{{ vis.pendente() ? "Exercício pendente: o Continuar do player fica travado" : "Sem exercício pendente: o Continuar do player está livre" }}</p>
          </div>
        } @else {
          <p class="callout callout-warn">JSON inválido.</p>
        }
        <details class="gal-json">
          <summary>Dados (visual:) em JSON</summary>
          <textarea rows="16" [ngModel]="json()" (ngModelChange)="json.set($event)" spellcheck="false"></textarea>
        </details>
      </main>
    </div>
  `,
  styles: `
    .gal { display: grid; grid-template-columns: 260px 1fr; min-height: 100dvh; background: var(--bg); }
    .gal-lista { border-right: 1px solid var(--line); padding: 12px; overflow: auto; max-height: 100dvh; position: sticky; top: 0; background: var(--surface); }
    .gal-cab { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
    .gal-item { display: flex; flex-direction: column; gap: 2px; width: 100%; text-align: left; border: 0; background: transparent; padding: 8px 10px; border-radius: 8px; cursor: pointer; font: inherit; color: var(--ink); }
    .gal-item.on, .gal-item:hover { background: var(--surface-2); }
    .gal-main { padding: 24px 16px 80px; min-width: 0; }
    .gal-json { max-width: 980px; margin: 24px auto 0; }
    .gal-exercicio { margin: 12px 0 0; font-size: 13px; color: var(--ink-3); }
    .gal-json textarea { width: 100%; font-family: var(--f-mono); font-size: 12.5px; background: var(--surface); color: var(--ink); border: 1px solid var(--line); border-radius: 8px; padding: 10px; }
    @media (max-width: 760px) { .gal { grid-template-columns: 1fr; } .gal-lista { position: static; max-height: 220px; } }
  `,
})
export default class Galeria {
  protected readonly tema = inject(TemaService);
  private readonly router = inject(Router);
  protected readonly exemplos = EXEMPLOS;
  protected readonly indice = signal(Math.min(EXEMPLOS.length - 1, Math.max(0, Number(inject(ActivatedRoute).snapshot.queryParamMap.get('e') ?? 0) || 0)));
  protected readonly json = signal(JSON.stringify(EXEMPLOS[this.indice()]?.visual ?? {}, null, 2));
  protected readonly atual = computed<VisualTela | null>(() => {
    try {
      const v = JSON.parse(this.json()) as VisualTela;
      return v && typeof v.componente === 'string' ? v : null;
    } catch {
      return null;
    }
  });

  protected abrir(i: number): void {
    this.indice.set(i);
    this.json.set(JSON.stringify(EXEMPLOS[i].visual, null, 2));
    void this.router.navigate([], { queryParams: { e: i }, replaceUrl: true });
  }
}
