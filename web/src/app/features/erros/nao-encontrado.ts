import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'td-nao-encontrado',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page page-narrow">
      <h1 class="page-title">Página não encontrada</h1>
      <p class="page-sub">O endereço pode ter mudado.</p>
      <a class="btn mt-24" routerLink="/">Voltar ao início</a>
    </div>
  `,
})
export default class NaoEncontrado {}
