import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Icone } from '../../../shared/icone';
import { avancarTudo, escolhasAbertas, escolher, iniciar, podeVoltar, proximo, voltarEscolha, type EstadoConversa, type MensagemConversa } from './conversa';
import { codigoTotp, conferir, formatarCodigo, janelaDe, PERIODO_S, restante, type Conferencia } from './totp';

/**
 * Cena "autenticador": a autenticação em dois fatores na prática, em quatro cenas.
 *
 * - `codigo`: o app autenticador gera um código novo a cada 30 s (anel de contagem), calculado no próprio aparelho
 *   (funciona até em modo avião); a tela de login pede o código. Digitar um código velho mostra que ele expira.
 * - `vazada`: você é o golpista, com a senha vazada da vítima. Sem o segundo fator, entra direto; com ele, para no
 *   pedido de código (e chutar não adianta).
 * - `fadiga`: às 23h chegam pedidos "Aprovar entrada?" seguidos. Aprovar entrega a conta; negar segura a porta, e a
 *   cena cobra o resto (trocar a senha, avisar a TI). Com `numero: true`, o pedido exige o número da tela de login.
 * - `telefone`: o falso suporte liga e dita um número para você digitar no pedido do autenticador. Escolhas com
 *   consequência (digitar, pedir a matrícula, desligar e ligar para o ramal da agenda).
 *
 * Formato dos dados (todos opcionais):
 *
 * ```yaml
 * visual:
 *   componente: autenticador
 *   cena: codigo                 # codigo | vazada | fadiga | telefone (padrão codigo)
 *   conta: marcos@daten.com.br   # conta protegida
 *   servico: Daten               # nome no app e na tela de login
 *   tentativas: 6                # fadiga: quantos pedidos chegam (padrão 6)
 *   hora: "23:10"                # fadiga: hora na tela bloqueada
 *   numero: true                 # fadiga: pedido com número (number matching)
 *   quemLiga: Rafael             # telefone: nome de quem liga
 *   ramal: Ramal 4410 · TI Daten # telefone: o que aparece na tela (pode ser falsificado)
 *   origem: lista da CompraFácil # vazada: de onde veio a senha
 * ```
 */
export interface DadosAutenticador {
  readonly componente?: string;
  readonly cena?: 'codigo' | 'vazada' | 'fadiga' | 'telefone';
  readonly titulo?: string;
  readonly conta?: string;
  readonly servico?: string;
  readonly tentativas?: number;
  readonly hora?: string;
  readonly numero?: boolean;
  readonly quemLiga?: string;
  readonly ramal?: string;
  readonly origem?: string;
}

type Cena = 'codigo' | 'vazada' | 'fadiga' | 'telefone';

const TITULOS: Readonly<Record<Cena, string>> = {
  codigo: 'O código que muda a cada 30 segundos',
  vazada: 'Você é o golpista: tem a senha vazada',
  fadiga: 'Pedidos de aprovação que você não fez',
  telefone: 'A "TI" liga pedindo um número',
};

