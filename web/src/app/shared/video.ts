import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output } from '@angular/core';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import { type VideoConteudo, urlEmbed } from '../core/conteudo';

const ORIGEM_YOUTUBE = 'https://www.youtube-nocookie.com';
const ORIGEM_VIMEO = 'https://player.vimeo.com';

/**
 * Vídeo incorporado (YouTube sem cookies ou Vimeo) que mede quanto foi assistido pela API de mensagens de cada
 * player, sem carregar scripts de terceiros na página. Emite a maior porcentagem alcançada.
 * Quem decide se pode avançar é o servidor (mínimo assistido da tela).
 */
@Component({
  selector: 'td-video',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pl-video">
      <iframe #frame [src]="src()" [title]="titulo()" (load)="conectar(frame)"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen
        referrerpolicy="strict-origin-when-cross-origin"></iframe>
    </div>
  `,
})
export class Video {
  readonly video = input.required<VideoConteudo>();
  readonly titulo = input('Vídeo');
  /** Maior porcentagem assistida até agora (0 a 100). */
  readonly progresso = output<number>();

  private readonly sanitizer = inject(DomSanitizer);
  private maximo = 0;
  private frame: HTMLIFrameElement | null = null;
  private intervalo: ReturnType<typeof setInterval> | null = null;

  // Revisão de segurança (PLANO-TECNICO 3.8): a URL nunca vem de texto livre. urlEmbed só monta endereços fixos do
  // youtube-nocookie.com e do player.vimeo.com com ids no formato de cada provedor (senão about:blank), e a CSP
  // (frame-src) só permite essas duas origens. Iframe de recurso exige SafeResourceUrl.
  protected readonly src = computed<SafeResourceUrl>(() =>
    // eslint-disable-next-line no-restricted-syntax -- revisado: ver comentário acima
    this.sanitizer.bypassSecurityTrustResourceUrl(urlEmbed(this.video(), location.origin)),
  );

  constructor() {
    const ouvir = (e: MessageEvent) => this.receber(e);
    window.addEventListener('message', ouvir);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('message', ouvir);
      this.pararTentativas();
    });
  }

  protected conectar(frame: HTMLIFrameElement): void {
    this.frame = frame;
    this.pararTentativas();
    if (this.video().provedor === 'youtube') {
      // O player do YouTube só manda "infoDelivery" (tempo e duração) depois de receber "listening".
      const pedir = () => this.enviar(ORIGEM_YOUTUBE, { event: 'listening', id: 1, channel: 'widget' });
      pedir();
      let tentativas = 0;
      this.intervalo = setInterval(() => (++tentativas > 10 ? this.pararTentativas() : pedir()), 1000);
    } else {
      this.enviar(ORIGEM_VIMEO, { method: 'addEventListener', value: 'timeupdate' });
      this.enviar(ORIGEM_VIMEO, { method: 'addEventListener', value: 'finish' });
    }
  }

  private pararTentativas(): void {
    if (this.intervalo) {
      clearInterval(this.intervalo);
      this.intervalo = null;
    }
  }

  private enviar(origem: string, msg: object): void {
    this.frame?.contentWindow?.postMessage(JSON.stringify(msg), origem);
  }

  private receber(e: MessageEvent): void {
    if (!this.frame || e.source !== this.frame.contentWindow) return;
    let dados: unknown;
    try {
      dados = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
    } catch {
      return;
    }
    if (!dados || typeof dados !== 'object') return;
    const d = dados as Record<string, unknown>;
    let pct: number | null = null;

    if (e.origin === ORIGEM_YOUTUBE && d['event'] === 'infoDelivery') {
      this.pararTentativas();
      const info = (d['info'] ?? {}) as Record<string, unknown>;
      const atual = Number(info['currentTime']);
      const total = Number(info['duration']);
      if (total > 0 && Number.isFinite(atual)) pct = (atual / total) * 100;
      if (info['playerState'] === 0) pct = 100; // terminou
    } else if (e.origin === ORIGEM_VIMEO) {
      if (d['event'] === 'ready') this.conectar(this.frame);
      if (d['event'] === 'timeupdate') pct = Number(((d['data'] ?? {}) as Record<string, unknown>)['percent']) * 100;
      if (d['event'] === 'finish') pct = 100;
    }

    if (pct === null || !Number.isFinite(pct)) return;
    const v = Math.min(100, Math.max(0, Math.round(pct)));
    // Só cresce: voltar o vídeo não reduz o que já foi assistido.
    if (v > this.maximo) {
      this.maximo = v;
      this.progresso.emit(v);
    }
  }
}
