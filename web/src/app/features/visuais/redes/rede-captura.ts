import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import type { PassoGuia } from '../comum/guia';
import { CAPTURA, type PacoteCapturado, filtrar } from './captura-logica';

/**
 * Cena "rede-captura": uma captura de pacotes do notebook da Ana, no estilo do Wireshark.
 *
 * ```yaml
 * visual:
 *   componente: rede-captura
 *   modo: explorar   # explorar (padrão): tocar num pacote abre as camadas dele; três missões pedem para achar a resposta
 *                    #   do DNS, o início da conversa TCP e a senha que passou legível (exercício)
 *                    # filtrar: escrever filtros (dns, ip.addr == 10.0.0.20, tcp.port == 443) para mostrar só o que a
 *                    #   missão pede; vale qualquer filtro que mostre os mesmos pacotes (exercício)
 * ```
 *
 * Exercício (trava o Continuar): os dois modos.
 */
export interface DadosRedeCaptura {
  readonly componente?: string;
  readonly titulo?: string;
  readonly modo?: 'explorar' | 'filtrar';
}

const MISSOES_EXPLORAR: readonly { pedido: string; alvo: number; certo: string; errados: Readonly<Record<number, string>> }[] = [
  {
    pedido: 'A Ana vai abrir o portal. Antes, o notebook precisa do endereço dele. Ache o pacote em que ela recebe esse endereço.',
    alvo: 2,
    certo: 'Isso: a resposta do DNS, que veio do roteador (192.168.1.1) pela porta 53: portal.daten.com.br é 200.150.10.20. Repare nas camadas: endereços MAC, endereços IP, portas UDP e, por fim, o conteúdo.',
    errados: { 1: 'Esse é a pergunta, que sai do notebook da Ana. A resposta vem logo depois, do roteador para ela.' },
  },
  {
    pedido: 'Com o endereço em mãos, o notebook abre uma conversa TCP com o portal. Ache o primeiro pacote dessa conversa.',
    alvo: 3,
    certo: 'Isso: o SYN, da Ana para o portal na porta 443. Os dois seguintes completam o aperto de mão de três passos que você viu no nível 3: SYN, SYN-ACK e ACK.',
    errados: { 4: 'Esse é a resposta do portal (SYN, ACK). Quem começa é o notebook da Ana.', 5: 'Esse é o terceiro passo, o ACK. Volte dois pacotes.', 6: 'Aqui a conversa TCP já existe: é o começo da criptografia. Volte um pouco.' },
  },
  {
    pedido: 'O sistema de ponto, antigo, ainda usa http. Ache o pacote em que a senha da Ana passa pela rede de um jeito que qualquer um que capture consegue ler.',
    alvo: 15,
    certo: 'Isso: no POST /login, sem criptografia, aparece "senha=Verao2026". Quem capturar o tráfego lê. Compare com o pacote 8, do portal em https: o conteúdo aparece só como protegido.',
    errados: { 8: 'Esse é do portal, em https: o conteúdo aparece só como "protegido", ninguém lê. Procure um pacote HTTP.', 16: 'Essa é a resposta do sistema de ponto. A senha vai no pedido, que sai da Ana.' },
  },
];

const MISSOES_FILTRAR: readonly { pedido: string; alvos: readonly number[]; exemplo: string; certo: string }[] = [
  {
    pedido: 'Mostre só as perguntas e respostas de nomes, do DNS.',
    alvos: [1, 2],
    exemplo: 'dns',
    certo: 'Isso: só os dois pacotes de DNS. O nome do protocolo, sozinho, já é um filtro.',
  },
  {
    pedido: 'A Ana diz que a pasta Compras está lenta. Mostre só a conversa com o servidor de arquivos, 10.0.0.20, nos dois sentidos.',
    alvos: [11, 12, 13, 14],
    exemplo: 'ip.addr == 10.0.0.20',
    certo: 'Isso: o ping e a abertura da pasta, nos dois sentidos. ip.addr pega o endereço como origem ou destino; ip.src e ip.dst pegam só um lado.',
  },
  {
    pedido: 'Agora mostre só o tráfego da porta 443, a do HTTPS.',
    alvos: [3, 4, 5, 6, 7, 8],
    exemplo: 'tcp.port == 443',
    certo: 'Isso: o aperto de mão e a conversa protegida com o portal. tcp.port pega a porta de origem ou de destino.',
  },
];

