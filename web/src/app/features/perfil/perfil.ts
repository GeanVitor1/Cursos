import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { exportar, importar } from '../../core/local/estado';
import { Sessao } from '../../core/sessao';
import { Avatar } from '../../shared/avatar';
import { Icone } from '../../shared/icone';

/**
 * Perfil local: o nome (aparece no topo e nos certificados) e o arquivo do estudo, para levar o progresso
 * para outro navegador ou aparelho. Tudo fica neste navegador; nada vai para servidor nenhum.
 */
@Component({
  selector: 'td-perfil',
  imports: [Avatar, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './perfil.html',
  styleUrl: './perfil.css',
})
export default class Perfil {
  private readonly http = inject(HttpClient);
  protected readonly sessao = inject(Sessao);
  protected readonly nome = signal(this.sessao.usuario()?.nome ?? '');
  protected readonly aviso = signal<string | null>(null);
  protected readonly salvando = signal(false);

  protected async salvarNome(): Promise<void> {
    const nome = this.nome().trim();
    if (!nome) return;
    this.salvando.set(true);
    try {
      await firstValueFrom(this.http.put('/api/v1/me/perfil', { nome }));
      await this.sessao.carregar(true);
      this.aviso.set('Nome salvo.');
    } finally {
      this.salvando.set(false);
    }
  }

  protected baixar(): void {
    const blob = new Blob([exportar()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `meu-estudo-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    this.aviso.set('Arquivo do estudo baixado.');
  }

  protected async carregarArquivo(e: Event): Promise<void> {
    const arquivo = (e.target as HTMLInputElement).files?.[0];
    if (!arquivo) return;
    if (!confirm('Trocar todo o estudo deste navegador pelo do arquivo? O progresso atual daqui será substituído.')) return;
    if (importar(await arquivo.text())) {
      location.reload();
    } else {
      this.aviso.set('Esse arquivo não é um estudo exportado daqui.');
    }
  }
}
