import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import type { PassoGuia } from '../comum/guia';
import { conferirGrupos, conferirSubredes, GRUPOS, type IdRecurso, type SubRede } from './operacao-logica';

/**
 * Cena "rede-nuvem": a rede da loja virtual na nuvem (10.20.0.0/16), com um balanceador, os servidores do site e o banco.
 *
 * ```yaml
 * visual:
 *   componente: rede-nuvem
 *   modo: subredes   # subredes (padrão): tocar em cada recurso para pôr na sub-rede pública ou privada e Conferir
 *                    # grupos: escolher quem pode chegar a cada recurso (o grupo de segurança) e Conferir
 * ```
 *
 * Exercício (trava o Continuar).
 */
export interface DadosRedeNuvem {
  readonly componente?: string;
  readonly titulo?: string;
  readonly modo?: 'subredes' | 'grupos';
}
type Modo = 'subredes' | 'grupos';

const RECURSOS: readonly { id: IdRecurso; nome: string; o: string; papel: string }[] = [
  { id: 'balanceador', nome: 'Balanceador', o: 'o balanceador', papel: 'recebe os clientes e reparte entre os servidores' },
  { id: 'site', nome: 'Servidores do site', o: 'os servidores do site', papel: 'montam as páginas da loja' },
  { id: 'banco', nome: 'Banco de dados', o: 'o banco', papel: 'guarda pedidos e clientes' },
];

const ERRO_SUBREDE: Record<IdRecurso, Record<SubRede, string>> = {
  balanceador: { privada: 'O balanceador na privada não recebe nada da internet: os clientes não abrem a loja.', publica: '' },
  site: { publica: 'Os servidores do site na pública ficam alcançáveis direto da internet, sem passar pelo balanceador.', privada: '' },
  banco: { publica: 'O banco na pública fica alcançável da internet: qualquer um poderia tentar senhas nele.', privada: '' },
};

