import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import type { LinhaQuadro, Quadro } from './etapas';

const ALTURA = 34;

/**
 * Grade de dados animada, usada por todas as cenas de SQL: cada linha tem id estável, então, de um quadro para o
 * outro, a linha que sai some devagar, a que entra aparece, e a que muda de lugar (ORDER BY) desliza até a nova
 * posição. Cabeçalho pintado com a cor da tabela de origem; faixa colorida por grupo (GROUP BY); marca e estado
 * por linha (passou no WHERE, ficou de fora, foi alterada...). Clicar numa linha mostra o porquê dela.
 */
@Component({
  selector: 'td-vz-grade',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'vzg' },
  template: `
    <div class="vzg-titulo">
      <span>{{ quadro().titulo }}</span>
      @if (quadro().grupos; as gs) {
        <span class="vzg-legenda">
          @for (g of gs; track $index) {
            <span class="vzg-leg"><i [class]="'vzg-cor g' + ($index % 6)"></i>{{ g }}</span>
          }
        </span>
      }
    </div>
    <div class="vzg-rolagem" [style.max-height.px]="alturaMax()">
      <div class="vzg-tabela" role="table" [attr.aria-label]="quadro().titulo" [style.--vzg-cols]="colunasCss()" [style.min-width]="larguraMin()">
        <div class="vzg-cab" role="row">
          <span class="vzg-marca" role="columnheader"><span class="sr">Marca</span></span>
          @for (c of quadro().colunas; track $index) {
            <span role="columnheader" class="vzg-th" [class]="corOrigem(c.origem)" [class.destaque]="c.destaque" [class.calc]="c.calculada" [class.num]="c.numerica">
              {{ c.nome }}
            </span>
          }
        </div>
        <div class="vzg-corpo" [style.height.px]="alturaCorpo()" role="rowgroup">
          @for (l of quadro().linhas; track l.id; let i = $index) {
            <div
              role="row"
              class="vzg-linha"
              [class]="'vzg-linha ' + (l.estado ?? '') + (l.grupo !== undefined ? ' g' + (l.grupo % 6) : '')"
              [class.sel]="selecionada() === l.id"
              [class.clicavel]="!!l.porque"
              [style.transform]="'translateY(' + posicoes()[i] + 'px)'"
              [attr.tabindex]="l.porque ? 0 : null"
              (click)="escolher(l)"
              (keydown.enter)="escolher(l)"
              (keydown.space)="$event.preventDefault(); escolher(l)"
              animate.enter="vzg-entra"
              animate.leave="vzg-sai"
            >
              <span class="vzg-marca" role="cell">{{ l.marca ?? '' }}</span>
              @for (c of l.celulas; track $index) {
                <span role="cell" class="vzg-td" [class.nulo]="c.nulo" [class.num]="quadro().colunas[$index]?.numerica" [class.destaque]="quadro().colunas[$index]?.destaque">
                  @if (c.antes !== undefined) {
                    <s class="vzg-antes">{{ c.antes }}</s><span class="vzg-seta" aria-hidden="true">→</span><b class="vzg-novo">{{ c.v }}</b>
                  } @else {
                    {{ c.v }}
                  }
                </span>
              }
            </div>
          }
        </div>
      </div>
    </div>
    @if (explicacao(); as e) {
      <p class="vzg-porque" aria-live="polite">{{ e }}</p>
    } @else if (temPorque()) {
      <p class="vzg-dica">Clique numa linha para ver por que ela ficou ou saiu.</p>
    }
  `,
  styles: `
    :host { display: block; }
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
    .vzg-titulo { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; font-size: var(--t-13); font-weight: 600; color: var(--ink-2); margin: 0 0 8px; }
    .vzg-legenda { display: inline-flex; flex-wrap: wrap; gap: 4px 12px; font-weight: 500; }
    .vzg-leg { display: inline-flex; align-items: center; gap: 6px; }
    .vzg-cor { display: inline-block; width: 10px; height: 10px; border-radius: 3px; }
    .vzg-rolagem { overflow: auto; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); }
    .vzg-tabela { position: relative; font-size: var(--t-13); }
    .vzg-cab, .vzg-linha { display: grid; grid-template-columns: var(--vzg-cols); align-items: center; }
    .vzg-cab { position: sticky; top: 0; z-index: 2; background: var(--surface); border-bottom: 1px solid var(--line); }
    .vzg-th { padding: 8px 10px; font-weight: 600; color: var(--ink); white-space: nowrap; border-top: 3px solid transparent; }
    .vzg-th.destaque { background: var(--accent-soft); color: var(--accent-ink); }
    .vzg-th.calc { font-style: italic; }
    .vzg-th.o0 { border-top-color: #3b82f6; } .vzg-th.o1 { border-top-color: #10b981; } .vzg-th.o2 { border-top-color: #f59e0b; }
    .vzg-th.o3 { border-top-color: #a855f7; } .vzg-th.o4 { border-top-color: #ef4444; } .vzg-th.o5 { border-top-color: #14b8a6; }
    .vzg-corpo { position: relative; }
    .vzg-linha {
      position: absolute; left: 0; right: 0; top: 0; height: ${ALTURA}px; border-bottom: 1px solid var(--line);
      transition: transform 520ms var(--ease), opacity 420ms var(--ease), background-color 300ms;
      border-left: 4px solid transparent;
    }
    .vzg-linha.clicavel { cursor: pointer; }
    .vzg-linha.clicavel:hover { background: var(--surface-2); }
    .vzg-linha:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
    .vzg-linha.sel { box-shadow: inset 0 0 0 2px var(--accent); }
    .vzg-td { padding: 0 10px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--ink); }
    .vzg-td.num, .vzg-th.num { text-align: right; font-variant-numeric: tabular-nums; }
    .vzg-td.nulo { color: var(--ink-3); font-style: italic; }
    .vzg-td.destaque { background: rgba(var(--accent-rgb), .07); font-weight: 600; }
    .vzg-marca { text-align: center; font-size: var(--t-12); font-weight: 700; color: var(--ink-3); white-space: nowrap; overflow: hidden; }
    .vzg-linha.ok .vzg-marca { color: var(--ok-ink); }
    .vzg-linha.fora { opacity: .38; }
    .vzg-linha.fora .vzg-td { text-decoration: line-through; text-decoration-color: var(--risk-ink); }
    .vzg-linha.fora .vzg-marca { color: var(--risk-ink); }
    .vzg-linha.alvo { background: var(--accent-soft); }
    .vzg-linha.alvo .vzg-marca { color: var(--accent-ink); }
    .vzg-linha.nova { background: var(--ok-soft); }
    .vzg-linha.nova .vzg-marca { color: var(--ok-ink); }
    .vzg-linha.alterada { background: var(--warn-soft); }
    .vzg-linha.removida { background: var(--risk-soft); }
    .vzg-linha.removida .vzg-td { text-decoration: line-through; color: var(--risk-ink); }
    .vzg-linha.sem-par { background: var(--warn-soft); }
    .vzg-linha.sem-par .vzg-marca { color: var(--warn-ink); }
    .vzg-antes { color: var(--ink-3); }
    .vzg-seta { margin: 0 4px; color: var(--ink-3); }
    .vzg-novo { color: var(--warn-ink); }
    .g0 { border-left-color: #3b82f6; } .g1 { border-left-color: #10b981; } .g2 { border-left-color: #f59e0b; }
    .g3 { border-left-color: #a855f7; } .g4 { border-left-color: #ef4444; } .g5 { border-left-color: #14b8a6; }
    .vzg-cor.g0 { background: #3b82f6; } .vzg-cor.g1 { background: #10b981; } .vzg-cor.g2 { background: #f59e0b; }
    .vzg-cor.g3 { background: #a855f7; } .vzg-cor.g4 { background: #ef4444; } .vzg-cor.g5 { background: #14b8a6; }
    .vzg-porque {
      margin: 10px 0 0; padding: 10px 12px; border-radius: 10px; background: var(--accent-soft); font-size: var(--t-14); line-height: 1.5;
      animation: vz-surge var(--dur-slow) var(--ease);
    }
    .vzg-dica { margin: 8px 0 0; font-size: var(--t-12); color: var(--ink-3); }
    :host ::ng-deep .vzg-entra { animation: vzg-entra 420ms var(--ease) both; }
    :host ::ng-deep .vzg-sai { animation: vzg-sai 360ms var(--ease) both; }
    @keyframes vzg-entra { from { opacity: 0; } to { opacity: 1; } }
    @keyframes vzg-sai { from { opacity: 1; } to { opacity: 0; } }
    @media (prefers-reduced-motion: reduce) {
      .vzg-linha { transition: none; }
      :host ::ng-deep .vzg-entra, :host ::ng-deep .vzg-sai { animation: none; }
    }
  `,
})
export class Grade {
  readonly quadro = input.required<Quadro>();
  /** Linhas visíveis antes de rolar. */
  readonly linhasVisiveis = input(12);

