import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Marca: os anéis de crescimento (mesmo desenho do favicon). Com nome, acompanha a palavra "Cursos".
 */
@Component({
  selector: 'td-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg [attr.width]="comNome() ? tamanho() + 6 : tamanho()" [attr.height]="comNome() ? tamanho() + 6 : tamanho()" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10.6" stroke="currentColor" stroke-width="1.6" />
      <circle cx="12.9" cy="11.3" r="6.6" stroke="currentColor" stroke-width="1.6" />
      <circle cx="13.7" cy="10.7" r="3.1" fill="var(--accent)" />
    </svg>
    @if (comNome()) {
      <span class="brand-word logo-nome">Cursos</span>
    }
  `,
  styles: `
    :host { display: inline-flex; align-items: center; gap: 8px; }
    .logo-nome { font-weight: 650; font-size: 15px; letter-spacing: -0.01em; color: var(--ink); line-height: 1.2; }
  `,
})
export class Logo {
  readonly tamanho = input(22);
  readonly comNome = input(false);
}
