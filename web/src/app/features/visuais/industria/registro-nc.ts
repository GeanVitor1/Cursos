import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, signal } from '@angular/core';
import { booleano, lista, objeto, texto, umDe } from './comum';

/**
 * Cena "registro-nc": o registro de não conformidade e a rastreabilidade por lote, como interface simulada.
 * - ficha: o registro preenchido; tocar num campo mostra quem usa aquela informação e para quê;
 * - lote: as unidades inspecionadas na semana. A pessoa agrupa por lote do componente e filtra as reprovadas, e o
 *   padrão aparece (todas as reprovações vêm do mesmo lote) — ou não aparece, se o campo "lote" não existisse.
 *
 * Formato de `visual:` (YAML da tela):
 *
 * ```yaml
 * visual:
 *   componente: registro-nc
 *   modo: ficha                       # ficha | lote (padrão: ficha)
 *   titulo: "Registro de não conformidade · unidade 0418"   # opcional
 *   campos:                           # ficha (padrão: o registro da unidade 0418)
 *     - { campo: "Lote do painel", valor: "P-7731", quem: "Qualidade", uso: "Achar outras unidades da mesma origem." }
 *   unidades:                         # lote (padrão: as unidades 0412 a 0419 da cabine 2)
 *     - { id: "0414", lote: "P-7731", achado: "vazamento de luz acima do nível 2", decisao: retrabalho }
 *                                     # decisao: aceitavel | retrabalho | sucata
 *   loteRotulo: "Lote do painel"      # lote: nome da coluna do lote
 *   semLote: false                    # lote: true começa com a coluna do lote escondida ("sem o campo lote")
 * ```
 */
export interface DadosRegistroNc {
  readonly modo?: 'ficha' | 'lote';
  readonly titulo?: string;
  readonly campos?: readonly { campo: string; valor: string; quem?: string; uso?: string }[];
  readonly unidades?: readonly { id: string; lote: string; achado: string; decisao: 'aceitavel' | 'retrabalho' | 'sucata' }[];
  readonly loteRotulo?: string;
  readonly semLote?: boolean;
}

interface Campo { readonly campo: string; readonly valor: string; readonly quem: string; readonly uso: string }
interface Unidade { readonly id: string; readonly lote: string; readonly achado: string; readonly decisao: 'aceitavel' | 'retrabalho' | 'sucata' }

const CAMPOS_0418: readonly Campo[] = [
  { campo: 'Unidade e modelo', valor: '0418 · monitor 27"', quem: 'Todos', uso: 'Qual peça. Liga o registro ao número de série no sistema da linha.' },
  { campo: 'Lote do painel', valor: 'P-7731', quem: 'Engenharia de qualidade', uso: 'Achar outras unidades com a mesma origem e tratar com o fornecedor.' },
  { campo: 'Inspetora, data, cabine', valor: 'Joana Matos · 03/12/2026 · cabine 2', quem: 'Engenharia de qualidade', uso: 'Saber a quem perguntar e em que condição o defeito foi visto.' },
  { campo: 'Defeito 1', valor: 'pixel preso verde · região superior direita · padrão preto', quem: 'Reinspeção', uso: 'Local e padrão deixam reproduzir o achado: quem reinspeciona vai direto ao preto.' },
  { campo: 'Defeito 2', valor: 'vazamento de luz · canto inferior esquerdo · padrão preto', quem: 'Reinspeção', uso: 'Mesmo padrão, outro local: o registro diz onde olhar.' },
  { campo: 'Defeito 3', valor: 'mura · centro-direita · padrão cinza 50%', quem: 'Reinspeção', uso: 'Mura só aparece no cinza: sem o padrão anotado, a reinspeção pode não achar.' },
  { campo: 'Defeito 4', valor: 'banding · faixa vertical · padrão gradiente', quem: 'Reinspeção', uso: 'Banding só aparece no gradiente.' },
  { campo: 'Observação', valor: '1 pixel morto · terço superior esquerdo · padrão branco (dentro do limite)', quem: 'Reinspeção', uso: 'O que foi visto e está dentro do critério também é anotado: evita que vire dúvida depois.' },
  { campo: 'Decisão', valor: 'retrabalho: substituir o painel e reinspecionar', quem: 'Retrabalho', uso: 'Diz ao técnico o que fazer com a peça.' },
];

