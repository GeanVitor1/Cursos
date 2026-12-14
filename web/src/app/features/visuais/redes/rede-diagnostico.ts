import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import type { PassoGuia } from '../comum/guia';
import { CAUSA_CERTA, CAUSAS, type CasoDiagnostico, type IdCausa, type IdTeste, primeiraFalha, PROVA, resultadoDoTeste, TESTES } from './operacao-logica';

/**
 * Cena "rede-diagnostico": o chamado "A Ana não abre o ERP". A pessoa roda testes, de baixo para cima (cabo, endereço,
 * roteador, servidor, nome, sistema), lê o resultado de cada um e aponta a causa.
 *
 * ```yaml
 * visual:
 *   componente: rede-diagnostico
 *   caso: dhcp   # dhcp (padrão): o computador ficou com 169.254.x.x; dns: tudo responde pelo endereço, mas o nome não é achado
 * ```
 *
 * Exercício (trava o Continuar): apontar a causa certa.
 */
export interface DadosRedeDiagnostico {
  readonly componente?: string;
  readonly titulo?: string;
  readonly caso?: CasoDiagnostico;
}

const EXPLICA: Record<CasoDiagnostico, Record<IdCausa, string>> = {
  dhcp: {
    dhcp: 'Isso. 169.254 é o endereço que o Windows inventa quando nenhum servidor de DHCP responde. Sem endereço de verdade e sem roteador, nada adiante funciona. O próximo passo é ver o DHCP: o servidor caiu ou acabaram os endereços.',
    cabo: 'O cabo foi o primeiro teste, e ele está encaixado, com a luz piscando. O problema começa no teste seguinte.',
    dns: 'O nome falha, mas o ping no roteador e no servidor pelo endereço, que vêm antes, também falham. A causa está mais embaixo: rode os testes de baixo e veja o primeiro que falha.',
    servidor: 'Se fosse o servidor, ao menos o roteador, que fica do lado da Ana, responderia ao ping. Ele não responde. Rode os testes de baixo e veja o primeiro que falha.',
    firewall: 'Entre a Ana e o roteador não há firewall, e nem o roteador responde ao ping. Rode os testes de baixo e veja o primeiro que falha.',
  },
  dns: {
    dns: 'Isso. Pelo endereço, 10.1.0.40, o servidor responde; pelo nome, erp.daten.local, não. Tudo até o servidor funciona: só a tradução do nome falhou. O próximo passo é ver o servidor de DNS e o registro do nome.',
    cabo: 'O cabo está encaixado, e o computador até fala com o servidor pelo endereço. A rede física está boa.',
    dhcp: 'O computador tem o endereço 10.0.0.12 e o roteador 10.0.0.1: o DHCP fez a parte dele.',
    servidor: 'O servidor respondeu ao ping pelo endereço, 10.1.0.40. Ele está no ar. O que falhou foi outro teste.',
    firewall: 'O ping pelo endereço passou até o servidor. O que falha acontece antes de qualquer pacote sair: achar o endereço pelo nome.',
  },
};

