import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, linkedSignal } from '@angular/core';
import type { Certificado, Conquista, ConquistasPessoa } from '../../core/api/tipos';
import { duracao } from '../../core/formato';
import { Icone } from '../../shared/icone';
import { Medalha } from '../../shared/medalha';

const CATEGORIAS: readonly { id: string; nome: string }[] = [
  { id: 'constancia', nome: 'Constância' },
  { id: 'profundidade', nome: 'Profundidade' },
  { id: 'evolucao', nome: 'Evolução' },
];

/** Conquistas e certificados (Fase 5). Certificados não vencem (sem reciclagem). */
@Component({
  selector: 'td-conquistas',
  imports: [DatePipe, Icone, Medalha],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page cq">
      <header class="page-head">
        <div>
          <h1 class="page-title">Certificados e conquistas</h1>
          <p class="page-sub">Marcos do seu caminho. Ninguém é comparado com ninguém.</p>
        </div>
        @if (dados.hasValue()) {
          @let d = dados.value();
          <div class="cq-sum">
            <div class="kpi"><span class="kpi-value">{{ obtidas() }}<small>/{{ d.conquistas.length }}</small></span><span class="kpi-label">conquistas</span></div>
            <span class="vrule" aria-hidden="true"></span>
            <div class="kpi"><span class="kpi-value">{{ d.certificados.length }}</span><span class="kpi-label">{{ d.certificados.length === 1 ? 'certificado' : 'certificados' }}</span></div>
          </div>
        }
      </header>

      @if (dados.hasValue()) {
        @let d = dados.value();
        <section class="section" aria-labelledby="cq-t">
          <h2 class="section-title" id="cq-t">Conquistas</h2>
          <div class="cq-cats">
            @for (cat of categorias(); track cat.id) {
              <div class="cq-cat">
                <div class="cq-cat-head"><span class="w-600">{{ cat.nome }}</span><span class="t-13 ink-3">{{ cat.obtidas }} de {{ cat.itens.length }} obtidas</span></div>
                <ul class="cq-medals">
                  @for (q of cat.itens; track q.codigo) {
                    <li class="cq-item" [class.is-got]="!!q.obtidaEm" [attr.title]="q.regra">
                      <td-medalha [categoria]="q.categoria" [obtida]="!!q.obtidaEm" />
                      <span class="cq-name">{{ q.nome }}</span>
                      @if (q.obtidaEm) {
                        <span class="cq-got">Obtida em {{ q.obtidaEm | date: 'dd/MM/yyyy' }}@if (q.nova) { <span class="cq-new">Nova</span> }</span>
                      } @else {
                        <span class="cq-prog">
                          <span class="meter meter-xp" aria-hidden="true"><i [style.width.%]="(q.valor / q.meta) * 100"></i></span>
                          <span class="t-12 ink-3">{{ q.valor }} de {{ q.meta }}</span>
                        </span>
                      }
                      <span class="sr-only">{{ q.regra }}</span>
                    </li>
                  }
                </ul>
              </div>
            }
          </div>
        </section>

        <section class="section" aria-labelledby="cert-t">
          <h2 class="section-title" id="cert-t">Certificados</h2>
          @if (d.certificados.length) {
            <div class="cq-certs">
              <ul class="cq-cert-list" role="listbox" aria-label="Certificados">
                @for (c of d.certificados; track c.id) {
                  <li>
                    <button type="button" class="cq-cert-btn" role="option" [attr.aria-selected]="sel()?.id === c.id" [class.is-on]="sel()?.id === c.id"
                      (click)="sel.set(c)">
                      <td-icone nome="award" [tamanho]="18" />
                      <span class="grow"><span class="w-500">{{ c.trilha }}</span><span class="t-12 ink-3">Concluída em {{ c.concluidaEm | date: 'dd/MM/yyyy' }}</span></span>
                    </button>
                  </li>
                }
              </ul>
              @if (sel(); as c) {
                <div class="cq-preview">
                  <article class="cq-paper" aria-label="Prévia do certificado">
                    <span class="cq-kicker">Certificado de conclusão</span>
                    <span class="t-13 ink-3">Certificamos que</span>
                    <span class="cq-person signature">{{ c.nomePessoa }}</span>
                    <span class="t-13 ink-3">concluiu a formação</span>
                    <span class="cq-course">{{ c.trilha }}</span>
                    <dl class="cq-meta">
                      <div><dt>Carga horária</dt><dd>{{ dur(c.cargaMinutos) }}</dd></div>
                      <div><dt>Concluída em</dt><dd>{{ c.concluidaEm | date: 'dd/MM/yyyy' }}</dd></div>
                      <div><dt>Validade</dt><dd>Não expira</dd></div>
                      <div><dt>Código</dt><dd class="mono">{{ c.codigo }}</dd></div>
                    </dl>
                  </article>
                </div>
              }
            </div>
          } @else {
            <div class="empty">
              <td-icone nome="award" [tamanho]="28" />
              <p class="empty-title">Nenhum certificado ainda</p>
              <p class="ink-3">Cada formação concluída gera um certificado em PDF, com código de verificação. Ele não expira.</p>
            </div>
          }
        </section>
      } @else if (dados.error()) {
        <div class="callout callout-risk">Não foi possível carregar suas conquistas agora. Tente de novo em instantes.</div>
      } @else {
        <div class="skel skel-bloco"></div>
      }
    </div>
  `,
})
export default class Conquistas {
  protected readonly dados = httpResource<ConquistasPessoa>(() => '/api/v1/engajamento/conquistas');
  protected readonly dur = duracao;

  /** Certificado aberto na prévia: o mais recente, até a pessoa escolher outro. */
  protected readonly sel = linkedSignal<Certificado | null>(() => this.dados.value()?.certificados[0] ?? null);

  protected readonly obtidas = computed(() => (this.dados.value()?.conquistas ?? []).filter((c) => c.obtidaEm).length);

  protected readonly categorias = computed(() => {
    const todas: Conquista[] = this.dados.value()?.conquistas ?? [];
    return CATEGORIAS.map((c) => {
      const itens = todas.filter((q) => q.categoria === c.id);
      return { ...c, itens, obtidas: itens.filter((q) => q.obtidaEm).length };
    }).filter((c) => c.itens.length > 0);
  });
}
