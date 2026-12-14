import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { AtividadeEstado } from '../../core/api/tipos';
import type { AtividadePublica, ItemAtividade } from '../../core/conteudo';
import { Icone } from '../../shared/icone';

/**
 * Exercício de uma tela de atividade. A pessoa monta a resposta e o servidor corrige (o gabarito nunca vem para o
 * navegador). Cada erro libera uma dica; esgotadas as dicas, o servidor mostra a resposta e a explicação.
 * O botão "Verificar" fica no rodapé do player, que chama {@link verificar}.
 */
@Component({
  selector: 'td-atividade',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'atv' },
  template: `
    @let a = atividade();
    @let travada = resolvida();
    <div class="atv-corpo" [attr.data-formato]="a.formato">
      @switch (a.formato) {
        @case ('escolha') {
          <div class="pl-opts" role="radiogroup" aria-label="Alternativas">
            @for (alt of a.alternativas ?? []; track alt.id) {
              <button type="button" class="pl-opt" role="radio" [attr.aria-checked]="escolha() === alt.id"
                [attr.aria-disabled]="travada ? 'true' : null" [class.is-sel]="escolha() === alt.id" (click)="!travada && escolha.set(alt.id)">
                <span class="pl-radio" aria-hidden="true"></span><span>{{ alt.texto }}</span>
              </button>
            }
          </div>
        }
        @case ('verdadeiro-falso') {
          <div class="atv-vf" role="radiogroup" aria-label="Verdadeiro ou falso">
            @for (op of [true, false]; track op) {
              <button type="button" class="pl-opt" role="radio" [attr.aria-checked]="vf() === op"
                [attr.aria-disabled]="travada ? 'true' : null" [class.is-sel]="vf() === op" (click)="!travada && vf.set(op)">
                <span class="pl-radio" aria-hidden="true"></span><span>{{ op ? 'Verdadeiro' : 'Falso' }}</span>
              </button>
            }
          </div>
        }
        @case ('completar') {
          <div class="pl-code">
            @if (a.linguagem) { <span class="pl-code-lang">{{ a.linguagem.toUpperCase() }}</span> }
            <pre class="atv-completar"><code>@for (p of a.partes ?? []; track $index) {@if (eTexto(p)) {<span>{{ p.texto }}</span>} @else {@let q = comoLacuna(p);<input class="atv-lacuna" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"
              [attr.aria-label]="'Lacuna ' + (q.lacuna + 1)" [style.width.ch]="q.tamanho + 2" [disabled]="travada"
              [value]="lacunas()[q.lacuna] ?? ''" (input)="lacuna(q.lacuna, $event)" (keydown.enter)="verificar()" />}}</code></pre>
          </div>
        }
        @case ('ordenar') {
          <p class="t-13 ink-3">Toque nos blocos na ordem certa. Toque num bloco montado para devolvê-lo.</p>
          <ol class="atv-montagem" aria-label="Sua montagem">
            @for (id of ordem(); track id; let i = $index) {
              <li><button type="button" class="atv-bloco is-posto" [disabled]="travada" (click)="tirar(id)">
                <span class="atv-bloco-n">{{ i + 1 }}</span><span>{{ texto(a.itens, id) }}</span>
              </button></li>
            } @empty {
              <li class="atv-vazio t-13 ink-3">Sua montagem aparece aqui.</li>
            }
          </ol>
          <div class="atv-pool" aria-label="Blocos disponíveis">
            @for (it of soltos(); track it.id) {
              <button type="button" class="atv-bloco" [disabled]="travada" (click)="por(it.id)">{{ it.texto }}</button>
            }
          </div>
        }
        @case ('pares') {
          <p class="t-13 ink-3">Toque num item da esquerda e depois no par dele na direita.</p>
          <div class="atv-pares" [style.--linhas]="linhasPares()">
            <div class="atv-col">
              @for (e of a.esquerda ?? []; track e.id) {
                @let n = numeroPar(e.id);
                <button type="button" class="atv-bloco" [class.is-sel]="esquerdaSel() === e.id" [class.is-posto]="n > 0" [disabled]="travada"
                  [attr.aria-pressed]="esquerdaSel() === e.id" (click)="escolherEsquerda(e.id)">
                  @if (n > 0) { <span class="atv-bloco-n" [attr.data-par]="n">{{ n }}</span> }<span>{{ e.texto }}</span>
                </button>
              }
            </div>
            <div class="atv-col">
              @for (d of a.direita ?? []; track d.id) {
                @let n = numeroDireita(d.id);
                <button type="button" class="atv-bloco" [class.is-posto]="n > 0" [disabled]="travada || !esquerdaSel()" (click)="escolherDireita(d.id)">
                  @if (n > 0) { <span class="atv-bloco-n" [attr.data-par]="n">{{ n }}</span> }<span>{{ d.texto }}</span>
                </button>
              }
            </div>
          </div>
        }
        @case ('escrever') {
          <label class="atv-escrever">
            <span class="sr-only">Sua resposta</span>
            @if (a.linguagem) { <span class="pl-code-lang">{{ a.linguagem.toUpperCase() }}</span> }
            <textarea class="atv-texto" rows="5" autocomplete="off" autocapitalize="off" spellcheck="false" [disabled]="travada"
              [value]="texto_()" (input)="digitar($event)" (keydown)="atalhoTexto($event)"
              placeholder="Escreva aqui"></textarea>
          </label>
          <p class="t-12 ink-3 mt-4">Ctrl + Enter verifica. Maiúsculas e espaços extras não importam.</p>
        }
        @case ('achar-erro') {
          <p class="t-13 ink-3">Toque na linha que está errada.</p>
          <div class="pl-code">
            @if (a.linguagem) { <span class="pl-code-lang">{{ a.linguagem.toUpperCase() }}</span> }
            <div class="atv-linhas" role="radiogroup" aria-label="Linhas do código">
              @for (l of a.linhas ?? []; track $index; let i = $index) {
                <button type="button" class="atv-linha" role="radio" [attr.aria-checked]="linha() === i + 1" [class.is-sel]="linha() === i + 1"
                  [disabled]="travada" (click)="linha.set(i + 1)">
                  <span class="atv-linha-n">{{ i + 1 }}</span><code>{{ l || ' ' }}</code>
                </button>
              }
            </div>
          </div>
        }
      }
    </div>

    @if (estado(); as e) {
      @if (e.resolvida) {
        <div class="pl-result" [class.is-ok]="e.correta" [class.is-bad]="!e.correta" role="status">
          <td-icone [nome]="e.correta ? 'check-circle' : 'info'" />
          <span>{{ e.correta ? (e.dePrimeira ? 'Acertou de primeira!' : 'Isso mesmo!') : 'Veja a resposta certa e o porquê.' }}</span>
        </div>
        @if (e.solucao && (!e.correta || a.formato !== 'escolha')) {
          <section class="atv-solucao" [class.is-ok]="e.correta" aria-label="Resposta certa">
            <h4 class="atv-sol-tit">{{ e.correta ? 'Sua resposta' : 'A resposta certa' }}</h4>
            @switch (a.formato) {
              @case ('pares') {
                <ul class="atv-sol-pares">
                  @for (p of paresSolucao(e.solucao); track $index) {
                    <li [style.--i]="$index">
                      <span class="atv-sol-esq">{{ p.esquerda }}</span>
                      <td-icone class="atv-sol-seta" nome="arrow-right" [tamanho]="16" />
                      <span class="atv-sol-dir">{{ p.direita }}</span>
                    </li>
                  }
                </ul>
              }
              @case ('ordenar') {
                <ol class="atv-sol-ordem">
                  @for (l of linhasSolucao(e.solucao); track $index) {
                    <li [style.--i]="$index"><span class="atv-bloco-n">{{ $index + 1 }}</span><span>{{ l }}</span></li>
                  }
                </ol>
              }
              @case ('verdadeiro-falso') {
                <p class="atv-sol-vf"><td-icone [nome]="e.solucao === 'Verdadeiro' ? 'check' : 'x'" [tamanho]="16" /> {{ e.solucao }}</p>
              }
              @case ('escolha') {
                <p class="atv-sol-escolha"><td-icone nome="check" [tamanho]="16" /> {{ e.solucao }}</p>
              }
              @case ('achar-erro') {
                @let le = linhaSolucao(e.solucao);
                <div class="pl-code atv-sol-codigo">
                  @if (a.linguagem) { <span class="pl-code-lang">{{ a.linguagem.toUpperCase() }}</span> }
                  <div class="atv-linha is-sel"><span class="atv-linha-n">{{ le.n }}</span><code>{{ le.codigo }}</code></div>
                </div>
              }
              @default {
                <div class="pl-code atv-sol-codigo">
                  @if (a.linguagem) { <span class="pl-code-lang">{{ a.linguagem.toUpperCase() }}</span> }
                  <pre><code>{{ e.solucao }}</code></pre>
                </div>
              }
            }
          </section>
        }
        @if (e.explicacao) {
          <div class="atv-explicacao">
            <td-icone nome="lightbulb" [tamanho]="18" />
            <div><strong>Por quê</strong><p>{{ e.explicacao }}</p></div>
          </div>
        }
      } @else if (e.tentativas > 0) {
        <div class="pl-result is-bad" role="status">
          <td-icone nome="info" />
          <span>Ainda não. Ajuste e tente de novo{{ restantes() > 0 ? '' : ': mais um erro e a resposta aparece' }}.</span>
        </div>
      }
      @if (e.dicas.length) {
        <ol class="atv-dicas" aria-label="Dicas">
          @for (d of e.dicas; track $index) {
            <li><td-icone nome="lightbulb" [tamanho]="15" /><span><b>Dica {{ $index + 1 }}.</b> {{ d }}</span></li>
          }
        </ol>
      }
    }
    @if (erro()) { <p class="callout callout-warn mt-12" role="alert">{{ erro() }}</p> }
  `,
})
export class Atividade {
  readonly cursoId = input.required<string>();
  readonly ordemTela = input.required<number>();
  readonly atividade = input.required<AtividadePublica>();
  /** Estado que veio com a tela (tentativas, dicas já liberadas). */
  readonly estadoInicial = input<AtividadeEstado | null | undefined>(null);
  readonly mudou = output<AtividadeEstado>();

