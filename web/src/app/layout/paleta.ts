import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, output, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { VitrineTrilha } from '../core/api/tipos';
import { MENU } from '../core/navegacao';
import { TemaService } from '../core/tema';
import { Icone } from '../shared/icone';

export type GrupoPaleta = 'Telas' | 'Formações' | 'Ações';

export interface ItemPaleta {
  readonly grupo: GrupoPaleta;
  readonly rotulo: string;
  readonly icone: string;
  readonly rota?: string;
  readonly acao?: 'tema' | 'recolher';
  readonly meta?: string;
}

/** Telas do menu. */
export function telasPaleta(): ItemPaleta[] {
  return MENU.map((i) => ({ grupo: 'Telas', rotulo: i.rotulo, icone: i.icone, rota: i.rota }));
}

/** Sem acento e minúsculo, para "formacao" achar "Formação". */
export function normalizar(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export function filtrar(itens: readonly ItemPaleta[], busca: string): ItemPaleta[] {
  const q = normalizar(busca.trim());
  return q ? itens.filter((i) => normalizar(`${i.rotulo} ${i.meta ?? ''}`).includes(q)) : [...itens];
}

/**
 * Paleta de comandos (Ctrl K ou ⌘ K): ir para telas e formações, e ações rápidas. Setas navegam, Enter abre, Esc fecha.
 */
@Component({
  selector: 'td-paleta',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown)': 'tecla($event)', '(click)': 'clicar($event)' },
  styles: `.cmdk-conta { margin-left: auto; }`,
  template: `
    <div class="cmdk-root is-on">
      <div class="cmdk" role="dialog" aria-modal="true" aria-label="Busca rápida">
        <div class="cmdk-input-row">
          <td-icone nome="search" [tamanho]="18" />
          <input #campo class="cmdk-input" [placeholder]="placeholder()" aria-label="Buscar" role="combobox"
            aria-expanded="true" aria-controls="cmdk-lista" autocomplete="off" [attr.aria-activedescendant]="'cmdk-' + ativo()"
            [value]="busca()" (input)="digitar($any($event.target).value)" />
          <span class="kbd">Esc</span>
        </div>
        <div class="cmdk-list" id="cmdk-lista" role="listbox" aria-label="Resultados">
          @for (i of visiveis(); track i.grupo + i.rotulo + (i.rota ?? i.acao); let n = $index) {
            @if (n === 0 || visiveis()[n - 1].grupo !== i.grupo) {
              <div class="cmdk-group" role="presentation">{{ i.grupo }}</div>
            }
            <button type="button" class="cmdk-item" role="option" [id]="'cmdk-' + n" [class.is-active]="n === ativo()"
              [attr.aria-selected]="n === ativo()" (click)="executar(i)" (mousemove)="ativo.set(n)">
              <td-icone [nome]="i.icone" [tamanho]="16" /><span>{{ i.rotulo }}</span>
              @if (i.meta) { <span class="cmdk-meta">{{ i.meta }}</span> }
            </button>
          } @empty {
            <div class="empty"><div class="empty-title">Nada encontrado</div><div class="t-13">Tente o nome de uma tela ou de uma formação.</div></div>
          }
        </div>
        <div class="cmdk-foot">
          <span><span class="kbd">↑</span><span class="kbd">↓</span> navegar</span>
          <span><span class="kbd">Enter</span> abrir</span>
          <span class="cmdk-conta">{{ visiveis().length }} {{ visiveis().length === 1 ? 'item' : 'itens' }}</span>
        </div>
      </div>
    </div>
  `,
})
export class Paleta {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly tema = inject(TemaService);

  readonly fechar = output();
  readonly recolherMenu = output();

  private readonly campo = viewChild.required<ElementRef<HTMLInputElement>>('campo');
  protected readonly busca = signal('');
  protected readonly ativo = signal(0);
  private readonly formacoes = signal<ItemPaleta[]>([]);
  protected readonly placeholder = signal('Buscar telas e formações…');

  private readonly acoes: ItemPaleta[] = [
    { grupo: 'Ações', rotulo: 'Alternar tema claro/escuro', icone: 'moon', acao: 'tema' },
    { grupo: 'Ações', rotulo: 'Recolher ou expandir o menu', icone: 'panel-left', acao: 'recolher' },
  ];

  /** Telas, formações (só ao buscar, para a lista não ficar enorme) e ações. */
  protected readonly visiveis = computed(() => {
    const q = this.busca().trim();
    return [
      ...filtrar(telasPaleta(), q),
      ...(q ? filtrar(this.formacoes(), q) : []),
      ...filtrar(this.acoes, q),
    ];
  });

  constructor() {
    effect(() => this.campo().nativeElement.focus());
    void this.carregarFormacoes();
  }

  protected digitar(valor: string): void {
    this.busca.set(valor);
    this.ativo.set(0);
  }

  protected tecla(e: KeyboardEvent): void {
    const n = this.visiveis().length;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.ativo.set(Math.min(n - 1, this.ativo() + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.ativo.set(Math.max(0, this.ativo() - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const i = this.visiveis()[this.ativo()];
      if (i) this.executar(i);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.fechar.emit();
    }
    document.getElementById(`cmdk-${this.ativo()}`)?.scrollIntoView({ block: 'nearest' });
  }

  /** Clique no fundo escuro (fora da caixa) fecha. */
  protected clicar(e: MouseEvent): void {
    if ((e.target as HTMLElement).classList.contains('cmdk-root')) this.fechar.emit();
  }

  protected executar(i: ItemPaleta): void {
    this.fechar.emit();
    if (i.acao === 'tema') this.tema.alternar();
    else if (i.acao === 'recolher') this.recolherMenu.emit();
    else if (i.rota) void this.router.navigateByUrl(i.rota);
  }

  /** Formações do catálogo. */
  private async carregarFormacoes(): Promise<void> {
    try {
      const v = await firstValueFrom(this.http.get<VitrineTrilha[]>('/api/v1/aprendizagem/vitrine'));
      this.formacoes.set(v.map((t) => ({ grupo: 'Formações', rotulo: t.titulo, icone: 'book-open', rota: `/trilhas/${t.id}`, meta: t.academia })));
    } catch {
      // sem formações na paleta; as telas continuam funcionando
    }
  }
}
