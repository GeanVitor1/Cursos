import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { Icone } from '../../../shared/icone';
import { CodigoSql } from './codigo-sql';
import { numero } from './dados';
import { milhar } from './estrutura';
import {
  type Desenho, NO_A, NO_L, type Operador, type Plano, desenhar, estimativaErrada, explicar, ficha, lerPlanos, maisCaro,
} from './plano-logica';

/**
 * Cena "sql-plano": o plano de execução desenhado como no SSMS. Cada operador é uma caixa com o símbolo, o nome, o
 * índice e a barra de custo (%); as setas levam as linhas da direita (quem lê os dados) para a esquerda (o SELECT),
 * com espessura pelas linhas que passam e um fluxo andando no sentido dos dados. O operador mais caro pulsa. Tocar
 * num operador explica o que ele faz, de que é sinal e se a estimativa de linhas errou. Com dois planos, o modo
 * "lado a lado" compara antes e depois (do índice, do INCLUDE, do filtro reescrito), com as páginas lidas.
 *
 * ```yaml
 * visual:
 *   componente: sql-plano
 *   planos:                               # obrigatório: um ou mais planos
 *     - titulo: Antes do INCLUDE
 *       consulta: SELECT DataPedido, ValorTotal FROM Pedidos WHERE ClienteId = 2;   # opcional
 *       leituras: 61300                   # opcional: páginas lidas (STATISTICS IO)
 *       tempo: 1,9 s                      # opcional
 *       nota: texto curto sobre o plano   # opcional
 *       operadores:                       # a raiz (o SELECT) e os filhos, da esquerda para a direita
 *         op: SELECT
 *         filhos:
 *           - op: Nested Loops
 *             custo: 2                    # % do plano
 *             linhas: 20000               # linhas que saem (a espessura da seta)
 *             filhos:
 *               - { op: Index Seek, objeto: IX_Pedidos_ClienteId, custo: 3, linhas: 20000 }
 *               - { op: Key Lookup, objeto: PK_Pedidos, custo: 95, linhas: 20000, estimadas: 12, colunas: [DataPedido, ValorTotal] }
 *         # um filho também pode ser só texto: "Index Seek (IX_Pedidos_DataPedido)"
 *   inicio: comparar                      # opcional: comparar (padrão com 2 planos) ou o número do plano (1, 2...)
 * ```
 */
interface PlanoVisto {
  readonly i: number;
  readonly p: Plano;
  readonly d: Desenho;
  readonly caro: Operador | null;
}

