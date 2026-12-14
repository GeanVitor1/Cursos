import { ChangeDetectionStrategy, Component, computed, effect, input, signal } from '@angular/core';
import { Icone } from '../../../shared/icone';
import { Passos } from '../comum/passos';
import { chaveDe, estadoNoPasso, type EstadoNo, type PassoBase } from './fluxo-estado';

/**
 * Cena "fluxo": nós posicionados (pessoa, notebook, servidor, atacante, site...) e passos animados em que
 * mensagens rotuladas viajam entre eles, mudando o estado dos nós (comprometido, protegido, bloqueado).
 * Genérica: cadeias de ataque, caminho do phishing, 2FA, redes, integrações entre sistemas.
 *
 * Formato dos dados (visual: no cabeçalho da tela):
 *
 * ```yaml
 * visual:
 *   componente: fluxo
 *   titulo: Do vazamento ao seu e-mail          # opcional
 *   proporcao: 2                                 # largura/altura do palco no computador (padrão 2)
 *   proporcaoCelular: 1.1                        # no celular (padrão 1.1)
 *   nos:                                         # obrigatório
 *     - { id: loja, tipo: site, rotulo: CompraFácil, detalhe: loja online, x: 12, y: 30 }
 *     - { id: golpista, tipo: atacante, rotulo: Golpista, x: 50, y: 75 }
 *     - { id: outlook, tipo: email, rotulo: Outlook da Daten, x: 88, y: 30, estado: protegido }
 *   ligacoes:                                    # opcional: linhas fixas entre nós
 *     - { de: loja, para: golpista, rotulo: lista vendida, tracejada: true }
 *   rotulo: Mesma senha                          # nome do cenário principal (quando há alternativas)
 *   passos:                                      # obrigatório
 *     - texto: A loja é invadida e a lista de e-mails e senhas vaza.
 *       estados: { loja: comprometido }
 *       destaque: loja
 *       mensagens:
 *         - { de: loja, para: golpista, rotulo: "e-mail + senha", icone: senha, tom: risco }
 *     - texto: O programa testa o mesmo par no Outlook.
 *       mensagens: [{ de: golpista, para: outlook, rotulo: teste, icone: senha, tom: risco }]
 *       estados: { outlook: comprometido }
 *       detalhes: { outlook: invadido }
 *       cortes: ["golpista>outlook"]            # ligação cortada (X vermelho) daqui em diante
 *   alternativas:                                # opcional: outros cenários com os mesmos nós
 *     - rotulo: Senha única
 *       passos: [...]
 * ```
 *
 * - `x` e `y` vão de 0 a 100 (porcentagem do palco). A cena já reserva folga nas bordas para o ícone e os rótulos.
 * - Tipos de nó: pessoa, suporte, atacante, notebook, celular, servidor, nuvem, roteador, antena, site, email,
 *   banco-dados, banco, empresa, documento, cofre, switch, hub, modem, ponto-acesso, impressora, desktop.
 * - Estados: normal, ativo, comprometido, protegido, bloqueado, alerta, desligado (acumulam de um passo para o outro).
 * - Ícones de mensagem: senha, email, codigo, dinheiro, arquivo, dados, link, alerta, ok, bloqueio, ligacao,
 *   comando, busca. Tons: normal, risco, ok, aviso.
 * - Cada passo tem uma frase (`texto`), lida em voz alta pelo leitor de tela. Um destaque por vez.
 */
export interface DadosFluxo {
  readonly componente?: string;
  readonly titulo?: string;
  readonly proporcao?: number;
  readonly proporcaoCelular?: number;
  readonly nos: readonly NoFluxo[];
  readonly ligacoes?: readonly LigacaoFluxo[];
  readonly rotulo?: string;
  readonly passos: readonly PassoFluxo[];
  readonly alternativas?: readonly { readonly rotulo: string; readonly passos: readonly PassoFluxo[] }[];
}

export type TipoNo = 'pessoa' | 'suporte' | 'atacante' | 'notebook' | 'celular' | 'servidor' | 'nuvem' | 'roteador' | 'antena'
  | 'site' | 'email' | 'banco-dados' | 'banco' | 'empresa' | 'documento' | 'cofre' | 'switch' | 'hub' | 'modem' | 'ponto-acesso' | 'impressora' | 'desktop';

