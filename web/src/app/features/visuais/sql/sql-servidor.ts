import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, signal } from '@angular/core';
import { Icone } from '../../../shared/icone';
import type { Tabela, Valor } from './banco';
import { bancoDosDados, motorDosDados, texto } from './dados';
import { SISTEMAS, agruparPorSistema, milhar, quadroDaTabela, sistemaDa, tipoSql } from './estrutura';
import { Grade } from './grade';

/**
 * Cena "sql-servidor": onde moram os dados. Um explorador que desce do físico ao dado: o servidor (a máquina da
 * Daten com a instância do SQL Server e os sistemas que conversam com ela) → os bancos dentro dele (Daten aceso,
 * os bancos de sistema apagados) → as tabelas do banco, agrupadas pelo sistema que as usa, com o tamanho de cada
 * uma → as linhas reais de uma tabela. Navegação por toque, pela migalha de pão e pela tecla Esc (sobe um nível).
 *
 * ```yaml
 * visual:
 *   componente: sql-servidor
 *   foco: banco               # opcional: servidor | banco | tabela (padrão: servidor; com `tabela`, abre nela)
 *   tabela: Produtos          # opcional: tabela a abrir (ou a pré-selecionada)
 *   destaque: Pedidos         # opcional: no banco, a tabela que pulsa; na tabela, o Id da linha acesa (ex.: 104)
 *   servidor: SQLDATEN01      # opcional: nome da máquina (padrão SQLDATEN01)
 *   banco: Daten              # opcional: nome do banco de negócio (padrão Daten)
 *   nivel: 1                  # opcional: banco do nível (1 a 7). Também: tabelas, preparar, hoje (veja dados.ts)
 * ```
 */
type Nivel = 'servidor' | 'banco' | 'tabela';

interface BancoSistema {
  readonly nome: string;
  readonly texto: string;
}

const BANCOS_SISTEMA: readonly BancoSistema[] = [
  { nome: 'master', texto: 'Banco de sistema: guarda a configuração da instância (quais bancos existem, os logins). Dado de negócio não vai aqui.' },
  { nome: 'model', texto: 'Banco de sistema: o molde copiado sempre que alguém cria um banco novo. Não guarda dados da Daten.' },
  { nome: 'msdb', texto: 'Banco de sistema: agenda e histórico das rotinas automáticas, como o backup da madrugada.' },
  { nome: 'tempdb', texto: 'Banco de sistema: o rascunho do servidor (tabelas temporárias, ordenações grandes). É apagado a cada reinício.' },
];

