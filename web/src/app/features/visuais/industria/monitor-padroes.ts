import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, signal } from '@angular/core';
import { booleano, limitar, lista, novoPrefixo, numero, objeto, pontoNoSvg, texto, umDe } from './comum';
import {
  type CorSubpixel, DO_PAINEL, PADRAO_CERTO, PADROES, PIXEL, POSICOES, type Padrao, type Rgb, TELA, TIPOS_DEFEITO_TELA, TITULO_PADRAO,
  type TipoDefeitoTela, ZONA_CENTRAL, corEm, corPreso, naZonaCentral, nomeCor, revela, visibilidade,
} from './monitor-calculo';

/**
 * Cena "monitor-padroes": o monitor de 27" na cabine escura de inspeção. A pessoa troca o padrão de teste e vê cada
 * defeito aparecer e sumir (o pixel morto some no preto, o preso some no branco, a mura só se destaca no cinza),
 * passa a lupa de 2×, 4× e 8× (a partir de 4× aparecem os subpixels vermelho, verde e azul), limpa a tela, acende a
 * luz da cabine e mexe a cabeça para separar reflexo e sujeira de defeito do painel. Desenho e posições iguais aos do
 * cenário "monitor" da simulação da unidade 0418.
 *
 * Formato de `visual:` (YAML da tela):
 *
 * ```yaml
 * visual:
 *   componente: monitor-padroes
 *   defeitos: [morto, preso]     # opcional (padrão: todos da 0418). Tipos: morto, preso, vazamento, mura, banding,
 *                                # poeira, reflexo, dedo. Item pode ser objeto com posição no desenho 1000×680:
 *                                #   { tipo: morto, x: 500, y: 270 }   (área da tela: 90–910 × 44–504)
 *   padroes: [branco, preto]     # opcional: padrões oferecidos (padrão: os 8)
 *   padrao: branco               # opcional: padrão inicial
 *   corPreso: verde              # opcional: subpixel preso (verde | vermelho | azul)
 *   unidade: "0418"              # opcional: número da unidade na moldura
 *   lupa: true                   # opcional: lupa 2×/4×/8× (padrão: true)
 *   nomes: true                  # opcional: false esconde o "visível agora" (use em exercício)
 *   cabeca: true                 # opcional: controle de posição da cabeça (move o reflexo; padrão: se houver reflexo)
 *   limpar: true                 # opcional: botão "Limpar a tela" (padrão: se houver poeira ou marca de dedo)
 *   luzCabine: true              # opcional: alternar a luz da cabine (padrão: se houver vazamento ou reflexo)
 *   zonaCentral: false           # opcional: mostra a zona central e diz se cada pixel está dentro dela
 *   pergunta: preso              # opcional: modo "qual padrão revela X?" (a pessoa escolhe o padrão)
 *   achados: false               # opcional: lista do que existe na tela; tocar leva ao padrão certo com a lupa
 * ```
 */
export interface DadosMonitor {
  readonly defeitos?: readonly (TipoDefeitoTela | { tipo: TipoDefeitoTela; x?: number; y?: number })[];
  readonly padroes?: readonly Padrao[];
  readonly padrao?: Padrao;
  readonly corPreso?: CorSubpixel;
  readonly unidade?: string;
  readonly lupa?: boolean;
  readonly nomes?: boolean;
  readonly cabeca?: boolean;
  readonly limpar?: boolean;
  readonly luzCabine?: boolean;
  readonly zonaCentral?: boolean;
  readonly pergunta?: TipoDefeitoTela;
  readonly achados?: boolean;
}

interface Defeito {
  readonly tipo: TipoDefeitoTela;
  readonly x: number;
  readonly y: number;
}

export const NOME_DEFEITO: Record<TipoDefeitoTela, string> = {
  morto: 'Pixel morto', preso: 'Pixel preso', vazamento: 'Vazamento de luz', mura: 'Mura', banding: 'Banding',
  poeira: 'Poeira', reflexo: 'Reflexo', dedo: 'Marca de dedo',
};

const DICAS: Record<Padrao, string> = {
  branco: 'O branco acende todos os subpixels: um pixel morto aparece como ponto escuro. Um pixel preso verde some aqui.',
  preto: 'No preto, qualquer luz é suspeita: pixel preso (ponto aceso), vazamento de luz nas bordas e reflexos do ambiente.',
  vermelho: 'Cores puras isolam cada subpixel. Um pixel preso verde vira amarelo no vermelho; o morto continua escuro.',
  verde: 'No verde, o pixel preso verde se esconde: por isso não basta um padrão só.',
  azul: 'No azul, um pixel preso verde aparece ciano. Compare com o vermelho.',
  cinza: 'Tons médios e uniformes revelam a mura: nuvens mais escuras ou mais claras que não deveriam existir.',
  gradiente: 'A transição deve ser contínua do preto ao branco. Degraus visíveis em faixa indicam banding.',
  grade: 'A grade confere geometria e linhas. Poeira sobre o vidro aparece igual em qualquer padrão: limpe e reinspecione.',
};

