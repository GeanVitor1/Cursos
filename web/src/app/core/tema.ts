import { DOCUMENT, Injectable, inject, signal } from '@angular/core';

export type Tema = 'light' | 'dark';
const CHAVE = 'td.tema';

/** Tema claro/escuro (tokens do protótipo em styles/core.css). Preferência só neste navegador. */
@Injectable({ providedIn: 'root' })
export class TemaService {
  private readonly doc = inject(DOCUMENT);
  readonly tema = signal<Tema>(this.inicial());

  constructor() {
    this.aplicar(this.tema());
  }

  alternar(): void {
    const novo: Tema = this.tema() === 'dark' ? 'light' : 'dark';
    this.tema.set(novo);
    this.aplicar(novo);
    try {
      localStorage.setItem(CHAVE, novo);
    } catch {
      // navegação privada: segue sem lembrar
    }
  }

  private inicial(): Tema {
    try {
      const salvo = localStorage.getItem(CHAVE);
      if (salvo === 'light' || salvo === 'dark') {
        return salvo;
      }
    } catch {
      // ignora
    }
    return this.doc.defaultView?.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  private aplicar(t: Tema): void {
    this.doc.documentElement.dataset['theme'] = t;
    this.doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#0A0C10' : '#F4F5F7');
  }
}