@Component({
  selector: 'td-vz-sql-plano',
  imports: [Icone, CodigoSql],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vz">
      <div class="vz-cab">
        <td-icone nome="activity" [tamanho]="16" />
        <span class="vz-cab-titulo">Plano de execução</span>
        <span class="vzp-esp"></span>
        @if (planos().length > 1) {
          <div class="vz-seg" role="group" aria-label="Qual plano ver">
            @for (p of planos(); track $index) {
              <button type="button" [attr.aria-pressed]="vista() === $index" (click)="ver($index)">{{ p.titulo }}</button>
            }
            <button type="button" [attr.aria-pressed]="vista() === 'comparar'" (click)="ver('comparar')">Lado a lado</button>
          </div>
        }
      </div>

      <div class="vz-palco vzp-palco" [class.comparar]="vista() === 'comparar'">
        @if (!planos().length) {
          <p class="callout callout-warn">Nenhum plano com operadores nos dados da cena.</p>
        }
        @for (v of mostrados(); track v.i) {
          <section class="vzp-plano" [attr.aria-label]="'Plano: ' + v.p.titulo">
            <header class="vzp-cab">
              <strong>{{ v.p.titulo }}</strong>
              @if (v.p.leituras !== undefined) {
                <span class="vz-chip" [class.ok]="melhor() === v.i" [class.risco]="pior() === v.i">{{ milhar(v.p.leituras) }} páginas lidas</span>
              }
              @if (v.p.tempo) {
                <span class="vz-chip"><td-icone nome="clock" [tamanho]="12" />{{ v.p.tempo }}</span>
              }
            </header>
            @if (v.p.consulta) {
              <td-vz-codigo-sql [sql]="v.p.consulta" />
            }
            <div class="vzp-rolagem">
              <svg [attr.viewBox]="'-16 -26 ' + (v.d.largura + 34) + ' ' + (v.d.altura + 40)" class="vzp-svg"
                [style.min-width.px]="(v.d.largura + 34) * 0.62" [style.max-width.px]="(v.d.largura + 34) * 1.15"
                role="group" [attr.aria-label]="'Árvore de operadores do plano ' + v.p.titulo + '. Leia da direita para a esquerda.'">
                <defs>
                  <marker [attr.id]="'vzp-seta-' + uid + '-' + v.i" viewBox="0 0 10 10" refX="2" refY="5" markerWidth="11" markerHeight="11"
                    markerUnits="userSpaceOnUse" orient="auto">
                    <path d="M10 0 L0 5 L10 10 z" class="vzp-ponta" />
                  </marker>
                </defs>
                @for (s of v.d.setas; track s.de) {
                  <path [attr.d]="s.d" class="vzp-seta" [attr.stroke-width]="s.largura" [attr.marker-end]="'url(#vzp-seta-' + uid + '-' + v.i + ')'"
                    [class.on]="ligada(v.i, s.de, s.para)" />
                  @if (s.largura > 3) {
                    <path [attr.d]="s.d" class="vzp-fluxo" [attr.stroke-width]="s.largura - 2" />
                  }
                  @if (s.linhas !== undefined) {
                    <text [attr.x]="s.rx" [attr.y]="s.ry" text-anchor="end" class="vzp-linhas">{{ milhar(s.linhas) }}</text>
                  }
                }
                @for (n of v.d.nos; track n.o.id) {
                  <g [class]="'vzp-no ' + tom(n.o)" [class.sel]="eSel(v.i, n.o)" [class.vz-quente]="v.caro === n.o && !temSel()"
                    tabindex="0" role="button" [attr.aria-pressed]="eSel(v.i, n.o)" [attr.aria-label]="rotuloNo(n.o)"
                    (click)="escolher(v.i, n.o)" (keydown.enter)="escolher(v.i, n.o)" (keydown.space)="$event.preventDefault(); escolher(v.i, n.o)">
                    <rect [attr.x]="n.x" [attr.y]="n.y" [attr.width]="noL" [attr.height]="noA" rx="10" class="vzp-caixa" />
                    <g [attr.transform]="'translate(' + (n.x + 10) + ' ' + (n.y + 10) + ')'" class="vzp-glifo">
                      <rect width="28" height="28" rx="7" class="vzp-glifo-fundo" />
                      @switch (glifo(n.o)) {
                        @case ('select') { <path d="M7 8 h14 M7 14 h14 M7 20 h9" /> }
                        @case ('seek') { <circle cx="14" cy="7" r="3" /><path d="M14 10 v11 M9 16 l5 5 l5 -5" /> }
                        @case ('scan') { <path d="M5 8 h18 M5 14 h18 M5 20 h18 M19 5 l4 3 l-4 3" /> }
                        @case ('lookup') { <circle cx="10" cy="14" r="4.5" /><path d="M14.5 14 h9 M20 14 v4 M23 14 v3" /> }
                        @case ('loop') { <path d="M8 18 a6 6 0 1 1 12 0 M17 15 l3 3 l3 -3" /><path d="M6 22 h16" /> }
                        @case ('hash') { <path d="M11 5 l-2 18 M19 5 l-2 18 M6 11 h17 M5 17 h17" /> }
                        @case ('merge') { <path d="M5 7 q8 0 9 7 q1 7 9 7 M5 21 q8 0 9 -7" /> }
                        @case ('sort') { <path d="M6 21 v-4 M11 21 v-8 M16 21 v-11 M21 21 v-15" /> }
                        @case ('soma') { <path d="M20 6 h-12 l7 8 l-7 8 h12" /> }
                        @case ('filtro') { <path d="M5 6 h18 l-7 8 v7 l-4 2 v-9 z" /> }
                        @case ('top') { <path d="M6 7 h16 M14 7 v15 M9 13 l5 -6 l5 6" /> }
                        @default { <path d="M8 20 l4 -12 M12 15 h5 M17 11 l5 9 M22 11 l-5 9" /> }
                      }
                    </g>
                    @for (l of nomeEm(n.o.op); track $index) {
                      <text [attr.x]="n.x + 46" [attr.y]="n.y + 22 + $index * 14" class="vzp-nome">{{ l }}</text>
                    }
                    @if (n.o.objeto) {
                      <text [attr.x]="n.x + 10" [attr.y]="n.y + 56" class="vzp-obj">{{ curto(n.o.objeto, n.o.custo !== undefined) }}</text>
                    }
                    @if (n.o.custo !== undefined) {
                      <rect [attr.x]="n.x + 10" [attr.y]="n.y + noA - 13" [attr.width]="noL - 20" height="5" rx="2.5" class="vzp-custo-fundo" />
                      <rect [attr.x]="n.x + 10" [attr.y]="n.y + noA - 13" [attr.width]="largCusto(n.o.custo)" height="5" rx="2.5" class="vzp-custo" />
                      <text [attr.x]="n.x + noL - 10" [attr.y]="n.y + 56" text-anchor="end" class="vzp-pct">{{ n.o.custo }}%</text>
                    }
                    @if (errou(n.o)) {
                      <g class="vzp-alerta"><circle [attr.cx]="n.x + noL - 2" [attr.cy]="n.y + 2" r="9" /><text [attr.x]="n.x + noL - 2" [attr.y]="n.y + 6.5" text-anchor="middle">!</text></g>
                    }
                  </g>
                }
              </svg>
            </div>
            @if (v.p.nota) {
              <p class="vzp-nota">{{ v.p.nota }}</p>
            }
          </section>
        }
        @if (comparacao(); as c) {
          <p class="vzp-comparacao"><td-icone nome="trending-up" [tamanho]="15" /> {{ c }}</p>
        }
        <p class="vzp-sentido" aria-hidden="true"><span>SELECT</span> ◀━━ os dados correm da direita para a esquerda ━━ <span>leitura</span></p>
      </div>

      <p class="vz-explica" [class.aviso]="tomSel() === 'atencao'" [class.ok]="tomSel() === 'bom'" aria-live="polite">{{ explicacao() }}</p>
    </div>
  `,
  styles: `
    .vzp-esp { flex: 1; }
    .vzp-palco { display: grid; gap: 14px; }
    .vzp-palco.comparar { grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr)); }
    .vzp-palco.comparar .vzp-comparacao, .vzp-palco.comparar .vzp-sentido { grid-column: 1 / -1; }
    .vzp-plano { display: grid; gap: 8px; align-content: start; min-width: 0; }
    .vzp-cab { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .vzp-cab strong { font-size: var(--t-14); margin-right: auto; }
    .vzp-rolagem { overflow-x: auto; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); padding: 6px 4px; }
    .vzp-svg { display: block; width: 100%; height: auto; margin: 0 auto; overflow: visible; }
    .vzp-seta { fill: none; stroke: var(--ink-3); stroke-linejoin: round; opacity: .55; transition: stroke var(--dur), opacity var(--dur); }
    .vzp-seta.on { stroke: var(--accent); opacity: .9; }
    .vzp-ponta { fill: var(--ink-3); }
    .vzp-fluxo { fill: none; stroke: var(--surface); stroke-opacity: .7; stroke-dasharray: 2 14; animation: vzp-flui 1s linear infinite; stroke-linecap: round; }
    @keyframes vzp-flui { to { stroke-dashoffset: -32; } }
    .vzp-linhas { font-size: 11px; font-weight: 700; fill: var(--ink-2); font-variant-numeric: tabular-nums; }
    .vzp-no { cursor: pointer; outline: none; }
    .vzp-caixa { fill: var(--surface); stroke: var(--line-strong); stroke-width: 1.4; transition: stroke var(--dur-fast), fill var(--dur-fast); }
    .vzp-no:hover .vzp-caixa { stroke: var(--accent); }
    .vzp-no:focus-visible .vzp-caixa { stroke: var(--accent); stroke-width: 3; }
    .vzp-no.sel .vzp-caixa { stroke: var(--accent); stroke-width: 3; fill: var(--accent-soft); }
    .vzp-glifo path, .vzp-glifo circle { fill: none; stroke: var(--ink-2); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
    .vzp-glifo-fundo { fill: var(--surface-2); stroke: none !important; }
    .vzp-no.bom .vzp-glifo-fundo { fill: var(--ok-soft); }
    .vzp-no.bom .vzp-glifo path, .vzp-no.bom .vzp-glifo circle { stroke: var(--ok-ink); }
    .vzp-no.atencao .vzp-glifo-fundo { fill: var(--warn-soft); }
    .vzp-no.atencao .vzp-glifo path, .vzp-no.atencao .vzp-glifo circle { stroke: var(--warn-ink); }
    .vzp-nome { font-size: 12px; font-weight: 700; fill: var(--ink); }
    .vzp-obj { font-size: 10px; fill: var(--ink-3); font-family: var(--f-mono); }
    .vzp-pct { font-size: 11px; font-weight: 800; fill: var(--ink-2); }
    .vzp-custo-fundo { fill: var(--surface-3); }
    .vzp-custo { fill: var(--accent); }
    .vzp-no.atencao .vzp-custo { fill: var(--warn); }
    .vzp-alerta circle { fill: var(--risk-ink); }
    .vzp-alerta text { fill: #fff; font-size: 12px; font-weight: 800; }
    .vzp-nota { margin: 0; font-size: var(--t-13); color: var(--ink-2); }
    .vzp-comparacao { margin: 0; display: flex; gap: 8px; align-items: center; padding: 8px 12px; border-radius: 10px; background: var(--ok-soft); color: var(--ok-ink); font-weight: 600; font-size: var(--t-13); }
    .vzp-sentido { margin: 0; font-size: var(--t-12); color: var(--ink-3); text-align: center; letter-spacing: .02em; }
    .vzp-sentido span { font-weight: 700; color: var(--ink-2); }
    @media (prefers-reduced-motion: reduce) { .vzp-fluxo { animation: none; display: none; } }
  `,
})
export default class SqlPlano {
  readonly dados = input.required<Record<string, unknown>>();

  private static seq = 0;
  protected readonly uid = ++SqlPlano.seq;
  protected readonly noL = NO_L;
  protected readonly noA = NO_A;
  protected readonly milhar = milhar;

  protected readonly planos = computed(() => lerPlanos(this.dados()['planos']));
  protected readonly vista = linkedSignal((): number | 'comparar' => {
    const n = this.planos().length;
    const ini = this.dados()['inicio'];
    if (ini === 'comparar' && n > 1) return 'comparar';
    const i = numero(ini, NaN, 1, Math.max(1, n));
    if (Number.isFinite(i)) return i - 1;
    return n === 2 ? 'comparar' : 0;
  });
  protected readonly mostrados = computed((): PlanoVisto[] => {
    const ps = this.planos().map((p, i) => ({ i, p, d: desenhar(p.raiz), caro: maisCaro(p) }));
    const v = this.vista();
    return v === 'comparar' ? ps : ps.filter((x) => x.i === v);
  });

  protected readonly sel = linkedSignal<unknown, { plano: number; op: Operador } | null>({ source: this.planos, computation: () => null });
  protected readonly temSel = computed(() => !!this.sel());

  private readonly leituras = computed(() => this.planos().map((p) => p.leituras));
  protected readonly melhor = computed(() => {
    const ls = this.leituras();
    if (ls.filter((x) => x !== undefined).length < 2) return -1;
    return ls.indexOf(Math.min(...ls.filter((x): x is number => x !== undefined)));
  });
  protected readonly pior = computed(() => {
    const ls = this.leituras();
    if (ls.filter((x) => x !== undefined).length < 2) return -1;
    return ls.indexOf(Math.max(...ls.filter((x): x is number => x !== undefined)));
  });
  protected readonly comparacao = computed(() => {
    if (this.vista() !== 'comparar' || this.melhor() < 0 || this.melhor() === this.pior()) return '';
    const b = this.planos()[this.melhor()];
    const r = this.planos()[this.pior()];
    const vezes = r.leituras! / Math.max(1, b.leituras!);
    return `${b.titulo}: ${milhar(b.leituras!)} páginas em vez de ${milhar(r.leituras!)} (${milhar(vezes)}× menos leitura). Mesma consulta, mesmo resultado; só o caminho mudou.`;
  });

  protected readonly tomSel = computed(() => {
    const s = this.sel();
    return s ? ficha(s.op.op).tom : null;
  });

  protected readonly explicacao = computed(() => {
    const s = this.sel();
    if (s) return explicar(s.op);
    const caros = this.mostrados()
      .map((v) => v.caro)
      .filter((o): o is Operador => !!o);
    const dica = caros.length ? ` Comece pelo mais caro: ${caros.map((o) => `${o.op} (${o.custo}%)`).join(' e ')}.` : '';
    return `Toque num operador para ver o que ele faz. A seta mais grossa leva mais linhas.${dica}`;
  });

  protected ver(v: number | 'comparar'): void {
    this.vista.set(v);
    this.sel.set(null);
  }

  protected escolher(plano: number, op: Operador): void {
    const s = this.sel();
    this.sel.set(s && s.plano === plano && s.op === op ? null : { plano, op });
  }

  protected eSel(plano: number, op: Operador): boolean {
    const s = this.sel();
    return !!s && s.plano === plano && s.op === op;
  }

  protected ligada(plano: number, de: string, para: string): boolean {
    const s = this.sel();
    return !!s && s.plano === plano && (s.op.id === de || s.op.id === para);
  }

  protected tom(o: Operador): string {
    return ficha(o.op).tom;
  }

  protected glifo(o: Operador): string {
    return ficha(o.op).glifo;
  }

  protected errou(o: Operador): boolean {
    return estimativaErrada(o);
  }

  /** Nome em até 2 linhas, quebrado no último espaço que cabe. */
  protected nomeEm(op: string): string[] {
    if (op.length <= 14) return [op];
    const i = op.lastIndexOf(' ', 16);
    return i > 0 ? [op.slice(0, i), op.slice(i + 1)] : [op];
  }

  protected curto(s: string, comPct = false): string {
    const max = comPct ? 17 : 24;
    return s.length > max ? s.slice(0, max - 1) + '…' : s;
  }

  protected largCusto(c: number): number {
    return Math.max(2, ((NO_L - 20) * Math.min(100, c)) / 100);
  }

  protected rotuloNo(o: Operador): string {
    return `${o.op}${o.objeto ? ' em ' + o.objeto : ''}${o.custo !== undefined ? ', custo ' + o.custo + '%' : ''}${o.linhas !== undefined ? ', ' + o.linhas + ' linhas' : ''}`;
  }
}
