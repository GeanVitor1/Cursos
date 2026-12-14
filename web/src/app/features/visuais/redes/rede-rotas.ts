import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import type { PassoGuia } from '../comum/guia';
import { lerIpv4, mesmaRede } from './ip-logica';
import { type Enlace, type Rota, chaveEnlace, custoDoCaminho, escolherRota, menorCaminho } from './rotas-logica';

/**
 * Cena "rede-rotas": como o roteador escolhe por onde mandar cada pacote.
 *
 * ```yaml
 * visual:
 *   componente: rede-rotas
 *   modo: tabela   # tabela (padrão): seis pacotes chegam ao roteador da matriz; a pessoa toca na linha da tabela de
 *                  #   rotas que ele usa (a mais específica que contém o endereço) (exercício)
 *                  # caminho: um mapa de roteadores com o custo de cada ligação; a pessoa monta o caminho mais barato
 *                  #   da matriz ao data center, e depois uma ligação cai e ela recalcula (exercício)
 * ```
 *
 * Exercício (trava o Continuar): os dois modos.
 */
export interface DadosRedeRotas {
  readonly componente?: string;
  readonly titulo?: string;
  readonly modo?: 'tabela' | 'caminho';
}

interface RotaVista extends Rota { readonly via: string; readonly nome: string }
const ROTAS: readonly RotaVista[] = [
  { destino: '192.168.1.0', prefixo: 24, saida: 'lan', via: 'direto', nome: 'Rede do escritório' },
  { destino: '10.20.0.0', prefixo: 16, saida: 'filial', via: '10.0.0.2', nome: 'Filial' },
  { destino: '10.20.5.0', prefixo: 24, saida: 'galpao', via: '10.0.0.6', nome: 'Galpão da filial' },
  { destino: '0.0.0.0', prefixo: 0, saida: 'provedor', via: '200.150.10.1', nome: 'Provedor (internet)' },
];
const PACOTES: readonly { ip: string; quem: string }[] = [
  { ip: '192.168.1.40', quem: 'a impressora do escritório' },
  { ip: '10.20.3.7', quem: 'o sistema de estoque da filial' },
  { ip: '10.20.5.9', quem: 'o leitor de código de barras do galpão' },
  { ip: '8.8.8.8', quem: 'um servidor na internet' },
  { ip: '10.30.1.1', quem: 'um endereço que nenhuma rota conhece' },
  { ip: '192.168.2.5', quem: 'um endereço parecido com o do escritório' },
];

interface No { readonly id: string; readonly nome: string; readonly x: number; readonly y: number }
const NOS: readonly No[] = [
  { id: 'A', nome: 'Matriz', x: 9, y: 50 },
  { id: 'B', nome: 'B', x: 38, y: 16 },
  { id: 'C', nome: 'C', x: 38, y: 84 },
  { id: 'D', nome: 'D', x: 66, y: 50 },
  { id: 'E', nome: 'Data center', x: 91, y: 50 },
];
const ENLACES: readonly Enlace[] = [
  { a: 'A', b: 'B', custo: 10 }, { a: 'A', b: 'C', custo: 5 }, { a: 'B', b: 'D', custo: 10 }, { a: 'C', b: 'D', custo: 20 },
  { a: 'B', b: 'E', custo: 30 }, { a: 'D', b: 'E', custo: 5 }, { a: 'C', b: 'E', custo: 40 },
];
const CAI = chaveEnlace('B', 'D');

