import { HttpClient, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { CursoNaTrilha, SituacaoLicao, TrilhaDetalhe } from '../../core/api/tipos';
import { dataCurta, duracao, hojeSaoPaulo, origem, prazoRelativo, situacao } from '../../core/formato';
import { Confirmar, pedidoRefazerCurso, pedidoRefazerFormacao } from '../../shared/confirmar';
import { Icone } from '../../shared/icone';

/**
 * Uma formação (no código, "trilha"): os níveis (cursos) em ordem e, dentro de cada um, as lições e a prova, com a situação de cada uma. Internos abrem qualquer trilha do catálogo e podem pô-la
 * na lista (ou tirar, se foram eles que escolheram). Externos só abrem as atribuídas (senão a API responde 404).
 */
@Component({
  selector: 'td-trilha',
  imports: [RouterLink, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page page-wide">
      <a class="btn btn-ghost btn-sm" [routerLink]="naLista() ? '/meus-cursos' : '/cursos'">
        <td-icone nome="arrow-left" [tamanho]="16" />{{ naLista() ? 'Meus cursos' : 'Catálogo de cursos' }}
      </a>
      @if (trilha.hasValue()) {
        @let t = trilha.value();
        @let s = sit(t.situacao);
        <header class="page-head mt-16">
          <div>
            <span class="eyebrow">Área: {{ t.academia }}</span>
            <h1 class="page-title">{{ t.titulo }}</h1>
            @if (t.descricao) { <p class="page-sub">{{ t.descricao }}</p> }
          </div>
        </header>

        <div class="tr-resumo panel panel-pad">
          <div>
            <span class="t-12 ink-3 upper">Progresso</span>
            <div class="t-28 tnum">{{ t.percentual }}%</div>
          </div>
          <div>
            <span class="t-12 ink-3 upper">{{ t.origem ? 'Prazo' : 'Sua lista' }}</span>
            <div class="row gap-8 mt-4">
              @if (!t.origem) {
                <span class="ink-2">Fora da sua lista</span>
              } @else {
                <span>{{ t.prazo ? data(t.prazo) : 'Sem prazo' }}</span>
                @if (t.prazo || t.situacao === 'Concluida') {
                  <span class="tag" [class]="s.classe">{{ t.situacao === 'Concluida' ? s.rotulo : prazo(t.prazo) }}</span>
                }
                @let o = orig(t.origem, t.atribuidaPorNome);
                <span class="tag" [class]="o.classe" data-origem>{{ o.rotulo }}</span>
                @if (!t.formacaoNaLista && t.cursosAvulsosNaLista?.length) { <span class="tag tag-outline">{{ t.cursosAvulsosNaLista.length === 1 ? '1 curso avulso' : t.cursosAvulsosNaLista.length + ' cursos avulsos' }}</span> }
              }
            </div>
          </div>
          <div class="row gap-8 wrap tr-acoes">
            @if (!t.formacaoNaLista) {
              <button type="button" class="btn" [disabled]="ocupado()" (click)="escolher(true)" data-acao="escolher">
                <td-icone nome="plus" [tamanho]="16" />{{ t.cursosAvulsosNaLista?.length ? 'Fazer a formação completa' : 'Pôr a formação na minha lista' }}
              </button>
            }
            @if (formacaoConcluida()) {
              <button type="button" class="btn" [disabled]="ocupado()" (click)="refazerFormacao()" data-acao="refazer-formacao">
                <td-icone nome="rotate-ccw" [tamanho]="16" />Refazer formação
              </button>
            }
            @if (t.podeSair && t.origem) {
              <button type="button" class="btn btn-ghost btn-sm" [disabled]="ocupado()" (click)="escolher(false)" data-acao="sair">Tirar da lista</button>
            }
            @if (proximo(); as p) {
              <a class="btn btn-primary" [routerLink]="['/aprender', p.id]">
                <td-icone nome="play" [tamanho]="16" />{{ p.situacao === 'EmAndamento' ? 'Continuar' : 'Começar' }}
              </a>
            }
          </div>
        </div>
        @if (erro()) { <div class="callout callout-risk mt-12">{{ erro() }}</div> }

        @for (c of t.cursos; track c.id; let i = $index) {
          <section class="section tr-nivel" [class.is-off]="!c.disponivel || c.bloqueado" [attr.aria-label]="c.titulo">
            <div class="tr-nivel-head">
              <span class="tr-n" [class.is-done]="c.situacao === 'Concluido'" aria-hidden="true">
                @if (c.situacao === 'Concluido') { <td-icone nome="check" [tamanho]="14" /> } @else if (c.bloqueado) { <td-icone nome="lock" [tamanho]="14" /> } @else { {{ i + 1 }} }
              </span>
              <div class="grow">
                <h2 class="tr-nivel-title">{{ c.titulo }}</h2>
                @if (c.descricao) { <p class="t-13 ink-2 mt-8 tr-nivel-desc">{{ c.descricao }}</p> }
                <div class="t-12 ink-3 mt-8">
                  {{ c.licoes.length }} {{ c.licoes.length === 1 ? 'lição' : 'lições' }} · {{ dur(c.duracaoMinutos) }}
                  @if (c.situacao === 'EmAndamento') { · {{ c.percentual }}% feito }
                  @if (!c.disponivel) { · indisponível no momento }
                </div>
              </div>
              @if (c.disponivel && c.situacao === 'Concluido') {
                <button type="button" class="btn btn-sm" [disabled]="ocupado()" (click)="refazer(c)" data-acao="refazer-curso"
                  [attr.aria-label]="'Refazer o curso ' + c.titulo"><td-icone nome="rotate-ccw" [tamanho]="14" />Refazer curso</button>
              } @else if (c.disponivel && !t.formacaoNaLista) {
                @if (avulso(c.id)) {
                  <span class="tag tag-copper">Na sua lista</span>
                } @else {
                  <button type="button" class="btn btn-sm" [disabled]="ocupado()" (click)="fazerCurso(c.id)" data-acao="fazer-curso"
                    [attr.aria-label]="'Fazer só o curso ' + c.titulo">Fazer só este curso</button>
                }
              }
            </div>
            <ol class="tr-licoes">
              @for (l of c.licoes; track l.primeiraTela; let j = $index) {
                @let aberta = c.disponivel && l.situacao !== 'Bloqueada';
                <li class="tr-licao" [attr.data-situacao]="l.situacao">
                  <span class="tr-licao-ic" aria-hidden="true">
                    @switch (l.situacao) {
                      @case ('Concluida') { <td-icone nome="check" [tamanho]="13" /> }
                      @case ('EmAndamento') { <td-icone nome="play" [tamanho]="12" /> }
                      @case ('Bloqueada') { <td-icone nome="lock" [tamanho]="12" /> }
                      @default { {{ j + 1 }} }
                    }
                  </span>
                  <div class="grow">
                    @if (aberta) {
                      <a class="tr-licao-title" [routerLink]="['/aprender', c.id]" [queryParams]="l.situacao === 'Concluida' ? { revisar: l.primeiraTela } : {}">{{ l.titulo }}</a>
                    } @else {
                      <span class="tr-licao-title">{{ l.titulo }}</span>
                    }
                    <div class="t-12 ink-3">
                      {{ l.exercicios }} {{ l.exercicios === 1 ? 'exercício' : 'exercícios' }}
                      @if (l.situacao === 'Concluida' && l.nota !== null) { · acertou {{ l.nota }}% de primeira }
                    </div>
                  </div>
                  <span class="tr-licao-sit t-12">{{ rotuloLicao(l.situacao) }}</span>
                </li>
              }
              @if (c.temProva) {
                @let provaAberta = c.disponivel && !c.bloqueado && todasConcluidas(c);
                <li class="tr-licao is-prova" [attr.data-situacao]="c.situacao === 'Concluido' ? 'Concluida' : provaAberta ? 'Liberada' : 'Bloqueada'">
                  <span class="tr-licao-ic" aria-hidden="true">
                    @if (c.situacao === 'Concluido') { <td-icone nome="award" [tamanho]="13" /> } @else if (provaAberta) { <td-icone nome="clipboard-check" [tamanho]="13" /> } @else { <td-icone nome="lock" [tamanho]="12" /> }
                  </span>
                  <div class="grow">
                    @if (provaAberta || c.situacao === 'Concluido') {
                      <a class="tr-licao-title" [routerLink]="['/aprender', c.id, 'prova']">Prova do nível</a>
                    } @else {
                      <span class="tr-licao-title">Prova do nível</span>
                    }
                    <div class="t-12 ink-3">Aprovação conclui o curso</div>
                  </div>
                  <span class="tr-licao-sit t-12">{{ c.situacao === 'Concluido' ? 'Aprovado' : provaAberta ? 'Disponível' : 'Bloqueada' }}</span>
                </li>
              }
            </ol>
          </section>
        }
      } @else if (trilha.error()) {
        <h1 class="page-title mt-24">Formação não encontrada</h1>
        <p class="page-sub">Ela pode ter sido desativada, ou não estar disponível para você.</p>
      } @else {
        <div class="skel skel-bloco mt-24"></div>
      }
    </div>
  `,
  styles: `
    .tr-acoes { margin-left: auto; }
    .tr-acoes .btn { margin-left: 0; }
  `,
})
export default class Trilha {
  readonly id = input.required<string>();
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly confirmar = inject(Confirmar);
  protected readonly trilha = httpResource<TrilhaDetalhe>(() => `/api/v1/aprendizagem/trilhas/${encodeURIComponent(this.id())}`);
  protected readonly ocupado = signal(false);
  protected readonly erro = signal('');
  private readonly dia = hojeSaoPaulo();

  protected readonly naLista = computed(() => !!this.trilha.value()?.origem);

  /** Primeiro curso disponível ainda não concluído, na ordem da trilha. */
  protected readonly proximo = computed<CursoNaTrilha | undefined>(() =>
    this.trilha.hasValue() ? this.trilha.value().cursos.find((c) => c.disponivel && !c.bloqueado && c.situacao !== 'Concluido') : undefined,
  );

  /** O curso está na lista da pessoa sozinho (avulso). */
  protected avulso(cursoId: string): boolean {
    return !!this.trilha.value()?.cursosAvulsosNaLista?.includes(cursoId);
  }

  /** Qualquer nível pode ser feito sozinho, sem pré-requisito: põe o curso na lista e abre o player. */
  protected async fazerCurso(cursoId: string): Promise<void> {
    await this.escolher(true, cursoId);
    if (!this.erro()) await this.router.navigate(['/aprender', cursoId]);
  }

  /** Todos os cursos disponíveis da formação concluídos: dá para refazer a formação inteira. */
  protected readonly formacaoConcluida = computed(() => {
    const cursos = this.trilha.value()?.cursos.filter((c) => c.disponivel) ?? [];
    return cursos.length > 0 && cursos.every((c) => c.situacao === 'Concluido');
  });

  /** Curso concluído: zera como se nunca tivesse feito (XP e certificado já ganhos ficam) e abre o player. */
  protected async refazer(c: CursoNaTrilha): Promise<void> {
    if (!(await this.confirmar.pedir(pedidoRefazerCurso(c.titulo)))) return;
    this.ocupado.set(true);
    this.erro.set('');
    try {
      await firstValueFrom(this.http.post(`/api/v1/aprendizagem/cursos/${encodeURIComponent(c.id)}/refazer`, null));
      await this.router.navigate(['/aprender', c.id]);
    } catch {
      this.erro.set('Não foi possível refazer o curso agora.');
    } finally {
      this.ocupado.set(false);
    }
  }

  /** Formação concluída: zera todos os cursos dela e recomeça pelo primeiro. */
  protected async refazerFormacao(): Promise<void> {
    const t = this.trilha.value();
    if (!t) return;
    if (!(await this.confirmar.pedir(pedidoRefazerFormacao(t.titulo, t.cursos.filter((c) => c.disponivel).length)))) return;
    this.ocupado.set(true);
    this.erro.set('');
    try {
      await firstValueFrom(this.http.post(`/api/v1/aprendizagem/trilhas/${encodeURIComponent(t.trilhaId)}/refazer`, null));
      this.trilha.reload();
    } catch {
      this.erro.set('Não foi possível refazer a formação agora.');
    } finally {
      this.ocupado.set(false);
    }
  }

  /** Põe na lista (sem aprovação de ninguém) a formação, ou só um curso dela; ou tira o que a pessoa escolheu. */
  protected async escolher(entrar: boolean, cursoId?: string): Promise<void> {
    const url = `/api/v1/aprendizagem/trilhas/${encodeURIComponent(this.id())}/escolher${cursoId ? '?cursoId=' + encodeURIComponent(cursoId) : ''}`;
    this.ocupado.set(true);
    this.erro.set('');
    try {
      await firstValueFrom(entrar ? this.http.post(url, null) : this.http.delete(url));
      this.trilha.reload();
    } catch {
      this.erro.set(entrar ? 'Não foi possível pôr na sua lista agora.' : 'Não foi possível tirar da sua lista agora.');
    } finally {
      this.ocupado.set(false);
    }
  }

  protected exercicios(c: CursoNaTrilha): number {
    return c.licoes.reduce((t, l) => t + l.exercicios, 0);
  }

  protected todasConcluidas(c: CursoNaTrilha): boolean {
    return c.licoes.length > 0 && c.licoes.every((l) => l.situacao === 'Concluida');
  }

  protected rotuloLicao(s: SituacaoLicao): string {
    return { Concluida: 'Concluída', EmAndamento: 'Em andamento', Liberada: 'Disponível', Bloqueada: 'Bloqueada' }[s];
  }

  protected readonly sit = situacao;
  protected readonly orig = origem;
  protected readonly dur = duracao;
  protected readonly data = dataCurta;
  protected prazo(p: string | null): string {
    return prazoRelativo(p, this.dia);
  }
}
