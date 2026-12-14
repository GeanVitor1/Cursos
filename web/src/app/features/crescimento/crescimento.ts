import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { CompetenciaPessoa, Crescimento as CrescimentoDto, Marco } from '../../core/api/tipos';
import { numero, tempoUso } from '../../core/formato';
import { Competencias } from '../../shared/competencias';
import { Icone } from '../../shared/icone';
import { Nivel } from '../../shared/nivel';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** Meu crescimento (Fase 5): nível, XP por mês, competências e o histórico. Só da própria pessoa, sem comparar com ninguém. */
@Component({
  selector: 'td-crescimento',
  imports: [RouterLink, DatePipe, Icone, Nivel, Competencias],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page gr2">
      <header class="page-head">
        <div>
          <h1 class="page-title">Meu progresso</h1>
          <p class="page-sub">O quanto você evoluiu. Estes números ficam só neste navegador.</p>
        </div>
      </header>

      @if (cr.hasValue()) {
        @let c = cr.value();
        <dl class="gr2-kpis">
          <div class="panel kpi">
            <dt class="kpi-label">Nível</dt>
            <dd class="gr2-nivel">
              <td-nivel [nivel]="c.nivel" [tamanho]="48" />
              <span><span class="kpi-value">{{ num(c.nivel.xp) }}</span> <span class="ink-3">pontos</span>
                <span class="kpi-foot">Faltam {{ num(c.nivel.faltam) }} pontos para o nível {{ c.nivel.nivel + 1 }}</span></span>
            </dd>
          </div>
          <div class="panel kpi">
            <dt class="kpi-label">Estudo em 12 meses</dt>
            <dd><span class="kpi-value">{{ uso(c.segundosEstudo12Meses) }}</span><span class="kpi-foot">{{ c.missoes }} {{ c.missoes === 1 ? 'missão cumprida' : 'missões cumpridas' }}</span></dd>
          </div>
          <div class="panel kpi">
            <dt class="kpi-label">Concluídos</dt>
            <dd>
              <span class="kpi-value">{{ c.cursosConcluidos }}</span> <span class="ink-3">{{ c.cursosConcluidos === 1 ? 'curso' : 'cursos' }}</span>
              <span class="kpi-foot">{{ c.trilhasConcluidas }} {{ c.trilhasConcluidas === 1 ? 'formação inteira' : 'formações inteiras' }}</span>
            </dd>
          </div>
        </dl>

        <section class="panel panel-pad section">
          <h2 class="section-title">Pontos por mês</h2>
          <div class="gr2-meses" role="img" [attr.aria-label]="rotuloMeses()">
            @for (m of meses(); track m.chave) {
              <div class="gr2-mes" [title]="m.rotulo + ': ' + num(m.xp) + ' pontos'">
                <span class="gr2-mes-v tnum">{{ m.xp ? num(m.xp) : '' }}</span>
                <i [style.height.%]="m.pct"></i>
                <span class="gr2-mes-r">{{ m.rotulo }}</span>
              </div>
            }
          </div>
        </section>

        @if (competencias.value().length) {
          <section class="section">
            <div class="section-head"><h2 class="section-title">Competências</h2></div>
            <td-competencias [competencias]="competencias.value()" />
          </section>
        }

        <section class="section">
          <div class="section-head">
            <h2 class="section-title">Histórico</h2>
            <a class="link t-13" routerLink="/certificados">Certificados e conquistas</a>
          </div>
          @if (c.historico.length) {
            <ol class="gr-tl">
              @for (m of c.historico; track $index) {
                <li class="gr-tl-item" [attr.data-tipo]="m.tipo">
                  <span class="gr-tl-ic" aria-hidden="true"><td-icone [nome]="icone(m)" [tamanho]="15" /></span>
                  <div class="grow">
                    <div class="w-500">{{ m.titulo }}</div>
                    <div class="t-12 ink-3">
                      {{ m.em | date: 'dd/MM/yyyy' }}
                      @if (m.xp) { · +{{ num(m.xp) }} pontos }
                      @if (m.detalhe) { · {{ m.detalhe }} }
                    </div>
                  </div>
                  @if (m.certificadoId) {
                    <a class="btn btn-sm" [href]="'/api/v1/engajamento/certificados/' + m.certificadoId + '/pdf'" download>
                      <td-icone nome="download" [tamanho]="14" />PDF
                    </a>
                  }
                </li>
              }
            </ol>
          } @else {
            <div class="empty">
              <td-icone nome="trending-up" [tamanho]="28" />
              <p class="empty-title">Seu histórico começa no primeiro curso concluído</p>
              <p class="ink-3"><a class="link" routerLink="/inicio">Voltar para Hoje</a></p>
            </div>
          }
        </section>
      } @else if (cr.error()) {
        <div class="callout callout-risk">Não foi possível carregar seu progresso agora. Tente de novo em instantes.</div>
      } @else {
        <div class="skel skel-bloco"></div>
      }
    </div>
  `,
})
export default class Crescimento {
  protected readonly cr = httpResource<CrescimentoDto>(() => '/api/v1/engajamento/crescimento');
  protected readonly competencias = httpResource<CompetenciaPessoa[]>(() => '/api/v1/aprendizagem/competencias', { defaultValue: [] });
  protected readonly num = numero;
  protected readonly uso = tempoUso;

  protected readonly meses = computed(() => {
    const lista = this.cr.value()?.xpPorMes ?? [];
    const max = Math.max(1, ...lista.map((m) => m.xp));
    return lista.map((m) => ({ chave: `${m.ano}-${m.mes}`, rotulo: MESES[m.mes - 1], xp: m.xp, pct: (m.xp / max) * 100 }));
  });

  protected readonly rotuloMeses = computed(
    () => 'Pontos por mês nos últimos 12 meses: ' + this.meses().map((m) => `${m.rotulo} ${m.xp}`).join(', '),
  );

  protected icone(m: Marco): string {
    return m.tipo === 'conquista' ? 'trophy' : m.tipo === 'certificado' ? 'award' : 'check-circle';
  }
}
