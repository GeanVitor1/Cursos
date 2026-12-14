import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import type { PassoGuia } from '../comum/guia';
import { type Acao, type PacoteFirewall, type RegraFirewall, type Zona, alcanceDoInvasor, avaliarPacote, moverRegra } from './firewall-logica';

/**
 * Cena "rede-firewall": o firewall da Daten.
 *
 * ```yaml
 * visual:
 *   componente: rede-firewall
 *   modo: regras   # regras (padrão): quatro regras fora de ordem; a pessoa sobe, desce e troca permitir/bloquear até os
 *                  #   cinco pacotes de teste terem o resultado certo (exercício)
 *                  # dmz: a pessoa põe cada servidor na DMZ ou na rede interna e vê até onde chega quem invadir o
 *                  #   portal (exercício)
 *                  # log: o registro do firewall; a pessoa toca nas linhas de uma varredura de portas e na conexão
 *                  #   suspeita de um computador da empresa (exercício)
 * ```
 *
 * Exercício (trava o Continuar): os três modos.
 */
export interface DadosRedeFirewall {
  readonly componente?: string;
  readonly titulo?: string;
  readonly modo?: 'regras' | 'dmz' | 'log';
}
type Modo = 'regras' | 'dmz' | 'log';

const NOMES: Record<string, string> = {
  internet: 'Internet', interna: 'Rede interna', qualquer: 'Qualquer', portal: 'Portal', arquivos: 'Servidor de arquivos',
};
const REGRAS_INICIAIS: readonly RegraFirewall[] = [
  { id: 'a', acao: 'bloquear', de: 'qualquer', para: 'qualquer', porta: 'qualquer' },
  { id: 'b', acao: 'permitir', de: 'internet', para: 'portal', porta: 443 },
  { id: 'c', acao: 'permitir', de: 'interna', para: 'qualquer', porta: 'qualquer' },
  { id: 'd', acao: 'permitir', de: 'internet', para: 'arquivos', porta: 3389 },
];
interface PacoteTeste extends PacoteFirewall { readonly id: string; readonly texto: string; readonly esperado: Acao }
const PACOTES: readonly PacoteTeste[] = [
  { id: 'p1', texto: 'Um cliente na internet abre o portal', de: 'internet', para: ['portal'], porta: 443, esperado: 'permitir' },
  { id: 'p2', texto: 'Alguém na internet tenta o acesso remoto do servidor de arquivos', de: 'internet', para: ['arquivos'], porta: 3389, esperado: 'bloquear' },
  { id: 'p3', texto: 'A Ana, na empresa, abre o portal', de: 'interna', para: ['portal'], porta: 443, esperado: 'permitir' },
  { id: 'p4', texto: 'Alguém na internet tenta entrar no portal pelo SSH', de: 'internet', para: ['portal'], porta: 22, esperado: 'bloquear' },
  { id: 'p5', texto: 'O Bruno, na empresa, abre uma pasta do servidor de arquivos', de: 'interna', para: ['arquivos'], porta: 445, esperado: 'permitir' },
];

interface Servidor { readonly id: string; readonly nome: string; readonly oNome: string; readonly papel: string; readonly certo: Zona }
const SERVIDORES: readonly Servidor[] = [
  { id: 'portal', nome: 'Portal de pedidos', oNome: 'O portal', papel: 'atende clientes pela internet', certo: 'dmz' },
  { id: 'banco', nome: 'Banco do ERP', oNome: 'O banco do ERP', papel: 'guarda pedidos e clientes', certo: 'interna' },
  { id: 'arquivos', nome: 'Servidor de arquivos', oNome: 'O servidor de arquivos', papel: 'pastas dos setores', certo: 'interna' },
];
const PERMITIDOS = [{ de: 'portal', para: 'banco' }];

