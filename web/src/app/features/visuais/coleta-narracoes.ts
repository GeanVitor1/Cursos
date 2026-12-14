import { ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import type { VisualTela } from '../../core/conteudo';
import { Narracao } from './comum/narracao';
import { Visual } from './visual';

interface CenaExportada {
  readonly curso: string;
  readonly modulo: number;
  readonly tela: number;
  readonly titulo: string;
  readonly visual: VisualTela;
}

/** Onde o gerador (`node web/scripts/narracao/gerar.mjs coletar`) espera as falas. */
const RECEPTOR = 'http://localhost:4399/falas';

/**
 * Coleta das falas da narração (só em desenvolvimento: /dev/narracoes). Abre, uma a uma, todas as cenas dos cursos
 * (exportadas por `td-conteudo exportar-visuais` em `public/dev-narracoes/cenas.json`), passa por todos os passos e
 * por todas as variações (botões `.vz-seg`) e junta cada fala que o `td-vz-passos` mostrou. No fim, envia a lista para
 * o gerador de áudio. Precisa de navegador de verdade porque parte das falas é calculada pelo componente.
 */
@Component({
  selector: 'td-coleta-narracoes',
  imports: [Visual],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `.coleta { max-width: 980px; padding: 24px; } .coleta-palco { margin-top: 16px; }`,
  template: `
    <div class="pl-stage coleta">
      <h1 class="pl-title">Coleta das falas da narração</h1>
      <p>{{ estado() }}</p>
      <p class="t-13 ink-3">Cena {{ indice() + 1 }} de {{ cenas().length }} · {{ narracao.coletadas().length }} fala(s)</p>
      <button type="button" class="btn btn-primary" (click)="coletar()" [disabled]="rodando()" data-teste="coletar">Coletar</button>
      <div #palco class="coleta-palco">
        @if (atual(); as c) {
          <p class="t-12 ink-3">{{ c.curso }} · módulo {{ c.modulo }} · tela {{ c.tela }} · {{ c.visual.componente }}</p>
          @for (v of [c.visual]; track v) {
            <td-visual [visual]="v" />
          }
        }
      </div>
    </div>
  `,
})
export default class ColetaNarracoes {
  protected readonly narracao = inject(Narracao);
  protected readonly cenas = signal<readonly CenaExportada[]>([]);
  protected readonly indice = signal(0);
  protected readonly atual = signal<CenaExportada | null>(null);
  protected readonly rodando = signal(false);
  protected readonly estado = signal('Carregando as cenas…');
  private readonly palco = viewChild.required<ElementRef<HTMLElement>>('palco');

  constructor() {
    fetch('dev-narracoes/cenas.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((c: CenaExportada[]) => {
        this.cenas.set(c);
        this.estado.set('Pronto. Toque em Coletar.');
        // ?cena=N abre só a cena N (1 = primeira), para ouvir a narração dela.
        const n = Number(new URLSearchParams(location.search).get('cena'));
        if (n >= 1 && n <= c.length) {
          this.indice.set(n - 1);
          this.atual.set(c[n - 1]);
          this.estado.set('Cena aberta para ouvir. Toque no play.');
        }
      })
      .catch(() => this.estado.set('Não achei dev-narracoes/cenas.json. Rode: dotnet run --project tools/TreinamentosDaten.Conteudo.Cli -- exportar-visuais conteudo'));
  }

  protected async coletar(): Promise<void> {
    this.rodando.set(true);
    this.narracao.coletando.set(true);
    this.narracao.coletadas.set([]);
    // Voz desligada na coleta (sem mexer na preferência salva): só junta os textos, sem tocar nada.
    const ligada = this.narracao.ligada();
    this.narracao.ligada.set(false);
    const cenas = this.cenas();
    for (let i = 0; i < cenas.length; i++) {
      this.indice.set(i);
      this.estado.set(`Passando pelas cenas…`);
      this.atual.set(null);
      await esperar(30);
      this.atual.set(cenas[i]);
      await this.percorrer();
    }
    this.atual.set(null);
    const falas = this.narracao.coletadas();
    (window as unknown as { __falas: readonly string[] }).__falas = falas;
    try {
      const r = await fetch(RECEPTOR, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ falas }) });
      this.estado.set(r.ok ? `Pronto: ${falas.length} fala(s) enviadas ao gerador.` : `O gerador respondeu ${r.status}.`);
    } catch {
      this.estado.set(`${falas.length} fala(s) coletadas, mas o gerador não está escutando em ${RECEPTOR}. Rode "node web/scripts/narracao/gerar.mjs coletar" e colete de novo.`);
    }
    this.narracao.coletando.set(false);
    this.narracao.ligada.set(ligada);
    this.rodando.set(false);
  }

  /** Espera a cena carregar e toca em cada variação e em cada passo dela. */
  private async percorrer(): Promise<void> {
    const raiz = this.palco().nativeElement;
    for (let t = 0; t < 40 && !raiz.querySelector('td-visual > :not(.vz-topo):not(.skel)'); t++) await esperar(50);
    await esperar(80);
    await this.passos(raiz);
    const variacoes = Array.from(raiz.querySelectorAll<HTMLButtonElement>('.vz-seg button'));
    for (const b of variacoes) {
      b.click();
      await esperar(60);
      await this.passos(raiz);
    }
  }

  private async passos(raiz: HTMLElement): Promise<void> {
    const grupos = Array.from(raiz.querySelectorAll<HTMLElement>('td-vz-passos'));
    for (const g of grupos) {
      const n = g.querySelectorAll('.vz-ponto').length;
      for (let p = 0; p < n; p++) {
        g.querySelectorAll<HTMLButtonElement>('.vz-ponto')[p]?.click();
        await esperar(40);
      }
    }
  }
}

function esperar(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
