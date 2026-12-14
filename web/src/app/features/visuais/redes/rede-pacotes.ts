import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Icone } from '../../../shared/icone';
import type { PassoGuia } from '../comum/guia';
import { Passos } from '../comum/passos';
import { Aparelho } from './aparelho';
import { type Lugar, roteiroPacotes } from './pacotes-logica';

/**
 * Cena "rede-pacotes": como os dados viajam pela rede.
 *
 * ```yaml
 * visual:
 *   componente: rede-pacotes
 *   modo: dividir         # dividir (padrão): o arquivo vira pacotes numerados, que pegam caminhos diferentes,
 *                         #   chegam fora de ordem e são remontados no destino
 *                         # envelope: o pacote viaja dentro de um quadro, trocado a cada trecho
 *   arquivo: proposta.pdf # dividir: nome do arquivo (opcional)
 *   pacotes: 6            # dividir: de 3 a 8 (padrão 6)
 *   perda: true           # dividir: um pacote é descartado no caminho congestionado e pedido de novo
 * ```
 *
 * Animação em passos (td-vz-passos). Sem exercício: a prática vem nas telas seguintes.
 */
export interface DadosRedePacotes {
  readonly componente?: string;
  readonly modo?: 'dividir' | 'envelope';
  readonly titulo?: string;
  readonly arquivo?: string;
  readonly pacotes?: number;
  readonly perda?: boolean;
}

const POS: Readonly<Record<Exclude<Lugar, 'perdido'>, { x: number; y: number }>> = {
  origem: { x: 6, y: 50 }, r1: { x: 29, y: 50 }, r2: { x: 52, y: 16 }, r3: { x: 52, y: 84 }, r4: { x: 75, y: 50 }, destino: { x: 94, y: 50 },
};
/** No celular, o caminho fica em pé: a Ana em cima, o servidor embaixo. */
const POS_CEL: Readonly<Record<Exclude<Lugar, 'perdido'>, { x: number; y: number }>> = {
  origem: { x: 50, y: 0 }, r1: { x: 50, y: 25 }, r2: { x: 14, y: 50 }, r3: { x: 86, y: 50 }, r4: { x: 50, y: 75 }, destino: { x: 50, y: 100 },
};
const LIGACOES: readonly [string, string][] = [['origem', 'r1'], ['r1', 'r2'], ['r1', 'r3'], ['r2', 'r4'], ['r3', 'r4'], ['r4', 'destino']];

interface Trecho { readonly de: string; readonly para: string; readonly quadro: string }
const TRECHOS: readonly Trecho[] = [
  { de: 'notebook', para: 'escritorio', quadro: 'do notebook para o roteador do escritório' },
  { de: 'escritorio', para: 'operadora', quadro: 'do roteador do escritório para o da operadora' },
  { de: 'operadora', para: 'datacenter', quadro: 'do roteador da operadora para o do data center' },
  { de: 'datacenter', para: 'servidor', quadro: 'do roteador do data center para o servidor' },
];
const NOS_ENVELOPE: readonly { id: string; tipo: string; rotulo: string; x: number }[] = [
  { id: 'notebook', tipo: 'notebook', rotulo: 'Notebook da Ana', x: 6 },
  { id: 'escritorio', tipo: 'roteador', rotulo: 'Roteador do escritório', x: 30 },
  { id: 'operadora', tipo: 'roteador', rotulo: 'Roteador da operadora', x: 53 },
  { id: 'datacenter', tipo: 'roteador', rotulo: 'Roteador do data center', x: 75 },
  { id: 'servidor', tipo: 'servidor', rotulo: 'Servidor do cliente', x: 96 },
];

interface PassoEnvelope { readonly texto: string; readonly onde: number; readonly viajando: boolean; readonly trecho: number | null; readonly abrindo: boolean; readonly entregue: boolean }