@Component({
  selector: 'td-vz-autenticador',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz au" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        @if (cena() === 'vazada') {
          <div class="vz-seg au-seg" role="group" aria-label="Proteção da conta">
            <button type="button" [attr.aria-pressed]="!comFator()" (click)="trocarFator(false)">Só senha</button>
            <button type="button" [attr.aria-pressed]="comFator()" (click)="trocarFator(true)">Senha + app</button>
          </div>
        }
      </div>
      <div class="vz-palco au-palco" [attr.data-cena]="cena()">
        @switch (cena()) {
          <!-- ===================== CÓDIGO ===================== -->
          @case ('codigo') {
            <div class="au-nav">
              <div class="au-nav-barra"><td-icone nome="lock" [tamanho]="12" /> login.{{ servicoDominio() }}</div>
              <div class="au-login">
                <div class="au-marca">{{ servico() }}</div>
                <div class="au-conta">{{ conta() }}</div>
                <div class="au-fator feito"><td-icone nome="check" [tamanho]="13" /> Senha <span>1º fator: algo que você sabe</span></div>
                <div class="au-fator"><td-icone nome="smartphone" [tamanho]="13" /> Código do app <span>2º fator: algo que você tem</span></div>
                <label class="au-lbl" for="au-cod-{{ uid }}">Digite o código de 6 dígitos do app</label>
                <input id="au-cod-{{ uid }}" class="au-cod" inputmode="numeric" maxlength="7" autocomplete="one-time-code" [value]="digitado()"
                  (input)="digitar($event)" (keydown.enter)="verificar()" placeholder="000 000" />
                <button type="button" class="btn btn-primary btn-sm" (click)="verificar()">Verificar</button>
                @if (resultado(); as r) {
                  <div class="au-res" [attr.data-r]="r" aria-live="polite">
                    @switch (r) {
                      @case ('certo') { <td-icone nome="check-circle" [tamanho]="15" /> Entrou. O código bateu com o do relógio de agora. }
                      @case ('expirado') { <td-icone nome="clock" [tamanho]="15" /> Código expirado. Cada um vale só 30 segundos: um código roubado há um minuto já não abre nada. }
                      @case ('errado') { <td-icone nome="x" [tamanho]="15" /> Código errado. Sem o celular, adivinhar é 1 chance em 1 milhão a cada 30 segundos. }
                      @case ('incompleto') { São 6 dígitos. }
                    }
                  </div>
                }
              </div>
            </div>
            <div class="au-cel">
              <div class="au-cel-sis"><span>{{ horaAgora() }}</span><span class="au-sis-ic">@if (aviao()) { <span class="au-aviao">✈</span> } @else { <td-icone nome="wifi" [tamanho]="12" /> }</span></div>
              <div class="au-app-cab"><td-icone nome="shield-check" [tamanho]="16" /> Autenticador</div>
              <button type="button" class="au-conta-app" (click)="tocarCodigo()" [attr.aria-label]="'Código atual ' + codigoAtual() + ', faltam ' + segundos() + ' segundos. Toque para digitar no login.'">
                <span class="au-conta-app-t"><b>{{ servico() }}</b><span>{{ conta() }}</span></span>
                <span class="au-codigo-l">
                  <span class="au-codigo tnum">{{ fmt(codigoAtual()) }}</span>
                  <svg class="au-anel" viewBox="0 0 36 36" aria-hidden="true">
                    <circle cx="18" cy="18" r="15" class="au-anel-f" />
                    <circle cx="18" cy="18" r="15" class="au-anel-v" [class.fim]="segundos() <= 5" [attr.stroke-dasharray]="anel()" />
                    <text x="18" y="22" text-anchor="middle" class="au-anel-n">{{ segundos() }}</text>
                  </svg>
                </span>
              </button>
              <div class="au-conta-app outra" aria-hidden="true"><span class="au-conta-app-t"><b>GitHub</b><span>marcos.dev</span></span><span class="au-codigo tnum">{{ fmt(codigoOutro()) }}</span></div>
              @if (anteriores().length > 0) {
                <div class="au-historico">
                  <span class="au-hist-t">Códigos que já passaram (toque para testar no login)</span>
                  @for (c of anteriores(); track c) {
                    <button type="button" class="au-hist" (click)="usarCodigo(c)">{{ fmt(c) }} <span>expirou</span></button>
                  }
                </div>
              }
              <label class="au-aviao-l"><input type="checkbox" [checked]="aviao()" (change)="aviao.set(!aviao())" /> Modo avião</label>
              @if (aviao()) { <p class="au-nota">Sem rede, o código continua mudando: ele é calculado no aparelho, a partir do relógio, sem operadora nem internet.</p> }
            </div>
          }

          <!-- ===================== SENHA VAZADA ===================== -->
          @case ('vazada') {
            <div class="au-nav golpista">
              <div class="au-nav-barra"><td-icone nome="skull" [tamanho]="12" /> notebook do golpista · login.{{ servicoDominio() }}</div>
              <div class="au-login">
                @if (fase() === 0) {
                  <div class="au-marca">{{ servico() }}</div>
                  <div class="au-origem"><td-icone nome="file-text" [tamanho]="13" /> {{ origem() }}: {{ conta() }} · girafa-tijolo-samba</div>
                  <div class="au-campo">{{ conta() }}</div>
                  <div class="au-campo">••••••••••••••••••</div>
                  <button type="button" class="btn btn-primary btn-sm" (click)="entrarGolpista()">Entrar com a senha vazada</button>
                } @else if (!comFator()) {
                  <div class="au-caixa">
                    <div class="au-caixa-cab"><td-icone nome="mail" [tamanho]="14" /> Caixa de entrada de {{ conta() }}</div>
                    @for (l of ['Fornecedor · Pagamento de quinta', 'RH · Holerite de novembro', 'Assistência Norte · RMA lote 2291']; track l) {
                      <div class="au-caixa-l">{{ l }}</div>
                    }
                  </div>
                  <div class="vz-explica risco"><strong>Entrou.</strong> Só com a senha. Agora ele lê, apaga e manda e-mails como se fosse você.</div>
                } @else {
                  <div class="au-marca">{{ servico() }}</div>
                  <div class="au-fator feito"><td-icone nome="check" [tamanho]="13" /> Senha certa</div>
                  <div class="au-fator pede"><td-icone nome="smartphone" [tamanho]="13" /> Digite o código do app do celular de {{ primeiroNome() }}</div>
                  <div class="au-cod au-cod-falso tnum">{{ chute() || '______' }}</div>
                  @if (chutes() < 3) {
                    <button type="button" class="btn btn-sm" (click)="chutar()">Chutar um código</button>
                  } @else {
                    <div class="vz-explica ok"><strong>Parou aqui.</strong> Muitas tentativas: a entrada foi bloqueada e {{ primeiroNome() }} foi avisado. Sem o celular dele, a senha vazada não basta.</div>
                  }
                  @if (chutes() > 0 && chutes() < 3) { <div class="au-res" data-r="errado"><td-icone nome="x" [tamanho]="15" /> Errado ({{ chutes() }}/3). A chance é de 1 em 1 milhão, e o código muda a cada 30 s.</div> }
                }
              </div>
            </div>
            <div class="au-cel">
              <div class="au-cel-sis"><span>{{ horaAgora() }}</span><td-icone nome="wifi" [tamanho]="12" /></div>
              <div class="au-app-cab"><td-icone nome="user" [tamanho]="16" /> Celular de {{ primeiroNome() }}</div>
              @if (comFator()) {
                <div class="au-conta-app" aria-hidden="true">
                  <span class="au-conta-app-t"><b>{{ servico() }}</b><span>{{ conta() }}</span></span>
                  <span class="au-codigo tnum">{{ fmt(codigoAtual()) }}</span>
                </div>
                <p class="au-nota">O código certo está aqui, no bolso de {{ primeiroNome() }}. O golpista não vê esta tela.</p>
                @if (fase() > 0) {
                  <div class="au-notif"><td-icone nome="alert-triangle" [tamanho]="14" /><span><b>Tentativa de entrada</b> com a sua senha, de um local desconhecido. Se não foi você, troque a senha.</span></div>
                }
              } @else {
                <p class="au-nota">Sem segundo fator, o celular não participa: nada avisa {{ primeiroNome() }} e nada impede a entrada.</p>
              }
            </div>
          }

          <!-- ===================== FADIGA ===================== -->
          @case ('fadiga') {
            <div class="au-cel au-bloqueio">
              <div class="au-bloq-hora">{{ horaFadiga() }}</div>
              <div class="au-bloq-data">quinta-feira, 4 de dezembro</div>
              <div class="au-notifs" aria-live="polite">
                @if (aprovou()) {
                  <div class="au-notif-app ok-golpe"><b>Entrada aprovada</b><span>{{ servico() }} · {{ conta() }}</span></div>
                } @else if (pedido() < total() && !fimFadiga()) {
                  @for (n of pilha(); track n) {
                    <div class="au-notif-app" [class.atual]="n === pedido()" [style.--k]="pedido() - n">
                      <div class="au-notif-cab"><td-icone nome="shield-check" [tamanho]="13" /> AUTENTICADOR <span>agora</span></div>
                      <b>Aprovar entrada?</b>
                      <span>{{ servico() }} · {{ conta() }}</span>
                      <span class="au-local">Local: desconhecido · Navegador: Chrome no Windows</span>
                      @if (n === pedido()) {
                        @if (numero()) {
                          <label class="au-lbl" for="au-numero">Insira o número mostrado na tela de login</label>
                          <input id="au-numero" class="au-cod au-cod-p" inputmode="numeric" maxlength="2" placeholder="--" [value]="numeroDigitado()" (input)="numeroDigitado.set($any($event.target).value)" />
                        }
                        <div class="au-notif-bts">
                          <button type="button" class="au-negar" (click)="negar()">{{ numero() ? 'Não, não sou eu' : 'Negar' }}</button>
                          <button type="button" class="au-aprovar" (click)="aprovar()">{{ numero() ? 'Sim' : 'Aprovar' }}</button>
                        </div>
                      }
                    </div>
                  }
                }
              </div>
            </div>
            <div class="au-lado">
              @if (aprovou()) {
                <div class="au-nav golpista mini">
                  <div class="au-nav-barra"><td-icone nome="skull" [tamanho]="12" /> notebook do golpista</div>
                  <div class="au-login">
                    <div class="au-caixa-cab"><td-icone nome="mail" [tamanho]="14" /> Bem-vindo, {{ primeiroNome() }}</div>
                    <div class="au-regra"><td-icone nome="settings" [tamanho]="13" /> Nova regra: encaminhar e-mails com "boleto" para fora da empresa</div>
                  </div>
                </div>
                <div class="vz-explica risco"><strong>Você entregou a conta.</strong> O pedido só aparece depois que alguém digitou a sua senha certa. Aprovar "para parar de apitar" abre a porta para quem já tem a chave.</div>
                <button type="button" class="btn btn-sm" (click)="reiniciarFadiga()"><td-icone nome="rotate-ccw" [tamanho]="14" /> Voltar e negar</button>
              } @else if (fimFadiga()) {
                <div class="vz-explica ok"><strong>A porta segurou.</strong> Mas cada pedido prova uma coisa: alguém tem a sua senha. Falta tirar a chave da mão dele.</div>
                <div class="au-checklist" role="group" aria-label="O que fazer agora">
                  <span class="au-check-t">O que fazer agora</span>
                  @for (c of checklist; track c.id) {
                    <button type="button" class="au-check" [class.on]="feitos().has(c.id)" (click)="marcar(c.id)" [attr.aria-pressed]="feitos().has(c.id)">
                      <span class="au-check-box"><td-icone nome="check" [tamanho]="12" /></span><span><b>{{ c.rotulo }}</b> {{ c.porque }}</span>
                    </button>
                  }
                </div>
                @if (feitos().size === checklist.length) {
                  <div class="vz-explica ok"><strong>Pronto.</strong> Senha nova tira o acesso do golpista; a TI derruba sessões abertas e confere se houve outro acesso.</div>
                }
              } @else {
                <div class="au-placar">
                  <span class="au-placar-n tnum">{{ pedido() + 1 }}/{{ total() }}</span>
                  <span>{{ narracaoFadiga() }}</span>
                </div>
                @if (numero() && numeroErrado()) {
                  <div class="vz-explica aviso"><strong>Que número?</strong> Você não está tentando entrar em nada, então não há tela de login na sua frente: quem vê o número é o golpista. A resposta é "Não, não sou eu".</div>
                }
              }
            </div>
          }

          <!-- ===================== TELEFONE ===================== -->
          @case ('telefone') {
            <div class="au-cel au-cel-lig">
              <div class="au-lig-cab">
                <span class="au-lig-av">{{ iniciaisLiga() }}</span>
                <b>{{ quemLiga() }} (TI)</b>
                <button type="button" class="au-lig-num" (click)="explicarRamal()">{{ ramal() }}</button>
                <span class="au-lig-t">{{ estadoLig().fim ? 'chamada encerrada' : 'em chamada' }}</span>
              </div>
              <div class="au-legendas" aria-live="polite">
                <div class="au-rolagem">
                  @for (it of estadoLig().itens; track $index) {
                    @if (it.tipo === 'resposta') {
                      <div class="au-fala voce" [class.acao]="it.acao">@if (!it.acao) { <b>Você</b> }{{ it.texto }}</div>
                    } @else {
                      @if (roteiro()[it.indice]; as m) {
                        <div class="au-fala" [class.sis]="m.de === 'sistema'" [class.voce]="m.de === 'voce'">@if (m.de === 'eles') { <b>{{ quemLiga() }}</b> }{{ m.texto }}</div>
                      }
                    }
                  }
                </div>
              </div>
              @if (pedidoNumeroVisivel()) {
                <div class="au-sobre">
                  <div class="au-notif-cab"><td-icone nome="shield-check" [tamanho]="13" /> AUTENTICADOR</div>
                  <b>Entrando em {{ servico() }}?</b>
                  <span>Insira o número mostrado na tela de login</span>
                  <span class="au-cod au-cod-p">{{ digitouNumero() ? '47' : '--' }}</span>
                </div>
              }
            </div>
            <div class="au-lado">
              @if (estadoLig().fim; as f) {
                <div class="au-fim" [attr.data-tom]="f.tom" aria-live="polite">
                  <strong>{{ f.titulo }}</strong><p>{{ f.texto }}</p>
                  <div class="au-fim-bts">
                    @if (podeVoltarLig()) { <button type="button" class="btn btn-sm" (click)="voltarLig()"><td-icone nome="rotate-ccw" [tamanho]="14" /> Tentar outra escolha</button> }
                    <button type="button" class="btn btn-sm btn-quiet" (click)="reiniciarLig()">Recomeçar</button>
                  </div>
                </div>
              } @else if (opcoesLig().length > 0) {
                <div class="au-escolhas" role="group" aria-label="O que você faz?">
                  <span class="au-pergunta">O que você faz?</span>
                  @for (o of opcoesLig(); track $index) {
                    <button type="button" class="au-opcao" (click)="escolherLig($index)">{{ o.texto }}</button>
                  }
                </div>
              } @else {
                <p class="au-espera">A ligação está acontecendo...</p>
              }
              @if (explicaRamal()) {
                <div class="vz-explica risco"><strong>O número na tela.</strong> O identificador de chamadas mostra o que a central de quem liga mandar. Ramal da TI na tela não prova que é a TI.</div>
              }
            </div>
          }
        }
      </div>
    </figure>
  `,
  styles: `
    .au-seg { margin-left: auto; }
    .au-palco { display: grid; grid-template-columns: 1fr minmax(240px, 300px); gap: 16px; align-items: start; }
    .au-palco[data-cena="fadiga"], .au-palco[data-cena="telefone"] { grid-template-columns: minmax(250px, 300px) 1fr; }
    .au-nav { border: 1px solid var(--line-strong); border-radius: 12px; overflow: hidden; background: var(--surface); box-shadow: var(--shadow-2); }
    .au-nav-barra { display: flex; gap: 6px; align-items: center; padding: 7px 12px; background: var(--surface-2); border-bottom: 1px solid var(--line); font-family: var(--f-mono); font-size: 12px; color: var(--ink-2); }
    .au-nav.golpista .au-nav-barra { background: #1A1D23; color: #FF9494; }
    .au-login { padding: 18px; display: flex; flex-direction: column; gap: 10px; max-width: 380px; }
    .au-marca { font-weight: 700; color: var(--accent-ink); }
    .au-conta { font-size: var(--t-13); color: var(--ink-2); }
    .au-fator { display: flex; gap: 6px; align-items: center; font-size: var(--t-13); font-weight: 600; flex-wrap: wrap; }
    .au-fator span { font-weight: 400; color: var(--ink-3); font-size: var(--t-12); }
    .au-fator.feito { color: var(--ok-ink); }
    .au-fator.pede { color: var(--accent-ink); }
    .au-lbl { font-size: var(--t-12); color: var(--ink-2); }
    .au-cod { font-family: var(--f-mono); font-size: 24px; letter-spacing: .12em; padding: 8px 12px; border-radius: 10px; border: 1.5px solid var(--line-strong); background: var(--surface); color: var(--ink); width: 100%; max-width: 220px; }
    .au-cod:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 4px var(--accent-soft); }
    .au-cod-falso { color: var(--ink-3); }
    .au-cod-p { font-size: 20px; max-width: 90px; text-align: center; }
    .au-login .btn { align-self: flex-start; }
    .au-res { display: flex; gap: 6px; align-items: flex-start; font-size: var(--t-13); border-radius: 8px; padding: 8px 10px; animation: vz-surge var(--dur-slow) var(--ease); }
    .au-res[data-r="certo"] { background: var(--ok-soft); color: var(--ok-ink); }
    .au-res[data-r="expirado"] { background: var(--warn-soft); color: var(--warn-ink); }
    .au-res[data-r="errado"] { background: var(--risk-soft); color: var(--risk-ink); }
    .au-cel { border: 7px solid #15171B; border-radius: 30px; background: var(--surface); padding: 10px 12px 14px; display: flex; flex-direction: column; gap: 10px; box-shadow: var(--shadow-pop); min-height: 380px; }
    .au-cel-sis { display: flex; justify-content: space-between; font-size: 11.5px; font-weight: 600; color: var(--ink-2); }
    .au-sis-ic { display: inline-flex; gap: 4px; align-items: center; }
    .au-aviao { font-size: 12px; }
    .au-app-cab { display: flex; gap: 6px; align-items: center; font-weight: 700; color: var(--accent-ink); }
    .au-conta-app { display: flex; justify-content: space-between; align-items: center; gap: 8px; border: 1px solid var(--line); border-radius: 12px; padding: 10px; background: var(--surface-2); font: inherit; color: var(--ink); text-align: left; cursor: pointer; width: 100%; }
    .au-conta-app:focus-visible { outline: 2px solid var(--accent); }
    .au-conta-app.outra { cursor: default; opacity: .7; }
    .au-conta-app-t { display: flex; flex-direction: column; font-size: var(--t-12); min-width: 0; }
    .au-conta-app-t span { color: var(--ink-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .au-codigo-l { display: flex; gap: 8px; align-items: center; }
    .au-codigo { font-family: var(--f-mono); font-size: 22px; font-weight: 700; color: var(--accent-ink); letter-spacing: .04em; }
    .outra .au-codigo { font-size: 16px; color: var(--ink-2); }
    .au-anel { width: 36px; height: 36px; flex: none; }
    .au-anel-f { fill: none; stroke: var(--surface-3); stroke-width: 3.5; }
    .au-anel-v { fill: none; stroke: var(--accent); stroke-width: 3.5; stroke-linecap: round; transform: rotate(-90deg); transform-origin: 18px 18px; transition: stroke-dasharray 1s linear; }
    .au-anel-v.fim { stroke: var(--risk); }
    .au-anel-n { font-size: 11px; font-weight: 700; fill: var(--ink-2); font-family: var(--f-ui); }
    .au-historico { display: flex; flex-direction: column; gap: 5px; }
    .au-hist-t { font-size: 11.5px; color: var(--ink-3); }
    .au-hist { display: flex; justify-content: space-between; border: 1px dashed var(--line-strong); background: transparent; border-radius: 8px; padding: 4px 9px; font-family: var(--f-mono); font-size: 13px; color: var(--ink-3); cursor: pointer; text-decoration: line-through; }
    .au-hist span { font-family: var(--f-ui); font-size: 11px; text-decoration: none; }
    .au-aviao-l { font-size: var(--t-12); display: inline-flex; gap: 6px; align-items: center; color: var(--ink-2); cursor: pointer; margin-top: auto; }
    .au-nota { margin: 0; font-size: var(--t-12); color: var(--ink-2); line-height: 1.45; }
    .au-origem { font-size: var(--t-12); font-family: var(--f-mono); background: var(--risk-soft); color: var(--risk-ink); border-radius: 6px; padding: 5px 8px; display: flex; gap: 6px; align-items: center; word-break: break-all; }
    .au-campo { border-bottom: 1.5px solid var(--line-strong); padding: 6px 2px; font-size: var(--t-13); }
    .au-caixa { border: 1px solid var(--line); border-radius: 10px; overflow: hidden; }
    .au-caixa-cab { display: flex; gap: 6px; align-items: center; font-weight: 700; font-size: var(--t-13); padding: 8px 10px; background: var(--risk-soft); color: var(--risk-ink); }
    .au-caixa-l { padding: 7px 10px; border-top: 1px solid var(--line); font-size: var(--t-12); }
    .au-login .vz-explica { margin: 0; }
    .au-notif { display: flex; gap: 8px; align-items: flex-start; background: var(--warn-soft); color: var(--ink); border-radius: 12px; padding: 9px 10px; font-size: var(--t-12); animation: vz-surge var(--dur-slow) var(--ease); }
    .au-notif td-icone { color: var(--warn-ink); }
    .au-bloqueio { background: linear-gradient(180deg, #24324A, #0E1420); color: #F3F5F8; min-height: 470px; align-items: stretch; }
    .au-bloq-hora { text-align: center; font-size: 54px; font-weight: 300; letter-spacing: -.02em; margin-top: 18px; line-height: 1; }
    .au-bloq-data { text-align: center; font-size: 13px; color: #C3CAD4; margin-bottom: 10px; }
    .au-notifs { position: relative; display: grid; }
    .au-notif-app { grid-area: 1 / 1; background: rgba(245,247,250,.94); color: #0E1116; border-radius: 16px; padding: 10px 12px; display: flex; flex-direction: column; gap: 3px; font-size: 13px;
      transform: translateY(calc(var(--k, 0) * -7px)) scale(calc(1 - var(--k, 0) * .04)); opacity: calc(1 - var(--k, 0) * .3); }
    .au-notif-app.atual { animation: au-chega .45s var(--ease-spring); z-index: 2; }
    .au-notif-app.ok-golpe { background: #FFE3E3; }
    @keyframes au-chega { from { transform: translateY(-24px); opacity: 0; } to { transform: none; opacity: 1; } }
    .au-notif-cab { display: flex; gap: 5px; align-items: center; font-size: 10.5px; font-weight: 700; color: #5B6472; letter-spacing: .04em; }
    .au-notif-cab span { margin-left: auto; font-weight: 500; }
    .au-local { font-size: 11.5px; color: #5B6472; }
    .au-notif-bts { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 6px; }
    .au-negar, .au-aprovar { border: 0; border-radius: 10px; padding: 9px; font: inherit; font-weight: 700; cursor: pointer; }
    .au-negar { background: #E5484D; color: #fff; }
    .au-aprovar { background: #DCE1E8; color: #0E1116; }
    .au-negar:focus-visible, .au-aprovar:focus-visible { outline: 2px solid #7891FF; outline-offset: 2px; }
    .au-lado { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
    .au-lado .vz-explica { margin: 0; }
    .au-nav.mini .au-login { padding: 12px; }
    .au-regra { display: flex; gap: 6px; align-items: flex-start; font-size: var(--t-12); background: var(--risk-soft); color: var(--risk-ink); border-radius: 8px; padding: 7px 9px; animation: vz-surge var(--dur-slow) var(--ease) .6s both; }
    .au-placar { display: flex; gap: 12px; align-items: center; font-size: var(--t-14); color: var(--ink-2); }
    .au-placar-n { font-size: var(--t-28); font-weight: 700; color: var(--risk-ink); }
    .au-checklist { display: flex; flex-direction: column; gap: 6px; }
    .au-check-t { font-weight: 650; }
    .au-check { display: flex; gap: 10px; align-items: flex-start; text-align: left; border: 1.5px solid var(--line-strong); background: var(--surface); color: var(--ink); font: inherit; font-size: var(--t-13); border-radius: 12px; padding: 10px 12px; cursor: pointer; }
    .au-check b { display: block; }
    .au-check-box { flex: none; width: 20px; height: 20px; border-radius: 6px; border: 1.5px solid var(--line-strong); display: grid; place-items: center; color: transparent; margin-top: 1px; }
    .au-check.on { border-color: var(--ok); background: var(--ok-soft); }
    .au-check.on .au-check-box { background: var(--ok); border-color: var(--ok); color: #fff; }
    .au-check:focus-visible, .au-opcao:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .au-cel-lig { background: linear-gradient(170deg, #1E2A3A, #0D1117 70%); color: #F3F5F8; min-height: 470px; position: relative; }
    .au-lig-cab { display: flex; flex-direction: column; align-items: center; gap: 2px; padding-top: 10px; }
    .au-lig-av { width: 56px; height: 56px; border-radius: 50%; background: #3A4A5E; display: grid; place-items: center; font-size: 20px; font-weight: 700; margin-bottom: 4px; }
    .au-lig-num { border: 0; background: rgba(255,255,255,.1); color: #C3CAD4; font: inherit; font-size: 12.5px; border-radius: 999px; padding: 2px 10px; cursor: pointer; }
    .au-lig-num:focus-visible { outline: 2px solid #7891FF; }
    .au-lig-t { font-size: 11.5px; color: #9AA4B2; }
    .au-legendas { flex: 1; display: flex; flex-direction: column-reverse; }
    .au-rolagem { display: flex; flex-direction: column; gap: 6px; }
    .au-fala { font-size: 13px; line-height: 1.4; background: rgba(255,255,255,.08); border-radius: 10px; padding: 6px 9px; animation: vz-surge var(--dur-slow) var(--ease); }
    .au-fala b { display: block; font-size: 11px; color: #9AA4B2; }
    .au-fala.voce { background: rgba(120,145,255,.22); align-self: flex-end; max-width: 88%; }
    .au-fala.acao { background: transparent; border: 1px dashed rgba(255,255,255,.35); font-size: 12px; }
    .au-fala.sis { background: transparent; color: #9AA4B2; text-align: center; font-size: 12px; }
    .au-sobre { background: rgba(245,247,250,.96); color: #0E1116; border-radius: 14px; padding: 10px 12px; display: flex; flex-direction: column; gap: 3px; font-size: 12.5px; animation: au-chega .45s var(--ease-spring); }
    .au-sobre .au-cod-p { border-color: #C3CAD4; background: #fff; color: #0E1116; font-size: 18px; padding: 4px 8px; }
    .au-escolhas { display: flex; flex-direction: column; gap: 8px; animation: vz-surge var(--dur-slow) var(--ease); }
    .au-pergunta { font-weight: 650; font-size: var(--t-16); }
    .au-opcao { text-align: left; border: 1.5px solid var(--line-strong); background: var(--surface); color: var(--ink); font: inherit; font-size: var(--t-14); border-radius: 12px; padding: 11px 14px; cursor: pointer; min-height: 48px; }
    .au-opcao:hover { border-color: var(--accent); background: var(--accent-soft); }
    .au-espera { color: var(--ink-3); font-size: var(--t-13); margin: 0; }
    .au-fim { border-radius: 14px; padding: 14px 16px; border: 1.5px solid var(--line-strong); display: flex; flex-direction: column; gap: 6px; animation: vz-surge var(--dur-slow) var(--ease); }
    .au-fim p { margin: 0; color: var(--ink-2); line-height: 1.5; }
    .au-fim[data-tom="ok"] { border-color: var(--ok); background: var(--ok-soft); }
    .au-fim[data-tom="risco"] { border-color: var(--risk); background: var(--risk-soft); }
    .au-fim-bts { display: flex; gap: 8px; flex-wrap: wrap; }
    @media (max-width: 720px) {
      .au-palco, .au-palco[data-cena="fadiga"], .au-palco[data-cena="telefone"] { grid-template-columns: 1fr; }
      .au-cel { max-width: 340px; width: 100%; margin: 0 auto; min-height: 0; }
      .au-bloqueio, .au-cel-lig { min-height: 420px; }
      .au-seg { margin-left: 0; }
    }
    @media (prefers-reduced-motion: reduce) {
      .au-anel-v { transition: none; }
      .au-notif-app.atual, .au-sobre, .au-regra { animation: none; }
    }
  `,
})
export default class Autenticador {
  readonly dados = input.required<DadosAutenticador>();

  private static seq = 0;
  protected readonly uid = ++Autenticador.seq;
  private readonly agora = signal(Date.now());
  private relogio: ReturnType<typeof setInterval> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  protected readonly cena = computed<Cena>(() => {
    const c = this.dados()?.cena;
    return c === 'vazada' || c === 'fadiga' || c === 'telefone' ? c : 'codigo';
  });
  protected readonly titulo = computed(() => texto(this.dados()?.titulo) || TITULOS[this.cena()]);
  protected readonly conta = computed(() => texto(this.dados()?.conta) || 'marcos@daten.com.br');
  protected readonly servico = computed(() => texto(this.dados()?.servico) || 'Daten');
  protected readonly servicoDominio = computed(() => (this.servico().toLowerCase().includes('daten') ? 'daten.com.br' : 'microsoftonline.com'));
  protected readonly primeiroNome = computed(() => {
    const u = this.conta().split('@')[0].split(/[._]/)[0];
    return u ? u[0].toUpperCase() + u.slice(1) : 'a vítima';
  });
  protected readonly origem = computed(() => texto(this.dados()?.origem) || 'lista vazada');

  // ---- código ----
  protected readonly digitado = signal('');
  protected readonly resultado = signal<Conferencia | null>(null);
  protected readonly aviao = signal(false);
  protected readonly codigoAtual = computed(() => codigoTotp(this.conta(), janelaDe(this.agora())));
  protected readonly codigoOutro = computed(() => codigoTotp('github', janelaDe(this.agora())));
  protected readonly segundos = computed(() => restante(this.agora()));
  protected readonly anel = computed(() => {
    const c = 2 * Math.PI * 15;
    return `${(c * this.segundos()) / PERIODO_S} ${c}`;
  });
  protected readonly anteriores = signal<readonly string[]>([]);
  protected readonly horaAgora = computed(() => {
    const d = new Date(this.agora());
    return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  });

  // ---- vazada ----
  protected readonly comFator = signal(true);
  protected readonly fase = signal(0);
  protected readonly chutes = signal(0);
  protected readonly chute = signal('');

  // ---- fadiga ----
  protected readonly pedido = signal(0);
  protected readonly aprovou = signal(false);
  protected readonly fimFadiga = signal(false);
  protected readonly numeroDigitado = signal('');
  protected readonly numeroErrado = signal(false);
  protected readonly feitos = signal<ReadonlySet<string>>(new Set());
  protected readonly total = computed(() => Math.max(2, Math.min(12, Number(this.dados()?.tentativas) || 6)));
  protected readonly numero = computed(() => this.dados()?.numero === true);
  protected readonly horaFadiga = computed(() => texto(this.dados()?.hora) || '23:10');
  protected readonly pilha = computed(() => {
    const p = this.pedido();
    return [p - 2, p - 1, p].filter((n) => n >= 0);
  });
  protected readonly checklist = [
    { id: 'senha', rotulo: 'Trocar a senha', porque: 'pelo endereço oficial: tira a chave da mão do golpista.' },
    { id: 'ti', rotulo: 'Avisar a TI', porque: 'ela derruba sessões abertas e confere se houve outro acesso.' },
    { id: 'recusar', rotulo: 'Recusar qualquer pedido novo', porque: 'até a senha ser trocada, outros podem chegar.' },
  ];
  protected readonly narracaoFadiga = computed(() => {
    const p = this.pedido();
    if (p === 0) return 'Você não está tentando entrar em nada. O celular acorda com um pedido.';
    if (p < 3) return 'Outro pedido, segundos depois. E mais um.';
    return 'Já passa das 23h. O golpista aposta que você vai aprovar só para o celular parar.';
  });

  // ---- telefone ----
  protected readonly estadoLig = signal<EstadoConversa>(iniciar([]));
  protected readonly explicaRamal = signal(false);
  protected readonly quemLiga = computed(() => texto(this.dados()?.quemLiga) || 'Rafael');
  protected readonly ramal = computed(() => texto(this.dados()?.ramal) || 'Ramal 4410 · TI Daten');
  protected readonly roteiro = computed<readonly MensagemConversa[]>(() => roteiroTelefone(this.quemLiga(), this.servico()));
  protected readonly opcoesLig = computed(() => escolhasAbertas(this.roteiro(), this.estadoLig()));
  protected readonly podeVoltarLig = computed(() => podeVoltar(this.roteiro(), this.estadoLig()));
  /** Exercício de cada cena: acertar o código, tentar entrar como golpista, resolver os pedidos, chegar ao fim da ligação. */
  readonly exercicioConcluido = computed<boolean | null>(() => {
    switch (this.cena()) {
      case 'codigo': return this.resultado() === 'certo';
      case 'vazada': return this.fase() >= 1;
      case 'fadiga': return this.fimFadiga();
      case 'telefone': return this.estadoLig().fim !== null || this.estadoLig().desfechosVistos.length > 0;
      default: return null;
    }
  });
  protected readonly pedidoNumeroVisivel = computed(() => this.estadoLig().itens.length >= 3);
  protected readonly digitouNumero = computed(() => this.estadoLig().itens.some((i) => i.tipo === 'resposta' && i.texto.includes('47')));

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.relogio) clearInterval(this.relogio);
      if (this.timer) clearTimeout(this.timer);
    });
    this.relogio = setInterval(() => {
      const antes = janelaDe(this.agora());
      const agora = Date.now();
      this.agora.set(agora);
      if (janelaDe(agora) !== antes) {
        this.anteriores.update((a) => [codigoTotp(this.conta(), antes), ...a].slice(0, 2));
      }
    }, 1000);
    effect(() => {
      this.dados();
      untracked(() => {
        this.digitado.set('');
        this.resultado.set(null);
        this.anteriores.set([]);
        this.fase.set(0);
        this.chutes.set(0);
        this.chute.set('');
        this.reiniciarFadiga();
        this.reiniciarLig();
      });
    });
  }

  protected fmt(c: string): string {
    return formatarCodigo(c);
  }

  // ---- código ----
  protected digitar(ev: Event): void {
    this.digitado.set((ev.target as HTMLInputElement).value);
    this.resultado.set(null);
  }

  protected verificar(): void {
    this.resultado.set(conferir(this.digitado(), this.conta(), this.agora()));
  }

  protected tocarCodigo(): void {
    this.usarCodigo(this.codigoAtual());
  }

  protected usarCodigo(c: string): void {
    this.digitado.set(formatarCodigo(c));
    this.resultado.set(conferir(c, this.conta(), this.agora()));
  }

  // ---- vazada ----
  protected trocarFator(v: boolean): void {
    this.comFator.set(v);
    this.fase.set(0);
    this.chutes.set(0);
    this.chute.set('');
  }

  protected entrarGolpista(): void {
    this.fase.set(1);
  }

  protected chutar(): void {
    const c = String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');
    this.chute.set(formatarCodigo(c === this.codigoAtual() ? '000000' : c));
    this.chutes.update((n) => n + 1);
  }

  // ---- fadiga ----
  protected negar(): void {
    if (this.numero() && this.numeroDigitado()) this.numeroErrado.set(true);
    this.numeroDigitado.set('');
    if (this.pedido() + 1 >= this.total()) {
      this.fimFadiga.set(true);
      return;
    }
    this.pedido.update((p) => p + 1);
  }

  protected aprovar(): void {
    if (this.numero() && !this.numeroDigitado()) {
      this.numeroErrado.set(true);
      return;
    }
    if (this.numero()) {
      // Sem a tela do golpista, qualquer número é chute: a aprovação falha, e o alerta ensina por quê.
      this.numeroErrado.set(true);
      this.numeroDigitado.set('');
      return;
    }
    this.aprovou.set(true);
  }

  protected reiniciarFadiga(): void {
    this.pedido.set(0);
    this.aprovou.set(false);
    this.fimFadiga.set(false);
    this.numeroDigitado.set('');
    this.numeroErrado.set(false);
    this.feitos.set(new Set());
  }

  protected marcar(id: string): void {
    this.feitos.update((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  // ---- telefone ----
  protected iniciaisLiga(): string {
    return (this.quemLiga()[0] ?? 'T').toUpperCase();
  }

  protected explicarRamal(): void {
    this.explicaRamal.set(true);
  }

  private agendarLig(): void {
    if (this.timer) clearTimeout(this.timer);
    const e = this.estadoLig();
    if (e.cursor === null || e.aguardando) return;
    const reduzido = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.timer = setTimeout(() => {
      this.estadoLig.set(proximo(this.roteiro(), this.estadoLig()));
      this.agendarLig();
    }, reduzido ? 200 : e.itens.length === 0 ? 400 : 1400);
  }

  protected escolherLig(n: number): void {
    this.estadoLig.set(escolher(this.roteiro(), this.estadoLig(), n));
    this.agendarLig();
  }

  protected voltarLig(): void {
    if (this.timer) clearTimeout(this.timer);
    this.estadoLig.set(voltarEscolha(this.roteiro(), this.estadoLig()));
  }

  protected reiniciarLig(): void {
    if (this.timer) clearTimeout(this.timer);
    this.explicaRamal.set(false);
    this.estadoLig.set(iniciar(this.roteiro(), undefined, this.estadoLig().desfechosVistos));
    if (this.cena() === 'telefone') this.agendarLig();
  }

  /** Para testes: completa a ligação até a próxima escolha. */
  protected pularLig(): void {
    this.estadoLig.set(avancarTudo(this.roteiro(), this.estadoLig()));
  }
}

/** Roteiro da ligação do falso suporte, com três caminhos. */
export function roteiroTelefone(quem: string, servico: string): MensagemConversa[] {
  return [
    { de: 'eles', texto: `Oi, aqui é o ${quem}, do suporte de TI. Estamos sincronizando o Authenticator do seu setor hoje.` },
    { de: 'eles', texto: `Vai aparecer agora um pedido no seu celular. É só digitar o número 47 que eu libero aqui.` },
    { de: 'sistema', texto: `Pedido do autenticador: "Entrando em ${servico}? Insira o número mostrado na tela de login."`, escolhas: [
      { texto: 'Digitar 47 no app', vai: 'digita', diz: 'Ok, digitei 47.' },
      { texto: 'Pedir nome completo e matrícula antes', vai: 'matricula', diz: 'Antes, me diz seu nome completo e sua matrícula?' },
      { texto: 'Negar o pedido, desligar e ligar para o ramal da TI na agenda interna', vai: 'desliga', acao: true },
    ] },
    { id: 'digita', de: 'eles', texto: 'Perfeito, sincronizado! Obrigado.' },
    { de: 'sistema', texto: 'Chamada encerrada', fim: { tom: 'risco', titulo: 'O golpista entrou na sua conta', texto: `O 47 estava na tela de login que ELE abriu com a sua senha (roubada antes, num phishing ou vazamento). Ao digitar, você aprovou a entrada dele. Ninguém legítimo dita número nem pede código. Avise a TI agora e troque a senha.` } },
    { id: 'matricula', de: 'eles', texto: `Claro: ${quem} Moura, matrícula 20314, ramal 4410. Pode digitar o 47? Estou com outros 30 para fazer.`, escolhas: [
      { texto: 'Digitar 47 no app', vai: 'digita', diz: 'Ok, digitei 47.' },
      { texto: 'Negar o pedido, desligar e ligar para o ramal da TI na agenda interna', vai: 'desliga', acao: true },
    ] },
    { id: 'desliga', de: 'sistema', texto: 'Pedido negado. Chamada encerrada. Ligando para o ramal da TI na agenda interna...' },
    { de: 'eles', texto: 'TI Daten, bom dia. Não, ninguém daqui ligou para você. Se apareceu um pedido, alguém tem a sua senha: vamos trocá-la agora.' },
    { de: 'sistema', texto: 'Senha trocada com a TI', fim: { tom: 'ok', titulo: 'Golpe desmontado', texto: 'Nome, matrícula e ramal na tela são fáceis de inventar ou descobrir. Você negou o pedido, encerrou a ligação e iniciou o contato por um canal que já conhecia. E o pedido revelou o principal: sua senha estava com o golpista.' } },
  ];
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}
