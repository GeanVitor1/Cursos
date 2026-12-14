import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { DecisaoCorrigida, Dica, ItemResultado, ModoSimulacao, ResultadoSimulacao, VerificacaoMarcacao } from '../../core/api/tipos';
import { type ClasseSimulacao, type SimulacaoPublica, urlMidia } from '../../core/conteudo';
import { Icone } from '../../shared/icone';
import { Cena } from './cena';

type Estado = 'nova' | 'ok' | 'erro';

interface Marca {
  readonly n: number;
  readonly x: number;
  readonly y: number;
  /** Largura e altura (região arrastada); 0 = ponto. */
  readonly l: number;
  readonly a: number;
  readonly classe: string | null;
  readonly estado: Estado;
  readonly msg?: string;
  readonly ponto?: string | null;
}

/** Padrões de teste do cenário "monitor" (mesma lista do validador). */
const PADROES_MONITOR: readonly { id: string; titulo: string; cor: string }[] = [
  { id: 'branco', titulo: 'Branco', cor: '#ffffff' },
  { id: 'preto', titulo: 'Preto', cor: '#000000' },
  { id: 'vermelho', titulo: 'Vermelho', cor: '#ff0000' },
  { id: 'verde', titulo: 'Verde', cor: '#00ff00' },
  { id: 'azul', titulo: 'Azul', cor: '#0000ff' },
  { id: 'cinza', titulo: 'Cinza 50%', cor: '#808080' },
  { id: 'gradiente', titulo: 'Gradiente', cor: 'linear-gradient(90deg,#000,#fff)' },
  { id: 'grade', titulo: 'Grade', cor: 'repeating-linear-gradient(90deg,#ddd 0 1px,#000 1px 6px)' },
];

const CONFIANCAS = ['Tenho certeza', 'Acho que sei', 'Não tenho certeza'];
const DIAMETRO_LUPA = 170;
const MAX_MARCAS = 60;

/**
 * Motor de inspeção genérico (Fase 3), portado do protótipo: a pessoa marca o que parece errado, classifica cada
 * marcação, decide o destino da peça (ação e porquê) e recebe o resultado ponto a ponto. Modo guiado: retorno a
 * cada marcação e dicas. Modo avaliação: sem ajuda, resultado só no fim. Toda correção é feita no servidor: o
 * navegador nunca recebe as posições dos defeitos.
 */
