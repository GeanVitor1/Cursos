import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Desenho de um aparelho de rede (48×48), usado pelas cenas de redes. Desenho preenchido, com a cor de identidade
 * de cada tipo (o roteador é sempre violeta, o switch verde-azulado, o servidor índigo...), para a pessoa
 * reconhecer o aparelho de uma cena para a outra. Proporções próximas do real: o switch é largo e baixo, cheio de
 * tomadas com a luz de link; o modem tem a entrada da linha do provedor; o ponto de acesso é o disco de teto; o
 * servidor é a gaveta de rack com discos e luzes. As luzes piscam devagar (desligadas com movimento reduzido).
 */
export type TipoAparelho =
  | 'internet' | 'modem' | 'roteador' | 'switch' | 'hub' | 'ponto-acesso'
  | 'desktop' | 'notebook' | 'celular' | 'impressora' | 'servidor' | 'fone' | 'storage' | 'predio';

export const TIPOS_APARELHO: readonly TipoAparelho[] = [
  'internet', 'modem', 'roteador', 'switch', 'hub', 'ponto-acesso', 'desktop', 'notebook', 'celular', 'impressora', 'servidor', 'fone', 'storage', 'predio',
];

/** Cor de identidade de cada tipo de aparelho (a mesma em todas as cenas de redes). */
export const COR_APARELHO: Readonly<Record<string, string>> = {
  internet: '#0ea5e9', modem: '#f59e0b', roteador: '#8b5cf6', switch: '#14b8a6', hub: '#64748b', 'ponto-acesso': '#06b6d4',
  desktop: '#3b82f6', notebook: '#3b82f6', celular: '#3b82f6', impressora: '#64748b', servidor: '#6366f1', storage: '#6366f1',
  fone: '#ec4899', predio: '#64748b',
};

