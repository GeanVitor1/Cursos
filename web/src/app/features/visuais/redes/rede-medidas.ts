import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import { Icone } from '../../../shared/icone';
import type { PassoGuia } from '../comum/guia';
import { Aparelho } from './aparelho';
import { type Conexao, type Tarefa, tempoDaTarefa, textoBanda, textoTempo, vazaoMbps } from './medidas-logica';

/**
 * Cena "rede-medidas": banda, latência e vazão mexendo ao vivo no tempo de uma tarefa. A conexão é um cano entre o
 * notebook e o servidor: a grossura é a banda, o comprimento (e o relógio) é a latência, e as faixas coloridas são
 * as pessoas dividindo o mesmo cano (a vazão de cada uma).
 *
 * ```yaml
 * visual:
 *   componente: rede-medidas
 *   inicio: { banda: 50, latencia: 80, pessoas: 1 }     # opcional
 *   missoes:                                              # opcional (há três missões padrão)
 *     - id: download                                      # download | remoto | dividir (o que muda é a meta)
 *       texto: "Baixe a atualização de 4 GB em até 2 minutos."
 *       megabytes: 4000
 *       idasEVoltas: 3
 *       meta: 120                                         # segundos (download, remoto) ou pessoas (dividir)
 * ```
 *
 * Exercício (trava o Continuar): cumprir as missões.
 */
export interface DadosRedeMedidas {
  readonly componente?: string;
  readonly titulo?: string;
  readonly inicio?: { readonly banda?: number; readonly latencia?: number; readonly pessoas?: number };
  readonly missoes?: readonly Missao[];
}

interface Missao {
  readonly id: 'download' | 'remoto' | 'dividir';
  readonly texto: string;
  readonly tarefa: string;
  readonly megabytes: number;
  readonly idasEVoltas: number;
  readonly meta: number;
  readonly cumprida: string;
}

const MISSOES_PADRAO: readonly Missao[] = [
  {
    id: 'download', tarefa: 'Baixar a atualização (4 GB)', megabytes: 4000, idasEVoltas: 3, meta: 120,
    texto: 'A TI precisa baixar uma atualização de 4 GB. Hoje leva muito tempo. Faça o download terminar em até 2 minutos mexendo no que você acha que resolve.',
    cumprida: 'O que resolveu foi a banda: arquivo grande é muito dado passando pelo cano, então um cano mais grosso termina antes. Mexer na latência quase não mudou nada aqui.',
  },
  {
    id: 'remoto', tarefa: 'Um clique no sistema remoto (30 KB)', megabytes: 0.03, idasEVoltas: 1, meta: 0.1,
    texto: 'Agora o Bruno usa um sistema remoto: cada clique vai até o servidor e volta, trazendo pouco dado. Faça cada clique responder em até 0,10 s.',
    cumprida: 'Aqui o que pesa é a viagem: o clique traz pouquíssimo dado, mas precisa ir e voltar. Só diminuir a latência (servidor mais perto, caminho melhor) deixa o clique rápido. Banda maior não ajuda.',
  },
  {
    id: 'dividir', tarefa: 'Baixar a atualização (4 GB)', megabytes: 4000, idasEVoltas: 3, meta: 6,
    texto: 'Seis colegas vão baixar a mesma atualização, ao mesmo tempo, pela mesma conexão. Coloque 6 pessoas e veja o que sobra para cada um.',
    cumprida: 'A banda é do cano inteiro; a vazão é o que chega de fato para você. Com seis pessoas dividindo, cada uma recebe um sexto, e o download de cada uma demora seis vezes mais.',
  },
];

/** Escala logarítmica da banda: 0 → 1 Mbps, 100 → 1 Gbps. */
function bandaDaPos(p: number): number {
  const v = Math.pow(10, (p / 100) * 3);
  return v < 10 ? Math.round(v * 2) / 2 : v < 100 ? Math.round(v / 5) * 5 : Math.round(v / 10) * 10;
}
function posDaBanda(b: number): number {
  return Math.round((Math.log10(Math.min(1000, Math.max(1, b))) / 3) * 100);
}

