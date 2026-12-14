import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Icone } from '../../../shared/icone';
import { avancarTudo, escolhasAbertas, escolher, iniciar, podeVoltar, proximo, totalDesfechos, voltarEscolha, type EstadoConversa, type MensagemConversa } from './conversa';
import { lerEndereco } from './dominio';

/**
 * Cena "conversa-celular": um celular com WhatsApp, SMS, Teams ou uma ligação. A conversa avança sozinha (com o
 * "digitando...") até a pessoa decidir o que fazer; cada escolha leva a um caminho com consequência própria
 * (golpe do número novo, falso suporte, código por SMS, troca de conta bancária). Tocar num balão revela se ele
 * tem um sinal de golpe; segurar um link mostra para onde ele leva. Dá para voltar e testar outro caminho.
 *
 * Formato dos dados:
 *
 * ```yaml
 * visual:
 *   componente: conversa-celular
 *   app: whatsapp                       # whatsapp | sms | teams | ligacao (padrão whatsapp)
 *   contato:
 *     nome: Sofia Andrade               # nome mostrado (no WhatsApp desconhecido, aparece como ~Sofia Andrade)
 *     numero: "+55 11 98765-4321"       # número, código curto do SMS ou "Ramal 4410 · TI Daten" na ligação
 *     desconhecido: true                # número fora da agenda (WhatsApp) ou não verificado
 *     externo: true                     # Teams: conta de fora da empresa (selo Externo)
 *     sinal: Foto e nome são escolhidos por quem cria a conta.   # aparece ao tocar no cabeçalho
 *   pergunta: O que você faz?           # título das escolhas (padrão: O que você faz?)
 *   mensagens:                          # obrigatório. Em ordem; cada ramo termina num fim
 *     - { de: eles, texto: "Oi, troquei de número, salva aí", hora: "14:02" }
 *     - de: eles
 *       texto: Faz um Pix de R$ 4.800 para um fornecedor? Te devolvo amanhã.
 *       sinal: Pedido de dinheiro com pressa, de um número que você não conhece.
 *       escolhas:
 *         - { texto: Fazer o Pix, vai: pix }
 *         - { texto: Ligar para o número antigo da Sofia, vai: ligar, acao: true }
 *     - { id: pix, de: voce, texto: Feito! }
 *     - de: sistema
 *       texto: Pix de R$ 4.800 enviado
 *       fim: { tom: risco, titulo: O dinheiro foi para o golpista, texto: Pix não tem volta... }
 *     - { id: ligar, de: sistema, texto: Chamando Sofia (número antigo)... }
 *     - { de: eles, texto: "Oi! Não troquei de número, não.", fim: { tom: ok, titulo: Golpe desmontado, texto: ... } }
 * ```
 *
 * - `de`: eles (o outro lado), voce (fala sua já roteirizada) ou sistema (aviso do app, "chamada encerrada").
 * - `link: { texto: bit.ly/bco-seg, destino: "https://bco-seguranca.top/login" }` põe um link no balão.
 * - `escolhas[].diz` é o que você escreve (padrão: o texto do botão); `acao: true` é algo que você FAZ (Desligar,
 *   Bloquear, Abrir o app do banco): aparece como nota, não como balão.
 * - `vai` numa mensagem pula para outra (sem escolha). Ids precisam existir.
 */
export interface DadosConversaCelular {
  readonly componente?: string;
  readonly app?: 'whatsapp' | 'sms' | 'teams' | 'ligacao';
  readonly titulo?: string;
  readonly contato?: ContatoConversa;
  readonly pergunta?: string;
  readonly mensagens: readonly MensagemConversa[];
}

export interface ContatoConversa {
  readonly nome?: string;
  readonly numero?: string;
  readonly desconhecido?: boolean;
  readonly externo?: boolean;
  readonly sinal?: string;
}

const NOMES_APP: Readonly<Record<string, string>> = { whatsapp: 'WhatsApp', sms: 'Mensagens', teams: 'Teams', ligacao: 'Ligação' };

