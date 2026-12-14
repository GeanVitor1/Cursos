import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import type { PassoGuia } from '../comum/guia';
import { alocarSubRedes, faixaDaRede, ipParaNumero, lerIpv4, numeroParaIp, prefixoParaHosts } from './ip-logica';

/**
 * Cena "rede-subredes": dividir um bloco de endereços em redes menores.
 *
 * ```yaml
 * visual:
 *   componente: rede-subredes
 *   bloco: 192.168.10.0/24     # opcional (de /16 a /28)
 *   modo: iguais               # iguais (padrão): escolha em quantas partes iguais dividir e veja cada sub-rede
 *                              # vlsm: cada setor ganha uma rede do tamanho que precisa, do maior para o menor
 *   missao: { setores: 4, aparelhos: 50 }   # iguais (opcional): exercício, achar a divisão que atende
 *   setores:                   # vlsm (opcional; há quatro setores padrão)
 *     - { nome: Produção, aparelhos: 100 }
 * ```
 *
 * Exercício (trava o Continuar): iguais com missão; vlsm sempre.
 */
export interface DadosRedeSubredes {
  readonly componente?: string;
  readonly titulo?: string;
  readonly modo?: 'iguais' | 'vlsm';
  readonly bloco?: string;
  readonly missao?: { readonly setores?: number; readonly aparelhos?: number };
  readonly setores?: readonly { readonly nome?: string; readonly aparelhos?: number }[];
}

interface Setor { readonly nome: string; readonly aparelhos: number }
const SETORES_PADRAO: readonly Setor[] = [
  { nome: 'Produção', aparelhos: 100 },
  { nome: 'Vendas', aparelhos: 50 },
  { nome: 'TI', aparelhos: 20 },
  { nome: 'Ligação entre os roteadores', aparelhos: 2 },
];
const CORES = ['var(--accent)', 'var(--ok)', 'var(--warn)', '#a26be0', '#e0607e', '#3fb5c4', '#8f9a3a', '#d48a3d'];
const PARTES = [1, 2, 4, 8, 16] as const;

