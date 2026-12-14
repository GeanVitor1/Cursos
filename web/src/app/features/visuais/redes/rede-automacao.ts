import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import type { PassoGuia } from '../comum/guia';
import { aplicarEm, NTP_NOVO, SWITCHES, testarNtp } from './operacao-logica';

/**
 * Cena "rede-automacao": trocar o servidor de hora dos 30 switches da fábrica por um script. A pessoa completa o modelo
 * com o endereço novo, testa num switch, aplica em todos e repete nos que falharam.
 *
 * ```yaml
 * visual:
 *   componente: rede-automacao
 * ```
 *
 * Exercício (trava o Continuar): os 30 switches com a hora nova.
 */
export interface DadosRedeAutomacao {
  readonly componente?: string;
  readonly titulo?: string;
}
type Estado = 'antigo' | 'ok' | 'falha' | 'rodando';

@Component({
  selector: 'td-vz-rede-automacao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz au" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="vz-chip" [class.ok]="concluido()">{{ feitos() }} de 30 com a hora nova</span>
      </div>
      <div class="vz-palco au-palco">
        <div class="au-missao"><span class="au-k">{{ concluido() ? 'Pronto' : 'Missão' }}</span>
          <p>O servidor de hora mudou de 10.0.0.5 para {{ ntpNovo }}. Os 30 switches da fábrica precisam apontar para o novo. À mão, são 3 minutos por switch: uma hora e meia digitando.</p></div>

        <div class="au-script">
          <span class="au-rot">Modelo do script</span>
          <pre class="au-cod"><span class="au-com"># para cada switch da lista:</span>
conectar {{ '{' }}{{ '{' }}switch{{ '}' }}{{ '}' }}
ntp server <label class="au-var"><span class="sr-only">Endereço do servidor de hora novo</span><input class="au-input" [value]="endereco()" (input)="digitar($any($event.target).value)" [disabled]="testado()" placeholder="endereço novo" inputmode="decimal" autocomplete="off" spellcheck="false" /></label>
salvar</pre>
          <div class="au-botoes">
            <button type="button" class="btn btn-sm au-testar" [class.btn-primary]="!testado()" [disabled]="testado() || rodando()" (click)="testar()">Testar só no sw-01</button>
            <button type="button" class="btn btn-sm au-todos" [class.btn-primary]="testado() && !aplicado()" [disabled]="!testado() || aplicado() || rodando()" (click)="aplicarTodos()">Aplicar nos 30</button>
            @if (aplicado() && falhas().length && !rodando()) {
              <button type="button" class="btn btn-primary btn-sm au-repetir" (click)="repetir()">Repetir nos que falharam</button>
            }
          </div>
        </div>

        <div class="au-inv">
          <span class="au-rot">A lista de switches <small>30 aparelhos, de 10.0.10.11 a 10.0.10.40</small></span>
          <div class="au-sws">
            @for (s of switches; track s.nome) {
              <span class="au-sw" [attr.data-sw]="s.nome" [attr.data-estado]="estado()[s.nome]" [attr.title]="s.ip">{{ s.nome }}</span>
            }
          </div>
          <div class="au-leg" aria-hidden="true"><span><i data-estado="antigo"></i>hora antiga</span><span><i data-estado="ok"></i>hora nova</span><span><i data-estado="falha"></i>falhou</span></div>
        </div>
        @if (retorno(); as r) { <p class="vz-explica vz-surge" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p> }
      </div>
    </figure>
  `,
  styles: `
    .au-palco { display: flex; flex-direction: column; gap: 12px; }
    .au-palco .vz-explica { margin: 0; }
    .au-missao { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .au-missao p { margin: 4px 0 0; font-size: var(--t-15, 15px); line-height: 1.5; color: var(--ink); }
    .au-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
    .au-rot { font-size: 11px; font-weight: 700; text-transform: uppercase; color: var(--ink-3); }
    .au-rot small { text-transform: none; font-weight: 500; margin-left: 6px; }
    .au-script, .au-inv { display: flex; flex-direction: column; gap: 8px; padding: 12px; border-radius: 12px; border: 1px solid var(--line); background: var(--surface); }
    .au-cod { margin: 0; padding: 10px 12px; border-radius: 8px; background: var(--bg); font-family: var(--f-mono); font-size: 13.5px; line-height: 1.9; color: var(--ink); white-space: pre-wrap; }
    .au-com { color: var(--ink-3); }
    .au-input { width: 13ch; padding: 2px 6px; border-radius: 6px; border: 1.5px solid var(--accent); background: var(--surface); font: inherit; color: var(--ink); }
    .au-input:disabled { border-color: var(--ok); }
    .au-botoes { display: flex; flex-wrap: wrap; gap: 8px; }
    .au-sws { display: grid; grid-template-columns: repeat(10, minmax(0, 1fr)); gap: 5px; }
    .au-sw { padding: 5px 0; border-radius: 6px; text-align: center; font-family: var(--f-mono); font-size: 11.5px; border: 1.5px solid var(--line-strong); background: var(--bg); color: var(--ink-2); transition: background var(--dur), border-color var(--dur); }
    .au [data-estado="ok"] { border-color: var(--ok); background: var(--ok-soft); color: var(--ink); }
    .au [data-estado="falha"] { border-color: var(--risk); background: var(--risk-soft); color: var(--ink); }
    .au [data-estado="rodando"] { border-color: var(--accent); background: var(--accent-soft); }
    .au-leg { display: flex; flex-wrap: wrap; gap: 12px; font-size: 12px; color: var(--ink-2); }
    .au-leg span { display: inline-flex; align-items: center; gap: 5px; }
    .au-leg i { width: 12px; height: 12px; border-radius: 3px; border: 1.5px solid var(--line-strong); background: var(--bg); }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
    @media (max-width: 640px) {
      .au-sws { grid-template-columns: repeat(5, minmax(0, 1fr)); }
      .au-cod { font-size: 12.5px; }
    }
  `,
})
export default class RedeAutomacao {
  readonly dados = input.required<DadosRedeAutomacao>();
  protected readonly switches = SWITCHES;
  protected readonly ntpNovo = NTP_NOVO;
  protected readonly titulo = computed(() => (typeof this.dados()?.titulo === 'string' && this.dados().titulo) || 'Um script para os 30 switches');

  protected readonly endereco = signal('');
  protected readonly testado = signal(false);
  protected readonly aplicado = signal(false);
  protected readonly rodando = signal(false);
  private tentativa = 0;
  protected readonly estado = signal<Readonly<Record<string, Estado>>>(Object.fromEntries(SWITCHES.map((s) => [s.nome, 'antigo' as Estado])));
  protected readonly feitos = computed(() => Object.values(this.estado()).filter((e) => e === 'ok').length);
  protected readonly falhas = computed(() => Object.entries(this.estado()).filter(([, e]) => e === 'falha').map(([n]) => n));
  protected readonly concluido = computed(() => this.feitos() === SWITCHES.length);
  protected readonly retorno = signal<{ ok: boolean; texto: string } | null>(null);
  private timers: ReturnType<typeof setTimeout>[] = [];

  readonly exercicioConcluido = computed<boolean | null>(() => this.concluido());

  readonly passosGuia = computed<readonly PassoGuia[]>(() => [
    { alvo: '.au-cod', texto: 'Este é o modelo do script: para cada switch da lista, ele conecta, troca o servidor de hora e salva. É o que você faria à mão, só que escrito uma vez.' },
    { alvo: '.au-input', texto: 'Falta só o endereço do servidor novo, ' + NTP_NOVO + '. Digite aqui.' },
    { alvo: '.au-testar', texto: 'Antes de mexer nos 30, teste num só. Se o endereço estiver errado, só o sw-01 fica sem hora, e não a fábrica inteira.' },
    { alvo: '.au-sws', texto: 'Depois do teste, aplique nos 30 e acompanhe a lista. Se algum falhar, leia o motivo e repita só nele.' },
  ]);
  readonly chaveGuia = computed(() => 'rede-automacao');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.timers.forEach(clearTimeout));
  }

  protected digitar(v: string): void { this.endereco.set(v); }

  protected testar(): void {
    const r = testarNtp(this.endereco());
    if (r === 'invalido') {
      this.retorno.set({ ok: false, texto: 'Isso não é um endereço completo. São quatro números separados por ponto, como ' + NTP_NOVO + '.' });
      return;
    }
    if (r === 'sem-resposta') {
      this.marcar({ 'sw-01': 'falha' });
      this.retorno.set({ ok: false, texto: `O sw-01 recebeu o endereço ${this.endereco().trim()}, mas nenhum servidor de hora responde nele, e o relógio do switch ficou sem acerto. Ainda bem que foi só um. Confira o endereço e teste de novo.` });
      return;
    }
    this.marcar({ 'sw-01': 'ok' });
    this.testado.set(true);
    this.retorno.set({ ok: true, texto: 'O sw-01 acertou a hora com o servidor novo. O script funciona: agora dá para aplicar nos outros com segurança.' });
  }

  protected aplicarTodos(): void {
    this.tentativa = 1;
    this.rodar(SWITCHES.map((s) => s.nome).filter((n) => this.estado()[n] !== 'ok'));
  }
  protected repetir(): void {
    this.tentativa++;
    this.rodar(this.falhas());
  }

  private rodar(nomes: readonly string[]): void {
    const res = aplicarEm(nomes, this.tentativa);
    this.rodando.set(true); this.retorno.set(null);
    this.marcar(Object.fromEntries(nomes.map((n) => [n, 'rodando' as Estado])));
    const passo = Math.min(500, Math.max(60, Math.round(2400 / Math.max(1, nomes.length))));
    nomes.forEach((n, i) => this.timers.push(setTimeout(() => this.marcar({ [n]: res[n] ? 'ok' : 'falha' }), passo * (i + 1))));
    this.timers.push(setTimeout(() => {
      this.rodando.set(false); this.aplicado.set(true);
      const falhas = this.falhas();
      this.retorno.set(falhas.length
        ? { ok: false, texto: `Pronto em segundos: ${this.feitos()} switches com a hora nova. O ${falhas.join(', ')} não respondeu: o relatório diz que ele estava reiniciando. Repita só nele.` }
        : { ok: true, texto: 'Os 30 switches estão com a hora nova, em poucos segundos e sem nenhum erro de digitação. E o mesmo script serve para a próxima mudança.' });
    }, passo * (nomes.length + 1)));
  }

  private marcar(m: Record<string, Estado>): void { this.estado.update((e) => ({ ...e, ...m })); }
}
