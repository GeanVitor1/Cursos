import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { Icone } from '../../../shared/icone';
import { bancoDosDados, lista, objeto, texto } from './dados';
import {
  CENARIOS,
  type Cenario,
  type Estoque,
  type PassoBanco,
  type Quem,
  type ResultadoPlanilha,
  type Venda,
  copia,
  gravarNoBanco,
  produtosDoBanco,
  salvarPlanilha,
  somar,
  sqlDaVenda,
} from './planilha';

/**
 * Cena "planilha-conflito": por que banco de dados. Duas pessoas registram vendas no mesmo estoque, cada uma no
 * seu computador. Na planilha, cada uma abre a própria CÓPIA do arquivo, digita a baixa e salva o arquivo inteiro
 * na pasta: a pessoa escolhe quem salva primeiro e vê o segundo arquivo apagar o trabalho do primeiro (alteração
 * perdida, total errado, estoque negativo que ninguém percebe). No banco, a mesma situação: um lugar só, cada uma
 * manda só a alteração (UPDATE), as duas valem em qualquer ordem, e a regra "estoque não negativo" recusa a venda
 * que não tem estoque. As alterações rodam de verdade no motor das cenas (banco de exemplo, CHECK Estoque >= 0).
 *
 * ```yaml
 * visual:
 *   componente: planilha-conflito
 *   modo: planilha              # opcional: planilha (padrão) | banco
 *   cenario: mesmo              # opcional: mesmo (padrão) | diferentes | negativo
 *   cenarios: [mesmo, negativo] # opcional: cenários oferecidos, só quando comparar é o objetivo (padrão: só o de `cenario`)
 *   tecnico: true              # opcional: mostra o SQL, o CHECK e a mensagem do banco (padrão: linguagem simples)
 *   alternar: true              # opcional: mostra a troca Planilha × Banco (padrão: não; a cena mostra só o `modo`)
 *   pessoas:                    # opcional: "Nome, setor"
 *     - Tiago, expedição
 *     - Sofia, comercial
 *   titulo: Duas pessoas, o mesmo estoque   # opcional
 * ```
 */

interface Pessoa {
  readonly nome: string;
  readonly setor: string;
}

interface LinhaArquivo {
  readonly id: number;
  readonly nome: string;
  readonly valor: number;
  /** Valor antes do último salvamento, quando mudou. */
  readonly antes?: number;
  /** A baixa que estava aqui sumiu no último salvamento. */
  readonly perdeu?: Venda;
  readonly errado?: boolean;
}

const PADRAO: readonly Pessoa[] = [
  { nome: 'Tiago', setor: 'expedição' },
  { nome: 'Sofia', setor: 'comercial' },
];

