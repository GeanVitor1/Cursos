import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';

/** Intervalo entre sinais. O servidor credita no máximo 60 s por sinal e fecha a sessão após 90 s sem sinal. */
export const INTERVALO_SINAL_MS = 30_000;
/** Sem interação há mais que isso, a pessoa provavelmente saiu: não manda sinal. */
export const JANELA_INTERACAO_MS = 120_000;

/** Regra do sinal, separada para teste: aba visível e interação recente. */
export function deveSinalizar(visivel: boolean, agora: number, ultimaInteracao: number): boolean {
  return visivel && agora - ultimaInteracao <= JANELA_INTERACAO_MS;
}

/**
 * Tempo de uso (PLANO-TECNICO 2.7): a cada 30 s, com a aba visível e interação nos últimos 2 minutos, avisa o
 * servidor que a pessoa está usando a plataforma (e qual curso está aberto). Não registra cliques nem telas:
 * só "estava aqui" e o curso. Falhas são ignoradas (é medida aproximada, nunca bloqueia o uso).
 */
@Injectable({ providedIn: 'root' })
export class Atividade {
  private readonly http = inject(HttpClient);
  private readonly doc = inject(DOCUMENT);
  private iniciado = false;
  private ultimaInteracao = Date.now();

  /** Curso aberto no player (o player define ao abrir e limpa ao sair). */
  readonly cursoAtual = signal<string | null>(null);

  iniciar(): void {
    if (this.iniciado || typeof window === 'undefined') return;
    this.iniciado = true;
    const marcar = () => this.interagiu();
    for (const evento of ['pointerdown', 'keydown', 'scroll', 'touchstart', 'wheel']) {
      this.doc.addEventListener(evento, marcar, { passive: true, capture: true });
    }
    this.doc.addEventListener('visibilitychange', () => {
      if (this.doc.visibilityState === 'visible') this.interagiu();
    });
    setInterval(() => this.talvezSinalizar(), INTERVALO_SINAL_MS);
  }

  /** Para quem não gera eventos na página (ex.: vídeo tocando dentro do iframe). */
  interagiu(): void {
    this.ultimaInteracao = Date.now();
  }

  private talvezSinalizar(): void {
    if (!deveSinalizar(this.doc.visibilityState === 'visible', Date.now(), this.ultimaInteracao)) return;
    this.http.post('/api/v1/atividade/sinal', { cursoId: this.cursoAtual() }).subscribe({ error: () => undefined });
  }
}