const SOBRE: Record<TipoDefeitoTela, string> = {
  morto: 'Pixel morto: os três subpixels apagados. Ponto escuro em todo fundo claro; some no preto. Defeito do painel.',
  preso: 'Pixel preso: um subpixel sempre aceso. Ponto colorido no preto; some onde a cor dele já estaria acesa. Defeito do painel.',
  vazamento: 'Vazamento de luz: a retroiluminação escapa pela borda. Claridade que nasce no canto, só no fundo escuro, e não sai do lugar quando você mexe a cabeça. Defeito do painel.',
  mura: 'Mura: nuvem de brilho desigual, de contorno difuso, no meio da área. Evidente no cinza 50%; de perto o olho perde o contorno. Defeito do painel.',
  banding: 'Banding: o gradiente quebra em degraus numa faixa, em vez de passar aos poucos do escuro ao claro. Defeito do painel ou da eletrônica.',
  poeira: 'Poeira ou fiapo sobre o vidro: a mesma forma em todos os padrões, inclusive no preto. Não é do painel: limpe e reinspecione.',
  reflexo: 'Reflexo da luminária da cabine no vidro: muda de lugar quando você mexe a cabeça. Não é do painel: aceitável.',
  dedo: 'Marca de dedo: mancha que lembra mura, mas aparece mais com a luz da cabine acesa e some com a limpeza. Não é do painel.',
};

const POR_QUE_NAO: Record<TipoDefeitoTela, string> = {
  morto: 'Ponto apagado só contrasta com fundo aceso. Aqui o fundo também está apagado ou escuro demais.',
  preso: 'Neste fundo o subpixel preso já estaria aceso (ou quase): ele se mistura com a cor de fundo.',
  vazamento: 'A claridade da borda só aparece contra fundo escuro. Com a tela clara, ela se perde.',
  mura: 'Uma nuvem suave precisa de fundo médio e uniforme para aparecer: no claro ou no escuro, ela some.',
  banding: 'Degrau só aparece numa transição: cor uniforme não tem degrau para mostrar.',
  poeira: 'Poeira aparece igual em todos os padrões: nenhum padrão a revela melhor que outro.',
  reflexo: 'Reflexo não vem do painel: ele muda com a cabeça, não com o padrão.',
  dedo: 'A marca de dedo está sobre o vidro: use a luz da cabine e a limpeza, não o padrão.',
};

const SWATCH: Record<Padrao, string> = {
  branco: '#ffffff', preto: '#000000', vermelho: '#ff0000', verde: '#00ff00', azul: '#0000ff', cinza: '#808080',
  gradiente: 'linear-gradient(90deg,#000,#fff)',
  grade: 'repeating-linear-gradient(90deg,#bbb 0 1px,#000 1px 6px)',
};

const hex = (c: Rgb) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