@Component({
  selector: 'td-vz-aparelho',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ap-host', '[style.--ap]': 'corFinal()' },
  template: `
    <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      @switch (tipo()) {
        @case ('internet') {
          <path d="M12.5 37h24a9 9 0 0 0 .6-18A12 12 0 0 0 14 17.2 10 10 0 0 0 12.5 37z" class="ap-corpo" />
          <circle cx="24.5" cy="27" r="7.2" class="ap-tela" />
          <path d="M17.3 27h14.4M24.5 19.8c-3 3.6-3 10.8 0 14.4M24.5 19.8c3 3.6 3 10.8 0 14.4" class="ap-traco" />
        }
        @case ('modem') {
          <rect x="8" y="14" width="32" height="22" rx="3.5" class="ap-corpo" />
          <rect x="8" y="30" width="32" height="6" rx="2" class="ap-base" />
          <circle cx="14" cy="22" r="1.7" class="ap-led" /><circle cx="19" cy="22" r="1.7" class="ap-led l2" /><circle cx="24" cy="22" r="1.7" class="ap-led l3" />
          <circle cx="29" cy="22" r="1.7" class="ap-led-off" />
          <path d="M24 14V6" class="ap-fio" /><circle cx="24" cy="5.5" r="2" class="ap-cheio" />
          <rect x="33" y="19" width="4" height="6" rx="1" class="ap-porta" />
          <path d="M8 40h32" class="ap-sombra" />
        }
        @case ('roteador') {
          <path d="M14 25 10 8M34 25l4-17" class="ap-antena" /><circle cx="10" cy="8" r="1.8" class="ap-cheio" /><circle cx="38" cy="8" r="1.8" class="ap-cheio" />
          <rect x="5" y="24" width="38" height="14" rx="3.5" class="ap-corpo" />
          <rect x="5" y="33" width="38" height="5" rx="2" class="ap-base" />
          <circle cx="11" cy="29" r="1.5" class="ap-led" /><circle cx="16" cy="29" r="1.5" class="ap-led l2" /><circle cx="21" cy="29" r="1.5" class="ap-led l3" />
          @for (x of [27, 31.5, 36]; track x) { <rect [attr.x]="x" y="27" width="3.4" height="4" rx=".6" class="ap-porta" /> }
          <path d="M6 42h36" class="ap-sombra" />
        }
        @case ('switch') {
          <rect x="2" y="15" width="44" height="18" rx="2.8" class="ap-corpo" />
          <rect x="2" y="29" width="44" height="4" rx="1.5" class="ap-base" />
          @for (x of [6, 11.5, 17, 22.5, 28, 33.5]; track x; let i = $index) {
            <rect [attr.x]="x" y="21.5" width="4.4" height="5" rx=".7" class="ap-porta" />
            <circle [attr.cx]="x + 2.2" cy="18.6" r="1" [class]="i === 4 ? 'ap-led-off' : 'ap-led l' + (i % 3 + 1)" />
          }
          <rect x="39.5" y="21.5" width="4" height="5" rx=".7" class="ap-cheio" />
          <path d="M3 37h42" class="ap-sombra" />
        }
        @case ('hub') {
          <rect x="7" y="14" width="34" height="14" rx="2.6" class="ap-corpo" />
          @for (x of [11, 17, 23, 29]; track x) { <rect [attr.x]="x" y="19.5" width="4.4" height="5" rx=".7" class="ap-porta" /><circle [attr.cx]="x + 2.2" cy="16.8" r=".95" class="ap-led" /> }
          <path d="M24 28v5M13 33h22M13 33v6M24 33v6M35 33v6" class="ap-fio" />
        }
        @case ('ponto-acesso') {
          <path d="M16.5 19.5a10.5 10.5 0 0 1 15 0M12 14.6a17 17 0 0 1 24 0M20.8 24.2a4.6 4.6 0 0 1 6.4 0" class="ap-onda" />
          <ellipse cx="24" cy="35" rx="17" ry="6.6" class="ap-corpo" />
          <ellipse cx="24" cy="33.6" rx="12" ry="3.8" class="ap-tampa" />
          <circle cx="24" cy="33.6" r="1.8" class="ap-led" />
        }
        @case ('desktop') {
          <rect x="5" y="7" width="38" height="26" rx="2.8" class="ap-corpo" /><rect x="8" y="10" width="32" height="19" rx="1.2" class="ap-tela" />
          <rect x="10.5" y="12.5" width="12" height="2.4" rx="1" class="ap-ui" /><rect x="10.5" y="17" width="27" height="2" rx="1" class="ap-ui fraco" />
          <rect x="10.5" y="21" width="20" height="2" rx="1" class="ap-ui fraco" />
          <path d="M20 33l-2 6h12l-2-6z" class="ap-corpo" /><rect x="14" y="39" width="20" height="3" rx="1.5" class="ap-base" />
        }
        @case ('notebook') {
          <rect x="8" y="8" width="32" height="23" rx="2.4" class="ap-corpo" /><rect x="10.5" y="10.5" width="27" height="18" rx="1" class="ap-tela" />
          <rect x="13" y="13" width="10" height="2.4" rx="1" class="ap-ui" /><rect x="13" y="17.4" width="22" height="2" rx="1" class="ap-ui fraco" />
          <rect x="13" y="21.4" width="16" height="2" rx="1" class="ap-ui fraco" />
          <path d="M3 32.5h42l-3.2 6H6.2z" class="ap-base" /><path d="M20 35h8" class="ap-traco" />
        }
        @case ('celular') {
          <rect x="14" y="4" width="20" height="40" rx="4.5" class="ap-corpo" /><rect x="16.4" y="8.5" width="15.2" height="30" rx="1.8" class="ap-tela" />
          <rect x="18.6" y="12" width="7" height="2.2" rx="1" class="ap-ui" /><rect x="18.6" y="16.4" width="10.8" height="1.8" rx=".9" class="ap-ui fraco" />
          <rect x="18.6" y="20" width="9" height="1.8" rx=".9" class="ap-ui fraco" />
          <path d="M21.5 6.3h5" class="ap-traco" /><path d="M22 41.3h4" class="ap-traco" />
        }
        @case ('impressora') {
          <rect x="13" y="5" width="22" height="12" rx="1" class="ap-papel" />
          <rect x="5" y="16" width="38" height="17" rx="3.5" class="ap-corpo" />
          <rect x="5" y="28" width="38" height="5" rx="2" class="ap-base" />
          <rect x="13" y="27" width="22" height="15" rx="1" class="ap-papel" /><path d="M17 32h14M17 36h10" class="ap-texto" />
          <circle cx="37" cy="21.5" r="1.7" class="ap-led" />
        }
        @case ('servidor') {
          @for (y of [5, 17, 29]; track y; let i = $index) {
            <rect x="6" [attr.y]="y" width="36" height="11" rx="2" class="ap-corpo" />
            @for (d of [0, 1, 2, 3]; track d) { <rect [attr.x]="10 + d * 5.4" [attr.y]="y + 2.5" width="4.2" height="6" rx=".8" class="ap-disco" /> }
            <circle cx="35" [attr.cy]="y + 5.5" r="1.5" [class]="'ap-led l' + (i + 1)" /><circle cx="38.6" [attr.cy]="y + 5.5" r="1.1" class="ap-led-off" />
          }
          <path d="M7 44h34" class="ap-sombra" />
        }
        @case ('storage') {
          <rect x="7" y="5" width="34" height="37" rx="3" class="ap-corpo" />
          @for (y of [10, 18, 26]; track y; let i = $index) { <rect x="11" [attr.y]="y" width="26" height="6" rx="1.2" class="ap-disco" /><circle cx="33" [attr.cy]="y + 3" r="1.2" [class]="'ap-led l' + (i + 1)" /> }
          <path d="M13 36.5h22" class="ap-traco" />
        }
        @case ('fone') {
          <path d="M10 29v-5a14 14 0 0 1 28 0v5" class="ap-arco" />
          <rect x="6.5" y="26" width="9" height="14" rx="3.4" class="ap-corpo" /><rect x="32.5" y="26" width="9" height="14" rx="3.4" class="ap-corpo" />
        }
        @case ('predio') {
          <rect x="9" y="7" width="21" height="35" rx="1.5" class="ap-corpo" /><rect x="30" y="18" width="11" height="24" rx="1.5" class="ap-base" />
          @for (y of [12, 19, 26]; track y) { <rect x="13" [attr.y]="y" width="4.4" height="4.4" rx=".6" class="ap-janela" /><rect x="21.5" [attr.y]="y" width="4.4" height="4.4" rx=".6" class="ap-janela" /> }
          <rect x="16.5" y="34" width="6" height="8" rx=".6" class="ap-cheio" />
        }
      }
    </svg>
  `,
  styles: `
    :host { display: inline-grid; place-items: center; --ap: #3b82f6; }
    svg { width: 100%; height: 100%; overflow: visible; }
    .ap-corpo { fill: color-mix(in srgb, var(--ap) 16%, var(--surface)); stroke: var(--ap); stroke-width: 1.6; stroke-linejoin: round; }
    .ap-base { fill: color-mix(in srgb, var(--ap) 38%, var(--surface)); stroke: var(--ap); stroke-width: 1.4; stroke-linejoin: round; }
    .ap-tampa { fill: color-mix(in srgb, var(--ap) 30%, var(--surface)); stroke: none; }
    .ap-tela { fill: color-mix(in srgb, var(--ap) 22%, #0f172a); stroke: none; }
    .ap-ui { fill: color-mix(in srgb, var(--ap) 55%, #ffffff); }
    .ap-ui.fraco { opacity: .5; }
    .ap-porta { fill: #1e293b; stroke: color-mix(in srgb, var(--ap) 60%, #1e293b); stroke-width: .6; }
    .ap-disco { fill: var(--surface); stroke: color-mix(in srgb, var(--ap) 55%, var(--surface)); stroke-width: .8; }
    .ap-papel { fill: #ffffff; stroke: var(--ap); stroke-width: 1.3; }
    .ap-texto { stroke: var(--ap); stroke-width: 1.2; stroke-linecap: round; opacity: .55; }
    .ap-janela { fill: color-mix(in srgb, #0ea5e9 45%, var(--surface)); }
    .ap-cheio { fill: var(--ap); }
    .ap-fio, .ap-antena, .ap-arco { fill: none; stroke: var(--ap); stroke-width: 1.9; stroke-linecap: round; }
    .ap-traco { fill: none; stroke: color-mix(in srgb, var(--ap) 55%, #ffffff); stroke-width: 1.2; stroke-linecap: round; }
    .ap-onda { fill: none; stroke: var(--ap); stroke-width: 2; stroke-linecap: round; opacity: .75; }
    .ap-sombra { stroke: var(--line-strong); stroke-width: 1.4; stroke-linecap: round; }
    .ap-led { fill: #22c55e; animation: ap-pisca 2.4s steps(2, jump-none) infinite; }
    .ap-led.l2 { animation-delay: .5s; } .ap-led.l3 { animation-delay: 1.1s; }
    .ap-led-off { fill: var(--surface-3); stroke: var(--line-strong); stroke-width: .5; }
    @keyframes ap-pisca { 0%, 70% { opacity: 1; } 71%, 100% { opacity: .35; } }
    @media (prefers-reduced-motion: reduce) { .ap-led { animation: none; } }
  `,
})
export class Aparelho {
  readonly tipo = input.required<TipoAparelho | string>();
  /** Cor de identidade; por padrão a do tipo (ver {@link COR_APARELHO}). */
  readonly cor = input<string | undefined>(undefined);
  protected readonly corFinal = computed(() => this.cor() || COR_APARELHO[this.tipo()] || '#3b82f6');
}
