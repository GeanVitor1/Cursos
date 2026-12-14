import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { Passos } from '../comum/passos';
import { lista, objeto, texto, umDe } from './comum';

/**
 * Cena "caminho-peca": o percurso de uma peça pelos postos da fábrica, em passos. A peça (placa ou monitor) anda de
 * posto em posto; cada passo diz o que acontece ali, o estado da peça (ok, não conforme, em risco) e, se quiser, o
 * custo de achar o defeito naquele ponto. Serve para: quanto mais tarde o defeito aparece, mais caro; o caminho da
 * placa reprovada (segregar, registrar, retrabalhar, reinspecionar); e o atalho perigoso (deixar na ponta da
 * bancada).
 *
 * Formato de `visual:` (YAML da tela):
 *
 * ```yaml
 * visual:
 *   componente: caminho-peca
 *   peca: placa                      # placa | monitor (padrão: placa)
 *   etapas: [inspecao, segregacao, retrabalho, reinspecao, teste]   # opcional: postos e ordem na tela
 *                                    # (padrão: os postos dos passos, na ordem em que aparecem). Ids:
 *                                    # impressao, forno, inspecao, cabine, teste, cliente, segregacao, registro,
 *                                    # retrabalho, reinspecao, aprovadas, expedicao, sucata, ponta-bancada
 *                                    # Cada item pode ser { id, titulo } para trocar o nome do posto.
 *   passos:                          # obrigatório: a peça vai para o posto de cada passo
 *     - { etapa: inspecao, texto: "A Joana acha a ponte no J4.", estado: nc, custo: "2 min" }
 *     - { etapa: segregacao, texto: "...", estado: nc }
 *                                    # estado: ok | nc | risco (padrão: ok)
 * ```
 */
export interface DadosCaminhoPeca {
  readonly peca?: 'placa' | 'monitor';
  readonly etapas?: readonly (IdEtapa | { id: IdEtapa; titulo?: string })[];
  readonly passos: readonly { etapa: IdEtapa; texto: string; estado?: 'ok' | 'nc' | 'risco'; custo?: string }[];
}

export const IDS_ETAPA = [
  'impressao', 'forno', 'inspecao', 'cabine', 'teste', 'cliente', 'segregacao', 'registro', 'retrabalho', 'reinspecao', 'aprovadas', 'expedicao', 'sucata', 'ponta-bancada',
] as const;
export type IdEtapa = (typeof IDS_ETAPA)[number];

const TITULOS: Record<IdEtapa, string> = {
  impressao: 'Impressão de pasta', forno: 'Forno de refusão', inspecao: 'Inspeção visual', cabine: 'Cabine de inspeção', teste: 'Teste elétrico',
  cliente: 'Cliente', segregacao: 'Gaiola vermelha', registro: 'Registro', retrabalho: 'Retrabalho', reinspecao: 'Reinspeção', aprovadas: 'Aprovadas',
  expedicao: 'Expedição', sucata: 'Sucata', 'ponta-bancada': 'Ponta da bancada',
};

interface Etapa {
  readonly id: IdEtapa;
  readonly titulo: string;
}

interface Passo {
  readonly etapa: IdEtapa;
  readonly texto: string;
  readonly estado: 'ok' | 'nc' | 'risco';
  readonly custo: string;
}