  private readonly http = inject(HttpClient);

  readonly estado = linkedSignal<AtividadeEstado | null>(() => this.estadoInicial() ?? null);
  readonly resolvida = computed(() => this.estado()?.resolvida === true);
  protected readonly erro = signal('');
  readonly ocupado = signal(false);

  // Rascunho da resposta, por formato. Zera quando a tela muda (as entradas são da tela).
  protected readonly escolha = linkedSignal<string | null>(() => (this.atividade(), null));
  protected readonly vf = linkedSignal<boolean | null>(() => (this.atividade(), null));
  protected readonly lacunas = linkedSignal<string[]>(() => (this.atividade().partes ?? []).filter((p) => !this.eTexto(p)).map(() => ''));
  protected readonly ordem = linkedSignal<string[]>(() => (this.atividade(), []));
  protected readonly pares = linkedSignal<Record<string, string>>(() => (this.atividade(), {}));
  protected readonly esquerdaSel = linkedSignal<string | null>(() => (this.atividade(), null));
  protected readonly texto_ = linkedSignal<string>(() => this.atividade().esqueleto ?? '');
  protected readonly linha = linkedSignal<number | null>(() => (this.atividade(), null));

  protected readonly soltos = computed(() => (this.atividade().itens ?? []).filter((i) => !this.ordem().includes(i.id)));
  protected readonly restantes = computed(() => {
    const e = this.estado();
    return e ? e.totalDicas - e.dicas.length : 0;
  });

