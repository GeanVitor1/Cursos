import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { Passos } from '../comum/passos';
import { lista, novoPrefixo } from './comum';

/**
 * Cena "refusao": como uma placa SMD é soldada, em corte, passo a passo (impressão da pasta pelo estêncil,
 * colocação pela pick-and-place, forno, resfriamento), e onde nasce cada defeito. A pessoa escolhe o que deu errado
 * no processo (pasta demais, furo entupido, colocação torta, calor de menos) e assiste a causa virar o defeito:
 * ponte, solda insuficiente, desalinhamento, solda fria. O forno mostra o perfil de temperatura com a linha de fusão
 * da liga sem chumbo (SAC305, cerca de 217 °C).
 *
 * Formato de `visual:` (YAML da tela):
 *
 * ```yaml
 * visual:
 *   componente: refusao
 *   variantes: [normal, pasta-demais, calor-baixo, colocacao-torta, furo-entupido]   # opcional: o que a pessoa
 *                                       # pode escolher (padrão: todas)
 *   variante: normal                    # opcional: a escolhida no início
 * ```
 */
export interface DadosRefusao {
  readonly variantes?: readonly Variante[];
  readonly variante?: Variante;
}

export const VARIANTES = ['normal', 'pasta-demais', 'furo-entupido', 'colocacao-torta', 'calor-baixo'] as const;
export type Variante = (typeof VARIANTES)[number];

const TITULOS: Record<Variante, string> = {
  normal: 'Processo certo', 'pasta-demais': 'Pasta demais', 'furo-entupido': 'Furo entupido', 'colocacao-torta': 'Colocação torta', 'calor-baixo': 'Calor de menos',
};
const DEFEITO: Record<Variante, string> = {
  normal: 'Junta boa', 'pasta-demais': 'Ponte de solda', 'furo-entupido': 'Solda insuficiente', 'colocacao-torta': 'Desalinhamento', 'calor-baixo': 'Solda fria',
};

/** Narração de cada passo (impressão, estêncil sai, colocação, forno, resfriamento) para cada variante. */
const NARRACAO: Record<Variante, readonly string[]> = {
  normal: [
    'Impressão: o rodo passa a pasta de solda pelos furos do estêncil, uma chapa fina vazada sobre os pads.',
    'O estêncil sai: fica um tijolinho de pasta (pó de solda + fluxo) sobre cada pad, na quantidade certa.',
    'A pick-and-place pousa o componente: cada terminal sobre a pasta do seu pad.',
    'Forno: a temperatura passa da linha de fusão (cerca de 217 °C na liga sem chumbo). A pasta derrete e molha pad e terminal.',
    'Resfriamento: a solda solidifica em filetes côncavos e brilhantes. Junta boa.',
  ],
  'pasta-demais': [
    'Impressão com estêncil desalinhado ou com pasta seca acumulada: sai pasta demais no pad da direita.',
    'O tijolo de pasta passa da borda do pad e quase encosta no pad vizinho.',
    'O componente é colocado normalmente: o problema já está na pasta.',
    'No forno, a solda derretida em excesso escorre e encontra a do pad vizinho.',
    'Ponte de solda: o pad da direita ficou ligado ao vizinho. Curto. A causa nasceu na impressão.',
  ],
  'furo-entupido': [
    'Impressão com um furo do estêncil entupido de pasta seca: o pad da esquerda recebe pouca pasta.',
    'Sobra um tijolo baixo no pad da esquerda; o da direita está normal.',
    'O componente é colocado normalmente.',
    'No forno, a pouca solda derrete e molha, mas não há material para subir no terminal.',
    'Solda insuficiente: filete baixo e pad exposto à esquerda. Junta fraca. A causa nasceu na impressão.',
  ],
  'colocacao-torta': [
    'Impressão normal: a pasta certa em cada pad.',
    'O estêncil sai: tudo certo até aqui.',
    'A pick-and-place erra a posição (ou a placa vibra no transporte até o forno): o componente fica deslocado.',
    'No forno, a solda derrete, mas o terminal da esquerda está só em parte sobre o pad.',
    'Desalinhamento: cerca de um terço do terminal (35%) fora do pad, acima do limite de 25%. A causa nasceu na colocação.',
  ],
  'calor-baixo': [
    'Impressão normal: a pasta certa em cada pad.',
    'O estêncil sai: tudo certo até aqui.',
    'O componente é colocado normalmente.',
    'Forno frio demais: o pico não passa da linha de fusão. O pó de solda amolece, mas não derrete por inteiro nem molha o metal.',
    'Solda fria: opaca, granulada, sem filete, só encostada no terminal. A causa nasceu no forno.',
  ],
};

