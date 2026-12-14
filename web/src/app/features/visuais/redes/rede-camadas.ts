import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import type { PassoGuia } from '../comum/guia';
import { Passos } from '../comum/passos';
import { Aparelho } from './aparelho';

/**
 * Cena "rede-camadas": as camadas da rede (TCP/IP e OSI) e o encapsulamento.
 *
 * ```yaml
 * visual:
 *   componente: rede-camadas
 *   modo: encapsular     # encapsular (padrão): animação, o pedido da Ana desce as camadas, viaja e sobe no servidor
 *                        # osi: as 7 camadas do modelo OSI ao lado das 4 do TCP/IP; toque para ver cada uma
 *                        # classificar: casos do dia a dia para a pessoa dizer em que camada ficam
 *   casos:               # classificar (opcional; há nove casos padrão)
 *     - { texto: "A porta 443 do servidor do portal.", camada: transporte }
 * ```
 *
 * Camadas: aplicacao, transporte, internet, acesso. Exercício (trava o Continuar): classificar todos os casos.
 */
export interface DadosRedeCamadas {
  readonly componente?: string;
  readonly titulo?: string;
  readonly modo?: 'encapsular' | 'osi' | 'classificar';
  readonly casos?: readonly { readonly texto: string; readonly camada: string }[];
}

type Camada = 'aplicacao' | 'transporte' | 'internet' | 'acesso';

interface InfoCamada {
  readonly nome: string;
  readonly osi: string;
  readonly faz: string;
  readonly poe: string;
}

const CAMADAS: Readonly<Record<Camada, InfoCamada>> = {
  aplicacao: { nome: 'Aplicação', osi: '7, 6 e 5', faz: 'o programa e a conversa dele: o navegador pedindo a página, o e-mail sendo enviado.', poe: 'os dados do pedido' },
  transporte: { nome: 'Transporte', osi: '4', faz: 'as portas, que levam ao programa certo, e os pedaços numerados, conferidos e pedidos de novo se faltar algum.', poe: 'as portas e o número do pedaço' },
  internet: { nome: 'Internet', osi: '3', faz: 'o endereço IP de origem e de destino, que os roteadores usam para escolher o caminho.', poe: 'os endereços IP' },
  acesso: { nome: 'Acesso à rede', osi: '2 e 1', faz: 'o envelope de cada trecho, com o endereço da placa de rede, e o sinal no cabo, na fibra ou no ar. É onde trabalha o switch.', poe: 'o envelope do trecho e o sinal' },
};
const ORDEM: readonly Camada[] = ['aplicacao', 'transporte', 'internet', 'acesso'];

interface CamadaOsi { readonly n: number; readonly nome: string; readonly faz: string; readonly exemplo: string; readonly tcp: Camada }
const OSI: readonly CamadaOsi[] = [
  { n: 7, nome: 'Aplicação', tcp: 'aplicacao', faz: 'O programa conversa com o programa do outro lado.', exemplo: 'O navegador pede a página; o Outlook manda o e-mail.' },
  { n: 6, nome: 'Apresentação', tcp: 'aplicacao', faz: 'Cuida do formato dos dados: texto, imagem, e trancar o conteúdo para ninguém ler no caminho.', exemplo: 'O cadeado do site protegido tranca a conversa aqui.' },
  { n: 5, nome: 'Sessão', tcp: 'aplicacao', faz: 'Abre, mantém e fecha a conversa entre os dois lados.', exemplo: 'Você continua logado no portal enquanto navega.' },
  { n: 4, nome: 'Transporte', tcp: 'transporte', faz: 'Leva ao programa certo pela porta, numera os pedaços e pede de novo o que se perdeu.', exemplo: 'A porta 443 do site; o pacote 4 reenviado.' },
  { n: 3, nome: 'Rede', tcp: 'internet', faz: 'Põe o endereço IP e escolhe o caminho entre redes.', exemplo: 'O roteador decide mandar pela operadora A ou B.' },
  { n: 2, nome: 'Enlace', tcp: 'acesso', faz: 'Entrega dentro do trecho, usando o endereço da placa de rede (MAC).', exemplo: 'O switch entrega só na porta do computador do Bruno.' },
  { n: 1, nome: 'Física', tcp: 'acesso', faz: 'Transforma tudo em sinal: corrente no cobre, luz na fibra, onda no ar.', exemplo: 'O cabo de rede, a fibra, o sinal do Wi-Fi.' },
];

