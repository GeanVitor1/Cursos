import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import type { PassoGuia } from '../comum/guia';

/**
 * Cena "rede-qos": a ligação de 100 Mbps entre a filial e a matriz, com uma chamada de voz e um backup ao mesmo tempo.
 *
 * ```yaml
 * visual:
 *   componente: rede-qos   # duas chaves, "Prioridade para a voz" e "Limitar o backup"; a pessoa deixa a chamada clara
 *                          #   sem atrasar o backup (exercício: só a prioridade ligada)
 * ```
 *
 * Exercício (trava o Continuar).
 */
export interface DadosRedeQos {
  readonly componente?: string;
  readonly titulo?: string;
}

type Tipo = 'voz' | 'backup' | 'web' | 'vazio';
interface Estado {
  readonly atraso: number; readonly variacao: number; readonly perda: number; readonly backup: number;
  readonly fila: readonly Tipo[]; readonly texto: string; readonly ok: boolean;
}
const V: Tipo = 'voz';
const B: Tipo = 'backup';
const W: Tipo = 'web';
const O: Tipo = 'vazio';
const ESTADOS: Record<'nada' | 'limite' | 'prioridade' | 'ambos', Estado> = {
  nada: {
    atraso: 190, variacao: 70, perda: 4, backup: 40,
    fila: [V, B, B, B, B, V, V, B, B, W, B, B, B, V, B, B],
    texto: 'O backup lota a fila do roteador. Os pacotes da voz esperam atrás dele, chegam atrasados e em intervalos irregulares, e alguns se perdem: a voz picota.',
    ok: false,
  },
  limite: {
    atraso: 45, variacao: 25, perda: 0.5, backup: 80,
    fila: [V, B, W, O, V, B, O, B, V, W, B, O, V, B, O, B],
    texto: 'Limitado a 50 Mbps, o backup deixa espaço e a voz melhora. Mas o backup agora leva o dobro, e a voz ainda oscila quando a fila enche.',
    ok: false,
  },
  prioridade: {
    atraso: 12, variacao: 3, perda: 0, backup: 41,
    fila: [V, B, B, B, V, B, B, W, V, B, B, B, V, B, B, B],
    texto: 'A voz passa na frente da fila: sai em intervalos certinhos e sem atraso. O backup usa todo o resto da ligação e termina quase no mesmo tempo. É isso.',
    ok: true,
  },
  ambos: {
    atraso: 11, variacao: 3, perda: 0, backup: 80,
    fila: [V, B, O, W, V, B, O, O, V, B, W, O, V, B, O, O],
    texto: 'A voz ficou boa, mas o backup agora leva o dobro e sobra banda parada. Com a prioridade ligada, o limite não é necessário.',
    ok: false,
  },
};
const LIMITES = { atraso: 150, variacao: 30, perda: 1 };

