import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import type { PassoGuia } from '../comum/guia';
import { Passos } from '../comum/passos';

/**
 * Cena "rede-transporte": TCP e UDP, os dois jeitos de transportar os dados.
 *
 * ```yaml
 * visual:
 *   componente: rede-transporte
 *   modo: handshake     # handshake (padrão): a conversa TCP, com o aperto de mão, os dados confirmados e o encerramento
 *                       # comparar: o mesmo envio com um pacote perdido, no TCP e no UDP, lado a lado
 *                       # escolher: aplicações do dia a dia para a pessoa dizer se usam TCP ou UDP
 *   casos:              # escolher (opcional; há sete casos padrão)
 *     - { texto: "Baixar a atualização do ERP.", protocolo: tcp }
 * ```
 *
 * Exercício (trava o Continuar): escolher.
 */
export interface DadosRedeTransporte {
  readonly componente?: string;
  readonly titulo?: string;
  readonly modo?: 'handshake' | 'comparar' | 'escolher';
  readonly casos?: readonly { readonly texto: string; readonly protocolo: string }[];
}

type Proto = 'tcp' | 'udp';

interface Linha { readonly lado: 'ida' | 'volta'; readonly rot: string; readonly sub: string; readonly tipo: 'controle' | 'dados' | 'confirma' | 'fim' }
interface PassoHs { readonly linhas: number; readonly fase: string; readonly texto: string }
const LINHAS: readonly Linha[] = [
  { lado: 'ida', rot: 'SYN', sub: 'quero conversar', tipo: 'controle' },
  { lado: 'volta', rot: 'SYN + ACK', sub: 'pode ser, e recebi o seu', tipo: 'controle' },
  { lado: 'ida', rot: 'ACK', sub: 'recebi, vamos lá', tipo: 'controle' },
  { lado: 'ida', rot: 'dados 1 e 2', sub: 'pedido da página', tipo: 'dados' },
  { lado: 'volta', rot: 'ACK 2', sub: 'recebi até o 2', tipo: 'confirma' },
  { lado: 'volta', rot: 'dados 3 a 6', sub: 'a página', tipo: 'dados' },
  { lado: 'ida', rot: 'ACK 6', sub: 'recebi até o 6', tipo: 'confirma' },
  { lado: 'ida', rot: 'FIN', sub: 'terminei', tipo: 'fim' },
  { lado: 'volta', rot: 'FIN + ACK', sub: 'eu também', tipo: 'fim' },
];
const ROTEIRO_HS: readonly PassoHs[] = [
  { linhas: 1, fase: 'Aperto de mão', texto: 'Antes de mandar qualquer dado, o TCP, o protocolo que garante que tudo chegue, abre a conversa. O navegador da Ana manda um SYN, que é o jeito de dizer que quer conversar com o servidor na porta 443.' },
  { linhas: 2, fase: 'Aperto de mão', texto: 'O servidor responde com SYN e ACK juntos. ACK quer dizer confirmação, então ele avisa que aceita conversar e que recebeu o pedido da Ana, como alguém que estende a mão de volta num cumprimento.' },
  { linhas: 3, fase: 'Aperto de mão', texto: 'A Ana confirma com um ACK. São três mensagens, o aperto de mão em três vias, e agora os dois sabem que o outro está ouvindo. Só então eles começam a trocar os dados de verdade.' },
  { linhas: 5, fase: 'Dados confirmados', texto: 'A Ana manda os pacotes 1 e 2 do pedido, e o servidor confirma que recebeu até o 2. Essa confirmação funciona como um recibo de entrega: sem ela, a Ana acharia que os pacotes se perderam e mandaria tudo de novo.' },
  { linhas: 7, fase: 'Dados confirmados', texto: 'O servidor manda a página nos pacotes 3 a 6, e a Ana confirma que recebeu até o 6. Se faltasse o 4, ela confirmaria só até o 3, e o servidor saberia exatamente qual pacote reenviar.' },
  { linhas: 9, fase: 'Encerramento', texto: 'No fim, cada lado avisa com um FIN, que quer dizer terminei, e o outro confirma. Assim a conversa fecha de forma organizada, como quem se despede antes de desligar, sem deixar nada pela metade.' },
];

