import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, afterRenderEffect, computed, inject, input, linkedSignal, signal,
  viewChild,
} from '@angular/core';
import { Icone } from '../../../shared/icone';
import { type Tabela, type Valor, bancoExemplo, formatar } from './banco';
import { CodigoSql } from './codigo-sql';
import { booleano, lista, numero, objeto, tabelasDosDados, texto } from './dados';
import { chaveDa } from './estrutura';
import {
  type Impedimento, type Ligacao, acharTabela, colunasDoCartao, ligacaoDoExemplo, ligacoes, seguir, tentarExcluirPai, tentarOrfa,
} from './relacoes-logica';

/**
 * Cena "sql-relacoes": o diagrama das tabelas ligadas. Cada tabela é um cartão com a chave (🔑), as chaves
 * estrangeiras (→) e as linhas; um fio liga cada FK à chave da outra tabela, com "N" do lado da FK e "1" do lado da
 * chave (um-para-muitos). Tocar numa linha segue a chave: acende a linha que ela cita (o cliente do pedido 104), as
 * linhas que a citam (os itens do 104) e, um salto adiante, o produto de cada item, com um fio de linha a linha.
 * Dois botões mostram o que a FK impede, no banco de verdade: inserir uma linha órfã e apagar um pai que tem filhos.
 *
 * ```yaml
 * visual:
 *   componente: sql-relacoes
 *   tabelas: [Clientes, Pedidos, ItensPedido, Produtos]   # obrigatório: nomes do banco de exemplo, na ordem dos
 *                                                         # cartões (ou definições próprias, como em `tabelas` de dados.ts)
 *   seguir: { tabela: Pedidos, id: 104 }                  # opcional: linha já seguida ao abrir
 *   impedir: true                                         # opcional: botões "linha órfã" e "apagar o pai" (padrão: true)
 *   ligacao: Pedidos                                      # opcional: tabela da ligação usada nesses botões
 *   linhas: 9                                             # opcional: linhas por cartão (padrão: 9)
 *   nivel: 1                                              # opcional: banco do nível (1 a 7)
 * ```
 */
interface Fio {
  readonly id: string;
  readonly d: string;
  readonly cls: string;
  readonly rotulos: readonly { readonly x: number; readonly y: number; readonly t: string }[];
}

interface Cartao {
  readonly t: Tabela;
  readonly cols: readonly number[];
  readonly linhas: readonly (readonly Valor[])[];
  readonly ocultas: number;
}

const ckey = (v: Valor) => (v === null ? 'NULL' : String(v).toLowerCase());

