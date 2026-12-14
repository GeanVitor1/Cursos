import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, input, signal, untracked, viewChild } from '@angular/core';
import type { PassoGuia } from '../comum/guia';
import { type MissaoTerminal, PRESETS_TERMINAL, confere } from './terminal-missoes';

/**
 * Cena "rede-terminal": um prompt de comando simulado, com missões. A pessoa digita o comando, vê a resposta que o
 * computador daria de verdade e a explicação do que ela quer dizer.
 *
 * ```yaml
 * visual:
 *   componente: rede-terminal
 *   preset: ping      # ping (padrão) | tracert | dns | dhcp | ssh | portas | http | hora | rotas | wifi | vpn | varredura
 *   missoes:          # opcional: no lugar do preset
 *     - pedido: Veja se o servidor 10.0.0.10 responde.
 *       comando: ping 10.0.0.10
 *       alternativas: [ping -n 4 10.0.0.10]
 *       saida: |
 *         Resposta de 10.0.0.10: bytes=32 tempo=1ms TTL=128
 *       explicacao: O servidor respondeu.
 *       dica: ping e o endereço.
 *   prompt: "C:\\Users\\ana>"   # opcional
 * ```
 *
 * Maiúsculas e espaços repetidos não importam. Depois de 2 erros na mesma missão, aparece "Mostrar o comando", que
 * escreve o comando no campo para a pessoa conferir e dar Enter.
 *
 * Exercício (trava o Continuar): fazer todas as missões.
 */
export interface DadosRedeTerminal {
  readonly componente?: string;
  readonly titulo?: string;
  readonly preset?: string;
  readonly prompt?: string;
  readonly missoes?: readonly Partial<MissaoTerminal>[];
}

interface Linha { readonly tipo: 'cmd' | 'saida' | 'erro'; readonly prompt?: string; readonly texto: string }

