import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import type { PassoGuia } from '../comum/guia';

/**
 * Cena "rede-dns": o painel da zona DNS da empresa (a lista de nomes do domínio daten.com.br e para onde cada um
 * aponta). A pessoa cumpre três missões, criando e corrigindo registros: o A da loja nova, o CNAME do www e o MX dos
 * e-mails. Depois de cada uma, aparece o que quem perguntar por aquele nome passa a receber.
 *
 * ```yaml
 * visual:
 *   componente: rede-dns
 * ```
 *
 * Exercício (trava o Continuar): as três missões.
 */
export interface DadosRedeDns {
  readonly componente?: string;
  readonly titulo?: string;
}

type Tipo = 'A' | 'CNAME' | 'MX';
interface Registro { readonly nome: string; readonly tipo: Tipo; readonly valor: string }
interface Missao {
  readonly linha: number;
  readonly pedido: string;
  readonly tipo: Tipo;
  readonly valor: string;
  readonly valores: readonly string[];
  readonly dicaValor: string;
  readonly consulta: readonly string[];
  readonly porque: string;
}

const BASE: readonly (Registro | null)[] = [
  { nome: 'portal.daten.com.br', tipo: 'A', valor: '200.150.10.20' },
  { nome: 'mail.daten.com.br', tipo: 'A', valor: '200.150.10.25' },
  { nome: 'www.daten.com.br', tipo: 'A', valor: '200.150.10.99' },
  { nome: 'daten.com.br', tipo: 'MX', valor: 'mail-antigo.daten.com.br' },
  null,
];
const NOME_NOVO = 'loja.daten.com.br';

const MISSOES: readonly Missao[] = [
  {
    linha: 4,
    pedido: 'A loja virtual nova está no servidor 200.150.10.30, mas quem digita loja.daten.com.br não chega a lugar nenhum: esse nome ainda não existe na zona. Crie o registro.',
    tipo: 'A', valor: '200.150.10.30', valores: ['200.150.10.30', 'portal.daten.com.br', 'mail.daten.com.br'],
    dicaValor: 'A loja está no servidor 200.150.10.30: é esse endereço que o nome precisa entregar.',
    consulta: ['loja.daten.com.br', '200.150.10.30'],
    porque: 'Um registro A liga o nome direto a um endereço IP. Agora o navegador pergunta pela loja e recebe 200.150.10.30.',
  },
  {
    linha: 2,
    pedido: 'O www.daten.com.br ainda aponta para o servidor velho, 200.150.10.99, que foi desligado. Ele deve mostrar o mesmo site do portal. Corrija sem repetir o endereço do portal.',
    tipo: 'CNAME', valor: 'portal.daten.com.br', valores: ['portal.daten.com.br', '200.150.10.20', 'mail.daten.com.br'],
    dicaValor: 'Para não repetir o endereço, o www aponta para o nome do portal. Se o portal mudar de servidor, o www acompanha sozinho.',
    consulta: ['www.daten.com.br', 'apelido de portal.daten.com.br', '200.150.10.20'],
    porque: 'Um CNAME diz que um nome é apelido de outro. Quem pergunta pelo www recebe "é o portal", pergunta pelo portal e chega ao 200.150.10.20. Se o portal mudar, só o registro dele muda.',
  },
  {
    linha: 3,
    pedido: 'Os e-mails para @daten.com.br estão voltando: eles vão para mail-antigo, um servidor que não existe mais. O servidor de e-mail atual é o mail.daten.com.br. Corrija.',
    tipo: 'MX', valor: 'mail.daten.com.br', valores: ['mail.daten.com.br', 'portal.daten.com.br', '200.150.10.25'],
    dicaValor: 'O registro de e-mail aponta para o nome do servidor de e-mail, mail.daten.com.br, e não para um número.',
    consulta: ['e-mail para ana@daten.com.br', 'vai para mail.daten.com.br', '200.150.10.25'],
    porque: 'O MX diz qual servidor recebe os e-mails do domínio. Quem manda um e-mail para alguém @daten.com.br pergunta o MX, recebe mail.daten.com.br e entrega lá.',
  },
];

const PARA_QUE: Record<Tipo, string> = {
  A: 'o tipo A liga um nome a um endereço IP',
  CNAME: 'o tipo CNAME diz que um nome é apelido de outro nome',
  MX: 'o tipo MX diz qual servidor recebe os e-mails do domínio',
};

