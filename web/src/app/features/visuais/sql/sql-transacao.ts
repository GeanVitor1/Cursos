import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { Icone } from '../../../shared/icone';
import { Passos } from '../comum/passos';
import { type Pedaco, realcar } from '../geral/realce';
import type { Tabela } from './banco';
import { bancoDosDados, lista, motorDosDados, objeto, texto } from './dados';
import { chaveValor } from './motor';
import {
  type ComandoSessao,
  type EstadoComando,
  type IdSessao,
  type Instante,
  type PassoTransacao,
  SESSOES,
  type TabelaBanco,
  rotuloComando,
  simularTransacoes,
  vistaTabela,
} from './transacao-sim';

/**
 * Cena "sql-transacao": duas sessões no mesmo banco, lado a lado, com o banco no meio. Cada passo executa um
 * comando numa sessão (de verdade, no motor das cenas) e a cena mostra o que cada uma enxerga: o banco guarda só
 * o que foi confirmado; a linha alterada dentro de uma transação ganha um cadeado (lock X) com a cor de quem a
 * trancou e o valor novo como rascunho, que só essa sessão vê. Quem precisa da linha trancada fica esperando
 * (relógio girando) até o COMMIT ou o ROLLBACK; o ROLLBACK devolve os valores; erro de restrição no meio do
 * script cancela só aquele comando e o resto segue; impasse (deadlock) escolhe uma vítima; WITH (NOLOCK) lê o
 * rascunho alheio (leitura suja). A faixa do tempo mostra a ordem dos comandos nas duas sessões.
 *
 * ```yaml
 * visual:
 *   componente: sql-transacao
 *   titulo: A tela de estoque congelou          # opcional
 *   sessoes:                                    # opcional: "Nome, papel" ou { nome, papel, id }
 *     - { nome: Tiago, papel: no Management Studio, id: 52 }
 *     - { nome: Sofia, papel: na tela de estoque, id: 58 }
 *   tabela: Produtos                            # opcional: tabela(s) do banco mostradas no meio (ou lista)
 *   colunas: [Id, Nome, Preco]                  # opcional: colunas mostradas (lista, ou { Tabela: [...] })
 *   linhas: [1, 2, 6]                           # opcional: chaves mostradas (lista, ou { Tabela: [...] })
 *   isolamento: rcsi                            # opcional: READ COMMITTED SNAPSHOT (leitura não espera)
 *   vitima: B                                   # opcional: quem perde num impasse (padrão: quem fecha o ciclo)
 *   nivel: 6                                    # opcional: banco do nível. Também: tabelas, preparar, hoje
 *   identidade: { Pedidos: 110 }                # opcional: próximo número do IDENTITY (quando um já foi gasto antes)
 *   passos:                                     # obrigatório: um comando (ou script) por passo
 *     - sessao: A                               # A ou B (ou o nome da pessoa)
 *       hora: "12:00"                           # opcional
 *       sql: BEGIN TRAN; UPDATE Produtos SET Preco = 4099.00 WHERE Id = 1;
 *       nota: O Tiago altera o preço e sai para almoçar.   # opcional: narração (senão, a cena narra)
 *     - sessao: B
 *       sql: SELECT Nome, Preco FROM Produtos WHERE Id = 1;
 *     - sessao: A
 *       sql: COMMIT;
 * ```
 */

/** { Pedidos: 110 } vindo do YAML: só números inteiros positivos. */
function identidadeDosDados(v: unknown): Record<string, number> | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const r: Record<string, number> = {};
  for (const [k, n] of Object.entries(v as Record<string, unknown>)) if (Number.isInteger(Number(n)) && Number(n) > 0) r[k] = Number(n);
  return r;
}

interface InfoSessao {
  readonly id: IdSessao;
  readonly nome: string;
  readonly papel: string;
  readonly numero: number;
  readonly inicial: string;
}

interface VistaComando extends ComandoSessao {
  readonly linhas: Pedaco[][];
  readonly agora: boolean;
}

interface Celula {
  readonly rotulo: string;
  readonly tipo: 'cmd' | 'espera' | 'acordou' | 'tran' | '';
  readonly tran: boolean;
  /** O comando enviado neste passo ficou esperando. */
  readonly parou?: boolean;
  readonly marca?: 'erro' | 'vitima' | 'acordou';
}

const ESTADO_ICONE: Record<EstadoComando, string> = {
  ok: 'check',
  erro: 'x',
  cancelado: 'x',
  esperando: 'clock',
  vitima: 'skull',
  ignorado: 'skip-forward',
};
const ESTADO_TEXTO: Record<EstadoComando, string> = {
  ok: 'executado',
  erro: 'erro',
  cancelado: 'cancelado',
  esperando: 'esperando',
  vitima: 'vítima do impasse',
  ignorado: 'não executado',
};

const PADRAO: Record<IdSessao, { nome: string; papel: string; numero: number }> = {
  A: { nome: 'Tiago', papel: 'no Management Studio', numero: 52 },
  B: { nome: 'Sofia', papel: 'na tela de estoque', numero: 58 },
};