const CORES = ['var(--accent)', 'var(--ok)', 'var(--warn)', '#a26be0', '#e0607e', '#3fb5c4', '#8f9a3a', '#d48a3d'];

@Component({
  selector: 'td-vz-rede-medidas',
  imports: [Icone, Aparelho],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz rm" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="vz-chip" [class.ok]="fim()">{{ fim() ? 'Missões cumpridas' : 'Missão ' + (missao() + 1) + ' de ' + missoes().length }}</span>
      </div>
      <div class="vz-palco rm-palco">
        <div class="rm-missao" [class.ok]="cumpriu()" aria-live="polite">
          @if (!fim()) {
            <span class="rm-k">{{ cumpriu() ? 'Missão cumprida' : 'Missão ' + (missao() + 1) }}</span>
            <p>{{ cumpriu() ? missaoAtual()!.cumprida : missaoAtual()!.texto }}</p>
            @if (cumpriu()) { <button type="button" class="btn btn-primary btn-sm" (click)="proxima()">{{ missao() + 1 < missoes().length ? 'Próxima missão' : 'Concluir' }}</button> }
          } @else {
            <span class="rm-k">Resumo</span>
            <p>Banda é a grossura do cano: pesa quando há muito dado. Latência é o tempo de viagem: pesa quando há muitas idas e voltas. Vazão é o que chega de fato para você, depois de dividir o cano.</p>
          }
        </div>

        <div class="rm-cena" role="img" [attr.aria-label]="descricao()">
          <span class="rm-ponta"><td-vz-aparelho tipo="notebook" /><span>Você</span></span>
          <div class="rm-cano-caixa">
            <span class="rm-relogio"><td-icone nome="clock" [tamanho]="13" /> viagem de ida: <b class="tnum">{{ latencia() }} ms</b></span>
            <div class="rm-cano" [style.--g.px]="grossura()" [style.--dur]="duracaoFluxo()">
              @for (f of faixas(); track $index) {
                <span class="rm-faixa" [style.--cor]="f.cor"><span class="rm-gotas"></span></span>
              }
            </div>
            <span class="rm-banda">cano de <b class="tnum">{{ bandaTexto() }}</b>{{ pessoas() > 1 ? ', dividido em ' + pessoas() : '' }}</span>
          </div>
          <span class="rm-ponta"><td-vz-aparelho tipo="servidor" /><span>Servidor</span></span>
        </div>

        <div class="rm-ctls">
          <label class="rm-ctl" data-ctl="banda">
            <span><b>Banda</b> (grossura do cano): <b class="tnum">{{ bandaTexto() }}</b></span>
            <input type="range" min="0" max="100" step="1" [value]="posBanda()" (input)="posBanda.set(num($event))" aria-label="Banda" />
          </label>
          <label class="rm-ctl" data-ctl="latencia">
            <span><b>Latência</b> (tempo da viagem de ida): <b class="tnum">{{ latencia() }} ms</b></span>
            <input type="range" min="2" max="300" step="1" [value]="latencia()" (input)="latencia.set(num($event))" aria-label="Latência" />
          </label>
          <label class="rm-ctl" data-ctl="pessoas">
            <span><b>Pessoas</b> usando ao mesmo tempo: <b class="tnum">{{ pessoas() }}</b></span>
            <input type="range" min="1" max="8" step="1" [value]="pessoas()" (input)="pessoas.set(num($event))" aria-label="Pessoas usando ao mesmo tempo" />
          </label>
        </div>

        <div class="rm-resultado">
          <div class="rm-res-cab">
            <span>{{ tarefa().nome }}</span>
            <b class="tnum" [class.ok]="metaOk()">{{ tempoTexto() }}</b>
          </div>
          <div class="rm-barra" aria-hidden="true">
            <span class="rm-b-viagem" [style.flex-grow]="tempo().viagem"></span>
            <span class="rm-b-dados" [style.flex-grow]="tempo().dados"></span>
          </div>
          <div class="rm-leg">
            <span><i class="viagem"></i>esperando a viagem: <b class="tnum">{{ textoTempo(tempo().viagem) }}</b></span>
            <span><i class="dados"></i>passando os dados: <b class="tnum">{{ textoTempo(tempo().dados) }}</b></span>
            <span>vazão para você: <b class="tnum">{{ vazaoTexto() }}</b></span>
          </div>
          @if (dica(); as d) { <p class="rm-dica">{{ d }}</p> }
        </div>
      </div>
    </figure>
  `,
  styles: `
    .rm-palco { display: flex; flex-direction: column; gap: 12px; }
    .rm-missao { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
    .rm-missao.ok { background: var(--ok-soft); border-color: transparent; }
    .rm-missao p { margin: 0; font-size: var(--t-14); line-height: 1.5; color: var(--ink); }
    .rm-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
    .rm-missao.ok .rm-k { color: var(--ok-ink); }

    .rm-cena { display: flex; align-items: center; gap: 10px; padding: 16px 12px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .rm-ponta { display: flex; flex-direction: column; align-items: center; gap: 2px; width: 58px; flex: none; font-size: 11.5px; font-weight: 600; color: var(--ink-2); }
    .rm-ponta td-vz-aparelho { width: 40px; height: 40px; }
    .rm-cano-caixa { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 6px; }
    .rm-relogio, .rm-banda { font-size: var(--t-12); color: var(--ink-2); display: inline-flex; gap: 5px; align-items: center; }
    .rm-cano {
      width: 100%; height: var(--g); min-height: 6px; border-radius: 999px; overflow: hidden; display: flex; flex-direction: column;
      background: var(--surface-3); border: 1.5px solid var(--line-strong); transition: height var(--dur-slow) var(--ease);
    }
    .rm-faixa { position: relative; flex: 1; background: color-mix(in srgb, var(--cor) 22%, var(--surface)); border-bottom: 1px solid var(--surface); overflow: hidden; }
    .rm-faixa:last-child { border-bottom: 0; }
    .rm-gotas {
      position: absolute; inset: 0; background-image: radial-gradient(circle, var(--cor) 0 3px, transparent 3.5px);
      background-size: 22px 100%; background-repeat: repeat-x; animation: rm-flui var(--dur) linear infinite;
    }
    @keyframes rm-flui { from { background-position: 0 50%; } to { background-position: 22px 50%; } }

    .rm-ctls { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
    .rm-ctl { display: flex; flex-direction: column; gap: 5px; font-size: var(--t-13); padding: 10px 12px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .rm-ctl input { width: 100%; accent-color: var(--accent); }

    .rm-resultado { display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .rm-res-cab { display: flex; justify-content: space-between; gap: 10px; align-items: baseline; font-size: var(--t-14); }
    .rm-res-cab b { font-size: 22px; color: var(--risk-ink); }
    .rm-res-cab b.ok { color: var(--ok-ink); }
    .rm-barra { display: flex; height: 14px; border-radius: 7px; overflow: hidden; background: var(--surface-3); }
    .rm-barra span { flex-basis: 0; min-width: 3px; transition: flex-grow var(--dur-slow) var(--ease); }
    .rm-b-viagem { background: var(--warn); }
    .rm-b-dados { background: var(--accent); }
    .rm-leg { display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: var(--t-12); color: var(--ink-2); }
    .rm-leg span { display: inline-flex; align-items: center; gap: 5px; }
    .rm-leg i { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
    .rm-leg i.viagem { background: var(--warn); }
    .rm-leg i.dados { background: var(--accent); }
    .rm-dica { margin: 0; font-size: var(--t-13); color: var(--warn-ink); background: var(--warn-soft); padding: 8px 10px; border-radius: 8px; animation: vz-surge var(--dur-slow) var(--ease); }

    @media (max-width: 640px) {
      .rm-ctls { grid-template-columns: 1fr; }
      .rm-ponta { width: 46px; }
      .rm-ponta td-vz-aparelho { width: 32px; height: 32px; }
    }
    @media (prefers-reduced-motion: reduce) { .rm-gotas { animation: none; } }
  `,
})
export default class RedeMedidas {
  readonly dados = input.required<DadosRedeMedidas>();

  protected readonly textoTempo = textoTempo;
  protected readonly titulo = computed(() => texto(this.dados()?.titulo) || 'Banda, latência e vazão');

  protected readonly missoes = computed<readonly Missao[]>(() => {
    const m = Array.isArray(this.dados()?.missoes) ? this.dados().missoes! : [];
    const v = m.filter((x) => x && (x.id === 'download' || x.id === 'remoto' || x.id === 'dividir') && texto(x.texto)).map((x) => {
      const p = MISSOES_PADRAO.find((d) => d.id === x.id)!;
      return {
        ...p, texto: texto(x.texto), tarefa: texto(x.tarefa) || p.tarefa, cumprida: texto(x.cumprida) || p.cumprida,
        megabytes: positivo(x.megabytes, p.megabytes), idasEVoltas: positivo(x.idasEVoltas, p.idasEVoltas), meta: positivo(x.meta, p.meta),
      };
    });
    return v.length ? v : MISSOES_PADRAO;
  });
  protected readonly missao = signal(0);
  protected readonly missaoAtual = computed(() => this.missoes()[this.missao()] ?? null);
  protected readonly fim = computed(() => this.missao() >= this.missoes().length);

  protected readonly posBanda = signal(posDaBanda(50));
  protected readonly latencia = signal(80);
  protected readonly pessoas = signal(1);
  /** Mudou a banda durante a missão do clique remoto (para a dica). */
  private readonly bandaNaMissao = signal<number | null>(null);

  protected readonly banda = computed(() => bandaDaPos(this.posBanda()));
  protected readonly bandaTexto = computed(() => textoBanda(this.banda()));
  private readonly conexao = computed<Conexao>(() => ({ bandaMbps: this.banda(), latenciaMs: this.latencia(), pessoas: this.pessoas() }));
  protected readonly vazaoTexto = computed(() => textoBanda(Math.round(vazaoMbps(this.conexao()) * 10) / 10));

  protected readonly tarefa = computed(() => {
    const m = this.missaoAtual() ?? this.missoes()[0];
    return { nome: m.tarefa, t: { megabytes: m.megabytes, idasEVoltas: m.idasEVoltas } as Tarefa };
  });
  protected readonly tempo = computed(() => tempoDaTarefa(this.conexao(), this.tarefa().t));
  protected readonly tempoTexto = computed(() => textoTempo(this.tempo().total));

  protected readonly metaOk = computed(() => {
    const m = this.missaoAtual();
    if (!m) return true;
    return m.id === 'dividir' ? this.pessoas() >= m.meta : this.tempo().total <= m.meta;
  });
  /** Missão cumprida: a meta foi atingida (fica marcada mesmo se a pessoa mexer de novo). */
  protected readonly cumpridas = signal<ReadonlySet<number>>(new Set());
  protected readonly cumpriu = computed(() => this.cumpridas().has(this.missao()));

  protected readonly dica = computed(() => {
    const m = this.missaoAtual();
    if (!m || this.cumpriu()) return '';
    const t = this.tempo();
    if (m.id === 'download' && this.latencia() < 40 && t.total > m.meta) {
      return 'A latência já está baixa e o download continua demorando. Repare na barra: quase todo o tempo é "passando os dados". O que deixa o cano mais grosso?';
    }
    if (m.id === 'remoto' && this.bandaNaMissao() !== null && this.banda() > (this.bandaNaMissao() ?? 0) && t.total > m.meta) {
      return `A banda subiu para ${this.bandaTexto()} e o clique continua em ${this.tempoTexto()}. Repare na barra: quase todo o tempo é "esperando a viagem". O que encurta a viagem?`;
    }
    if (m.id !== 'dividir' && this.pessoas() > 1) return 'Para esta missão, deixe só você usando a conexão (1 pessoa): estamos olhando a tarefa sozinha.';
    return '';
  });

  protected readonly grossura = computed(() => Math.round(8 + (this.posBanda() / 100) * 46));
  protected readonly duracaoFluxo = computed(() => `${Math.max(0.25, 1.6 - (this.posDaVazao() / 100) * 1.35).toFixed(2)}s`);
  private readonly posDaVazao = computed(() => posDaBanda(vazaoMbps(this.conexao())));
  protected readonly faixas = computed(() => Array.from({ length: this.pessoas() }, (_, i) => ({ cor: CORES[i % CORES.length] })));

  protected readonly descricao = computed(() =>
    `Conexão entre você e o servidor: banda de ${this.bandaTexto()}, latência de ${this.latencia()} milissegundos, ${this.pessoas()} ${this.pessoas() > 1 ? 'pessoas dividindo' : 'pessoa usando'}. ${this.tarefa().nome}: ${this.tempoTexto()}.`);

  readonly exercicioConcluido = computed<boolean | null>(() => this.fim());

  readonly passosGuia = computed<readonly PassoGuia[]>(() => [
    { alvo: '.rm-missao', texto: 'Cada missão é uma situação real de lentidão. Leia e pense no que está pesando: é muito dado para passar ou muitas viagens de ida e volta?' },
    { alvo: '.rm-cano', texto: 'A conexão é este cano. A grossura é a banda (quanto dado passa por segundo); o relógio em cima é a latência (quanto tempo uma coisa leva para chegar lá).' },
    { alvo: '.rm-ctl[data-ctl="latencia"] input', texto: 'Experimente primeiro baixar a latência até o começo da barra e olhe o resultado embaixo: para um arquivo de 4 GB, quase nada muda.' },
    { alvo: '.rm-ctl[data-ctl="banda"] input', texto: 'Agora aumente a banda e veja o cano engrossar e o tempo cair. Leve o download para menos de 2 minutos para cumprir a missão.' },
    { alvo: '.rm-barra', texto: 'A barra separa o tempo esperando a viagem (amarelo) do tempo passando os dados (azul). Ela mostra o que pesa em cada missão.' },
  ]);
  readonly chaveGuia = computed(() => 'rede-medidas');

  constructor() {
    effect(() => {
      const i = this.dados()?.inicio;
      untracked(() => {
        this.posBanda.set(posDaBanda(positivo(i?.banda, 50)));
        this.latencia.set(Math.min(300, Math.max(2, Math.round(positivo(i?.latencia, 80)))));
        this.pessoas.set(Math.min(8, Math.max(1, Math.round(positivo(i?.pessoas, 1)))));
        this.missao.set(0);
        this.cumpridas.set(new Set());
        this.bandaNaMissao.set(null);
      });
    });
    // Marca a missão como cumprida ao atingir a meta.
    effect(() => {
      if (this.metaOk() && !this.fim() && this.dica() === '' && !(this.missaoAtual()?.id !== 'dividir' && this.pessoas() > 1)) {
        const m = untracked(() => this.missao());
        untracked(() => this.cumpridas.update((s) => (s.has(m) ? s : new Set([...s, m]))));
      }
    });
  }

  protected proxima(): void {
    this.missao.update((i) => i + 1);
    const m = this.missaoAtual();
    if (m?.id === 'remoto') {
      // O clique remoto começa com a latência alta de novo: é ela que a pessoa precisa descobrir.
      this.latencia.set(Math.max(this.latencia(), 90));
      this.pessoas.set(1);
      this.bandaNaMissao.set(this.banda());
    }
    if (m?.id === 'dividir') this.pessoas.set(1);
  }

  protected num(ev: Event): number {
    return Number((ev.target as HTMLInputElement).value);
  }
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}

function positivo(v: unknown, padrao: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : padrao;
}
