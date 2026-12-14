import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { Icone } from '../../../shared/icone';
import { realcar } from '../geral/realce';
import { formatar } from './banco';
import { lista, motorDosDados, objeto, texto } from './dados';
import { MARCA, type Montagem, codigoCsharp, comandoParametrizado, concatenar, execucaoParametrizada } from './injecao';
import type { Execucao } from './motor';

/**
 * Cena "sql-injecao": a tela de busca de um sistema interno. A pessoa digita no campo e vê, ao vivo, a consulta
 * que o código monta colando o texto dentro do SQL: o trecho digitado fica marcado e pintado pelo papel que o
 * banco dá a ele (dado entre aspas, código ou comentário). Com ' OR 1=1 --, a aspa digitada fecha o texto, o
 * OR 1=1 vira condição e o -- apaga a aspa final: a busca devolve a base inteira. A consulta roda de verdade no
 * motor das cenas. Na versão com parâmetro, o comando é fixo e o valor vai separado: o mesmo texto vira só um
 * e-mail que ninguém tem. "Lado a lado" mostra as duas com a mesma entrada.
 *
 * ```yaml
 * visual:
 *   componente: sql-injecao
 *   modo: comparar               # opcional: concatenado (padrão) | parametro | comparar
 *   alternar: true               # opcional: mostra a troca entre os modos (padrão: não; a cena mostra só o `modo`)
 *   entrada: "' OR 1=1 --"       # opcional: texto inicial do campo (padrão: ana.souza@email.com)
 *   # Opcionais, para outra tela (padrão: a busca de clientes por e-mail da lição de segurança):
 *   tela: Consulta de clientes
 *   campo: E-mail do cliente
 *   consulta: "SELECT Id, Nome FROM Clientes WHERE Email = '{valor}'"   # {valor} = onde o texto é colado
 *   variavel: email              # nome da variável no código C#
 *   parametro: "@Email"
 *   sugestoes:                   # botões "Experimente"
 *     - { rotulo: E-mail real, valor: ana.souza@email.com }
 *     - "' OR 1=1 --"
 *   nivel: 1                     # opcional: banco do nível. Também: tabelas (ex.: uma tabela de usuários), preparar
 * ```
 */

type Modo = 'concatenado' | 'parametro';

interface Sugestao {
  readonly rotulo: string;
  readonly valor: string;
}

interface Via {
  readonly modo: Modo;
  readonly codigo: readonly string[];
  readonly montagem?: Montagem;
  readonly comando?: string;
  readonly veredito: { readonly texto: string; readonly tom: 'ok' | 'risco' | 'aviso' };
}

interface Saida {
  readonly erro?: string;
  readonly colunas: readonly string[];
  readonly numericas: readonly boolean[];
  readonly linhas: readonly (readonly string[])[];
  readonly temConsulta: boolean;
  /** Mensagens de comandos que vieram "de carona" (UPDATE, DELETE...). */
  readonly extras: readonly { readonly comando: string; readonly mensagem: string; readonly erro?: boolean }[];
}

const MODELO_PADRAO = "SELECT Id, Nome FROM Clientes WHERE Email = '{valor}'";
const SUGESTOES_PADRAO: Sugestao[] = [
  { rotulo: 'E-mail de verdade', valor: 'ana.souza@email.com' },
  { rotulo: "' OR 1=1 --", valor: "' OR 1=1 --" },
  { rotulo: 'Sobrenome com apóstrofo', valor: "d'avila@email.com" },
  { rotulo: 'UNION em outra tabela', valor: "' UNION SELECT Id, Nome + ' (' + Cargo + ')' FROM Funcionarios --" },
  { rotulo: '; UPDATE nos preços', valor: "'; UPDATE Produtos SET Preco = 1 --" },
];
const SUGESTOES_GERAIS: Sugestao[] = [
  { rotulo: "' OR 1=1 --", valor: "' OR 1=1 --" },
  { rotulo: 'Aspa sozinha', valor: "'" },
];