type Estado = 'vazio' | 'ok' | 'perdido' | 'reenviado' | 'pulado';
interface PassoCmp { readonly tcp: readonly Estado[]; readonly udp: readonly Estado[]; readonly notaTcp: string; readonly notaUdp: string; readonly texto: string }
const ROTEIRO_CMP: readonly PassoCmp[] = [
  { tcp: ['ok', 'ok', 'vazio', 'vazio', 'vazio', 'vazio'], udp: ['ok', 'ok', 'vazio', 'vazio', 'vazio', 'vazio'], notaTcp: 'chegaram 1 e 2', notaUdp: 'chegaram 1 e 2',
    texto: 'Os dois lados mandam 6 pacotes. À esquerda vai um arquivo pelo TCP, que confere tudo, e à direita vai a voz de uma chamada pelo UDP, que só despacha e segue. Os pacotes 1 e 2 chegam bem nos dois.' },
  { tcp: ['ok', 'ok', 'perdido', 'vazio', 'vazio', 'vazio'], udp: ['ok', 'ok', 'perdido', 'vazio', 'vazio', 'vazio'], notaTcp: 'o 3 se perdeu', notaUdp: 'o 3 se perdeu',
    texto: 'Nos dois casos, o pacote 3 se perde no caminho. A partir daqui, os dois protocolos fazem coisas bem diferentes, e é essa diferença que decide para que cada um serve.' },
  { tcp: ['ok', 'ok', 'perdido', 'ok', 'ok', 'vazio'], udp: ['ok', 'ok', 'pulado', 'ok', 'ok', 'ok'], notaTcp: 'confirma só até o 2 e espera', notaUdp: 'segue em frente',
    texto: 'O TCP percebe o buraco, confirma só até o 2, e o arquivo fica esperando. O UDP não confere nada, então a chamada segue com o 4, o 5 e o 6, e a voz dá uma picotada, mas não para.' },
  { tcp: ['ok', 'ok', 'reenviado', 'ok', 'ok', 'ok'], udp: ['ok', 'ok', 'pulado', 'ok', 'ok', 'ok'], notaTcp: 'o 3 foi reenviado', notaUdp: 'o 3 nunca volta',
    texto: 'O servidor reenvia o 3, e o TCP monta o arquivo completo, só que um pouco depois. No UDP o 3 nunca volta, porque numa chamada a frase perdida já ficou para trás, e repetir agora só atrapalharia a conversa.' },
  { tcp: ['ok', 'ok', 'reenviado', 'ok', 'ok', 'ok'], udp: ['ok', 'ok', 'pulado', 'ok', 'ok', 'ok'], notaTcp: 'completo, mais lento', notaUdp: 'rápido, com uma falha',
    texto: 'No TCP tudo chega, e na ordem, mesmo que demore mais, como uma encomenda registrada. No UDP chega rápido e sem espera, mas o que se perde fica perdido. Cada um serve para um tipo de uso.' },
];

const CASOS_PADRAO: readonly { texto: string; protocolo: Proto }[] = [
  { texto: 'Baixar a atualização de 4 GB do ERP.', protocolo: 'tcp' },
  { texto: 'A chamada de vídeo da reunião no Teams.', protocolo: 'udp' },
  { texto: 'Abrir a página do portal no navegador.', protocolo: 'tcp' },
  { texto: 'Mandar um e-mail com a proposta anexada.', protocolo: 'tcp' },
  { texto: 'A transmissão ao vivo da palestra do diretor.', protocolo: 'udp' },
  { texto: 'O acesso remoto ao servidor para mudar uma configuração.', protocolo: 'tcp' },
  { texto: 'Um jogo online, em que cada movimento precisa chegar já.', protocolo: 'udp' },
];

