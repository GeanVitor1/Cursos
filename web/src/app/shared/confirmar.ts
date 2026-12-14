import {
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EnvironmentInjector,
  Injectable,
  afterNextRender,
  createComponent,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { Icone } from './icone';

/** Um lado do "antes → depois" (ex.: 100% concluído → 0%). */
export interface EstadoConfirmacao {
  rotulo: string;
  percentual: number;
  legenda: string;
}

/** Uma linha curta com ícone: o que muda ou o que fica. */
export interface LinhaConfirmacao {
  icone: string;
  titulo: string;
  texto: string;
  tom: 'muda' | 'fica';
}

/** O que o diálogo mostra. */
export interface PedidoConfirmacao {
  /** Pergunta principal, curta. */
  titulo: string;
  /** Do que se trata (nome do curso, da formação), num selo abaixo do título. */
  assunto?: string;
  /** Ícone do selo do assunto. */
  iconeAssunto?: string;
  /** Mostra a mudança em vez de descrevê-la: barra de progresso antes e depois. */
  antes?: EstadoConfirmacao;
  depois?: EstadoConfirmacao;
  linhas?: LinhaConfirmacao[];
  /** Texto do botão que confirma. */
  confirmar: string;
  /** Ícone do topo e do botão de confirmar. */
  icone?: string;
}

/**
 * Diálogo de confirmação no visual da plataforma (claro e escuro), no lugar do confirm() do navegador.
 * Usa o <dialog> nativo: Esc e clique fora cancelam e o foco fica preso no diálogo. Ao abrir, o foco vai para o
 * título (o leitor de tela anuncia a pergunta) e o Tab chega primeiro em "Cancelar".
 */
@Component({
  selector: 'td-confirmar',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let p = pedido();
    <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -- clique fora fecha; pelo teclado, Esc fecha (evento cancel). -->
    <dialog #dlg class="cf" aria-labelledby="cf-titulo" (cancel)="$event.preventDefault(); fechar(false)" (click)="fora($event)">
      <div class="cf-corpo">
        <div class="cf-topo">
          <span class="cf-ic" aria-hidden="true"><td-icone [nome]="p.icone ?? 'info'" [tamanho]="20" /></span>
          <div class="cf-cab">
            <h2 class="cf-titulo" id="cf-titulo" tabindex="-1" autofocus>{{ p.titulo }}</h2>
            @if (p.assunto) {
              <span class="cf-assunto"><td-icone [nome]="p.iconeAssunto ?? 'book-open'" [tamanho]="14" />{{ p.assunto }}</span>
            }
          </div>
        </div>

        @if (p.antes && p.depois) {
          <div class="cf-troca" role="img" [attr.aria-label]="p.antes.rotulo + ': ' + p.antes.legenda + '. ' + p.depois.rotulo + ': ' + p.depois.legenda + '.'">
            <div class="cf-estado is-antes">
              <span class="cf-estado-rot">{{ p.antes.rotulo }}</span>
              <div class="cf-barra"><i [style.width.%]="p.antes.percentual"></i></div>
              <span class="cf-estado-leg"><td-icone nome="check-circle" [tamanho]="14" />{{ p.antes.legenda }}</span>
            </div>
            <span class="cf-seta" aria-hidden="true"><td-icone nome="arrow-right" [tamanho]="16" /></span>
            <div class="cf-estado is-depois">
              <span class="cf-estado-rot">{{ p.depois.rotulo }}</span>
              <div class="cf-barra"><i [style.width.%]="p.depois.percentual"></i></div>
              <span class="cf-estado-leg"><td-icone nome="play" [tamanho]="13" />{{ p.depois.legenda }}</span>
            </div>
          </div>
        }

        @if (p.linhas?.length) {
          <ul class="cf-linhas">
            @for (l of p.linhas; track l.titulo) {
              <li class="cf-linha" [attr.data-tom]="l.tom">
                <span class="cf-linha-ic" aria-hidden="true"><td-icone [nome]="l.icone" [tamanho]="16" /></span>
                <span><strong>{{ l.titulo }}</strong> {{ l.texto }}</span>
              </li>
            }
          </ul>
        }
      </div>
      <div class="cf-acoes">
        <button type="button" class="btn" (click)="fechar(false)" data-acao="cancelar">Cancelar</button>
        <button type="button" class="btn btn-primary" (click)="fechar(true)" data-acao="confirmar">
          @if (p.icone) { <td-icone [nome]="p.icone" [tamanho]="16" /> }{{ p.confirmar }}
        </button>
      </div>
    </dialog>
  `,
  styles: `
    .cf {
      width: min(520px, calc(100vw - 24px)); max-height: calc(100dvh - 24px);
      padding: 0; border: 1px solid var(--line); border-radius: 20px;
      background: var(--surface); color: var(--ink); box-shadow: var(--shadow-pop);
      overflow: auto;
    }
    .cf[open] { animation: cf-entra 240ms var(--ease) both; }
    .cf::backdrop { background: rgba(10, 14, 22, .5); backdrop-filter: blur(3px); animation: fadeIn 240ms var(--ease) both; }
    @keyframes cf-entra { from { opacity: 0; transform: translateY(12px) scale(.97); } to { opacity: 1; transform: none; } }

    .cf-corpo { padding: 24px 24px 4px; }
    .cf-topo { display: flex; gap: 14px; align-items: flex-start; }
    .cf-ic {
      display: inline-flex; align-items: center; justify-content: center; flex: none; width: 40px; height: 40px;
      border-radius: 12px; background: var(--copper-soft); color: var(--copper-ink);
    }
    .cf-cab { min-width: 0; }
    .cf-titulo { font-size: 19px; font-weight: 700; letter-spacing: -.01em; line-height: 1.3; padding-top: 1px; }
    .cf-titulo:focus { outline: none; }
    .cf-assunto {
      display: inline-flex; align-items: center; gap: 6px; max-width: 100%; margin-top: 6px;
      padding: 4px 10px 4px 8px; border-radius: 8px; background: var(--surface-2);
      font-size: 13px; font-weight: 600; color: var(--ink-2);
    }

    /* Antes → depois: a barra cheia que vira vazia mostra o que "do zero" quer dizer. */
    .cf-troca {
      display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px;
      margin-top: 20px; padding: 16px; border-radius: 14px; background: var(--surface-2);
    }
    .cf-estado { display: grid; gap: 7px; min-width: 0; }
    .cf-estado-rot { font-size: 11.5px; font-weight: 600; color: var(--ink-3); letter-spacing: .02em; }
    .cf-barra { height: 8px; border-radius: 99px; background: var(--surface-3); overflow: hidden; }
    .cf-barra i { display: block; height: 100%; border-radius: inherit; }
    .is-antes .cf-barra i { background: var(--ok); }
    .is-depois .cf-barra i { background: var(--copper); min-width: 8px; animation: cf-esvazia 700ms 200ms var(--ease) both; }
    @keyframes cf-esvazia { from { width: 100%; } }
    .cf-estado-leg { display: inline-flex; align-items: center; gap: 5px; font-size: 13px; font-weight: 600; }
    .is-antes .cf-estado-leg { color: var(--ok-ink); }
    .is-depois .cf-estado-leg { color: var(--copper-ink); }
    .cf-seta {
      display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; border-radius: 50%;
      background: var(--surface); color: var(--ink-3); box-shadow: var(--shadow-1);
    }

    .cf-linhas { display: grid; gap: 10px; margin-top: 18px; padding: 0; list-style: none; }
    .cf-linha { display: flex; align-items: center; gap: 12px; font-size: 14px; line-height: 1.45; color: var(--ink-2); }
    .cf-linha strong { color: var(--ink); font-weight: 600; }
    .cf-linha-ic { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 30px; height: 30px; border-radius: 9px; }
    .cf-linha[data-tom="muda"] .cf-linha-ic { background: var(--warn-soft); color: var(--warn-ink); }
    .cf-linha[data-tom="fica"] .cf-linha-ic { background: var(--ok-soft); color: var(--ok-ink); }

    .cf-acoes { display: flex; justify-content: flex-end; gap: 8px; margin-top: 20px; padding: 16px 24px; border-top: 1px solid var(--line); }

    @media (max-width: 520px) {
      .cf-corpo { padding: 20px 18px 4px; }
      .cf-troca { grid-template-columns: 1fr; }
      .cf-seta { justify-self: center; transform: rotate(90deg); }
      .cf-acoes { flex-direction: column-reverse; padding: 14px 18px 18px; }
      .cf-acoes .btn { width: 100%; }
    }
    @media (prefers-reduced-motion: reduce) {
      .cf[open], .cf::backdrop, .is-depois .cf-barra i { animation: none; }
    }
  `,
})
export class ConfirmarDialogo {
  readonly pedido = input.required<PedidoConfirmacao>();
  readonly resposta = output<boolean>();
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  private respondido = false;

  constructor() {
    afterNextRender(() => this.dlg().nativeElement.showModal());
  }

  protected fechar(sim: boolean): void {
    if (this.respondido) return;
    this.respondido = true;
    this.dlg().nativeElement.close();
    this.resposta.emit(sim);
  }

  /** Clique no fundo escurecido (fora da caixa) cancela. */
  protected fora(e: MouseEvent): void {
    if (e.target === this.dlg().nativeElement) {
      const r = this.dlg().nativeElement.getBoundingClientRect();
      const dentro = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!dentro) this.fechar(false);
    }
  }
}

/** Abre o diálogo de confirmação e devolve se a pessoa confirmou. */
@Injectable({ providedIn: 'root' })
export class Confirmar {
  private readonly app = inject(ApplicationRef);
  private readonly injetor = inject(EnvironmentInjector);

  pedir(pedido: PedidoConfirmacao): Promise<boolean> {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ref = createComponent(ConfirmarDialogo, { environmentInjector: this.injetor, hostElement: host });
    ref.setInput('pedido', pedido);
    this.app.attachView(ref.hostView);
    const foco = document.activeElement as HTMLElement | null;
    return new Promise<boolean>((resolver) => {
      ref.instance.resposta.subscribe((sim) => {
        resolver(sim);
        this.app.detachView(ref.hostView);
        ref.destroy();
        host.remove();
        foco?.focus?.(); // devolve o foco para o botão que abriu
      });
    });
  }
}

/** Refazer um curso: mesmos textos em todas as telas. */
export const pedidoRefazerCurso = (curso: string): PedidoConfirmacao => ({
  titulo: 'Refazer este curso do zero?',
  assunto: curso,
  iconeAssunto: 'book-open',
  antes: { rotulo: 'Agora', percentual: 100, legenda: 'Concluído' },
  depois: { rotulo: 'Depois', percentual: 0, legenda: 'Recomeça na lição 1' },
  linhas: [
    { tom: 'muda', icone: 'rotate-ccw', titulo: 'Recomeça:', texto: 'lições, exercícios e prova.' },
    { tom: 'fica', icone: 'award', titulo: 'Fica com você:', texto: 'os pontos e os certificados já ganhos.' },
  ],
  confirmar: 'Refazer do zero',
  icone: 'rotate-ccw',
});

/** Refazer a formação inteira. */
export const pedidoRefazerFormacao = (formacao: string, cursos: number): PedidoConfirmacao => ({
  titulo: 'Refazer a formação do zero?',
  assunto: formacao,
  iconeAssunto: 'layers',
  antes: { rotulo: 'Agora', percentual: 100, legenda: cursos === 1 ? '1 de 1 curso' : `${cursos} de ${cursos} cursos` },
  depois: { rotulo: 'Depois', percentual: 0, legenda: `0 de ${cursos} ${cursos === 1 ? 'curso' : 'cursos'}` },
  linhas: [
    { tom: 'muda', icone: 'rotate-ccw', titulo: 'Recomeça:', texto: cursos === 1 ? 'o curso, com lições, exercícios e prova.' : `os ${cursos} cursos, com lições, exercícios e provas.` },
    { tom: 'fica', icone: 'award', titulo: 'Fica com você:', texto: 'os pontos e o certificado da formação.' },
  ],
  confirmar: 'Refazer formação',
  icone: 'rotate-ccw',
});
