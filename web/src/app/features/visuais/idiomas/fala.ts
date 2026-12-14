import { Injectable, signal } from '@angular/core';

/**
 * Voz em inglês das cenas de idiomas: usa a voz do próprio aparelho (Web Speech API), sem gerar arquivos. A voz
 * varia um pouco entre celular e computador; quando o navegador não tem voz em inglês, a cena continua funcionando
 * só com o texto. Uma fala de cada vez: começar outra interrompe a anterior.
 */
@Injectable({ providedIn: 'root' })
export class FalaIdioma {
  /** O navegador sabe falar? (false em navegadores sem a API, e nos testes). */
  readonly disponivel = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  /** Texto que está sendo falado agora (para a cena acender o botão). */
  readonly falando = signal<string | null>(null);
  /** O aparelho tem alguma voz em inglês? (as vozes chegam aos poucos: começa true e confere quando a lista chega). */
  readonly temIngles = signal(true);

  constructor() {
    if (!this.disponivel) {
      this.temIngles.set(false);
      return;
    }
    const conferir = () => {
      const vozes = window.speechSynthesis.getVoices();
      if (vozes.length > 0) this.temIngles.set(vozes.some((v) => v.lang.toLowerCase().startsWith('en')));
    };
    conferir();
    window.speechSynthesis.addEventListener?.('voiceschanged', conferir);
    // Alguns navegadores nunca avisam: sem lista depois de 1,5 s, considera que não há voz.
    setTimeout(() => {
      if (window.speechSynthesis.getVoices().length === 0) this.temIngles.set(false);
    }, 1500);
  }

  /**
   * Fala o texto. `lento` reduz a velocidade (para ouvir cada som); `tom` muda um pouco a altura da voz para
   * distinguir personagens. Resolve quando a fala termina, é interrompida ou falha.
   */
  falar(texto: string, opcoes: { idioma?: string; lento?: boolean; tom?: number } = {}): Promise<void> {
    const t = texto.trim();
    if (!this.disponivel || !t) return Promise.resolve();
    const sintese = window.speechSynthesis;
    sintese.cancel();
    const idioma = opcoes.idioma || 'en-US';
    return new Promise((resolve) => {
      const u = new SpeechSynthesisUtterance(t);
      u.lang = idioma;
      const voz = escolherVoz(sintese.getVoices(), idioma);
      if (voz) u.voice = voz;
      u.rate = opcoes.lento ? 0.6 : 0.9;
      u.pitch = opcoes.tom ?? 1;
      const fim = () => {
        if (this.falando() === t) this.falando.set(null);
        resolve();
      };
      u.onend = fim;
      u.onerror = fim;
      this.falando.set(t);
      sintese.speak(u);
    });
  }

  parar(): void {
    if (this.disponivel) window.speechSynthesis.cancel();
    this.falando.set(null);
  }
}

/** Prefere uma voz do idioma exato (en-US), depois qualquer inglês; entre elas, as de melhor qualidade. */
export function escolherVoz(vozes: readonly SpeechSynthesisVoice[], idioma: string): SpeechSynthesisVoice | null {
  const base = idioma.slice(0, 2).toLowerCase();
  const doIdioma = vozes.filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(base));
  if (doIdioma.length === 0) return null;
  const nota = (v: SpeechSynthesisVoice) =>
    (v.lang.replace('_', '-').toLowerCase() === idioma.toLowerCase() ? 4 : 0) +
    (/natural|neural|online|premium|enhanced/i.test(v.name) ? 2 : 0) +
    (/google|microsoft|samantha|daniel/i.test(v.name) ? 1 : 0);
  return [...doIdioma].sort((a, b) => nota(b) - nota(a))[0];
}