@Component({
  selector: 'td-vz-rede-transporte',
  imports: [Passos],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz rx" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        @if (modo() === 'escolher') {
          <span class="vz-chip" [class.ok]="fim()">{{ fim() ? 'Todos escolhidos' : 'Caso ' + (caso() + 1) + ' de ' + casos().length }}</span>
        } @else if (modo() === 'handshake') {
          <span class="vz-chip acento">{{ hsAtual().fase }}</span>
        }
      </div>
      <div class="vz-palco rx-palco">
        @switch (modo()) {
          @case ('handshake') {
            <div class="rx-seq" role="img" [attr.aria-label]="'Passo ' + (passo() + 1) + ' de ' + roteiroHs.length + '. ' + hsAtual().texto">
              <div class="rx-ponta"><b>Navegador da Ana</b><span class="tnum">porta 51022</span></div>
              <div class="rx-meio"></div>
              <div class="rx-ponta direita"><b>Servidor do portal</b><span class="tnum">porta 443</span></div>
              @for (l of linhasVista(); track $index; let i = $index) {
                <div class="rx-linha" [attr.data-tipo]="l.tipo" [class.nova]="i >= linhasAntes()">
                  <span class="rx-seta" [class.volta]="l.lado === 'volta'"><span class="rx-rot"><b>{{ l.rot }}</b> {{ l.sub }}</span></span>
                </div>
              }
            </div>
            <td-vz-passos [total]="roteiroHs.length" [(atual)]="passo" [legenda]="hsAtual().texto" />
          }
          @case ('comparar') {
            <div class="rx-cmp" role="img" [attr.aria-label]="'Passo ' + (passo() + 1) + ' de ' + roteiroCmp.length + '. ' + cmpAtual().texto">
              @for (lado of lados; track lado.id) {
                <div class="rx-lado" [attr.data-proto]="lado.id">
                  <b class="rx-lado-t">{{ lado.nome }}</b>
                  <span class="rx-lado-s">{{ lado.uso }}</span>
                  <div class="rx-slots">
                    @for (e of (lado.id === 'tcp' ? cmpAtual().tcp : cmpAtual().udp); track $index; let i = $index) {
                      <span class="rx-slot tnum" [attr.data-estado]="e">{{ e === 'vazio' ? '' : e === 'perdido' || e === 'pulado' ? '✕' : i + 1 }}</span>
                    }
                  </div>
                  <span class="rx-nota">{{ lado.id === 'tcp' ? cmpAtual().notaTcp : cmpAtual().notaUdp }}</span>
                </div>
              }
            </div>
            <div class="rx-leg" aria-hidden="true">
              <span><i data-estado="ok"></i>chegou</span><span><i data-estado="perdido"></i>perdido</span><span><i data-estado="reenviado"></i>reenviado</span>
            </div>
            <td-vz-passos [total]="roteiroCmp.length" [(atual)]="passo" [legenda]="cmpAtual().texto" />
          }
          @case ('escolher') {
            <div class="rx-caso" aria-live="polite">
              @if (casoAtual(); as c) {
                <span class="rx-k">Caso {{ caso() + 1 }}</span>
                <p>{{ c.texto }}</p>
              } @else {
                <span class="rx-k ok">Pronto</span>
                <p>Quando tudo precisa chegar inteiro e na ordem, TCP. Quando chegar já importa mais do que chegar tudo, UDP.</p>
              }
            </div>
            <div class="rx-ops">
              <button type="button" class="rx-op" data-proto="tcp" [class.errado]="erro() === 'tcp'" [disabled]="fim()" (click)="escolher('tcp')">
                <b>TCP</b><span>confere, confirma e reenvia: tudo chega, na ordem</span>
              </button>
              <button type="button" class="rx-op" data-proto="udp" [class.errado]="erro() === 'udp'" [disabled]="fim()" (click)="escolher('udp')">
                <b>UDP</b><span>manda e segue: rápido, sem esperar o que se perdeu</span>
              </button>
            </div>
            @if (retorno(); as r) { <p class="vz-explica" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p> }
          }
        }
      </div>
    </figure>
  `,
  styles: `
    .rx-palco { display: flex; flex-direction: column; gap: 12px; }
    .rx-palco .vz-explica { margin: 0; }
    .rx-seq { display: grid; grid-template-columns: minmax(90px, 1fr) 3fr minmax(90px, 1fr); gap: 6px 10px; padding: 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .rx-ponta { display: flex; flex-direction: column; gap: 2px; font-size: var(--t-13); padding-bottom: 6px; border-bottom: 2px solid var(--line-strong); }
    .rx-ponta span { font-size: 11.5px; color: var(--ink-3); }
    .rx-ponta.direita { text-align: right; }
    .rx-linha { grid-column: 1 / -1; display: grid; grid-template-columns: minmax(90px, 1fr) 3fr minmax(90px, 1fr); gap: 10px; }
    .rx-linha.nova { animation: vz-surge var(--dur-slow) var(--ease); }
    .rx-seta {
      grid-column: 1 / -1; position: relative; display: flex; justify-content: center; padding: 4px 0 10px; margin: 0 16px;
      border-bottom: 2px solid var(--cor, var(--accent));
    }
    .rx-seta::after {
      content: ''; position: absolute; bottom: -6px; right: -2px; border: 5px solid transparent; border-left: 9px solid var(--cor, var(--accent)); border-right: 0;
    }
    .rx-seta.volta::after { right: auto; left: -2px; border-left: 0; border-right: 9px solid var(--cor, var(--accent)); }
    .rx-linha[data-tipo="controle"] { --cor: var(--warn); }
    .rx-linha[data-tipo="dados"] { --cor: var(--accent); }
    .rx-linha[data-tipo="confirma"] { --cor: var(--ok); }
    .rx-linha[data-tipo="fim"] { --cor: var(--ink-3); }
    .rx-rot { font-size: var(--t-13); color: var(--ink-2); text-align: center; }
    .rx-rot b { font-family: var(--f-mono); color: var(--ink); margin-right: 4px; }

    .rx-cmp { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .rx-lado { display: flex; flex-direction: column; gap: 6px; padding: 12px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .rx-lado-t { font: 700 var(--t-15, 15px)/1.2 var(--f-mono); color: var(--ink); }
    .rx-lado-s { font-size: var(--t-12); color: var(--ink-3); }
    .rx-slots { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 4px; }
    .rx-slot { aspect-ratio: 1; border-radius: 7px; display: grid; place-items: center; font: 700 13px/1 var(--f-mono); border: 1.5px dashed var(--line-strong); color: var(--ink-3); transition: background var(--dur), border-color var(--dur); }
    .rx-slot[data-estado="ok"], .rx-leg i[data-estado="ok"] { background: var(--accent); border: 1.5px solid var(--accent-ink); color: var(--on-accent); }
    .rx-slot[data-estado="perdido"], .rx-slot[data-estado="pulado"], .rx-leg i[data-estado="perdido"] { background: var(--risk-soft); border: 1.5px solid var(--risk); color: var(--risk-ink); }
    .rx-slot[data-estado="reenviado"], .rx-leg i[data-estado="reenviado"] { background: var(--ok); border: 1.5px solid var(--ok-ink); color: var(--on-accent); animation: vz-surge var(--dur-slow) var(--ease); }
    .rx-nota { font-size: var(--t-13); color: var(--ink-2); min-height: 2.6em; }
    .rx-leg { display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: var(--t-12); color: var(--ink-2); }
    .rx-leg span { display: inline-flex; align-items: center; gap: 5px; }
    .rx-leg i { width: 12px; height: 12px; border-radius: 3px; display: inline-block; }

    .rx-caso { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .rx-caso p { margin: 4px 0 0; font-size: var(--t-15, 15px); line-height: 1.5; color: var(--ink); }
    .rx-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
    .rx-k.ok { color: var(--ok-ink); }
    .rx-ops { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .rx-op { display: flex; flex-direction: column; gap: 3px; align-items: flex-start; padding: 12px 14px; border-radius: 12px; border: 1.5px solid var(--line-strong); background: var(--surface); font: inherit; text-align: left; cursor: pointer; }
    .rx-op b { font: 700 17px/1.2 var(--f-mono); color: var(--ink); }
    .rx-op span { font-size: var(--t-13); color: var(--ink-2); }
    .rx-op:hover:not(:disabled) { border-color: var(--accent); }
    .rx-op:disabled { cursor: default; opacity: .7; }
    .rx-op.errado { border-color: var(--risk); animation: rx-nao .4s; }
    @keyframes rx-nao { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }

    @media (max-width: 640px) {
      .rx-seq { grid-template-columns: 1fr 1fr; padding: 10px; }
      .rx-meio { display: none; }
      .rx-linha { grid-template-columns: 1fr; }
      .rx-seta { margin: 0 6px; }
      .rx-cmp, .rx-ops { grid-template-columns: 1fr; }
    }
  `,
})
export default class RedeTransporte {
  readonly dados = input.required<DadosRedeTransporte>();
  protected readonly roteiroHs = ROTEIRO_HS;
  protected readonly roteiroCmp = ROTEIRO_CMP;
  protected readonly lados = [
    { id: 'tcp' as const, nome: 'TCP', uso: 'um arquivo' },
    { id: 'udp' as const, nome: 'UDP', uso: 'a voz de uma chamada' },
  ];

  protected readonly modo = computed<'handshake' | 'comparar' | 'escolher'>(() => {
    const m = this.dados()?.modo;
    return m === 'comparar' || m === 'escolher' ? m : 'handshake';
  });
  protected readonly titulo = computed(() => texto(this.dados()?.titulo) || ({
    handshake: 'Uma conversa TCP do começo ao fim',
    comparar: 'Um pacote se perde: TCP × UDP',
    escolher: 'TCP ou UDP?',
  })[this.modo()]);

  protected readonly passo = signal(0);
  protected readonly hsAtual = computed(() => ROTEIRO_HS[Math.min(this.passo(), ROTEIRO_HS.length - 1)]);
  protected readonly linhasVista = computed(() => LINHAS.slice(0, this.hsAtual().linhas));
  protected readonly linhasAntes = computed(() => (this.passo() > 0 ? ROTEIRO_HS[Math.min(this.passo(), ROTEIRO_HS.length - 1) - 1].linhas : 0));
  protected readonly cmpAtual = computed(() => ROTEIRO_CMP[Math.min(this.passo(), ROTEIRO_CMP.length - 1)]);

  protected readonly casos = computed(() => {
    const c = Array.isArray(this.dados()?.casos) ? this.dados().casos! : [];
    const v = c.filter((x) => x && texto(x.texto) && (x.protocolo === 'tcp' || x.protocolo === 'udp')).map((x) => ({ texto: texto(x.texto), protocolo: x.protocolo as Proto }));
    return v.length ? v : CASOS_PADRAO;
  });
  protected readonly caso = signal(0);
  protected readonly casoAtual = computed(() => this.casos()[this.caso()] ?? null);
  protected readonly fim = computed(() => this.caso() >= this.casos().length);
  protected readonly erro = signal<Proto | null>(null);
  protected readonly retorno = signal<{ ok: boolean; texto: string } | null>(null);

  readonly exercicioConcluido = computed<boolean | null>(() => (this.modo() === 'escolher' ? this.fim() : null));

  readonly passosGuia = computed<readonly PassoGuia[]>(() => {
    switch (this.modo()) {
      case 'comparar':
        return [
          { alvo: '.vz-bt-play', clicar: true, texto: 'À esquerda, um arquivo indo pelo TCP; à direita, a voz de uma chamada indo pelo UDP. Os dois vão perder o mesmo pacote. Toque no play.' },
          { alvo: '.rx-cmp', texto: 'Cada quadrado é um pacote que chegou. Repare no que cada lado faz com o buraco do pacote 3: um espera e pede de novo, o outro segue em frente.' },
        ];
      case 'escolher': {
        const c = this.casos()[0];
        return [
          { alvo: '.rx-caso', texto: 'Para cada uso, pergunte: é pior chegar faltando um pedaço ou chegar atrasado?' },
          { alvo: `.rx-op[data-proto="${c.protocolo}"]`, clicar: true, texto: `"${c.texto}" ${c.protocolo === 'tcp' ? 'Um arquivo com um pedaço faltando fica estragado: precisa chegar tudo. Toque em TCP.' : 'Na chamada, um pedaço atrasado já não serve: melhor seguir. Toque em UDP.'}` },
          { alvo: '.vz-explica', texto: 'A explicação diz por quê. Siga com os outros casos.' },
        ];
      }
      default:
        return [
          { alvo: '.vz-bt-play', clicar: true, texto: 'O navegador da Ana vai abrir a página do portal pelo TCP. Toque no play e acompanhe as mensagens que vão e voltam, de cima para baixo.' },
          { alvo: '.rx-seq', texto: 'Cada seta é uma mensagem. Em amarelo, as de controle, que abrem a conversa; em azul, os dados; em verde, as confirmações de que os dados chegaram.' },
        ];
    }
  });
  readonly chaveGuia = computed(() => 'rede-transporte:' + this.modo());

  constructor() {
    effect(() => {
      this.dados();
      untracked(() => {
        this.passo.set(0);
        this.caso.set(0);
        this.erro.set(null);
        this.retorno.set(null);
      });
    });
  }

  protected escolher(p: Proto): void {
    const c = this.casoAtual();
    if (!c) return;
    const porque = c.protocolo === 'tcp'
      ? 'aqui um pedaço faltando estraga tudo, então vale esperar a confirmação e o reenvio.'
      : 'aqui o que importa é chegar já; um pedaço atrasado não serve mais, então é melhor seguir em frente.';
    if (p === c.protocolo) {
      this.erro.set(null);
      this.retorno.set({ ok: true, texto: `Isso: ${p.toUpperCase()}, porque ${porque}` });
      this.caso.update((i) => i + 1);
    } else {
      this.erro.set(p);
      this.retorno.set({ ok: false, texto: `${p.toUpperCase()} não: ${porque}` });
    }
  }
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}
