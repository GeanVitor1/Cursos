import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';

/**
 * Tutorial guiado de uma cena: um cursor desliza até onde a pessoa deve tocar, o lugar ganha destaque e um balão
 * diz o que fazer. O passo com `clicar` só avança quando a pessoa toca no alvo (aprende fazendo); os outros
 * avançam no botão. Abre sozinho na primeira vez que a pessoa vê aquela cena (guardado no navegador) e volta pelo
 * botão "Como fazer", que este componente desenha onde for colocado.
 *
 * Uso dentro de uma cena:
 *
 * ```html
 * <figure class="vz" #raiz> ... <td-vz-guia [raiz]="raiz" [passos]="passosGuia()" chave="caixa-email:sinais" /> ... </figure>
 * ```
 *
 * `alvo` é um seletor CSS (ou uma lista, tentada em ordem) dentro da raiz. Se o alvo não existir, o balão aparece
 * no topo da cena, sem cursor.
 */
export interface PassoGuia {
  readonly alvo?: string | readonly string[];
  readonly texto: string;
  /** Avança quando a pessoa toca no alvo (em vez do botão "Próximo"). */
  readonly clicar?: boolean;
}

interface Caixa { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const PREFIXO = 'td-guia:';

@Component({
  selector: 'td-vz-guia',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'gu-host' },
  template: `
    @if (passos().length > 0) {
      <button type="button" class="gu-abrir" (click)="iniciar()" [attr.aria-expanded]="ativo()">
        <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M3 1.5l9.5 6.2-4.3.9 2.4 4.6-1.8.9-2.4-4.6L3 12.4z" fill="currentColor" /></svg>
        Como fazer
      </button>
    }
    <!-- Vai para o fim do <body> ao abrir: nenhuma camada da cena (transform, z-index, overflow) cobre ou corta o tutorial. -->
    <div class="gu-portal" #portal>
    <span class="gu-sonda" aria-hidden="true"></span>
    @if (ativo() && passo(); as p) {
      @if (cena(); as c) {
        <div class="gu-camada" aria-hidden="true" [style.left.px]="c.x" [style.top.px]="c.y" [style.width.px]="c.w" [style.height.px]="c.h">
          @if (alvoCaixa(); as a) {
            <span class="gu-foco" [class.clicar]="p.clicar" [style.left.px]="a.x - c.x - 5" [style.top.px]="a.y - c.y - 5" [style.width.px]="a.w + 10" [style.height.px]="a.h + 10"></span>
          }
        </div>
      }
      @if (alvoCaixa(); as a) {
        <span class="gu-cursor" aria-hidden="true" [class.clicando]="p.clicar" [style.left.px]="a.x + Math.min(a.w / 2, 46)" [style.top.px]="a.y + a.h / 2">
          <svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2.5l15.5 10.1-7 1.5 3.9 7.6-3 1.5-3.9-7.6L4 20.3z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round" /></svg>
          <span class="gu-toque"></span>
        </span>
      }
      <div class="gu-balao" [attr.data-guia]="chave() || null" [class.pronto]="pronto() && !procurando()" role="dialog" aria-live="polite" [attr.aria-label]="'Tutorial, passo ' + (i() + 1) + ' de ' + passos().length"
        [style.left.px]="balao().x" [style.top.px]="balao().y" (keydown.escape)="fechar()">
        <div class="gu-balao-cab"><span class="gu-passo">Passo {{ i() + 1 }} de {{ passos().length }}</span>
          <button type="button" class="gu-pular" (click)="fechar()">Pular tutorial</button></div>
        <p class="gu-texto">{{ p.texto }}</p>
        <div class="gu-balao-pe">
          @if (p.clicar && alvoCaixa()) {
            <span class="gu-fazer"><span class="gu-ponto"></span> Toque onde o cursor mostra</span>
          } @else {
            <button type="button" class="btn btn-primary btn-sm" (click)="avancar()">{{ ultimo() ? 'Começar' : 'Próximo' }}</button>
          }
        </div>
      </div>
    }
    </div>
  `,
  styles: `
    :host { display: inline-flex; }
    .gu-abrir { display: inline-flex; align-items: center; gap: 5px; border: 1px solid var(--line); background: var(--surface); color: var(--ink-2);
      border-radius: 999px; padding: 3px 10px; font: 600 12px/1.4 var(--f-sans, inherit); cursor: pointer; }
    .gu-abrir:hover, .gu-abrir[aria-expanded="true"] { border-color: var(--accent); color: var(--accent); }
    .gu-sonda { position: fixed; left: 0; top: 0; width: 0; height: 0; pointer-events: none; }
    .gu-camada { position: fixed; z-index: 40; overflow: hidden; pointer-events: none; border-radius: 12px; }
    .gu-foco { position: absolute; border-radius: 10px; border: 2px solid var(--accent, #2f55e4); box-shadow: 0 0 0 9999px rgba(15, 23, 42, .28);
      transition: left .45s var(--ease, ease), top .45s var(--ease, ease), width .45s var(--ease, ease), height .45s var(--ease, ease); }
    .gu-foco.clicar { animation: gu-pulsa 1.4s ease-in-out infinite; }
    .gu-cursor { position: fixed; z-index: 42; pointer-events: none; transform: translate(-3px, -2px); filter: drop-shadow(0 2px 3px rgba(0,0,0,.35));
      transition: left .7s cubic-bezier(.4, 0, .2, 1), top .7s cubic-bezier(.4, 0, .2, 1); }
    .gu-cursor svg { position: relative; z-index: 1; display: block; }
    .gu-toque { position: absolute; left: -9px; top: -9px; width: 22px; height: 22px; border-radius: 50%; background: var(--accent, #2f55e4); opacity: 0; }
    .gu-cursor.clicando svg { animation: gu-clique 1.6s ease-in-out infinite; }
    .gu-cursor.clicando .gu-toque { animation: gu-onda 1.6s ease-out infinite; }
    .gu-balao { position: fixed; z-index: 43; width: min(320px, calc(100vw - 24px)); background: var(--surface); color: var(--ink);
      border: 1px solid var(--accent, #2f55e4); border-radius: 14px; box-shadow: var(--shadow-pop, 0 10px 30px rgba(0,0,0,.2)); padding: 12px 14px;
      opacity: 0; }
    .gu-balao.pronto { opacity: 1; transition: left .45s var(--ease, ease), top .45s var(--ease, ease), opacity .2s; }
    .gu-balao-cab { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .gu-passo { font: 700 11px/1.3 var(--f-sans, inherit); letter-spacing: .04em; text-transform: uppercase; color: var(--accent, #2f55e4); }
    .gu-pular { border: 0; background: none; color: var(--ink-3); font-size: 12px; cursor: pointer; padding: 2px 4px; text-decoration: underline; }
    .gu-texto { margin: 6px 0 10px; font-size: 14px; line-height: 1.45; }
    .gu-balao-pe { display: flex; justify-content: flex-end; }
    .gu-fazer { display: inline-flex; align-items: center; gap: 7px; font-size: 12.5px; font-weight: 600; color: var(--accent, #2f55e4); }
    .gu-ponto { width: 8px; height: 8px; border-radius: 50%; background: currentColor; animation: gu-pulsa 1.4s ease-in-out infinite; }
    @keyframes gu-pulsa { 50% { opacity: .45; } }
    @keyframes gu-clique { 0%, 40%, 100% { transform: scale(1); } 50% { transform: scale(.82); } 60% { transform: scale(1); } }
    @keyframes gu-onda { 0%, 45% { opacity: 0; transform: scale(.3); } 52% { opacity: .55; } 100% { opacity: 0; transform: scale(2.2); } }
    @media (prefers-reduced-motion: reduce) {
      .gu-foco, .gu-cursor, .gu-balao { transition: none; }
      .gu-foco.clicar, .gu-cursor.clicando svg, .gu-cursor.clicando .gu-toque, .gu-ponto { animation: none; }
      .gu-cursor.clicando .gu-toque { opacity: .35; }
    }
  `,
})
export class Guia {
  readonly raiz = input.required<HTMLElement>();
  readonly passos = input.required<readonly PassoGuia[]>();
  /** Identifica a cena para lembrar que a pessoa já viu o tutorial. Vazio: abre sempre. */
  readonly chave = input('');
  /** false: não abre sozinho, só pelo botão. */
  readonly automatico = input(true);

