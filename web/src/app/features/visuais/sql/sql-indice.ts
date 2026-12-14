import { ChangeDetectionStrategy, Component, computed, effect, input, linkedSignal, signal, untracked } from '@angular/core';
import { Icone } from '../../../shared/icone';
import { Passos } from '../comum/passos';
import { type Tabela, type Valor, formatar } from './banco';
import { CodigoSql } from './codigo-sql';
import { lista, motorDosDados, numero, objeto, texto } from './dados';
import { milhar, singular } from './estrutura';
import { type Analise, FOLHAS, MEIOS, analisar, folhaDo, paginasPadrao, passos, rotulosRamos } from './indice-logica';

/**
 * Cena "sql-indice": por que o índice acelera, e quando ele não é usado. Em cima, a consulta; no meio, a árvore B
 * do índice (raiz → ramos → folhas, as folhas em ordem da chave); embaixo, o contador de páginas lidas. Com um filtro
 * que desce pelo índice (seek), a animação acende a raiz, o ramo e a folha (3 leituras) e lê só o trecho. Com a coluna
 * dentro de uma função (YEAR(DataPedido) = 2026) ou sem índice, o banco varre as folhas uma a uma, e o contador
 * sobe até milhares, mesmo com as linhas certas num canto só. As barras comparam as páginas de cada filtro, e o
 * resultado no banco de exemplo é o mesmo nos dois caminhos: o índice muda o caminho, não a resposta.
 *
 * ```yaml
 * visual:
 *   componente: sql-indice
 *   tabela: Pedidos              # opcional (padrão Pedidos). A chave primária é o índice clusterizado (PK_Pedidos)
 *   indice: DataPedido           # opcional: coluna do índice não clusterizado IX_<Tabela>_<Coluna>; "nenhum" = só a PK
 *   colunas: Id, ValorTotal      # opcional: colunas do SELECT (padrão: Id, ValorTotal)
 *   filtros:                     # opcional: os filtros comparados (padrão: YEAR/MONTH × intervalo de DataPedido)
 *     - rotulo: Com função
 *       where: YEAR(DataPedido) = 2026 AND MONTH(DataPedido) = 3
 *     - rotulo: Intervalo
 *       where: DataPedido >= '2026-03-01' AND DataPedido < '2026-04-01'
 *       indice: DataPedido       # opcional: índice deste filtro (para comparar "sem índice" × "com índice")
 *       paginas: 190             # opcional: páginas lidas (padrão: 21.540 no scan da tabela, 10.870 no scan do
 *                                #   índice, 190 no seek de intervalo, 4 no seek de igualdade)
 *   linhas: 4200000              # opcional: linhas da tabela de produção simulada (padrão 4,2 milhões)
 *   nivel: 7                     # opcional: banco de exemplo onde a consulta roda de verdade (padrão 1)
 * ```
 */
interface Filtro {
  readonly rotulo: string;
  readonly where: string;
  readonly indice: string | null;
  readonly analise: Analise;
  readonly paginas: number;
}

const PADRAO = [
  { rotulo: 'Com função', where: 'YEAR(DataPedido) = 2026 AND MONTH(DataPedido) = 3' },
  { rotulo: 'Intervalo', where: "DataPedido >= '2026-03-01' AND DataPedido < '2026-04-01'" },
];

const LARG = 704 / FOLHAS;

