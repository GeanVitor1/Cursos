import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import type { PassoGuia } from '../comum/guia';
import { CONVERSAS, horasEmAlerta, maiorConversa, USO_POR_HORA } from './operacao-logica';

/**
 * Cena "rede-monitor": o painel de monitoramento da ligação de 100 Mbps da filial.
 *
 * ```yaml
 * visual:
 *   componente: rede-monitor
 *   modo: painel   # painel (padrão): o gráfico de uso hora a hora, coletado do roteador; missão 1: tocar na hora em que a
 *                  #   ligação lota; missão 2: escolher o limite do alerta (50%, 80% ou 100%) vendo quantas horas avisariam
 *                  # fluxos: as conversas que passaram pela ligação às 18h; missão 1: a que mais gasta (o backup);
 *                  #   missão 2: a voz da Carla, que quase não gasta
 * ```
 *
 * Exercício (trava o Continuar).
 */
export interface DadosRedeMonitor {
  readonly componente?: string;
  readonly titulo?: string;
  readonly modo?: 'painel' | 'fluxos';
}
type Modo = 'painel' | 'fluxos';

const LIMITES = [
  { pct: 50, texto: 'Com 50%, o alerta tocaria das 9h às 19h, todo dia. Em uma semana, ninguém olharia mais para ele.' },
  { pct: 80, texto: 'Com 80%, o alerta toca às 18h, quando a ligação começa a lotar e ainda dá tempo de agir. É esse.' },
  { pct: 100, texto: 'Com 100%, o alerta só tocaria com a ligação já lotada, e nesse dia nem chegou a tocar: 96 Mbps não é 100.' },
] as const;