@Component({
  selector: 'td-vz-conversa-celular',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz cc" [attr.aria-label]="'Conversa simulada no ' + nomeApp()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="cc-cab-dir">
          @if (sinaisTotal() > 0) {
            <span class="vz-chip" [class.ok]="sinaisVistos().size >= sinaisTotal()"><td-icone nome="search" [tamanho]="13" /> Sinais {{ sinaisVistos().size }}/{{ sinaisTotal() }}</span>
          }
          @if (desfechos() > 1) {
            <span class="vz-chip" [class.acento]="estado().desfechosVistos.length > 0"><td-icone nome="compass" [tamanho]="13" /> Caminhos {{ estado().desfechosVistos.length }}/{{ desfechos() }}</span>
          }
        </span>
      </div>
      <div class="vz-palco cc-palco">
        <div class="cc-celular" [attr.data-app]="app()">
          <div class="cc-barra-sis" aria-hidden="true">
            <span>{{ horaSistema() }}</span>
            <span class="cc-sis-ic"><td-icone nome="wifi" [tamanho]="12" /><span class="cc-bat"><span></span></span></span>
          </div>

          @if (app() === 'ligacao') {
            <div class="cc-lig">
              <button type="button" class="cc-lig-quem" (click)="tocarContato()" [attr.aria-label]="'Quem liga: ' + nomeContato() + ', ' + numero()">
                <span class="cc-lig-av">{{ iniciais() }}</span>
                <span class="cc-lig-nome">{{ nomeContato() }}</span>
                <span class="cc-lig-num">{{ numero() }}</span>
                <span class="cc-lig-tempo">{{ encerrada() ? 'Chamada encerrada' : 'em chamada · ' + tempoChamada() }}</span>
              </button>
              <div class="cc-legendas" aria-live="polite">
                <div class="cc-rolagem">
                  @for (it of vista(); track $index) {
                    @if (it.tipo === 'resposta') {
                      <div class="cc-fala voce" [class.acao]="it.acao">@if (!it.acao) { <b>Você</b> } {{ it.texto }}</div>
                    } @else if (it.msg; as m) {
                      @if (m.de === 'sistema') {
                        <div class="cc-fala sistema">{{ m.texto }}</div>
                      } @else {
                        <button type="button" class="cc-fala" [class.voce]="m.de === 'voce'" [class.visto]="it.sinalVisto" (click)="tocarMsg(it.indice)">
                          <b>{{ m.de === 'voce' ? 'Você' : nomeContato() }}</b> {{ m.texto }}
                        </button>
                      }
                    }
                  }
                  @if (digitando()) { <div class="cc-fala digitando" aria-label="falando"><span></span><span></span><span></span></div> }
                </div>
              </div>
              <div class="cc-lig-botoes" aria-hidden="true">
                <span class="cc-lig-b"><td-icone nome="smartphone" [tamanho]="16" /></span>
                <span class="cc-lig-b"><td-icone nome="users" [tamanho]="16" /></span>
                <span class="cc-lig-b desliga" [class.off]="encerrada()"><td-icone nome="phone" [tamanho]="18" /></span>
              </div>
            </div>
          } @else {
            <div class="cc-topo">
              <td-icone nome="chevron-left" [tamanho]="18" />
              <button type="button" class="cc-topo-quem" (click)="tocarContato()" [attr.aria-label]="'Contato: ' + nomeContato() + (numero() ? ', ' + numero() : '')">
                <span class="cc-av">{{ iniciais() }}</span>
                <span class="cc-topo-txt">
                  <span class="cc-topo-nome">
                    <span class="cc-topo-titulo">{{ tituloTopo() }}</span>
                    @if (contato().externo) { <span class="cc-externo">Externo</span> }
                  </span>
                  <span class="cc-topo-sub">{{ subtituloTopo() }}</span>
                </span>
              </button>
              @if (app() !== 'sms') { <td-icone nome="phone" [tamanho]="17" /> }
            </div>
            <div class="cc-msgs" aria-live="polite">
              <div class="cc-rolagem">
                @if (app() === 'whatsapp' && contato().desconhecido) {
                  <div class="cc-aviso-app">Este número não está nos seus contatos.<span><b>Bloquear</b> · <b>Adicionar</b></span></div>
                }
                @if (app() === 'teams' && contato().externo) {
                  <div class="cc-aviso-app teams"><td-icone nome="alert-triangle" [tamanho]="13" /> Esta conta é de fora da sua organização.</div>
                }
                @for (it of vista(); track $index) {
                  @if (it.tipo === 'resposta') {
                    @if (it.acao) {
                      <div class="cc-acao"><td-icone nome="arrow-right" [tamanho]="13" /> {{ it.texto }}</div>
                    } @else {
                      <div class="cc-balao voce"><span>{{ it.texto }}</span><span class="cc-hora">agora</span></div>
                    }
                  } @else if (it.msg; as m) {
                    @if (m.de === 'sistema') {
                      <div class="cc-sistema">{{ m.texto }}</div>
                    } @else {
                      <div class="cc-balao-w" [class.voce]="m.de === 'voce'">
                        <button type="button" class="cc-balao" [class.voce]="m.de === 'voce'" [class.visto]="it.sinalVisto" (click)="tocarMsg(it.indice)"
                          [attr.aria-label]="(m.de === 'voce' ? 'Você: ' : nomeContato() + ': ') + m.texto + (m.link ? ' ' + m.link.texto : '')">
                          @if (app() === 'teams' && m.de === 'eles') { <span class="cc-teams-quem">{{ nomeContato() }} <span class="cc-externo">Externo</span></span> }
                          <span>{{ m.texto }}</span>
                          @if (m.link) {
                            <span class="cc-link" (pointerdown)="segurarLink($event, it.indice)" (pointerup)="soltar()" (pointerleave)="soltar()"
                              (mouseenter)="linkAberto.set(it.indice)" (contextmenu)="$event.preventDefault()">{{ m.link.texto }}</span>
                          }
                          <span class="cc-hora">{{ m.hora }}</span>
                          @if (it.sinalVisto) { <span class="cc-marca" aria-hidden="true"><td-icone nome="alert-triangle" [tamanho]="11" /></span> }
                        </button>
                        @if (linkAberto() === it.indice && m.link; as l) {
                          <div class="cc-previa" role="note">
                            <span class="cc-previa-t">Destino real</span>
                            <span class="cc-previa-url">{{ destinoLido(l.destino || l.texto).protocolo }}<span class="cc-deco">{{ destinoLido(l.destino || l.texto).decoracao }}</span><b>{{ destinoLido(l.destino || l.texto).dono }}</b><span class="cc-deco">{{ destinoLido(l.destino || l.texto).caminho }}</span></span>
                          </div>
                        }
                      </div>
                    }
                  }
                }
                @if (digitando()) { <div class="cc-balao digitando" aria-label="digitando"><span></span><span></span><span></span></div> }
              </div>
            </div>
            <div class="cc-entrada" aria-hidden="true">
              <span>{{ app() === 'sms' ? 'Mensagem de texto' : 'Mensagem' }}</span><td-icone nome="arrow-right" [tamanho]="15" />
            </div>
          }
        </div>

        <div class="cc-lado">
          @if (estado().fim; as f) {
            <div class="cc-fim" [attr.data-tom]="f.tom" aria-live="polite">
              <span class="cc-fim-ic"><td-icone [nome]="f.tom === 'ok' ? 'shield-check' : f.tom === 'risco' ? 'skull' : 'alert-triangle'" [tamanho]="20" /></span>
              <strong>{{ f.titulo }}</strong>
              <p>{{ f.texto }}</p>
              <div class="cc-fim-bts">
                @if (podeVoltar()) { <button type="button" class="btn btn-sm" (click)="voltar()"><td-icone nome="rotate-ccw" [tamanho]="14" /> Tentar outra escolha</button> }
                <button type="button" class="btn btn-sm btn-quiet" (click)="recomecar()">Recomeçar</button>
              </div>
            </div>
          } @else if (opcoes().length > 0) {
            <div class="cc-escolhas" role="group" [attr.aria-label]="pergunta()">
              <span class="cc-pergunta">{{ pergunta() }}</span>
              @for (o of opcoes(); track $index) {
                <button type="button" class="cc-opcao" (click)="decidir($index)">
                  <td-icone [nome]="o.acao ? 'arrow-right' : 'reply'" [tamanho]="15" /><span>{{ o.texto }}</span>
                </button>
              }
            </div>
          } @else {
            <div class="cc-espera">
              @if (estado().cursor !== null) { <span class="cc-pontinhos" aria-hidden="true"><span></span><span></span><span></span></span> A conversa está acontecendo... }
              @else { A conversa terminou. <button type="button" class="btn btn-sm btn-quiet" (click)="recomecar()">Recomeçar</button> }
            </div>
          }
          @if (explicacao(); as x) {
            <div class="vz-explica" [class.risco]="x.tom === 'risco'" aria-live="polite"><strong>{{ x.rotulo }}.</strong> {{ x.texto }}</div>
          } @else if (!estado().fim) {
            <p class="cc-dica"><td-icone nome="search" [tamanho]="13" /> Toque nas mensagens e no {{ app() === 'ligacao' ? 'número de quem liga' : 'contato' }} para procurar sinais.@if (temLink()) { Segure o link para ver o destino. }</p>
          }
        </div>
      </div>
    </figure>
  `,
  styles: `
    .cc-cab-dir { margin-left: auto; display: flex; gap: 6px; flex-wrap: wrap; }
    .cc-palco { display: grid; grid-template-columns: minmax(270px, 330px) 1fr; gap: 18px; align-items: start; }
    .cc-celular {
      --cc-topo: #F0F2F5; --cc-topo-ink: #111B21; --cc-fundo: #EFEAE2; --cc-eles: #FFFFFF; --cc-voce: #D9FDD3; --cc-ink: #111B21; --cc-sub: #667781; --cc-sis: #FFF5C4;
      position: relative; min-height: 540px; border-radius: 34px; border: 8px solid #15171B; background: var(--cc-fundo); overflow: hidden;
      display: flex; flex-direction: column; box-shadow: var(--shadow-pop); color: var(--cc-ink);
    }
    .cc-celular[data-app="sms"] { --cc-topo: #F7F7F9; --cc-fundo: #FFFFFF; --cc-eles: #E9E9EB; --cc-voce: var(--accent); --cc-sis: #F2F2F4; }
    .cc-celular[data-app="teams"] { --cc-topo: #5B5FC7; --cc-topo-ink: #FFFFFF; --cc-fundo: #F5F5F5; --cc-eles: #FFFFFF; --cc-voce: #E8EBFA; --cc-sis: #FFF4CE; }
    .cc-celular[data-app="ligacao"] { --cc-fundo: linear-gradient(170deg, #1E2A3A, #0D1117 70%); --cc-ink: #F3F5F8; --cc-sub: #9AA4B2; background: linear-gradient(170deg, #1E2A3A, #0D1117 70%); }
    :host-context([data-theme="dark"]) .cc-celular { --cc-topo: #202C33; --cc-topo-ink: #E9EDEF; --cc-fundo: #0B141A; --cc-eles: #202C33; --cc-voce: #005C4B; --cc-ink: #E9EDEF; --cc-sub: #8696A0; --cc-sis: #182229; border-color: #2A2F36; }
    :host-context([data-theme="dark"]) .cc-celular[data-app="sms"] { --cc-topo: #1C1C1E; --cc-fundo: #000000; --cc-eles: #26252A; --cc-voce: var(--accent); --cc-sis: #1C1C1E; }
    :host-context([data-theme="dark"]) .cc-celular[data-app="teams"] { --cc-topo: #3D3E78; --cc-fundo: #1F1F1F; --cc-eles: #292929; --cc-voce: #2F2F4A; --cc-sis: #3B3215; }
    .cc-barra-sis { display: flex; justify-content: space-between; padding: 6px 16px 2px; font-size: 11.5px; font-weight: 600; background: var(--cc-topo); color: var(--cc-topo-ink); }
    .cc-celular[data-app="ligacao"] .cc-barra-sis { background: transparent; color: #F3F5F8; }
    .cc-sis-ic { display: inline-flex; gap: 5px; align-items: center; }
    .cc-bat { width: 20px; height: 10px; border: 1.2px solid currentColor; border-radius: 3px; padding: 1px; display: inline-flex; }
    .cc-bat span { width: 70%; background: currentColor; border-radius: 1px; }
    .cc-topo { display: flex; align-items: center; gap: 8px; padding: 6px 10px 8px; background: var(--cc-topo); color: var(--cc-topo-ink); }
    .cc-topo-quem { display: flex; gap: 8px; align-items: center; border: 0; background: transparent; color: inherit; font: inherit; padding: 2px; border-radius: 8px; cursor: pointer; text-align: left; flex: 1; min-width: 0; }
    .cc-topo-quem:focus-visible { outline: 2px solid var(--accent); }
    .cc-av { width: 34px; height: 34px; border-radius: 50%; background: #8FA3B3; color: #fff; display: grid; place-items: center; font-size: 12px; font-weight: 700; flex: none; }
    .cc-topo-txt { display: flex; flex-direction: column; min-width: 0; }
    .cc-topo-nome { font-weight: 600; font-size: 14px; display: flex; gap: 6px; align-items: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cc-topo-titulo { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
    .cc-topo-nome .cc-externo { flex: none; }
    .cc-topo-sub { font-size: 11.5px; opacity: .75; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cc-externo { font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 4px; background: #FDE7C7; color: #8F5200; }
    .cc-msgs { flex: 1; overflow: auto; display: flex; flex-direction: column-reverse; padding: 8px 8px 4px; }
    .cc-rolagem { display: flex; flex-direction: column; gap: 5px; }
    .cc-aviso-app { align-self: center; text-align: center; font-size: 11.5px; background: var(--cc-sis); color: var(--cc-ink); border-radius: 8px; padding: 6px 10px; display: flex; flex-direction: column; gap: 2px; max-width: 90%; }
    .cc-aviso-app.teams { flex-direction: row; gap: 6px; align-items: center; }
    .cc-sistema { align-self: center; font-size: 11.5px; background: var(--cc-sis); color: var(--cc-ink); border-radius: 8px; padding: 4px 10px; text-align: center; max-width: 90%; animation: vz-surge var(--dur-slow) var(--ease); }
    .cc-balao-w { display: flex; flex-direction: column; align-items: flex-start; max-width: 84%; }
    .cc-balao-w.voce { align-self: flex-end; align-items: flex-end; }
    .cc-balao {
      position: relative; border: 0; font: inherit; font-size: 13.5px; line-height: 1.4; text-align: left; color: var(--cc-ink);
      background: var(--cc-eles); border-radius: 10px; padding: 6px 9px 16px; box-shadow: 0 1px .5px rgba(0,0,0,.13); cursor: pointer;
      display: flex; flex-direction: column; gap: 3px; min-width: 70px; animation: vz-surge var(--dur-slow) var(--ease);
    }
    .cc-balao.voce { background: var(--cc-voce); align-self: flex-end; }
    .cc-celular[data-app="sms"] .cc-balao { border-radius: 18px; padding: 8px 12px 16px; }
    .cc-celular[data-app="sms"] .cc-balao.voce { color: var(--on-accent); }
    .cc-balao:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    .cc-balao.visto { box-shadow: 0 0 0 2px var(--risk); }
    .cc-hora { position: absolute; right: 8px; bottom: 3px; font-size: 10px; color: var(--cc-sub); }
    .cc-balao.voce .cc-hora { color: inherit; opacity: .7; }
    .cc-marca { position: absolute; left: -8px; top: -8px; width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center; background: var(--risk); color: #fff; }
    .cc-teams-quem { font-size: 11.5px; font-weight: 700; color: var(--cc-sub); display: flex; gap: 6px; align-items: center; }
    .cc-link { color: #027EB5; text-decoration: underline; word-break: break-all; -webkit-touch-callout: none; user-select: none; }
    :host-context([data-theme="dark"]) .cc-link { color: #53BDEB; }
    .cc-previa { margin-top: 4px; background: var(--surface); color: var(--ink); border: 1px solid var(--line-strong); border-radius: 10px; padding: 6px 9px; font-size: 11.5px; box-shadow: var(--shadow-2); display: flex; flex-direction: column; gap: 2px; max-width: 100%; animation: vz-surge var(--dur-slow) var(--ease); }
    .cc-previa-t { font-weight: 700; color: var(--ink-3); font-size: 10.5px; text-transform: uppercase; letter-spacing: .04em; }
    .cc-previa-url { font-family: var(--f-mono); word-break: break-all; }
    .cc-previa-url b { background: var(--risk-soft); color: var(--risk-ink); border-radius: 3px; padding: 0 2px; }
    .cc-deco { color: var(--ink-3); }
    .cc-acao { align-self: flex-end; font-size: 11.5px; font-weight: 600; background: var(--surface); color: var(--ink-2); border: 1px dashed var(--line-strong); border-radius: 8px; padding: 4px 9px; display: inline-flex; gap: 5px; align-items: center; animation: vz-surge var(--dur-slow) var(--ease); }
    .digitando { flex-direction: row; gap: 4px; padding: 10px 12px; min-width: 0; width: 54px; cursor: default; }
    .digitando span, .cc-pontinhos span { width: 6px; height: 6px; border-radius: 50%; background: var(--cc-sub, var(--ink-3)); animation: cc-pula 1s infinite; }
    .digitando span:nth-child(2), .cc-pontinhos span:nth-child(2) { animation-delay: .15s; }
    .digitando span:nth-child(3), .cc-pontinhos span:nth-child(3) { animation-delay: .3s; }
    @keyframes cc-pula { 0%, 60%, 100% { transform: translateY(0); opacity: .5; } 30% { transform: translateY(-3px); opacity: 1; } }
    .cc-entrada { margin: 6px 8px 10px; background: var(--cc-eles); border-radius: 20px; padding: 8px 14px; font-size: 13px; color: var(--cc-sub); display: flex; justify-content: space-between; align-items: center; }
    .cc-lig { flex: 1; display: flex; flex-direction: column; color: #F3F5F8; min-height: 0; }
    .cc-lig-quem { display: flex; flex-direction: column; align-items: center; gap: 3px; border: 0; background: transparent; color: inherit; font: inherit; padding: 14px 10px 8px; cursor: pointer; border-radius: 14px; }
    .cc-lig-quem:focus-visible { outline: 2px solid var(--accent); }
    .cc-lig-av { width: 64px; height: 64px; border-radius: 50%; background: #3A4A5E; display: grid; place-items: center; font-size: 22px; font-weight: 700; margin-bottom: 6px; }
    .cc-lig-nome { font-size: 19px; font-weight: 600; }
    .cc-lig-num { font-size: 13px; color: #C3CAD4; }
    .cc-lig-tempo { font-size: 12px; color: #9AA4B2; font-variant-numeric: tabular-nums; }
    .cc-legendas { flex: 1; overflow: auto; display: flex; flex-direction: column-reverse; padding: 6px 10px; min-height: 0; }
    .cc-fala { border: 0; font: inherit; text-align: left; font-size: 13px; line-height: 1.4; color: #F3F5F8; background: rgba(255,255,255,.08); border-radius: 10px; padding: 6px 9px; cursor: pointer; animation: vz-surge var(--dur-slow) var(--ease); }
    .cc-fala b { display: block; font-size: 11px; color: #9AA4B2; }
    .cc-fala.voce { background: rgba(120,145,255,.22); align-self: flex-end; max-width: 88%; }
    .cc-fala.acao { background: transparent; border: 1px dashed rgba(255,255,255,.35); font-size: 12px; }
    .cc-fala.sistema { background: transparent; color: #9AA4B2; font-size: 12px; text-align: center; cursor: default; align-self: center; }
    .cc-fala.visto { box-shadow: 0 0 0 2px #FF6B6B; }
    .cc-fala.digitando { width: 54px; display: flex; gap: 4px; }
    .cc-fala.digitando span { background: #9AA4B2; }
    .cc-lig-botoes { display: flex; justify-content: center; gap: 18px; padding: 10px 0 16px; }
    .cc-lig-b { width: 46px; height: 46px; border-radius: 50%; background: rgba(255,255,255,.12); display: grid; place-items: center; }
    .cc-lig-b.desliga { background: #E5484D; transform: rotate(135deg); }
    .cc-lig-b.desliga.off { opacity: .4; }
    .cc-lado { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
    .cc-pergunta { font-weight: 650; font-size: var(--t-16); color: var(--ink); }
    .cc-escolhas { display: flex; flex-direction: column; gap: 8px; animation: vz-surge var(--dur-slow) var(--ease); }
    .cc-opcao { display: flex; gap: 10px; align-items: center; text-align: left; border: 1.5px solid var(--line-strong); background: var(--surface); color: var(--ink); font: inherit; font-size: var(--t-14); border-radius: 12px; padding: 11px 14px; cursor: pointer; min-height: 48px; transition: border-color var(--dur-fast), background var(--dur-fast); }
    .cc-opcao:hover { border-color: var(--accent); background: var(--accent-soft); }
    .cc-opcao:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .cc-opcao td-icone { color: var(--accent-ink); }
    .cc-espera { font-size: var(--t-13); color: var(--ink-3); display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .cc-pontinhos { display: inline-flex; gap: 3px; }
    .cc-fim { border-radius: 14px; padding: 14px 16px; background: var(--surface); border: 1.5px solid var(--line-strong); display: flex; flex-direction: column; gap: 6px; animation: vz-surge var(--dur-slow) var(--ease); }
    .cc-fim p { margin: 0; font-size: var(--t-14); line-height: 1.5; color: var(--ink-2); }
    .cc-fim[data-tom="ok"] { border-color: var(--ok); background: var(--ok-soft); }
    .cc-fim[data-tom="risco"] { border-color: var(--risk); background: var(--risk-soft); }
    .cc-fim[data-tom="aviso"] { border-color: var(--warn); background: var(--warn-soft); }
    .cc-fim-ic { width: 38px; height: 38px; border-radius: 50%; display: grid; place-items: center; color: #fff; background: var(--ink-3); }
    .cc-fim[data-tom="ok"] .cc-fim-ic { background: var(--ok); }
    .cc-fim[data-tom="risco"] .cc-fim-ic { background: var(--risk); }
    .cc-fim[data-tom="aviso"] .cc-fim-ic { background: var(--warn); }
    .cc-fim strong { font-size: var(--t-16); }
    .cc-fim-bts { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 4px; }
    .cc-lado .vz-explica { margin: 0; }
    .cc-dica { margin: 0; font-size: var(--t-12); color: var(--ink-3); display: flex; gap: 6px; align-items: flex-start; }
    @media (max-width: 720px) {
      .cc-palco { grid-template-columns: 1fr; }
      .cc-celular { min-height: 470px; max-width: 360px; width: 100%; margin: 0 auto; border-width: 6px; border-radius: 28px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .digitando span, .cc-pontinhos span { animation: none; opacity: .7; }
    }
  `,
})
export default class ConversaCelular {
  readonly dados = input.required<DadosConversaCelular>();

  protected readonly estado = signal<EstadoConversa>(iniciar([]));
  /** Exercício: chegar a um desfecho (decidir o que fazer e ver a consequência). */
  readonly exercicioConcluido = computed<boolean | null>(() => this.estado().fim !== null || this.estado().desfechosVistos.length > 0);
  protected readonly digitando = signal(false);
  protected readonly sinaisVistos = signal<ReadonlySet<number>>(new Set());
  protected readonly explicacao = signal<{ rotulo: string; texto: string; tom: 'risco' | 'neutro' } | null>(null);
  protected readonly linkAberto = signal<number | null>(null);
  protected readonly segundos = signal(0);

  private timer: ReturnType<typeof setTimeout> | null = null;
  private relogio: ReturnType<typeof setInterval> | null = null;
  private segura: ReturnType<typeof setTimeout> | null = null;
  private readonly reduzido = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  protected readonly msgs = computed(() => lista<MensagemConversa>(this.dados()?.mensagens).filter((m) => m && typeof m.texto === 'string'));
  protected readonly app = computed(() => {
    const a = this.dados()?.app;
    return a === 'sms' || a === 'teams' || a === 'ligacao' ? a : 'whatsapp';
  });
  protected readonly nomeApp = computed(() => NOMES_APP[this.app()]);
  protected readonly contato = computed<ContatoConversa>(() => this.dados()?.contato ?? {});
  protected readonly titulo = computed(() => texto(this.dados()?.titulo) || this.nomeApp());
  protected readonly pergunta = computed(() => texto(this.dados()?.pergunta) || 'O que você faz?');
  protected readonly nomeContato = computed(() => texto(this.contato().nome) || texto(this.contato().numero) || 'Desconhecido');
  protected readonly numero = computed(() => texto(this.contato().numero));
  protected readonly desfechos = computed(() => totalDesfechos(this.msgs()));
  protected readonly sinaisTotal = computed(() => this.msgs().filter((m) => m.sinal).length + (this.contato().sinal ? 1 : 0));
  protected readonly opcoes = computed(() => escolhasAbertas(this.msgs(), this.estado()));
  protected readonly podeVoltar = computed(() => podeVoltar(this.msgs(), this.estado()));
  protected readonly encerrada = computed(() => this.estado().fim !== null || (this.estado().cursor === null && !this.estado().aguardando && this.estado().itens.length > 0));
  protected readonly temLink = computed(() => this.msgs().some((m) => !!m.link));
  protected readonly horaSistema = computed(() => this.msgs().find((m) => m.hora)?.hora ?? '9:41');
  protected readonly tempoChamada = computed(() => {
    const s = this.segundos();
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });

  protected readonly vista = computed(() => {
    const msgs = this.msgs();
    const vistos = this.sinaisVistos();
    return this.estado().itens.map((it) =>
      it.tipo === 'resposta'
        ? { tipo: 'resposta' as const, texto: it.texto, acao: it.acao, indice: -1, msg: null, sinalVisto: false }
        : { tipo: 'msg' as const, texto: '', acao: false, indice: it.indice, msg: msgs[it.indice] ?? null, sinalVisto: vistos.has(it.indice) },
    );
  });

  protected readonly tituloTopo = computed(() => {
    const c = this.contato();
    if (this.app() === 'whatsapp' && c.desconhecido && c.numero) return c.numero;
    return this.nomeContato();
  });

  protected readonly subtituloTopo = computed(() => {
    const c = this.contato();
    if (this.app() === 'whatsapp') return c.desconhecido && c.nome ? `~${c.nome}` : this.digitando() ? 'digitando...' : 'online';
    if (this.app() === 'teams') return c.externo ? 'Fora da sua organização' : 'Disponível';
    return c.numero && c.nome ? c.numero : 'SMS';
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.parar());
    effect(() => {
      const msgs = this.msgs();
      untracked(() => {
        this.parar();
        this.sinaisVistos.set(new Set());
        this.explicacao.set(null);
        this.linkAberto.set(null);
        this.segundos.set(0);
        this.estado.set(iniciar(msgs));
        this.agendar();
        if (this.app() === 'ligacao') {
          this.relogio = setInterval(() => {
            if (!this.encerrada()) this.segundos.update((s) => s + 1);
          }, 1000);
        }
      });
    });
  }

  protected iniciais(): string {
    const p = this.nomeContato().replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean);
    if (p.length === 0) return '#';
    return ((p[0][0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
  }

  /** Mostra a próxima mensagem depois de um "digitando..." proporcional ao texto. */
  private agendar(): void {
    if (this.timer) clearTimeout(this.timer);
    const e = this.estado();
    if (e.cursor === null || e.aguardando) {
      this.digitando.set(false);
      return;
    }
    const m = this.msgs()[e.cursor];
    const mostraDigitando = m?.de === 'eles';
    const espera = this.reduzido ? 250 : m?.de === 'eles' ? Math.min(2200, 650 + (m.texto.length * 18)) : m?.de === 'voce' ? 500 : 700;
    this.digitando.set(mostraDigitando && !this.reduzido);
    this.timer = setTimeout(() => {
      this.digitando.set(false);
      this.estado.set(proximo(this.msgs(), this.estado()));
      this.agendar();
    }, e.itens.length === 0 ? Math.min(espera, 500) : espera);
  }

  private parar(): void {
    if (this.timer) clearTimeout(this.timer);
    if (this.relogio) clearInterval(this.relogio);
    if (this.segura) clearTimeout(this.segura);
    this.timer = null;
    this.relogio = null;
  }

  protected decidir(n: number): void {
    this.explicacao.set(null);
    this.linkAberto.set(null);
    this.estado.set(escolher(this.msgs(), this.estado(), n));
    this.agendar();
  }

  protected voltar(): void {
    if (this.timer) clearTimeout(this.timer);
    this.explicacao.set(null);
    this.estado.set(voltarEscolha(this.msgs(), this.estado()));
    this.digitando.set(false);
  }

  protected recomecar(): void {
    if (this.timer) clearTimeout(this.timer);
    this.explicacao.set(null);
    this.linkAberto.set(null);
    this.estado.set(iniciar(this.msgs(), undefined, this.estado().desfechosVistos));
    this.agendar();
  }

  /** Completa a conversa até parar (usado quando a pessoa pede para pular). */
  protected pular(): void {
    if (this.timer) clearTimeout(this.timer);
    this.digitando.set(false);
    this.estado.set(avancarTudo(this.msgs(), this.estado()));
  }

  protected tocarMsg(i: number): void {
    const m = this.msgs()[i];
    if (!m) return;
    if (m.link) this.linkAberto.set(i);
    if (m.sinal) {
      this.sinaisVistos.update((s) => new Set([...s, i]));
      this.explicacao.set({ rotulo: texto(m.rotuloSinal) || 'Sinal de golpe', texto: m.sinal, tom: 'risco' });
    } else if (m.de === 'eles') {
      this.explicacao.set({ rotulo: 'Nada aqui', texto: 'Esta mensagem sozinha não é um sinal de golpe. Olhe o contato, os pedidos e os links.', tom: 'neutro' });
    }
  }

  protected tocarContato(): void {
    const c = this.contato();
    if (c.sinal) {
      this.sinaisVistos.update((s) => new Set([...s, -1]));
      this.explicacao.set({ rotulo: this.app() === 'ligacao' ? 'Quem liga' : 'O contato', texto: c.sinal, tom: 'risco' });
    } else {
      this.explicacao.set({ rotulo: 'O contato', texto: `${this.nomeContato()}${this.numero() ? ', ' + this.numero() : ''}. Nada estranho aqui.`, tom: 'neutro' });
    }
  }

  protected segurarLink(ev: PointerEvent, i: number): void {
    ev.stopPropagation();
    if (this.segura) clearTimeout(this.segura);
    this.segura = setTimeout(() => this.linkAberto.set(i), ev.pointerType === 'touch' ? 400 : 0);
  }

  protected soltar(): void {
    if (this.segura) clearTimeout(this.segura);
    this.segura = null;
  }

  protected destinoLido(d: string) {
    return lerEndereco(/^[a-z]+:\/\//i.test(d) ? d : 'https://' + d);
  }
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}

function lista<T>(v: unknown): readonly T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}
