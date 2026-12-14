import { HttpClient, HttpErrorResponse, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, linkedSignal, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { AtividadeEstado, Avanco, CursoPlayer, Resposta, TelaConteudo } from '../../core/api/tipos';
import { Atividade } from '../../core/atividade';
import { type Bloco, type ConteudoTela, urlMidia } from '../../core/conteudo';
import { ModoAulaService } from '../../core/modo-aula';
import { Blocos } from '../../shared/blocos';
import { Icone } from '../../shared/icone';
import { Video } from '../../shared/video';
import { Simulacao } from '../simulacao/simulacao';
import { Visual, acaoDaCena } from '../visuais/visual';
import { Atividade as AtividadeTela } from './atividade';
import { CenaFixa } from './cena-fixa';

/**
 * Player em modo foco (fora do shell), pensado primeiro para o celular. Retoma de onde a pessoa parou; não deixa
 * pular telas (o servidor também não). Vídeo exige o mínimo assistido; questão exige resposta, corrigida no servidor.
 */
@Component({
  selector: 'td-player',
  imports: [RouterLink, Blocos, Icone, Video, Simulacao, AtividadeTela, Visual, CenaFixa],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'atalho($event)' },
  template: `
    <div class="focus-shell pl">
      <header class="focus-top pl-top">
        <a class="btn btn-ghost btn-icon" [routerLink]="voltarPara()" aria-label="Sair do curso" title="Sair do curso">
          <td-icone nome="x" />
        </a>
        <div class="pl-top-mid">
          @if (curso.hasValue()) {
            @let c = curso.value();
            <span class="pl-top-title t-13 ink-2">{{ c.titulo }}</span>
            <div class="meter pl-meter" role="progressbar" aria-valuemin="0" [attr.aria-valuemax]="etapa().total"
              [attr.aria-valuenow]="etapa().posicao" [attr.aria-label]="'Tela ' + etapa().posicao + ' de ' + etapa().total + ' da etapa'">
              <i [style.width.%]="(etapa().posicao / etapa().total) * 100"></i>
            </div>
          }
        </div>
        <div class="pl-top-r t-13 ink-3 tnum">
          <div class="pl-modo" role="group" aria-label="Como estudar">
            <button type="button" [attr.aria-pressed]="modo() === 'visual'" (click)="modoAula.definir('visual')" title="Modo visual: cenas, animações e simuladores">
              <td-icone nome="eye" [tamanho]="15" /><span>Visual</span>
            </button>
            <button type="button" [attr.aria-pressed]="modo() === 'leitura'" (click)="modoAula.definir('leitura')" title="Modo leitura: o mesmo conteúdo em texto">
              <td-icone nome="book-open" [tamanho]="15" /><span>Leitura</span>
            </button>
          </div>
          @if (curso.hasValue()) { <span class="hide-sm pl-etapa">{{ etapa().posicao }}/{{ etapa().total }}</span> }
        </div>
      </header>

      <main class="focus-body pl-body" id="view">
        <div class="pl-stage">
          @if (curso.error()) {
            <h1 class="pl-title">Curso não encontrado</h1>
            <p class="pl-detail">Ele pode não estar mais atribuído a você.</p>
            <a class="btn mt-24" routerLink="/inicio">Voltar para Hoje</a>
          } @else if (tela.hasValue()) {
            @let t = tela.value();
            @let ct = conteudo();
            <article class="pl-screen" [attr.data-tipo]="t.tipo" [attr.data-visual]="ct.visual && modo() === 'visual' ? '' : null">
              <header class="pl-cab">
                <span class="eyebrow">{{ t.modulo }}</span>
                <h1 class="pl-title" tabindex="-1" #titulo>{{ t.titulo }}</h1>
              </header>

              @switch (t.tipo) {
                @case ('Video') {
                  @if (ct.video) {
                    <td-video class="pl-figure" [video]="ct.video" [titulo]="t.titulo" (progresso)="assistiu($event)" />
                  }
                  @if (t.minimoAssistido && !t.vista) {
                    <p class="t-13 ink-3 mt-8">
                      Assista pelo menos {{ t.minimoAssistido }}% para continuar.
                      @if (assistido() > 0) { Você já viu {{ assistido() }}%. }
                    </p>
                  }
                }
                @case ('Imagem') {
                  @if (ct.imagem; as img) {
                    <figure class="pl-figure">
                      <img class="pl-img" [src]="midia(img.midia)" [alt]="img.alt" decoding="async" />
                      @if (img.legenda) { <figcaption class="t-13 ink-3 mt-8">{{ img.legenda }}</figcaption> }
                    </figure>
                  }
                }
                @case ('Documento') {
                  @if (ct.documento; as d) {
                    <a class="pl-doc" [href]="midia(d.midia)" [attr.download]="d.nome">
                      <td-icone nome="file-text" [tamanho]="28" />
                      <span class="grow"><span class="pl-doc-nome">{{ d.nome }}</span><span class="t-12 ink-3">PDF · {{ tamanho(d.tamanho) }}</span></span>
                      <td-icone nome="download" />
                    </a>
                  }
                }
              }

              @if (ct.visual && modo() === 'visual') {
                <!-- Modo visual: a cena ensina; o texto fora de :::leitura complementa. No computador, a cena fica
                     na coluna da direita e acompanha a rolagem do texto; o "Sua vez" fica logo acima dela. -->
                <div class="pl-cena" tdCenaFixa>
                  @if (cenaTocada() !== ct.visual) {
                    <!-- Regra: ação do aluno sempre sinalizada, colada na cena. -->
                    <p class="vz-suavez pl-suavez" role="note"><span class="vz-suavez-ic" aria-hidden="true"></span><span><b>Sua vez:</b> {{ acaoDaCena(ct.visual) }}</span></p>
                  }
                  <td-visual class="pl-visual" [visual]="ct.visual" [faixa]="false" (tocou)="cenaTocada.set(ct.visual)" (pendencia)="cenaPendente.set($event)" />
                </div>
              }

              @if (blocosVisiveis().length) {
                <td-blocos class="pl-texto" [blocos]="blocosVisiveis()" [cursoId]="cursoId()" />
              }


              @if (ct.visual && modo() === 'leitura') {
                <div class="pl-demo">
                  @if (demoAberta()) {
                    <td-visual class="pl-visual" [visual]="ct.visual" />
                  } @else {
                    <button type="button" class="btn btn-quiet pl-demo-bt" (click)="demoAberta.set(true)">
                      <td-icone nome="eye" [tamanho]="16" />Ver a demonstração
                    </button>
                  }
                </div>
              }

              @if (t.tipo === 'Simulacao' && ct.simulacao) {
                <td-simulacao [cursoId]="cursoId()" [tela]="t.ordem" [sim]="ct.simulacao" [jaAprovada]="simulacaoAprovada()" (aprovada)="simulacaoAprovada.set(true)" />
                @if (simulacaoAprovada() && !t.vista) {
                  <p class="pl-result is-ok mt-16" role="status"><td-icone nome="check-circle" /><span>Simulação aprovada. Pode continuar.</span></p>
                }
              }

              @if (t.tipo === 'Atividade' && ct.atividade) {
                <td-atividade #ativ class="mt-24" [cursoId]="cursoId()" [ordemTela]="t.ordem" [atividade]="ct.atividade"
                  [estadoInicial]="t.atividade" (mudou)="atividadeEstado.set($event)" />
              }

              @if (t.tipo === 'Questao' && ct.alternativas) {
                <div class="pl-opts mt-24" role="radiogroup" [attr.aria-label]="t.titulo">
                  @for (a of ct.alternativas; track a.id) {
                    @let ex = explicacao(a.id);
                    <button type="button" class="pl-opt" role="radio"
                      [attr.aria-checked]="escolha() === a.id"
                      [attr.aria-disabled]="respondida() ? 'true' : null"
                      [class.is-sel]="escolha() === a.id && !respondida()"
                      [class.is-correct]="respondida() && ex?.correta"
                      [class.is-wrong]="respondida() && !ex?.correta && resposta()?.alternativa === a.id"
                      (click)="escolher(a.id)">
                      <span class="pl-radio" aria-hidden="true">
                        @if (respondida() && ex?.correta) { <td-icone nome="check" [tamanho]="12" /> }
                        @if (respondida() && !ex?.correta && resposta()?.alternativa === a.id) { <td-icone nome="x" [tamanho]="12" /> }
                      </span>
                      <span>{{ a.texto }}</span>
                    </button>
                    @if (respondida() && ex?.explicacao && (ex?.correta || resposta()?.alternativa === a.id)) {
                      <p class="pl-fb-txt">{{ ex?.explicacao }}</p>
                    }
                  }
                </div>
                @if (resposta(); as r) {
                  <div class="pl-result" [class.is-ok]="r.correta" [class.is-bad]="!r.correta" role="status">
                    <td-icone [nome]="r.correta ? 'check-circle' : 'info'" />
                    <span>{{ r.correta ? 'Isso mesmo!' : 'Não foi dessa vez. Veja a explicação e siga em frente.' }}</span>
                  </div>
                }
              }
            </article>
          } @else if (tela.error()) {
            <p class="callout callout-risk">Não foi possível abrir esta tela. Tente de novo.</p>
          } @else {
            <div class="skel skel-bloco"></div>
          }

          @if (erro(); as e) { <p class="callout callout-warn mt-16" role="alert">{{ e }}</p> }
          @if (cursoAtualizado()) {
            <p class="callout callout-info mt-16" role="status">Este curso foi atualizado enquanto você estudava, e o seu progresso passou para a versão nova. Você continua da tela {{ ordem() }}.</p>
          }
        </div>
      </main>

      @if (curso.hasValue() && tela.hasValue()) {
        <footer class="pl-foot">
          <div class="pl-foot-in">
            <button type="button" class="btn btn-ghost" (click)="anterior()" [disabled]="ordem() <= 1 || ocupado()">
              <td-icone nome="arrow-left" [tamanho]="16" /><span class="hide-sm">Anterior</span>
            </button>
            <span class="grow"></span>
            @if (tela.value().tipo === 'Atividade' && !atividadeResolvida() && atividadeTela(); as at) {
              <button type="button" class="btn btn-primary btn-lg" (click)="at.verificar()" [disabled]="!at.pronta() || at.ocupado()" data-acao="verificar">
                Verificar
              </button>
            } @else if (tela.value().tipo === 'Questao' && !respondida()) {
              <button type="button" class="btn btn-primary btn-lg" (click)="responder()" [disabled]="!escolha() || ocupado()" data-acao="responder">
                Responder
              </button>
            } @else {
              @if (travadoPelaCena()) {
                <span class="pl-trava" role="status"><td-icone nome="lock" [tamanho]="14" /> Termine o exercício da cena para continuar</span>
              }
              <button type="button" class="btn btn-primary btn-lg" (click)="concluir()" [disabled]="!podeAvancar() || ocupado()" data-acao="avancar">
                {{ ultima() ? (curso.value().exigeProva ? 'Ir para a prova' : 'Concluir curso') : 'Continuar' }}<td-icone nome="arrow-right" [tamanho]="16" />
              </button>
            }
          </div>
        </footer>
      }
    </div>
  `,
})
export default class Player {
  /** Parâmetro de rota :cursoId. */
  readonly cursoId = input.required<string>();
  /** Query string ?revisar=N (opcional): abre direto nessa tela. */
  readonly revisar = input<string | undefined>();

  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly atividade = inject(Atividade);
  private readonly tituloEl = viewChild<ElementRef<HTMLElement>>('titulo');
  protected readonly atividadeTela = viewChild<AtividadeTela>('ativ');