@Component({
  selector: 'td-vz-rede-qos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz qs" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="vz-chip" [class.ok]="concluido()">{{ vozBoa() ? 'Voz limpa' : 'Voz picotando' }}</span>
      </div>
      <div class="vz-palco qs-palco">
        <div class="qs-missao"><span class="qs-k">{{ concluido() ? 'Pronto' : 'Missão' }}</span>
          <p>A Carla, na filial, está numa chamada com a matriz, e a voz dela picota. Ao mesmo tempo, um backup de 95 Mbps usa a mesma ligação de 100 Mbps. Deixe a voz clara sem atrasar o backup.</p></div>
        <div class="qs-chaves">
          <button type="button" class="qs-chave" data-chave="prioridade" role="switch" [attr.aria-checked]="prioridade()" [class.on]="prioridade()" (click)="prioridade.set(!prioridade())">
            <i aria-hidden="true"></i><span><b>Prioridade para a voz</b><small>a voz passa na frente na fila</small></span>
          </button>
          <button type="button" class="qs-chave" data-chave="limite" role="switch" [attr.aria-checked]="limite()" [class.on]="limite()" (click)="limite.set(!limite())">
            <i aria-hidden="true"></i><span><b>Limitar o backup</b><small>no máximo 50 Mbps</small></span>
          </button>
        </div>
        <div class="qs-cano" aria-hidden="true">
          <span class="qs-ponta">Filial</span>
          <div class="qs-tubo">
            @for (t of estado().fila; track $index) {
              <i class="qs-pac" [attr.data-t]="t" [style.animation-delay.s]="-$index * 0.5"></i>
            }
          </div>
          <span class="qs-ponta">Matriz</span>
        </div>
        <div class="qs-leg" aria-hidden="true"><span><i data-t="voz"></i>voz</span><span><i data-t="backup"></i>backup</span><span><i data-t="web"></i>sites</span></div>
        <div class="qs-medidas">
          @for (m of medidas(); track m.nome) {
            <div class="qs-med" [attr.data-ok]="m.ok">
              <span class="qs-med-n">{{ m.nome }}</span>
              <b class="tnum">{{ m.valor }}</b>
              <div class="qs-barra"><i [style.width.%]="m.pct"></i></div>
              <small>{{ m.limite }}</small>
            </div>
          }
        </div>
        <p class="vz-explica" [class.ok]="estado().ok" [class.risco]="!vozBoa()" aria-live="polite">{{ estado().texto }}</p>
      </div>
    </figure>
  `,
  styles: `
    .qs-palco { display: flex; flex-direction: column; gap: 12px; }
    .qs-palco .vz-explica { margin: 0; }
    .qs-missao { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .qs-missao p { margin: 4px 0 0; font-size: var(--t-15, 15px); line-height: 1.5; color: var(--ink); }
    .qs-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
    .qs-chaves { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .qs-chave { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px; border: 1.5px solid var(--line-strong); background: var(--surface); font: inherit; text-align: left; color: var(--ink); cursor: pointer; }
    .qs-chave i { flex: none; position: relative; width: 38px; height: 22px; border-radius: 999px; background: var(--line-strong); transition: background var(--dur); }
    .qs-chave i::after { content: ''; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: var(--surface); transition: transform var(--dur); }
    .qs-chave.on { border-color: var(--accent); background: var(--accent-soft); }
    .qs-chave.on i { background: var(--accent); }
    .qs-chave.on i::after { transform: translateX(16px); }
    .qs-chave b { display: block; font-size: 14px; }
    .qs-chave small { font-size: 12px; color: var(--ink-3); }
    .qs-cano { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 8px; }
    .qs-ponta { font-size: 12px; font-weight: 700; color: var(--ink-2); }
    .qs-tubo { position: relative; height: 34px; border-radius: 999px; border: 2px solid var(--line-strong); background: var(--bg); overflow: hidden; }
    .qs-pac { position: absolute; top: 7px; left: 0; width: 16px; height: 16px; border-radius: 4px; background: var(--c); animation: qs-anda 8s linear infinite; }
    .qs-pac[data-t="vazio"] { display: none; }
    [data-t="voz"] { --c: var(--ok); }
    [data-t="backup"] { --c: var(--ink-3); }
    [data-t="web"] { --c: var(--accent); }
    @keyframes qs-anda { from { transform: translateX(-20px); } to { transform: translateX(calc(var(--w, 100cqw) + 20px)); } }
    .qs-tubo { container-type: inline-size; }
    .qs-leg { display: flex; gap: 14px; font-size: var(--t-12); color: var(--ink-2); }
    .qs-leg span { display: inline-flex; align-items: center; gap: 5px; }
    .qs-leg i { width: 11px; height: 11px; border-radius: 3px; background: var(--c); }
    .qs-medidas { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
    .qs-med { display: flex; flex-direction: column; gap: 3px; padding: 8px 10px; border-radius: 10px; border: 1.5px solid var(--line); background: var(--surface); }
    .qs-med[data-ok="true"] { border-color: var(--ok); }
    .qs-med[data-ok="false"] { border-color: var(--risk); background: var(--risk-soft); }
    .qs-med-n { font-size: 11.5px; font-weight: 700; color: var(--ink-3); text-transform: uppercase; }
    .qs-med b { font-size: 17px; color: var(--ink); }
    .qs-med small { font-size: 11px; color: var(--ink-3); }
    .qs-barra { height: 6px; border-radius: 3px; background: var(--bg); overflow: hidden; }
    .qs-barra i { display: block; height: 100%; background: var(--ink-3); transition: width var(--dur-slow) var(--ease); }
    .qs-med[data-ok="true"] .qs-barra i { background: var(--ok); }
    .qs-med[data-ok="false"] .qs-barra i { background: var(--risk); }
    @media (max-width: 640px) {
      .qs-chaves { grid-template-columns: 1fr; }
      .qs-medidas { grid-template-columns: 1fr 1fr; }
      .qs-cano { grid-template-columns: 1fr 1fr; row-gap: 4px; }
      .qs-tubo { grid-column: 1 / -1; grid-row: 2; height: 26px; }
      .qs-ponta:last-child { text-align: right; }
      .qs-pac { width: 10px; height: 10px; top: 6px; }
    }
    @media (prefers-reduced-motion: reduce) { .qs-pac { animation: none; } }
  `,
})
export default class RedeQos {
  readonly dados = input.required<DadosRedeQos>();
  protected readonly titulo = computed(() => (typeof this.dados()?.titulo === 'string' && this.dados().titulo) || 'Voz e backup na mesma ligação');

  protected readonly prioridade = signal(false);
  protected readonly limite = signal(false);
  protected readonly estado = computed(() => ESTADOS[this.prioridade() ? (this.limite() ? 'ambos' : 'prioridade') : (this.limite() ? 'limite' : 'nada')]);
  protected readonly vozBoa = computed(() => {
    const e = this.estado();
    return e.atraso < LIMITES.atraso && e.variacao < LIMITES.variacao && e.perda < LIMITES.perda;
  });
  private readonly alcancou = signal(false);
  protected readonly concluido = computed(() => this.alcancou());

  protected readonly medidas = computed(() => {
    const e = this.estado();
    return [
      { nome: 'Atraso da voz', valor: e.atraso + ' ms', pct: Math.min(100, e.atraso / 2), ok: e.atraso < LIMITES.atraso, limite: 'bom: até 150 ms' },
      { nome: 'Variação', valor: e.variacao + ' ms', pct: Math.min(100, e.variacao), ok: e.variacao < LIMITES.variacao, limite: 'bom: até 30 ms' },
      { nome: 'Perda', valor: String(e.perda).replace('.', ',') + '%', pct: Math.min(100, e.perda * 20), ok: e.perda < LIMITES.perda, limite: 'bom: até 1%' },
      { nome: 'Backup termina em', valor: e.backup + ' min', pct: Math.min(100, e.backup), ok: e.backup <= 45, limite: 'meta: até 45 min' },
    ];
  });

  readonly exercicioConcluido = computed<boolean | null>(() => this.concluido());

  readonly passosGuia = computed<readonly PassoGuia[]>(() => [
    { alvo: '.qs-tubo', texto: 'Este é o cabo entre a filial e a matriz. Os quadrados cinza são o backup; os verdes, a voz da Carla. Repare como os verdes chegam embolados e com buracos entre eles.' },
    { alvo: '.qs-medidas', texto: 'Para a voz ficar boa, o atraso precisa ficar abaixo de 150 ms, a variação abaixo de 30 ms e a perda abaixo de 1%. Hoje, as três estão vermelhas.' },
    { alvo: '.qs-chave[data-chave="limite"]', clicar: true, texto: 'Uma ideia é segurar o backup. Toque em Limitar o backup e veja o que acontece com a voz e com o tempo do backup.' },
    { alvo: '.qs-chaves', texto: 'Melhorou, mas o backup agora leva o dobro. Experimente as combinações até a voz ficar limpa sem atrasar o backup.' },
  ]);
  readonly chaveGuia = computed(() => 'rede-qos');

  constructor() {
    effect(() => {
      if (this.estado().ok) untracked(() => this.alcancou.set(true));
    });
  }
}
