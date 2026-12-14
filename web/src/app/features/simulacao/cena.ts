import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Componentes de fundo da placa, para a inspeção ter o que comparar (posições do protótipo). */
const RESISTORES: readonly { id: string; x: number; y: number; v?: boolean }[] = [
  { id: 'R3', x: 250, y: 206 }, { id: 'R4', x: 250, y: 240 }, { id: 'R7', x: 150, y: 288 }, { id: 'R9', x: 604, y: 232 },
  { id: 'R15', x: 640, y: 330, v: true }, { id: 'R2', x: 226, y: 318 }, { id: 'R5', x: 660, y: 390 },
];
const CAPACITORES: readonly { id: string; x: number; y: number; v?: boolean }[] = [
  { id: 'C1', x: 661, y: 231, v: true }, { id: 'C2', x: 140, y: 470 }, { id: 'C3', x: 230, y: 470 }, { id: 'C4', x: 300, y: 474 },
  { id: 'C5', x: 560, y: 300, v: true }, { id: 'C6', x: 270, y: 140 }, { id: 'C8', x: 382, y: 469 }, { id: 'C9', x: 470, y: 194 },
];
const VIAS: readonly [number, number][] = [
  [120, 400], [180, 420], [320, 200], [520, 250], [690, 280], [700, 180], [420, 420], [600, 420], [120, 340], [460, 120], [350, 120], [740, 470],
];
/** Pinos do J4: 3 e 4 (546 e 566) estão unidos pela ponte de solda (556, 142). */
const PINOS_J4 = [506, 526, 546, 566, 586, 606];
const PINOS_U1 = Array.from({ length: 8 }, (_, i) => 250 + i * 12);

/** Cor de cada padrão de teste do monitor. */
const PADROES: Readonly<Record<string, string>> = {
  branco: '#ffffff', preto: '#000000', vermelho: '#ff0000', verde: '#00ff00', azul: '#0000ff', cinza: '#808080', grade: '#000000',
};

/**
 * Desenhos embutidos do motor de inspeção ("placa" e "monitor") ou a imagem do palco. Os defeitos são parte do
 * desenho, nas mesmas posições que o conteúdo descreve (o gabarito com as posições fica só no servidor; aqui é
 * só a imagem que a pessoa inspeciona). Usado duas vezes: no palco e dentro da lupa (com outro viewBox).
 */
