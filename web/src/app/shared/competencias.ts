import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { CompetenciaPessoa } from '../core/api/tipos';
import { Icone } from './icone';

/**
 * Competências e nível de uma pessoa (Fase 3). O nível sobe ao concluir as trilhas de cada nível; a lista
 * mostra a escada de níveis (cada degrau com o nome) e o que falta para o próximo.
 */
@Component({
  selector: 'td-competencias',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (competencias().length) {
      <ul class="cp-lista panel">
        @for (c of competencias(); track c.id) {
          <li class="cp-item">
            <div class="row between gap-8 wrap">
              <span class="w-600">{{ c.titulo }}</span>
              <span class="tag" [class.tag-copper]="c.nivel > 0" [class.tag-outline]="c.nivel === 0">{{ c.nivelTitulo ?? 'Não iniciado' }}</span>
            </div>
            <ol class="cp-niveis" [attr.aria-label]="'Nível ' + c.nivel + ' de ' + c.totalNiveis">
              @for (n of c.niveis; track n.nivel; let i = $index) {
                <li [class.is-on]="n.alcancado" [class.is-next]="!n.alcancado && (i === 0 || c.niveis[i - 1].alcancado)">
                  <i></i>
                  <span class="cp-rot">
                    @if (n.alcancado) { <td-icone nome="check" [tamanho]="12" /> }
                    {{ n.titulo }}
                  </span>
                </li>
              }
            </ol>
            @if (proximo(c); as n) {
              <p class="t-13 ink-3 mt-8">
                Para {{ n.titulo }}: {{ n.trilhas.length === 1 ? 'conclua a formação' : 'conclua as formações' }}
                @for (t of n.trilhas; track t.id; let ultimo = $last) {
                  <span class="ink-2 w-500" [class.cp-feita]="t.concluida">{{ t.titulo }}</span>{{ ultimo ? '.' : ', ' }}
                }
              </p>
            } @else {
              <p class="t-13 ink-3 mt-8">Nível máximo alcançado nesta competência.</p>
            }
          </li>
        }
      </ul>
    } @else {
      <div class="panel empty">
        <td-icone nome="target" [tamanho]="24" />
        <span class="empty-title">Nenhuma competência ainda</span>
        <span class="t-13">Elas aparecem quando você entra em uma formação ligada a uma competência.</span>
      </div>
    }
  `,
  styles: `
    .cp-lista { list-style: none; padding: 0; margin: 12px 0 0; }
    .cp-item { padding: 16px 20px; border-bottom: 1px solid var(--line); }
    .cp-item:last-child { border-bottom: 0; }
    .cp-niveis { list-style: none; padding: 0; margin: 12px 0 0; display: flex; gap: 6px; }
    .cp-niveis li { flex: 0 1 160px; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
    .cp-niveis i { display: block; height: 6px; border-radius: 999px; background: var(--surface-2); }
    :host-context([data-theme="dark"]) .cp-niveis i { background: var(--surface-3); }
    .cp-niveis li.is-on i { background: var(--copper); }
    .cp-niveis li.is-next i { background: repeating-linear-gradient(-45deg, var(--copper-soft) 0 6px, var(--surface-2) 6px 12px); }
    .cp-rot { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: var(--ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cp-niveis li.is-on .cp-rot { color: var(--copper-ink); font-weight: 600; }
    .cp-niveis li.is-next .cp-rot { color: var(--ink-2); }
    .cp-feita { text-decoration: line-through; color: var(--ink-3); }
  `,
})
export class Competencias {
  readonly competencias = input.required<readonly CompetenciaPessoa[]>();

  protected proximo(c: CompetenciaPessoa) {
    return c.niveis.find((n) => !n.alcancado) ?? null;
  }
}
