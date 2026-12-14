import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, signal } from '@angular/core';
import { Cena } from '../../simulacao/cena';
import { Passos } from '../comum/passos';
import { booleano, limitar, lista, novoPrefixo, numero, objeto, texto, umDe } from './comum';

/**
 * Cena "placa-mapa": a controladora CTRL-07 (o mesmo desenho da simulação do lote 2291, 800×560) para mapear a
 * placa. Mostra as regiões e o que procurar em cada uma, anima a ordem de varredura em faixas, deixa passar a lupa
 * de 2×, 4× e 8× (e ver o campo encolher), aponta defeitos e distratores com a vista ampliada de cada um (podendo
 * pedir que a pessoa classifique antes) e sobrepõe as placas de um lote para o defeito repetido aparecer.
 *
 * Formato de `visual:` (YAML da tela):
 *
 * ```yaml
 * visual:
 *   componente: placa-mapa
 *   modo: regioes               # regioes | varredura | lupa | marcas | lote (padrão: regioes)
 *   placa: referencia           # referencia (CTRL-07 sem defeitos) | lote-2291 (placa 4, com os defeitos)
 *                               # padrão: lote-2291 em "marcas", referencia nos outros modos
 *   regioes: [conector, ci, passivos]   # regioes: quais mostrar (padrão: todas). Ids: conector, ci, passivos,
 *                                       # serigrafia, etiqueta, pontos-teste, vias
 *   marcas: [ponte, fluxo]      # marcas/lote: ids prontos (ponte, fria, desalinhado, fluxo, serigrafia, etiqueta) ou
 *                               #   { id, x, y, rotulo, defeito: true|false, texto, classe }
 *   classificar: true           # marcas: a pessoa diz "defeito" ou "não é defeito" antes de ver a explicação
 *   passos: ["...", "..."]      # varredura: narração própria de cada passo (opcional; padrão: a ordem da bancada)
 *   placas:                     # lote: cada placa do lote e as marcas dela
 *     - { n: 1, marcas: [] }
 *     - { n: 2, marcas: [ponte] }
 * ```
 */
export interface DadosPlacaMapa {
  readonly modo?: 'regioes' | 'varredura' | 'lupa' | 'marcas' | 'lote';
  readonly placa?: 'referencia' | 'lote-2291';
  readonly regioes?: readonly string[];
  readonly marcas?: readonly (string | MarcaDados)[];
  readonly classificar?: boolean;
  readonly passos?: readonly string[];
  readonly placas?: readonly { n: number; marcas?: readonly string[] }[];
}

export interface MarcaDados {
  readonly id: string;
  readonly x?: number;
  readonly y?: number;
  readonly rotulo?: string;
  readonly defeito?: boolean;
  readonly classe?: string;
  readonly texto?: string;
}

interface Marca {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly rotulo: string;
  readonly defeito: boolean;
  readonly classe: string;
  readonly texto: string;
}

interface Regiao {
  readonly id: string;
  readonly titulo: string;
  readonly caixas: readonly (readonly [number, number, number, number])[];
  readonly procurar: string;
}

const L = 800, A = 560;

/** Posições do desenho (as mesmas de cena.ts e do gabarito da simulação). */
export const MARCAS_PRONTAS: Record<string, Omit<Marca, 'id'>> = {
  ponte: { x: 556, y: 142, rotulo: 'J4, pinos 3 e 4', defeito: true, classe: 'Ponte de solda',
    texto: 'Solda brilhante fechando o vão entre os pinos 3 e 4: curto entre os dois sinais. Nunca aceitável. Retrabalho.' },
  fria: { x: 272, y: 318, rotulo: 'R12, terminal esquerdo', defeito: true, classe: 'Solda fria',
    texto: 'Opaco, granulado, sem filete: compare com o terminal direito do mesmo R12, que brilha. Retrabalho.' },
  desalinhado: { x: 471, y: 391, rotulo: 'C7', defeito: true, classe: 'Desalinhamento',
    texto: 'Componente girado sobre os pads: mais de 25% do terminal fora do pad. Retrabalho.' },
  fluxo: { x: 178, y: 168, rotulo: 'Ao lado do U2', defeito: false, classe: 'Fluxo no-clean',
    texto: 'Película translúcida de fluxo no-clean: não conduz e foi feita para ficar na placa. Aceitável.' },
  serigrafia: { x: 150, y: 264, rotulo: 'Rótulo do R7', defeito: false, classe: 'Serigrafia',
    texto: 'Impressão um pouco dupla, mas legível. É tinta: o R7 está alinhado com os pads. Aceitável.' },
  etiqueta: { x: 648, y: 470, rotulo: 'Canto inferior direito', defeito: false, classe: 'Etiqueta',
    texto: 'Alguns graus torta, legível e fora de área funcional (não cobre pads nem componentes). Aceitável.' },
};

