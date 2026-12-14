import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Atividade } from '../core/atividade';
import { MENU, TELA_INICIAL } from '../core/navegacao';
import { Sessao } from '../core/sessao';
import { TemaService } from '../core/tema';
import { Avatar } from '../shared/avatar';
import { Icone } from '../shared/icone';
import { Logo } from '../shared/logo';
import { Paleta } from './paleta';

const CHAVE_RECOLHIDO = 'td.menu-recolhido';

/** Shell: menu lateral (barra inferior no celular), busca (Ctrl K), tema e o atalho para o perfil. */
@Component({
  selector: 'td-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icone, Avatar, Logo, Paleta],
  host: { '(document:keydown)': 'atalho($event)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.html',
  styleUrl: './shell.css',
})
export default class Shell {
  protected readonly sessao = inject(Sessao);
  protected readonly tema = inject(TemaService);

  constructor() {
    inject(Atividade).iniciar();
  }

  protected readonly menu = MENU;
  protected readonly menuCelular = MENU.filter((i) => i.celular).slice(0, 4);
  protected readonly inicio = TELA_INICIAL;
  protected readonly nome = computed(() => this.sessao.usuario()?.nome ?? '');

  protected readonly recolhido = signal(this.lerRecolhido());
  protected readonly paleta = signal(false);
  protected readonly mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  private focoAntes: HTMLElement | null = null;

  /** Ctrl K (⌘ K no Mac) abre ou fecha a paleta de comandos, de qualquer tela, até com o foco num campo. */
  protected atalho(e: KeyboardEvent): void {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (this.paleta()) this.fecharPaleta();
      else this.abrirPaleta();
    }
  }

  protected abrirPaleta(): void {
    this.focoAntes = document.activeElement as HTMLElement | null;
    this.paleta.set(true);
  }

  protected fecharPaleta(): void {
    this.paleta.set(false);
    this.focoAntes?.focus();
  }

  protected alternarRecolhido(): void {
    const v = !this.recolhido();
    this.recolhido.set(v);
    try {
      localStorage.setItem(CHAVE_RECOLHIDO, String(v));
    } catch {
      // ignora
    }
  }

  private lerRecolhido(): boolean {
    try {
      return localStorage.getItem(CHAVE_RECOLHIDO) === 'true';
    } catch {
      return false;
    }
  }
}
