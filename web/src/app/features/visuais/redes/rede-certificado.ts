import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import type { PassoGuia } from '../comum/guia';

/**
 * Cena "rede-certificado": o certificado de um site, como o navegador mostra ao tocar no cadeado.
 *
 * ```yaml
 * visual:
 *   componente: rede-certificado
 *   modo: inspecionar   # inspecionar (padrão): toque em cada campo do certificado de portal.daten.com.br
 *                       # diagnosticar: seis sites; a pessoa diz se o certificado é confiável ou qual o problema (exercício)
 * ```
 *
 * Exercício (trava o Continuar): diagnosticar.
 */
export interface DadosRedeCertificado {
  readonly componente?: string;
  readonly titulo?: string;
  readonly modo?: 'inspecionar' | 'diagnosticar';
}

type Veredito = 'ok' | 'vencido' | 'nome' | 'emissor';
interface Cert { readonly url: string; readonly para: readonly string[]; readonly por: string; readonly cadeia: readonly string[]; readonly de: string; readonly ate: string }
interface Caso extends Cert { readonly v: Veredito; readonly porque: string; readonly erro?: string }

const HOJE = '08/12/2026';
const CERT_PORTAL: Cert = {
  url: 'portal.daten.com.br', para: ['portal.daten.com.br'], por: 'R11 (Let’s Encrypt)',
  cadeia: ['ISRG Root X1', 'R11', 'portal.daten.com.br'], de: '01/10/2026', ate: '30/12/2026',
};
const CAMPOS: readonly { id: string; nome: string; explica: string }[] = [
  { id: 'para', nome: 'Vale para', explica: 'Os nomes de site que este certificado pode usar. O navegador confere se o nome na barra está nesta lista.' },
  { id: 'por', nome: 'Emitido por', explica: 'A autoridade certificadora: a empresa que conferiu que quem pediu o certificado controla mesmo o domínio, e assinou.' },
  { id: 'validade', nome: 'Validade', explica: 'De quando até quando o certificado vale. Fora desse período, o navegador recusa.' },
  { id: 'cadeia', nome: 'Cadeia de confiança', explica: 'Quem assinou quem. A raiz já vem instalada no Windows e no navegador; ela assinou a intermediária R11, que assinou o certificado do portal. Se a corrente chega a uma raiz conhecida, o navegador confia.' },
  { id: 'cadeado', nome: 'Cadeado', explica: 'Só aparece quando tudo confere: nome, validade e cadeia. Quer dizer que a conversa é criptografada e que o servidor é mesmo o do portal. Não quer dizer que o site é honesto.' },
];

const CASOS: readonly Caso[] = [
  { ...CERT_PORTAL, v: 'ok', porque: 'O nome confere, está dentro da validade e a cadeia chega a uma raiz conhecida.' },
  { url: 'loja.daten.com.br', para: ['loja.daten.com.br'], por: 'R11 (Let’s Encrypt)', cadeia: ['ISRG Root X1', 'R11', 'loja.daten.com.br'], de: '12/08/2026', ate: '10/11/2026',
    v: 'vencido', erro: 'NET::ERR_CERT_DATE_INVALID', porque: 'Venceu em 10/11/2026, e hoje é 08/12/2026. Alguém esqueceu de renovar.' },
  { url: 'erp.daten.com.br', para: ['portal.daten.com.br'], por: 'R11 (Let’s Encrypt)', cadeia: ['ISRG Root X1', 'R11', 'portal.daten.com.br'], de: '01/10/2026', ate: '30/12/2026',
    v: 'nome', erro: 'NET::ERR_CERT_COMMON_NAME_INVALID', porque: 'O certificado é bom, mas é do portal. O servidor do ERP está usando o certificado de outro site.' },
  { url: 'impressora-compras', para: ['impressora-compras'], por: 'impressora-compras', cadeia: ['impressora-compras'], de: '05/03/2024', ate: '05/03/2034',
    v: 'emissor', erro: 'NET::ERR_CERT_AUTHORITY_INVALID', porque: 'Emitido por ela mesma: é autoassinado. Nenhuma autoridade conferiu, e a cadeia não chega a uma raiz conhecida.' },
  { url: 'loja.daten.com.br', para: ['*.daten.com.br'], por: 'R11 (Let’s Encrypt)', cadeia: ['ISRG Root X1', 'R11', '*.daten.com.br'], de: '01/10/2026', ate: '30/12/2026',
    v: 'ok', porque: 'O *.daten.com.br é um certificado curinga: vale para qualquer nome com um nível antes de daten.com.br, como loja, portal ou erp.' },
  { url: 'daten.com.br', para: ['*.daten.com.br'], por: 'R11 (Let’s Encrypt)', cadeia: ['ISRG Root X1', 'R11', '*.daten.com.br'], de: '01/10/2026', ate: '30/12/2026',
    v: 'nome', erro: 'NET::ERR_CERT_COMMON_NAME_INVALID', porque: 'O curinga precisa de alguma coisa no lugar do *. Ele não vale para daten.com.br sozinho: esse nome precisa estar na lista também.' },
];