const REGIOES: readonly Regiao[] = [
  { id: 'conector', titulo: 'Conector J4', caixas: [[486, 92, 136, 66]],
    procurar: 'Pinos lado a lado com passo fino: é onde nasce a ponte de solda. Compare os vãos entre todos os pares de pinos: o vão fechado salta aos olhos.' },
  { id: 'ci', titulo: 'Circuitos integrados (U1, U2)', caixas: [[310, 232, 150, 120], [106, 80, 76, 76]],
    procurar: 'Muitos terminais finos em fila: ponte entre terminais vizinhos e solda insuficiente. Varra a fila inteira com a lupa, terminal por terminal.' },
  { id: 'passivos', titulo: 'Resistores e capacitores SMD', caixas: [[224, 196, 52, 54], [124, 276, 52, 26], [262, 304, 56, 28], [442, 374, 58, 34], [580, 218, 100, 30], [626, 304, 30, 54], [116, 456, 210, 30], [356, 456, 52, 26], [444, 180, 52, 28], [544, 274, 32, 54], [244, 126, 52, 28], [636, 376, 50, 28]],
    procurar: 'Dois terminais por componente: solda fria, desalinhamento e tombstone. Confira os dois lados de cada um e compare com o vizinho igual.' },
  { id: 'serigrafia', titulo: 'Serigrafia', caixas: [[90, 340, 118, 34], [126, 250, 50, 24], [600, 508, 136, 18]],
    procurar: 'Letras e contornos impressos (tinta). Basta estar legível. Nunca use a serigrafia como referência de posição: a referência é o pad.' },
  { id: 'etiqueta', titulo: 'Etiqueta de rastreabilidade', caixas: [[612, 448, 72, 44]],
    procurar: 'Precisa estar legível e fora de área funcional. Torta não reprova; cobrindo pads ou componentes, sim.' },
  { id: 'pontos-teste', titulo: 'Pontos de teste (TP)', caixas: [[82, 206, 46, 58], [698, 316, 46, 28]],
    procurar: 'Onde a ponta de prova do teste elétrico encosta. Precisam estar limpos e sem solda a mais.' },
  { id: 'vias', titulo: 'Vias', caixas: [[110, 330, 20, 20], [690, 270, 20, 20], [410, 410, 20, 20], [590, 410, 20, 20]],
    procurar: 'Furos metalizados que ligam as camadas da placa. São parte do projeto, não defeito.' },
];

/** Faixas da varredura (de cima para baixo), cada uma percorrida da esquerda para a direita. */
const FAIXAS = [30, 155, 280, 405].map((y) => [30, y, 740, 125] as const);

const PASSOS_PADRAO = [
  'Identificação: confira a revisão da placa e o lote na serigrafia e na etiqueta. O critério depende da revisão.',
  'Visão geral, sem lupa: a placa inteira de uma vez. Componente faltando, peça quebrada, placa empenada.',
  'Faixa 1, com lupa de 2× a 4× e a placa inclinada: da esquerda para a direita, como quem lê uma linha.',
  'Faixa 2: volte à esquerda e desça uma faixa. A mesma ordem em toda placa: nada fica sem ser olhado.',
  'Faixa 3: compare cada junta com a vizinha igual. Suspeita? Marque e siga a varredura até o fim.',
  'Faixa 4: a última faixa, até o canto inferior direito.',
  'Confirmação: aumento maior só no ponto suspeito, comparando com a junta vizinha e com o critério.',
  'Decisão e registro: só depois de varrer a placa inteira. Parar no primeiro defeito deixa o segundo passar.',
];

