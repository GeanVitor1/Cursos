import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import type { PassoGuia } from '../comum/guia';
import { Aparelho, type TipoAparelho } from './aparelho';
import { type LinhaMac, processarQuadro } from './switch-logica';

/**
 * Cena "rede-switch": um switch com os aparelhos ligados nas portas e a tabela de endereços MAC.
 *
 * ```yaml
 * visual:
 *   componente: rede-switch
 *   modo: aprender   # aprender (padrão): cinco envios guiados; o switch aprende os MAC, inunda quando não conhece e
 *                    #   manda direto quando conhece (exercício)
 *                    # vlan: separar as portas em VLANs por setor e ver o broadcast ficar dentro da VLAN (exercício)
 * ```
 *
 * Exercício (trava o Continuar): os dois modos.
 */
export interface DadosRedeSwitch {
  readonly componente?: string;
  readonly titulo?: string;
  readonly modo?: 'aprender' | 'vlan';
}

interface Disp { readonly porta: number; readonly nome: string; readonly mac: string; readonly tipo: TipoAparelho; readonly setor?: string; readonly vlan?: number }
type Fase = 'parado' | 'sobe' | 'desce' | 'fim';

const DISP_APRENDER: readonly Disp[] = [
  { porta: 1, nome: 'Ana', mac: '…A1', tipo: 'desktop' },
  { porta: 2, nome: 'Bruno', mac: '…B2', tipo: 'desktop' },
  { porta: 3, nome: 'Carla', mac: '…C3', tipo: 'notebook' },
  { porta: 4, nome: 'Impressora', mac: '…D4', tipo: 'impressora' },
];
const MISSOES_APRENDER: readonly { de: number; para: number; pedido: string }[] = [
  { de: 1, para: 2, pedido: 'O switch acabou de ligar e a tabela está vazia. A Ana manda um arquivo para o Bruno: toque na Ana e depois no Bruno.' },
  { de: 2, para: 1, pedido: 'O Bruno responde à Ana. Toque no Bruno e depois na Ana, e compare com o envio anterior.' },
  { de: 1, para: 2, pedido: 'A Ana manda outra parte do arquivo para o Bruno.' },
  { de: 3, para: 4, pedido: 'A Carla manda imprimir. Toque na Carla e depois na impressora.' },
  { de: 4, para: 3, pedido: 'A impressora avisa a Carla que terminou.' },
];

const VLANS: Record<number, { nome: string; cor: string }> = {
  1: { nome: 'Padrão', cor: 'padrao' }, 10: { nome: 'Compras', cor: 'v10' }, 20: { nome: 'Financeiro', cor: 'v20' }, 30: { nome: 'Visitantes', cor: 'v30' },
};
const DISP_VLAN: readonly Disp[] = [
  { porta: 1, nome: 'Ana', mac: '…A1', tipo: 'desktop', setor: 'Com\u00adpras', vlan: 10 },
  { porta: 2, nome: 'Bruno', mac: '…B2', tipo: 'desktop', setor: 'Com\u00adpras', vlan: 10 },
  { porta: 3, nome: 'Carla', mac: '…C3', tipo: 'desktop', setor: 'Finan\u00adceiro', vlan: 20 },
  { porta: 4, nome: 'Diego', mac: '…E5', tipo: 'notebook', setor: 'Finan\u00adceiro', vlan: 20 },
  { porta: 5, nome: 'Visi\u00adtante', mac: '…F6', tipo: 'celular', setor: 'Visi\u00adtas', vlan: 30 },
  { porta: 6, nome: 'Impres\u00adsora', mac: '…D4', tipo: 'impressora', setor: 'Com\u00adpras', vlan: 10 },
];
const CICLO = [10, 20, 30];