  protected readonly curso = httpResource<CursoPlayer>(() => `/api/v1/aprendizagem/cursos/${encodeURIComponent(this.cursoId())}`);

  /** Tela aberta. Começa onde a pessoa parou (telaAtual do servidor). */
  protected readonly ordem = linkedSignal<number>(() => {
    if (!this.curso.hasValue()) return 0;
    // ?revisar=N: "Revisar" vindo da prova (o servidor só abre telas já liberadas).
    const pedida = Number(this.revisar());
    return Number.isInteger(pedida) && pedida >= 1 && pedida <= this.curso.value().telas.length ? pedida : Math.max(1, this.curso.value().telaAtual);
  });

  protected readonly tela = httpResource<TelaConteudo>(() =>
    this.ordem() > 0 ? `/api/v1/aprendizagem/cursos/${encodeURIComponent(this.cursoId())}/telas/${this.ordem()}` : undefined,
  );

  protected readonly conteudo = computed<ConteudoTela>(() => (this.tela.hasValue() ? (this.tela.value().conteudo as ConteudoTela) : {}));

  protected readonly modoAula = inject(ModoAulaService);
  protected readonly modo = this.modoAula.modo;
  /** Modo leitura: a cena da tela, aberta sob demanda. Fecha ao trocar de tela. */
  protected readonly demoAberta = linkedSignal<number, boolean>({ source: this.ordem, computation: () => false });
  /** Cena já tocada nesta etapa: some a faixa "Sua vez" (volta ao trocar de etapa). */
  protected readonly cenaTocada = linkedSignal<number, unknown>({ source: this.ordem, computation: () => null });
  /** A cena da tela tem exercício por terminar: o "Continuar" espera (regra: não avança antes de terminar). */
  protected readonly cenaPendente = linkedSignal<number, boolean>({ source: this.ordem, computation: () => false });
  protected readonly travadoPelaCena = computed(() => this.modo() === 'visual' && this.cenaPendente() && !(this.tela.hasValue() && this.tela.value().vista));
  protected readonly acaoDaCena = acaoDaCena;