@Component({
  selector: 'td-vz-rede-terminal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz rt" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="vz-chip" [class.ok]="fim()">{{ fim() ? 'Missões cumpridas' : 'Missão ' + (indice() + 1) + ' de ' + missoes().length }}</span>
      </div>
      <div class="vz-palco rt-palco">
        <div class="rt-missao" aria-live="polite">
          @if (atual(); as m) {
            <span class="rt-k">Missão {{ indice() + 1 }}</span>
            <p>{{ m.pedido }}</p>
          } @else {
            <span class="rt-k ok">Pronto</span>
            <p>Você fez todas as missões. Esses comandos funcionam do mesmo jeito no prompt do seu computador.</p>
          }
        </div>
        <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -- o clique só põe o foco no campo de comando, que já tem teclado. -->
        <div class="rt-tela" (click)="focar()">
          <div class="rt-barra" aria-hidden="true"><i></i><i></i><i></i><span>{{ prompt().startsWith('PS') ? 'Windows PowerShell' : prompt().includes('$') ? 'ssh' : 'Prompt de Comando' }}</span></div>
          <div class="rt-linhas" role="log" aria-label="Respostas do terminal">
            @for (l of linhas(); track $index) {
              @if (l.tipo === 'cmd') {
                <div class="rt-l rt-cmd"><span class="rt-p">{{ l.prompt }}</span> {{ l.texto }}</div>
              } @else {
                <div class="rt-l rt-saida" [class.erro]="l.tipo === 'erro'">{{ l.texto }}</div>
              }
            }
          </div>
          @if (!fim()) {
            <form class="rt-entrada" (submit)="$event.preventDefault(); enviar()">
              <label class="rt-p" for="rt-campo-{{ id }}">{{ prompt() }}</label>
              <input #campo id="rt-campo-{{ id }}" class="rt-campo" data-acao type="text" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="send"
                [value]="digitado()" (input)="digitado.set($any($event.target).value)" aria-label="Digite o comando e tecle Enter" />
              <button type="submit" class="rt-enter" aria-label="Enviar o comando">Enter</button>
            </form>
          }
        </div>
        @if (retorno(); as r) { <p class="vz-explica" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p> }
        @if (erros() >= 2 && atual()) {
          <button type="button" class="btn btn-sm rt-mostrar" (click)="mostrar()">Mostrar o comando</button>
        }
      </div>
    </figure>
  `,
  styles: `
    .rt-palco { display: flex; flex-direction: column; gap: 12px; }
    .rt-palco .vz-explica { margin: 0; }
    .rt-missao { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .rt-missao p { margin: 4px 0 0; font-size: var(--t-15, 15px); line-height: 1.5; color: var(--ink); }
    .rt-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
    .rt-k.ok { color: var(--ok-ink); }
    .rt-tela { border-radius: 10px; overflow: hidden; background: #0f1419; color: #d7dde3; font: 13px/1.5 var(--f-mono); box-shadow: inset 0 0 0 1px #2a323b; cursor: text; }
    .rt-barra { display: flex; align-items: center; gap: 6px; padding: 7px 10px; background: #1c232b; color: #8b96a1; font-size: 11.5px; }
    .rt-barra i { width: 10px; height: 10px; border-radius: 50%; background: #3a444e; }
    .rt-barra span { margin-left: 6px; }
    .rt-linhas { padding: 10px 12px 0; }
    .rt-l { white-space: pre-wrap; overflow-wrap: anywhere; }
    .rt-cmd { color: #ffffff; margin-top: 6px; }
    .rt-cmd:first-child { margin-top: 0; }
    .rt-saida { color: #b9c4cf; animation: vz-surge var(--dur-slow) var(--ease); }
    .rt-saida.erro { color: #ff9b8f; }
    .rt-p { color: #7fd6a4; white-space: nowrap; }
    .rt-entrada { display: flex; align-items: center; gap: 8px; padding: 8px 12px 12px; }
    .rt-campo { flex: 1; min-width: 0; background: transparent; border: 0; border-bottom: 1px dashed #4a5662; color: #fff; font: inherit; padding: 4px 2px; outline: none; caret-color: #7fd6a4; }
    .rt-campo:focus { border-bottom-color: #7fd6a4; }
    .rt-enter { flex: none; background: #2a333c; color: #d7dde3; border: 1px solid #3d4752; border-radius: 6px; font: 600 12px/1 var(--f-mono); padding: 7px 10px; cursor: pointer; }
    .rt-enter:hover { background: #34404b; }
    .rt-mostrar { align-self: flex-start; }
    @media (max-width: 640px) {
      .rt-tela { font-size: 11.5px; }
      .rt-entrada { flex-wrap: wrap; }
      .rt-p { white-space: normal; overflow-wrap: anywhere; }
    }
  `,
})
export default class RedeTerminal {
  readonly dados = input.required<DadosRedeTerminal>();
  protected readonly id = Math.random().toString(36).slice(2, 8);
  private readonly campo = viewChild<ElementRef<HTMLInputElement>>('campo');

  private readonly preset = computed(() => PRESETS_TERMINAL[this.dados()?.preset ?? ''] ?? PRESETS_TERMINAL['ping']);
  protected readonly missoes = computed<readonly MissaoTerminal[]>(() => {
    const m = Array.isArray(this.dados()?.missoes) ? this.dados().missoes! : [];
    const v = m.filter((x) => x && typeof x.comando === 'string' && x.comando.trim() && typeof x.pedido === 'string').map((x) => ({
      pedido: x.pedido!, comando: x.comando!, alternativas: Array.isArray(x.alternativas) ? x.alternativas : [],
      saida: typeof x.saida === 'string' ? x.saida.replace(/\n$/, '') : '', explicacao: x.explicacao ?? '', dica: x.dica ?? `O comando é parecido com: ${x.comando!.split(' ')[0]} ...`,
      promptDepois: x.promptDepois,
    }));
    return v.length ? v : this.preset().missoes;
  });
  private readonly promptInicial = computed(() => (typeof this.dados()?.prompt === 'string' && this.dados().prompt) || this.preset().prompt);
  protected readonly titulo = computed(() => (typeof this.dados()?.titulo === 'string' && this.dados().titulo) || 'Teste você mesmo no prompt');

  protected readonly indice = signal(0);
  protected readonly atual = computed(() => this.missoes()[this.indice()] ?? null);
  protected readonly fim = computed(() => this.indice() >= this.missoes().length);
  protected readonly prompt = signal('');
  protected readonly linhas = signal<readonly Linha[]>([]);
  protected readonly digitado = signal('');
  protected readonly erros = signal(0);
  protected readonly retorno = signal<{ ok: boolean; texto: string } | null>(null);

  readonly exercicioConcluido = computed<boolean | null>(() => this.fim());

  readonly passosGuia = computed<readonly PassoGuia[]>(() => {
    const m = this.missoes()[0];
    return [
      { alvo: '.rt-missao', texto: `Esta é a sua missão: ${m.pedido} Você resolve digitando um comando, como a TI faz no dia a dia.` },
      { alvo: '.rt-campo', texto: `Toque na linha depois do ${this.promptInicial()} e digite: ${m.comando}. Maiúsculas e espaços a mais não importam.` },
      { alvo: '.rt-enter', texto: 'Tecle Enter (ou toque aqui). A resposta do computador aparece no terminal, e embaixo vem o que ela quer dizer.' },
      { alvo: '.rt-tela', texto: 'Depois, a próxima missão aparece em cima. Se travar duas vezes, surge o botão "Mostrar o comando".' },
    ];
  });
  readonly chaveGuia = computed(() => 'rede-terminal:' + (this.dados()?.preset ?? 'ping'));

  constructor() {
    effect(() => {
      this.missoes();
      const p = this.promptInicial();
      untracked(() => {
        this.indice.set(0);
        this.prompt.set(p);
        this.linhas.set([]);
        this.digitado.set('');
        this.erros.set(0);
        this.retorno.set(null);
      });
    });
  }

  protected focar(): void {
    this.campo()?.nativeElement.focus();
  }

  protected enviar(): void {
    const m = this.atual();
    const texto = this.digitado().trim();
    if (!m || !texto) return;
    const eco: Linha = { tipo: 'cmd', prompt: this.prompt(), texto };
    if (confere(texto, m)) {
      this.linhas.update((l) => [...l, eco, { tipo: 'saida', texto: m.saida }]);
      this.retorno.set({ ok: true, texto: m.explicacao });
      if (m.promptDepois) this.prompt.set(m.promptDepois);
      this.erros.set(0);
      this.indice.update((i) => i + 1);
    } else {
      const nome = texto.split(' ')[0];
      const conhecido = this.missoes().some((x) => x.comando.split(' ')[0].toLowerCase() === nome.toLowerCase());
      this.linhas.update((l) => [...l, eco, { tipo: 'erro', texto: conhecido ? '(o comando existe, mas não é o que esta missão pede)' : `'${nome}' não é reconhecido como um comando.` }]);
      this.retorno.set({ ok: false, texto: `Ainda não. ${m.dica}` });
      this.erros.update((e) => e + 1);
    }
    this.digitado.set('');
    if (this.campo()) this.campo()!.nativeElement.value = '';
  }

  protected mostrar(): void {
    const m = this.atual();
    if (!m) return;
    this.digitado.set(m.comando);
    this.retorno.set({ ok: false, texto: `O comando é ${m.comando}. Ele está no campo: confira cada parte e tecle Enter.` });
    this.focar();
  }
}
