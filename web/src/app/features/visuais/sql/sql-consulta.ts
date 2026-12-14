import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, signal } from '@angular/core';
import { Icone } from '../../../shared/icone';
import { Passos } from '../comum/passos';
import { CodigoSql } from './codigo-sql';
import { booleano, lista, motorDosDados, objeto, texto } from './dados';
import { type Etapa, etapasDaExecucao } from './etapas';
import { Grade } from './grade';

/**
 * Cena "sql-consulta": o laboratório de consultas. A consulta roda num banco de verdade (o motor das cenas, com
 * o banco de exemplo da trilha) e a pessoa acompanha, etapa por etapa, o que cada cláusula faz com as linhas: o
 * FROM traz a tabela, o JOIN casa as linhas, o WHERE testa cada uma (e risca as que saem), o GROUP BY junta em
 * grupos coloridos, o SELECT corta colunas, o ORDER BY faz as linhas deslizarem, o TOP corta o fim. O trecho do
 * código que está executando fica aceso. Em INSERT/UPDATE/DELETE: a tabela antes, as linhas alcançadas, a mudança
 * célula a célula e a tabela depois.
 *
 * ```yaml
 * visual:
 *   componente: sql-consulta
 *   consulta: |                         # obrigatório: um ou mais comandos
 *     SELECT Nome, Preco FROM Produtos
 *     WHERE Preco > 3000 ORDER BY Preco DESC;
 *   titulo: Quais produtos passam de R$ 3.000?   # opcional: a pergunta que a consulta responde
 *   variacoes:                          # opcional: botões que trocam a consulta, para comparar
 *     - rotulo: "= NULL"
 *       consulta: SELECT Nome FROM Clientes WHERE Email = NULL;
 *       nota: "Nenhuma linha: comparar com NULL dá desconhecido."   # aparece no fim
 *     - rotulo: "IS NULL"
 *       consulta: SELECT Nome FROM Clientes WHERE Email IS NULL;
 *   editavel: true                      # opcional: a pessoa pode alterar a consulta e rodar
 *   nivel: 2                            # opcional: banco do nível (1 a 7). Também: tabelas, preparar, hoje
 *   inicio: resultado                   # opcional: abrir no resultado (padrão: na primeira etapa)
 * ```
 */
interface Variacao {
  readonly rotulo: string;
  readonly consulta: string;
  readonly nota?: string;
}

