import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { Icone } from '../../../shared/icone';
import type { PassoGuia } from '../comum/guia';
import { lerArquivo, lerEndereco, type ArquivoLido } from './dominio';

/**
 * Cena "caixa-email": cliente de e-mail simulado. A pessoa abre mensagens, passa o mouse (ou segura o dedo) no
 * remetente para ver o endereço real e no link para ver o destino real (como a barra de status do navegador),
 * vê a extensão verdadeira dos anexos, caça os sinais de golpe e experimenta as ações (abrir o link, baixar o
 * anexo, responder, pagar, ligar, reportar) vendo a CONSEQUÊNCIA: a senha indo para o golpista, o programa
 * instalado, o fluxo certo do reporte. Tenha e-mails legítimos na caixa: a lição não é desconfiar de tudo.
 *
 * Formato dos dados:
 *
 * ```yaml
 * visual:
 *   componente: caixa-email
 *   conta: marcos@daten.com.br          # dono da caixa (padrão: voce@daten.com.br)
 *   modo: sinais                        # sinais (caçar sinais: todo toque confere, nada abre) | classificar (golpe ou legítimo?)
 *                                       # | explorar (só usar). Padrão: sinais se houver sinais, senão explorar.
 *   abrir: boleto                       # id do e-mail aberto no início (padrão: nenhum no celular, o 1º no computador)
 *   ocultarExtensoes: true              # como o Windows: mostra boleto.pdf para boleto.pdf.exe até a pessoa examinar
 *   reportarPara: seguranca@daten.com.br
 *   emails:                             # obrigatório
 *     - id: boleto
 *       nome: Assistência Técnica Norte   # nome de exibição (qualquer um escolhe qualquer nome)
 *       endereco: cobranca@daten-assistencias.com   # endereço real
 *       assunto: Boleto reparos em garantia - novembro
 *       hora: "10:12"
 *       externo: true                   # faixa "Remetente externo" (como no Outlook da empresa)
 *       legitimo: false                 # gabarito do modo classificar e da consequência padrão das ações
 *       veredito: Golpe. O domínio não é da assistência e o anexo é uma página.   # retorno ao classificar
 *       corpo:                          # parágrafos; {{id}} insere o link ou anexo com esse id
 *         - Prezado Marcos, segue o boleto dos reparos de novembro. O vencimento é hoje, após as 15h incide multa de 10%.
 *         - "{{via}}"
 *       links:
 *         - { id: via, texto: Emitir 2ª via, destino: "https://boletos.daten.com.br.pagamento-rapido.net/2291", botao: true }
 *       anexos:
 *         - { id: arq, nome: boleto_2291.pdf.html, tamanho: 38 KB }
 *       sinais:                         # o que a pessoa deve achar (modo sinais)
 *         - { tipo: remetente, explicacao: "O domínio é daten-assistencias.com: nem da Daten nem da assistência." }
 *         - { tipo: urgencia, trecho: após as 15h incide multa de 10%, explicacao: Prazo curto para você agir sem conferir. }
 *         - { tipo: link, link: via, explicacao: O dono do link é pagamento-rapido.net. }
 *         - { tipo: anexo, anexo: arq, explicacao: É .html, uma página, não um PDF. }
 *       acoes:                          # botões extras (Responder e Reportar já existem)
 *         - { rotulo: Pagar o boleto, cena: pagamento, valor: "R$ 4.870,00", beneficiario: "Conta de terceiro · Banco Digital", tom: risco, texto: O dinheiro vai para a conta do golpista. }
 *         - { rotulo: Ligar para o cadastro, cena: ligacao, numero: (92) 3622-1100, fala: "Não mandamos boleto nenhum!", tom: ok, texto: Confirmar pelo telefone do cadastro desmonta o golpe. }
 * ```
 *
 * - Tipos de sinal (rótulo padrão): remetente/dominio (Domínio falso), urgencia, autoridade, medo, recompensa,
 *   curiosidade, segredo, saudacao (Saudação genérica), link (Link divergente), encurtador, anexo (Anexo perigoso),
 *   pedido (Pedido de senha, código ou pagamento), informacao-publica, erro. `rotulo` troca o nome mostrado.
 *   Onde o sinal está: `trecho` (texto do corpo), `link`, `anexo` ou `alvo: remetente | assunto`.
 * - Cenas de ação (`cena`): login-falso, programa, reporte, resposta (use `fala` para a resposta do golpista),
 *   pagamento (`valor`, `beneficiario`), ligacao (`numero`, `fala`), resultado. Ação sem cena mostra só o retorno.
 *   Links e anexos podem apontar para uma ação (`acao: id`); sem isso, a consequência segue o `legitimo`.
 */
export interface DadosCaixaEmail {
  readonly componente?: string;
  readonly titulo?: string;
  readonly conta?: string;
  readonly modo?: 'sinais' | 'classificar' | 'explorar';
  readonly abrir?: string;
  readonly ocultarExtensoes?: boolean;
  readonly reportarPara?: string;
  /** Tutorial com cursor (abre na 1ª visita). Padrão: o do modo. false desliga; uma lista troca os passos. */
  readonly tutorial?: false | readonly PassoGuia[];
  readonly emails: readonly EmailSimulado[];
}

export interface EmailSimulado {
  readonly id: string;
  readonly nome: string;
  readonly endereco: string;
  readonly assunto: string;
  readonly hora?: string;
  readonly previa?: string;
  readonly externo?: boolean;
  readonly lido?: boolean;
  readonly legitimo?: boolean;
  readonly veredito?: string;
  readonly corpo?: readonly string[];
  readonly links?: readonly LinkEmail[];
  readonly anexos?: readonly AnexoEmail[];
  readonly sinais?: readonly SinalEmail[];
  readonly acoes?: readonly AcaoEmail[];
}

export interface LinkEmail {
  readonly id: string;
  readonly texto: string;
  readonly destino: string;
  readonly botao?: boolean;
  readonly acao?: string;
  /** Marca que a página falsa imita (padrão: deduzida do texto). */
  readonly marca?: string;
}

export interface AnexoEmail {
  readonly id: string;
  readonly nome: string;
  readonly tamanho?: string;
  readonly acao?: string;
}

export interface SinalEmail {
  readonly tipo: string;
  readonly explicacao: string;
  readonly rotulo?: string;
  readonly trecho?: string;
  readonly link?: string;
  readonly anexo?: string;
  readonly alvo?: 'remetente' | 'assunto';
}

export type CenaAcao = 'login-falso' | 'programa' | 'reporte' | 'resposta' | 'pagamento' | 'ligacao' | 'resultado';

export interface AcaoEmail {
  readonly id?: string;
  readonly rotulo: string;
  readonly cena?: CenaAcao;
  readonly tom?: 'risco' | 'ok' | 'aviso';
  readonly titulo?: string;
  readonly texto?: string;
  readonly numero?: string;
  readonly fala?: string;
  readonly valor?: string;
  readonly beneficiario?: string;
  /** Linhas do aviso à TI (cena reporte). */
  readonly aviso?: readonly string[];
}

const ROTULOS_SINAL: Readonly<Record<string, string>> = {
  remetente: 'Domínio falso', dominio: 'Domínio falso', urgencia: 'Urgência', autoridade: 'Autoridade', medo: 'Medo',
  recompensa: 'Recompensa', curiosidade: 'Curiosidade', segredo: 'Pedido de segredo', saudacao: 'Saudação genérica',
  link: 'Link divergente', encurtador: 'Link encurtado', anexo: 'Anexo perigoso', pedido: 'Pedido de senha, código ou pagamento',
  'informacao-publica': 'Informação pública', erro: 'Erro de português',
};

type Alvo = { tipo: 'remetente' } | { tipo: 'assunto' } | { tipo: 'trecho'; p: number; s: number } | { tipo: 'link'; id: string } | { tipo: 'anexo'; id: string };

interface Segmento {
  readonly tipo: 'texto' | 'link' | 'anexo';
  readonly texto: string;
  readonly sinal: number;
  readonly link?: LinkEmail;
  readonly s: number;
}

interface CenaAberta {
  readonly cena: CenaAcao;
  readonly acao: AcaoEmail;
  readonly destino?: string;
  readonly arquivo?: ArquivoLido;
  /** Marca que a página falsa imita. */
  readonly marca?: string;
  /** 0 = antes de agir; 1 = depois (a consequência aparece). */
  readonly fase: number;
}

const CORES = ['var(--d-qualidade)', 'var(--d-logistica)', 'var(--d-tecnologia)', 'var(--d-comercial)', 'var(--d-financeiro)', 'var(--d-producao)', 'var(--d-rh)'];