@Component({
  selector: 'td-vz-rede-diagnostico',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz dg" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="vz-chip" [class.ok]="resolvido()">{{ resolvido() ? 'Causa achada' : rodados().length + ' teste' + (rodados().length === 1 ? '' : 's') + ' feito' + (rodados().length === 1 ? '' : 's') }}</span>
      </div>
      <div class="vz-palco dg-palco">
        <div class="dg-chamado"><span class="dg-k">Chamado</span>
          <p><b>A Ana não abre o ERP.</b> “Ontem funcionava. Hoje o navegador diz que não é possível acessar o site.”</p></div>
        <ol class="dg-testes">
          @for (t of testes; track t.id; let i = $index) {
            <li class="dg-t" [attr.data-teste]="t.id" [attr.data-res]="res(t.id)">
              <span class="dg-n" aria-hidden="true">{{ i + 1 }}</span>
              <div class="dg-t-corpo">
                <span class="dg-camada">{{ t.camada }}</span>
                @if (rodou(t.id)) {
                  <b>{{ t.nome }}</b>
                  <p class="dg-saida tnum">{{ resultado(t.id).texto }}</p>
                } @else {
                  <button type="button" class="dg-rodar" [attr.data-acao]="i === 0 ? '' : null" (click)="rodar(t.id)">{{ t.nome }}</button>
                }
              </div>
              @if (rodou(t.id)) { <span class="dg-sinal" aria-hidden="true">{{ resultado(t.id).ok ? '✓' : '✕' }}</span> }
            </li>
          }
        </ol>
        <div class="dg-causas" role="radiogroup" aria-label="Qual é a causa?">
          <span class="dg-k">Qual é a causa?</span>
          @if (!rodados().length) { <p class="dg-dica">Rode pelo menos um teste antes de apontar a causa.</p> }
          @for (c of causas; track c.id) {
            <button type="button" class="dg-causa" role="radio" [attr.data-causa]="c.id" [attr.aria-checked]="escolhida() === c.id"
                    [disabled]="!rodados().length || resolvido()" [class.on]="escolhida() === c.id"
                    [class.certa]="resolvido() && escolhida() === c.id" [class.errada]="!resolvido() && escolhida() === c.id"
                    (click)="apontar(c.id)">{{ c.nome }}</button>
          }
        </div>
        @if (retorno(); as r) { <p class="vz-explica vz-surge" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p> }
      </div>
    </figure>
  `,
  styles: `
    .dg-palco { display: flex; flex-direction: column; gap: 12px; }
    .dg-palco .vz-explica { margin: 0; }
    .dg-chamado { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); border-left: 4px solid var(--warn); }
    .dg-chamado p { margin: 4px 0 0; font-size: var(--t-15, 15px); line-height: 1.5; color: var(--ink); }
    .dg-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
    .dg-testes { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
    .dg-t { display: grid; grid-template-columns: 26px 1fr auto; gap: 10px; align-items: start; padding: 8px 12px; border-radius: 12px; border: 1.5px solid var(--line); background: var(--surface); }
    .dg-t[data-res="ok"] { border-color: var(--ok); }
    .dg-t[data-res="falha"] { border-color: var(--risk); background: var(--risk-soft); }
    .dg-n { width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 700; background: var(--bg); color: var(--ink-2); }
    .dg-t-corpo { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .dg-camada { font-size: 11px; font-weight: 700; text-transform: uppercase; color: var(--ink-3); }
    .dg-t-corpo b { font-size: 14px; color: var(--ink); }
    .dg-saida { margin: 0; font-family: var(--f-mono); font-size: 12.5px; color: var(--ink-2); overflow-wrap: anywhere; }
    .dg-rodar { align-self: flex-start; padding: 6px 12px; border-radius: 999px; border: 1.5px solid var(--accent); background: var(--accent-soft); color: var(--accent-ink); font: inherit; font-size: 13.5px; font-weight: 600; cursor: pointer; text-align: left; }
    .dg-sinal { font-size: 16px; font-weight: 800; }
    .dg-t[data-res="ok"] .dg-sinal { color: var(--ok); }
    .dg-t[data-res="falha"] .dg-sinal { color: var(--risk); }
    .dg-causas { display: flex; flex-direction: column; gap: 6px; padding: 12px; border-radius: 12px; border: 1px solid var(--line); background: var(--surface); }
    .dg-dica { margin: 0; font-size: 13px; color: var(--ink-3); }
    .dg-causa { padding: 9px 12px; border-radius: 10px; border: 1.5px solid var(--line-strong); background: var(--surface); font: inherit; font-size: 14px; text-align: left; color: var(--ink); cursor: pointer; }
    .dg-causa:disabled { cursor: default; opacity: .65; }
    .dg-causa.certa { border-color: var(--ok); background: var(--ok-soft); opacity: 1; }
    .dg-causa.errada { border-color: var(--warn); }
  `,
})
export default class RedeDiagnostico {
  readonly dados = input.required<DadosRedeDiagnostico>();
  protected readonly testes = TESTES;
  protected readonly causas = CAUSAS;

  protected readonly caso = computed<CasoDiagnostico>(() => (this.dados()?.caso === 'dns' ? 'dns' : 'dhcp'));
  protected readonly titulo = computed(() => (typeof this.dados()?.titulo === 'string' && this.dados().titulo) || 'Diagnóstico do chamado');

  protected readonly rodados = signal<readonly IdTeste[]>([]);
  protected readonly escolhida = signal<IdCausa | null>(null);
  protected readonly resolvido = signal(false);
  protected readonly retorno = signal<{ ok: boolean; texto: string } | null>(null);

  readonly exercicioConcluido = computed<boolean | null>(() => this.resolvido());

  readonly passosGuia = computed<readonly PassoGuia[]>(() => [
    { alvo: '.dg-chamado', texto: 'A Ana abriu um chamado: o ERP não abre. Em vez de chutar, você vai testar a rede por partes, do cabo até o sistema, e parar no primeiro teste que falhar.' },
    { alvo: '.dg-t[data-teste="cabo"] .dg-rodar', clicar: true, texto: 'Comece por baixo: o cabo. Se ele estiver solto, nada acima funciona. Toque para olhar.' },
    { alvo: '.dg-testes', texto: 'O cabo está bom. Siga para o próximo teste, e o próximo, até achar o primeiro que falha. Ele mostra onde está o problema.' },
    { alvo: '.dg-causas', texto: 'Quando achar, aponte aqui a causa. Use o resultado dos testes como prova.' },
  ]);
  readonly chaveGuia = computed(() => 'rede-diagnostico:' + this.caso());

  constructor() {
    effect(() => {
      this.caso();
      untracked(() => { this.rodados.set([]); this.escolhida.set(null); this.resolvido.set(false); this.retorno.set(null); });
    });
  }

  protected rodou(t: IdTeste): boolean { return this.rodados().includes(t); }
  protected resultado(t: IdTeste) { return resultadoDoTeste(this.caso(), t); }
  protected res(t: IdTeste): 'ok' | 'falha' | null { return this.rodou(t) ? (this.resultado(t).ok ? 'ok' : 'falha') : null; }

  protected rodar(t: IdTeste): void {
    if (this.rodou(t)) return;
    this.rodados.update((r) => [...r, t]);
    const r = this.resultado(t);
    const primeira = primeiraFalha(this.caso());
    if (!this.resolvido()) {
      this.retorno.set(r.ok
        ? { ok: true, texto: 'Passou. Esta parte da rede está funcionando; o problema está mais adiante.' }
        : t === primeira
          ? { ok: false, texto: 'Falhou. É o primeiro teste que falha: o problema está aqui. Os testes de cima vão falhar também, porque dependem deste.' }
          : { ok: false, texto: 'Falhou. Mas será o primeiro? Confira os testes de baixo: se um deles já falha, ele é que mostra a causa.' });
    }
  }

  protected apontar(c: IdCausa): void {
    if (this.resolvido() || !this.rodados().length) return;
    this.escolhida.set(c);
    const certa = c === CAUSA_CERTA[this.caso()];
    const provado = PROVA[this.caso()].every((t) => this.rodou(t));
    if (certa && !provado) {
      const falta = TESTES.filter((t) => PROVA[this.caso()].includes(t.id) && !this.rodou(t.id)).map((t) => t.nome.toLowerCase());
      this.retorno.set({ ok: false, texto: 'Pode ser, mas falta a prova. Rode antes: ' + falta.join(' e ') + '.' });
      return;
    }
    if (certa) this.resolvido.set(true);
    this.retorno.set({ ok: certa, texto: EXPLICA[this.caso()][c] });
  }
}