export interface NoFluxo {
  readonly id: string;
  readonly tipo?: TipoNo | string;
  readonly rotulo?: string;
  readonly detalhe?: string;
  readonly x?: number;
  readonly y?: number;
  readonly estado?: EstadoNo | string;
}

export interface LigacaoFluxo {
  readonly de: string;
  readonly para: string;
  readonly rotulo?: string;
  readonly tracejada?: boolean;
}

export interface MensagemFluxo {
  readonly de: string;
  readonly para: string;
  readonly rotulo?: string;
  readonly icone?: string;
  readonly tom?: 'normal' | 'risco' | 'ok' | 'aviso' | string;
}

export interface PassoFluxo extends PassoBase {
  readonly texto?: string;
  readonly mensagens?: readonly MensagemFluxo[];
  readonly destaque?: string | readonly string[];
}

const TIPOS: readonly string[] = ['pessoa', 'suporte', 'atacante', 'notebook', 'celular', 'servidor', 'nuvem', 'roteador', 'antena', 'site', 'email', 'banco-dados', 'banco', 'empresa', 'documento', 'cofre', 'switch', 'hub', 'modem', 'ponto-acesso', 'impressora', 'desktop'];

const ROTULO_ESTADO: Readonly<Record<EstadoNo, string>> = {
  normal: '', ativo: 'em ação', comprometido: 'comprometido', protegido: 'protegido', bloqueado: 'bloqueado', alerta: 'em alerta', desligado: 'fora do ar',
};

const ICONE_MSG: Readonly<Record<string, string>> = {
  senha: 'key', email: 'mail', arquivo: 'paperclip', dados: 'database', link: 'link', alerta: 'alert-triangle', ok: 'check',
  bloqueio: 'shield-check', ligacao: 'phone', comando: 'zap', busca: 'search', codigo: 'smartphone',
};

/** Quanto do caminho a mensagem percorre (para parar ao lado do destino, sem cobri-lo). */
const CHEGADA = 0.72;