@Component({
  selector: 'td-vz-caixa-email',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz cx" #raiz [attr.aria-label]="'Caixa de e-mail simulada de ' + conta()">
      <div class="vz-cab cx-cab">
        <span class="cx-logo" aria-hidden="true"><td-icone nome="mail" [tamanho]="16" /></span>
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="cx-conta">{{ conta() }}</span>
        <span class="cx-cab-dir">
          @if (modo() === 'sinais') {
            <span class="vz-chip" [class.ok]="todosAchados()" aria-live="polite">
              <td-icone nome="search" [tamanho]="13" /> Sinais {{ achadosTotal() }}/{{ sinaisTotal() }}
            </span>
          }
          @if (modo() === 'classificar') {
            <span class="vz-chip" [class.ok]="classificadosCertos() === emails().length" aria-live="polite">
              <td-icone nome="check" [tamanho]="13" /> {{ classificadosCertos() }}/{{ emails().length }} certos
            </span>
          }
        </span>
      </div>

      <div class="cx-app" [class.lendo]="aberto()">
        <div class="cx-lista" role="list" aria-label="Mensagens">
          <div class="cx-lista-cab">Caixa de entrada <span class="cx-nao-lidos">{{ naoLidos() }}</span></div>
          @for (e of emails(); track e.id) {
            <div role="listitem">
              <button type="button" class="cx-item" [attr.data-email]="e.id" [class.on]="e.id === abertoId()" [class.nao-lido]="!lidos().has(e.id)" (click)="abrir(e.id)"
                [attr.aria-current]="e.id === abertoId() ? 'true' : null">
                <span class="cx-av" [style.background]="cor(e.nome)" aria-hidden="true">{{ iniciais(e.nome) }}</span>
                <span class="cx-item-txt">
                  <span class="cx-item-l1"><span class="cx-item-nome">{{ e.nome }}</span><span class="cx-item-hora">{{ e.hora }}</span></span>
                  <span class="cx-item-assunto">{{ e.assunto }}</span>
                  <span class="cx-item-previa">{{ previa(e) }}</span>
                </span>
                @if (classificacao()[e.id]; as c) {
                  <span class="cx-item-selo" [class.ok]="c.certo" [attr.aria-label]="c.certo ? 'Classificado certo' : 'Classificado errado'">
                    <td-icone [nome]="c.certo ? 'check' : 'x'" [tamanho]="12" />
                  </span>
                } @else if (modo() === 'sinais' && sinaisDe(e).length > 0 && achadosDe(e.id) === sinaisDe(e).length) {
                  <span class="cx-item-selo ok" aria-label="Todos os sinais encontrados"><td-icone nome="check" [tamanho]="12" /></span>
                }
              </button>
            </div>
          }
        </div>

        <div class="cx-leitura" [class.em-cena]="!!cena()">
          @if (email(); as e) {
            <div class="cx-barra">
              <button type="button" class="cx-voltar" (click)="fechar()" aria-label="Voltar para a caixa de entrada"><td-icone nome="arrow-left" [tamanho]="16" /></button>
              <button type="button" class="cx-bt" (click)="agir(acaoResponder())"><td-icone nome="reply" [tamanho]="15" /> Responder</button>
              @for (a of acoesExtras(); track $index) {
                <button type="button" class="cx-bt" (click)="agir(a)">{{ a.rotulo }}</button>
              }
              <button type="button" class="cx-bt cx-bt-reportar" (click)="agir(acaoReportar())"><td-icone nome="flag" [tamanho]="15" /> Reportar phishing</button>
            </div>

            <div class="cx-msg">
              <h3 class="cx-assunto">
                <span class="cx-alvo" [class.achado]="sinalAchadoEm({ tipo: 'assunto' })" [attr.data-sinal]="idSinal({ tipo: 'assunto' })" [attr.role]="examinar() ? 'button' : null"
                  [attr.tabindex]="examinar() ? 0 : null" (click)="tocar({ tipo: 'assunto' })" (keydown.enter)="tocar({ tipo: 'assunto' })"
                  (keydown.space)="$event.preventDefault(); tocar({ tipo: 'assunto' })">{{ e.assunto }}</span>
                @if (numeroSinal({ tipo: 'assunto' }); as n) { <span class="cx-num">{{ n }}</span> }
              </h3>

              @if (e.externo) {
                <div class="cx-externo"><td-icone nome="alert-triangle" [tamanho]="14" /> Remetente externo: esta mensagem veio de fora da Daten.</div>
              }

              <div class="cx-de">
                <span class="cx-av cx-av-g" [style.background]="cor(e.nome)" aria-hidden="true">{{ iniciais(e.nome) }}</span>
                <div class="cx-de-txt">
                  <button type="button" class="cx-remetente cx-alvo" [class.achado]="sinalAchadoEm({ tipo: 'remetente' })" [attr.data-sinal]="idSinal({ tipo: 'remetente' })"
                    (mouseenter)="verRemetente.set(true)" (focus)="verRemetente.set(true)" (click)="tocar({ tipo: 'remetente' })"
                    [attr.aria-label]="e.nome + ', endereço ' + e.endereco" [attr.aria-expanded]="verRemetente()">
                    {{ e.nome }}
                    @if (numeroSinal({ tipo: 'remetente' }); as n) { <span class="cx-num">{{ n }}</span> }
                  </button>
                  @if (verRemetente()) {
                    <span class="cx-endereco">&lt;{{ remetenteLido().usuario }}<span class="cx-deco">{{ remetenteLido().decoracao }}</span><b class="cx-dono" [class.risco]="!e.legitimo">{{ remetenteLido().dono }}</b>&gt;</span>
                  } @else {
                    <span class="cx-endereco cx-oculto">toque ou passe o mouse no nome para ver o endereço</span>
                  }
                  <span class="cx-para">Para: {{ conta() }} · {{ e.hora }}</span>
                </div>
              </div>

              <div class="cx-corpo">
                @for (p of corpo(); track $index; let pi = $index) {
                  <p>
                    @for (s of p; track $index) {
                      @switch (s.tipo) {
                        @case ('link') {
                          @if (s.link; as l) {
                            <a href="#" class="cx-link cx-alvo" [class.cx-botao]="l.botao" [class.achado]="sinalAchadoEm({ tipo: 'link', id: l.id })" [attr.data-sinal]="idSinal({ tipo: 'link', id: l.id })"
                              (mouseenter)="statusLink.set(l.destino)" (mouseleave)="statusLink.set(null)" (focus)="statusLink.set(l.destino)" (blur)="statusLink.set(null)"
                              (pointerdown)="inicioToque($event, l.destino)" (pointerup)="fimToque()" (pointercancel)="fimToque()" (contextmenu)="$event.preventDefault()"
                              (click)="$event.preventDefault(); clicarLink(l)">{{ l.texto }}</a>
                            @if (numeroSinal({ tipo: 'link', id: l.id }); as n) { <span class="cx-num">{{ n }}</span> }
                          }
                        }
                        @default {
                          <span class="cx-trecho" [class.cx-alvo]="examinar()" [attr.data-sinal]="s.sinal >= 0 ? s.sinal : null" [class.achado]="s.sinal >= 0 && achados().has(e.id + ':' + s.sinal)"
                            [attr.role]="examinar() ? 'button' : null" [attr.tabindex]="examinar() ? 0 : null"
                            (click)="tocar({ tipo: 'trecho', p: pi, s: s.s })" (keydown.enter)="tocar({ tipo: 'trecho', p: pi, s: s.s })"
                            (keydown.space)="$event.preventDefault(); tocar({ tipo: 'trecho', p: pi, s: s.s })">{{ s.texto }}</span>
                          @if (s.sinal >= 0 && achados().has(e.id + ':' + s.sinal)) { <span class="cx-num">{{ numeroDoIndice(s.sinal) }}</span> }
                        }
                      }
                    }
                  </p>
                }
              </div>

              @if (anexos().length > 0) {
                <div class="cx-anexos" role="list" aria-label="Anexos">
                  @for (a of anexos(); track a.id) {
                    <div role="listitem" class="cx-anexo-w">
                      <button type="button" class="cx-anexo cx-alvo" [class.achado]="sinalAchadoEm({ tipo: 'anexo', id: a.id })" [attr.data-sinal]="idSinal({ tipo: 'anexo', id: a.id })" [attr.data-risco]="a.mostrarReal ? a.arquivo.risco : null"
                        (click)="clicarAnexo(a.id)" [attr.aria-label]="'Anexo ' + a.mostrado + (a.tamanho ? ', ' + a.tamanho : '')">
                        <span class="cx-anexo-ic" [attr.data-ext]="a.extIcone">{{ a.extIcone.toUpperCase() }}</span>
                        <span class="cx-anexo-txt"><span class="cx-anexo-nome">{{ a.mostrado }}</span><span class="cx-anexo-tam">{{ a.tamanho }}</span></span>
                        @if (numeroSinal({ tipo: 'anexo', id: a.id }); as n) { <span class="cx-num">{{ n }}</span> }
                      </button>
                    </div>
                  }
                  @if (ocultarExtensoes()) {
                    <label class="cx-ext"><input type="checkbox" [checked]="mostrarExtensoes()" (change)="mostrarExtensoes.set(!mostrarExtensoes())" /> Mostrar extensões dos arquivos</label>
                  }
                </div>
              }

              @if (modo() === 'classificar') {
                <div class="cx-classificar" role="group" aria-label="Classifique este e-mail">
                  @if (classificacao()[e.id]; as c) {
                    <div class="vz-explica" [class.ok]="c.certo" [class.risco]="!c.certo" aria-live="polite">
                      <strong>{{ c.certo ? 'Isso.' : 'Não.' }} {{ e.legitimo ? 'É legítimo.' : 'É golpe.' }}</strong> {{ e.veredito }}
                    </div>
                  } @else {
                    <span class="cx-pergunta">Este e-mail é:</span>
                    <button type="button" class="btn btn-sm" (click)="classificar(false)"><td-icone nome="alert-triangle" [tamanho]="14" /> Golpe</button>
                    <button type="button" class="btn btn-sm" (click)="classificar(true)"><td-icone nome="check" [tamanho]="14" /> Legítimo</button>
                  }
                </div>
              }

              @if (retorno(); as r) {
                <div class="vz-explica" [class.ok]="r.tom === 'ok'" [class.risco]="r.tom === 'risco'" [class.aviso]="r.tom === 'aviso'" aria-live="polite">
                  @if (r.rotulo) { <strong>{{ r.rotulo }}.</strong> } {{ r.texto }}
                </div>
              }
              @if (modo() === 'sinais' && sinaisDe(e).length > 0) {
                <div class="cx-progresso">
                  @if (achadosDe(e.id) === sinaisDe(e).length) {
                    <span class="vz-chip ok"><td-icone nome="check" [tamanho]="13" /> {{ sinaisDe(e).length === 1 ? 'Você achou o sinal deste e-mail.' : 'Você achou os ' + sinaisDe(e).length + ' sinais deste e-mail.' }}</span>
                  } @else {
                    <span class="cx-falta">{{ sinaisDe(e).length - achadosDe(e.id) }} {{ sinaisDe(e).length - achadosDe(e.id) === 1 ? 'sinal ainda escondido' : 'sinais ainda escondidos' }}</span>
                    @if (tentativas() >= 3) { <button type="button" class="btn btn-sm btn-quiet" (click)="revelar()">Mostrar os que faltam</button> }
                  }
                </div>
              }
            </div>

            <div class="cx-status" [class.on]="statusLink()" aria-live="polite">
              @if (statusLido(); as s) {
                <td-icone nome="link" [tamanho]="13" />
                <span class="cx-status-url">{{ s.protocolo }}{{ s.usuario }}<span class="cx-deco">{{ s.decoracao }}</span><b class="cx-dono">{{ s.dono }}</b>{{ s.porta }}<span class="cx-deco">{{ s.caminho }}</span></span>
                <span class="cx-status-dono">dono: <b>{{ s.dono }}</b></span>
              }
            </div>

            @if (cena(); as c) {
              <div class="cx-cena" role="dialog" aria-modal="false" [attr.aria-label]="c.acao.titulo || c.acao.rotulo">
                <div class="cx-cena-cab">
                  <button type="button" class="cx-voltar on" (click)="fecharCena()" aria-label="Voltar ao e-mail"><td-icone nome="arrow-left" [tamanho]="16" /></button>
                  <span>{{ c.acao.rotulo }}</span>
                </div>
                <div class="cx-cena-corpo">
                  @switch (c.cena) {
                    @case ('login-falso') {
                      <div class="cx-nav">
                        <div class="cx-nav-barra">
                          <td-icone nome="lock" [tamanho]="13" />
                          @if (lerDestino(c.destino); as d) {
                            <span class="cx-nav-url">{{ d.protocolo }}<span class="cx-deco">{{ d.decoracao }}</span><b class="cx-dono risco">{{ d.dono }}</b><span class="cx-deco">{{ d.caminho }}</span></span>
                          }
                        </div>
                        <div class="cx-pagina">
                          @if (c.fase === 0) {
                            <div class="cx-login">
                              <div class="cx-login-marca">{{ marca(c) }}</div>
                              <div class="cx-login-tit">Entrar</div>
                              <div class="cx-campo">{{ conta() }}</div>
                              <div class="cx-campo cx-campo-senha">••••••••••• <span class="cx-simulada">senha simulada</span></div>
                              <button type="button" class="btn btn-primary btn-sm" (click)="avancarCena()">Entrar</button>
                            </div>
                          } @else {
                            <div class="cx-roubo">
                              <div class="cx-login cx-login-erro">
                                <div class="cx-login-marca">{{ marca(c) }}</div>
                                <div class="cx-erro"><td-icone nome="alert-triangle" [tamanho]="14" /> Erro inesperado. Tente novamente mais tarde.</div>
                              </div>
                              <div class="cx-trajeto" aria-hidden="true"><span class="cx-pacote"><td-icone nome="key" [tamanho]="12" /> {{ conta() }} · •••••••</span></div>
                              <div class="cx-golpista">
                                <span class="cx-golpista-ic"><td-icone nome="skull" [tamanho]="18" /></span>
                                <span><b>Servidor de {{ donoDestino(c.destino) }}</b><br />recebeu: {{ conta() }} + senha</span>
                              </div>
                            </div>
                          }
                        </div>
                      </div>
                    }
                    @case ('programa') {
                      <div class="cx-janela">
                        <div class="cx-janela-cab"><span class="cx-anexo-ic" [attr.data-ext]="c.arquivo?.extensao">{{ (c.arquivo?.extensao || '').toUpperCase() }}</span> {{ c.arquivo?.nome }}</div>
                        @if (c.fase === 0) {
                          @if (c.arquivo?.risco === 'macro') {
                            <div class="cx-macro"><b>AVISO DE SEGURANÇA</b> As macros foram desabilitadas. <button type="button" class="btn btn-sm" (click)="avancarCena()">Habilitar conteúdo</button></div>
                            <div class="cx-doc-borrado" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
                          } @else {
                            <div class="cx-abrir">
                              <p>Você vai abrir <b>{{ c.arquivo?.nome }}</b>.</p>
                              <p class="cx-tipo-real">Tipo real: <b>{{ descricaoRisco(c.arquivo) }}</b></p>
                              <button type="button" class="btn btn-sm" (click)="avancarCena()">Abrir mesmo assim</button>
                            </div>
                          }
                        } @else {
                          <div class="cx-console" aria-hidden="true">
                            <span>C:\\Users\\{{ usuario() }}\\AppData\\Local\\Temp&gt; svc_update.exe /silent</span>
                            <span>baixando módulo de acesso remoto... ok</span>
                            <span>conectando a {{ servidorGolpista() }}:443... conectado</span>
                          </div>
                          <div class="cx-golpista">
                            <span class="cx-golpista-ic"><td-icone nome="skull" [tamanho]="18" /></span>
                            <span><b>{{ servidorGolpista() }}</b><br />controla o seu notebook: arquivos, teclas, rede</span>
                          </div>
                        }
                      </div>
                    }
                    @case ('reporte') {
                      <div class="cx-compor">
                        <div class="cx-compor-l"><span>Para</span><b>{{ reportarPara() }}</b></div>
                        <div class="cx-compor-l"><span>Assunto</span>Suspeita de phishing: {{ e.assunto }}</div>
                        <div class="cx-compor-l"><span>Anexo</span><span class="cx-eml"><td-icone nome="paperclip" [tamanho]="13" /> {{ e.assunto }}.eml</span></div>
                        <div class="cx-compor-corpo">
                          @for (l of linhasAviso(c); track $index) { <span>{{ l }}</span> }
                        </div>
                        @if (c.fase === 0) {
                          <button type="button" class="btn btn-primary btn-sm" (click)="avancarCena()">Enviar à TI</button>
                        } @else {
                          <ol class="cx-ti">
                            @if (e.legitimo) {
                              <li [style.--i]="0"><td-icone nome="search" [tamanho]="14" /> A TI analisa os cabeçalhos e o domínio {{ remetenteLido().dono }}.</li>
                              <li [style.--i]="1"><td-icone nome="check-circle" [tamanho]="14" /> Resposta: é legítimo. Obrigado por conferir: reportar na dúvida nunca é erro.</li>
                            } @else {
                              <li [style.--i]="0"><td-icone nome="shield-check" [tamanho]="14" /> Domínio {{ remetenteLido().dono }} bloqueado para toda a Daten.</li>
                              <li [style.--i]="1"><td-icone nome="mail" [tamanho]="14" /> A mesma mensagem é retirada das caixas dos colegas que ainda não abriram.</li>
                              <li [style.--i]="2"><td-icone nome="users" [tamanho]="14" /> A TI confere quem clicou e atende essas pessoas antes do estrago.</li>
                            }
                          </ol>
                        }
                      </div>
                    }
                    @case ('resposta') {
                      <div class="cx-compor">
                        <div class="cx-compor-l"><span>Para</span><b class="cx-dono" [class.risco]="!e.legitimo">{{ e.endereco }}</b></div>
                        <div class="cx-compor-l"><span>Assunto</span>RE: {{ e.assunto }}</div>
                        <div class="cx-compor-corpo"><span>Olá, isso é verdade mesmo?</span></div>
                        @if (c.fase === 0) {
                          <button type="button" class="btn btn-primary btn-sm" (click)="avancarCena()">Enviar</button>
                        } @else {
                          <div class="cx-chegou">
                            <span class="cx-av" [style.background]="cor(e.nome)" aria-hidden="true">{{ iniciais(e.nome) }}</span>
                            <span><b>{{ e.endereco }}</b><br />{{ c.acao.fala || (e.legitimo ? 'Sim, pode seguir.' : 'Sim, é verdade. Por favor, resolva hoje mesmo.') }}</span>
                          </div>
                        }
                      </div>
                    }
                    @case ('pagamento') {
                      <div class="cx-pag">
                        <div class="cx-pag-l"><span>Valor</span><b>{{ c.acao.valor || 'R$ 0,00' }}</b></div>
                        <div class="cx-pag-l"><span>Beneficiário</span><b [class.cx-risco-txt]="c.acao.tom === 'risco'">{{ c.acao.beneficiario || 'não informado' }}</b></div>
                        @if (c.fase === 0) {
                          <button type="button" class="btn btn-primary btn-sm" (click)="avancarCena()">Confirmar pagamento</button>
                        } @else {
                          <div class="cx-trajeto" aria-hidden="true"><span class="cx-pacote dinheiro">R$ {{ c.acao.valor || '' }}</span></div>
                          <div class="cx-golpista">
                            <span class="cx-golpista-ic"><td-icone nome="skull" [tamanho]="18" /></span>
                            <span><b>{{ c.acao.beneficiario || 'Conta de terceiro' }}</b><br />o dinheiro sai da Daten em segundos</span>
                          </div>
                        }
                      </div>
                    }
                    @case ('ligacao') {
                      <div class="cx-lig">
                        <span class="cx-lig-ic" [class.ok]="c.acao.tom === 'ok'"><td-icone nome="phone" [tamanho]="20" /></span>
                        <div class="cx-lig-num">{{ c.acao.numero }}</div>
                        @if (c.fase === 0) {
                          <button type="button" class="btn btn-primary btn-sm" (click)="avancarCena()">Ligar</button>
                        } @else {
                          <div class="cx-fala">“{{ c.acao.fala }}”</div>
                        }
                      </div>
                    }
                  }
                  @if (c.fase > 0 || c.cena === 'resultado') {
                    <div class="vz-explica cx-consequencia" [class.ok]="c.acao.tom === 'ok'" [class.risco]="c.acao.tom === 'risco'" [class.aviso]="c.acao.tom === 'aviso'" aria-live="polite">
                      @if (c.acao.titulo) { <strong>{{ c.acao.titulo }}.</strong> } {{ c.acao.texto }}
                    </div>
                  }
                </div>
              </div>
            }
          } @else {
            <div class="cx-vazio"><td-icone nome="mail" [tamanho]="28" /><span>Escolha uma mensagem para ler.</span></div>
          }
        </div>
      </div>
    </figure>
  `,
  styles: `
    .cx-cab { gap: 8px; }
    .cx-logo { width: 26px; height: 26px; border-radius: 7px; display: grid; place-items: center; background: var(--accent); color: var(--on-accent); }
    .cx-conta { color: var(--ink-3); font-size: var(--t-12); }
    .cx-cab-dir { margin-left: auto; display: flex; gap: 6px; }
    .cx-app { display: grid; grid-template-columns: minmax(220px, 34%) 1fr; min-height: 440px; background: var(--surface); position: relative; }
    .cx-lista { border-right: 1px solid var(--line); overflow: auto; max-height: 620px; background: var(--surface); }
    .cx-lista-cab { padding: 10px 14px; font-size: var(--t-12); font-weight: 600; color: var(--ink-2); display: flex; gap: 6px; align-items: center; border-bottom: 1px solid var(--line); }
    .cx-nao-lidos { background: var(--accent); color: var(--on-accent); border-radius: 999px; padding: 0 7px; font-size: 11px; }
    .cx-item { display: flex; gap: 10px; width: 100%; text-align: left; border: 0; border-bottom: 1px solid var(--line); background: transparent; padding: 10px 12px; cursor: pointer; font: inherit; color: var(--ink); position: relative; align-items: flex-start; }
    .cx-item:hover { background: var(--surface-2); }
    .cx-item.on { background: var(--accent-soft); }
    .cx-item.nao-lido::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: var(--accent); }
    .cx-item:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
    .cx-av { flex: none; width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; color: #fff; font-size: 12px; font-weight: 700; }
    .cx-av-g { width: 40px; height: 40px; font-size: 14px; }
    .cx-item-txt { display: flex; flex-direction: column; min-width: 0; flex: 1; gap: 1px; }
    .cx-item-l1 { display: flex; justify-content: space-between; gap: 8px; }
    .cx-item-nome { font-size: var(--t-13); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .cx-item.nao-lido .cx-item-nome, .cx-item.nao-lido .cx-item-assunto { font-weight: 700; }
    .cx-item-hora { font-size: 11.5px; color: var(--ink-3); flex: none; }
    .cx-item-assunto { font-size: var(--t-13); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .cx-item-previa { font-size: var(--t-12); color: var(--ink-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .cx-item-selo { flex: none; width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; background: var(--risk); color: #fff; margin-top: 6px; }
    .cx-item-selo.ok { background: var(--ok); }
    .cx-leitura { position: relative; display: flex; flex-direction: column; min-width: 0; }
    .cx-barra { display: flex; gap: 6px; padding: 8px 12px; border-bottom: 1px solid var(--line); flex-wrap: wrap; align-items: center; }
    .cx-bt { display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--line); background: var(--surface); color: var(--ink-2); border-radius: 8px; padding: 6px 10px; font: inherit; font-size: var(--t-12); font-weight: 600; cursor: pointer; }
    .cx-bt:hover { background: var(--surface-2); color: var(--ink); }
    .cx-bt:focus-visible, .cx-voltar:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    .cx-bt-reportar { margin-left: auto; color: var(--risk-ink); border-color: color-mix(in srgb, var(--risk) 35%, transparent); }
    .cx-voltar { display: none; border: 0; background: transparent; color: var(--ink-2); width: 34px; height: 34px; border-radius: 8px; cursor: pointer; place-items: center; }
    .cx-voltar.on { display: inline-grid; }
    .cx-msg { padding: 16px 18px 12px; flex: 1; }
    .cx-assunto { font-size: var(--t-20); line-height: 1.3; margin: 0 0 10px; font-weight: 650; }
    .cx-externo { display: flex; gap: 8px; align-items: center; background: var(--warn-soft); color: var(--warn-ink); border-radius: 8px; padding: 6px 10px; font-size: var(--t-12); font-weight: 600; margin-bottom: 10px; }
    .cx-de { display: flex; gap: 10px; align-items: flex-start; margin-bottom: 14px; }
    .cx-de-txt { display: flex; flex-direction: column; min-width: 0; gap: 1px; }
    .cx-remetente { border: 0; background: transparent; font: inherit; font-weight: 700; color: var(--ink); padding: 0; cursor: pointer; text-align: left; display: inline-flex; gap: 6px; align-items: center; }
    .cx-remetente:hover, .cx-remetente:focus-visible { text-decoration: underline dotted; outline: none; }
    .cx-endereco { font-family: var(--f-mono); font-size: 12.5px; color: var(--ink-2); word-break: break-all; }
    .cx-oculto { font-family: var(--f-ui); color: var(--ink-3); font-style: italic; }
    .cx-deco { color: var(--ink-3); }
    .cx-dono { color: var(--ink); background: var(--accent-soft); border-radius: 4px; padding: 0 2px; }
    .cx-dono.risco { background: var(--risk-soft); color: var(--risk-ink); }
    .cx-para { font-size: var(--t-12); color: var(--ink-3); }
    .cx-corpo { font-size: var(--t-14); line-height: 1.6; color: var(--ink); }
    .cx-corpo p { margin: 0 0 10px; }
    .cx-trecho { border-radius: 4px; }
    .cx-alvo { cursor: pointer; border-radius: 4px; transition: background var(--dur-fast); }
    .cx-trecho.cx-alvo:hover, .cx-trecho.cx-alvo:focus-visible { background: var(--surface-2); outline: none; }
    .cx-alvo.achado { background: var(--risk-soft); box-shadow: 0 0 0 2px var(--risk); }
    .cx-link { color: var(--accent-ink); text-decoration: underline; }
    .cx-link:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .cx-botao { display: inline-block; text-decoration: none; background: var(--accent); color: var(--on-accent); padding: 8px 16px; border-radius: 8px; font-weight: 600; }
    .cx-botao.achado { background: var(--risk); color: #fff; }
    .cx-num { display: inline-grid; place-items: center; min-width: 18px; height: 18px; border-radius: 9px; background: var(--risk); color: #fff; font-size: 11px; font-weight: 700; margin: 0 3px; vertical-align: 2px; font-family: var(--f-ui); }
    .cx-anexos { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 6px 0 12px; }
    .cx-anexo { display: flex; gap: 8px; align-items: center; border: 1px solid var(--line-strong); background: var(--surface); border-radius: 10px; padding: 6px 10px 6px 6px; font: inherit; color: var(--ink); cursor: pointer; text-align: left; }
    .cx-anexo:hover { background: var(--surface-2); }
    .cx-anexo:focus-visible { outline: 2px solid var(--accent); }
    .cx-anexo[data-risco="programa"], .cx-anexo[data-risco="pagina"], .cx-anexo[data-risco="macro"], .cx-anexo[data-risco="disco"] { border-color: var(--risk); }
    .cx-anexo-ic { width: 30px; height: 34px; border-radius: 4px; display: grid; place-items: center; font-size: 9px; font-weight: 800; color: #fff; background: var(--ink-3); flex: none; letter-spacing: .02em; }
    .cx-anexo-ic[data-ext="pdf"] { background: #D93025; }
    .cx-anexo-ic[data-ext="xlsx"], .cx-anexo-ic[data-ext="xlsm"], .cx-anexo-ic[data-ext="csv"] { background: #1E7E45; }
    .cx-anexo-ic[data-ext="docx"], .cx-anexo-ic[data-ext="docm"], .cx-anexo-ic[data-ext="doc"] { background: #2B5CC2; }
    .cx-anexo-ic[data-ext="exe"], .cx-anexo-ic[data-ext="html"], .cx-anexo-ic[data-ext="htm"], .cx-anexo-ic[data-ext="iso"], .cx-anexo-ic[data-ext="js"] { background: var(--risk); }
    .cx-anexo-ic[data-ext="zip"] { background: #8A6A26; }
    .cx-anexo-ic[data-ext="xml"], .cx-anexo-ic[data-ext="jpg"], .cx-anexo-ic[data-ext="png"] { background: var(--info); }
    .cx-anexo-txt { display: flex; flex-direction: column; min-width: 0; }
    .cx-anexo-nome { font-size: var(--t-13); font-weight: 600; word-break: break-all; }
    .cx-anexo-tam { font-size: 11.5px; color: var(--ink-3); }
    .cx-ext { font-size: var(--t-12); color: var(--ink-2); display: inline-flex; gap: 6px; align-items: center; cursor: pointer; }
    .cx-classificar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-top: 8px; }
    .cx-classificar .vz-explica { margin: 0; flex: 1 1 100%; }
    .cx-pergunta { font-weight: 600; font-size: var(--t-13); }
    .cx-msg .vz-explica { margin: 10px 0 0; }
    .cx-progresso { display: flex; gap: 8px; align-items: center; margin-top: 10px; flex-wrap: wrap; }
    .cx-falta { font-size: var(--t-12); color: var(--ink-3); }
    .cx-status {
      position: sticky; bottom: 0; display: flex; gap: 8px; align-items: center; min-height: 30px; padding: 5px 10px;
      font-size: 12px; background: var(--surface-2); border-top: 1px solid var(--line); color: var(--ink-2); flex-wrap: wrap;
      opacity: 0; transition: opacity var(--dur-fast);
    }
    .cx-status.on { opacity: 1; }
    .cx-status-url { font-family: var(--f-mono); word-break: break-all; flex: 1; min-width: 0; }
    .cx-status-dono { font-size: 11.5px; }
    .cx-vazio { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; color: var(--ink-3); flex: 1; padding: 40px; }
    /* A cena ocupa o lugar do e-mail no fluxo: o card cresce até caber tudo, sem rolagem interna nem corte. */
    .cx-leitura.em-cena > :not(.cx-cena) { display: none; }
    .cx-cena { flex: 1; background: var(--surface); display: flex; flex-direction: column; animation: vz-surge var(--dur-slow) var(--ease); }
    .cx-cena-cab { display: flex; gap: 8px; align-items: center; padding: 8px 12px; border-bottom: 1px solid var(--line); font-weight: 600; font-size: var(--t-13); }
    .cx-cena-corpo { padding: 14px; display: flex; flex-direction: column; gap: 12px; }
    .cx-nav { border: 1px solid var(--line-strong); border-radius: 10px; overflow: hidden; }
    .cx-nav-barra { display: flex; gap: 6px; align-items: center; padding: 7px 10px; background: var(--surface-2); border-bottom: 1px solid var(--line); color: var(--ok-ink); }
    .cx-nav-url { font-family: var(--f-mono); font-size: 12px; color: var(--ink-2); word-break: break-all; }
    .cx-pagina { padding: 18px; background: var(--surface-2); }
    .cx-login { max-width: 300px; margin: 0 auto; background: var(--surface); border-radius: 8px; padding: 18px; box-shadow: var(--shadow-2); display: flex; flex-direction: column; gap: 10px; }
    .cx-login-marca { font-weight: 700; font-size: var(--t-14); color: var(--ink-2); display: flex; gap: 6px; align-items: center; }
    .cx-login-tit { font-size: var(--t-20); font-weight: 650; }
    .cx-campo { border: 0; border-bottom: 1.5px solid var(--line-strong); padding: 6px 2px; font-size: var(--t-13); color: var(--ink); display: flex; justify-content: space-between; }
    .cx-campo-senha { letter-spacing: .1em; }
    .cx-simulada { letter-spacing: 0; font-size: 11px; color: var(--ink-3); }
    .cx-roubo { display: grid; gap: 10px; }
    .cx-erro { color: var(--risk-ink); font-size: var(--t-13); display: flex; gap: 6px; align-items: center; }
    .cx-trajeto { position: relative; height: 34px; border-left: 2px dashed var(--risk); margin-left: 50%; }
    .cx-pacote { position: absolute; left: 10px; top: 0; white-space: nowrap; font-size: 11.5px; font-weight: 700; background: var(--risk-soft); color: var(--risk-ink); border: 1.5px solid var(--risk); border-radius: 999px; padding: 2px 8px; display: inline-flex; gap: 5px; align-items: center; animation: cx-desce 1.2s var(--ease) both; }
    @keyframes cx-desce { from { transform: translateY(-14px); opacity: 0; } to { transform: translateY(8px); opacity: 1; } }
    .cx-golpista { display: flex; gap: 10px; align-items: center; padding: 10px 12px; border-radius: 10px; background: var(--risk-soft); border: 1.5px solid var(--risk); color: var(--ink); font-size: var(--t-13); animation: vz-surge var(--dur-slow) var(--ease) .9s both; }
    .cx-golpista-ic { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: var(--risk); color: #fff; flex: none; }
    .cx-janela { border: 1px solid var(--line-strong); border-radius: 10px; overflow: hidden; display: flex; flex-direction: column; gap: 0; }
    .cx-janela-cab { display: flex; gap: 8px; align-items: center; padding: 6px 10px; background: var(--surface-2); font-size: var(--t-12); font-weight: 600; }
    .cx-janela-cab .cx-anexo-ic { width: 22px; height: 24px; font-size: 7px; }
    .cx-macro { background: #FFF4CE; color: #5C4400; padding: 8px 12px; font-size: var(--t-12); display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .cx-doc-borrado { padding: 16px; display: grid; gap: 8px; }
    .cx-doc-borrado span { height: 10px; border-radius: 4px; background: var(--surface-3); filter: blur(1.5px); }
    .cx-doc-borrado span:nth-child(2) { width: 80%; } .cx-doc-borrado span:nth-child(4) { width: 60%; }
    .cx-abrir { padding: 14px; font-size: var(--t-13); }
    .cx-abrir p { margin: 0 0 8px; }
    .cx-tipo-real b { color: var(--risk-ink); }
    .cx-console { background: #0B0D10; color: #C8D0DA; font-family: var(--f-mono); font-size: 11.5px; padding: 12px; display: flex; flex-direction: column; gap: 4px; }
    .cx-console span { animation: vz-surge .3s var(--ease) both; word-break: break-all; }
    .cx-console span:nth-child(2) { animation-delay: .4s; } .cx-console span:nth-child(3) { animation-delay: .8s; }
    .cx-janela .cx-golpista { margin: 10px; }
    .cx-compor { border: 1px solid var(--line-strong); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; font-size: var(--t-13); }
    .cx-compor-l { display: flex; gap: 10px; border-bottom: 1px solid var(--line); padding-bottom: 5px; align-items: center; flex-wrap: wrap; }
    .cx-compor-l > span:first-child { color: var(--ink-3); width: 60px; flex: none; }
    .cx-eml { display: inline-flex; gap: 5px; align-items: center; background: var(--surface-2); border-radius: 6px; padding: 2px 8px; font-size: var(--t-12); }
    .cx-compor-corpo { display: flex; flex-direction: column; gap: 2px; padding: 4px 0 6px; color: var(--ink-2); }
    .cx-compor .btn { align-self: flex-start; }
    .cx-ti { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 6px; }
    .cx-ti li { display: flex; gap: 8px; align-items: flex-start; background: var(--ok-soft); border-radius: 8px; padding: 7px 10px; animation: vz-surge var(--dur-slow) var(--ease) both; animation-delay: calc(var(--i) * .6s); color: var(--ink); }
    .cx-ti li td-icone { color: var(--ok-ink); margin-top: 2px; }
    .cx-chegou { display: flex; gap: 10px; align-items: flex-start; background: var(--surface-2); border-radius: 10px; padding: 10px; animation: vz-surge var(--dur-slow) var(--ease) .5s both; }
    .cx-pag { border: 1px solid var(--line-strong); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 8px; font-size: var(--t-13); }
    .cx-pag-l { display: flex; justify-content: space-between; gap: 10px; border-bottom: 1px solid var(--line); padding-bottom: 6px; flex-wrap: wrap; }
    .cx-pag .btn { align-self: flex-start; }
    .cx-risco-txt { color: var(--risk-ink); }
    .cx-pacote.dinheiro { left: 10px; }
    .cx-lig { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 14px; border: 1px solid var(--line-strong); border-radius: 10px; }
    .cx-lig-ic { width: 48px; height: 48px; border-radius: 50%; display: grid; place-items: center; background: var(--risk); color: #fff; }
    .cx-lig-ic.ok { background: var(--ok); }
    .cx-lig-num { font-family: var(--f-mono); font-size: var(--t-16); font-weight: 600; }
    .cx-fala { font-size: var(--t-16); font-style: italic; text-align: center; animation: vz-surge var(--dur-slow) var(--ease); }
    .cx-consequencia { margin: 0; }
    @media (max-width: 720px) {
      .cx-app { grid-template-columns: 1fr; min-height: 420px; }
      .cx-lista { border-right: 0; max-height: none; }
      .cx-app.lendo .cx-lista { display: none; }
      .cx-app:not(.lendo) .cx-leitura { display: none; }
      .cx-voltar { display: inline-grid; }
      .cx-bt-reportar { margin-left: 0; }
      .cx-msg { padding: 12px; }
      .cx-assunto { font-size: var(--t-16); }
    }
    @media (prefers-reduced-motion: reduce) {
      .cx-pacote, .cx-golpista, .cx-ti li, .cx-chegou, .cx-console span, .cx-cena { animation: none !important; }
    }
  `,
})
export default class CaixaEmail {
  readonly dados = input.required<DadosCaixaEmail>();

  protected readonly abertoId = signal<string | null>(null);
  protected readonly lidos = signal<ReadonlySet<string>>(new Set());
  /** No exercício de caçar sinais, todo toque confere (não abre nada). Ver a consequência é papel do modo explorar. */
  protected readonly examinar = computed(() => this.modo() === 'sinais');
  protected readonly verRemetente = signal(false);
  protected readonly statusLink = signal<string | null>(null);
  protected readonly achados = signal<ReadonlySet<string>>(new Set());
  protected readonly retorno = signal<{ rotulo: string; texto: string; tom: 'ok' | 'risco' | 'aviso' | 'neutro' } | null>(null);
  protected readonly tentativas = signal(0);
  protected readonly classificacao = signal<Readonly<Record<string, { certo: boolean }>>>({});
  protected readonly mostrarExtensoes = signal(false);
  protected readonly cena = signal<CenaAberta | null>(null);

  private toque: ReturnType<typeof setTimeout> | null = null;
  private segurou = false;

  protected readonly emails = computed(() => lista<EmailSimulado>(this.dados()?.emails).filter((e) => e && typeof e.id === 'string'));
  protected readonly conta = computed(() => texto(this.dados()?.conta) || 'voce@daten.com.br');
  protected readonly titulo = computed(() => texto(this.dados()?.titulo) || 'Correio');
  protected readonly reportarPara = computed(() => texto(this.dados()?.reportarPara) || 'seguranca@daten.com.br');
  protected readonly ocultarExtensoes = computed(() => this.dados()?.ocultarExtensoes === true);
  protected readonly usuario = computed(() => this.conta().split('@')[0] || 'voce');
  protected readonly modo = computed<'sinais' | 'classificar' | 'explorar'>(() => {
    const m = this.dados()?.modo;
    if (m === 'sinais' || m === 'classificar' || m === 'explorar') return m;
    return this.emails().some((e) => lista(e.sinais).length > 0) ? 'sinais' : 'explorar';
  });

  protected readonly email = computed(() => this.emails().find((e) => e.id === this.abertoId()) ?? null);
  protected readonly aberto = computed(() => this.email() !== null);
  protected readonly naoLidos = computed(() => this.emails().filter((e) => !this.lidos().has(e.id)).length);
  protected readonly remetenteLido = computed(() => lerEndereco(this.email()?.endereco ?? ''));
  protected readonly statusLido = computed(() => (this.statusLink() ? lerEndereco(this.statusLink()!) : null));
  protected readonly acoesExtras = computed(() => lista<AcaoEmail>(this.email()?.acoes).filter((a) => a && a.rotulo && a.cena !== 'reporte'));

  protected readonly sinaisTotal = computed(() => this.emails().reduce((t, e) => t + this.sinaisDe(e).length, 0));
  protected readonly achadosTotal = computed(() => this.achados().size);
  protected readonly todosAchados = computed(() => this.sinaisTotal() > 0 && this.achadosTotal() >= this.sinaisTotal());
  protected readonly classificadosCertos = computed(() => Object.values(this.classificacao()).filter((c) => c.certo).length);

  /** Alvo de cada sinal do e-mail aberto (onde ele está). */
  private readonly alvosSinais = computed(() => {
    const e = this.email();
    if (!e) return [] as (Alvo | null)[];
    const corpo = this.corpoBruto();
    return this.sinaisDe(e).map((s): Alvo | null => {
      if (s.alvo === 'remetente' || s.alvo === 'assunto') return { tipo: s.alvo };
      if (s.trecho) {
        for (let p = 0; p < corpo.length; p++) {
          const segs = corpo[p];
          for (let k = 0; k < segs.length; k++) if (segs[k].sinal === this.sinaisDe(e).indexOf(s)) return { tipo: 'trecho', p, s: k };
        }
        return null;
      }
      if (s.link) return { tipo: 'link', id: s.link };
      if (s.anexo) return { tipo: 'anexo', id: s.anexo };
      if (s.tipo === 'remetente' || s.tipo === 'dominio') return { tipo: 'remetente' };
      if (s.tipo === 'link' && e.links?.[0]) return { tipo: 'link', id: e.links[0].id };
      if (s.tipo === 'anexo' && e.anexos?.[0]) return { tipo: 'anexo', id: e.anexos[0].id };
      if (s.tipo === 'assunto') return { tipo: 'assunto' };
      return null;
    });
  });

  /** Corpo do e-mail aberto em segmentos: texto (com os trechos dos sinais separados) e links/anexos ({{id}}). */
  private readonly corpoBruto = computed<Segmento[][]>(() => {
    const e = this.email();
    if (!e) return [];
    const links = new Map(lista<LinkEmail>(e.links).map((l) => [l.id, l]));
    const sinais = this.sinaisDe(e);
    const usados = new Set<number>();
    return lista<string>(e.corpo).map((par) => {
      const segs: Segmento[] = [];
      const partes = String(par ?? '').split(/(\{\{[^}]+\}\})/);
      for (const parte of partes) {
        const m = /^\{\{([^}]+)\}\}$/.exec(parte);
        if (m) {
          const l = links.get(m[1].trim());
          if (l) segs.push({ tipo: 'link', texto: l.texto, link: l, sinal: -1, s: segs.length });
          continue;
        }
        let resto = parte;
        while (resto.length > 0) {
          let melhor = -1;
          let pos = Infinity;
          sinais.forEach((s, i) => {
            if (!s.trecho || usados.has(i)) return;
            const at = resto.indexOf(s.trecho);
            if (at >= 0 && at < pos) {
              pos = at;
              melhor = i;
            }
          });
          if (melhor < 0) {
            segs.push({ tipo: 'texto', texto: resto, sinal: -1, s: segs.length });
            break;
          }
          if (pos > 0) segs.push({ tipo: 'texto', texto: resto.slice(0, pos), sinal: -1, s: segs.length });
          const t = sinais[melhor].trecho!;
          segs.push({ tipo: 'texto', texto: t, sinal: melhor, s: segs.length });
          usados.add(melhor);
          resto = resto.slice(pos + t.length);
        }
      }
      return segs;
    });
  });

  protected readonly corpo = computed(() => this.corpoBruto());

  /** Passos do tutorial: mostra na prática o primeiro movimento de cada modo, com o cursor no lugar certo. */
  readonly chaveGuia = computed(() => 'caixa-email:' + this.modo());
  /** Caçar sinais: todos achados (ou revelados). Classificar: todos classificados. Explorar não é exercício. */
  readonly exercicioConcluido = computed<boolean | null>(() => {
    const m = this.modo();
    if (m === 'sinais') return this.todosAchados();
    if (m === 'classificar') return Object.keys(this.classificacao()).length >= this.emails().length;
    return null;
  });
  readonly passosGuia = computed<readonly PassoGuia[]>(() => {
    const t = this.dados()?.tutorial;
    if (t === false) return [];
    if (Array.isArray(t) && t.length > 0) return t;
    // Narra a situação com o e-mail de exemplo, como um instrutor ao lado da pessoa: o que chegou,
    // o que observar e por quê, e o que acontece se ela fizer o que o golpista quer.
    const modo = this.modo();
    const lista_ = this.emails();
    if (lista_.length === 0) return [];
    const golpe = lista_.filter((e) => !e.legitimo);
    const ex = modo === 'sinais'
      ? lista_.find((e) => this.sinaisDe(e).length > 0) ?? lista_[0]
      : golpe.find((e) => (e.links?.length ?? 0) > 0) ?? golpe[0] ?? lista_[0];
    const end = lerEndereco(ex.endereco);
    const empresa = this.conta().split('@')[1] ?? 'daten.com.br';
    const total = this.sinaisTotal();

    // Se a tela já abre o e-mail do exemplo, o primeiro passo só apresenta a mensagem (no celular a lista nem aparece).
    const jaAberto = texto(this.dados()?.abrir) === ex.id;
    const passos: PassoGuia[] = [
      jaAberto
        ? { alvo: '.cx-assunto', texto: `Chegou um e-mail de "${ex.nome}" com o assunto "${ex.assunto}". Ele já está aberto aqui: vamos ler juntos com atenção.` }
        : { alvo: `.cx-item[data-email="${ex.id}"]`, clicar: true, texto: `Chegou um e-mail de "${ex.nome}" com o assunto "${ex.assunto}". Toque nele para abrir e ler a mensagem.` },
      { alvo: '.cx-remetente', clicar: true, texto: `O e-mail diz que vem de "${ex.nome}". Só que esse nome qualquer pessoa escreve o que quiser. Toque no nome para ver o endereço de verdade de quem mandou.` },
      {
        alvo: '.cx-endereco', texto: ex.legitimo
          ? `Olhe o final do endereço, depois do @: ${end.dono}. É o mesmo final dos e-mails da empresa (@${empresa}), então quem mandou é mesmo quem diz ser.`
          : ex.nome.toLowerCase().includes(empresa.split('.')[0])
            ? `Olhe o final do endereço, depois do @: ${end.dono}. Os e-mails da empresa terminam em @${empresa}. "${end.dono}" só parece com o nome da empresa: quem mandou é outra pessoa.`
            : `Olhe o final do endereço, depois do @: ${end.dono}. Esse não é um endereço de "${ex.nome}": qualquer pessoa cria um endereço com nome parecido. Quem mandou é outra pessoa.`,
      },
    ];
    const pressao = this.sinaisDe(ex).findIndex((s) => !!s.trecho && ['urgencia', 'medo', 'recompensa', 'autoridade', 'segredo', 'curiosidade'].includes(s.tipo));
    const porque: Readonly<Record<string, string>> = {
      urgencia: 'ele cria pressa para você agir antes de parar para conferir',
      medo: 'ele assusta para você reagir sem pensar',
      recompensa: 'ele promete um ganho fácil para você baixar a guarda',
      autoridade: 'ele usa o nome de alguém importante para você não questionar',
      segredo: 'ele pede segredo para ninguém conferir com você',
      curiosidade: 'ele atiça a curiosidade para você clicar sem pensar',
    };

    if (modo === 'sinais') {
      passos.push(
        pressao >= 0
          ? { alvo: `.cx-msg [data-sinal="${pressao}"]`, clicar: true, texto: `Agora leia a mensagem: "${this.sinaisDe(ex)[pressao].trecho}". Isso é um sinal de golpe: ${porque[this.sinaisDe(ex)[pressao].tipo]}. Toque no trecho para marcar o sinal.` }
          : { alvo: ['.cx-msg [data-sinal]:not(.achado)'], clicar: true, texto: 'Este ponto da mensagem é um sinal de golpe. Toque nele para marcar e ler por que ele é suspeito.' },
        { alvo: '.cx-cab-dir .vz-chip', texto: `Cada sinal que você acha ganha um número no e-mail, e aqui em cima conta quantos você já achou de ${total}. Agora é com você: abra cada e-mail e procure o resto. O Continuar libera quando você achar todos.` },
      );
      return passos;
    }
    if (modo === 'classificar') {
      passos.push(
        { alvo: '.cx-classificar', clicar: true, texto: 'Junte o que você viu: quem mandou de verdade, o tom da mensagem e o que ela pede. Com isso, decida: este e-mail é golpe ou é legítimo?' },
        { alvo: '.cx-cab-dir .vz-chip', texto: 'Aqui em cima conta quantos você acertou. Faça o mesmo com cada e-mail da lista: o Continuar libera quando você classificar todos.' },
      );
      return passos;
    }

    // Explorar: segue o golpe até o fim, para a pessoa ver o que acontece.
    if (pressao >= 0) {
      const s = this.sinaisDe(ex)[pressao];
      passos.push({ alvo: `.cx-msg [data-sinal="${pressao}"]`, texto: `Agora leia a mensagem: "${s.trecho}". Repare no tom: ${porque[s.tipo]}. Golpista quase sempre tem pressa.` });
    }
    const link = ex.links?.[0];
    if (link && !ex.legitimo) {
      const donoLink = lerEndereco(link.destino).dono;
      const marca = link.marca || ex.nome;
      passos.push(
        { alvo: '.cx-corpo .cx-link', clicar: true, texto: `O botão "${link.texto}" parece levar para ${marca}, mas leva para ${donoLink}, um site do golpista. Toque nele para ver aonde você iria parar.` },
        { alvo: '.cx-login .btn-primary', clicar: true, texto: `É um site clonado: a tela é igual à de ${marca}, mas o endereço lá em cima termina em ${donoLink}. Imagine que você digitou sua senha (aqui ela é de mentira) e toque em Entrar.` },
        { alvo: '.cx-golpista', texto: `Veja o que aconteceu: ao tocar em Entrar, seu e-mail e sua senha foram direto para o computador de quem é dono de ${donoLink}. A tela de "erro" é só para você não desconfiar.` },
        { alvo: '.cx-consequencia', texto: 'Aqui está o resumo do golpe e o que fazer se um dia acontecer com você. Depois volte e abra os outros e-mails: nem todo e-mail é golpe.' },
      );
    } else {
      passos.push({ alvo: ['.cx-corpo .cx-link', '.cx-anexo', '.cx-barra .cx-bt'], clicar: true, texto: 'Agora faça o que o e-mail pede e veja o que aconteceria de verdade.' });
    }
    return passos;
  });

  protected readonly anexos = computed(() => {
    const e = this.email();
    if (!e) return [];
    const ocultar = this.ocultarExtensoes() && !this.mostrarExtensoes();
    return lista<AnexoEmail>(e.anexos).filter((a) => a && a.id && a.nome).map((a) => {
      const arquivo = lerArquivo(a.nome);
      const achado = this.sinalAchadoEm({ tipo: 'anexo', id: a.id });
      const mostrarReal = !ocultar || achado;
      const mostrado = mostrarReal ? arquivo.nome : arquivo.aparente;
      const extIcone = mostrarReal ? arquivo.extensao : arquivo.disfarce || arquivo.extensao;
      return { id: a.id, tamanho: texto(a.tamanho), arquivo, mostrado, extIcone: extIcone || '?', mostrarReal };
    });
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.fimToque());
    effect(() => {
      const d = this.dados();
      const emails = lista<EmailSimulado>(d?.emails);
      const inicial = texto(d?.abrir);
      const larga = typeof window !== 'undefined' && window.matchMedia?.('(min-width: 721px)').matches;
      const abrir = emails.find((e) => e?.id === inicial)?.id ?? (larga ? emails[0]?.id ?? null : null);
      this.lidos.set(new Set(emails.filter((e) => e?.lido).map((e) => e.id)));
      this.achados.set(new Set());
      this.classificacao.set({});
      this.retorno.set(null);
      this.cena.set(null);
      this.tentativas.set(0);
      this.abertoId.set(null);
      if (abrir) this.abrir(abrir);
    });
  }

  protected sinaisDe(e: EmailSimulado): readonly SinalEmail[] {
    return lista<SinalEmail>(e.sinais).filter((s) => s && s.explicacao);
  }

  protected achadosDe(id: string): number {
    let n = 0;
    for (const k of this.achados()) if (k.startsWith(id + ':')) n++;
    return n;
  }

  protected abrir(id: string): void {
    this.abertoId.set(id);
    this.lidos.update((s) => new Set([...s, id]));
    this.verRemetente.set(false);
    this.statusLink.set(null);
    this.retorno.set(null);
    this.cena.set(null);
    this.tentativas.set(0);
  }

  protected fechar(): void {
    this.abertoId.set(null);
    this.cena.set(null);
  }

  protected previa(e: EmailSimulado): string {
    if (e.previa) return e.previa;
    const primeiro = lista<string>(e.corpo).find((p) => p && !/^\{\{[^}]+\}\}$/.test(p.trim())) ?? '';
    return primeiro.replace(/\{\{[^}]+\}\}/g, '').slice(0, 90);
  }

  protected iniciais(nome: string): string {
    const p = (nome || '?').replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean);
    return ((p[0]?.[0] ?? '?') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
  }

  protected cor(nome: string): string {
    let h = 0;
    for (const c of nome || '') h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return CORES[h % CORES.length];
  }

  // ---------- Sinais ----------

  private indiceSinal(a: Alvo): number {
    return this.alvosSinais().findIndex((x) => x !== null && mesmoAlvo(x, a));
  }

  /** Índice do sinal neste alvo (para o tutorial apontar um exemplo), ou null. */
  protected idSinal(a: Alvo): number | null {
    const i = this.indiceSinal(a);
    return i >= 0 ? i : null;
  }

  protected sinalAchadoEm(a: Alvo): boolean {
    const e = this.email();
    if (!e) return false;
    const i = this.indiceSinal(a);
    return i >= 0 && this.achados().has(`${e.id}:${i}`);
  }

  /** Número (ordem de descoberta) do sinal neste alvo, se já achado. */
  protected numeroSinal(a: Alvo): number | null {
    const i = this.indiceSinal(a);
    return i >= 0 ? this.numeroDoIndice(i) : null;
  }

  protected numeroDoIndice(i: number): number | null {
    const e = this.email();
    if (!e) return null;
    const ordem = [...this.achados()].filter((k) => k.startsWith(e.id + ':'));
    const pos = ordem.indexOf(`${e.id}:${i}`);
    return pos >= 0 ? pos + 1 : null;
  }

  protected tocar(a: Alvo): void {
    const e = this.email();
    if (!e) return;
    if (a.tipo === 'remetente') this.verRemetente.set(true);
    if (!this.examinar() || this.modo() !== 'sinais') {
      if (a.tipo === 'remetente') this.explicarRemetente(e);
      return;
    }
    const i = this.indiceSinal(a);
    if (i >= 0) {
      const s = this.sinaisDe(e)[i];
      this.achados.update((x) => new Set([...x, `${e.id}:${i}`]));
      this.retorno.set({ rotulo: s.rotulo || ROTULOS_SINAL[s.tipo] || 'Sinal de golpe', texto: s.explicacao, tom: 'risco' });
      return;
    }
    this.tentativas.update((t) => t + 1);
    this.retorno.set(this.semSinal(e, a));
  }

  private semSinal(e: EmailSimulado, a: Alvo): { rotulo: string; texto: string; tom: 'neutro' | 'ok' } {
    switch (a.tipo) {
      case 'remetente': {
        const l = this.remetenteLido();
        return { rotulo: 'Remetente conferido', texto: `O endereço de verdade é ${e.endereco}. O que vale é o final, depois do @: ${l.dono}${e.legitimo ? ', que é mesmo de quem diz ter mandado.' : '.'}`, tom: e.legitimo ? 'ok' : 'neutro' };
      }
      case 'link': {
        const l = lista<LinkEmail>(e.links).find((x) => x.id === a.id);
        return { rotulo: 'Link conferido', texto: `Ao clicar, você iria para o site ${lerEndereco(l?.destino ?? '').dono}.${e.legitimo ? '' : ' Esse site não é de quem diz ter mandado o e-mail.'}`, tom: 'neutro' };
      }
      case 'anexo': {
        const an = lista<AnexoEmail>(e.anexos).find((x) => x.id === a.id);
        const arq = lerArquivo(an?.nome ?? '');
        return { rotulo: 'Anexo conferido', texto: `O tipo real é .${arq.extensao}: ${this.descricaoRisco(arq)}.`, tom: 'neutro' };
      }
      default:
        return { rotulo: 'Nada aqui', texto: 'Este trecho não é um sinal de golpe. Procure no remetente, no tom, no pedido, nos links e nos anexos.', tom: 'neutro' };
    }
  }

  private explicarRemetente(e: EmailSimulado): void {
    const l = this.remetenteLido();
    this.retorno.set({ rotulo: 'Endereço real', texto: `${e.endereco}. O que vale é o final, depois do @: ${l.dono}.`, tom: 'neutro' });
  }

  protected revelar(): void {
    const e = this.email();
    if (!e) return;
    const novos = this.sinaisDe(e).map((_, i) => `${e.id}:${i}`).filter((k) => this.alvosSinais()[Number(k.split(':')[1])] !== null);
    this.achados.update((x) => new Set([...x, ...novos]));
    this.retorno.set({ rotulo: 'Sinais revelados', texto: 'Os números marcam onde estava cada um. Toque em um deles para ler o porquê.', tom: 'aviso' });
  }

  // ---------- Links, anexos e ações ----------

  protected inicioToque(ev: PointerEvent, destino: string): void {
    if (ev.pointerType !== 'touch') return;
    this.fimToque();
    this.segurou = false;
    this.toque = setTimeout(() => {
      this.segurou = true;
      this.statusLink.set(destino);
    }, 450);
  }

  protected fimToque(): void {
    if (this.toque) clearTimeout(this.toque);
    this.toque = null;
  }

  protected clicarLink(l: LinkEmail): void {
    if (this.segurou) {
      this.segurou = false;
      return;
    }
    this.statusLink.set(l.destino);
    const e = this.email();
    if (!e) return;
    if (this.modo() === 'sinais' && this.examinar()) {
      this.tocar({ tipo: 'link', id: l.id });
      return;
    }
    const ref = l.acao ? lista<AcaoEmail>(e.acoes).find((a) => a.id === l.acao) : undefined;
    if (ref) {
      this.agir(ref, l.destino);
      return;
    }
    const dono = lerEndereco(l.destino).dono;
    if (e.legitimo) {
      this.agir({ rotulo: `Abrir ${l.texto}`, cena: 'resultado', tom: 'ok', titulo: 'Site verdadeiro', texto: `O link leva para ${dono}, o site de quem mandou. Mesmo assim, para senha e pagamento, prefira digitar o endereço você mesmo.` }, l.destino);
      return;
    }
    this.agir({
      rotulo: `Abrir ${l.texto}`, cena: 'login-falso', tom: 'risco', titulo: 'Sua senha foi para o golpista',
      texto: `A página imita a tela de entrada de um site que você conhece, mas o endereço lá em cima é ${dono}: o site é do golpista. O que você digita vai direto para ele, e a mensagem de "erro" é só para você não desconfiar. Se isso acontecer: troque a senha entrando pelo site oficial e avise a TI na hora.`,
    }, l.destino, l.marca);
  }

  protected clicarAnexo(id: string): void {
    const e = this.email();
    if (!e) return;
    if (this.modo() === 'sinais' && this.examinar()) {
      this.tocar({ tipo: 'anexo', id });
      return;
    }
    const an = lista<AnexoEmail>(e.anexos).find((a) => a.id === id);
    if (!an) return;
    const ref = an.acao ? lista<AcaoEmail>(e.acoes).find((a) => a.id === an.acao) : undefined;
    const arq = lerArquivo(an.nome);
    if (ref) {
      this.cena.set({ cena: ref.cena ?? 'resultado', acao: ref, arquivo: arq, fase: 0 });
      return;
    }
    if (arq.risco === 'pagina') {
      this.agir({ rotulo: `Abrir ${an.nome}`, cena: 'login-falso', tom: 'risco', titulo: 'Uma página, não um documento', texto: `${an.nome} é um arquivo .html: abre no navegador um formulário de login falso, e a senha vai para o golpista. PDF de verdade não pede senha.` },
        `file:///C:/Users/${this.usuario()}/Downloads/${an.nome}`);
      return;
    }
    if (arq.risco === 'documento') {
      this.agir(e.legitimo
        ? { rotulo: `Abrir ${an.nome}`, cena: 'resultado', tom: 'ok', titulo: 'Arquivo comum', texto: `É um .${arq.extensao} de verdade, de um remetente que confere. Abrir é seguro.` }
        : { rotulo: `Abrir ${an.nome}`, cena: 'resultado', tom: 'aviso', titulo: 'Arquivo que você não esperava', texto: `É um .${arq.extensao} comum, mas veio num e-mail suspeito. Confirme com quem diz ter mandado, por um contato que você já tem, antes de abrir.` });
      return;
    }
    this.cena.set({
      cena: 'programa', arquivo: arq, fase: 0,
      acao: { rotulo: `Abrir ${an.nome}`, cena: 'programa', tom: 'risco', titulo: 'Programa do golpista instalado', texto: `${an.nome} é ${this.descricaoRisco(arq)}. Ao rodar, ele instala um acesso remoto. Se isso acontecer: tire o notebook da rede (cabo e Wi-Fi), não desligue e ligue para a TI.` },
    });
  }

  protected acaoResponder(): AcaoEmail {
    const e = this.email();
    const ref = lista<AcaoEmail>(e?.acoes).find((a) => a.cena === 'resposta');
    if (ref) return ref;
    return e?.legitimo
      ? { rotulo: 'Responder', cena: 'resposta', tom: 'ok', titulo: 'Conversa normal', texto: 'O endereço confere com quem diz ter mandado: a resposta chega a essa pessoa.' }
      : { rotulo: 'Responder', cena: 'resposta', tom: 'risco', titulo: 'Você perguntou ao golpista se ele é o golpista', texto: 'A resposta vai para o endereço real do remetente, que é do golpista. Ele confirma tudo, com a maior gentileza. Confirme por um contato que você já tinha.' };
  }

  protected acaoReportar(): AcaoEmail {
    const e = this.email();
    const ref = lista<AcaoEmail>(e?.acoes).find((a) => a.cena === 'reporte');
    if (ref) return ref;
    return e?.legitimo
      ? { rotulo: 'Reportar phishing', cena: 'reporte', tom: 'ok', titulo: 'Reportar na dúvida é sempre certo', texto: 'A TI conferiu e liberou. Ninguém é cobrado por reportar um e-mail que era legítimo.' }
      : { rotulo: 'Reportar phishing', cena: 'reporte', tom: 'ok', titulo: 'O caminho certo', texto: 'Encaminhar como anexo leva os cabeçalhos, que mostram de onde a mensagem veio. Com o seu aviso, a TI protege a empresa inteira. Não apague antes: a prova some.' };
  }

  protected agir(a: AcaoEmail, destino?: string, marca?: string): void {
    this.retorno.set(null);
    const cena: CenaAcao = a.cena ?? 'resultado';
    this.cena.set({ cena, acao: a, destino: destino ?? this.primeiroLink(), marca, fase: 0 });
  }

  private primeiroLink(): string | undefined {
    return lista<LinkEmail>(this.email()?.links)[0]?.destino;
  }

  protected avancarCena(): void {
    this.cena.update((c) => (c ? { ...c, fase: 1 } : c));
  }

  protected fecharCena(): void {
    this.cena.set(null);
  }

  protected classificar(legitimo: boolean): void {
    const e = this.email();
    if (!e) return;
    this.classificacao.update((c) => ({ ...c, [e.id]: { certo: !!e.legitimo === legitimo } }));
  }

  protected lerDestino(d: string | undefined) {
    return lerEndereco(d ?? '');
  }

  protected donoDestino(d: string | undefined): string {
    const l = lerEndereco(d ?? '');
    return l.dono || 'golpista';
  }

  protected servidorGolpista(): string {
    return 'srv-' + (this.remetenteLido().nome || 'remoto').slice(0, 12) + '.net';
  }

  protected marca(c: CenaAberta): string {
    if (c.marca) return c.marca;
    if (c.destino?.startsWith('file:')) return 'Microsoft 365';
    const e = this.email();
    return e?.nome || 'Entrar';
  }

  protected linhasAviso(c: CenaAberta): readonly string[] {
    const linhas = lista<string>(c.acao.aviso);
    if (linhas.length > 0) return linhas;
    const e = this.email();
    return [`Recebi às ${e?.hora || 'agora'} este e-mail de ${e?.endereco}.`, 'Não cliquei em nada. Segue em anexo para análise.'];
  }

  protected descricaoRisco(a: ArquivoLido | undefined): string {
    switch (a?.risco) {
      case 'programa': return 'um programa, que roda o que quiser no seu notebook';
      case 'pagina': return 'uma página web, que abre um formulário falso no navegador';
      case 'macro': return 'um documento com macros, que pede "Habilitar conteúdo" para rodar um programa';
      case 'compactado': return 'um arquivo compactado, que pode esconder um programa dentro';
      case 'disco': return 'uma imagem de disco, que monta uma unidade com um programa dentro';
      default: return 'um documento comum';
    }
  }
}

function mesmoAlvo(a: Alvo, b: Alvo): boolean {
  if (a.tipo !== b.tipo) return false;
  if (a.tipo === 'trecho' && b.tipo === 'trecho') return a.p === b.p && a.s === b.s;
  if ((a.tipo === 'link' && b.tipo === 'link') || (a.tipo === 'anexo' && b.tipo === 'anexo')) return a.id === b.id;
  return true;
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}

function lista<T>(v: unknown): readonly T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}