@Component({
  selector: 'td-cena',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ins-cena' },
  template: `
    <svg [attr.viewBox]="caixa()" preserveAspectRatio="xMidYMid meet" class="ins-svg" aria-hidden="true" focusable="false">
      @switch (cenario()) {
        @case ('placa') {
          <defs>
            <radialGradient [attr.id]="prefixo() + 'brilho'" cx="40%" cy="35%" r="70%">
              <stop offset="0" stop-color="#fff" stop-opacity=".9" /><stop offset=".45" stop-color="#d9dde2" /><stop offset="1" stop-color="#8f969e" />
            </radialGradient>
            <filter [attr.id]="prefixo() + 'suave'"><feGaussianBlur stdDeviation="3" /></filter>
          </defs>
          <rect width="800" height="560" fill="#1d2731" />
          <rect x="34" y="38" width="740" height="500" rx="16" fill="#000" opacity=".35" />
          <rect x="30" y="30" width="740" height="500" rx="16" fill="#1c5e36" />
          <rect x="30.5" y="30.5" width="739" height="499" rx="15.5" fill="none" stroke="#0d3a20" stroke-width="1.5" />
          <!-- Trilhas -->
          <g fill="none" stroke="#2a7a49" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".9">
            <path d="M96 220 H180 V168 H230" /><path d="M96 250 H200 V318 H226" /><path d="M308 318 H330" />
            <path d="M440 280 H520 V250 H604" /><path d="M546 160 V200 H470" /><path d="M566 160 V230 H604" />
            <path d="M440 330 H560 V300" /><path d="M471 391 V430 H600 V420" /><path d="M140 470 H230" />
            <path d="M300 474 H382" /><path d="M640 350 V390 H660" /><path d="M712 330 H690 V280" /><path d="M350 120 H460" />
          </g>
          @for (v of vias; track $index) {
            <circle [attr.cx]="v[0]" [attr.cy]="v[1]" r="5" fill="#c9a24a" /><circle [attr.cx]="v[0]" [attr.cy]="v[1]" r="2" fill="#0f2f1c" />
          }
          <!-- Pontos de teste -->
          @for (tp of pontosTeste; track tp.id) {
            <circle [attr.cx]="tp.x" [attr.cy]="tp.y" r="8" fill="#d8b45c" /><circle [attr.cx]="tp.x" [attr.cy]="tp.y" r="3.5" fill="#8a6a26" />
            <text [attr.x]="tp.x + 12" [attr.y]="tp.y + 4" class="ins-silk">{{ tp.id }}</text>
          }
          <!-- U1 (centro) -->
          <rect x="330" y="236" width="110" height="110" rx="4" fill="#15181c" />
          @for (p of pinosU1; track p) {
            <rect x="318" [attr.y]="p" width="12" height="5" fill="#c4c8cc" /><rect x="440" [attr.y]="p" width="12" height="5" fill="#c4c8cc" />
          }
          <circle cx="344" cy="250" r="4" fill="#2a2f35" />
          <text x="385" y="296" class="ins-silk ins-silk-chip" text-anchor="middle">DTN-07</text>
          <text x="385" y="360" class="ins-silk" text-anchor="middle">U1</text>
          <!-- U2 + resíduo de fluxo no-clean (aceitável) -->
          <rect x="112" y="96" width="64" height="46" rx="3" fill="#15181c" />
          @for (i of quatro; track i) {
            <rect [attr.x]="118 + i * 14" y="88" width="6" height="8" fill="#c4c8cc" /><rect [attr.x]="118 + i * 14" y="142" width="6" height="8" fill="#c4c8cc" />
          }
          <text x="144" y="82" class="ins-silk" text-anchor="middle">U2</text>
          <ellipse cx="178" cy="168" rx="20" ry="13" fill="#e9c46a" opacity=".28" [attr.filter]="'url(#' + prefixo() + 'suave)'" />
          <ellipse cx="174" cy="166" rx="9" ry="5" fill="#fff3c4" opacity=".22" />
          <!-- J4 com ponte entre os pinos 3 e 4 -->
          <rect x="492" y="104" width="128" height="26" rx="3" fill="#2b2f36" />
          <text x="580" y="98" class="ins-silk" text-anchor="middle">J4</text>
          @for (x of pinosJ4; track x) {
            <rect [attr.x]="x - 6" y="134" width="12" height="18" rx="2" fill="#c9a24a" />
            <ellipse [attr.cx]="x" cy="143" rx="6.5" ry="7" [attr.fill]="'url(#' + prefixo() + 'brilho)'" />
          }
          @if (!semDefeitos()) {
            <path d="M546 137 C552 133 560 133 566 137 L566 149 C560 153 552 153 546 149 Z" [attr.fill]="'url(#' + prefixo() + 'brilho)'" />
          }
          <!-- Resistores e capacitores -->
          @for (r of resistores; track r.id) {
            <g [attr.transform]="'translate(' + r.x + ' ' + r.y + ')' + (r.v ? ' rotate(90)' : '')">
              <rect x="-22" y="-7" width="10" height="14" rx="1.5" fill="#c9a24a" /><rect x="12" y="-7" width="10" height="14" rx="1.5" fill="#c9a24a" />
              <rect x="-14" y="-6" width="28" height="12" rx="2" fill="#20242a" />
              <ellipse cx="-17" cy="0" rx="5" ry="6" [attr.fill]="'url(#' + prefixo() + 'brilho)'" /><ellipse cx="17" cy="0" rx="5" ry="6" [attr.fill]="'url(#' + prefixo() + 'brilho)'" />
            </g>
            @if (r.id !== 'R7') { <text [attr.x]="r.x" [attr.y]="r.y - 12" class="ins-silk" text-anchor="middle">{{ r.id }}</text> }
          }
          @for (c of capacitores; track c.id) {
            <g [attr.transform]="'translate(' + c.x + ' ' + c.y + ')' + (c.v ? ' rotate(90)' : '')">
              <rect x="-18" y="-8" width="9" height="16" rx="1.5" fill="#c9a24a" /><rect x="9" y="-8" width="9" height="16" rx="1.5" fill="#c9a24a" />
              <rect x="-11" y="-7" width="22" height="14" rx="2" fill="#b08a5a" />
              <ellipse cx="-13.5" cy="0" rx="4.5" ry="6" [attr.fill]="'url(#' + prefixo() + 'brilho)'" /><ellipse cx="13.5" cy="0" rx="4.5" ry="6" [attr.fill]="'url(#' + prefixo() + 'brilho)'" />
            </g>
            <text [attr.x]="c.x" [attr.y]="c.y - 13" class="ins-silk" text-anchor="middle">{{ c.id }}</text>
          }
          <!-- Serigrafia do R7 com impressão dupla (aceitável) -->
          <text x="150" y="268" class="ins-silk" text-anchor="middle" opacity=".55">R7</text>
          <text x="151.6" y="266.4" class="ins-silk" text-anchor="middle">R7</text>
          <!-- R12 com solda fria no terminal esquerdo (272, 318) -->
          <g transform="translate(290 318)">
            <rect x="-22" y="-7" width="10" height="14" rx="1.5" fill="#c9a24a" /><rect x="12" y="-7" width="10" height="14" rx="1.5" fill="#c9a24a" />
            <rect x="-14" y="-6" width="28" height="12" rx="2" fill="#20242a" />
            <ellipse cx="17" cy="0" rx="5" ry="6" [attr.fill]="'url(#' + prefixo() + 'brilho)'" />
            @if (semDefeitos()) {
              <ellipse cx="-17" cy="0" rx="5" ry="6" [attr.fill]="'url(#' + prefixo() + 'brilho)'" />
            } @else {
              <ellipse cx="-18" cy="0" rx="6" ry="6.5" fill="#8c9088" />
              @for (g of granulos; track $index) {
                <circle [attr.cx]="g[0]" [attr.cy]="g[1]" r="1.1" fill="#5d615b" />
              }
            }
          </g>
          <text x="290" y="306" class="ins-silk" text-anchor="middle">R12</text>
          <!-- C7 girado, com terminal fora do pad (471, 391) -->
          <rect x="449" y="383" width="9" height="16" rx="1.5" fill="#c9a24a" /><rect x="484" y="383" width="9" height="16" rx="1.5" fill="#c9a24a" />
          <g [attr.transform]="semDefeitos() ? 'translate(471 391)' : 'translate(471 391) rotate(-22)'">
            <rect x="-11" y="-7" width="22" height="14" rx="2" fill="#b08a5a" />
            <ellipse cx="-14" cy="0" rx="4.5" ry="6" [attr.fill]="'url(#' + prefixo() + 'brilho)'" /><ellipse cx="14" cy="0" rx="4.5" ry="6" [attr.fill]="'url(#' + prefixo() + 'brilho)'" />
          </g>
          <text x="471" y="372" class="ins-silk" text-anchor="middle">C7</text>
          <!-- Cristal, transistor, diodo -->
          <rect x="192" y="380" width="40" height="22" rx="11" fill="#c4c8cc" /><text x="212" y="374" class="ins-silk" text-anchor="middle">Y1</text>
          <rect x="547" y="465" width="24" height="18" rx="2" fill="#15181c" /><text x="559" y="459" class="ins-silk" text-anchor="middle">Q1</text>
          <rect x="712" y="397" width="28" height="14" rx="2" fill="#15181c" /><rect x="732" y="397" width="4" height="14" fill="#c4c8cc" />
          <text x="726" y="390" class="ins-silk" text-anchor="middle">D1</text>
          <text x="98" y="356" class="ins-silk ins-silk-g">DTN-DEMO</text>
          <text x="98" y="368" class="ins-silk">CTRL-07 REV C</text>
          <text x="728" y="520" class="ins-silk" text-anchor="end">LOTE 2291 · 4/6</text>
          <!-- Etiqueta levemente torta (aceitável) -->
          <g transform="translate(648 470) rotate(4)">
            <rect x="-30" y="-15" width="60" height="30" rx="2" fill="#f4f1e8" />
            <text x="0" y="-2" class="ins-etq" text-anchor="middle">QC 2291</text>
            @for (b of barras; track b) { <rect [attr.x]="b" y="3" width="1.6" height="8" fill="#222" /> }
          </g>
        }
        @case ('monitor') {
          <defs>
            <linearGradient [attr.id]="prefixo() + 'grad'" x1="90" x2="910" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="#000" /><stop offset="1" stop-color="#fff" />
            </linearGradient>
            <radialGradient [attr.id]="prefixo() + 'vaz'" cx="0" cy="1" r="1">
              <stop offset="0" stop-color="#9fc8ff" stop-opacity=".75" /><stop offset=".55" stop-color="#6aa0ff" stop-opacity=".22" /><stop offset="1" stop-color="#6aa0ff" stop-opacity="0" />
            </radialGradient>
            <linearGradient [attr.id]="prefixo() + 'refl'" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stop-color="#fff" stop-opacity=".55" /><stop offset="1" stop-color="#fff" stop-opacity="0" />
            </linearGradient>
            <filter [attr.id]="prefixo() + 'mura'" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14" /></filter>
          </defs>
          <rect width="1000" height="680" fill="#1b1e23" />
          <path d="M468 524 H532 L552 612 H448 Z" fill="#2a2e35" />
          <ellipse cx="500" cy="626" rx="150" ry="18" fill="#2a2e35" />
          <rect x="70" y="24" width="860" height="500" rx="14" fill="#0c0d0f" />
          <rect x="70.5" y="24.5" width="859" height="499" rx="13.5" fill="none" stroke="#2c3036" />
          @if (variante() === 'gradiente') {
            <rect x="90" y="44" width="820" height="460" [attr.fill]="'url(#' + prefixo() + 'grad)'" />
            <!-- Banding: degraus na faixa 596–704 -->
            @for (b of banding; track b.x) { <rect [attr.x]="b.x" y="44" width="18" height="460" [attr.fill]="b.cor" /> }
          } @else {
            <rect x="90" y="44" width="820" height="460" [attr.fill]="corPadrao()" />
            @if (variante() === 'grade') {
              <g stroke="#d8d8d8" stroke-width="1" opacity=".75">
                @for (x of gradeX; track x) { <line [attr.x1]="x" y1="44" [attr.x2]="x" y2="504" /> }
                @for (y of gradeY; track y) { <line x1="90" [attr.y1]="y" x2="910" [attr.y2]="y" /> }
              </g>
            }
          }
          <!-- Mura (centro-direita): evidente no cinza 50% -->
          <path d="M520 300 C540 278 590 284 606 304 C626 326 612 362 584 368 C556 376 520 364 512 340 C506 324 508 310 520 300 Z"
            fill="#000" [attr.opacity]="mura()" [attr.filter]="'url(#' + prefixo() + 'mura)'" />
          <!-- Vazamento de luz (canto inferior esquerdo): só em fundo escuro -->
          <rect x="90" y="380" width="230" height="124" [attr.fill]="'url(#' + prefixo() + 'vaz)'" [attr.opacity]="vazamento()" />
          <!-- Pixel morto (sempre apagado) e pixel preso (subpixel verde sempre aceso) -->
          <rect x="322.5" y="188.5" width="3" height="3" fill="#000" />
          @if (variante() !== 'branco' && variante() !== 'verde') { <rect x="705" y="139" width="2.4" height="2.4" fill="#2bff2b" /> }
          <!-- Poeira (igual em todos os padrões) -->
          <path d="M236 377 c2 -1.5 4 -.5 5 1.5 c1 2 3 2.6 4.6 1.6" [attr.stroke]="corPoeira()" stroke-width="1.1" fill="none" stroke-linecap="round" opacity=".85" />
          <circle cx="234.5" cy="383" r="1.1" [attr.fill]="corPoeira()" opacity=".8" />
          <!-- Reflexo da luminária da cabine -->
          <path d="M770 44 H860 L910 114 V170 Z" [attr.fill]="'url(#' + prefixo() + 'refl)'" opacity=".35" />
          <circle cx="500" cy="514" r="2.5" fill="#3ddc84" />
        }
        @default {
          @if (urlImagem(); as u) {
            <image [attr.href]="u" x="0" y="0" [attr.width]="largura()" [attr.height]="altura()" preserveAspectRatio="xMidYMid meet" />
          }
        }
      }
    </svg>
  `,
})
export class Cena {
  readonly cenario = input<string | null | undefined>(null);
  readonly largura = input.required<number>();
  readonly altura = input.required<number>();
  /** Padrão do monitor ou variante da imagem. */
  readonly variante = input<string | null>(null);
  /** Recorte (lupa); sem ele, o palco inteiro. */
  readonly recorte = input<readonly number[] | null>(null);
  /** Prefixo dos ids de gradientes e filtros (o desenho aparece duas vezes na página). */
  readonly prefixo = input('cena-');
  readonly urlImagem = input<string | null>(null);
  /** Placa: a mesma CTRL-07 sem os três defeitos (ponte, solda fria, C7 girado), como placa de referência. */
  readonly semDefeitos = input(false);