const CASOS_PADRAO: readonly { texto: string; camada: Camada }[] = [
  { texto: 'O navegador da Ana pedindo a página inicial do portal.', camada: 'aplicacao' },
  { texto: 'A porta 443, que leva o pedido ao programa do site.', camada: 'transporte' },
  { texto: 'O endereço 10.0.0.25 do notebook da Ana.', camada: 'internet' },
  { texto: 'O endereço da placa de rede, gravado de fábrica.', camada: 'acesso' },
  { texto: 'O roteador escolhendo o caminho até a filial.', camada: 'internet' },
  { texto: 'Pedir de novo o pedaço do arquivo que se perdeu.', camada: 'transporte' },
  { texto: 'O switch entregando o envio só na porta do Bruno.', camada: 'acesso' },
  { texto: 'A luz que viaja dentro da fibra até o outro prédio.', camada: 'acesso' },
  { texto: 'O Outlook mandando um e-mail para um cliente.', camada: 'aplicacao' },
];

type Lado = 'ana' | 'cabo' | 'srv';
interface PassoEnc { readonly lado: Lado; readonly camada: Camada | null; readonly envelopes: number; readonly texto: string }
/** envelopes: quantas camadas estão em volta dos dados (1 = só os dados; 4 = dados, portas, IP e envelope do trecho). */
const ROTEIRO: readonly PassoEnc[] = [
  { lado: 'ana', camada: 'aplicacao', envelopes: 1, texto: 'A Ana abre o portal, e lá no topo, na camada de aplicação, o navegador escreve o pedido da página inicial. Como numa empresa em que cada setor faz só a sua parte, ele não se preocupa com cabo, endereço nem caminho.' },
  { lado: 'ana', camada: 'transporte', envelopes: 2, texto: 'Em seguida, a camada de transporte, que leva o pedido ao programa certo, põe uma etiqueta com as portas: ele sai do navegador pela 51022 e vai para a 443, a do site. Ela também numera o pedaço.' },
  { lado: 'ana', camada: 'internet', envelopes: 3, texto: 'Logo depois, a camada de internet, que cuida de achar o computador de destino, põe outra etiqueta por fora, com os endereços IP. O pedido sai de 10.0.0.25, o notebook da Ana, e vai para 10.0.0.10, o servidor.' },
  { lado: 'ana', camada: 'acesso', envelopes: 4, texto: 'Por último, a camada de acesso à rede põe o envelope do trecho, com o endereço da placa de rede de quem manda e de quem recebe. Depois ela transforma tudo em sinal, para o pedido poder seguir pelo cabo.' },
  { lado: 'cabo', camada: null, envelopes: 4, texto: 'No cabo, o pedido viaja como sinal, em zeros e uns. O switch do andar age como um porteiro que só olha o número do apartamento: lê apenas o envelope de fora, o da placa de rede, e entrega na porta do servidor.' },
  { lado: 'srv', camada: 'acesso', envelopes: 3, texto: 'No servidor, o caminho é o inverso, de baixo para cima. A placa de rede confere o envelope do trecho e vê que ele é para ela, então tira esse envelope e passa o resto para a camada de cima.' },
  { lado: 'srv', camada: 'internet', envelopes: 2, texto: 'A camada de internet confere a etiqueta e vê que 10.0.0.10 é o endereço do próprio servidor, ou seja, o pedido chegou ao lugar certo. Ela tira essa etiqueta e passa o pedido para cima.' },
  { lado: 'srv', camada: 'transporte', envelopes: 1, texto: 'A camada de transporte olha a porta 443 e entrega o pedido ao programa do site, que atende nessa porta. Se faltasse algum pedaço, seria ela que perceberia pela numeração e pediria de novo.' },
  { lado: 'srv', camada: 'aplicacao', envelopes: 1, texto: 'No topo, o programa do site recebe o pedido como se a Ana tivesse falado direto com ele. Cada camada cuidou só da sua própria etiqueta, e é essa divisão que permite trocar uma parte sem mexer nas outras.' },
];