  protected readonly Math = Math;
  protected readonly ativo = signal(false);
  protected readonly i = signal(0);
  protected readonly passo = computed(() => this.passos()[this.i()] ?? null);
  protected readonly ultimo = computed(() => this.i() >= this.passos().length - 1);
  protected readonly cena = signal<Caixa | null>(null);
  protected readonly alvoCaixa = signal<Caixa | null>(null);
  protected readonly balao = signal({ x: 12, y: 12 });
  /** O balão só aparece (e só anima) depois da primeira medida: não desliza do canto da tela. */
  protected readonly pronto = signal(false);
  /** O alvo do passo ainda não apareceu: o balão espera escondido (e o passo é pulado se o alvo não vier). */
  protected readonly procurando = signal(false);

  private readonly portal = viewChild.required<ElementRef<HTMLElement>>('portal');
  private quadro = 0;
  private alvoAtual: Element | null = null;
  /** Quadros seguidos sem achar o alvo: passado um tempo, o passo não vale nesta tela (ex.: lista escondida no celular) e é pulado. */
  private semAlvoDesde = 0;
  private avancando = false;
  /** Passo cujo alvo já foi trazido para a tela (rola uma vez por passo, sem brigar com a pessoa). */
  private rolado = -1;

  constructor() {
    const destroy = inject(DestroyRef);
    const aoClicar = (ev: Event) => this.cliqueNaCena(ev);
    effect((onCleanup) => {
      const r = this.raiz();
      r.addEventListener('click', aoClicar, true);
      onCleanup(() => r.removeEventListener('click', aoClicar, true));
    });
    // Abre sozinho na primeira visita a esta cena.
    effect(() => {
      const passos = this.passos();
      const chave = this.chave();
      if (!this.automatico() || passos.length === 0 || untracked(this.ativo)) return;
      if (chave && jaViu(chave)) return;
      setTimeout(() => this.iniciar(), 500);
    });
    afterNextRender(() => document.body.appendChild(this.portal().nativeElement));
    destroy.onDestroy(() => {
      cancelAnimationFrame(this.quadro);
      this.portal().nativeElement.remove();
    });
  }

