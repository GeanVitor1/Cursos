import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import type { PassoGuia } from '../comum/guia';

/**
 * Cena "rede-iis": o painel do IIS de um servidor com dois sites, Portal e Loja. Três missões: corrigir o conflito de
 * dois sites na porta 80 (nome do host), adicionar a associação https com o certificado certo e iniciar o pool de
 * aplicativos parado (o 503).
 *
 * ```yaml
 * visual:
 *   componente: rede-iis
 * ```
 *
 * Exercício (trava o Continuar): as três missões.
 */
export interface DadosRedeIis {
  readonly componente?: string;
  readonly titulo?: string;
}

type CampoId = 'tipo' | 'porta' | 'host' | 'cert';
interface Assoc { readonly site: 'Portal' | 'Loja'; readonly tipo: string; readonly porta: string; readonly host: string; readonly cert: string }
interface Campo { readonly id: CampoId; readonly rotulo: string; readonly opcoes: readonly string[]; readonly certo: string; readonly erros: Readonly<Record<string, string>> }
interface MissaoForm { readonly tipo: 'form'; readonly pedido: string; readonly linha: number | 'nova'; readonly campos: readonly Campo[]; readonly feito: string; readonly teste: string }
interface MissaoPool { readonly tipo: 'pool'; readonly pedido: string; readonly feito: string; readonly teste: string }
type Missao = MissaoForm | MissaoPool;

const VAZIO = '(vazio)';
const INICIAIS: readonly Assoc[] = [
  { site: 'Portal', tipo: 'http', porta: '80', host: VAZIO, cert: '' },
  { site: 'Loja', tipo: 'http', porta: '80', host: VAZIO, cert: '' },
];

const MISSOES: readonly Missao[] = [
  {
    tipo: 'form',
    pedido: 'O servidor só tinha o Portal, na porta 80, sem nome do host. Criaram o site Loja também na porta 80, sem nome, e ele não inicia: "outra associação já usa esta porta". Corrija a associação da Loja.',
    linha: 1,
    campos: [
      { id: 'porta', rotulo: 'Porta', opcoes: ['80', '8080'], certo: '80',
        erros: { '8080': 'Na 8080 a Loja iniciaria, mas todo mundo teria que digitar loja.daten.com.br:8080. Mantenha a 80 e separe pelo nome.' } },
      { id: 'host', rotulo: 'Nome do host', opcoes: [VAZIO, 'loja.daten.com.br', 'portal.daten.com.br'], certo: 'loja.daten.com.br',
        erros: { [VAZIO]: 'Sem nome do host, as duas associações são iguais: mesma porta, nome nenhum. O IIS não sabe para qual site mandar.', 'portal.daten.com.br': 'Esse é o nome do outro site. Os pedidos do portal cairiam na loja.' } },
    ],
    feito: 'Agora as duas associações usam a porta 80, mas a da Loja tem nome. O IIS lê o cabeçalho Host de cada pedido: se for loja.daten.com.br, vai para a Loja; qualquer outro, para o Portal.',
    teste: 'http://loja.daten.com.br abre a Loja',
  },
  {
    tipo: 'form',
    pedido: 'A Loja precisa abrir também por https://loja.daten.com.br. Adicione a associação.',
    linha: 'nova',
    campos: [
      { id: 'tipo', rotulo: 'Tipo', opcoes: ['http', 'https'], certo: 'https', erros: { http: 'O http já existe. A conversa protegida é https.' } },
      { id: 'porta', rotulo: 'Porta', opcoes: ['80', '443', '8443'], certo: '443',
        erros: { '80': 'A 80 é a porta do http. O https usa a 443.', '8443': 'Funcionaria, mas o endereço precisaria de :8443. A porta padrão do https é a 443.' } },
      { id: 'host', rotulo: 'Nome do host', opcoes: [VAZIO, 'loja.daten.com.br'], certo: 'loja.daten.com.br',
        erros: { [VAZIO]: 'Com vários sites com https na 443, cada associação precisa do nome, para o IIS escolher o site e o certificado certos.' } },
      { id: 'cert', rotulo: 'Certificado', opcoes: ['*.daten.com.br', 'portal.daten.com.br', 'srv-web01 (autoassinado)'], certo: '*.daten.com.br',
        erros: { 'portal.daten.com.br': 'Esse certificado só vale para o portal. O navegador acusaria que o nome não confere.', 'srv-web01 (autoassinado)': 'Autoassinado: o navegador não confia e mostra "Sua conexão não é particular".' } },
    ],
    feito: 'A Loja ganhou o https na 443, com o certificado curinga *.daten.com.br, que vale para loja.daten.com.br.',
    teste: 'https://loja.daten.com.br abre com cadeado',
  },
  {
    tipo: 'pool',
    pedido: 'Agora o Portal responde "503 Service Unavailable". O site está iniciado, mas veja o pool de aplicativos dele, o processo que roda o sistema.',
    feito: 'O PortalPool estava parado: o IIS recebia o pedido, mas não havia processo para rodar o sistema, e ele respondia 503. Iniciado o pool, o portal volta.',
    teste: 'http://portal.daten.com.br abre o Portal',
  },
];