const TEXTO_ZOOM: Record<number, string> = {
  2: '2×: campo largo. Você vê um grupo de componentes e compara vizinhos. Bom para a varredura.',
  4: '4×: ainda cabe a junta vizinha. Bom para varrer as soldas de perto.',
  8: '8×: só uma junta no campo. Use para confirmar uma suspeita: varrer assim é lento, cansa e faz junta normal parecer defeito.',
};

@Component({
  selector: 'td-vz-placa-mapa',
  imports: [Cena, Passos],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz pm">
      <div class="vz-cab">
        <span class="vz-cab-titulo">CTRL-07 rev. C · {{ modo() === 'lote' ? 'lote 2291, ' + placas().length + ' placas' : referencia() ? 'placa sem defeitos (referência)' : 'lote 2291, placa 4' }}</span>
        @if (modo() === 'lupa') {
          <span class="vz-seg pm-cab-ctl" role="group" aria-label="Aumento da lupa">
            @for (z of zooms; track z) {
              <button type="button" [attr.aria-pressed]="zoom() === z" (click)="zoom.set(z)">{{ z }}×</button>
            }
          </span>
        }
        @if (modo() === 'lote') {
          <span class="vz-seg pm-cab-ctl" role="group" aria-label="Placas do lote">
            @for (p of placas(); track p.n) {
              <button type="button" [attr.aria-pressed]="placaSel() === p.n" (click)="placaSel.set(p.n)">{{ p.n }}</button>
            }
            <button type="button" [attr.aria-pressed]="placaSel() === 0" (click)="placaSel.set(0)">Lote todo</button>
          </span>
        }
      </div>

      @if (modo() === 'regioes') {
        <div class="pm-chips" role="group" aria-label="Regiões da placa">
          @for (r of regioes(); track r.id) {
            <button type="button" class="vz-chip" [class.acento]="regiaoSel() === r.id" [attr.aria-pressed]="regiaoSel() === r.id" (click)="regiaoSel.set(r.id)">{{ r.titulo }}</button>
          }
        </div>
      }

      <div class="vz-palco pm-palco" [class.pm-com-inset]="inset()">
        <div class="pm-placa" [style.aspect-ratio]="'800 / 560'" role="img" [attr.aria-label]="descricao()"
          (pointermove)="moveu($event)" (pointerdown)="moveu($event)" tabindex="0" (keydown)="tecla($event)">
          <td-cena cenario="placa" [largura]="800" [altura]="560" [semDefeitos]="referencia()" [prefixo]="prefixo + 'p-'" />

          <svg class="pm-over" viewBox="0 0 800 560" aria-hidden="true" focusable="false">
            @if (escurecer(); as cx) {
              <defs>
                <mask [attr.id]="prefixo + 'mask'">
                  <rect width="800" height="560" fill="#fff" />
                  @for (c of cx; track $index) { <rect [attr.x]="c[0]" [attr.y]="c[1]" [attr.width]="c[2]" [attr.height]="c[3]" rx="6" fill="#000" /> }
                </mask>
              </defs>
              <rect width="800" height="560" fill="#05080b" opacity=".58" [attr.mask]="'url(#' + prefixo + 'mask)'" />
              @for (c of cx; track $index) {
                <rect [attr.x]="c[0]" [attr.y]="c[1]" [attr.width]="c[2]" [attr.height]="c[3]" rx="6" class="pm-caixa" />
              }
            }
            @if (modo() === 'varredura') {
              @if (faixaAtual(); as f) {
                <rect [attr.x]="f[0]" [attr.y]="f[1]" [attr.width]="f[2]" [attr.height]="f[3]" class="pm-faixa" />
                <path [attr.d]="'M' + (f[0] + 20) + ' ' + (f[1] + f[3] / 2) + ' H' + (f[0] + f[2] - 24)" class="pm-seta" />
                <path [attr.d]="'M' + (f[0] + f[2] - 34) + ' ' + (f[1] + f[3] / 2 - 10) + ' l12 10 l-12 10'" class="pm-seta" />
                <rect [attr.y]="f[1] + 12" width="150" [attr.height]="f[3] - 24" rx="10" class="pm-campo" [class.pm-anda]="!reduzido"
                  [attr.x]="f[0] + 10" />
              }
              @for (f of faixasFeitas(); track $index) {
                <rect [attr.x]="f[0]" [attr.y]="f[1]" [attr.width]="f[2]" [attr.height]="f[3]" class="pm-feita" />
              }
              @if (passo() === 1) {
                <rect x="30" y="30" width="740" height="500" rx="16" class="pm-caixa" />
              }
            }
            @if (modo() === 'lupa' && lente(); as l) {
              <rect [attr.x]="l.x - campo() / 2" [attr.y]="l.y - campo() / 2" [attr.width]="campo()" [attr.height]="campo()" rx="6" class="pm-campo-l" />
            }
          </svg>

          @for (m of marcasVisiveis(); track m.chave) {
            <button type="button" class="pm-pino" [class.on]="marcaSel() === m.chave"
              [attr.data-tipo]="estadoMarca(m)"
              [style.left.%]="(m.x / 800) * 100" [style.top.%]="(m.y / 560) * 100"
              (click)="escolher(m.chave)" (pointerdown)="$event.stopPropagation()"
              [attr.aria-label]="'Ponto ' + m.n + ': ' + m.rotulo + (revelada(m.chave) ? ', ' + m.classe : '')"
              [attr.aria-pressed]="marcaSel() === m.chave">
              {{ m.cont > 1 ? '×' + m.cont : m.n }}
            </button>
          }

          @if (modo() === 'lupa' && lente(); as l) {
            <div class="pm-lupa" [style.left.%]="(l.x / 800) * 100" [style.top.%]="(l.y / 560) * 100" aria-hidden="true">
              <td-cena cenario="placa" [largura]="800" [altura]="560" [semDefeitos]="referencia()" [prefixo]="prefixo + 'l-'"
                [recorte]="[l.x - campo() / 2, l.y - campo() / 2, campo(), campo()]" />
              <span class="pm-lupa-z tnum">{{ zoom() }}×</span>
            </div>
          }
        </div>

        @if (inset(); as r) {
          <div class="pm-inset">
            <div class="pm-inset-vista" aria-hidden="true">
              <td-cena cenario="placa" [largura]="800" [altura]="560" [semDefeitos]="referencia() && modo() !== 'lote'" [prefixo]="prefixo + 'i-'" [recorte]="r.caixa" />
              <span class="pm-lupa-z tnum">{{ r.zoom }}</span>
            </div>
            <p class="pm-inset-t"><strong>{{ r.titulo }}</strong> {{ r.sub }}</p>
          </div>
        }
      </div>

      @if (modo() === 'varredura') {
        <td-vz-passos [total]="passosTexto().length" [(atual)]="passo" [legenda]="passosTexto()[passo()]" />
      }

      @if (perguntaAberta(); as m) {
        <div class="pm-classifica" role="group" [attr.aria-label]="'Classifique o ponto ' + m.n">
          <span>Ponto {{ m.n }}, {{ m.rotulo }}: é defeito?</span>
          <button type="button" class="btn btn-sm" (click)="classificar(m.chave, true)">Defeito</button>
          <button type="button" class="btn btn-sm" (click)="classificar(m.chave, false)">Não é defeito</button>
        </div>
      }

      @if (explicacao(); as e) {
        <p class="vz-explica" [class.ok]="e.tom === 'ok'" [class.risco]="e.tom === 'risco'" [class.aviso]="e.tom === 'aviso'" aria-live="polite">
          @if (e.forte) { <strong>{{ e.forte }}</strong> }
          {{ e.texto }}
        </p>
      }
    </figure>
  `,
  styles: `
    :host { display: block; }
    .pm-cab-ctl { margin-left: auto; }
    .pm-chips { display: flex; flex-wrap: wrap; gap: 6px; padding: 12px 16px 0; }
    .pm-chips .vz-chip { cursor: pointer; font: inherit; font-size: var(--t-12); font-weight: 600; padding: 6px 11px; }
    .pm-chips .vz-chip:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .pm-palco { display: grid; gap: 12px; }
    .pm-com-inset { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); align-items: start; }
    .pm-placa { position: relative; width: 100%; border-radius: 12px; overflow: hidden; touch-action: none; }
    .pm-placa:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .pm-placa td-cena, .pm-placa ::ng-deep .ins-svg { display: block; width: 100%; height: 100%; }
    .pm-over { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
    .pm-caixa { fill: none; stroke: #ffd166; stroke-width: 3; }
    .pm-faixa { fill: rgba(255, 209, 102, .10); stroke: #ffd166; stroke-width: 2.5; stroke-dasharray: 8 6; }
    .pm-feita { fill: rgba(61, 214, 140, .10); stroke: none; }
    .pm-seta { fill: none; stroke: #ffd166; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; opacity: .9; }
    .pm-campo { fill: rgba(255, 255, 255, .12); stroke: #fff; stroke-width: 2; }
    .pm-anda { animation: pm-anda 3.2s var(--ease) infinite; }
    @keyframes pm-anda { 0% { transform: translateX(0); } 85%, 100% { transform: translateX(560px); } }
    .pm-campo-l { fill: none; stroke: #fff; stroke-width: 2; stroke-dasharray: 6 4; }
    .pm-pino { position: absolute; transform: translate(-50%, -50%); min-width: 30px; height: 30px; padding: 0 6px; border-radius: 15px;
      border: 2px solid #fff; background: #1f2937; color: #fff; font: 700 13px var(--f-ui); cursor: pointer; box-shadow: 0 2px 6px rgba(0,0,0,.5); z-index: 2; }
    .pm-pino[data-tipo="defeito"] { background: #d12f2f; }
    .pm-pino[data-tipo="distrator"] { background: #b26b00; }
    .pm-pino[data-tipo="acerto"] { background: #138a52; }
    .pm-pino.on { outline: 3px solid #ffd166; outline-offset: 2px; }
    .pm-pino:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
    .pm-lupa { position: absolute; width: 30%; aspect-ratio: 1; transform: translate(-50%, -50%); border-radius: 50%; overflow: hidden;
      border: 3px solid #e9edf2; box-shadow: 0 4px 14px rgba(0,0,0,.55); pointer-events: none; background: #1d2731; z-index: 3; }
    .pm-lupa td-cena, .pm-inset-vista td-cena { display: block; width: 100%; height: 100%; }
    .pm-lupa-z { position: absolute; right: 10%; bottom: 8%; font: 700 13px var(--f-mono); color: #fff; text-shadow: 0 1px 3px #000; }
    .pm-inset { display: flex; flex-direction: column; gap: 8px; }
    .pm-inset-vista { position: relative; aspect-ratio: 1; border-radius: 12px; overflow: hidden; border: 2px solid var(--line-strong); background: #1d2731; }
    .pm-inset-t { margin: 0; font-size: var(--t-13); color: var(--ink-2); line-height: 1.45; }
    .pm-inset-t strong { color: var(--ink); display: block; font-size: var(--t-14); }
    .pm-classifica { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 12px 16px 0; font-size: var(--t-14); }
    .pm-classifica span { flex: 1 1 200px; }
    @media (max-width: 640px) {
      .pm-com-inset { grid-template-columns: 1fr; }
      .pm-inset { flex-direction: row; align-items: center; }
      .pm-inset-vista { width: 42%; flex: none; }
      .pm-pino { min-width: 26px; height: 26px; font-size: 12px; }
    }
    @media (prefers-reduced-motion: reduce) { .pm-anda { animation: none; } }
  `,
})
export default class PlacaMapa {
  readonly dados = input.required<DadosPlacaMapa>();

  protected readonly prefixo = novoPrefixo('pm');
  protected readonly zooms = [2, 4, 8];
  protected readonly reduzido = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  protected readonly modo = computed(() => umDe(this.dados().modo, ['regioes', 'varredura', 'lupa', 'marcas', 'lote'] as const, 'regioes'));
  protected readonly referencia = computed(() => {
    const p = this.dados().placa;
    if (p === 'referencia') return true;
    if (p === 'lote-2291') return false;
    return this.modo() !== 'marcas';
  });

  protected readonly regioes = computed(() => {
    const ids = lista(this.dados().regioes).filter((x): x is string => typeof x === 'string');
    const r = ids.length ? REGIOES.filter((x) => ids.includes(x.id)) : REGIOES;
    return r.length ? r : REGIOES;
  });
  protected readonly regiaoSel = linkedSignal(() => this.regioes()[0]?.id ?? '');

  private marcaDe(item: unknown): Marca | null {
    const o = typeof item === 'string' ? { id: item } : objeto(item);
    const id = texto(o['id']);
    if (!id) return null;
    const base = MARCAS_PRONTAS[id];
    const x = numero(o['x'], base?.x ?? NaN, 30, 770);
    const y = numero(o['y'], base?.y ?? NaN, 30, 530);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return {
      id, x, y,
      rotulo: texto(o['rotulo'], base?.rotulo ?? id),
      defeito: booleano(o['defeito'], base?.defeito ?? true),
      classe: texto(o['classe'], base?.classe ?? ''),
      texto: texto(o['texto'], base?.texto ?? ''),
    };
  }

  protected readonly marcas = computed<Marca[]>(() => {
    const bruto = this.dados().marcas;
    const itens = Array.isArray(bruto) ? lista(bruto) : this.modo() === 'marcas' ? Object.keys(MARCAS_PRONTAS) : [];
    return itens.map((i) => this.marcaDe(i)).filter((m): m is Marca => !!m).slice(0, 12);
  });

  protected readonly placas = computed(() =>
    lista(this.dados().placas).map((p, i) => {
      const o = objeto(p);
      return { n: Math.round(numero(o['n'], i + 1, 1, 99)), marcas: lista(o['marcas']).map((m) => this.marcaDe(m)).filter((m): m is Marca => !!m) };
    }).slice(0, 10));
  /** Placa do lote em foco (0 = o lote todo sobreposto). */
  protected readonly placaSel = signal(0);

  protected readonly classifica = computed(() => this.modo() === 'marcas' && booleano(this.dados().classificar, false));
  protected readonly marcaSel = signal<string | null>(null);
  private readonly respostas = signal<Record<string, boolean>>({});

  /** Marcas na placa, com número e (no lote todo) quantas placas repetem o mesmo ponto. */
  protected readonly marcasVisiveis = computed(() => {
    if (this.modo() === 'marcas') return this.marcas().map((m, i) => ({ ...m, n: i + 1, chave: m.id, cont: 1 }));
    if (this.modo() !== 'lote') return [];
    const sel = this.placaSel();
    const fonte = sel ? this.placas().filter((p) => p.n === sel) : this.placas();
    const mapa = new Map<string, Marca & { n: number; chave: string; cont: number }>();
    let n = 0;
    for (const p of fonte) for (const m of p.marcas) {
      const ja = mapa.get(m.id);
      if (ja) mapa.set(m.id, { ...ja, cont: ja.cont + 1 });
      else mapa.set(m.id, { ...m, n: ++n, chave: m.id, cont: 1 });
    }
    return [...mapa.values()];
  });

  protected readonly passosTexto = computed(() => {
    const p = lista(this.dados().passos).filter((x): x is string => typeof x === 'string' && !!x.trim());
    return p.length === PASSOS_PADRAO.length ? p : PASSOS_PADRAO;
  });
  protected readonly passo = signal(0);
  protected readonly faixaAtual = computed(() => {
    const p = this.passo();
    return p >= 2 && p <= 5 ? FAIXAS[p - 2] : null;
  });
  protected readonly faixasFeitas = computed(() => {
    const p = this.passo();
    return FAIXAS.slice(0, Math.max(0, Math.min(4, p - 2)));
  });

  protected readonly zoom = signal(4);
  private readonly lenteManual = signal<{ x: number; y: number } | null>(null);
  protected readonly lente = computed(() => (this.modo() === 'lupa' ? this.lenteManual() ?? { x: 384, y: 290 } : null));
  /** Lado do campo que cabe na lupa: a lupa tem 30% da largura da placa. */
  protected readonly campo = computed(() => (L * 0.3) / this.zoom());

  /** Áreas iluminadas (o resto escurece): a região escolhida, ou na varredura a identificação e a confirmação. */
  protected readonly escurecer = computed<(readonly [number, number, number, number])[] | null>(() => {
    if (this.modo() === 'regioes') return [...(this.regioes().find((r) => r.id === this.regiaoSel())?.caixas ?? [])];
    if (this.modo() === 'varredura') {
      const p = this.passo();
      if (p === 0) return [[90, 340, 118, 34], [600, 508, 136, 18], [612, 448, 72, 44]];
      if (p === 6) return [[248, 300, 84, 36], [200, 300, 52, 36]];
      if (p === 7) return [[30, 30, 740, 500]];
    }
    return null;
  });

  /** Vista ampliada ao lado: a região escolhida ou a marca escolhida. */
  protected readonly inset = computed<{ caixa: number[]; titulo: string; sub: string; zoom: string } | null>(() => {
    const m = this.modo();
    if (m === 'regioes') {
      const r = this.regioes().find((x) => x.id === this.regiaoSel());
      if (!r) return null;
      const c = r.caixas[0];
      const lado = Math.max(c[2], c[3]) + 40;
      return { caixa: [c[0] + c[2] / 2 - lado / 2, c[1] + c[3] / 2 - lado / 2, lado, lado], titulo: r.titulo, sub: 'vista ampliada', zoom: `${Math.round(L / lado)}×` };
    }
    if (m === 'marcas' || m === 'lote') {
      const v = this.marcasVisiveis();
      const k = v.find((x) => x.chave === this.marcaSel()) ?? (m === 'lote' ? v.slice().sort((a, b) => b.cont - a.cont)[0] : v[0]);
      if (!k) return null;
      const lado = 110;
      const fechada = this.classifica() && !this.revelada(k.chave);
      return {
        caixa: [k.x - lado / 2, k.y - lado / 2, lado, lado],
        titulo: `Ponto ${k.n}: ${k.rotulo}`,
        sub: fechada ? 'Olhe a vista ampliada e diga se é defeito.' : `${k.classe}${k.cont > 1 ? ` · em ${k.cont} placas` : ''}`,
        zoom: `${Math.round(L / lado)}×`,
      };
    }
    return null;
  });

  /** Exercício só quando a tela pede a classificação: classificar todas as marcas visíveis. */
  readonly exercicioConcluido = computed<boolean | null>(() => (this.classifica() ? this.marcasVisiveis().every((m) => this.revelada(m.chave)) : null));

  protected readonly perguntaAberta = computed(() => {
    if (!this.classifica()) return null;
    const v = this.marcasVisiveis();
    const k = v.find((x) => x.chave === this.marcaSel()) ?? v[0];
    return k && !this.revelada(k.chave) ? k : null;
  });

  protected revelada(chave: string): boolean {
    return !this.classifica() || chave in this.respostas();
  }

  protected estadoMarca(m: Marca & { chave: string }): string {
    if (this.modo() === 'lote') return 'defeito';
    if (!this.revelada(m.chave)) return 'aberta';
    if (this.classifica()) return this.respostas()[m.chave] === m.defeito ? 'acerto' : m.defeito ? 'defeito' : 'distrator';
    return m.defeito ? 'defeito' : 'distrator';
  }

  protected readonly explicacao = computed<{ forte: string; texto: string; tom: string } | null>(() => {
    const m = this.modo();
    if (m === 'regioes') {
      const r = this.regioes().find((x) => x.id === this.regiaoSel());
      return r ? { forte: r.titulo + ':', texto: r.procurar, tom: '' } : null;
    }
    if (m === 'lupa') return { forte: '', texto: TEXTO_ZOOM[this.zoom()] ?? '', tom: this.zoom() === 8 ? 'aviso' : '' };
    if (m === 'marcas' || m === 'lote') {
      const v = this.marcasVisiveis();
      if (m === 'lote') {
        const sel = this.placaSel();
        const p = this.placas().find((x) => x.n === sel);
        if (sel && p) return { forte: `Placa ${sel}:`, texto: p.marcas.length ? p.marcas.map((x) => `${x.classe} (${x.rotulo})`).join('; ') + '.' : 'nenhum defeito. Aceitável.', tom: p.marcas.length ? 'risco' : 'ok' };
        const rep = v.filter((x) => x.cont > 1).sort((a, b) => b.cont - a.cont)[0];
        return rep
          ? { forte: `${rep.cont} de ${this.placas().length} placas`, texto: `com ${rep.classe.toLowerCase()} no mesmo ponto (${rep.rotulo}). Defeito repetido no mesmo lugar aponta para uma causa no processo, não para azar.`, tom: 'aviso' }
          : { forte: '', texto: 'Toque numa placa para ver os defeitos dela, ou veja o lote todo sobreposto.', tom: '' };
      }
      const k = v.find((x) => x.chave === this.marcaSel());
      if (!k) return { forte: '', texto: this.classifica() ? 'Toque em cada ponto numerado, olhe a vista ampliada e diga se é defeito.' : 'Toque em cada ponto numerado para ver o que ele é e por quê.', tom: '' };
      if (!this.revelada(k.chave)) return null;
      const disse = this.respostas()[k.chave];
      const certo = disse === undefined || disse === k.defeito;
      const forte = this.classifica() ? (certo ? 'Isso.' : k.defeito ? 'Era defeito.' : 'Não era defeito.') : `${k.classe}:`;
      return { forte, texto: this.classifica() ? `${k.classe}: ${k.texto}` : k.texto, tom: this.classifica() ? (certo ? 'ok' : 'risco') : k.defeito ? 'risco' : 'aviso' };
    }
    return null;
  });

  protected readonly descricao = computed(() => {
    const base = `Placa controladora CTRL-07 revisão C, ${this.referencia() ? 'placa de referência, sem defeitos' : 'placa 4 do lote 2291'}: conector J4 no alto à direita, CI U1 no centro, U2 no alto à esquerda, resistores e capacitores SMD, pontos de teste e etiqueta no canto inferior direito.`;
    const m = this.modo();
    if (m === 'regioes') return `${base} Região em destaque: ${this.regioes().find((r) => r.id === this.regiaoSel())?.titulo ?? ''}.`;
    if (m === 'varredura') return `${base} Passo ${this.passo() + 1}: ${this.passosTexto()[this.passo()]}`;
    if (m === 'lupa') return `${base} Lupa de ${this.zoom()}×. Arraste ou use as setas para mover.`;
    return `${base} ${this.marcasVisiveis().length} pontos numerados.`;
  });

  // ---------- Interação ----------
  protected escolher(chave: string): void {
    this.marcaSel.set(chave);
  }

  protected classificar(chave: string, defeito: boolean): void {
    this.respostas.update((r) => ({ ...r, [chave]: defeito }));
    this.marcaSel.set(chave);
  }

  protected moveu(e: PointerEvent): void {
    if (this.modo() !== 'lupa') return;
    if (e.type === 'pointermove' && e.pointerType !== 'mouse' && e.buttons === 0) return;
    const el = e.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    this.lenteManual.set({ x: limitar(((e.clientX - r.left) / r.width) * L, 30, 770), y: limitar(((e.clientY - r.top) / r.height) * A, 30, 530) });
  }

  protected tecla(e: KeyboardEvent): void {
    if (this.modo() !== 'lupa') return;
    const passo = e.shiftKey ? 50 : 15;
    const d: Record<string, [number, number]> = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, -passo], ArrowDown: [0, passo] };
    const v = d[e.key];
    if (!v) return;
    e.preventDefault();
    const l = this.lente() ?? { x: 400, y: 280 };
    this.lenteManual.set({ x: limitar(l.x + v[0], 30, 770), y: limitar(l.y + v[1], 30, 530) });
  }
}
