import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Iniciais: primeira letra do primeiro e do último nome. */
export function iniciais(nome: string): string {
  const partes = nome.split(' ').filter(Boolean);
  if (partes.length === 0) return '?';
  const primeira = partes[0]![0]!;
  const ultima = partes.length > 1 ? partes[partes.length - 1]![0]! : '';
  return (primeira + ultima).toUpperCase();
}

/** Tom estável por nome (mesma conta do protótipo: 6 tons que mudam com o tema). */
export function tomDoNome(nome: string): number {
  let h = 0;
  for (const c of nome) h = (h * 31 + c.charCodeAt(0)) % 997;
  return h % 6;
}

@Component({
  selector: 'td-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="avatar" [style.--s.px]="tamanho()" [style.background]="fundo()" aria-hidden="true">{{ ini() }}</span>`,
  styles: `:host { display: inline-flex; flex: none; }`,
})
export class Avatar {
  readonly nome = input.required<string>();
  readonly tamanho = input(32);
  protected readonly ini = computed(() => iniciais(this.nome()));
  protected readonly fundo = computed(() => `var(--av-${tomDoNome(this.nome())})`);
}