@Component({
  selector: 'td-simulacao',
  imports: [Cena, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ins', '[class.ins-k-monitor]': "sim().palco.cenario === 'monitor'" },
  template: `
    @let s = sim();
    @let p = s.palco;
    @if (modo() === null) {
      <section class="ins-intro">
        @if (s.subtitulo) { <p class="t-14 ink-2">{{ s.subtitulo }}</p> }
        <ul class="ins-intro-l t-14">
          <li><td-icone nome="target" [tamanho]="16" />{{ s.totalDefeitos }} {{ s.totalDefeitos === 1 ? 'defeito' : 'defeitos' }} para encontrar, entre pontos que só parecem errados.</li>
          <li><td-icone nome="clock" [tamanho]="16" />Cerca de {{ s.minutos }} minutos. Para passar: {{ s.notaMinima }}%.</li>
          @if (jaAprovada()) { <li><td-icone nome="check-circle" [tamanho]="16" />Você já foi aprovado nesta simulação. Pode praticar de novo.</li> }
        </ul>
        <div class="ins-modos">
          <button type="button" class="ins-modo" (click)="comecar('Guiado')" data-acao="modo-guiado">
            <span class="ins-modo-t"><td-icone nome="lightbulb" [tamanho]="18" />Guiado</span>
            <span class="t-13 ink-2">Retorno a cada marcação e dicas quando travar. Bom para aprender.</span>
          </button>
          <button type="button" class="ins-modo" (click)="comecar('Avaliacao')" data-acao="modo-avaliacao">
            <span class="ins-modo-t"><td-icone nome="clipboard-check" [tamanho]="18" />Avaliação</span>
            <span class="t-13 ink-2">Sem ajuda, como na linha. O resultado aparece no final.</span>
          </button>
        </div>
      </section>
    } @else {
      <div class="ins-tools">
        <span class="ins-modebadge" [class.is-guiado]="modo() === 'Guiado'">{{ modo() === 'Guiado' ? 'Modo guiado' : 'Modo avaliação' }}</span>
        @if (fase() === 'inspecionar') {
          <div class="ins-zoom" role="group" aria-label="Lupa">
            <button type="button" class="btn btn-sm" [class.is-on]="lupaLigada()" (click)="lupaLigada.set(!lupaLigada())" [attr.aria-pressed]="lupaLigada()">
              <td-icone nome="zoom-in" [tamanho]="15" />Lupa
            </button>
            @if (lupaLigada()) {
              @for (z of p.lupa; track z; let i = $index) {
                <button type="button" class="btn btn-sm tnum" [class.is-on]="zoom() === i" (click)="zoom.set(i)" [attr.aria-pressed]="zoom() === i">{{ z }}×</button>
              }
            }
          </div>
          @if (modo() === 'Guiado') {
            <button type="button" class="btn btn-sm ins-hint-b" (click)="pedirDica()" [disabled]="ocupado()"><td-icone nome="lightbulb" [tamanho]="15" />Dica</button>
          }
        }
      </div>

      @if (variantes().length) {
        <div class="ins-pats" role="group" [attr.aria-label]="p.cenario === 'monitor' ? 'Padrão de teste' : 'Vista'">
          @for (v of variantes(); track v.id) {
            <button type="button" class="ins-pat" [class.is-on]="variante() === v.id" [attr.aria-pressed]="variante() === v.id" (click)="trocarVariante(v.id)">
              <span class="ins-sw" [style.background]="v.cor"></span>{{ v.titulo }}
              @if (vistas().has(v.id)) { <td-icone nome="check" [tamanho]="11" /> }
            </button>
          }
        </div>
      }

      <div class="ins-vp" #vp>
        <div class="ins-board" #board [style.aspect-ratio]="p.largura + ' / ' + p.altura"
          [class.is-ativo]="fase() === 'inspecionar'"
          (pointerdown)="apertou($event)" (pointermove)="moveu($event)" (pointerup)="soltou($event)" (pointerleave)="lupa.set(null)"
          role="img" [attr.aria-label]="s.titulo + '. Toque ou clique no que parecer errado.'">
          <td-cena [cenario]="p.cenario" [largura]="p.largura" [altura]="p.altura" [variante]="variante()" [urlImagem]="urlImagem()" [prefixo]="prefixo + 'p-'" />

          @for (m of marcas(); track m.n) {
            @if (m.l > 0) {
              <span class="ins-box" [attr.data-estado]="corMarca(m)"
                [style.left.%]="(m.x / p.largura) * 100" [style.top.%]="(m.y / p.altura) * 100"
                [style.width.%]="(m.l / p.largura) * 100" [style.height.%]="(m.a / p.altura) * 100"></span>
            }
            <button type="button" class="ins-pin" [attr.data-estado]="corMarca(m)" [class.is-sel]="selecionada() === m.n"
              [style.left.%]="((m.x + m.l / 2) / p.largura) * 100" [style.top.%]="((m.y + m.a / 2) / p.altura) * 100"
              (pointerdown)="$event.stopPropagation()" (click)="selecionar(m.n)"
              [attr.aria-label]="'Marcação ' + m.n + (m.classe ? ': ' + tituloClasse(m.classe) : ', sem classificação')">
              <span class="ins-pin-n">{{ m.n }}</span>
            </button>
          }

          @if (arraste(); as d) {
            <span class="ins-drag" [style.left.%]="(d.x / p.largura) * 100" [style.top.%]="(d.y / p.altura) * 100"
              [style.width.%]="(d.l / p.largura) * 100" [style.height.%]="(d.a / p.altura) * 100"></span>
          }

          @if (dica(); as d) {
            <span class="ins-hint-ring" [style.left.%]="(d.x / p.largura) * 100" [style.top.%]="(d.y / p.altura) * 100"
              [style.width.%]="((d.raio * 2) / p.largura) * 100"></span>
          }

          @if (resultado(); as r) {
            @for (it of r.itens; track $index) {
              @if (it.caixa; as c) {
                <span class="ins-rv ins-rv-box" [attr.data-sit]="it.situacao"
                  [style.left.%]="(c[0] / p.largura) * 100" [style.top.%]="(c[1] / p.altura) * 100"
                  [style.width.%]="((c[2] - c[0]) / p.largura) * 100" [style.height.%]="((c[3] - c[1]) / p.altura) * 100"></span>
              } @else {
                <span class="ins-rv" [attr.data-sit]="it.situacao" [style.left.%]="(it.x / p.largura) * 100" [style.top.%]="(it.y / p.altura) * 100"
                  [style.width.%]="((Math.max(it.raio, 10) * 2) / p.largura) * 100"><span class="ins-rv-n">{{ $index + 1 }}</span></span>
              }
            }
          }

          @if (lupa(); as l) {
            <div class="ins-lens" [style.left.px]="l.px" [style.top.px]="l.py" [style.width.px]="diametro" [style.height.px]="diametro">
              <td-cena [cenario]="p.cenario" [largura]="p.largura" [altura]="p.altura" [variante]="variante()" [urlImagem]="urlImagem()"
                [recorte]="l.recorte" [prefixo]="prefixo + 'l-'" />
              <span class="ins-lens-z tnum">{{ p.lupa[zoom()] }}×</span>
            </div>
          }
        </div>
      </div>

      @if (aviso(); as a) { <p class="ins-aviso t-13" role="status">{{ a }}</p> }
      @if (dica(); as d) {
        <div class="callout ins-dica t-14" role="status">
          <td-icone nome="lightbulb" [tamanho]="16" />
          <div>
            {{ d.texto }}
            @if (d.variante && d.variante !== variante()) {
              <button type="button" class="btn btn-sm btn-quiet mt-8" (click)="trocarVariante(d.variante)">Mudar para {{ tituloVariante(d.variante) }}</button>
            }
          </div>
        </div>
      }

      <!-- Classificação da marcação selecionada -->
      @if (fase() === 'inspecionar' && marcaSelecionada(); as m) {
        <section class="ins-classify" aria-labelledby="ins-cl-t">
          <div class="ins-cl-head">
            <h3 class="t-14" id="ins-cl-t">Marcação {{ m.n }}: o que é?</h3>
            <button type="button" class="btn btn-ghost btn-sm" (click)="remover(m.n)"><td-icone nome="trash" [tamanho]="14" />Remover</button>
          </div>
          <div class="ins-cls">
            @for (c of s.classes; track c.id) {
              <button type="button" class="ins-cl" [class.is-sel]="m.classe === c.id" [class.is-aceitavel]="c.aceitavel" (click)="classificar(m, c)" [disabled]="ocupado()">
                {{ c.titulo }}
              </button>
            }
          </div>
          @if (m.msg) {
            <p class="ins-fb t-14" [class.is-ok]="m.estado === 'ok'" [class.is-bad]="m.estado === 'erro'" role="status">{{ m.msg }}</p>
          }
        </section>
      }

      <!-- Lista e critérios (inspeção) -->
      @if (fase() === 'inspecionar') {
        <section class="ins-sheet">
          <div class="ins-counter">
            <span class="t-13 ink-2">Marcações</span>
            <span class="ins-count tnum">{{ marcas().length }}</span>
            @if (modo() === 'Guiado') { <span class="t-13 ink-2 tnum">{{ encontrados().length }} de {{ s.totalDefeitos }} defeitos encontrados</span> }
          </div>
          @if (s.criterios.length) {
            <details class="ins-crit">
              <summary class="t-14">Critérios de aceitação</summary>
              <dl>
                @for (c of s.criterios; track c.classe) { <dt class="t-13">{{ c.titulo }}</dt><dd class="t-13 ink-2">{{ c.texto }}</dd> }
              </dl>
            </details>
          }
          <button type="button" class="btn btn-primary ins-go" (click)="terminarInspecao()" [disabled]="ocupado()" data-acao="terminar-inspecao">
            {{ s.decisao ? 'Terminei a inspeção' : 'Entregar' }}<td-icone nome="arrow-right" [tamanho]="16" />
          </button>
        </section>
      }

      <!-- Decisão -->
      @if (fase() === 'decidir' && s.decisao; as d) {
        <section class="ins-decision">
          <h3 class="ins-dq">{{ d.pergunta }}</h3>
          <div class="ins-dgroup" role="radiogroup" aria-label="Ação">
            <span class="ins-dgh t-13 ink-2">Ação</span>
            @for (o of d.acoes; track o.id) {
              @let ex = explicacaoAcao(o.id);
              <button type="button" class="ins-dopt" role="radio" [attr.aria-checked]="acao() === o.id" [class.is-sel]="acao() === o.id"
                [class.is-ok]="ex?.correta" [class.is-bad]="ex && !ex.correta && acao() === o.id" (click)="escolherAcao(o.id)">
                <span class="ins-radio" aria-hidden="true"></span><span>{{ o.texto }}</span>
              </button>
              @if (ex?.explicacao && (ex?.correta || acao() === o.id)) { <p class="ins-fb t-13">{{ ex?.explicacao }}</p> }
            }
          </div>
          @if (d.porques?.length) {
            <div class="ins-dgroup" role="radiogroup" aria-label="Por quê">
              <span class="ins-dgh t-13 ink-2">Por quê</span>
              @for (o of d.porques!; track o.id) {
                @let ex = explicacaoPorque(o.id);
                <button type="button" class="ins-dopt" role="radio" [attr.aria-checked]="porque() === o.id" [class.is-sel]="porque() === o.id"
                  [class.is-ok]="ex?.correta" [class.is-bad]="ex && !ex.correta && porque() === o.id" (click)="escolherPorque(o.id)">
                  <span class="ins-radio" aria-hidden="true"></span><span>{{ o.texto }}</span>
                </button>
                @if (ex?.explicacao && (ex?.correta || porque() === o.id)) { <p class="ins-fb t-13">{{ ex?.explicacao }}</p> }
              }
            </div>
          }
          <div class="ins-dgroup" role="radiogroup" aria-label="Confiança">
            <span class="ins-dgh t-13 ink-2">Quão seguro você está? (não muda a nota)</span>
            <div class="ins-conf">
              @for (c of confiancas; track $index) {
                <button type="button" class="btn btn-sm" role="radio" [attr.aria-checked]="confianca() === $index" [class.is-on]="confianca() === $index" (click)="confianca.set($index)">{{ c }}</button>
              }
            </div>
          </div>
          <div class="ins-dacts">
            <button type="button" class="btn btn-ghost" (click)="voltarInspecao()" [disabled]="ocupado()"><td-icone nome="arrow-left" [tamanho]="16" />Voltar à inspeção</button>
            @if (modo() === 'Guiado' && !decisaoCorrigida()) {
              <button type="button" class="btn btn-primary" (click)="conferirDecisao()" [disabled]="!decisaoCompleta() || ocupado()">Conferir decisão</button>
            } @else {
              <button type="button" class="btn btn-primary" (click)="entregar()" [disabled]="!decisaoCompleta() || ocupado()" data-acao="entregar-simulacao">
                {{ modo() === 'Guiado' ? 'Ver resultado' : 'Entregar' }}
              </button>
            }
          </div>
        </section>
      }

      <!-- Resultado -->
      @if (fase() === 'resultado' && resultado(); as r) {
        <section class="ins-result" aria-live="polite">
          <div class="ins-res-head" [class.is-ok]="r.aprovada" [class.is-bad]="!r.aprovada">
            <span class="ins-nota tnum">{{ r.nota }}%</span>
            <div>
              <strong>{{ r.aprovada ? 'Aprovado' : 'Ainda não foi desta vez' }}</strong>
              <p class="t-13 ink-2">Para passar: {{ r.notaMinima }}%. {{ r.acertos }} de {{ r.totalDefeitos }} defeitos certos
                @if (r.falsosPositivos) { · {{ r.falsosPositivos }} {{ r.falsosPositivos === 1 ? 'falso positivo' : 'falsos positivos' }} }
              </p>
            </div>
          </div>
          <ol class="ins-res-l">
            @for (it of r.itens; track $index) {
              <li class="ins-res-i" [attr.data-sit]="it.situacao">
                <span class="ins-res-n">{{ $index + 1 }}</span>
                <div>
                  <span class="ins-res-t">{{ it.rotulo }}</span>
                  <span class="ins-res-s t-12">{{ rotuloSituacao(it) }}</span>
                  @if (it.texto) { <p class="t-13 ink-2">{{ it.texto }}</p> }
                </div>
              </li>
            }
          </ol>
          @if (r.decisao; as d) {
            <p class="t-14 mt-8">
              Decisão: ação {{ d.acaoCorreta ? 'certa' : 'errada' }}@if (d.porqueCorreto !== null && d.porqueCorreto !== undefined) {, motivo {{ d.porqueCorreto ? 'certo' : 'errado' }}}.
            </p>
          }
          @if (r.licao) { <blockquote class="ins-licao t-14">{{ r.licao }}</blockquote> }
          <div class="ins-dacts">
            <button type="button" class="btn" (click)="recomecar()"><td-icone nome="rotate-ccw" [tamanho]="16" />Tentar de novo</button>
          </div>
        </section>
      }

      @if (erro(); as e) { <p class="callout callout-warn mt-16" role="alert">{{ e }}</p> }
    }
  `,
})
export class Simulacao {
  readonly cursoId = input.required<string>();
  readonly tela = input.required<number>();
  readonly sim = input.required<SimulacaoPublica>();
  readonly jaAprovada = input(false);
  /** Emitido quando uma entrega é aprovada (libera o "Continuar" do player). */
  readonly aprovada = output<void>();

  private readonly http = inject(HttpClient);
  private readonly board = viewChild<ElementRef<HTMLElement>>('board');

  protected readonly Math = Math;
  protected readonly confiancas = CONFIANCAS;
  protected readonly diametro = DIAMETRO_LUPA;
  /** Ids de gradientes únicos por instância. */
  protected readonly prefixo = `sim${Math.random().toString(36).slice(2, 8)}-`;

  protected readonly modo = signal<ModoSimulacao | null>(null);
  protected readonly fase = signal<'inspecionar' | 'decidir' | 'resultado'>('inspecionar');
  protected readonly marcas = signal<readonly Marca[]>([]);
  protected readonly selecionada = signal<number | null>(null);
  protected readonly variante = signal<string | null>(null);
  protected readonly vistas = signal<ReadonlySet<string>>(new Set());
  protected readonly lupaLigada = signal(true);
  protected readonly zoom = signal(0);
  protected readonly lupa = signal<{ px: number; py: number; recorte: number[] } | null>(null);
  protected readonly arraste = signal<{ x: number; y: number; l: number; a: number } | null>(null);
  protected readonly dica = signal<Dica | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly acao = signal<string | null>(null);
  protected readonly porque = signal<string | null>(null);
  protected readonly confianca = signal<number | null>(null);
  protected readonly decisaoCorrigida = signal<DecisaoCorrigida | null>(null);
  protected readonly resultado = signal<ResultadoSimulacao | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly erro = signal<string | null>(null);

  private proximo = 1;
  private dicas = 0;
  private erros = 0;
  private inicio = Date.now();
  private inicioArraste: { x: number; y: number; cx: number; cy: number } | null = null;

  protected readonly variantes = computed(() => {
    const p = this.sim().palco;
    if (p.cenario === 'monitor') return PADROES_MONITOR;
    return (p.variantes ?? []).map((v) => ({ id: v.id, titulo: v.titulo ?? v.id, cor: v.cor ?? '#888' }));
  });

  protected readonly urlImagem = computed(() => {
    const p = this.sim().palco;
    if (p.cenario) return null;
    const v = p.variantes?.find((x) => x.id === this.variante());
    const hash = v?.imagem || p.imagem;
    return hash ? urlMidia(this.cursoId(), hash) : null;
  });

  protected readonly marcaSelecionada = computed(() => this.marcas().find((m) => m.n === this.selecionada()) ?? null);

  protected readonly encontrados = computed(() =>
    [...new Set(this.marcas().filter((m) => m.estado === 'ok' && m.ponto).map((m) => m.ponto!))],
  );

  protected readonly decisaoCompleta = computed(() => {
    const d = this.sim().decisao;
    return !d || (this.acao() !== null && (!d.porques?.length || this.porque() !== null));
  });

  private readonly classes = computed(() => new Map(this.sim().classes.map((c) => [c.id, c])));

  protected comecar(modo: ModoSimulacao): void {
    this.modo.set(modo);
    this.recomecar();
  }

  protected recomecar(): void {
    this.fase.set('inspecionar');
    this.marcas.set([]);
    this.selecionada.set(null);
    this.dica.set(null);
    this.aviso.set(null);
    this.acao.set(null);
    this.porque.set(null);
    this.confianca.set(null);
    this.decisaoCorrigida.set(null);
    this.resultado.set(null);
    this.erro.set(null);
    this.proximo = 1;
    this.dicas = 0;
    this.erros = 0;
    this.inicio = Date.now();
    const primeira = this.variantes()[0]?.id ?? null;
    this.variante.set(primeira);
    this.vistas.set(new Set(primeira ? [primeira] : []));
  }

  protected trocarVariante(id: string): void {
    this.variante.set(id);
    this.vistas.update((v) => new Set([...v, id]));
  }

  protected tituloVariante(id: string): string {
    return this.variantes().find((v) => v.id === id)?.titulo ?? id;
  }

  protected tituloClasse(id: string): string {
    return this.classes().get(id)?.titulo ?? id;
  }

  /** Cor do pino: guiado mostra certo/errado; avaliação mostra só o que a pessoa marcou. */
  protected corMarca(m: Marca): string {
    if (!m.classe) return 'nova';
    if (this.modo() === 'Guiado') return m.estado === 'ok' ? 'ok' : m.estado === 'erro' ? 'erro' : 'nova';
    return this.classes().get(m.classe)?.aceitavel ? 'aceitavel' : 'defeito';
  }

  // ------------------------------------------------------------------ palco

  protected apertou(e: PointerEvent): void {
    if (this.fase() !== 'inspecionar' || e.button > 0) return;
    const pt = this.paraPalco(e);
    if (!pt) return;
    this.inicioArraste = { ...pt, cx: e.clientX, cy: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  }

  protected moveu(e: PointerEvent): void {
    const pt = this.paraPalco(e);
    if (!pt) return;
    const ini = this.inicioArraste;
    if (ini && this.sim().permitirCaixa && Math.hypot(e.clientX - ini.cx, e.clientY - ini.cy) > 10) {
      this.arraste.set({ x: Math.min(ini.x, pt.x), y: Math.min(ini.y, pt.y), l: Math.abs(pt.x - ini.x), a: Math.abs(pt.y - ini.y) });
    }
    if (this.fase() === 'inspecionar' && this.lupaLigada() && e.pointerType === 'mouse') this.atualizarLupa(e, pt);
    else this.lupa.set(null);
  }

  protected soltou(e: PointerEvent): void {
    const ini = this.inicioArraste;
    this.inicioArraste = null;
    if (!ini || this.fase() !== 'inspecionar') return;
    const caixa = this.arraste();
    this.arraste.set(null);
    if (caixa && caixa.l >= 8 && caixa.a >= 8) this.adicionar(caixa.x, caixa.y, caixa.l, caixa.a);
    else this.adicionar(ini.x, ini.y, 0, 0);
    if (e.pointerType !== 'mouse') this.lupa.set(null);
  }

  private adicionar(x: number, y: number, l: number, a: number): void {
    const area = this.sim().palco.area;
    const cx = x + l / 2;
    const cy = y + a / 2;
    if (area.length === 4 && (cx < area[0] || cx > area[2] || cy < area[1] || cy > area[3])) {
      this.aviso.set(this.sim().palco.foraDaArea);
      return;
    }
    if (this.marcas().length >= MAX_MARCAS) {
      this.aviso.set(`Limite de ${MAX_MARCAS} marcações. Remova alguma para marcar outra.`);
      return;
    }
    this.aviso.set(null);
    const n = this.proximo++;
    this.marcas.update((ms) => [...ms, { n, x: Math.round(x), y: Math.round(y), l: Math.round(l), a: Math.round(a), classe: null, estado: 'nova' }]);
    this.selecionada.set(n);
  }

  private paraPalco(e: PointerEvent): { x: number; y: number } | null {
    const el = this.board()?.nativeElement;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const p = this.sim().palco;
    return {
      x: Math.max(0, Math.min(p.largura, ((e.clientX - r.left) / r.width) * p.largura)),
      y: Math.max(0, Math.min(p.altura, ((e.clientY - r.top) / r.height) * p.altura)),
    };
  }

  private atualizarLupa(e: PointerEvent, pt: { x: number; y: number }): void {
    const el = this.board()!.nativeElement;
    const r = el.getBoundingClientRect();
    const p = this.sim().palco;
    const escala = r.width / p.largura;
    const z = p.lupa[this.zoom()] ?? 2;
    const lado = DIAMETRO_LUPA / (escala * z);
    this.lupa.set({ px: e.clientX - r.left, py: e.clientY - r.top, recorte: [pt.x - lado / 2, pt.y - lado / 2, lado, lado] });
  }

  // ------------------------------------------------------------------ marcações

  protected selecionar(n: number): void {
    this.selecionada.set(this.selecionada() === n ? null : n);
  }

  protected remover(n: number): void {
    this.marcas.update((ms) => ms.filter((m) => m.n !== n));
    this.selecionada.set(null);
  }

  protected async classificar(m: Marca, c: ClasseSimulacao): Promise<void> {
    if (this.modo() !== 'Guiado') {
      this.trocar(m.n, { classe: c.id, estado: 'nova' });
      this.selecionada.set(null);
      return;
    }
    await this.executar(async () => {
      const v = await firstValueFrom(this.http.post<VerificacaoMarcacao>(this.url('verificar'), { x: m.x, y: m.y, l: m.l, a: m.a, classe: c.id }));
      if (v.correta && !v.ponto) {
        // Marcou "aceitável" onde não há nada: certo, e a marcação sai (como no protótipo).
        this.remover(m.n);
        this.aviso.set(v.mensagem);
        return;
      }
      if (!v.correta) this.erros++;
      this.trocar(m.n, { classe: c.id, estado: v.correta ? 'ok' : 'erro', msg: v.mensagem, ponto: v.ponto });
      if (v.correta && v.ponto && this.dica()) this.dica.set(null);
    });
  }

  private trocar(n: number, dados: Partial<Marca>): void {
    this.marcas.update((ms) => ms.map((m) => (m.n === n ? { ...m, ...dados } : m)));
  }

  protected async pedirDica(): Promise<void> {
    await this.executar(async () => {
      const d = await firstValueFrom(this.http.post<Dica | null>(this.url('dica'), { encontrados: this.encontrados() }));
      this.dicas++;
      this.dica.set(d);
      if (!d) this.aviso.set('Você já encontrou todos os defeitos. Agora é decidir.');
    });
  }

  // ------------------------------------------------------------------ decisão e entrega

  protected terminarInspecao(): void {
    const soltas = this.marcas().filter((m) => !m.classe);
    if (soltas.length) {
      this.selecionada.set(soltas[0].n);
      this.aviso.set(soltas.length === 1 ? 'Classifique a marcação aberta (ou remova) antes de terminar.' : `Há ${soltas.length} marcações sem classificação.`);
      return;
    }
    this.selecionada.set(null);
    this.dica.set(null);
    this.lupa.set(null);
    if (this.sim().decisao) this.fase.set('decidir');
    else void this.entregar();
  }

  protected voltarInspecao(): void {
    this.decisaoCorrigida.set(null);
    this.fase.set('inspecionar');
  }

  protected escolherAcao(id: string): void {
    if (this.decisaoCorrigida()) return;
    this.acao.set(id);
  }

  protected escolherPorque(id: string): void {
    if (this.decisaoCorrigida()) return;
    this.porque.set(id);
  }

  protected explicacaoAcao(id: string) {
    return this.decisaoCorrigida()?.acoes.find((o) => o.id === id);
  }

  protected explicacaoPorque(id: string) {
    return this.decisaoCorrigida()?.porques.find((o) => o.id === id);
  }

  protected async conferirDecisao(): Promise<void> {
    await this.executar(async () => {
      this.decisaoCorrigida.set(await firstValueFrom(this.http.post<DecisaoCorrigida>(this.url('decisao'), { acao: this.acao(), porque: this.porque() })));
    });
  }

  protected async entregar(): Promise<void> {
    await this.executar(async () => {
      const r = await firstValueFrom(
        this.http.post<ResultadoSimulacao>(this.url('tentativas'), {
          modo: this.modo(),
          marcacoes: this.marcas().map((m) => ({ x: m.x, y: m.y, l: m.l || null, a: m.a || null, classe: m.classe })),
          acao: this.acao(),
          porque: this.porque(),
          confianca: this.confianca(),
          dicas: this.dicas,
          erros: this.erros,
          duracaoSegundos: Math.round((Date.now() - this.inicio) / 1000),
        }),
      );
      this.resultado.set(r);
      this.fase.set('resultado');
      if (r.aprovada) this.aprovada.emit();
    });
  }

  protected rotuloSituacao(it: ItemResultado): string {
    switch (it.situacao) {
      case 'Acerto': return 'Encontrado e classificado certo';
      case 'TipoTrocado': return `Encontrado, mas classificado como ${this.tituloClasse(it.marcado ?? '')}`;
      case 'NaoEncontrado': return 'Não encontrado';
      case 'FalsoPositivo': return 'Falso positivo';
      default: return 'Aceitável, classificado certo';
    }
  }

  private url(acao: 'verificar' | 'dica' | 'decisao' | 'tentativas'): string {
    return `/api/v1/avaliacao/cursos/${encodeURIComponent(this.cursoId())}/simulacoes/${this.tela()}/${acao}`;
  }

  private async executar(acao: () => Promise<void>): Promise<void> {
    this.ocupado.set(true);
    this.erro.set(null);
    try {
      await acao();
    } catch (e) {
      const detalhe = e instanceof HttpErrorResponse ? (e.error as { detail?: string } | null)?.detail : undefined;
      this.erro.set(detalhe ?? 'Não foi possível falar com o servidor. Verifique a conexão e tente de novo.');
    } finally {
      this.ocupado.set(false);
    }
  }
}