const UNIDADES_CABINE2: readonly Unidade[] = [
  { id: '0412', lote: 'P-7730', achado: 'nenhum', decisao: 'aceitavel' },
  { id: '0413', lote: 'P-7730', achado: 'nenhum', decisao: 'aceitavel' },
  { id: '0414', lote: 'P-7731', achado: 'vazamento de luz acima do nível 2', decisao: 'retrabalho' },
  { id: '0415', lote: 'P-7730', achado: '1 pixel morto perto da borda', decisao: 'aceitavel' },
  { id: '0416', lote: 'P-7731', achado: 'pixel preso verde', decisao: 'retrabalho' },
  { id: '0417', lote: 'P-7731', achado: 'pixel morto na zona central', decisao: 'retrabalho' },
  { id: '0418', lote: 'P-7731', achado: 'preso, vazamento, mura e banding', decisao: 'retrabalho' },
  { id: '0419', lote: 'P-7731', achado: '2 pixels mortos', decisao: 'retrabalho' },
];

const DECISAO: Record<Unidade['decisao'], string> = { aceitavel: 'Aceitável', retrabalho: 'Retrabalho', sucata: 'Sucata' };

@Component({
  selector: 'td-vz-registro-nc',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz rn">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        @if (modo() === 'lote') {
          <span class="rn-ctl">
            <button type="button" class="btn btn-sm" [attr.aria-pressed]="mostraLote()" (click)="mostraLote.set(!mostraLote())">
              {{ mostraLote() ? 'Esconder o campo lote' : 'Mostrar o campo lote' }}
            </button>
            <button type="button" class="btn btn-sm" [attr.aria-pressed]="agrupar()" [disabled]="!mostraLote()" (click)="agrupar.set(!agrupar())">
              {{ agrupar() ? 'Desfazer agrupamento' : 'Agrupar por lote' }}
            </button>
            <button type="button" class="btn btn-sm" [attr.aria-pressed]="soReprovadas()" (click)="soReprovadas.set(!soReprovadas())">
              {{ soReprovadas() ? 'Todas as unidades' : 'Só reprovadas' }}
            </button>
          </span>
        }
      </div>

      <div class="vz-palco rn-palco">
        @if (modo() === 'ficha') {
          <div class="rn-folha" role="group" aria-label="Campos do registro">
            <div class="rn-topo"><span class="rn-selo">NC</span><span>Registro de não conformidade</span></div>
            @for (c of campos(); track $index; let i = $index) {
              <button type="button" class="rn-campo" [class.on]="sel() === i" [attr.aria-pressed]="sel() === i" (click)="sel.set(i)">
                <span class="rn-k">{{ c.campo }}</span>
                <span class="rn-v">{{ c.valor }}</span>
              </button>
            }
          </div>
        } @else {
          <div class="rn-tabela" role="table" aria-label="Unidades inspecionadas">
            <div class="rn-linha rn-cabecalho" role="row" [class.sem-lote]="!mostraLote()">
              <span role="columnheader">Unidade</span>
              @if (mostraLote()) { <span role="columnheader">{{ loteRotulo() }}</span> }
              <span role="columnheader">Achado</span><span role="columnheader">Decisão</span>
            </div>
            @for (g of grupos(); track g.chave) {
              @if (g.chave && agrupar() && mostraLote()) {
                <div class="rn-grupo" role="row" [class.ruim]="g.reprovadas > 0">
                  <span role="cell">{{ loteRotulo() }} {{ g.chave }} · {{ g.itens.length }} {{ g.itens.length === 1 ? 'unidade' : 'unidades' }} · {{ g.reprovadas }} {{ g.reprovadas === 1 ? 'reprovada' : 'reprovadas' }}</span>
                </div>
              }
              @for (u of g.itens; track u.id) {
                <div class="rn-linha" role="row" [class.sem-lote]="!mostraLote()" [class.reprovada]="u.decisao !== 'aceitavel'">
                  <span role="cell" class="tnum">{{ u.id }}</span>
                  @if (mostraLote()) { <span role="cell" class="tnum rn-lote">{{ u.lote }}</span> }
                  <span role="cell">{{ u.achado }}</span>
                  <span role="cell"><span class="vz-chip" [class.ok]="u.decisao === 'aceitavel'" [class.risco]="u.decisao !== 'aceitavel'">{{ decisao(u.decisao) }}</span></span>
                </div>
              }
            }
          </div>
        }
      </div>

      <p class="vz-explica" [class.aviso]="tom() === 'aviso'" aria-live="polite">
        @if (forte()) { <strong>{{ forte() }}</strong> }
        {{ explicacao() }}
      </p>
    </figure>
  `,
  styles: `
    :host { display: block; }
    .rn-ctl { display: inline-flex; flex-wrap: wrap; gap: 6px; margin-left: auto; }
    .rn-ctl .btn[aria-pressed="true"] { border-color: var(--accent); color: var(--accent-ink); }
    .rn-folha { max-width: 640px; margin: 0 auto; background: var(--surface); border: 1px solid var(--line-strong); border-radius: 10px; box-shadow: var(--shadow-2); overflow: hidden; }
    .rn-topo { display: flex; align-items: center; gap: 10px; padding: 10px 14px; font: 700 var(--t-13) var(--f-ui); border-bottom: 2px solid var(--line-strong); letter-spacing: .02em; }
    .rn-selo { background: #c0392b; color: #fff; font: 700 11px var(--f-mono); padding: 3px 7px; border-radius: 4px; }
    .rn-campo { display: grid; grid-template-columns: minmax(120px, 34%) 1fr; gap: 12px; width: 100%; text-align: left; border: 0; border-bottom: 1px solid var(--line);
      background: transparent; color: var(--ink); font: inherit; padding: 9px 14px; cursor: pointer; transition: background var(--dur-fast); }
    .rn-campo:last-child { border-bottom: 0; }
    .rn-campo:hover { background: var(--surface-2); }
    .rn-campo.on { background: var(--accent-soft); box-shadow: inset 3px 0 0 var(--accent); }
    .rn-campo:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
    .rn-k { font-size: var(--t-12); color: var(--ink-3); font-weight: 600; }
    .rn-v { font: 500 var(--t-13) var(--f-mono); }
    .rn-tabela { background: var(--surface); border: 1px solid var(--line); border-radius: 10px; overflow: hidden; font-size: var(--t-13); }
    .rn-linha { display: grid; grid-template-columns: 64px 84px 1fr 112px; gap: 10px; align-items: center; padding: 8px 12px; border-bottom: 1px solid var(--line); transition: background var(--dur-slow); }
    .rn-linha.sem-lote { grid-template-columns: 64px 1fr 112px; }
    .rn-cabecalho { font-weight: 700; color: var(--ink-2); background: var(--surface-2); font-size: var(--t-12); }
    .rn-linha.reprovada { background: var(--risk-soft); }
    .rn-lote { font-weight: 700; }
    .rn-grupo { padding: 8px 12px; font: 700 var(--t-12) var(--f-mono); background: var(--ok-soft); color: var(--ok-ink); border-bottom: 1px solid var(--line); animation: vz-surge var(--dur-slow) var(--ease); }
    .rn-grupo.ruim { background: var(--warn-soft); color: var(--warn-ink); }
    @media (max-width: 640px) {
      .rn-campo { grid-template-columns: 1fr; gap: 2px; }
      .rn-linha { grid-template-columns: 48px 66px 1fr; font-size: var(--t-12); }
      .rn-linha.sem-lote { grid-template-columns: 48px 1fr; }
      .rn-linha > span:last-child { grid-column: 1 / -1; }
      .rn-cabecalho > span:last-child { display: none; }
    }
  `,
})
export default class RegistroNc {
  readonly dados = input.required<DadosRegistroNc>();

  protected readonly modo = computed(() => umDe(this.dados().modo, ['ficha', 'lote'] as const, 'ficha'));
  protected readonly titulo = computed(() =>
    texto(this.dados().titulo, this.modo() === 'ficha' ? 'Registro de não conformidade · unidade 0418' : 'Cabine 2 · unidades da semana'));
  protected readonly loteRotulo = computed(() => texto(this.dados().loteRotulo, 'Lote do painel'));

  protected readonly campos = computed<Campo[]>(() => {
    const c = lista(this.dados().campos).map(objeto).filter((o) => texto(o['campo']))
      .map((o) => ({ campo: texto(o['campo']), valor: texto(o['valor'], '—'), quem: texto(o['quem']), uso: texto(o['uso']) }));
    return c.length ? c : [...CAMPOS_0418];
  });

  protected readonly unidades = computed<Unidade[]>(() => {
    const u = lista(this.dados().unidades).map(objeto).filter((o) => texto(o['id']))
      .map((o) => ({ id: texto(o['id']), lote: texto(o['lote'], '—'), achado: texto(o['achado'], '—'), decisao: umDe(o['decisao'], ['aceitavel', 'retrabalho', 'sucata'] as const, 'aceitavel') }));
    return u.length ? u : [...UNIDADES_CABINE2];
  });

  protected readonly sel = signal(-1);
  protected readonly mostraLote = linkedSignal(() => !booleano(this.dados().semLote, false));
  protected readonly agrupar = signal(false);
  protected readonly soReprovadas = signal(false);

  protected readonly grupos = computed(() => {
    const us = this.unidades().filter((u) => !this.soReprovadas() || u.decisao !== 'aceitavel');
    if (!this.agrupar() || !this.mostraLote()) return [{ chave: '', itens: us, reprovadas: 0 }];
    const mapa = new Map<string, Unidade[]>();
    for (const u of us) mapa.set(u.lote, [...(mapa.get(u.lote) ?? []), u]);
    return [...mapa.entries()].map(([chave, itens]) => ({ chave, itens, reprovadas: itens.filter((u) => u.decisao !== 'aceitavel').length }));
  });

  /** O lote que concentra as reprovações, se houver um só. */
  protected readonly loteSuspeito = computed(() => {
    const rep = this.unidades().filter((u) => u.decisao !== 'aceitavel');
    const lotes = new Set(rep.map((u) => u.lote));
    return rep.length > 1 && lotes.size === 1 ? { lote: [...lotes][0], n: rep.length } : null;
  });

  protected decisao(d: Unidade['decisao']): string {
    return DECISAO[d];
  }

  protected readonly forte = computed(() => {
    if (this.modo() === 'ficha') {
      const c = this.campos()[this.sel()];
      return c ? `${c.campo}${c.quem ? ' · quem usa: ' + c.quem : ''}.` : '';
    }
    if (!this.mostraLote()) return 'Sem o campo lote:';
    const s = this.loteSuspeito();
    return this.agrupar() && s ? `${s.n} de ${s.n} reprovações no ${s.lote}.` : '';
  });

  protected readonly tom = computed(() => (this.modo() === 'lote' && this.agrupar() && this.mostraLote() && this.loteSuspeito() ? 'aviso' : ''));

  protected readonly explicacao = computed(() => {
    if (this.modo() === 'ficha') {
      const c = this.campos()[this.sel()];
      return c ? c.uso : 'Um bom registro responde: qual peça, o que tem, onde está e o que fazer. Toque em cada campo para ver quem usa aquela informação.';
    }
    if (!this.mostraLote()) return 'cada reprovação parece azar, um defeito diferente do outro. Mostre o campo lote e agrupe.';
    const s = this.loteSuspeito();
    if (this.agrupar() && s) return `Os outros lotes passaram inteiros. Defeitos diferentes com a mesma origem apontam para o lote: segregar as unidades e os painéis do ${s.lote} e avisar a qualidade.`;
    return 'Agrupe as unidades pelo lote e compare onde estão as reprovações.';
  });
}
