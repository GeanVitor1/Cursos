import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Icone } from '../../../shared/icone';
import { FalaIdioma } from './fala';
import { embaralhar, frasesIguais, lista, pecasDaFrase, primeiroErro, texto } from './idiomas-logica';

/**
 * Cena "idioma-montar": a pessoa monta a frase em inglês tocando nas palavras, na ordem certa. Cada frase vem com a
 * situação (quem fala, para quem) e o que se quer dizer em português. "Conferir" diz a partir de qual palavra a
 * ordem não bate; depois de três tentativas aparece "Mostrar a resposta" (a frase certa entra e a pessoa segue).
 * O acerto fala a frase em inglês e mostra o porquê da ordem. O exercício termina com todas as frases montadas.
 *
 * Formato dos dados:
 *
 * ```yaml
 * visual:
 *   componente: idioma-montar
 *   titulo: Monte a apresentação            # opcional
 *   personagem: { nome: Ana, figura: "👩🏽" } # quem diz as frases (opcional)
 *   frases:                                 # obrigatório, 1 a 5
 *     - pt: Meu nome é Ana.
 *       en: My name is Ana.
 *       situacao: A Emma perguntou o seu nome.   # opcional
 *       extras: [Your, am]                  # palavras a mais, para despistar (opcional)
 *       aceitas: ["Ana is my name."]        # outras ordens certas (opcional)
 *       porque: My vem antes de name, como "meu nome" em português.   # aparece no acerto (opcional)
 * ```
 */
export interface DadosIdiomaMontar {
  readonly componente?: string;
  readonly titulo?: string;
  readonly personagem?: { readonly nome?: string; readonly figura?: string };
  readonly frases: readonly FraseMontar[];
}

export interface FraseMontar {
  readonly pt: string;
  readonly en: string;
  readonly situacao?: string;
  readonly extras?: readonly string[];
  readonly aceitas?: readonly string[];
  readonly porque?: string;
}

interface Peca { readonly id: number; readonly texto: string }