@Component({
  selector: 'td-vz-sql-relacoes',
  imports: [Icone, CodigoSql],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vz">
      <div class="vz-cab">
        <td-icone nome="link" [tamanho]="16" />
        <span class="vz-cab-titulo">Como as tabelas se ligam</span>
        <span class="vzr-esp"></span>
        @if (exemplo(); as lg) {
          <div class="vz-seg" role="group" aria-label="O que a chave estrangeira impede">
            <button type="button" [attr.aria-pressed]="imp()?.tipo === 'orfa'" (click)="impedir('orfa')">
              <td-icone nome="plus" [tamanho]="13" /> Linha órfã
            </button>
            <button type="button" [attr.aria-pressed]="imp()?.tipo === 'pai'" (click)="impedir('pai')">
              <td-icone nome="trash" [tamanho]="13" /> Apagar o pai
            </button>
          </div>
        }
      </div>

      <div class="vz-palco vzr-palco" #palco>
        <svg class="vzr-fios" aria-hidden="true">
          <defs>
            <marker id="vzr-seta-{{ uid }}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" class="vzr-ponta" />
            </marker>
          </defs>
          @for (f of fios(); track f.id) {
            <path [attr.d]="f.d" [class]="'vzr-fio ' + f.cls" pathLength="100" [attr.marker-end]="f.cls.includes('par') ? 'url(#vzr-seta-' + uid + ')' : null" />
            @for (r of f.rotulos; track $index) {
              <g [class]="'vzr-card ' + f.cls">
                <circle [attr.cx]="r.x" [attr.cy]="r.y" r="9" />
                <text [attr.x]="r.x" [attr.y]="r.y + 4" text-anchor="middle">{{ r.t }}</text>
              </g>
            }
          }
        </svg>

        <div class="vzr-cartoes">
          @for (c of cartoes(); track c.t.nome) {
            <section class="vzr-cartao" [attr.data-t]="c.t.nome" [attr.aria-label]="'Tabela ' + c.t.nome">
              <header class="vzr-nome"><td-icone nome="table" [tamanho]="14" />{{ c.t.nome }}<span>{{ c.t.linhas.length }} linhas</span></header>
              <div class="vzr-cols" [style.--vzr-n]="c.cols.length">
                @for (ci of c.cols; track ci) {
                  @if (fkDe(c.t, ci); as lg) {
                    <button type="button" class="vzr-col fk" [class.on]="ligSel() === lg" [attr.data-col]="c.t.nome + '.' + c.t.colunas[ci].nome"
                      (click)="escolherLigacao(lg)" [attr.aria-label]="c.t.colunas[ci].nome + ': chave estrangeira para ' + lg.para + '.' + lg.ref">
                      <td-icone nome="link" [tamanho]="11" />{{ c.t.colunas[ci].nome }}
                    </button>
                  } @else {
                    <span class="vzr-col" [class.pk]="c.t.colunas[ci].nome === c.t.pk" [attr.data-col]="c.t.nome + '.' + c.t.colunas[ci].nome">
                      @if (c.t.colunas[ci].nome === c.t.pk) {
                        <td-icone nome="key" [tamanho]="11" />
                      }
                      {{ c.t.colunas[ci].nome }}
                    </span>
                  }
                }
              </div>
              <div class="vzr-linhas" role="list">
                @for (l of c.linhas; track $index) {
                  <button type="button" role="listitem" [class]="'vzr-linha ' + classeLinha(c.t, l)" [attr.data-row]="c.t.nome + ':' + chave(c.t, l)"
                    [style.--vzr-n]="c.cols.length" (click)="tocar(c.t, l)" [attr.aria-pressed]="eSel(c.t, l)"
                    [attr.aria-label]="'Seguir as chaves de ' + c.t.nome + ' ' + chave(c.t, l)">
                    @for (ci of c.cols; track ci) {
                      <span [class.nulo]="l[ci] === null" [class.num]="c.t.colunas[ci].tipo === 'int' || c.t.colunas[ci].tipo === 'dec'"
                        [attr.data-cel]="c.t.nome + ':' + chave(c.t, l) + ':' + c.t.colunas[ci].nome">{{ mostrar(c.t, l, ci) }}</span>
                    }
                  </button>
                }
                @if (imp()?.tipo === 'orfa' && imp()!.ligacao.de === c.t.nome) {
                  <div class="vzr-linha fantasma" [style.--vzr-n]="c.cols.length" animate.enter="vzr-entra" role="listitem" aria-label="Linha órfã recusada">
                    @for (ci of c.cols; track ci) {
                      <span [attr.data-cel]="c.t.nome + ':orfa:' + c.t.colunas[ci].nome">{{ imp()!.linha?.[ci] === null || imp()!.linha?.[ci] === undefined ? (c.t.colunas[ci].nome === c.t.pk ? 'novo' : 'NULL') : imp()!.linha![ci] }}</span>
                    }
                  </div>
                }
                @if (c.ocultas > 0) {
                  <span class="vzr-mais">+ {{ c.ocultas }} {{ c.ocultas === 1 ? 'linha' : 'linhas' }}</span>
                }
              </div>
            </section>
          }
        </div>
      </div>

      @if (imp(); as i) {
        <div class="vzr-imp" animate.enter="vzr-entra">
          <td-vz-codigo-sql [sql]="i.sql" />
          <div class="vzr-msg" role="status">
            <span class="vzr-msg-t">O banco recusou</span>
            <code>{{ i.mensagem }}</code>
          </div>
        </div>
      }
      <p class="vz-explica" [class.risco]="!!imp()" aria-live="polite">{{ explicacao() }}</p>
    </div>
  `,
  styles: `
    .vzr-esp { flex: 1; }
    .vzr-palco { position: relative; overflow: hidden; }
    .vzr-fios { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 0; overflow: visible; }
    .vzr-fio { fill: none; stroke: var(--line-strong); stroke-width: 2; transition: stroke var(--dur), stroke-width var(--dur), opacity var(--dur); }
    .vzr-fio.on { stroke: var(--accent); stroke-width: 3; }
    .vzr-fio.apagado { opacity: .35; }
    .vzr-fio.par { stroke: var(--accent); stroke-width: 2.5; stroke-dasharray: 100; animation: vzr-traco 700ms var(--ease) both; }
    .vzr-fio.par.s2 { stroke-dasharray: 3 3; animation: none; opacity: .8; }
    .vzr-fio.risco { stroke: var(--risk-ink); stroke-width: 2.5; stroke-dasharray: 6 5; animation: vzr-marcha 900ms linear infinite; }
    .vzr-ponta { fill: var(--accent); }
    @keyframes vzr-traco { from { stroke-dashoffset: 100; } to { stroke-dashoffset: 0; } }
    @keyframes vzr-marcha { to { stroke-dashoffset: -22; } }
    .vzr-card circle { fill: var(--surface); stroke: var(--line-strong); stroke-width: 1.5; }
    .vzr-card text { font-size: 11px; font-weight: 800; fill: var(--ink-2); }
    .vzr-card.on circle { stroke: var(--accent); }
    .vzr-card.on text { fill: var(--accent-ink); }
    .vzr-card.apagado { opacity: .35; }
    .vzr-card.risco circle { stroke: var(--risk-ink); fill: var(--risk-soft); }
    .vzr-card.risco text { fill: var(--risk-ink); }

    .vzr-cartoes { position: relative; z-index: 1; display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 28px 48px; align-items: start; }
    .vzr-cartao { border: 1px solid var(--line); border-radius: 12px; background: var(--surface); box-shadow: var(--shadow-1); overflow: hidden; }
    .vzr-nome { display: flex; align-items: center; gap: 6px; padding: 8px 10px; font-weight: 700; font-size: var(--t-14); background: var(--surface-2); border-bottom: 1px solid var(--line); }
    .vzr-nome span { margin-left: auto; font-size: var(--t-12); font-weight: 500; color: var(--ink-3); }
    .vzr-cols, .vzr-linha { display: grid; grid-template-columns: repeat(var(--vzr-n), minmax(0, 1fr)); }
    .vzr-cols { border-bottom: 1px solid var(--line); }
    .vzr-col {
      display: inline-flex; align-items: center; gap: 3px; padding: 5px 8px; font-size: 11px; font-weight: 700; color: var(--ink-2); min-width: 0;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border: 0; background: transparent; font-family: inherit; text-align: left;
    }
    .vzr-col.pk { color: var(--copper-ink); background: var(--copper-soft); }
    .vzr-col.fk { color: #2563eb; cursor: pointer; background: rgba(59, 130, 246, .08); }
    .vzr-col.fk.on { background: #3b82f6; color: #fff; }
    .vzr-col:focus-visible, .vzr-linha:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
    .vzr-linhas { display: grid; }
    .vzr-linha {
      border: 0; border-bottom: 1px solid var(--line); background: transparent; font: inherit; font-size: var(--t-12); color: var(--ink); text-align: left;
      padding: 0; cursor: pointer; transition: background var(--dur), opacity var(--dur), box-shadow var(--dur);
    }
    .vzr-linha:last-child { border-bottom: 0; }
    .vzr-linha span { padding: 5px 8px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .vzr-linha span.num { font-variant-numeric: tabular-nums; }
    .vzr-linha span.nulo { color: var(--ink-3); font-style: italic; }
    .vzr-linha:hover { background: var(--surface-2); }
    .vzr-linha.s0 { background: var(--accent); color: var(--on-accent); font-weight: 700; }
    .vzr-linha.s0 span.nulo { color: inherit; }
    .vzr-linha.s1 { background: var(--accent-soft); font-weight: 700; box-shadow: inset 4px 0 0 var(--accent); }
    .vzr-linha.s2 { background: rgba(var(--accent-rgb), .07); box-shadow: inset 4px 0 0 rgba(var(--accent-rgb), .45); }
    .vzr-linha.apagada { opacity: .38; }
    .vzr-linha.alvo-risco { background: var(--risk-soft); box-shadow: inset 4px 0 0 var(--risk-ink); animation: vzr-treme 420ms var(--ease); }
    .vzr-linha.segura { background: var(--warn-soft); box-shadow: inset 4px 0 0 var(--warn-ink); }
    .vzr-linha.fantasma {
      cursor: default; background: repeating-linear-gradient(135deg, var(--risk-soft) 0 8px, transparent 8px 14px); color: var(--risk-ink);
      font-weight: 700; outline: 2px dashed var(--risk-ink); outline-offset: -2px; border-bottom: 0;
    }
    .vzr-mais { padding: 4px 8px; font-size: 11px; color: var(--ink-3); }
    @keyframes vzr-treme { 20%, 60% { transform: translateX(-3px); } 40%, 80% { transform: translateX(3px); } }
    :host ::ng-deep .vzr-entra { animation: vz-surge var(--dur-slow) var(--ease); }

    .vzr-imp { display: grid; gap: 8px; padding: 12px 16px 0; }
    .vzr-msg { display: grid; gap: 4px; padding: 10px 12px; border-radius: 10px; background: var(--risk-soft); font-size: var(--t-13); }
    .vzr-msg code { font-family: var(--f-mono); white-space: pre-wrap; color: var(--risk-ink); }
    .vzr-msg-t { font-size: var(--t-12); font-weight: 700; color: var(--ink-3); text-transform: uppercase; letter-spacing: .04em; }
    @media (max-width: 640px) {
      .vzr-cartoes { grid-template-columns: 1fr; gap: 26px; padding-right: 34px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .vzr-fio.par, .vzr-fio.risco, .vzr-linha.alvo-risco { animation: none; }
      .vzr-fio.par { stroke-dasharray: none; }
    }
  `,
})
export default class SqlRelacoes {
  readonly dados = input.required<Record<string, unknown>>();

  private static seq = 0;
  protected readonly uid = ++SqlRelacoes.seq;
  private readonly palco = viewChild.required<ElementRef<HTMLElement>>('palco');

  /** Banco inteiro (as tentativas precisam de todas as FKs). */
  private readonly banco = computed((): Tabela[] => {
    const d = this.dados();
    const base = bancoExemplo(numero(d['nivel'], 1, 1, 7));
    const proprias = tabelasDosDados({ tabelas: lista(d['tabelas']).filter((x) => x && typeof x === 'object') });
    return proprias ? [...base.filter((b) => !proprias.some((p) => p.nome.toLowerCase() === b.nome.toLowerCase())), ...proprias] : base;
  });
  /** Tabelas mostradas, na ordem pedida. */
  protected readonly tabelas = computed((): Tabela[] => {
    const nomes = lista(this.dados()['tabelas']).map((x) => (typeof x === 'string' ? x : texto(objeto(x)['nome']))).filter(Boolean);
    const ts = nomes.map((n) => acharTabela(this.banco(), n)).filter((t): t is Tabela => !!t);
    return ts.length ? ts : this.banco().filter((t) => ['Clientes', 'Pedidos', 'ItensPedido', 'Produtos'].includes(t.nome));
  });
  private readonly maxLinhas = computed(() => numero(this.dados()['linhas'], 9, 1, 30));
  protected readonly cartoes = computed((): Cartao[] =>
    this.tabelas().map((t) => ({ t, cols: colunasDoCartao(t), linhas: t.linhas.slice(0, this.maxLinhas()), ocultas: Math.max(0, t.linhas.length - this.maxLinhas()) })),
  );
  protected readonly ligs = computed(() => ligacoes(this.tabelas()));
  protected readonly exemplo = computed(() => (booleano(this.dados()['impedir'], true) ? ligacaoDoExemplo(this.tabelas(), texto(this.dados()['ligacao'])) : null));

  protected readonly sel = linkedSignal((): { tabela: string; chave: Valor } | null => {
    const s = objeto(this.dados()['seguir']);
    const t = texto(s['tabela']);
    const v = s['id'] ?? s['chave'];
    return t && (typeof v === 'number' || typeof v === 'string') ? { tabela: acharTabela(this.tabelas(), t)?.nome ?? t, chave: v } : null;
  });
  protected readonly ligSel = signal<Ligacao | null>(null);
  protected readonly imp = signal<Impedimento | null>(null);

  protected readonly seg = computed(() => {
    const s = this.sel();
    return s ? seguir(this.tabelas(), s.tabela, s.chave) : null;
  });

  protected readonly fios = signal<Fio[]>([]);

  protected readonly explicacao = computed((): string => {
    const i = this.imp();
    if (i?.tipo === 'orfa') {
      return `Uma linha em ${i.ligacao.de} com ${i.ligacao.coluna} = ${formatar(i.linha?.[this.indice(i.ligacao.de, i.ligacao.coluna)] ?? null)} apontaria para um ${i.ligacao.para} que não existe: uma linha órfã. A chave estrangeira recusa, e nada é gravado.`;
    }
    if (i?.tipo === 'pai') {
      const fs = (i.filhas ?? []).map((x) => formatar(x)).join(', ');
      return `Apagar ${i.ligacao.para} ${formatar(i.paiChave ?? null)} deixaria órfãs as linhas ${fs} de ${i.ligacao.de}, que apontam para ele. A chave estrangeira recusa: trate as filhas antes.`;
    }
    const lg = this.ligSel();
    if (lg) {
      return `${lg.de}.${lg.coluna} → ${lg.para}.${lg.ref}: cada linha de ${lg.de} cita uma linha de ${lg.para} pelo ${lg.ref}. Um ${lg.para === lg.de ? 'registro' : 'registro de ' + lg.para} pode ser citado por muitas linhas (1 para N), por isso a FK pode repetir.`;
    }
    const s = this.seg();
    if (s) return s.narracao;
    return 'Cada fio liga uma chave estrangeira (lado N, muitos) à chave primária de outra tabela (lado 1). Toque numa linha para seguir as chaves dela.';
  });

  constructor() {
    afterRenderEffect({
      read: () => {
        this.seg();
        this.imp();
        this.ligSel();
        this.cartoes();
        this.medir();
      },
    });
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;
      const ro = new ResizeObserver(() => this.medir());
      ro.observe(this.palco().nativeElement);
      destroy.onDestroy(() => ro.disconnect());
    });
  }

  // ---- Ações -----------------------------------------------------------------------------------------------------

  protected tocar(t: Tabela, l: readonly Valor[]): void {
    this.imp.set(null);
    this.ligSel.set(null);
    const k = chaveDa(t, l);
    this.sel.set(this.eSel(t, l) ? null : { tabela: t.nome, chave: k });
  }

  protected escolherLigacao(lg: Ligacao): void {
    this.imp.set(null);
    this.sel.set(null);
    this.ligSel.update((x) => (x === lg ? null : lg));
  }

  protected impedir(tipo: 'orfa' | 'pai'): void {
    const lg = this.exemplo();
    if (!lg) return;
    if (this.imp()?.tipo === tipo) {
      this.imp.set(null);
      return;
    }
    this.sel.set(null);
    this.ligSel.set(null);
    this.imp.set(tipo === 'orfa' ? tentarOrfa(this.banco(), lg) : tentarExcluirPai(this.banco(), lg));
  }

  // ---- Apoio do template -----------------------------------------------------------------------------------------

  protected chave(t: Tabela, l: readonly Valor[]): string {
    return ckey(chaveDa(t, l));
  }

  protected eSel(t: Tabela, l: readonly Valor[]): boolean {
    const s = this.sel();
    return !!s && s.tabela === t.nome && ckey(s.chave) === this.chave(t, l);
  }

  protected fkDe(t: Tabela, ci: number): Ligacao | undefined {
    return this.ligs().find((lg) => lg.de === t.nome && lg.coluna === t.colunas[ci].nome);
  }

  protected mostrar(t: Tabela, l: readonly Valor[], ci: number): string {
    return formatar(l[ci], t.colunas[ci].tipo);
  }

  protected classeLinha(t: Tabela, l: readonly Valor[]): string {
    const i = this.imp();
    const k = this.chave(t, l);
    if (i?.tipo === 'pai') {
      if (t.nome === i.ligacao.para && k === ckey(i.paiChave ?? null)) return 'alvo-risco';
      if (t.nome === i.ligacao.de && (i.filhas ?? []).some((f) => ckey(f) === k)) return 'segura';
      return 'apagada';
    }
    const s = this.seg();
    if (!s) return '';
    const salto = s.acesas.get(t.nome)?.get(k);
    return salto === undefined ? 'apagada' : `s${salto}`;
  }

  private indice(tabela: string, coluna: string): number {
    return acharTabela(this.banco(), tabela)?.colunas.findIndex((c) => c.nome === coluna) ?? -1;
  }

  // ---- Fios: medidos no DOM (os cartões fluem com a largura da tela) ----------------------------------------------

  private medir(): void {
    const el = this.palco()?.nativeElement;
    if (!el) return;
    const base = el.getBoundingClientRect();
    const q = (sel: string) => el.querySelector<HTMLElement>(sel);
    const cartao = (nome: string) => q(`.vzr-cartao[data-t="${css(nome)}"]`)?.getBoundingClientRect();
    const fios: Fio[] = [];
    const s = this.seg();
    const i = this.imp();
    const lgSel = this.ligSel();

    for (const lg of this.ligs()) {
      const a = q(`[data-col="${css(lg.de + '.' + lg.coluna)}"]`);
      const b = q(`[data-col="${css(lg.para + '.' + lg.ref)}"]`);
      const ca = cartao(lg.de);
      const cb = cartao(lg.para);
      if (!a || !b || !ca || !cb) continue;
      const realce = lgSel === lg || (i && i.ligacao === lg);
      const apagado = (!!lgSel && lgSel !== lg) || !!s || (!!i && i.ligacao !== lg);
      const g = geometria(ca, a.getBoundingClientRect(), cb, b.getBoundingClientRect(), base);
      fios.push({
        id: `l:${lg.de}.${lg.coluna}`,
        d: g.d,
        cls: realce ? 'on' : apagado ? 'apagado' : '',
        rotulos: [{ x: g.ini.x, y: g.ini.y, t: 'N' }, { x: g.fim.x, y: g.fim.y, t: '1' }],
      });
    }

    if (s) {
      for (const p of s.pares) {
        const lg = p.ligacao;
        const a = q(`[data-cel="${css(`${lg.de}:${ckey(p.deChave)}:${lg.coluna}`)}"]`);
        const b = q(`[data-cel="${css(`${lg.para}:${ckey(p.paraChave)}:${lg.ref}`)}"]`);
        const ca = cartao(lg.de);
        const cb = cartao(lg.para);
        if (!a || !b || !ca || !cb) continue;
        const salto2 = (s.acesas.get(lg.de)?.get(ckey(p.deChave)) ?? 0) >= 1 && (s.acesas.get(lg.para)?.get(ckey(p.paraChave)) ?? 0) >= 1;
        const g = geometria(ca, a.getBoundingClientRect(), cb, b.getBoundingClientRect(), base);
        fios.push({ id: `p:${lg.de}:${ckey(p.deChave)}:${lg.coluna}`, d: g.d, cls: salto2 ? 'par s2' : 'par', rotulos: [] });
      }
    }

    if (i?.tipo === 'orfa') {
      const lg = i.ligacao;
      const a = q(`[data-cel="${css(`${lg.de}:orfa:${lg.coluna}`)}"]`);
      const cb = cartao(lg.para);
      const ca = cartao(lg.de);
      const b = q(`.vzr-cartao[data-t="${css(lg.para)}"] .vzr-nome`);
      if (a && b && ca && cb) {
        const g = geometria(ca, a.getBoundingClientRect(), cb, b.getBoundingClientRect(), base);
        fios.push({ id: 'orfa', d: g.d, cls: 'risco', rotulos: [{ x: g.fim.x, y: g.fim.y, t: '?' }] });
      }
    }
    if (i?.tipo === 'pai') {
      const lg = i.ligacao;
      const b = q(`[data-cel="${css(`${lg.para}:${ckey(i.paiChave ?? null)}:${lg.ref}`)}"]`);
      const ca = cartao(lg.de);
      const cb = cartao(lg.para);
      for (const f of i.filhas ?? []) {
        const a = q(`[data-cel="${css(`${lg.de}:${ckey(f)}:${lg.coluna}`)}"]`);
        if (!a || !b || !ca || !cb) continue;
        const g = geometria(ca, a.getBoundingClientRect(), cb, b.getBoundingClientRect(), base);
        fios.push({ id: `pai:${ckey(f)}`, d: g.d, cls: 'risco', rotulos: [] });
      }
    }
    const antes = this.fios();
    if (antes.length !== fios.length || antes.some((f, k) => f.d !== fios[k].d || f.cls !== fios[k].cls)) this.fios.set(fios);
  }
}

function css(s: string): string {
  return s.replace(/["\\]/g, '\\$&');
}

interface Pt {
  readonly x: number;
  readonly y: number;
}

/**
 * Fio de um elemento (dentro do cartão A) até outro (dentro do cartão B): sai pela borda do cartão na altura do
 * elemento e entra pela borda do outro. Cartões lado a lado: curva em S. Um sobre o outro (ou o mesmo cartão, na
 * autorreferência): laço pela direita.
 */
export function geometria(ca: DOMRect, a: DOMRect, cb: DOMRect, b: DOMRect, base: DOMRect): { d: string; ini: Pt; fim: Pt } {
  const ya = a.top + a.height / 2 - base.top;
  const yb = b.top + b.height / 2 - base.top;
  const r = (n: number) => Math.round(n * 10) / 10;
  if (ca.right <= cb.left + 1 || cb.right <= ca.left + 1) {
    const paraDireita = ca.right <= cb.left + 1;
    const xa = (paraDireita ? ca.right : ca.left) - base.left;
    const xb = (paraDireita ? cb.left : cb.right) - base.left;
    const dx = Math.max(24, Math.abs(xb - xa) / 2) * (paraDireita ? 1 : -1);
    return { d: `M${r(xa)} ${r(ya)} C${r(xa + dx)} ${r(ya)} ${r(xb - dx)} ${r(yb)} ${r(xb)} ${r(yb)}`, ini: { x: xa + dx * 0.4, y: ya }, fim: { x: xb - dx * 0.4, y: yb } };
  }
  const xa = ca.right - base.left;
  const xb = cb.right - base.left;
  const xc = Math.max(xa, xb) + 26;
  return { d: `M${r(xa)} ${r(ya)} C${r(xc)} ${r(ya)} ${r(xc)} ${r(yb)} ${r(xb)} ${r(yb)}`, ini: { x: xa + 9, y: ya }, fim: { x: xb + 9, y: yb } };
}
