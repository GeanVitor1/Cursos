import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { Passos } from '../comum/passos';
import { lista, novoPrefixo, objeto, texto, umDe } from './comum';

/**
 * Cena "bancada": o posto de inspeção visual da linha SMT (bancada 3). Luminária com difusor, lupa articulada,
 * suporte que inclina a placa, tapete e pulseira ESD ligados ao aterramento, ficha de critério, caixa de aprovadas e
 * gaiola vermelha. Três modos:
 * - explorar: pontos numerados; tocar destaca o equipamento e explica para que serve;
 * - procedimento: a ordem da inspeção em passos animados, do aterramento à decisão;
 * - luz: a pessoa troca a fonte (luz difusa × lanterna direta) e a posição da placa (deitada × inclinada) e vê, pela
 *   lupa, as juntas do U1 (uma delas fria) aparecerem ou sumirem.
 *
 * Formato de `visual:` (YAML da tela):
 *
 * ```yaml
 * visual:
 *   componente: bancada
 *   modo: explorar          # explorar | procedimento | luz (padrão: explorar)
 *   pontos: [luminaria, lupa, suporte, tapete, pulseira, aterramento, ficha, aprovadas, gaiola]
 *                           # explorar: quais pontos mostrar e em que ordem (padrão: todos). Cada item pode ser
 *                           #   { id: ficha, texto: "explicação própria" }
 *   passos: ["...", ...]    # procedimento: narração própria de cada um dos 6 passos (opcional)
 *   fonte: difusa           # luz: fonte inicial (difusa | lanterna)
 *   placa: deitada          # luz: posição inicial da placa (deitada | inclinada)
 * ```
 */
export interface DadosBancada {
  readonly modo?: 'explorar' | 'procedimento' | 'luz';
  readonly pontos?: readonly (IdPonto | { id: IdPonto; texto?: string })[];
  readonly passos?: readonly string[];
  readonly fonte?: 'difusa' | 'lanterna';
  readonly placa?: 'deitada' | 'inclinada';
}

export const IDS_PONTO = ['luminaria', 'lupa', 'suporte', 'tapete', 'pulseira', 'aterramento', 'ficha', 'aprovadas', 'gaiola'] as const;
export type IdPonto = (typeof IDS_PONTO)[number];

interface Ponto {
  readonly id: IdPonto;
  readonly titulo: string;
  readonly x: number;
  readonly y: number;
  readonly texto: string;
}

const PONTOS: Record<IdPonto, Omit<Ponto, 'id'>> = {
  luminaria: { titulo: 'Luminária com difusor', x: 500, y: 78,
    texto: 'Luz branca que chega de vários lados, sem sombra dura. O difusor espalha a luz: o brilho corre pela junta boa e a textura da fria aparece. Lanterna apontada direto estoura o brilho e esconde a textura.' },
  lupa: { titulo: 'Lupa articulada', x: 540, y: 150,
    texto: 'Varredura com 2× a 4×: cabe um grupo de componentes e dá para comparar vizinhos. Aumento maior só para confirmar um ponto suspeito.' },
  suporte: { titulo: 'Suporte inclinado', x: 548, y: 318,
    texto: 'Segura a placa inclinada entre 30° e 45°. De cima você vê a posição; inclinada e girando devagar, o filete e o brilho das juntas aparecem.' },
  tapete: { titulo: 'Tapete ESD', x: 268, y: 388,
    texto: 'Superfície dissipativa ligada ao aterramento: descarrega a eletricidade estática da placa e das ferramentas. A placa só é apoiada sobre ele.' },
  pulseira: { titulo: 'Pulseira ESD', x: 76, y: 318,
    texto: 'Liga o seu corpo ao tapete e ao terra. Coloque antes de tocar a placa: uma descarga que você nem sente pode danificar um componente sem deixar marca.' },
  aterramento: { titulo: 'Ponto de aterramento', x: 104, y: 468,
    texto: 'Tapete e pulseira só protegem ligados ao terra da bancada. Cabo solto é o mesmo que não ter proteção.' },
  ficha: { titulo: 'Ficha de critério', x: 704, y: 300,
    texto: 'O critério da CTRL-07 rev. C impresso na bancada: ponte nunca, solda fria reprova, desalinhamento até 25%. Duas pessoas, a mesma decisão.' },
  aprovadas: { titulo: 'Caixa de aprovadas', x: 214, y: 342,
    texto: 'Placa dentro do critério segue daqui para o teste elétrico.' },
  gaiola: { titulo: 'Gaiola vermelha', x: 772, y: 470,
    texto: 'Área de segregação: a placa reprovada vai para cá na hora, com etiqueta de não conforme. Nunca fica na ponta da bancada, no meio das aprovadas.' },
};

