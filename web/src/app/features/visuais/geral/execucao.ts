import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, input, linkedSignal, viewChild } from '@angular/core';
import { Icone } from '../../../shared/icone';
import { Passos } from '../comum/passos';
import { type EstadoExecucao, type PassoExecucao, type ValorVar, estadoNoPasso } from './execucao-estado';
import { type Linguagem, linguagemDe, realcar } from './realce';

/**
 * Cena "execucao": o código rodando linha a linha. A linha que executa fica acesa (com a seta do "agora"); quando
 * a execução salta (laço que volta, IF que pula um bloco, erro que cai no CATCH), um selo mostra de onde veio.
 * Ao lado, as variáveis (o valor que mudou pisca e mostra o anterior riscado), a pilha de chamadas (procedure
 * dentro de procedure), a saída (PRINT, mensagens, erro) e o resultado de um SELECT. Serve para T-SQL (DECLARE,
 * IF, WHILE, TRY...CATCH, procedures) e para programação em geral (C#, JavaScript, Python).
 *
 * ```yaml
 * visual:
 *   componente: execucao
 *   titulo: A procedure que cancela o pedido      # opcional
 *   linguagem: sql                                # opcional: sql (padrão) | csharp | js | python | texto
 *   codigo: |                                     # obrigatório
 *     DECLARE @Estoque INT = 1;
 *     IF @Estoque > 0
 *         PRINT 'Tem estoque';
 *   passos:                                       # obrigatório: um por linha executada
 *     - linha: 1                                  # linha (a partir de 1) ou faixa [2, 3]
 *       vars: { "@Estoque": 1 }                   # só o que mudou; as outras continuam
 *       nota: DECLARE cria a variável com o valor 1.
 *     - linha: 3
 *       saida: Tem estoque                        # opcional: texto ou lista (PRINT, mensagens)
 *       pilha: [script, usp_CancelarPedido]       # opcional: chamadas, de fora para dentro
 *       erro: true                                # opcional: esta linha falhou (fica vermelha)
 *       resultado: { colunas: [Id, Status], linhas: [[107, Cancelado]] }   # opcional: o SELECT da linha
 *       nota: O IF deu verdadeiro, então o PRINT roda.
 * ```
 */

interface LinhaCodigo {
  readonly n: number;
  readonly pedacos: readonly { readonly t: string; readonly c: string }[];
}

