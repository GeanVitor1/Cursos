import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Icone } from '../../../shared/icone';
import { FalaIdioma } from './fala';
import { corPorIndice, lista, texto } from './idiomas-logica';

/**
 * Cena "idioma-dialogo": uma conversa curta em inglês entre personagens, num lugar do dia a dia. As falas entram
 * uma de cada vez ("Próxima fala"), cada uma falada em inglês; tocar num balão mostra a tradução. Quando é a vez
 * de quem estuda (`voce: true`), a cena para e pede a resposta certa entre opções: o erro explica por que não
 * serve, o acerto entra como balão e a conversa continua. Com escolhas, o exercício termina no fim da conversa.
 *
 * Formato dos dados:
 *
 * ```yaml
 * visual:
 *   componente: idioma-dialogo
 *   titulo: Primeiro dia no escritório      # opcional
 *   lugar: Escritório em Londres · 9h da manhã
 *   figura: "🏢"                            # emoji do lugar (opcional)
 *   personagens:                            # 2 ou 3
 *     - { id: emma, nome: Emma, de: Londres, figura: "👩🏼", voz: feminina }
 *     - { id: ana, nome: Ana, de: São Paulo, figura: "👩🏽", voz: feminina, voce: true }
 *   falas:                                  # obrigatório
 *     - { quem: emma, en: "Good morning! I'm Emma.", pt: "Bom dia! Eu sou a Emma." }
 *     - quem: ana
 *       pt: Bom dia! Meu nome é Ana.
 *       pergunta: Como a Ana responde?       # opcional
 *       escolhas:                            # a certa vira a fala
 *         - { en: "Good morning! My name is Ana.", certa: true }
 *         - { en: "Good evening! My name is Ana.", retorno: "Good evening é para a noite. São 9h da manhã." }
 * ```
 *
 * - `voz`: feminina | masculina (muda um pouco a altura da voz do aparelho para distinguir quem fala).
 * - `cor` opcional por personagem; `voce: true` põe os balões dele à direita.
 */
export interface DadosIdiomaDialogo {
  readonly componente?: string;
  readonly titulo?: string;
  readonly lugar?: string;
  readonly figura?: string;
  readonly personagens?: readonly PersonagemDialogo[];
  readonly falas: readonly FalaDialogo[];
}

export interface PersonagemDialogo {
  readonly id: string;
  readonly nome: string;
  readonly de?: string;
  readonly figura?: string;
  readonly cor?: string;
  readonly voz?: 'feminina' | 'masculina';
  readonly voce?: boolean;
}

export interface FalaDialogo {
  readonly quem: string;
  readonly en?: string;
  readonly pt?: string;
  readonly pergunta?: string;
  readonly escolhas?: readonly { readonly en: string; readonly certa?: boolean; readonly retorno?: string }[];
}

interface Pessoa { readonly id: string; readonly nome: string; readonly de: string; readonly figura: string; readonly cor: string; readonly tom: number; readonly voce: boolean }
interface Linha { readonly quem: Pessoa; readonly en: string; readonly pt: string; readonly pergunta: string; readonly escolhas: readonly { en: string; certa: boolean; retorno: string }[] }

