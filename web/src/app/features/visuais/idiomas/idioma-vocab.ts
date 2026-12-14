import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Icone } from '../../../shared/icone';
import { FalaIdioma } from './fala';
import { corPorIndice, embaralhar, lista, texto } from './idiomas-logica';

/**
 * Cena "idioma-vocab": cartões de vocabulário ilustrados. Cada cartão tem a figura, a palavra em inglês, como se
 * fala (aproximado, com letras do português) e, ao tocar, a voz em inglês, o significado e uma situação de uso.
 *
 * - `explorar` (padrão): a pessoa toca em cada cartão para ouvir e ver o significado. O exercício termina quando
 *   todos foram ouvidos.
 * - `ouvir`: a cena fala uma palavra e a pessoa toca no cartão certo, rodada por rodada. Errou três vezes na mesma
 *   rodada? Aparece "Mostrar qual é", que aponta o cartão e segue. Sem voz no aparelho, a rodada mostra o
 *   significado em português no lugar do som.
 *
 * Formato dos dados:
 *
 * ```yaml
 * visual:
 *   componente: idioma-vocab
 *   titulo: Cumprimentos do dia            # opcional
 *   contexto: Primeiro dia no escritório   # chip no topo (opcional)
 *   modo: explorar                         # explorar | ouvir
 *   palavras:                              # obrigatório, 2 a 8
 *     - en: Good morning
 *       pt: Bom dia
 *       figura: "☀️"                       # emoji que representa a palavra
 *       som: gud MÓR-nin                   # pronúncia aproximada (opcional)
 *       uso: Até o meio-dia, ao chegar no trabalho.   # quando usar (opcional)
 *       cor: "#2f6fe4"                     # opcional (padrão: paleta da cena)
 * ```
 */
export interface DadosIdiomaVocab {
  readonly componente?: string;
  readonly titulo?: string;
  readonly contexto?: string;
  readonly modo?: 'explorar' | 'ouvir';
  readonly palavras: readonly PalavraVocab[];
}

export interface PalavraVocab {
  readonly en: string;
  readonly pt: string;
  readonly figura?: string;
  readonly som?: string;
  readonly uso?: string;
  readonly cor?: string;
}

interface Cartao {
  readonly i: number;
  readonly en: string;
  readonly pt: string;
  readonly figura: string;
  readonly som: string;
  readonly uso: string;
  readonly cor: string;
  /** A figura tem mais de um emoji (ex.: 1️⃣3️⃣): fica menor para caber no círculo. */
  readonly varias: boolean;
}

