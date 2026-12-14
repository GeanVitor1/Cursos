import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ICONES } from './icones';

@Component({
  selector: 'td-icone',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ic-host' },
  template: `
    <svg class="ic" [attr.width]="tamanho()" [attr.height]="tamanho()" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      @for (f of formas(); track $index) {
        @switch (f.t) {
          @case ('path') { <svg:path [attr.d]="f.d" /> }
          @case ('circle') { <svg:circle [attr.cx]="f.cx" [attr.cy]="f.cy" [attr.r]="f.r" /> }
          @case ('rect') { <svg:rect [attr.x]="f.x" [attr.y]="f.y" [attr.width]="f.width" [attr.height]="f.height" [attr.rx]="f.rx" /> }
        }
      }
    </svg>
  `,
  styles: `:host { display: inline-flex; flex: none; }`,
})
export class Icone {
  readonly nome = input.required<string>();
  readonly tamanho = input(18);
  protected readonly formas = computed(() => ICONES[this.nome()] ?? []);
}