  /**
   * No modo visual, o texto de :::leitura sai (a cena mostra o mesmo); no modo leitura, tudo aparece.
   * Telas sem visual: iguais nos dois modos.
   */
  protected readonly blocosVisiveis = computed<readonly Bloco[]>(() => {
    const ct = this.conteudo();
    const blocos = ct.blocos ?? [];
    return ct.visual && this.modo() === 'visual' ? blocos.filter((b) => !(b.tipo === 'caixa' && b.estilo === 'leitura')) : blocos;
  });

  /** Resposta da questão: a que já veio do servidor (tela revisitada) ou a que a pessoa acabou de dar. */
  protected readonly resposta = linkedSignal<Resposta | null>(() => (this.tela.hasValue() ? this.tela.value().resposta : null));
  protected readonly respondida = computed(() => this.resposta() !== null);
  protected readonly escolha = linkedSignal<string | null>(() => this.resposta()?.alternativa ?? null);
  /** Maior % do vídeo assistida nesta tela; zera ao trocar de tela. */
  /** Simulação da tela aprovada (do servidor ou da entrega que a pessoa acabou de fazer). */
  protected readonly simulacaoAprovada = linkedSignal<boolean>(() => (this.tela.hasValue() ? this.tela.value().simulacaoAprovada : false));
  /** Atividade: estado do servidor (tela revisitada) ou da última tentativa. */
  protected readonly atividadeEstado = linkedSignal<AtividadeEstado | null>(() => (this.tela.hasValue() ? (this.tela.value().atividade ?? null) : null));
  protected readonly atividadeResolvida = computed(() => this.atividadeEstado()?.resolvida === true);
  protected readonly assistido = linkedSignal<number, number>({ source: this.ordem, computation: () => 0 });

