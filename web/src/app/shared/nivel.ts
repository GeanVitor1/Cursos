import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { NivelXp } from '../core/api/tipos';

const RAIO = 24;
const VOLTA = 2 * Math.PI * RAIO;

/** Fração (0 a 1) do caminho até o próximo nível. */
export function fracaoNivel(n: NivelXp): number {
  return Math.max(0, Math.min(1, (n.xp - n.inicio) / (n.proximo - n.inicio)));
}

/** Distintivo de nível: anel dourado com o progresso até o próximo nível e o número no meio. */
@Component({
  selector: 'td-nivel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'level-badge',
    role: 'img',
    '[style.--s.px]': 'tamanho()',
    '[attr.aria-label]': 'rotulo()',
  },
  template: `
    <svg viewBox="0 0 56 56" [attr.width]="tamanho()" [attr.height]="tamanho()" aria-hidden="true">
      <circle cx="28" cy="28" [attr.r]="raio" fill="none" stroke="var(--xp-soft)" stroke-width="5" />
      <circle class="lvl-arc" cx="28" cy="28" [attr.r]="raio" fill="none" stroke="var(--xp)" stroke-width="5" stroke-linecap="round"
        [attr.stroke-dasharray]="arco()" transform="rotate(-90 28 28)" />
    </svg>
    <span>{{ nivel().nivel }}</span>
  `,
})
export class Nivel {
  readonly nivel = input.required<NivelXp>();
  readonly tamanho = input(56);
  protected readonly raio = RAIO;
  protected readonly arco = computed(() => `${(VOLTA * fracaoNivel(this.nivel())).toFixed(1)} ${VOLTA.toFixed(1)}`);
  protected readonly rotulo = computed(
    () => `Nível ${this.nivel().nivel}, ${Math.round(fracaoNivel(this.nivel()) * 100)}% para o próximo`,
  );
}