@Component({
  selector: 'td-vz-fluxo',
  imports: [Icone, Passos],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz fx" [attr.aria-label]="titulo() || 'Animação de fluxo'">
      @if (titulo() || cenarios().length > 1) {
        <div class="vz-cab">
          @if (titulo()) { <span class="vz-cab-titulo">{{ titulo() }}</span> }
          @if (cenarios().length > 1) {
            <div class="vz-seg fx-cenarios" role="group" aria-label="Cenário">
              @for (c of cenarios(); track $index) {
                <button type="button" [attr.aria-pressed]="$index === cenario()" (click)="trocarCenario($index)">{{ c.rotulo }}</button>
              }
            </div>
          }
        </div>
      }
      <div class="vz-palco fx-palco">
        <div class="fx-area" role="img" [attr.aria-label]="descricao()"
          [style.--fx-ar]="proporcao()" [style.--fx-ar-m]="proporcaoCelular()">
          <!-- Camada interna: x e y (0 a 100) valem dentro dela, com folga para o ícone e os rótulos nas bordas. -->
          <div class="fx-camada">
          <svg class="fx-linhas" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            @for (l of linhas(); track l.chave) {
              <line [attr.x1]="l.x1" [attr.y1]="l.y1" [attr.x2]="l.x2" [attr.y2]="l.y2" vector-effect="non-scaling-stroke"
                class="fx-linha" [class.tracejada]="l.tracejada" [class.cortada]="l.cortada" [class.ativa]="l.ativa" [attr.data-tom]="l.tom" />
            }
          </svg>
          @for (l of linhas(); track l.chave) {
            @if (l.rotulo && !l.ativa) {
              <span class="fx-rotulo-lig" [style.left.%]="l.mx" [style.top.%]="l.my">{{ l.rotulo }}</span>
            }
            @if (l.cortada) {
              <span class="fx-corte" [style.left.%]="l.mx" [style.top.%]="l.my" title="Ligação cortada"><td-icone nome="x" [tamanho]="14" /></span>
            }
          }
          @for (n of nosVista(); track n.id) {
            <div class="fx-no" [attr.data-estado]="n.estado" [class.apagado]="n.apagado" [class.destaque]="n.destaque"
              [style.left.%]="n.x" [style.top.%]="n.y">
              <div class="fx-icone">
                <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
                  @switch (n.tipo) {
                    @case ('pessoa') {
                      <circle cx="24" cy="16" r="7.5" class="fx-p" /><path d="M9 41c0-9 6.7-14 15-14s15 5 15 14z" class="fx-p" />
                    }
                    @case ('suporte') {
                      <circle cx="24" cy="17" r="7.5" class="fx-p" /><path d="M9 41c0-9 6.7-14 15-14s15 5 15 14z" class="fx-p" />
                      <path d="M15 18a9 9 0 0 1 18 0" class="fx-l" /><rect x="13" y="16" width="4" height="7" rx="1.5" class="fx-f" /><rect x="31" y="16" width="4" height="7" rx="1.5" class="fx-f" />
                      <path d="M33 23c0 4-3 6-7 6" class="fx-l" />
                    }
                    @case ('atacante') {
                      <path d="M10 42c0-12 3-31 14-31s14 19 14 31z" class="fx-capuz" />
                      <ellipse cx="24" cy="24" rx="7.5" ry="8.5" class="fx-rosto" />
                      <path d="M19 22.5h3.5M25.5 22.5H29" class="fx-olhos" />
                    }
                    @case ('notebook') {
                      <rect x="9" y="10" width="30" height="21" rx="2" class="fx-p" /><rect x="12" y="13" width="24" height="15" rx="1" class="fx-tela" />
                      <path d="M4 34h40l-3 5H7z" class="fx-p" /><path d="M15 18h12M15 22h18" class="fx-l fino" />
                    }
                    @case ('celular') {
                      <rect x="15" y="5" width="18" height="38" rx="4" class="fx-p" /><rect x="17.5" y="9" width="13" height="28" rx="1.5" class="fx-tela" />
                      <path d="M22 40h4" class="fx-l" />
                    }
                    @case ('servidor') {
                      @for (y of [7, 18, 29]; track y) {
                        <rect x="9" [attr.y]="y" width="30" height="9" rx="2" class="fx-p" /><circle cx="14" [attr.cy]="y + 4.5" r="1.4" class="fx-led" />
                        <path [attr.d]="'M20 ' + (y + 4.5) + 'h14'" class="fx-l fino" />
                      }
                      <path d="M24 38v4M16 42h16" class="fx-l" />
                    }
                    @case ('nuvem') {
                      <path d="M14 35h22a8 8 0 0 0 0-16 11 11 0 0 0-21-2 8.5 8.5 0 0 0-1 18z" class="fx-p" />
                    }
                    @case ('roteador') {
                      <rect x="7" y="25" width="34" height="12" rx="3" class="fx-p" /><path d="M14 25 10 12M34 25l4-13" class="fx-l" />
                      <circle cx="14" cy="31" r="1.4" class="fx-led" /><circle cx="19" cy="31" r="1.4" class="fx-led" /><circle cx="24" cy="31" r="1.4" class="fx-led" />
                    }
                    @case ('antena') {
                      <path d="M24 16 15 43M24 16l9 27M18.5 33h11M17 38h14" class="fx-l" /><circle cx="24" cy="14" r="3" class="fx-f" />
                      <path d="M16 8a12 12 0 0 0 0 12M32 8a12 12 0 0 1 0 12" class="fx-l" />
                    }
                    @case ('site') {
                      <rect x="5" y="8" width="38" height="32" rx="3" class="fx-p" /><path d="M5 15h38" class="fx-l" />
                      <circle cx="9" cy="11.5" r="1" class="fx-f" /><circle cx="12.5" cy="11.5" r="1" class="fx-f" />
                      <rect x="13" y="20" width="22" height="5" rx="1" class="fx-campo" /><rect x="13" y="27" width="22" height="5" rx="1" class="fx-campo" />
                      <rect x="17" y="34" width="14" height="3.5" rx="1.2" class="fx-f" />
                    }
                    @case ('email') {
                      <rect x="6" y="12" width="36" height="25" rx="2.5" class="fx-p" /><path d="m7 14 17 12.5L41 14" class="fx-l" />
                    }
                    @case ('switch') {
                      <rect x="4" y="17" width="40" height="15" rx="2.5" class="fx-p" />
                      @for (x of [9, 15, 21, 27, 33]; track x) { <rect [attr.x]="x" y="22" width="4.5" height="5" rx=".6" class="fx-l fino" /><circle [attr.cx]="x + 2.25" cy="20" r=".9" class="fx-led" /> }
                      <rect x="38" y="22" width="3" height="5" rx=".6" class="fx-f" />
                    }
                    @case ('hub') {
                      <rect x="8" y="16" width="32" height="13" rx="2.5" class="fx-p" />
                      @for (x of [12, 18, 24, 30]; track x) { <rect [attr.x]="x" y="21" width="4.5" height="5" rx=".6" class="fx-l fino" /><circle [attr.cx]="x + 2.25" cy="19" r=".9" class="fx-led" /> }
                      <path d="M24 29v5M14 34h20M14 34v5M24 34v5M34 34v5" class="fx-l fino" />
                    }
                    @case ('modem') {
                      <path d="M10 14h28l3 20H7z" class="fx-p" /><path d="M7 34h34v4H7z" class="fx-p" />
                      <circle cx="15" cy="29" r="1.4" class="fx-led" /><circle cx="20" cy="29" r="1.4" class="fx-led" /><circle cx="25" cy="29" r="1.4" class="fx-led" />
                      <path d="M24 14V7M20 9a6 6 0 0 1 8 0" class="fx-l" />
                    }
                    @case ('ponto-acesso') {
                      <ellipse cx="24" cy="32" rx="16" ry="6" class="fx-p" /><circle cx="24" cy="32" r="1.6" class="fx-led" />
                      <path d="M17 20a10 10 0 0 1 14 0M13 15.5a16 16 0 0 1 22 0M21 24.5a4.5 4.5 0 0 1 6 0" class="fx-l" />
                    }
                    @case ('impressora') {
                      <rect x="14" y="7" width="20" height="10" rx="1" class="fx-p" /><rect x="6" y="17" width="36" height="16" rx="3" class="fx-p" />
                      <rect x="14" y="28" width="20" height="13" rx="1" class="fx-p" /><path d="M18 33h12M18 37h8" class="fx-l fino" /><circle cx="36" cy="22" r="1.5" class="fx-led" />
                    }
                    @case ('desktop') {
                      <rect x="6" y="8" width="36" height="24" rx="2.5" class="fx-p" /><rect x="9" y="11" width="30" height="18" rx="1" class="fx-tela" />
                      <path d="M20 32l-2 7h12l-2-7M15 40h18" class="fx-l" />
                    }
                    @case ('banco-dados') {
                      <path d="M10 11v26c0 3 6.3 5 14 5s14-2 14-5V11" class="fx-p" /><ellipse cx="24" cy="11" rx="14" ry="5" class="fx-p" />
                      <path d="M10 20c0 3 6.3 5 14 5s14-2 14-5M10 29c0 3 6.3 5 14 5s14-2 14-5" class="fx-l" />
                    }
                    @case ('banco') {
                      <path d="M6 18 24 7l18 11z" class="fx-p" /><path d="M9 38h30M7 42h34" class="fx-l" />
                      @for (x of [12, 20, 28, 36]; track x) { <rect [attr.x]="x - 1.8" y="20" width="3.6" height="16" class="fx-p" /> }
                    }
                    @case ('empresa') {
                      <rect x="10" y="9" width="20" height="33" rx="1.5" class="fx-p" /><rect x="30" y="20" width="10" height="22" rx="1.5" class="fx-p" />
                      @for (y of [14, 21, 28]; track y) { <rect x="14" [attr.y]="y" width="4" height="4" class="fx-tela" /><rect x="22" [attr.y]="y" width="4" height="4" class="fx-tela" /> }
                      <rect x="17" y="35" width="6" height="7" class="fx-f" />
                    }
                    @case ('documento') {
                      <path d="M12 5h17l8 8v30H12z" class="fx-p" /><path d="M29 5v8h8" class="fx-l" />
                      <path d="M16 20h17M16 25h17M16 30h17M16 35h11M22.5 17v21" class="fx-l fino" />
                    }
                    @case ('cofre') {
                      <rect x="7" y="8" width="34" height="31" rx="3" class="fx-p" /><circle cx="24" cy="23.5" r="7.5" class="fx-l" />
                      <path d="M24 16v3M24 28v3M16.5 23.5h3M28.5 23.5h3" class="fx-l" /><path d="M11 39v3M37 39v3" class="fx-l" />
                    }
                  }
                </svg>
                @if (n.selo) {
                  <span class="fx-selo" aria-hidden="true"><td-icone [nome]="n.selo" [tamanho]="12" /></span>
                }
              </div>
              <div class="fx-rotulo">{{ n.rotulo }}</div>
              @if (n.detalhe) { <div class="fx-detalhe">{{ n.detalhe }}</div> }
            </div>
          }
          @for (m of mensagensVista(); track m.chave) {
            <div class="fx-msg" [attr.data-tom]="m.tom" aria-hidden="true"
              [style.--x0]="m.x0 + '%'" [style.--y0]="m.y0 + '%'" [style.--x1]="m.x1 + '%'" [style.--y1]="m.y1 + '%'"
              [style.--dy]="m.dy + 'px'" [style.animation-delay]="m.atraso + 'ms'">
              @if (m.icone === 'dinheiro') { <b class="fx-msg-txt">R$</b> }
              @else if (m.iconeLucide) { <td-icone [nome]="m.iconeLucide" [tamanho]="13" /> }
              @if (m.rotulo) { <span>{{ m.rotulo }}</span> }
            </div>
          }
          </div>
        </div>
      </div>
      <td-vz-passos [total]="passosAtuais().length" [(atual)]="passo" [legenda]="narracao()" [intervalo]="intervalo()" />
    </figure>
  `,
  styles: `
    .fx-palco { padding: 12px; }
    .fx-area {
      position: relative; width: 100%; aspect-ratio: var(--fx-ar, 2); min-height: 260px;
      border-radius: 12px; background:
        linear-gradient(180deg, color-mix(in srgb, var(--accent) 4%, var(--surface)), var(--surface));
      border: 1px solid var(--line); overflow: hidden;
    }
    .fx-camada { position: absolute; inset: 34px 48px 58px 48px; }
    .fx-linhas { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
    .fx-linha { stroke: var(--line-strong); stroke-width: 2; fill: none; transition: stroke var(--dur) var(--ease), opacity var(--dur); }
    .fx-linha.tracejada { stroke-dasharray: 5 5; }
    .fx-linha.ativa { stroke: var(--accent); stroke-width: 2.5; stroke-dasharray: 7 6; animation: fx-corre 1s linear infinite; }
    .fx-linha.ativa[data-tom="risco"] { stroke: var(--risk); }
    .fx-linha.ativa[data-tom="ok"] { stroke: var(--ok); }
    .fx-linha.ativa[data-tom="aviso"] { stroke: var(--warn); }
    .fx-linha.cortada { stroke: var(--risk); opacity: .35; stroke-dasharray: 2 6; animation: none; }
    .fx-corte {
      position: absolute; transform: translate(-50%, -50%); width: 22px; height: 22px; border-radius: 50%;
      display: grid; place-items: center; background: var(--risk); color: #fff; box-shadow: 0 0 0 3px var(--surface);
      animation: fx-pop var(--dur-slow) var(--ease-spring);
    }
    .fx-rotulo-lig {
      position: absolute; transform: translate(-50%, -50%); font-size: 11.5px; color: var(--ink-3); background: var(--surface);
      padding: 1px 6px; border-radius: 6px; white-space: nowrap; pointer-events: none;
    }
    .fx-no {
      position: absolute; transform: translate(-50%, -28px); display: flex; flex-direction: column; align-items: center;
      width: max-content; max-width: 30%; text-align: center; transition: opacity var(--dur-slow) var(--ease);
      --fx-cor: var(--ink-2); --fx-fundo: var(--surface);
    }
    .fx-no.apagado { opacity: .5; }
    .fx-icone {
      position: relative; width: 56px; height: 56px; border-radius: 16px; display: grid; place-items: center;
      background: var(--fx-fundo); border: 1.5px solid var(--line-strong); color: var(--fx-cor);
      transition: border-color var(--dur) var(--ease), background var(--dur), box-shadow var(--dur);
    }
    .fx-icone svg { width: 42px; height: 42px; overflow: visible; }
    .fx-p { fill: var(--surface); stroke: currentColor; stroke-width: 1.7; stroke-linejoin: round; }
    .fx-l { fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; }
    .fx-l.fino { stroke-width: 1.2; opacity: .6; }
    .fx-f { fill: currentColor; }
    .fx-tela { fill: var(--accent-soft); stroke: none; }
    .fx-campo { fill: var(--surface-2); stroke: currentColor; stroke-width: .9; opacity: .8; }
    .fx-led { fill: var(--ok); }
    .fx-capuz { fill: var(--surface-3); stroke: var(--risk); stroke-width: 1.7; stroke-linejoin: round; }
    .fx-rosto { fill: var(--ink); }
    .fx-olhos { stroke: var(--risk); stroke-width: 2; stroke-linecap: round; }
    .fx-rotulo { margin-top: 6px; font-size: 13px; font-weight: 600; color: var(--ink); line-height: 1.25; }
    .fx-detalhe { margin-top: 2px; font-size: 11.5px; color: var(--ink-3); line-height: 1.25; }
    .fx-selo {
      position: absolute; right: -7px; top: -7px; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center;
      background: var(--fx-cor); color: var(--surface); box-shadow: 0 0 0 2.5px var(--surface); animation: fx-pop var(--dur-slow) var(--ease-spring);
    }
    .fx-no[data-estado="ativo"] { --fx-cor: var(--accent); }
    .fx-no[data-estado="ativo"] .fx-icone { border-color: var(--accent); box-shadow: 0 0 0 4px var(--accent-soft); }
    .fx-no[data-estado="comprometido"] { --fx-cor: var(--risk); --fx-fundo: var(--risk-soft); }
    .fx-no[data-estado="comprometido"] .fx-icone { border-color: var(--risk); box-shadow: 0 0 0 4px var(--risk-soft); }
    .fx-no[data-estado="comprometido"] .fx-detalhe { color: var(--risk-ink); font-weight: 600; }
    .fx-no[data-estado="protegido"] { --fx-cor: var(--ok); --fx-fundo: var(--ok-soft); }
    .fx-no[data-estado="protegido"] .fx-icone { border-color: var(--ok); }
    .fx-no[data-estado="protegido"] .fx-detalhe { color: var(--ok-ink); font-weight: 600; }
    .fx-no[data-estado="alerta"] { --fx-cor: var(--warn); --fx-fundo: var(--warn-soft); }
    .fx-no[data-estado="alerta"] .fx-icone { border-color: var(--warn); }
    .fx-no[data-estado="bloqueado"] { --fx-cor: var(--ink-3); }
    .fx-no[data-estado="bloqueado"] .fx-icone { border-style: dashed; background: var(--surface-2); }
    .fx-no[data-estado="bloqueado"] .fx-detalhe { font-weight: 600; }
    .fx-no[data-estado="desligado"] { opacity: .45; }
    .fx-no.destaque .fx-icone { animation: vz-quente 2.2s ease-in-out infinite; }
    .fx-no.destaque .fx-rotulo { color: var(--accent-ink); }
    .fx-msg {
      position: absolute; left: var(--x1); top: var(--y1); transform: translate(-50%, calc(-50% + var(--dy, 0px)));
      display: inline-flex; align-items: center; gap: 5px; padding: 4px 9px 4px 7px; border-radius: 999px; white-space: nowrap;
      font-size: 12px; font-weight: 600; background: var(--surface); color: var(--ink); border: 1.5px solid var(--accent);
      box-shadow: var(--shadow-2); z-index: 2; animation: fx-viaja 2s var(--ease) both; max-width: 46%; overflow: hidden; text-overflow: ellipsis;
    }
    .fx-msg span { overflow: hidden; text-overflow: ellipsis; }
    .fx-msg-txt { font-size: 11px; }
    .fx-msg[data-tom="risco"] { border-color: var(--risk); color: var(--risk-ink); background: var(--risk-soft); }
    .fx-msg[data-tom="risco"] { background: color-mix(in srgb, var(--surface) 82%, var(--risk)); }
    .fx-msg[data-tom="ok"] { border-color: var(--ok); color: var(--ok-ink); background: color-mix(in srgb, var(--surface) 84%, var(--ok)); }
    .fx-msg[data-tom="aviso"] { border-color: var(--warn); color: var(--warn-ink); background: color-mix(in srgb, var(--surface) 84%, var(--warn)); }
    @keyframes fx-viaja {
      0% { left: var(--x0); top: var(--y0); opacity: 0; }
      15% { opacity: 1; }
      100% { left: var(--x1); top: var(--y1); opacity: 1; }
    }
    @keyframes fx-corre { to { stroke-dashoffset: -13; } }
    @keyframes fx-pop { from { transform: scale(.3); opacity: 0; } to { transform: scale(1); opacity: 1; } }
    .fx-corte { animation-name: fx-pop-c; }
    @keyframes fx-pop-c { from { transform: translate(-50%, -50%) scale(.3); opacity: 0; } to { transform: translate(-50%, -50%) scale(1); opacity: 1; } }
    @media (max-width: 560px) {
      .fx-palco { padding: 8px; }
      .fx-area { aspect-ratio: var(--fx-ar-m, 1.1); }
      .fx-camada { inset: 26px 34px 78px 34px; }
      .fx-icone { width: 44px; height: 44px; border-radius: 13px; }
      .fx-icone svg { width: 33px; height: 33px; }
      .fx-no { transform: translate(-50%, -22px); max-width: 34%; }
      .fx-rotulo { font-size: 12px; }
      .fx-detalhe { font-size: 11px; }
      .fx-msg { font-size: 11px; padding: 3px 7px 3px 6px; max-width: 58%; }
      .fx-rotulo-lig { font-size: 10.5px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .fx-msg { animation: none; }
      .fx-linha.ativa { animation: none; }
    }
  `,
})
export default class Fluxo {
  readonly dados = input.required<DadosFluxo>();

  protected readonly passo = signal(0);
  protected readonly cenario = signal(0);

  protected readonly titulo = computed(() => texto(this.dados()?.titulo));
  protected readonly proporcao = computed(() => numero(this.dados()?.proporcao, 2, 0.6, 4));
  protected readonly proporcaoCelular = computed(() => numero(this.dados()?.proporcaoCelular, 1.1, 0.5, 3));

  private readonly nos = computed(() => lista<NoFluxo>(this.dados()?.nos).filter((n) => n && typeof n.id === 'string'));
  private readonly porId = computed(() => new Map(this.nos().map((n) => [n.id, n])));

  protected readonly cenarios = computed(() => {
    const d = this.dados();
    const principal = { rotulo: texto(d?.rotulo) || 'Cenário 1', passos: lista<PassoFluxo>(d?.passos) };
    const alt = lista<{ rotulo: string; passos: readonly PassoFluxo[] }>(d?.alternativas)
      .filter((a) => a && Array.isArray(a.passos))
      .map((a, i) => ({ rotulo: texto(a.rotulo) || `Cenário ${i + 2}`, passos: a.passos }));
    return [principal, ...alt];
  });

  protected readonly passosAtuais = computed<readonly PassoFluxo[]>(() => {
    const p = this.cenarios()[this.cenario()]?.passos ?? [];
    return p.length > 0 ? p : [{ texto: '' }];
  });

  private readonly atual = computed<PassoFluxo>(() => this.passosAtuais()[Math.min(this.passo(), this.passosAtuais().length - 1)] ?? {});
  protected readonly narracao = computed(() => texto(this.atual().texto));
  protected readonly intervalo = computed(() => 4500 + 1800 * Math.max(0, lista(this.atual().mensagens).length - 1));

  private readonly estado = computed(() => estadoNoPasso(this.nos(), this.passosAtuais(), this.passo()));

  private readonly destaques = computed(() => {
    const d = this.atual().destaque;
    return new Set(typeof d === 'string' ? [d] : Array.isArray(d) ? d : []);
  });

  protected readonly nosVista = computed(() => {
    const e = this.estado();
    const dest = this.destaques();
    return this.nos().map((n) => {
      const estado = e.estados[n.id] ?? 'normal';
      return {
        id: n.id,
        tipo: TIPOS.includes(String(n.tipo)) ? String(n.tipo) : 'pessoa',
        rotulo: texto(n.rotulo) || n.id,
        detalhe: e.detalhes[n.id] ?? '',
        x: pos(n.x, 50),
        y: pos(n.y, 50),
        estado,
        selo: selo(estado),
        destaque: dest.has(n.id),
        apagado: dest.size > 0 && !dest.has(n.id),
      };
    });
  });

  private readonly mensagens = computed(() => lista<MensagemFluxo>(this.atual().mensagens).filter((m) => m && this.porId().has(m.de) && this.porId().has(m.para)));

  protected readonly linhas = computed(() => {
    const ids = this.porId();
    const cortes = this.estado().cortes;
    const mapa = new Map<string, { chave: string; de: string; para: string; rotulo: string; tracejada: boolean }>();
    for (const l of lista<LigacaoFluxo>(this.dados()?.ligacoes)) {
      if (!l || !ids.has(l.de) || !ids.has(l.para)) continue;
      mapa.set(chaveDe(l.de, l.para), { chave: chaveDe(l.de, l.para), de: l.de, para: l.para, rotulo: texto(l.rotulo), tracejada: !!l.tracejada });
    }
    // Mensagens do passo e cortes também desenham a linha, mesmo sem ligação declarada.
    for (const m of this.mensagens()) {
      const k = chaveDe(m.de, m.para);
      if (!mapa.has(k)) mapa.set(k, { chave: k, de: m.de, para: m.para, rotulo: '', tracejada: false });
    }
    for (const k of cortes) {
      if (mapa.has(k)) continue;
      const [a, b] = k.split('|');
      if (ids.has(a) && ids.has(b)) mapa.set(k, { chave: k, de: a, para: b, rotulo: '', tracejada: false });
    }
    const ativas = new Map<string, string>();
    for (const m of this.mensagens()) ativas.set(chaveDe(m.de, m.para), String(m.tom ?? 'normal'));
    return [...mapa.values()].map((l) => {
      const a = ids.get(l.de)!;
      const b = ids.get(l.para)!;
      const x1 = pos(a.x, 50), y1 = pos(a.y, 50), x2 = pos(b.x, 50), y2 = pos(b.y, 50);
      return {
        ...l, x1, y1, x2, y2, mx: (x1 + x2) / 2, my: (y1 + y2) / 2,
        cortada: cortes.has(l.chave), ativa: ativas.has(l.chave) && !cortes.has(l.chave), tom: ativas.get(l.chave) ?? 'normal',
      };
    });
  });

  protected readonly mensagensVista = computed(() => {
    const ids = this.porId();
    const porLigacao = new Map<string, number>();
    const passo = this.passo();
    const cen = this.cenario();
    return this.mensagens().map((m, i) => {
      const a = ids.get(m.de)!;
      const b = ids.get(m.para)!;
      const x0 = pos(a.x, 50), y0 = pos(a.y, 50), xb = pos(b.x, 50), yb = pos(b.y, 50);
      const k = chaveDe(m.de, m.para);
      const n = porLigacao.get(k) ?? 0;
      porLigacao.set(k, n + 1);
      const icone = String(m.icone ?? '');
      return {
        chave: `${cen}-${passo}-${i}`,
        x0, y0, x1: x0 + (xb - x0) * CHEGADA, y1: y0 + (yb - y0) * CHEGADA, dy: n * 28,
        atraso: i * 1800, rotulo: texto(m.rotulo), tom: String(m.tom ?? 'normal'),
        icone, iconeLucide: ICONE_MSG[icone] ?? (icone ? '' : ''),
      };
    });
  });

  protected readonly descricao = computed(() => {
    const total = this.passosAtuais().length;
    const nos = this.nosVista().map((n) => `${n.rotulo}${n.detalhe ? ` (${n.detalhe})` : ''}${ROTULO_ESTADO[n.estado as EstadoNo] ? `: ${ROTULO_ESTADO[n.estado as EstadoNo]}` : ''}`).join('; ');
    const msgs = this.mensagens().map((m) => `${this.porId().get(m.de)?.rotulo ?? m.de} envia ${m.rotulo ?? 'mensagem'} para ${this.porId().get(m.para)?.rotulo ?? m.para}`).join('; ');
    return `${this.titulo() ? this.titulo() + '. ' : ''}Passo ${this.passo() + 1} de ${total}. ${nos}.${msgs ? ' ' + msgs + '.' : ''}`;
  });

  constructor() {
    // Dados novos (galeria, outra tela): volta ao começo.
    effect(() => {
      this.dados();
      this.cenario.set(0);
      this.passo.set(0);
    });
  }

  protected trocarCenario(i: number): void {
    this.cenario.set(i);
    this.passo.set(0);
  }
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}

function numero(v: unknown, padrao: number, min: number, max: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : padrao;
}

function pos(v: unknown, padrao: number): number {
  return numero(v, padrao, 0, 100);
}

function lista<T>(v: unknown): readonly T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

function selo(e: string): string {
  switch (e) {
    case 'comprometido': return 'skull';
    case 'protegido': return 'shield-check';
    case 'bloqueado': return 'x';
    case 'alerta': return 'alert-triangle';
    case 'ativo': return 'zap';
    default: return '';
  }
}