/** Passos da inspeção: o que se destaca em cada um e a narração padrão. */
const PASSOS: readonly { destaques: readonly IdPonto[]; texto: string }[] = [
  { destaques: ['pulseira', 'tapete', 'aterramento'], texto: 'Antes de tocar a placa: pulseira no pulso, ligada ao tapete, e o tapete ligado ao ponto de aterramento.' },
  { destaques: ['ficha'], texto: 'Confira lote e revisão na etiqueta da placa contra a ficha: o critério depende da revisão (CTRL-07 rev. C).' },
  { destaques: ['suporte'], texto: 'Visão geral, sem lupa: a placa inteira. Componente faltando, peça quebrada, placa empenada.' },
  { destaques: ['luminaria', 'lupa', 'suporte'], texto: 'Placa inclinada entre 30° e 45°, sob a luz difusa, lupa de 2× a 4×: varra em faixas, da esquerda para a direita.' },
  { destaques: ['lupa', 'ficha'], texto: 'Suspeita? Aumento maior só naquele ponto, comparando com a junta vizinha e com a ficha de critério.' },
  { destaques: ['aprovadas', 'gaiola'], texto: 'Decida e registre: dentro do critério, caixa de aprovadas; reprovada, etiqueta de não conforme e gaiola vermelha, na hora.' },
];

/** Juntas do U1 vistas pela lupa no modo luz (a terceira é fria). */
const JUNTAS_U1 = [0, 1, 2, 3];

