import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterRenderEffect, computed, effect, inject, input, signal, viewChild,
} from '@angular/core';
import { Icone } from '../../../shared/icone';
import { Passos } from '../comum/passos';
import { Aparelho, COR_APARELHO } from './aparelho';
import {
  acumular, corDe, estiloDaMensagem, type MensagemConversa, type PassoConversa, type TelaAparelho,
} from './conversa-logica';

/**
 * Cena "rede-conversa": aparelhos de verdade conversando pela rede, no nível de detalhe das cenas de SQL.
 * Cada aparelho é um cartão com a cor de quem usa (avatar com a inicial, nome e setor), o desenho do aparelho
 * (notebook e celular mostram na tela o que está aberto; servidor é a gaveta de rack com discos e luzes), o
 * endereço e, quando guarda coisas, a pasta com os arquivos (o que chega no passo pisca). O que viaja é um cartão
 * com o ícone do tipo de arquivo, o nome e o tamanho, andando pelo cabo ou pelo Wi-Fi até o destino. As ligações
 * mostram o meio (cabo, Wi-Fi, fibra, internet, túnel da VPN) com legenda. Passos com narração (td-vz-passos).
 *
 * ```yaml
 * visual:
 *   componente: rede-conversa
 *   titulo: Uma planilha, três aparelhos
 *   contexto: Rede do escritório da Daten       # opcional: chip no cabeçalho
 *   colunas: 3                                  # opcional (padrão: a maior coluna usada)
 *   aparelhos:
 *     - id: ana
 *       tipo: notebook                          # notebook, desktop, celular, servidor, impressora, roteador, switch,
 *                                               # ponto-acesso, modem, internet, storage, predio, atacante,
 *                                               # banco, sistema (programa rodando), site, pessoas, documento, cofre
 *       nome: Notebook da Ana
 *       dono: Ana                               # opcional: avatar com a inicial
 *       setor: comercial                        # opcional
 *       cor: azul                               # azul, verde, laranja, roxo, vermelho, teal, indigo, rosa, ciano, cinza
 *       endereco: 10.0.0.25                     # opcional (monoespaçado)
 *       col: 1                                  # coluna e linha na grade (começam em 1)
 *       lin: 1
 *       altura: 2                               # opcional: ocupa 2 linhas da grade (fica no meio)
 *       tela: { app: planilha, titulo: pedidos.xlsx }   # notebook/desktop/celular: o que está aberto
 *       pasta: \\arquivos\comercial             # servidor: a pasta mostrada
 *       itens: [precos.xlsx, contratos.docx]    # o que já está na pasta
 *       estado: normal                          # normal, ativo, ok, erro, alerta, bloqueado, desligado, risco
 *       papel: cliente                          # opcional: selo
 *   ligacoes:
 *     - { de: ana, para: arquivos, meio: cabo }   # cabo, wifi, fibra, internet, vpn; rotulo opcional
 *   rotulo: Com servidor                        # nome do cenário principal (quando há alternativas)
 *   passos:
 *     - texto: A Ana salva a planilha na pasta do comercial.
 *       destaque: ana
 *       mensagens: [{ de: ana, para: arquivos, rotulo: pedidos.xlsx, tamanho: 84 KB }]   # meio: wifi/vpn se não houver ligação
 *       itens: { arquivos: pedidos.xlsx }       # entra na pasta neste passo
 *       telas: { bruno: { app: planilha, titulo: pedidos.xlsx } }
 *       estados: { arquivos: ok }
 *       cortes: ["a>b"]                         # ligação rompida/bloqueada a partir daqui (religar: ["a>b"] volta)
 *       papeis: { ana: host }
 *       notas: { arquivos: "guardou pedidos.xlsx" }
 *   alternativas:                               # opcional: outro cenário com os mesmos aparelhos (comparar)
 *     - rotulo: Ponto a ponto
 *       passos: [...]
 * ```
 */
interface AparelhoDados {
  readonly id: string;
  readonly tipo?: string;
  readonly nome?: string;
  readonly dono?: string;
  readonly setor?: string;
  readonly cor?: string;
  readonly endereco?: string;
  readonly col?: number;
  readonly lin?: number;
  /** Quantas linhas da grade o cartão ocupa (padrão 1). */
  readonly altura?: number;
  readonly tela?: TelaAparelho;
  readonly pasta?: string;
  readonly itens?: readonly string[];
  readonly estado?: string;
  readonly papel?: string;
  readonly nota?: string;
}

interface LigacaoDados {
  readonly de: string;
  readonly para: string;
  readonly meio?: string;
  readonly rotulo?: string;
}

interface Ponto { readonly x: number; readonly y: number }
interface Caixa { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

/** Parâmetro t (0 a 1) em que o segmento de a até b sai da caixa que contém a. */
export function saidaDaCaixa(a: Ponto, b: Ponto, c: Caixa): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  let t = 1;
  if (dx > 0) t = Math.min(t, (c.x + c.w - a.x) / dx);
  if (dx < 0) t = Math.min(t, (c.x - a.x) / dx);
  if (dy > 0) t = Math.min(t, (c.y + c.h - a.y) / dy);
  if (dy < 0) t = Math.min(t, (c.y - a.y) / dy);
  return Math.max(0, Math.min(1, t));
}

const COM_TELA = ['notebook', 'desktop', 'celular'];
const MEIO_ROTULO: Readonly<Record<string, string>> = { cabo: 'cabo de rede', wifi: 'Wi-Fi', fibra: 'fibra', internet: 'internet', vpn: 'túnel da VPN' };
const COR_EXTRA: Readonly<Record<string, string>> = { atacante: '#ef4444', banco: '#6366f1', sistema: '#8b5cf6', site: '#0ea5e9', pessoas: '#3b82f6', documento: '#16a34a', cofre: '#0d9488' };
/** Quanto do caminho o cartão percorre (para parar ao lado do destino, sem cobri-lo). */
const CHEGADA = 0.82;