@Component({
  selector: 'td-vz-sql-consulta',
  imports: [Passos, Grade, CodigoSql, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vz">
      <div class="vz-cab">
        <td-icone nome="database" [tamanho]="16" />
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="sqlc-esp"></span>
        @if (variacoes().length > 1 && !editando()) {
          <div class="vz-seg" role="group" aria-label="Variações da consulta">
            @for (v of variacoes(); track $index) {
              <button type="button" [attr.aria-pressed]="variacao() === $index" (click)="trocar($index)">{{ v.rotulo }}</button>
            }
          </div>
        }
        @if (editavel()) {
          <button type="button" class="btn btn-ghost btn-sm" (click)="alternarEdicao()">
            <td-icone [nome]="editando() ? 'rotate-ccw' : 'pencil'" [tamanho]="14" />
            {{ editando() ? 'Voltar ao exemplo' : 'Editar e rodar' }}
          </button>
        }
      </div>

      <div class="vz-palco sqlc-palco">
        @if (editando()) {
          <div class="sqlc-editor">
            <label class="sr" for="sqlc-{{ id }}">Sua consulta</label>
            <textarea id="sqlc-{{ id }}" class="sqlc-area" spellcheck="false" [value]="rascunho()" (input)="rascunho.set($any($event.target).value)"
              (keydown.control.enter)="rodar()" (keydown.meta.enter)="rodar()" rows="5"></textarea>
            <div class="sqlc-acoes">
              <button type="button" class="btn btn-primary btn-sm" (click)="rodar()"><td-icone nome="play" [tamanho]="14" /> Executar</button>
              <span class="sqlc-atalho">Ctrl + Enter</span>
            </div>
          </div>
        }
        <td-vz-codigo-sql [sql]="sql()" [comando]="etapa()?.comando" [trecho]="etapa()?.trecho" />

        @if (etapas().length > 1) {
          <ol class="sqlc-trilho" aria-label="Etapas da execução">
            @for (e of etapas(); track $index) {
              <li>
                <button type="button" class="sqlc-etapa" [class.on]="$index === passo()" [class.feita]="$index < passo()" [class.erro]="e.erro"
                  [attr.aria-current]="$index === passo() ? 'step' : null" (click)="passo.set($index)">
                  {{ e.rotulo }}
                </button>
              </li>
            }
          </ol>
        }

        @if (etapa(); as e) {
          @if (e.fontes; as fs) {
            <div class="sqlc-fontes">
              @for (f of fs; track f.titulo) {
                <td-vz-grade [quadro]="f" [linhasVisiveis]="8" />
              }
            </div>
          }
          @if (e.quadro; as q) {
            <td-vz-grade [quadro]="q" />
          }
          @if (e.mensagem) {
            <div class="sqlc-msg" [class.erro]="e.erro" role="status">
              <span class="sqlc-msg-t">Mensagens</span>
              <code>{{ e.mensagem }}</code>
            </div>
          }
        }
        @if (erroPreparo(); as ep) {
          <p class="callout callout-warn">O preparo desta cena falhou: {{ ep }}</p>
        }
      </div>

      @if (nota() && noFim()) {
        <p class="vz-explica">{{ nota() }}</p>
      }
      <td-vz-passos [total]="etapas().length || 1" [(atual)]="passo" [legenda]="etapa()?.narracao ?? ''" [intervalo]="3200" />
    </div>
  `,
  styles: `
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
    .sqlc-esp { flex: 1; }
    .sqlc-palco { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); }
    .sqlc-palco > * { min-width: 0; }
    .sqlc-editor { display: grid; gap: 8px; }
    .sqlc-area {
      width: 100%; box-sizing: border-box; resize: vertical; min-height: 110px; padding: 12px 14px; border-radius: 12px;
      border: 1px solid var(--line); background: #0f172a; color: #e2e8f0; font: 13.5px/1.6 var(--font-mono, ui-monospace, Consolas, monospace);
    }
    .sqlc-area:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    .sqlc-acoes { display: flex; align-items: center; gap: 10px; }
    .sqlc-atalho { font-size: var(--t-12); color: var(--ink-3); }
    .sqlc-trilho { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .sqlc-trilho li { display: flex; align-items: center; gap: 6px; }
    .sqlc-trilho li + li::before { content: ''; width: 12px; height: 2px; background: var(--line); border-radius: 2px; }
    .sqlc-etapa {
      border: 1px solid var(--line); background: var(--surface); color: var(--ink-3); border-radius: 999px; padding: 4px 11px;
      font: inherit; font-size: var(--t-12); font-weight: 700; letter-spacing: .02em; cursor: pointer; transition: all var(--dur-fast);
    }
    .sqlc-etapa.feita { color: var(--accent-ink); border-color: rgba(var(--accent-rgb), .35); }
    .sqlc-etapa.on { background: var(--accent); color: var(--on-accent); border-color: transparent; box-shadow: 0 0 0 3px rgba(var(--accent-rgb), .2); }
    .sqlc-etapa.erro { color: var(--risk-ink); border-color: var(--risk-ink); }
    .sqlc-etapa.erro.on { background: var(--risk-ink); color: #fff; }
    .sqlc-fontes { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
    .sqlc-msg {
      display: grid; gap: 4px; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--line); background: var(--surface);
      font-size: var(--t-13); animation: vz-surge var(--dur-slow) var(--ease);
    }
    .sqlc-msg code { font-family: var(--font-mono, ui-monospace, Consolas, monospace); white-space: pre-wrap; color: var(--ink); }
    .sqlc-msg.erro { border-color: transparent; background: var(--risk-soft); }
    .sqlc-msg.erro code { color: var(--risk-ink); }
    .sqlc-msg-t { font-size: var(--t-12); font-weight: 700; color: var(--ink-3); text-transform: uppercase; letter-spacing: .04em; }
  `,
})
export default class SqlConsulta {
  readonly dados = input.required<Record<string, unknown>>();

  private static seq = 0;
  protected readonly id = ++SqlConsulta.seq;

  protected readonly variacoes = computed((): Variacao[] => {
    const d = this.dados();
    const vs = lista(d['variacoes'])
      .map(objeto)
      .map((v) => ({ rotulo: texto(v['rotulo'], 'Variação'), consulta: texto(v['consulta']), nota: texto(v['nota']) || undefined }))
      .filter((v) => v.consulta);
    const base = texto(d['consulta']);
    if (!vs.length) return [{ rotulo: 'Consulta', consulta: base, nota: texto(d['nota']) || undefined }];
    // A consulta principal é a primeira variação, se ainda não estiver na lista.
    return vs.some((v) => v.consulta === base) || !base ? vs : [{ rotulo: texto(d['rotulo'], 'Original'), consulta: base, nota: texto(d['nota']) || undefined }, ...vs];
  });

  protected readonly titulo = computed(() => texto(this.dados()['titulo'], 'Consulta no banco de exemplo'));
  protected readonly editavel = computed(() => booleano(this.dados()['editavel'], false));
  protected readonly variacao = linkedSignal({ source: this.variacoes, computation: () => 0 });
  protected readonly editando = signal(false);
  protected readonly rascunho = signal('');
  private readonly editada = signal<string | null>(null);

  protected readonly sql = computed(() => (this.editando() && this.editada() !== null ? this.editada()! : (this.variacoes()[this.variacao()]?.consulta ?? '')));
  protected readonly nota = computed(() => (this.editando() ? undefined : this.variacoes()[this.variacao()]?.nota));

  private readonly execucao = computed(() => {
    const { motor, erroPreparo } = motorDosDados(this.dados());
    return { ex: motor.executar(this.sql()), erroPreparo };
  });
  protected readonly erroPreparo = computed(() => this.execucao().erroPreparo);
  protected readonly etapas = computed((): Etapa[] => {
    const todas = etapasDaExecucao(this.execucao().ex, this.sql());
    return todas;
  });
  protected readonly passo = linkedSignal({
    source: this.etapas,
    computation: (es) => (texto(this.dados()['inicio']) === 'resultado' || this.editada() !== null ? Math.max(0, es.length - 1) : 0),
  });
  protected readonly etapa = computed(() => this.etapas()[this.passo()]);
  protected readonly noFim = computed(() => this.passo() >= this.etapas().length - 1);

  protected trocar(i: number): void {
    this.variacao.set(i);
  }

  protected alternarEdicao(): void {
    if (this.editando()) {
      this.editando.set(false);
      this.editada.set(null);
      return;
    }
    this.rascunho.set(this.sql());
    this.editando.set(true);
  }

  protected rodar(): void {
    this.editada.set(this.rascunho());
  }
}