@Component({
  selector: 'td-vz-idioma-dialogo',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz id" role="group" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="id-ic" aria-hidden="true"><td-icone nome="users" [tamanho]="15" /></span>
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="vz-chip id-cont">{{ mostradas() }} de {{ linhas().length }} falas</span>
      </div>

      <div class="vz-palco id-palco">
        <div class="id-elenco">
          @if (lugar()) {
            <div class="id-lugar"><span class="id-lugar-fig" aria-hidden="true">{{ figuraLugar() }}</span><span><small>ONDE</small>{{ lugar() }}</span></div>
          }
          @for (p of pessoas(); track p.id) {
            <div class="id-pessoa" [style.--cor]="p.cor" [class.fala]="falandoAgora() === p.id">
              <span class="id-av" aria-hidden="true">{{ p.figura }}</span>
              <span class="id-pessoa-t"><b>{{ p.nome }}</b>@if (p.de) {<small>{{ p.voce ? 'você · ' : '' }}de {{ p.de }}</small>}</span>
            </div>
          }
        </div>

        <ol class="id-conversa" aria-live="polite">
          @for (l of visiveis(); track $index; let i = $index) {
            <li class="id-linha" [class.direita]="l.quem.voce" [style.--cor]="l.quem.cor">
              <span class="id-av id-av-p" aria-hidden="true">{{ l.quem.figura }}</span>
              <button type="button" class="id-balao" (click)="alternar(i)" [attr.aria-expanded]="traduzidas().has(i)"
                [attr.aria-label]="l.quem.nome + ' diz: ' + l.en + (traduzidas().has(i) ? '. Tradução: ' + l.pt : '. Toque para ver a tradução')">
                <span class="id-nome">{{ l.quem.nome }}</span>
                <span class="id-en" lang="en">{{ l.en }}</span>
                @if (traduzidas().has(i)) { <span class="id-pt">{{ l.pt }}</span> } @else { <span class="id-dica">toque para traduzir</span> }
              </button>
              <button type="button" class="id-som" [class.on]="fala.falando() === l.en" (click)="ouvir(l)" [attr.aria-label]="'Ouvir: ' + l.en"><td-icone nome="volume-2" [tamanho]="15" /></button>
            </li>
          }
        </ol>

        @if (escolhaAberta(); as l) {
          <div class="id-escolha" [style.--cor]="l.quem.cor">
            <p class="id-perg"><span class="id-av id-av-s" aria-hidden="true">{{ l.quem.figura }}</span>{{ l.pergunta }}</p>
            <div class="id-opcoes" role="group" [attr.aria-label]="l.pergunta">
              @for (o of l.escolhas; track $index) {
                <button type="button" class="id-opcao" lang="en" data-acao [class.errada]="erradas().has($index)" [disabled]="erradas().has($index)" (click)="escolher(l, $index)">{{ o.en }}</button>
              }
            </div>
            @if (retorno(); as r) { <p class="vz-explica risco id-retorno">{{ r }}</p> }
          </div>
        } @else if (!fim()) {
          <div class="id-acoes">
            <button type="button" class="btn btn-primary id-prox" (click)="proxima()"><td-icone nome="play" [tamanho]="15" /> {{ mostradas() === 0 ? 'Começar a conversa' : 'Próxima fala' }}</button>
          </div>
        } @else {
          <div class="id-acoes id-fim">
            <span class="vz-chip ok"><td-icone nome="check" [tamanho]="13" /> Fim da conversa</span>
            <button type="button" class="btn btn-sm" (click)="ouvirTudo()"><td-icone nome="volume-2" [tamanho]="14" /> Ouvir a conversa inteira</button>
            <button type="button" class="btn btn-sm btn-quiet" (click)="recomecar()"><td-icone nome="rotate-ccw" [tamanho]="14" /> Recomeçar</button>
          </div>
        }
      </div>
    </figure>
  `,
  styles: `
    .id-ic { display: inline-grid; place-items: center; width: 26px; height: 26px; border-radius: 8px; background: var(--accent-soft); color: var(--accent-ink); }
    .id-cont { margin-left: auto; }
    .id-palco { display: flex; flex-direction: column; gap: 14px; }
    .id-elenco { display: flex; flex-wrap: wrap; gap: 8px; }
    .id-lugar { display: flex; gap: 10px; align-items: center; padding: 8px 12px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); flex: 1 1 220px; min-width: 0; }
    .id-lugar small, .id-pessoa-t small { display: block; font-size: 10.5px; letter-spacing: .06em; color: var(--ink-3); font-weight: 700; }
    .id-lugar span:last-child { font-weight: 600; font-size: var(--t-13); }
    .id-lugar-fig { font-size: 26px; }
    .id-pessoa { display: flex; gap: 8px; align-items: center; padding: 8px 12px 8px 8px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line);
      box-shadow: inset 4px 0 0 var(--cor); transition: box-shadow var(--dur), border-color var(--dur); }
    .id-pessoa.fala { border-color: var(--cor); box-shadow: inset 4px 0 0 var(--cor), 0 0 0 3px color-mix(in srgb, var(--cor) 20%, transparent); }
    .id-pessoa-t { display: flex; flex-direction: column; line-height: 1.2; }
    .id-pessoa-t small { letter-spacing: 0; font-weight: 500; text-transform: none; }
    .id-av { display: grid; place-items: center; width: 38px; height: 38px; flex: none; border-radius: 50%; font-size: 22px;
      background: color-mix(in srgb, var(--cor) 16%, var(--surface)); box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--cor) 45%, transparent); }
    .id-conversa { list-style: none; margin: 0; padding: 16px 14px; display: flex; flex-direction: column; gap: 12px; min-height: 180px;
      border-radius: 16px; background: var(--surface); border: 1px solid var(--line); }
    .id-linha { display: flex; gap: 8px; align-items: flex-end; animation: vz-surge var(--dur-slow) var(--ease); }
    .id-linha.direita { flex-direction: row-reverse; }
    .id-balao { display: flex; flex-direction: column; gap: 3px; text-align: left; max-width: min(78%, 460px); padding: 9px 13px 10px; font: inherit; cursor: pointer;
      border-radius: 16px 16px 16px 4px; border: 1px solid color-mix(in srgb, var(--cor) 35%, var(--line)); background: color-mix(in srgb, var(--cor) 9%, var(--surface)); color: var(--ink); }
    .id-linha.direita .id-balao { border-radius: 16px 16px 4px 16px; background: color-mix(in srgb, var(--cor) 16%, var(--surface)); }
    .id-balao:focus-visible, .id-som:focus-visible, .id-opcao:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .id-nome { font-size: 11px; font-weight: 700; color: color-mix(in srgb, var(--cor) 75%, var(--ink)); }
    .id-en { font-size: var(--t-17, 17px); font-weight: 600; line-height: 1.35; }
    .id-pt { font-size: var(--t-13); color: var(--ink-2); font-style: italic; border-top: 1px dashed var(--line-strong); padding-top: 4px; }
    .id-dica { font-size: 11px; color: var(--ink-3); }
    .id-som { flex: none; width: 32px; height: 32px; border-radius: 50%; border: 1px solid var(--line); background: var(--surface); color: var(--ink-3); cursor: pointer; display: grid; place-items: center; }
    .id-som.on { color: var(--cor); border-color: var(--cor); animation: vz-fala 1.2s ease-in-out infinite; }
    .id-escolha { display: flex; flex-direction: column; gap: 10px; padding: 12px 14px; border-radius: 16px; background: var(--surface); border: 1.5px solid var(--cor); }
    .id-perg { margin: 0; display: flex; gap: 10px; align-items: center; font-weight: 600; }
    .id-av-s { width: 30px; height: 30px; font-size: 18px; }
    .id-opcoes { display: grid; gap: 8px; }
    .id-opcao { text-align: left; font: inherit; font-size: var(--t-15, 15px); font-weight: 600; padding: 10px 14px; border-radius: 12px; cursor: pointer;
      border: 1.5px solid var(--line-strong); background: var(--surface); color: var(--ink); transition: border-color var(--dur-fast), background var(--dur-fast); }
    .id-opcao:hover:not(:disabled) { border-color: var(--cor); background: color-mix(in srgb, var(--cor) 8%, var(--surface)); }
    .id-opcao.errada { border-color: var(--risk); background: var(--risk-soft); color: var(--risk-ink); text-decoration: line-through; cursor: default; }
    .id-retorno { margin: 0; }
    .id-acoes { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    .id-prox { display: inline-flex; gap: 8px; align-items: center; }
    .id-fim .btn { display: inline-flex; gap: 6px; align-items: center; }
    @media (max-width: 640px) {
      .id-balao { max-width: 82%; }
      .id-en { font-size: var(--t-15, 15px); }
      .id-cont { margin-left: 0; }
      .id-conversa { padding: 12px 8px; }
    }
  `,
})
export default class IdiomaDialogo {
  readonly dados = input.required<DadosIdiomaDialogo>();
  protected readonly fala = inject(FalaIdioma);
  private vivo = true;

  protected readonly titulo = computed(() => texto(this.dados()?.titulo) || 'Conversa');
  protected readonly lugar = computed(() => texto(this.dados()?.lugar));
  protected readonly figuraLugar = computed(() => texto(this.dados()?.figura) || '📍');

  protected readonly pessoas = computed<readonly Pessoa[]>(() =>
    lista<PersonagemDialogo>(this.dados()?.personagens)
      .filter((p) => texto(p?.id))
      .map((p, i) => ({
        id: texto(p.id), nome: texto(p.nome) || texto(p.id), de: texto(p.de), figura: texto(p.figura) || '🙂',
        cor: corPorIndice(i === 0 ? 3 : i === 1 ? 0 : i + 2, p.cor), tom: p.voz === 'masculina' ? 0.85 : p.voz === 'feminina' ? 1.15 : 1, voce: p.voce === true,
      })));

  protected readonly linhas = computed<readonly Linha[]>(() => {
    const porId = new Map(this.pessoas().map((p) => [p.id, p]));
    return lista<FalaDialogo>(this.dados()?.falas).map((f) => {
      const id = texto(f?.quem);
      const quem = porId.get(id) ?? { id, nome: id || '?', de: '', figura: '🙂', cor: corPorIndice(7), tom: 1, voce: false };
      const escolhas = lista<{ en: string; certa?: boolean; retorno?: string }>(f?.escolhas)
        .filter((e) => texto(e?.en))
        .map((e) => ({ en: texto(e.en), certa: e.certa === true, retorno: texto(e.retorno) }));
      const certa = escolhas.find((e) => e.certa)?.en;
      return { quem, en: texto(f?.en) || certa || '', pt: texto(f?.pt), pergunta: texto(f?.pergunta) || (quem.voce ? 'Qual é a sua resposta?' : `Qual é a resposta de ${quem.nome}?`), escolhas };
    }).filter((l) => l.en);
  });

  protected readonly mostradas = signal(0);
  /** Índice da linha com escolha à espera de resposta (ela ainda não entrou na conversa). */
  private readonly esperando = signal<number | null>(null);
  protected readonly erradas = signal<ReadonlySet<number>>(new Set());
  protected readonly retorno = signal<string | null>(null);
  protected readonly traduzidas = signal<ReadonlySet<number>>(new Set());
  protected readonly falandoAgora = signal<string | null>(null);

  protected readonly visiveis = computed(() => this.linhas().slice(0, this.mostradas()));
  protected readonly escolhaAberta = computed(() => {
    const e = this.esperando();
    return e === null ? null : (this.linhas()[e] ?? null);
  });
  protected readonly fim = computed(() => this.linhas().length > 0 && this.mostradas() >= this.linhas().length);
  private readonly temEscolhas = computed(() => this.linhas().some((l) => l.escolhas.length > 1));
  readonly exercicioConcluido = computed<boolean | null>(() => (this.temEscolhas() ? this.fim() : null));

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.vivo = false;
      this.fala.parar();
    });
    effect(() => {
      this.dados();
      untracked(() => this.recomecar());
    });
  }

  protected proxima(): void {
    const i = this.mostradas();
    const l = this.linhas()[i];
    if (!l) return;
    if (l.escolhas.length > 1) {
      this.esperando.set(i);
      this.erradas.set(new Set());
      this.retorno.set(null);
      return;
    }
    this.mostrar(i, l);
  }

  protected escolher(l: Linha, k: number): void {
    const o = l.escolhas[k];
    const i = this.esperando();
    if (!o || i === null) return;
    if (o.certa) {
      this.esperando.set(null);
      this.retorno.set(null);
      this.mostrar(i, l);
      return;
    }
    this.erradas.update((s) => new Set(s).add(k));
    void this.fala.falar(o.en, { tom: l.quem.tom });
    this.retorno.set(o.retorno || 'Essa resposta não combina com o que foi dito. Leia de novo a última fala e tente outra.');
  }

  private mostrar(i: number, l: Linha): void {
    this.mostradas.set(i + 1);
    void this.dizer(l);
  }

  protected alternar(i: number): void {
    this.traduzidas.update((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });
  }

  protected ouvir(l: Linha): void {
    void this.dizer(l);
  }

  protected async ouvirTudo(): Promise<void> {
    for (const l of this.linhas()) {
      if (!this.vivo) return;
      await this.dizer(l);
    }
  }

  private async dizer(l: Linha): Promise<void> {
    this.falandoAgora.set(l.quem.id);
    await this.fala.falar(l.en, { tom: l.quem.tom });
    if (this.falandoAgora() === l.quem.id) this.falandoAgora.set(null);
  }

  protected recomecar(): void {
    this.fala.parar();
    this.mostradas.set(0);
    this.esperando.set(null);
    this.erradas.set(new Set());
    this.retorno.set(null);
    this.traduzidas.set(new Set());
    this.falandoAgora.set(null);
  }
}