@Component({
  selector: 'td-vz-rede-dns',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz rd" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="vz-chip" [class.ok]="fim()">{{ fim() ? 'Zona corrigida' : 'Missão ' + (indice() + 1) + ' de ' + missoes.length }}</span>
      </div>
      <div class="vz-palco rd-palco">
        <div class="rd-missao" aria-live="polite">
          @if (atual(); as m) {
            <span class="rd-k">Missão {{ indice() + 1 }}</span>
            <p>{{ m.pedido }}</p>
          } @else {
            <span class="rd-k ok">Pronto</span>
            <p>A loja abre, o www mostra o portal e os e-mails chegam. Tudo isso só com a lista de nomes da zona.</p>
          }
        </div>

        <div class="rd-zona" role="table" aria-label="Registros da zona daten.com.br">
          <div class="rd-zona-cab" role="row"><span role="columnheader">Nome</span><span role="columnheader">Tipo</span><span role="columnheader">Aponta para</span></div>
          @for (r of linhas(); track $index; let i = $index) {
            <div class="rd-reg" role="row" [class.editando]="atual()?.linha === i" [class.feito]="feitas().has(i)" [attr.data-linha]="i">
              @if (atual()?.linha === i) {
                <span class="rd-nome" role="cell">{{ r?.nome ?? nomeNovo }}</span>
                <div class="rd-edita" role="cell">
                  <span class="rd-rot">Tipo</span>
                  <div class="rd-ops">
                    @for (t of tipos; track t) {
                      <button type="button" class="rd-op" [attr.data-tipo]="t" [class.on]="tipo() === t" (click)="tipo.set(t)">{{ t }}</button>
                    }
                  </div>
                  <span class="rd-rot">Aponta para</span>
                  <div class="rd-ops">
                    @for (v of atual()!.valores; track v) {
                      <button type="button" class="rd-op rd-op-v" [attr.data-valor]="v" [class.on]="valor() === v" (click)="valor.set(v)">{{ v }}</button>
                    }
                  </div>
                  <button type="button" class="btn btn-primary btn-sm rd-salvar" [disabled]="!tipo() || !valor()" (click)="salvar()">Salvar registro</button>
                </div>
              } @else if (r) {
                <span class="rd-nome" role="cell">{{ r.nome }}</span>
                <span class="rd-tipo" role="cell">{{ r.tipo }}</span>
                <span class="rd-valor" role="cell">{{ r.valor }}</span>
              }
            </div>
          }
        </div>

        @if (consulta(); as c) {
          <div class="rd-consulta" aria-live="polite">
            <span class="rd-k ok">Quem perguntar agora recebe</span>
            <div class="rd-cad">
              @for (p of c; track $index; let ult = $last) {
                <span class="rd-elo" [class.fim]="ult">{{ p }}</span>
                @if (!ult) { <span class="rd-seta" aria-hidden="true">→</span> }
              }
            </div>
          </div>
        }
        @if (retorno(); as r) { <p class="vz-explica" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p> }
      </div>
    </figure>
  `,
  styles: `
    .rd-palco { display: flex; flex-direction: column; gap: 12px; }
    .rd-palco .vz-explica { margin: 0; }
    .rd-missao, .rd-consulta { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .rd-missao p { margin: 4px 0 0; font-size: var(--t-15, 15px); line-height: 1.5; color: var(--ink); }
    .rd-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
    .rd-k.ok { color: var(--ok-ink); }
    .rd-zona { border: 1px solid var(--line); border-radius: 12px; overflow: hidden; background: var(--surface); }
    .rd-zona-cab, .rd-reg { display: grid; grid-template-columns: minmax(150px, 1.3fr) 70px 1.5fr; gap: 10px; padding: 9px 14px; align-items: center; }
    .rd-zona-cab { background: var(--surface-2, var(--bg)); font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: var(--ink-3); }
    .rd-reg { border-top: 1px solid var(--line); font: 13px/1.4 var(--f-mono); color: var(--ink); transition: background var(--dur); }
    .rd-reg:empty { display: none; }
    .rd-reg.feito { background: var(--ok-soft); }
    .rd-reg.editando { grid-template-columns: 1fr; background: var(--accent-soft); box-shadow: inset 3px 0 0 var(--accent); }
    .rd-tipo { font-weight: 700; color: var(--accent-ink); }
    .rd-nome, .rd-valor { overflow-wrap: anywhere; }
    .rd-edita { display: flex; flex-direction: column; gap: 6px; font-family: var(--f-sans, inherit); }
    .rd-rot { font-size: 11.5px; font-weight: 700; color: var(--ink-2); margin-top: 4px; }
    .rd-ops { display: flex; flex-wrap: wrap; gap: 6px; }
    .rd-op { border: 1.5px solid var(--line-strong); background: var(--surface); border-radius: 8px; padding: 7px 12px; font: 600 13px/1.2 var(--f-mono); color: var(--ink); cursor: pointer; overflow-wrap: anywhere; text-align: left; }
    .rd-op:hover { border-color: var(--accent); }
    .rd-op.on { background: var(--accent); border-color: var(--accent-ink); color: var(--on-accent); }
    .rd-salvar { align-self: flex-start; margin-top: 6px; }
    .rd-cad { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; margin-top: 6px; }
    .rd-elo { padding: 5px 10px; border-radius: 8px; background: var(--bg); border: 1px solid var(--line); font: 13px/1.3 var(--f-mono); color: var(--ink); animation: vz-surge var(--dur-slow) var(--ease); }
    .rd-elo.fim { background: var(--ok-soft); border-color: var(--ok); font-weight: 700; }
    .rd-seta { color: var(--ink-3); }
    @media (max-width: 640px) {
      .rd-zona-cab { display: none; }
      .rd-reg { grid-template-columns: auto 1fr; gap: 2px 10px; padding: 10px 12px; }
      .rd-reg .rd-nome { grid-column: 1 / -1; font-weight: 700; }
    }
  `,
})
export default class RedeDns {
  readonly dados = input.required<DadosRedeDns>();
  protected readonly missoes = MISSOES;
  protected readonly tipos: readonly Tipo[] = ['A', 'CNAME', 'MX'];
  protected readonly nomeNovo = NOME_NOVO;

  protected readonly titulo = computed(() => (typeof this.dados()?.titulo === 'string' && this.dados().titulo) || 'Zona DNS de daten.com.br');
  protected readonly indice = signal(0);
  protected readonly atual = computed(() => MISSOES[this.indice()] ?? null);
  protected readonly fim = computed(() => this.indice() >= MISSOES.length);
  protected readonly tipo = signal<Tipo | null>(null);
  protected readonly valor = signal<string | null>(null);
  protected readonly retorno = signal<{ ok: boolean; texto: string } | null>(null);
  protected readonly consulta = signal<readonly string[] | null>(null);

  protected readonly feitas = computed(() => new Set(MISSOES.slice(0, this.indice()).map((m) => m.linha)));
  protected readonly linhas = computed<readonly (Registro | null)[]>(() => {
    const feitas = MISSOES.slice(0, this.indice());
    return BASE.map((r, i) => {
      const m = feitas.find((x) => x.linha === i);
      return m ? { nome: r?.nome ?? NOME_NOVO, tipo: m.tipo, valor: m.valor } : r;
    });
  });

  readonly exercicioConcluido = computed<boolean | null>(() => this.fim());

  readonly passosGuia = computed<readonly PassoGuia[]>(() => [
    { alvo: '.rd-zona', texto: 'Esta é a zona do domínio daten.com.br: a lista de nomes e para onde cada um aponta. Quando alguém digita um desses nomes, a resposta sai desta lista.' },
    { alvo: '.rd-missao', texto: `Primeira missão: a loja nova está no 200.150.10.30, mas o nome ${NOME_NOVO} ainda não existe. Ninguém encontra o site.` },
    { alvo: '.rd-op[data-tipo="A"]', clicar: true, texto: 'Para ligar um nome a um endereço IP, o tipo é A. Toque em A.' },
    { alvo: '.rd-op[data-valor="200.150.10.30"]', clicar: true, texto: 'E o nome deve entregar o endereço do servidor da loja. Toque em 200.150.10.30.' },
    { alvo: '.rd-salvar', clicar: true, texto: 'Salve. Embaixo aparece o que quem perguntar pela loja passa a receber.' },
    { alvo: '.rd-missao', texto: 'Nas próximas missões, leia o pedido e pense: liga a um número (A), é apelido de outro nome (CNAME) ou recebe e-mail (MX)?' },
  ]);
  readonly chaveGuia = computed(() => 'rede-dns');

  constructor() {
    effect(() => {
      this.dados();
      untracked(() => {
        this.indice.set(0);
        this.tipo.set(null);
        this.valor.set(null);
        this.retorno.set(null);
        this.consulta.set(null);
      });
    });
  }

  protected salvar(): void {
    const m = this.atual();
    const t = this.tipo();
    const v = this.valor();
    if (!m || !t || !v) return;
    if (t !== m.tipo) {
      this.retorno.set({ ok: false, texto: `Esse tipo não serve: ${PARA_QUE[t]}. Aqui, ${PARA_QUE[m.tipo]}.` });
      return;
    }
    if (v !== m.valor) {
      this.retorno.set({ ok: false, texto: `O tipo ${t} está certo, mas o destino não. ${m.dicaValor}` });
      return;
    }
    this.retorno.set({ ok: true, texto: m.porque });
    this.consulta.set(m.consulta);
    this.tipo.set(null);
    this.valor.set(null);
    this.indice.update((i) => i + 1);
  }
}