const OPCOES: readonly { v: Veredito; rotulo: string }[] = [
  { v: 'ok', rotulo: 'Confiável' }, { v: 'vencido', rotulo: 'Vencido' }, { v: 'nome', rotulo: 'Nome não confere' }, { v: 'emissor', rotulo: 'Emissor não confiável' },
];

@Component({
  selector: 'td-vz-rede-certificado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz rc" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        @if (modo() === 'diagnosticar') {
          <span class="vz-chip" [class.ok]="fim()">{{ fim() ? 'Todos diagnosticados' : 'Site ' + (indice() + 1) + ' de ' + casos.length }}</span>
        } @else {
          <span class="vz-chip" [class.ok]="vistos().size === campos.length">{{ vistos().size }} de {{ campos.length }} campos vistos</span>
        }
      </div>
      <div class="vz-palco rc-palco">
        @if (cert(); as c) {
          <div class="rc-barra">
            <button type="button" class="rc-cadeado" data-campo="cadeado" [class.sel]="sel() === 'cadeado'" [attr.data-estado]="estadoBarra()" (click)="tocar('cadeado')" [attr.aria-label]="'Cadeado: ' + estadoBarra()">
              @switch (estadoBarra()) {
                @case ('seguro') { <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor"/><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg> }
                @case ('inseguro') { <span class="rc-ns">Não seguro</span> }
                @default { <span class="rc-ns duvida">?</span> }
              }
            </button>
            <span class="rc-url"><span class="rc-https">https://</span>{{ c.url }}</span>
          </div>
          @if (erroNavegador(); as e) { <div class="rc-aviso" aria-live="polite"><b>Sua conexão não é particular</b><span class="tnum">{{ e }}</span></div> }

          <div class="rc-cert">
            <div class="rc-cert-cab"><b>Certificado</b><span class="rc-hoje">hoje: <span class="tnum">{{ hoje }}</span></span></div>
            <button type="button" class="rc-campo" data-campo="para" [class.sel]="sel() === 'para'" (click)="tocar('para')">
              <span class="rc-rot">Vale para</span><span class="rc-val">@for (n of c.para; track n) {<code>{{ n }}</code>}</span>
            </button>
            <button type="button" class="rc-campo" data-campo="por" [class.sel]="sel() === 'por'" (click)="tocar('por')">
              <span class="rc-rot">Emitido por</span><span class="rc-val">{{ c.por }}</span>
            </button>
            <button type="button" class="rc-campo" data-campo="validade" [class.sel]="sel() === 'validade'" (click)="tocar('validade')">
              <span class="rc-rot">Validade</span><span class="rc-val tnum">de {{ c.de }} até {{ c.ate }}</span>
            </button>
            <button type="button" class="rc-campo" data-campo="cadeia" [class.sel]="sel() === 'cadeia'" (click)="tocar('cadeia')">
              <span class="rc-rot">Cadeia de confiança</span>
              <span class="rc-cadeia">
                @for (elo of c.cadeia; track $index; let i = $index; let ult = $last) {
                  <span class="rc-elo" [class.raiz]="i === 0 && c.cadeia.length > 1" [class.so]="c.cadeia.length === 1">{{ elo }}</span>
                  @if (!ult) { <span class="rc-seta" aria-hidden="true">↓</span> }
                }
              </span>
            </button>
          </div>
        }

        @if (modo() === 'inspecionar') {
          @if (campoSel(); as f) { <div class="rc-info" aria-live="polite"><b>{{ f.nome }}</b><p>{{ f.explica }}</p></div> }
          @else { <p class="rc-dica">Toque no cadeado e em cada campo do certificado.</p> }
        } @else if (respondido() && !fim()) {
          <button type="button" class="btn btn-primary btn-sm rc-prox" (click)="proximo()">Próximo site</button>
        } @else if (!fim()) {
          <div class="rc-ops">
            @for (o of opcoes; track o.v) {
              <button type="button" class="rc-op" [attr.data-veredito]="o.v" [class.errado]="erro() === o.v" (click)="decidir(o.v)">{{ o.rotulo }}</button>
            }
          </div>
        } @else {
          <p class="rc-dica">Pronto. O navegador faz essas três conferências em todo site: nome, validade e cadeia.</p>
        }
        @if (retorno(); as r) { <p class="vz-explica" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p> }
      </div>
    </figure>
  `,
  styles: `
    .rc-palco { display: flex; flex-direction: column; gap: 12px; }
    .rc-palco .vz-explica { margin: 0; }
    .rc-barra { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 999px; background: var(--surface); border: 1px solid var(--line-strong); }
    .rc-cadeado { flex: none; display: inline-flex; align-items: center; justify-content: center; min-width: 28px; height: 28px; padding: 0 6px; border-radius: 999px; border: 0; background: var(--bg); color: var(--ink-2); cursor: pointer; }
    .rc-cadeado[data-estado="seguro"] { color: var(--ok-ink); background: var(--ok-soft); }
    .rc-cadeado[data-estado="inseguro"] { color: var(--risk-ink); background: var(--risk-soft); }
    .rc-cadeado.sel { box-shadow: 0 0 0 2px var(--accent); }
    .rc-ns { font-size: 12px; font-weight: 700; white-space: nowrap; }
    .rc-ns.duvida { font: 700 14px/1 var(--f-mono); }
    .rc-url { font: 14px/1.3 var(--f-mono); color: var(--ink); overflow-wrap: anywhere; }
    .rc-https { color: var(--ink-3); }
    .rc-aviso { display: flex; flex-direction: column; gap: 2px; padding: 10px 14px; border-radius: 10px; background: var(--risk-soft); border: 1px solid var(--risk); color: var(--risk-ink); font-size: var(--t-13); animation: vz-surge var(--dur-slow) var(--ease); }
    .rc-aviso span { font: 12px/1.3 var(--f-mono); overflow-wrap: anywhere; }
    .rc-cert { display: flex; flex-direction: column; border-radius: 12px; border: 1px solid var(--line); background: var(--surface); overflow: hidden; }
    .rc-cert-cab { display: flex; justify-content: space-between; gap: 8px; padding: 9px 14px; background: var(--surface-2, var(--bg)); border-bottom: 1px solid var(--line); font-size: var(--t-13); }
    .rc-hoje { color: var(--ink-3); }
    .rc-campo { display: grid; grid-template-columns: 150px 1fr; gap: 10px; align-items: start; padding: 10px 14px; border: 0; border-top: 1px solid var(--line); background: transparent; font: inherit; text-align: left; cursor: pointer; }
    .rc-campo:first-of-type { border-top: 0; }
    .rc-campo:hover, .rc-campo.sel { background: var(--accent-soft); }
    .rc-rot { font-size: 12px; font-weight: 700; color: var(--ink-2); padding-top: 2px; }
    .rc-val { display: flex; flex-wrap: wrap; gap: 6px; font-size: var(--t-14, 14px); color: var(--ink); overflow-wrap: anywhere; }
    .rc-val code { font: 13px/1.4 var(--f-mono); background: var(--bg); border: 1px solid var(--line); border-radius: 6px; padding: 1px 6px; }
    .rc-cadeia { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; }
    .rc-elo { font: 12.5px/1.3 var(--f-mono); padding: 3px 8px; border-radius: 6px; background: var(--bg); border: 1px solid var(--line); color: var(--ink); }
    .rc-elo.raiz { background: var(--ok-soft); border-color: var(--ok); }
    .rc-elo.so { background: var(--warn-soft, var(--risk-soft)); border-color: var(--warn); }
    .rc-seta { color: var(--ink-3); font-size: 12px; padding-left: 10px; }
    .rc-info { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .rc-info b { font-size: var(--t-15, 15px); color: var(--accent-ink); }
    .rc-info p { margin: 4px 0 0; font-size: var(--t-15, 15px); line-height: 1.5; color: var(--ink); }
    .rc-prox { align-self: flex-start; }
    .rc-dica { margin: 0; font-size: var(--t-13); color: var(--ink-3); }
    .rc-ops { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
    .rc-op { padding: 10px 8px; border-radius: 10px; border: 1.5px solid var(--line-strong); background: var(--surface); font: 600 var(--t-13)/1.3 inherit; color: var(--ink); cursor: pointer; }
    .rc-op:hover { border-color: var(--accent); }
    .rc-op.errado { border-color: var(--risk); animation: rc-nao .4s; }
    @keyframes rc-nao { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
    @media (max-width: 640px) {
      .rc-campo { grid-template-columns: 1fr; gap: 4px; }
      .rc-ops { grid-template-columns: 1fr 1fr; }
    }
  `,
})
export default class RedeCertificado {
  readonly dados = input.required<DadosRedeCertificado>();
  protected readonly casos = CASOS;
  protected readonly campos = CAMPOS;
  protected readonly opcoes = OPCOES;
  protected readonly hoje = HOJE;

  protected readonly modo = computed<'inspecionar' | 'diagnosticar'>(() => (this.dados()?.modo === 'diagnosticar' ? 'diagnosticar' : 'inspecionar'));
  protected readonly titulo = computed(() => (typeof this.dados()?.titulo === 'string' && this.dados().titulo)
    || (this.modo() === 'diagnosticar' ? 'Este certificado é confiável?' : 'O certificado do portal'));

  protected readonly sel = signal<string | null>(null);
  protected readonly vistos = signal<ReadonlySet<string>>(new Set());
  protected readonly indice = signal(0);
  protected readonly respondido = signal<Caso | null>(null);
  protected readonly erro = signal<Veredito | null>(null);
  protected readonly retorno = signal<{ ok: boolean; texto: string } | null>(null);

  protected readonly fim = computed(() => this.indice() >= CASOS.length);
  /** No diagnóstico, depois de acertar, o certificado respondido continua na tela até a pessoa ler; o próximo vem no fim do retorno. */
  protected readonly cert = computed<Cert | null>(() => (this.modo() === 'inspecionar' ? CERT_PORTAL : this.respondido() ?? CASOS[this.indice()] ?? CASOS[CASOS.length - 1]));
  protected readonly campoSel = computed(() => CAMPOS.find((c) => c.id === this.sel()) ?? null);
  protected readonly estadoBarra = computed<'seguro' | 'inseguro' | 'duvida'>(() => {
    if (this.modo() === 'inspecionar') return 'seguro';
    const r = this.respondido();
    if (!r) return 'duvida';
    return r.v === 'ok' ? 'seguro' : 'inseguro';
  });
  protected readonly erroNavegador = computed(() => this.respondido()?.erro ?? null);

  readonly exercicioConcluido = computed<boolean | null>(() => (this.modo() === 'diagnosticar' ? this.fim() : null));

  readonly passosGuia = computed<readonly PassoGuia[]>(() => this.modo() === 'diagnosticar'
    ? [
      { alvo: '.rc-barra', texto: 'Na barra, o site que a pessoa abriu. O cadeado está com "?": quem decide agora é você, como o navegador faria.' },
      { alvo: '.rc-cert', texto: 'Confira três coisas: o nome da barra está em "Vale para"? Hoje está dentro da validade? A cadeia chega a uma raiz conhecida, em verde?' },
      { alvo: '.rc-op[data-veredito="ok"]', clicar: true, texto: 'Primeiro site: portal.daten.com.br. O nome confere, vale até 30/12/2026 e a cadeia começa na raiz ISRG Root X1. Toque em Confiável.' },
      { alvo: '.rc-ops', texto: 'O navegador mostra o cadeado. Toque em Próximo site e siga sozinho: quando há problema, escolha qual.' },
    ]
    : [
      { alvo: '.rc-cadeado', clicar: true, texto: 'A Ana abriu o portal e viu o cadeado. Toque nele: é por aqui que se vê o certificado do site.' },
      { alvo: '.rc-campo[data-campo="para"]', clicar: true, texto: 'O certificado é a identidade do site. Toque em "Vale para" e veja para quais nomes ele serve.' },
      { alvo: '.rc-cert', texto: 'Toque nos outros campos: quem emitiu, a validade e a cadeia de confiança.' },
    ]);
  readonly chaveGuia = computed(() => 'rede-certificado:' + this.modo());

  constructor() {
    effect(() => {
      this.dados();
      untracked(() => {
        this.sel.set(null);
        this.vistos.set(new Set());
        this.indice.set(0);
        this.respondido.set(null);
        this.erro.set(null);
        this.retorno.set(null);
      });
    });
  }

  protected tocar(id: string): void {
    if (this.modo() !== 'inspecionar') return;
    this.sel.set(id);
    this.vistos.update((v) => new Set([...v, id]));
  }

  protected proximo(): void {
    this.respondido.set(null);
    this.retorno.set(null);
  }

  protected decidir(v: Veredito): void {
    const c = CASOS[this.indice()];
    if (!c) return;
    if (v === c.v) {
      this.erro.set(null);
      this.respondido.set(c);
      this.indice.update((i) => i + 1);
      this.retorno.set({ ok: true, texto: `${OPCOES.find((o) => o.v === v)!.rotulo}: ${c.porque}` });
    } else {
      this.erro.set(v);
      this.retorno.set({ ok: false, texto: v === 'ok' ? 'Ainda não: alguma das três conferências falha. Olhe o nome, a data de hoje e a cadeia.' : `Não é esse o problema. Confira de novo: ${dicaDe(c.v)}` });
    }
  }
}

function dicaDe(v: Veredito): string {
  switch (v) {
    case 'ok': return 'aqui as três conferências passam.';
    case 'vencido': return 'compare a validade com a data de hoje.';
    case 'nome': return 'compare o nome na barra com a lista "Vale para".';
    default: return 'veja quem emitiu e se a cadeia chega a uma raiz conhecida.';
  }
}