function valorVar(v: unknown): ValorVar {
  if (v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return v;
  if (Array.isArray(v)) return v;
  if (v && typeof v === 'object') return v as Record<string, unknown>;
  return null;
}

function passoDe(o: Record<string, unknown>): PassoExecucao | null {
  const l = o['linha'];
  const linha = Array.isArray(l) && l.length >= 1 ? ([Number(l[0]), Number(l[1] ?? l[0])] as const) : Number(l);
  if (Array.isArray(linha) ? !Number.isFinite(linha[0]) : !Number.isFinite(linha as number)) return null;
  const vs = o['vars'] && typeof o['vars'] === 'object' && !Array.isArray(o['vars']) ? (o['vars'] as Record<string, unknown>) : {};
  const s = o['saida'];
  const saida = typeof s === 'string' ? s.split('\n') : Array.isArray(s) ? s.map((x) => String(x)) : typeof s === 'number' ? [String(s)] : undefined;
  const r = o['resultado'] && typeof o['resultado'] === 'object' ? (o['resultado'] as Record<string, unknown>) : null;
  const resultado =
    r && Array.isArray(r['colunas'])
      ? { colunas: (r['colunas'] as unknown[]).map(String), linhas: (Array.isArray(r['linhas']) ? (r['linhas'] as unknown[]) : []).map((x) => (Array.isArray(x) ? x.map(valorVar) : [valorVar(x)])) }
      : undefined;
  return {
    linha,
    vars: Object.fromEntries(Object.entries(vs).map(([k, v]) => [k, valorVar(v)])),
    saida,
    nota: typeof o['nota'] === 'string' ? o['nota'].trim() : undefined,
    pilha: Array.isArray(o['pilha']) ? o['pilha'].map(String) : undefined,
    erro: o['erro'] === true,
    resultado,
  };
}

@Component({
  selector: 'td-vz-execucao',
  imports: [Passos, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vz ex">
      <div class="vz-cab">
        <td-icone nome="activity" [tamanho]="16" />
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="ex-esp"></span>
        <span class="vz-chip">{{ nomeLinguagem() }}</span>
      </div>

      <div class="vz-palco ex-palco">
        <div class="ex-codigo-caixa" #caixa>
          <ol class="ex-codigo" [attr.aria-label]="'Código, ' + linhas().length + ' linhas'">
            @for (l of linhas(); track l.n) {
              @let atual = l.n >= estado().ini && l.n <= estado().fim;
              <li class="ex-l" [class.atual]="atual" [class.erro]="atual && estado().erro" [class.origem]="estado().salto?.de === l.n"
                [class.feita]="executadas().has(l.n) && !atual" [attr.aria-current]="atual ? 'step' : null">
                <span class="ex-n" aria-hidden="true">
                  @if (atual && l.n === estado().ini) {
                    <svg class="ex-seta" viewBox="0 0 10 10"><path d="M2 1.5 8 5 2 8.5z" /></svg>
                  }
                  {{ l.n }}
                </span>
                <code class="ex-c">@for (p of l.pedacos; track $index) {<span [class]="p.c">{{ p.t }}</span>}@if (!l.pedacos.length) {<span>{{ ' ' }}</span>}</code>
                @if (atual && l.n === estado().ini && estado().salto; as s) {
                  <span class="ex-salto" [class.volta]="s.volta">
                    <td-icone [nome]="s.volta ? 'rotate-ccw' : 'arrow-right'" [tamanho]="12" />
                    {{ s.volta ? 'voltou da linha ' + s.de : 'pulou da linha ' + s.de }}
                  </span>
                }
              </li>
            }
          </ol>
        </div>

        <div class="ex-painel">
          @if (estado().pilha.length) {
            <section class="ex-bloco" aria-label="Pilha de chamadas">
              <span class="ex-t">Pilha de chamadas</span>
              <ol class="ex-pilha">
                @for (f of pilhaInvertida(); track $index) {
                  <li [class.topo]="$index === 0">{{ f }}</li>
                }
              </ol>
            </section>
          }

          <section class="ex-bloco" aria-label="Variáveis">
            <span class="ex-t">Variáveis</span>
            @if (estado().vars.length) {
              <table class="ex-vars">
                <tbody>
                  @for (v of estado().vars; track v.nome) {
                    <tr [class.mudou]="v.mudou">
                      <th scope="row">{{ v.nome }}</th>
                      <td>
                        @if (v.antes !== undefined) {
                          <s class="ex-antes">{{ v.antes }}</s>
                        }
                        <span class="ex-valor" [class.nulo]="v.valor === 'NULL' || v.valor === 'null' || v.valor === 'None'">{{ v.valor }}</span>
                        @if (v.nova) {
                          <span class="ex-nova">nova</span>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            } @else {
              <p class="ex-vazio">Nenhuma variável ainda.</p>
            }
          </section>

          @if (estado().resultado; as r) {
            <section class="ex-bloco" [class.agora]="r.agora" aria-label="Resultado">
              <span class="ex-t">Resultado</span>
              <div class="ex-res-rol">
                <table class="ex-res">
                  <thead><tr>@for (c of r.colunas; track $index) {<th>{{ c }}</th>}</tr></thead>
                  <tbody>
                    @for (l of r.linhas; track $index) {
                      <tr>@for (x of l; track $index) {<td>{{ celula(x) }}</td>}</tr>
                    } @empty {
                      <tr><td [attr.colspan]="r.colunas.length" class="ex-vazio">Nenhuma linha</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            </section>
          }

          <section class="ex-bloco" aria-label="Saída">
            <span class="ex-t">{{ linguagem() === 'sql' ? 'Mensagens' : 'Saída' }}</span>
            <div class="ex-saida" role="log" aria-live="polite">
              @for (s of estado().saidas; track $index) {
                <div class="ex-s" [class.agora]="s.agora" [class.erro]="s.erro">{{ s.texto }}</div>
              } @empty {
                <div class="ex-s vazio">(nada ainda)</div>
              }
            </div>
          </section>
        </div>
      </div>

      <td-vz-passos [total]="passos().length || 1" [(atual)]="passo" [legenda]="passos()[passo()]?.nota ?? ''" [intervalo]="2800" />
    </div>
  `,
  styles: `
    :host { display: block; container: ex / inline-size; }
    .ex-esp { flex: 1; }
    .ex-palco { display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr); gap: 12px; align-items: start; }
    @container ex (max-width: 640px) { .ex-palco { grid-template-columns: minmax(0, 1fr); } }

    .ex-codigo-caixa { position: relative; overflow-x: auto; border-radius: 12px; background: #0f172a; scroll-behavior: smooth; }
    .ex-codigo { list-style: none; margin: 0; padding: 10px 0; font: 13px/1.7 var(--f-mono, ui-monospace, Consolas, monospace); color: #e2e8f0; min-width: min-content; }
    .ex-l { position: relative; display: grid; grid-template-columns: 44px auto; align-items: start; padding-right: 12px; border-left: 3px solid transparent; transition: background-color 260ms, border-color 260ms; }
    .ex-n { display: inline-flex; align-items: center; justify-content: flex-end; gap: 4px; padding-right: 10px; color: #64748b; user-select: none; font-variant-numeric: tabular-nums; }
    .ex-c { white-space: pre; }
    .ex-l.feita .ex-n { color: #94a3b8; }
    .ex-l.atual { background: rgba(250, 204, 21, .16); border-left-color: #facc15; }
    .ex-l.atual .ex-n { color: #fde68a; font-weight: 700; }
    .ex-l.erro { background: rgba(248, 113, 113, .2); border-left-color: #f87171; }
    .ex-l.erro .ex-n { color: #fca5a5; }
    .ex-l.origem { background: rgba(148, 163, 184, .1); border-left-color: rgba(148, 163, 184, .5); }
    .ex-seta { width: 9px; height: 9px; fill: #facc15; animation: ex-pulsa 1.2s ease-in-out infinite; }
    .ex-l.erro .ex-seta { fill: #f87171; }
    @keyframes ex-pulsa { 50% { transform: translateX(2px); } }
    .ex-salto {
      grid-column: 2; justify-self: start; display: inline-flex; gap: 4px; align-items: center; margin: 1px 0 4px; padding: 1px 8px; border-radius: 999px;
      font: 600 11px/1.6 var(--f-ui, system-ui, sans-serif); color: #0f172a; background: #fde68a; animation: vz-surge var(--dur-slow) var(--ease);
    }
    .ex-salto.volta { background: #c4b5fd; }
    .kw { color: #7dd3fc; font-weight: 600; } .str { color: #fca5a5; } .num { color: #fcd34d; } .com { color: #94a3b8; font-style: italic; }
    .fn { color: #c4b5fd; } .var { color: #f0abfc; }

    .ex-painel { display: grid; gap: 10px; }
    .ex-bloco { display: grid; gap: 6px; padding: 10px 12px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .ex-t { font-size: var(--t-12); font-weight: 700; color: var(--ink-3); text-transform: uppercase; letter-spacing: .04em; }
    .ex-vazio { margin: 0; color: var(--ink-3); font-size: var(--t-13); font-style: italic; }
    .ex-vars { border-collapse: collapse; width: 100%; font: 13px/1.5 var(--f-mono, ui-monospace, monospace); }
    .ex-vars th { text-align: left; font-weight: 600; color: var(--accent-ink); padding: 4px 8px 4px 0; white-space: nowrap; vertical-align: top; }
    .ex-vars td { padding: 4px 0; color: var(--ink); word-break: break-word; }
    .ex-vars tr + tr th, .ex-vars tr + tr td { border-top: 1px solid var(--line); }
    .ex-vars tr.mudou td { animation: ex-muda 1.4s var(--ease); }
    .ex-vars tr.mudou .ex-valor { font-weight: 700; color: var(--warn-ink); }
    @keyframes ex-muda { 0%, 30% { background: var(--warn-soft); } 100% { background: transparent; } }
    .ex-antes { color: var(--ink-3); margin-right: 6px; }
    .ex-valor.nulo { color: var(--ink-3); font-style: italic; }
    .ex-nova { margin-left: 6px; padding: 0 6px; border-radius: 999px; background: var(--ok-soft); color: var(--ok-ink); font: 700 10.5px/1.6 var(--f-ui, system-ui, sans-serif); }
    .ex-pilha { list-style: none; margin: 0; padding: 0; display: grid; gap: 3px; }
    .ex-pilha li { padding: 4px 10px; border-radius: 8px; background: var(--surface-2); border: 1px solid var(--line); font: 12.5px var(--f-mono, ui-monospace, monospace); color: var(--ink-2); }
    .ex-pilha li.topo { background: var(--accent-soft); border-color: transparent; color: var(--accent-ink); font-weight: 700; animation: vz-surge var(--dur-slow) var(--ease); }
    .ex-saida { display: grid; gap: 2px; padding: 8px 10px; border-radius: 8px; background: #0f172a; font: 12.5px/1.55 var(--f-mono, ui-monospace, monospace); color: #cbd5e1; }
    .ex-s { white-space: pre-wrap; word-break: break-word; }
    .ex-s.agora { color: #fff; animation: vz-surge var(--dur-slow) var(--ease); }
    .ex-s.erro { color: #fca5a5; }
    .ex-s.vazio { color: #64748b; font-style: italic; }
    .ex-res-rol { overflow-x: auto; }
    .ex-res { border-collapse: collapse; width: 100%; font-size: var(--t-13); font-variant-numeric: tabular-nums; }
    .ex-res th { text-align: left; padding: 4px 8px; background: var(--surface-2); color: var(--ink-2); font-weight: 600; }
    .ex-res td { padding: 4px 8px; border-top: 1px solid var(--line); color: var(--ink); white-space: nowrap; }
    .ex-bloco.agora .ex-res td { animation: ex-muda 1.4s var(--ease); }

    @media (prefers-reduced-motion: reduce) {
      .ex-codigo-caixa { scroll-behavior: auto; }
      .ex-seta, .ex-salto, .ex-vars tr.mudou td, .ex-pilha li.topo, .ex-s.agora, .ex-bloco.agora .ex-res td { animation: none !important; }
    }
  `,
})
export default class Execucao {
  readonly dados = input.required<Record<string, unknown>>();

  private readonly caixa = viewChild<ElementRef<HTMLElement>>('caixa');

  protected readonly titulo = computed(() => {
    const t = this.dados()['titulo'];
    return typeof t === 'string' && t.trim() ? t.trim() : 'Execução passo a passo';
  });
  protected readonly linguagem = computed((): Linguagem => linguagemDe(this.dados()['linguagem']));
  protected readonly nomeLinguagem = computed(() => {
    const original = this.dados()['linguagem'];
    const nomes: Record<Linguagem, string> = { sql: 'T-SQL', csharp: 'C#', js: 'JavaScript', python: 'Python', texto: typeof original === 'string' ? original : 'Código' };
    return nomes[this.linguagem()];
  });
  private readonly codigo = computed(() => {
    const c = this.dados()['codigo'];
    return typeof c === 'string' ? c.replace(/\r\n/g, '\n').replace(/\n+$/, '') : '';
  });
  protected readonly linhas = computed((): LinhaCodigo[] => realcar(this.codigo(), this.linguagem()).map((pedacos, i) => ({ n: i + 1, pedacos })));

  protected readonly passos = computed((): PassoExecucao[] => {
    const ps = this.dados()['passos'];
    return (Array.isArray(ps) ? ps : [])
      .map((p) => (p && typeof p === 'object' && !Array.isArray(p) ? passoDe(p as Record<string, unknown>) : null))
      .filter((p): p is PassoExecucao => !!p);
  });

  protected readonly passo = linkedSignal({ source: this.passos, computation: () => 0 });
  protected readonly estado = computed((): EstadoExecucao => estadoNoPasso(this.passos(), this.passo(), this.linguagem(), this.codigo()));
  protected readonly pilhaInvertida = computed(() => [...this.estado().pilha].reverse());
  /** Linhas que já rodaram até o passo atual (o número fica mais claro). */
  protected readonly executadas = computed(() => {
    const s = new Set<number>();
    for (const p of this.passos().slice(0, this.passo())) {
      const [a, b] = Array.isArray(p.linha) ? p.linha : [p.linha as number, p.linha as number];
      for (let n = a; n <= b; n++) s.add(n);
    }
    return s;
  });

  constructor() {
    // Mantém a linha atual visível dentro da caixa do código (sem rolar a página).
    afterRenderEffect(() => {
      this.estado();
      const caixa = this.caixa()?.nativeElement;
      const li = caixa?.querySelector<HTMLElement>('.ex-l.atual');
      if (!caixa || !li) return;
      const topo = li.offsetTop;
      if (topo < caixa.scrollTop + 8 || topo + li.offsetHeight > caixa.scrollTop + caixa.clientHeight - 8) {
        caixa.scrollTop = Math.max(0, topo - caixa.clientHeight / 3);
      }
    });
  }

  protected celula(v: ValorVar): string {
    if (v === null) return this.linguagem() === 'sql' ? 'NULL' : 'null';
    return typeof v === 'object' ? JSON.stringify(v) : String(v);
  }
}