@Component({
  selector: 'td-vz-idioma-vocab',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz iv" role="group" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="iv-ic" aria-hidden="true"><td-icone nome="book-open" [tamanho]="15" /></span>
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        @if (contexto()) { <span class="vz-chip acento">{{ contexto() }}</span> }
        <span class="vz-chip iv-contador" [class.ok]="concluido()">
          @if (modo() === 'ouvir') { {{ acertadas().size }} de {{ cartoes().length }} reconhecidas } @else { {{ vistos().size }} de {{ cartoes().length }} ouvidas }
        </span>
      </div>

      <div class="vz-palco iv-palco">
        @if (modo() === 'ouvir') {
          <div class="iv-quiz" aria-live="polite">
            @if (!concluido()) {
              <button type="button" class="btn btn-primary iv-ouvir" (click)="ouvirAlvo()" [class.falando]="falandoAlvo()">
                <td-icone nome="volume-2" [tamanho]="18" />
                {{ ouviu() ? 'Ouvir de novo' : rodada() === 0 ? 'Ouvir a palavra' : 'Ouvir a próxima' }}
              </button>
              <span class="iv-rodada">Rodada {{ rodada() + 1 }} de {{ ordem().length }}</span>
              @if (!fala.temIngles() && alvo(); as a) {
                <span class="iv-semvoz">Sem voz neste aparelho. Ache o cartão que quer dizer <b>{{ a.pt }}</b>.</span>
              }
            } @else {
              <span class="iv-fim"><td-icone nome="check-circle" [tamanho]="18" /> Você reconheceu as {{ cartoes().length }} palavras, {{ dePrimeira() }} delas de primeira.</span>
              <button type="button" class="btn btn-sm iv-refazer" (click)="recomecar()"><td-icone nome="rotate-ccw" [tamanho]="14" /> Treinar de novo</button>
            }
          </div>
        }

        <div class="iv-grade" [style.--n]="cartoes().length">
          @for (c of cartoes(); track c.i) {
            <button type="button" class="iv-carta" [style.--cor]="c.cor"
              [class.aberta]="aberto(c)" [class.ativa]="ativa() === c.i" [class.errada]="errada() === c.i" [class.certa]="acertadas().has(c.i)" [class.mostrar]="mostrando() === c.i"
              [attr.aria-label]="rotulo(c)" (click)="tocar(c)">
              <span class="iv-faixa" aria-hidden="true"></span>
              <span class="iv-fig" [class.varias]="c.varias" aria-hidden="true">{{ c.figura }}</span>
              <span class="iv-en" lang="en">{{ c.en }}</span>
              @if (c.som) { <span class="iv-som">{{ c.som }}</span> }
              @if (aberto(c)) {
                <span class="iv-pt">{{ c.pt }}</span>
                @if (c.uso) { <span class="iv-uso">{{ c.uso }}</span> }
              } @else {
                <span class="iv-tampa">{{ modo() === 'ouvir' ? 'É esta?' : 'Toque para ouvir' }}</span>
              }
              <span class="iv-alto" [class.on]="fala.falando() === c.en" aria-hidden="true"><td-icone nome="volume-2" [tamanho]="14" /></span>
              @if (acertadas().has(c.i)) { <span class="iv-ok" aria-hidden="true"><td-icone nome="check" [tamanho]="13" /></span> }
            </button>
          }
        </div>

        @if (retorno(); as r) {
          <p class="vz-explica iv-retorno" [class.ok]="r.tom === 'ok'" [class.risco]="r.tom === 'risco'" aria-live="polite">
            <span [innerHTML]="r.html"></span>
            @if (r.mostrar) { <button type="button" class="btn btn-sm iv-mostrar" (click)="mostrarCerta()">Mostrar qual é</button> }
          </p>
        }
        @if (aberta(); as c) {
          @if (modo() === 'explorar') {
            <div class="iv-ouvir-lento">
              <button type="button" class="btn btn-sm" (click)="lento(c)"><td-icone nome="volume-2" [tamanho]="14" /> Ouvir <span lang="en">{{ c.en }}</span> devagar</button>
            </div>
          }
        }
      </div>
    </figure>
  `,
  styles: `
    .iv-ic { display: inline-grid; place-items: center; width: 26px; height: 26px; border-radius: 8px; background: var(--accent-soft); color: var(--accent-ink); }
    .iv-contador { margin-left: auto; }
    .iv-palco { display: flex; flex-direction: column; gap: 14px; }
    .iv-quiz { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 12px 14px; }
    .iv-ouvir { display: inline-flex; gap: 8px; align-items: center; }
    .iv-ouvir.falando { box-shadow: 0 0 0 5px var(--accent-soft); }
    .iv-rodada { font-size: var(--t-13); color: var(--ink-3); font-weight: 600; }
    .iv-semvoz { flex-basis: 100%; font-size: var(--t-13); color: var(--ink-2); }
    .iv-fim { display: inline-flex; gap: 8px; align-items: center; color: var(--ok-ink); font-weight: 600; }
    .iv-refazer { margin-left: auto; display: inline-flex; gap: 6px; align-items: center; }
    .iv-grade { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
    .iv-carta { position: relative; display: flex; flex-direction: column; align-items: center; gap: 4px; text-align: center;
      padding: 18px 12px 14px; min-height: 196px; border-radius: 16px; border: 1.5px solid var(--line); background: var(--surface);
      color: var(--ink); cursor: pointer; font: inherit; overflow: hidden; transition: transform var(--dur-fast) var(--ease), border-color var(--dur-fast), box-shadow var(--dur-fast); }
    .iv-carta:hover { transform: translateY(-2px); box-shadow: var(--shadow-1); }
    .iv-carta:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .iv-faixa { position: absolute; inset: 0 0 auto 0; height: 6px; background: var(--cor); }
    .iv-fig { display: grid; place-items: center; width: 68px; height: 68px; border-radius: 50%; font-size: 36px; line-height: 1;
      background: color-mix(in srgb, var(--cor) 14%, var(--surface)); box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--cor) 30%, transparent); margin-bottom: 4px; }
    .iv-fig.varias { font-size: 22px; letter-spacing: -2px; }
    .iv-en { font-size: var(--t-20); font-weight: 700; letter-spacing: -.01em; line-height: 1.15; color: var(--ink); }
    .iv-som { font-family: var(--f-mono); font-size: 12px; color: var(--ink-3); }
    .iv-tampa { margin-top: auto; font-size: 12px; color: var(--ink-3); border-top: 1px dashed var(--line-strong); padding-top: 8px; width: 100%; }
    .iv-pt { margin-top: auto; width: 100%; padding-top: 8px; border-top: 1px solid var(--line); font-weight: 700; font-size: var(--t-15, 15px);
      color: color-mix(in srgb, var(--cor) 70%, var(--ink)); animation: vz-surge var(--dur-slow) var(--ease); }
    .iv-uso { font-size: 12px; line-height: 1.35; color: var(--ink-2); animation: vz-surge var(--dur-slow) var(--ease); }
    .iv-alto { position: absolute; top: 12px; right: 10px; color: var(--ink-3); opacity: .6; }
    .iv-alto.on { color: var(--cor); opacity: 1; animation: vz-fala 1.2s ease-in-out infinite; border-radius: 50%; }
    .iv-ok { position: absolute; top: 12px; left: 10px; width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; background: var(--ok); color: #fff; }
    .iv-carta.aberta { border-color: color-mix(in srgb, var(--cor) 45%, var(--line)); }
    .iv-carta.ativa { border-color: var(--cor); box-shadow: 0 0 0 4px color-mix(in srgb, var(--cor) 18%, transparent); }
    .iv-carta.certa { border-color: var(--ok); }
    .iv-carta.errada { border-color: var(--risk); animation: iv-treme .4s ease; }
    .iv-carta.mostrar { border-color: var(--warn); box-shadow: 0 0 0 4px var(--warn-soft); }
    .iv-retorno { margin: 0; display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    .iv-mostrar { margin-left: auto; }
    .iv-ouvir-lento { display: flex; justify-content: center; }
    .iv-ouvir-lento .btn { display: inline-flex; gap: 6px; align-items: center; }
    @keyframes iv-treme { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
    @media (max-width: 640px) {
      .iv-grade { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      .iv-carta { min-height: 176px; padding: 16px 8px 12px; }
      .iv-fig { width: 56px; height: 56px; font-size: 30px; }
      .iv-fig.varias { font-size: 18px; }
      .iv-en { font-size: var(--t-15, 15px); }
      .iv-contador { margin-left: 0; }
    }
    @media (prefers-reduced-motion: reduce) { .iv-carta, .iv-carta.errada { animation: none; transition: none; } }
  `,
})
export default class IdiomaVocab {
  readonly dados = input.required<DadosIdiomaVocab>();
  protected readonly fala = inject(FalaIdioma);

  protected readonly titulo = computed(() => texto(this.dados()?.titulo) || 'Palavras novas');
  protected readonly contexto = computed(() => texto(this.dados()?.contexto));
  protected readonly modo = computed(() => (this.dados()?.modo === 'ouvir' ? 'ouvir' : 'explorar'));
  protected readonly cartoes = computed<readonly Cartao[]>(() =>
    lista<PalavraVocab>(this.dados()?.palavras)
      .filter((p) => texto(p?.en) && texto(p?.pt))
      .map((p, i) => ({ i, en: texto(p.en), pt: texto(p.pt), figura: texto(p.figura) || '💬', som: texto(p.som), uso: texto(p.uso), cor: corPorIndice(i, p.cor), varias: emojis(texto(p.figura)) > 1 })));

  /** Explorar: cartões já tocados. */
  protected readonly vistos = signal<ReadonlySet<number>>(new Set());
  /** Último cartão tocado (o aberto em destaque). */
  protected readonly ativa = signal<number | null>(null);

  /** Ouvir: ordem das rodadas, rodada atual, acertos, erros da rodada. */
  protected readonly ordem = computed(() => embaralhar(this.cartoes().map((c) => c.i), this.cartoes().map((c) => c.en).join('|')));
  protected readonly rodada = signal(0);
  protected readonly ouviu = signal(false);
  protected readonly acertadas = signal<ReadonlySet<number>>(new Set());
  protected readonly errosRodada = signal(0);
  private readonly deCara = signal(0);
  protected readonly errada = signal<number | null>(null);
  protected readonly mostrando = signal<number | null>(null);
  protected readonly retorno = signal<{ html: string; tom: 'ok' | 'risco' | 'info'; mostrar?: boolean } | null>(null);

  protected readonly alvo = computed(() => {
    const i = this.ordem()[this.rodada()];
    return i === undefined ? null : (this.cartoes()[i] ?? null);
  });
  protected readonly falandoAlvo = computed(() => !!this.alvo() && this.fala.falando() === this.alvo()?.en);
  protected readonly dePrimeira = computed(() => this.deCara());
  protected readonly aberta = computed(() => {
    const a = this.ativa();
    return a === null ? null : (this.cartoes()[a] ?? null);
  });

  protected readonly concluido = computed(() =>
    this.modo() === 'ouvir' ? this.cartoes().length > 0 && this.acertadas().size >= this.cartoes().length : this.cartoes().length > 0 && this.vistos().size >= this.cartoes().length);
  readonly exercicioConcluido = computed<boolean | null>(() => (this.cartoes().length === 0 ? null : this.concluido()));

  constructor() {
    effect(() => {
      this.dados();
      untracked(() => this.recomecar());
    });
  }

  protected aberto(c: Cartao): boolean {
    return this.modo() === 'ouvir' ? this.acertadas().has(c.i) : this.vistos().has(c.i);
  }

  protected rotulo(c: Cartao): string {
    return this.aberto(c) ? `${c.en}: ${c.pt}` : this.modo() === 'ouvir' ? `${c.en}. Escolher este cartão` : `${c.en}. Ouvir e ver o significado`;
  }

  protected tocar(c: Cartao): void {
    if (this.modo() === 'explorar') {
      this.ativa.set(c.i);
      this.vistos.update((s) => new Set(s).add(c.i));
      void this.fala.falar(c.en);
      return;
    }
    this.escolher(c);
  }

  protected lento(c: Cartao): void {
    void this.fala.falar(c.en, { lento: true });
  }

  protected ouvirAlvo(): void {
    const a = this.alvo();
    if (!a) return;
    this.ouviu.set(true);
    void this.fala.falar(a.en);
  }

  private escolher(c: Cartao): void {
    const a = this.alvo();
    if (!a || this.concluido()) {
      if (this.acertadas().has(c.i)) void this.fala.falar(c.en);
      return;
    }
    if (!this.ouviu() && this.fala.temIngles()) {
      this.retorno.set({ html: 'Primeiro toque em <b>Ouvir a palavra</b>. Depois escolha o cartão do que você ouviu.', tom: 'info' });
      return;
    }
    if (this.acertadas().has(c.i)) return;
    if (c.i === a.i) {
      if (this.errosRodada() === 0 && this.mostrando() === null) this.deCara.update((n) => n + 1);
      this.acertadas.update((s) => new Set(s).add(c.i));
      this.ativa.set(c.i);
      this.errada.set(null);
      this.mostrando.set(null);
      this.retorno.set({ html: `Isso! É <b lang="en">${esc(a.en)}</b>, que quer dizer <b>${esc(a.pt)}</b>.`, tom: 'ok' });
      this.rodada.update((r) => r + 1);
      this.ouviu.set(false);
      this.errosRodada.set(0);
      return;
    }
    const erros = this.errosRodada() + 1;
    this.errosRodada.set(erros);
    this.errada.set(c.i);
    setTimeout(() => this.errada.set(null), 450);
    void this.fala.falar(c.en);
    this.retorno.set({
      html: `Esse cartão é <b lang="en">${esc(c.en)}</b>, que quer dizer ${esc(c.pt)}. Ouça de novo e compare o começo das palavras.`,
      tom: 'risco',
      mostrar: erros >= 3,
    });
  }

  protected mostrarCerta(): void {
    const a = this.alvo();
    if (!a) return;
    this.mostrando.set(a.i);
    void this.fala.falar(a.en);
    this.retorno.set({ html: `É este: <b lang="en">${esc(a.en)}</b> (${esc(a.pt)}). Toque nele para seguir.`, tom: 'info' });
    this.ouviu.set(true);
  }

  protected recomecar(): void {
    this.vistos.set(new Set());
    this.ativa.set(null);
    this.rodada.set(0);
    this.ouviu.set(false);
    this.acertadas.set(new Set());
    this.errosRodada.set(0);
    this.deCara.set(0);
    this.errada.set(null);
    this.mostrando.set(null);
    this.retorno.set(null);
  }
}

/** Quantos desenhos (grafemas) tem a figura. */
function emojis(s: string): number {
  if (!s) return 0;
  const Seg = (Intl as unknown as { Segmenter?: new () => { segment(t: string): Iterable<unknown> } }).Segmenter;
  return Seg ? [...new Seg().segment(s)].length : Array.from(s).length;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