const ROTEIRO_ENVELOPE: readonly PassoEnvelope[] = [
  { texto: 'Um pacote leva dentro um pedaço do arquivo e, por fora, uma etiqueta com o destino final, o servidor do cliente. Essa etiqueta não muda do começo ao fim da viagem, porque é ela que diz aonde o pacote precisa chegar.', onde: 0, viajando: false, trecho: null, abrindo: false, entregue: false },
  { texto: 'Para atravessar só o primeiro trecho, o pacote vai dentro de outro envelope, chamado quadro, como uma carta dentro de um malote. O quadro diz apenas que vai do notebook até o roteador do escritório.', onde: 0, viajando: false, trecho: 0, abrindo: false, entregue: false },
  { texto: 'O quadro atravessa o primeiro trecho pelo Wi-Fi e chega ao roteador do escritório, levando o pacote dentro dele. Até aqui, ninguém precisou ler o destino final do pacote.', onde: 1, viajando: true, trecho: 0, abrindo: false, entregue: false },
  { texto: 'O roteador abre o quadro e joga fora, porque ele só servia para aquele trecho. Depois lê o destino final na etiqueta do pacote e coloca o pacote num quadro novo, só para o próximo trecho.', onde: 1, viajando: false, trecho: 1, abrindo: true, entregue: false },
  { texto: 'O quadro novo leva o pacote até o roteador da operadora, a empresa que fornece a internet. Lá acontece a mesma coisa: o malote velho vai fora, e um novo é feito para o trecho seguinte.', onde: 2, viajando: true, trecho: 1, abrindo: false, entregue: false },
  { texto: 'Mais um quadro novo leva o pacote até o data center, o prédio onde fica o servidor. Por dentro, o pacote continua exatamente igual, com a mesma etiqueta do começo.', onde: 3, viajando: true, trecho: 2, abrindo: false, entregue: false },
  { texto: 'No último trecho, o roteador do data center coloca o pacote num quadro endereçado ao servidor do cliente. É a última troca de malote antes da entrega.', onde: 4, viajando: true, trecho: 3, abrindo: false, entregue: false },
  { texto: 'O servidor abre o último quadro e recebe o pacote. O pacote viajou inteiro do começo ao fim, enquanto os quadros foram trocados a cada trecho. Por isso cada aparelho só precisa saber chegar ao próximo vizinho.', onde: 4, viajando: false, trecho: null, abrindo: false, entregue: true },
];

