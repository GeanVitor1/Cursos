import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { type Bloco, type EstiloCaixa, type ItemLista, type Trecho, urlMidia } from '../core/conteudo';
import { Icone } from './icone';

/**
 * Renderiza os blocos de uma tela. Só interpolação de texto: nenhum HTML vindo do conteúdo chega ao DOM
 * (PLANO-TECNICO 3.5, XSS). Links abrem em outra aba, sem referrer.
 */
@Component({
  selector: 'td-blocos',
  imports: [NgTemplateOutlet, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'pl-blocos' },
  template: `
    <!--
      Trechos sem nenhum espaço entre as tags: qualquer quebra de linha aqui vira um espaço no texto
      ("relacional ," em vez de "relacional,"). O espaço que importa já vem dentro de tr.texto.
    -->
    <ng-template #linha let-trechos
      >@for (tr of comoTrechos(trechos); track $index) {@if (tr.link) {<a class="link" [href]="tr.link" target="_blank" rel="noopener noreferrer nofollow">{{ tr.texto }}</a>} @else if (tr.codigo) {<code>{{ tr.texto }}</code>} @else if (tr.negrito && tr.italico) {<strong><em>{{ tr.texto }}</em></strong>} @else if (tr.negrito) {<strong>{{ tr.texto }}</strong>} @else if (tr.italico) {<em>{{ tr.texto }}</em>} @else {<ng-container>{{ tr.texto }}</ng-container>}}</ng-template
    >

    @for (b of blocos(); track $index) {
      @switch (b.tipo) {
        @case ('paragrafo') {
          <p><ng-container *ngTemplateOutlet="linha; context: { $implicit: b.trechos }" /></p>
        }
        @case ('titulo') {
          @if (b.nivel === 2) {
            <h2><ng-container *ngTemplateOutlet="linha; context: { $implicit: b.trechos }" /></h2>
          } @else if (b.nivel === 3) {
            <h3><ng-container *ngTemplateOutlet="linha; context: { $implicit: b.trechos }" /></h3>
          } @else {
            <h4><ng-container *ngTemplateOutlet="linha; context: { $implicit: b.trechos }" /></h4>
          }
        }
        @case ('lista') {
          @if (b.ordenada) {
            <ol>
              @for (i of b.itens; track $index) {
                <li [style.margin-left.px]="recuo(i)"><ng-container *ngTemplateOutlet="linha; context: { $implicit: i.trechos }" /></li>
              }
            </ol>
          } @else {
            <ul>
              @for (i of b.itens; track $index) {
                <li [style.margin-left.px]="recuo(i)"><ng-container *ngTemplateOutlet="linha; context: { $implicit: i.trechos }" /></li>
              }
            </ul>
          }
        }
        @case ('citacao') {
          <blockquote><ng-container *ngTemplateOutlet="linha; context: { $implicit: b.trechos }" /></blockquote>
        }
        @case ('codigo') {
          <div class="pl-code">
            @if (b.linguagem) { <span class="pl-code-lang">{{ b.linguagem.toUpperCase() }}</span> }
            <pre><code>{{ b.texto }}</code></pre>
          </div>
        }
        @case ('caixa') {
          @if (b.estilo === 'leitura') {
            <!-- Modo leitura: o texto que a cena mostra no modo visual. Sem moldura: é o próprio texto da tela. -->
            <td-blocos class="pl-leitura" [blocos]="b.blocos" [cursoId]="cursoId()" />
          } @else {
          @let c = caixa(b.estilo);
          <aside class="pl-caixa" [attr.data-estilo]="b.estilo" [attr.aria-label]="c.rotulo + (b.titulo ? ': ' + b.titulo : '')">
            <div class="pl-caixa-head">
              <td-icone [nome]="c.icone" [tamanho]="16" />
              <span class="pl-caixa-rotulo">{{ c.rotulo }}</span>
            </div>
            @if (b.titulo) { <div class="pl-caixa-titulo">{{ b.titulo }}</div> }
            <td-blocos class="pl-caixa-corpo" [blocos]="b.blocos" [cursoId]="cursoId()" />
          </aside>
          }
        }
        @case ('tabela') {
          <div class="pl-tabela" role="region" aria-label="Tabela" tabindex="0">
            <table>
              <thead>
                <tr>
                  @for (c of b.cabecalho; track $index) {
                    <th scope="col"><ng-container *ngTemplateOutlet="linha; context: { $implicit: c }" /></th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (l of b.linhas; track $index) {
                  <tr>
                    @for (c of l; track $index) {
                      <td><ng-container *ngTemplateOutlet="linha; context: { $implicit: c }" /></td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
        @case ('imagem') {
          <img [src]="url(b.midia)" [alt]="b.alt" loading="lazy" decoding="async" />
        }
      }
    }
  `,
})
export class Blocos {
  readonly blocos = input.required<readonly Bloco[]>();
  readonly cursoId = input.required<string>();

  protected caixa(estilo: EstiloCaixa): { rotulo: string; icone: string } {
    return CAIXAS[estilo] ?? { rotulo: 'Nota', icone: 'info' };
  }

  protected url(hash: string): string {
    return urlMidia(this.cursoId(), hash);
  }

  protected recuo(i: ItemLista): number {
    return Math.min(i.nivel, 4) * 20;
  }

  protected comoTrechos(t: unknown): readonly Trecho[] {
    return (t as readonly Trecho[] | null) ?? [];
  }
}

/** Rótulo e ícone de cada caixa de explicação. */
const CAIXAS: Record<EstiloCaixa, { rotulo: string; icone: string }> = {
  objetivos: { rotulo: 'Nesta lição você vai', icone: 'target' },
  conceito: { rotulo: 'Conceito novo', icone: 'book-open' },
  retoma: { rotulo: 'Lembra?', icone: 'rotate-ccw' },
  nota: { rotulo: 'Nota', icone: 'info' },
  dica: { rotulo: 'Dica', icone: 'lightbulb' },
  atencao: { rotulo: 'Atenção', icone: 'alert-triangle' },
  'erro-comum': { rotulo: 'Erro comum', icone: 'alert-triangle' },
  destaque: { rotulo: 'Leve com você', icone: 'check-circle' },
  'vida-real': { rotulo: 'Na vida real', icone: 'building' },
  resultado: { rotulo: 'Resultado', icone: 'layers' },
  leitura: { rotulo: 'Leitura', icone: 'book-open' },
};