  protected readonly altura = ALTURA;
  protected readonly selecionada = linkedSignal<Quadro, string | null>({ source: this.quadro, computation: () => null });
  protected readonly alturaMax = computed(() => (this.linhasVisiveis() + 1) * ALTURA + 8);
  /** Topo de cada linha: grupos (GROUP BY) ganham um respiro entre si. */
  protected readonly posicoes = computed(() => {
    let y = 0;
    return this.quadro().linhas.map((l, i, ls) => {
      if (i > 0 && l.grupo !== undefined && l.grupo !== ls[i - 1].grupo) y += 8;
      const topo = y;
      y += ALTURA;
      return topo;
    });
  });
  protected readonly alturaCorpo = computed(() => { const p = this.posicoes(); return p.length ? p[p.length - 1] + ALTURA : 0; });
  protected readonly temPorque = computed(() => this.quadro().linhas.some((l) => l.porque));
  protected readonly explicacao = computed(() => this.quadro().linhas.find((l) => l.id === this.selecionada())?.porque ?? null);

  /** Largura de cada coluna pelo conteúdo (em ch), igual em todas as linhas. */
  protected readonly larguras = computed(() => {
    const q = this.quadro();
    return q.colunas.map((c, ci) => {
      let m = c.nome.length + 1;
      for (const l of q.linhas) {
        const cel = l.celulas[ci];
        if (cel) m = Math.max(m, cel.v.length + (cel.antes !== undefined ? cel.antes.length + 3 : 0));
      }
      return Math.min(30, Math.max(4, m)) + 3;
    });
  });
  protected readonly colunasCss = computed(() => {
    const marca = this.quadro().linhas.some((l) => l.marca && l.marca.length > 2) ? '76px' : '38px';
    // Colunas do tamanho do conteúdo (fica fácil ler a linha de ponta a ponta); a sobra vai para o fim.
    return `${marca} ${this.larguras().map((w) => `${w}ch`).join(' ')} 1fr`;
  });
  protected readonly larguraMin = computed(() => `calc(76px + ${this.larguras().reduce((a, b) => a + b, 0)}ch)`);

  private readonly origens = computed(() => [...new Set(this.quadro().colunas.map((c) => c.origem).filter((o): o is string => !!o))]);

  protected corOrigem(o: string | undefined): string {
    if (!o || this.origens().length < 2) return '';
    return 'o' + (this.origens().indexOf(o) % 6);
  }

  protected escolher(l: LinhaQuadro): void {
    if (!l.porque) return;
    this.selecionada.update((s) => (s === l.id ? null : l.id));
  }
}