  protected readonly ocupado = signal(false);
  protected readonly erro = linkedSignal<number, string | null>({ source: this.ordem, computation: () => null });
  /** O curso mudou enquanto a pessoa estudava: o player voltou para a tela em que ela está no servidor. */
  protected readonly cursoAtualizado = signal(false);

  /** Posição na etapa (módulo) atual: o contador e a barra contam as telas da etapa, como a lista do curso mostra. */
  protected readonly etapa = computed(() => {
    const telas = this.curso.hasValue() ? this.curso.value().telas : [];
    const atual = telas.find((t) => t.ordem === this.ordem());
    if (!atual) return { posicao: this.ordem(), total: Math.max(telas.length, 1) };
    const daEtapa = telas.filter((t) => t.modulo === atual.modulo);
    return { posicao: daEtapa.filter((t) => t.ordem <= atual.ordem).length, total: daEtapa.length };
  });
  protected readonly ultima = computed(() => this.curso.hasValue() && this.ordem() >= this.curso.value().telas.length);
  protected readonly voltarPara = computed(() => (this.curso.hasValue() ? ['/trilhas', this.curso.value().trilhaId] : ['/inicio']));

  protected readonly podeAvancar = computed(() => {
    if (!this.tela.hasValue()) return false;
    const t = this.tela.value();
    if (t.vista) return true;
    if (this.travadoPelaCena()) return false;
    if (t.tipo === 'Questao') return this.respondida();
    if (t.tipo === 'Simulacao') return this.simulacaoAprovada();
    if (t.tipo === 'Atividade') return this.atividadeResolvida();
    if (t.tipo === 'Video' && t.minimoAssistido) return this.assistido() >= t.minimoAssistido;
    return true;
  });