function sessaoDe(v: unknown, nomes: Record<IdSessao, string>): IdSessao | null {
  const s = typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '';
  if (/^(a|1)$/i.test(s)) return 'A';
  if (/^(b|2)$/i.test(s)) return 'B';
  const n = s.toLowerCase();
  if (n && n === nomes.A.toLowerCase()) return 'A';
  if (n && n === nomes.B.toLowerCase()) return 'B';
  return null;
}

/** Tabelas citadas pelos comandos, na ordem em que aparecem. */
function tabelasCitadas(passos: readonly PassoTransacao[], banco: readonly Tabela[]): string[] {
  const out: string[] = [];
  const re = /\b(?:FROM|JOIN|UPDATE|INTO)\s+(?:dbo\.)?\[?(\w+)\]?/gi;
  for (const p of passos) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(p.sql))) {
      const t = banco.find((x) => x.nome.toLowerCase() === m![1].toLowerCase());
      if (t && !out.includes(t.nome)) out.push(t.nome);
    }
  }
  return out;
}

/** Colunas que os comandos alteram numa tabela (SET X = ...). */
function colunasAlteradas(passos: readonly PassoTransacao[], t: Tabela): string[] {
  const out = new Set<string>();
  const re = new RegExp(`UPDATE\\s+(?:dbo\\.)?\\[?${t.nome}\\]?\\s+SET\\s+([\\s\\S]*?)(?:\\bWHERE\\b|\\bFROM\\b|;|$)`, 'gi');
  for (const p of passos) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(p.sql))) {
      for (const parte of m[1].split(',')) {
        const col = /^\s*(?:\w+\.)?\[?(\w+)\]?\s*=/.exec(parte)?.[1];
        const c = col && t.colunas.find((x) => x.nome.toLowerCase() === col.toLowerCase());
        if (c) out.add(c.nome);
      }
    }
  }
  return [...out];
}