@Component({
  selector: 'td-vz-rede-conversa',
  imports: [Icone, Passos, Aparelho],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz rv" [attr.aria-label]="titulo() || 'Aparelhos conversando pela rede'">
      <div class="vz-cab">
        <td-icone nome="wifi" [tamanho]="16" />
        @if (titulo()) { <span class="vz-cab-titulo">{{ titulo() }}</span> }
        @if (contexto()) { <span class="vz-chip rv-contexto"><td-icone nome="building" [tamanho]="12" />{{ contexto() }}</span> }
        @if (cenarios().length > 1) {
          <div class="vz-seg rv-cenarios" role="group" aria-label="Situação">
            @for (c of cenarios(); track $index) {
              <button type="button" [attr.aria-pressed]="$index === cenario()" (click)="trocarCenario($index)">{{ c.rotulo }}</button>
            }
          </div>
        }
      </div>

      <div class="vz-palco rv-palco">
        <div class="rv-area" #area role="img" [attr.aria-label]="descricao()">
          <svg class="rv-fios" aria-hidden="true" focusable="false">
            @for (l of linhas(); track l.chave) {
              @if (l.meio !== 'vpn') {
              <path [attr.d]="l.d"
                [class]="'rv-fio m-' + l.meio" [class.ativa]="l.ativa && !l.cortada" [class.cortada]="l.cortada" [attr.data-tom]="l.tom" />
              }
            }
          </svg>
          <!-- O túnel da VPN passa por cima dos aparelhos do caminho: atravessa todos, fechado. -->
          <svg class="rv-fios rv-topo" aria-hidden="true" focusable="false">
            @for (l of linhas(); track l.chave) {
              @if (l.meio === 'vpn') { <path [attr.d]="l.d" class="rv-tunel" /><path [attr.d]="l.d" class="rv-tunel-nucleo" /> }
            }
          </svg>
          @for (l of linhas(); track l.chave) {
            @if (l.cortada) {
              <span class="rv-corte" [style.left.px]="l.m.x" [style.top.px]="l.m.y"><td-icone nome="x" [tamanho]="12" /></span>
            } @else if (l.etiqueta) {
              <span class="rv-meio" [class]="'rv-meio m-' + l.meio" [class.ocupada]="l.ativa && !estreito()" [style.left.px]="l.m.x" [style.top.px]="l.m.y">
                <td-icone [nome]="l.icone" [tamanho]="11" />@if (!estreito()) { {{ l.etiqueta }} }
              </span>
            }
          }

          <div class="rv-grade" [style.--rv-cols]="colunasVista()">
            @for (a of vista(); track a.id) {
              <div class="rv-ap" [attr.data-ap]="a.id" [attr.data-estado]="a.estado" [attr.data-tipo]="a.tipo"
                [class.destaque]="a.destaque" [class.apagado]="a.apagado" [style.--c]="a.cor"
                [style.grid-column]="a.col" [style.grid-row]="a.lin + (a.altura > 1 ? ' / span ' + a.altura : '')" [style.order]="a.ordem">
                @if (a.dono) {
                  <div class="rv-dono">
                    <span class="rv-avatar">{{ a.dono.charAt(0) }}</span>
                    <span class="rv-dono-txt"><b>{{ a.dono }}</b>@if (a.setor) { <small>{{ a.setor }}</small> }</span>
                  </div>
                }
                <div class="rv-desenho" data-ancora>
                  @if (a.tela) {
                    <div [class]="'rv-tela-moldura t-' + a.tipo">
                      <div class="rv-tela" [attr.data-app]="a.tela.app">
                        @if (a.tela.app !== 'vazia') {
                        <div class="rv-tela-barra">
                          @switch (a.tela.app) {
                            @case ('navegador') { <td-icone nome="lock" [tamanho]="9" /><span>{{ a.tela.endereco || a.tela.titulo }}</span> }
                            @case ('pasta') { <td-icone nome="folder" [tamanho]="9" /><span>{{ a.tela.endereco || a.tela.titulo }}</span> }
                            @default { <span>{{ a.tela.titulo || a.tela.app }}</span> }
                          }
                        </div>
                        }
                        <div class="rv-tela-corpo">
                          @if (a.tela.linhas?.length) {
                            @for (t of a.tela.linhas; track $index) { <span class="rv-tela-linha">{{ t }}</span> }
                          } @else {
                            @switch (a.tela.app) {
                              @case ('planilha') {
                                <span class="rv-mini-grade">@for (c of celulas; track c) { <i></i> }</span>
                              }
                              @case ('video') { <span class="rv-play">▶</span> }
                              @case ('vazia') { <span class="rv-tela-vazia">tela inicial</span> }
                              @default { <span class="rv-barras"><i></i><i></i><i></i></span> }
                            }
                          }
                        </div>
                      </div>
                    </div>
                    @if (a.tipo === 'notebook') { <span class="rv-nb-base" aria-hidden="true"></span> }
                  } @else if (a.tipo === 'atacante') {
                    <svg viewBox="0 0 48 48" class="rv-ic" aria-hidden="true">
                      <path d="M10 44c0-13 3-33 14-33s14 20 14 33z" class="rv-capuz" />
                      <ellipse cx="24" cy="25" rx="7.5" ry="8.5" class="rv-rosto" /><path d="M19 23.5h3.5M25.5 23.5H29" class="rv-olhos" />
                    </svg>
                  } @else if (a.tipo === 'servidor') {
                    <svg viewBox="0 0 120 54" class="rv-rack" aria-hidden="true">
                      @for (g of [0, 1]; track g) {
                        <rect x="2" [attr.y]="2 + g * 26" width="116" height="23" rx="4" class="rv-chassi" />
                        <rect x="6" [attr.y]="6 + g * 26" width="6" height="15" rx="2" class="rv-alca" />
                        @for (d of discos; track d) {
                          <rect [attr.x]="17 + d * 15" [attr.y]="6 + g * 26" width="12" height="15" rx="2" class="rv-disco" />
                          <circle [attr.cx]="26 + d * 15" [attr.cy]="17.5 + g * 26" r="1.5" class="rv-led" [style.animation-delay.ms]="(d + g * 3) * 310" />
                        }
                        <circle cx="103" [attr.cy]="13.5 + g * 26" r="2.6" class="rv-led-on" />
                        <circle cx="111" [attr.cy]="13.5 + g * 26" r="2.6" class="rv-led-on" />
                      }
                    </svg>
                  } @else if (a.tipo === 'banco') {
                    <svg viewBox="0 0 64 60" class="rv-ic rv-banco" aria-hidden="true">
                      <path d="M8 12v36c0 5 10.7 9 24 9s24-4 24-9V12" class="rv-cil" />
                      <path d="M8 24c0 5 10.7 9 24 9s24-4 24-9M8 36c0 5 10.7 9 24 9s24-4 24-9" class="rv-cil-faixa" />
                      <ellipse cx="32" cy="12" rx="24" ry="9" class="rv-cil-topo" />
                      <circle cx="47" cy="29" r="2" class="rv-led" /><circle cx="47" cy="41" r="2" class="rv-led rv-led-tarde" />
                    </svg>
                  } @else if (a.tipo === 'sistema') {
                    <svg viewBox="0 0 120 58" class="rv-rack rv-sistema" aria-hidden="true">
                      <rect x="2" y="2" width="116" height="54" rx="6" class="rv-janela" />
                      <path d="M2 8a6 6 0 0 1 6-6h104a6 6 0 0 1 6 6v6H2z" class="rv-janela-barra" />
                      <circle cx="10" cy="8" r="2" class="rv-ponto" /><circle cx="17" cy="8" r="2" class="rv-ponto" /><circle cx="24" cy="8" r="2" class="rv-ponto" />
                      <path d="M14 26l-6 6 6 6M30 26l6 6-6 6" class="rv-cod" />
                      <rect x="44" y="23" width="34" height="4" rx="2" class="rv-cod-l" /><rect x="44" y="31" width="24" height="4" rx="2" class="rv-cod-l" /><rect x="44" y="39" width="30" height="4" rx="2" class="rv-cod-l" />
                      <g class="rv-engrenagem"><circle cx="98" cy="35" r="9" class="rv-eng" /><circle cx="98" cy="35" r="3.5" class="rv-eng-furo" />
                        @for (r of [0, 45, 90, 135]; track r) { <rect x="96" y="22" width="4" height="26" rx="1.5" class="rv-eng" [attr.transform]="'rotate(' + r + ' 98 35)'" /> }
                      </g>
                    </svg>
                  } @else if (a.tipo === 'site') {
                    <svg viewBox="0 0 120 58" class="rv-rack rv-site" aria-hidden="true">
                      <rect x="2" y="2" width="116" height="54" rx="6" class="rv-janela" />
                      <path d="M2 8a6 6 0 0 1 6-6h104a6 6 0 0 1 6 6v6H2z" class="rv-janela-barra" />
                      <rect x="30" y="5" width="60" height="6" rx="3" class="rv-site-url" />
                      <rect x="8" y="19" width="104" height="14" rx="3" class="rv-site-banner" />
                      <rect x="8" y="38" width="32" height="13" rx="2" class="rv-site-bloco" /><rect x="44" y="38" width="32" height="13" rx="2" class="rv-site-bloco" /><rect x="80" y="38" width="32" height="13" rx="2" class="rv-site-bloco" />
                    </svg>
                  } @else if (a.tipo === 'documento') {
                    <svg viewBox="0 0 48 56" class="rv-ic rv-doc" aria-hidden="true">
                      <path d="M6 4h26l10 10v38H6z" class="rv-folha" /><path d="M32 4v10h10" class="rv-dobra" />
                      <rect x="11" y="20" width="26" height="4" rx="2" class="rv-cod-l" /><rect x="11" y="28" width="20" height="4" rx="2" class="rv-cod-l" />
                      <rect x="11" y="36" width="24" height="4" rx="2" class="rv-cod-l" /><rect x="11" y="44" width="16" height="4" rx="2" class="rv-cod-l" />
                    </svg>
                  } @else if (a.tipo === 'cofre') {
                    <svg viewBox="0 0 56 52" class="rv-ic rv-cofre" aria-hidden="true">
                      <rect x="4" y="4" width="48" height="40" rx="6" class="rv-cil" /><rect x="10" y="10" width="36" height="28" rx="3" class="rv-janela" />
                      <circle cx="28" cy="24" r="8" class="rv-cil-topo" /><path d="M28 16v4M28 28v4M20 24h4M32 24h4" class="rv-cod" />
                      <rect x="10" y="44" width="8" height="5" rx="1.5" class="rv-eng" /><rect x="38" y="44" width="8" height="5" rx="1.5" class="rv-eng" />
                    </svg>
                  } @else if (a.tipo === 'pessoas') {
                    <svg viewBox="0 0 72 48" class="rv-ic rv-pessoas" aria-hidden="true">
                      <circle cx="16" cy="17" r="6" class="rv-p2" /><path d="M5 42c0-8 5-13 11-13s11 5 11 13z" class="rv-p2" />
                      <circle cx="56" cy="17" r="6" class="rv-p3" /><path d="M45 42c0-8 5-13 11-13s11 5 11 13z" class="rv-p3" />
                      <circle cx="36" cy="14" r="7.5" class="rv-p1" /><path d="M22 44c0-10 6-16 14-16s14 6 14 16z" class="rv-p1" />
                    </svg>
                  } @else {
                    <td-vz-aparelho class="rv-ic" [tipo]="a.tipo" [cor]="a.corAparelho" />
                  }
                  @if (a.selo) {
                    <span class="rv-selo" aria-hidden="true"><td-icone [nome]="a.selo" [tamanho]="12" /></span>
                  }
                </div>
                <div class="rv-nome">{{ a.nome }}</div>
                @if (a.setor && !a.dono) { <div class="rv-setor">{{ a.setor }}</div> }
                @if (a.endereco) { <code class="rv-end">{{ quebravel(a.endereco) }}</code> }
                @if (a.papel) { <span class="rv-papel" [attr.data-papel]="a.papel">{{ a.papel }}</span> }
                @if (a.nota) { <span class="rv-nota">{{ a.nota }}</span> }
                @if (a.pasta || a.itens.length) {
                  <div class="rv-pasta">
                    @if (a.pasta) { <div class="rv-pasta-cab"><td-icone nome="folder" [tamanho]="12" /><span>{{ quebravel(a.pasta) }}</span></div> }
                    <ul>
                      @for (it of a.itens; track it) {
                        <li [class.novo]="a.novos.includes(it)">
                          <i class="rv-arq" [style.--a]="arquivo(it).cor">{{ arquivo(it).sigla }}</i><span>{{ it }}</span>
                        </li>
                      }
                    </ul>
                  </div>
                }
              </div>
            }
          </div>

          @for (m of mensagensVista(); track m.chave) {
            <div class="rv-msg" [class.some]="m.some" [attr.data-tom]="m.tom" aria-hidden="true" [style.--a]="m.cor"
              [style.offset-path]="'path(&quot;' + m.caminho + '&quot;)'" [style.--dy]="m.dy + 'px'" [style.animation-delay]="m.atraso + 'ms'">
              <i class="rv-arq">{{ m.sigla }}</i>
              <span class="rv-msg-txt"><b>{{ m.rotulo }}</b>@if (m.tamanho) { <small>{{ m.tamanho }}</small> }</span>
            </div>
          }
        </div>
      </div>
      <td-vz-passos [total]="passosAtuais().length" [(atual)]="passo" [legenda]="narracao()" [intervalo]="intervalo()" />
    </figure>
  `,
  styles: `
    .rv-contexto { margin-left: auto; }
    .rv-cenarios { flex-basis: 100%; }
    .rv-palco { padding: 14px; }
    .rv-area {
      position: relative; border-radius: 14px; padding: 22px 18px;
      background: linear-gradient(180deg, color-mix(in srgb, var(--accent) 4%, var(--surface)), var(--surface));
      border: 1px solid var(--line);
    }
    .rv-fios { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
    .rv-topo { z-index: 2; }
    .rv-tunel { fill: none; stroke: #16a34a; stroke-width: 16; stroke-linecap: round; opacity: .18; }
    .rv-tunel-nucleo { fill: none; stroke: #16a34a; stroke-width: 2.5; stroke-dasharray: 9 7; stroke-linecap: round; opacity: .85; animation: rv-corre .9s linear infinite; }
    .rv-fio { stroke: var(--line-strong); stroke-width: 3; fill: none; stroke-linecap: round; transition: stroke var(--dur); }
    .rv-fio.m-wifi { stroke: #06b6d4; stroke-dasharray: 2 7; stroke-width: 3.2; opacity: .8; }
    .rv-fio.m-fibra { stroke: #f59e0b; stroke-width: 3; }
    .rv-fio.m-internet { stroke: #0ea5e9; stroke-dasharray: 9 6; opacity: .7; }
    .rv-fio.m-vpn { stroke: #16a34a; stroke-width: 7; opacity: .35; }
    .rv-fio.ativa { stroke: var(--accent); stroke-width: 3.6; stroke-dasharray: 9 7; opacity: 1; animation: rv-corre .9s linear infinite; }
    .rv-fio.ativa[data-tom="ok"] { stroke: var(--ok); }
    .rv-fio.cortada { stroke: var(--risk); stroke-dasharray: 3 9; opacity: .55; animation: none; }
    .rv-corte { position: absolute; transform: translate(-50%, -50%); z-index: 2; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: var(--risk); color: #fff; box-shadow: 0 0 0 3px var(--surface); pointer-events: none; }
    .rv-fio.ativa[data-tom="risco"] { stroke: var(--risk); }
    .rv-fio.ativa[data-tom="aviso"] { stroke: var(--warn); }
    @keyframes rv-corre { to { stroke-dashoffset: -16; } }
    .rv-meio {
      position: absolute; transform: translate(-50%, -50%); display: inline-flex; align-items: center; gap: 4px; z-index: 2;
      font-size: 10.5px; font-weight: 700; color: var(--ink-3); background: var(--surface); border: 1px solid var(--line);
      padding: 1px 7px; border-radius: 999px; white-space: nowrap; pointer-events: none;
    }
    .rv-meio.m-wifi { color: #0891b2; } .rv-meio.m-fibra { color: #b45309; } .rv-meio.m-vpn { color: var(--ok-ink); }
    .rv-meio.ocupada { opacity: 0; transition: opacity .3s; }

    .rv-grade {
      position: relative; z-index: 1; display: grid; grid-template-columns: repeat(var(--rv-cols, 3), minmax(0, 1fr));
      gap: 40px clamp(30px, 7%, 80px); align-items: center; justify-items: center;
    }
    .rv-ap {
      --c: #3b82f6; position: relative; width: 100%; max-width: 220px; min-width: 0; display: grid; justify-items: center; gap: 5px; text-align: center;
      padding: 10px 10px 12px; border-radius: 14px; background: var(--surface); border: 1px solid var(--line);
      border-top: 4px solid var(--c); box-shadow: var(--shadow-1);
      transition: opacity var(--dur-slow) var(--ease), box-shadow var(--dur), border-color var(--dur), transform var(--dur) var(--ease);
    }
    .rv-ap.apagado > * { opacity: .55; transition: opacity var(--dur-slow) var(--ease); }
    .rv-ap.apagado { box-shadow: none; }
    .rv-ap.destaque { box-shadow: 0 0 0 3px color-mix(in srgb, var(--c) 30%, transparent), var(--shadow-2); transform: translateY(-2px); }
    .rv-ap[data-estado="ativo"] { border-color: var(--accent); border-top-color: var(--c); }
    .rv-ap[data-estado="ok"] { border-color: var(--ok); border-top-color: var(--ok); background: color-mix(in srgb, var(--ok) 6%, var(--surface)); }
    .rv-ap[data-estado="erro"], .rv-ap[data-estado="risco"] { border-color: var(--risk); border-top-color: var(--risk); background: color-mix(in srgb, var(--risk) 6%, var(--surface)); }
    .rv-ap[data-estado="alerta"] { border-color: var(--warn); border-top-color: var(--warn); background: color-mix(in srgb, var(--warn) 7%, var(--surface)); }
    .rv-ap[data-estado="bloqueado"] { border-style: dashed; border-top-style: solid; border-top-color: var(--ink-3); }
    .rv-ap[data-estado="desligado"] { opacity: .45; filter: grayscale(1); }

    .rv-dono { display: flex; align-items: center; gap: 7px; justify-self: stretch; text-align: left; min-width: 0; }
    .rv-avatar {
      flex: none; width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; font-size: 12.5px; font-weight: 800;
      background: var(--c); color: #fff;
    }
    .rv-dono-txt { display: grid; min-width: 0; line-height: 1.15; }
    .rv-dono-txt b { font-size: 13px; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .rv-dono-txt small { font-size: 11px; color: var(--ink-3); }

    .rv-desenho { position: relative; display: grid; justify-items: center; padding: 2px 0; }
    .rv-ic { width: 62px; height: 62px; }
    .rv-rack { width: min(118px, 100%); height: auto; }
    .rv-chassi { fill: color-mix(in srgb, var(--c) 14%, var(--surface-3)); stroke: color-mix(in srgb, var(--c) 60%, var(--line-strong)); stroke-width: 1.4; }
    .rv-alca { fill: var(--surface-2); stroke: var(--line-strong); }
    .rv-disco { fill: var(--surface); stroke: var(--line-strong); }
    .rv-led { fill: #22c55e; animation: rv-pisca 1.7s steps(2, jump-none) infinite; }
    .rv-led-on { fill: #22c55e; }
    .rv-ap[data-estado="desligado"] .rv-led, .rv-ap[data-estado="desligado"] .rv-led-on { fill: var(--surface-3); animation: none; }
    .rv-ap[data-estado="erro"] .rv-led-on { fill: var(--risk); }
    @keyframes rv-pisca { 0%, 60% { opacity: 1; } 61%, 100% { opacity: .25; } }
    .rv-capuz { fill: var(--surface-3); stroke: var(--risk); stroke-width: 1.7; }
    .rv-rosto { fill: var(--ink); }
.rv-banco { width: 58px; height: 56px; }    .rv-cil { fill: color-mix(in srgb, var(--c) 18%, var(--surface)); stroke: var(--c); stroke-width: 1.6; }    .rv-cil-faixa { fill: none; stroke: color-mix(in srgb, var(--c) 55%, transparent); stroke-width: 1.4; }    .rv-cil-topo { fill: color-mix(in srgb, var(--c) 40%, var(--surface)); stroke: var(--c); stroke-width: 1.6; }    .rv-janela { fill: var(--surface); stroke: color-mix(in srgb, var(--c) 60%, var(--line-strong)); stroke-width: 1.4; }    .rv-janela-barra { fill: color-mix(in srgb, var(--c) 22%, var(--surface-2)); }    .rv-ponto { fill: color-mix(in srgb, var(--c) 55%, var(--surface)); }    .rv-cod { fill: none; stroke: var(--c); stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }    .rv-cod-l { fill: color-mix(in srgb, var(--c) 30%, var(--surface-3)); }    .rv-eng { fill: var(--c); } .rv-eng-furo { fill: var(--surface); }    .rv-engrenagem { transform-origin: 98px 35px; transform-box: view-box; animation: rv-gira 6s linear infinite; }    @keyframes rv-gira { to { transform: rotate(360deg); } }    .rv-site-url { fill: var(--surface); }    .rv-site-banner { fill: color-mix(in srgb, var(--c) 45%, var(--surface)); }    .rv-site-bloco { fill: color-mix(in srgb, var(--c) 14%, var(--surface-2)); stroke: color-mix(in srgb, var(--c) 30%, var(--line)); }    .rv-pessoas { width: 70px; }    .rv-p1 { fill: var(--c); } .rv-p2 { fill: color-mix(in srgb, #ec4899 70%, var(--surface)); } .rv-p3 { fill: color-mix(in srgb, #14b8a6 70%, var(--surface)); } .rv-led-tarde { animation-delay: .4s; } .rv-doc { width: 46px; height: 54px; } .rv-folha { fill: var(--surface); stroke: var(--c); stroke-width: 1.8; stroke-linejoin: round; } .rv-dobra { fill: color-mix(in srgb, var(--c) 25%, var(--surface)); stroke: var(--c); stroke-width: 1.8; stroke-linejoin: round; } .rv-cofre { width: 58px; height: 54px; }
    .rv-olhos { stroke: var(--risk); stroke-width: 2; stroke-linecap: round; }

    /* Telas (notebook, desktop, celular): o que está aberto */
    .rv-tela-moldura { padding: 5px; border-radius: 7px; background: #1f2937; box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--c) 55%, #1f2937); }
    .rv-tela-moldura.t-notebook, .rv-tela-moldura.t-desktop { width: min(128px, 100%); box-sizing: border-box; }
    .rv-tela-moldura.t-celular { width: 64px; padding: 7px 4px; border-radius: 12px; }
    .rv-nb-base { display: block; width: min(148px, calc(100% + 12px)); height: 8px; margin-top: -1px; border-radius: 0 0 9px 9px; background: color-mix(in srgb, var(--c) 30%, #94a3b8); }
    .rv-tela { --app: var(--c); display: grid; grid-template-rows: auto 1fr; min-height: 70px; border-radius: 3px; overflow: hidden; background: #fff; color: #0f172a; text-align: left; }
    .t-celular .rv-tela { min-height: 96px; }
    .rv-tela[data-app="planilha"] { --app: #16a34a; }
    .rv-tela[data-app="navegador"] { --app: #475569; }
    .rv-tela[data-app="video"] { --app: #9333ea; }
    .rv-tela[data-app="documento"] { --app: #2563eb; }
    .rv-tela[data-app="email"] { --app: #0284c7; }
    .rv-tela[data-app="pdf"] { --app: #dc2626; }
    .rv-tela[data-app="chamado"] { --app: #d97706; }
    .rv-tela[data-app="mensagem"] { --app: #0d9488; }
    .rv-tela[data-app="terminal"] { --app: #0f172a; background: #0b1220; color: #a7f3d0; }
    .rv-tela[data-app="pasta"] { --app: #ca8a04; }
    .rv-tela[data-app="vazia"] { background: #111827; }
    .rv-tela-barra {
      display: flex; align-items: center; gap: 3px; padding: 2px 5px; background: var(--app); color: #fff; font-size: 8.5px; font-weight: 700;
      white-space: nowrap; overflow: hidden;
    }
    .rv-tela[data-app="navegador"] .rv-tela-barra { background: #e2e8f0; color: #334155; font-weight: 600; }
    .rv-tela-barra span { overflow: hidden; text-overflow: ellipsis; }
    .rv-tela-corpo { display: grid; align-content: start; gap: 2px; padding: 4px 5px; overflow: hidden; }
    .rv-tela-linha { font-size: 8.5px; line-height: 1.25; overflow-wrap: break-word; }
    .rv-tela[data-app="terminal"] .rv-tela-linha { font-family: var(--f-mono); }
    .rv-mini-grade { display: grid; grid-template-columns: repeat(4, 1fr); gap: 2px; }
    .rv-mini-grade i { height: 7px; background: #dcfce7; border: 1px solid #bbf7d0; }
    .rv-mini-grade i:nth-child(-n + 4) { background: #16a34a; border-color: #16a34a; opacity: .7; }
    .rv-barras { display: grid; gap: 4px; padding-top: 3px; }
    .rv-barras i { height: 6px; border-radius: 3px; background: color-mix(in srgb, var(--app) 22%, #e2e8f0); }
    .rv-barras i:first-child { width: 70%; background: color-mix(in srgb, var(--app) 55%, #e2e8f0); }
    .rv-barras i:last-child { width: 45%; }
    .rv-play { display: grid; place-items: center; font-size: 20px; color: #9333ea; padding-top: 6px; }
    .rv-tela-vazia { color: #64748b; text-align: center; font-size: 9px; padding-top: 18px; }
    .rv-tela[data-app="vazia"] { grid-template-rows: 1fr; }
    .rv-tela[data-app="vazia"] .rv-tela-linha { color: #cbd5e1; text-align: center; padding-top: 6px; }
    .t-celular .rv-tela[data-app="vazia"] .rv-tela-vazia { padding-top: 34px; }

    .rv-selo {
      position: absolute; right: -10px; top: -8px; width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center;
      color: #fff; background: var(--accent); box-shadow: 0 0 0 2.5px var(--surface); animation: rv-pop var(--dur-slow) var(--ease-spring);
    }
    .rv-ap[data-estado="ok"] .rv-selo { background: var(--ok); }
    .rv-ap[data-estado="erro"] .rv-selo, .rv-ap[data-estado="risco"] .rv-selo { background: var(--risk); }
    .rv-ap[data-estado="alerta"] .rv-selo { background: var(--warn); }
    .rv-ap[data-estado="bloqueado"] .rv-selo { background: var(--ink-3); }
    .rv-nome { font-size: 13px; font-weight: 700; color: var(--ink); line-height: 1.25; }
    .rv-setor { margin-top: 1px; font-size: 11px; font-weight: 600; color: var(--c); line-height: 1.25; }
    .rv-ap.destaque .rv-nome { color: var(--accent-ink); }
    .rv-end { font-family: var(--f-mono); font-size: 11px; color: var(--ink-2); background: var(--surface-2); padding: 1px 6px; border-radius: 5px; max-width: 100%; }
    .rv-papel {
      font-size: 11px; font-weight: 800; letter-spacing: .03em; padding: 2px 9px; border-radius: 999px; color: #fff; background: var(--c);
      animation: rv-pop var(--dur-slow) var(--ease-spring);
    }
    .rv-nota { font-size: 11.5px; font-weight: 600; color: var(--ink-2); line-height: 1.3; animation: vz-surge var(--dur-slow) var(--ease); }
    .rv-ap[data-estado="ok"] .rv-nota { color: var(--ok-ink); }
    .rv-ap[data-estado="erro"] .rv-nota, .rv-ap[data-estado="risco"] .rv-nota { color: var(--risk-ink); }
    .rv-ap[data-estado="alerta"] .rv-nota { color: var(--warn-ink); }

    .rv-pasta { justify-self: stretch; text-align: left; border-radius: 9px; border: 1px dashed var(--line-strong); background: var(--surface-2); padding: 6px 7px; }
    .rv-pasta-cab { display: flex; align-items: center; gap: 4px; font-family: var(--f-mono); font-size: 10.5px; color: #a16207; font-weight: 600; margin-bottom: 4px; line-height: 1.3; }
    .rv-pasta-cab td-icone { flex: none; }
    .rv-pasta-cab span { min-width: 0; }
    .rv-pasta ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 3px; }
    .rv-pasta li { display: flex; align-items: flex-start; gap: 5px; font-size: 11.5px; color: var(--ink-2); padding: 2px 4px; border-radius: 5px; min-width: 0; }
    .rv-pasta li span { min-width: 0; overflow-wrap: anywhere; line-height: 1.3; }
    .rv-pasta li.novo { background: var(--ok-soft); color: var(--ok-ink); font-weight: 700; animation: rv-chega 1.6s var(--ease) both; }
    @keyframes rv-chega { 0%, 55% { opacity: 0; transform: translateY(-4px); } 100% { opacity: 1; transform: none; } }
    .rv-arq {
      --a: #6366f1; flex: none; display: inline-grid; place-items: center; min-width: 18px; height: 16px; padding: 0 3px; border-radius: 4px;
      font-style: normal; font-size: 8.5px; font-weight: 800; color: #fff; background: var(--a);
    }

    .rv-msg {
      --a: #6366f1; position: absolute; left: 0; top: 0; offset-anchor: center; offset-rotate: 0deg; offset-distance: 100%; translate: 0 var(--dy, 0px); z-index: 3;
      display: inline-flex; align-items: center; gap: 7px; padding: 5px 10px 5px 6px; border-radius: 10px; white-space: nowrap;
      background: var(--surface); color: var(--ink); border: 1.5px solid var(--a); box-shadow: var(--shadow-pop);
      animation: rv-viaja 2.2s var(--ease) both; max-width: 62%;
    }
    .rv-msg.some { animation-name: rv-viaja-some; animation-duration: 3.2s; }
    .rv-msg .rv-arq { min-width: 24px; height: 22px; font-size: 10px; border-radius: 5px; background: var(--a); }
    .rv-msg-txt { display: grid; line-height: 1.15; min-width: 0; }
    .rv-msg-txt b { font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; }
    .rv-msg-txt small { font-size: 10.5px; color: var(--ink-3); font-weight: 600; }
    .rv-msg[data-tom="risco"] { border-color: var(--risk); background: color-mix(in srgb, var(--risk) 9%, var(--surface)); }
    .rv-msg[data-tom="ok"] { border-color: var(--ok); }
    .rv-msg[data-tom="aviso"] { border-color: var(--warn); background: color-mix(in srgb, var(--warn) 9%, var(--surface)); }
    @keyframes rv-viaja { 0% { offset-distance: 0%; opacity: 0; } 12% { opacity: 1; } 100% { offset-distance: 100%; opacity: 1; } }
    @keyframes rv-pop { from { transform: scale(.3); opacity: 0; } to { transform: scale(1); opacity: 1; } }

    /* Tela estreita: aparelhos empilhados, os fios correm pela calha da esquerda */
    :host(.rv-estreito) .rv-grade { grid-template-columns: minmax(0, 1fr); gap: 16px; justify-items: stretch; padding-left: 34px; }
    :host(.rv-estreito) .rv-ap { grid-column: 1 !important; grid-row: auto !important; max-width: none; grid-template-columns: auto minmax(0, 1fr); justify-items: start; text-align: left; align-items: center; column-gap: 10px; }
    :host(.rv-estreito) .rv-ap > :not(.rv-desenho) { grid-column: 2; }
    :host(.rv-estreito) .rv-ap > .rv-pasta { grid-column: 1 / -1; }
    :host(.rv-estreito) .rv-desenho { grid-column: 1; grid-row: 1 / span 6; align-self: center; }
    :host(.rv-estreito) .rv-dono { justify-content: flex-start; }
    :host(.rv-estreito) .rv-msg { offset-anchor: 10px 50%; max-width: 86%; animation-name: rv-viaja-some; animation-duration: 3.2s; }
    @keyframes rv-viaja-some { 0% { offset-distance: 0%; opacity: 0; } 10% { opacity: 1; } 70% { offset-distance: 100%; opacity: 1; } 100% { offset-distance: 100%; opacity: 0; } }

    @media (max-width: 640px) {
      .rv-palco { padding: 8px; }
      .rv-area { padding: 14px 8px; }
      .rv-grade { gap: 26px 8px; }
      .rv-grade.colapsa { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .rv-ap { padding: 7px 5px 9px; gap: 4px; border-radius: 11px; }
      .rv-dono { justify-content: center; }
      .rv-dono-txt small { display: none; }
      .rv-avatar { width: 22px; height: 22px; font-size: 11px; }
      .rv-dono-txt b { font-size: 12px; }
      .rv-ic { width: 46px; height: 46px; }
      .rv-rack { width: 86px; }
      .rv-tela-moldura.t-notebook, .rv-tela-moldura.t-desktop { width: 92px; }
      .rv-nb-base { width: 104px; }
      .rv-tela { min-height: 54px; }
      .rv-tela-moldura.t-celular { width: 52px; }
      .t-celular .rv-tela { height: 78px; }
      .rv-nome { font-size: 12px; }
      .rv-end { font-size: 10px; }
      .rv-pasta { padding: 5px; }
      .rv-pasta-cab { font-size: 9.5px; }
      .rv-pasta li { font-size: 10.5px; padding: 1px 2px; }
      .rv-msg { padding: 4px 7px 4px 5px; gap: 5px; max-width: 78%; }
      .rv-msg-txt b { font-size: 11.5px; }
      .rv-meio { font-size: 9.5px; padding: 1px 5px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .rv-msg, .rv-fio.ativa, .rv-led, .rv-pasta li.novo, .rv-engrenagem { animation: none; }
    }
  `,
  host: { '[class.rv-estreito]': 'estreito()' },
})
export default class RedeConversa {
  readonly dados = input.required<Record<string, unknown>>();

  protected readonly passo = signal(0);
  protected readonly cenario = signal(0);
  protected readonly discos = [0, 1, 2, 3, 4];
  protected readonly celulas = Array.from({ length: 12 }, (_, i) => i);

  private readonly area = viewChild<ElementRef<HTMLElement>>('area');
  /** Centro do desenho de cada aparelho, em px dentro da área (medido depois de desenhar). */
  private readonly centros = signal<ReadonlyMap<string, Ponto>>(new Map());
  /** Caixa do cartão de cada aparelho (para os rótulos e os cartões que viajam ficarem no trecho visível do fio). */
  private readonly caixas = signal<ReadonlyMap<string, Caixa>>(new Map());
  protected readonly estreito = signal(false);

  protected readonly titulo = computed(() => txt(this.dados()['titulo']));
  protected readonly contexto = computed(() => txt(this.dados()['contexto']));

  private readonly aparelhos = computed(() => lista<AparelhoDados>(this.dados()['aparelhos']).filter((a) => a && typeof a.id === 'string'));
  private readonly porId = computed(() => new Map(this.aparelhos().map((a) => [a.id, a])));

  protected readonly colunas = computed(() => {
    const n = Number(this.dados()['colunas']);
    if (Number.isFinite(n) && n >= 1) return Math.min(5, Math.round(n));
    return Math.max(1, ...this.aparelhos().map((a) => Number(a.col) || 1));
  });

  protected readonly colunasVista = computed(() => (this.estreito() && this.colunas() > 3 ? 2 : this.colunas()));

  protected readonly cenarios = computed(() => {
    const d = this.dados();
    const principal = { rotulo: txt(d['rotulo']) || 'Situação 1', passos: lista<PassoConversa>(d['passos']) };
    const alt = lista<{ rotulo: string; passos: readonly PassoConversa[] }>(d['alternativas'])
      .filter((a) => a && Array.isArray(a.passos))
      .map((a, i) => ({ rotulo: txt(a.rotulo) || `Situação ${i + 2}`, passos: a.passos }));
    return [principal, ...alt];
  });

  protected readonly passosAtuais = computed<readonly PassoConversa[]>(() => {
    const p = this.cenarios()[this.cenario()]?.passos ?? [];
    return p.length ? p : [{ texto: '' }];
  });
  private readonly atual = computed<PassoConversa>(() => this.passosAtuais()[Math.min(this.passo(), this.passosAtuais().length - 1)] ?? {});
  protected readonly narracao = computed(() => txt(this.atual().texto));
  protected readonly intervalo = computed(() => 5000 + 2000 * Math.max(0, lista(this.atual().mensagens).length - 1));

  private readonly estado = computed(() => acumular(this.aparelhos(), this.passosAtuais(), this.passo()));
  private readonly destaques = computed(() => {
    const d = this.atual().destaque;
    return new Set(typeof d === 'string' ? [d] : Array.isArray(d) ? d : []);
  });

  protected readonly vista = computed(() => {
    const e = this.estado();
    const dest = this.destaques();
    const colapsa = false;
    const ordem = [...this.aparelhos()].sort((a, b) => (Number(a.lin) || 1) - (Number(b.lin) || 1) || (Number(a.col) || 1) - (Number(b.col) || 1));
    return this.aparelhos().map((a) => {
      const tipo = txt(a.tipo) || 'notebook';
      const estado = e.estados[a.id] ?? 'normal';
      const cor = corDe(a.cor, COR_APARELHO[tipo] ?? COR_EXTRA[tipo] ?? '#3b82f6');
      const tela = e.telas[a.id] ?? (COM_TELA.includes(tipo) ? a.tela : undefined);
      const i = ordem.indexOf(a);
      return {
        id: a.id, tipo, cor,
        corAparelho: a.cor ? cor : undefined,
        nome: txt(a.nome) || a.id,
        dono: txt(a.dono), setor: txt(a.setor), endereco: txt(a.endereco),
        col: colapsa ? (i % 2) + 1 : Number(a.col) || 'auto',
        lin: colapsa ? Math.floor(i / 2) + 1 : Number(a.lin) || 'auto',
        altura: colapsa ? 1 : Math.max(1, Math.min(4, Number(a.altura) || 1)),
        ordem: this.estreito() ? i : 0,
        tela: COM_TELA.includes(tipo) ? tela : undefined,
        pasta: txt(a.pasta), itens: e.itens[a.id] ?? [], novos: e.novos[a.id] ?? [],
        estado, papel: e.papeis[a.id] ?? '', nota: e.notas[a.id] ?? '', selo: selo(estado),
        destaque: dest.has(a.id), apagado: dest.size > 0 && !dest.has(a.id),
      };
    });
  });

  private readonly mensagens = computed(() =>
    lista<MensagemConversa>(this.atual().mensagens).filter((m) => m && this.porId().has(m.de) && this.porId().has(m.para)));

  protected readonly linhas = computed(() => {
    const c = this.centros();
    const mapa = new Map<string, { de: string; para: string; meio: string; rotulo: string }>();
    for (const l of lista<LigacaoDados>(this.dados()['ligacoes'])) {
      if (!l || !this.porId().has(l.de) || !this.porId().has(l.para)) continue;
      mapa.set(chave(l.de, l.para), { de: l.de, para: l.para, meio: txt(l.meio) || 'cabo', rotulo: txt(l.rotulo) });
    }
    // Fio que só uma mensagem cria: o de meio especial (túnel da VPN, Wi-Fi direto) fica de pé até o fim da situação.
    const passos = this.passosAtuais();
    for (let i = 0; i < this.passo() && i < passos.length; i++) {
      for (const m of lista<MensagemConversa>(passos[i]?.mensagens)) {
        if (!m || !txt(m.meio) || txt(m.meio) === 'cabo' || !this.porId().has(m.de) || !this.porId().has(m.para)) continue;
        const k = chave(m.de, m.para);
        if (!mapa.has(k)) mapa.set(k, { de: m.de, para: m.para, meio: txt(m.meio), rotulo: '' });
      }
    }
    for (const m of this.mensagens()) {
      const k = chave(m.de, m.para);
      if (!mapa.has(k)) mapa.set(k, { de: m.de, para: m.para, meio: txt(m.meio) || 'cabo', rotulo: '' });
    }
    const cortadas = new Set(this.estado().cortes);
    const ativas = new Map(this.mensagens().map((m) => [chave(m.de, m.para), txt(m.tom) || 'normal']));
    const out = [];
    let idx = 0;
    for (const [k, l] of mapa) {
      const a = c.get(l.de);
      const b = c.get(l.para);
      if (!a || !b) continue;
      const declarada = lista<LigacaoDados>(this.dados()['ligacoes']).some((x) => x && chave(x.de, x.para) === k);
      out.push({
        chave: k, a, b, ...this.tracado(l.de, l.para, a, b, idx++), meio: l.meio,
        etiqueta: (declarada || l.meio !== 'cabo') && (this.estreito() || this.visivel(l.de, l.para, a, b) >= 64) ? l.rotulo || MEIO_ROTULO[l.meio] || '' : '',
        icone: l.meio === 'wifi' ? 'wifi' : l.meio === 'vpn' ? 'lock' : l.meio === 'internet' ? 'globe' : 'link',
        ativa: ativas.has(k), tom: ativas.get(k) ?? 'normal', cortada: cortadas.has(k),
      });
    }
    return out;
  });

  protected readonly mensagensVista = computed(() => {
    const c = this.centros();
    const porLigacao = new Map<string, number>();
    return this.mensagens().flatMap((m, i) => {
      const a = c.get(m.de);
      const b = c.get(m.para);
      if (!a || !b) return [];
      const k = chave(m.de, m.para);
      const n = porLigacao.get(k) ?? 0;
      porLigacao.set(k, n + 1);
      const e = estiloDaMensagem(m);
      const tom = txt(m.tom) || 'normal';
      return [{
        chave: `${this.cenario()}-${this.passo()}-${i}`,
        caminho: this.tracado(m.de, m.para, a, b, this.indiceDaLigacao(k), true).d, dy: this.estreito() ? 0 : n * 38,
        atraso: i * 2000, some: !this.estreito() && this.visivel(m.de, m.para, a, b) < 150, rotulo: txt(m.rotulo), tamanho: txt(m.tamanho), sigla: e.sigla,
        cor: tom === 'risco' ? 'var(--risk)' : tom === 'aviso' ? 'var(--warn)' : e.cor, tom,
      }];
    });
  });

  protected readonly descricao = computed(() => {
    const total = this.passosAtuais().length;
    const aps = this.vista().map((a) => [a.nome, a.dono && `de ${a.dono}`, a.papel, a.nota, a.itens.length ? `guarda ${a.itens.join(', ')}` : '']
      .filter(Boolean).join(', ')).join('; ');
    const msgs = this.mensagens().map((m) => `${this.porId().get(m.de)?.nome ?? m.de} envia ${m.rotulo ?? 'dados'} para ${this.porId().get(m.para)?.nome ?? m.para}`).join('; ');
    return `${this.titulo() ? this.titulo() + '. ' : ''}Passo ${this.passo() + 1} de ${total}. ${aps}.${msgs ? ' ' + msgs + '.' : ''}`;
  });

  constructor() {
    effect(() => {
      this.dados();
      this.cenario.set(0);
      this.passo.set(0);
    });
    // Mede o centro do desenho de cada aparelho depois de desenhar (e quando a área muda de tamanho).
    afterRenderEffect(() => {
      this.vista();
      this.medir();
    });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => this.medir()) : null;
    afterRenderEffect(() => {
      const el = this.area()?.nativeElement;
      if (el && ro) ro.observe(el);
    });
    inject(DestroyRef).onDestroy(() => ro?.disconnect());
  }

  /** Trecho do fio entre as bordas dos dois cartões (t de saída de a e de chegada em b). */
  private trecho(de: string, para: string, a: Ponto, b: Ponto): { t0: number; t1: number } {
    const ca = this.caixas().get(de);
    const cb = this.caixas().get(para);
    const t0 = ca ? saidaDaCaixa(a, b, ca) : 0;
    const t1 = cb ? 1 - saidaDaCaixa(b, a, cb) : 1;
    return t1 > t0 + 0.02 ? { t0, t1 } : { t0: 0.3, t1: 0.7 };
  }

  /** Comprimento (px) do trecho do fio que aparece entre os dois cartões. */
  private visivel(de: string, para: string, a: Ponto, b: Ponto): number {
    const t = this.trecho(de, para, a, b);
    return Math.hypot(b.x - a.x, b.y - a.y) * (t.t1 - t.t0);
  }

  /** Ordem da ligação (para escalonar as calhas na tela estreita). */
  private indiceDaLigacao(k: string): number {
    return Math.max(0, this.linhas().findIndex((l) => l.chave === k));
  }

  /**
   * Traçado do fio de a até b. Na tela larga, reto entre os centros (o trecho escondido fica atrás dos cartões);
   * na estreita, pela calha da esquerda. Com `viagem`, só o trecho que o cartão percorre: da borda da origem até
   * perto da borda do destino.
   */
  private tracado(de: string, para: string, a: Ponto, b: Ponto, i: number, viagem = false): { d: string; m: Ponto } {
    if (this.estreito()) {
      const ca = this.caixas().get(de);
      const cb = this.caixas().get(para);
      const xa = ca ? ca.x : a.x, xb = cb ? cb.x : b.x;
      const gx = Math.max(6, (ca?.x ?? 34) - 12 - (i % 3) * 7);
      const d = `M ${xa} ${a.y} H ${gx} V ${b.y} H ${viagem ? xb + 6 : xb}`;
      return { d, m: { x: gx, y: (a.y + b.y) / 2 } };
    }
    const t = this.trecho(de, para, a, b);
    if (viagem) {
      const v = viagem_(a, b, t);
      return { d: `M ${v.x0} ${v.y0} L ${v.x1} ${v.y1}`, m: meio(a, b, t) };
    }
    return { d: `M ${a.x} ${a.y} L ${b.x} ${b.y}`, m: meio(a, b, t) };
  }

  /** Caminho de pasta que pode quebrar linha depois de cada barra. */
  protected quebravel(caminho: string): string {
    return caminho.replace(/([\\/.])(?=[^\\/.])/g, '$1​');
  }

  protected arquivo(nome: string): { sigla: string; cor: string } {
    if (!/\.[a-z0-9]{2,4}$/i.test(nome)) return { sigla: '›', cor: '#94a3b8' };
    return estiloDaMensagem({ de: '', para: '', rotulo: nome });
  }

  protected trocarCenario(i: number): void {
    this.cenario.set(i);
    this.passo.set(0);
  }

  private medir(): void {
    const el = this.area()?.nativeElement;
    if (!el) return;
    const estreito = el.clientWidth < Math.max(520, this.colunas() * 165);
    if (estreito !== this.estreito()) this.estreito.set(estreito);
    const base = el.getBoundingClientRect();
    const novo = new Map<string, Ponto>();
    const caixas = new Map<string, Caixa>();
    el.querySelectorAll<HTMLElement>('[data-ap]').forEach((ap) => {
      const rc = ap.getBoundingClientRect();
      caixas.set(ap.dataset['ap']!, { x: rc.left - base.left, y: rc.top - base.top, w: rc.width, h: rc.height });
      const alvo = ap.querySelector<HTMLElement>('[data-ancora]') ?? ap;
      const r = alvo.getBoundingClientRect();
      novo.set(ap.dataset['ap']!, { x: Math.round(r.left - base.left + r.width / 2), y: Math.round(r.top - base.top + r.height / 2) });
    });
    const antigo = this.centros();
    const igual = novo.size === antigo.size && [...novo].every(([k, p]) => antigo.get(k)?.x === p.x && antigo.get(k)?.y === p.y);
    if (!igual) {
      this.caixas.set(caixas);
      this.centros.set(novo);
    }
  }
}

function meio(a: Ponto, b: Ponto, t: { t0: number; t1: number }): Ponto {
  const k = (t.t0 + t.t1) / 2;
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}

/** O cartão sai da borda do cartão de origem e para perto da borda do destino. */
function viagem_(a: Ponto, b: Ponto, t: { t0: number; t1: number }): { x0: number; y0: number; x1: number; y1: number } {
  const k1 = t.t0 + (t.t1 - t.t0) * CHEGADA;
  return { x0: a.x + (b.x - a.x) * t.t0, y0: a.y + (b.y - a.y) * t.t0, x1: a.x + (b.x - a.x) * k1, y1: a.y + (b.y - a.y) * k1 };
}

function chave(a: string, b: string): string {
  return [a, b].sort().join('|');
}

function txt(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}

function lista<T>(v: unknown): readonly T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

function selo(e: string): string {
  switch (e) {
    case 'ok': return 'check';
    case 'erro': return 'x';
    case 'risco': return 'eye';
    case 'bloqueado': return 'x';
    case 'alerta': return 'alert-triangle';
    default: return '';
  }
}
