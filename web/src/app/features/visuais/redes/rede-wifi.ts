import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import type { PassoGuia } from '../comum/guia';
import { Aparelho } from './aparelho';

/**
 * Cena "rede-wifi": o Wi-Fi do escritório.
 *
 * ```yaml
 * visual:
 *   componente: rede-wifi
 *   modo: bandas   # bandas (padrão): o mesmo ponto de acesso em 2,4, 5 e 6 GHz; a pessoa troca a faixa e vê a velocidade
 *                  #   e o alcance em três salas, com zero, uma e duas paredes (explorar)
 *                  # canais: três pontos de acesso em 2,4 GHz; a pessoa escolhe o canal de cada um até nenhum se
 *                  #   sobrepor ao outro (exercício)
 * ```
 *
 * Exercício (trava o Continuar): canais.
 */
export interface DadosRedeWifi {
  readonly componente?: string;
  readonly titulo?: string;
  readonly modo?: 'bandas' | 'canais';
}

type Banda = '2.4' | '5' | '6';
const BANDAS: readonly { id: Banda; nome: string }[] = [
  { id: '2.4', nome: '2,4 GHz' }, { id: '5', nome: '5 GHz' }, { id: '6', nome: '6 GHz' },
];
const SALAS: readonly { nome: string; paredes: number; vel: Record<Banda, number> }[] = [
  { nome: 'Sala do ponto de acesso', paredes: 0, vel: { '2.4': 120, '5': 600, '6': 900 } },
  { nome: 'Escritório', paredes: 1, vel: { '2.4': 80, '5': 250, '6': 150 } },
  { nome: 'Depósito', paredes: 2, vel: { '2.4': 30, '5': 0, '6': 0 } },
];
const MAX_VEL = 900;
const TEXTO_BANDA: Record<Banda, string> = {
  '2.4': 'Em 2,4 GHz o sinal atravessa as duas paredes e chega ao depósito, mas devagar em todo lugar.',
  '5': 'Em 5 GHz fica bem mais rápido perto do ponto de acesso, mas o sinal perde força nas paredes e não chega ao depósito.',
  '6': 'Em 6 GHz é o mais rápido de todos na mesma sala, mas é o que mais perde força na parede. Serve para quem está perto.',
};

const APS: readonly { id: number; nome: string; inicial: number }[] = [
  { id: 1, nome: 'Recepção', inicial: 6 }, { id: 2, nome: 'Comercial', inicial: 6 }, { id: 3, nome: 'Fábrica', inicial: 4 },
];
const CANAIS = Array.from({ length: 11 }, (_, i) => i + 1);

/** Dois canais de 2,4 GHz se atrapalham quando estão a menos de 5 de distância. */
export function sobrepoe(a: number, b: number): boolean {
  return Math.abs(a - b) < 5;
}