  iniciar(): void {
    if (this.passos().length === 0) return;
    this.i.set(0);
    this.pronto.set(false);
    this.rolado = -1;
    this.ativo.set(true);
    this.acompanhar();
  }

  protected avancar(): void {
    if (this.ultimo()) {
      this.fechar();
      return;
    }
    this.i.update((n) => n + 1);
  }

  protected fechar(): void {
    this.ativo.set(false);
    cancelAnimationFrame(this.quadro);
    const chave = this.chave();
    if (chave) marcarVisto(chave);
  }

  private cliqueNaCena(ev: Event): void {
    const p = this.passo();
    if (!this.ativo() || !p?.clicar || !this.alvoAtual) return;
    if (!(ev.target instanceof Node) || !this.alvoAtual.contains(ev.target)) return;
    // Deixa a cena reagir ao toque primeiro; o próximo passo aponta para o que apareceu.
    this.avancando = true;
    setTimeout(() => {
      this.avancando = false;
      this.avancar();
    }, 350);
  }

  private acharAlvo(p: PassoGuia): Element | null {
    const raiz = this.raiz();
    const lista = typeof p.alvo === 'string' ? [p.alvo] : p.alvo ?? [];
    for (const sel of lista) {
      for (const el of Array.from(raiz.querySelectorAll(sel))) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return el;
      }
    }
    return null;
  }

  /** Recalcula as posições a cada quadro enquanto o tutorial está aberto: a cena muda, rola e redimensiona. */
  private acompanhar(): void {
    cancelAnimationFrame(this.quadro);
    const passo = () => {
      if (!this.ativo()) return;
      const p = this.passo();
      const sonda = this.portal().nativeElement.querySelector('.gu-sonda')?.getBoundingClientRect();
      // Elemento "fixed" dentro de um ancestral com transform se posiciona por ele: a sonda (fixa em 0,0) mede o desvio.
      const dx = sonda?.left ?? 0;
      const dy = sonda?.top ?? 0;
      const rc = this.raiz().getBoundingClientRect();
      const cena = { x: rc.left - dx, y: rc.top - dy, w: rc.width, h: rc.height };
      if (!igual(this.cena(), cena)) this.cena.set(cena);
      const el = p ? this.acharAlvo(p) : null;
      this.alvoAtual = el;
      const agora = performance.now();
      const procurando = !el && !!p?.alvo && !this.ultimo();
      if (procurando !== this.procurando()) this.procurando.set(procurando);
      if (el || !p?.alvo || this.avancando) this.semAlvoDesde = 0;
      else if (!this.semAlvoDesde) this.semAlvoDesde = agora;
      if (this.semAlvoDesde && agora - this.semAlvoDesde > 700 && !this.ultimo()) {
        this.semAlvoDesde = 0;
        this.i.update((n) => n + 1);
      }
      // Trecho de texto que quebra linha: mira o primeiro pedaço, onde o trecho começa de fato.
      const ra = el ? (el.getClientRects()[0] ?? el.getBoundingClientRect()) : undefined;
      const alvo = ra ? { x: ra.left - dx, y: ra.top - dy, w: ra.width, h: ra.height } : null;
      if (!igual(this.alvoCaixa(), alvo)) this.alvoCaixa.set(alvo);
      if (el && ra && this.rolado !== this.i()) {
        this.rolado = this.i();
        if (ra.top < 60 || ra.bottom > window.innerHeight - 180) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
      const b = this.portal().nativeElement.querySelector('.gu-balao') as HTMLElement | null;
      const bw = b?.offsetWidth ?? 320;
      const bh = b?.offsetHeight ?? 140;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      let x: number;
      let y: number;
      if (alvo) {
        x = alvo.x + Math.min(alvo.w / 2, 46) - 24;
        const abaixo = alvo.y + alvo.h + 30;
        y = abaixo + bh <= vh - dy - 8 ? abaixo : alvo.y - bh - 14;
        if (y < -dy + 8) y = abaixo;
      } else {
        x = cena.x + 12;
        y = Math.max(cena.y + 12, -dy + 12);
      }
      x = Math.min(Math.max(x, -dx + 12), vw - dx - bw - 12);
      const nb = { x: Math.round(x), y: Math.round(y) };
      const ab = this.balao();
      if (ab.x !== nb.x || ab.y !== nb.y) this.balao.set(nb);
      else if (b && !this.pronto()) this.pronto.set(true);
      this.quadro = requestAnimationFrame(passo);
    };
    this.quadro = requestAnimationFrame(passo);
  }
}

function igual(a: Caixa | null, b: Caixa | null): boolean {
  if (!a || !b) return a === b;
  return Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5;
}

function jaViu(chave: string): boolean {
  try {
    return localStorage.getItem(PREFIXO + chave) === '1';
  } catch {
    return false;
  }
}

function marcarVisto(chave: string): void {
  try {
    localStorage.setItem(PREFIXO + chave, '1');
  } catch {
    /* navegador sem armazenamento: o tutorial só volta a abrir sozinho */
  }
}