@Component({
  selector: 'td-vz-bancada',
  imports: [Passos],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz bc">
      <div class="vz-cab">
        <span class="vz-cab-titulo">Bancada 3 · inspeção visual</span>
        @if (modo() === 'luz') {
          <span class="bc-cab-ctl">
            <span class="vz-seg" role="group" aria-label="Fonte de luz">
              <button type="button" [attr.aria-pressed]="fonte() === 'difusa'" (click)="fonte.set('difusa')">Luz difusa</button>
              <button type="button" [attr.aria-pressed]="fonte() === 'lanterna'" (click)="fonte.set('lanterna')">Lanterna direta</button>
            </span>
            <span class="vz-seg" role="group" aria-label="Posição da placa">
              <button type="button" [attr.aria-pressed]="placa() === 'deitada'" (click)="placa.set('deitada')">Placa deitada</button>
              <button type="button" [attr.aria-pressed]="placa() === 'inclinada'" (click)="placa.set('inclinada')">Inclinada 35°</button>
            </span>
          </span>
        }
      </div>

      <div class="vz-palco bc-palco">
        <div class="bc-cena" [class.recorte]="recorte()">
          <svg [attr.viewBox]="caixa()" role="img" [attr.aria-label]="descricao()">
            <defs>
              <linearGradient [attr.id]="id('cone')" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#fff6d8" stop-opacity=".75" /><stop offset="1" stop-color="#fff6d8" stop-opacity=".05" />
              </linearGradient>
              <radialGradient [attr.id]="id('foco')" cx=".5" cy=".5" r=".5">
                <stop offset="0" stop-color="#fff" stop-opacity="1" /><stop offset=".55" stop-color="#fffbe6" stop-opacity=".75" /><stop offset="1" stop-color="#fffbe6" stop-opacity="0" />
              </radialGradient>
              <linearGradient [attr.id]="id('dif')" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stop-color="#eef3f8" /><stop offset=".5" stop-color="#ffffff" /><stop offset="1" stop-color="#eef3f8" />
              </linearGradient>
              <pattern [attr.id]="id('grade')" width="8" height="8" patternUnits="userSpaceOnUse">
                <path d="M0 0 H8 M0 0 V8" stroke="#c0392b" stroke-width="1.4" />
              </pattern>
              <clipPath [attr.id]="id('lente')"><circle cx="476" cy="196" r="44" /></clipPath>
              <clipPath [attr.id]="id('olhar')"><circle cx="170" cy="150" r="112" /></clipPath>
            </defs>

            <!-- Chão e bancada -->
            <rect x="0" y="508" width="900" height="12" class="bc-chao" />
            <rect x="60" y="402" width="20" height="108" class="bc-perna" /><rect x="820" y="402" width="20" height="108" class="bc-perna" />
            <rect x="30" y="390" width="840" height="14" rx="3" class="bc-tampo" />

            <!-- Gaiola vermelha (segregação), embaixo da bancada -->
            <g [class.bc-quente]="ativo('gaiola')">
              <rect x="708" y="424" width="104" height="84" rx="3" [attr.fill]="'url(#' + id('grade') + ')'" stroke="#c0392b" stroke-width="3" />
              <rect x="712" y="408" width="96" height="18" rx="3" fill="#c0392b" />
              <text x="760" y="422" text-anchor="middle" class="bc-etq-t">NÃO CONFORME</text>
            </g>

            <!-- Tapete ESD e aterramento -->
            <g [class.bc-quente]="ativo('tapete')">
              <rect x="70" y="380" width="760" height="10" rx="2" fill="#3d6c8e" />
              <circle cx="92" cy="385" r="4" fill="#d5dbe1" stroke="#5b6b78" />
              <circle cx="116" cy="385" r="4" fill="#d5dbe1" stroke="#5b6b78" />
            </g>
            <g [class.bc-quente]="ativo('aterramento')">
              <path d="M92 389 C92 420 74 430 74 452" class="bc-cabo" />
              <rect x="66" y="452" width="16" height="10" rx="2" fill="#2f9e44" />
              <path d="M66 468 H82 M69 473 H79 M72 478 H76" stroke="#2f9e44" stroke-width="2" />
            </g>

            <!-- Antebraço com a pulseira ESD e o cabo espiral até o tapete -->
            <g [class.bc-quente]="ativo('pulseira')">
              <path d="M-10 262 C40 284 96 318 140 352 L150 368 C132 376 108 372 96 362 C60 334 20 312 -10 302 Z" class="bc-braco" />
              <rect x="58" y="314" width="14" height="40" rx="5" transform="rotate(-52 65 334)" fill="#1f2328" />
              <rect x="61" y="328" width="8" height="12" rx="2" transform="rotate(-52 65 334)" fill="#b8c0c8" />
              <path d="M70 340 c6 6 -6 8 0 14 s-6 8 0 14 s-6 8 0 14 c6 4 22 0 46 3" class="bc-cabo" />
            </g>

            <!-- Caixa de aprovadas -->
            <g [class.bc-quente]="ativo('aprovadas')">
              <path d="M160 344 H270 L262 380 H168 Z" fill="none" stroke="#2f9e44" stroke-width="3" />
              <text x="215" y="368" text-anchor="middle" class="bc-ok-t">APROVADAS</text>
            </g>

            <!-- Suporte e placa (deitada ou inclinada) -->
            <g [class.bc-quente]="ativo('suporte')">
              @if (inclinada()) {
                <path d="M356 380 L380 262 M544 380 L520 262" stroke="#5b6470" stroke-width="5" stroke-linecap="round" />
                <rect x="340" y="372" width="220" height="8" rx="2" fill="#5b6470" />
                <path d="M366 372 L384 262 H516 L534 372 Z" fill="#1c5e36" stroke="#0d3a20" stroke-width="2" />
                <path d="M584 372 A40 40 0 0 0 576 344" class="bc-cota-l" />
                <text x="592" y="352" class="bc-cota">35°</text>
              } @else {
                <rect x="340" y="372" width="220" height="8" rx="2" fill="#5b6470" />
                <path d="M344 372 L360 352 H540 L556 372 Z" fill="#1c5e36" stroke="#0d3a20" stroke-width="2" />
              }
            </g>
            @if (inclinada()) {
              <!-- Componentes na placa inclinada -->
              <rect x="430" y="300" width="40" height="34" rx="2" fill="#15181c" />
              @for (k of pinosU1; track k) {
                <rect [attr.x]="424" [attr.y]="302 + k * 6" width="6" height="2.6" fill="#c4c8cc" />
                <rect [attr.x]="470" [attr.y]="302 + k * 6" width="6" height="2.6" fill="#c4c8cc" />
              }
              <rect x="474" y="272" width="36" height="10" rx="1.5" fill="#2b2f36" />
              @for (k of pinosJ4; track k) { <rect [attr.x]="476 + k * 6" y="283" width="3.5" height="5" fill="#c9a24a" /> }
              <rect x="398" y="286" width="12" height="5" fill="#20242a" /><rect x="400" y="344" width="12" height="5" fill="#b08a5a" />
              <rect x="490" y="340" width="12" height="5" fill="#20242a" />
              <rect x="494" y="352" width="22" height="12" fill="#f4f1e8" />
            }

            <!-- Ficha de critério no cavalete -->
            <g [class.bc-quente]="ativo('ficha')">
              <path d="M676 380 L690 296 M736 380 L722 296" stroke="#5b6470" stroke-width="3" />
              <rect x="664" y="262" width="80" height="104" rx="3" class="bc-ficha" />
              <rect x="690" y="256" width="28" height="10" rx="2" fill="#5b6470" />
              <text x="704" y="282" text-anchor="middle" class="bc-ficha-t">CRITÉRIO</text>
              <text x="704" y="293" text-anchor="middle" class="bc-ficha-s">CTRL-07 rev. C</text>
              @for (k of linhasFicha; track k) { <rect x="672" [attr.y]="302 + k * 11" [attr.width]="k % 2 ? 50 : 62" height="3" rx="1.5" class="bc-ficha-l" /> }
              <rect x="752" y="358" width="26" height="20" rx="2" fill="#c0392b" />
              <text x="765" y="371" text-anchor="middle" class="bc-etq-t">NC</text>
            </g>

            <!-- Luminária com difusor (braço no fundo) e o cone de luz suave -->
            @if (fonte() === 'difusa') {
              <path d="M392 94 H608 L590 372 H330 Z" [attr.fill]="'url(#' + id('cone') + ')'" class="bc-cone" opacity=".55" />
            }
            <g [class.bc-quente]="ativo('luminaria')">
              <path d="M786 390 V60 Q786 44 770 44 H620" stroke="#5b6470" stroke-width="6" fill="none" stroke-linecap="round" />
              <rect x="384" y="62" width="240" height="26" rx="8" fill="#3a404a" />
              <rect x="392" y="86" width="224" height="8" rx="3" [attr.fill]="'url(#' + id('dif') + ')'" [attr.opacity]="fonte() === 'difusa' ? 1 : .35" />
            </g>

            <!-- Lanterna direta: feixe estreito e ponto estourado -->
            @if (fonte() === 'lanterna') {
              <path d="M262 156 L430 300 L470 280 L282 136 Z" fill="#fff6d8" opacity=".35" />
              <ellipse cx="452" cy="300" rx="38" ry="22" [attr.fill]="'url(#' + id('foco') + ')'" />
              <g transform="rotate(38 262 146)">
                <rect x="200" y="134" width="62" height="24" rx="5" fill="#2a2e34" />
                <rect x="258" y="130" width="14" height="32" rx="3" fill="#4a5058" />
              </g>
            }

            <!-- Lupa articulada: braço preso na borda da bancada -->
            <g [class.bc-quente]="ativo('lupa')">
              <path d="M842 390 V236 L700 150 L560 182" stroke="#6b7480" stroke-width="5" fill="none" stroke-linejoin="round" stroke-linecap="round" />
              <circle cx="842" cy="236" r="6" fill="#6b7480" /><circle cx="700" cy="150" r="6" fill="#6b7480" />
              <rect x="834" y="384" width="18" height="16" rx="2" fill="#4a5058" />
              <circle cx="476" cy="196" r="48" fill="#dfe9f1" opacity=".25" />
              <g [attr.clip-path]="'url(#' + id('lente') + ')'">
                <rect x="428" y="148" width="96" height="96" fill="#1c5e36" />
                @for (k of pinosLente; track k) {
                  <rect [attr.x]="440 + k * 18" y="176" width="10" height="34" rx="1.5" fill="#c4c8cc" stroke="#7f8790" stroke-width=".8" />
                  <ellipse [attr.cx]="445 + k * 18" cy="212" rx="8" ry="6" fill="#b9bfc6" />
                  <path [attr.d]="'M' + (440 + k * 18) + ' 211 q5 -4 10 0'" stroke="#fff" stroke-width="1.6" fill="none" />
                }
              </g>
              <circle cx="476" cy="196" r="48" fill="none" stroke="#6b7480" stroke-width="6" />
              <text x="476" y="262" text-anchor="middle" class="bc-cota">4×</text>
            </g>

            <!-- Modo luz: o que se vê pela lupa -->
            @if (modo() === 'luz') {
              <g>
                <circle cx="170" cy="150" r="116" class="bc-olhar-f" />
                <g [attr.clip-path]="'url(#' + id('olhar') + ')'">
                  <rect x="54" y="34" width="232" height="232" fill="#1c5e36" />
                  @if (inclinada()) {
                    <rect x="70" y="52" width="200" height="56" rx="4" fill="#15181c" />
                    @for (k of juntas; track k) {
                      <!-- terminal gull-wing descendo até o pad -->
                      <rect [attr.x]="82 + k * 48" y="196" width="34" height="14" rx="2" fill="#c9a24a" />
                      <path [attr.d]="'M' + (92 + k * 48) + ' 108 V150 Q' + (92 + k * 48) + ' 168 ' + (100 + k * 48) + ' 176 V196 H' + (110 + k * 48) + ' V176 Q' + (102 + k * 48) + ' 166 ' + (102 + k * 48) + ' 150 V108 Z'" fill="#c4c8cc" stroke="#7f8790" />
                      @if (k === 2) {
                        <path [attr.d]="'M' + (86 + k * 48) + ' 204 C' + (86 + k * 48) + ' 186 ' + (94 + k * 48) + ' 178 ' + (105 + k * 48) + ' 180 C' + (116 + k * 48) + ' 182 ' + (120 + k * 48) + ' 192 ' + (118 + k * 48) + ' 204 Z'" fill="#8f938a" />
                        @if (fonte() === 'difusa') {
                          @for (g of graos; track $index) { <circle [attr.cx]="g[0] + k * 48" [attr.cy]="g[1]" r="1.2" [attr.fill]="g[2] ? '#c5c8bf' : '#55584f'" /> }
                        }
                      } @else {
                        <path [attr.d]="'M' + (82 + k * 48) + ' 204 C' + (92 + k * 48) + ' 202 ' + (98 + k * 48) + ' 194 ' + (100 + k * 48) + ' 178 L' + (110 + k * 48) + ' 178 C' + (112 + k * 48) + ' 194 ' + (118 + k * 48) + ' 202 ' + (128 + k * 48) + ' 204 Z'" fill="#b9bfc6" stroke="#7f8790" stroke-width=".6" />
                        @if (fonte() === 'difusa') {
                          <path [attr.d]="'M' + (89 + k * 48) + ' 201 C' + (96 + k * 48) + ' 197 ' + (99 + k * 48) + ' 191 ' + (100 + k * 48) + ' 182'" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" />
                        }
                      }
                    }
                    @if (fonte() === 'lanterna') {
                      <ellipse cx="170" cy="190" rx="92" ry="44" [attr.fill]="'url(#' + id('foco') + ')'" />
                      <rect x="54" y="214" width="232" height="52" fill="#000" opacity=".55" />
                    }
                  } @else {
                    <!-- De cima: todas as juntas parecem a mesma bolinha cinza -->
                    <rect x="70" y="60" width="200" height="80" rx="4" fill="#15181c" />
                    @for (k of juntas; track k) {
                      <rect [attr.x]="84 + k * 48" y="140" width="22" height="36" fill="#c4c8cc" />
                      <rect [attr.x]="80 + k * 48" y="170" width="30" height="40" rx="2" fill="#c9a24a" />
                      <ellipse [attr.cx]="95 + k * 48" cy="190" rx="14" ry="15" fill="#9aa0a6" />
                    }
                    @if (fonte() === 'lanterna') {
                      <ellipse cx="170" cy="185" rx="96" ry="50" [attr.fill]="'url(#' + id('foco') + ')'" />
                    }
                  }
                </g>
                <circle cx="170" cy="150" r="116" class="bc-olhar" />
                <text x="170" y="288" text-anchor="middle" class="bc-cota">U1 pela lupa · 4×</text>
                @if (inclinada() && fonte() === 'difusa') {
                  <path d="M202 206 L232 236 H268" class="bc-nota-l" />
                  <text x="270" y="240" class="bc-nota">sem brilho</text>
                }
              </g>
            }
          </svg>

          @if (modo() === 'explorar') {
            @for (p of pontos(); track p.id; let i = $index) {
              <button type="button" class="bc-pino" [class.on]="sel() === p.id" [style.left.%]="(p.x / 900) * 100" [style.top.%]="(p.y / 520) * 100"
                (click)="sel.set(p.id)" [attr.aria-pressed]="sel() === p.id" [attr.aria-label]="(i + 1) + '. ' + p.titulo">{{ i + 1 }}</button>
            }
          }
        </div>
      </div>

      @if (modo() === 'procedimento') {
        <td-vz-passos [total]="passos().length" [(atual)]="passo" [legenda]="(passo() + 1) + '. ' + passos()[passo()]" />
      } @else {
        <p class="vz-explica" [class.ok]="tom() === 'ok'" [class.risco]="tom() === 'risco'" aria-live="polite">
          @if (forte()) { <strong>{{ forte() }}</strong> }
          {{ explicacao() }}
        </p>
      }
    </figure>
  `,
  styles: `
    :host { display: block; }
    .bc-cab-ctl { display: inline-flex; flex-wrap: wrap; gap: 8px; margin-left: auto; }
    .bc-palco { overflow-x: auto; }
    .bc-cena { position: relative; }
    @media (max-width: 560px) { .bc-cena:not(.recorte) { min-width: 520px; } }
    .bc-cena svg { display: block; width: 100%; height: auto; }
    svg text { font-family: var(--f-ui); }
    .bc-chao { fill: var(--surface-3); }
    .bc-perna { fill: var(--surface-3); stroke: var(--line-strong); }
    .bc-tampo { fill: var(--surface-3); stroke: var(--line-strong); stroke-width: 1.5; }
    .bc-cabo { fill: none; stroke: #2f9e44; stroke-width: 2.4; stroke-linecap: round; }
    .bc-braco { fill: var(--surface); stroke: var(--ink-3); stroke-width: 1.6; }
    .bc-ficha { fill: var(--surface); stroke: var(--ink-3); stroke-width: 1.4; }
    .bc-ficha-t { font: 700 9px var(--f-mono); fill: var(--ink); letter-spacing: .08em; }
    .bc-ficha-s { font: 600 7.5px var(--f-mono); fill: var(--ink-3); }
    .bc-ficha-l { fill: var(--line-strong); }
    .bc-etq-t { font: 700 8px var(--f-mono); fill: #fff; letter-spacing: .04em; }
    .bc-ok-t { font: 700 10px var(--f-mono); fill: #2f9e44; letter-spacing: .06em; }
    .bc-cota { font: 600 12px var(--f-mono); fill: var(--ink-2); }
    .bc-cota-l { fill: none; stroke: var(--ink-3); stroke-width: 1.4; }
    .bc-cone { pointer-events: none; }
    .bc-olhar { fill: none; stroke: var(--ink-2); stroke-width: 5; }
    .bc-olhar-f { fill: var(--surface); }
    .bc-nota { font: 650 13px var(--f-ui); fill: #ffd166; paint-order: stroke; stroke: #0b1d12; stroke-width: 3px; }
    .bc-nota-l { fill: none; stroke: #ffd166; stroke-width: 1.6; }
    .bc-quente { filter: drop-shadow(0 0 5px rgba(var(--accent-rgb), .95)) drop-shadow(0 0 2px rgba(var(--accent-rgb), .95)); }
    .bc-pino { position: absolute; transform: translate(-50%, -50%); width: 30px; height: 30px; border-radius: 50%; border: 2px solid var(--surface);
      background: var(--accent); color: var(--on-accent); font: 700 13px var(--f-ui); cursor: pointer; box-shadow: var(--shadow-2); padding: 0; }
    .bc-pino.on { background: var(--ink); color: var(--surface); outline: 3px solid var(--accent); outline-offset: 2px; }
    .bc-pino:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
    @media (max-width: 640px) { .bc-pino { width: 24px; height: 24px; font-size: 11px; } }
  `,
})
export default class Bancada {
  readonly dados = input.required<DadosBancada>();

  private readonly prefixo = novoPrefixo('bc');
  protected readonly juntas = JUNTAS_U1;
  protected readonly pinosU1 = [0, 1, 2, 3, 4];
  protected readonly pinosJ4 = [0, 1, 2, 3, 4];
  protected readonly pinosLente = [0, 1, 2, 3, 4];
  protected readonly linhasFicha = [0, 1, 2, 3, 4];
  /** Grãos da junta fria (posições relativas à primeira junta). */
  protected readonly graos: readonly [number, number, boolean][] = [
    [92, 196, true], [98, 190, false], [104, 186, true], [110, 194, false], [96, 200, false], [108, 199, true], [101, 195, true], [113, 189, false], [90, 201, true],
  ];

  /** Tela estreita: no modo luz, o desenho é recortado na lupa e na luminária (o resto da bancada não ensina nada ali). */
  private readonly estreito = signal(typeof matchMedia === 'function' && matchMedia('(max-width: 560px)').matches);
  protected readonly recorte = computed(() => this.estreito() && this.modo() === 'luz');
  protected readonly caixa = computed(() => (this.recorte() ? '0 20 620 500' : '0 0 900 520'));

  constructor() {
    if (typeof matchMedia !== 'function') return;
    const mq = matchMedia('(max-width: 560px)');
    const ouvir = (e: MediaQueryListEvent) => this.estreito.set(e.matches);
    mq.addEventListener('change', ouvir);
    inject(DestroyRef).onDestroy(() => mq.removeEventListener('change', ouvir));
  }

  protected readonly modo = computed(() => umDe(this.dados().modo, ['explorar', 'procedimento', 'luz'] as const, 'explorar'));
  protected readonly pontos = computed<Ponto[]>(() => {
    const bruto = this.dados().pontos;
    const itens = Array.isArray(bruto) && bruto.length ? lista(bruto) : [...IDS_PONTO];
    const out: Ponto[] = [];
    for (const item of itens) {
      const o = typeof item === 'string' ? { id: item } : objeto(item);
      const id = umDe(o['id'], IDS_PONTO, 'luminaria');
      if (o['id'] !== id || out.some((p) => p.id === id)) continue;
      out.push({ id, ...PONTOS[id], texto: texto(o['texto'], PONTOS[id].texto) });
    }
    return out;
  });
  protected readonly passos = computed(() => {
    const p = lista(this.dados().passos).filter((x): x is string => typeof x === 'string' && !!x.trim());
    return PASSOS.map((x, i) => p[i] ?? x.texto);
  });

  protected readonly sel = linkedSignal<IdPonto | null>(() => null);
  protected readonly passo = signal(0);
  protected readonly fonte = linkedSignal(() => umDe(this.dados().fonte, ['difusa', 'lanterna'] as const, 'difusa'));
  protected readonly placa = linkedSignal(() => umDe(this.dados().placa, ['deitada', 'inclinada'] as const, this.modo() === 'luz' ? 'deitada' : 'inclinada'));
  protected readonly inclinada = computed(() => this.placa() === 'inclinada');

  protected id(n: string): string {
    return this.prefixo + n;
  }

  protected ativo(id: IdPonto): boolean {
    if (this.modo() === 'explorar') return this.sel() === id;
    if (this.modo() === 'procedimento') return PASSOS[this.passo()]?.destaques.includes(id) ?? false;
    return false;
  }

  protected readonly forte = computed(() => {
    if (this.modo() === 'luz') {
      if (!this.inclinada()) return 'De cima, todas iguais.';
      return this.fonte() === 'difusa' ? 'Agora aparece.' : 'Brilho estourado.';
    }
    const p = this.pontos().find((x) => x.id === this.sel());
    return p ? p.titulo + ':' : '';
  });

  protected readonly tom = computed(() => (this.modo() === 'luz' ? (this.inclinada() && this.fonte() === 'difusa' ? 'ok' : 'risco') : ''));

  protected readonly explicacao = computed(() => {
    if (this.modo() === 'luz') {
      if (!this.inclinada()) {
        return this.fonte() === 'difusa'
          ? 'Com a placa deitada você vê a posição dos terminais, mas não o filete: as quatro juntas do U1 parecem a mesma bolinha cinza. Incline a placa.'
          : 'Deitada e com lanterna: além de não ver o filete, o ponto de luz estourado apaga o que sobra de detalhe.';
      }
      return this.fonte() === 'difusa'
        ? 'Inclinada e com luz difusa: o brilho corre pelo filete das juntas boas, e a terceira, opaca e granulada, sem brilho, se denuncia como solda fria.'
        : 'Inclinada, mas com a lanterna: um ponto branco estoura o brilho, a sombra dura esconde o pé das juntas, e a solda fria passa despercebida.';
    }
    const p = this.pontos().find((x) => x.id === this.sel());
    return p ? p.texto : 'Toque nos pontos numerados para conhecer cada parte do posto.';
  });

  protected readonly descricao = computed(() => {
    const base = 'Bancada de inspeção: placa num suporte inclinado sobre o tapete ESD, luminária com difusor acima, lupa articulada de 4× sobre a placa, ficha de critério num cavalete, caixa de aprovadas à esquerda, gaiola vermelha de não conformes embaixo e pulseira ESD no pulso ligada ao tapete, que é ligado ao aterramento.';
    if (this.modo() === 'luz') {
      return `${base} Placa ${this.inclinada() ? 'inclinada 35°' : 'deitada'}, ${this.fonte() === 'difusa' ? 'luz difusa' : 'lanterna apontada direto'}. Pela lupa: ${this.explicacao()}`;
    }
    if (this.modo() === 'procedimento') return `${base} Passo ${this.passo() + 1} de ${this.passos().length}: ${this.passos()[this.passo()]}`;
    return base;
  });
}
