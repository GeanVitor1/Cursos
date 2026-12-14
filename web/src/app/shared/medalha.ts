import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Borda serrilhada da medalha (como no protótipo): 36 dentes entre dois raios. */
function borda(): string {
  const pontos: string[] = [];
  for (let i = 0; i < 72; i++) {
    const r = i % 2 === 0 ? 30 : 27.5;
    const a = (Math.PI * 2 * i) / 72;
    pontos.push(`${(32 + r * Math.sin(a)).toFixed(2)},${(32 - r * Math.cos(a)).toFixed(2)}`);
  }
  return pontos.join(' ');
}

const BORDA = borda();

/** Glifo de cada categoria: constância (chama), profundidade (livro) e evolução (seta para cima). */
const GLIFOS: Record<string, string> = {
  constancia: 'M32 20c3 5 8 8 8 15a8 8 0 0 1-16 0c0-3 1.5-5 3-6.5.5 2.5 2 3.5 3.5 3.5-1-4 .5-8 1.5-12Z',
  profundidade: 'M22 23h8a3 3 0 0 1 2 1 3 3 0 0 1 2-1h8v18h-8a3 3 0 0 0-2 1 3 3 0 0 0-2-1h-8Z M32 24v18',
  evolucao: 'M32 21l9 10h-5.5v11h-7V31H23Z',
};

/** Medalha de uma conquista: dourada quando obtida, apagada enquanto falta. */
@Component({
  selector: 'td-medalha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'medalha', '[class.is-got]': 'obtida()', '[style.--s.px]': 'tamanho()' },
  template: `
    <svg viewBox="0 0 64 64" [attr.width]="tamanho()" [attr.height]="tamanho()" aria-hidden="true">
      <polygon class="md-borda" [attr.points]="borda" />
      <circle class="md-miolo" cx="32" cy="32" r="22" />
      <path class="md-glifo" [attr.d]="glifo()" />
    </svg>
  `,
})
export class Medalha {
  readonly categoria = input.required<string>();
  readonly obtida = input(false);
  readonly tamanho = input(64);
  protected readonly borda = BORDA;
  protected readonly glifo = computed(() => GLIFOS[this.categoria()] ?? GLIFOS['evolucao']);
}