@Component({
  selector: 'td-vz-sql-transacao',
  imports: [Passos, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vz tx">
      <div class="vz-cab">
        <td-icone nome="database" [tamanho]="16" />
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="tx-esp"></span>
        @if (instante().hora; as h) {
          <span class="vz-chip tnum"><td-icone nome="clock" [tamanho]="13" /> {{ h }}</span>
        }
        <span class="vz-chip" [title]="rcsi() ? 'Leitura não espera: recebe a última versão confirmada' : 'Padrão do SQL Server: só se lê o que foi confirmado'">
          {{ rcsi() ? 'READ COMMITTED SNAPSHOT' : 'READ COMMITTED' }}
        </span>
      </div>

      <div class="vz-palco tx-palco">
        <div class="tx-tempo" role="group" aria-label="Linha do tempo: o comando de cada sessão, passo a passo">
          <div class="tx-tempo-grade" [style.--tx-n]="faixa().length">
            @for (s of sessoes(); track s.id) {
              <span class="tx-tempo-nome" [class]="'tx-tempo-nome s' + s.id">{{ s.nome }}</span>
              @for (c of faixa(); track $index) {
                <button type="button" class="tx-tempo-cel" [class]="'tx-tempo-cel s' + s.id + ' ' + c[s.id].tipo"
                  [class.tran]="c[s.id].tran" [class.on]="$index + 1 === passo()" [class.futuro]="$index + 1 > passo()"
                  [class.erro]="c[s.id].marca === 'erro'" [class.vitima]="c[s.id].marca === 'vitima'" [class.parou]="c[s.id].parou" tabindex="-1"
                  [attr.aria-label]="'Passo ' + ($index + 1) + ', ' + s.nome + ': ' + (c[s.id].tipo === 'espera' || c[s.id].parou ? 'esperando' : c[s.id].tipo === 'acordou' ? 'sai da espera' : c[s.id].rotulo || (c[s.id].tran ? 'transação aberta' : 'nada'))"
                  [attr.aria-current]="$index + 1 === passo() ? 'step' : null" (click)="passo.set($index + 1)">
                  @if (c[s.id].tipo === 'espera' || c[s.id].parou) {
                    <td-icone nome="clock" [tamanho]="12" />
                  }
                  @if (c[s.id].tipo !== 'espera') {
                    {{ c[s.id].rotulo }}
                  }
                </button>
              }
            }
          </div>
        </div>

        <div class="tx-grade">
          @for (s of sessoes(); track s.id) {
            @let e = instante().sessoes[s.id];
            <section class="tx-sessao" [class]="'tx-sessao s' + s.id" [class.ativa]="instante().sessao === s.id" [class.esperando]="!!e.esperando"
              [attr.aria-label]="'Sessão ' + s.numero + ': ' + s.nome">
              <header class="tx-sessao-cab">
                <span class="tx-av" aria-hidden="true">{{ s.inicial }}</span>
                <span class="tx-quem">
                  <b>{{ s.nome }}</b>
                  <small>{{ s.papel ? s.papel + ' · ' : '' }}sessão {{ s.numero }}</small>
                </span>
                @if (vitima(s.id)) {
                  <span class="vz-chip risco">Vítima</span>
                } @else if (e.esperando) {
                  <span class="vz-chip aviso">Esperando</span>
                } @else if (e.emTransacao) {
                  <span class="vz-chip acento"><td-icone nome="lock" [tamanho]="12" /> Transação aberta</span>
                } @else {
                  <span class="vz-chip">Sem transação</span>
                }
              </header>

              <ol class="tx-janela" [attr.aria-label]="'Comandos de ' + s.nome">
                @if (ocultos(s.id); as n) {
                  <li class="tx-ocultos">+ {{ n }} {{ n === 1 ? 'comando anterior' : 'comandos anteriores' }}</li>
                }
                @for (c of comandos(s.id); track $index) {
                  <li class="tx-cmd" [class]="'tx-cmd ' + c.estado" [class.agora]="c.agora">
                    <span class="tx-cmd-ic" [attr.aria-label]="estadoTexto[c.estado]" role="img">
                      @if (c.estado === 'esperando') {
                        <svg class="tx-relogio" viewBox="0 0 24 24" aria-hidden="true">
                          <circle cx="12" cy="12" r="9" />
                          <line class="tx-ponteiro" x1="12" y1="12" x2="12" y2="6.5" />
                          <line x1="12" y1="12" x2="15" y2="12" />
                        </svg>
                      } @else {
                        <td-icone [nome]="estadoIcone[c.estado]" [tamanho]="13" />
                      }
                    </span>
                    <code class="tx-sql">@for (l of c.linhas; track $index) {<span class="tx-linha">@for (p of l; track $index) {<span [class]="p.c">{{ p.t }}</span>}</span>}</code>
                    @if (c.mensagem && (c.estado !== 'ok' || c.agora)) {
                      <span class="tx-msg">{{ c.mensagem }}</span>
                    }
                  </li>
                } @empty {
                  <li class="tx-vazio">Nenhum comando ainda.</li>
                }
              </ol>

              @if (e.esperando; as w) {
                <div class="tx-espera" role="status">
                  <svg class="tx-relogio grande" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <line class="tx-ponteiro" x1="12" y1="12" x2="12" y2="6.5" />
                    <line x1="12" y1="12" x2="15" y2="12" />
                  </svg>
                  <span>Esperando <b>{{ w.rotulo }}</b>, trancada por {{ outraInfo(s.id).nome }}. Sem erro: só espera.</span>
                </div>
              }

              @if (!e.esperando && e.resultado; as r) {
                <div class="tx-res" [class.novo]="r.passo === instante().passo" [class.suja]="r.suja">
                  <span class="tx-res-t">O que {{ s.nome }} recebeu</span>
                  <table>
                    <thead>
                      <tr>
                        @for (c of r.colunas; track $index) {
                          <th [class.num]="r.numericas[$index]">{{ c }}</th>
                        }
                      </tr>
                    </thead>
                    <tbody>
                      @for (l of r.linhas.slice(0, 6); track $index) {
                        <tr>
                          @for (v of l; track $index) {
                            <td [class.num]="r.numericas[$index]">{{ v }}</td>
                          }
                        </tr>
                      } @empty {
                        <tr><td [attr.colspan]="r.colunas.length" class="tx-nada">Nenhuma linha</td></tr>
                      }
                    </tbody>
                  </table>
                  @if (r.linhas.length > 6) {
                    <span class="tx-mais">+ {{ r.linhas.length - 6 }} linhas</span>
                  }
                  @if (r.suja) {
                    <span class="tx-suja"><td-icone nome="alert-triangle" [tamanho]="13" /> Leitura suja: valor que ainda não foi confirmado.</span>
                  }
                </div>
              }
            </section>
          }

          <section class="tx-banco" aria-label="Banco de dados: o que está confirmado">
            <header class="tx-banco-cab">
              <svg class="tx-cilindro" viewBox="0 0 24 28" aria-hidden="true">
                <ellipse cx="12" cy="5" rx="9" ry="3.2" />
                <path d="M3 5v18c0 1.8 4 3.2 9 3.2s9-1.4 9-3.2V5" />
                <path d="M3 11c0 1.8 4 3.2 9 3.2s9-1.4 9-3.2M3 17c0 1.8 4 3.2 9 3.2s9-1.4 9-3.2" />
              </svg>
              <span><b>Banco</b><small>o que está confirmado</small></span>
            </header>
            @for (t of tabelasVista(); track t.nome) {
              <div class="tx-tab">
                <span class="tx-tab-nome">{{ t.nome }}</span>
                <div class="tx-tab-rol">
                  <table class="tx-tab-t" [attr.aria-label]="'Tabela ' + t.nome">
                    <thead>
                      <tr>
                        <th class="tx-trava"><span class="sr">Cadeado</span></th>
                        @for (c of t.colunas; track c.nome) {
                          <th [class.num]="c.numerica">{{ c.nome }}</th>
                        }
                      </tr>
                    </thead>
                    <tbody>
                      @for (l of t.linhas; track l.chave) {
                        <tr [class]="l.dono ? 'dono s' + l.dono : ''" [class.nova]="l.rascunho === 'nova'" [class.apagada]="l.rascunho === 'apagada'"
                          [class.confirmada]="l.confirmada" [class.desfeita]="l.desfeita">
                          <td class="tx-trava">
                            @if (l.dono) {
                              <svg class="tx-cadeado" [class]="'tx-cadeado s' + l.dono" viewBox="0 0 16 16" role="img"
                                [attr.aria-label]="'Trancada por ' + info(l.dono).nome + ' (lock X)'">
                                <path d="M5 7V5a3 3 0 0 1 6 0v2" />
                                <rect x="3" y="7" width="10" height="7.5" rx="1.6" />
                              </svg>
                            } @else if (l.desfeita) {
                              <td-icone nome="rotate-ccw" [tamanho]="13" />
                            } @else if (l.confirmada) {
                              <td-icone nome="check" [tamanho]="13" />
                            }
                          </td>
                          @for (c of l.celulas; track $index) {
                            <td [class.num]="t.colunas[$index]?.numerica" [class.nulo]="c.nulo" [class.com-pend]="c.pendente !== undefined && !!l.dono">
                              <span class="tx-v">{{ c.v }}</span>
                              @if (c.pendente !== undefined && l.dono) {
                                <span class="tx-pend" [class]="'tx-pend s' + l.dono" [attr.aria-label]="'rascunho de ' + info(l.dono).nome + ': ' + c.pendente">→ {{ c.pendente }}</span>
                              }
                            </td>
                          }
                        </tr>
                        @if (l.dono || l.espera || l.desfeita) {
                          <tr class="tx-nota-linha">
                            <td></td>
                            <td [attr.colspan]="t.colunas.length">
                              @if (l.dono) {
                                <span [class]="'tx-tag s' + l.dono">
                                  {{ l.rascunho === 'nova' ? 'linha nova' : l.rascunho === 'apagada' ? 'apagada' : 'alterada' }} por {{ info(l.dono).nome }}: só {{ info(l.dono).nome }} vê
                                </span>
                              }
                              @if (l.espera) {
                                <span [class]="'tx-tag espera s' + l.espera">
                                  <svg class="tx-relogio" viewBox="0 0 24 24" aria-hidden="true">
                                    <circle cx="12" cy="12" r="9" />
                                    <line class="tx-ponteiro" x1="12" y1="12" x2="12" y2="6.5" />
                                  </svg>
                                  {{ info(l.espera).nome }} espera
                                </span>
                              }
                              @if (l.desfeita && !l.dono) {
                                <span class="tx-tag desfeita">desfeito: voltou ao valor de antes</span>
                              }
                            </td>
                          </tr>
                        }
                      }
                    </tbody>
                  </table>
                </div>
              </div>
            }
            <p class="tx-legenda">
              <svg class="tx-cadeado" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 7V5a3 3 0 0 1 6 0v2" /><rect x="3" y="7" width="10" height="7.5" rx="1.6" /></svg>
              lock X: até o COMMIT ou o ROLLBACK, só quem trancou lê ou altera a linha. A seta é o valor ainda não confirmado.
            </p>
          </section>
        </div>
      </div>

      @if (instante().registro && instante().registro !== instante().narracao) {
        <p class="vz-explica tx-registro" [class.risco]="!!instante().impasse"><strong>No banco:</strong> {{ instante().registro }}</p>
      }
      <td-vz-passos [total]="instantes().length" [(atual)]="passo" [legenda]="instante().narracao" [intervalo]="3800" />
    </div>
  `,
  styles: `
    :host { display: block; container: tx / inline-size; --sa: var(--info); --sa-soft: var(--info-soft); --sb: var(--copper); --sb-soft: var(--copper-soft); }
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
    .tx-esp { flex: 1; }
    .tx-palco { display: grid; gap: 14px; }

    /* Linha do tempo: duas faixas, uma por sessão */
    .tx-tempo { overflow-x: auto; padding-bottom: 2px; }
    .tx-tempo-grade { display: grid; grid-template-columns: auto repeat(var(--tx-n), minmax(54px, 1fr)); gap: 4px 3px; align-items: center; min-width: min-content; }
    .tx-tempo-nome { font-size: var(--t-12); font-weight: 700; padding-right: 8px; white-space: nowrap; }
    .tx-tempo-nome.sA { color: var(--sa); } .tx-tempo-nome.sB { color: var(--sb); }
    .tx-tempo-cel {
      height: 28px; border: 1px dashed transparent; border-radius: 7px; background: transparent; color: var(--ink-3); cursor: pointer;
      font: 700 10.5px/1 var(--f-mono, ui-monospace, monospace); letter-spacing: .02em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      padding: 0 4px; display: inline-flex; align-items: center; justify-content: center; transition: opacity var(--dur-fast), box-shadow var(--dur-fast);
    }
    .tx-tempo-cel.tran.sA { background: color-mix(in srgb, var(--sa) 10%, transparent); }
    .tx-tempo-cel.tran.sB { background: color-mix(in srgb, var(--sb) 12%, transparent); }
    .tx-tempo-cel.cmd.sA { background: var(--sa); color: #fff; }
    .tx-tempo-cel.cmd.sB { background: var(--sb); color: #fff; }
    .tx-tempo-cel.espera { border-color: var(--warn); color: var(--warn-ink); background: repeating-linear-gradient(135deg, var(--warn-soft) 0 5px, transparent 5px 10px); }
    .tx-tempo-cel { gap: 4px; }
    .tx-tempo-cel.parou { box-shadow: inset 0 -3px 0 var(--warn); }
    .tx-tempo-cel.acordou { border: 1px solid var(--ok); color: var(--ok-ink); background: var(--ok-soft); font-family: inherit; }
    .tx-tempo-cel.erro { box-shadow: inset 0 -3px 0 var(--risk); }
    .tx-tempo-cel.vitima { background: var(--risk) !important; color: #fff; }
    .tx-tempo-cel.futuro { opacity: .28; }
    .tx-tempo-cel.on { box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--accent); }
    .tx-tempo-cel:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

    .tx-grade { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr) minmax(0, 1fr); gap: 12px; align-items: start; }
    .tx-banco { order: 1; }
    .tx-sessao.sA { order: 0; } .tx-sessao.sB { order: 2; }

    /* Sessões */
    .tx-sessao {
      display: grid; gap: 10px; padding: 12px; border-radius: 14px; background: var(--surface); border: 1px solid var(--line);
      border-top: 4px solid var(--cor); transition: box-shadow var(--dur) var(--ease);
    }
    .tx-sessao.sA { --cor: var(--sa); --cor-soft: var(--sa-soft); }
    .tx-sessao.sB { --cor: var(--sb); --cor-soft: var(--sb-soft); }
    .tx-sessao.ativa { box-shadow: 0 0 0 3px color-mix(in srgb, var(--cor) 30%, transparent); }
    .tx-sessao.esperando { background: linear-gradient(var(--warn-soft), var(--warn-soft)), var(--surface); }
    .tx-sessao-cab { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .tx-av { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; background: var(--cor); color: #fff; font-weight: 700; flex: none; }
    .tx-quem { display: grid; flex: 1 1 130px; min-width: 0; line-height: 1.25; }
    .tx-quem b { color: var(--ink); }
    .tx-quem small { color: var(--ink-3); font-size: var(--t-12); }

    .tx-janela { list-style: none; margin: 0; padding: 8px; display: grid; gap: 6px; border-radius: 10px; background: #0f172a; min-height: 52px; }
    .tx-ocultos, .tx-vazio { color: #94a3b8; font-size: var(--t-12); padding: 2px 4px; }
    .tx-cmd { display: grid; grid-template-columns: 18px minmax(0, 1fr); gap: 2px 6px; padding: 5px 6px; border-radius: 7px; color: #e2e8f0; opacity: .62; }
    .tx-cmd.agora { opacity: 1; background: rgba(250, 204, 21, .14); box-shadow: inset 0 0 0 1px rgba(250, 204, 21, .35); animation: vz-surge var(--dur-slow) var(--ease); }
    .tx-cmd.esperando { opacity: 1; }
    .tx-cmd-ic { display: grid; place-items: center; height: 18px; color: #86efac; }
    .tx-cmd.erro .tx-cmd-ic, .tx-cmd.cancelado .tx-cmd-ic, .tx-cmd.vitima .tx-cmd-ic { color: #fca5a5; }
    .tx-cmd.esperando .tx-cmd-ic { color: #fcd34d; }
    .tx-cmd.ignorado .tx-cmd-ic { color: #94a3b8; }
    .tx-cmd.cancelado .tx-sql, .tx-cmd.ignorado .tx-sql { text-decoration: line-through; text-decoration-color: rgba(252, 165, 165, .7); }
    .tx-sql { font: 12.5px/1.5 var(--f-mono, ui-monospace, Consolas, monospace); white-space: pre-wrap; word-break: break-word; }
    .tx-linha { display: block; }
    .tx-sql .kw { color: #7dd3fc; font-weight: 600; } .tx-sql .str { color: #fca5a5; } .tx-sql .num { color: #fcd34d; }
    .tx-sql .com { color: #94a3b8; font-style: italic; } .tx-sql .fn { color: #c4b5fd; } .tx-sql .var { color: #f0abfc; }
    .tx-msg { grid-column: 2; font-size: 11.5px; line-height: 1.4; color: #cbd5e1; }
    .tx-cmd.cancelado .tx-msg, .tx-cmd.erro .tx-msg, .tx-cmd.vitima .tx-msg { color: #fca5a5; }
    .tx-cmd.esperando .tx-msg { color: #fde68a; }

    .tx-relogio { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; flex: none; }
    .tx-relogio.grande { width: 26px; height: 26px; color: var(--warn-ink); }
    .tx-ponteiro { transform-origin: 12px 12px; animation: tx-gira 1.6s linear infinite; }
    @keyframes tx-gira { to { transform: rotate(360deg); } }
    .tx-espera { display: flex; gap: 10px; align-items: center; padding: 8px 10px; border-radius: 10px; border: 1px dashed var(--warn); color: var(--ink); font-size: var(--t-13); line-height: 1.4; animation: vz-surge var(--dur-slow) var(--ease); }

    .tx-res { display: grid; gap: 4px; font-size: var(--t-13); }
    .tx-res.novo { animation: vz-surge var(--dur-slow) var(--ease); }
    .tx-res-t { font-size: var(--t-12); font-weight: 700; color: var(--ink-3); text-transform: uppercase; letter-spacing: .04em; }
    .tx-res table, .tx-tab-t { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; }
    .tx-res th, .tx-res td { padding: 4px 8px; border-bottom: 1px solid var(--line); text-align: left; white-space: nowrap; }
    .tx-res th { font-weight: 600; color: var(--ink-2); }
    .tx-res.novo td { background: var(--cor-soft); }
    .tx-res.suja td { background: var(--risk-soft); color: var(--risk-ink); font-weight: 600; }
    .tx-res .num, .tx-tab-t .num { text-align: right; }
    .tx-nada { color: var(--ink-3); font-style: italic; }
    .tx-mais { font-size: var(--t-12); color: var(--ink-3); }
    .tx-suja { display: inline-flex; gap: 6px; align-items: center; color: var(--risk-ink); font-size: var(--t-12); font-weight: 600; }

    /* Banco */
    .tx-banco { display: grid; gap: 10px; padding: 12px; border-radius: 14px; background: var(--surface); border: 1px solid var(--line-strong); }
    .tx-banco-cab { display: flex; gap: 10px; align-items: center; }
    .tx-banco-cab span { display: grid; line-height: 1.25; }
    .tx-banco-cab small { color: var(--ink-3); font-size: var(--t-12); }
    .tx-cilindro { width: 22px; height: 26px; fill: none; stroke: var(--ink-2); stroke-width: 1.5; }
    .tx-tab { display: grid; gap: 4px; }
    .tx-tab-nome { font-size: var(--t-12); font-weight: 700; color: var(--ink-2); }
    .tx-tab-rol { overflow-x: auto; border: 1px solid var(--line); border-radius: 10px; }
    .tx-tab-t { font-size: var(--t-13); }
    .tx-tab-t th { position: sticky; top: 0; background: var(--surface-2); font-weight: 600; color: var(--ink-2); padding: 6px 8px; text-align: left; white-space: nowrap; }
    .tx-tab-t td { padding: 5px 8px; border-top: 1px solid var(--line); white-space: nowrap; color: var(--ink); transition: background-color 400ms; }
    .tx-tab-t td.com-pend { white-space: normal; min-width: 7ch; }
    .tx-tab-t td.nulo .tx-v { color: var(--ink-3); font-style: italic; }
    .tx-trava { width: 24px; padding-right: 0 !important; text-align: center; color: var(--ink-3); }
    .tx-tab-t tr.dono.sA td { background: color-mix(in srgb, var(--sa) 8%, transparent); }
    .tx-tab-t tr.dono.sB td { background: color-mix(in srgb, var(--sb) 9%, transparent); }
    .tx-tab-t tr.nova td .tx-v { opacity: .6; font-style: italic; }
    .tx-tab-t tr.apagada td .tx-v { text-decoration: line-through; opacity: .6; }
    .tx-tab-t tr.confirmada td { animation: tx-ok 1.6s var(--ease); }
    .tx-tab-t tr.confirmada .tx-trava { color: var(--ok-ink); }
    .tx-tab-t tr.desfeita td { animation: tx-volta 1.6s var(--ease); }
    .tx-tab-t tr.desfeita .tx-trava { color: var(--warn-ink); }
    @keyframes tx-ok { 0%, 40% { background: var(--ok-soft); } 100% { background: transparent; } }
    @keyframes tx-volta { 0%, 40% { background: var(--warn-soft); } 100% { background: transparent; } }
    .tx-tab-t tr.tx-nota-linha td { border-top: 0; padding-top: 0; white-space: normal; }
    .tx-cadeado { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linejoin: round; vertical-align: -2px; animation: tx-tranca 420ms var(--ease-spring, var(--ease)); }
    .tx-cadeado rect { fill: currentColor; fill-opacity: .35; }
    .tx-cadeado.sA { color: var(--sa); } .tx-cadeado.sB { color: var(--sb); }
    @keyframes tx-tranca { from { transform: translateY(-4px) scale(.6); opacity: 0; } to { transform: none; opacity: 1; } }
    .tx-pend { display: inline-block; margin-left: 6px; padding: 1px 6px; border-radius: 6px; font-weight: 700; font-size: var(--t-12); color: #fff; animation: vz-surge var(--dur-slow) var(--ease); }
    .tx-pend.sA { background: var(--sa); } .tx-pend.sB { background: var(--sb); }
    .tx-tag { display: inline-flex; align-items: center; gap: 5px; margin: 0 6px 4px 0; padding: 1px 7px; border-radius: 999px; font-size: 11.5px; font-weight: 600; }
    .tx-tag.sA { background: var(--sa-soft); color: var(--sa); } .tx-tag.sB { background: var(--sb-soft); color: var(--copper-ink); }
    .tx-tag.espera { background: var(--warn-soft); color: var(--warn-ink); }
    .tx-tag.desfeita { background: var(--warn-soft); color: var(--warn-ink); }
    .tx-legenda { margin: 0; font-size: var(--t-12); color: var(--ink-3); line-height: 1.45; }
    .tx-legenda .tx-cadeado { animation: none; margin-right: 4px; }
    .tx-registro { margin-top: 0; }

    /* Largo: A | banco | B. Médio: A e B lado a lado, o banco embaixo. Estreito: A, banco, B. */
    @container tx (max-width: 900px) {
      .tx-grade { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
      .tx-sessao.sB { order: 1; }
      .tx-banco { order: 2; grid-column: 1 / -1; }
    }
    @container tx (max-width: 560px) {
      .tx-grade { grid-template-columns: minmax(0, 1fr); }
      .tx-sessao.sB { order: 2; }
      .tx-banco { order: 1; }
    .tx-sessao.sA { order: 0; } .tx-sessao.sB { order: 2; }
    }
    @media (prefers-reduced-motion: reduce) {
      .tx-ponteiro, .tx-cadeado, .tx-tab-t tr td, .tx-cmd.agora, .tx-res.novo, .tx-pend { animation: none !important; }
    }
  `,
})
export default class SqlTransacao {
  readonly dados = input.required<Record<string, unknown>>();

  protected readonly estadoIcone = ESTADO_ICONE;
  protected readonly estadoTexto = ESTADO_TEXTO;

  protected readonly titulo = computed(() => texto(this.dados()['titulo'], 'Duas sessões, o mesmo banco'));
  protected readonly rcsi = computed(() => /rcsi|snapshot/i.test(texto(this.dados()['isolamento'])));

  protected readonly sessoes = computed((): InfoSessao[] => {
    const ls = lista(this.dados()['sessoes']);
    return SESSOES.map((id, i) => {
      const v = ls[i];
      const o = objeto(v);
      const padrao = PADRAO[id];
      let nome = texto(o['nome']);
      let papel = texto(o['papel']);
      if (typeof v === 'string') {
        const [n, ...r] = v.split(',');
        nome = n.trim();
        papel = r.join(',').trim();
      }
      if (!nome) ({ nome, papel } = padrao);
      const numero = typeof o['id'] === 'number' ? (o['id'] as number) : padrao.numero;
      return { id, nome, papel, numero, inicial: nome.charAt(0).toUpperCase() };
    });
  });

  protected info(id: IdSessao): InfoSessao {
    return this.sessoes()[id === 'A' ? 0 : 1];
  }
  protected outraInfo(id: IdSessao): InfoSessao {
    return this.sessoes()[id === 'A' ? 1 : 0];
  }

  private readonly passosDados = computed((): PassoTransacao[] => {
    const nomes = { A: this.sessoes()[0].nome, B: this.sessoes()[1].nome };
    return lista(this.dados()['passos'])
      .map(objeto)
      .flatMap((p): PassoTransacao[] => {
        const sessao = sessaoDe(p['sessao'], nomes);
        const sql = texto(p['sql']);
        return sessao && sql ? [{ sessao, sql, nota: texto(p['nota']) || undefined, hora: texto(p['hora']) || undefined }] : [];
      });
  });

  /** O banco inicial (com o `preparar` já aplicado). */
  private readonly banco = computed((): Tabela[] => {
    const d = this.dados();
    const { motor } = motorDosDados(d);
    // motor.tabela() não devolve as regras (CHECK): elas voltam da tabela original.
    return bancoDosDados(d).map((t) => ({ ...t, ...(motor.tabela(t.nome) ?? {}), checks: t.checks }));
  });

  protected readonly instantes = computed((): Instante[] =>
    simularTransacoes(this.banco(), this.passosDados(), {
      nomes: { A: this.sessoes()[0].nome, B: this.sessoes()[1].nome },
      rcsi: this.rcsi(),
      identidade: identidadeDosDados(this.dados()['identidade']),
      vitima: sessaoDe(this.dados()['vitima'], { A: this.sessoes()[0].nome, B: this.sessoes()[1].nome }) ?? undefined,
    }),
  );

  protected readonly passo = linkedSignal({ source: this.instantes, computation: () => 0 });
  protected readonly instante = computed(() => this.instantes()[Math.min(this.passo(), this.instantes().length - 1)]);

  /** Tabelas mostradas no meio, com as colunas e as linhas escolhidas. */
  private readonly foco = computed(() => {
    const d = this.dados();
    const banco = this.banco();
    const pedidas = (Array.isArray(d['tabela']) ? lista(d['tabela']) : [d['tabela']]).map((x) => texto(x)).filter(Boolean);
    const nomes = (pedidas.length ? pedidas : tabelasCitadas(this.passosDados(), banco).slice(0, 2)).filter((n) => banco.some((t) => t.nome.toLowerCase() === n.toLowerCase()));
    const porTabela = (v: unknown, t: string, primeira: boolean): unknown[] | undefined => {
      if (Array.isArray(v)) return primeira ? v : undefined;
      const o = objeto(v);
      const ch = Object.keys(o).find((x) => x.toLowerCase() === t.toLowerCase());
      return ch ? lista(o[ch]) : undefined;
    };
    return (nomes.length ? nomes : ['Produtos']).map((n, i) => {
      const t = banco.find((x) => x.nome.toLowerCase() === n.toLowerCase());
      const colunasPedidas = porTabela(d['colunas'], n, i === 0)?.map((x) => texto(x)).filter(Boolean);
      let colunas = colunasPedidas;
      if (!colunas?.length && t) {
        const alteradas = colunasAlteradas(this.passosDados(), t);
        const base = [t.pk, t.colunas.find((c) => c.nome === 'Nome')?.nome].filter((x): x is string => !!x);
        colunas = alteradas.length ? [...new Set([...base, ...alteradas])] : t.colunas.slice(0, 5).map((c) => c.nome);
      }
      const chaves = porTabela(d['linhas'], n, i === 0)
        ?.filter((x) => typeof x === 'number' || typeof x === 'string')
        .map((x) => chaveValor(x as number | string));
      return { nome: n, colunas, chaves };
    });
  });

  protected readonly tabelasVista = computed((): TabelaBanco[] =>
    this.foco()
      .map((f) => vistaTabela(this.instante(), f.nome, f.colunas, f.chaves))
      .filter((t): t is TabelaBanco => !!t),
  );

  private readonly MAX = 4;

  private historicoAte(id: IdSessao) {
    return this.instante().sessoes[id].historico;
  }

  protected ocultos(id: IdSessao): number {
    return Math.max(0, this.historicoAte(id).length - this.MAX);
  }

  protected comandos(id: IdSessao): VistaComando[] {
    const p = this.instante().passo;
    return this.historicoAte(id)
      .slice(-this.MAX)
      .map((c) => ({ ...c, linhas: realcar(c.texto, 'sql'), agora: p >= 0 && (c.passo === p || c.terminou === p) }));
  }

  protected vitima(id: IdSessao): boolean {
    const p = this.instante().passo;
    return this.historicoAte(id).some((c) => c.estado === 'vitima' && (c.terminou ?? c.passo) === p);
  }

  /** Faixas da linha do tempo: o que cada sessão fez (ou se esperava) em cada passo. */
  protected readonly faixa = computed(() => {
    const is = this.instantes();
    return is.slice(1).map((inst, j) => {
      const i = inst.passo;
      const antes = is[j];
      const repetido = antes.passo === i;
      const cel = (s: IdSessao): Celula => {
        const e = inst.sessoes[s];
        if (repetido && inst.sessao === s) {
          // Resolução do impasse (mesmo passo, segunda coluna).
          const v = e.historico.some((c) => c.estado === 'vitima' && c.passo === i);
          return v ? { rotulo: '1205', tipo: 'cmd', tran: false, marca: 'vitima' } : { rotulo: 'roda', tipo: 'acordou', tran: e.emTransacao, marca: 'acordou' };
        }
        if (repetido && !e.esperando && antes.sessoes[s].esperando) {
          const v = e.historico.some((c) => c.estado === 'vitima' && (c.terminou ?? c.passo) === i);
          return v ? { rotulo: '1205', tipo: 'cmd', tran: false, marca: 'vitima' } : { rotulo: 'roda', tipo: 'acordou', tran: e.emTransacao, marca: 'acordou' };
        }
        const doPasso = e.historico.filter((c) => c.passo === i || c.terminou === i);
        const marca = doPasso.some((c) => c.estado === 'vitima')
          ? 'vitima'
          : doPasso.some((c) => c.passo === i && (c.estado === 'erro' || c.estado === 'cancelado'))
            ? 'erro'
            : doPasso.some((c) => c.terminou === i)
              ? 'acordou'
              : undefined;
        const tran = e.emTransacao || antes.sessoes[s].emTransacao;
        if (inst.sessao === s) return { rotulo: rotuloComando(inst.sql ?? ''), tipo: 'cmd', tran, marca, parou: !!e.esperando };
        if (e.esperando) return { rotulo: '', tipo: 'espera', tran, marca };
        if (marca === 'vitima') return { rotulo: '1205', tipo: 'cmd', tran, marca };
        if (marca === 'acordou') return { rotulo: 'roda', tipo: 'acordou', tran, marca };
        return { rotulo: '', tipo: tran ? 'tran' : '', tran, marca };
      };
      return { A: cel('A'), B: cel('B') };
    });
  });
}