  protected readonly pontosTeste = [{ id: 'TP1', x: 96, y: 220 }, { id: 'TP2', x: 96, y: 250 }, { id: 'TP3', x: 712, y: 330 }];
  protected readonly granulos = [[-20, -2], [-16, 2], [-19, 3], [-15, -3], [-21, 1]];
  protected readonly barras = [-22, -18, -15, -10, -7, -2, 2, 5, 9, 14, 17, 21];
  protected readonly quatro = [0, 1, 2, 3];
  protected readonly vias = VIAS;
  protected readonly pinosJ4 = PINOS_J4;
  protected readonly pinosU1 = PINOS_U1;
  protected readonly resistores = RESISTORES;
  protected readonly capacitores = CAPACITORES;
  protected readonly gradeX = Array.from({ length: 21 }, (_, i) => 90 + i * 41);
  protected readonly gradeY = Array.from({ length: 12 }, (_, i) => 44 + i * 41.8);
  /** Faixas com o tom "travado" no começo de cada degrau. */
  protected readonly banding = Array.from({ length: 6 }, (_, i) => {
    const x = 596 + i * 18;
    const v = Math.round((255 * (596 + Math.floor(i / 2) * 36 - 90)) / 820);
    return { x, cor: `rgb(${v},${v},${v})` };
  });

  protected readonly caixa = computed(() => {
    const r = this.recorte();
    return r ? r.join(' ') : `0 0 ${this.largura()} ${this.altura()}`;
  });

  protected readonly corPadrao = computed(() => PADROES[this.variante() ?? 'branco'] ?? '#ffffff');

  protected readonly escuro = computed(() => ['preto', 'grade', 'azul'].includes(this.variante() ?? 'branco'));

  protected readonly mura = computed(() => {
    switch (this.variante() ?? 'branco') {
      case 'cinza': return 0.16;
      case 'branco': case 'gradiente': return 0.02;
      default: return 0;
    }
  });

  protected readonly vazamento = computed(() => (this.variante() === 'preto' || this.variante() === 'grade' ? 1 : this.variante() === 'azul' ? 0.3 : 0));

  protected readonly corPoeira = computed(() => (this.escuro() ? '#9a9a9a' : '#3a3a3a'));
}