@Component({
  selector: 'td-vz-idioma-montar',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz im" role="group" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="im-ic" aria-hidden="true"><td-icone nome="layers" [tamanho]="15" /></span>
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="vz-chip im-cont" [class.ok]="concluido()">Frase {{ Math.min(indice() + 1, frases().length) }} de {{ frases().length }}</span>
      </div>

      @if (atual(); as f) {
        <div class="vz-palco im-palco">
          <div class="im-trilha" aria-hidden="true">
            @for (x of frases(); track $index) { <span class="im-pt" [class.feita]="$index < indice() || (concluido())" [class.on]="$index === indice() && !concluido()"></span> }
          </div>

          <div class="im-cena">
            <span class="im-av" aria-hidden="true">{{ figura() }}</span>
            <div class="im-quer">
              @if (f.situacao) { <span class="im-sit">{{ f.situacao }}</span> }
              <span class="im-rot">{{ nome() ? nome() + ' quer dizer' : 'Diga em inglês' }}</span>
              <span class="im-frase-pt">“{{ f.pt }}”</span>
            </div>
          </div>

          <div class="im-linha" [class.certa]="estado() === 'certa'" [class.errada]="estado() === 'errada'" aria-live="polite" aria-label="Sua frase">
            @for (s of vagas(); track $index; let i = $index) {
              @if (colocadas()[i]; as p) {
                <button type="button" class="im-peca na-linha" lang="en" [class.erro]="erroEm() === i" [disabled]="estado() === 'certa'" (click)="tirar(i)" [attr.aria-label]="p.texto + ', tocar para tirar'">{{ p.texto }}</button>
              } @else {
                <span class="im-vaga" aria-hidden="true"></span>
              }
            }
            @if (estado() === 'certa') {
              <button type="button" class="im-som" [class.on]="fala.falando() === f.en" (click)="ouvir()" aria-label="Ouvir a frase"><td-icone nome="volume-2" [tamanho]="16" /></button>
            }
          </div>

          @if (estado() !== 'certa') {
            <div class="im-banco" role="group" aria-label="Palavras para montar">
              @for (p of banco(); track p.id) {
                <button type="button" class="im-peca" lang="en" [class.usada]="usada(p)" [disabled]="usada(p)" (click)="por(p)">{{ p.texto }}</button>
              }
            </div>
          }

          @if (estado() === 'certa') {
            <div class="vz-explica ok im-retorno">
              <b lang="en">{{ f.en }}</b>
              <span>{{ mostrouResposta() ? 'Esta é a ordem certa. Leia em voz alta junto com a voz.' : 'Certo! ' + (f.porque || 'A ordem das palavras está igual à da frase em inglês.') }}</span>
              @if (mostrouResposta() && f.porque) { <span>{{ f.porque }}</span> }
            </div>
          } @else if (retorno(); as r) {
            <p class="vz-explica risco im-retorno">{{ r }}</p>
          }

          <div class="im-acoes">
            @if (estado() === 'certa') {
              @if (!ultima()) {
                <button type="button" class="btn btn-primary" (click)="proxima()">Próxima frase <td-icone nome="arrow-right" [tamanho]="15" /></button>
              } @else {
                <span class="vz-chip ok"><td-icone nome="check" [tamanho]="13" /> Todas as frases montadas</span>
                <button type="button" class="btn btn-sm btn-quiet" (click)="recomecar()"><td-icone nome="rotate-ccw" [tamanho]="14" /> Treinar de novo</button>
              }
            } @else {
              <button type="button" class="btn btn-primary" [disabled]="colocadas().length < vagas().length" (click)="conferir()">Conferir</button>
              <button type="button" class="btn btn-sm btn-quiet" [disabled]="colocadas().length === 0" (click)="limpar()">Limpar</button>
              @if (tentativas() >= 3) {
                <button type="button" class="btn btn-sm im-mostrar" (click)="mostrar()">Mostrar a resposta</button>
              }
            }
          </div>
        </div>
      }
    </figure>
  `,
  styles: `
    .im-ic { display: inline-grid; place-items: center; width: 26px; height: 26px; border-radius: 8px; background: var(--accent-soft); color: var(--accent-ink); }
    .im-cont { margin-left: auto; }
    .im-palco { display: flex; flex-direction: column; gap: 14px; }
    .im-trilha { display: flex; gap: 6px; }
    .im-pt { flex: 1; height: 5px; border-radius: 3px; background: var(--surface-3); }
    .im-pt.on { background: rgba(var(--accent-rgb), .5); }
    .im-pt.feita { background: var(--ok); }
    .im-cena { display: flex; gap: 12px; align-items: flex-start; }
    .im-av { display: grid; place-items: center; width: 52px; height: 52px; flex: none; border-radius: 50%; font-size: 30px; background: var(--accent-soft); box-shadow: inset 0 0 0 2px rgba(var(--accent-rgb), .35); }
    .im-quer { flex: 1; display: flex; flex-direction: column; gap: 3px; padding: 10px 14px; border-radius: 4px 16px 16px 16px; background: var(--surface); border: 1px solid var(--line); min-width: 0; }
    .im-sit { font-size: var(--t-13); color: var(--ink-2); }
    .im-rot { font-size: 10.5px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--ink-3); margin-top: 2px; }
    .im-frase-pt { font-size: var(--t-20); font-weight: 700; line-height: 1.25; }
    .im-linha { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; min-height: 64px; padding: 12px; border-radius: 14px;
      background: var(--surface); border: 2px dashed var(--line-strong); transition: border-color var(--dur), background var(--dur); }
    .im-linha.certa { border-style: solid; border-color: var(--ok); background: var(--ok-soft); }
    .im-linha.errada { border-color: var(--risk); }
    .im-vaga { width: 64px; height: 40px; border-radius: 10px; background: var(--surface-2); box-shadow: inset 0 -2px 0 var(--line-strong); }
    .im-banco { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; padding: 4px 0; }
    .im-peca { font: inherit; font-size: var(--t-17, 17px); font-weight: 600; min-height: 40px; padding: 6px 14px; border-radius: 10px; cursor: pointer;
      border: 1.5px solid var(--line-strong); border-bottom-width: 3px; background: var(--surface); color: var(--ink);
      transition: transform var(--dur-fast) var(--ease), background var(--dur-fast), border-color var(--dur-fast); }
    .im-peca:hover:not(:disabled) { transform: translateY(-1px); border-color: var(--accent); }
    .im-peca:focus-visible, .im-som:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .im-peca.na-linha { background: var(--accent-soft); border-color: rgba(var(--accent-rgb), .45); color: var(--accent-ink); animation: vz-surge var(--dur) var(--ease); }
    .im-linha.certa .im-peca.na-linha { background: var(--surface); border-color: var(--ok); color: var(--ok-ink); cursor: default; }
    .im-peca.erro { background: var(--risk-soft); border-color: var(--risk); color: var(--risk-ink); }
    .im-peca.usada { visibility: hidden; }
    .im-som { width: 38px; height: 38px; border-radius: 50%; border: 1px solid var(--ok); background: var(--surface); color: var(--ok-ink); cursor: pointer; display: grid; place-items: center; margin-left: auto; }
    .im-som.on { animation: vz-fala 1.2s ease-in-out infinite; }
    .im-retorno { margin: 0; display: flex; flex-direction: column; gap: 4px; }
    .im-retorno b { font-size: var(--t-17, 17px); }
    .im-acoes { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    .im-acoes .btn { display: inline-flex; gap: 6px; align-items: center; }
    .im-mostrar { margin-left: auto; }
    @media (max-width: 640px) {
      .im-frase-pt { font-size: var(--t-17, 17px); }
      .im-av { width: 42px; height: 42px; font-size: 24px; }
      .im-peca { font-size: var(--t-15, 15px); padding: 6px 11px; }
      .im-vaga { width: 48px; }
      .im-cont { margin-left: 0; }
    }
  `,
})
export default class IdiomaMontar {
  readonly dados = input.required<DadosIdiomaMontar>();
  protected readonly fala = inject(FalaIdioma);
  protected readonly Math = Math;

  protected readonly titulo = computed(() => texto(this.dados()?.titulo) || 'Monte a frase');
  protected readonly nome = computed(() => texto(this.dados()?.personagem?.nome));
  protected readonly figura = computed(() => texto(this.dados()?.personagem?.figura) || '🙂');
  protected readonly frases = computed<readonly FraseMontar[]>(() =>
    lista<FraseMontar>(this.dados()?.frases).filter((f) => texto(f?.en) && texto(f?.pt)));

  protected readonly indice = signal(0);
  protected readonly colocadas = signal<readonly Peca[]>([]);
  protected readonly estado = signal<'montando' | 'certa' | 'errada'>('montando');
  protected readonly erroEm = signal(-1);
  protected readonly tentativas = signal(0);
  protected readonly retorno = signal<string | null>(null);
  protected readonly mostrouResposta = signal(false);
  private readonly feitas = signal(0);

  protected readonly atual = computed(() => this.frases()[this.indice()] ?? null);
  protected readonly ultima = computed(() => this.indice() >= this.frases().length - 1);
  protected readonly vagas = computed(() => pecasDaFrase(this.atual()?.en ?? ''));
  protected readonly banco = computed<readonly Peca[]>(() => {
    const f = this.atual();
    if (!f) return [];
    const todas = [...pecasDaFrase(f.en), ...lista<string>(f.extras).map(texto).filter(Boolean)];
    return embaralhar(todas, f.en).map((t, id) => ({ id, texto: t }));
  });
  protected readonly concluido = computed(() => this.frases().length > 0 && this.feitas() >= this.frases().length);
  readonly exercicioConcluido = computed<boolean | null>(() => (this.frases().length === 0 ? null : this.concluido()));

  constructor() {
    effect(() => {
      this.dados();
      untracked(() => this.recomecar());
    });
  }

  protected usada(p: Peca): boolean {
    return this.colocadas().some((c) => c.id === p.id);
  }

  protected por(p: Peca): void {
    if (this.estado() === 'certa' || this.usada(p) || this.colocadas().length >= this.vagas().length) return;
    this.colocadas.update((c) => [...c, p]);
    this.limparErro();
  }

  protected tirar(i: number): void {
    if (this.estado() === 'certa') return;
    this.colocadas.update((c) => c.filter((_, k) => k !== i));
    this.limparErro();
  }

  protected limpar(): void {
    this.colocadas.set([]);
    this.limparErro();
  }

  private limparErro(): void {
    if (this.estado() === 'errada') this.estado.set('montando');
    this.erroEm.set(-1);
    this.retorno.set(null);
  }

  protected conferir(): void {
    const f = this.atual();
    if (!f) return;
    const pecas = this.colocadas().map((p) => p.texto);
    if (frasesIguais(pecas, f.en, lista<string>(f.aceitas))) {
      this.acertou();
      return;
    }
    this.tentativas.update((n) => n + 1);
    this.estado.set('errada');
    const e = primeiroErro(pecas, f.en);
    this.erroEm.set(e);
    this.retorno.set(
      e <= 0
        ? 'A frase começa de outro jeito. Pense em quem fala ou no que vem primeiro em português.'
        : `${e === 1 ? 'A primeira palavra está certa' : `As ${e} primeiras palavras estão certas`}; a ${e + 1}ª está fora do lugar. Toque nela para tirar e tente outra.`,
    );
  }

  protected mostrar(): void {
    const f = this.atual();
    if (!f) return;
    const restantes = [...this.banco()];
    const certas: Peca[] = [];
    for (const t of pecasDaFrase(f.en)) {
      const k = restantes.findIndex((p) => p.texto === t);
      if (k >= 0) certas.push(restantes.splice(k, 1)[0]);
    }
    this.colocadas.set(certas);
    this.mostrouResposta.set(true);
    this.acertou();
  }

  private acertou(): void {
    const f = this.atual();
    if (!f) return;
    this.estado.set('certa');
    this.erroEm.set(-1);
    this.retorno.set(null);
    this.feitas.update((n) => Math.max(n, this.indice() + 1));
    void this.fala.falar(f.en);
  }

  protected ouvir(): void {
    const f = this.atual();
    if (f) void this.fala.falar(f.en);
  }

  protected proxima(): void {
    if (this.ultima()) return;
    this.indice.update((i) => i + 1);
    this.reiniciarFrase();
  }

  private reiniciarFrase(): void {
    this.colocadas.set([]);
    this.estado.set('montando');
    this.erroEm.set(-1);
    this.tentativas.set(0);
    this.retorno.set(null);
    this.mostrouResposta.set(false);
  }

  protected recomecar(): void {
    this.indice.set(0);
    this.feitas.set(0);
    this.reiniciarFrase();
  }
}
