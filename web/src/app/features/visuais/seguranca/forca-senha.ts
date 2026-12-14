import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import { Icone } from '../../../shared/icone';
import { ETAPAS, MARCAS_TEMPO, estimarForca, numeroLegivel, sortearPalavras, tempoLegivel, type Forca } from './forca';

/**
 * Cena "forca-senha": a pessoa digita uma senha de teste e vê ao vivo como um programa de adivinhação a ataca:
 * em que etapa ele chega nela (lista de vazadas, dicionário, padrões, combinações de palavras, força bruta), o
 * tempo numa escala logarítmica, o tamanho, os tipos de caractere, as combinações e os padrões fracos achados
 * (lista comum, empresa, ano, sequência, troca de letra por símbolo). Também compara exemplos lado a lado
 * (curta e complicada × frase longa) e sorteia frases-senha.
 *
 * NADA sai do navegador: o texto fica só na memória desta tela, não é enviado, salvo nem registrado.
 *
 * Formato dos dados (todos opcionais):
 *
 * ```yaml
 * visual:
 *   componente: forca-senha
 *   inicial: Daten@2026                 # texto já digitado ao abrir (um exemplo, nunca uma senha real)
 *   exemplos: [Daten@2026, P@ssw0rd, Joao1985, girafa-tijolo-samba-nublado-pires]   # botões que preenchem o campo
 *   comparar:                           # linhas fixas na mesma escala (rótulo opcional)
 *     - { senha: "Xk9#mQ2!", rotulo: 8 caracteres sorteados }
 *     - { senha: cobre-tucano-alface-vinil-trapo, rotulo: 5 palavras sorteadas }
 *   digitar: true                       # mostra o campo para testar (padrão true)
 *   gerador: true                       # botão para sortear frases-senha de 3 a 7 palavras
 *   etapas: true                        # mostra as etapas do ataque (padrão true)
 *   empresa: [daten]                    # nomes que o atacante testa cedo (padrão daten)
 * ```
 */
export interface DadosForcaSenha {
  readonly componente?: string;
  readonly titulo?: string;
  readonly inicial?: string;
  readonly exemplos?: readonly string[];
  readonly comparar?: readonly (string | { readonly senha: string; readonly rotulo?: string })[];
  readonly digitar?: boolean;
  readonly gerador?: boolean;
  readonly etapas?: boolean;
  readonly empresa?: readonly string[];
}

/** Topo da escala: 10^32 tentativas (bem além da idade do universo a 10 bilhões por segundo). */
const MAX_LOG = 32;

const NIVEL: Readonly<Record<Forca['nivel'], { rotulo: string; tom: string }>> = {
  pessima: { rotulo: 'Péssima', tom: 'risco' },
  fraca: { rotulo: 'Fraca', tom: 'risco' },
  media: { rotulo: 'Média', tom: 'aviso' },
  forte: { rotulo: 'Forte', tom: 'ok' },
  'muito-forte': { rotulo: 'Muito forte', tom: 'ok' },
};