@Component({
  selector: 'td-vz-rede-monitor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz mo" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="vz-chip" [class.ok]="exercicioConcluido()">{{ chip() }}</span>
      </div>
      <div class="vz-palco mo-palco">
        <div class="mo-missao"><span class="mo-k">{{ exercicioConcluido() ? 'Pronto' : 'Missão ' + (passo() + 1) + ' de 2' }}</span>
          <p>{{ missao() }}</p></div>

        @if (modo() === 'painel') {
          <div class="mo-graf">
            <div class="mo-eixo" aria-hidden="true"><span>100</span><span>50</span><span>0</span></div>
            <div class="mo-barras" role="group" aria-label="Uso da ligação, hora a hora, em Mbps">
              @if (limite() !== null) { <i class="mo-linha" [style.bottom.%]="limite()" aria-hidden="true"><span>{{ limite() }}%</span></i> }
              @for (u of uso; track $index) {
                <button type="button" class="mo-barra" [attr.data-h]="$index" [disabled]="passo() !== 0"
                        [class.alta]="mostrarPico() && u >= 80" [class.errada]="erradaH() === $index" [class.alerta]="alertas().includes($index)"
                        [attr.aria-label]="$index + 'h: ' + u + ' Mbps'" (click)="tocarHora($index)">
                  <i [style.height.%]="u"></i>
                </button>
              }
            </div>
            <div class="mo-horas" aria-hidden="true"><span>0h</span><span>6h</span><span>12h</span><span>18h</span><span>23h</span></div>
            <p class="mo-fonte">Mbps usados na ligação de 100 Mbps · o roteador informa ao monitor a cada 5 minutos</p>
          </div>
          @if (horaVista() !== null) {
            <p class="mo-valor tnum">{{ horaVista() }}h: <b>{{ uso[horaVista()!] }} Mbps</b> de 100</p>
          }
          @if (passo() >= 1) {
            <div class="mo-limites" role="radiogroup" aria-label="Limite do alerta">
              @for (l of limites; track l.pct) {
                <button type="button" class="mo-lim" role="radio" [attr.data-limite]="l.pct" [attr.aria-checked]="limite() === l.pct"
                        [class.on]="limite() === l.pct" (click)="escolherLimite(l.pct)">
                  <b>Avisar acima de {{ l.pct }}%</b><small>{{ contaHoras(l.pct) }}</small>
                </button>
              }
            </div>
          }
        } @else {
          <div class="mo-conv" role="list">
            <div class="mo-conv-cab" aria-hidden="true"><span>De</span><span>Para</span><span>Porta</span><span>Em 5 min</span></div>
            @for (c of conversas; track c.id) {
              <button type="button" role="listitem" class="mo-c" [attr.data-conv]="c.id" [class.achada]="achadas().includes(c.id)"
                      [class.errada]="erradaC() === c.id" (click)="tocarConversa(c.id)">
                <span class="mo-c-de"><b>{{ c.quem }}</b><small class="tnum">{{ c.origem }}</small></span>
                <span class="mo-c-para"><b>{{ c.onde }}</b><small class="tnum">{{ c.destino }}</small></span>
                <span class="mo-c-porta tnum">{{ c.porta }}</span>
                <span class="mo-c-vol"><b class="tnum">{{ volume(c.mb) }}</b><i [style.width.%]="largura(c.mb)"></i></span>
              </button>
            }
          </div>
        }
        @if (retorno(); as r) { <p class="vz-explica vz-surge" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p> }
      </div>
    </figure>
  `,
  styles: `
    .mo-palco { display: flex; flex-direction: column; gap: 12px; }
    .mo-palco .vz-explica { margin: 0; }
    .mo-missao { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .mo-missao p { margin: 4px 0 0; font-size: var(--t-15, 15px); line-height: 1.5; color: var(--ink); }
    .mo-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
    .mo-graf { display: grid; grid-template-columns: auto 1fr; column-gap: 6px; padding: 12px; border-radius: 12px; border: 1px solid var(--line); background: var(--surface); }
    .mo-eixo { display: flex; flex-direction: column; justify-content: space-between; font-size: 10.5px; color: var(--ink-3); height: 160px; }
    .mo-barras { position: relative; display: grid; grid-template-columns: repeat(24, 1fr); align-items: end; gap: 2px; height: 160px; border-bottom: 1.5px solid var(--line-strong); }
    .mo-barra { height: 100%; display: flex; align-items: flex-end; padding: 0; border: 0; background: transparent; cursor: pointer; border-radius: 3px 3px 0 0; }
    .mo-barra:disabled { cursor: default; }
    .mo-barra:not(:disabled):hover { background: var(--accent-soft); }
    .mo-barra i { display: block; width: 100%; border-radius: 3px 3px 0 0; background: var(--ink-3); transition: background var(--dur); }
    .mo-barra.alta i { background: var(--risk); }
    .mo-barra.errada i { background: var(--warn); }
    .mo-barra.alerta i { background: var(--risk); }
    .mo-linha { position: absolute; left: 0; right: 0; border-top: 2px dashed var(--accent); pointer-events: none; z-index: 1; }
    .mo-linha span { position: absolute; right: 0; top: -18px; font-size: 11px; font-weight: 700; color: var(--accent-ink); background: var(--surface); padding: 0 3px; }
    .mo-horas { grid-column: 2; display: flex; justify-content: space-between; font-size: 10.5px; color: var(--ink-3); margin-top: 3px; }
    .mo-fonte { grid-column: 1 / -1; margin: 8px 0 0; font-size: 11.5px; color: var(--ink-3); }
    .mo-valor { margin: 0; font-size: 14px; color: var(--ink-2); }
    .mo-limites { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
    .mo-lim { display: flex; flex-direction: column; gap: 2px; padding: 10px 12px; border-radius: 12px; border: 1.5px solid var(--line-strong); background: var(--surface); font: inherit; text-align: left; color: var(--ink); cursor: pointer; }
    .mo-lim b { font-size: 14px; }
    .mo-lim small { font-size: 12px; color: var(--ink-3); }
    .mo-lim.on { border-color: var(--accent); background: var(--accent-soft); }
    .mo-conv { display: flex; flex-direction: column; gap: 6px; }
    .mo-conv-cab, .mo-c { display: grid; grid-template-columns: 1.2fr 1.2fr 56px 1fr; gap: 8px; align-items: center; }
    .mo-conv-cab { padding: 0 12px; font-size: 11px; font-weight: 700; text-transform: uppercase; color: var(--ink-3); }
    .mo-c { padding: 9px 12px; border-radius: 10px; border: 1.5px solid var(--line); background: var(--surface); font: inherit; text-align: left; color: var(--ink); cursor: pointer; }
    .mo-c:hover { border-color: var(--line-strong); }
    .mo-c.achada { border-color: var(--ok); background: var(--ok-soft); }
    .mo-c.errada { border-color: var(--warn); }
    .mo-c b { display: block; font-size: 13.5px; }
    .mo-c small { font-size: 11.5px; color: var(--ink-3); font-family: var(--f-mono); }
    .mo-c-porta { font-family: var(--f-mono); font-size: 13px; }
    .mo-c-vol { display: flex; flex-direction: column; gap: 3px; }
    .mo-c-vol i { display: block; height: 6px; min-width: 2px; border-radius: 3px; background: var(--accent); }
    @media (max-width: 640px) {
      .mo-limites { grid-template-columns: 1fr; }
      .mo-barras { gap: 1px; }
      .mo-conv-cab { display: none; }
      .mo-c { grid-template-columns: 1fr 1fr; row-gap: 6px; }
      .mo-c-porta::before { content: 'porta '; color: var(--ink-3); font-family: inherit; }
    }
  `,
})
export default class RedeMonitor {
  readonly dados = input.required<DadosRedeMonitor>();
  protected readonly uso = USO_POR_HORA;
  protected readonly limites = LIMITES;
  protected readonly conversas = CONVERSAS;
  private readonly maxMb = maiorConversa(CONVERSAS).mb;

  protected readonly modo = computed<Modo>(() => (this.dados()?.modo === 'fluxos' ? 'fluxos' : 'painel'));
  protected readonly titulo = computed(() => (typeof this.dados()?.titulo === 'string' && this.dados().titulo)
    || (this.modo() === 'fluxos' ? 'Quem usou a ligação às 18h' : 'Monitor da ligação da filial'));

  protected readonly passo = signal(0);
  protected readonly retorno = signal<{ ok: boolean; texto: string } | null>(null);
  // painel
  protected readonly horaVista = signal<number | null>(null);
  protected readonly erradaH = signal<number | null>(null);
  protected readonly mostrarPico = signal(false);
  protected readonly limite = signal<number | null>(null);
  protected readonly alertas = computed(() => (this.limite() === null ? [] : horasEmAlerta(USO_POR_HORA, this.limite()!)));
  // fluxos
  protected readonly achadas = signal<readonly string[]>([]);
  protected readonly erradaC = signal<string | null>(null);

  readonly exercicioConcluido = computed<boolean | null>(() => this.passo() >= 2);
  protected readonly chip = computed(() => (this.exercicioConcluido() ? 'Analisado' : 'Missão ' + (this.passo() + 1) + ' de 2'));

  protected readonly missao = computed(() => {
    const p = this.passo();
    if (this.modo() === 'fluxos') {
      return p === 0 ? 'Às 18h a ligação da filial lota. O roteador registra cada conversa que passa por ele. Toque na conversa que mais gasta a ligação.'
        : p === 1 ? 'A Carla reclama que a voz pica nessa hora. Ache a conversa do telefone dela e veja quanto ela gasta.'
        : 'O backup gasta quase tudo, e a voz quase nada: o problema da voz não é falta de espaço, é ficar presa atrás do backup.';
    }
    return p === 0 ? 'Este é o uso da ligação da filial ontem, hora a hora. Toque na hora em que ela chegou perto de lotar.'
      : p === 1 ? 'A TI quer ser avisada antes de a ligação lotar, sem receber aviso à toa. Escolha o limite do alerta.'
      : 'O alerta de 80% avisa às 18h, quando ainda dá tempo de agir, e não toca no resto do dia.';
  });

  readonly passosGuia = computed<readonly PassoGuia[]>(() => this.modo() === 'fluxos' ? [
    { alvo: '.mo-conv', texto: 'Cada linha é uma conversa que passou pelo roteador às 18h: quem mandou, para onde, em que porta e quanto gastou em 5 minutos.' },
    { alvo: '.mo-c[data-conv="f1"]', texto: 'A Ana mandou 18 MB para o e-mail na nuvem, na porta 443. É pouco perto das outras: repare no tamanho da barra.' },
    { alvo: '.mo-conv', texto: 'Compare as barras e toque na conversa que mais gasta a ligação.' },
  ] : [
    { alvo: '.mo-barras', texto: 'Cada barra é uma hora de ontem, e a altura é quanto da ligação de 100 Mbps foi usado. O roteador informa esses números ao monitor a cada 5 minutos.' },
    { alvo: '.mo-barra[data-h="3"]', clicar: true, texto: 'Às 3h da manhã quase ninguém usa a rede. Toque nessa barra para ver o número.' },
    { alvo: '.mo-barras', texto: 'Só 2 Mbps. Agora procure a hora em que a ligação chegou perto dos 100 e toque nela.' },
  ]);
  readonly chaveGuia = computed(() => 'rede-monitor:' + this.modo());

  constructor() {
    effect(() => {
      this.modo();
      untracked(() => {
        this.passo.set(0); this.retorno.set(null);
        this.horaVista.set(null); this.erradaH.set(null); this.mostrarPico.set(false); this.limite.set(null);
        this.achadas.set([]); this.erradaC.set(null);
      });
    });
  }

  protected contaHoras(pct: number): string {
    const n = horasEmAlerta(USO_POR_HORA, pct).length;
    return n === 0 ? 'nenhuma hora em alerta' : n === 1 ? '1 hora em alerta' : n + ' horas em alerta';
  }
  protected volume(mb: number): string { return mb >= 1000 ? (mb / 1000).toString().replace('.', ',') + ' GB' : mb + ' MB'; }
  protected largura(mb: number): number { return Math.max(1, (mb / this.maxMb) * 100); }

  protected tocarHora(h: number): void {
    if (this.passo() !== 0) return;
    this.horaVista.set(h);
    const u = USO_POR_HORA[h];
    if (u >= 80) {
      this.erradaH.set(null); this.mostrarPico.set(true); this.passo.set(1);
      this.retorno.set({ ok: true, texto: `Isso: às 18h foram 96 Mbps e às 19h, 94. A ligação ficou quase cheia por duas horas, e é nessa hora que as reclamações aparecem.` });
    } else if (h === 3) {
      this.retorno.set({ ok: true, texto: 'Às 3h, só 2 Mbps. Agora procure a barra mais alta.' });
    } else {
      this.erradaH.set(h);
      this.retorno.set({ ok: false, texto: `Às ${h}h foram ${u} Mbps: ${u >= 50 ? 'movimentado, mas ainda sobra espaço' : 'bem abaixo dos 100'}. Procure a barra que quase encosta no topo.` });
    }
  }

  protected escolherLimite(pct: number): void {
    if (this.passo() === 0) return;
    this.limite.set(pct);
    const l = LIMITES.find((x) => x.pct === pct)!;
    const ok = pct === 80;
    if (ok) this.passo.set(2);
    this.retorno.set({ ok, texto: l.texto });
  }

  protected tocarConversa(id: string): void {
    const p = this.passo();
    if (p >= 2) return;
    const alvo = p === 0 ? maiorConversa(CONVERSAS).id : 'f4';
    const c = CONVERSAS.find((x) => x.id === id)!;
    if (id === alvo) {
      this.erradaC.set(null);
      this.achadas.update((a) => [...a, id]);
      this.passo.set(p + 1);
      this.retorno.set(p === 0
        ? { ok: true, texto: 'O servidor de backup mandou 3,4 GB para a matriz em 5 minutos, na porta 445, das pastas compartilhadas. Sozinho, ele ocupa quase toda a ligação.' }
        : { ok: true, texto: 'O telefone da Carla gastou 2 MB, quase nada. A voz não precisa de mais espaço; precisa passar na frente do backup, como você viu no nível 6.' });
    } else {
      this.erradaC.set(id);
      this.retorno.set(p === 0
        ? { ok: false, texto: `${this.cap(c.quem)} gastou ${this.volume(c.mb)}. Compare as barras: tem uma conversa bem maior.` }
        : { ok: false, texto: `Essa é a conversa ${this.de(c.quem)}, que gastou ${this.volume(c.mb)}. Procure o telefone da Carla na coluna De.` });
    }
  }
  private de(quem: string): string { return (quem === 'Ana' ? 'da ' : 'do ') + quem; }
  private cap(s: string): string { return s.charAt(0).toUpperCase() + s.slice(1); }
}
