import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Confirmar, pedidoRefazerCurso, pedidoRefazerFormacao } from '../../shared/confirmar';

/** Só em desenvolvimento (rota dev/confirmar): abre o diálogo de confirmação real, para conferir o visual. */
@Component({
  selector: 'td-confirmar-demo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <h1 class="page-title">Diálogo de confirmação</h1>
      <div class="row gap-8 mt-16">
        <button type="button" class="btn" (click)="curso()" data-acao="demo-curso">Refazer curso</button>
        <button type="button" class="btn" (click)="formacao()" data-acao="demo-formacao">Refazer formação</button>
        <button type="button" class="btn" (click)="tema()">Alternar tema</button>
      </div>
      <p class="mt-16 ink-3">Resposta: {{ resposta() }}</p>
    </div>
  `,
})
export default class ConfirmarDemo {
  private readonly confirmar = inject(Confirmar);
  protected readonly resposta = signal('-');

  protected async curso(): Promise<void> {
    this.resposta.set(String(await this.confirmar.pedir(pedidoRefazerCurso('Segurança da informação · Nível 1: Phishing e golpes'))));
  }

  protected async formacao(): Promise<void> {
    this.resposta.set(String(await this.confirmar.pedir(pedidoRefazerFormacao('Segurança da informação', 2))));
  }

  protected tema(): void {
    const r = document.documentElement;
    r.dataset['theme'] = r.dataset['theme'] === 'dark' ? 'light' : 'dark';
  }
}