@Component({
  selector: 'td-vz-caminho-peca',
  imports: [Passos],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz cp">
      <div class="vz-palco cp-palco" role="img" [attr.aria-label]="descricao()">
        <ol class="cp-trilha">
          @for (e of etapas(); track e.id; let i = $index) {
            <li class="cp-posto" [class.feito]="i !== posAtual() && visitados().has(e.id)" [class.pulado]="i < posAtual() && !visitados().has(e.id)" [class.atual]="i === posAtual()" [attr.data-estado]="i === posAtual() ? passoAtual().estado : null">
              @if (i > 0) { <span class="cp-liga" [class.on]="i <= posAtual()" aria-hidden="true"></span> }
              <span class="cp-icone" aria-hidden="true">
                <svg viewBox="0 0 64 48">
                  @switch (e.id) {
                    @case ('impressao') {
                      <rect x="6" y="30" width="52" height="8" rx="1" class="i-placa" />
                      <rect x="4" y="22" width="56" height="6" class="i-metal" />
                      <rect x="16" y="23" width="6" height="4" class="i-furo" /><rect x="40" y="23" width="6" height="4" class="i-furo" />
                      <path d="M30 8 L22 22 H30 Z" class="i-escuro" />
                    }
                    @case ('forno') {
                      <rect x="4" y="12" width="56" height="28" rx="3" class="i-escuro" />
                      <rect x="10" y="30" width="44" height="4" class="i-placa" />
                      <path d="M18 26 q3 -5 0 -10 M30 26 q3 -5 0 -10 M42 26 q3 -5 0 -10" class="i-calor" />
                    }
                    @case ('inspecao') {
                      <rect x="6" y="28" width="40" height="12" rx="2" class="i-placa" />
                      <circle cx="40" cy="18" r="11" class="i-lente" /><path d="M48 26 L58 36" class="i-cabo-g" />
                    }
                    @case ('cabine') {
                      <rect x="4" y="4" width="56" height="40" rx="3" class="i-escuro" />
                      <rect x="14" y="10" width="36" height="22" rx="1" fill="#fff" /><rect x="29" y="32" width="6" height="7" class="i-metal" />
                    }
                    @case ('teste') {
                      <rect x="6" y="30" width="52" height="8" rx="1" class="i-placa" />
                      <path d="M16 6 V28 M26 6 V28 M38 6 V28 M48 6 V28" class="i-cabo-g" />
                      <rect x="10" y="2" width="44" height="6" rx="1" class="i-metal" />
                    }
                    @case ('cliente') {
                      <path d="M10 10 H54 V34 H10 Z" class="i-escuro" /><rect x="14" y="13" width="36" height="18" fill="#9cc3ff" />
                      <path d="M4 36 H60 L56 42 H8 Z" class="i-metal" />
                    }
                    @case ('segregacao') {
                      <rect x="8" y="8" width="48" height="36" rx="2" class="i-gaiola" />
                      <path d="M20 8 V44 M32 8 V44 M44 8 V44 M8 20 H56 M8 32 H56" class="i-gaiola-l" />
                    }
                    @case ('registro') {
                      <rect x="14" y="4" width="36" height="42" rx="3" class="i-folha" /><rect x="24" y="2" width="16" height="6" rx="2" class="i-metal" />
                      <path d="M20 16 H44 M20 23 H40 M20 30 H44 M20 37 H34" class="i-linha" />
                    }
                    @case ('retrabalho') {
                      <rect x="6" y="34" width="52" height="8" rx="1" class="i-placa" />
                      <path d="M54 6 L30 30" class="i-ferro" /><path d="M30 30 L26 34" class="i-ponta" />
                      <path d="M24 26 q2 -4 0 -8" class="i-calor" />
                    }
                    @case ('reinspecao') {
                      <rect x="6" y="28" width="40" height="12" rx="2" class="i-placa" />
                      <circle cx="40" cy="18" r="11" class="i-lente" /><path d="M48 26 L58 36" class="i-cabo-g" />
                      <path d="M8 14 a10 10 0 0 1 16 -8 M24 6 l1 5 l-5 0" class="i-volta" />
                    }
                    @case ('aprovadas') {
                      <path d="M8 16 H56 L52 44 H12 Z" class="i-ok" /><path d="M22 28 l7 7 l13 -14" class="i-ok-l" />
                    }
                    @case ('expedicao') {
                      <rect x="10" y="14" width="44" height="30" rx="2" class="i-caixa" /><path d="M10 22 H54 M32 14 V44" class="i-linha" />
                    }
                    @case ('sucata') {
                      <path d="M14 12 H50 L46 44 H18 Z" class="i-escuro" /><path d="M24 22 L40 36 M40 22 L24 36" class="i-x" />
                    }
                    @case ('ponta-bancada') {
                      <rect x="2" y="30" width="60" height="6" class="i-metal" />
                      <rect x="30" y="18" width="18" height="12" rx="1" class="i-placa" /><rect x="8" y="22" width="14" height="8" rx="1" class="i-placa" />
                      <rect x="34" y="8" width="12" height="9" class="i-bilhete" transform="rotate(-8 40 12)" />
                    }
                  }
                </svg>
              </span>
              <span class="cp-nome">{{ e.titulo }}</span>
              @if (i < posAtual() && !visitados().has(e.id)) { <span class="cp-pulou">pulou</span> }
              @if (custoEm(i); as c) { <span class="cp-custo">{{ c }}</span> }
              @if (i === posAtual()) {
                <span class="cp-peca" [attr.data-estado]="passoAtual().estado" aria-hidden="true">
                  <svg viewBox="0 0 40 28">
                    @if (peca() === 'monitor') {
                      <rect x="4" y="2" width="32" height="20" rx="2" fill="#16181c" /><rect x="7" y="5" width="26" height="14" fill="#6f8cff" />
                      <rect x="17" y="22" width="6" height="4" fill="#4a5058" />
                    } @else {
                      <rect x="2" y="4" width="36" height="20" rx="2" fill="#1c5e36" stroke="#0d3a20" />
                      <rect x="14" y="9" width="10" height="10" fill="#15181c" /><rect x="28" y="7" width="6" height="3" fill="#c9a24a" />
                    }
                  </svg>
                  <span class="cp-selo">{{ passoAtual().estado === 'ok' ? '✓' : passoAtual().estado === 'nc' ? 'NC' : '!' }}</span>
                </span>
              }
            </li>
          }
        </ol>
      </div>
      <td-vz-passos [total]="passos().length" [atual]="passo()" (atualChange)="passo.set($event)" [legenda]="passoAtual().texto" />
    </figure>
  `,
  styles: `
    :host { display: block; }
    .cp-palco { padding: 20px 16px 16px; overflow-x: auto; }
    .cp-trilha { list-style: none; margin: 0; padding: 0; display: flex; gap: 0; align-items: flex-start; }
    .cp-posto { position: relative; flex: 1 1 0; min-width: 96px; display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; padding: 0 4px; }
    .cp-liga { position: absolute; top: 30px; right: calc(50% + 34px); width: calc(100% - 68px); height: 4px; border-radius: 2px; background: var(--surface-3); transition: background var(--dur-slow); }
    .cp-liga.on { background: var(--accent); }
    .cp-icone { width: 68px; height: 60px; display: grid; place-items: center; border-radius: 14px; background: var(--surface); border: 2px solid var(--line); transition: border-color var(--dur-slow), opacity var(--dur-slow); opacity: .55; }
    .cp-posto.feito .cp-icone { opacity: .9; }
    .cp-posto.pulado .cp-icone { opacity: .4; border-style: dashed; border-color: var(--warn); }
    .cp-posto.pulado .cp-nome { text-decoration: line-through; }
    .cp-pulou { font: 700 10px/1 var(--f-ui); text-transform: uppercase; letter-spacing: .06em; color: var(--warn-ink); background: var(--warn-soft); padding: 3px 6px; border-radius: 6px; }
    .cp-posto.atual .cp-icone { opacity: 1; border-color: var(--accent); box-shadow: 0 0 0 4px rgba(var(--accent-rgb), .15); }
    .cp-posto.atual[data-estado="nc"] .cp-icone { border-color: var(--risk); box-shadow: 0 0 0 4px var(--risk-soft); }
    .cp-posto.atual[data-estado="risco"] .cp-icone { border-color: var(--warn); box-shadow: 0 0 0 4px var(--warn-soft); }
    .cp-icone svg { width: 52px; height: 40px; }
    .cp-nome { font-size: var(--t-12); font-weight: 600; color: var(--ink-2); line-height: 1.25; }
    .cp-posto.atual .cp-nome { color: var(--ink); }
    .cp-custo { font: 600 11px var(--f-mono); padding: 2px 7px; border-radius: 999px; background: var(--warn-soft); color: var(--warn-ink); }
    .cp-peca { position: absolute; top: -14px; left: calc(50% + 14px); width: 40px; animation: cp-chega var(--dur-slow) var(--ease); }
    .cp-peca svg { width: 40px; height: 28px; display: block; filter: drop-shadow(0 2px 3px rgba(0,0,0,.35)); }
    .cp-selo { position: absolute; right: -8px; top: -6px; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 9px; font: 700 10px/18px var(--f-ui);
      background: var(--ok); color: #fff; }
    .cp-peca[data-estado="nc"] .cp-selo { background: var(--risk); }
    .cp-peca[data-estado="risco"] .cp-selo { background: var(--warn); }
    @keyframes cp-chega { from { transform: translateX(-46px); opacity: 0; } to { transform: none; opacity: 1; } }
    .i-placa { fill: #1c5e36; stroke: #0d3a20; }
    .i-metal { fill: #9aa3ad; }
    .i-furo { fill: var(--surface); }
    .i-escuro { fill: #2a2e34; }
    .i-calor { fill: none; stroke: #f2600c; stroke-width: 2; stroke-linecap: round; }
    .i-lente { fill: rgba(156, 195, 255, .35); stroke: var(--ink-2); stroke-width: 3; }
    .i-cabo-g { stroke: var(--ink-2); stroke-width: 3.5; stroke-linecap: round; fill: none; }
    .i-gaiola { fill: rgba(192, 57, 43, .12); stroke: #c0392b; stroke-width: 3; }
    .i-gaiola-l { stroke: #c0392b; stroke-width: 1.6; }
    .i-folha { fill: var(--surface); stroke: var(--ink-3); stroke-width: 2; }
    .i-linha { stroke: var(--ink-3); stroke-width: 2; stroke-linecap: round; fill: none; }
    .i-ferro { stroke: #4a5058; stroke-width: 6; stroke-linecap: round; }
    .i-ponta { stroke: #c4c8cc; stroke-width: 3; stroke-linecap: round; }
    .i-volta { fill: none; stroke: var(--accent); stroke-width: 2.4; stroke-linecap: round; }
    .i-ok { fill: rgba(47, 158, 68, .12); stroke: #2f9e44; stroke-width: 3; }
    .i-ok-l { fill: none; stroke: #2f9e44; stroke-width: 3.5; stroke-linecap: round; stroke-linejoin: round; }
    .i-caixa { fill: #c8a97e; stroke: #8a6f4a; stroke-width: 2; }
    .i-x { stroke: #c0392b; stroke-width: 4; stroke-linecap: round; }
    .i-bilhete { fill: #ffe66d; stroke: #b99b00; }
    @media (max-width: 640px) {
      .cp-trilha { flex-direction: column; align-items: stretch; gap: 10px; }
      .cp-posto { flex-direction: row; text-align: left; min-width: 0; gap: 12px; padding: 0; }
      .cp-liga { display: none; }
      .cp-icone { width: 56px; height: 48px; flex: none; }
      .cp-icone svg { width: 44px; height: 34px; }
      .cp-nome { flex: 1; font-size: var(--t-13); }
      .cp-peca { position: static; order: 3; }
    }
    @media (prefers-reduced-motion: reduce) { .cp-peca { animation: none; } }
  `,
})
export default class CaminhoPeca {
  readonly dados = input.required<DadosCaminhoPeca>();

  protected readonly peca = computed(() => umDe(this.dados().peca, ['placa', 'monitor'] as const, 'placa'));

  protected readonly passos = computed<Passo[]>(() => {
    const out: Passo[] = [];
    for (const item of lista(this.dados().passos)) {
      const o = objeto(item);
      if (typeof o['etapa'] !== 'string' || !(IDS_ETAPA as readonly string[]).includes(o['etapa'])) continue;
      out.push({
        etapa: o['etapa'] as IdEtapa,
        texto: texto(o['texto']),
        estado: umDe(o['estado'], ['ok', 'nc', 'risco'] as const, 'ok'),
        custo: texto(o['custo']),
      });
    }
    return out.length ? out : [{ etapa: 'inspecao', texto: 'Sem passos nos dados da cena.', estado: 'ok', custo: '' }];
  });

  protected readonly etapas = computed<Etapa[]>(() => {
    const out: Etapa[] = [];
    for (const item of lista(this.dados().etapas)) {
      const o = typeof item === 'string' ? { id: item } : objeto(item);
      if (typeof o['id'] !== 'string' || !(IDS_ETAPA as readonly string[]).includes(o['id'])) continue;
      const id = o['id'] as IdEtapa;
      if (!out.some((e) => e.id === id)) out.push({ id, titulo: texto(o['titulo'], TITULOS[id]) });
    }
    for (const p of this.passos()) if (!out.some((e) => e.id === p.etapa)) out.push({ id: p.etapa, titulo: TITULOS[p.etapa] });
    return out.slice(0, 8);
  });

  protected readonly passo = signal(0);
  protected readonly passoAtual = computed(() => this.passos()[Math.min(this.passo(), this.passos().length - 1)]);
  protected readonly posAtual = computed(() => this.etapas().findIndex((e) => e.id === this.passoAtual().etapa));

  /** Postos por onde a peça já passou (até o passo atual). */
  protected readonly visitados = computed(() => new Set(this.passos().slice(0, this.passo() + 1).map((p) => p.etapa)));

  /** Custo mostrado num posto: o do passo mais recente (até o atual) que passou por ele. */
  protected custoEm(i: number): string {
    const id = this.etapas()[i]?.id;
    let c = '';
    this.passos().slice(0, this.passo() + 1).forEach((p) => { if (p.etapa === id && p.custo) c = p.custo; });
    return c;
  }

  protected readonly descricao = computed(() => {
    const nomes = this.etapas().map((e) => e.titulo).join(', ');
    const atual = this.etapas()[this.posAtual()]?.titulo ?? '';
    const est = { ok: 'conforme', nc: 'não conforme', risco: 'em risco' }[this.passoAtual().estado];
    return `Caminho da ${this.peca()} pelos postos: ${nomes}. Agora no posto ${atual}, ${est}. ${this.passoAtual().texto}`;
  });
}
