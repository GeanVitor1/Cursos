import { DatePipe } from '@angular/common';
import { HttpClient, HttpErrorResponse, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { Prova as ProvaDto, ResultadoProva, TentativaProva } from '../../core/api/tipos';
import type { Bloco } from '../../core/conteudo';
import { Blocos } from '../../shared/blocos';
import { Icone } from '../../shared/icone';

/**
 * Prova do curso (PLANO-TECNICO 2.9), em modo foco. Tentativas ilimitadas; cada uma sorteia e embaralha as
 * questões no servidor. As respostas são salvas a cada clique (dá para continuar no celular). Ao errar, a pessoa vê
 * os tópicos a revisar com link para o módulo, nunca o gabarito.
 */
@Component({
  selector: 'td-prova',
  imports: [RouterLink, Blocos, Icone, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="focus-shell pl">
      <header class="focus-top pl-top">
        <a class="btn btn-ghost btn-icon" [routerLink]="['/aprender', cursoId()]" aria-label="Voltar ao curso" title="Voltar ao curso"><td-icone nome="x" /></a>
        <div class="pl-top-mid">
          @if (prova.hasValue()) { <span class="pl-top-title t-13 ink-2">{{ prova.value().curso }}</span> }
          @if (tentativa(); as t) {
            <div class="meter pl-meter" role="progressbar" aria-valuemin="0" [attr.aria-valuemax]="t.questoes.length" [attr.aria-valuenow]="respondidas()"
              [attr.aria-label]="respondidas() + ' de ' + t.questoes.length + ' respondidas'">
              <i [style.width.%]="(respondidas() / t.questoes.length) * 100"></i>
            </div>
          }
        </div>
        <div class="pl-top-r t-13 ink-3 tnum">@if (tentativa(); as t) { {{ respondidas() }}/{{ t.questoes.length }} }</div>
      </header>

      <main class="focus-body pl-body" id="view">
        <div class="pl-stage">
          @if (prova.error()) {
            <h1 class="pl-title">Prova não encontrada</h1>
            <p class="pl-detail">Este curso pode não ter prova ou não estar mais atribuído a você.</p>
            <a class="btn mt-24" routerLink="/inicio">Voltar para Hoje</a>
          } @else if (resultado(); as r) {
            <!-- Resultado -->
            <span class="eyebrow">Tentativa {{ r.numero }}</span>
            <h1 class="pl-title" tabindex="-1">{{ r.aprovada ? 'Aprovado!' : 'Ainda não foi desta vez' }}</h1>
            <div class="ins-res-head mt-16" [class.is-ok]="r.aprovada" [class.is-bad]="!r.aprovada" role="status">
              <span class="ins-nota tnum">{{ r.nota }}%</span>
              <p class="t-14">{{ r.acertos }} de {{ r.total }} certas. Para passar: {{ r.notaMinima }}%.
                @if (r.aprovada && !r.primeiraAprovacao) { A nota que vale continua sendo a da sua primeira aprovação. }
              </p>
            </div>
            @if (r.revisar.length) {
              <h2 class="t-14 mt-24">Tópicos para revisar</h2>
              <ul class="pv-topicos">
                @for (tp of r.revisar; track tp.id) {
                  <li class="pv-topico">
                    <span class="grow">{{ tp.titulo }} <span class="t-12 ink-3">· {{ tp.erros }} {{ tp.erros === 1 ? 'erro' : 'erros' }}</span></span>
                    @if (tp.tela) {
                      <a class="btn btn-sm" [routerLink]="['/aprender', cursoId()]" [queryParams]="{ revisar: tp.tela }">Revisar<td-icone nome="arrow-right" [tamanho]="14" /></a>
                    }
                  </li>
                }
              </ul>
            }
            <div class="cc-actions mt-24">
              @if (r.cursoConcluido || r.aprovada) {
                <a class="btn btn-primary btn-lg" [routerLink]="['/aprender', cursoId(), 'conclusao']" data-acao="conclusao">Ver conclusão<td-icone nome="arrow-right" [tamanho]="16" /></a>
              } @else {
                <button type="button" class="btn btn-primary btn-lg" (click)="comecar()" [disabled]="ocupado()" data-acao="nova-tentativa">Tentar de novo</button>
                <a class="btn btn-lg" [routerLink]="['/aprender', cursoId()]">Voltar ao curso</a>
              }
            </div>
          } @else if (tentativa(); as t) {
            <!-- Tentativa aberta -->
            <span class="eyebrow">{{ t.titulo }} · tentativa {{ t.numero }}</span>
            <h1 class="pl-title" tabindex="-1">Responda todas as questões</h1>
            <p class="pl-detail">Suas respostas são salvas na hora. Para passar: {{ t.notaMinima }}%.</p>
            @for (q of t.questoes; track q.id) {
              <fieldset class="pv-q">
                <legend class="pv-q-n">Questão {{ q.ordem }}</legend>
                <td-blocos class="pl-texto" [blocos]="enunciado(q.enunciado)" [cursoId]="cursoId()" />
                <div class="pl-opts mt-16" role="radiogroup" [attr.aria-label]="'Questão ' + q.ordem">
                  @for (a of q.alternativas; track a.id) {
                    <button type="button" class="pl-opt" role="radio" [attr.aria-checked]="respostas()[q.id] === a.id"
                      [class.is-sel]="respostas()[q.id] === a.id" (click)="responder(t.id, q.id, a.id)">
                      <span class="pl-radio" aria-hidden="true"></span><span>{{ a.texto }}</span>
                    </button>
                  }
                </div>
              </fieldset>
            }
          } @else if (prova.hasValue()) {
            <!-- Visão geral -->
            @let p = prova.value();
            <span class="eyebrow">Prova final</span>
            <h1 class="pl-title" tabindex="-1">{{ p.titulo }}</h1>
            <ul class="ins-intro-l t-14">
              <li><td-icone nome="target" [tamanho]="16" />{{ p.questoesPorTentativa }} questões sorteadas. Para passar: {{ p.notaMinima }}%.</li>
              <li><td-icone nome="rotate-ccw" [tamanho]="16" />Tentativas ilimitadas. A nota que vale é a da primeira aprovação.</li>
              @if (p.aprovada) { <li><td-icone nome="check-circle" [tamanho]="16" />Você já foi aprovado com {{ p.notaOficial }}%.</li> }
            </ul>
            @if (!p.liberada) {
              <p class="callout callout-warn mt-16">Conclua todas as telas do curso para liberar a prova.</p>
              <a class="btn mt-16" [routerLink]="['/aprender', cursoId()]">Voltar ao curso</a>
            } @else {
              <div class="cc-actions mt-24">
                <button type="button" class="btn btn-primary btn-lg" (click)="comecar()" [disabled]="ocupado()" data-acao="comecar-prova">
                  {{ p.tentativaAberta ? 'Continuar tentativa' : p.tentativas.length ? 'Nova tentativa' : 'Começar a prova' }}<td-icone nome="arrow-right" [tamanho]="16" />
                </button>
              </div>
            }
            @if (p.tentativas.length) {
              <h2 class="t-14 mt-24">Suas tentativas</h2>
              <table class="pv-hist">
                <thead><tr><th>#</th><th>Data</th><th>Nota</th><th>Situação</th></tr></thead>
                <tbody>
                  @for (t of p.tentativas; track t.id) {
                    <tr>
                      <td class="tnum">{{ t.numero }}</td>
                      <td>{{ t.iniciadaEm | date: 'dd/MM/yyyy HH:mm' }}</td>
                      <td class="tnum">{{ t.nota === null || t.nota === undefined ? '–' : t.nota + '%' }}</td>
                      <td>{{ t.entregueEm ? (t.aprovada ? 'Aprovada' : 'Reprovada') : 'Em andamento' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }
          } @else {
            <div class="skel skel-bloco"></div>
          }
          @if (erro(); as e) { <p class="callout callout-warn mt-16" role="alert">{{ e }}</p> }
        </div>
      </main>

      @if (tentativa(); as t) {
        @if (!resultado()) {
          <footer class="pl-foot">
            <div class="pl-foot-in">
              <span class="t-13 ink-2">{{ respondidas() }} de {{ t.questoes.length }} respondidas</span>
              <span class="grow"></span>
              <button type="button" class="btn btn-primary btn-lg" (click)="entregar(t.id)" [disabled]="respondidas() < t.questoes.length || ocupado()" data-acao="entregar-prova">
                Entregar
              </button>
            </div>
          </footer>
        }
      }
    </div>
  `,
})
export default class Prova {
  readonly cursoId = input.required<string>();

  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  protected readonly prova = httpResource<ProvaDto>(() => this.base());
  protected readonly tentativa = signal<TentativaProva | null>(null);
  protected readonly respostas = signal<Readonly<Record<string, string>>>({});
  protected readonly resultado = signal<ResultadoProva | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected readonly respondidas = computed(() => {
    const t = this.tentativa();
    return t ? t.questoes.filter((q) => this.respostas()[q.id]).length : 0;
  });

  private base(): string {
    return `/api/v1/avaliacao/cursos/${encodeURIComponent(this.cursoId())}/prova`;
  }

  protected enunciado(e: unknown): readonly Bloco[] {
    return Array.isArray(e) ? (e as Bloco[]) : [];
  }

  protected async comecar(): Promise<void> {
    await this.executar(async () => {
      const t = await firstValueFrom(this.http.post<TentativaProva>(`${this.base()}/tentativas`, null));
      this.respostas.set(Object.fromEntries(t.questoes.filter((q) => q.resposta).map((q) => [q.id, q.resposta!])));
      this.resultado.set(null);
      this.tentativa.set(t);
      window.scrollTo({ top: 0 });
    });
  }

  protected responder(tentativaId: string, questaoId: string, alternativa: string): void {
    this.respostas.update((r) => ({ ...r, [questaoId]: alternativa }));
    this.http
      .put(`${this.base()}/tentativas/${tentativaId}/respostas/${encodeURIComponent(questaoId)}`, { alternativa })
      .subscribe({ error: () => this.erro.set('Não foi possível salvar a resposta. Ela será enviada na entrega.') });
  }

  protected async entregar(tentativaId: string): Promise<void> {
    await this.executar(async () => {
      const r = await firstValueFrom(this.http.post<ResultadoProva>(`${this.base()}/tentativas/${tentativaId}/entregar`, { respostas: this.respostas() }));
      this.resultado.set(r);
      this.prova.reload();
      window.scrollTo({ top: 0 });
    });
  }

  private async executar(acao: () => Promise<void>): Promise<void> {
    this.ocupado.set(true);
    this.erro.set(null);
    try {
      await acao();
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 404) {
        await this.router.navigate(['/inicio']);
        return;
      }
      const detalhe = e instanceof HttpErrorResponse ? (e.error as { detail?: string } | null)?.detail : undefined;
      this.erro.set(detalhe ?? 'Não foi possível falar com o servidor. Verifique a conexão e tente de novo.');
    } finally {
      this.ocupado.set(false);
    }
  }
}