@Component({
  selector: 'td-vz-planilha-conflito',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vz pc">
      <div class="vz-cab">
        <td-icone [nome]="modo() === 'banco' ? 'database' : 'file-text'" [tamanho]="16" />
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="pc-esp"></span>
        @if (alternar()) {
        <div class="vz-seg" role="group" aria-label="Onde fica o estoque">
          <button type="button" [attr.aria-pressed]="modo() === 'planilha'" (click)="modo.set('planilha')"><td-icone nome="file-text" [tamanho]="14" /> Planilha</button>
          <button type="button" [attr.aria-pressed]="modo() === 'banco'" (click)="modo.set('banco')"><td-icone nome="database" [tamanho]="14" /> Banco de dados</button>
        </div>
        }
      </div>

      <div class="vz-palco pc-palco">
        <div class="pc-topo">
          @if (cenarios().length > 1) {
            <div class="vz-seg" role="group" aria-label="Situação">
              @for (c of cenarios(); track c.chave) {
                <button type="button" [attr.aria-pressed]="cenario().chave === c.chave" (click)="cenarioEscolhido.set(c.chave)">{{ c.rotulo }}</button>
              }
            </div>
          }
          <button type="button" class="btn btn-ghost btn-sm" (click)="ordem.set([])" [disabled]="!ordem().length">
            <td-icone nome="rotate-ccw" [tamanho]="14" /> Recomeçar
          </button>
        </div>

        <div class="pc-grade">
          @for (q of quems; track q) {
            @let p = pessoas()[q];
            @let v = cenario().vendas[q];
            @let feito = ordem().includes(q);
            <section class="pc-pc" [class]="'pc-pc q' + q" [class.feito]="feito" [attr.aria-label]="'Computador de ' + p.nome">
              <header class="pc-pc-cab">
                <span class="pc-av" aria-hidden="true">{{ p.nome.charAt(0) }}</span>
                <span class="pc-quem"><b>{{ p.nome }}</b><small>{{ p.setor }}</small></span>
                @if (feito) {
                  <span class="vz-chip" [class.ok]="modo() === 'banco' ? passoBanco(q)?.ok : ordem()[1] === q" [class.risco]="modo() === 'banco' ? !passoBanco(q)?.ok : ordem().length === 2 && ordem()[0] === q">
                    {{ ordem()[0] === q ? '1º' : '2º' }} a {{ modo() === 'banco' ? 'gravar' : 'salvar' }}
                  </span>
                }
              </header>
              <p class="pc-venda">Vende <b>{{ v.qtd }} × {{ nomeProduto(v.produto) }}</b> ({{ v.motivo }}).</p>

              @if (modo() === 'planilha') {
                <div class="pc-xl">
                  <div class="pc-xl-barra"><td-icone nome="file-text" [tamanho]="13" /> estoque.xlsx <small>cópia aberta às 9:00</small></div>
                  <table class="xl" [attr.aria-label]="'Planilha de ' + p.nome">
                    <thead><tr><th class="xl-n"></th><th>A</th><th>B</th></tr></thead>
                    <tbody>
                      <tr class="xl-h"><td class="xl-n">1</td><td>Produto</td><td class="num">Estoque</td></tr>
                      @for (pr of produtos(); track pr.id; let i = $index) {
                        <tr [class.editada]="pr.id === v.produto">
                          <td class="xl-n">{{ i + 2 }}</td>
                          <td>{{ pr.nome }}</td>
                          <td class="num">
                            @if (pr.id === v.produto) {
                              <span class="xl-antes">{{ pr.estoque }}</span>
                            }
                            <b>{{ copias()[q][pr.id] }}</b>
                          </td>
                        </tr>
                      }
                      <tr class="xl-total"><td class="xl-n">{{ produtos().length + 2 }}</td><td>Total</td><td class="num">{{ soma(copias()[q]) }}</td></tr>
                    </tbody>
                  </table>
                </div>
                <button type="button" class="btn btn-sm pc-acao" [class.btn-primary]="!feito" [disabled]="feito" (click)="agir(q)">
                  <td-icone [nome]="feito ? 'check' : 'arrow-right'" [tamanho]="14" /> {{ feito ? 'Salvo na pasta' : 'Salvar na pasta' }}
                </button>
              } @else {
                <div class="pc-form">
                  <div class="pc-form-barra">Daten · Registrar venda</div>
                  <dl>
                    <div><dt>Produto</dt><dd>{{ nomeProduto(v.produto) }}</dd></div>
                    <div><dt>Quantidade</dt><dd class="tnum">{{ v.qtd }}</dd></div>
                  </dl>
                  @if (tecnico()) {
                    <code class="pc-sql">{{ sql(v) }}</code>
                  }
                </div>
                <button type="button" class="btn btn-sm pc-acao" [class.btn-primary]="!feito" [disabled]="feito" (click)="agir(q)">
                  <td-icone [nome]="feito ? 'check' : 'database'" [tamanho]="14" /> {{ feito ? 'Enviado ao banco' : 'Gravar venda' }}
                </button>
                @if (passoBanco(q); as pb) {
                  <p class="pc-ret" [class.erro]="!pb.ok" role="status">
                    <td-icone [nome]="pb.ok ? 'check-circle' : 'x'" [tamanho]="14" />
                    @if (tecnico()) {
                      {{ pb.ok ? 'Venda gravada: ' + pb.mensagem : 'O banco recusou: ' + pb.mensagem }}
                    } @else {
                      {{ pb.ok ? 'Venda gravada.' : 'O banco recusou: não há estoque para essa venda, e o estoque não pode ficar negativo.' }}
                    }
                  </p>
                }
              }
            </section>
          }

          <section class="pc-centro" [class.banco]="modo() === 'banco'" [attr.aria-label]="modo() === 'banco' ? 'Banco de dados' : 'Pasta compartilhada'">
            @if (modo() === 'planilha') {
              <header class="pc-centro-cab">
                <svg class="pc-pasta" viewBox="0 0 24 20" aria-hidden="true"><path d="M2 4a2 2 0 0 1 2-2h5l2 2.5h9a2 2 0 0 1 2 2V16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z" /></svg>
                <span><b>Pasta compartilhada</b><small>\\\\servidor\\comercial\\estoque.xlsx</small></span>
              </header>
              @if (ultimo() !== null) {
                @let u = ultimo()!;
                @for (k of [ordem().length]; track k) {
                  <div class="pc-pacote" [class]="'pc-pacote q' + u" role="status">
                    <td-icone nome="file-text" [tamanho]="14" /> chegou o arquivo <b>inteiro</b> de {{ pessoas()[u].nome }}: substituiu o anterior
                  </div>
                }
              } @else {
                <p class="pc-dica">As duas abriram o arquivo às 9:00, com o mesmo estoque. Escolha quem salva primeiro.</p>
              }
              <table class="xl xl-centro" aria-label="Arquivo na pasta">
                <thead><tr><th class="xl-n"></th><th>A</th><th>B</th></tr></thead>
                <tbody>
                  <tr class="xl-h"><td class="xl-n">1</td><td>Produto</td><td class="num">Estoque</td></tr>
                  @for (l of linhasArquivo(); track l.id; let i = $index) {
                    <tr [class.mudou]="l.antes !== undefined" [class.perdeu]="!!l.perdeu" [class.errado]="fim() && l.errado">
                      <td class="xl-n">{{ i + 2 }}</td>
                      <td>{{ l.nome }}</td>
                      <td class="num">
                        @if (l.antes !== undefined) {
                          <span class="xl-antes">{{ l.antes }}</span>
                        }
                        <b>{{ l.valor }}</b>
                      </td>
                    </tr>
                    @if (l.perdeu; as pv) {
                      <tr class="xl-nota"><td></td><td colspan="2"><span class="pc-tag risco">a baixa de {{ pessoas()[pv.quem].nome }} (−{{ pv.qtd }}) sumiu</span></td></tr>
                    }
                  }
                  <tr class="xl-total" [class.errado]="fim() && soma(planilha().arquivo) !== soma(planilha().real)">
                    <td class="xl-n">{{ produtos().length + 2 }}</td><td>Total</td><td class="num">{{ soma(arquivoAtual()) }}</td>
                  </tr>
                </tbody>
              </table>
              @if (fim()) {
                <div class="pc-confere" aria-label="Planilha comparada com o estoque de verdade">
                  <span class="pc-confere-t">Conferência no depósito</span>
                  <table>
                    <thead><tr><th>Produto</th><th class="num">Planilha</th><th class="num">De verdade</th></tr></thead>
                    <tbody>
                      @for (pr of produtosAfetados(); track pr.id) {
                        <tr [class.errado]="planilha().arquivo[pr.id] !== planilha().real[pr.id]">
                          <td>{{ pr.nome }}</td><td class="num">{{ planilha().arquivo[pr.id] }}</td><td class="num">{{ planilha().real[pr.id] }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
            } @else {
              <header class="pc-centro-cab">
                <svg class="pc-cilindro" viewBox="0 0 24 28" aria-hidden="true">
                  <ellipse cx="12" cy="5" rx="9" ry="3.2" /><path d="M3 5v18c0 1.8 4 3.2 9 3.2s9-1.4 9-3.2V5" />
                  <path d="M3 11c0 1.8 4 3.2 9 3.2s9-1.4 9-3.2M3 17c0 1.8 4 3.2 9 3.2s9-1.4 9-3.2" />
                </svg>
                <span><b>Banco de dados</b><small>um lugar só, para todo mundo</small></span>
                <span class="vz-chip acento pc-regra" [attr.title]="tecnico() ? 'CHECK (Estoque >= 0)' : null">{{ tecnico() ? 'regra: Estoque ≥ 0' : 'regra: estoque nunca negativo' }}</span>
              </header>
              @if (ultimo() !== null) {
                @let u = ultimo()!;
                @for (k of [ordem().length]; track k) {
                  <div class="pc-pacote" [class]="'pc-pacote q' + u" [class.erro]="!passoBanco(u)?.ok" role="status">
                    <td-icone nome="database" [tamanho]="14" /> chegou <b>só o pedido</b> de {{ pessoas()[u].nome }}: @if (tecnico()) {<code>Estoque − {{ cenario().vendas[u].qtd }}</code>} @else {<b>tirar {{ cenario().vendas[u].qtd }} do estoque</b>}
                    {{ passoBanco(u)?.ok ? 'aplicada ao valor atual' : 'recusada pela regra' }}
                  </div>
                }
              } @else {
                <p class="pc-dica">Ninguém tem cópia: as duas telas gravam no mesmo banco. Escolha quem grava primeiro.</p>
              }
              <table class="xl xl-centro xl-banco" aria-label="Tabela Produtos no banco">
                <thead><tr>@if (tecnico()) {<th class="num">Id</th>}<th>Produto</th><th class="num">Estoque</th></tr></thead>
                <tbody>
                  @for (l of linhasBanco(); track l.id) {
                    <tr [class.mudou]="l.antes !== undefined">
                      @if (tecnico()) {<td class="num">{{ l.id }}</td>}
                      <td>{{ l.nome }}</td>
                      <td class="num">
                        @if (l.antes !== undefined) {
                          <span class="xl-antes">{{ l.antes }}</span>
                        }
                        <b>{{ l.valor }}</b>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
              @if (passosBanco().length) {
                <ol class="pc-log" aria-label="Pedidos recebidos pelo banco">
                  @for (pb of passosBanco(); track $index) {
                    <li [class.erro]="!pb.ok">
                      <td-icone [nome]="pb.ok ? 'check' : 'x'" [tamanho]="13" />
                      @if (tecnico()) {
                        <code>{{ pb.sql }}</code>
                        <small>{{ pessoas()[pb.quem].nome }}{{ pb.ok ? '' : ': recusado (CHECK)' }}</small>
                      } @else {
                        <span>{{ pessoas()[pb.quem].nome }}: tirar {{ cenario().vendas[pb.quem].qtd }} de {{ nomeProduto(cenario().vendas[pb.quem].produto) }}{{ pb.ok ? '' : ' (recusado)' }}</span>
                      }
                    </li>
                  }
                </ol>
              }
            }
          </section>
        </div>
      </div>

      <p class="vz-explica" [class]="'vz-explica ' + explicacao().tom" aria-live="polite">{{ explicacao().texto }}</p>
    </div>
  `,
  styles: `
    :host { display: block; container: pc / inline-size; --q0: var(--info); --q0-soft: var(--info-soft); --q1: var(--copper); --q1-soft: var(--copper-soft); }
    .pc-esp { flex: 1; }
    .pc-palco { display: grid; gap: 12px; }
    .pc-topo { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; }
    .pc-topo .btn { display: inline-flex; gap: 6px; align-items: center; }
    .pc-grade { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, 1fr); gap: 12px; align-items: start; }
    .pc-pc.q0 { order: 0; } .pc-centro { order: 1; } .pc-pc.q1 { order: 2; }
    @container pc (max-width: 820px) {
      .pc-grade { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
      .pc-pc.q1 { order: 1; }
      .pc-centro { order: 2; grid-column: 1 / -1; }
    }
    @container pc (max-width: 520px) {
      .pc-grade { grid-template-columns: minmax(0, 1fr); }
    }

    /* Computador de cada pessoa */
    .pc-pc {
      display: grid; gap: 10px; padding: 12px; border-radius: 14px; background: var(--surface); border: 1px solid var(--line);
      border-top: 4px solid var(--cor); transition: opacity var(--dur) var(--ease);
    }
    .pc-pc.q0 { --cor: var(--q0); --cor-soft: var(--q0-soft); }
    .pc-pc.q1 { --cor: var(--q1); --cor-soft: var(--q1-soft); }
    .pc-pc-cab { display: flex; align-items: center; gap: 8px; }
    .pc-av { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; background: var(--cor); color: #fff; font-weight: 700; flex: none; }
    .pc-quem { display: grid; flex: 1; line-height: 1.25; min-width: 0; }
    .pc-quem small { color: var(--ink-3); font-size: var(--t-12); }
    .pc-venda { margin: 0; font-size: var(--t-13); color: var(--ink-2); line-height: 1.45; }
    .pc-acao { display: inline-flex; gap: 6px; align-items: center; justify-content: center; }

    /* Mini planilha */
    .pc-xl { border: 1px solid var(--line-strong); border-radius: 8px; overflow: hidden; }
    .pc-xl-barra { display: flex; align-items: center; gap: 6px; padding: 5px 8px; background: #1d6f42; color: #fff; font-size: var(--t-12); font-weight: 600; }
    .pc-xl-barra small { opacity: .8; font-weight: 400; margin-left: auto; }
    .xl { border-collapse: collapse; width: 100%; font-size: var(--t-13); font-variant-numeric: tabular-nums; background: var(--surface); }
    .xl th { background: var(--surface-2); color: var(--ink-3); font-weight: 600; font-size: 11px; padding: 2px 6px; border: 1px solid var(--line); }
    .xl td { padding: 4px 6px; border: 1px solid var(--line); color: var(--ink); white-space: nowrap; }
    .xl .xl-n { width: 22px; text-align: center; color: var(--ink-3); background: var(--surface-2); font-size: 11px; }
    .xl .num { text-align: right; }
    .xl-h td:not(.xl-n) { font-weight: 700; }
    .xl-total td:not(.xl-n) { font-weight: 700; border-top: 2px solid var(--line-strong); }
    .xl tr.editada td:not(.xl-n) { background: var(--cor-soft); }
    .xl-antes { color: var(--ink-3); text-decoration: line-through; margin-right: 6px; font-weight: 400; }

    /* Banco: tela de venda */
    .pc-form { border: 1px solid var(--line-strong); border-radius: 8px; overflow: hidden; background: var(--surface); }
    .pc-form-barra { padding: 5px 8px; background: var(--surface-3); font-size: var(--t-12); font-weight: 600; color: var(--ink-2); }
    .pc-form dl { margin: 0; padding: 8px 10px; display: grid; gap: 4px; font-size: var(--t-13); }
    .pc-form dl div { display: flex; justify-content: space-between; gap: 8px; }
    .pc-form dt { color: var(--ink-3); }
    .pc-form dd { margin: 0; font-weight: 600; color: var(--ink); }
    .pc-sql { display: block; margin: 0 8px 8px; padding: 6px 8px; border-radius: 6px; background: #0f172a; color: #e2e8f0; font: 11.5px/1.5 var(--f-mono, ui-monospace, monospace); white-space: pre-wrap; word-break: break-word; }
    .pc-ret { margin: 0; display: flex; gap: 6px; align-items: flex-start; font-size: var(--t-12); color: var(--ok-ink); line-height: 1.45; animation: vz-surge var(--dur-slow) var(--ease); }
    .pc-ret.erro { color: var(--risk-ink); }

    /* Centro: pasta ou banco */
    .pc-centro { display: grid; gap: 10px; padding: 12px; border-radius: 14px; background: var(--surface); border: 1px dashed var(--line-strong); }
    .pc-centro.banco { border-style: solid; }
    .pc-centro-cab { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .pc-centro-cab > span { display: grid; line-height: 1.25; flex: 1; min-width: 0; }
    .pc-centro-cab small { color: var(--ink-3); font-size: var(--t-12); word-break: break-all; }
    .pc-pasta { width: 26px; height: 22px; fill: var(--warn-soft); stroke: var(--warn-ink); stroke-width: 1.4; flex: none; }
    .pc-cilindro { width: 22px; height: 26px; fill: none; stroke: var(--ink-2); stroke-width: 1.5; flex: none; }
    .pc-dica { margin: 0; font-size: var(--t-13); color: var(--ink-3); line-height: 1.45; }
    .pc-pacote {
      display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; padding: 7px 10px; border-radius: 10px; font-size: var(--t-13); line-height: 1.4;
      color: var(--ink); background: var(--cor-soft); border-left: 4px solid var(--cor);
    }
    .pc-pacote.q0 { --cor: var(--q0); --cor-soft: var(--q0-soft); animation: pc-da-esquerda 600ms var(--ease) both; }
    .pc-pacote.q1 { --cor: var(--q1); --cor-soft: var(--q1-soft); animation: pc-da-direita 600ms var(--ease) both; }
    .pc-pacote.erro { background: var(--risk-soft); border-left-color: var(--risk); }
    .pc-pacote code { font-family: var(--f-mono, ui-monospace, monospace); font-weight: 700; }
    @keyframes pc-da-esquerda { from { opacity: 0; transform: translateX(-36px); } to { opacity: 1; transform: none; } }
    @keyframes pc-da-direita { from { opacity: 0; transform: translateX(36px); } to { opacity: 1; transform: none; } }
    .xl-centro tr.mudou td:not(.xl-n) { animation: pc-brilho 1.4s var(--ease); }
    .xl-centro tr.perdeu td:not(.xl-n), .xl-centro tr.errado td:not(.xl-n) { background: var(--risk-soft); }
    .xl-centro tr.xl-nota td { border: 0; padding: 2px 6px 4px; }
    .xl-total.errado td:not(.xl-n) { background: var(--risk-soft); color: var(--risk-ink); }
    @keyframes pc-brilho { 0%, 35% { background: var(--warn-soft); } 100% { background: transparent; } }
    .xl-banco th { font-size: var(--t-12); padding: 5px 8px; text-align: left; }
    .xl-banco th.num { text-align: right; }
    .xl-banco td { padding: 5px 8px; }
    .pc-tag { display: inline-block; padding: 1px 8px; border-radius: 999px; font-size: 11.5px; font-weight: 700; }
    .pc-tag.risco { background: var(--risk-soft); color: var(--risk-ink); }
    .pc-confere { display: grid; gap: 4px; padding: 10px; border-radius: 10px; background: var(--surface-2); animation: vz-surge var(--dur-slow) var(--ease); }
    .pc-confere-t { font-size: var(--t-12); font-weight: 700; color: var(--ink-3); text-transform: uppercase; letter-spacing: .04em; }
    .pc-confere table { border-collapse: collapse; width: 100%; font-size: var(--t-13); font-variant-numeric: tabular-nums; }
    .pc-confere th, .pc-confere td { padding: 4px 6px; text-align: left; border-bottom: 1px solid var(--line); }
    .pc-confere .num { text-align: right; }
    .pc-confere tr.errado td { color: var(--risk-ink); font-weight: 700; }
    .pc-log { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
    .pc-log li { display: grid; grid-template-columns: 16px minmax(0, 1fr); gap: 0 6px; align-items: start; font-size: var(--t-12); color: var(--ok-ink); animation: vz-surge var(--dur-slow) var(--ease); }
    .pc-log li.erro { color: var(--risk-ink); }
    .pc-log code { font-family: var(--f-mono, ui-monospace, monospace); color: var(--ink); word-break: break-word; }
    .pc-log small { grid-column: 2; color: var(--ink-3); }
    .pc-regra { margin-left: auto; }

    @media (prefers-reduced-motion: reduce) {
      .pc-pacote, .xl-centro tr td, .pc-ret, .pc-log li, .pc-confere { animation: none !important; }
    }
  `,
})
export default class PlanilhaConflito {
  readonly dados = input.required<Record<string, unknown>>();

  protected readonly quems: readonly Quem[] = [0, 1];

  protected readonly titulo = computed(() => texto(this.dados()['titulo'], 'Duas pessoas, o mesmo estoque'));
  protected readonly pessoas = computed((): Pessoa[] => {
    const ls = lista(this.dados()['pessoas']);
    return [0, 1].map((i) => {
      const v = ls[i];
      if (typeof v === 'string' && v.trim()) {
        const [n, ...r] = v.split(',');
        return { nome: n.trim(), setor: r.join(',').trim() };
      }
      const o = objeto(v);
      return texto(o['nome']) ? { nome: texto(o['nome']), setor: texto(o['setor']) } : PADRAO[i];
    });
  });

  /** A troca Planilha × Banco só aparece quando a tela pede (alternar: true): o exemplo mostra o que ensina. */
  protected readonly alternar = computed(() => this.dados()['alternar'] === true);
  /** Termos técnicos (SQL, CHECK, mensagem crua do banco) só quando a tela pede: tecnico: true. */
  protected readonly tecnico = computed(() => this.dados()['tecnico'] === true);
  protected readonly cenarios = computed((): Cenario[] => {
    const fixo = texto(this.dados()['cenario']).toLowerCase();
    const lst = lista(this.dados()['cenarios']).map((x) => texto(x).toLowerCase());
    // Regra: a cena mostra só as opções do exemplo. Cenário escolhido na tela e sem lista = só ele.
    // Sem nada na tela: só o cenário padrão (mesmo). Mais de um só com `cenarios:` explícito (comparar é o objetivo).
    const pedidos = lst.length ? lst : [fixo || 'mesmo'];
    const cs = CENARIOS.filter((c) => !pedidos.length || pedidos.includes(c.chave));
    return cs.length ? cs : [...CENARIOS];
  });
  protected readonly cenarioEscolhido = linkedSignal(() => texto(this.dados()['cenario']).toLowerCase());
  protected readonly cenario = computed(() => this.cenarios().find((c) => c.chave === this.cenarioEscolhido()) ?? this.cenarios()[0]);
  protected readonly modo = linkedSignal<'planilha' | 'banco'>(() => (texto(this.dados()['modo']).toLowerCase() === 'banco' ? 'banco' : 'planilha'));

  /** Quem já salvou (planilha) ou gravou (banco), na ordem. Zera ao trocar de modo ou de situação. */
  protected readonly ordem = linkedSignal<{ m: string; c: string }, Quem[]>({ source: () => ({ m: this.modo(), c: this.cenario().chave }), computation: () => [] });
  protected readonly fim = computed(() => this.ordem().length === 2);
  /** Exercício: as duas pessoas gravarem (ver o resultado da ordem escolhida). */
  readonly exercicioConcluido = computed<boolean | null>(() => this.fim());
  protected readonly ultimo = computed((): Quem | null => this.ordem().at(-1) ?? null);

  private readonly tabelas = computed(() => bancoDosDados({ nivel: 1, ...this.dados() }));
  protected readonly produtos = computed(() => produtosDoBanco(undefined, this.tabelas()));
  protected readonly copias = computed((): Record<Quem, Estoque> => ({ 0: copia(this.produtos(), this.cenario().vendas[0]), 1: copia(this.produtos(), this.cenario().vendas[1]) }));

  protected readonly planilha = computed((): ResultadoPlanilha => salvarPlanilha(this.produtos(), this.cenario(), this.ordem()));
  protected readonly arquivoAtual = computed((): Estoque => this.planilha().passos.at(-1)?.arquivo ?? Object.fromEntries(this.produtos().map((p) => [p.id, p.estoque])));

  protected readonly linhasArquivo = computed((): LinhaArquivo[] => {
    const r = this.planilha();
    const ult = r.passos.at(-1);
    const ant = r.passos.at(-2)?.arquivo ?? (ult ? Object.fromEntries(this.produtos().map((p) => [p.id, p.estoque])) : undefined);
    return this.produtos().map((p) => {
      const valor = this.arquivoAtual()[p.id];
      const antes = ant && ant[p.id] !== valor ? ant[p.id] : undefined;
      const perdeu = ult?.apagou.find((v) => v.produto === p.id);
      return { id: p.id, nome: p.nome, valor, antes, perdeu, errado: valor !== r.real[p.id] };
    });
  });

  protected readonly produtosAfetados = computed(() => this.produtos().filter((p) => this.cenario().vendas.some((v) => v.produto === p.id)));

  protected readonly passosBanco = computed((): PassoBanco[] => gravarNoBanco(this.produtos(), this.cenario(), this.ordem(), this.tabelas()));
  protected readonly linhasBanco = computed((): LinhaArquivo[] => {
    const ps = this.passosBanco();
    const atual = ps.at(-1)?.estoque;
    const ant = ps.at(-2)?.estoque;
    return this.produtos().map((p) => {
      const valor = atual ? atual[p.id] : p.estoque;
      const anterior = ps.length ? (ant ? ant[p.id] : p.estoque) : undefined;
      return { id: p.id, nome: p.nome, valor, antes: anterior !== undefined && anterior !== valor ? anterior : undefined };
    });
  });

  protected passoBanco(q: Quem): PassoBanco | undefined {
    return this.passosBanco().find((p) => p.quem === q);
  }

  protected readonly explicacao = computed((): { texto: string; tom: 'ok' | 'risco' | 'aviso' | '' } => {
    const [a, b] = this.pessoas();
    const nome = (q: Quem) => (q === 0 ? a.nome : b.nome);
    const o = this.ordem();
    const c = this.cenario();
    if (this.modo() === 'planilha') {
      if (!o.length) return { texto: `${a.nome} e ${b.nome} abriram a mesma planilha, cada um no seu computador, e já digitaram a venda. Quem salva primeiro? Toque em "Salvar na pasta".`, tom: '' };
      if (o.length === 1) return { texto: `${nome(o[0])} salvou: o arquivo da pasta agora é a cópia de ${nome(o[0])}. A cópia de ${nome(o[0] === 0 ? 1 : 0)} ainda é a das 9:00, sem essa venda. Agora salve a outra.`, tom: '' };
      const r = this.planilha();
      const perdida = r.perdidas[0];
      if (r.negativoEscondido) {
        return {
          texto: `O arquivo de ${nome(o[1])} substituiu o de ${nome(o[0])}. Foram vendidas ${c.vendas[0].qtd + c.vendas[1].qtd} unidades de ${this.nomeProduto(c.vendas[1].produto)}, mas só havia ${this.produtos().find((p) => p.id === c.vendas[1].produto)?.estoque}: o estoque real é ${r.real[c.vendas[1].produto]}, e a planilha mostra ${r.arquivo[c.vendas[1].produto]}. Ninguém foi avisado: a planilha não tem regra que impeça vender o que não existe.`,
          tom: 'risco',
        };
      }
      return {
        texto: `O arquivo de ${nome(o[1])} substituiu o de ${nome(o[0])} inteiro, e a baixa de ${perdida ? nome(perdida.quem) : nome(o[0])} (−${perdida?.qtd ?? ''}) sumiu. ${c.chave === 'diferentes' ? 'Mesmo mexendo em linhas diferentes: quem salva leva o arquivo todo, com os valores antigos das outras linhas.' : 'As duas partiram do mesmo 60, e nenhuma viu a venda da outra.'} O total ficou errado (${somar(r.arquivo, this.produtos())} em vez de ${somar(r.real, this.produtos())}). Troque a ordem: muda quem perde, mas alguém sempre perde.`,
        tom: 'risco',
      };
    }
    if (!o.length) return { texto: `Agora o estoque está num banco de dados. ${a.nome} e ${b.nome} gravam a venda pela tela do sistema, que manda ao banco só a alteração. Quem grava primeiro?`, tom: '' };
    const ps = this.passosBanco();
    if (o.length === 1) {
      return ps[0].ok
        ? { texto: `O banco aplicou a venda de ${nome(o[0])} sobre o valor atual. Grave a outra.`, tom: '' }
        : { texto: `A venda de ${nome(o[0])} pede mais do que existe: o banco recusou. Grave a outra.`, tom: 'aviso' };
    }
    const recusada = ps.find((p) => !p.ok);
    if (recusada) {
      return {
        texto: `A venda de ${nome(recusada.quem)} deixaria o estoque negativo, e o banco recusou na hora. A outra venda vale normalmente. Nada é vendido sem existir: a regra mora no banco, não na atenção das pessoas.`,
        tom: 'ok',
      };
    }
    return {
      texto: `As duas vendas valem, em qualquer ordem: cada venda tira do valor que está no banco naquele momento (${c.vendas
        .map((v) => `${nomeCurto(this.produtos(), v.produto)} −${v.qtd}`)
        .join(', ')}). Um lugar só, nenhuma cópia, nada perdido.`,
      tom: 'ok',
    };
  });

  protected agir(q: Quem): void {
    if (!this.ordem().includes(q)) this.ordem.update((o) => [...o, q]);
  }

  protected nomeProduto(id: number): string {
    return this.produtos().find((p) => p.id === id)?.nome ?? `produto ${id}`;
  }

  protected soma(e: Estoque): number {
    return somar(e, this.produtos());
  }

  protected sql(v: Venda): string {
    return sqlDaVenda(v);
  }
}

function nomeCurto(ps: readonly { id: number; nome: string }[], id: number): string {
  return ps.find((p) => p.id === id)?.nome ?? String(id);
}
