import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import type { PassoGuia } from '../comum/guia';
import { BASE_API, ESTADO_INICIAL, type EstadoApi, METODOS, MISSOES_API, type Metodo, type RespostaApi, chamarApi, explicarErro, normalizarCaminho } from './api-simulada';

/**
 * Cena "rede-api": um cliente de API simulado. A pessoa escolhe o método, escreve o caminho, edita o corpo em JSON e
 * envia para uma API de pedidos que roda no navegador; a resposta (código e JSON) aparece embaixo.
 *
 * ```yaml
 * visual:
 *   componente: rede-api
 *   missoes: ler     # ler (padrão): GET na coleção, num item e num item que não existe
 *                    # alterar: POST para criar, PUT para mudar o status, DELETE para apagar
 * ```
 *
 * Exercício (trava o Continuar): cumprir as missões.
 */
export interface DadosRedeApi {
  readonly componente?: string;
  readonly titulo?: string;
  readonly missoes?: 'ler' | 'alterar';
}

@Component({
  selector: 'td-vz-rede-api',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz ra" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="vz-chip" [class.ok]="fim()">{{ fim() ? 'Missões cumpridas' : 'Missão ' + (indice() + 1) + ' de ' + missoes().length }}</span>
      </div>
      <div class="vz-palco ra-palco">
        <div class="ra-missao" aria-live="polite">
          @if (atual(); as m) { <span class="ra-k">Missão {{ indice() + 1 }}</span><p>{{ m.pedido }}</p> }
          @else { <span class="ra-k ok">Pronto</span><p>{{ preset() === 'ler' ? 'Você leu a coleção, um item e viu o 404 de um item que não existe.' : 'Você criou, alterou e apagou um pedido: o ciclo completo de um recurso na API.' }}</p> }
        </div>

        <div class="ra-cliente">
          <div class="ra-metodos" role="radiogroup" aria-label="Método">
            @for (mt of metodos; track mt) {
              <button type="button" class="ra-met" role="radio" [attr.data-metodo]="mt" [attr.aria-checked]="metodo() === mt" [class.on]="metodo() === mt" (click)="metodo.set(mt)">{{ mt }}</button>
            }
          </div>
          <label class="ra-url">
            <span class="ra-base">{{ base }}</span>
            <input class="ra-caminho" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="/caminho"
              [value]="caminho()" (input)="caminho.set($any($event.target).value)" (keydown.enter)="enviar()" aria-label="Caminho do pedido" />
          </label>
          @if (metodo() === 'POST' || metodo() === 'PUT') {
            <label class="ra-corpo-l"><span>Corpo do pedido (JSON)</span>
              <textarea class="ra-corpo" spellcheck="false" [rows]="linhasCorpo()" [value]="corpo()" (input)="corpo.set($any($event.target).value)"></textarea>
            </label>
          }
          <button type="button" class="btn btn-primary btn-sm ra-enviar" [disabled]="fim() || !caminho().trim()" (click)="enviar()">Enviar</button>
        </div>

        @if (ultima(); as u) {
          <div class="ra-resp" aria-live="polite">
            <div class="ra-resp-cab">
              <span class="ra-pedido"><b>{{ u.metodo }}</b> {{ u.caminho }}</span>
              <span class="ra-status" [attr.data-familia]="(u.resposta.status + '')[0]">{{ u.resposta.status }} {{ u.resposta.nome }}</span>
            </div>
            @if (u.resposta.cabecalhos?.['Location']; as loc) { <div class="ra-cab-l">Location: {{ loc }}</div> }
            @if (u.resposta.corpo !== null) { <pre class="ra-json">{{ u.texto }}</pre> } @else { <p class="ra-vazio">(resposta sem corpo)</p> }
          </div>
        }
        @if (retorno(); as r) { <p class="vz-explica" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p> }
      </div>
    </figure>
  `,
  styles: `
    .ra-palco { display: flex; flex-direction: column; gap: 12px; }
    .ra-palco .vz-explica { margin: 0; }
    .ra-missao { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .ra-missao p { margin: 4px 0 0; font-size: var(--t-15, 15px); line-height: 1.5; color: var(--ink); }
    .ra-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
    .ra-k.ok { color: var(--ok-ink); }
    .ra-cliente { display: flex; flex-direction: column; gap: 10px; padding: 12px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .ra-metodos { display: flex; flex-wrap: wrap; gap: 6px; }
    .ra-met { border: 1.5px solid var(--line-strong); background: var(--bg); border-radius: 8px; padding: 6px 12px; font: 700 13px/1.2 var(--f-mono); color: var(--ink); cursor: pointer; }
    .ra-met:hover { border-color: var(--accent); }
    .ra-met.on { background: var(--accent); border-color: var(--accent-ink); color: var(--on-accent); }
    .ra-url { display: flex; flex-wrap: wrap; align-items: center; border: 1.5px solid var(--line-strong); border-radius: 8px; background: var(--bg); font: 13px/1.4 var(--f-mono); overflow: hidden; }
    .ra-url:focus-within { border-color: var(--accent); }
    .ra-base { padding: 8px 0 8px 10px; color: var(--ink-3); }
    .ra-caminho { flex: 1; min-width: 120px; border: 0; background: transparent; font: inherit; color: var(--ink); padding: 8px 10px 8px 0; outline: none; }
    .ra-corpo-l { display: flex; flex-direction: column; gap: 4px; font-size: 11.5px; font-weight: 700; color: var(--ink-2); }
    .ra-corpo { font: 13px/1.5 var(--f-mono); color: var(--ink); background: var(--bg); border: 1.5px solid var(--line-strong); border-radius: 8px; padding: 8px 10px; resize: vertical; }
    .ra-corpo:focus { border-color: var(--accent); outline: none; }
    .ra-enviar { align-self: flex-start; }
    .ra-resp { border-radius: 12px; border: 1px solid var(--line); background: var(--surface); overflow: hidden; animation: vz-surge var(--dur-slow) var(--ease); }
    .ra-resp-cab { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px 12px; padding: 9px 12px; border-bottom: 1px solid var(--line); font: 13px/1.4 var(--f-mono); }
    .ra-pedido { color: var(--ink-2); overflow-wrap: anywhere; }
    .ra-pedido b { color: var(--ink); }
    .ra-status { font-weight: 700; padding: 2px 8px; border-radius: 6px; }
    .ra-status[data-familia="2"] { background: var(--ok-soft); color: var(--ok-ink); }
    .ra-status[data-familia="4"] { background: var(--risk-soft); color: var(--risk-ink); }
    .ra-cab-l { padding: 6px 12px 0; font: 12.5px/1.4 var(--f-mono); color: var(--ink-2); }
    .ra-json { margin: 0; padding: 10px 12px; font: 12.5px/1.5 var(--f-mono); color: var(--ink); white-space: pre-wrap; overflow-wrap: anywhere; }
    .ra-vazio { margin: 0; padding: 10px 12px; font-size: var(--t-13); color: var(--ink-3); }
    @media (max-width: 640px) {
      .ra-base { width: 100%; padding: 6px 10px 0; font-size: 11.5px; }
      .ra-caminho { padding: 4px 10px 8px; }
    }
  `,
})
export default class RedeApi {
  readonly dados = input.required<DadosRedeApi>();
  protected readonly metodos = METODOS;
  protected readonly base = BASE_API;

  protected readonly preset = computed<'ler' | 'alterar'>(() => (this.dados()?.missoes === 'alterar' ? 'alterar' : 'ler'));
  protected readonly missoes = computed(() => MISSOES_API[this.preset()]);
  protected readonly titulo = computed(() => (typeof this.dados()?.titulo === 'string' && this.dados().titulo) || 'API de pedidos');

  private readonly estado = signal<EstadoApi>(ESTADO_INICIAL);
  protected readonly indice = signal(0);
  protected readonly atual = computed(() => this.missoes()[this.indice()] ?? null);
  protected readonly fim = computed(() => this.indice() >= this.missoes().length);
  protected readonly metodo = signal<Metodo>('GET');
  protected readonly caminho = signal('');
  protected readonly corpo = signal('');
  protected readonly ultima = signal<{ metodo: Metodo; caminho: string; resposta: RespostaApi; texto: string } | null>(null);
  protected readonly retorno = signal<{ ok: boolean; texto: string } | null>(null);
  protected readonly linhasCorpo = computed(() => Math.max(4, this.corpo().split('\n').length + 1));

  readonly exercicioConcluido = computed<boolean | null>(() => this.fim());

  readonly passosGuia = computed<readonly PassoGuia[]>(() => {
    const m = this.missoes()[0];
    return [
      { alvo: '.ra-missao', texto: `Você vai conversar com a API de pedidos da Daten, como um sistema faz. Primeira missão: ${m.pedido}` },
      { alvo: `.ra-met[data-metodo="${m.metodo}"]`, clicar: true, texto: m.metodo === 'GET' ? 'Para ler, sem mudar nada, o método é GET. Toque nele.' : 'Para criar um item novo numa coleção, o método é POST. Toque nele: o editor do corpo aparece, já com o pedido da Loja Sul.' },
      { alvo: '.ra-caminho', texto: `Depois do endereço da API, escreva o caminho: ${m.caminho}. Ele diz qual recurso você quer.` },
      { alvo: '.ra-enviar', texto: 'Toque em Enviar. A resposta aparece embaixo: o código de status e o JSON que o servidor devolveu, com a explicação.' },
    ];
  });
  readonly chaveGuia = computed(() => 'rede-api:' + this.preset());

  constructor() {
    effect(() => {
      this.missoes();
      untracked(() => {
        this.estado.set(ESTADO_INICIAL);
        this.indice.set(0);
        this.metodo.set('GET');
        this.caminho.set('');
        this.corpo.set(this.missoes()[0]?.corpoInicial ?? '');
        this.ultima.set(null);
        this.retorno.set(null);
      });
    });
  }

  protected enviar(): void {
    const m = this.atual();
    if (!m || !this.caminho().trim()) return;
    const metodo = this.metodo();
    const caminho = normalizarCaminho(this.caminho());
    const { resposta, estado } = chamarApi(this.estado(), metodo, caminho, this.corpo());
    this.estado.set(estado);
    this.ultima.set({ metodo, caminho, resposta, texto: resposta.corpo === null ? '' : JSON.stringify(resposta.corpo, null, 2) });

    const cumpriu = metodo === m.metodo && caminho === m.caminho && resposta.status === m.status && (!m.confere || m.confere(estado));
    if (cumpriu) {
      this.retorno.set({ ok: true, texto: m.explicacao });
      this.indice.update((i) => i + 1);
      const prox = this.missoes()[this.indice()];
      if (prox?.corpoInicial) this.corpo.set(prox.corpoInicial);
      return;
    }
    const ok2xx = resposta.status < 300;
    this.retorno.set({
      ok: false,
      texto: ok2xx ? `A API respondeu, mas a missão pede outra coisa. ${m.dica}` : `${explicarErro(resposta.status, metodo)} ${m.dica}`,
    });
  }
}