@Component({
  selector: 'td-vz-rede-subredes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz rs" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        @if (vlsm()) {
          <span class="vz-chip" [class.ok]="fimVlsm()">{{ fimVlsm() ? 'Todos os setores' : 'Setor ' + (idx() + 1) + ' de ' + setores().length }}</span>
        } @else if (missao()) {
          <span class="vz-chip" [class.ok]="missaoOk()">{{ missaoOk() ? 'Missão cumprida' : 'Missão' }}</span>
        }
      </div>
      <div class="vz-palco rs-palco">
        <div class="rs-bloco"><span class="rs-k">Bloco da empresa</span> <b class="tnum">{{ blocoTexto() }}</b> <span class="rs-sub">{{ totalBloco() }} endereços, de {{ ipDe(0) }} a {{ ipDe(totalBloco() - 1) }}</span></div>

        @if (!vlsm()) {
          @if (missao(); as m) {
            <div class="rs-missao" [class.ok]="missaoOk()" aria-live="polite">
              <span class="rs-k">{{ missaoOk() ? 'Missão cumprida' : 'Missão' }}</span>
              <p>{{ missaoOk()
                ? 'Com ' + partes() + ' partes, cada setor ganha uma rede /' + prefixoParte() + ' com ' + aparelhosParte() + ' endereços para aparelhos: cabem os ' + m.aparelhos + ', e ainda sobra para crescer.'
                : 'A Daten quer separar ' + m.setores + ' setores, cada um com até ' + m.aparelhos + ' aparelhos, numa rede própria. Em quantas partes iguais dividir o bloco?' }}</p>
              @if (!missaoOk() && dicaMissao()) { <p class="rs-sub aviso">{{ dicaMissao() }}</p> }
            </div>
          }
          <div class="rs-ctl">
            <span>Dividir em</span>
            <div class="vz-seg" role="group" aria-label="Em quantas partes dividir">
              @for (n of opcoesPartes; track n) {
                <button type="button" data-acao [attr.data-partes]="n" [attr.aria-pressed]="partes() === n" (click)="partes.set(n)">{{ n }}</button>
              }
            </div>
            <span class="rs-sub">cada parte: <b class="tnum">/{{ prefixoParte() }}</b>, {{ tamanhoParte() }} endereços, {{ aparelhosParte() }} aparelhos</span>
          </div>
          <div class="rs-barra" role="img" [attr.aria-label]="'Bloco dividido em ' + partes() + ' partes iguais de ' + tamanhoParte() + ' endereços.'">
            @for (s of iguais(); track s.inicio; let i = $index) {
              <span class="rs-pedaco" [style.flex-grow]="s.tamanho" [style.--cor]="cor(i)">
                @if (partes() <= 4) { <b class="tnum">.{{ ultimoOcteto(s.inicio) }}</b> }
              </span>
            }
          </div>
          <ol class="rs-lista">
            @for (s of iguais(); track s.inicio; let i = $index) {
              <li [style.--cor]="cor(i)"><i></i><b class="tnum">{{ ipDe(s.inicio) }}/{{ s.prefixo }}</b><span class="tnum">aparelhos de {{ ipDe(s.inicio + 1) }} a {{ ipDe(s.inicio + s.tamanho - 2) }}</span></li>
            }
          </ol>
        } @else {
          @if (setorAtual(); as s) {
            <div class="rs-missao" aria-live="polite">
              <span class="rs-k">Setor {{ idx() + 1 }}: {{ s.nome }}</span>
              <p>Precisa de endereços para <b class="tnum">{{ s.aparelhos }}</b> aparelhos. Escolha o menor tamanho de rede em que eles cabem.</p>
            </div>
            <div class="rs-tamanhos" role="group" aria-label="Tamanhos de rede">
              @for (p of opcoesPrefixo(); track p) {
                <button type="button" class="rs-tam" [attr.data-prefixo]="p" [class.errado]="erro() === p" (click)="escolher(p)">
                  <b class="tnum">/{{ p }}</b><span class="tnum">{{ 2 ** (32 - p) }} endereços</span><span class="tnum">{{ 2 ** (32 - p) - 2 }} aparelhos</span>
                </button>
              }
            </div>
          } @else {
            <div class="rs-missao ok"><span class="rs-k">Pronto</span>
              <p>Cada setor ganhou só o que precisa, do maior para o menor, e ainda sobram {{ livre() }} endereços no fim do bloco para crescer. Com partes iguais, isso não caberia.</p></div>
          }
          <div class="rs-barra" role="img" [attr.aria-label]="descricaoVlsm()">
            @for (b of barraVlsm(); track $index) {
              <span class="rs-pedaco" [class.livre]="!b.nome" [style.flex-grow]="b.tamanho" [style.--cor]="b.cor"><b class="tnum">{{ b.nome ? '/' + b.prefixo : '' }}</b></span>
            }
          </div>
          @if (alocadas().length) {
            <ol class="rs-lista">
              @for (a of alocadas(); track a.inicio; let i = $index) {
                <li [style.--cor]="cor(i)"><i></i><b>{{ setores()[i].nome }}</b><span class="tnum">{{ ipDe(a.inicio) }}/{{ a.prefixo }} · aparelhos de {{ ipDe(a.inicio + 1) }} a {{ ipDe(a.inicio + a.tamanho - 2) }}</span></li>
              }
            </ol>
          }
          @if (retorno(); as r) { <p class="vz-explica" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p> }
        }
      </div>
    </figure>
  `,
  styles: `
    .rs-palco { display: flex; flex-direction: column; gap: 12px; }
    .rs-palco .vz-explica { margin: 0; }
    .rs-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
    .rs-sub { font-size: var(--t-13); color: var(--ink-2); }
    .rs-sub.aviso { color: var(--warn-ink); margin: 0; }
    .rs-bloco { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; padding: 10px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .rs-bloco b { font: 700 17px/1.2 var(--f-mono); color: var(--ink); }
    .rs-missao { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); display: flex; flex-direction: column; gap: 6px; }
    .rs-missao p { margin: 0; font-size: var(--t-14); line-height: 1.5; color: var(--ink); }
    .rs-missao.ok { background: var(--ok-soft); border-color: transparent; }
    .rs-missao.ok .rs-k { color: var(--ok-ink); }
    .rs-ctl { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; font-size: var(--t-14); }
    .rs-barra { display: flex; height: 54px; gap: 3px; padding: 4px; border-radius: 12px; background: var(--surface-2); border: 1px solid var(--line); }
    .rs-pedaco {
      flex-basis: 0; min-width: 4px; border-radius: 8px; display: grid; place-items: center; overflow: hidden;
      background: color-mix(in srgb, var(--cor) 30%, var(--surface)); border: 2px solid var(--cor);
      transition: flex-grow var(--dur-slow) var(--ease); animation: vz-surge var(--dur-slow) var(--ease);
    }
    .rs-pedaco b { font: 700 12px/1 var(--f-mono); color: var(--ink); }
    .rs-pedaco.livre { background: repeating-linear-gradient(45deg, var(--surface) 0 6px, var(--surface-2) 6px 12px); border: 1.5px dashed var(--line-strong); animation: none; }
    .rs-lista { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 4px; }
    .rs-lista li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; font-size: var(--t-13); color: var(--ink-2); padding: 5px 8px; border-radius: 8px; background: var(--surface); border: 1px solid var(--line); }
    .rs-lista i { width: 10px; height: 10px; border-radius: 3px; background: var(--cor); align-self: center; }
    .rs-lista b { color: var(--ink); font-size: var(--t-14); }
    .rs-tamanhos { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
    .rs-tam { display: flex; flex-direction: column; gap: 2px; padding: 10px 12px; border-radius: 12px; border: 1.5px solid var(--line-strong); background: var(--surface); font: inherit; text-align: left; cursor: pointer; }
    .rs-tam b { font: 700 18px/1.2 var(--f-mono); color: var(--ink); }
    .rs-tam span { font-size: var(--t-12); color: var(--ink-2); }
    .rs-tam:hover { border-color: var(--accent); }
    .rs-tam.errado { border-color: var(--risk); animation: rs-nao .4s; }
    @keyframes rs-nao { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
    @media (max-width: 640px) {
      .rs-tamanhos { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .rs-barra { height: 44px; }
    }
  `,
})
export default class RedeSubredes {
  readonly dados = input.required<DadosRedeSubredes>();
  protected readonly opcoesPartes = PARTES;

  protected readonly vlsm = computed(() => this.dados()?.modo === 'vlsm');
  protected readonly titulo = computed(() => texto(this.dados()?.titulo) || (this.vlsm() ? 'Cada setor com o tamanho que precisa' : 'Dividindo o bloco em partes iguais'));

  private readonly bloco = computed(() => {
    const [ip, p] = texto(this.dados()?.bloco).split('/');
    const o = lerIpv4(ip);
    const pre = Number(p);
    if (o && Number.isInteger(pre) && pre >= 16 && pre <= 28) {
      const f = faixaDaRede(o, pre);
      return { base: ipParaNumero(lerIpv4(f.rede)!), prefixo: pre };
    }
    return { base: ipParaNumero([192, 168, 10, 0]), prefixo: 24 };
  });
  protected readonly totalBloco = computed(() => 2 ** (32 - this.bloco().prefixo));
  protected readonly blocoTexto = computed(() => `${numeroParaIp(this.bloco().base)}/${this.bloco().prefixo}`);
  protected ipDe(desloc: number): string {
    return numeroParaIp(this.bloco().base + desloc);
  }
  protected ultimoOcteto(desloc: number): number {
    return (this.bloco().base + desloc) & 255;
  }
  protected cor(i: number): string {
    return CORES[i % CORES.length];
  }

  // ---- iguais ----
  protected readonly partes = signal<number>(1);
  protected readonly prefixoParte = computed(() => this.bloco().prefixo + Math.log2(this.partes()));
  protected readonly tamanhoParte = computed(() => this.totalBloco() / this.partes());
  protected readonly aparelhosParte = computed(() => Math.max(0, this.tamanhoParte() - 2));
  protected readonly iguais = computed(() => alocarSubRedes(Array(this.partes()).fill(this.prefixoParte()), this.bloco().prefixo) ?? []);
  protected readonly missao = computed(() => {
    const m = this.dados()?.missao;
    const s = Math.round(Number(m?.setores));
    const a = Math.round(Number(m?.aparelhos));
    return s >= 2 && a >= 1 ? { setores: s, aparelhos: a } : null;
  });
  protected readonly missaoOk = computed(() => {
    const m = this.missao();
    return !!m && this.partes() >= m.setores && this.aparelhosParte() >= m.aparelhos;
  });
  protected readonly dicaMissao = computed(() => {
    const m = this.missao();
    if (!m || this.partes() === 1) return '';
    if (this.partes() < m.setores) return `Com ${this.partes()} partes, faltam redes: são ${m.setores} setores.`;
    return `Com ${this.partes()} partes, cada uma só tem ${this.aparelhosParte()} endereços para aparelhos: não cabem os ${m.aparelhos}.`;
  });

  // ---- vlsm ----
  protected readonly setores = computed<readonly Setor[]>(() => {
    const s = Array.isArray(this.dados()?.setores) ? this.dados().setores! : [];
    const v = s.filter((x) => texto(x?.nome) && Number(x.aparelhos) >= 1).map((x) => ({ nome: texto(x.nome), aparelhos: Math.round(Number(x.aparelhos)) }));
    return v.length ? v : SETORES_PADRAO;
  });
  protected readonly idx = signal(0);
  protected readonly escolhidos = signal<readonly number[]>([]);
  protected readonly setorAtual = computed(() => this.setores()[this.idx()] ?? null);
  protected readonly fimVlsm = computed(() => this.idx() >= this.setores().length);
  protected readonly opcoesPrefixo = computed(() => {
    const b = this.bloco().prefixo;
    return [25, 26, 27, 28, 29, 30].map((p) => p - 24 + b).filter((p) => p > b && p <= 30);
  });
  protected readonly alocadas = computed(() => alocarSubRedes(this.escolhidos(), this.bloco().prefixo) ?? []);
  protected readonly livre = computed(() => {
    const a = this.alocadas();
    const fim = a.length ? a[a.length - 1].inicio + a[a.length - 1].tamanho : 0;
    return this.totalBloco() - fim;
  });
  protected readonly barraVlsm = computed(() => {
    const a = this.alocadas();
    const out: { nome: string; tamanho: number; prefixo: number; cor: string }[] = [];
    let pos = 0;
    a.forEach((s, i) => {
      if (s.inicio > pos) out.push({ nome: '', tamanho: s.inicio - pos, prefixo: 0, cor: '' });
      out.push({ nome: this.setores()[i].nome, tamanho: s.tamanho, prefixo: s.prefixo, cor: this.cor(i) });
      pos = s.inicio + s.tamanho;
    });
    if (pos < this.totalBloco()) out.push({ nome: '', tamanho: this.totalBloco() - pos, prefixo: 0, cor: '' });
    return out;
  });
  protected readonly descricaoVlsm = computed(() => {
    const a = this.alocadas();
    return a.length
      ? `Bloco com ${a.map((s, i) => `${this.setores()[i].nome} em ${this.ipDe(s.inicio)}/${s.prefixo}`).join(', ')}; ${this.livre()} endereços livres.`
      : `Bloco de ${this.totalBloco()} endereços, ainda vazio.`;
  });
  protected readonly erro = signal<number | null>(null);
  protected readonly retorno = signal<{ ok: boolean; texto: string } | null>(null);

  readonly exercicioConcluido = computed<boolean | null>(() => (this.vlsm() ? this.fimVlsm() : this.missao() ? this.missaoOk() : null));

  readonly passosGuia = computed<readonly PassoGuia[]>(() => {
    if (this.vlsm()) {
      const s = this.setores()[0];
      const p = prefixoParaHosts(s.aparelhos);
      return [
        { alvo: '.rs-bloco', texto: `A empresa tem o bloco ${this.blocoTexto()}, com ${this.totalBloco()} endereços, para dividir entre os setores. Cada setor fica numa rede própria.` },
        { alvo: '.rs-missao', texto: `Comece pelo maior setor. ${s.nome} precisa de ${s.aparelhos} aparelhos. Lembre que cada rede gasta 2 endereços: o da rede e o de broadcast.` },
        { alvo: `.rs-tam[data-prefixo="${p}"]`, clicar: true, texto: `/${p} tem ${2 ** (32 - p)} endereços, ${2 ** (32 - p) - 2} para aparelhos: cabem os ${s.aparelhos}, e uma rede menor já não caberia. Toque em /${p}.` },
        { alvo: '.rs-barra', texto: 'A barra mostra o pedaço do bloco que o setor ganhou. Faça os outros setores, sempre escolhendo a menor rede em que cabem.' },
      ];
    }
    return [
      { alvo: '.rs-bloco', texto: `Este é o bloco da empresa, ${this.blocoTexto()}: ${this.totalBloco()} endereços em sequência. Dividir é cortar esse bloco em redes menores.` },
      { alvo: '[data-partes="2"]', clicar: true, texto: 'Toque em 2: o bloco vira duas redes de mesmo tamanho. Repare que o prefixo aumenta 1: cada bit a mais para a rede divide o bloco ao meio.' },
      { alvo: '.rs-lista', texto: `Aqui aparece cada sub-rede, com o endereço e a faixa dos aparelhos. Experimente 4, 8 e 16 partes${this.missao() ? ' e depois resolva a missão' : ''}.` },
    ];
  });
  readonly chaveGuia = computed(() => 'rede-subredes:' + (this.vlsm() ? 'vlsm' : 'iguais'));

  constructor() {
    effect(() => {
      this.dados();
      untracked(() => {
        this.partes.set(1);
        this.idx.set(0);
        this.escolhidos.set([]);
        this.erro.set(null);
        this.retorno.set(null);
      });
    });
  }

  protected escolher(p: number): void {
    const s = this.setorAtual();
    if (!s) return;
    const certo = prefixoParaHosts(s.aparelhos);
    const util = 2 ** (32 - p) - 2;
    if (p === certo) {
      const novos = [...this.escolhidos(), p];
      if (!alocarSubRedes(novos, this.bloco().prefixo)) {
        this.retorno.set({ ok: false, texto: 'Não sobrou espaço no bloco para essa rede. Confira os setores anteriores.' });
        return;
      }
      this.escolhidos.set(novos);
      this.erro.set(null);
      this.retorno.set({ ok: true, texto: `Isso: /${p} dá ${util} endereços para aparelhos e cabem os ${s.aparelhos} do setor ${s.nome}. ${p >= 30 ? "É a menor rede que ainda tem endereços para aparelhos." : `A rede menor seguinte, /${p + 1}, só teria ${2 ** (31 - p) - 2}.`}` });
      this.idx.update((i) => i + 1);
    } else {
      this.erro.set(p);
      this.retorno.set({ ok: false, texto: util < s.aparelhos
        ? `/${p} só tem ${util} endereços para aparelhos: não cabem os ${s.aparelhos} do setor ${s.nome}.`
        : `/${p} cabe, mas sobram ${util - s.aparelhos} endereços que outros setores poderiam usar. Escolha a menor rede em que os ${s.aparelhos} cabem.` });
    }
  }
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}