@Component({
  selector: 'td-vz-rede-camadas',
  imports: [Aparelho, Passos],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz rc" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        @if (modo() === 'classificar') {
          <span class="vz-chip" [class.ok]="fim()">{{ fim() ? 'Todos classificados' : 'Caso ' + (caso() + 1) + ' de ' + casos().length }}</span>
        }
      </div>
      <div class="vz-palco rc-palco">
        @switch (modo()) {
          @case ('encapsular') {
            <div class="rc-enc" role="img" [attr.aria-label]="'Passo ' + (passo() + 1) + ' de ' + roteiro.length + '. ' + passoAtual().texto">
              @for (lado of lados; track lado.id) {
                <div class="rc-pilha" [class.ativa]="passoAtual().lado === lado.id">
                  <div class="rc-pilha-cab"><span class="rc-pilha-ic"><td-vz-aparelho [tipo]="lado.tipo" /></span><b>{{ lado.nome }}</b></div>
                  @for (c of ordem; track c) {
                    <div class="rc-cam" [attr.data-camada]="c" [class.agora]="passoAtual().lado === lado.id && passoAtual().camada === c">
                      <span class="rc-cam-n">{{ info[c].nome }}</span>
                      @if (passoAtual().lado === lado.id && passoAtual().camada === c) {
                        <span class="rc-cam-acao">{{ lado.id === 'ana' ? '+ ' + info[c].poe : c === 'aplicacao' ? 'recebe o pedido' : '− confere e tira' }}</span>
                      }
                    </div>
                  }
                  <span class="rc-seta" aria-hidden="true">{{ lado.id === 'ana' ? '↓ desce' : '↑ sobe' }}</span>
                </div>
              }
              <div class="rc-cabo" [class.ativo]="passoAtual().lado === 'cabo'" aria-hidden="true">
                <span class="rc-cabo-linha"></span>
                @if (passoAtual().lado === 'cabo') { <span class="rc-bits">0110 1001 0011</span> }
                <span class="rc-cabo-rot">cabo de rede e switch</span>
              </div>
            </div>
            <div class="rc-msg" aria-hidden="true">
              <span class="rc-msg-k">{{ passoAtual().lado === 'cabo' ? 'O que passa no cabo' : passoAtual().lado === 'ana' ? 'O pedido, como sai da Ana' : 'O pedido, como sobe no servidor' }}</span>
              <div class="rc-env" data-camada="acesso" [class.some]="passoAtual().envelopes < 4" [class.sinal]="passoAtual().lado === 'cabo'">
                <span class="rc-env-rot">Envelope do trecho · placa da Ana → placa do servidor</span>
                <div class="rc-env" data-camada="internet" [class.some]="passoAtual().envelopes < 3">
                  <span class="rc-env-rot">IP · 10.0.0.25 → 10.0.0.10</span>
                  <div class="rc-env" data-camada="transporte" [class.some]="passoAtual().envelopes < 2">
                    <span class="rc-env-rot">Portas · 51022 → 443 · pedaço 1</span>
                    <div class="rc-env rc-dados" data-camada="aplicacao">"me mande a página inicial"</div>
                  </div>
                </div>
              </div>
            </div>
            <td-vz-passos [total]="roteiro.length" [(atual)]="passo" [legenda]="passoAtual().texto" />
          }
          @case ('osi') {
            <div class="rc-osi">
              <div class="rc-osi-cab"><span>OSI (7 camadas)</span><span>TCP/IP (4 camadas)</span></div>
              <div class="rc-osi-grade">
                @for (o of osi; track o.n; let i = $index) {
                  <button type="button" class="rc-osi-c" [attr.data-osi]="o.n" [attr.data-camada]="o.tcp" [class.sel]="osiSel() === o.n" [style.grid-row]="i + 1" (click)="osiSel.set(o.n)">
                    <b class="tnum">{{ o.n }}</b> {{ o.nome }}
                  </button>
                }
                @for (t of mapaTcp; track t.c) {
                  <div class="rc-osi-t" [attr.data-camada]="t.c" [class.sel]="osiAtual()?.tcp === t.c" [style.grid-row]="t.linhas">{{ info[t.c].nome }}</div>
                }
              </div>
            </div>
            @if (osiAtual(); as o) {
              <div class="rc-ficha" aria-live="polite">
                <b>Camada {{ o.n }} · {{ o.nome }}</b> <span class="rc-ficha-tcp">no TCP/IP: {{ info[o.tcp].nome }}</span>
                <p>{{ o.faz }}</p>
                <p class="rc-ex">Exemplo: {{ o.exemplo }}</p>
              </div>
            } @else {
              <p class="vz-explica">Toque numa camada do OSI, à esquerda. O OSI divide o trabalho em 7 partes; o TCP/IP, o que a internet usa de verdade, junta algumas e fica com 4.</p>
            }
          }
          @case ('classificar') {
            <div class="rc-caso" aria-live="polite">
              @if (!fim()) {
                <span class="rc-k">Caso {{ caso() + 1 }}: em que camada isto fica?</span>
                <p>{{ casoAtual()?.texto }}</p>
              } @else {
                <span class="rc-k ok">Pronto</span>
                <p>Aplicação: o programa e a conversa dele. Transporte: portas e pedaços. Internet: endereço IP e caminho. Acesso à rede: a placa, o switch e o sinal.</p>
              }
            </div>
            <div class="rc-alvo">
              @for (c of ordem; track c) {
                <button type="button" class="rc-cam rc-cam-bt" [attr.data-camada]="c" [class.certo]="certos().has(c)" [class.errado]="errado() === c" [disabled]="fim()" (click)="classificar(c)">
                  <span class="rc-cam-n">{{ info[c].nome }}</span><span class="rc-cam-osi">OSI {{ info[c].osi }}</span>
                </button>
              }
            </div>
            @if (retorno(); as r) {
              <p class="vz-explica" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p>
            } @else {
              <p class="vz-explica">Leia o caso e toque na camada. Pense no que aquilo carrega: a conversa do programa, a porta, o endereço IP ou o sinal e a placa.</p>
            }
          }
        }
      </div>
    </figure>
  `,
  styles: `
    .rc-palco { display: flex; flex-direction: column; gap: 12px; }
    .rc-palco .vz-explica { margin: 0; }
    .rc-cam[data-camada="aplicacao"], .rc-env[data-camada="aplicacao"], .rc-osi-c[data-camada="aplicacao"], .rc-osi-t[data-camada="aplicacao"] { --cor: var(--accent); }
    .rc-cam[data-camada="transporte"], .rc-env[data-camada="transporte"], .rc-osi-c[data-camada="transporte"], .rc-osi-t[data-camada="transporte"] { --cor: var(--ok); }
    .rc-cam[data-camada="internet"], .rc-env[data-camada="internet"], .rc-osi-c[data-camada="internet"], .rc-osi-t[data-camada="internet"] { --cor: var(--warn); }
    .rc-cam[data-camada="acesso"], .rc-env[data-camada="acesso"], .rc-osi-c[data-camada="acesso"], .rc-osi-t[data-camada="acesso"] { --cor: #a26be0; }

    .rc-enc { position: relative; display: grid; grid-template-columns: 1fr 1fr; gap: 14px 28px; padding: 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .rc-pilha { display: flex; flex-direction: column; gap: 6px; padding: 8px; border-radius: 12px; border: 1.5px dashed transparent; transition: border-color var(--dur) var(--ease); }
    .rc-pilha.ativa { border-color: var(--line-strong); }
    .rc-pilha-cab { display: flex; align-items: center; gap: 8px; font-size: var(--t-14); }
    .rc-pilha-ic { width: 34px; height: 34px; flex: none; color: var(--ink-2); }
    .rc-pilha-ic td-vz-aparelho { width: 34px; height: 34px; }
    .rc-cam {
      display: flex; flex-direction: column; gap: 2px; padding: 8px 10px; border-radius: 9px; text-align: left; font: inherit;
      background: color-mix(in srgb, var(--cor) 10%, var(--surface)); border: 1.5px solid color-mix(in srgb, var(--cor) 35%, var(--line));
      transition: background var(--dur) var(--ease), box-shadow var(--dur) var(--ease);
    }
    .rc-cam.agora { background: color-mix(in srgb, var(--cor) 26%, var(--surface)); border-color: var(--cor); box-shadow: 0 0 0 3px color-mix(in srgb, var(--cor) 25%, transparent); }
    .rc-cam-n { font-size: var(--t-13); font-weight: 700; color: var(--ink); }
    .rc-cam-acao { font-size: var(--t-12); color: var(--ink-2); animation: vz-surge var(--dur-slow) var(--ease); }
    .rc-cam-osi { font-size: 11px; color: var(--ink-3); }
    .rc-seta { font-size: 11.5px; color: var(--ink-3); text-align: center; }
    .rc-cabo { grid-column: 1 / -1; position: relative; display: flex; flex-direction: column; align-items: center; gap: 3px; padding-top: 4px; }
    .rc-cabo-linha { width: 100%; height: 4px; border-radius: 2px; background: var(--line-strong); }
    .rc-cabo.ativo .rc-cabo-linha { background: repeating-linear-gradient(90deg, var(--accent) 0 10px, transparent 10px 16px); animation: rc-corre 1s linear infinite; background-size: 32px 4px; }
    @keyframes rc-corre { to { background-position: 32px 0; } }
    .rc-bits { position: absolute; top: -12px; font: 700 12px/1 var(--f-mono); color: var(--accent-ink); background: var(--surface); padding: 2px 6px; border-radius: 6px; animation: rc-viaja 2.2s var(--ease) both; }
    @keyframes rc-viaja { from { left: 2%; } to { left: calc(98% - 110px); } }
    .rc-cabo-rot { font-size: 11.5px; color: var(--ink-3); }

    .rc-msg { display: flex; flex-direction: column; gap: 6px; padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .rc-msg-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--ink-3); }
    .rc-env {
      display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; border-radius: 10px;
      border: 2px solid var(--cor); background: color-mix(in srgb, var(--cor) 8%, var(--surface));
      transition: padding var(--dur-slow) var(--ease), border-color var(--dur-slow), background var(--dur-slow);
    }
    .rc-env-rot { font-size: var(--t-12); font-weight: 650; color: var(--ink); transition: opacity var(--dur); }
    .rc-env.some { padding: 0; border-color: transparent; background: none; }
    .rc-env.some > .rc-env-rot { display: none; }
    .rc-env.sinal { outline: 2px dashed var(--accent); outline-offset: 3px; }
    .rc-dados { font-size: var(--t-14); color: var(--ink); font-style: italic; }

    .rc-osi { display: flex; flex-direction: column; gap: 8px; padding: 12px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .rc-osi-cab { display: grid; grid-template-columns: 3fr 2fr; gap: 10px; font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--ink-3); }
    .rc-osi-grade { display: grid; grid-template-columns: 3fr 2fr; grid-auto-rows: minmax(38px, auto); gap: 5px 10px; }
    .rc-osi-c, .rc-osi-t {
      grid-column: 1; display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: 9px; font: inherit; font-size: var(--t-14); text-align: left; color: var(--ink);
      background: color-mix(in srgb, var(--cor) 10%, var(--surface)); border: 1.5px solid color-mix(in srgb, var(--cor) 35%, var(--line)); cursor: pointer;
    }
    .rc-osi-c b { width: 18px; color: var(--ink-3); }
    .rc-osi-c.sel { background: color-mix(in srgb, var(--cor) 26%, var(--surface)); border-color: var(--cor); }
    .rc-osi-t { grid-column: 2; justify-content: center; text-align: center; font-weight: 700; cursor: default; }
    .rc-osi-t.sel { background: color-mix(in srgb, var(--cor) 26%, var(--surface)); border-color: var(--cor); }
    .rc-ficha { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); font-size: var(--t-14); animation: vz-surge var(--dur-slow) var(--ease); }
    .rc-ficha p { margin: 6px 0 0; line-height: 1.5; color: var(--ink-2); }
    .rc-ficha-tcp { font-size: var(--t-12); color: var(--ink-3); }
    .rc-ex { color: var(--ink) !important; }

    .rc-caso { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .rc-caso p { margin: 4px 0 0; font-size: var(--t-15, 15px); line-height: 1.5; color: var(--ink); }
    .rc-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
    .rc-k.ok { color: var(--ok-ink); }
    .rc-alvo { display: flex; flex-direction: column; gap: 6px; }
    .rc-cam-bt { cursor: pointer; flex-direction: row; justify-content: space-between; align-items: center; padding: 12px 14px; }
    .rc-cam-bt:hover:not(:disabled) { border-color: var(--cor); }
    .rc-cam-bt:disabled { cursor: default; }
    .rc-cam-bt.errado { animation: rc-nao .4s; border-color: var(--risk); }
    .rc-cam-bt.certo .rc-cam-n::after { content: ' ✓'; color: var(--ok-ink); }
    @keyframes rc-nao { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }

    @media (max-width: 640px) {
      .rc-enc { gap: 10px 10px; padding: 10px; }
      .rc-pilha { padding: 4px; }
      .rc-cam { padding: 6px 8px; }
      .rc-cam-n { font-size: 12px; }
      .rc-pilha-cab { font-size: var(--t-13); }
    }
    @media (prefers-reduced-motion: reduce) { .rc-cabo.ativo .rc-cabo-linha, .rc-bits { animation: none; } }
  `,
})
export default class RedeCamadas {
  readonly dados = input.required<DadosRedeCamadas>();

  protected readonly info = CAMADAS;
  protected readonly ordem = ORDEM;
  protected readonly roteiro = ROTEIRO;
  protected readonly osi = OSI;
  protected readonly lados = [
    { id: 'ana' as const, nome: 'Notebook da Ana', tipo: 'notebook' },
    { id: 'srv' as const, nome: 'Servidor do portal', tipo: 'servidor' },
  ];
  /** Linhas da grade que cada camada do TCP/IP ocupa ao lado do OSI. */
  protected readonly mapaTcp: readonly { c: Camada; linhas: string }[] = [
    { c: 'aplicacao', linhas: '1 / 4' }, { c: 'transporte', linhas: '4 / 5' }, { c: 'internet', linhas: '5 / 6' }, { c: 'acesso', linhas: '6 / 8' },
  ];

  protected readonly modo = computed<'encapsular' | 'osi' | 'classificar'>(() => {
    const m = this.dados()?.modo;
    return m === 'osi' || m === 'classificar' ? m : 'encapsular';
  });
  protected readonly titulo = computed(() => texto(this.dados()?.titulo) || ({
    encapsular: 'O pedido desce, viaja e sobe as camadas',
    osi: 'OSI e TCP/IP lado a lado',
    classificar: 'Em que camada fica?',
  })[this.modo()]);

  // encapsular
  protected readonly passo = signal(0);
  protected readonly passoAtual = computed(() => ROTEIRO[Math.min(this.passo(), ROTEIRO.length - 1)]);

  // osi
  protected readonly osiSel = signal<number | null>(null);
  protected readonly osiAtual = computed(() => OSI.find((o) => o.n === this.osiSel()) ?? null);

  // classificar
  protected readonly casos = computed(() => {
    const c = Array.isArray(this.dados()?.casos) ? this.dados().casos! : [];
    const v = c.filter((x) => x && texto(x.texto) && (ORDEM as readonly string[]).includes(x.camada)).map((x) => ({ texto: texto(x.texto), camada: x.camada as Camada }));
    return v.length ? v : CASOS_PADRAO;
  });
  protected readonly caso = signal(0);
  protected readonly casoAtual = computed(() => this.casos()[this.caso()] ?? null);
  protected readonly fim = computed(() => this.caso() >= this.casos().length);
  protected readonly certos = signal<ReadonlySet<Camada>>(new Set());
  protected readonly errado = signal<Camada | null>(null);
  protected readonly retorno = signal<{ ok: boolean; texto: string } | null>(null);

  readonly exercicioConcluido = computed<boolean | null>(() => (this.modo() === 'classificar' ? this.fim() : null));

  readonly passosGuia = computed<readonly PassoGuia[]>(() => {
    switch (this.modo()) {
      case 'osi':
        return [
          { alvo: '[data-osi="3"]', clicar: true, texto: 'O OSI divide o trabalho da rede em 7 camadas, numeradas de baixo para cima. Comece pela 3, a de Rede, onde fica o endereço IP. Toque nela.' },
          { alvo: '.rc-osi-t[data-camada="internet"]', texto: 'Repare na coluna da direita: no TCP/IP, o modelo que a internet usa de verdade, essa camada se chama Internet. As cores mostram o que corresponde a quê.' },
          { alvo: '[data-osi="7"]', texto: 'As camadas 7, 6 e 5 do OSI viram uma só no TCP/IP, a de Aplicação; a 2 e a 1 viram Acesso à rede. Toque em todas e leia o exemplo de cada uma.' },
        ];
      case 'classificar': {
        const c = this.casos()[0];
        return [
          { alvo: '.rc-caso', texto: 'Cada caso é algo que você já viu no nível 1. A pergunta é: em que camada isso trabalha?' },
          { alvo: `.rc-cam-bt[data-camada="${c.camada}"]`, clicar: true, texto: `Vamos fazer o primeiro juntos: "${c.texto}" ${c.camada === 'aplicacao' ? 'É o próprio programa conversando: camada de Aplicação. Toque nela.' : `A resposta é ${CAMADAS[c.camada].nome}. Toque nela.`}` },
          { alvo: '.vz-explica', texto: 'Aqui aparece o porquê. Se errar, a cena diz o que aquela camada carrega, e você tenta de novo. Siga com os outros casos.' },
        ];
      }
      default:
        return [
          { alvo: '.vz-bt-play', clicar: true, texto: 'A Ana vai pedir a página inicial do portal ao servidor 10.0.0.10. Toque no play e acompanhe o pedido descendo as camadas do notebook.' },
          { alvo: '.rc-msg', texto: 'Aqui embaixo você vê o pedido. A cada camada, ele ganha uma etiqueta por fora: portas, depois endereços IP, depois o envelope do trecho.' },
          { alvo: '.vz-narracao', texto: 'No servidor acontece o contrário: cada camada confere a sua etiqueta, tira e passa o resto para cima. A narração explica cada passo.' },
        ];
    }
  });
  readonly chaveGuia = computed(() => 'rede-camadas:' + this.modo());

  constructor() {
    effect(() => {
      this.dados();
      untracked(() => {
        this.passo.set(0);
        this.osiSel.set(null);
        this.caso.set(0);
        this.certos.set(new Set());
        this.errado.set(null);
        this.retorno.set(null);
      });
    });
  }

  protected classificar(c: Camada): void {
    const atual = this.casoAtual();
    if (!atual) return;
    const info = CAMADAS[c];
    if (c === atual.camada) {
      this.certos.update((s) => new Set([...s, c]));
      this.errado.set(null);
      this.retorno.set({ ok: true, texto: `Isso: ${info.nome}. Essa camada cuida de ${info.faz}` });
      this.caso.update((i) => i + 1);
    } else {
      this.errado.set(c);
      this.retorno.set({ ok: false, texto: `${info.nome} não. Essa camada cuida de ${info.faz} Releia o caso e pense no que ele carrega.` });
    }
  }
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}