  /** A resposta está montada o bastante para verificar. */
  readonly pronta = computed(() => {
    const a = this.atividade();
    switch (a.formato) {
      case 'escolha':
        return this.escolha() !== null;
      case 'verdadeiro-falso':
        return this.vf() !== null;
      case 'completar':
        return this.lacunas().every((l) => l.trim().length > 0);
      case 'ordenar':
        return this.ordem().length === (a.itens?.length ?? 0);
      case 'pares':
        return Object.keys(this.pares()).length === (a.esquerda?.length ?? 0);
      case 'escrever':
        return this.texto_().trim().length > 0 && this.texto_() !== (a.esqueleto ?? '');
      case 'achar-erro':
        return this.linha() !== null;
    }
  });

  async verificar(): Promise<void> {
    if (!this.pronta() || this.resolvida() || this.ocupado()) return;
    this.ocupado.set(true);
    this.erro.set('');
    try {
      const url = `/api/v1/aprendizagem/cursos/${encodeURIComponent(this.cursoId())}/telas/${this.ordemTela()}/tentar`;
      const e = await firstValueFrom(this.http.post<AtividadeEstado>(url, { resposta: this.resposta() }));
      this.estado.set(e);
      this.mudou.emit(e);
    } catch (e) {
      const detalhe = e instanceof HttpErrorResponse ? (e.error as { detail?: string } | null)?.detail : undefined;
      this.erro.set(detalhe ?? 'Não foi possível verificar agora. Verifique a conexão e tente de novo.');
    } finally {
      this.ocupado.set(false);
    }
  }