  constructor() {
    this.atividade.iniciar();
    effect(() => this.atividade.cursoAtual.set(this.curso.hasValue() ? this.curso.value().cursoId : null));
    inject(DestroyRef).onDestroy(() => this.atividade.cursoAtual.set(null));

    // Leitor de tela e teclado: ao trocar de tela, o foco vai para o título novo.
    effect(() => {
      if (this.tela.hasValue()) queueMicrotask(() => this.tituloEl()?.nativeElement.focus({ preventScroll: true }));
    });
  }

  protected midia(hash: string): string {
    return urlMidia(this.cursoId(), hash);
  }

  protected tamanho(bytes: number): string {
    return bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  protected explicacao(id: string) {
    return this.resposta()?.explicacoes.find((e) => e.alternativa === id);
  }

  protected assistiu(pct: number): void {
    this.atividade.interagiu();
    if (pct > this.assistido()) this.assistido.set(pct);
  }

  protected escolher(id: string): void {
    if (!this.respondida()) this.escolha.set(id);
  }

  protected async responder(): Promise<void> {
    const alternativa = this.escolha();
    if (!alternativa) return;
    await this.executar(async () => {
      const r = await firstValueFrom(
        this.http.post<Resposta>(this.urlTela('responder'), { alternativa }),
      );
      this.resposta.set(r);
    });
  }

  protected async concluir(): Promise<void> {
    if (!this.podeAvancar()) return;
    await this.executar(async () => {
      const t = this.tela.value()!;
      const a = await firstValueFrom(
        this.http.post<Avanco>(this.urlTela('concluir'), { percentualAssistido: t.tipo === 'Video' ? this.assistido() : null }),
      );
      if (a.provaPendente) {
        await this.router.navigate(['/aprender', this.cursoId(), 'prova']);
        return;
      }
      if (a.cursoConcluido || (this.ultima() && a.proxima === null)) {
        await this.router.navigate(['/aprender', this.cursoId(), 'conclusao']);
        return;
      }
      this.irPara(a.proxima ?? this.ordem() + 1);
    });
  }

  protected anterior(): void {
    if (this.ordem() > 1) this.irPara(this.ordem() - 1);
  }

  protected atalho(e: KeyboardEvent): void {
    const alvo = e.target as HTMLElement | null;
    if (alvo?.closest('input, textarea, select, [contenteditable], td-visual')) return;
    if (e.key === 'ArrowLeft' && !this.ocupado()) this.anterior();
  }

  private irPara(ordem: number): void {
    this.ordem.set(ordem);
    window.scrollTo({ top: 0 });
  }

  private urlTela(acao: 'responder' | 'concluir'): string {
    return `/api/v1/aprendizagem/cursos/${encodeURIComponent(this.cursoId())}/telas/${this.ordem()}/${acao}`;
  }

  private async executar(acao: () => Promise<void>): Promise<void> {
    this.ocupado.set(true);
    this.erro.set(null);
    try {
      await acao();
    } catch (e) {
      const problema = e instanceof HttpErrorResponse ? (e.error as { detail?: string; title?: string } | null) : null;
      // A tela deixou de valer para o servidor (o curso ganhou versão nova e o progresso migrou, ou outra aba andou):
      // em vez do erro cru, recarrega o curso e leva a pessoa para onde ela está de fato.
      if (e instanceof HttpErrorResponse && e.status === 409 && problema?.title === 'Tela ainda não liberada') {
        this.cursoAtualizado.set(true);
        this.curso.reload();
        return;
      }
      const detalhe = problema?.detail;
      this.erro.set(detalhe ?? 'Não foi possível salvar agora. Verifique a conexão e tente de novo.');
    } finally {
      this.ocupado.set(false);
    }
  }
}
