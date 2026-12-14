import { Injectable, signal } from '@angular/core';

/**
 * Narração por voz das cenas em passos (td-vz-passos). Cada fala tem um áudio gravado antes, com a mesma voz para
 * todos (gerado por `web/scripts/narracao/gerar.mjs`), em `public/narracao/<chave>.mp3`. A chave sai do próprio
 * texto da fala ({@link chaveDaFala}): mudou o texto, muda a chave, e a fala antiga deixa de tocar até o áudio novo
 * ser gerado. Fala sem áudio (ou voz desligada) volta a aparecer como texto, no ritmo de leitura.
 *
 * Um único elemento de áudio para a aplicação inteira: nunca duas cenas falam ao mesmo tempo.
 */
@Injectable({ providedIn: 'root' })
export class Narracao {
  /** Preferência da pessoa (fica salva): voz ligada ou só o texto. */
  readonly ligada = signal(lerPreferencia());
  /** Chaves que têm áudio (de `narracao/indice.json`). Vazio até carregar. */
  readonly indice = signal<ReadonlySet<string>>(new Set());

  /** Só em desenvolvimento (/dev/narracoes): junta todas as falas que as cenas mostram. */
  readonly coletando = signal(false);
  readonly coletadas = signal<readonly string[]>([]);

  private carregando: Promise<void> | null = null;
  private readonly chaves = new Map<string, Promise<string | null>>();
  private audio: HTMLAudioElement | null = null;
  private dono: object | null = null;
  private encerrar: ((r: ResultadoFala) => void) | null = null;

  /** Endereço do áudio da fala, ou null se ela não tem áudio (ou o navegador não calcula a chave). */
  async url(texto: string): Promise<string | null> {
    const t = normalizarFala(texto);
    if (!t) return null;
    await this.carregar();
    const chave = await this.chave(t);
    return chave && this.indice().has(chave) ? new URL(`narracao/${chave}.mp3`, document.baseURI).href : null;
  }

  /** Toca a fala. Resolve quando ela termina, é interrompida (outra fala, pausa, troca de passo) ou falha. */
  tocar(url: string, dono: object): Promise<ResultadoFala> {
    this.parar();
    const audio = (this.audio ??= new Audio());
    audio.preload = 'auto';
    audio.src = url;
    this.dono = dono;
    return new Promise<ResultadoFala>((resolve) => {
      const fim = (r: ResultadoFala) => {
        audio.onended = audio.onerror = null;
        if (this.encerrar === fim) this.encerrar = null;
        resolve(r);
      };
      this.encerrar = fim;
      audio.onended = () => fim({ estado: 'fim', duracaoMs: (audio.duration || 0) * 1000 });
      audio.onerror = () => fim({ estado: 'erro', duracaoMs: 0 });
      audio.play().catch(() => fim({ estado: 'erro', duracaoMs: 0 }));
    });
  }

  /** Para a fala atual. Com `dono`, só para se a fala for dele (uma cena não cala a outra). */
  parar(dono?: object): void {
    if (dono && this.dono !== dono) return;
    this.audio?.pause();
    this.dono = null;
    this.encerrar?.({ estado: 'interrompido', duracaoMs: 0 });
  }

  alternarLigada(): void {
    const v = !this.ligada();
    this.ligada.set(v);
    if (!v) this.parar();
    try {
      localStorage.setItem(CHAVE_PREFERENCIA, v ? 'ligada' : 'desligada');
    } catch {
      // armazenamento bloqueado: a escolha vale só nesta visita
    }
  }

  /** Registra a fala que uma cena mostrou (só durante a coleta de /dev/narracoes). */
  registrar(texto: string): void {
    const t = normalizarFala(texto);
    if (!this.coletando() || !t || this.coletadas().includes(t)) return;
    this.coletadas.update((l) => [...l, t]);
  }

  private carregar(): Promise<void> {
    return (this.carregando ??= fetch(new URL('narracao/indice.json', document.baseURI).href, { cache: 'no-cache' })
      .then((r) => (r.ok ? (r.json() as Promise<{ falas?: Record<string, unknown> }>) : { falas: {} }))
      .then((j) => this.indice.set(new Set(Object.keys(j.falas ?? {}))))
      .catch(() => undefined));
  }

  private chave(t: string): Promise<string | null> {
    let p = this.chaves.get(t);
    if (!p) {
      p = chaveDaFala(t).catch(() => null);
      this.chaves.set(t, p);
    }
    return p;
  }
}

export interface ResultadoFala {
  readonly estado: 'fim' | 'interrompido' | 'erro';
  readonly duracaoMs: number;
}

const CHAVE_PREFERENCIA = 'td-narracao';

function lerPreferencia(): boolean {
  try {
    return localStorage.getItem(CHAVE_PREFERENCIA) !== 'desligada';
  } catch {
    return true;
  }
}

/** Mesma normalização do gerador (`web/scripts/narracao/gerar.mjs`): espaços colapsados, sem pontas. */
export function normalizarFala(texto: string): string {
  return (texto ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** Chave do áudio: os 20 primeiros dígitos hexadecimais do SHA-256 do texto normalizado (igual ao gerador). */
export async function chaveDaFala(texto: string): Promise<string> {
  const bytes = new TextEncoder().encode(normalizarFala(texto));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
}