@Component({
  selector: 'td-vz-rede-pacotes',
  imports: [Icone, Aparelho, Passos],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz rk" [attr.aria-label]="titulo()">
      <div class="vz-cab"><span class="vz-cab-titulo">{{ titulo() }}</span></div>
      <div class="vz-palco rk-palco">
        @if (modo() === 'dividir') {
          <div class="rk-area" role="img" [attr.aria-label]="'Passo ' + (passo() + 1) + ' de ' + roteiro().length + '. ' + passoAtual().texto">
            <div class="rk-camada">
              <svg class="rk-linhas" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                @for (l of linhas(); track $index) {
                  <line [attr.x1]="l.x1" [attr.y1]="l.y1" [attr.x2]="l.x2" [attr.y2]="l.y2" vector-effect="non-scaling-stroke" class="rk-linha" [class.lenta]="l.lenta && passoAtual().congestionado" />
                }
              </svg>
              @for (r of roteadores(); track r.id) {
                <div class="rk-no" [style.left.%]="r.x" [style.top.%]="r.y" [class.alerta]="r.id === 'r3' && passoAtual().congestionado">
                  <span class="rk-ic"><td-vz-aparelho [tipo]="r.tipo" /></span>
                  <span class="rk-rot">{{ r.rotulo }}</span>
                  @if (r.id === 'r3' && passoAtual().congestionado) { <span class="rk-sub risco">congestionado</span> }
                </div>
              }
              @for (p of pacotesVista(); track p.n) {
                <button type="button" class="rk-pac tnum" [class.sel]="sel() === p.n" [class.perdido]="p.perdido" [class.junto]="passoAtual().arquivoNoDestino"
                  [class.escondido]="passoAtual().arquivoNaOrigem" [style.left.%]="p.x" [style.top.%]="p.y"
                  [attr.aria-label]="'Pacote ' + p.n + ' de ' + total()" (click)="sel.set(p.n)">{{ p.n }}</button>
              }
              @if (passoAtual().arquivoNaOrigem || passoAtual().arquivoNoDestino) {
                <span class="rk-arq" [style.left.%]="posArquivo().x" [style.top.%]="posArquivo().y" aria-hidden="true">
                  <td-icone nome="file-text" [tamanho]="18" /><span>{{ arquivo() }}</span>
                </span>
              }
              @if (passoAtual().pedeDeNovo; as n) {
                <span class="rk-pede" aria-hidden="true">falta o {{ n }}: manda de novo?</span>
              }
            </div>
          </div>
          @if (sel(); as n) {
            <div class="rk-etiqueta" aria-live="polite">
              <span class="rk-etq-n tnum">{{ n }}</span>
              <dl>
                <div><dt>De</dt><dd>notebook da Ana</dd></div>
                <div><dt>Para</dt><dd>servidor do cliente</dd></div>
                <div><dt>Número</dt><dd class="tnum">{{ n }} de {{ total() }}</dd></div>
                <div><dt>Dentro</dt><dd>um pedaço de {{ arquivo() }}</dd></div>
              </dl>
            </div>
          }
          <td-vz-passos [total]="roteiro().length" [(atual)]="passo" [legenda]="passoAtual().texto" [intervalo]="4200" />
        } @else {
          <div class="rk-area rk-area-env" role="img" [attr.aria-label]="'Passo ' + (passo() + 1) + ' de ' + roteiroEnvelope.length + '. ' + envAtual().texto">
            <div class="rk-camada">
              <svg class="rk-linhas" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <line x1="6" y1="62" x2="96" y2="62" vector-effect="non-scaling-stroke" class="rk-linha" />
                @if (envAtual().trecho !== null) {
                  <line [attr.x1]="nosEnvelope[envAtual().trecho!].x" y1="62" [attr.x2]="nosEnvelope[envAtual().trecho! + 1].x" y2="62" vector-effect="non-scaling-stroke" class="rk-linha ativa" />
                }
              </svg>
              @for (n of nosEnvelope; track n.id; let i = $index) {
                <div class="rk-no" [style.left.%]="n.x" [style.top.%]="62" [class.aqui]="envAtual().onde === i">
                  <span class="rk-ic"><td-vz-aparelho [tipo]="n.tipo" /></span>
                  <span class="rk-rot">{{ n.rotulo }}</span>
                </div>
              }
              <div class="rk-carta" [style.left.%]="nosEnvelope[envAtual().onde].x" [class.entregue]="envAtual().entregue">
                @if (envAtual().trecho !== null && !envAtual().entregue) {
                  <span class="rk-quadro" [class.novo]="envAtual().abrindo" aria-hidden="true"><span class="rk-quadro-t">quadro {{ envAtual().trecho! + 1 }}</span></span>
                }
                <span class="rk-pacote" aria-hidden="true">pacote</span>
              </div>
            </div>
          </div>
          <div class="rk-anatomia" aria-label="O que está escrito em cada envelope">
            <div class="rk-ana-l quadro" [class.vazio]="envAtual().trecho === null">
              <span class="rk-ana-k">Quadro (envelope de fora)</span>
              <b>{{ envAtual().trecho === null ? (envAtual().entregue ? 'aberto e descartado no servidor' : 'ainda nenhum') : trechos[envAtual().trecho!].quadro }}</b>
              <span class="rk-ana-s">vale só para um trecho; muda a cada aparelho</span>
            </div>
            <div class="rk-ana-l pacote">
              <span class="rk-ana-k">Pacote (envelope de dentro)</span>
              <b>do notebook da Ana para o servidor do cliente</b>
              <span class="rk-ana-s">vale da origem ao destino; não muda</span>
            </div>
          </div>
          <td-vz-passos [total]="roteiroEnvelope.length" [(atual)]="passo" [legenda]="envAtual().texto" [intervalo]="4200" />
        }
      </div>
    </figure>
  `,
  styles: `
    .rk-palco { display: flex; flex-direction: column; gap: 12px; }
    .rk-palco td-vz-passos { margin: 0 -16px -16px; }
    .rk-area {
      position: relative; width: 100%; aspect-ratio: 2.2; min-height: 280px; border-radius: 12px; border: 1px solid var(--line);
      background: linear-gradient(180deg, color-mix(in srgb, var(--accent) 4%, var(--surface)), var(--surface));
    }
    .rk-area-env { aspect-ratio: 2.8; min-height: 230px; }
    .rk-camada { position: absolute; inset: 44px 46px 70px; }
    .rk-linhas { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
    .rk-linha { stroke: var(--line-strong); stroke-width: 2.4; fill: none; }
    .rk-linha.lenta { stroke: var(--warn); stroke-dasharray: 3 5; }
    .rk-linha.ativa { stroke: var(--accent); stroke-width: 3; stroke-dasharray: 7 6; animation: rk-corre 1s linear infinite; }
    @keyframes rk-corre { to { stroke-dashoffset: -13; } }
    .rk-no { position: absolute; transform: translate(-50%, -26px); display: flex; flex-direction: column; align-items: center; width: max-content; max-width: 22%; text-align: center; }
    .rk-ic { width: 50px; height: 50px; border-radius: 14px; padding: 6px; display: grid; place-items: center; background: var(--surface); border: 1.5px solid var(--line-strong); color: var(--ink-2); }
    .rk-ic td-vz-aparelho { width: 38px; height: 38px; }
    .rk-no.alerta .rk-ic { border-color: var(--warn); background: var(--warn-soft); color: var(--warn-ink); }
    .rk-no.aqui .rk-ic { border-color: var(--accent); box-shadow: 0 0 0 4px var(--accent-soft); }
    .rk-area-env .rk-no { max-width: 18%; }
    .rk-rot { margin-top: 4px; font-size: 12.5px; font-weight: 650; color: var(--ink); line-height: 1.2; }
    .rk-sub { font-size: 11px; font-weight: 600; }
    .rk-sub.risco { color: var(--warn-ink); }

    .rk-pac {
      position: absolute; width: 24px; height: 20px; transform: translate(-50%, -50%); border-radius: 5px; border: 1.5px solid var(--accent-ink);
      background: var(--accent); color: var(--on-accent); font: 700 11.5px/1 var(--f-mono); display: grid; place-items: center; cursor: pointer; padding: 0;
      transition: left 1.9s var(--ease), top 1.9s var(--ease), opacity .6s, background var(--dur); z-index: 2; box-shadow: var(--shadow-1);
    }
    .rk-pac.sel { background: var(--warn); border-color: var(--warn-ink); color: #111; z-index: 3; }
    .rk-pac:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
    .rk-pac.perdido { background: var(--risk); border-color: var(--risk); opacity: 0; transition: opacity 1.4s 1.2s, left 1.9s, top 1.9s; }
    .rk-pac.escondido { opacity: 0; pointer-events: none; }
    .rk-pac.junto { opacity: 0; pointer-events: none; transition: left 1.2s, top 1.2s, opacity .8s 1.2s; }
    .rk-arq {
      position: absolute; top: 50%; transform: translate(-50%, -50%); display: inline-flex; align-items: center; gap: 5px; padding: 6px 9px; border-radius: 9px;
      background: var(--surface); border: 1.5px solid var(--accent); font-size: 12px; font-weight: 650; box-shadow: var(--shadow-2); z-index: 4; white-space: nowrap;
      animation: vz-surge var(--dur-slow) var(--ease) .9s both;
    }
    .rk-pede {
      position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 650;
      background: var(--surface); border: 1.5px solid var(--warn); color: var(--warn-ink); box-shadow: var(--shadow-2); z-index: 4; white-space: nowrap;
      animation: rk-pede 2.2s var(--ease) both;
    }
    @keyframes rk-pede { from { left: 92%; opacity: 0; } 20% { opacity: 1; } to { left: 50%; opacity: 1; } }

    .rk-etiqueta { display: flex; gap: 12px; align-items: center; padding: 10px 12px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); animation: vz-surge var(--dur-slow) var(--ease); }
    .rk-etq-n { width: 34px; height: 28px; border-radius: 6px; display: grid; place-items: center; background: var(--warn); color: #111; font: 700 14px var(--f-mono); flex: none; }
    .rk-etiqueta dl { margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 4px 14px; flex: 1; }
    .rk-etiqueta dt { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--ink-3); }
    .rk-etiqueta dd { margin: 0; font-size: var(--t-13); }

    .rk-carta { position: absolute; top: 18%; transform: translate(-50%, -50%); transition: left 1.9s var(--ease); display: grid; place-items: center; z-index: 2; }
    .rk-quadro {
      grid-area: 1 / 1; width: 112px; height: 62px; border-radius: 8px; border: 2px dashed var(--warn); background: color-mix(in srgb, var(--surface) 80%, var(--warn));
      display: flex; align-items: flex-start; justify-content: center; padding-top: 3px; animation: vz-surge var(--dur-slow) var(--ease);
    }
    .rk-quadro.novo { animation: rk-troca 2.4s var(--ease) both; }
    @keyframes rk-troca { 0% { opacity: 1; transform: none; } 30% { opacity: 0; transform: translateY(-18px) rotate(-8deg); } 55% { opacity: 0; transform: translateY(10px); } 100% { opacity: 1; transform: none; } }
    .rk-quadro-t { font-size: 10.5px; font-weight: 700; color: var(--warn-ink); }
    .rk-pacote {
      grid-area: 1 / 1; position: relative; z-index: 1; margin-top: 14px; padding: 6px 12px; border-radius: 6px; background: var(--accent); color: var(--on-accent); font-size: 12px; font-weight: 700; box-shadow: var(--shadow-1);
    }
    .rk-carta.entregue .rk-pacote { background: var(--ok); }
    .rk-anatomia { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .rk-ana-l { display: flex; flex-direction: column; gap: 3px; padding: 10px 12px; border-radius: 12px; background: var(--surface); border: 1.5px solid var(--line); font-size: var(--t-13); }
    .rk-ana-l.quadro { border-style: dashed; border-color: var(--warn); }
    .rk-ana-l.quadro.vazio { opacity: .6; }
    .rk-ana-l.pacote { border-color: var(--accent); }
    .rk-ana-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--ink-3); }
    .rk-ana-s { font-size: var(--t-12); color: var(--ink-3); }

    @media (max-width: 640px) {
      .rk-area { aspect-ratio: .5; min-height: 0; }
      .rk-area-env { aspect-ratio: 1.3; }
      .rk-camada { inset: 40px 30px 70px; }
      .rk-ic { width: 40px; height: 40px; border-radius: 11px; padding: 5px; }
      .rk-ic td-vz-aparelho { width: 30px; height: 30px; }
      .rk-no { transform: translate(-50%, -20px); }
      .rk-rot { font-size: 11px; }
      .rk-pac { width: 17px; height: 16px; font-size: 9.5px; border-radius: 4px; }
      .rk-quadro { width: 86px; height: 54px; }
      .rk-pacote { font-size: 11px; padding: 5px 9px; }
      .rk-anatomia { grid-template-columns: 1fr; }
    }
    @media (prefers-reduced-motion: reduce) {
      .rk-pac, .rk-carta { transition: none; }
      .rk-linha.ativa { animation: none; }
    }
  `,
})
export default class RedePacotes {
  readonly dados = input.required<DadosRedePacotes>();

  protected readonly modo = computed(() => (this.dados()?.modo === 'envelope' ? 'envelope' : 'dividir'));
  protected readonly titulo = computed(() => texto(this.dados()?.titulo) || (this.modo() === 'envelope' ? 'O pacote dentro do quadro' : 'Um arquivo, vários pacotes'));
  protected readonly arquivo = computed(() => texto(this.dados()?.arquivo) || 'proposta.pdf');
  protected readonly total = computed(() => {
    const n = Number(this.dados()?.pacotes);
    return Number.isFinite(n) ? Math.max(3, Math.min(8, Math.round(n))) : 6;
  });
  protected readonly roteiro = computed(() => roteiroPacotes(this.arquivo(), this.total(), this.dados()?.perda === true));

  protected readonly passo = signal(0);
  protected readonly sel = signal<number | null>(null);
  protected readonly passoAtual = computed(() => this.roteiro()[Math.min(this.passo(), this.roteiro().length - 1)]);

  /** Tela estreita (celular): o desenho fica em pé para os rótulos não se encostarem. */
  protected readonly estreito = signal(typeof matchMedia === 'function' && matchMedia('(max-width: 640px)').matches);
  private readonly pos = computed(() => (this.estreito() ? POS_CEL : POS));
  protected readonly roteadores = computed(() => {
    const P = this.pos();
    return [
      { id: 'origem', tipo: 'notebook', rotulo: 'Notebook da Ana', ...P.origem },
      { id: 'r1', tipo: 'roteador', rotulo: 'Roteador 1', ...P.r1 },
      { id: 'r2', tipo: 'roteador', rotulo: 'Roteador 2', ...P.r2 },
      { id: 'r3', tipo: 'roteador', rotulo: 'Roteador 3', ...P.r3 },
      { id: 'r4', tipo: 'roteador', rotulo: 'Roteador 4', ...P.r4 },
      { id: 'destino', tipo: 'servidor', rotulo: 'Servidor do cliente', ...P.destino },
    ];
  });
  protected readonly linhas = computed(() => {
    const P = this.pos();
    return LIGACOES.map(([a, b]) => {
      const p = P[a as keyof typeof P];
      const q = P[b as keyof typeof P];
      return { x1: p.x, y1: p.y, x2: q.x, y2: q.y, lenta: a === 'r3' || b === 'r3' };
    });
  });
  /** O arquivo inteiro aparece ao lado da Ana (antes) ou do servidor (depois). */
  protected readonly posArquivo = computed(() => {
    const noDestino = this.passoAtual().arquivoNoDestino;
    if (this.estreito()) return { x: 22, y: noDestino ? 100 : 0 };
    return { x: noDestino ? 94 : 6, y: 50 };
  });

  /** Posição de cada pacote: num nó, os pacotes formam uma fila curta acima dele; no destino, na ordem de chegada. */
  protected readonly pacotesVista = computed(() => {
    const p = this.passoAtual();
    const n = this.total();
    const P = this.pos();
    const pe = this.estreito();
    const porLugar = new Map<string, number[]>();
    p.lugares.forEach((l, i) => porLugar.set(l, [...(porLugar.get(l) ?? []), i + 1]));
    return Array.from({ length: n }, (_, i) => {
      const num = i + 1;
      const l = p.lugares[i];
      if (l === 'perdido') return { n: num, x: P.r3.x + (pe ? -10 : 6), y: P.r3.y - 2, perdido: true };
      const base = P[l];
      let ordem: number;
      let qtd: number;
      if (l === 'destino') {
        ordem = p.chegada.indexOf(num);
        qtd = p.chegada.length;
        if (ordem < 0) { ordem = qtd; qtd += 1; }
      } else {
        const fila = porLugar.get(l) ?? [];
        ordem = fila.indexOf(num);
        qtd = fila.length;
      }
      // Fila em duas linhas de até 4, acima do aparelho (no destino, à esquerda dele, para caber).
      const col = ordem % 4;
      const lin = Math.floor(ordem / 4);
      const largura = Math.min(4, qtd);
      if (pe) {
        // Em pé: a fila fica ao lado do aparelho (à direita, ou à esquerda quando ele está na borda direita).
        if (l === 'destino') return { n: num, x: 66 + col * 8, y: base.y - 6 + lin * 10, perdido: false };
        if (l === 'r2' || l === 'r3') {
          // Os dois roteadores do meio ficam lado a lado: a fila de cada um vai acima dele, para não parecer uma só.
          const xc = base.x + (col - (largura - 1) / 2) * 8;
          return { n: num, x: Math.max(4, Math.min(96, xc)), y: base.y - 13 - lin * 7, perdido: false };
        }
        const lado = base.x > 60 ? -1 : 1;
        return { n: num, x: base.x + lado * (17 + col * 8), y: base.y - 4 + lin * 9, perdido: false };
      }
      if (l === 'destino') {
        // No destino, em duas linhas de 4 acima do servidor, na ordem de chegada.
        return { n: num, x: base.x - (3 - col) * 6, y: base.y - 44 + lin * 14, perdido: false };
      }
      const dx = (col - (largura - 1) / 2) * 5;
      const y = base.y - 30 - lin * 13;
      const x = base.x + dx;
      return { n: num, x: Math.max(0, Math.min(100, x)), y: Math.max(-12, y), perdido: false };
    });
  });

  // ---- envelope ----
  protected readonly nosEnvelope = NOS_ENVELOPE;
  protected readonly trechos = TRECHOS;
  protected readonly roteiroEnvelope = ROTEIRO_ENVELOPE;
  protected readonly envAtual = computed(() => ROTEIRO_ENVELOPE[Math.min(this.passo(), ROTEIRO_ENVELOPE.length - 1)]);

  readonly exercicioConcluido = computed<boolean | null>(() => null);
  readonly passosGuia = computed<readonly PassoGuia[]>(() => this.modo() === 'envelope'
    ? [
      { alvo: '.vz-bt-play', clicar: true, texto: 'Toque no play e siga o pacote do notebook da Ana até o servidor, passando por três roteadores.' },
      { alvo: '.rk-anatomia', texto: 'Aqui embaixo está o que vai escrito em cada envelope. Repare: a linha do quadro muda a cada roteador; a do pacote fica igual a viagem toda.' },
      { alvo: '.vz-narracao', texto: 'A narração conta o que cada roteador faz com o envelope. Se quiser rever um trecho, use o botão de voltar.' },
    ]
    : [
      { alvo: '.vz-bt-play', clicar: true, texto: `Toque no play: a Ana vai mandar ${this.arquivo()} e você vai ver o que a rede faz com o arquivo no caminho.` },
      { alvo: '.vz-passos-barra [aria-label="Próximo passo"]', texto: 'Quer ir com calma? Pause e avance um passo de cada vez. No passo dos pacotes numerados, toque num deles para ler a etiqueta.' },
      { alvo: '.vz-narracao', texto: `Repare na ordem em que os pacotes chegam ao servidor${this.dados()?.perda ? ' e no que acontece quando um deles se perde' : ''}. A narração explica cada passo.` },
    ]);
  readonly chaveGuia = computed(() => 'rede-pacotes:' + this.modo());

  constructor() {
    if (typeof matchMedia === 'function') {
      const mq = matchMedia('(max-width: 640px)');
      const ouvir = (e: MediaQueryListEvent) => this.estreito.set(e.matches);
      mq.addEventListener('change', ouvir);
      inject(DestroyRef).onDestroy(() => mq.removeEventListener('change', ouvir));
    }
    effect(() => {
      this.dados();
      untracked(() => {
        this.passo.set(0);
        this.sel.set(null);
      });
    });
  }
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}