@Component({
  selector: 'td-vz-rede-nuvem',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz nv" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="vz-chip" [class.ok]="pronto()">{{ pronto() ? 'Rede segura' : (modo() === 'grupos' ? 'Defina os grupos' : 'Separe os recursos') }}</span>
      </div>
      <div class="vz-palco nv-palco">
        <div class="nv-net" aria-hidden="true">Internet</div>
        <div class="nv-vpc">
          <span class="nv-vpc-n">Rede da loja na nuvem <small class="tnum">10.20.0.0/16</small></span>
          @if (modo() === 'subredes') {
            <div class="nv-subs">
              @for (s of subs; track s.id) {
                <div class="nv-sub" [attr.data-sub]="s.id">
                  <span class="nv-sub-n">{{ s.nome }} <small class="tnum">{{ s.faixa }}</small></span>
                  <small class="nv-sub-rota">{{ s.rota }}</small>
                  <div class="nv-recs">
                    @for (r of recursosEm(s.id); track r.id) {
                      <button type="button" class="nv-rec" [attr.data-rec]="r.id" [attr.data-res]="resRec(r.id)" [disabled]="pronto()" (click)="trocar(r.id)">
                        <b>{{ r.nome }}</b><small>{{ r.papel }}</small><span class="nv-mover" aria-hidden="true">{{ s.id === 'publica' ? '→ privada' : '← pública' }}</span>
                      </button>
                    }
                    @if (!recursosEm(s.id).length) { <span class="nv-vazio">vazia</span> }
                  </div>
                </div>
              }
            </div>
          } @else {
            <div class="nv-grupos">
              @for (r of recursos; track r.id) {
                <div class="nv-grupo" [attr.data-rec]="r.id" [attr.data-res]="resRec(r.id)">
                  <span class="nv-grupo-n"><b>{{ r.nome }}</b><small>{{ r.papel }}</small></span>
                  <span class="nv-grupo-q">Quem pode chegar:</span>
                  <div class="nv-opcoes" role="radiogroup" [attr.aria-label]="'Quem pode chegar: ' + r.nome">
                    @for (o of grupos[r.id]; track o.id) {
                      <button type="button" class="nv-op" role="radio" [attr.data-op]="o.id" [attr.aria-checked]="escolhaGrupo()[r.id] === o.id"
                              [class.on]="escolhaGrupo()[r.id] === o.id" [disabled]="pronto()" (click)="escolher(r.id, o.id)">{{ o.texto }}</button>
                    }
                  </div>
                </div>
              }
            </div>
          }
        </div>
        @if (!pronto()) {
          <button type="button" class="btn btn-primary btn-sm nv-conferir" [disabled]="modo() === 'grupos' && !todosEscolhidos()" (click)="conferir()">Conferir</button>
        }
        @if (retorno(); as r) {
          <div class="vz-explica vz-surge" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">
            @for (l of r.linhas; track $index) { <p>{{ l }}</p> }
          </div>
        }
      </div>
    </figure>
  `,
  styles: `
    .nv-palco { display: flex; flex-direction: column; gap: 10px; }
    .nv-palco .vz-explica { margin: 0; }
    .vz-explica p { margin: 0; }
    .vz-explica p + p { margin-top: 6px; }
    .nv-net { align-self: center; padding: 6px 16px; border-radius: 999px; border: 1.5px solid var(--line-strong); background: var(--surface); font-size: 13.5px; font-weight: 700; color: var(--ink-2); }
    .nv-vpc { display: flex; flex-direction: column; gap: 10px; padding: 12px; border-radius: 14px; border: 2px dashed var(--accent); background: var(--accent-soft); }
    .nv-vpc-n { font-size: 13px; font-weight: 700; color: var(--accent-ink); }
    .nv-vpc-n small, .nv-sub-n small { font-family: var(--f-mono); font-weight: 500; }
    .nv-subs { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .nv-sub { display: flex; flex-direction: column; gap: 6px; padding: 10px; border-radius: 12px; border: 1.5px solid var(--line-strong); background: var(--surface); min-height: 180px; }
    .nv-sub[data-sub="publica"] { border-top: 4px solid var(--warn); }
    .nv-sub[data-sub="privada"] { border-top: 4px solid var(--ok); }
    .nv-sub-n { font-size: 14px; font-weight: 700; color: var(--ink); }
    .nv-sub-rota { font-size: 12px; color: var(--ink-3); }
    .nv-recs { display: flex; flex-direction: column; gap: 6px; }
    .nv-rec { display: flex; flex-direction: column; gap: 2px; padding: 8px 10px; border-radius: 10px; border: 1.5px solid var(--line-strong); background: var(--bg); font: inherit; text-align: left; color: var(--ink); cursor: pointer; }
    .nv-rec:disabled { cursor: default; }
    .nv-rec b { font-size: 13.5px; }
    .nv-rec small { font-size: 12px; color: var(--ink-3); }
    .nv-mover { font-size: 11.5px; font-weight: 700; color: var(--accent-ink); }
    .nv-rec:disabled .nv-mover { display: none; }
    [data-res="ok"].nv-rec, [data-res="ok"].nv-grupo { border-color: var(--ok); }
    [data-res="erro"].nv-rec, [data-res="erro"].nv-grupo { border-color: var(--risk); background: var(--risk-soft); }
    .nv-vazio { font-size: 12px; color: var(--ink-3); font-style: italic; }
    .nv-grupos { display: flex; flex-direction: column; gap: 8px; }
    .nv-grupo { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; border-radius: 12px; border: 1.5px solid var(--line-strong); background: var(--surface); }
    .nv-grupo-n b { font-size: 14px; color: var(--ink); }
    .nv-grupo-n small { display: block; font-size: 12px; color: var(--ink-3); }
    .nv-grupo-q { font-size: 11px; font-weight: 700; text-transform: uppercase; color: var(--ink-3); }
    .nv-opcoes { display: flex; flex-wrap: wrap; gap: 6px; }
    .nv-op { padding: 6px 11px; border-radius: 999px; border: 1.5px solid var(--line-strong); background: var(--bg); font: inherit; font-size: 13px; color: var(--ink); cursor: pointer; text-align: left; }
    .nv-op.on { border-color: var(--accent); background: var(--accent-soft); color: var(--accent-ink); font-weight: 600; }
    .nv-op:disabled { cursor: default; }
    .nv-conferir { align-self: flex-start; }
    @media (max-width: 640px) {
      .nv-subs { grid-template-columns: 1fr; }
      .nv-sub { min-height: 0; }
    }
  `,
})
export default class RedeNuvem {
  readonly dados = input.required<DadosRedeNuvem>();
  protected readonly recursos = RECURSOS;
  protected readonly grupos = GRUPOS;
  protected readonly subs = [
    { id: 'publica' as const, nome: 'Sub-rede pública', faixa: '10.20.1.0/24', rota: 'tem rota para o portão da internet: recebe e manda' },
    { id: 'privada' as const, nome: 'Sub-rede privada', faixa: '10.20.2.0/24', rota: 'sai só pelo NAT: manda, mas ninguém de fora chega' },
  ];

  protected readonly modo = computed<Modo>(() => (this.dados()?.modo === 'grupos' ? 'grupos' : 'subredes'));
  protected readonly titulo = computed(() => (typeof this.dados()?.titulo === 'string' && this.dados().titulo)
    || (this.modo() === 'grupos' ? 'Quem pode chegar a cada recurso' : 'Onde fica cada recurso'));

  protected readonly escolhaSub = signal<Readonly<Record<IdRecurso, SubRede>>>({ balanceador: 'privada', site: 'publica', banco: 'publica' });
  protected readonly escolhaGrupo = signal<Readonly<Partial<Record<IdRecurso, string>>>>({});
  protected readonly conferidos = signal<readonly IdRecurso[] | null>(null);
  protected readonly pronto = signal(false);
  protected readonly retorno = signal<{ ok: boolean; linhas: readonly string[] } | null>(null);
  protected readonly todosEscolhidos = computed(() => RECURSOS.every((r) => !!this.escolhaGrupo()[r.id]));

  readonly exercicioConcluido = computed<boolean | null>(() => this.pronto());

  readonly passosGuia = computed<readonly PassoGuia[]>(() => this.modo() === 'grupos' ? [
    { alvo: '.nv-grupos', texto: 'Cada recurso tem o seu grupo de segurança: um firewall em volta dele, que diz quem pode chegar e em que porta.' },
    { alvo: '.nv-grupo[data-rec="balanceador"] .nv-op[data-op="net443"]', clicar: true, texto: 'O balanceador recebe os clientes da loja, que chegam da internet pela porta 443. Escolha essa opção.' },
    { alvo: '.nv-grupo[data-rec="site"]', texto: 'Agora os servidores do site e o banco. Pense: quem precisa falar com cada um? Repare que dá para apontar outro grupo em vez de um endereço. Depois, Conferir.' },
  ] : [
    { alvo: '.nv-subs', texto: 'A rede da loja na nuvem tem duas partes. A pública tem caminho para a internet nos dois sentidos. A privada só sai, pelo NAT: ninguém de fora chega nela.' },
    { alvo: '.nv-rec[data-rec="balanceador"]', clicar: true, texto: 'O balanceador está na privada, e assim nenhum cliente chega à loja. Toque nele para mandá-lo para a pública.' },
    { alvo: '.nv-subs', texto: 'Agora decida os servidores do site e o banco: eles precisam receber gente da internet direto? Depois, Conferir.' },
  ]);
  readonly chaveGuia = computed(() => 'rede-nuvem:' + this.modo());

  constructor() {
    effect(() => {
      this.modo();
      untracked(() => {
        this.escolhaSub.set({ balanceador: 'privada', site: 'publica', banco: 'publica' });
        this.escolhaGrupo.set({}); this.conferidos.set(null); this.pronto.set(false); this.retorno.set(null);
      });
    });
  }

  private nomeDe(id: IdRecurso): string { return RECURSOS.find((r) => r.id === id)!.nome; }
  protected recursosEm(s: SubRede) { return RECURSOS.filter((r) => this.escolhaSub()[r.id] === s); }
  protected resRec(id: IdRecurso): 'ok' | 'erro' | null {
    const c = this.conferidos();
    return c === null ? null : c.includes(id) ? 'erro' : 'ok';
  }

  protected trocar(id: IdRecurso): void {
    if (this.pronto()) return;
    this.escolhaSub.update((e) => ({ ...e, [id]: e[id] === 'publica' ? 'privada' : 'publica' }));
    this.conferidos.set(null); this.retorno.set(null);
  }
  protected escolher(id: IdRecurso, op: string): void {
    if (this.pronto()) return;
    this.escolhaGrupo.update((e) => ({ ...e, [id]: op }));
    this.conferidos.set(null); this.retorno.set(null);
  }

  protected conferir(): void {
    if (this.modo() === 'grupos') {
      const erros = conferirGrupos(this.escolhaGrupo());
      this.conferidos.set(erros);
      if (!erros.length) {
        this.pronto.set(true);
        this.retorno.set({ ok: true, linhas: ['Cada recurso aceita só quem precisa dele: a internet chega ao balanceador, o balanceador aos servidores e os servidores ao banco.', 'Como os grupos apontam outros grupos, um servidor novo, criado na hora do pico, já entra com as regras certas.'] });
      } else {
        this.retorno.set({ ok: false, linhas: erros.map((r) => this.nomeDe(r) + ': ' + GRUPOS[r].find((o) => o.id === this.escolhaGrupo()[r])!.porque) });
      }
      return;
    }
    const erros = conferirSubredes(this.escolhaSub());
    this.conferidos.set(erros);
    if (!erros.length) {
      this.pronto.set(true);
      this.retorno.set({ ok: true, linhas: ['Só o balanceador fica na pública, porque só ele recebe os clientes. Os servidores do site e o banco ficam na privada: ninguém de fora chega neles.', 'Quando os servidores precisam baixar uma atualização, saem pelo NAT, que deixa sair, mas não deixa entrar.'] });
    } else {
      this.retorno.set({ ok: false, linhas: erros.map((r) => ERRO_SUBREDE[r][this.escolhaSub()[r]]) });
    }
  }
}