@Component({
  selector: 'td-vz-forca-senha',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz fs" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="vz-chip ok fs-local"><td-icone nome="lock" [tamanho]="13" /> Nada sai do seu navegador</span>
      </div>
      <div class="vz-palco fs-palco">
        @if (digitar()) {
          <div class="fs-entrada">
            <label class="fs-rotulo" for="fs-campo-{{ uid }}">Digite uma senha de teste</label>
            <div class="fs-campo-w">
              <input id="fs-campo-{{ uid }}" class="fs-campo" [type]="visivel() ? 'text' : 'password'" [value]="senha()" (input)="digitarSenha($event)"
                autocomplete="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-form-type="other"
                [attr.aria-describedby]="'fs-aviso-' + uid + ' fs-res-' + uid" />
              <button type="button" class="fs-olho" (click)="visivel.set(!visivel())" [attr.aria-label]="visivel() ? 'Esconder' : 'Mostrar'" [attr.aria-pressed]="visivel()">
                <td-icone [nome]="visivel() ? 'eye' : 'lock'" [tamanho]="16" />
              </button>
            </div>
            <p class="fs-aviso" id="fs-aviso-{{ uid }}">Use exemplos parecidos com as suas senhas, nunca a senha real. O texto não é enviado nem salvo: some quando você sai da tela.</p>
            @if (exemplos().length > 0 || gerador()) {
              <div class="fs-exemplos" role="group" aria-label="Exemplos">
                @for (x of exemplos(); track $index) {
                  <button type="button" class="fs-ex" [class.on]="x === senha()" (click)="usar(x)">{{ x }}</button>
                }
                @if (gerador()) {
                  <span class="fs-gerador">
                    <button type="button" class="fs-ex fs-sortear" (click)="sortear()"><td-icone nome="refresh-cw" [tamanho]="13" /> Sortear {{ nPalavras() }} palavras</button>
                    <button type="button" class="fs-mm" (click)="mudarPalavras(-1)" [disabled]="nPalavras() <= 3" aria-label="Uma palavra a menos">−</button>
                    <button type="button" class="fs-mm" (click)="mudarPalavras(1)" [disabled]="nPalavras() >= 7" aria-label="Uma palavra a mais">+</button>
                  </span>
                }
              </div>
            }
          </div>

          @if (atual(); as f) {
            <div class="fs-resultado" id="fs-res-{{ uid }}" aria-live="polite">
              <div class="fs-veredito" [attr.data-tom]="nivel(f).tom">
                <span class="fs-v-rot">{{ senha() ? 'Um programa descobre em' : 'Digite algo para testar' }}</span>
                @if (senha()) {
                  <span class="fs-v-tempo">{{ tempo(f) }}</span>
                  <span class="vz-chip" [class.risco]="nivel(f).tom === 'risco'" [class.aviso]="nivel(f).tom === 'aviso'" [class.ok]="nivel(f).tom === 'ok'">{{ nivel(f).rotulo }}</span>
                }
              </div>

              @if (senha() && visivel()) {
                <div class="fs-pecas" aria-hidden="true">
                  @for (p of pecas(); track $index) {
                    <span class="fs-peca" [class.marcada]="p.rotulo" [attr.data-tipo]="p.tipo">
                      <span class="fs-peca-txt">{{ p.texto }}</span>
                      @if (p.rotulo) { <span class="fs-peca-rot">{{ p.rotulo }}</span> }
                    </span>
                  }
                </div>
              }

              <div class="fs-num">
                <div class="fs-num-i"><span class="fs-num-v tnum">{{ f.tamanho }}</span><span class="fs-num-r">caracteres</span></div>
                <div class="fs-num-i">
                  <span class="fs-tipos" role="list" aria-label="Tipos de caractere">
                    <span role="listitem" class="fs-tipo" [class.on]="f.tipos.minusculas">a-z</span>
                    <span role="listitem" class="fs-tipo" [class.on]="f.tipos.maiusculas">A-Z</span>
                    <span role="listitem" class="fs-tipo" [class.on]="f.tipos.numeros">0-9</span>
                    <span role="listitem" class="fs-tipo" [class.on]="f.tipos.simbolos">#$!</span>
                  </span>
                  <span class="fs-num-r">alfabeto de {{ f.alfabeto }}</span>
                </div>
                <div class="fs-num-i">
                  <span class="fs-num-v tnum">
                    @if (numero(f.tentativas).expoente; as e) { {{ numero(f.tentativas).mantissa }} × 10<sup>{{ e }}</sup> } @else { {{ numero(f.tentativas).texto }} }
                  </span>
                  <span class="fs-num-r">tentativas até chegar nela</span>
                </div>
              </div>

              @if (etapas() && senha()) {
                <ol class="fs-etapas" aria-label="Etapas do ataque">
                  @for (e of etapasLista; track e.id; let i = $index) {
                    <li class="fs-etapa" [attr.data-st]="estadoEtapa(f, i)">
                      <span class="fs-etapa-n">{{ estadoEtapa(f, i) === 'passou' ? '✓' : i + 1 }}</span>
                      <span class="fs-etapa-txt"><b>{{ e.rotulo }}</b><span>{{ estadoEtapa(f, i) === 'caiu' ? 'descoberta aqui' : estadoEtapa(f, i) === 'passou' ? 'não achou' : 'nem precisa' }}</span></span>
                    </li>
                  }
                </ol>
              }

              @if (senha() && f.padroes.length > 0) {
                <ul class="fs-padroes">
                  @for (p of f.padroes; track $index) {
                    <li><td-icone nome="alert-triangle" [tamanho]="14" /><span>{{ p.texto }}</span></li>
                  }
                </ul>
              } @else if (senha() && f.etapa === 'palavras') {
                <p class="fs-bom"><td-icone nome="check-circle" [tamanho]="14" /> {{ f.palavras }} palavras sem relação: cada palavra a mais multiplica as tentativas por 7.776.</p>
              } @else if (senha() && f.etapa === 'forca-bruta') {
                <p class="fs-bom"><td-icone nome="check-circle" [tamanho]="14" /> Nenhum padrão: só resta testar todas as combinações. Agora o que manda é o tamanho.</p>
              }
            </div>
          }
        }

        <div class="fs-escala" role="img" [attr.aria-label]="descricaoEscala()">
          <div class="fs-escala-cab"><span>Tempo para testar tudo, a 10 bilhões de tentativas por segundo</span></div>
          <div class="fs-trilho">
            @for (m of marcas; track m.rotulo) {
              <span class="fs-marca" [style.left.%]="pct(m.log10)"><span class="fs-marca-rot">{{ m.rotulo }}</span></span>
            }
          </div>
          @for (l of linhas(); track $index) {
            <div class="fs-linha">
              <div class="fs-linha-cab">
                <span class="fs-linha-rot">{{ l.rotulo }}</span>
                <span class="fs-linha-tempo" [attr.data-tom]="nivel(l.forca).tom">{{ l.vazia ? '—' : tempo(l.forca) }}</span>
              </div>
              <div class="fs-barra"><span class="fs-barra-fill" [attr.data-tom]="nivel(l.forca).tom" [style.width.%]="l.vazia ? 0 : pct(l.forca.log10)"></span></div>
              @if (l.senha && l.mostrarSenha) { <code class="fs-linha-senha">{{ l.senha }}</code> }
            </div>
          }
        </div>
      </div>
    </figure>
  `,
  styles: `
    .fs-local { margin-left: auto; }
    .fs-palco { display: flex; flex-direction: column; gap: 14px; }
    .fs-entrada { display: flex; flex-direction: column; gap: 6px; }
    .fs-rotulo { font-weight: 600; font-size: var(--t-13); }
    .fs-campo-w { position: relative; }
    .fs-campo { width: 100%; font-family: var(--f-mono); font-size: 18px; padding: 12px 48px 12px 14px; border-radius: 12px; border: 1.5px solid var(--line-strong); background: var(--surface); color: var(--ink); }
    .fs-campo:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 4px var(--accent-soft); }
    .fs-olho { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); width: 38px; height: 38px; border-radius: 10px; border: 0; background: transparent; color: var(--ink-2); cursor: pointer; display: grid; place-items: center; }
    .fs-olho:focus-visible { outline: 2px solid var(--accent); }
    .fs-aviso { margin: 0; font-size: var(--t-12); color: var(--ink-3); }
    .fs-exemplos { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
    .fs-ex { font-family: var(--f-mono); font-size: 12.5px; border: 1px solid var(--line-strong); background: var(--surface); color: var(--ink-2); border-radius: 8px; padding: 5px 9px; cursor: pointer; display: inline-flex; gap: 5px; align-items: center; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
    .fs-ex:hover { background: var(--surface-2); color: var(--ink); }
    .fs-ex.on { border-color: var(--accent); background: var(--accent-soft); color: var(--accent-ink); }
    .fs-ex:focus-visible, .fs-mm:focus-visible { outline: 2px solid var(--accent); }
    .fs-gerador { display: inline-flex; gap: 4px; }
    .fs-sortear { font-family: var(--f-ui); font-weight: 600; color: var(--accent-ink); }
    .fs-mm { width: 30px; border: 1px solid var(--line-strong); background: var(--surface); color: var(--ink); border-radius: 8px; cursor: pointer; font-size: 16px; }
    .fs-mm:disabled { opacity: .4; cursor: default; }
    .fs-resultado { display: flex; flex-direction: column; gap: 12px; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 14px; }
    .fs-veredito { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
    .fs-v-rot { color: var(--ink-2); font-size: var(--t-13); }
    .fs-v-tempo { font-size: var(--t-28); font-weight: 700; letter-spacing: -.01em; line-height: 1.1; }
    .fs-veredito[data-tom="risco"] .fs-v-tempo { color: var(--risk-ink); }
    .fs-veredito[data-tom="aviso"] .fs-v-tempo { color: var(--warn-ink); }
    .fs-veredito[data-tom="ok"] .fs-v-tempo { color: var(--ok-ink); }
    .fs-pecas { display: flex; flex-wrap: wrap; gap: 3px; font-family: var(--f-mono); font-size: 18px; }
    .fs-peca { display: inline-flex; flex-direction: column; align-items: center; }
    .fs-peca-txt { padding: 2px 3px; border-radius: 5px; white-space: pre; }
    .fs-peca.marcada .fs-peca-txt { background: var(--risk-soft); box-shadow: inset 0 -2px 0 var(--risk); }
    .fs-peca-rot { font-family: var(--f-ui); font-size: 10.5px; font-weight: 700; color: var(--risk-ink); text-transform: uppercase; letter-spacing: .03em; }
    .fs-num { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
    .fs-num-i { background: var(--surface-2); border-radius: 10px; padding: 8px 10px; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .fs-num-v { font-size: var(--t-20); font-weight: 700; }
    .fs-num-v sup { font-size: .6em; }
    .fs-num-r { font-size: 11.5px; color: var(--ink-3); }
    .fs-tipos { display: flex; gap: 4px; flex-wrap: wrap; }
    .fs-tipo { font-family: var(--f-mono); font-size: 11.5px; padding: 2px 6px; border-radius: 5px; background: var(--surface); color: var(--ink-3); border: 1px dashed var(--line-strong); }
    .fs-tipo.on { background: var(--accent-soft); color: var(--accent-ink); border: 1px solid transparent; font-weight: 700; }
    .fs-etapas { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
    .fs-etapa { display: flex; gap: 6px; align-items: flex-start; padding: 7px 8px; border-radius: 10px; background: var(--surface-2); border: 1.5px solid transparent; transition: all var(--dur) var(--ease); min-width: 0; }
    .fs-etapa-n { flex: none; width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; font-size: 11px; font-weight: 700; background: var(--surface-3); color: var(--ink-2); }
    .fs-etapa-txt { display: flex; flex-direction: column; font-size: 11.5px; line-height: 1.25; color: var(--ink-3); min-width: 0; }
    .fs-etapa-txt b { color: var(--ink); font-size: 12px; }
    .fs-etapa[data-st="passou"] .fs-etapa-n { background: var(--ok); color: #fff; }
    .fs-etapa[data-st="caiu"] { border-color: var(--risk); background: var(--risk-soft); }
    .fs-etapa[data-st="caiu"] .fs-etapa-n { background: var(--risk); color: #fff; }
    .fs-etapa[data-st="caiu"] .fs-etapa-txt span { color: var(--risk-ink); font-weight: 700; }
    .fs-etapa[data-st="nao"] { opacity: .45; }
    .fs-padroes { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
    .fs-padroes li { display: flex; gap: 8px; align-items: flex-start; font-size: var(--t-13); color: var(--ink); }
    .fs-padroes td-icone { color: var(--risk); margin-top: 2px; }
    .fs-bom { margin: 0; display: flex; gap: 8px; align-items: flex-start; font-size: var(--t-13); color: var(--ok-ink); }
    .fs-escala { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 12px 14px 14px; display: flex; flex-direction: column; gap: 10px; }
    .fs-escala-cab { font-size: var(--t-12); color: var(--ink-3); }
    .fs-trilho { position: relative; height: 34px; border-bottom: 1px solid var(--line-strong); }
    .fs-marca { position: absolute; bottom: 0; height: 10px; border-left: 1px solid var(--line-strong); }
    .fs-marca-rot { position: absolute; bottom: 12px; left: 0; transform: translateX(-50%) rotate(-28deg); transform-origin: left bottom; font-size: 10.5px; color: var(--ink-3); white-space: nowrap; }
    .fs-linha { display: flex; flex-direction: column; gap: 4px; }
    .fs-linha-cab { display: flex; justify-content: space-between; gap: 8px; font-size: var(--t-13); }
    .fs-linha-rot { font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    .fs-linha-tempo { font-weight: 700; flex: none; }
    .fs-linha-tempo[data-tom="risco"] { color: var(--risk-ink); }
    .fs-linha-tempo[data-tom="aviso"] { color: var(--warn-ink); }
    .fs-linha-tempo[data-tom="ok"] { color: var(--ok-ink); }
    .fs-barra { height: 14px; border-radius: 7px; background: var(--surface-2); overflow: hidden; position: relative;
      background-image: linear-gradient(90deg, transparent calc(31.25% - 1px), var(--line-strong) 31.25%, transparent calc(31.25% + 1px)); }
    .fs-barra-fill { display: block; height: 100%; border-radius: 7px; background: var(--risk); transition: width .7s var(--ease), background var(--dur); min-width: 4px; }
    .fs-barra-fill[data-tom="aviso"] { background: var(--warn); }
    .fs-barra-fill[data-tom="ok"] { background: var(--ok); }
    .fs-linha-senha { font-family: var(--f-mono); font-size: 12px; color: var(--ink-3); word-break: break-all; }
    @media (max-width: 640px) {
      .fs-num { grid-template-columns: 1fr 1fr; }
      .fs-num-i:last-child { grid-column: 1 / -1; }
      .fs-etapas { grid-template-columns: 1fr; }
      .fs-v-tempo { font-size: var(--t-20); }
      .fs-marca-rot { font-size: 9.5px; }
      .fs-local { margin-left: 0; }
    }
    @media (prefers-reduced-motion: reduce) {
      .fs-barra-fill, .fs-etapa { transition: none; }
    }
  `,
})
export default class ForcaSenha {
  readonly dados = input.required<DadosForcaSenha>();

  private static seq = 0;
  protected readonly uid = ++ForcaSenha.seq;
  protected readonly etapasLista = ETAPAS;
  protected readonly marcas = MARCAS_TEMPO;

  protected readonly senha = signal('');
  protected readonly visivel = signal(true);
  protected readonly nPalavras = signal(5);

  protected readonly titulo = computed(() => texto(this.dados()?.titulo) || 'Quanto tempo um programa leva para adivinhar?');
  protected readonly exemplos = computed(() => lista<string>(this.dados()?.exemplos).filter((x) => typeof x === 'string'));
  protected readonly digitar = computed(() => this.dados()?.digitar !== false);
  protected readonly gerador = computed(() => this.dados()?.gerador === true);
  protected readonly etapas = computed(() => this.dados()?.etapas !== false);
  private readonly opcoes = computed(() => ({ empresa: lista<string>(this.dados()?.empresa).length ? lista<string>(this.dados()?.empresa) : ['daten'] }));

  protected readonly atual = computed(() => estimarForca(this.senha(), this.opcoes()));

  protected readonly linhas = computed(() => {
    const fixas = lista<string | { senha: string; rotulo?: string }>(this.dados()?.comparar).map((c) => {
      const s = typeof c === 'string' ? c : texto(c?.senha);
      const rotulo = typeof c === 'string' ? c : texto(c?.rotulo) || s;
      return { rotulo, senha: s, mostrarSenha: typeof c !== 'string' && !!c?.rotulo, forca: estimarForca(s, this.opcoes()), vazia: !s };
    });
    if (!this.digitar()) return fixas;
    return [...fixas, { rotulo: fixas.length ? 'Sua senha de teste' : 'Senha de teste', senha: '', mostrarSenha: false, forca: this.atual(), vazia: !this.senha() }];
  });

  /** A senha em pedaços, com os trechos dos padrões marcados (para ver ONDE está o problema). */
  protected readonly pecas = computed(() => {
    const s = this.senha();
    const f = this.atual();
    const marcas: { ini: number; fim: number; rotulo: string; tipo: string }[] = [];
    const ROT: Readonly<Record<string, string>> = { empresa: 'empresa', ano: 'ano', data: 'data', sequencia: 'sequência', repeticao: 'repetição', teclado: 'teclado', palavra: 'palavra', nome: 'nome', troca: '' };
    for (const p of f.padroes) {
      if (!ROT[p.tipo] || p.trecho === s) continue;
      const ini = s.indexOf(p.trecho);
      if (ini < 0 || marcas.some((m) => ini < m.fim && ini + p.trecho.length > m.ini)) continue;
      marcas.push({ ini, fim: ini + p.trecho.length, rotulo: ROT[p.tipo], tipo: p.tipo });
    }
    marcas.sort((a, b) => a.ini - b.ini);
    const saida: { texto: string; rotulo: string; tipo: string }[] = [];
    let pos = 0;
    for (const m of marcas) {
      if (m.ini > pos) saida.push({ texto: s.slice(pos, m.ini), rotulo: '', tipo: '' });
      saida.push({ texto: s.slice(m.ini, m.fim), rotulo: m.rotulo, tipo: m.tipo });
      pos = m.fim;
    }
    if (pos < s.length) saida.push({ texto: s.slice(pos), rotulo: '', tipo: '' });
    if (saida.length === 1 && f.padroes.some((p) => p.trecho === s && p.tipo !== 'curta')) saida[0] = { texto: s, rotulo: f.etapa === 'lista' ? 'na lista' : '', tipo: 'comum' };
    return saida;
  });

  protected readonly descricaoEscala = computed(() =>
    'Escala de tempo para descobrir a senha. ' + this.linhas().map((l) => `${l.rotulo}: ${l.vazia ? 'vazio' : this.tempo(l.forca)}`).join('; ') + '.');

  constructor() {
    effect(() => {
      const ini = texto(this.dados()?.inicial);
      untracked(() => this.senha.set(ini));
    });
  }

  protected digitarSenha(ev: Event): void {
    this.senha.set((ev.target as HTMLInputElement).value);
  }

  protected usar(x: string): void {
    this.senha.set(x);
    this.visivel.set(true);
  }

  protected sortear(): void {
    this.senha.set(sortearPalavras(this.nPalavras()).join('-'));
    this.visivel.set(true);
  }

  protected mudarPalavras(d: number): void {
    this.nPalavras.update((n) => Math.max(3, Math.min(7, n + d)));
    if (/^[a-z]+(-[a-z]+){2,}$/.test(this.senha())) this.sortear();
  }

  protected nivel(f: Forca) {
    return NIVEL[f.nivel];
  }

  protected tempo(f: Forca): string {
    return tempoLegivel(f.segundos);
  }

  protected numero(n: number) {
    return numeroLegivel(n);
  }

  protected pct(log10: number): number {
    return Math.max(0, Math.min(100, (log10 / MAX_LOG) * 100));
  }

  protected estadoEtapa(f: Forca, i: number): 'passou' | 'caiu' | 'nao' {
    const alvo = ETAPAS.findIndex((e) => e.id === f.etapa);
    return i < alvo ? 'passou' : i === alvo ? 'caiu' : 'nao';
  }
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}

function lista<T>(v: unknown): readonly T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}