function saidaDe(ex: Execucao): Saida {
  const consulta = ex.resultados.find((r) => r.k === 'consulta');
  const extras = ex.resultados
    .filter((r) => r !== consulta)
    .map((r) => ({ comando: r.texto.trim(), mensagem: r.k === 'consulta' ? `(${r.linhas.length} linhas)` : r.mensagem, erro: r.k === 'mensagem' && r.erro }));
  if (consulta?.k === 'consulta') {
    return {
      erro: ex.erro,
      temConsulta: true,
      colunas: consulta.colunas.map((c) => c.nome),
      numericas: consulta.colunas.map((c) => c.tipo === 'int' || c.tipo === 'dec'),
      linhas: consulta.linhas.map((l) => l.map((v, i) => formatar(v, consulta.colunas[i]?.tipo, consulta.colunas[i]?.casas))),
      extras,
    };
  }
  return { erro: ex.erro, temConsulta: false, colunas: [], numericas: [], linhas: [], extras };
}

@Component({
  selector: 'td-vz-sql-injecao',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vz inj">
      <div class="vz-cab">
        <td-icone nome="shield-check" [tamanho]="16" />
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="inj-esp"></span>
        @if (alternar()) {
        <div class="vz-seg" role="group" aria-label="Como o código monta a consulta">
          <button type="button" [attr.aria-pressed]="modo() === 'concatenado'" (click)="modo.set('concatenado')">Concatenado</button>
          <button type="button" [attr.aria-pressed]="modo() === 'parametro'" (click)="modo.set('parametro')">Com parâmetro</button>
          <button type="button" [attr.aria-pressed]="modo() === 'comparar'" (click)="modo.set('comparar')">Lado a lado</button>
        </div>
        }
      </div>

      <div class="vz-palco inj-palco">
        <form class="inj-app" (submit)="$event.preventDefault(); enviar()" [attr.aria-label]="'Sistema interno: ' + tela()">
          <div class="inj-app-barra" aria-hidden="true">
            <i></i><i></i><i></i>
            <span>Daten · {{ tela() }}</span>
          </div>
          <div class="inj-app-corpo">
            <label class="inj-rotulo" [for]="'inj-' + id">{{ campo() }}</label>
            <div class="inj-linha">
              <input [id]="'inj-' + id" class="inj-campo" type="text" autocomplete="off" spellcheck="false" [value]="valor()"
                (input)="valor.set($any($event.target).value)" />
              <button type="submit" class="btn btn-primary btn-sm"><td-icone nome="search" [tamanho]="14" /> Buscar</button>
            </div>
            <div class="inj-sug" role="group" aria-label="Experimente digitar">
              <span>Experimente:</span>
              @for (s of sugestoes(); track s.valor) {
                <button type="button" class="vz-chip inj-sug-bt" [class.on]="valor() === s.valor" [title]="s.valor" (click)="usar(s.valor)">{{ s.rotulo }}</button>
              }
            </div>
          </div>
        </form>

        <div class="inj-vias" [class.duas]="vias().length > 1">
          @for (v of vias(); track v.modo) {
            <section class="inj-via" [class]="'inj-via ' + v.modo" [attr.aria-label]="v.modo === 'concatenado' ? 'Consulta montada por concatenação' : 'Consulta com parâmetro'">
              <header class="inj-via-cab">
                <b>{{ v.modo === 'concatenado' ? 'Texto colado no SQL' : 'Com parâmetro' }}</b>
              </header>

              <div class="inj-bloco">
                <span class="inj-t">No código (C#)</span>
                <pre class="inj-cs"><code>@for (l of v.codigo; track $index) {<span class="inj-cs-l">@for (p of realceCs(l); track $index) {<span [class]="p.c">{{ p.t }}</span>}</span>}</code></pre>
              </div>

              <div class="inj-bloco">
                <span class="inj-t">O que chega no banco</span>
                @if (v.montagem; as m) {
                  <pre class="inj-sql" [attr.aria-label]="'SQL enviado: ' + m.sql"><code>@for (t of m.trechos; track $index) {<span [class]="t.c + (t.digitado ? ' dig ' + t.papel : '')">{{ t.t }}</span>}</code></pre>
                } @else {
                  <pre class="inj-sql" [attr.aria-label]="'SQL enviado: ' + v.comando"><code>@for (p of realceSql(v.comando ?? ''); track $index) {<span [class]="p.c" [class.param]="p.t === parametro()">{{ p.t }}</span>}</code></pre>
                  <div class="inj-pacote">
                    <span class="inj-param">{{ parametro() }}</span>
                    <span class="inj-igual">=</span>
                    <span class="inj-valor" [attr.aria-label]="'valor: ' + valor()">{{ valor() || ' ' }}</span>
                    <small>vai separado: é só um valor, nunca é lido como SQL</small>
                  </div>
                }
                <span class="vz-chip inj-veredito" [class]="'vz-chip inj-veredito ' + v.veredito.tom" role="status">{{ v.veredito.texto }}</span>
              </div>

              <div class="inj-bloco inj-tela" [class.velho]="valor() !== enviado()">
                <span class="inj-t">A tela mostra</span>
                @if (saidas()[v.modo]; as s) {
                  @if (!s.temConsulta && s.erro) {
                    <div class="inj-erro" role="status"><td-icone nome="alert-triangle" [tamanho]="15" /> <span><b>Erro do banco:</b> {{ s.erro }}</span></div>
                  } @else {
                    <div class="inj-res-cab">
                      <span class="vz-chip" [class.risco]="v.modo === 'concatenado' && s.linhas.length > 1" [class.ok]="s.linhas.length === 1">
                        {{ s.linhas.length }} {{ s.linhas.length === 1 ? item().um : item().varios }}
                      </span>
                      @if (v.modo === 'concatenado' && s.linhas.length > 1) {
                        <span class="inj-alerta">A tela devia mostrar no máximo um resultado.</span>
                      }
                    </div>
                    @if (s.linhas.length) {
                      <div class="inj-tab-rol">
                        <table class="inj-tab">
                          <thead><tr>@for (c of s.colunas; track $index) {<th [class.num]="s.numericas[$index]">{{ c }}</th>}</tr></thead>
                          <tbody>
                            @for (l of s.linhas; track $index) {
                              <tr [style.animation-delay.ms]="$index * 45">@for (x of l; track $index) {<td [class.num]="s.numericas[$index]">{{ x }}</td>}</tr>
                            }
                          </tbody>
                        </table>
                      </div>
                    } @else {
                      <p class="inj-nada">Nada encontrado.</p>
                    }
                  }
                  @for (x of s.extras; track $index) {
                    <div class="inj-extra" [class.erro]="x.erro" role="status">
                      <td-icone nome="alert-triangle" [tamanho]="14" />
                      <span>O banco também executou <code>{{ x.comando }}</code>: {{ x.mensagem }}</span>
                    </div>
                  }
                }
                @if (valor() !== enviado()) {
                  <span class="inj-aviso-enviar">Toque em Buscar para enviar o que você digitou.</span>
                }
              </div>
            </section>
          }
        </div>

        <p class="inj-legenda" aria-hidden="true">
          <span class="dig dado">dado</span> texto digitado que ficou entre aspas
          <span class="dig codigo">código</span> texto digitado que escapou e virou SQL
          <span class="dig comentario">comentário</span> o resto foi anulado
        </p>
      </div>

      @if (explicacao(); as e) {
        <p class="vz-explica" [class]="'vz-explica ' + e.tom" aria-live="polite">{{ e.texto }}</p>
      }
    </div>
  `,
  styles: `
    :host { display: block; container: inj / inline-size; }
    .inj-esp { flex: 1; }
    .inj-palco { display: grid; gap: 14px; }

    /* A tela do sistema */
    .inj-app { border: 1px solid var(--line-strong); border-radius: 12px; overflow: hidden; background: var(--surface); box-shadow: var(--shadow-1); }
    .inj-app-barra { display: flex; align-items: center; gap: 6px; padding: 8px 12px; background: var(--surface-3); font-size: var(--t-12); color: var(--ink-2); font-weight: 600; }
    .inj-app-barra i { width: 9px; height: 9px; border-radius: 50%; background: var(--line-strong); }
    .inj-app-barra span { margin-left: 6px; }
    .inj-app-corpo { display: grid; gap: 8px; padding: 14px; }
    .inj-rotulo { font-size: var(--t-13); font-weight: 600; color: var(--ink-2); }
    .inj-linha { display: flex; gap: 8px; }
    .inj-campo {
      flex: 1; min-width: 0; height: 40px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface);
      color: var(--ink); font: 14px var(--f-mono, ui-monospace, Consolas, monospace);
    }
    .inj-campo:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    .inj-linha .btn { height: 40px; display: inline-flex; gap: 6px; align-items: center; }
    .inj-sug { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; font-size: var(--t-12); color: var(--ink-3); }
    .inj-sug-bt { cursor: pointer; font-family: inherit; }
    .inj-sug-bt.on { background: var(--accent-soft); color: var(--accent-ink); border-color: transparent; }
    .inj-sug-bt:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

    /* Os caminhos até o banco */
    .inj-vias { display: grid; gap: 12px; }
    .inj-vias.duas { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
    @container inj (max-width: 680px) { .inj-vias.duas { grid-template-columns: minmax(0, 1fr); } }
    .inj-via { display: grid; gap: 10px; align-content: start; padding: 12px; border-radius: 14px; background: var(--surface); border: 1px solid var(--line); border-top: 4px solid var(--cor); }
    .inj-via.concatenado { --cor: var(--risk); }
    .inj-via.parametro { --cor: var(--ok); }
    .inj-via-cab b { color: var(--ink); }
    .inj-bloco { display: grid; gap: 6px; justify-items: start; }
    .inj-bloco > * { max-width: 100%; }
    .inj-t { font-size: var(--t-12); font-weight: 700; color: var(--ink-3); text-transform: uppercase; letter-spacing: .04em; }
    .inj-cs, .inj-sql {
      margin: 0; width: 100%; box-sizing: border-box; padding: 10px 12px; border-radius: 10px; background: #0f172a; color: #e2e8f0; overflow-x: auto;
      font: 12.5px/1.65 var(--f-mono, ui-monospace, Consolas, monospace); white-space: pre-wrap; word-break: break-word;
    }
    .inj-cs-l { display: block; }
    .inj-sql { font-size: 13.5px; }
    .kw { color: #7dd3fc; font-weight: 600; } .str { color: #fca5a5; } .num { color: #fcd34d; } .com { color: #94a3b8; font-style: italic; }
    .fn { color: #c4b5fd; } .var { color: #f0abfc; }
    .inj-sql .param { background: rgba(134, 239, 172, .2); color: #86efac; border-radius: 4px; padding: 0 2px; }
    /* O texto digitado, pelo papel que o banco deu a ele */
    .dig { border-radius: 3px; padding: 1px 0; transition: background-color 200ms, color 200ms; }
    .inj-sql .dig.dado { color: #fde68a; background: rgba(253, 230, 138, .12); box-shadow: inset 0 -2px 0 #fbbf24; }
    .inj-sql .dig.codigo { color: #fff; background: #dc2626; box-shadow: 0 0 0 1px #fca5a5; animation: inj-pisca 900ms var(--ease) 1; }
    .inj-sql .dig.comentario { color: #94a3b8; background: rgba(148, 163, 184, .22); }
    .inj-sql .com:not(.dig) { text-decoration: line-through; text-decoration-color: rgba(148, 163, 184, .8); }
    @keyframes inj-pisca { 0% { box-shadow: 0 0 0 6px rgba(220, 38, 38, .5); } 100% { box-shadow: 0 0 0 1px #fca5a5; } }
    .inj-pacote {
      display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; padding: 8px 10px; border-radius: 10px; border: 1px dashed var(--ok);
      background: var(--ok-soft); font-size: var(--t-13); width: 100%; box-sizing: border-box;
    }
    .inj-param { font: 700 13px var(--f-mono, ui-monospace, monospace); color: var(--ok-ink); }
    .inj-igual { color: var(--ink-3); }
    .inj-valor {
      font: 13px var(--f-mono, ui-monospace, monospace); padding: 2px 8px; border-radius: 6px; background: var(--surface); color: var(--ink);
      border: 1px solid var(--line-strong); white-space: pre-wrap; word-break: break-all;
    }
    .inj-pacote small { flex-basis: 100%; color: var(--ok-ink); font-size: var(--t-12); }
    .inj-veredito { animation: vz-surge var(--dur-slow) var(--ease); }

    .inj-tela { width: 100%; }
    .inj-tela.velho .inj-res-cab, .inj-tela.velho .inj-tab-rol, .inj-tela.velho .inj-nada, .inj-tela.velho .inj-erro, .inj-tela.velho .inj-extra { opacity: .45; }
    .inj-res-cab { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .inj-alerta { font-size: var(--t-12); color: var(--risk-ink); font-weight: 600; }
    .inj-tab-rol { width: 100%; overflow-x: auto; border: 1px solid var(--line); border-radius: 10px; }
    .inj-tab { border-collapse: collapse; width: 100%; font-size: var(--t-13); }
    .inj-tab th { position: sticky; top: 0; background: var(--surface-2); text-align: left; padding: 6px 10px; font-weight: 600; color: var(--ink-2); }
    .inj-tab td { padding: 5px 10px; border-top: 1px solid var(--line); color: var(--ink); }
    .inj-tab tbody tr { animation: vz-surge var(--dur-slow) var(--ease) both; }
    .inj-tab .num { text-align: right; font-variant-numeric: tabular-nums; }
    .inj-nada { margin: 0; color: var(--ink-3); font-size: var(--t-13); font-style: italic; }
    .inj-erro, .inj-extra {
      display: flex; gap: 8px; align-items: flex-start; padding: 8px 10px; border-radius: 10px; background: var(--warn-soft); color: var(--ink);
      font-size: var(--t-13); line-height: 1.45; width: 100%; box-sizing: border-box;
    }
    .inj-extra { background: var(--risk-soft); }
    .inj-extra code { font-family: var(--f-mono, ui-monospace, monospace); color: var(--risk-ink); font-weight: 600; word-break: break-word; }
    .inj-aviso-enviar { font-size: var(--t-12); color: var(--accent-ink); font-weight: 600; }

    .inj-legenda { margin: 0; display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; font-size: var(--t-12); color: var(--ink-3); }
    .inj-legenda .dig { font: 600 11.5px var(--f-mono, ui-monospace, monospace); padding: 1px 6px; }
    .inj-legenda .dig.dado { background: rgba(251, 191, 36, .18); color: var(--warn-ink); box-shadow: inset 0 -2px 0 #fbbf24; }
    .inj-legenda .dig.codigo { background: #dc2626; color: #fff; }
    .inj-legenda .dig.comentario { background: var(--surface-3); color: var(--ink-2); }

    @media (prefers-reduced-motion: reduce) {
      .inj-sql .dig.codigo, .inj-tab tbody tr, .inj-veredito { animation: none !important; }
    }
  `,
})
export default class SqlInjecao {
  readonly dados = input.required<Record<string, unknown>>();

  private static seq = 0;
  protected readonly id = ++SqlInjecao.seq;

  protected readonly titulo = computed(() => texto(this.dados()['titulo'], 'O texto digitado vira comando?'));
  protected readonly tela = computed(() => texto(this.dados()['tela'], 'Consulta de clientes'));
  protected readonly campo = computed(() => texto(this.dados()['campo'], 'E-mail do cliente'));
  protected readonly modelo = computed(() => {
    const m = texto(this.dados()['consulta']);
    return m.includes(MARCA) ? m : MODELO_PADRAO;
  });
  protected readonly item = computed(() => (this.modelo() === MODELO_PADRAO ? { um: 'cliente', varios: 'clientes' } : { um: 'linha', varios: 'linhas' }));
  private readonly variavel = computed(() => texto(this.dados()['variavel'], 'email'));
  protected readonly parametro = computed(() => {
    const p = texto(this.dados()['parametro']);
    if (p) return p.startsWith('@') ? p : '@' + p;
    const v = this.variavel();
    return '@' + v.charAt(0).toUpperCase() + v.slice(1);
  });

  protected readonly sugestoes = computed((): Sugestao[] => {
    const ss = lista(this.dados()['sugestoes'])
      .map((s) => (typeof s === 'string' ? { rotulo: s, valor: s } : { rotulo: texto(objeto(s)['rotulo']), valor: typeof objeto(s)['valor'] === 'string' ? (objeto(s)['valor'] as string) : '' }))
      .map((s) => ({ rotulo: s.rotulo || s.valor, valor: s.valor }))
      .filter((s) => s.valor);
    if (ss.length) return ss;
    return this.modelo() === MODELO_PADRAO ? SUGESTOES_PADRAO : SUGESTOES_GERAIS;
  });

  private readonly entradaInicial = computed(() => {
    const e = this.dados()['entrada'];
    return typeof e === 'string' ? e : this.modelo() === MODELO_PADRAO ? 'ana.souza@email.com' : '';
  });
  protected readonly valor = linkedSignal(() => this.entradaInicial());
  /** O texto que foi enviado (Buscar): o resultado é dele. */
  protected readonly enviado = linkedSignal(() => this.entradaInicial());

  /** Regra: só as opções do exemplo. A troca de modo só aparece quando a tela pede (alternar: true). */
  protected readonly alternar = computed(() => this.dados()['alternar'] === true);

  protected readonly modo = linkedSignal<'concatenado' | 'parametro' | 'comparar'>(() => {
    const m = texto(this.dados()['modo']).toLowerCase();
    return m.startsWith('param') ? 'parametro' : m.startsWith('compar') || m.startsWith('lado') ? 'comparar' : 'concatenado';
  });

  protected readonly vias = computed((): Via[] => {
    const modos: Modo[] = this.modo() === 'comparar' ? ['concatenado', 'parametro'] : [this.modo() as Modo];
    return modos.map((modo) => {
      if (modo === 'parametro') {
        return {
          modo,
          codigo: codigoCsharp(this.modelo(), this.variavel(), this.parametro()),
          comando: comandoParametrizado(this.modelo(), this.parametro()),
          veredito: { texto: 'O comando é sempre o mesmo: o texto digitado não muda o SQL', tom: 'ok' },
        };
      }
      const m = concatenar(this.modelo(), this.valor());
      const veredito: Via['veredito'] = m.aspaAberta
        ? { texto: 'Sobrou uma aspa aberta: o SQL ficou quebrado', tom: 'aviso' }
        : m.virouCodigo
          ? { texto: m.comentouResto ? 'O texto escapou das aspas, virou código e anulou o resto' : 'O texto escapou das aspas e virou código', tom: 'risco' }
          : { texto: 'Desta vez o texto ficou entre as aspas', tom: 'ok' };
      return { modo, codigo: codigoCsharp(this.modelo(), this.variavel()), montagem: m, veredito };
    });
  });

  /** Resultado de cada via para o texto ENVIADO (roda no motor, num banco novo a cada envio). */
  protected readonly saidas = computed((): Record<Modo, Saida> => {
    const d = this.dados();
    const v = this.enviado();
    const rodar = (sql: string) => saidaDe(motorDosDados(d).motor.executar(sql));
    return { concatenado: rodar(concatenar(this.modelo(), v).sql), parametro: rodar(execucaoParametrizada(this.modelo(), v)) };
  });

  /** O porquê do que aconteceu, para o texto enviado. */
  protected readonly explicacao = computed((): { texto: string; tom: 'ok' | 'risco' | 'aviso' } | null => {
    if (this.valor() !== this.enviado()) return null;
    const m = concatenar(this.modelo(), this.enviado());
    const s = this.saidas();
    const so = this.modo() === 'parametro';
    if (so) {
      return {
        texto: `Com parâmetro, o banco procura exatamente o texto ${JSON.stringify(this.enviado())}.${m.virouCodigo || m.aspaAberta ? ' Aspas, OR e -- são só caracteres desse valor' : ''}:${s.parametro.linhas.length === 0 ? 'nada foi encontrado com esse texto' : `${s.parametro.linhas.length} ${s.parametro.linhas.length === 1 ? this.item().um : this.item().varios} com esse texto`}.`,
        tom: 'ok',
      };
    }
    if (m.aspaAberta) {
      return {
        texto: 'A aspa digitada fechou o texto antes da hora e sobrou outra aspa aberta: o banco recusa o comando. Uma pessoa com apóstrofo no nome já derruba a tela. Com parâmetro, o mesmo texto funciona.',
        tom: 'aviso',
      };
    }
    if (m.virouCodigo) {
      const extra = s.concatenado.extras.length ? ' E o banco ainda executou outro comando, que veio de carona no campo.' : '';
      return {
        texto: `A primeira aspa digitada fecha o texto. O que vem depois é lido como SQL${m.comentouResto ? ', e o -- transforma o resto da linha (a aspa final) em comentário' : ''}. O banco obedece: ${s.concatenado.linhas.length} ${s.concatenado.linhas.length === 1 ? 'linha' : 'linhas'} na tela.${extra}${this.modo() === 'comparar' ? ` Com parâmetro, o mesmo texto ${s.parametro.linhas.length ? 'é só um valor' : 'não acha ninguém'}.` : ''}`,
        tom: 'risco',
      };
    }
    return null;
  });

  protected usar(v: string): void {
    this.valor.set(v);
    this.enviado.set(v);
  }

  protected enviar(): void {
    this.enviado.set(this.valor());
  }

  protected realceSql(sql: string) {
    return realcar(sql, 'sql').flatMap((l, i) => (i ? [{ t: '\n', c: '' as const }, ...l] : l));
  }

  protected realceCs(linha: string) {
    return realcar(linha, 'csharp')[0] ?? [];
  }
}