@Component({
  selector: 'td-vz-sql-indice',
  imports: [Icone, Passos, CodigoSql],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vz">
      <div class="vz-cab">
        <td-icone nome="zap" [tamanho]="16" />
        <span class="vz-cab-titulo">Índice: seek × scan</span>
        <span class="vzi-esp"></span>
        @if (filtros().length > 1) {
          <div class="vz-seg" role="group" aria-label="Filtro da consulta">
            @for (f of filtros(); track $index) {
              <button type="button" [attr.aria-pressed]="atual() === $index" (click)="trocar($index)">{{ f.rotulo }}</button>
            }
          </div>
        }
      </div>

      <div class="vz-palco vzi-palco">
        <td-vz-codigo-sql [sql]="sql()" [trecho]="filtro().analise.trecho" />

        <div class="vzi-placar">
          <span class="vz-chip" [class.ok]="filtro().analise.seek" [class.risco]="!filtro().analise.seek">
            <td-icone [nome]="filtro().analise.seek ? 'target' : 'scan'" [tamanho]="13" />{{ filtro().analise.operador }}
          </span>
          <span class="vzi-indice">{{ legendaArvore() }}</span>
          <div class="vzi-contador" aria-live="off">
            <strong class="tnum">{{ exibidas() }}</strong>
            <span>páginas lidas<br /><em>{{ megas() }}</em></span>
          </div>
        </div>

        <svg class="vzi-arvore" viewBox="0 0 720 236" role="img" [attr.aria-label]="descricaoArvore()">
          <!-- fios da árvore -->
          @for (m of meios; track m) {
            <path [attr.d]="'M360 44 L' + (meioX(m) + 52) + ' 88'" class="vzi-galho" [class.on]="passo().meio && m === meioAlvo()" />
            <path [attr.d]="'M' + (meioX(m) + 52) + ' 122 L' + grupoCentro(m) + ' 160'" class="vzi-galho" [class.on]="passo().folha && m === meioAlvo()" />
            <path [attr.d]="'M' + grupoIni(m) + ' 160 H' + grupoFim(m)" class="vzi-chave" [class.on]="passo().folha && m === meioAlvo()" />
          }
          <!-- raiz -->
          <g class="vzi-no" [class.on]="passo().raiz" [class.apagado]="!filtro().analise.seek">
            <rect x="300" y="10" width="120" height="34" rx="7" />
            <text x="360" y="31" text-anchor="middle">raiz</text>
            @if (passo().raiz) {
              <g class="vzi-badge"><circle cx="420" cy="10" r="10" /><text x="420" y="14" text-anchor="middle">1</text></g>
            }
          </g>
          <!-- ramos -->
          @for (m of meios; track m) {
            <g class="vzi-no" [class.on]="passo().meio && m === meioAlvo()" [class.apagado]="!filtro().analise.seek">
              <rect [attr.x]="meioX(m)" y="88" width="104" height="34" rx="7" />
              <text [attr.x]="meioX(m) + 52" y="109" text-anchor="middle">{{ ramos()[m] }}</text>
              @if (passo().meio && m === meioAlvo()) {
                <g class="vzi-badge"><circle [attr.cx]="meioX(m) + 104" cy="88" r="10" /><text [attr.x]="meioX(m) + 104" y="92" text-anchor="middle">2</text></g>
              }
            </g>
          }
          <!-- folhas -->
          @for (j of folhas; track j) {
            <rect [attr.x]="8 + j * larg + 1" y="166" [attr.width]="larg - 2" height="34" rx="2.5" [class]="'vzi-folha ' + estadoFolha(j)" />
          }
          @for (j of achadas(); track j) {
            <circle [attr.cx]="8 + j * larg + larg / 2" cy="210" r="3.2" class="vzi-acha" />
          }
          @if (passo().folha) {
            <g class="vzi-badge"><circle [attr.cx]="8 + folhaAlvo() * larg + larg / 2" cy="166" r="10" /><text [attr.x]="8 + folhaAlvo() * larg + larg / 2" y="170" text-anchor="middle">3</text></g>
          }
          @if (cabeca() !== null) {
            <path [attr.d]="'M' + (8 + cabeca()! * larg + larg / 2 - 7) + ' 150 l7 10 l7 -10 z'" class="vzi-cabeca" />
          }
          <text x="8" y="230" class="vzi-leg">folhas: {{ legendaFolhas() }}</text>
          <text x="712" y="230" text-anchor="end" class="vzi-leg">● linhas que o filtro procura</text>
        </svg>

        <div class="vzi-comparar" aria-label="Páginas lidas por filtro">
          @for (f of filtros(); track $index) {
            <button type="button" class="vzi-barra" [class.on]="atual() === $index" (click)="trocar($index)">
              <span class="vzi-barra-r">{{ f.rotulo }} <em>{{ f.analise.operador }}</em></span>
              <span class="vzi-barra-t"><i [class.ok]="f.analise.seek" [style.width.%]="largura(f.paginas)"></i></span>
              <span class="vzi-barra-n tnum">{{ milhar(f.paginas) }}</span>
            </button>
          }
          @if (vezes(); as v) {
            <p class="vzi-vezes">{{ v }}</p>
          }
        </div>
        @if (resultado(); as r) {
          <p class="vzi-resultado"><td-icone nome="check-circle" [tamanho]="14" /> {{ r }}</p>
        }
      </div>

      <td-vz-passos [total]="passosLista().length" [(atual)]="indicePasso" [legenda]="passo().narracao" [intervalo]="3000" />
    </div>
  `,
  styles: `
    .vzi-esp { flex: 1; }
    .vzi-palco { display: grid; gap: 12px; }
    .vzi-placar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
    .vzi-indice { font-size: var(--t-12); color: var(--ink-3); font-family: var(--f-mono); flex: 1 1 180px; }
    .vzi-contador { display: flex; align-items: center; gap: 8px; margin-left: auto; padding: 6px 12px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .vzi-contador strong { font-size: var(--t-28); line-height: 1; color: var(--ink); min-width: 4ch; text-align: right; font-variant-numeric: tabular-nums; }
    .vzi-contador span { font-size: var(--t-12); color: var(--ink-3); line-height: 1.2; }
    .vzi-contador em { font-style: normal; color: var(--ink-2); font-weight: 600; }
    .vzi-arvore { width: 100%; height: auto; display: block; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; }
    .vzi-galho { stroke: var(--line-strong); stroke-width: 1.4; fill: none; transition: stroke var(--dur), stroke-width var(--dur); }
    .vzi-galho.on { stroke: var(--accent); stroke-width: 3.2; }
    .vzi-chave { stroke: var(--line-strong); stroke-width: 1.4; fill: none; }
    .vzi-chave.on { stroke: var(--accent); stroke-width: 3; }
    .vzi-no rect { fill: var(--surface-2); stroke: var(--line-strong); stroke-width: 1.4; transition: fill var(--dur), stroke var(--dur); }
    .vzi-no text { font-size: 12px; font-weight: 700; fill: var(--ink-2); }
    .vzi-no.on rect { fill: var(--accent); stroke: var(--accent-ink); }
    .vzi-no.on text { fill: var(--on-accent); }
    .vzi-no.apagado { opacity: .4; }
    .vzi-badge circle { fill: var(--accent-ink); stroke: var(--surface); stroke-width: 2; }
    .vzi-badge text { font-size: 11px; font-weight: 800; fill: #fff; }
    .vzi-folha { fill: var(--surface-3); stroke: var(--line-strong); stroke-width: .8; transition: fill 160ms, stroke 160ms; }
    .vzi-folha.lida { fill: rgba(239, 68, 68, .55); stroke: var(--risk-ink); }
    .vzi-folha.lida.tem { fill: var(--risk-ink); }
    .vzi-folha.alvo { fill: var(--accent); stroke: var(--accent-ink); }
    .vzi-folha.trecho { fill: var(--ok); stroke: var(--ok-ink); }
    .vzi-acha { fill: var(--ok); stroke: var(--surface); stroke-width: 1; }
    .vzi-cabeca { fill: var(--risk-ink); }
    .vzi-leg { font-size: 11px; fill: var(--ink-3); }
    .vzi-comparar { display: grid; gap: 6px; }
    .vzi-barra {
      display: grid; grid-template-columns: minmax(120px, 210px) 1fr auto; align-items: center; gap: 10px; padding: 6px 8px; border-radius: 10px;
      border: 1px solid transparent; background: transparent; font: inherit; color: var(--ink); text-align: left; cursor: pointer;
    }
    .vzi-barra.on { border-color: var(--line); background: var(--surface); }
    .vzi-barra:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    .vzi-barra-r { font-size: var(--t-13); font-weight: 700; display: grid; }
    .vzi-barra-r em { font-style: normal; font-weight: 500; font-size: var(--t-12); color: var(--ink-3); }
    .vzi-barra-t { height: 14px; border-radius: 7px; background: var(--surface-3); overflow: hidden; }
    .vzi-barra-t i { display: block; height: 100%; min-width: 3px; border-radius: 7px; background: var(--risk-ink); transition: width 600ms var(--ease); }
    .vzi-barra-t i.ok { background: var(--ok); }
    .vzi-barra-n { font-weight: 700; font-size: var(--t-14); min-width: 6ch; text-align: right; }
    .vzi-vezes { margin: 2px 8px 0; font-size: var(--t-13); color: var(--ink-2); font-weight: 600; }
    .vzi-resultado { margin: 0; display: flex; gap: 8px; align-items: flex-start; font-size: var(--t-13); color: var(--ok-ink); background: var(--ok-soft); padding: 8px 12px; border-radius: 10px; }
    @media (max-width: 640px) {
      .vzi-barra { grid-template-columns: 1fr auto; }
      .vzi-barra-t { grid-column: 1 / -1; grid-row: 2; }
      .vzi-contador { margin-left: 0; }
    }
  `,
})
export default class SqlIndice {
  readonly dados = input.required<Record<string, unknown>>();

  protected readonly meios = Array.from({ length: MEIOS }, (_, i) => i);
  protected readonly folhas = Array.from({ length: FOLHAS }, (_, i) => i);
  protected readonly larg = LARG;
  protected readonly milhar = milhar;

  private readonly cena = computed(() => motorDosDados(this.dados()));
  private readonly tabela = computed((): Tabela => {
    const nome = texto(this.dados()['tabela'], 'Pedidos');
    const { motor } = this.cena();
    return motor.tabela(nome) ?? motor.tabela('Pedidos')!;
  });
  private readonly pk = computed(() => this.tabela().pk ?? 'Id');
  private readonly linhasProd = computed(() => numero(this.dados()['linhas'], 4_200_000, 1000));
  private readonly colunasSelect = computed(() => texto(this.dados()['colunas'], 'Id, ValorTotal'));

  protected readonly filtros = computed((): Filtro[] => {
    const d = this.dados();
    const indiceGeral = this.nomeIndice(d['indice'], 'DataPedido');
    const fs = lista(d['filtros']).map(objeto).filter((f) => texto(f['where']));
    const base: Record<string, unknown>[] = fs.length ? fs : PADRAO.map((x) => ({ ...x }));
    return base.map((f, i) => {
      const indice = 'indice' in f ? this.nomeIndice(f['indice'], indiceGeral) : indiceGeral;
      const where = texto(f['where']);
      let analise = analisar(where, this.tabela().nome, this.pk(), indice);
      const op = texto(f['operador']);
      if (op === 'Clustered Index Scan' || op === 'Index Scan') analise = { ...analise, operador: op, seek: false };
      return { rotulo: texto(f['rotulo'], `Filtro ${i + 1}`), where, indice, analise, paginas: numero(f['paginas'], paginasPadrao(analise), 1) };
    });
  });
  protected readonly atual = linkedSignal({ source: this.filtros, computation: () => 0 });
  protected readonly filtro = computed(() => this.filtros()[this.atual()] ?? this.filtros()[0]);
  protected readonly sql = computed(() => `SELECT ${this.colunasSelect()}\nFROM ${this.tabela().nome}\nWHERE ${this.filtro().where.replace(/\s+AND\s+/i, '\n  AND ')};`);

  /** Linhas que a consulta devolve no banco de exemplo (roda de verdade no motor). */
  private readonly execucao = computed(() => {
    const t = this.tabela();
    const a = this.filtro().analise;
    const chave = a.coluna;
    const ex = this.cena().motor.executar(`SELECT ${this.pk()}, ${chave} FROM ${t.nome} WHERE ${this.filtro().where}`);
    const r = ex.resultados.find((x) => x.k === 'consulta');
    return { linhas: r && r.k === 'consulta' ? r.linhas : [], erro: ex.erro };
  });
  protected readonly resultado = computed(() => {
    const { linhas, erro } = this.execucao();
    if (erro) return `A consulta não roda no banco de exemplo: ${erro}`;
    const t = this.tabela();
    if (!linhas.length) return `No banco de exemplo, nenhuma linha de ${t.nome} passa no filtro.`;
    const ids = linhas.map((l) => formatar(l[0]));
    const nomes = ids.length > 1 ? `${ids.slice(0, -1).join(', ')} e ${ids[ids.length - 1]}` : ids[0];
    const iguais = this.filtros().length > 1 ? ' O mesmo resultado em todos os filtros: o índice muda o caminho, não a resposta.' : '';
    const s = singular(t.nome);
    const quem = s === 'linha' ? '' : ids.length === 1 ? `${s} ` : `${s.endsWith('m') ? s.slice(0, -1) + 'ns' : s === 'OS' ? s : s + 's'} `;
    return `No banco de exemplo, a consulta devolve ${ids.length} ${ids.length === 1 ? 'linha' : 'linhas'}: ${quem}${nomes}.${this.mesmoResultado() ? iguais : ''}`;
  });
  private readonly mesmoResultado = computed(() => {
    const fs = this.filtros();
    if (fs.length < 2) return false;
    const { motor } = this.cena();
    const chaves = fs.map((f) => {
      const ex = motor.executar(`SELECT ${this.pk()} FROM ${this.tabela().nome} WHERE ${f.where}`);
      const r = ex.resultados.find((x) => x.k === 'consulta');
      return r && r.k === 'consulta' ? r.linhas.map((l) => String(l[0])).sort().join(',') : '?';
    });
    return chaves.every((c) => c === chaves[0]);
  });

  // ---- A árvore do índice percorrido ------------------------------------------------------------------------------

  private readonly tipoChave = computed((): 'data' | 'int' | 'texto' => {
    const c = this.tabela().colunas.find((x) => x.nome.toLowerCase() === this.filtro().analise.coluna.toLowerCase());
    return c?.tipo === 'data' || c?.tipo === 'datahora' ? 'data' : c?.tipo === 'texto' ? 'texto' : 'int';
  });
  private readonly maximo = computed(() => (this.filtro().analise.coluna === this.pk() ? this.linhasProd() : Math.max(1000, Math.round(this.linhasProd() / 90))));
  protected readonly ramos = computed(() => rotulosRamos(this.filtro().analise.coluna, this.tipoChave(), this.maximo()));
  protected readonly folhaAlvo = computed(() => folhaDo(this.filtro().analise.valor, this.tipoChave(), this.maximo()));
  protected readonly meioAlvo = computed(() => Math.floor(this.folhaAlvo() / (FOLHAS / MEIOS)));
  /** Folhas do trecho lido no seek (cada folha desenhada vale várias páginas). */
  private readonly trecho = computed(() => Math.max(1, Math.round((this.filtro().paginas / this.paginasFolha()) * FOLHAS)));
  private readonly paginasFolha = computed(() => {
    const a = this.filtro().analise;
    return a.coluna === this.pk() ? 21540 : 10870;
  });

  /** Folhas com linhas que o filtro procura: pela ordem da chave, ou espalhadas (filtro em outra coluna). */
  protected readonly achadas = computed((): number[] => {
    const a = this.filtro().analise;
    if (a.seek) return Array.from({ length: this.trecho() }, (_, i) => Math.min(FOLHAS - 1, this.folhaAlvo() + i));
    const { linhas } = this.execucao();
    if (!linhas.length) return [];
    const filtraAChave = this.filtro().where.toLowerCase().includes(a.coluna.toLowerCase());
    if (filtraAChave) return [...new Set(linhas.map((l) => folhaDo(l[1], this.tipoChave(), this.maximo())))];
    // Filtro em coluna fora da chave: as linhas ficam espalhadas pela tabela (ordem de Id), como em produção.
    return [...new Set(linhas.flatMap((l, i) => [espalhar(l[0], i), espalhar(l[0], i + 7)]))].sort((x, y) => x - y);
  });

  protected readonly legendaArvore = computed(() => {
    const a = this.filtro().analise;
    return a.indice.startsWith('PK_') ? `${a.indice}: a própria tabela, em ordem de ${a.coluna}` : `${a.indice}: ${a.coluna} em ordem, apontando para a linha`;
  });
  protected readonly legendaFolhas = computed(() => {
    const total = this.paginasFolha();
    return `${milhar(total)} páginas de 8 KB em ordem de ${this.filtro().analise.coluna}; cada quadrinho ≈ ${milhar(total / FOLHAS)}`;
  });
  protected readonly descricaoArvore = computed(
    () => `Árvore do índice ${this.filtro().analise.indice}: uma raiz, ${MEIOS} ramos e as folhas em ordem de ${this.filtro().analise.coluna}. ${this.passo().narracao}`,
  );

  // ---- Passos e contador ------------------------------------------------------------------------------------------

  protected readonly passosLista = computed(() => passos(this.filtro().analise, this.filtro().paginas, this.resultado() ?? ''));
  protected readonly indicePasso = linkedSignal({ source: this.passosLista, computation: () => 0 });
  protected readonly passo = computed(() => this.passosLista()[Math.min(this.indicePasso(), this.passosLista().length - 1)]);
  /** Progresso da varredura (0 a 1) e o número mostrado no contador, animados. */
  private readonly progresso = signal(0);
  private readonly contador = signal(0);
  protected readonly exibidas = computed(() => milhar(this.contador()));
  protected readonly megas = computed(() => {
    const mb = (this.contador() * 8) / 1024;
    return mb < 1 ? `${milhar(this.contador() * 8)} KB` : `≈ ${mb.toLocaleString('pt-BR', { maximumFractionDigits: mb < 10 ? 1 : 0 })} MB`;
  });
  protected readonly cabeca = computed(() => {
    const v = this.passo().varre;
    if (!v || v === 'fim') return null;
    return v === 'inicio' ? 0 : Math.min(FOLHAS - 1, Math.floor(this.progresso() * FOLHAS));
  });

  protected readonly vezes = computed(() => {
    const ps = this.filtros().map((f) => f.paginas);
    if (ps.length < 2) return '';
    const max = Math.max(...ps);
    const min = Math.min(...ps);
    const r = max / min;
    return r >= 2 ? `Mesma pergunta, ${milhar(r)} vezes menos leitura no caminho mais curto.` : '';
  });

  constructor() {
    effect((onCleanup) => {
      const p = this.passo();
      const de = untracked(this.contador);
      const andando = p.varre === 'andando';
      const reduzido = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduzido || typeof requestAnimationFrame !== 'function') {
        this.contador.set(p.lidas);
        this.progresso.set(p.varre === 'inicio' ? 0 : 1);
        return;
      }
      const dur = andando ? 2600 : 520;
      const t0 = performance.now();
      if (andando) this.progresso.set(0);
      let id = 0;
      const quadro = (t: number) => {
        const x = Math.min(1, (t - t0) / dur);
        const e = andando ? x : 1 - Math.pow(1 - x, 3);
        this.contador.set(Math.round(de + (p.lidas - de) * e));
        this.progresso.set(andando ? x : p.varre === 'inicio' ? 0 : 1);
        if (x < 1) id = requestAnimationFrame(quadro);
      };
      id = requestAnimationFrame(quadro);
      // Aba em segundo plano não desenha quadros: garante o estado final do passo mesmo assim.
      const fim = setTimeout(() => {
        this.contador.set(p.lidas);
        this.progresso.set(p.varre === 'inicio' ? 0 : 1);
      }, dur + 200);
      onCleanup(() => {
        cancelAnimationFrame(id);
        clearTimeout(fim);
      });
    });
  }

  protected trocar(i: number): void {
    this.atual.set(i);
    this.contador.set(0);
  }

  protected meioX(m: number): number {
    return 8 + m * 120;
  }

  protected grupoIni(m: number): number {
    return 8 + m * (FOLHAS / MEIOS) * LARG + 2;
  }

  protected grupoFim(m: number): number {
    return 8 + (m + 1) * (FOLHAS / MEIOS) * LARG - 2;
  }

  protected grupoCentro(m: number): number {
    return (this.grupoIni(m) + this.grupoFim(m)) / 2;
  }

  protected estadoFolha(j: number): string {
    const p = this.passo();
    const tem = this.achadas().includes(j);
    if (p.varre) {
      const lidas = p.varre === 'fim' ? FOLHAS : p.varre === 'inicio' ? 1 : Math.floor(this.progresso() * FOLHAS) + 1;
      return j < lidas ? `lida${tem ? ' tem' : ''}` : '';
    }
    if (p.trecho && j >= this.folhaAlvo() && j < this.folhaAlvo() + this.trecho()) return 'trecho';
    if (p.folha && j === this.folhaAlvo()) return 'alvo';
    return '';
  }

  protected largura(paginas: number): number {
    const max = Math.max(...this.filtros().map((f) => f.paginas));
    return Math.max(0.6, (paginas / max) * 100);
  }

  private nomeIndice(v: unknown, padrao: string | null): string | null {
    if (v === null || v === false) return null;
    const s = texto(v);
    if (!s) return padrao;
    if (/^(nenhum|sem|não|nao)$/i.test(s)) return null;
    const c = this.tabela().colunas.find((x) => x.nome.toLowerCase() === s.replace(/^IX_\w+?_/i, '').toLowerCase());
    return c?.nome ?? null;
  }
}

/** Posição "espalhada" e estável de uma linha na tabela de produção (filtro fora da chave). */
function espalhar(v: Valor, sal: number): number {
  const s = String(v) + ':' + sal;
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % FOLHAS;
}