@Component({
  selector: 'td-vz-rede-captura',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz cp" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="vz-chip" [class.ok]="fim()">{{ fim() ? 'Missões feitas' : 'Missão ' + (indice() + 1) + ' de ' + total() }}</span>
      </div>
      <div class="vz-palco cp-palco">
        <div class="cp-missao" aria-live="polite">
          @if (!fim()) { <span class="cp-k">Missão {{ indice() + 1 }}</span><p>{{ pedido() }}</p> }
          @else if (modo() === 'filtrar') { <span class="cp-k ok">Pronto</span><p>Numa captura de verdade há milhares de pacotes. O filtro deixa só a conversa que interessa: por protocolo, por endereço ou por porta.</p> }
          @else { <span class="cp-k ok">Pronto</span><p>Cada pacote traz as camadas uma dentro da outra: endereços MAC, endereços IP, portas e o conteúdo. Com https, o conteúdo fica protegido; sem ele, qualquer um que capture lê.</p> }
        </div>
        <div class="cp-janela">
          <div class="cp-barra">
            <span class="cp-titulo">Captura · Wi-Fi do notebook da Ana</span>
          </div>
          @if (modo() === 'filtrar') {
            <form class="cp-filtro" [attr.data-estado]="estadoFiltro()" (submit)="$event.preventDefault(); aplicar()">
              <label class="cp-filtro-l" for="cp-f">Filtro</label>
              <input id="cp-f" class="cp-filtro-i" [value]="filtro()" (input)="filtro.set($any($event.target).value)" autocomplete="off" spellcheck="false" autocapitalize="off" placeholder="ex.: dns" />
              <button type="submit" class="btn btn-primary btn-sm cp-aplicar" [disabled]="fim()">Aplicar</button>
            </form>
          }
          <div class="cp-lista" role="table" aria-label="Pacotes capturados">
            <div class="cp-l cp-cab" role="row"><span>Nº</span><span>Tempo</span><span>Origem</span><span>Destino</span><span>Protocolo</span><span>Info</span></div>
            @for (p of visiveis(); track p.n) {
              <button type="button" class="cp-l" role="row" [attr.data-n]="p.n" [attr.data-proto]="p.proto" [class.sel]="sel() === p.n" [attr.data-marca]="marca(p.n)" (click)="tocar(p.n)">
                <span class="tnum">{{ p.n }}</span>
                <span class="tnum cp-tempo">{{ p.tempo }}</span>
                <span class="tnum cp-org">{{ p.origem }}</span>
                <span class="tnum cp-dst">{{ p.destino }}</span>
                <span class="cp-proto">{{ p.proto }}</span>
                <span class="cp-info">{{ p.info }}</span>
              </button>
            } @empty {
              <div class="cp-vazio">{{ estadoFiltro() === 'invalido' ? 'O filtro não foi entendido: confira a escrita.' : 'Nenhum pacote passa nesse filtro.' }}</div>
            }
          </div>
          @if (pacoteSel(); as p) {
            <div class="cp-det" aria-live="polite">
              <div class="cp-cam"><b>Quadro</b><span>MAC de origem {{ p.mac[0] }} · destino {{ p.mac[1] }}</span></div>
              @if (p.ip) { <div class="cp-cam"><b>IP</b><span>de {{ p.ip[0] }} para {{ p.ip[1] }}</span></div> }
              @if (p.transporte; as t) { <div class="cp-cam"><b>{{ t.tipo }}</b><span>porta {{ t.de }} → porta {{ t.para }}{{ t.extra ? ' · ' + t.extra : '' }}</span></div> }
              @if (p.conteudo === null) {
                <div class="cp-cam cp-prot"><b>Conteúdo</b><span>protegido (criptografado): só embaralhado, ninguém lê</span></div>
              } @else if (p.conteudo.length) {
                <div class="cp-cam cp-cont" [class.cp-perigo]="p.n === 15"><b>{{ p.proto }}</b><pre>{{ p.conteudo.join('\\n') }}</pre></div>
              }
            </div>
          }
        </div>
        @if (modo() === 'filtrar' && !fim() && erros() >= 2) { <p class="cp-dica">Exemplo de filtro que resolve: <code>{{ exemplo() }}</code></p> }
        @if (retorno(); as r) { <p class="vz-explica" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p> }
      </div>
    </figure>
  `,
  styles: `
    .cp-palco { display: flex; flex-direction: column; gap: 12px; }
    .cp-palco .vz-explica { margin: 0; }
    .cp-missao { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .cp-missao p { margin: 4px 0 0; font-size: var(--t-15, 15px); line-height: 1.5; color: var(--ink); }
    .cp-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
    .cp-k.ok { color: var(--ok-ink); }
    .cp-janela { border: 1px solid var(--line-strong); border-radius: 12px; overflow: hidden; background: var(--surface); }
    .cp-barra { padding: 7px 12px; background: var(--bg); border-bottom: 1px solid var(--line); font-size: 12px; font-weight: 700; color: var(--ink-2); }
    .cp-filtro { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-bottom: 1px solid var(--line); }
    .cp-filtro-l { font-size: 12px; font-weight: 700; color: var(--ink-3); }
    .cp-filtro-i { flex: 1; min-width: 0; padding: 7px 10px; border-radius: 8px; border: 1.5px solid var(--line-strong); background: var(--bg); font: 14px/1.2 var(--f-mono); color: var(--ink); }
    .cp-filtro[data-estado="valido"] .cp-filtro-i { border-color: var(--ok); background: var(--ok-soft); }
    .cp-filtro[data-estado="invalido"] .cp-filtro-i { border-color: var(--risk); background: var(--risk-soft); }
    .cp-lista { display: flex; flex-direction: column; overflow-x: auto; }
    .cp-l { display: grid; grid-template-columns: 30px 50px 136px 136px 52px minmax(160px, 1fr); gap: 8px; align-items: center; min-width: 600px; padding: 6px 10px; border: 0; border-top: 1px solid var(--line); background: transparent; font: 12px/1.3 var(--f-mono); color: var(--ink); text-align: left; cursor: pointer; }
    .cp-cab { border-top: 0; font-weight: 700; color: var(--ink-3); background: var(--bg); cursor: default; }
    .cp-l[data-proto="DNS"] { --pc: var(--accent-soft); }
    .cp-l[data-proto="TLS"], .cp-l[data-proto="TCP"] { --pc: color-mix(in srgb, var(--ok) 10%, transparent); }
    .cp-l[data-proto="HTTP"] { --pc: color-mix(in srgb, var(--warn) 14%, transparent); }
    .cp-l[data-proto="ARP"], .cp-l[data-proto="ICMP"] { --pc: color-mix(in srgb, var(--ink-3) 10%, transparent); }
    .cp-l:not(.cp-cab) { background: var(--pc, transparent); }
    .cp-l:not(.cp-cab):hover { box-shadow: inset 0 0 0 1.5px var(--accent); }
    .cp-l.sel { box-shadow: inset 4px 0 0 var(--accent); outline: 1.5px solid var(--accent); outline-offset: -1.5px; }
    .cp-l[data-marca="certo"] { box-shadow: inset 4px 0 0 var(--ok); }
    .cp-proto { font-weight: 700; }
    .cp-info { overflow-wrap: anywhere; }
    .cp-vazio { padding: 12px; font-size: 13px; color: var(--ink-3); }
    .cp-det { border-top: 2px solid var(--line-strong); display: flex; flex-direction: column; animation: vz-surge var(--dur) var(--ease); }
    .cp-cam { display: grid; grid-template-columns: 82px 1fr; gap: 8px; padding: 7px 12px; border-top: 1px solid var(--line); font-size: 13px; color: var(--ink); }
    .cp-cam:first-child { border-top: 0; }
    .cp-cam b { font-size: 12px; color: var(--ink-3); text-transform: uppercase; }
    .cp-cam span { font-family: var(--f-mono); font-size: 12.5px; overflow-wrap: anywhere; }
    .cp-cam pre { margin: 0; font: 12.5px/1.4 var(--f-mono); white-space: pre-wrap; overflow-wrap: anywhere; }
    .cp-prot span { color: var(--ok-ink); }
    .cp-perigo { background: var(--risk-soft); }
    .cp-dica { margin: 0; font-size: 13px; color: var(--ink-2); }
    .cp-dica code { font-family: var(--f-mono); background: var(--bg); padding: 1px 6px; border-radius: 5px; border: 1px solid var(--line); }
    @media (max-width: 640px) {
      .cp-l { grid-template-columns: 24px 1fr auto; min-width: 0; gap: 2px 8px; padding: 7px 8px; }
      .cp-cab { display: none; }
      .cp-tempo { display: none; }
      .cp-org { grid-column: 2; }
      .cp-dst { grid-column: 2; grid-row: 2; }
      .cp-dst::before { content: '→ '; }
      .cp-proto { grid-column: 3; grid-row: 1; }
      .cp-info { grid-column: 2 / -1; grid-row: 3; font-size: 11.5px; color: var(--ink-2); }
      .cp-cam { grid-template-columns: 1fr; gap: 2px; }
    }
  `,
})
export default class RedeCaptura {
  readonly dados = input.required<DadosRedeCaptura>();

  protected readonly modo = computed<'explorar' | 'filtrar'>(() => (this.dados()?.modo === 'filtrar' ? 'filtrar' : 'explorar'));
  protected readonly titulo = computed(() => (typeof this.dados()?.titulo === 'string' && this.dados().titulo)
    || (this.modo() === 'filtrar' ? 'Filtrando a captura' : 'Os pacotes por dentro'));

  protected readonly indice = signal(0);
  protected readonly sel = signal<number | null>(null);
  protected readonly achados = signal<readonly number[]>([]);
  protected readonly filtro = signal('');
  protected readonly aplicado = signal('');
  protected readonly erros = signal(0);
  protected readonly retorno = signal<{ ok: boolean; texto: string } | null>(null);

  protected readonly total = computed(() => (this.modo() === 'filtrar' ? MISSOES_FILTRAR.length : MISSOES_EXPLORAR.length));
  protected readonly fim = computed(() => this.indice() >= this.total());
  protected readonly pedido = computed(() => (this.modo() === 'filtrar' ? MISSOES_FILTRAR[this.indice()]?.pedido : MISSOES_EXPLORAR[this.indice()]?.pedido) ?? '');
  protected readonly exemplo = computed(() => MISSOES_FILTRAR[this.indice()]?.exemplo ?? '');

  protected readonly estadoFiltro = computed<'vazio' | 'valido' | 'invalido'>(() => {
    const f = this.filtro().trim();
    if (!f) return 'vazio';
    return filtrar(f) ? 'valido' : 'invalido';
  });
  protected readonly visiveis = computed<readonly PacoteCapturado[]>(() => {
    if (this.modo() !== 'filtrar') return CAPTURA;
    const ns = filtrar(this.filtro());
    return ns ? CAPTURA.filter((p) => ns.includes(p.n)) : [];
  });
  protected readonly pacoteSel = computed(() => CAPTURA.find((p) => p.n === this.sel()) ?? null);

  readonly exercicioConcluido = computed<boolean | null>(() => this.fim());

  readonly passosGuia = computed<readonly PassoGuia[]>(() => this.modo() === 'filtrar'
    ? [
      { alvo: '.cp-lista', texto: 'São 16 pacotes do notebook da Ana: nomes, o portal, a pasta do servidor de arquivos, um ping. Numa captura real seriam milhares.' },
      { alvo: '.cp-filtro-i', texto: 'Aqui você escreve o filtro. A caixa fica verde quando o filtro é entendido e vermelha quando não é. A lista muda enquanto você digita.' },
      { alvo: '.cp-filtro-i', texto: 'Para a primeira missão, basta o nome do protocolo: escreva dns e toque em Aplicar. Para endereço, use ip.addr == 10.0.0.20; para porta, tcp.port == 443.' },
    ]
    : [
      { alvo: '.cp-lista', texto: 'Cada linha é um pacote que passou pelo Wi-Fi do notebook da Ana: o número, quando, quem mandou, para quem, o protocolo e um resumo.' },
      { alvo: '.cp-l[data-n="1"]', clicar: true, texto: 'O pacote 1 é o notebook perguntando ao DNS o endereço do portal. Toque nele para ver por dentro.' },
      { alvo: '.cp-det', texto: 'Embaixo aparecem as camadas, uma dentro da outra: os endereços MAC do quadro, os endereços IP, as portas UDP e o conteúdo, a pergunta. Agora ache o pacote da resposta.' },
    ]);
  readonly chaveGuia = computed(() => 'rede-captura:' + this.modo());

  constructor() {
    effect(() => {
      this.modo();
      untracked(() => {
        this.indice.set(0); this.sel.set(null); this.achados.set([]); this.filtro.set(''); this.aplicado.set('');
        this.erros.set(0); this.retorno.set(null);
      });
    });
  }

  protected marca(n: number): 'certo' | null { return this.achados().includes(n) ? 'certo' : null; }

  protected tocar(n: number): void {
    this.sel.set(n);
    if (this.modo() !== 'explorar' || this.fim()) return;
    const m = MISSOES_EXPLORAR[this.indice()];
    if (n === m.alvo) {
      this.achados.update((a) => [...a, n]);
      this.retorno.set({ ok: true, texto: m.certo });
      this.indice.update((i) => i + 1);
      return;
    }
    // Tocar num pacote da missão anterior não conta como erro: a pessoa pode estar só olhando.
    if (this.achados().includes(n)) { this.retorno.set(null); return; }
    this.retorno.set({ ok: false, texto: m.errados[n] ?? 'Esse pacote é outra parte da captura. Leia a missão de novo e olhe a coluna Protocolo e o resumo.' });
  }

  protected aplicar(): void {
    if (this.fim()) return;
    const m = MISSOES_FILTRAR[this.indice()];
    const ns = filtrar(this.filtro());
    this.aplicado.set(this.filtro());
    if (!ns) {
      this.erros.update((e) => e + 1);
      this.retorno.set({ ok: false, texto: 'O filtro não foi entendido. Use o nome do protocolo (dns, tcp, arp), ou campo, dois sinais de igual e o valor: ip.addr == 10.0.0.20.' });
      return;
    }
    const igual = ns.length === m.alvos.length && ns.every((x) => m.alvos.includes(x));
    if (igual) {
      this.retorno.set({ ok: true, texto: m.certo });
      this.indice.update((i) => i + 1);
      this.erros.set(0);
      if (!this.fim()) this.filtro.set('');
      return;
    }
    this.erros.update((e) => e + 1);
    const sobram = ns.filter((x) => !m.alvos.includes(x)).length;
    const faltam = m.alvos.filter((x) => !ns.includes(x)).length;
    this.retorno.set({ ok: false, texto: sobram && faltam
      ? `Esse filtro mostra ${sobram} pacote(s) que a missão não pede e esconde ${faltam} que ela pede.`
      : sobram ? `Esse filtro ainda mostra ${sobram} pacote(s) a mais do que a missão pede. Seja mais específico.`
        : /src|dst/i.test(this.filtro())
          ? `Esse filtro esconde ${faltam} pacote(s) que a missão pede: ele pega só um sentido da conversa, e ela vai nos dois.`
          : `Esse filtro esconde ${faltam} pacote(s) que a missão pede. Ele é específico demais.` });
  }
}