@Component({
  selector: 'td-vz-rede-wifi',
  imports: [Aparelho],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz wf" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        @if (modo() === 'canais') {
          <span class="vz-chip" [class.ok]="semConflito()">{{ semConflito() ? 'Sem sobreposição' : conflitos() + (conflitos() === 1 ? ' sobreposição' : ' sobreposições') }}</span>
        } @else {
          <span class="vz-chip acento">{{ nomeBanda() }}</span>
        }
      </div>
      <div class="vz-palco wf-palco">
        @if (modo() === 'bandas') {
          <div class="wf-bandas" role="group" aria-label="Faixa do Wi-Fi">
            @for (b of bandas; track b.id) {
              <button type="button" class="wf-banda" [attr.data-banda]="b.id" [class.on]="banda() === b.id" [attr.aria-pressed]="banda() === b.id" (click)="banda.set(b.id)">{{ b.nome }}</button>
            }
          </div>
          <div class="wf-planta">
            @for (s of salas; track s.nome; let i = $index) {
              @if (i > 0) { <div class="wf-parede" aria-hidden="true"></div> }
              <div class="wf-sala" [attr.data-sala]="i" [class.sem]="s.vel[banda()] === 0">
                <span class="wf-sala-n">{{ s.nome }}</span>
                <td-vz-aparelho class="wf-ic" [tipo]="i === 0 ? 'ponto-acesso' : 'notebook'" />
                @if (s.vel[banda()] > 0) {
                  <div class="wf-barra" aria-hidden="true"><i [style.width.%]="s.vel[banda()] / maxVel * 100"></i></div>
                  <b class="wf-vel tnum">{{ s.vel[banda()] }} Mbps</b>
                } @else {
                  <b class="wf-vel wf-semsinal">Sem sinal</b>
                }
              </div>
            }
          </div>
          <p class="vz-explica" aria-live="polite">{{ textoBanda() }}</p>
        } @else {
          <div class="wf-espectro" aria-hidden="true">
            <svg viewBox="0 0 130 46" preserveAspectRatio="none" class="wf-svg">
              @for (a of aps; track a.id) {
                <path [attr.d]="curva(canal(a.id))" [attr.data-ap]="a.id" [class.conflito]="emConflito(a.id)" vector-effect="non-scaling-stroke" />
              }
            </svg>
            <div class="wf-eixo">
              @for (c of canais; track c) { <span [style.left.%]="pos(c)" class="tnum">{{ c }}</span> }
            </div>
          </div>
          <div class="wf-aps">
            @for (a of aps; track a.id) {
              <div class="wf-ap" [attr.data-ap]="a.id" [class.conflito]="emConflito(a.id)">
                <td-vz-aparelho class="wf-ic" tipo="ponto-acesso" />
                <span class="wf-ap-n">{{ a.nome }}</span>
                <div class="wf-ap-ctl">
                  <button type="button" class="wf-menos" [disabled]="canal(a.id) <= 1 || semConflito()" (click)="mudar(a.id, -1)" [attr.aria-label]="'Canal menor no ' + a.nome">−</button>
                  <b class="wf-canal tnum" aria-live="polite">Canal {{ canal(a.id) }}</b>
                  <button type="button" class="wf-mais" [disabled]="canal(a.id) >= 11 || semConflito()" (click)="mudar(a.id, 1)" [attr.aria-label]="'Canal maior no ' + a.nome">+</button>
                </div>
              </div>
            }
          </div>
          <p class="vz-explica" [class.ok]="semConflito()" [class.risco]="!semConflito()" aria-live="polite">{{ textoCanais() }}</p>
        }
      </div>
    </figure>
  `,
  styles: `
    .wf-palco { display: flex; flex-direction: column; gap: 12px; }
    .wf-palco .vz-explica { margin: 0; }
    .wf-bandas { display: flex; gap: 8px; flex-wrap: wrap; }
    .wf-banda { padding: 8px 16px; border-radius: 999px; border: 1.5px solid var(--line-strong); background: var(--surface); font: inherit; font-weight: 700; color: var(--ink); cursor: pointer; }
    .wf-banda.on { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
    .wf-planta { display: grid; grid-template-columns: 1fr auto 1fr auto 1fr; align-items: stretch; gap: 0; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); padding: 10px; }
    .wf-sala { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 8px 4px; min-width: 0; text-align: center; }
    .wf-sala-n { font-size: 12.5px; font-weight: 700; color: var(--ink-2); min-height: 2.6em; }
    .wf-ic { width: 44px; height: 44px; color: var(--ink-2); }
    .wf-sala.sem .wf-ic { opacity: .45; }
    .wf-barra { width: 100%; height: 8px; border-radius: 4px; background: var(--bg); border: 1px solid var(--line); overflow: hidden; }
    .wf-barra i { display: block; height: 100%; background: var(--accent); transition: width var(--dur-slow) var(--ease); }
    .wf-vel { font-size: 14px; color: var(--ink); }
    .wf-semsinal { color: var(--risk-ink); }
    .wf-parede { width: 10px; border-radius: 3px; background: repeating-linear-gradient(45deg, var(--line-strong) 0 4px, var(--bg) 4px 8px); position: relative; }
    .wf-espectro { position: relative; padding: 10px 12px 26px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .wf-svg { display: block; width: 100%; height: 120px; overflow: visible; }
    .wf-svg path { fill: color-mix(in srgb, var(--vc) 22%, transparent); stroke: var(--vc); stroke-width: 2; transition: d var(--dur-slow) var(--ease); }
    .wf-svg path[data-ap="1"], .wf-ap[data-ap="1"] { --vc: var(--accent); }
    .wf-svg path[data-ap="2"], .wf-ap[data-ap="2"] { --vc: var(--warn); }
    .wf-svg path[data-ap="3"], .wf-ap[data-ap="3"] { --vc: var(--ok); }
    .wf-eixo { position: absolute; left: 12px; right: 12px; bottom: 6px; height: 16px; }
    .wf-eixo span { position: absolute; transform: translateX(-50%); font: 11px/1 var(--f-mono); color: var(--ink-3); }
    .wf-aps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
    .wf-ap { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 10px 4px; border-radius: 12px; background: var(--surface); border: 1.5px solid var(--line); box-shadow: inset 0 4px 0 var(--vc); min-width: 0; }
    .wf-ap.conflito { border-color: var(--risk); }
    .wf-ap-n { font-size: 13px; font-weight: 700; color: var(--ink); }
    .wf-ap-ctl { display: flex; align-items: center; gap: 4px; }
    .wf-ap-ctl button { width: 32px; height: 32px; border-radius: 8px; border: 1.5px solid var(--line-strong); background: var(--bg); font: 700 18px/1 inherit; color: var(--ink); cursor: pointer; }
    .wf-ap-ctl button:disabled { opacity: .4; cursor: default; }
    .wf-canal { font-size: 12.5px; min-width: 4.6em; text-align: center; }
    @media (max-width: 640px) {
      .wf-planta { padding: 6px; }
      .wf-sala-n { font-size: 11px; }
      .wf-ic { width: 34px; height: 34px; }
      .wf-vel { font-size: 12px; }
      .wf-ap-ctl { flex-direction: column; }
      .wf-ap-ctl .wf-mais { order: -1; }
    }
  `,
})
export default class RedeWifi {
  readonly dados = input.required<DadosRedeWifi>();
  protected readonly bandas = BANDAS;
  protected readonly salas = SALAS;
  protected readonly maxVel = MAX_VEL;
  protected readonly aps = APS;
  protected readonly canais = CANAIS;

  protected readonly modo = computed<'bandas' | 'canais'>(() => (this.dados()?.modo === 'canais' ? 'canais' : 'bandas'));
  protected readonly titulo = computed(() => (typeof this.dados()?.titulo === 'string' && this.dados().titulo)
    || (this.modo() === 'canais' ? 'Três pontos de acesso, um ar só' : 'A mesma rede em três faixas'));

  protected readonly banda = signal<Banda>('2.4');
  protected readonly nomeBanda = computed(() => BANDAS.find((b) => b.id === this.banda())!.nome);
  protected readonly textoBanda = computed(() => TEXTO_BANDA[this.banda()]);

  protected readonly escolhas = signal<Readonly<Record<number, number>>>({});
  protected canal(id: number): number { return this.escolhas()[id] ?? APS.find((a) => a.id === id)!.inicial; }
  private readonly pares = computed(() => {
    const r: [number, number][] = [];
    for (let i = 0; i < APS.length; i++) for (let j = i + 1; j < APS.length; j++)
      if (sobrepoe(this.canal(APS[i].id), this.canal(APS[j].id))) r.push([APS[i].id, APS[j].id]);
    return r;
  });
  protected readonly conflitos = computed(() => this.pares().length);
  protected readonly semConflito = computed(() => this.conflitos() === 0);
  protected emConflito(id: number): boolean { return this.pares().some((p) => p.includes(id)); }

  protected readonly textoCanais = computed(() => {
    if (this.semConflito()) {
      const cs = APS.map((a) => this.canal(a.id)).sort((a, b) => a - b).join(', ');
      return `Pronto: canais ${cs}. Cada ponto de acesso fala na sua faixa e um não atrapalha o outro. Em 2,4 GHz só cabem três assim: 1, 6 e 11.`;
    }
    const [a, b] = this.pares()[0];
    const na = APS.find((x) => x.id === a)!.nome;
    const nb = APS.find((x) => x.id === b)!.nome;
    const ca = this.canal(a);
    const cb = this.canal(b);
    return ca === cb
      ? `${na} e ${nb} estão os dois no canal ${ca}: falam na mesma faixa e precisam esperar a vez um do outro.`
      : `${na} (canal ${ca}) e ${nb} (canal ${cb}) estão perto demais: as curvas se cruzam e um atrapalha o outro. Afaste os canais.`;
  });

  readonly exercicioConcluido = computed<boolean | null>(() => (this.modo() === 'canais' ? this.semConflito() : null));

  readonly passosGuia = computed<readonly PassoGuia[]>(() => this.modo() === 'canais'
    ? [
      { alvo: '.wf-espectro', texto: 'Cada curva é a faixa que um ponto de acesso ocupa no ar. Recepção e Comercial estão os dois no canal 6, e a Fábrica no 4: as três curvas se cruzam.' },
      { alvo: '.wf-ap[data-ap="1"] .wf-menos', clicar: true, texto: 'Vamos afastar a Recepção para o canal 1. Toque no − dela.' },
      { alvo: '.wf-espectro', texto: 'A curva da Recepção andou para a esquerda. Continue até ela chegar no canal 1 e veja a curva sair de cima das outras.' },
      { alvo: '.wf-aps', texto: 'Depois ajuste os outros dois até nenhuma curva cruzar outra. O aviso embaixo diz quem ainda está atrapalhando quem.' },
    ]
    : [
      { alvo: '.wf-planta', texto: 'O ponto de acesso está na primeira sala. O escritório fica atrás de uma parede, e o depósito atrás de duas.' },
      { alvo: '.wf-banda[data-banda="5"]', clicar: true, texto: 'Agora em 2,4 GHz o sinal chega nas três salas, mas devagar. Toque em 5 GHz e compare.' },
      { alvo: '.wf-sala[data-sala="2"]', texto: 'Em 5 GHz, perto do ponto de acesso fica cinco vezes mais rápido, mas o depósito ficou sem sinal: a parede segura mais essa faixa.' },
      { alvo: '.wf-banda[data-banda="6"]', texto: 'Experimente o 6 GHz também. Repare no escritório: atrás de uma parede, ele fica mais lento que o 5 GHz.' },
    ]);
  readonly chaveGuia = computed(() => 'rede-wifi:' + this.modo());

  constructor() {
    effect(() => {
      this.modo();
      untracked(() => { this.banda.set('2.4'); this.escolhas.set({}); });
    });
  }

  protected mudar(id: number, delta: number): void {
    const novo = Math.max(1, Math.min(11, this.canal(id) + delta));
    this.escolhas.update((e) => ({ ...e, [id]: novo }));
  }

  /** Posição do canal no eixo (0–100 %): canal 1 em ~8 %, canal 11 em ~92 %. */
  protected pos(c: number): number { return ((c - 1 + 2) / 14) * 100; }

  /** Curva da faixa: cada canal ocupa cerca de 4 canais para cada lado (22 MHz). */
  protected curva(c: number): string {
    const cx = this.pos(c) * 1.3; // viewBox 130 de largura
    const meia = (2.2 / 14) * 130;
    const x0 = cx - meia;
    const x1 = cx + meia;
    return `M ${x0.toFixed(1)} 46 C ${(x0 + meia * 0.35).toFixed(1)} 4, ${(x1 - meia * 0.35).toFixed(1)} 4, ${x1.toFixed(1)} 46 Z`;
  }
}
