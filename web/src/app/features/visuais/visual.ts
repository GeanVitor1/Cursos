import { NgComponentOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, type Signal, type Type, afterRenderEffect, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import type { VisualTela } from '../../core/conteudo';
import { Guia, type PassoGuia } from './comum/guia';
import { roteiroDaCena } from './comum/guias';
import { VISUAIS } from './registro';

/**
 * O que um componente de cena pode expor para o tutorial guiado (regra: toda cena abre com tutorial; ver
 * conteudo/CLAUDE.md). `passosGuia`: os passos do modo atual. `chaveGuia`: o que distingue um tutorial do outro
 * (padrão: o nome do componente), para lembrar que a pessoa já viu.
 */
export interface CenaComGuia {
  readonly passosGuia?: Signal<readonly PassoGuia[]>;
  readonly chaveGuia?: Signal<string>;
  /**
   * Exercício da cena terminado? null (ou ausente): a cena não tem exercício. false: o player trava o "Continuar"
   * até a pessoa terminar (regra: ninguém avança antes de terminar o exercício; ver conteudo/CLAUDE.md).
   */
  readonly exercicioConcluido?: Signal<boolean | null>;
}

/** Botões de ação que a faixa "Sua vez" faz pulsar: o tutorial padrão aponta para eles. */
const ACAO = ['[data-acao]', '.vz-bt-play', '.pc-acao', '.btn-primary'];

/**
 * Desenha a experiência visual de uma tela (visual: no cabeçalho). Cada componente é carregado sob demanda
 * (um chunk por cena) e recebe os dados em `dados`. Ao trocar de tela, o componente é recriado: o estado de uma
 * cena nunca vaza para a próxima. Toda cena ganha o tutorial guiado (cursor + balão): o do componente, o da tela
 * (`tutorial:`) ou, na falta dos dois, um passo que aponta o botão de ação com o texto de `acao:`.
 */
@Component({
  selector: 'td-visual',
  imports: [NgComponentOutlet, Guia],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'vz-host', '[class.vz-aguarda]': '!interagiu()', '(pointerdown)': 'marcar()', '(keydown)': 'marcar()' },
  template: `
    @if (erro()) {
      <p class="callout callout-warn" role="alert">Não foi possível abrir esta demonstração. Use o modo leitura ou tente de novo.</p>
    } @else if (tipo(); as c) {
      <div class="vz-topo">
        @if (faixa() && !interagiu()) {
          <p class="vz-suavez" role="note"><span class="vz-suavez-ic" aria-hidden="true"></span><span><b>Sua vez:</b> {{ acao() }}</span></p>
        }
        @if (passos().length > 0) {
          <td-vz-guia class="vz-guia" [raiz]="raiz" [passos]="passos()" [chave]="chave()" />
        }
      </div>
      @for (v of [visual()]; track v) {
        <ng-container *ngComponentOutlet="c; inputs: { dados: v }" />
      }
    } @else {
      <div class="skel vz-skel" aria-label="Carregando a demonstração"></div>
    }
  `,
})
export class Visual {
  readonly visual = input.required<VisualTela>();
  /** false: quem usa a cena desenha a faixa "Sua vez" em outro lugar (o player a põe abaixo do texto). */
  readonly faixa = input(true);
  /** Primeiro toque ou tecla na cena. */
  readonly tocou = output<void>();
  /** true enquanto a cena tem um exercício por terminar (o player trava o "Continuar"). */
  readonly pendencia = output<boolean>();

  protected readonly raiz = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly carregado = signal<{ nome: string; tipo: Type<unknown> } | null>(null);
  private readonly saida = viewChild(NgComponentOutlet);
  /** Instância da cena desenhada (para ler os passos do tutorial que ela expõe). */
  private readonly cena = signal<CenaComGuia | null>(null);
  protected readonly erro = signal(false);
  /** Até o primeiro toque na cena, a faixa "Sua vez" diz o que fazer e os botões de ação pulsam. */
  protected readonly interagiu = signal(false);
  protected readonly acao = computed(() => acaoDaCena(this.visual()));

  /** Passos do tutorial: os da tela (tutorial:), senão os do componente, senão o roteiro (comum/guias.ts), senão o passo padrão. */
  protected readonly passos = computed<readonly PassoGuia[]>(() => {
    const t = campo(this.visual(), 'tutorial');
    if (t === false) return [];
    if (Array.isArray(t) && t.length > 0) return t as PassoGuia[];
    const proprios = this.cena()?.passosGuia?.();
    if (proprios && proprios.length > 0) return proprios;
    const roteiro = this.roteiro();
    if (roteiro && roteiro.passos.length > 0) return roteiro.passos;
    return [{ alvo: ACAO, clicar: true, texto: acaoSemPonto(this.acao()) }];
  });

  private readonly roteiro = computed(() => roteiroDaCena(this.visual().componente, this.visual() as unknown as Record<string, unknown>));
  /** Exercício da cena ainda por terminar. */
  readonly pendente = computed(() => this.cena()?.exercicioConcluido?.() === false);

  protected readonly chave = computed(() => this.cena()?.chaveGuia?.() || this.roteiro()?.chave || this.visual().componente);

  protected marcar(): void {
    if (this.interagiu()) return;
    this.interagiu.set(true);
    this.tocou.emit();
  }
  protected readonly tipo = computed(() => {
    const c = this.carregado();
    return c && c.nome === this.visual().componente ? c.tipo : null;
  });

  constructor() {
    effect(() => {
      const nome = this.visual().componente;
      this.interagiu.set(false);
      this.cena.set(null);
      const carregar = VISUAIS[nome];
      this.erro.set(!carregar);
      if (!carregar) return;
      carregar().then(
        (tipo) => this.carregado.set({ nome, tipo }),
        () => this.erro.set(true),
      );
    });
    effect(() => this.pendencia.emit(this.pendente()));
    afterRenderEffect(() => {
      const inst = (this.saida()?.componentInstance ?? null) as CenaComGuia | null;
      if (inst !== this.cena()) this.cena.set(inst);
    });
  }
}

/** O que a pessoa precisa fazer na cena (campo acao: da tela), para a faixa "Sua vez". */
export function acaoDaCena(v: VisualTela): string {
  const a = campo(v, 'acao');
  return typeof a === 'string' && a.trim() ? a.trim() : 'toque nos botões em destaque e veja o que acontece.';
}

function campo(v: VisualTela, nome: string): unknown {
  return (v as unknown as Record<string, unknown>)[nome];
}

/** "clique em X." vira "Clique em X." para abrir o balão do tutorial. */
function acaoSemPonto(t: string): string {
  return t.charAt(0).toUpperCase() + t.slice(1);
}