@Component({
  selector: 'td-vz-rede-switch',
  imports: [Aparelho],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz sw" [class.sw-seis]="modo() === 'vlan'" lang="pt-BR" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        @if (modo() === 'aprender') {
          <span class="vz-chip" [class.ok]="fim()">{{ fim() ? 'Envios feitos' : 'Envio ' + (indice() + 1) + ' de ' + missoes.length }}</span>
        } @else {
          <span class="vz-chip" [class.ok]="vlanOk()">{{ vlanOk() ? 'VLANs separadas' : 'Separe as portas' }}</span>
        }
      </div>
      <div class="vz-palco sw-palco">
        <div class="sw-missao" aria-live="polite">
          @if (modo() === 'aprender') {
            @if (missaoAtual(); as m) { <span class="sw-k">Envio {{ indice() + 1 }}</span><p>{{ m.pedido }}</p> }
            @else { <span class="sw-k ok">Pronto</span><p>O switch aprende sozinho quem está em cada porta, olhando o remetente de cada quadro. Quando não conhece o destino, manda para todos.</p> }
          } @else if (!vlanOk()) {
            <span class="sw-k">Missão</span><p>Visitantes e Compras não podem receber nada do Financeiro. Toque na etiqueta de cada porta até ela ficar na VLAN do setor do aparelho, e toque em Aplicar.</p>
          } @else {
            <span class="sw-k ok">Teste</span><p>Toque em qualquer aparelho para ele mandar um aviso para todos (broadcast) e veja até onde o aviso vai.</p>
          }
        </div>

        <div class="sw-rede" [style.--n]="disp().length">
          <div class="sw-switch">
            <span class="sw-switch-n">Switch</span>
            <div class="sw-portas">
              @for (d of disp(); track d.porta) {
                <span class="sw-porta" [attr.data-vlan]="modo() === 'vlan' ? vlanCor(d.porta) : null" [class.ativa]="portaAtiva(d.porta)">{{ d.porta }}</span>
              }
            </div>
          </div>
          <div class="sw-cabos">
            @for (d of disp(); track d.porta) {
              <span class="sw-cabo" [class.ativa]="portaAtiva(d.porta)">
                @if (fase() === 'sobe' && d.porta === envio()?.de) { <i class="sw-env sobe" aria-hidden="true"></i> }
                @if (fase() === 'desce' && envio()?.saidas?.includes(d.porta)) { <i class="sw-env desce" aria-hidden="true"></i> }
              </span>
            }
          </div>
          <div class="sw-aparelhos">
            @for (d of disp(); track d.porta) {
              <button type="button" class="sw-ap" [attr.data-porta]="d.porta" [class.sel]="de() === d.porta" [attr.data-marca]="marca(d.porta)"
                [disabled]="ocupado()" (click)="tocar(d.porta)" [attr.aria-label]="d.nome + ', porta ' + d.porta">
                <td-vz-aparelho class="sw-ic" [tipo]="d.tipo" />
                <b>{{ d.nome }}</b>
                <span class="sw-mac tnum">{{ d.mac }}</span>
                @if (marca(d.porta); as mk) { <span class="sw-marca">{{ mk === 'recebeu' ? '✓ recebeu' : mk === 'descartou' ? '✕ descartou' : '' }}</span> }
              </button>
            }
          </div>
          @if (modo() === 'vlan') {
            <div class="sw-vlans">
              @for (d of disp(); track d.porta) {
                <div class="sw-vcel">
                  <span class="sw-setor">{{ d.setor }}</span>
                  <button type="button" class="sw-vlan" [attr.data-porta]="d.porta" [attr.data-vlan]="vlanCor(d.porta)" [disabled]="vlanOk()" (click)="ciclar(d.porta)"><span class="sw-vlan-k">VLAN </span>{{ vlanDe(d.porta) }}</button>
                </div>
              }
            </div>
          }
        </div>

        @if (modo() === 'vlan') {
          <div class="sw-leg" aria-hidden="true">
            @for (v of [10, 20, 30]; track v) { <span><i [attr.data-vlan]="'v' + v"></i>VLAN {{ v }}: {{ nomeVlan(v) }}</span> }
          </div>
          @if (!vlanOk()) { <button type="button" class="btn btn-primary btn-sm sw-aplicar" (click)="aplicar()">Aplicar</button> }
        } @else {
          <div class="sw-tab" role="table" aria-label="Tabela de endereços MAC do switch">
            <div class="sw-tab-l sw-tab-cab" role="row"><span>Porta</span><span>Endereço MAC</span><span>Quem é</span></div>
            @for (l of tabela(); track l.mac) {
              <div class="sw-tab-l" role="row" [class.nova]="l.mac === novaLinha()"><span class="tnum">{{ l.porta }}</span><span class="tnum">{{ l.mac }}</span><span>{{ nomeDoMac(l.mac) }}</span></div>
            } @empty {
              <div class="sw-tab-vazia">Tabela vazia: o switch ainda não sabe quem está em cada porta.</div>
            }
          </div>
        }
        @if (retorno(); as r) { <p class="vz-explica" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p> }
      </div>
    </figure>
  `,
  styles: `
    .sw-palco { display: flex; flex-direction: column; gap: 12px; }
    .sw-palco .vz-explica { margin: 0; }
    .sw-missao { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .sw-missao p { margin: 4px 0 0; font-size: var(--t-15, 15px); line-height: 1.5; color: var(--ink); }
    .sw-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
    .sw-k.ok { color: var(--ok-ink); }
    .sw-rede { --n: 4; display: flex; flex-direction: column; padding: 12px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .sw-switch { display: flex; flex-direction: column; gap: 6px; padding: 8px; border-radius: 10px; background: var(--bg); border: 2px solid var(--line-strong); }
    .sw-switch-n { font-size: 11.5px; font-weight: 700; color: var(--ink-3); text-transform: uppercase; letter-spacing: .04em; }
    .sw-portas, .sw-cabos, .sw-aparelhos, .sw-vlans { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 6px; }
    .sw-porta { justify-self: center; width: 30px; height: 22px; border-radius: 4px; display: grid; place-items: center; font: 700 12px/1 var(--f-mono); background: var(--surface); border: 1.5px solid var(--line-strong); color: var(--ink-2); transition: background var(--dur), border-color var(--dur); }
    .sw-porta.ativa { border-color: var(--accent); background: var(--accent-soft); color: var(--ink); }
    .sw-cabo { justify-self: center; position: relative; width: 3px; height: 54px; background: var(--line-strong); border-radius: 2px; transition: background var(--dur); }
    .sw-cabo.ativa { background: var(--accent); }
    .sw-env { position: absolute; left: 50%; width: 18px; height: 13px; margin-left: -9px; border-radius: 3px; background: var(--accent); border: 1.5px solid var(--accent-ink); }
    .sw-env::after { content: ''; position: absolute; inset: 1px 2px auto; height: 6px; border: solid var(--on-accent); border-width: 0 0 1.5px; transform: skewY(0); clip-path: polygon(0 0, 50% 100%, 100% 0); background: var(--on-accent); opacity: .5; }
    .sw-env.sobe { animation: sw-sobe 1.8s var(--ease) forwards; }
    .sw-env.desce { animation: sw-desce 1.8s var(--ease) forwards; }
    @keyframes sw-sobe { from { top: 100%; } to { top: -6px; } }
    @keyframes sw-desce { from { top: -6px; } to { top: 100%; } }
    .sw-ap { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 6px 2px; border-radius: 10px; border: 1.5px solid transparent; background: transparent; font: inherit; color: var(--ink); cursor: pointer; min-width: 0; }
    .sw-ap:hover:not(:disabled) { border-color: var(--accent); background: var(--accent-soft); }
    .sw-ap:disabled { cursor: default; }
    .sw-ap.sel { border-color: var(--accent); background: var(--accent-soft); }
    .sw-ap[data-marca="recebeu"] { border-color: var(--ok); background: var(--ok-soft); }
    .sw-ap[data-marca="descartou"] { opacity: .75; }
    .sw-ic { width: 40px; height: 40px; color: var(--ink-2); }
    .sw-ap b { font-size: 12.5px; overflow-wrap: anywhere; text-align: center; }
    .sw-mac { font: 11px/1.2 var(--f-mono); color: var(--ink-3); }
    .sw-marca { font-size: 11px; font-weight: 700; color: var(--ink-2); }
    .sw-ap[data-marca="recebeu"] .sw-marca { color: var(--ok-ink); }
    .sw-vlans { margin-top: 6px; }
    .sw-vcel { display: flex; flex-direction: column; align-items: center; gap: 3px; min-width: 0; }
    .sw-setor { font-size: 11px; color: var(--ink-3); text-align: center; overflow-wrap: anywhere; }
    .sw-vlan { width: 100%; padding: 5px 2px; border-radius: 7px; border: 1.5px solid var(--line-strong); background: var(--bg); font: 700 11.5px/1.1 var(--f-mono); color: var(--ink); cursor: pointer; }
    .sw-vlan:disabled { cursor: default; }
    [data-vlan="v10"] { --vc: var(--accent); }
    [data-vlan="v20"] { --vc: var(--warn); }
    [data-vlan="v30"] { --vc: var(--ok); }
    .sw-vlan[data-vlan^="v"], .sw-porta[data-vlan^="v"] { border-color: var(--vc); box-shadow: inset 0 -3px 0 var(--vc); }
    .sw-leg { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: var(--t-12); color: var(--ink-2); }
    .sw-leg span { display: inline-flex; align-items: center; gap: 5px; }
    .sw-leg i { width: 12px; height: 12px; border-radius: 3px; background: var(--vc); display: inline-block; }
    .sw-aplicar { align-self: flex-start; }
    .sw-tab { border: 1px solid var(--line); border-radius: 10px; overflow: hidden; background: var(--surface); }
    .sw-tab-l { display: grid; grid-template-columns: 60px 1fr 1fr; gap: 8px; padding: 7px 12px; border-top: 1px solid var(--line); font-size: var(--t-13); color: var(--ink); }
    .sw-tab-cab { border-top: 0; background: var(--surface-2, var(--bg)); font-size: 11px; font-weight: 700; color: var(--ink-3); text-transform: uppercase; }
    .sw-tab-l.nova { background: var(--ok-soft); animation: vz-surge var(--dur-slow) var(--ease); }
    .sw-tab-vazia { padding: 10px 12px; border-top: 1px solid var(--line); font-size: var(--t-13); color: var(--ink-3); }
    @media (max-width: 640px) {
      .sw-rede { padding: 8px; }
      .sw-portas, .sw-cabos, .sw-aparelhos, .sw-vlans { gap: 3px; }
      .sw-porta { width: 24px; }
      .sw-ic { width: 32px; height: 32px; }
      .sw-ap b { font-size: 11px; }
      .sw-ap b, .sw-setor { hyphens: manual; overflow-wrap: normal; }
      .sw-seis .sw-mac { display: none; }
      .sw-seis .sw-ap b { font-size: 10.5px; }
      .sw-seis .sw-setor { font-size: 10px; }
      .sw-seis .sw-vlan { font-size: 13px; padding: 6px 0; }
      .sw-seis .sw-vlan-k { display: block; font-size: 9.5px; color: var(--ink-3); }
    }
  `,
})
export default class RedeSwitch {
  readonly dados = input.required<DadosRedeSwitch>();
  protected readonly missoes = MISSOES_APRENDER;
  private readonly timers: ReturnType<typeof setTimeout>[] = [];

  protected readonly modo = computed<'aprender' | 'vlan'>(() => (this.dados()?.modo === 'vlan' ? 'vlan' : 'aprender'));
  protected readonly titulo = computed(() => (typeof this.dados()?.titulo === 'string' && this.dados().titulo)
    || (this.modo() === 'vlan' ? 'Um switch, três redes' : 'O switch aprende os endereços'));
  protected readonly disp = computed(() => (this.modo() === 'vlan' ? DISP_VLAN : DISP_APRENDER));

  protected readonly tabela = signal<readonly LinhaMac[]>([]);
  protected readonly novaLinha = signal<string | null>(null);
  protected readonly indice = signal(0);
  protected readonly de = signal<number | null>(null);
  protected readonly fase = signal<Fase>('parado');
  protected readonly envio = signal<{ de: number; para: number | null; saidas: readonly number[] } | null>(null);
  protected readonly retorno = signal<{ ok: boolean; texto: string } | null>(null);
  protected readonly vlans = signal<Readonly<Record<number, number>>>({});
  protected readonly vlanOk = signal(false);

  protected readonly missaoAtual = computed(() => MISSOES_APRENDER[this.indice()] ?? null);
  protected readonly fim = computed(() => this.indice() >= MISSOES_APRENDER.length);
  protected readonly ocupado = computed(() => this.fase() === 'sobe' || this.fase() === 'desce');

  readonly exercicioConcluido = computed<boolean | null>(() => (this.modo() === 'vlan' ? this.vlanOk() : this.fim()));

  readonly passosGuia = computed<readonly PassoGuia[]>(() => this.modo() === 'vlan'
    ? [
      { alvo: '.sw-rede', texto: 'Seis aparelhos de três setores no mesmo switch. Hoje, tudo está na mesma rede: o celular do visitante recebe os avisos do computador do Financeiro.' },
      { alvo: '.sw-vlan[data-porta="1"]', clicar: true, texto: 'A Ana é de Compras, que vai ser a VLAN 10. Toque na etiqueta da porta 1 até ela mostrar VLAN 10.' },
      { alvo: '.sw-vlans', texto: 'Faça o mesmo com as outras portas: Compras na 10, Financeiro na 20, Visitantes na 30. A impressora é de Compras.' },
      { alvo: '.sw-aplicar', texto: 'Depois toque em Aplicar. Se alguma porta estiver errada, a explicação diz qual.' },
    ]
    : [
      { alvo: '.sw-tab', texto: 'Esta é a tabela do switch: em qual porta está cada endereço MAC. Ele acabou de ligar, então está vazia.' },
      { alvo: '.sw-ap[data-porta="1"]', clicar: true, texto: 'A Ana vai mandar um arquivo para o Bruno. Toque na Ana, a remetente.' },
      { alvo: '.sw-ap[data-porta="2"]', clicar: true, texto: 'Agora toque no Bruno, o destino. Acompanhe o quadro subir pelo cabo da Ana e repare para quem ele desce.' },
      { alvo: '.sw-tab', texto: 'O switch anotou a Ana na porta 1. Como ainda não conhecia o Bruno, mandou para todos. Siga os próximos envios e veja a tabela crescer.' },
    ]);
  readonly chaveGuia = computed(() => 'rede-switch:' + this.modo());

  constructor() {
    inject(DestroyRef).onDestroy(() => this.limpar());
    effect(() => {
      this.modo();
      untracked(() => {
        this.limpar();
        this.tabela.set([]);
        this.novaLinha.set(null);
        this.indice.set(0);
        this.de.set(null);
        this.fase.set('parado');
        this.envio.set(null);
        this.retorno.set(null);
        this.vlans.set({});
        this.vlanOk.set(false);
      });
    });
  }

  protected vlanDe(p: number): number { return this.vlans()[p] ?? 1; }
  protected vlanCor(p: number): string { return VLANS[this.vlanDe(p)].cor; }
  protected nomeVlan(v: number): string { return VLANS[v].nome; }
  protected nomeDoMac(mac: string): string { return this.disp().find((d) => d.mac === mac)?.nome ?? ''; }
  private nome(p: number): string { return this.disp().find((d) => d.porta === p)!.nome; }

  protected portaAtiva(p: number): boolean {
    const e = this.envio();
    if (!e) return false;
    if (this.fase() === 'sobe') return p === e.de;
    if (this.fase() === 'desce' || this.fase() === 'fim') return p === e.de || e.saidas.includes(p);
    return false;
  }

  protected marca(p: number): 'recebeu' | 'descartou' | null {
    const e = this.envio();
    if (this.fase() !== 'fim' || !e || !e.saidas.includes(p)) return null;
    return e.para === null || e.para === p ? 'recebeu' : 'descartou';
  }

  protected tocar(p: number): void {
    if (this.ocupado()) return;
    if (this.modo() === 'vlan') {
      if (this.vlanOk()) this.enviar(p, null);
      return;
    }
    const m = this.missaoAtual();
    if (!m) { // depois das missões, envios livres
      if (this.de() === null) { this.de.set(p); this.envio.set(null); this.fase.set('parado'); return; }
      if (this.de() === p) { this.de.set(null); return; }
      const de = this.de()!;
      this.de.set(null);
      this.enviar(de, p);
      return;
    }
    if (this.de() === null) {
      if (p !== m.de) { this.retorno.set({ ok: false, texto: `Neste envio, quem manda é ${this.nome(m.de)}: toque primeiro em ${this.nome(m.de)}.` }); return; }
      this.de.set(p);
      this.envio.set(null);
      this.fase.set('parado');
      this.retorno.set(null);
      return;
    }
    if (p !== m.para) { this.retorno.set({ ok: false, texto: `O destino deste envio é ${this.nome(m.para)}.` }); return; }
    this.de.set(null);
    this.enviar(m.de, m.para);
  }

  private enviar(de: number, para: number | null): void {
    const dOrig = this.disp().find((d) => d.porta === de)!;
    const macDestino = para === null ? null : this.disp().find((d) => d.porta === para)!.mac;
    const r = processarQuadro(this.tabela(), dOrig.mac, de, macDestino, this.disp().map((d) => d.porta), (p) => (this.modo() === 'vlan' ? this.vlanDe(p) : 1));
    this.limpar();
    this.retorno.set(null);
    this.envio.set({ de, para, saidas: r.saidas });
    this.fase.set('sobe');
    this.timers.push(setTimeout(() => {
      this.tabela.set(r.tabela);
      this.novaLinha.set(r.aprendeu ? dOrig.mac : null);
      this.fase.set('desce');
    }, 1900));
    this.timers.push(setTimeout(() => {
      this.fase.set('fim');
      this.retorno.set({ ok: true, texto: this.explicar(de, para, r) });
      if (this.modo() === 'aprender' && this.missaoAtual()) this.indice.update((i) => i + 1);
    }, 3800));
  }

  private explicar(de: number, para: number | null, r: { saidas: readonly number[]; inundou: boolean; aprendeu: boolean }): string {
    const quem = this.nome(de);
    if (para === null) {
      const alvo = r.saidas.map((p) => this.nome(p)).join(', ');
      return `O aviso de ${quem} chegou só a ${alvo || 'ninguém'}: os aparelhos da mesma VLAN. As outras VLANs nem ficaram sabendo, como se fossem outro switch.`;
    }
    const aprendeu = r.aprendeu ? `O switch anotou: ${quem} está na porta ${de}. ` : `${quem} já estava na tabela. `;
    if (r.inundou) {
      const outros = r.saidas.filter((p) => p !== para).map((p) => this.nome(p)).join(' e ');
      return `${aprendeu}Como não sabia em que porta está ${this.nome(para)}, mandou para todas as outras. ${outros} receberam, viram que não era para eles e descartaram.`;
    }
    return `${aprendeu}Desta vez ele já sabia que ${this.nome(para)} está na porta ${para}: mandou só para lá. Ninguém mais recebeu.`;
  }

  protected ciclar(p: number): void {
    const atual = this.vlanDe(p);
    const i = CICLO.indexOf(atual);
    this.vlans.update((v) => ({ ...v, [p]: CICLO[(i + 1) % CICLO.length] }));
    this.retorno.set(null);
  }

  protected aplicar(): void {
    const errado = DISP_VLAN.find((d) => this.vlanDe(d.porta) !== d.vlan);
    if (errado) {
      const v = this.vlanDe(errado.porta);
      this.retorno.set({ ok: false, texto: v === 1
        ? `A porta ${errado.porta} (${errado.nome}) ainda está na VLAN padrão. Toque na etiqueta dela.`
        : `A porta ${errado.porta} é de ${errado.nome}, do setor ${errado.setor}: ela precisa ficar na VLAN ${errado.vlan}, ${VLANS[errado.vlan!].nome}, não na ${v}.` });
      return;
    }
    this.vlanOk.set(true);
    this.retorno.set({ ok: true, texto: 'Pronto: três redes separadas no mesmo switch. Agora toque num aparelho para ele mandar um aviso para todos.' });
  }

  private limpar(): void {
    this.timers.forEach(clearTimeout);
    this.timers.length = 0;
  }
}