@Component({
  selector: 'td-vz-rede-rotas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz rt" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        @if (modo() === 'tabela') {
          <span class="vz-chip" [class.ok]="fimTabela()">{{ fimTabela() ? 'Pacotes entregues' : 'Pacote ' + (indice() + 1) + ' de ' + pacotes.length }}</span>
        } @else {
          <span class="vz-chip" [class.ok]="fimCaminho()">{{ fimCaminho() ? 'Caminhos achados' : etapa() === 0 ? 'Caminho mais barato' : 'Uma ligação caiu' }}</span>
        }
      </div>
      <div class="vz-palco rt-palco">
        @if (modo() === 'tabela') {
          <div class="rt-pacote" aria-live="polite">
            @if (pacote(); as p) {
              <span class="rt-k">Chegou um pacote</span>
              <p>Para <b class="tnum">{{ p.ip }}</b>, {{ p.quem }}. Toque na linha da tabela que o roteador usa.</p>
            } @else {
              <span class="rt-k ok">Pronto</span>
              <p>Entre as linhas que servem, o roteador fica com a mais específica (o maior número depois da barra). A linha 0.0.0.0/0 serve para tudo e só é usada quando nenhuma outra serve.</p>
            }
          </div>
          <div class="rt-tab" role="table" aria-label="Tabela de rotas do roteador da matriz">
            <div class="rt-l rt-cab" role="row"><span>Destino</span><span>Vai por</span><span class="rt-nome-c">Para onde</span></div>
            @for (r of rotas; track r.saida) {
              <button type="button" class="rt-l rt-linha" role="row" [attr.data-saida]="r.saida" [attr.data-marca]="marcaLinha(r.saida)"
                [disabled]="!pacote() || certo()" (click)="tocarLinha(r)">
                <span class="tnum">{{ r.destino }}/{{ r.prefixo }}</span>
                <span class="tnum">{{ r.via }}</span>
                <span class="rt-nome-c">{{ r.nome }}</span>
              </button>
            }
          </div>
          @if (certo() && pacote()) { <button type="button" class="btn btn-primary btn-sm rt-prox" (click)="proximo()">{{ indice() === pacotes.length - 1 ? 'Concluir' : 'Próximo pacote' }}</button> }
        } @else {
          <div class="rt-pacote" aria-live="polite">
            @if (!fimCaminho()) {
              <span class="rt-k">{{ etapa() === 0 ? 'Missão' : 'A ligação B–D caiu' }}</span>
              <p>{{ etapa() === 0
                ? 'O número em cada ligação é o custo dela: quanto menor, melhor. Monte o caminho mais barato da Matriz até o Data center, tocando nos roteadores em ordem.'
                : 'Os roteadores perceberam a queda. Qual é agora o caminho mais barato? Monte de novo, a partir da Matriz.' }}</p>
            } @else {
              <span class="rt-k ok">Pronto</span>
              <p>Os roteadores somam os custos e escolhem o menor total. Quando uma ligação cai, eles refazem a conta sozinhos e o tráfego muda de caminho.</p>
            }
          </div>
          <div class="rt-mapa"><div class="rt-area">
            <svg class="rt-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              @for (e of enlaces; track e.a + e.b) {
                <line [attr.x1]="no(e.a).x" [attr.y1]="no(e.a).y" [attr.x2]="no(e.b).x" [attr.y2]="no(e.b).y"
                  [class.usado]="noCaminho(e)" [class.caido]="caido(e)" vector-effect="non-scaling-stroke" />
              }
            </svg>
            @for (e of enlaces; track e.a + e.b) {
              <span class="rt-custo tnum" [class.caido]="caido(e)" [class.usado]="noCaminho(e)"
                [style.left.%]="rotulo(e).x" [style.top.%]="rotulo(e).y">{{ caido(e) ? '✕' : e.custo }}</span>
            }
            @for (n of nos; track n.id) {
              <button type="button" class="rt-no" [attr.data-no]="n.id" [style.left.%]="n.x" [style.top.%]="n.y"
                [class.no-cam]="caminho().includes(n.id)" [class.dica]="dicaNo() === n.id" [disabled]="fimCaminho() || resolvido()"
                (click)="tocarNo(n.id)" [attr.aria-label]="'Roteador ' + n.nome">
                <span class="rt-no-id">{{ n.id }}</span>
                @if (n.nome !== n.id) { <span class="rt-no-n">{{ n.nome }}</span> }
              </button>
            }
          </div>
          </div>
          <div class="rt-soma" aria-live="polite">
            <span>Caminho: <b>{{ caminho().join(' → ') }}</b></span>
            <span>Custo: <b class="tnum">{{ custoAtual() }}</b></span>
            @if (caminho().length > 1 && !resolvido()) { <button type="button" class="rt-limpar" (click)="limpar()">Recomeçar</button> }
          </div>
          @if (resolvido() && etapa() === 0) { <button type="button" class="btn btn-primary btn-sm rt-prox" (click)="derrubar()">Derrubar a ligação B–D</button> }
        }
        @if (retorno(); as r) { <p class="vz-explica" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p> }
      </div>
    </figure>
  `,
  styles: `
    .rt-palco { display: flex; flex-direction: column; gap: 12px; }
    .rt-palco .vz-explica { margin: 0; }
    .rt-pacote { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .rt-pacote p { margin: 4px 0 0; font-size: var(--t-15, 15px); line-height: 1.5; color: var(--ink); }
    .rt-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
    .rt-k.ok { color: var(--ok-ink); }
    .rt-tab { display: flex; flex-direction: column; border: 1px solid var(--line); border-radius: 12px; overflow: hidden; background: var(--surface); }
    .rt-l { display: grid; grid-template-columns: 1.25fr 1fr 1.3fr; gap: 8px; align-items: center; padding: 10px 12px; border: 0; border-top: 1px solid var(--line); background: transparent; font: inherit; font-size: var(--t-14, 14px); color: var(--ink); text-align: left; }
    .rt-cab { border-top: 0; font-size: 11px; font-weight: 700; color: var(--ink-3); text-transform: uppercase; background: var(--bg); }
    .rt-linha { cursor: pointer; transition: background var(--dur); }
    .rt-linha .tnum { font-family: var(--f-mono); font-size: 13px; }
    .rt-linha:hover:not(:disabled) { background: var(--accent-soft); }
    .rt-linha:disabled { cursor: default; }
    .rt-linha[data-marca="certa"] { background: var(--ok-soft); box-shadow: inset 4px 0 0 var(--ok); }
    .rt-linha[data-marca="errada"] { background: var(--risk-soft); box-shadow: inset 4px 0 0 var(--risk); }
    .rt-prox { align-self: flex-start; }
    .rt-mapa { position: relative; aspect-ratio: 16 / 10; min-height: 220px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .rt-area { position: absolute; inset: 12% 9% 16%; }
    .rt-svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
    .rt-svg line { stroke: var(--line-strong); stroke-width: 3; transition: stroke var(--dur); }
    .rt-svg line.usado { stroke: var(--accent); stroke-width: 5; }
    .rt-svg line.caido { stroke: var(--risk); stroke-dasharray: 6 5; }
    .rt-custo, .rt-no { position: absolute; transform: translate(-50%, -50%); }
    .rt-custo { padding: 1px 6px; border-radius: 6px; background: var(--surface); border: 1px solid var(--line-strong); font: 700 12.5px/1.4 var(--f-mono); color: var(--ink-2); }
    .rt-custo.usado { border-color: var(--accent); color: var(--accent-ink); }
    .rt-custo.caido { border-color: var(--risk); color: var(--risk-ink); }
    .rt-no { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 0; border: 0; background: transparent; font: inherit; color: var(--ink); cursor: pointer; }
    .rt-no:disabled { cursor: default; }
    .rt-no-id { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; font-size: 15px; background: var(--bg); border: 2px solid var(--line-strong); transition: background var(--dur), border-color var(--dur); }
    .rt-no:hover:not(:disabled) .rt-no-id { border-color: var(--accent); }
    .rt-no.no-cam .rt-no-id { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
    .rt-no.dica .rt-no-id { box-shadow: 0 0 0 4px var(--accent-soft); animation: rt-pulsa 1.2s ease-in-out infinite; }
    @keyframes rt-pulsa { 50% { box-shadow: 0 0 0 8px var(--accent-soft); } }
    .rt-no-n { position: absolute; top: 100%; margin-top: 2px; font-size: 11.5px; font-weight: 700; color: var(--ink-2); white-space: nowrap; }
    .rt-soma { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; font-size: var(--t-14, 14px); color: var(--ink-2); }
    .rt-soma b { color: var(--ink); }
    .rt-limpar { margin-left: auto; padding: 4px 10px; border-radius: 8px; border: 1px solid var(--line-strong); background: var(--surface); font: inherit; font-size: 13px; color: var(--ink); cursor: pointer; }
    @media (max-width: 640px) {
      .rt-l { grid-template-columns: 1.3fr 1fr; padding: 9px 10px; }
      .rt-nome-c { grid-column: 1 / -1; font-size: 12px; color: var(--ink-3); margin-top: -4px; }
      .rt-cab .rt-nome-c { display: none; }
      .rt-mapa { aspect-ratio: 1 / 1; }
      .rt-area { inset: 10% 7% 14%; }
      .rt-no-id { width: 34px; height: 34px; }
      .rt-custo { font-size: 11.5px; padding: 0 4px; }
    }
  `,
})
export default class RedeRotas {
  readonly dados = input.required<DadosRedeRotas>();
  protected readonly rotas = ROTAS;
  protected readonly pacotes = PACOTES;
  protected readonly nos = NOS;
  protected readonly enlaces = ENLACES;

  protected readonly modo = computed<'tabela' | 'caminho'>(() => (this.dados()?.modo === 'caminho' ? 'caminho' : 'tabela'));
  protected readonly titulo = computed(() => (typeof this.dados()?.titulo === 'string' && this.dados().titulo)
    || (this.modo() === 'caminho' ? 'O caminho mais barato' : 'A tabela de rotas do roteador da matriz'));

  // tabela
  protected readonly indice = signal(0);
  protected readonly certo = signal(false);
  protected readonly errada = signal<string | null>(null);
  protected readonly pacote = computed(() => PACOTES[this.indice()] ?? null);
  protected readonly fimTabela = computed(() => this.indice() >= PACOTES.length);

  // caminho
  protected readonly etapa = signal<0 | 1>(0);
  protected readonly caminho = signal<readonly string[]>(['A']);
  protected readonly resolvido = signal(false);
  protected readonly erros = signal(0);
  protected readonly fimCaminho = computed(() => this.etapa() === 1 && this.resolvido());
  private readonly caidos = computed(() => (this.etapa() === 1 ? [CAI] : []));
  protected readonly custoAtual = computed(() => custoDoCaminho(ENLACES, this.caminho(), this.caidos()) ?? 0);
  private readonly melhor = computed(() => menorCaminho(ENLACES, 'A', 'E', this.caidos())!);
  protected readonly dicaNo = computed(() => {
    if (this.modo() !== 'caminho' || this.resolvido() || this.erros() < 2) return null;
    const c = this.caminho();
    const m = this.melhor().caminho;
    const ok = c.every((x, i) => m[i] === x);
    return ok ? m[c.length] ?? null : null;
  });

  protected readonly retorno = signal<{ ok: boolean; texto: string } | null>(null);

  readonly exercicioConcluido = computed<boolean | null>(() => (this.modo() === 'caminho' ? this.fimCaminho() : this.fimTabela()));

  readonly passosGuia = computed<readonly PassoGuia[]>(() => this.modo() === 'caminho'
    ? [
      { alvo: '.rt-mapa', texto: 'Cinco roteadores ligados entre si. O número em cada ligação é o custo: quanto menor, mais rápida e melhor é a ligação.' },
      { alvo: '.rt-no[data-no="A"]', texto: 'O caminho sempre começa na Matriz, que já está marcada. Daqui dá para ir para B (custo 10) ou para C (custo 5).' },
      { alvo: '.rt-no[data-no="B"]', clicar: true, texto: 'Ir por C parece mais barato no primeiro trecho, mas o que vale é o total até o Data center. Toque em B.' },
      { alvo: '.rt-soma', texto: 'O custo vai somando a cada roteador. Continue até o Data center e compare os totais. Se errar, toque em Recomeçar.' },
    ]
    : [
      { alvo: '.rt-pacote', texto: 'Chegou ao roteador da matriz um pacote para 192.168.1.40. Ele consulta a tabela para decidir por onde mandar.' },
      { alvo: '.rt-tab', texto: 'Cada linha diz: endereços desta faixa vão por aqui. "Direto" é a rede do próprio escritório, sem passar por outro roteador.' },
      { alvo: '.rt-linha[data-saida="lan"]', clicar: true, texto: '192.168.1.40 está dentro de 192.168.1.0/24, que vai até 192.168.1.255. Toque nessa linha.' },
      { alvo: '.rt-linha[data-saida="provedor"]', texto: 'Repare na última linha, 0.0.0.0/0: ela serve para qualquer endereço, mas é a menos específica de todas. Ela só vale quando nenhuma outra serve.' },
    ]);
  readonly chaveGuia = computed(() => 'rede-rotas:' + this.modo());

  constructor() {
    effect(() => {
      this.modo();
      untracked(() => {
        this.indice.set(0); this.certo.set(false); this.errada.set(null);
        this.etapa.set(0); this.caminho.set(['A']); this.resolvido.set(false); this.erros.set(0);
        this.retorno.set(null);
      });
    });
  }

  // ---- tabela ----
  protected marcaLinha(saida: string): 'certa' | 'errada' | null {
    if (this.certo() && this.pacote() && escolherRota(ROTAS, this.pacote()!.ip)?.saida === saida) return 'certa';
    return this.errada() === saida ? 'errada' : null;
  }

  protected tocarLinha(r: RotaVista): void {
    const p = this.pacote();
    if (!p || this.certo()) return;
    const certa = escolherRota(ROTAS, p.ip)!;
    if (r.saida === certa.saida) {
      this.certo.set(true);
      this.errada.set(null);
      this.retorno.set({ ok: true, texto: this.explicarCerta(p.ip, certa) });
      return;
    }
    this.errada.set(r.saida);
    const serve = mesmaRede(lerIpv4(p.ip)!, lerIpv4(r.destino)!, r.prefixo);
    const texto = !serve
      ? `${p.ip} não está na faixa ${r.destino}/${r.prefixo}. ${this.faixaTexto(r)}`
      : r.prefixo === 0
        ? `A linha 0.0.0.0/0 serve para qualquer endereço, mas existe outra linha mais específica que também contém ${p.ip}. Ela vence.`
        : `Essa linha serve (${p.ip} está em ${r.destino}/${r.prefixo}), mas há outra ainda mais específica, com número maior depois da barra, que também contém ${p.ip}.`;
    this.retorno.set({ ok: false, texto });
  }

  private faixaTexto(r: RotaVista): string {
    if (r.prefixo === 24) return `Essa faixa vai de ${r.destino} até ${r.destino.replace(/\.0$/, '.255')}: só os três primeiros números ficam fixos.`;
    if (r.prefixo === 16) return 'Essa faixa é tudo que começa com 10.20.: só os dois primeiros números ficam fixos.';
    return '';
  }

  private explicarCerta(ip: string, r: Rota): string {
    if (r.prefixo === 0) {
      return ip === '8.8.8.8'
        ? 'Isso: nenhuma linha do escritório ou da filial contém 8.8.8.8, então vale a rota padrão, que manda para o provedor.'
        : `Isso: ${ip} parece com as outras faixas, mas não está em nenhuma delas. Vale a rota padrão, para o provedor.`;
    }
    if (r.saida === 'galpao') return `Isso: ${ip} está em 10.20.0.0/16 e também em 10.20.5.0/24. O /24 é mais específico, então o pacote vai para o galpão, por 10.0.0.6.`;
    if (r.saida === 'filial') return `Isso: ${ip} está em 10.20.0.0/16 (tudo que começa com 10.20.) e não está no 10.20.5.0/24. Vai para a filial, por 10.0.0.2.`;
    return `Isso: ${ip} está na rede do próprio escritório. O roteador entrega direto, sem passar por outro roteador.`;
  }

  protected proximo(): void {
    this.indice.update((i) => i + 1);
    this.certo.set(false);
    this.errada.set(null);
    this.retorno.set(null);
  }

  // ---- caminho ----
  protected no(id: string): No { return NOS.find((n) => n.id === id)!; }
  /** Onde fica o número do custo: no meio da ligação; nas duas ligações longas até o Data center, um pouco acima ou abaixo, para não encostar nas outras. */
  protected rotulo(e: Enlace): { x: number; y: number } {
    const a = this.no(e.a);
    const b = this.no(e.b);
    const k = chaveEnlace(e.a, e.b);
    const dy = k === 'B-E' ? -9 : k === 'C-E' ? 9 : 0;
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + dy };
  }

  protected caido(e: Enlace): boolean { return this.caidos().includes(chaveEnlace(e.a, e.b)); }
  protected noCaminho(e: Enlace): boolean {
    const c = this.caminho();
    for (let i = 1; i < c.length; i++) if (chaveEnlace(c[i - 1], c[i]) === chaveEnlace(e.a, e.b)) return true;
    return false;
  }

  protected tocarNo(id: string): void {
    if (this.resolvido()) return;
    const c = this.caminho();
    const ultimo = c[c.length - 1];
    if (id === ultimo) return;
    if (c.includes(id)) { this.retorno.set({ ok: false, texto: `O caminho já passou por ${this.no(id).nome}. Toque em Recomeçar para montar outro.` }); return; }
    const k = chaveEnlace(ultimo, id);
    const e = ENLACES.find((x) => chaveEnlace(x.a, x.b) === k);
    if (!e) { this.retorno.set({ ok: false, texto: `${this.no(ultimo).nome} não tem ligação direta com ${this.no(id).nome}. Siga uma das linhas que saem de ${this.no(ultimo).nome}.` }); return; }
    if (this.caidos().includes(k)) { this.retorno.set({ ok: false, texto: 'Essa ligação caiu: nada passa por ela agora.' }); return; }
    const novo = [...c, id];
    this.caminho.set(novo);
    this.retorno.set(null);
    if (id !== 'E') return;
    const custo = custoDoCaminho(ENLACES, novo, this.caidos())!;
    const m = this.melhor();
    if (custo === m.custo) {
      this.resolvido.set(true);
      this.erros.set(0);
      this.retorno.set({ ok: true, texto: this.etapa() === 0
        ? `Isso: ${novo.join(' → ')} custa ${custo}. Começar por C parecia mais barato (5), mas depois de C só há ligações caras. Agora veja o que acontece se uma ligação cair.`
        : `Isso: ${novo.join(' → ')} custa ${custo}. É mais caro que antes (25), mas é o melhor que sobrou. O tráfego mudou de caminho sem ninguém mexer em nada.` });
      return;
    }
    this.erros.update((n) => n + 1);
    this.retorno.set({ ok: false, texto: `Esse caminho chega, mas custa ${custo}. Existe outro que custa menos: some os números de cada trecho e compare. Toque em Recomeçar.`
      + (this.erros() >= 2 ? ' O roteador que pulsa é o próximo passo do caminho mais barato.' : '') });
  }

  protected limpar(): void {
    this.caminho.set(['A']);
    this.retorno.set(null);
  }

  protected derrubar(): void {
    this.etapa.set(1);
    this.caminho.set(['A']);
    this.resolvido.set(false);
    this.erros.set(0);
    this.retorno.set(null);
  }
}