@Component({
  selector: 'td-vz-sql-servidor',
  imports: [Grade, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- eslint-disable-next-line @angular-eslint/template/interactive-supports-focus -- o Esc vem dos botões de dentro da cena (borbulha); a caixa em si não recebe foco. -->
    <div class="vz" (keydown.escape)="subir()">
      <div class="vz-cab">
        <td-icone nome="server" [tamanho]="16" />
        <span class="vz-cab-titulo">Onde moram os dados</span>
        <nav class="vzs-migalha" aria-label="Caminho até o dado">
          <ol>
            <li>
              <button type="button" (click)="ir('servidor')" [attr.aria-current]="vista() === 'servidor' ? 'page' : null">
                <td-icone nome="server" [tamanho]="13" />{{ servidor() }}
              </button>
            </li>
            @if (vista() !== 'servidor') {
              <li animate.enter="vzs-migalha-entra">
                <button type="button" (click)="ir('banco')" [attr.aria-current]="vista() === 'banco' ? 'page' : null">
                  <td-icone nome="database" [tamanho]="13" />{{ banco() }}
                </button>
              </li>
            }
            @if (vista() === 'tabela' && aberta(); as t) {
              <li animate.enter="vzs-migalha-entra">
                <button type="button" aria-current="page"><td-icone nome="table" [tamanho]="13" />{{ t.nome }}</button>
              </li>
            }
          </ol>
        </nav>
      </div>

      <div class="vz-palco vzs-palco">
        @switch (vista()) {
          @case ('servidor') {
            <div class="vzs-nivel vzs-srv" [class]="'vzs-nivel vzs-srv ' + direcao()">
              <div class="vzs-sistemas" role="group" aria-label="Sistemas da Daten que usam o servidor">
                <span class="vzs-rotulo">Sistemas da Daten</span>
                @for (s of sistemas; track s.nome) {
                  <button type="button" class="vzs-sis" [class.on]="sistema() === s.nome" [attr.aria-pressed]="sistema() === s.nome"
                    (click)="escolherSistema(s.nome)">
                    <i [class]="'vzs-cor c' + s.cor"></i>{{ s.nome }}
                  </button>
                }
              </div>
              <div class="vzs-fio" aria-hidden="true">
                <span class="vzs-bus"></span>
                <span class="vzs-fio-ida"></span><span class="vzs-fio-volta"></span>
                <em class="vzs-fio-t">SQL →</em><em class="vzs-fio-t2">← linhas</em>
              </div>
              <div class="vzs-maquina">
                <svg class="vzs-frente" viewBox="0 0 440 64" role="img" [attr.aria-label]="'Frente do servidor ' + servidor() + ', com discos e luzes de atividade'">
                  <rect x="1" y="1" width="438" height="62" rx="7" class="vzs-chassi" />
                  <rect x="10" y="10" width="14" height="44" rx="3" class="vzs-alca" />
                  <rect x="416" y="10" width="14" height="44" rx="3" class="vzs-alca" />
                  @for (d of discos; track d) {
                    <rect [attr.x]="36 + d * 38" y="12" width="32" height="40" rx="3" class="vzs-disco" />
                    <rect [attr.x]="40 + d * 38" y="16" width="24" height="3" rx="1" class="vzs-disco-fenda" />
                    <circle [attr.cx]="62 + d * 38" cy="45" r="2.2" class="vzs-led" [style.animation-delay.ms]="d * 370" />
                  }
                  <circle cx="374" cy="24" r="7" class="vzs-botao" />
                  <circle cx="374" cy="44" r="2.6" class="vzs-led-on" />
                  <circle cx="392" cy="44" r="2.6" class="vzs-led-on" />
                </svg>
                <div class="vzs-inst">
                  <strong>{{ servidor() }}</strong>
                  <span>SQL Server 2022 · o SGBD que guarda, confere e entrega os dados</span>
                </div>
                <div class="vzs-bancos" role="group" aria-label="Bancos de dados dentro do servidor">
                  <button type="button" class="vzs-db principal vz-alvo" (click)="ir('banco')"
                    [attr.aria-label]="'Abrir o banco ' + banco() + ', com ' + tabelas().length + ' tabelas'">
                    <svg viewBox="0 0 120 120" aria-hidden="true">
                      <circle cx="60" cy="62" r="54" class="vzs-anel vz-pulso" />
                      <path [attr.d]="cilindro(20, 14, 80, 92)" class="vzs-cil" />
                      <ellipse cx="60" cy="27" rx="40" ry="13" class="vzs-cil-topo" />
                      <path d="M20 54 a40 13 0 0 0 80 0 M20 80 a40 13 0 0 0 80 0" class="vzs-cil-faixa" />
                    </svg>
                    <strong>{{ banco() }}</strong>
                    <span>{{ tabelas().length }} tabelas</span>
                  </button>
                  <div class="vzs-sistema-dbs">
                    @for (b of bancosSistema; track b.nome) {
                      <button type="button" class="vzs-db" [class.on]="dbSistema() === b.nome" [attr.aria-pressed]="dbSistema() === b.nome"
                        (click)="dbSistema.set(dbSistema() === b.nome ? null : b.nome)">
                        <svg viewBox="0 0 60 64" aria-hidden="true">
                          <path [attr.d]="cilindro(8, 6, 44, 52)" class="vzs-cil apagado" />
                          <ellipse cx="30" cy="13" rx="22" ry="7" class="vzs-cil-topo apagado" />
                        </svg>
                        <span>{{ b.nome }}</span>
                      </button>
                    }
                    <span class="vzs-rotulo vzs-rotulo-db">bancos de sistema</span>
                  </div>
                </div>
              </div>
            </div>
          }
          @case ('banco') {
            <div [class]="'vzs-nivel ' + direcao()">
              <div class="vzs-banco-cab">
                <svg viewBox="0 0 40 44" aria-hidden="true" class="vzs-mini-cil">
                  <path [attr.d]="cilindro(4, 3, 32, 38)" class="vzs-cil" />
                  <ellipse cx="20" cy="9" rx="16" ry="5.4" class="vzs-cil-topo" />
                </svg>
                <div>
                  <strong>Banco {{ banco() }}</strong>
                  <span>{{ tabelas().length }} tabelas · {{ totalLinhas() }} linhas no exemplo. Cada tabela guarda um tipo de coisa.</span>
                </div>
              </div>
              <div class="vzs-legenda" role="group" aria-label="Filtrar por sistema">
                @for (g of grupos(); track g.nome) {
                  <button type="button" class="vzs-sis mini" [class.on]="sistema() === g.nome" [attr.aria-pressed]="sistema() === g.nome" (click)="escolherSistema(g.nome)">
                    <i [class]="'vzs-cor c' + g.cor"></i>{{ g.nome }}
                  </button>
                }
              </div>
              <div class="vzs-cartoes">
              @for (g of grupos(); track g.nome) {
                    @for (t of g.tabelas; track t.nome) {
                      <button type="button" [class]="'vzs-tab b' + g.cor" [class.apagado]="!!sistema() && sistema() !== g.nome" [class.vz-quente]="destaqueTabela() === t.nome.toLowerCase()"
                        (click)="abrir(t.nome)" [attr.aria-label]="'Abrir a tabela ' + t.nome + ' (sistema ' + g.nome + '): ' + t.linhas.length + ' linhas, ' + t.colunas.length + ' colunas'">
                        <span class="vzs-tab-nome"><td-icone nome="table" [tamanho]="15" />{{ t.nome }}<em>{{ g.nome }}</em></span>
                        @if (t.descricao) {
                          <span class="vzs-tab-desc">{{ t.descricao }}</span>
                        }
                        <span class="vzs-tab-linhas" aria-hidden="true">
                          @for (r of faixas(t); track $index) {
                            <i></i>
                          }
                          @if (t.linhas.length > 12) {
                            <b>+{{ t.linhas.length - 12 }}</b>
                          }
                        </span>
                        <span class="vzs-tab-num">{{ t.linhas.length }} linhas · {{ t.colunas.length }} colunas</span>
                      </button>
                    }
              }
              </div>
            </div>
          }
          @case ('tabela') {
            @if (aberta(); as t) {
              <div [class]="'vzs-nivel ' + direcao()">
                <div class="vzs-tabela-cab">
                  <div>
                    <strong><td-icone nome="table" [tamanho]="16" /> {{ t.nome }}</strong>
                    @if (t.descricao) {
                      <span>{{ t.descricao }}</span>
                    }
                  </div>
                  <span class="vz-chip">{{ t.colunas.length }} colunas</span>
                  <span class="vz-chip acento">{{ t.linhas.length }} linhas</span>
                  <span class="vz-chip">sistema: {{ sistemaDa(t.nome) }}</span>
                </div>
                <ul class="vzs-colunas" aria-label="Colunas da tabela e o tipo de cada uma">
                  @for (c of t.colunas; track c.nome) {
                    <li [class.pk]="c.nome === t.pk">
                      @if (c.nome === t.pk) {
                        <td-icone nome="key" [tamanho]="12" />
                      }
                      <b>{{ c.nome }}</b><span>{{ tipo(t, c) }}</span>
                    </li>
                  }
                </ul>
                <td-vz-grade [quadro]="quadro()" [linhasVisiveis]="9" />
              </div>
            }
          }
        }
      </div>

      <p class="vz-explica" aria-live="polite">{{ explicacao() }}</p>
      <p class="vz-dica vzs-endereco">
        <td-icone nome="compass" [tamanho]="14" />
        <span>Endereço: <code>{{ endereco() }}</code></span>
      </p>
    </div>
  `,
  styles: `
    .vzs-migalha { flex: 1 1 100%; order: 3; min-width: 0; }
    .vzs-migalha ol { list-style: none; display: flex; flex-wrap: wrap; align-items: center; gap: 2px; margin: 0; padding: 0; }
    .vzs-migalha li { display: inline-flex; align-items: center; gap: 2px; }
    .vzs-migalha li + li::before { content: '›'; color: var(--ink-3); padding: 0 4px; }
    .vzs-migalha button {
      display: inline-flex; align-items: center; gap: 5px; border: 1px solid transparent; background: transparent; color: var(--accent-ink);
      font: inherit; font-size: var(--t-13); font-weight: 600; padding: 4px 8px; border-radius: 8px; cursor: pointer;
    }
    .vzs-migalha button:hover { background: var(--surface-2); }
    .vzs-migalha button[aria-current='page'] { color: var(--ink); background: var(--surface-2); border-color: var(--line); cursor: default; }
    .vzs-migalha button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    :host ::ng-deep .vzs-migalha-entra { animation: vz-surge var(--dur-slow) var(--ease); }

    .vzs-palco { min-height: 300px; }
    .vzs-nivel { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
    .vzs-nivel.desce { animation: vzs-desce 420ms var(--ease) both; }
    .vzs-nivel.sobe { animation: vzs-sobe 420ms var(--ease) both; }
    @keyframes vzs-desce { from { opacity: 0; transform: scale(.94); } to { opacity: 1; transform: none; } }
    @keyframes vzs-sobe { from { opacity: 0; transform: scale(1.05); } to { opacity: 1; transform: none; } }
    .vzs-rotulo { font-size: var(--t-12); font-weight: 700; color: var(--ink-3); text-transform: uppercase; letter-spacing: .04em; }

    /* Servidor */
    .vzs-srv { grid-template-columns: 150px 64px 1fr; align-items: stretch; gap: 0; }
    .vzs-sistemas { align-self: center; }
    .vzs-sistemas { display: grid; gap: 8px; }
    .vzs-sis {
      display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--line);
      background: var(--surface); color: var(--ink); font: inherit; font-size: var(--t-13); font-weight: 600; cursor: pointer; text-align: left;
    }
    .vzs-sis:hover { border-color: rgba(var(--accent-rgb), .45); }
    .vzs-sis.on { border-color: var(--accent); box-shadow: 0 0 0 3px rgba(var(--accent-rgb), .18); }
    .vzs-sis:focus-visible, .vzs-db:focus-visible, .vzs-tab:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .vzs-cor { display: inline-block; width: 10px; height: 10px; border-radius: 3px; flex: none; }
    .c0 { background: #3b82f6; } .c1 { background: #10b981; } .c2 { background: #f59e0b; } .c3 { background: #a855f7; } .c4 { background: #ef4444; } .c5 { background: #14b8a6; }
    .vzs-srv > .vzs-maquina { align-self: center; }
    .vzs-fio { position: relative; height: 100%; min-height: 60px; }
    .vzs-srv .vzs-sistemas { position: relative; padding-right: 12px; }
    .vzs-srv .vzs-sistemas::after {
      content: ''; position: absolute; right: 0; top: 42px; bottom: 18px; width: 10px; border: 2px solid var(--line-strong); border-left: 0;
      border-radius: 0 10px 10px 0;
    }
    .vzs-bus { display: none; }
    .vzs-fio-ida, .vzs-fio-volta {
      position: absolute; left: 0; right: 2px; height: 2px;
      background: repeating-linear-gradient(90deg, var(--accent) 0 6px, transparent 6px 12px); background-size: 24px 2px;
      animation: vzs-fluxo 1.1s linear infinite;
    }
    .vzs-fio-ida { top: calc(50% + 10px); }
    .vzs-fio-volta { top: calc(50% + 18px); background-image: repeating-linear-gradient(90deg, var(--ok) 0 6px, transparent 6px 12px); animation-direction: reverse; }
    .vzs-fio-t, .vzs-fio-t2 { position: absolute; left: 6px; font-size: 10px; font-style: normal; font-weight: 700; white-space: nowrap; }
    .vzs-fio-t { top: calc(50% - 6px); color: var(--accent-ink); }
    .vzs-fio-t2 { top: calc(50% + 24px); color: var(--ok-ink); }
    @keyframes vzs-fluxo { to { background-position: 24px 0; } }
    .vzs-maquina { border: 2px solid var(--line-strong); border-radius: 16px; background: var(--surface); padding: 12px; display: grid; gap: 10px; box-shadow: var(--shadow-1); }
    .vzs-frente { width: 100%; height: auto; display: block; }
    .vzs-chassi { fill: var(--surface-3); stroke: var(--line-strong); }
    .vzs-alca { fill: var(--surface-2); stroke: var(--line-strong); }
    .vzs-disco { fill: var(--surface); stroke: var(--line-strong); }
    .vzs-disco-fenda { fill: var(--line-strong); }
    .vzs-led { fill: var(--ok); animation: vzs-pisca 1.6s steps(2, jump-none) infinite; }
    .vzs-led-on { fill: var(--ok); }
    .vzs-botao { fill: var(--surface-2); stroke: var(--line-strong); }
    @keyframes vzs-pisca { 0%, 60% { opacity: 1; } 61%, 100% { opacity: .25; } }
    .vzs-inst { display: grid; gap: 2px; font-size: var(--t-13); color: var(--ink-2); }
    .vzs-inst strong { font-family: var(--f-mono); font-size: var(--t-14); color: var(--ink); }
    .vzs-bancos { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 14px; padding: 10px; border-radius: 12px; background: var(--surface-2); border: 1px dashed var(--line-strong); }
    .vzs-db {
      display: grid; justify-items: center; gap: 2px; border: 0; background: transparent; color: var(--ink-2); font: inherit; font-size: var(--t-12);
      cursor: pointer; padding: 4px; border-radius: 10px;
    }
    .vzs-db svg { width: 46px; height: auto; display: block; }
    .vzs-db.principal svg { width: 104px; }
    .vzs-db.principal strong { font-size: var(--t-16); color: var(--ink); }
    .vzs-db.principal span { color: var(--accent-ink); font-weight: 600; }
    .vzs-db:hover .vzs-cil { filter: brightness(1.06); }
    .vzs-db.on span { color: var(--ink); font-weight: 700; }
    .vzs-db.on .vzs-cil.apagado { stroke: var(--ink-2); }
    .vzs-sistema-dbs { display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: flex-end; flex: 1; justify-content: center; position: relative; padding-bottom: 18px; }
    .vzs-rotulo-db { position: absolute; bottom: 0; left: 0; right: 0; text-align: center; font-size: 10px; }
    .vzs-cil { fill: rgba(var(--accent-rgb), .18); stroke: var(--accent); stroke-width: 2; }
    .vzs-cil-topo { fill: rgba(var(--accent-rgb), .32); stroke: var(--accent); stroke-width: 2; }
    .vzs-cil-faixa { fill: none; stroke: var(--accent); stroke-width: 1.2; opacity: .55; }
    .vzs-cil.apagado, .vzs-cil-topo.apagado { fill: var(--surface-3); stroke: var(--line-strong); stroke-width: 1.5; }
    .vzs-anel { fill: none; stroke: var(--accent); stroke-width: 2; }

    /* Banco */
    .vzs-banco-cab { display: flex; align-items: center; gap: 12px; font-size: var(--t-13); color: var(--ink-2); }
    .vzs-banco-cab div { display: grid; gap: 2px; }
    .vzs-banco-cab strong { font-size: var(--t-16); color: var(--ink); }
    .vzs-mini-cil { width: 34px; height: auto; flex: none; }
    .vzs-legenda { display: flex; flex-wrap: wrap; gap: 6px; }
    .vzs-sis.mini { padding: 4px 10px; font-size: var(--t-12); }
    .vzs-cartoes { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 10px; }
    .vzs-tab {
      display: grid; gap: 6px; align-content: start; text-align: left; padding: 12px; border-radius: 12px; border: 1px solid var(--line);
      border-top: 4px solid var(--vzs-cor, var(--line)); background: var(--surface);
      color: var(--ink); font: inherit; cursor: pointer; transition: border-color var(--dur-fast), transform var(--dur-fast) var(--ease), box-shadow var(--dur-fast), opacity var(--dur);
    }
    .vzs-tab.b0 { --vzs-cor: #3b82f6; } .vzs-tab.b1 { --vzs-cor: #10b981; } .vzs-tab.b2 { --vzs-cor: #f59e0b; }
    .vzs-tab.b3 { --vzs-cor: #a855f7; } .vzs-tab.b4 { --vzs-cor: #ef4444; } .vzs-tab.b5 { --vzs-cor: #14b8a6; }
    .vzs-tab.apagado { opacity: .35; }
    .vzs-tab:hover { border-color: var(--accent); border-top-color: var(--vzs-cor); transform: translateY(-2px); box-shadow: var(--shadow-1); }
    .vzs-tab-nome { display: flex; align-items: center; gap: 6px; font-weight: 700; font-size: var(--t-14); }
    .vzs-tab-nome em { margin-left: auto; font-style: normal; font-size: 10px; font-weight: 700; color: var(--ink-3); text-transform: uppercase; letter-spacing: .04em; }
    .vzs-tab-desc { font-size: var(--t-12); color: var(--ink-3); line-height: 1.4; }
    .vzs-tab-linhas { display: grid; grid-template-columns: repeat(12, 1fr); gap: 2px; align-items: center; min-height: 10px; }
    .vzs-tab-linhas i { height: 6px; border-radius: 2px; background: var(--vzs-cor, var(--accent)); opacity: .55; }
    .vzs-tab-linhas b { font-size: 10px; color: var(--ink-3); grid-column: span 2; }
    .vzs-tab-num { font-size: var(--t-12); color: var(--ink-2); font-weight: 600; }

    /* Tabela */
    .vzs-tabela-cab { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .vzs-tabela-cab > div { display: grid; gap: 2px; flex: 1 1 260px; font-size: var(--t-13); color: var(--ink-3); }
    .vzs-tabela-cab strong { display: inline-flex; align-items: center; gap: 6px; font-size: var(--t-16); color: var(--ink); }
    .vzs-colunas { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
    .vzs-colunas li {
      display: inline-flex; align-items: center; gap: 6px; padding: 4px 9px; border-radius: 8px; border: 1px solid var(--line); background: var(--surface);
      font-size: var(--t-12);
    }
    .vzs-colunas li span { font-family: var(--f-mono); color: var(--ink-3); }
    .vzs-colunas li.pk { border-color: var(--copper); background: var(--copper-soft); color: var(--copper-ink); }
    .vzs-endereco { padding: 0 16px 14px; margin: -4px 0 0; }
    .vzs-endereco code { font-family: var(--f-mono); color: var(--ink-2); }

    @media (max-width: 640px) {
      .vzs-srv { grid-template-columns: 1fr; gap: 0; }
      .vzs-sistemas { grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); }
      .vzs-sistemas .vzs-rotulo { grid-column: 1 / -1; }
      .vzs-fio { min-height: 56px; }
      .vzs-srv .vzs-sistemas { padding-right: 0; }
      .vzs-srv .vzs-sistemas::after { display: none; }
      .vzs-fio-ida, .vzs-fio-volta { top: 6px; bottom: 6px; left: auto; right: auto; width: 2px; height: auto; background-size: 2px 24px; }
      .vzs-fio-ida { left: calc(50% - 6px); background-image: repeating-linear-gradient(180deg, var(--accent) 0 6px, transparent 6px 12px); }
      .vzs-fio-volta { left: calc(50% + 6px); background-image: repeating-linear-gradient(180deg, var(--ok) 0 6px, transparent 6px 12px); }
      .vzs-fio-t { top: 18px; left: auto; right: calc(50% + 14px); }
      .vzs-fio-t2 { top: 18px; left: calc(50% + 14px); }
      @keyframes vzs-fluxo { to { background-position: 0 24px; } }
      .vzs-db.principal svg { width: 84px; }
      .vzs-cartoes { grid-template-columns: 1fr; }
    }
  `,
})
export default class SqlServidor {
  readonly dados = input.required<Record<string, unknown>>();

  protected readonly sistemas = SISTEMAS;
  protected readonly bancosSistema = BANCOS_SISTEMA;
  protected readonly discos = [0, 1, 2, 3, 4, 5, 6, 7];
  protected readonly sistemaDa = sistemaDa;

  protected readonly servidor = computed(() => texto(this.dados()['servidor'], 'SQLDATEN01'));
  protected readonly banco = computed(() => texto(this.dados()['banco'], 'Daten'));

  /** Tabelas do banco da cena (depois do `preparar`), com a descrição do banco de exemplo. */
  protected readonly tabelas = computed((): Tabela[] => {
    const d = this.dados();
    const base = bancoDosDados(d);
    const { motor } = motorDosDados(d);
    return base.map((t) => ({ ...(motor.tabela(t.nome) ?? t), descricao: t.descricao, checks: t.checks }));
  });
  protected readonly grupos = computed(() => agruparPorSistema(this.tabelas()));
  protected readonly totalLinhas = computed(() => milhar(this.tabelas().reduce((s, t) => s + t.linhas.length, 0)));

  private readonly inicial = computed((): { vista: Nivel; tabela: string | null } => {
    const d = this.dados();
    const pedida = texto(d['tabela']);
    const t = pedida ? this.tabelas().find((x) => x.nome.toLowerCase() === pedida.toLowerCase())?.nome ?? null : null;
    const foco = texto(d['foco']);
    const vista: Nivel = foco === 'banco' || foco === 'servidor' ? foco : foco === 'tabela' || t ? (t ? 'tabela' : 'banco') : 'servidor';
    return { vista, tabela: t };
  });
  protected readonly vista = linkedSignal(() => this.inicial().vista);
  protected readonly tabelaAberta = linkedSignal(() => this.inicial().tabela);
  protected readonly direcao = signal<'desce' | 'sobe' | ''>('');
  protected readonly sistema = signal<string | null>(null);
  protected readonly dbSistema = signal<string | null>(null);

  protected readonly aberta = computed(() => this.tabelas().find((t) => t.nome === this.tabelaAberta()) ?? null);

  private readonly destaque = computed(() => {
    const v = this.dados()['destaque'];
    return typeof v === 'number' || typeof v === 'string' ? v : null;
  });
  protected readonly destaqueTabela = computed(() => (typeof this.destaque() === 'string' ? String(this.destaque()).toLowerCase() : null));

  protected readonly quadro = computed(() => {
    const t = this.aberta()!;
    const d = this.destaque();
    const ids: Valor[] = d !== null && (typeof d === 'number' || /^\d+$/.test(String(d))) ? [d] : [];
    return quadroDaTabela(t, { destaque: ids });
  });

  protected readonly endereco = computed(() => {
    const base = `${this.servidor()} › ${this.banco()}`;
    if (this.vista() === 'servidor') return this.servidor();
    if (this.vista() === 'banco') return base;
    return `${base} › ${this.aberta()?.nome ?? ''}   (no SQL: ${this.banco()}.dbo.${this.aberta()?.nome ?? ''})`;
  });

  protected readonly explicacao = computed(() => {
    switch (this.vista()) {
      case 'servidor': {
        const db = BANCOS_SISTEMA.find((b) => b.nome === this.dbSistema());
        if (db) return `${db.nome}: ${db.texto}`;
        const s = SISTEMAS.find((x) => x.nome === this.sistema());
        if (s) {
          const ts = s.tabelas.filter((n) => this.tabelas().some((t) => t.nome === n));
          return `O sistema de ${s.nome} não guarda dados: ele manda SQL ao servidor, que lê e grava nas tabelas ${lista(ts)} do banco ${this.banco()}. Toque no banco para ver.`;
        }
        return `Este é o servidor ${this.servidor()}: um computador da Daten rodando o SQL Server. Os sistemas mandam pedidos em SQL e recebem linhas de volta. Dentro dele há vários bancos; o de negócio é o ${this.banco()}. Toque nele.`;
      }
      case 'banco':
        return `O banco ${this.banco()} reúne as tabelas de todos os sistemas: um dado, um lugar. A faixa de cada cartão é o número de linhas. Toque numa tabela para ver as linhas dela.`;
      default: {
        const t = this.aberta();
        if (!t) return '';
        return `A tabela ${t.nome} tem ${t.colunas.length} colunas (as características) e ${t.linhas.length} linhas (um registro em cada). Toque numa linha para ler o registro. Esc volta ao banco.`;
      }
    }
  });

  protected faixas(t: Tabela): number[] {
    return Array.from({ length: Math.min(12, t.linhas.length) }, (_, i) => i);
  }

  protected tipo(t: Tabela, c: Tabela['colunas'][number]): string {
    return tipoSql(t.nome, c);
  }

  /** Contorno de um cilindro (o símbolo de banco de dados): corpo com a base arredondada. */
  protected cilindro(x: number, y: number, w: number, h: number): string {
    const ry = w * 0.16;
    return `M${x} ${y + ry} v${h - 2 * ry} a${w / 2} ${ry} 0 0 0 ${w} 0 v${-(h - 2 * ry)}`;
  }

  protected escolherSistema(nome: string): void {
    this.dbSistema.set(null);
    this.sistema.update((s) => (s === nome ? null : nome));
  }

  protected ir(n: Nivel): void {
    const ordem: Nivel[] = ['servidor', 'banco', 'tabela'];
    if (n === this.vista()) return;
    if (n === 'tabela' && !this.tabelaAberta()) return;
    this.direcao.set(ordem.indexOf(n) > ordem.indexOf(this.vista()) ? 'desce' : 'sobe');
    this.dbSistema.set(null);
    this.vista.set(n);
  }

  protected abrir(nome: string): void {
    this.tabelaAberta.set(nome);
    this.ir('tabela');
  }

  protected subir(): void {
    if (this.vista() === 'tabela') this.ir('banco');
    else if (this.vista() === 'banco') this.ir('servidor');
  }
}

function lista(xs: readonly string[]): string {
  if (xs.length <= 1) return xs.join('');
  return `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`;
}
