import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, model, signal } from '@angular/core';
import { Icone } from '../../../shared/icone';
import { Narracao, type ResultadoFala } from './narracao';

/**
 * Controle de uma animação em passos: voltar, tocar/pausar, avançar, recomeçar e a narração do passo atual.
 * A cena decide o que cada passo mostra; aqui só o ritmo. A pessoa controla o tempo: nada avança sozinho sem ela
 * apertar o play.
 *
 * Narração por voz (ver {@link Narracao}): com a voz ligada e o áudio da fala gravado, o passo é falado em vez de
 * escrito, e o play espera a fala terminar para avançar. Sem áudio (ou com a voz desligada no botão de som), a fala
 * aparece como texto e o passo dura o tempo de leitura ({@link tempoDoPasso}). O texto continua no leitor de tela.
 */
@Component({
  selector: 'td-vz-passos',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'vz-passos' },
  template: `
    <div class="vz-passos-barra">
      <button type="button" class="vz-bt" (click)="ir(0)" [disabled]="atual() === 0" aria-label="Recomeçar" title="Recomeçar">
        <td-icone nome="rotate-ccw" [tamanho]="16" />
      </button>
      <button type="button" class="vz-bt" (click)="ir(atual() - 1)" [disabled]="atual() === 0" aria-label="Passo anterior" title="Passo anterior">
        <td-icone nome="skip-back" [tamanho]="16" />
      </button>
      <button type="button" class="vz-bt vz-bt-play" (click)="alternar()" [attr.aria-label]="tocando() ? 'Pausar' : 'Tocar a animação'"
        [title]="tocando() ? 'Pausar' : 'Tocar'">
        <td-icone [nome]="tocando() ? 'pause' : 'play'" [tamanho]="18" />
      </button>
      <button type="button" class="vz-bt" (click)="ir(atual() + 1)" [disabled]="fim()" aria-label="Próximo passo" title="Próximo passo">
        <td-icone nome="skip-forward" [tamanho]="16" />
      </button>
      <div class="vz-pontos" role="group" aria-label="Passos">
        @for (p of pontos(); track p) {
          <button type="button" class="vz-ponto" [class.on]="p === atual()" [class.feito]="p < atual()"
            (click)="ir(p)" [attr.aria-label]="'Passo ' + (p + 1) + ' de ' + total()" [attr.aria-current]="p === atual() ? 'step' : null"></button>
        }
      </div>
      @if (temVoz()) {
        <button type="button" class="vz-bt vz-bt-voz" (click)="alternarVoz()" [class.falando]="falando()"
          [attr.aria-pressed]="vozLigada()" [attr.aria-label]="vozLigada() ? 'Desligar a voz' : 'Ligar a voz'"
          [title]="vozLigada() ? 'Voz ligada (toque para só ler)' : 'Voz desligada (toque para ouvir)'">
          <td-icone [nome]="vozLigada() ? 'volume-2' : 'volume-x'" [tamanho]="16" />
        </button>
      }
      <span class="vz-contador tnum">{{ atual() + 1 }}/{{ total() }}</span>
    </div>
    @if (legenda()) {
      <p class="vz-narracao" aria-live="polite">{{ legenda() }}</p>
    }
  `,
})
export class Passos {
  readonly total = input.required<number>();
  readonly atual = model(0);
  /** Narração do passo atual. */
  readonly legenda = input<string>('');
  /**
   * Tempo mínimo por passo (ms) que a cena pede para a animação dela terminar (ex.: mensagens que viajam).
   * O passo nunca fica menos que o tempo de ler a narração com calma (ver {@link tempoDoPasso}) ou de ouvi-la.
   */
  readonly intervalo = input(0);

  private readonly narracao = inject(Narracao);
  protected readonly vozLigada = this.narracao.ligada;
  protected readonly tocando = signal(false);
  protected readonly falando = signal(false);
  /** A fala do passo atual tem áudio gravado. */
  protected readonly temVoz = signal(false);
  /** A fala do passo está sendo ouvida (o texto continua na tela junto com a voz). */
  protected readonly falada = computed(() => this.vozLigada() && this.temVoz());
  protected readonly fim = computed(() => this.atual() >= this.total() - 1);
  protected readonly pontos = computed(() => Array.from({ length: this.total() }, (_, i) => i));
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** Cada play, pausa ou troca de passo começa uma rodada nova; o que é da rodada velha para sozinho. */
  private rodada = 0;

  constructor() {
    effect(() => {
      const texto = this.legenda();
      this.narracao.indice();
      this.narracao.registrar(texto);
      void this.narracao.url(texto).then((u) => {
        if (texto === this.legenda()) this.temVoz.set(u !== null);
      });
    });
    inject(DestroyRef).onDestroy(() => this.parar());
  }