@Component({
  selector: 'td-vz-refusao',
  imports: [Passos],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz rf" [attr.data-passo]="passo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">Refusão em corte</span>
        @if (variantes().length > 1) {
          <span class="vz-seg rf-var" role="group" aria-label="O que acontece no processo">
            @for (v of variantes(); track v) {
              <button type="button" [attr.aria-pressed]="variante() === v" (click)="trocar(v)">{{ titulo(v) }}</button>
            }
          </span>
        }
      </div>
      <div class="vz-palco">
        <svg [attr.viewBox]="estreito() ? '90 0 420 300' : '0 0 600 300'" role="img" [attr.aria-label]="descricao()">
          <defs>
            <linearGradient [attr.id]="id('sd')" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stop-color="#eef1f4" /><stop offset=".45" stop-color="#b9bfc6" /><stop offset="1" stop-color="#7c848d" />
            </linearGradient>
            <linearGradient [attr.id]="id('cu')" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e4a466" /><stop offset="1" stop-color="#a9652f" /></linearGradient>
            <linearGradient [attr.id]="id('cap')" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3e6ea" /><stop offset="1" stop-color="#959ca4" /></linearGradient>
            <pattern [attr.id]="id('pasta')" width="5" height="5" patternUnits="userSpaceOnUse">
              <rect width="5" height="5" fill="#8f949a" /><circle cx="1.5" cy="1.5" r="1.1" fill="#c3c7cc" /><circle cx="3.8" cy="3.6" r="1" fill="#b0b5ba" />
            </pattern>
            <pattern [attr.id]="id('fibra')" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M0 9 L9 0" stroke="#a08f63" stroke-width=".6" opacity=".45" /></pattern>
            <linearGradient [attr.id]="id('calor')" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="#f2600c" stop-opacity=".0" /><stop offset="1" stop-color="#f2600c" stop-opacity=".22" />
            </linearGradient>
          </defs>
          <rect width="600" height="300" rx="10" class="rf-fundo" />

          @if (passo() === 3) {
            <rect x="0" y="0" width="600" height="230" [attr.fill]="'url(#' + id('calor') + ')'" class="rf-forno" />
            @for (k of ondas; track k) { <path [attr.d]="'M' + (60 + k * 80) + ' 40 q8 -10 0 -20 q-8 -10 0 -20'" class="rf-onda" /> }
          }

          <!-- Laminado, máscara e pads -->
          <rect x="0" y="220" width="600" height="80" fill="#cbb98a" />
          <rect x="0" y="220" width="600" height="80" [attr.fill]="'url(#' + id('fibra') + ')'" />
          <rect x="0" y="214" width="600" height="6" fill="#2f7d4f" />
          <rect x="110" y="210" width="105" height="10" [attr.fill]="'url(#' + id('cu') + ')'" />
          <rect x="285" y="210" width="105" height="10" [attr.fill]="'url(#' + id('cu') + ')'" />
          <rect x="430" y="210" width="60" height="10" [attr.fill]="'url(#' + id('cu') + ')'" />
          <text x="162" y="246" text-anchor="middle" class="rf-cota">pad</text>
          <text x="338" y="246" text-anchor="middle" class="rf-cota">pad</text>
          <text x="460" y="246" text-anchor="middle" class="rf-cota">pad vizinho</text>

          <!-- Pasta de solda (até o forno) -->
          @if (passo() <= 2) {
            <rect x="116" [attr.y]="210 - pastaA()" width="93" [attr.height]="pastaA()" [attr.fill]="'url(#' + id('pasta') + ')'" class="rf-pasta" />
            <rect x="291" [attr.y]="210 - pastaB()" [attr.width]="variante() === 'pasta-demais' ? 128 : 93" [attr.height]="pastaB()" [attr.fill]="'url(#' + id('pasta') + ')'" class="rf-pasta" />
            <rect x="436" y="198" width="48" height="12" [attr.fill]="'url(#' + id('pasta') + ')'" class="rf-pasta" />
          }

          <!-- Estêncil e rodo (passo 1) -->
          @if (passo() === 0) {
            <g class="rf-entra">
              <path [attr.d]="estencil()" class="rf-estencil" />
              @if (variante() === 'furo-entupido') {
                <rect x="116" y="197" width="93" height="9" fill="#5d6269" />
                <text x="162" y="160" text-anchor="middle" class="rf-cota">furo entupido</text>
                <path d="M162 164 V194" class="rf-nota-l" />
              }
              <g class="rf-rodo"><g transform="translate(-40 0)">
                <path d="M520 120 L548 120 L536 182 L524 182 Z" fill="#4a5058" />
                <path d="M486 196 C500 180 516 182 522 196 Z" [attr.fill]="'url(#' + id('pasta') + ')'" />
              </g></g>
              <text x="300" y="176" text-anchor="middle" class="rf-cota">estêncil</text>
              <text x="494" y="112" text-anchor="middle" class="rf-cota">rodo</text>
            </g>
          }

          <!-- Componente: desce no passo 3 -->
          @if (passo() >= 2) {
            <g class="rf-comp" [attr.transform]="'translate(' + desvio() + ' ' + 0 + ')'">
              <rect x="170" y="158" width="160" height="40" rx="3" [attr.fill]="'url(#' + id('cap') + ')'" stroke="#565d66" stroke-width=".8" />
              <rect x="196" y="160" width="108" height="36" fill="#2a2e34" />
              <rect x="196" y="160" width="108" height="5" fill="#15181c" />
            </g>
            @if (passo() === 2) {
              <g class="rf-bico">
                <rect x="236" y="20" width="28" height="118" rx="4" fill="#5b6470" />
                <rect x="242" y="138" width="16" height="20" fill="#3a404a" />
                <text x="290" y="60" class="rf-cota">bico da pick-and-place</text>
              </g>
            }
          }

          <!-- Forno e resfriamento: a solda derretida -->
          @if (passo() >= 3) {
            @switch (variante()) {
              @case ('calor-baixo') {
                <path d="M124 210 C120 192 146 184 168 188 L170 210 Z" [attr.fill]="'url(#' + id('pasta') + ')'" stroke="#565d66" stroke-width=".8" />
                <path d="M376 210 C380 192 354 184 332 188 L330 210 Z" [attr.fill]="'url(#' + id('pasta') + ')'" stroke="#565d66" stroke-width=".8" />
                @if (passo() === 4) {
                  <path d="M169 190 V209 M331 190 V209" stroke="#1d2024" stroke-width="1.6" />
                }
              }
              @default {
                <!-- filete da esquerda -->
                @if (variante() === 'furo-entupido') {
                  <path d="M156 210 C164 208 168 206 170 196 L170 210 Z" [attr.fill]="'url(#' + id('sd') + ')'" stroke="#565d66" stroke-width=".8" />
                } @else if (variante() === 'colocacao-torta') {
                  <path d="M132 210 C164 207 190 200 198 170 L198 210 Z" [attr.fill]="'url(#' + id('sd') + ')'" stroke="#565d66" stroke-width=".8" />
                  @if (passo() === 4) { <rect x="215" y="198" width="9" height="12" class="rf-fora" /> }
                } @else {
                  <path d="M112 210 C140 206 164 200 170 170 L170 210 Z" [attr.fill]="'url(#' + id('sd') + ')'" stroke="#565d66" stroke-width=".8" />
                }
                <!-- filete da direita -->
                @if (variante() === 'colocacao-torta') {
                  <path d="M390 210 C376 208 362 200 358 172 L358 210 Z" [attr.fill]="'url(#' + id('sd') + ')'" stroke="#565d66" stroke-width=".8" />
                } @else {
                  <path d="M388 210 C360 206 336 200 330 170 L330 210 Z" [attr.fill]="'url(#' + id('sd') + ')'" stroke="#565d66" stroke-width=".8" />
                }
                @if (variante() === 'pasta-demais') {
                  <path d="M380 210 C392 190 430 188 446 204 L446 210 Z" [attr.fill]="'url(#' + id('sd') + ')'" stroke="#565d66" stroke-width=".8" class="rf-quente" />
                } @else {
                  <path d="M434 210 C438 202 482 202 486 210 Z" [attr.fill]="'url(#' + id('sd') + ')'" stroke="#565d66" stroke-width=".8" />
                }
                @if (passo() === 4 && (variante() === 'normal' || variante() === 'pasta-demais')) {
                  <path d="M126 205 C146 200 160 194 166 178" class="rf-brilho" />
                }
                @if (passo() === 4 && variante() !== 'colocacao-torta') {
                  <path d="M374 205 C354 200 340 194 334 178" class="rf-brilho" />
                }
              }
            }
          }

          <!-- Perfil de temperatura do forno -->
          @if (passo() >= 3) {
            <g transform="translate(100 12)">
              <rect width="170" height="96" rx="8" class="rf-graf" />
              <line x1="12" [attr.y1]="yTemp(217)" x2="160" [attr.y2]="yTemp(217)" class="rf-fusao" />
              <text x="14" [attr.y]="yTemp(217) + 12" class="rf-cota rf-cota-s rf-cota-r">fusão 217 °C</text>
              <path [attr.d]="perfil()" class="rf-perfil" />
              <text x="12" y="14" class="rf-cota rf-cota-s">pico {{ pico() }} °C</text>
            </g>
          }

          <!-- Chamada do resultado -->
          @if (passo() === 4) {
            <g class="rf-nota">
              <path [attr.d]="nota().linha" class="rf-nota-l" />
              <circle [attr.cx]="nota().x" [attr.cy]="nota().y" r="3.5" class="rf-nota-p" />
              <text [attr.x]="nota().tx" y="138" [attr.text-anchor]="nota().ancora" class="rf-lbl">{{ defeito() }}</text>
            </g>
          }
        </svg>
      </div>
      <td-vz-passos [total]="5" [atual]="passo()" (atualChange)="passo.set($event)" [legenda]="narracao()" />
    </figure>
  `,
  styles: `
    :host { display: block; }
    .rf-var { margin-left: auto; }
    svg text { font-family: var(--f-ui); }
    .rf-fundo { fill: var(--surface); }
    .rf-cota { font: 500 11px var(--f-mono); fill: var(--ink-2); paint-order: stroke; stroke: var(--surface); stroke-width: 3px; }
    .rf-cota-s { font-size: 9.5px; }
    .rf-cota-r { fill: var(--risk-ink); }
    .rf-estencil { fill: #9aa3ad; stroke: #5b6470; stroke-width: 1; }
    .rf-rodo { animation: rf-rodo 2.4s var(--ease) both; }
    @keyframes rf-rodo { from { transform: translateX(-440px); } to { transform: none; } }
    .rf-pasta { animation: vz-surge var(--dur-slow) var(--ease); }
    .rf-comp { animation: rf-desce 900ms var(--ease) both; }
    [data-passo="2"] .rf-comp { animation: rf-desce 900ms var(--ease) both; }
    @keyframes rf-desce { from { transform: translateY(-80px); } to { transform: none; } }
    .rf-bico { animation: rf-desce 900ms var(--ease) both; }
    .rf-onda { fill: none; stroke: #f2600c; stroke-width: 2; opacity: .55; stroke-linecap: round; }
    .rf-forno { animation: vz-surge var(--dur-slow) var(--ease); }
    .rf-graf { fill: var(--surface); stroke: var(--line-strong); }
    .rf-fusao { stroke: var(--risk); stroke-width: 1.2; stroke-dasharray: 4 3; }
    .rf-perfil { fill: none; stroke: #f2600c; stroke-width: 2.4; stroke-linejoin: round; }
    .rf-brilho { fill: none; stroke: #fff; stroke-width: 2.4; stroke-linecap: round; opacity: .9; }
    .rf-quente { stroke: var(--accent) !important; stroke-width: 2.2 !important; }
    .rf-nota { animation: vz-surge var(--dur-slow) var(--ease); }
    .rf-nota-l { fill: none; stroke: var(--accent); stroke-width: 1.3; }
    .rf-nota-p { fill: var(--accent); }
    .rf-fora { fill: var(--risk); opacity: .55; }
    .rf-lbl { font-size: 15px; font-weight: 700; fill: var(--accent-ink); paint-order: stroke; stroke: var(--surface); stroke-width: 3px; }
    @media (prefers-reduced-motion: reduce) { .rf-rodo, .rf-comp, .rf-bico { animation: none; } }
  `,
})
export default class Refusao {
  readonly dados = input.required<DadosRefusao>();

  private readonly prefixo = novoPrefixo('rf');

  /** Tela estreita (celular): a cena recorta as margens e fica do tamanho da área útil. */
  protected readonly estreito = signal(false);

  constructor() {
    if (typeof matchMedia === 'undefined') return;
    const mq = matchMedia('(max-width: 560px)');
    const atualizar = () => this.estreito.set(mq.matches);
    atualizar();
    mq.addEventListener('change', atualizar);
    inject(DestroyRef).onDestroy(() => mq.removeEventListener('change', atualizar));
  }
  protected readonly ondas = [0, 1, 2, 3, 4, 5, 6];

  protected readonly variantes = computed<Variante[]>(() => {
    const v = lista(this.dados().variantes).filter((x): x is Variante => (VARIANTES as readonly string[]).includes(x as string));
    return v.length ? v : [...VARIANTES];
  });
  protected readonly variante = linkedSignal<Variante>(() => {
    const v = this.dados().variante;
    return typeof v === 'string' && this.variantes().includes(v as Variante) ? (v as Variante) : this.variantes()[0];
  });
  protected readonly passo = signal(0);

  protected id(n: string): string {
    return this.prefixo + n;
  }

  protected titulo(v: Variante): string {
    return TITULOS[v];
  }

  protected trocar(v: Variante): void {
    this.variante.set(v);
    this.passo.set(0);
  }

  protected readonly pastaA = computed(() => (this.variante() === 'furo-entupido' ? 4 : 12));
  protected readonly pastaB = computed(() => (this.variante() === 'pasta-demais' ? 18 : 12));
  protected readonly desvio = computed(() => (this.variante() === 'colocacao-torta' ? 28 : 0));
  protected readonly pico = computed(() => (this.variante() === 'calor-baixo' ? 205 : 245));
  protected readonly defeito = computed(() => DEFEITO[this.variante()]);
  protected readonly narracao = computed(() => NARRACAO[this.variante()][this.passo()] ?? '');

  /** Estêncil: chapa com furos sobre os pads (o furo do pad da esquerda entupido na variante). */
  protected readonly estencil = computed(() => {
    const furos = [[116, 209], [291, this.variante() === 'pasta-demais' ? 419 : 384], [436, 484]];
    let d = '';
    let x = 40;
    for (const [a, b] of furos) {
      d += `M${x} 197 H${a} V210 H${x} Z `;
      x = b;
    }
    return d + `M${x} 197 H560 V210 H${x} Z`;
  });

  /** Temperatura (°C) → y no gráfico do perfil (0–260 °C em 80 px). */
  protected yTemp(t: number): number {
    return 90 - (t / 260) * 74;
  }

  /** Perfil de refusão: preaquecimento, patamar, pico e resfriamento. */
  protected readonly perfil = computed(() => {
    const p = this.pico();
    const pts: [number, number][] = [[12, 25], [40, 150], [80, 180], [104, p - 20], [116, p], [128, p - 20], [160, 90]];
    return 'M' + pts.map(([x, t]) => `${x} ${this.yTemp(t).toFixed(1)}`).join(' L');
  });

  protected readonly nota = computed(() => {
    switch (this.variante()) {
      case 'pasta-demais': return { x: 414, y: 196, tx: 500, ancora: 'end', linha: 'M414 196 L414 144 H500' };
      case 'furo-entupido': return { x: 162, y: 208, tx: 100, ancora: 'start', linha: 'M162 208 L162 144 H100' };
      case 'colocacao-torta': return { x: 219, y: 204, tx: 100, ancora: 'start', linha: 'M219 204 L219 144 H100' };
      case 'calor-baixo': return { x: 146, y: 192, tx: 100, ancora: 'start', linha: 'M146 192 L146 144 H100' };
      default: return { x: 150, y: 198, tx: 100, ancora: 'start', linha: 'M150 198 L150 144 H100' };
    }
  });

  protected readonly descricao = computed(() =>
    `Corte de uma placa com um componente de dois terminais sobre os seus pads e um pad vizinho. ${TITULOS[this.variante()]}. Passo ${this.passo() + 1} de 5: ${this.narracao()}`);
}