@Component({
  selector: 'td-vz-monitor-padroes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz mp">
      <div class="vz-cab">
        <span class="vz-cab-titulo">Monitor 27" · unidade {{ unidade() }}</span>
        @if (usaLupa()) {
          <span class="vz-seg mp-zoom" role="group" aria-label="Lupa">
            @for (z of zooms; track z) {
              <button type="button" [attr.aria-pressed]="zoom() === z" (click)="ligarLupa(z)">{{ z === 0 ? 'Sem lupa' : z + '×' }}</button>
            }
          </span>
        }
      </div>

      @if (pergunta(); as q) {
        <p class="mp-pergunta">Qual padrão revela <strong>{{ nomeDefeito(q) }}</strong>? Troque o padrão e observe.</p>
      }

      <div class="mp-pads" role="group" aria-label="Padrão de teste">
        @for (p of padroes(); track p) {
          <button type="button" class="mp-pad" [attr.aria-pressed]="padrao() === p" (click)="trocar(p)">
            <span class="mp-sw" [style.background]="swatch(p)"></span>{{ titulo(p) }}
            @if (vistos().has(p)) { <span class="mp-visto" aria-label="já visto">✓</span> }
          </button>
        }
      </div>

      <div class="vz-palco mp-palco">
        <svg viewBox="0 0 1000 680" role="img" [attr.aria-label]="descricao()" tabindex="0" class="mp-svg"
          (pointerdown)="apertou($event)" (pointermove)="moveu($event)" (pointerup)="soltou()" (pointercancel)="soltou()" (keydown)="tecla($event)">
          <defs>
            <linearGradient [attr.id]="id('bez')" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A2D33" /><stop offset="1" stop-color="#121316" /></linearGradient>
            <linearGradient [attr.id]="id('neck')" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2a2e34" /><stop offset=".5" stop-color="#4a5058" /><stop offset="1" stop-color="#23272c" /></linearGradient>
            <linearGradient [attr.id]="id('foot')" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b5159" /><stop offset="1" stop-color="#1d2024" /></linearGradient>
            <linearGradient [attr.id]="id('desk')" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b3038" /><stop offset="1" stop-color="#14171b" /></linearGradient>
            <radialGradient [attr.id]="id('halo')" cx=".5" cy=".42" r=".6"><stop offset="0" stop-color="#3b4452" [attr.stop-opacity]="luzCabine() ? .95 : .55" /><stop offset="1" stop-color="#3b4452" stop-opacity="0" /></radialGradient>
            <linearGradient [attr.id]="id('grad')" x1="90" x2="910" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#000" /><stop offset="1" stop-color="#fff" /></linearGradient>
            <radialGradient [attr.id]="id('bleed')" cx=".2" cy=".85" r=".8"><stop offset="0" stop-color="#dfe5ff" stop-opacity=".85" /><stop offset=".45" stop-color="#b9c4ee" stop-opacity=".3" /><stop offset="1" stop-color="#b9c4ee" stop-opacity="0" /></radialGradient>
            <linearGradient [attr.id]="id('bleedE')" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e6ebff" stop-opacity=".7" /><stop offset="1" stop-color="#e6ebff" stop-opacity="0" /></linearGradient>
            <linearGradient [attr.id]="id('glare')" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0" /><stop offset=".5" stop-color="#fff" stop-opacity="1" /><stop offset="1" stop-color="#fff" stop-opacity="0" /></linearGradient>
            <linearGradient [attr.id]="id('glass')" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".05" /><stop offset=".3" stop-color="#fff" stop-opacity="0" /></linearGradient>
            <filter [attr.id]="id('soft')" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5" /></filter>
            <filter [attr.id]="id('blur')" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="9" /></filter>
            <filter [attr.id]="id('oleo')" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation=".7" /></filter>
            <clipPath [attr.id]="id('scr')"><rect x="90" y="44" width="820" height="460" /></clipPath>
            <clipPath [attr.id]="id('lente')"><circle [attr.cx]="lente().x" [attr.cy]="lente().y" r="92" /></clipPath>
            <pattern [attr.id]="id('sub')" x="90" y="44" [attr.width]="pixel" [attr.height]="pixel" patternUnits="userSpaceOnUse">
              <rect [attr.width]="pixel" [attr.height]="pixel" fill="#000" />
              <rect x=".08" y=".1" width=".72" [attr.height]="pixel - .32" fill="#ff2a2a" />
              <rect x=".9" y=".1" width=".72" [attr.height]="pixel - .32" fill="#2aff4a" />
              <rect x="1.72" y=".1" width=".7" [attr.height]="pixel - .32" fill="#3a5bff" />
            </pattern>
          </defs>

          <!-- Cabine escura, mesa, pé e moldura -->
          <rect width="1000" height="680" [attr.fill]="luzCabine() ? '#3a3f47' : '#1b1e23'" />
          <rect width="1000" height="680" [attr.fill]="'url(#' + id('halo') + ')'" />
          <rect x="0" y="600" width="1000" height="80" [attr.fill]="'url(#' + id('desk') + ')'" />
          <ellipse cx="500" cy="634" rx="190" ry="10" fill="#000" opacity=".45" />
          <path d="M468 524 H532 L552 612 H448 Z" [attr.fill]="'url(#' + id('neck') + ')'" />
          <rect x="352" y="606" width="296" height="22" rx="11" [attr.fill]="'url(#' + id('foot') + ')'" />
          <rect x="66" y="26" width="868" height="512" rx="16" fill="#000" opacity=".4" />
          <rect x="66" y="20" width="868" height="512" rx="16" [attr.fill]="'url(#' + id('bez') + ')'" />
          <rect x="67" y="21" width="866" height="510" rx="15" fill="none" stroke="#fff" stroke-opacity=".08" />

          <g [attr.id]="id('tela')" [attr.clip-path]="'url(#' + id('scr') + ')'">
            @switch (padrao()) {
              @case ('gradiente') {
                <rect x="90" y="44" width="820" height="460" [attr.fill]="'url(#' + id('grad') + ')'" />
                @if (tem('banding')) {
                  @for (b of banding; track b.x) {
                    <rect [attr.x]="b.x" y="44" width="20.5" height="460" [attr.fill]="b.cor" />
                    <rect [attr.x]="b.x" y="44" width=".9" height="460" fill="#000" opacity=".16" />
                  }
                }
              }
              @case ('grade') {
                <rect x="90" y="44" width="820" height="460" fill="#000" />
                @for (x of gradeX; track x) { <rect [attr.x]="x - .6" y="44" width="1.2" height="460" fill="#d8d8d8" /> }
                @for (y of gradeY; track y) { <rect x="90" [attr.y]="y - .6" width="820" height="1.2" fill="#d8d8d8" /> }
                <circle cx="500" cy="274" r="193" fill="none" stroke="#d8d8d8" stroke-width="1.2" />
              }
              @default {
                <rect x="90" y="44" width="820" height="460" [attr.fill]="corFundo()" />
              }
            }
            @if (tem('mura') && vis('mura') > 0) {
              <g [attr.opacity]="vis('mura')" [attr.transform]="'translate(' + (posicao('mura').x - 562) + ' ' + (posicao('mura').y - 330) + ')'">
                <path d="M520 300 C540 278 590 284 606 304 C626 326 612 362 584 368 C556 376 520 364 512 340 C506 324 508 310 520 300 Z" fill="#000" opacity=".13" [attr.filter]="'url(#' + id('blur') + ')'" />
                <path d="M548 316 C560 308 580 312 586 326 C590 340 572 350 558 344 C546 338 542 324 548 316 Z" fill="#000" opacity=".06" [attr.filter]="'url(#' + id('blur') + ')'" />
              </g>
            }
            @if (tem('vazamento') && vis('vazamento') > 0.02) {
              <ellipse cx="110" cy="492" rx="170" ry="120" [attr.fill]="'url(#' + id('bleed') + ')'" [attr.opacity]="vis('vazamento')" />
              <rect x="90" y="498" width="240" height="6" [attr.fill]="'url(#' + id('bleedE') + ')'" [attr.opacity]="vis('vazamento') * .55" [attr.filter]="'url(#' + id('soft') + ')'" />
            }
            @for (d of mortos(); track $index) {
              <rect [attr.x]="d.x - pixel / 2" [attr.y]="d.y - pixel / 2" [attr.width]="pixel" [attr.height]="pixel" fill="#000" />
            }
            @for (d of presos(); track $index) {
              <rect [attr.x]="d.x - pixel / 2" [attr.y]="d.y - pixel / 2" [attr.width]="pixel" [attr.height]="pixel" [attr.fill]="corDoPreso(d.x)" />
            }
            @if (tem('dedo') && vis('dedo') > 0) {
              <g [attr.transform]="'translate(' + posicao('dedo').x + ' ' + posicao('dedo').y + ') rotate(-24)'" [attr.opacity]="vis('dedo')" [attr.filter]="'url(#' + id('oleo') + ')'">
                @for (k of digital; track k) {
                  <ellipse [attr.rx]="10 + k * 4.2" [attr.ry]="14 + k * 5.4" fill="none" [attr.stroke]="corSuperficie()" stroke-width="1.3" [attr.stroke-dasharray]="'14 ' + (3 + k)" opacity=".55" />
                }
              </g>
            }
            @if (tem('reflexo')) {
              <path [attr.d]="reflexoPath()" [attr.fill]="'url(#' + id('glare') + ')'" [attr.opacity]="vis('reflexo') * .4" [attr.filter]="'url(#' + id('soft') + ')'" />
            }
            @if (tem('poeira') && vis('poeira') > 0) {
              <g [attr.transform]="'translate(' + (posicao('poeira').x - 240) + ' ' + (posicao('poeira').y - 379) + ')'">
                <path d="M236 377 c2 -1.5 4 -.5 5 1.5 c1 2 3 2.6 4.6 1.6" [attr.stroke]="corSuperficie()" stroke-width="1.1" fill="none" stroke-linecap="round" opacity=".9" />
                <circle cx="234.5" cy="383" r="1.1" [attr.fill]="corSuperficie()" opacity=".85" />
                <circle cx="243" cy="374.5" r=".7" [attr.fill]="corSuperficie()" opacity=".75" />
              </g>
            }
            <rect x="90" y="44" width="820" height="460" [attr.fill]="'url(#' + id('glass') + ')'" />
          </g>
          <rect x="89.5" y="43.5" width="821" height="461" fill="none" stroke="#000" stroke-width="1.2" />
          <text x="500" y="522" text-anchor="middle" class="mp-marca">DTN-DEMO · {{ unidade() }}</text>
          <circle cx="902" cy="518" r="2.2" fill="#62e39a" />

          @if (mostraZona()) {
            <rect [attr.x]="zona.x" [attr.y]="zona.y" [attr.width]="zona.l" [attr.height]="zona.a" class="mp-zona" />
            <text [attr.x]="zona.x + 8" [attr.y]="zona.y + 22" class="mp-zona-t">zona central</text>
          }

          @if (achadoSel(); as a) {
            <circle [attr.cx]="a.x" [attr.cy]="a.y" [attr.r]="a.tipo === 'vazamento' || a.tipo === 'mura' || a.tipo === 'banding' || a.tipo === 'reflexo' ? 70 : 22" class="mp-alvo" />
          }

          @if (zoom() > 0) {
            <g [attr.clip-path]="'url(#' + id('lente') + ')'" class="mp-lente-c">
              <rect x="0" y="0" width="1000" height="680" fill="#0c0d0f" />
              <g [attr.transform]="'translate(' + lente().x + ' ' + lente().y + ') scale(' + zoom() + ') translate(' + -lente().x + ' ' + -lente().y + ')'">
                <use [attr.href]="'#' + id('tela')" />
                @if (zoom() >= 4) {
                  <rect x="90" y="44" width="820" height="460" [attr.fill]="'url(#' + id('sub') + ')'" class="mp-sub" />
                }
              </g>
            </g>
            <circle [attr.cx]="lente().x" [attr.cy]="lente().y" r="92" class="mp-anel" />
            <text [attr.x]="lente().x + 70" [attr.y]="lente().y + 88" class="mp-zoom-t">{{ zoom() }}×</text>
          }
        </svg>
      </div>

      @if (temControles()) {
        <div class="mp-ctl">
          @if (usaLimpar()) {
            <button type="button" class="btn btn-sm" (click)="limpa.set(!limpa())" [attr.aria-pressed]="limpa()">{{ limpa() ? 'Sujar de novo' : 'Limpar a tela' }}</button>
          }
          @if (usaLuz()) {
            <button type="button" class="btn btn-sm" (click)="luzCabine.set(!luzCabine())" [attr.aria-pressed]="luzCabine()">
              {{ luzCabine() ? 'Luz da cabine: acesa' : 'Luz da cabine: controlada' }}
            </button>
          }
          @if (usaCabeca()) {
            <label class="mp-faixa">
              <span>Posição da cabeça</span>
              <input type="range" min="-1" max="1" step=".05" [value]="cabeca()" (input)="cabeca.set(+$any($event.target).value)"
                aria-label="Posição da sua cabeça diante do monitor" [attr.aria-valuetext]="cabecaTexto()" />
            </label>
          }
        </div>
      }

      @if (achados()) {
        <div class="mp-achados" role="group" aria-label="O que há nesta tela">
          @for (d of defeitos(); track $index; let i = $index) {
            <button type="button" class="vz-chip" [class.risco]="painel(d.tipo)" [class.aviso]="!painel(d.tipo)" [attr.aria-pressed]="sel() === i" (click)="mostrarAchado(i)">
              {{ i + 1 }}. {{ nomeDefeito(d.tipo) }}
            </button>
          }
        </div>
      } @else if (nomes() && !pergunta()) {
        <div class="mp-visiveis" aria-live="polite">
          <span class="t-12 ink-3">Visível agora:</span>
          @for (d of visiveis(); track d) {
            <span class="vz-chip" [class.risco]="painel(d)" [class.aviso]="!painel(d)">{{ nomeDefeito(d) }}</span>
          } @empty {
            <span class="vz-chip ok">nada fora do normal</span>
          }
        </div>
      }

      <p class="vz-explica" [class.ok]="tom() === 'ok'" [class.risco]="tom() === 'risco'" [class.aviso]="tom() === 'aviso'" aria-live="polite">
        @if (destaque()) { <strong>{{ destaque() }}</strong> }
        {{ explicacao() }}
      </p>
    </figure>
  `,
  styles: `
    :host { display: block; }
    .mp-pergunta { margin: 0; padding: 12px 16px 0; font-size: var(--t-16); }
    .mp-pads { display: flex; flex-wrap: wrap; gap: 6px; padding: 12px 16px; }
    .mp-pad { display: inline-flex; align-items: center; gap: 7px; border: 1px solid var(--line); background: var(--surface); color: var(--ink-2);
      font: inherit; font-size: var(--t-13); font-weight: 500; padding: 6px 10px; border-radius: 10px; cursor: pointer; min-height: 36px; }
    .mp-pad[aria-pressed="true"] { border-color: var(--accent); color: var(--ink); box-shadow: 0 0 0 1px var(--accent); }
    .mp-pad:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .mp-sw { width: 16px; height: 16px; border-radius: 4px; border: 1px solid var(--line-strong); }
    .mp-visto { font-size: 11px; color: var(--ok-ink); font-weight: 700; }
    .mp-palco { padding: 0; background: #1b1e23; }
    .mp-svg { display: block; width: 100%; height: auto; touch-action: none; cursor: crosshair; }
    .mp-svg:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
    .mp-marca { font: 600 9px var(--f-mono); fill: #6c727b; letter-spacing: .2em; }
    .mp-zona { fill: none; stroke: #ffd166; stroke-width: 2; stroke-dasharray: 10 8; opacity: .9; }
    .mp-zona-t { font: 600 16px var(--f-ui); fill: #ffd166; paint-order: stroke; stroke: #000; stroke-width: 3px; }
    .mp-alvo { fill: none; stroke: #ffd166; stroke-width: 3; stroke-dasharray: 6 5; }
    .mp-lente-c { pointer-events: none; }
    .mp-sub { mix-blend-mode: multiply; }
    .mp-anel { fill: none; stroke: #e9edf2; stroke-width: 3; filter: drop-shadow(0 2px 6px rgba(0,0,0,.6)); pointer-events: none; }
    .mp-zoom-t { font: 700 18px var(--f-mono); fill: #e9edf2; paint-order: stroke; stroke: #000; stroke-width: 3px; }
    .mp-ctl { display: flex; flex-wrap: wrap; gap: 10px 16px; align-items: center; padding: 12px 16px 0; }
    .mp-faixa { display: flex; flex-direction: column; gap: 4px; flex: 1 1 200px; font-size: var(--t-13); color: var(--ink-2); }
    .mp-faixa input { width: 100%; accent-color: var(--accent); min-height: 28px; }
    .mp-visiveis, .mp-achados { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: 12px 16px 0; }
    .mp-achados .vz-chip { cursor: pointer; font: inherit; font-size: var(--t-12); font-weight: 600; padding: 6px 11px; }
    .mp-achados .vz-chip[aria-pressed="true"] { box-shadow: 0 0 0 2px var(--accent); }
    .mp-achados .vz-chip:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    @media (max-width: 640px) { .mp-pads { gap: 4px; padding: 10px; } .mp-pad { padding: 5px 8px; font-size: var(--t-12); } }
  `,
})
export default class MonitorPadroes {
  readonly dados = input.required<DadosMonitor>();

  private readonly prefixo = novoPrefixo('mp');
  protected readonly pixel = PIXEL;
  protected readonly zona = ZONA_CENTRAL;
  protected readonly zooms = [0, 2, 4, 8];
  protected readonly digital = [0, 1, 2, 3, 4, 5, 6];
  protected readonly gradeX = Array.from({ length: 17 }, (_, i) => TELA.x + (i * TELA.l) / 16);
  protected readonly gradeY = Array.from({ length: 10 }, (_, i) => TELA.y + (i * TELA.a) / 9);
  /** Banding: faixa com degraus (quantização) entre x 600 e 700, como no protótipo. */
  protected readonly banding = Array.from({ length: 5 }, (_, i) => {
    const x = 600 + i * 20;
    const g = Math.max(0, Math.min(255, ((x + 10 - TELA.x) / TELA.l) * 255));
    const v = Math.round(g / 14) * 14 + (i % 2 ? 6 : -4);
    return { x, cor: `rgb(${v},${v},${v})` };
  });

  protected readonly defeitos = computed<Defeito[]>(() => {
    const brutos = this.dados().defeitos;
    const base = Array.isArray(brutos) ? lista(brutos) : ['morto', 'preso', 'vazamento', 'mura', 'banding', 'poeira', 'reflexo'];
    const out: Defeito[] = [];
    for (const item of base) {
      const o = typeof item === 'string' ? { tipo: item } : objeto(item);
      if (typeof o['tipo'] !== 'string' || !(TIPOS_DEFEITO_TELA as readonly string[]).includes(o['tipo'])) continue;
      const tipo = o['tipo'] as TipoDefeitoTela;
      out.push({
        tipo,
        x: numero(o['x'], POSICOES[tipo].x, TELA.x + 4, TELA.x + TELA.l - 4),
        y: numero(o['y'], POSICOES[tipo].y, TELA.y + 4, TELA.y + TELA.a - 4),
      });
    }
    const p = this.pergunta();
    if (p && !out.some((d) => d.tipo === p)) out.push({ tipo: p, ...POSICOES[p] });
    return out;
  });

  protected readonly padroes = computed<Padrao[]>(() => {
    const p = lista(this.dados().padroes).filter((x): x is Padrao => (PADROES as readonly string[]).includes(x as string));
    return p.length ? p : [...PADROES];
  });
  protected readonly pergunta = computed(() => {
    const p = this.dados().pergunta;
    return typeof p === 'string' && (TIPOS_DEFEITO_TELA as readonly string[]).includes(p) ? (p as TipoDefeitoTela) : null;
  });
  protected readonly unidade = computed(() => texto(this.dados().unidade, '0418'));
  protected readonly corPresoD = computed(() => umDe(this.dados().corPreso, ['verde', 'vermelho', 'azul'] as const, 'verde'));
  protected readonly usaLupa = computed(() => booleano(this.dados().lupa, true));
  protected readonly nomes = computed(() => booleano(this.dados().nomes, true));
  protected readonly achados = computed(() => booleano(this.dados().achados, false));
  protected readonly mostraZona = computed(() => booleano(this.dados().zonaCentral, false));
  protected readonly usaCabeca = computed(() => booleano(this.dados().cabeca, this.tem('reflexo')));
  protected readonly usaLimpar = computed(() => booleano(this.dados().limpar, this.tem('poeira') || this.tem('dedo')));
  protected readonly usaLuz = computed(() => booleano(this.dados().luzCabine, this.tem('vazamento') || this.tem('reflexo') || this.tem('dedo')));
  protected readonly temControles = computed(() => this.usaCabeca() || this.usaLimpar() || this.usaLuz());

  /** Padrão inicial: o dos dados; na pergunta, um que ainda não revela o defeito (a pessoa descobre trocando). */
  protected readonly padrao = linkedSignal<Padrao>(() => {
    const ps = this.padroes();
    const d = this.dados().padrao;
    if (typeof d === 'string' && ps.includes(d as Padrao)) return d as Padrao;
    const q = this.pergunta();
    if (q) return ps.find((p) => !revela(q, p, { corPreso: this.corPresoD() })) ?? ps[0];
    return ps[0];
  });
  protected readonly vistos = linkedSignal<Set<Padrao>>(() => new Set([this.padrao()]));
  protected readonly zoom = signal(0);
  protected readonly limpa = signal(false);
  protected readonly luzCabine = signal(false);
  protected readonly cabeca = signal(0);
  protected readonly sel = signal(-1);
  /** Última resposta no modo pergunta (padrão escolhido pela pessoa). */
  private readonly tentou = signal(false);
  private readonly lenteManual = signal<{ x: number; y: number } | null>(null);
  private arrastando = false;

  protected readonly lente = computed(() => {
    const m = this.lenteManual();
    if (m) return m;
    const d = this.defeitos().find((x) => x.tipo === 'morto' || x.tipo === 'preso') ?? this.defeitos()[0];
    return d ? { x: d.x, y: d.y } : { x: 500, y: 274 };
  });

  protected id(n: string): string {
    return this.prefixo + n;
  }

  protected tem(t: TipoDefeitoTela): boolean {
    return this.defeitos().some((d) => d.tipo === t);
  }

  protected posicao(t: TipoDefeitoTela): { x: number; y: number } {
    return this.defeitos().find((d) => d.tipo === t) ?? POSICOES[t];
  }

  private condicoes(x?: number) {
    return { luzCabine: this.luzCabine(), limpa: this.limpa(), corPreso: this.corPresoD(), x };
  }

  protected vis(t: TipoDefeitoTela): number {
    return visibilidade(t, this.padrao(), this.condicoes(this.posicao(t).x));
  }

  protected readonly mortos = computed(() => this.defeitos().filter((d) => d.tipo === 'morto'));
  protected readonly presos = computed(() => this.defeitos().filter((d) => d.tipo === 'preso'));

  protected readonly corFundo = computed(() => hex(corEm(this.padrao(), 500)));
  /** Sujeira sobre o vidro: escura sobre fundo claro, clara (iluminada pelo ambiente) sobre fundo escuro. */
  protected readonly corSuperficie = computed(() => {
    const p = this.padrao();
    const claro = p === 'branco' || p === 'verde' || p === 'cinza' || p === 'vermelho';
    return claro ? '#3e3e3e' : '#a3a3a3';
  });

  protected corDoPreso(x: number): string {
    return hex(corPreso(corEm(this.padrao(), x), this.corPresoD()));
  }

  protected readonly reflexoPath = computed(() => {
    const dx = this.cabeca() * 150;
    return `M${770 + dx} 44 H${860 + dx} L${960 + dx} 114 V194 Z`;
  });

  protected readonly cabecaTexto = computed(() => {
    const c = this.cabeca();
    return c < -0.3 ? 'à esquerda' : c > 0.3 ? 'à direita' : 'de frente';
  });

  protected readonly visiveis = computed<TipoDefeitoTela[]>(() => {
    const out: TipoDefeitoTela[] = [];
    for (const d of this.defeitos()) {
      if (out.includes(d.tipo)) continue;
      if (visibilidade(d.tipo, this.padrao(), this.condicoes(d.x)) >= 0.5) out.push(d.tipo);
    }
    return out;
  });

  protected readonly achadoSel = computed(() => (this.achados() ? this.defeitos()[this.sel()] ?? null : null));

  protected readonly descricao = computed(() => {
    const p = TITULO_PADRAO[this.padrao()];
    const v = this.visiveis().map((t) => NOME_DEFEITO[t].toLowerCase());
    const z = this.zoom() ? ` Lupa de ${this.zoom()}× ${this.zoom() >= 4 ? 'mostrando os subpixels vermelho, verde e azul' : 'ligada'}.` : '';
    return `Monitor de 27 polegadas, unidade ${this.unidade()}, na cabine escura, exibindo o padrão ${p}.`
      + (this.nomes() && !this.pergunta() ? ` Visível agora: ${v.length ? v.join(', ') : 'nada fora do normal'}.` : '') + z;
  });

  protected readonly tom = computed<'ok' | 'risco' | 'aviso' | ''>(() => {
    const q = this.pergunta();
    if (q && this.tentou()) return revela(q, this.padrao(), this.condicoes(this.posicao(q).x)) ? 'ok' : 'risco';
    const a = this.achadoSel();
    if (a) return this.painel(a.tipo) ? 'risco' : 'aviso';
    return '';
  });

  protected readonly destaque = computed(() => {
    const q = this.pergunta();
    if (q && this.tentou()) {
      const ok = revela(q, this.padrao(), this.condicoes(this.posicao(q).x));
      if (!ok) return 'Aqui não aparece.';
      return PADRAO_CERTO[q] === this.padrao() ? 'Isso.' : 'Aparece aqui também.';
    }
    const a = this.achadoSel();
    if (a) return this.painel(a.tipo) ? 'Defeito do painel.' : 'Não é do painel.';
    return TITULO_PADRAO[this.padrao()] + ':';
  });

  protected readonly explicacao = computed(() => {
    const q = this.pergunta();
    const p = this.padrao();
    if (q) {
      if (!this.tentou()) return 'Toque num padrão de teste. O defeito está na tela o tempo todo: o que muda é o fundo contra o qual ele aparece.';
      const pos = this.posicao(q);
      if (!revela(q, p, this.condicoes(pos.x))) return POR_QUE_NAO[q];
      const certo = PADRAO_CERTO[q];
      const cor = q === 'preso' ? ` O ponto aparece ${nomeCor(corPreso(corEm(p, pos.x), this.corPresoD()))}.` : '';
      if (certo && certo !== p) return `${SOBRE[q]}${cor} Na sequência da cabine, o padrão para ele é o ${TITULO_PADRAO[certo].toLowerCase()}.`;
      return `${SOBRE[q]}${cor}`;
    }
    const a = this.achadoSel();
    if (a) {
      const zona = this.mostraZona() && (a.tipo === 'morto' || a.tipo === 'preso') ? (naZonaCentral(a.x, a.y) ? ' Está na zona central.' : ' Está fora da zona central.') : '';
      return SOBRE[a.tipo] + zona;
    }
    if (this.mostraZona()) {
      const px = this.defeitos().filter((d) => d.tipo === 'morto' || d.tipo === 'preso');
      if (px.length) {
        const dentro = px.filter((d) => naZonaCentral(d.x, d.y)).length;
        return px.length === 1
          ? `${DICAS[p]} O pixel com defeito está ${dentro ? 'dentro' : 'fora'} da zona central.`
          : `${DICAS[p]} ${dentro} de ${px.length} pixels com defeito estão dentro da zona central.`;
      }
    }
    return DICAS[p];
  });

  protected painel(t: TipoDefeitoTela): boolean {
    return DO_PAINEL[t];
  }

  protected nomeDefeito(t: TipoDefeitoTela): string {
    return t === 'preso' ? `Pixel preso ${this.corPresoD()}` : NOME_DEFEITO[t];
  }

  protected titulo(p: Padrao): string {
    return TITULO_PADRAO[p];
  }

  protected swatch(p: Padrao): string {
    return SWATCH[p];
  }

  // ---------- Interação ----------
  protected trocar(p: Padrao): void {
    this.padrao.set(p);
    this.vistos.update((v) => new Set(v).add(p));
    if (this.pergunta()) this.tentou.set(true);
  }

  protected ligarLupa(z: number): void {
    this.zoom.set(z);
  }

  protected mostrarAchado(i: number): void {
    const d = this.defeitos()[i];
    if (!d) return;
    this.sel.set(i);
    const certo = PADRAO_CERTO[d.tipo];
    if (certo && this.padroes().includes(certo)) this.trocar(certo);
    if (this.usaLupa()) {
      this.zoom.set(d.tipo === 'morto' || d.tipo === 'preso' ? 8 : d.tipo === 'poeira' ? 4 : 0);
      this.lenteManual.set({ x: d.x, y: d.y });
    }
  }

  private mover(e: PointerEvent): void {
    const p = pontoNoSvg(e.currentTarget as SVGSVGElement, e);
    this.lenteManual.set({ x: limitar(p.x, TELA.x, TELA.x + TELA.l), y: limitar(p.y, TELA.y, TELA.y + TELA.a) });
  }

  protected apertou(e: PointerEvent): void {
    if (this.zoom() === 0) return;
    this.arrastando = true;
    (e.currentTarget as SVGSVGElement).setPointerCapture?.(e.pointerId);
    this.mover(e);
  }

  protected moveu(e: PointerEvent): void {
    if (this.zoom() === 0) return;
    if (this.arrastando || e.pointerType === 'mouse') this.mover(e);
  }

  protected soltou(): void {
    this.arrastando = false;
  }

  protected tecla(e: KeyboardEvent): void {
    if (this.zoom() === 0) return;
    const passo = e.shiftKey ? 40 : 10;
    const d: Record<string, [number, number]> = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, -passo], ArrowDown: [0, passo] };
    const v = d[e.key];
    if (!v) return;
    e.preventDefault();
    const l = this.lente();
    this.lenteManual.set({ x: limitar(l.x + v[0], TELA.x, TELA.x + TELA.l), y: limitar(l.y + v[1], TELA.y, TELA.y + TELA.a) });
  }
}