  protected ir(p: number): void {
    this.parar();
    this.atual.set(Math.max(0, Math.min(this.total() - 1, p)));
    // Com a voz ligada, quem pula de passo ouve o passo novo (sem avançar sozinho).
    if (this.vozLigada()) {
      const r = this.rodada;
      this.timer = setTimeout(() => void this.falar(r), 60);
    }
  }

  protected alternar(): void {
    if (this.tocando()) {
      this.parar();
      return;
    }
    this.parar();
    this.tocando.set(true);
    const r = this.rodada;
    if (this.fim()) {
      // Recomeça: a cena volta ao início (já é movimento) e o passo 1 ganha o tempo dele.
      this.atual.set(0);
      this.timer = setTimeout(() => void this.rodar(r), 60);
      return;
    }
    if (this.falada()) {
      // Com voz, o play começa falando o passo que está na tela.
      void this.rodar(r);
      return;
    }
    // Sem voz, a pessoa já leu o passo atual: o play avança após uma pausa curta, sem esperar o tempo todo do passo.
    this.timer = setTimeout(() => this.avancar(r), ESPERA_DO_PLAY_MS);
  }

  protected alternarVoz(): void {
    const tocava = this.tocando();
    this.parar();
    this.narracao.alternarLigada();
    if (tocava) this.alternar();
  }

  /** Um passo tocando: fala (ou espera o tempo de leitura) e depois avança. */
  private async rodar(r: number): Promise<void> {
    const texto = this.legenda();
    const resultado = await this.falar(r);
    if (r !== this.rodada) return;
    const animacaoRestante = resultado ? this.intervalo() - resultado.duracaoMs - PAUSA_APOS_FALA_MS : 0;
    const espera =
      resultado?.estado === 'fim'
        ? PAUSA_APOS_FALA_MS + Math.min(ESPERA_ANIMACAO_MAX_MS, Math.max(0, animacaoRestante))
        : tempoDoPasso(texto, this.intervalo());
    this.timer = setTimeout(() => {
      if (this.fim()) {
        this.parar();
        return;
      }
      this.avancar(r);
    }, espera);
  }

  private avancar(r: number): void {
    if (r !== this.rodada || !this.tocando()) return;
    this.atual.update((a) => a + 1);
    // A narração do novo passo chega pela cena na próxima detecção de mudanças.
    this.timer = setTimeout(() => void this.rodar(r), 60);
  }

  /** Fala o passo atual, se houver voz para ele. null: não houve fala (sem áudio, voz desligada, falha ou rodada velha). */
  private async falar(r: number): Promise<ResultadoFala | null> {
    if (!this.vozLigada()) return null;
    const url = await this.narracao.url(this.legenda());
    if (!url || r !== this.rodada) return null;
    this.falando.set(true);
    const resultado = await this.narracao.tocar(url, this);
    if (r === this.rodada) this.falando.set(false);
    return resultado.estado === 'erro' ? null : resultado;
  }

  private parar(): void {
    this.rodada++;
    this.tocando.set(false);
    this.falando.set(false);
    this.narracao.parar(this);
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}

/** Pausa entre tocar no play e o primeiro avanço: a pessoa percebe que a cena vai começar. */
export const ESPERA_DO_PLAY_MS = 2000;

/** Mínimo por passo: dá tempo de olhar a cena antes de ler. */
export const PASSO_MINIMO_MS = 5000;

/**
 * Respiro depois da fala antes do próximo passo. Curto, como a pausa de quem explica falando: com voz a cena muda
 * enquanto a pessoa ouve, então uma espera longa a cada passo deixa a narração picada.
 */
export const PAUSA_APOS_FALA_MS = 450;

/**
 * Quanto a cena ainda espera, depois da fala e do respiro, para a animação do passo terminar (o `intervalo` que ela
 * pede). Limitado para uma fala curta ("Marcos clica.") não deixar segundos de silêncio.
 */
export const ESPERA_ANIMACAO_MAX_MS = 900;

/**
 * Tempo de um passo tocando sozinho: o bastante para olhar a cena e ler a narração com calma
 * (~150 palavras por minuto, mais 2,5 s para ver o que mudou), nunca menos que {@link PASSO_MINIMO_MS}
 * nem que o tempo que a animação da cena pede.
 */
export function tempoDoPasso(legenda: string, minimoDaCena = 0): number {
  const palavras = legenda.trim() ? legenda.trim().split(/\s+/).length : 0;
  return Math.max(PASSO_MINIMO_MS, minimoDaCena, 2500 + palavras * 400);
}
