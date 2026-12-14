import { Injectable, signal } from '@angular/core';

/**
 * Como a pessoa prefere estudar: "visual" (padrão: cenas, animações e simuladores, com texto de apoio) ou
 * "leitura" (o mesmo conteúdo em texto). Os exercícios são iguais nos dois. Preferência só neste navegador.
 */
export type ModoAula = 'visual' | 'leitura';
const CHAVE = 'td.modo-aula';

@Injectable({ providedIn: 'root' })
export class ModoAulaService {
  readonly modo = signal<ModoAula>(this.inicial());

  definir(m: ModoAula): void {
    this.modo.set(m);
    try {
      localStorage.setItem(CHAVE, m);
    } catch {
      // navegação privada: segue sem lembrar
    }
  }

  private inicial(): ModoAula {
    try {
      return localStorage.getItem(CHAVE) === 'leitura' ? 'leitura' : 'visual';
    } catch {
      return 'visual';
    }
  }
}
