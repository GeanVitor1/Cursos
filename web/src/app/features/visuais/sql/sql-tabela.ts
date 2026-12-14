import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, input, linkedSignal, viewChild } from '@angular/core';
import { Icone } from '../../../shared/icone';
import { type Coluna, type Tabela, type Valor, bancoExemplo, formatar } from './banco';
import { CodigoSql } from './codigo-sql';
import { numero, tabelasDosDados, texto, textos } from './dados';
import { iguais, quadroDaTabela, rotuloLinha, singular, tipoSql } from './estrutura';
import { Grade } from './grade';
import { type Desfecho, REGRAS, type Regra, chaveGerada, tentarInserir, tentativas, valoresBase } from './tabela-regras';

/**
 * Cena "sql-tabela": a anatomia de uma tabela, para tocar. Três modos:
 * - anatomia: tabela, coluna, linha, valor, tipo e NULL. Tocar numa célula acende a cruz linha × coluna e diz o
 *   valor ("o Estoque do Servidor R1 vale 3"); tocar no cabeçalho acende a coluna inteira; no tipo, explica o tipo.
 * - chaves: a chave primária (única, obrigatória) e as estrangeiras. Tocar num valor de FK acende as linhas com o
 *   mesmo valor (a FK repete) e mostra, ao lado, a linha da outra tabela para onde ela aponta.
 * - regras: a pessoa tenta inserir uma linha (pronta ou digitada) e o banco de verdade (o motor das cenas) recusa
 *   texto em coluna numérica, texto grande demais, NULL onde não pode, Id repetido, FK sem par e CHECK.
 *
 * ```yaml
 * visual:
 *   componente: sql-tabela
 *   tabela: Produtos            # obrigatório: nome no banco de exemplo, ou definição própria:
 *                               #   { nome: Notas, colunas: [Id, Aluno, { nome: Nota, tipo: dec }], linhas: [[1, Ana, 8.5]], pk: Id }
 *   modo: anatomia              # opcional: anatomia | chaves | regras (padrão: anatomia)
 *   modos: [anatomia, regras]   # opcional: abas que a pessoa pode trocar (padrão: só o `modo`, se houver; senão as três)
 *   colunas: [Id, Nome, Estoque]   # opcional (anatomia/chaves): mostrar só estas colunas
 *   linhas: 5                   # opcional (anatomia/chaves): mostrar só as primeiras N linhas
 *   foco: Estoque               # opcional: parte acesa ao abrir: tabela | linha | valor | nulo | pk | <nome da coluna>
 *   simples: true               # opcional (regras): sem o comando INSERT nem a mensagem crua do banco (lições antes do INSERT)
 *   tentativas: [tipo, pk, fk]  # opcional (regras): botões prontos (valida, tipo, tamanho, nulo, pk, fk, check; padrão: os que se aplicam)
 *   nivel: 1                    # opcional: banco do nível (1 a 7)
 * ```
 */
type Modo = 'anatomia' | 'chaves' | 'regras';
const MODOS: readonly { readonly id: Modo; readonly nome: string }[] = [
  { id: 'anatomia', nome: 'Anatomia' },
  { id: 'chaves', nome: 'Chaves' },
  { id: 'regras', nome: 'Regras' },
];

type Sel =
  | { readonly k: 'tabela' }
  | { readonly k: 'coluna'; readonly c: number }
  | { readonly k: 'tipo'; readonly c: number }
  | { readonly k: 'linha'; readonly r: number }
  | { readonly k: 'valor'; readonly r: number; readonly c: number }
  | { readonly k: 'nulo' }
  | { readonly k: 'pk' }
  | { readonly k: 'fk'; readonly c: number };

interface Parte {
  readonly rotulo: string;
  readonly sel: Sel;
}

