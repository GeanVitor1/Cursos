import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Icone } from '../../../shared/icone';
import type { PassoGuia } from '../comum/guia';
import { Passos } from '../comum/passos';
import { Aparelho } from './aparelho';

/**
 * Cena "rede-nat": o roteador troca o endereço privado pelo público na saída e desfaz a troca na volta (NAT com
 * portas, o PAT), anotando cada conversa numa tabela.
 *
 * ```yaml
 * visual:
 *   componente: rede-nat
 *   modo: traduzir      # traduzir (padrão): animação de duas conversas saindo e voltando, e um pedido de fora barrado
 *                       # responder: respostas chegam da internet; toque em quem deve receber cada uma, pela tabela
 *   casos: [40002, 40003, 40001, 3389]   # responder (opcional): portas públicas de destino das respostas
 * ```
 *
 * Exercício (trava o Continuar): responder.
 */
export interface DadosRedeNat {
  readonly componente?: string;
  readonly titulo?: string;
  readonly modo?: 'traduzir' | 'responder';
  readonly casos?: readonly number[];
}

type No = 'ana' | 'bruno' | 'celular' | 'roteador' | 'site' | 'estranho';
const PUBLICO = '200.150.10.8';
const SITE = '104.20.5.9';

interface Linha { readonly dentro: string; readonly porta: number; readonly quem: No; readonly nome: string }
const TABELA_TODA: readonly Linha[] = [
  { dentro: '192.168.1.25:51022', porta: 40001, quem: 'ana', nome: 'Notebook da Ana' },
  { dentro: '192.168.1.26:51022', porta: 40002, quem: 'bruno', nome: 'Computador do Bruno' },
  { dentro: '192.168.1.40:50110', porta: 40003, quem: 'celular', nome: 'Celular da visita' },
];

interface Etiqueta { readonly de: string; readonly para: string; readonly trocou?: 'de' | 'para' }
interface PassoNat {
  readonly texto: string;
  readonly pacote: No | null;
  readonly etiqueta: Etiqueta | null;
  readonly linhas: number;
  readonly destaca?: number;
  readonly barrado?: boolean;
  readonly ativo: No;
}
const ROTEIRO: readonly PassoNat[] = [
  { ativo: 'ana', pacote: 'ana', linhas: 0, etiqueta: { de: '192.168.1.25:51022', para: `${SITE}:443` },
    texto: 'A Ana abre o site de um fornecedor. O pacote sai do notebook com o endereço dela, 192.168.1.25, e a porta 51022, um número que o navegador escolheu na hora para reconhecer a resposta depois.' },
  { ativo: 'roteador', pacote: 'roteador', linhas: 1, destaca: 0, etiqueta: { de: `${PUBLICO}:40001`, para: `${SITE}:443`, trocou: 'de' },
    texto: `O endereço 192.168.1.25 é privado, só vale dentro do escritório e não anda na internet. Por isso o roteador troca o remetente pelo endereço público da Daten, ${PUBLICO}, porta 40001, e anota a troca na tabela.` },
  { ativo: 'site', pacote: 'site', linhas: 1, etiqueta: { de: `${PUBLICO}:40001`, para: `${SITE}:443` },
    texto: `O site recebe o pedido e só enxerga o endereço ${PUBLICO}. É como uma ligação que sai pela central telefônica da empresa: quem atende vê o número da Daten, e não o ramal do notebook da Ana.` },
  { ativo: 'bruno', pacote: 'roteador', linhas: 2, destaca: 1, etiqueta: { de: `${PUBLICO}:40002`, para: `${SITE}:443`, trocou: 'de' },
    texto: 'Agora o Bruno abre o mesmo site, e o navegador dele também escolheu a porta 51022. Se repetisse a porta, o roteador não saberia separar as duas conversas, então ele usa outra porta pública, a 40002.' },
  { ativo: 'site', pacote: 'roteador', linhas: 2, destaca: 0, etiqueta: { de: `${SITE}:443`, para: `${PUBLICO}:40001` },
    texto: `A resposta do site volta para ${PUBLICO}, na porta 40001. O roteador procura essa porta na tabela, como a telefonista que consulta a lista de ramais, e descobre que é a conversa da Ana.` },
  { ativo: 'ana', pacote: 'ana', linhas: 2, destaca: 0, etiqueta: { de: `${SITE}:443`, para: '192.168.1.25:51022', trocou: 'para' },
    texto: 'Então o roteador desfaz a troca, e o destino volta a ser 192.168.1.25, porta 51022. Assim, a página chega certinho ao navegador da Ana, que nem percebe que houve uma troca no caminho.' },
  { ativo: 'bruno', pacote: 'bruno', linhas: 2, destaca: 1, etiqueta: { de: `${SITE}:443`, para: '192.168.1.26:51022', trocou: 'para' },
    texto: 'A resposta que chega na porta 40002 faz o mesmo caminho e vai para o Bruno. São duas pessoas navegando ao mesmo tempo com um endereço público só, e quem mantém tudo separado é a tabela do roteador.' },
  { ativo: 'estranho', pacote: 'roteador', linhas: 2, barrado: true, etiqueta: { de: '45.33.12.7:61000', para: `${PUBLICO}:3389` },
    texto: 'Agora alguém de fora tenta entrar direto, pela porta 3389. Nenhuma linha da tabela tem essa porta, ou seja, ninguém de dentro pediu nada, e o roteador descarta o pacote. Assim a rede fica protegida de visitas que ninguém chamou.' },
];

