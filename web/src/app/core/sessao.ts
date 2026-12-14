import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { UsuarioSessao } from './api/tipos';
import { type Role } from './roles';

/**
 * Sessão do estudante. Este site é pessoal e sem login: a "sessão" vem da API local (core/local/api-local.ts),
 * que devolve sempre o mesmo estudante, com o nome escolhido em Meu perfil.
 */
@Injectable({ providedIn: 'root' })
export class Sessao {
  private readonly http = inject(HttpClient);
  private carregando: Promise<UsuarioSessao> | null = null;

  readonly usuario = signal<UsuarioSessao | null>(null);
  readonly autenticado = computed(() => this.usuario()?.autenticado === true);
  readonly roles = computed(() => new Set(this.usuario()?.roles ?? []));
  readonly primeiroNome = computed(() => (this.usuario()?.nome ?? '').split(' ')[0] ?? '');

  /** Carrega uma vez e reaproveita; `forcar` busca de novo (depois de trocar o nome, por exemplo). */
  carregar(forcar = false): Promise<UsuarioSessao> {
    if (!forcar && this.usuario()) {
      return Promise.resolve(this.usuario()!);
    }
    this.carregando ??= firstValueFrom(this.http.get<UsuarioSessao>('/bff/user')).then((u) => {
      this.usuario.set(u);
      this.carregando = null;
      return u;
    });
    return this.carregando;
  }

  tem(role: Role): boolean {
    return this.roles().has(role);
  }
}