  private resposta(): unknown {
    switch (this.atividade().formato) {
      case 'escolha':
        return this.escolha();
      case 'verdadeiro-falso':
        return this.vf();
      case 'completar':
        return this.lacunas();
      case 'ordenar':
        return this.ordem();
      case 'pares':
        return this.pares();
      case 'escrever':
        return this.texto_();
      case 'achar-erro':
        return this.linha();
    }
  }

  /** A solução vem do servidor em texto: uma linha por item ("esquerda → direita" nos pares). */
  protected linhasSolucao(s: string): string[] {
    return s.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);
  }

  protected paresSolucao(s: string): { esquerda: string; direita: string }[] {
    return this.linhasSolucao(s).map((l) => {
      const i = l.lastIndexOf(' → ');
      return i < 0 ? { esquerda: l, direita: '' } : { esquerda: l.slice(0, i), direita: l.slice(i + 3) };
    });
  }

  /** "Linha 3: código" → número e código. */
  protected linhaSolucao(s: string): { n: string; codigo: string } {
    const m = /^Linha (\d+): ?(.*)$/s.exec(s);
    return m ? { n: m[1], codigo: m[2] } : { n: '', codigo: s };
  }

  protected eTexto(p: { texto: string } | { lacuna: number; tamanho: number }): p is { texto: string } {
    return 'texto' in p;
  }

  protected comoLacuna(p: { texto: string } | { lacuna: number; tamanho: number }): { lacuna: number; tamanho: number } {
    return p as { lacuna: number; tamanho: number };
  }

  protected lacuna(i: number, ev: Event): void {
    const v = (ev.target as HTMLInputElement).value;
    this.lacunas.update((l) => l.map((x, n) => (n === i ? v : x)));
  }

  protected texto(itens: readonly ItemAtividade[] | undefined, id: string): string {
    return itens?.find((i) => i.id === id)?.texto ?? '';
  }

  protected por(id: string): void {
    this.ordem.update((o) => [...o, id]);
  }

  protected tirar(id: string): void {
    this.ordem.update((o) => o.filter((x) => x !== id));
  }

  protected escolherEsquerda(id: string): void {
    // Tocar num item já ligado desfaz o par (para corrigir).
    if (this.pares()[id]) {
      this.pares.update((p) => Object.fromEntries(Object.entries(p).filter(([e]) => e !== id)));
    }
    this.esquerdaSel.set(this.esquerdaSel() === id ? null : id);
  }

  protected escolherDireita(id: string): void {
    const e = this.esquerdaSel();
    if (!e) return;
    this.pares.update((p) => {
      const sem = Object.fromEntries(Object.entries(p).filter(([, d]) => d !== id));
      return { ...sem, [e]: id };
    });
    this.esquerdaSel.set(null);
  }

  /** Linhas da grade de pares: a coluna mais longa manda, para as duas ficarem alinhadas linha a linha. */
  protected linhasPares(): number {
    const a = this.atividade();
    return Math.max(1, a.esquerda?.length ?? 0, a.direita?.length ?? 0);
  }

  /** Número do par (1, 2...) na ordem da coluna da esquerda, para casar visualmente os dois lados. */
  protected numeroPar(esquerda: string): number {
    if (!this.pares()[esquerda]) return 0;
    return (this.atividade().esquerda ?? []).findIndex((e) => e.id === esquerda) + 1;
  }

  protected numeroDireita(direita: string): number {
    const e = Object.entries(this.pares()).find(([, d]) => d === direita)?.[0];
    return e ? this.numeroPar(e) : 0;
  }

  protected digitar(ev: Event): void {
    this.texto_.set((ev.target as HTMLTextAreaElement).value);
  }

  protected atalhoTexto(ev: KeyboardEvent): void {
    if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
      ev.preventDefault();
      void this.verificar();
    }
  }
}