@Component({
  selector: 'td-vz-rede-iis',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz ri" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="vz-chip" [class.ok]="fim()">{{ fim() ? 'Servidor em ordem' : 'Missão ' + (indice() + 1) + ' de ' + missoes.length }}</span>
      </div>
      <div class="vz-palco ri-palco">
        <div class="ri-missao" aria-live="polite">
          @if (atual(); as m) { <span class="ri-k">Missão {{ indice() + 1 }}</span><p>{{ m.pedido }}</p> }
          @else { <span class="ri-k ok">Pronto</span><p>Dois sites no mesmo servidor e na mesma porta, separados pelo nome, com https e o pool rodando.</p> }
        </div>

        <div class="ri-janela">
          <div class="ri-titulo-j" aria-hidden="true">Gerenciador do IIS · SRV-WEB01</div>
          <div class="ri-sec">
            <span class="ri-sec-t">Sites</span>
            <div class="ri-sites">
              @for (s of sites(); track s.nome) {
                <span class="ri-site" [attr.data-estado]="s.estado"><b>{{ s.nome }}</b> {{ s.estado }}</span>
              }
            </div>
          </div>
          <div class="ri-sec">
            <span class="ri-sec-t">Associações</span>
            <div class="ri-tab" role="table" aria-label="Associações dos sites">
              <div class="ri-lin ri-cab" role="row"><span>Site</span><span>Tipo</span><span>Porta</span><span>Nome do host</span><span>Certificado</span></div>
              @for (a of linhas(); track $index; let i = $index) {
                <div class="ri-lin" role="row" [class.editando]="editando() === i" [attr.data-linha]="i">
                  <span data-r="Site">{{ a.site }}</span><span data-r="Tipo">{{ a.tipo }}</span><span data-r="Porta">{{ a.porta }}</span>
                  <span data-r="Host" [class.vazio]="a.host === vazio">{{ a.host }}</span><span data-r="Certificado">{{ a.cert || '—' }}</span>
                </div>
              }
            </div>
            @if (missaoForm(); as m) {
              <div class="ri-form">
                <b class="ri-form-t">{{ m.linha === 'nova' ? 'Adicionar associação ao site Loja' : 'Editar associação da Loja' }}</b>
                @for (c of camposVisiveis(); track c.id) {
                  <span class="ri-rot">{{ c.rotulo }}</span>
                  <div class="ri-ops">
                    @for (o of c.opcoes; track o) {
                      <button type="button" class="ri-op" [attr.data-campo]="c.id" [attr.data-valor]="o" [class.on]="form()[c.id] === o" (click)="escolher(c.id, o)">{{ o }}</button>
                    }
                  </div>
                }
                <button type="button" class="btn btn-primary btn-sm ri-salvar" [disabled]="!formCompleto()" (click)="salvar()">Salvar</button>
              </div>
            }
          </div>
          <div class="ri-sec">
            <span class="ri-sec-t">Pools de aplicativos</span>
            <div class="ri-pools">
              <div class="ri-pool" [attr.data-estado]="poolPortal() ? 'Iniciado' : 'Parado'">
                <span><b>PortalPool</b> {{ poolPortal() ? 'Iniciado' : 'Parado' }}</span>
                @if (!poolPortal()) { <button type="button" class="btn btn-sm ri-iniciar" [attr.data-acao]="atual()?.tipo === 'pool' ? '' : null" (click)="iniciarPool()">Iniciar</button> }
              </div>
              <div class="ri-pool" data-estado="Iniciado"><span><b>LojaPool</b> Iniciado</span></div>
            </div>
          </div>
        </div>

        @if (teste(); as t) { <div class="ri-teste" aria-live="polite"><span aria-hidden="true">✓</span> {{ t }}</div> }
        @if (retorno(); as r) { <p class="vz-explica" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p> }
      </div>
    </figure>
  `,
  styles: `
    .ri-palco { display: flex; flex-direction: column; gap: 12px; }
    .ri-palco .vz-explica { margin: 0; }
    .ri-missao { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .ri-missao p { margin: 4px 0 0; font-size: var(--t-15, 15px); line-height: 1.5; color: var(--ink); }
    .ri-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
    .ri-k.ok { color: var(--ok-ink); }
    .ri-janela { border-radius: 12px; border: 1px solid var(--line-strong); background: var(--surface); overflow: hidden; }
    .ri-titulo-j { padding: 7px 12px; background: var(--surface-2, var(--bg)); border-bottom: 1px solid var(--line); font-size: 12px; color: var(--ink-3); }
    .ri-sec { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; border-top: 1px solid var(--line); }
    .ri-sec:first-of-type { border-top: 0; }
    .ri-sec-t { font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: var(--ink-3); }
    .ri-sites, .ri-pools { display: flex; flex-wrap: wrap; gap: 8px; }
    .ri-site, .ri-pool { display: inline-flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: 8px; border: 1px solid var(--line); font-size: var(--t-13); color: var(--ink-2); }
    .ri-site b, .ri-pool b { color: var(--ink); }
    .ri-site[data-estado="Parado"], .ri-pool[data-estado="Parado"] { background: var(--risk-soft); border-color: var(--risk); }
    .ri-site[data-estado="Iniciado"], .ri-pool[data-estado="Iniciado"] { background: var(--ok-soft); border-color: var(--ok); }
    .ri-tab { border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
    .ri-lin { display: grid; grid-template-columns: .8fr .6fr .5fr 1.6fr 1.4fr; gap: 8px; padding: 7px 10px; border-top: 1px solid var(--line); font: 12.5px/1.4 var(--f-mono); color: var(--ink); }
    .ri-lin span { overflow-wrap: anywhere; }
    .ri-lin .vazio { color: var(--ink-3); }
    .ri-cab { border-top: 0; background: var(--surface-2, var(--bg)); font: 700 11px/1.3 inherit; color: var(--ink-3); text-transform: uppercase; }
    .ri-lin.editando { background: var(--accent-soft); box-shadow: inset 3px 0 0 var(--accent); }
    .ri-form { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; border-radius: 10px; background: var(--accent-soft); border: 1px solid var(--accent); }
    .ri-form-t { font-size: var(--t-13); color: var(--ink); }
    .ri-rot { font-size: 11.5px; font-weight: 700; color: var(--ink-2); margin-top: 4px; }
    .ri-ops { display: flex; flex-wrap: wrap; gap: 6px; }
    .ri-op { border: 1.5px solid var(--line-strong); background: var(--surface); border-radius: 8px; padding: 6px 11px; font: 600 12.5px/1.2 var(--f-mono); color: var(--ink); cursor: pointer; overflow-wrap: anywhere; text-align: left; }
    .ri-op:hover { border-color: var(--accent); }
    .ri-op.on { background: var(--accent); border-color: var(--accent-ink); color: var(--on-accent); }
    .ri-salvar { align-self: flex-start; margin-top: 6px; }
    .ri-teste { padding: 8px 12px; border-radius: 10px; background: var(--ok-soft); border: 1px solid var(--ok); color: var(--ok-ink); font: 600 13px/1.4 var(--f-mono); overflow-wrap: anywhere; animation: vz-surge var(--dur-slow) var(--ease); }
    @media (max-width: 640px) {
      .ri-cab { display: none; }
      .ri-lin { grid-template-columns: auto 1fr; gap: 2px 10px; }
      .ri-lin span::before { content: attr(data-r) ': '; color: var(--ink-3); font-family: var(--f-sans, inherit); font-size: 11px; }
      .ri-lin span { grid-column: 1 / -1; }
    }
  `,
})
export default class RedeIis {
  readonly dados = input.required<DadosRedeIis>();
  protected readonly missoes = MISSOES;
  protected readonly vazio = VAZIO;

  protected readonly titulo = computed(() => (typeof this.dados()?.titulo === 'string' && this.dados().titulo) || 'Dois sites no mesmo servidor');
  protected readonly indice = signal(0);
  protected readonly atual = computed(() => MISSOES[this.indice()] ?? null);
  protected readonly fim = computed(() => this.indice() >= MISSOES.length);
  protected readonly missaoForm = computed(() => { const m = this.atual(); return m?.tipo === 'form' ? m : null; });
  protected readonly linhas = signal<readonly Assoc[]>(INICIAIS);
  protected readonly poolPortal = signal(false);
  protected readonly form = signal<Partial<Record<CampoId, string>>>({});
  protected readonly teste = signal<string | null>(null);
  protected readonly retorno = signal<{ ok: boolean; texto: string } | null>(null);

  protected readonly editando = computed(() => { const m = this.missaoForm(); return m && m.linha !== 'nova' ? m.linha : null; });
  protected readonly camposVisiveis = computed(() => (this.missaoForm()?.campos ?? []).filter((c) => c.id !== 'cert' || this.form()['tipo'] === 'https'));
  protected readonly formCompleto = computed(() => this.camposVisiveis().every((c) => !!this.form()[c.id]));
  protected readonly sites = computed(() => [
    { nome: 'Portal', estado: 'Iniciado' },
    { nome: 'Loja', estado: this.indice() >= 1 ? 'Iniciado' : 'Parado' },
  ]);

  readonly exercicioConcluido = computed<boolean | null>(() => this.fim());

  readonly passosGuia = computed<readonly PassoGuia[]>(() => [
    { alvo: '.ri-janela', texto: 'Este é o IIS, o servidor web do Windows, no servidor SRV-WEB01. Ele tem dois sites: o Portal e a Loja. Cada site recebe pedidos pelas associações: tipo, porta e nome.' },
    { alvo: '.ri-tab', texto: 'Veja o problema: os dois sites estão em http, na porta 80, sem nome do host. Para o IIS, as duas linhas são iguais. Por isso a Loja está parada.' },
    { alvo: '.ri-op[data-valor="loja.daten.com.br"]', clicar: true, texto: 'Mantenha a porta 80 e dê um nome à associação da Loja: toque em loja.daten.com.br. O IIS vai separar os sites pelo cabeçalho Host do pedido.' },
    { alvo: '.ri-op[data-campo="porta"][data-valor="80"]', clicar: true, texto: 'A porta continua a 80, a padrão do http. Toque nela e depois em Salvar.' },
    { alvo: '.ri-missao', texto: 'Depois, siga com as outras missões: o https da Loja e o 503 do Portal.' },
  ]);
  readonly chaveGuia = computed(() => 'rede-iis');

  constructor() {
    effect(() => {
      this.dados();
      untracked(() => {
        this.indice.set(0);
        this.linhas.set(INICIAIS);
        this.poolPortal.set(false);
        this.form.set({});
        this.teste.set(null);
        this.retorno.set(null);
      });
    });
  }

  protected escolher(id: CampoId, v: string): void {
    this.form.update((f) => ({ ...f, [id]: v }));
  }

  protected salvar(): void {
    const m = this.missaoForm();
    if (!m || !this.formCompleto()) return;
    const f = this.form();
    for (const c of this.camposVisiveis()) {
      const v = f[c.id]!;
      if (v !== c.certo) {
        this.retorno.set({ ok: false, texto: c.erros[v] ?? `${c.rotulo}: ${v} não serve aqui.` });
        return;
      }
    }
    if (m.campos.some((c) => c.id === 'cert') && f['tipo'] !== 'https') return;
    const nova: Assoc = m.linha === 'nova'
      ? { site: 'Loja', tipo: f['tipo']!, porta: f['porta']!, host: f['host']!, cert: f['cert'] ?? '' }
      : { ...this.linhas()[m.linha], porta: f['porta'] ?? this.linhas()[m.linha].porta, host: f['host'] ?? this.linhas()[m.linha].host };
    this.linhas.update((ls) => (m.linha === 'nova' ? [...ls, nova] : ls.map((l, i) => (i === m.linha ? nova : l))));
    this.concluir(m);
  }

  protected iniciarPool(): void {
    const m = this.atual();
    if (m?.tipo !== 'pool') {
      this.retorno.set({ ok: false, texto: 'O pool do Portal também está parado, mas ainda não chegou a hora dele. Resolva primeiro a missão de cima.' });
      return;
    }
    this.poolPortal.set(true);
    this.concluir(m);
  }

  private concluir(m: Missao): void {
    this.retorno.set({ ok: true, texto: m.feito });
    this.teste.set(m.teste);
    this.form.set({});
    this.indice.update((i) => i + 1);
  }
}