/** Posições (%) no desenho deitado (desktop) e em pé (celular). */
const POS: Readonly<Record<No, { x: number; y: number }>> = {
  ana: { x: 8, y: 14 }, bruno: { x: 8, y: 50 }, celular: { x: 8, y: 86 }, roteador: { x: 42, y: 50 }, site: { x: 90, y: 22 }, estranho: { x: 90, y: 78 },
};
const POS_CEL: Readonly<Record<No, { x: number; y: number }>> = {
  ana: { x: 2, y: 4 }, bruno: { x: 50, y: 4 }, celular: { x: 98, y: 4 }, roteador: { x: 50, y: 40 }, site: { x: 8, y: 96 }, estranho: { x: 92, y: 96 },
};

@Component({
  selector: 'td-vz-rede-nat',
  imports: [Aparelho, Icone, Passos],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz rn" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        @if (responder()) { <span class="vz-chip" [class.ok]="fim()">{{ fim() ? 'Todas entregues' : 'Resposta ' + (caso() + 1) + ' de ' + casos().length }}</span> }
      </div>
      <div class="vz-palco rn-palco">
        @if (responder()) {
          <div class="rn-caso" aria-live="polite">
            @if (casoAtual(); as c) {
              <span class="rn-k">Chegou da internet</span>
              <p>Um pacote para <b class="tnum">{{ publico }}:{{ c }}</b>. Para quem o roteador entrega? Toque no aparelho, ou em "Ninguém".</p>
            } @else {
              <span class="rn-k ok">Pronto</span>
              <p>O roteador olha a porta de destino, acha a linha na tabela e devolve o endereço privado. Sem linha, ninguém de dentro pediu: o pacote é descartado.</p>
            }
          </div>
        }
        <div class="rn-area" role="img" [attr.aria-label]="descricao()">
          <div class="rn-camada">
            <svg class="rn-linhas" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              @for (l of linhas(); track $index) {
                <line [attr.x1]="l.x1" [attr.y1]="l.y1" [attr.x2]="l.x2" [attr.y2]="l.y2" vector-effect="non-scaling-stroke" class="rn-linha" [class.fora]="l.fora" />
              }
            </svg>
            <span class="rn-zona rn-zona-dentro" aria-hidden="true">rede da Daten · endereços privados</span>
            <span class="rn-zona rn-zona-fora" aria-hidden="true">internet · endereços públicos</span>
            @for (n of nos(); track n.id) {
              @if (responder() && n.alvo) {
                <button type="button" class="rn-no rn-no-bt" [attr.data-no]="n.id" [class.ativo]="ativo() === n.id" [class.certo]="certo() === n.id" [class.errado]="errado() === n.id"
                  [style.left.%]="n.x" [style.top.%]="n.y" [disabled]="fim()" (click)="entregar(n.id)">
                  <span class="rn-ic"><td-vz-aparelho [tipo]="n.tipo" /></span><span class="rn-rot">{{ n.nome }}</span><span class="rn-ip tnum">{{ n.ip }}</span>
                </button>
              } @else {
                <div class="rn-no" [attr.data-no]="n.id" [class.ativo]="ativo() === n.id" [style.left.%]="n.x" [style.top.%]="n.y">
                  <span class="rn-ic"><td-vz-aparelho [tipo]="n.tipo" /></span><span class="rn-rot">{{ n.nome }}</span><span class="rn-ip tnum">{{ n.ip }}</span>
                </div>
              }
            }
            @if (!responder() && pacoteEm(); as p) {
              <span class="rn-pac" [class.barrado]="passoAtual().barrado" [style.left.%]="p.x" [style.top.%]="p.y" aria-hidden="true">
                <td-icone [nome]="passoAtual().barrado ? 'x' : 'mail'" [tamanho]="14" />
              </span>
            }
          </div>
        </div>

        @if (!responder() && passoAtual().etiqueta; as e) {
          <div class="rn-etq" [class.barrado]="passoAtual().barrado">
            <span class="rn-k">Etiqueta do pacote</span>
            <div class="tnum"><span>De</span><b [class.trocou]="e.trocou === 'de'">{{ e.de }}</b></div>
            <div class="tnum"><span>Para</span><b [class.trocou]="e.trocou === 'para'">{{ e.para }}</b></div>
          </div>
        }

        <div class="rn-tabela">
          <span class="rn-k">Tabela de tradução do roteador</span>
          <div class="rn-tab-cab"><span>Dentro (privado)</span><span>Fora (público)</span></div>
          @for (l of tabelaVista(); track l.porta; let i = $index) {
            <div class="rn-tab-l tnum" [class.destaca]="destaque() === i">
              <span>{{ l.dentro }} <small>{{ l.nome }}</small></span><span>{{ publico }}:{{ l.porta }}</span>
            </div>
          } @empty {
            <p class="rn-vazia">Ainda vazia: ninguém de dentro saiu para a internet.</p>
          }
        </div>

        @if (responder()) {
          @if (!fim()) { <button type="button" class="btn btn-ghost btn-sm rn-ninguem" data-no="ninguem" [class.errado]="errado() === 'ninguem'" (click)="entregar('ninguem')">Ninguém: descartar o pacote</button> }
          @if (retorno(); as r) { <p class="vz-explica" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p> }
        } @else {
          <td-vz-passos [total]="roteiro.length" [(atual)]="passo" [legenda]="passoAtual().texto" />
        }
      </div>
    </figure>
  `,
  styles: `
    .rn-palco { display: flex; flex-direction: column; gap: 12px; }
    .rn-palco .vz-explica { margin: 0; }
    .rn-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
    .rn-k.ok { color: var(--ok-ink); }
    .rn-caso { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .rn-caso p { margin: 4px 0 0; font-size: var(--t-15, 15px); line-height: 1.5; color: var(--ink); }
    .rn-area {
      position: relative; width: 100%; aspect-ratio: 1.9; min-height: 340px; border-radius: 12px; border: 1px solid var(--line);
      background: linear-gradient(90deg, var(--surface) 0 42%, var(--surface-2) 42% 100%);
    }
    .rn-camada { position: absolute; inset: 40px 70px 52px; }
    .rn-linhas { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
    .rn-linha { stroke: var(--line-strong); stroke-width: 2.4; fill: none; }
    .rn-linha.fora { stroke-dasharray: 6 5; }
    .rn-zona { position: absolute; top: -30px; font-size: 11.5px; font-weight: 650; color: var(--ink-3); white-space: nowrap; }
    .rn-zona-dentro { left: -56px; }
    .rn-zona-fora { right: -56px; }
    .rn-no { position: absolute; transform: translate(-50%, -24px); display: flex; flex-direction: column; align-items: center; width: max-content; max-width: 28%; text-align: center; background: none; border: 0; padding: 0; font: inherit; color: inherit; }
    .rn-no-bt { cursor: pointer; }
    .rn-ic { width: 48px; height: 48px; border-radius: 13px; padding: 6px; display: grid; place-items: center; background: var(--surface); border: 1.5px solid var(--line-strong); color: var(--ink-2); transition: border-color var(--dur), box-shadow var(--dur); }
    .rn-ic td-vz-aparelho { width: 36px; height: 36px; }
    .rn-no.ativo .rn-ic { border-color: var(--accent); box-shadow: 0 0 0 4px var(--accent-soft); }
    .rn-no-bt:hover:not(:disabled) .rn-ic { border-color: var(--accent); }
    .rn-no.certo .rn-ic { border-color: var(--ok); background: var(--ok-soft); }
    .rn-no.errado .rn-ic { border-color: var(--risk); animation: rn-nao .4s; }
    .rn-rot { margin-top: 3px; font-size: 12.5px; font-weight: 650; color: var(--ink); line-height: 1.2; }
    .rn-ip { font-size: 11px; color: var(--ink-3); }
    .rn-rot, .rn-ip { background: color-mix(in srgb, var(--surface) 88%, transparent); padding: 0 4px; border-radius: 4px; }
    .rn-pac {
      position: absolute; width: 28px; height: 22px; border-radius: 6px; display: grid; place-items: center; transform: translate(-50%, -150%);
      background: var(--accent); color: var(--on-accent); box-shadow: var(--shadow-2); z-index: 3; transition: left 1.9s var(--ease), top 1.9s var(--ease), background var(--dur);
    }
    .rn-pac.barrado { background: var(--risk); }
    .rn-etq { display: grid; gap: 4px; padding: 10px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); font-size: var(--t-14); }
    .rn-etq div { display: flex; gap: 10px; align-items: baseline; }
    .rn-etq div span { width: 34px; color: var(--ink-3); font-size: var(--t-12); }
    .rn-etq b { font-family: var(--f-mono); color: var(--ink); padding: 1px 6px; border-radius: 6px; }
    .rn-etq b.trocou { background: var(--warn-soft); color: var(--warn-ink); animation: vz-surge var(--dur-slow) var(--ease); }
    .rn-etq.barrado { border-color: var(--risk); }
    .rn-tabela { display: flex; flex-direction: column; gap: 4px; padding: 10px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .rn-tab-cab, .rn-tab-l { display: grid; grid-template-columns: 1.3fr 1fr; gap: 10px; font-size: var(--t-13); }
    .rn-tab-cab { color: var(--ink-3); font-size: 11.5px; font-weight: 650; }
    .rn-tab-l { padding: 5px 6px; border-radius: 8px; font-family: var(--f-mono); color: var(--ink); animation: vz-surge var(--dur-slow) var(--ease); }
    .rn-tab-l small { display: block; font-family: var(--f-sans, inherit); color: var(--ink-3); font-size: 11px; }
    .rn-tab-l.destaca { background: var(--warn-soft); }
    .rn-vazia { margin: 0; font-size: var(--t-13); color: var(--ink-3); }
    .rn-ninguem { align-self: flex-start; }
    .rn-ninguem.errado { border-color: var(--risk); animation: rn-nao .4s; }
    @keyframes rn-nao { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }

    @media (max-width: 640px) {
      .rn-area { aspect-ratio: .62; min-height: 0; background: linear-gradient(180deg, var(--surface) 0 68%, var(--surface-2) 68% 100%); }
      .rn-camada { inset: 56px 40px 66px; }
      .rn-zona { top: auto; }
      .rn-zona-dentro { left: -28px; top: -50px; }
      .rn-zona-fora { right: -28px; top: 70%; }
      .rn-no { max-width: 34%; }
      .rn-ic { width: 42px; height: 42px; padding: 5px; }
      .rn-ic td-vz-aparelho { width: 30px; height: 30px; }
      .rn-rot { font-size: 11.5px; }
      .rn-ip { font-size: 10.5px; }
      .rn-tab-cab, .rn-tab-l { grid-template-columns: 1fr; gap: 0; }
      .rn-tab-cab span:last-child { display: none; }
      .rn-tab-l span:last-child::before { content: '↔ '; color: var(--ink-3); }
    }
  `,
})
export default class RedeNat {
  readonly dados = input.required<DadosRedeNat>();
  protected readonly publico = PUBLICO;
  protected readonly roteiro = ROTEIRO;

  protected readonly responder = computed(() => this.dados()?.modo === 'responder');
  protected readonly titulo = computed(() => texto(this.dados()?.titulo) || (this.responder() ? 'Para quem vai a resposta?' : 'O roteador traduz o endereço'));

  protected readonly estreito = signal(typeof matchMedia === 'function' && matchMedia('(max-width: 640px)').matches);
  private readonly pos = computed(() => (this.estreito() ? POS_CEL : POS));

  protected readonly nos = computed(() => {
    const P = this.pos();
    const lista: { id: No; nome: string; tipo: string; ip: string; alvo: boolean }[] = [
      { id: 'ana', nome: 'Ana', tipo: 'notebook', ip: '192.168.1.25', alvo: true },
      { id: 'bruno', nome: 'Bruno', tipo: 'desktop', ip: '192.168.1.26', alvo: true },
      ...(this.responder() ? [{ id: 'celular' as No, nome: 'Visita', tipo: 'celular', ip: '192.168.1.40', alvo: true }] : []),
      { id: 'roteador', nome: 'Roteador', tipo: 'roteador', ip: `na internet: ${PUBLICO}`, alvo: false },
      { id: 'site', nome: 'Site do fornecedor', tipo: 'servidor', ip: SITE, alvo: false },
      ...(this.responder() ? [] : [{ id: 'estranho' as No, nome: 'Alguém de fora', tipo: 'notebook', ip: '45.33.12.7', alvo: false }]),
    ];
    return lista.map((n) => ({ ...n, ...P[n.id] }));
  });
  protected readonly linhas = computed(() => {
    const P = this.pos();
    const dentro: No[] = this.responder() ? ['ana', 'bruno', 'celular'] : ['ana', 'bruno'];
    const fora: No[] = this.responder() ? ['site'] : ['site', 'estranho'];
    const l = (a: No, b: No, f: boolean) => ({ x1: P[a].x, y1: P[a].y, x2: P[b].x, y2: P[b].y, fora: f });
    return [...dentro.map((d) => l(d, 'roteador', false)), ...fora.map((f) => l('roteador', f, true))];
  });

  // traduzir
  protected readonly passo = signal(0);
  protected readonly passoAtual = computed(() => ROTEIRO[Math.min(this.passo(), ROTEIRO.length - 1)]);
  protected readonly pacoteEm = computed(() => {
    const p = this.passoAtual().pacote;
    return p ? this.pos()[p] : null;
  });

  // responder
  protected readonly casos = computed(() => {
    const c = Array.isArray(this.dados()?.casos) ? this.dados().casos! : [];
    const v = c.map((x) => Math.round(Number(x))).filter((x) => x >= 1 && x <= 65535);
    return v.length ? v : [40002, 40003, 40001, 3389];
  });
  protected readonly caso = signal(0);
  protected readonly casoAtual = computed(() => this.casos()[this.caso()] ?? null);
  protected readonly fim = computed(() => this.caso() >= this.casos().length);
  protected readonly certo = signal<No | null>(null);
  protected readonly errado = signal<No | 'ninguem' | null>(null);
  protected readonly retorno = signal<{ ok: boolean; texto: string } | null>(null);

  protected readonly tabelaVista = computed(() => (this.responder() ? TABELA_TODA : TABELA_TODA.slice(0, this.passoAtual().linhas)));
  protected readonly destaque = computed(() => (this.responder() ? null : this.passoAtual().destaca ?? null));
  protected readonly ativo = computed<No | null>(() => (this.responder() ? null : this.passoAtual().ativo));

  protected readonly descricao = computed(() => this.responder()
    ? `Rede da Daten com Ana (192.168.1.25), Bruno (192.168.1.26) e o celular da visita (192.168.1.40), ligados ao roteador, que sai para a internet como ${PUBLICO}.`
    : `Passo ${this.passo() + 1} de ${ROTEIRO.length}. ${this.passoAtual().texto}`);

  readonly exercicioConcluido = computed<boolean | null>(() => (this.responder() ? this.fim() : null));

  readonly passosGuia = computed<readonly PassoGuia[]>(() => {
    if (this.responder()) {
      const c = this.casos()[0];
      const l = TABELA_TODA.find((x) => x.porta === c);
      return [
        { alvo: '.rn-tabela', texto: 'Esta é a tabela do roteador: cada linha liga um aparelho de dentro, com a porta dele, a uma porta do endereço público da Daten.' },
        { alvo: '.rn-caso', texto: `Chegou uma resposta para ${PUBLICO}:${c}. O roteador procura a porta ${c} na coluna da direita da tabela.` },
        l
          ? { alvo: `[data-no="${l.quem}"]`, clicar: true, texto: `A porta ${c} está na linha de ${l.dentro}: é o ${l.nome.toLowerCase()}. Toque nele para entregar.` }
          : { alvo: '[data-no="ninguem"]', clicar: true, texto: `Nenhuma linha tem a porta ${c}: ninguém de dentro pediu nada. Toque em "Ninguém".` },
        { alvo: '.vz-explica', texto: 'Siga com as outras respostas, sempre pela porta de destino.' },
      ];
    }
    return [
      { alvo: '.vz-bt-play', clicar: true, texto: 'A Ana e o Bruno têm endereços privados, que não andam na internet. Toque no play e veja como o roteador faz os dois navegarem com um endereço público só.' },
      { alvo: '.rn-etq', texto: 'A etiqueta do pacote mostra o remetente e o destino. Repare no que muda, em amarelo, quando o pacote passa pelo roteador.' },
      { alvo: '.rn-tabela', texto: 'Cada troca vira uma linha na tabela. É com ela que o roteador sabe para quem devolver a resposta.' },
    ];
  });
  readonly chaveGuia = computed(() => 'rede-nat:' + (this.responder() ? 'responder' : 'traduzir'));

  constructor() {
    if (typeof matchMedia === 'function') {
      const mq = matchMedia('(max-width: 640px)');
      const ouvir = (e: MediaQueryListEvent) => this.estreito.set(e.matches);
      mq.addEventListener('change', ouvir);
      inject(DestroyRef).onDestroy(() => mq.removeEventListener('change', ouvir));
    }
    effect(() => {
      this.dados();
      untracked(() => {
        this.passo.set(0);
        this.caso.set(0);
        this.certo.set(null);
        this.errado.set(null);
        this.retorno.set(null);
      });
    });
  }

  protected entregar(quem: No | 'ninguem'): void {
    const c = this.casoAtual();
    if (c === null) return;
    const l = TABELA_TODA.find((x) => x.porta === c);
    const certo: No | 'ninguem' = l ? l.quem : 'ninguem';
    if (quem === certo) {
      this.errado.set(null);
      this.certo.set(quem === 'ninguem' ? null : quem);
      this.retorno.set({ ok: true, texto: l
        ? `Isso: a porta ${c} está na linha de ${l.dentro}. O roteador troca o destino para esse endereço e entrega ao ${l.nome.toLowerCase()}.`
        : `Isso: nenhuma linha tem a porta ${c}. Ninguém de dentro abriu essa conversa, então o roteador descarta o pacote. É por isso que o NAT também protege a rede.` });
      this.caso.update((i) => i + 1);
    } else {
      this.errado.set(quem);
      this.certo.set(null);
      this.retorno.set({ ok: false, texto: l
        ? `Não. Procure a porta ${c} na coluna da direita da tabela: ela está na linha de ${l.dentro}.`
        : `Não. Procure a porta ${c} na tabela: nenhuma linha tem essa porta.` });
    }
  }
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}