export function descreverTipo(tipo: string): string {
  const n = /\((\d+)/.exec(tipo)?.[1];
  if (tipo.startsWith('INT')) return 'número inteiro, sem casas decimais';
  if (tipo.startsWith('DECIMAL')) return 'número com casas decimais exatas (dinheiro)';
  if (tipo.startsWith('NVARCHAR')) return `texto de até ${n} caracteres, com acentos e ç (Unicode)`;
  if (tipo.startsWith('VARCHAR')) return `texto de até ${n} caracteres (códigos, siglas, e-mails)`;
  if (tipo === 'DATE') return "data sem hora, escrita 'AAAA-MM-DD'";
  if (tipo.startsWith('DATETIME')) return 'data com hora';
  if (tipo === 'BIT') return 'sim ou não, guardado como 1 ou 0';
  return 'o tipo declarado da coluna';
}

@Component({
  selector: 'td-vz-sql-tabela',
  imports: [Grade, CodigoSql, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vz">
      <div class="vz-cab">
        <td-icone nome="table" [tamanho]="16" />
        <span class="vz-cab-titulo">Tabela {{ tabela().nome }}</span>
        <span class="vzt-esp"></span>
        @if (modos().length > 1) {
          <div class="vz-seg" role="group" aria-label="O que explorar">
            @for (m of modos(); track m.id) {
              <button type="button" [attr.aria-pressed]="modo() === m.id" (click)="trocarModo(m.id)">{{ m.nome }}</button>
            }
          </div>
        }
      </div>

      <div class="vz-palco vzt-palco">
        @if (modo() !== 'regras') {
          <div class="vzt-partes" role="group" aria-label="Partes da tabela">
            <span class="vzt-partes-t">Toque numa parte:</span>
            @for (p of partes(); track p.rotulo) {
              <button type="button" class="vzt-parte" [class.on]="mesma(p.sel)" [attr.aria-pressed]="mesma(p.sel)" (click)="escolher(p.sel)">{{ p.rotulo }}</button>
            }
          </div>

          <div class="vzt-rolagem" #rolagem>
            <div class="vzt-tab" [class.toda]="sel()?.k === 'tabela'" role="grid" [attr.aria-label]="'Tabela ' + tabela().nome"
              [style.--vzt-cols]="colunasCss()">
              <div class="vzt-nome" role="row">
                <button type="button" class="vzt-nome-bt" role="gridcell" (click)="escolher({ k: 'tabela' })">
                  <td-icone nome="table" [tamanho]="14" /> {{ tabela().nome }}
                </button>
                <span class="vzt-dim">{{ visiveis().length }} {{ visiveis().length === 1 ? 'coluna' : 'colunas' }} × {{ linhas().length }} linhas</span>
              </div>
              <div class="vzt-linha vzt-cab" role="row">
                <span class="vzt-alca" role="columnheader"><span class="sr">Linha</span></span>
                @for (ci of visiveis(); track ci) {
                  <div role="columnheader" class="vzt-th" [class]="'vzt-th ' + classeColuna(ci)">
                    <button type="button" class="vzt-th-nome" (click)="tocarCabecalho(ci)">
                      @if (eChave(ci) && modo() === 'chaves') {
                        <td-icone nome="key" [tamanho]="12" />
                      } @else if (eFk(ci) && modo() === 'chaves') {
                        <td-icone nome="link" [tamanho]="12" />
                      }
                      {{ col(ci).nome }}
                    </button>
                    @if (modo() === 'anatomia') {
                      <button type="button" class="vzt-th-tipo" [class.on]="tipoAceso(ci)" (click)="escolher({ k: 'tipo', c: ci })"
                        [attr.aria-label]="'Tipo da coluna ' + col(ci).nome + ': ' + tipo(ci) + (col(ci).nulo ? ', aceita NULL' : ', NOT NULL')">
                        {{ tipo(ci) }}@if (col(ci).nulo) {<i class="nulo">NULL</i>}
                      </button>
                    } @else if (destinoFk(ci); as d) {
                      <span class="vzt-th-ref">→ {{ d }}</span>
                    } @else if (eChave(ci)) {
                      <span class="vzt-th-ref pk">PRIMARY KEY</span>
                    }
                  </div>
                }
              </div>
              @for (l of linhas(); track $index; let r = $index) {
                <div class="vzt-linha" role="row" [class.on]="linhaAcesa(r)">
                  <button type="button" class="vzt-alca" role="rowheader" (click)="escolher({ k: 'linha', r })" [attr.aria-label]="'Linha ' + (r + 1) + ': ' + rotulo(l)">
                    {{ r + 1 }}
                  </button>
                  @for (ci of visiveis(); track ci) {
                    <button type="button" role="gridcell" class="vzt-td" [class]="'vzt-td ' + classeCelula(r, ci)" (click)="escolher({ k: 'valor', r, c: ci })"
                      [attr.aria-label]="col(ci).nome + ' de ' + rotulo(l) + ': ' + mostrar(l[ci], ci)">
                      {{ mostrar(l[ci], ci) }}
                    </button>
                  }
                </div>
              }
              @if (ocultas() > 0) {
                <div class="vzt-mais">… e mais {{ ocultas() }} {{ ocultas() === 1 ? 'linha' : 'linhas' }}</div>
              }
            </div>
          </div>

          @if (ponte(); as p) {
            <div class="vzt-ponte" aria-live="polite">
              <span class="vzt-ponte-de"><td-icone nome="link" [tamanho]="13" /> {{ p.de }}</span>
              <svg class="vzt-ponte-seta" viewBox="0 0 80 20" aria-hidden="true"><path d="M2 10 H70 M62 3 L72 10 L62 17" pathLength="100" /></svg>
              @if (p.linha; as alvo) {
                <div class="vzt-ponte-alvo">
                  <span class="vzt-ponte-t">{{ p.tabela }}</span>
                  <div class="vzt-ponte-cels">
                    @for (c of alvo; track $index) {
                      <span><b>{{ c.nome }}</b>{{ c.v }}</span>
                    }
                  </div>
                </div>
              } @else {
                <div class="vzt-ponte-alvo vazio">{{ p.vazio }}</div>
              }
            </div>
          }
        } @else {
          <!-- Modo regras: a pessoa tenta inserir e o banco confere. -->
          <div class="vzt-regras">
            <div class="vzt-tentativas" role="group" aria-label="Tentativas prontas">
              <span class="vzt-partes-t">Experimente:</span>
              @for (t of prontas(); track t.rotulo) {
                <button type="button" class="vzt-parte" [class.ok]="t.chave === 'valida'" (click)="usar(t.valores)">{{ t.rotulo }}</button>
              }
            </div>
            <form class="vzt-form" (submit)="$event.preventDefault(); inserir()" [attr.aria-label]="'Nova linha em ' + tabela().nome">
              @for (c of tabela().colunas; track c.nome) {
                <label class="vzt-campo" [class.erro]="desfecho()?.coluna === c.nome && !desfecho()?.ok" [class.ok]="!!desfecho()?.ok">
                  <span class="vzt-campo-n">
                    @if (c.nome === tabela().pk) {
                      <td-icone nome="key" [tamanho]="11" />
                    }
                    {{ c.nome }}
                  </span>
                  <span class="vzt-campo-t">{{ tipoDe(c) }}{{ c.nulo ? '' : ' · obrigatória' }}</span>
                  <input type="text" [value]="valores()[c.nome] ?? ''" (input)="mudar(c.nome, $any($event.target).value)" spellcheck="false" autocomplete="off"
                    [placeholder]="c.nome === gerada() ? 'o banco gera' : 'NULL'" />
                </label>
              }
              <div class="vzt-acoes">
                <button type="submit" class="btn btn-primary btn-sm"><td-icone nome="play" [tamanho]="14" /> {{ simples() ? 'Tentar gravar' : 'Tentar inserir' }}</button>
                <button type="button" class="btn btn-ghost btn-sm" (click)="recomecar()"><td-icone nome="rotate-ccw" [tamanho]="14" /> Recomeçar</button>
                <span class="vzt-dica">Campo vazio = NULL{{ gerada() ? '; ' + gerada() + ' vazio = o banco gera' : '' }}.</span>
              </div>
            </form>

            <ol class="vzt-guardas" aria-label="Regras que o banco confere">
              @for (g of guardas(); track g.chave) {
                <li [class]="'vzt-guarda ' + estadoGuarda(g.chave)" [title]="g.texto">
                  <span class="vzt-guarda-m" aria-hidden="true">{{ estadoGuarda(g.chave) === 'barrou' ? '✗' : estadoGuarda(g.chave) === 'passou' ? '✓' : '·' }}</span>
                  {{ g.nome }}
                </li>
              }
            </ol>

            @if (desfecho(); as d) {
              @if (!simples()) {
                <td-vz-codigo-sql [sql]="d.sql" />
              }
              <div class="vzt-msg" [class.erro]="!d.ok" role="status">
                <span class="vzt-msg-t">{{ d.ok ? 'O banco aceitou' : 'O banco recusou' }}</span>
                @if (!simples()) {
                  <code>{{ d.mensagem }}</code>
                }
              </div>
            }
            <td-vz-grade [quadro]="quadroRegras()" [linhasVisiveis]="8" />
          </div>
        }
      </div>

      @if (explicacao(); as e) {
        <p class="vz-explica" [class.risco]="modo() === 'regras' && desfecho()?.ok === false" [class.ok]="modo() === 'regras' && !!desfecho()?.ok" aria-live="polite">{{ e }}</p>
      }
    </div>
  `,
  styles: `
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
    .vzt-esp { flex: 1; }
    .vzt-palco { display: grid; gap: 12px; }
    .vzt-partes, .vzt-tentativas { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .vzt-partes-t { font-size: var(--t-12); color: var(--ink-3); font-weight: 600; margin-right: 2px; }
    .vzt-parte {
      border: 1px solid var(--line); background: var(--surface); color: var(--ink-2); border-radius: 999px; padding: 5px 12px;
      font: inherit; font-size: var(--t-13); font-weight: 600; cursor: pointer; transition: all var(--dur-fast);
    }
    .vzt-parte:hover { border-color: var(--accent); color: var(--ink); }
    .vzt-parte.on { background: var(--accent); border-color: transparent; color: var(--on-accent); }
    .vzt-parte.ok { border-color: rgba(16, 185, 129, .5); }
    .vzt-parte:focus-visible, .vzt-td:focus-visible, .vzt-alca:focus-visible, .vzt-th button:focus-visible, .vzt-nome-bt:focus-visible {
      outline: 2px solid var(--accent); outline-offset: -2px;
    }
    .vzt-rolagem { overflow-x: auto; border-radius: 12px; }
    .vzt-tab {
      position: relative; display: grid; min-width: max-content; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); overflow: hidden;
      font-size: var(--t-13); transition: box-shadow var(--dur);
    }
    .vzt-tab.toda { box-shadow: 0 0 0 3px var(--accent); }
    .vzt-nome { display: flex; align-items: center; gap: 10px; padding: 6px 10px; background: var(--surface-2); border-bottom: 1px solid var(--line); }
    .vzt-nome-bt { display: inline-flex; align-items: center; gap: 6px; border: 0; background: transparent; font: inherit; font-weight: 700; color: var(--ink); cursor: pointer; padding: 4px 6px; border-radius: 6px; }
    .vzt-tab.toda .vzt-nome-bt { background: var(--accent); color: var(--on-accent); }
    .vzt-dim { font-size: var(--t-12); color: var(--ink-3); }
    .vzt-linha { display: grid; grid-template-columns: var(--vzt-cols); border-bottom: 1px solid var(--line); }
    .vzt-linha:last-child { border-bottom: 0; }
    .vzt-cab { background: var(--surface); }
    .vzt-alca {
      border: 0; border-right: 1px solid var(--line); background: var(--surface-2); color: var(--ink-3); font: inherit; font-size: var(--t-12);
      cursor: pointer; display: grid; place-items: center; padding: 0;
    }
    .vzt-linha.on .vzt-alca { background: var(--accent); color: var(--on-accent); }
    .vzt-th { display: grid; gap: 2px; padding: 6px 4px; border-top: 3px solid transparent; transition: background var(--dur-fast); }
    .vzt-th button { border: 0; background: transparent; font: inherit; color: inherit; cursor: pointer; text-align: left; border-radius: 6px; padding: 2px 6px; }
    .vzt-th-nome { display: inline-flex; align-items: center; gap: 4px; font-weight: 700; color: var(--ink); }
    .vzt-th-tipo { font-family: var(--f-mono); font-size: 11px; color: var(--ink-3); display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
    .vzt-th-tipo i { font-style: normal; font-size: 10px; padding: 0 4px; border-radius: 4px; background: var(--surface-3); color: var(--ink-2); }
    .vzt-th-tipo i.nulo { background: var(--warn-soft); color: var(--warn-ink); }
    .vzt-th-tipo.on { background: var(--accent); color: var(--on-accent); }
    .vzt-th-ref { font-size: 11px; color: var(--ink-3); padding: 0 6px; font-family: var(--f-mono); white-space: nowrap; }
    .vzt-th-ref.pk { color: var(--copper-ink); }
    .vzt-th.col { background: var(--accent-soft); border-top-color: var(--accent); }
    .vzt-th.pk { border-top-color: var(--copper); }
    .vzt-th.pk.col, .vzt-th.pk.chave-on { background: var(--copper-soft); }
    .vzt-th.fk { border-top-color: #3b82f6; }
    .vzt-th.fk.col { background: rgba(59, 130, 246, .14); }
    .vzt-td {
      border: 0; background: transparent; font: inherit; color: var(--ink); text-align: left; padding: 7px 10px; cursor: pointer; white-space: nowrap;
      transition: background var(--dur-fast), color var(--dur-fast), opacity var(--dur-fast);
    }
    .vzt-td:hover { background: var(--surface-2); }
    .vzt-td.num { text-align: right; font-variant-numeric: tabular-nums; }
    .vzt-td.nulo { color: var(--ink-3); font-style: italic; }
    .vzt-td.col { background: var(--accent-soft); }
    .vzt-td.cruz { background: rgba(var(--accent-rgb), .14); }
    .vzt-linha.on .vzt-td { background: var(--accent-soft); }
    .vzt-td.val { background: var(--accent) !important; color: var(--on-accent); font-weight: 700; box-shadow: inset 0 0 0 2px var(--accent-ink); }
    .vzt-td.pk { background: var(--copper-soft); color: var(--copper-ink); font-weight: 600; }
    .vzt-td.fk { background: rgba(59, 130, 246, .12); }
    .vzt-td.mesmo { background: rgba(59, 130, 246, .3) !important; font-weight: 800; box-shadow: inset 0 0 0 2px #3b82f6; }
    .vzt-td.apagada { opacity: .4; }
    .vzt-mais { padding: 6px 12px; font-size: var(--t-12); color: var(--ink-3); background: var(--surface-2); }

    .vzt-ponte { display: grid; grid-template-columns: auto 64px minmax(0, 1fr); align-items: center; gap: 8px; animation: vz-surge var(--dur-slow) var(--ease); }
    @media (max-width: 640px) { .vzt-ponte { grid-template-columns: 1fr; justify-items: start; } .vzt-ponte-seta { transform: rotate(90deg); margin-left: 12px; } }
    .vzt-ponte-de { display: inline-flex; gap: 6px; align-items: center; padding: 6px 10px; border-radius: 10px; background: rgba(59, 130, 246, .14); font-weight: 700; font-size: var(--t-13); font-family: var(--f-mono); }
    .vzt-ponte-seta { width: 64px; height: 18px; }
    .vzt-ponte-seta path { fill: none; stroke: #3b82f6; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 100; animation: vzt-traco 600ms var(--ease) both; }
    @keyframes vzt-traco { from { stroke-dashoffset: 100; } to { stroke-dashoffset: 0; } }
    .vzt-ponte-alvo { border: 1px solid #3b82f6; border-radius: 10px; background: var(--surface); padding: 6px 10px; display: grid; gap: 4px; min-width: 0; }
    .vzt-ponte-alvo.vazio { border-style: dashed; color: var(--ink-3); font-size: var(--t-13); }
    .vzt-ponte-t { font-size: var(--t-12); font-weight: 700; color: var(--ink-3); }
    .vzt-ponte-cels { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: var(--t-13); }
    .vzt-ponte-cels b { font-weight: 600; color: var(--ink-3); margin-right: 4px; font-size: var(--t-12); }

    .vzt-regras { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
    .vzt-form { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; padding: 12px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .vzt-campo { display: grid; gap: 2px; padding: 6px 8px; border-radius: 10px; border: 1px solid transparent; transition: border-color var(--dur-fast), background var(--dur-fast); }
    .vzt-campo-n { display: inline-flex; gap: 4px; align-items: center; font-weight: 700; font-size: var(--t-13); }
    .vzt-campo-t { font-family: var(--f-mono); font-size: 11px; color: var(--ink-3); }
    .vzt-campo input {
      margin-top: 2px; width: 100%; box-sizing: border-box; padding: 6px 8px; border-radius: 8px; border: 1px solid var(--line); background: var(--surface-2);
      color: var(--ink); font: 13px var(--f-mono);
    }
    .vzt-campo input:focus-visible { outline: 2px solid var(--accent); outline-offset: 0; }
    .vzt-campo.erro { border-color: var(--risk-ink); background: var(--risk-soft); animation: vzt-treme 380ms var(--ease); }
    .vzt-campo.erro input { border-color: var(--risk-ink); }
    @keyframes vzt-treme { 20%, 60% { transform: translateX(-4px); } 40%, 80% { transform: translateX(4px); } }
    .vzt-acoes { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .vzt-dica { font-size: var(--t-12); color: var(--ink-3); }
    .vzt-guardas { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
    .vzt-guarda {
      display: inline-flex; gap: 6px; align-items: center; padding: 5px 10px; border-radius: 8px; font-size: var(--t-12); font-weight: 700;
      border: 1px solid var(--line); background: var(--surface); color: var(--ink-3); transition: all var(--dur);
    }
    .vzt-guarda.passou { background: var(--ok-soft); color: var(--ok-ink); border-color: transparent; }
    .vzt-guarda.barrou { background: var(--risk-ink); color: #fff; border-color: transparent; transform: scale(1.06); box-shadow: 0 4px 14px rgba(0, 0, 0, .18); }
    .vzt-guarda.apagada { opacity: .45; }
    .vzt-msg { display: grid; gap: 4px; padding: 10px 12px; border-radius: 10px; background: var(--ok-soft); font-size: var(--t-13); animation: vz-surge var(--dur-slow) var(--ease); }
    .vzt-msg.erro { background: var(--risk-soft); }
    .vzt-msg code { font-family: var(--f-mono); white-space: pre-wrap; color: var(--ink); }
    .vzt-msg.erro code { color: var(--risk-ink); }
    .vzt-msg-t { font-size: var(--t-12); font-weight: 700; color: var(--ink-3); text-transform: uppercase; letter-spacing: .04em; }
    @media (prefers-reduced-motion: reduce) { .vzt-campo.erro { animation: none; } }
  `,
})
export default class SqlTabela {
  readonly dados = input.required<Record<string, unknown>>();

  private readonly rolagem = viewChild<ElementRef<HTMLElement>>('rolagem');

  constructor() {
    // Tabela larga no celular: a parte escolhida rola para dentro da vista.
    afterRenderEffect({
      read: () => {
        this.sel();
        const c = this.rolagem()?.nativeElement;
        const el = c?.querySelector<HTMLElement>('.vzt-td.val, .vzt-th.col');
        if (!c || !el) return;
        const ini = el.offsetLeft;
        const fim = ini + el.offsetWidth;
        if (ini < c.scrollLeft + 40 || fim > c.scrollLeft + c.clientWidth) {
          c.scrollTo({ left: Math.max(0, ini - 60), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        }
      },
    });
  }

  /** Banco do nível pedido (as FKs e os nomes vêm dele). */
  private readonly banco = computed(() => bancoExemplo(numero(this.dados()['nivel'], 1, 1, 7)));

  protected readonly tabela = computed((): Tabela => {
    const v = this.dados()['tabela'];
    if (v && typeof v === 'object') {
      const propria = tabelasDosDados({ tabelas: [v] })?.[0];
      if (propria) return propria;
    }
    const nome = texto(v, 'Produtos');
    return this.banco().find((t) => t.nome.toLowerCase() === nome.toLowerCase()) ?? this.banco().find((t) => t.nome === 'Produtos')!;
  });
  /** Banco usado nas tentativas: o do nível, com a tabela da cena no lugar (ou acrescentada, se for própria). */
  private readonly bancoCena = computed(() => [...this.banco().filter((t) => t.nome.toLowerCase() !== this.tabela().nome.toLowerCase()), this.tabela()]);

  protected readonly modos = computed(() => {
    // Regra: a cena mostra só as opções do exemplo. Modo escolhido na tela e sem lista de modos = só ele.
    const lst = textos(this.dados()['modos']);
    const fixo = texto(this.dados()['modo']);
    const pedidos = lst.length ? lst : fixo ? [fixo] : [];
    const ms = MODOS.filter((m) => !pedidos.length || pedidos.includes(m.id));
    return ms.length ? ms : MODOS;
  });
  protected readonly modo = linkedSignal((): Modo => {
    const m = texto(this.dados()['modo']);
    const ok = this.modos().find((x) => x.id === m);
    return ok ? ok.id : this.modos()[0].id;
  });

  // ---- Anatomia e chaves -----------------------------------------------------------------------------------------

  protected readonly visiveis = computed(() => {
    const pedidas = textos(this.dados()['colunas']).map((s) => s.toLowerCase());
    const todas = this.tabela().colunas.map((_, i) => i);
    const f = todas.filter((i) => pedidas.includes(this.tabela().colunas[i].nome.toLowerCase()));
    return f.length ? f : todas;
  });
  private readonly limite = computed(() => numero(this.dados()['linhas'], Infinity, 1));
  protected readonly linhas = computed(() => this.tabela().linhas.slice(0, this.limite()));
  protected readonly ocultas = computed(() => this.tabela().linhas.length - this.linhas().length);
  protected readonly colunasCss = computed(() => `40px ${this.visiveis().map((i) => `minmax(${this.largura(i)}ch, auto)`).join(' ')}`);

  protected readonly sel = linkedSignal<{ t: Tabela; m: Modo }, Sel | null>({
    source: () => ({ t: this.tabela(), m: this.modo() }),
    computation: ({ m }) => this.selInicial(m),
  });

  protected readonly partes = computed((): Parte[] => {
    const t = this.tabela();
    const vis = this.visiveis();
    const ci = vis.find((i) => !this.eChave(i) && !this.eFk(i)) ?? vis[0];
    if (this.modo() === 'chaves') {
      const ps: Parte[] = [];
      if (t.pk) ps.push({ rotulo: `Chave primária (${t.pk})`, sel: { k: 'pk' } });
      for (const f of t.fks ?? []) {
        const c = t.colunas.findIndex((x) => x.nome === f.coluna);
        if (vis.includes(c)) ps.push({ rotulo: `Chave estrangeira (${f.coluna})`, sel: { k: 'fk', c } });
      }
      return ps;
    }
    const r = Math.min(this.linhas().length - 1, 4);
    const ps: Parte[] = [
      { rotulo: 'Tabela', sel: { k: 'tabela' } },
      { rotulo: 'Coluna', sel: { k: 'coluna', c: ci } },
      { rotulo: 'Linha', sel: { k: 'linha', r } },
      { rotulo: 'Valor', sel: { k: 'valor', r, c: vis.find((i) => this.tabela().colunas[i].tipo === 'int' && !this.eChave(i) && !this.eFk(i)) ?? ci } },
      { rotulo: 'Tipo', sel: { k: 'tipo', c: vis.find((i) => this.tabela().colunas[i].tipo === 'dec') ?? ci } },
    ];
    if (this.linhas().some((l) => vis.some((i) => l[i] === null))) ps.push({ rotulo: 'NULL', sel: { k: 'nulo' } });
    return ps;
  });

  /** Linha da outra tabela para onde aponta o valor de FK escolhido. */
  protected readonly ponte = computed(() => {
    const s = this.sel();
    if (this.modo() !== 'chaves' || s?.k !== 'valor' || !this.eFk(s.c)) return null;
    const t = this.tabela();
    const coluna = t.colunas[s.c].nome;
    const fk = t.fks!.find((f) => f.coluna === coluna)!;
    const v = this.linhas()[s.r][s.c];
    const de = `${t.nome}.${coluna} = ${formatar(v)}`;
    if (v === null) return { de, tabela: fk.tabela, linha: null, vazio: 'NULL: ainda não aponta para nenhuma linha (a ligação é opcional).' };
    const pai = this.bancoCena().find((b) => b.nome.toLowerCase() === fk.tabela.toLowerCase());
    if (!pai) return { de, tabela: fk.tabela, linha: null, vazio: `${fk.tabela} não está neste banco.` };
    const ri = pai.colunas.findIndex((c) => c.nome.toLowerCase() === fk.ref.toLowerCase());
    const alvo = pai.linhas.find((l) => iguais(l[ri], v));
    if (!alvo) return { de, tabela: pai.nome, linha: null, vazio: `Não existe ${fk.ref} = ${formatar(v)} em ${pai.nome}: uma linha órfã que o banco recusaria.` };
    const linha = pai.colunas.slice(0, 5).map((c, i) => ({ nome: c.nome, v: formatar(alvo[i], c.tipo) }));
    return { de, tabela: `${pai.nome} (${fk.ref} = ${formatar(v)})`, linha, vazio: '' };
  });

  // ---- Regras ----------------------------------------------------------------------------------------------------

  protected readonly gerada = computed(() => chaveGerada(this.tabela()));
  protected readonly prontas = computed(() => {
    const todas = tentativas(this.tabela(), this.bancoCena());
    const pedidas = textos(this.dados()['tentativas']);
    return pedidas.length ? todas.filter((t) => pedidas.includes(t.chave)) : todas;
  });
  /** Estado da tabela no modo regras (as linhas aceitas ficam). */
  private readonly estado = linkedSignal(() => this.tabela());
  private readonly novas = linkedSignal<Tabela, Valor[]>({ source: this.tabela, computation: () => [] });
  protected readonly valores = linkedSignal(() => valoresBase(this.tabela()));
  protected readonly desfecho = linkedSignal<Tabela, Desfecho | null>({ source: this.tabela, computation: () => null });

  /** Modo regras sem SQL à vista: para lições antes do INSERT. */
  protected readonly simples = computed(() => this.dados()['simples'] === true);
  private nomeRegra(r: { chave: Regra; nome: string }): string {
    return this.simples() && r.chave === 'nulo' ? 'Obrigatória' : r.nome;
  }

  protected readonly guardas = computed(() => {
    const t = this.tabela();
    const pedidas = textos(this.dados()['tentativas']);
    const tem: Record<Regra, boolean> = {
      tipo: true, tamanho: t.colunas.some((c) => c.tipo === 'texto'), nulo: t.colunas.some((c) => !c.nulo), pk: !!t.pk, fk: !!t.fks?.length,
      check: !!t.checks?.length, outro: false,
    };
    // Só as regras do exemplo: com `tentativas`, aparecem só as que elas exercitam.
    return REGRAS.filter((r) => tem[r.chave] && (!pedidas.length || pedidas.includes(r.chave))).map((r) => ({ ...r, nome: this.nomeRegra(r) }));
  });

  protected readonly quadroRegras = computed(() => {
    // Chave repetida: acende a linha que já tem aquele valor (a dona da chave).
    const d = this.desfecho();
    const pk = this.tabela().pk;
    const repetida = d && !d.ok && d.regra === 'pk' && pk ? this.valores()[pk]?.trim() : '';
    return quadroDaTabela(this.estado(), {
      novas: this.novas(),
      destaque: repetida ? [/^\d+$/.test(repetida) ? Number(repetida) : repetida] : [],
      titulo: `${this.tabela().nome}: ${this.estado().linhas.length} linhas`,
    });
  });

  protected readonly explicacao = computed((): string => {
    if (this.modo() === 'regras') {
      const d = this.desfecho();
      if (!d) return this.simples() ? 'Toque numa tentativa ou preencha os campos e tente gravar. O banco confere cada regra antes de aceitar a linha.' : 'Toque numa tentativa ou preencha os campos e tente inserir. O banco confere cada regra antes de aceitar a linha.';
      if (d.ok) return `Passou em todas as regras: a linha entrou (${this.tabela().nome} agora tem ${this.estado().linhas.length} linhas).`;
      const r = REGRAS.find((x) => x.chave === d.regra);
      return r ? `Barrada pela regra ${this.nomeRegra(r)}${d.coluna ? ` na coluna ${d.coluna}` : ''}: ${r.texto} Nada foi gravado.` : 'O banco recusou o comando. Nada foi gravado.';
    }
    return this.textoSel(this.sel());
  });

  // ---- Ações -----------------------------------------------------------------------------------------------------

  protected trocarModo(m: Modo): void {
    this.modo.set(m);
  }

  protected escolher(s: Sel): void {
    this.sel.set(this.mesma(s) ? null : s);
  }

  protected tocarCabecalho(c: number): void {
    if (this.modo() === 'chaves' && this.eFk(c)) this.escolher({ k: 'fk', c });
    else if (this.modo() === 'chaves' && this.eChave(c)) this.escolher({ k: 'pk' });
    else this.escolher({ k: 'coluna', c });
  }

  protected mesma(s: Sel): boolean {
    return JSON.stringify(this.sel()) === JSON.stringify(s);
  }

  protected usar(v: Readonly<Record<string, string>>): void {
    this.valores.set({ ...v });
    this.inserir();
  }

  protected mudar(coluna: string, v: string): void {
    this.valores.update((x) => ({ ...x, [coluna]: v }));
  }

  protected inserir(): void {
    const atual = this.estado();
    const banco = [...this.bancoCena().filter((t) => t.nome !== atual.nome), atual];
    const d = tentarInserir(banco, atual, this.valores());
    this.desfecho.set(d);
    if (d.ok) {
      this.estado.set({ ...atual, linhas: d.linhas });
      this.novas.update((n) => [...n, d.novaChave ?? null]);
    }
  }

  protected recomecar(): void {
    this.estado.set(this.tabela());
    this.novas.set([]);
    this.desfecho.set(null);
    this.valores.set(valoresBase(this.tabela()));
  }

  protected estadoGuarda(r: Regra): string {
    const d = this.desfecho();
    if (!d) return '';
    if (d.ok) return 'passou';
    return d.regra === r ? 'barrou' : 'apagada';
  }

  // ---- Apoio do template -----------------------------------------------------------------------------------------

  protected col(i: number): Coluna {
    return this.tabela().colunas[i];
  }

  protected tipo(i: number): string {
    return tipoSql(this.tabela().nome, this.col(i));
  }

  protected tipoDe(c: Coluna): string {
    return tipoSql(this.tabela().nome, c);
  }

  protected eChave(i: number): boolean {
    return this.col(i)?.nome === this.tabela().pk;
  }

  protected eFk(i: number): boolean {
    return !!this.tabela().fks?.some((f) => f.coluna === this.col(i)?.nome);
  }

  protected destinoFk(i: number): string | null {
    const f = this.tabela().fks?.find((x) => x.coluna === this.col(i).nome);
    return f ? `${f.tabela}.${f.ref}` : null;
  }

  protected rotulo(l: readonly Valor[]): string {
    return rotuloLinha(this.tabela(), l);
  }

  protected mostrar(v: Valor, i: number): string {
    return formatar(v, this.col(i).tipo);
  }

  protected tipoAceso(i: number): boolean {
    const s = this.sel();
    return s?.k === 'tipo' && s.c === i;
  }

  protected linhaAcesa(r: number): boolean {
    const s = this.sel();
    return s?.k === 'linha' && s.r === r;
  }

  protected classeColuna(i: number): string {
    const s = this.sel();
    const cs: string[] = [];
    if (this.modo() === 'chaves' && this.eChave(i)) cs.push('pk');
    if (this.modo() === 'chaves' && this.eFk(i)) cs.push('fk');
    if (s && (s.k === 'coluna' || s.k === 'tipo' || s.k === 'fk' || s.k === 'valor') && s.c === i) cs.push('col');
    if (s?.k === 'pk' && this.eChave(i)) cs.push('col');
    return cs.join(' ');
  }

  protected classeCelula(r: number, i: number): string {
    const s = this.sel();
    const v = this.linhas()[r][i];
    const cs: string[] = [];
    const c = this.col(i);
    if (c.tipo === 'int' || c.tipo === 'dec' || c.tipo === 'bit') cs.push('num');
    if (v === null) cs.push('nulo');
    if (this.modo() === 'chaves') {
      if (this.eChave(i)) cs.push('pk');
      else if (this.eFk(i)) cs.push('fk');
      else cs.push('apagada');
    }
    if (!s) return cs.join(' ');
    switch (s.k) {
      case 'coluna':
      case 'tipo':
      case 'fk':
        if (s.c === i) cs.push('col');
        break;
      case 'pk':
        if (this.eChave(i)) cs.push('col');
        break;
      case 'nulo':
        if (v === null) cs.push('val');
        break;
      case 'valor':
        if (s.r === r && s.c === i) cs.push('val');
        else if (this.modo() === 'chaves' && this.eFk(s.c) && s.c === i && iguais(this.linhas()[s.r][s.c], v)) cs.push('mesmo');
        else if (s.r === r || s.c === i) cs.push('cruz');
        break;
    }
    return cs.join(' ');
  }

  private largura(i: number): number {
    const c = this.col(i);
    let m = Math.max(c.nome.length + 3, this.modo() === 'anatomia' ? Math.min(16, tipoSql(this.tabela().nome, c).length + 2) : 0);
    for (const l of this.linhas()) m = Math.max(m, formatar(l[i], c.tipo).length + 2);
    return Math.min(28, m);
  }

  private selInicial(m: Modo): Sel | null {
    const f = texto(this.dados()['foco']).toLowerCase();
    if (!f || m === 'regras') return null;
    const t = this.tabela();
    if (f === 'tabela') return { k: 'tabela' };
    if (f === 'nulo' || f === 'null') return { k: 'nulo' };
    if (f === 'pk') return t.pk ? { k: 'pk' } : null;
    if (f === 'linha') return { k: 'linha', r: Math.min(4, this.linhas().length - 1) };
    if (f === 'valor') return this.partes().find((p) => p.sel.k === 'valor')?.sel ?? null;
    const c = t.colunas.findIndex((x) => x.nome.toLowerCase() === f);
    if (c < 0) return null;
    return m === 'chaves' && this.eFk(c) ? { k: 'fk', c } : { k: 'coluna', c };
  }

  private textoSel(s: Sel | null): string {
    const t = this.tabela();
    if (!s) {
      return this.modo() === 'chaves'
        ? `Toque na chave primária, numa chave estrangeira ou num valor dela para seguir a ligação.`
        : `Toque numa parte da tabela ${t.nome}: o nome, o cabeçalho de uma coluna, o tipo, o número de uma linha ou uma célula.`;
    }
    const nl = this.tabela().linhas.length;
    switch (s.k) {
      case 'tabela':
        return `Tabela ${t.nome}: guarda um tipo de coisa${t.descricao ? ` (${t.descricao.replace(/\.$/, '').toLowerCase()})` : ''}. Tem ${t.colunas.length} colunas e ${nl} linhas; o cabeçalho não conta como linha.`;
      case 'coluna': {
        const c = t.colunas[s.c];
        return `Coluna ${c.nome}: uma característica que toda linha tem. Tipo ${tipoSql(t.nome, c)} (${descreverTipo(tipoSql(t.nome, c))}), ${c.nulo ? 'aceita NULL' : 'NOT NULL: toda linha precisa ter valor'}. Os ${nl} valores dela estão acesos.`;
      }
      case 'tipo': {
        const c = t.colunas[s.c];
        const ex = t.linhas.find((l) => l[s.c] !== null)?.[s.c] ?? null;
        return `${c.nome} é ${tipoSql(t.nome, c)}: ${descreverTipo(tipoSql(t.nome, c))}. Exemplo: ${formatar(ex, c.tipo)}. Um valor de outro tipo é recusado (veja na aba Regras).`;
      }
      case 'linha': {
        const l = this.linhas()[s.r];
        const partes = t.colunas.slice(1, 5).map((c, i) => `${c.nome} ${formatar(l[i + 1], c.tipo)}`).join(', ');
        return `Linha «${rotuloLinha(t, l)}»: um registro, tudo sobre um item só: ${partes}${t.colunas.length > 5 ? "..." : ""}.`;
      }
      case 'valor': {
        const l = this.linhas()[s.r];
        const c = t.colunas[s.c];
        const v = l[s.c];
        if (this.modo() === 'chaves') return this.textoChave(s.r, s.c);
        if (v === null) return `NULL: na linha «${rotuloLinha(t, l)}», ${c.nome} está sem valor. Não é zero nem texto vazio: é "não existe" ou "não sei". Só aparece porque ${c.nome} aceita NULL.`;
        return `Valor: na linha «${rotuloLinha(t, l)}», a coluna ${c.nome} vale ${formatar(v, c.tipo)}. Cada valor fica no cruzamento de uma linha com uma coluna.`;
      }
      case 'nulo': {
        const casos = this.linhas().flatMap((l) => this.visiveis().filter((i) => l[i] === null).map((i) => `${t.colunas[i].nome} em «${rotuloLinha(t, l)}»`));
        return `NULL marca "sem valor": ${casos.join('; ')}. Não é zero, não é texto vazio. Só colunas que aceitam NULL podem ficar assim.`;
      }
      case 'pk': {
        const pi = t.colunas.findIndex((c) => c.nome === t.pk);
        const vals = t.linhas.map((l) => formatar(l[pi]));
        return `Chave primária ${t.pk}: identifica cada linha sem dúvida. É única (os ${vals.length} valores, de ${vals[0]} a ${vals[vals.length - 1]}, são todos diferentes), obrigatória (nunca NULL) e estável (não muda).`;
      }
      case 'fk': {
        const c = t.colunas[s.c];
        const f = t.fks!.find((x) => x.coluna === c.nome)!;
        const cont = new Map<string, number>();
        for (const l of t.linhas) if (l[s.c] !== null) cont.set(formatar(l[s.c]), (cont.get(formatar(l[s.c])) ?? 0) + 1);
        const rep = [...cont].sort((a, b) => b[1] - a[1])[0];
        const repete = rep && rep[1] > 1 ? ` Pode repetir: ${c.nome} = ${rep[0]} aparece ${rep[1]} vezes (um-para-muitos).` : '';
        return `Chave estrangeira ${c.nome}: guarda o ${f.ref} de uma linha de ${f.tabela}, em vez de copiar os dados dela.${repete} Toque num valor para seguir a ligação.`;
      }
    }
  }

  private textoChave(r: number, ci: number): string {
    const t = this.tabela();
    const l = this.linhas()[r];
    const c = t.colunas[ci];
    const v = l[ci];
    if (this.eChave(ci)) {
      const filhos = this.bancoCena()
        .flatMap((b) => (b.fks ?? []).filter((f) => f.tabela.toLowerCase() === t.nome.toLowerCase()).map((f) => ({ b, f })))
        .map(({ b, f }) => {
          const fi = b.colunas.findIndex((x) => x.nome === f.coluna);
          const n = b.linhas.filter((x) => iguais(x[fi], v)).length;
          return n ? `${n} ${n === 1 ? singular(b.nome) : 'linhas'} em ${b.nome}` : '';
        })
        .filter(Boolean);
      return `${c.nome} = ${formatar(v)} aponta para uma linha só: «${rotuloLinha(t, l)}».${filhos.length ? ` Apontam para ela: ${filhos.join(', ')}.` : ''}`;
    }
    if (this.eFk(ci)) {
      const iguaisN = this.tabela().linhas.filter((x) => iguais(x[ci], v)).length;
      if (v === null) return `${c.nome} é NULL: esta linha ainda não aponta para ninguém. A chave estrangeira aceita NULL quando a ligação é opcional.`;
      const p = this.ponte();
      return `${c.nome} = ${formatar(v)}: siga a seta até ${p?.tabela ?? 'a outra tabela'}.${iguaisN > 1 ? ` O mesmo ${formatar(v)} aparece em ${iguaisN} linhas daqui: a chave estrangeira repete.` : ''}`;
    }
    return `${c.nome} não é chave: é só um dado da linha «${rotuloLinha(t, l)}». As chaves estão em cor.`;
  }
}