interface LinhaLog { readonly id: string; readonly hora: string; readonly acao: 'permitido' | 'bloqueado'; readonly origem: string; readonly destino: string; readonly porta: number }
const LOG: readonly LinhaLog[] = [
  { id: 'l1', hora: '03:12:44', acao: 'permitido', origem: '192.168.1.47', destino: '91.240.118.3', porta: 4444 },
  { id: 'l2', hora: '07:58:02', acao: 'permitido', origem: '192.168.1.25', destino: '8.8.8.8', porta: 53 },
  { id: 'l3', hora: '08:01:12', acao: 'permitido', origem: '192.168.1.25', destino: '200.150.10.20', porta: 443 },
  { id: 'l4', hora: '08:01:13', acao: 'bloqueado', origem: '185.220.101.7', destino: '200.150.10.20', porta: 21 },
  { id: 'l5', hora: '08:01:13', acao: 'bloqueado', origem: '185.220.101.7', destino: '200.150.10.20', porta: 22 },
  { id: 'l6', hora: '08:01:14', acao: 'bloqueado', origem: '185.220.101.7', destino: '200.150.10.20', porta: 23 },
  { id: 'l7', hora: '08:01:14', acao: 'permitido', origem: '185.220.101.7', destino: '200.150.10.20', porta: 443 },
  { id: 'l8', hora: '08:01:15', acao: 'bloqueado', origem: '185.220.101.7', destino: '200.150.10.20', porta: 3389 },
  { id: 'l9', hora: '08:02:40', acao: 'permitido', origem: '189.40.12.7', destino: '200.150.10.20', porta: 443 },
  { id: 'l10', hora: '08:03:05', acao: 'bloqueado', origem: '45.83.12.9', destino: '200.150.10.20', porta: 3389 },
];
const MISSOES_LOG: readonly { pedido: string; alvos: readonly string[]; fim: string }[] = [
  {
    pedido: 'Um mesmo endereço da internet testou várias portas do portal em poucos segundos: uma varredura. Toque em todas as linhas dela.',
    alvos: ['l4', 'l5', 'l6', 'l7', 'l8'],
    fim: 'Isso: 185.220.101.7 testou as portas 21, 22, 23, 443 e 3389 em 3 segundos. A 443 passou porque o portal atende nela; as outras foram bloqueadas. Ele agora sabe que só a 443 está aberta.',
  },
  {
    pedido: 'O firewall também registra o que ele deixou passar. Ache a conexão de um computador da empresa que merece investigação.',
    alvos: ['l1'],
    fim: 'Isso: às 3h da manhã, o computador 192.168.1.47 falou com um endereço desconhecido, numa porta incomum, a 4444. Ninguém trabalha nesse horário: pode ser um programa malicioso chamando quem o controla. A TI isola esse computador.',
  },
];

