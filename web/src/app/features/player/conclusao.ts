import { DatePipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { Conclusao as ConclusaoDto, NivelXp, Prova, RecompensaCurso } from '../../core/api/tipos';
import { duracao, numero } from '../../core/formato';
import { Confirmar, pedidoRefazerCurso } from '../../shared/confirmar';
import { Icone } from '../../shared/icone';
import { Medalha } from '../../shared/medalha';
import { fracaoNivel, Nivel } from '../../shared/nivel';

/** Conclusão do curso: a recompensa (XP, nível, conquistas, certificado), o que foi feito e o próximo passo. */
@Component({
  selector: 'td-conclusao',
  imports: [RouterLink, Icone, DatePipe, Nivel, Medalha],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="focus-shell">
      <header class="focus-top">
        <a class="btn btn-ghost btn-icon" routerLink="/inicio" aria-label="Fechar" title="Fechar"><td-icone nome="x" /></a>
      </header>
      <main class="focus-body pl-body" id="view">
        <div class="pl-stage">
          @if (conclusao.hasValue()) {
            @let c = conclusao.value();
            <div class="cc-hero rise">
              <div class="cc-selo" aria-hidden="true"><td-icone nome="award" [tamanho]="56" /></div>
              <div>
                <span class="eyebrow">Curso concluído · {{ c.concluidoEm | date: 'dd/MM/yyyy' }}</span>
                <h1 class="pl-title">{{ c.curso }}</h1>
                <p class="pl-detail">Bom trabalho. Isso já conta no seu progresso.</p>
              </div>
            </div>

            @if (recompensa.hasValue()) {
              @let r = recompensa.value();
              <section class="cc2-reward rise" aria-label="Recompensa">
                <div class="cc2-xp xp-pop"><span class="cc2-xp-n tnum">+{{ num(r.xpGanho) }}</span><span class="cc2-xp-u">pontos</span></div>
                <div class="cc2-reward-mid">
                  <ul class="cc2-gains">
                    @for (g of r.ganhos; track $index) {
                      <li><span>{{ g.descricao }}</span><b class="tnum">+{{ num(g.xp) }} pontos</b></li>
                    }
                  </ul>
                  <div class="meter meter-xp cc2-meter" aria-hidden="true">
                    @if (r.depois.nivel === r.antes.nivel) {
                      <!-- Claro: o que esta conclusão rendeu; cheio: o que já havia antes. -->
                      <b [style.width.%]="fracao(r.depois) * 100"></b><i [style.width.%]="fracao(r.antes) * 100"></i>
                    } @else {
                      <i [style.width.%]="fracao(r.depois) * 100"></i>
                    }
                  </div>
                  <div class="t-12 ink-3 mt-4">
                    @if (r.depois.nivel > r.antes.nivel) {
                      <b class="xp-ink">Você subiu para o nível {{ r.depois.nivel }}!</b> ·
                    }
                    Faltam {{ num(r.depois.faltam) }} pontos para o nível {{ r.depois.nivel + 1 }}
                  </div>
                </div>
                <div class="cc2-level">
                  <td-nivel [nivel]="r.depois" [tamanho]="72" />
                  <span class="t-13 w-600">Nível {{ r.depois.nivel }}</span>
                </div>
              </section>

              @for (q of r.conquistas; track q.codigo) {
                <a class="cc-milestone rise" routerLink="/certificados">
                  <td-medalha [categoria]="q.categoria" [obtida]="true" [tamanho]="56" />
                  <div>
                    <span class="eyebrow xp-ink">Conquista desbloqueada</span>
                    <div class="cc2-medal-name">{{ q.nome }}</div>
                    <div class="t-13 ink-3">{{ q.regra }}</div>
                  </div>
                </a>
              }
              @for (c of r.certificados; track c.id) {
                <div class="cc-milestone rise">
                  <div class="ic-tile is-xp" aria-hidden="true"><td-icone nome="award" [tamanho]="26" /></div>
                  <div class="grow">
                    <span class="eyebrow xp-ink">Formação concluída · certificado emitido</span>
                    <div class="cc2-medal-name">{{ c.trilha }}</div>
                    <div class="t-13 ink-3">Código de verificação {{ c.codigo }}</div>
                  </div>
                  <a class="btn" [href]="'/api/v1/engajamento/certificados/' + c.id + '/pdf'" download><td-icone nome="download" [tamanho]="16" />Baixar PDF</a>
                </div>
              }
            }

            <dl class="cc-numeros">
              <div><dt>Telas</dt><dd class="tnum">{{ c.telas }}</dd></div>
              @if (prova.hasValue() && prova.value().notaOficial !== null && prova.value().notaOficial !== undefined) {
                <div><dt>Prova</dt><dd class="tnum">{{ prova.value().notaOficial }}%</dd></div>
              }
              @if (c.questoes > 0) {
                <div><dt>Acertos</dt><dd class="tnum">{{ c.acertos }}/{{ c.questoes }}</dd></div>
              }
              <div><dt>Duração</dt><dd>{{ dur(c.duracaoMinutos) }}</dd></div>
            </dl>

            <div class="cc-actions">
              @if (c.proximo; as p) {
                <a class="btn btn-primary btn-lg" [routerLink]="['/aprender', p.cursoId]" data-acao="proximo">
                  Próximo: {{ p.curso }}<td-icone nome="arrow-right" [tamanho]="16" />
                </a>
                <a class="btn btn-lg" [routerLink]="['/trilhas', p.trilhaId]">Ver a formação</a>
              } @else {
                <a class="btn btn-primary btn-lg" routerLink="/inicio">Voltar para Hoje</a>
                <a class="btn btn-lg" routerLink="/meus-cursos">Meus cursos</a>
              }
              <button type="button" class="btn btn-ghost btn-lg" [disabled]="refazendo()" (click)="refazer()" data-acao="refazer-curso">
                <td-icone nome="rotate-ccw" [tamanho]="16" />Refazer curso
              </button>
            </div>
            @if (erroRefazer()) { <p class="t-13 mt-8" role="alert">{{ erroRefazer() }}</p> }
          } @else if (conclusao.error()) {
            <h1 class="pl-title">Curso ainda não concluído</h1>
            <p class="pl-detail">Termine todas as telas para ver o resumo.</p>
            <a class="btn btn-primary mt-24" [routerLink]="['/aprender', cursoId()]">Voltar ao curso</a>
          } @else {
            <div class="skel skel-bloco"></div>
          }
        </div>
      </main>
    </div>
  `,
})
export default class Conclusao {
  readonly cursoId = input.required<string>();
  protected readonly conclusao = httpResource<ConclusaoDto>(
    () => `/api/v1/aprendizagem/cursos/${encodeURIComponent(this.cursoId())}/conclusao`,
  );
  /** Nota oficial da prova (404 quando o curso não tem prova: ignorado). */
  protected readonly prova = httpResource<Prova>(() =>
    this.conclusao.hasValue() ? `/api/v1/avaliacao/cursos/${encodeURIComponent(this.cursoId())}/prova` : undefined,
  );
  /** XP, nível, conquistas e certificado desta conclusão (se falhar, a tela segue sem esse bloco). */
  protected readonly recompensa = httpResource<RecompensaCurso>(() =>
    this.conclusao.hasValue() ? `/api/v1/engajamento/cursos/${encodeURIComponent(this.cursoId())}/recompensa` : undefined,
  );
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly confirmar = inject(Confirmar);
  protected readonly refazendo = signal(false);
  protected readonly erroRefazer = signal('');

  /** Zera o curso como se nunca tivesse feito; o XP e o certificado já ganhos ficam. */
  protected async refazer(): Promise<void> {
    if (!(await this.confirmar.pedir(pedidoRefazerCurso(this.conclusao.value()?.curso ?? 'Este curso')))) return;
    this.refazendo.set(true);
    this.erroRefazer.set('');
    try {
      await firstValueFrom(this.http.post(`/api/v1/aprendizagem/cursos/${encodeURIComponent(this.cursoId())}/refazer`, null));
      await this.router.navigate(['/aprender', this.cursoId()]);
    } catch {
      this.erroRefazer.set('Não foi possível refazer o curso agora.');
    } finally {
      this.refazendo.set(false);
    }
  }

  protected readonly dur = duracao;
  protected readonly num = numero;
  protected readonly fracao = (n: NivelXp) => fracaoNivel(n);
}