@Component({
  selector: 'td-vz-rede-firewall',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz fw" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        <span class="vz-chip" [class.ok]="exercicioConcluido()">{{ chip() }}</span>
      </div>
      <div class="vz-palco fw-palco">
        @switch (modo()) {
          @case ('regras') {
            <div class="fw-missao"><span class="fw-k">{{ regrasOk() ? 'Pronto' : 'Missão' }}</span>
              <p>{{ regrasOk()
                ? 'O firewall lê as regras de cima para baixo e para na primeira que combina. Por isso as permissões específicas vêm antes, e o que sobra é bloqueado.'
                : 'Arrume as regras do firewall da borda: suba, desça ou troque Permitir e Bloquear. Depois toque em Testar e veja se os cinco pacotes têm o resultado certo.' }}</p></div>
            <ol class="fw-regras" aria-label="Regras do firewall, lidas de cima para baixo">
              @for (r of regras(); track r.id; let i = $index; let ult = $last) {
                <li class="fw-regra" [attr.data-regra]="r.id" [class.casou]="regraUsada(r.id)">
                  <span class="fw-n tnum">{{ i + 1 }}</span>
                  <button type="button" class="fw-acao" [attr.data-acao-regra]="r.acao" [disabled]="regrasOk()" (click)="alternar(r.id)"
                    [attr.aria-label]="'Ação da regra ' + (i + 1) + ': ' + r.acao + '. Toque para trocar'">{{ r.acao === 'permitir' ? 'Permitir' : 'Bloquear' }}</button>
                  <span class="fw-desc">{{ nome(r.de) }} → {{ nome(r.para) }}<small>{{ r.porta === 'qualquer' ? 'qualquer porta' : 'porta ' + r.porta }}</small></span>
                  <span class="fw-mov">
                    <button type="button" class="fw-sobe" [disabled]="i === 0 || regrasOk()" (click)="mover(i, -1)" [attr.aria-label]="'Subir a regra ' + (i + 1)">▲</button>
                    <button type="button" class="fw-desce" [disabled]="ult || regrasOk()" (click)="mover(i, 1)" [attr.aria-label]="'Descer a regra ' + (i + 1)">▼</button>
                  </span>
                </li>
              }
              <li class="fw-regra fw-padrao"><span class="fw-n">·</span><span class="fw-acao fw-fixa">Bloquear</span><span class="fw-desc">Todo o resto<small>regra final, sempre lá</small></span></li>
            </ol>
            <div class="fw-pacotes">
              @for (p of pacotes; track p.id) {
                <div class="fw-pac" [attr.data-pacote]="p.id" [attr.data-res]="resultado(p.id)">
                  <span class="fw-pac-t">{{ p.texto }} <small class="tnum">porta {{ p.porta }}</small></span>
                  <span class="fw-pac-e">deve {{ p.esperado === 'permitir' ? 'passar' : 'ser bloqueado' }}</span>
                  @if (veredito(p.id); as v) {
                    <span class="fw-pac-r">{{ v.acao === 'permitir' ? 'passou' : 'bloqueado' }} · {{ v.regra ? 'regra ' + (indiceDe(v.regra.id) + 1) : 'regra final' }} {{ resultado(p.id) === 'ok' ? '✓' : '✕' }}</span>
                  }
                </div>
              }
            </div>
            @if (!regrasOk()) { <button type="button" class="btn btn-primary btn-sm fw-testar" (click)="testar()">Testar</button> }
          }
          @case ('dmz') {
            <div class="fw-missao"><span class="fw-k">{{ dmzOk() ? 'Invasão simulada' : 'Missão' }}</span>
              <p>{{ dmzOk()
                ? 'Um golpista achou uma falha no portal e tomou conta dele. Veja até onde ele chega daqui.'
                : 'O portal recebe gente da internet o dia todo. Toque em cada servidor para pô-lo na DMZ ou na rede interna, e toque em Conferir.' }}</p></div>
            <div class="fw-mapa">
              <div class="fw-net">Internet</div>
              <div class="fw-fw">Firewall<small>internet → DMZ: só 443 · DMZ → rede interna: só portal → banco, 1433</small></div>
              <div class="fw-zonas">
                @for (z of zonasLista; track z.id) {
                  <div class="fw-zona" [attr.data-zona]="z.id">
                    <span class="fw-zona-n">{{ z.nome }}</span>
                    @for (s of servidoresEm(z.id); track s.id) {
                      <button type="button" class="fw-srv" [attr.data-srv]="s.id" [attr.data-estado]="estadoSrv(s.id)" [disabled]="dmzOk()" (click)="trocarZona(s.id)">
                        <b>{{ s.nome }}</b><small>{{ s.papel }}</small>
                        @if (dmzOk()) { <span class="fw-srv-m">{{ marcaSrv(s.id) }}</span> }
                      </button>
                    } @empty { <span class="fw-vazia">nenhum servidor</span> }
                  </div>
                }
              </div>
            </div>
            @if (!dmzOk()) { <button type="button" class="btn btn-primary btn-sm fw-testar" (click)="conferirDmz()">Conferir</button> }
          }
          @case ('log') {
            <div class="fw-missao" aria-live="polite">
              @if (missaoLog(); as m) { <span class="fw-k">Missão {{ indiceLog() + 1 }} de 2</span><p>{{ m.pedido }}</p> }
              @else { <span class="fw-k ok">Pronto</span><p>O registro mostra o que foi tentado e o que passou. Bloqueios em série denunciam quem procura portas abertas; conexões que passaram, em horário e porta estranhos, denunciam um computador comprometido.</p> }
            </div>
            <div class="fw-log" role="table" aria-label="Registro do firewall">
              <div class="fw-ll fw-ll-cab" role="row"><span>Hora</span><span>Ação</span><span>Origem</span><span>Destino</span><span>Porta</span></div>
              @for (l of log; track l.id) {
                <button type="button" class="fw-ll" role="row" [attr.data-linha]="l.id" [attr.data-marca]="marcaLog(l.id)" [disabled]="!missaoLog()" (click)="tocarLog(l.id)">
                  <span class="tnum">{{ l.hora }}</span>
                  <span class="fw-ac" [attr.data-a]="l.acao">{{ l.acao }}</span>
                  <span class="tnum">{{ l.origem }}</span>
                  <span class="tnum fw-dest">→ {{ l.destino }}</span>
                  <span class="tnum fw-porta">:{{ l.porta }}</span>
                </button>
              }
            </div>
            @if (missaoLog() && errosLog() >= 3) { <button type="button" class="fw-mostrar" (click)="mostrarLog()">Mostrar as que faltam</button> }
          }
        }
        @if (retorno(); as r) { <p class="vz-explica" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p> }
      </div>
    </figure>
  `,
  styles: `
    .fw-palco { display: flex; flex-direction: column; gap: 12px; }
    .fw-palco .vz-explica { margin: 0; }
    .fw-missao { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .fw-missao p { margin: 4px 0 0; font-size: var(--t-15, 15px); line-height: 1.5; color: var(--ink); }
    .fw-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
    .fw-k.ok { color: var(--ok-ink); }
    .fw-regras { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; border: 1px solid var(--line); border-radius: 12px; overflow: hidden; background: var(--surface); }
    .fw-regra { display: grid; grid-template-columns: 22px 92px 1fr auto; align-items: center; gap: 8px; padding: 8px 10px; border-top: 1px solid var(--line); transition: background var(--dur); }
    .fw-regra:first-child { border-top: 0; }
    .fw-regra.casou { background: var(--accent-soft); }
    .fw-n { font: 700 13px/1 var(--f-mono); color: var(--ink-3); text-align: center; }
    .fw-acao { padding: 6px 4px; border-radius: 8px; border: 1.5px solid; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; text-align: center; }
    .fw-acao[data-acao-regra="permitir"] { border-color: var(--ok); background: var(--ok-soft); color: var(--ok-ink); }
    .fw-acao[data-acao-regra="bloquear"], .fw-fixa { border-color: var(--risk); background: var(--risk-soft); color: var(--risk-ink); }
    .fw-acao:disabled { cursor: default; }
    .fw-fixa { border: 1.5px solid var(--risk); border-radius: 8px; padding: 6px 4px; font-size: 13px; font-weight: 700; text-align: center; opacity: .75; }
    .fw-desc { font-size: 14px; color: var(--ink); min-width: 0; }
    .fw-desc small { display: block; font-size: 12px; color: var(--ink-3); }
    .fw-padrao { background: var(--bg); }
    .fw-mov { display: flex; gap: 4px; }
    .fw-mov button { width: 32px; height: 32px; border-radius: 8px; border: 1.5px solid var(--line-strong); background: var(--bg); color: var(--ink); cursor: pointer; font-size: 12px; }
    .fw-mov button:disabled { opacity: .35; cursor: default; }
    .fw-pacotes { display: flex; flex-direction: column; gap: 6px; }
    .fw-pac { display: grid; grid-template-columns: 1fr auto; gap: 2px 10px; padding: 8px 12px; border-radius: 10px; border: 1.5px solid var(--line); background: var(--surface); font-size: 13.5px; color: var(--ink); }
    .fw-pac-t small { color: var(--ink-3); }
    .fw-pac-e { font-size: 12px; color: var(--ink-3); text-align: right; }
    .fw-pac-r { grid-column: 1 / -1; font-size: 12.5px; font-weight: 700; animation: vz-surge var(--dur-slow) var(--ease); }
    .fw-pac[data-res="ok"] { border-color: var(--ok); }
    .fw-pac[data-res="ok"] .fw-pac-r { color: var(--ok-ink); }
    .fw-pac[data-res="erro"] { border-color: var(--risk); background: var(--risk-soft); }
    .fw-pac[data-res="erro"] .fw-pac-r { color: var(--risk-ink); }
    .fw-testar { align-self: flex-start; }
    .fw-mapa { display: flex; flex-direction: column; align-items: stretch; gap: 8px; padding: 12px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .fw-net { align-self: center; padding: 6px 18px; border-radius: 999px; background: var(--bg); border: 1.5px dashed var(--line-strong); font-weight: 700; font-size: 13px; color: var(--ink-2); }
    .fw-fw { align-self: center; text-align: center; padding: 6px 14px; border-radius: 8px; background: var(--risk-soft); border: 1.5px solid var(--risk); font-weight: 700; font-size: 13px; color: var(--risk-ink); }
    .fw-fw small { display: block; font-weight: 400; font-size: 11.5px; color: var(--ink-2); }
    .fw-zonas { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .fw-zona { display: flex; flex-direction: column; gap: 6px; padding: 8px; min-height: 120px; border-radius: 10px; border: 1.5px dashed var(--line-strong); background: var(--bg); min-width: 0; }
    .fw-zona[data-zona="dmz"] { border-color: var(--warn); }
    .fw-zona-n { font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: var(--ink-3); }
    .fw-srv { display: flex; flex-direction: column; gap: 2px; padding: 8px; border-radius: 8px; border: 1.5px solid var(--line-strong); background: var(--surface); font: inherit; text-align: left; color: var(--ink); cursor: pointer; animation: vz-surge var(--dur) var(--ease); }
    .fw-srv:hover:not(:disabled) { border-color: var(--accent); }
    .fw-srv:disabled { cursor: default; }
    .fw-srv b { font-size: 13px; }
    .fw-srv small { font-size: 11.5px; color: var(--ink-3); }
    .fw-srv[data-estado="invadido"] { border-color: var(--risk); background: var(--risk-soft); }
    .fw-srv[data-estado="limitado"] { border-color: var(--warn); }
    .fw-srv[data-estado="seguro"] { border-color: var(--ok); background: var(--ok-soft); }
    .fw-srv-m { font-size: 11.5px; font-weight: 700; color: var(--ink-2); }
    .fw-vazia { font-size: 12px; color: var(--ink-3); }
    .fw-log { display: flex; flex-direction: column; border: 1px solid var(--line); border-radius: 12px; overflow: hidden; background: var(--surface); }
    .fw-ll { display: grid; grid-template-columns: 74px 84px 1fr 1fr 52px; gap: 6px; align-items: center; padding: 7px 10px; border: 0; border-top: 1px solid var(--line); background: transparent; font: 12.5px/1.3 var(--f-mono); color: var(--ink); text-align: left; cursor: pointer; }
    .fw-ll:disabled { cursor: default; }
    .fw-ll-cab { border-top: 0; font: 700 11px/1 var(--f-sans, inherit); text-transform: uppercase; color: var(--ink-3); background: var(--bg); cursor: default; }
    .fw-ll:not(.fw-ll-cab):hover:not(:disabled) { background: var(--accent-soft); }
    .fw-ac[data-a="bloqueado"] { color: var(--risk-ink); }
    .fw-ac[data-a="permitido"] { color: var(--ok-ink); }
    .fw-ll[data-marca="achou"] { background: var(--accent-soft); box-shadow: inset 4px 0 0 var(--accent); }
    .fw-ll[data-marca="errou"] { background: var(--risk-soft); }
    .fw-mostrar { align-self: flex-start; padding: 6px 12px; border-radius: 8px; border: 1px solid var(--line-strong); background: var(--surface); font: inherit; font-size: 13px; cursor: pointer; color: var(--ink); }
    @media (max-width: 640px) {
      .fw-regra { grid-template-columns: 18px 80px 1fr; padding: 8px; }
      .fw-mov { grid-column: 2 / -1; justify-content: flex-end; }
      .fw-desc { font-size: 13px; }
      .fw-zonas { grid-template-columns: 1fr; }
      .fw-zona { min-height: 70px; }
      .fw-ll { grid-template-columns: auto 1fr auto; gap: 2px 8px; font-size: 11.5px; }
      .fw-ll-cab { display: none; }
      .fw-ll > span:nth-child(1) { grid-row: 1; grid-column: 1; }
      .fw-ll > span:nth-child(2) { grid-row: 1; grid-column: 2; }
      .fw-porta { grid-row: 1; grid-column: 3; }
      .fw-ll > span:nth-child(3) { grid-row: 2; grid-column: 1; }
      .fw-dest { grid-row: 2; grid-column: 2 / 4; }
    }
  `,
})
export default class RedeFirewall {
  readonly dados = input.required<DadosRedeFirewall>();
  protected readonly pacotes = PACOTES;
  protected readonly log = LOG;
  protected readonly zonasLista: readonly { id: Zona; nome: string }[] = [{ id: 'dmz', nome: 'DMZ' }, { id: 'interna', nome: 'Rede interna' }];

  protected readonly modo = computed<Modo>(() => {
    const m = this.dados()?.modo;
    return m === 'dmz' || m === 'log' ? m : 'regras';
  });
  protected readonly titulo = computed(() => (typeof this.dados()?.titulo === 'string' && this.dados().titulo)
    || ({ regras: 'As regras do firewall da borda', dmz: 'Onde fica cada servidor', log: 'O registro do firewall' } as const)[this.modo()]);

  protected readonly retorno = signal<{ ok: boolean; texto: string } | null>(null);

  // regras
  protected readonly regras = signal<readonly RegraFirewall[]>(REGRAS_INICIAIS);
  protected readonly testado = signal(false);
  protected readonly regrasOk = signal(false);
  private readonly vereditos = computed(() => new Map(PACOTES.map((p) => [p.id, avaliarPacote(this.regras(), p)])));

  // dmz
  protected readonly zonas = signal<Readonly<Record<string, Zona>>>({ portal: 'interna', banco: 'interna', arquivos: 'interna' });
  protected readonly dmzOk = signal(false);

  // log
  protected readonly indiceLog = signal(0);
  protected readonly achadas = signal<readonly string[]>([]);
  protected readonly errada = signal<string | null>(null);
  protected readonly errosLog = signal(0);
  protected readonly missaoLog = computed(() => MISSOES_LOG[this.indiceLog()] ?? null);

  readonly exercicioConcluido = computed<boolean | null>(() => {
    switch (this.modo()) {
      case 'dmz': return this.dmzOk();
      case 'log': return this.indiceLog() >= MISSOES_LOG.length;
      default: return this.regrasOk();
    }
  });
  protected readonly chip = computed(() => {
    switch (this.modo()) {
      case 'dmz': return this.dmzOk() ? 'Servidores separados' : 'Separe os servidores';
      case 'log': return this.exercicioConcluido() ? 'Registro analisado' : 'Missão ' + (this.indiceLog() + 1) + ' de 2';
      default: return this.regrasOk() ? 'Regras certas' : 'Arrume as regras';
    }
  });

  readonly passosGuia = computed<readonly PassoGuia[]>(() => {
    switch (this.modo()) {
      case 'dmz': return [
        { alvo: '.fw-fw', texto: 'O firewall separa três lugares: a internet, a DMZ e a rede interna. Da internet, só a porta 443 chega à DMZ. Da DMZ para dentro, só o portal fala com o banco, na porta 1433.' },
        { alvo: '.fw-srv[data-srv="portal"]', clicar: true, texto: 'O portal recebe gente da internet o tempo todo: se tiver uma falha, é ele que vai ser invadido. Toque nele para mandá-lo para a DMZ.' },
        { alvo: '.fw-zonas', texto: 'Agora decida o banco e o servidor de arquivos: eles precisam ser vistos da internet? Depois toque em Conferir.' },
      ];
      case 'log': return [
        { alvo: '.fw-log', texto: 'Cada linha é uma conexão que passou pelo firewall: a hora, se foi permitida ou bloqueada, quem tentou, para onde e em que porta.' },
        { alvo: '.fw-ll[data-linha="l4"]', clicar: true, texto: 'Às 08:01:13, o 185.220.101.7 tentou a porta 21 do portal e foi bloqueado. Toque nessa linha.' },
        { alvo: '.fw-log', texto: 'Repare que o mesmo endereço aparece de novo, segundos depois, em outras portas. Toque em todas as linhas dele.' },
      ];
      default: return [
        { alvo: '.fw-regras', texto: 'O firewall lê as regras de cima para baixo e para na primeira que combina com o pacote. A regra 1, Bloquear tudo, combina com qualquer pacote.' },
        { alvo: '.fw-pacotes', texto: 'Estes cinco pacotes servem de teste. Do jeito que está, até o cliente que abre o portal seria bloqueado pela regra 1.' },
        { alvo: '.fw-regra[data-regra="b"] .fw-sobe', clicar: true, texto: 'Suba a regra que permite o portal para cima do Bloquear tudo. Toque na seta para cima.' },
        { alvo: '.fw-regras', texto: 'Continue: as permissões vêm antes, e a regra que libera o acesso remoto da internet precisa sair do caminho. Toque na ação para trocar entre Permitir e Bloquear. Depois, Testar.' },
      ];
    }
  });
  readonly chaveGuia = computed(() => 'rede-firewall:' + this.modo());

  constructor() {
    effect(() => {
      this.modo();
      untracked(() => {
        this.retorno.set(null);
        this.regras.set(REGRAS_INICIAIS); this.testado.set(false); this.regrasOk.set(false);
        this.zonas.set({ portal: 'interna', banco: 'interna', arquivos: 'interna' }); this.dmzOk.set(false);
        this.indiceLog.set(0); this.achadas.set([]); this.errada.set(null); this.errosLog.set(0);
      });
    });
  }

  protected nome(z: string): string { return NOMES[z] ?? z; }

  // ---- regras ----
  protected indiceDe(id: string): number { return this.regras().findIndex((r) => r.id === id); }
  protected veredito(id: string) { return this.testado() ? this.vereditos().get(id)! : null; }
  protected resultado(id: string): 'ok' | 'erro' | null {
    const v = this.veredito(id);
    if (!v) return null;
    return v.acao === PACOTES.find((p) => p.id === id)!.esperado ? 'ok' : 'erro';
  }
  protected regraUsada(id: string): boolean {
    return this.testado() && [...this.vereditos().values()].some((v) => v.regra?.id === id);
  }

  protected mover(i: number, d: -1 | 1): void {
    this.regras.update((l) => moverRegra(l, i, d));
    this.testado.set(false);
    this.retorno.set(null);
  }

  protected alternar(id: string): void {
    this.regras.update((l) => l.map((r) => (r.id === id ? { ...r, acao: r.acao === 'permitir' ? 'bloquear' : 'permitir' } : r)));
    this.testado.set(false);
    this.retorno.set(null);
  }

  protected testar(): void {
    this.testado.set(true);
    const errado = PACOTES.find((p) => this.resultado(p.id) === 'erro');
    if (!errado) {
      this.regrasOk.set(true);
      this.retorno.set({ ok: true, texto: 'Os cinco pacotes deram certo. O cliente e os funcionários passam; o acesso remoto e o SSH vindos da internet param no bloqueio.' });
      return;
    }
    const v = this.vereditos().get(errado.id)!;
    const n = v.regra ? `a regra ${this.indiceDe(v.regra.id) + 1}` : 'a regra final';
    const desc = v.regra ? ` (${v.regra.acao === 'permitir' ? 'Permitir' : 'Bloquear'} ${this.nome(v.regra.de)} → ${this.nome(v.regra.para)})` : '';
    this.retorno.set({ ok: false, texto: errado.esperado === 'permitir'
      ? `"${errado.texto}" foi bloqueado: ${n}${desc} combinou primeiro. Uma regra que permite esse pacote precisa vir antes dela.`
      : `"${errado.texto}" passou: ${n}${desc} deixou. Esse acesso não pode chegar ao servidor: troque a ação dessa regra ou ponha um bloqueio antes dela.` });
  }

  // ---- dmz ----
  protected servidoresEm(z: Zona): readonly Servidor[] { return SERVIDORES.filter((s) => this.zonas()[s.id] === z); }
  protected trocarZona(id: string): void {
    this.zonas.update((z) => ({ ...z, [id]: z[id] === 'dmz' ? 'interna' : 'dmz' }));
    this.retorno.set(null);
  }
  protected conferirDmz(): void {
    const z = this.zonas();
    if (z['portal'] !== 'dmz') {
      this.retorno.set({ ok: false, texto: 'O portal recebe gente da internet: se ele for invadido dentro da rede interna, o golpista já está ao lado de todos os outros servidores. Ele vai para a DMZ.' });
      return;
    }
    const exposto = SERVIDORES.find((s) => s.certo === 'interna' && z[s.id] === 'dmz');
    if (exposto) {
      this.retorno.set({ ok: false, texto: `${exposto.oNome} não atende ninguém da internet. Na DMZ, ao lado do portal, ele fica ao alcance de quem invadir o portal. Ele fica na rede interna.` });
      return;
    }
    this.dmzOk.set(true);
    this.retorno.set({ ok: true, texto: 'Invadindo o portal, o golpista só alcança o banco do ERP, e só pela porta 1433, que o firewall vigia. O servidor de arquivos ficou fora de alcance. Se o portal estivesse na rede interna, ele chegaria aos dois sem passar por nenhuma regra.' });
  }
  private readonly alcance = computed(() => alcanceDoInvasor('portal', this.zonas(), PERMITIDOS));
  protected estadoSrv(id: string): string | null {
    if (!this.dmzOk()) return null;
    if (id === 'portal') return 'invadido';
    return this.alcance().includes(id) ? 'limitado' : 'seguro';
  }
  protected marcaSrv(id: string): string {
    const e = this.estadoSrv(id);
    return e === 'invadido' ? '✕ invadido' : e === 'limitado' ? '! só pela porta 1433' : '✓ fora de alcance';
  }

  // ---- log ----
  protected marcaLog(id: string): 'achou' | 'errou' | null {
    if (this.achadas().includes(id)) return 'achou';
    return this.errada() === id ? 'errou' : null;
  }
  protected tocarLog(id: string): void {
    const m = this.missaoLog();
    if (!m || this.achadas().includes(id)) return;
    if (m.alvos.includes(id)) {
      this.errada.set(null);
      this.achadas.update((a) => [...a, id]);
      const faltam = m.alvos.filter((x) => !this.achadas().includes(x)).length;
      if (faltam === 0) this.concluirMissaoLog();
      else this.retorno.set({ ok: true, texto: faltam === 1 ? 'Isso. Falta 1.' : `Isso. Faltam ${faltam}.` });
      return;
    }
    this.errada.set(id);
    this.errosLog.update((n) => n + 1);
    this.retorno.set({ ok: false, texto: this.explicarLog(id) });
  }
  private explicarLog(id: string): string {
    const l = LOG.find((x) => x.id === id)!;
    if (l.origem === '45.83.12.9') return 'Esse endereço tentou uma porta, uma vez só, e foi bloqueado. Acontece o dia todo na internet. Varredura é o mesmo endereço testando várias portas em sequência.';
    if (l.origem.startsWith('192.168.1.') && l.porta === 53) return 'É um computador da empresa perguntando um nome ao DNS, na porta 53, em horário de trabalho. Normal.';
    if (l.porta === 443 && l.origem !== '185.220.101.7') return 'Uma conexão ao portal na porta 443, a do site, em horário comercial. É o uso normal.';
    if (this.indiceLog() === 1 && l.origem === '185.220.101.7') return 'Essa é a varredura da missão anterior. Agora procure um computador da empresa, com endereço 192.168.1., fazendo algo fora do comum.';
    return 'Essa linha não faz parte do que a missão pede. Releia a missão e compare os endereços, os horários e as portas.';
  }
  private concluirMissaoLog(): void {
    const m = this.missaoLog()!;
    this.retorno.set({ ok: true, texto: m.fim });
    this.indiceLog.update((i) => i + 1);
    this.errosLog.set(0);
    if (this.missaoLog()) this.achadas.set([]);
  }
  protected mostrarLog(): void {
    const m = this.missaoLog();
    if (!m) return;
    this.achadas.set([...m.alvos]);
    this.concluirMissaoLog();
  }
}
