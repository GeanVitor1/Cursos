import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import { Icone } from '../../../shared/icone';
import type { PassoGuia } from '../comum/guia';
import { Passos } from '../comum/passos';
import { Aparelho } from './aparelho';
import { type Entrega, type Servidor, entregar, portaValida, socket } from './portas-logica';

/**
 * Cena "rede-portas": o endereço IP leva ao aparelho (o prédio) e a porta leva ao programa lá dentro (a sala).
 *
 * ```yaml
 * visual:
 *   componente: rede-portas
 *   modo: explorar      # explorar (padrão): toque num servidor e nas portas dele
 *                       # montar: desafios em que a pessoa escolhe endereço e porta e envia
 *                       # conversas: animação de três programas do mesmo notebook conversando ao mesmo tempo (socket)
 *   cliente: { nome: Notebook da Ana, ip: 10.0.0.25 }                  # opcional
 *   servidores:                                                         # opcional (há dois servidores padrão)
 *     - id: web
 *       nome: Servidor do portal
 *       ip: 10.0.0.10
 *       portas:
 *         - { numero: 443, servico: Portal da Daten, aberta: true }
 *         - { numero: 3389, servico: Acesso remoto à tela, aberta: false, motivo: "a TI fecha para quem não cuida do servidor" }
 *   desafios:                                                           # montar (opcional)
 *     - { pedido: "A Ana quer abrir o portal.", ip: 10.0.0.10, porta: 443 }
 * ```
 *
 * Exercício (trava o Continuar): montar = cumprir todos os desafios. explorar e conversas não têm exercício.
 */
export interface DadosRedePortas {
  readonly componente?: string;
  readonly modo?: 'explorar' | 'montar' | 'conversas';
  readonly titulo?: string;
  readonly cliente?: { readonly nome?: string; readonly ip?: string };
  readonly servidores?: readonly Servidor[];
  readonly desafios?: readonly { readonly pedido: string; readonly ip: string; readonly porta: number; readonly explicacao?: string }[];
}

const MOTIVO_REMOTO = 'a TI deixa esta porta fechada para quem não cuida do servidor; assim ninguém de fora tenta entrar na tela dele';

const SERVIDORES_PADRAO: readonly Servidor[] = [
  {
    id: 'web', nome: 'Servidor do portal', ip: '10.0.0.10',
    portas: [
      { numero: 80, servico: 'Portal sem cadeado (só redireciona para a 443)', aberta: true },
      { numero: 443, servico: 'Portal da Daten (com cadeado)', aberta: true },
      { numero: 3389, servico: 'Acesso remoto à tela do servidor', aberta: false, motivo: MOTIVO_REMOTO },
    ],
  },
  {
    id: 'banco', nome: 'Servidor de banco', ip: '10.0.0.20',
    portas: [
      { numero: 445, servico: 'Pasta compartilhada de arquivos', aberta: true },
      { numero: 1433, servico: 'SQL Server (o banco de dados)', aberta: true },
      { numero: 3389, servico: 'Acesso remoto à tela do servidor', aberta: false, motivo: MOTIVO_REMOTO },
    ],
  },
];

const DESAFIOS_PADRAO = [
  { pedido: 'A Ana quer abrir o portal da Daten no navegador, com cadeado. Escolha o servidor e a porta do portal e envie.', ip: '10.0.0.10', porta: 443, explicacao: 'O navegador manda o pedido ao servidor do portal, na porta 443, onde o programa do site atende.' },
  { pedido: 'O sistema de vendas precisa ler os pedidos guardados no banco de dados. Para onde vai o pedido dele?', ip: '10.0.0.20', porta: 1433, explicacao: 'O SQL Server mora no servidor de banco e atende na porta 1433.' },
  { pedido: 'Um programa desconhecido tenta abrir a tela do servidor do portal pelo acesso remoto. Mande esse envio e veja o que acontece.', ip: '10.0.0.10', porta: 3389, explicacao: 'A porta existe, mas está fechada: o servidor recusa. Fechar o que não precisa ficar aberto é uma das primeiras proteções de uma rede.' },
];

interface Programa { readonly id: string; readonly nome: string; readonly porta: number; readonly destino: string; readonly destinoPorta: number }

interface PassoConversa {
  readonly texto: string;
  readonly programa?: string;
  readonly servidor?: string;
  readonly porta?: number;
  readonly sentido?: 'ida' | 'volta';
  readonly rotulo?: string;
  readonly tabela?: boolean;
}

@Component({
  selector: 'td-vz-rede-portas',
  imports: [Icone, Aparelho, Passos],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz rp" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        @if (modo() === 'montar') {
          <span class="vz-chip" [class.ok]="fim()">{{ fim() ? 'Todos os desafios cumpridos' : 'Desafio ' + (desafio() + 1) + ' de ' + desafios().length }}</span>
        }
      </div>
      <div class="vz-palco rp-palco">
        <div class="rp-grade" [style.--n]="servidores().length">
          <!-- Quem envia -->
          <div class="rp-cliente">
            <div class="rp-cli-cab">
              <span class="rp-cli-ic"><td-vz-aparelho tipo="notebook" /></span>
              <div><b>{{ cliente().nome }}</b><span class="rp-ip tnum">endereço {{ cliente().ip }}</span></div>
            </div>
            @switch (modo()) {
              @case ('montar') {
                @if (!fim()) {
                  <p class="rp-pedido">{{ desafioAtual()?.pedido }}</p>
                  <div class="rp-campo">
                    <span class="rp-k">Endereço do destino (o prédio)</span>
                    <div class="rp-opcoes rp-op-ip">
                      @for (s of servidores(); track s.id) {
                        <button type="button" class="rp-op tnum" [attr.aria-pressed]="ipEscolhido() === s.ip" (click)="escolherIp(s.ip)">{{ s.ip }}</button>
                      }
                    </div>
                  </div>
                  <div class="rp-campo">
                    <span class="rp-k">Porta (a sala)</span>
                    <div class="rp-opcoes rp-op-porta">
                      @for (n of numerosPorta(); track n) {
                        <button type="button" class="rp-op tnum" [attr.aria-pressed]="portaEscolhida() === n" (click)="escolherPorta(n)">{{ n }}</button>
                      }
                    </div>
                  </div>
                  <div class="rp-enviar">
                    <code class="rp-destino tnum">{{ ipEscolhido() || '?' }}:{{ portaEscolhida() ?? '?' }}</code>
                    @if (acertou()) {
                      <button type="button" class="btn btn-primary btn-sm" (click)="proximo()">Próximo desafio</button>
                    } @else {
                      <button type="button" class="btn btn-primary btn-sm" [disabled]="!ipEscolhido() || portaEscolhida() === null" (click)="enviar()">Enviar</button>
                    }
                  </div>
                } @else {
                  <p class="rp-pedido">Você mandou cada envio para o prédio certo e para a sala certa, e viu uma porta fechada recusar a entrada.</p>
                }
              }
              @case ('conversas') {
                <ul class="rp-progs" aria-label="Programas abertos">
                  @for (p of programas(); track p.id) {
                    <li class="rp-prog" [class.on]="passoConversa().programa === p.id">
                      <span>{{ p.nome }}</span>
                      <code class="tnum">porta {{ p.porta }}</code>
                    </li>
                  }
                </ul>
              }
              @default {
                <p class="rp-pedido">Um envio pela rede leva sempre duas informações: o <b>endereço</b> do aparelho de destino e a <b>porta</b> do programa lá dentro.</p>
              }
            }
          </div>

          <!-- Trilhos e servidores -->
          @for (s of servidores(); track s.id; let i = $index) {
            <div class="rp-trilho" [style.--r]="i + 1" aria-hidden="true" [class.ativo]="!!viagem() && viagem()!.servidor === s.id">
              <span class="rp-fio"></span>
              @for (v of viagemLista(); track v.chave) {
                @if (v.servidor === s.id) {
                  <span class="rp-pac" [attr.data-sentido]="v.sentido" [attr.data-tom]="v.tom">
                    <td-icone [nome]="v.sentido === 'volta' ? 'arrow-left' : 'arrow-right'" [tamanho]="12" />
                    <span class="tnum">{{ v.rotulo }}</span>
                  </span>
                }
              }
            </div>
            <div class="rp-srv" [style.--r]="i + 1" [class.alvo]="servidorAceso() === s.id">
              <button type="button" class="rp-srv-cab" (click)="tocarServidor(s.id)" [attr.aria-pressed]="sel()?.servidor === s.id && sel()?.porta === null">
                <span class="rp-srv-ic"><td-vz-aparelho tipo="servidor" /></span>
                <span class="rp-srv-t"><b>{{ s.nome }}</b><span class="rp-ip tnum">endereço {{ s.ip }}</span></span>
              </button>
              <ul class="rp-portas">
                @for (p of s.portas; track p.numero) {
                  <li>
                    <button type="button" class="rp-porta" [class.fechada]="!p.aberta" [attr.data-porta]="s.id + '-' + p.numero"
                      [class.acesa]="portaAcesa() === s.id + '-' + p.numero" [class.recusou]="portaRecusou() === s.id + '-' + p.numero"
                      [attr.aria-label]="'Porta ' + p.numero + ': ' + p.servico + (p.aberta ? ', aberta' : ', fechada')" (click)="tocarPorta(s.id, p.numero)">
                      <span class="rp-num tnum">{{ p.numero }}</span>
                      <span class="rp-serv">{{ p.servico }}</span>
                      <span class="rp-estado"><td-icone [nome]="p.aberta ? 'lock-open' : 'lock'" [tamanho]="13" />{{ p.aberta ? 'aberta' : 'fechada' }}</span>
                    </button>
                  </li>
                }
              </ul>
            </div>
          }
        </div>

        @if (modo() === 'conversas') {
          @if (passoConversa().tabela) {
            <div class="rp-tabela" aria-label="As três conversas">
              <div class="rp-tab-cab"><span>Programa</span><span>Ponta da Ana</span><span>Ponta do servidor</span></div>
              @for (p of programas(); track p.id) {
                <div class="rp-tab-l"><span>{{ p.nome }}</span><code class="tnum">{{ cliente().ip }}:{{ p.porta }}</code><code class="tnum">{{ p.destino }}:{{ p.destinoPorta }}</code></div>
              }
            </div>
          }
          <td-vz-passos [total]="passosConversa.length" [(atual)]="passo" [legenda]="passoConversa().texto" [intervalo]="5200" />
        } @else if (explica(); as e) {
          <p class="vz-explica" [class.ok]="e.tom === 'ok'" [class.risco]="e.tom === 'risco'" [class.aviso]="e.tom === 'aviso'" aria-live="polite">{{ e.texto }}</p>
        }
      </div>
    </figure>
  `,
  styles: `
    .rp-palco { display: flex; flex-direction: column; gap: 12px; }
    .rp-palco .vz-explica { margin: 0; }
    .rp-palco td-vz-passos { margin: 0 -16px -16px; }
    .rp-grade { display: grid; grid-template-columns: minmax(180px, 1fr) minmax(70px, .55fr) minmax(220px, 1.35fr); grid-template-rows: repeat(var(--n), auto); gap: 10px 0; align-items: center; }
    .rp-cliente { grid-column: 1; grid-row: 1 / span var(--n); align-self: stretch; display: flex; flex-direction: column; gap: 10px; padding: 12px; border-radius: 14px; background: var(--surface); border: 1.5px solid var(--line-strong); }
    .rp-cli-cab, .rp-srv-cab { display: flex; gap: 10px; align-items: center; }
    .rp-cli-cab > div, .rp-srv-t { display: flex; flex-direction: column; font-size: var(--t-14); line-height: 1.3; min-width: 0; }
    .rp-cli-ic, .rp-srv-ic { width: 40px; height: 40px; flex: none; color: var(--ink-2); }
    .rp-ip { font-size: var(--t-12); color: var(--ink-3); font-family: var(--f-mono); }
    .rp-pedido { margin: 0; font-size: var(--t-14); line-height: 1.5; color: var(--ink); }
    .rp-campo { display: flex; flex-direction: column; gap: 5px; }
    .rp-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--ink-3); }
    .rp-opcoes { display: flex; flex-wrap: wrap; gap: 6px; }
    .rp-op { font-family: var(--f-mono); font-size: 13px; padding: 5px 10px; border-radius: 8px; border: 1.5px solid var(--line-strong); background: var(--surface); color: var(--ink); cursor: pointer; }
    .rp-op[aria-pressed="true"] { border-color: var(--accent); background: var(--accent-soft); color: var(--accent-ink); font-weight: 700; }
    .rp-op:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    .rp-enviar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: auto; }
    .rp-destino { font-family: var(--f-mono); font-size: 15px; font-weight: 700; padding: 4px 10px; border-radius: 8px; background: var(--surface-2); }
    .rp-progs { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
    .rp-prog { display: flex; justify-content: space-between; gap: 8px; align-items: center; padding: 6px 9px; border-radius: 9px; background: var(--surface-2); font-size: var(--t-13); transition: background var(--dur), box-shadow var(--dur); }
    .rp-prog code { font-family: var(--f-mono); font-size: 12px; color: var(--ink-2); white-space: nowrap; }
    .rp-prog.on { background: var(--accent-soft); box-shadow: inset 0 0 0 1.5px var(--accent); }
    .rp-prog.on code { color: var(--accent-ink); font-weight: 700; }

    .rp-trilho { grid-column: 2; grid-row: var(--r); position: relative; height: 56px; }
    .rp-fio { position: absolute; left: 0; right: 0; top: 50%; border-top: 2.5px solid var(--line-strong); }
    .rp-trilho.ativo .rp-fio { border-top-color: var(--accent); border-top-style: dashed; }
    .rp-pac {
      position: absolute; top: 50%; display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px; border-radius: 999px; white-space: nowrap;
      font-family: var(--f-mono); font-size: 11.5px; font-weight: 700; background: var(--surface); color: var(--ink); border: 1.5px solid var(--accent);
      box-shadow: var(--shadow-2); z-index: 2; transform: translate(-50%, -50%);
      animation: rp-ida 2s var(--ease) both;
    }
    .rp-pac[data-sentido="volta"] { animation-name: rp-volta; border-color: var(--ok); }
    .rp-pac[data-tom="risco"] { border-color: var(--risk); color: var(--risk-ink); }
    @keyframes rp-ida { from { left: 0; transform: translate(0, -50%); opacity: 0; } 15% { opacity: 1; } to { left: 100%; transform: translate(-100%, -50%); opacity: 1; } }
    @keyframes rp-volta { from { left: 100%; transform: translate(-100%, -50%); opacity: 0; } 15% { opacity: 1; } to { left: 0; transform: translate(0, -50%); opacity: 1; } }

    .rp-srv { grid-column: 3; grid-row: var(--r); display: flex; flex-direction: column; gap: 8px; padding: 10px; border-radius: 14px; background: var(--surface); border: 1.5px solid var(--line-strong); transition: border-color var(--dur), box-shadow var(--dur); }
    .rp-srv.alvo { border-color: var(--accent); box-shadow: 0 0 0 4px var(--accent-soft); }
    .rp-srv-cab { background: none; border: 0; padding: 0; font: inherit; color: inherit; text-align: left; cursor: pointer; border-radius: 8px; }
    .rp-srv-cab:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .rp-portas { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 5px; }
    .rp-porta {
      width: 100%; display: grid; grid-template-columns: 52px minmax(0, 1fr) auto; gap: 8px; align-items: center; text-align: left;
      padding: 5px 8px; border-radius: 9px; border: 1.5px solid var(--line); background: var(--surface-2); font: inherit; color: var(--ink); cursor: pointer;
      transition: border-color var(--dur), background var(--dur);
    }
    .rp-porta:hover, .rp-porta:focus-visible { border-color: var(--accent); outline: none; }
    .rp-num { font-family: var(--f-mono); font-weight: 700; font-size: 14px; text-align: center; padding: 2px 0; border-radius: 6px; background: var(--surface); border: 1px solid var(--line-strong); }
    .rp-serv { font-size: var(--t-13); line-height: 1.3; }
    .rp-estado { display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; font-weight: 600; color: var(--ok-ink); }
    .rp-porta.fechada .rp-estado { color: var(--risk-ink); }
    .rp-porta.fechada .rp-num { border-style: dashed; color: var(--ink-3); }
    .rp-porta.acesa { border-color: var(--ok); background: var(--ok-soft); animation: vz-quente 2.2s ease-in-out 1; }
    .rp-porta.recusou { border-color: var(--risk); background: var(--risk-soft); animation: rp-nao .5s 1.9s both; }
    @keyframes rp-nao { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }

    .rp-tabela { display: flex; flex-direction: column; gap: 4px; padding: 10px 12px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); font-size: var(--t-13); overflow-x: auto; animation: vz-surge var(--dur-slow) var(--ease); }
    .rp-tab-cab, .rp-tab-l { display: grid; grid-template-columns: minmax(150px, 1.3fr) 1fr 1fr; gap: 10px; min-width: 460px; }
    .rp-tab-cab { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--ink-3); }
    .rp-tab-l code { font-family: var(--f-mono); color: var(--accent-ink); font-weight: 600; }

    @media (max-width: 640px) {
      .rp-grade { grid-template-columns: 1fr; gap: 0; }
      .rp-cliente, .rp-trilho, .rp-srv { grid-column: 1; grid-row: auto; }
      .rp-trilho { height: 64px; }
      .rp-fio { left: 50%; right: auto; top: 0; bottom: 0; border-top: 0; border-left: 2.5px solid var(--line-strong); }
      .rp-trilho.ativo .rp-fio { border-left-color: var(--accent); border-left-style: dashed; }
      .rp-pac { left: 50%; animation-name: rp-ida-v; }
      .rp-pac[data-sentido="volta"] { animation-name: rp-volta-v; }
      @keyframes rp-ida-v { from { top: 0; transform: translate(-50%, 0); opacity: 0; } 15% { opacity: 1; } to { top: 100%; transform: translate(-50%, -100%); opacity: 1; } }
      @keyframes rp-volta-v { from { top: 100%; transform: translate(-50%, -100%); opacity: 0; } 15% { opacity: 1; } to { top: 0; transform: translate(-50%, 0); opacity: 1; } }
      .rp-porta { grid-template-columns: 46px minmax(0, 1fr); }
      .rp-estado { grid-column: 2; }
    }
    @media (prefers-reduced-motion: reduce) {
      .rp-pac { animation-duration: .01s; }
    }
  `,
})
export default class RedePortas {
  readonly dados = input.required<DadosRedePortas>();

  protected readonly modo = computed(() => {
    const m = this.dados()?.modo;
    return m === 'montar' || m === 'conversas' ? m : 'explorar';
  });
  protected readonly titulo = computed(() => texto(this.dados()?.titulo) || ({
    explorar: 'Endereço leva ao prédio, porta leva à sala', montar: 'Para onde vai este envio?', conversas: 'Três conversas no mesmo notebook',
  } as const)[this.modo()]);

  protected readonly cliente = computed(() => ({
    nome: texto(this.dados()?.cliente?.nome) || 'Notebook da Ana',
    ip: texto(this.dados()?.cliente?.ip) || '10.0.0.25',
  }));

  protected readonly servidores = computed<readonly Servidor[]>(() => {
    const s = Array.isArray(this.dados()?.servidores) ? this.dados().servidores! : [];
    const v = s.filter((x) => x && texto(x.ip) && Array.isArray(x.portas))
      .map((x, i) => ({
        id: texto(x.id) || `s${i}`, nome: texto(x.nome) || `Servidor ${i + 1}`, ip: texto(x.ip),
        portas: x.portas.filter((p) => p && portaValida(Number(p.numero))).map((p) => ({ numero: Number(p.numero), servico: texto(p.servico), aberta: p.aberta !== false, motivo: texto(p.motivo) })),
      }));
    return v.length ? v.slice(0, 3) : SERVIDORES_PADRAO;
  });
  protected readonly numerosPorta = computed(() => [...new Set(this.servidores().flatMap((s) => s.portas.map((p) => p.numero)))].sort((a, b) => a - b));

  // ---- explorar ----
  protected readonly sel = signal<{ servidor: string; porta: number | null } | null>(null);

  // ---- montar ----
  protected readonly desafios = computed(() => {
    const d = Array.isArray(this.dados()?.desafios) ? this.dados().desafios! : [];
    const v = d.filter((x) => x && texto(x.pedido) && this.servidores().some((s) => s.ip === texto(x.ip)) && portaValida(Number(x.porta)))
      .map((x) => ({ pedido: texto(x.pedido), ip: texto(x.ip), porta: Number(x.porta), explicacao: texto(x.explicacao) }));
    return v.length ? v : DESAFIOS_PADRAO;
  });
  protected readonly desafio = signal(0);
  protected readonly ipEscolhido = signal('');
  protected readonly portaEscolhida = signal<number | null>(null);
  private readonly envio = signal<{ entrega: Entrega; seq: number } | null>(null);
  private seq = 0;
  protected readonly desafioAtual = computed(() => this.desafios()[this.desafio()] ?? null);
  protected readonly fim = computed(() => this.desafio() >= this.desafios().length);
  protected readonly acertou = computed(() => {
    const e = this.envio()?.entrega;
    const d = this.desafioAtual();
    return !!e && !!d && e.tipo !== 'sem-destino' && e.servidor.ip === d.ip && (e.tipo === 'ninguem' ? e.numero : e.porta.numero) === d.porta;
  });

  // ---- conversas ----
  protected readonly passo = signal(0);
  protected readonly programas = computed<readonly Programa[]>(() => {
    const [web, banco] = [this.servidores()[0], this.servidores()[1] ?? this.servidores()[0]];
    const pWeb = web.portas.find((p) => p.numero === 443 && p.aberta) ?? web.portas.find((p) => p.aberta) ?? web.portas[0];
    const pBanco = banco.portas.find((p) => p.numero === 1433 && p.aberta) ?? banco.portas.find((p) => p.aberta) ?? banco.portas[0];
    return [
      { id: 'aba1', nome: 'Navegador, aba 1 (portal)', porta: 51022, destino: web.ip, destinoPorta: pWeb.numero },
      { id: 'vendas', nome: 'Sistema de vendas', porta: 51023, destino: banco.ip, destinoPorta: pBanco.numero },
      { id: 'aba2', nome: 'Navegador, aba 2 (portal)', porta: 51024, destino: web.ip, destinoPorta: pWeb.numero },
    ];
  });
  protected get passosConversa(): readonly PassoConversa[] { return this.roteiroConversa(); }
  private readonly roteiroConversa = computed<readonly PassoConversa[]>(() => {
    const [a1, vd, a2] = this.programas();
    const ip = this.cliente().ip;
    const web = this.servidores()[0];
    const banco = this.servidores()[1] ?? web;
    return [
      { texto: `Três programas estão abertos no notebook da Ana, que tem um endereço só, o ${ip}. Para não misturar as conversas, o computador dá a cada programa uma porta própria, escolhida na hora, como um restaurante que numera as mesas para o garçom não errar o prato.` },
      { texto: `A aba 1 pede a página do portal. O envio sai do endereço da Ana pela porta ${a1.porta} e vai para ${a1.destino}, na porta ${a1.destinoPorta}, onde o programa do site atende. De um lado fica quem pede, e do outro, quem atende.`, programa: 'aba1', servidor: web.id, porta: a1.destinoPorta, sentido: 'ida', rotulo: `${a1.porta} → ${a1.destinoPorta}` },
      { texto: `Agora o sistema de vendas pede os pedidos ao banco. O envio sai pela porta ${vd.porta} e vai para ${vd.destino}, na porta ${vd.destinoPorta}. É outro servidor e outra porta, porque agora quem atende é o programa do banco.`, programa: 'vendas', servidor: banco.id, porta: vd.destinoPorta, sentido: 'ida', rotulo: `${vd.porta} → ${vd.destinoPorta}` },
      { texto: `A aba 2 também pede uma página ao portal, no mesmo servidor e na mesma porta que a aba 1. O que diferencia as duas conversas é a porta do lado da Ana, a ${a2.porta}, e não a ${a1.porta}, e é por ela que as respostas vão se separar.`, programa: 'aba2', servidor: web.id, porta: a2.destinoPorta, sentido: 'ida', rotulo: `${a2.porta} → ${a2.destinoPorta}` },
      { texto: `O portal responde à aba 2. Como a resposta vem endereçada à porta ${a2.porta} da Ana, o notebook entrega essa resposta na aba 2, e não na aba 1, como o garçom que confere o número da mesa antes de servir.`, programa: 'aba2', servidor: web.id, porta: a2.destinoPorta, sentido: 'volta', rotulo: `${a2.destinoPorta} → ${a2.porta}` },
      { texto: 'Cada ponta de uma conversa é um endereço mais uma porta, e esse par tem nome: socket. Uma conversa é identificada pelos dois sockets, o de quem pede e o de quem atende, e por isso nunca se confunde com outra.', tabela: true },
    ];
  });
  protected readonly passoConversa = computed<PassoConversa>(() => this.roteiroConversa()[Math.min(this.passo(), this.roteiroConversa().length - 1)]);

  // ---- o que a cena mostra agora ----
  protected readonly viagem = computed(() => {
    if (this.modo() === 'conversas') {
      const p = this.passoConversa();
      return p.servidor ? { servidor: p.servidor, sentido: p.sentido ?? 'ida', rotulo: p.rotulo ?? '', tom: 'normal', chave: this.passo() } : null;
    }
    const e = this.envio();
    if (this.modo() !== 'montar' || !e || e.entrega.tipo === 'sem-destino') return null;
    const n = e.entrega.tipo === 'ninguem' ? e.entrega.numero : e.entrega.porta.numero;
    return { servidor: e.entrega.servidor.id, sentido: 'ida' as const, rotulo: socket(e.entrega.servidor.ip, n), tom: e.entrega.tipo === 'atendido' ? 'normal' : 'risco', chave: e.seq };
  });
  protected readonly viagemLista = computed(() => { const v = this.viagem(); return v ? [{ ...v, chave: v.servidor + '-' + v.chave }] : []; });
  protected readonly servidorAceso = computed(() => {
    if (this.modo() === 'explorar') return this.sel()?.servidor ?? null;
    return this.viagem()?.servidor ?? null;
  });
  protected readonly portaAcesa = computed(() => {
    if (this.modo() === 'explorar') {
      const s = this.sel();
      return s && s.porta !== null ? `${s.servidor}-${s.porta}` : null;
    }
    if (this.modo() === 'conversas') {
      const p = this.passoConversa();
      return p.servidor ? `${p.servidor}-${p.porta}` : null;
    }
    const e = this.envio()?.entrega;
    return e?.tipo === 'atendido' ? `${e.servidor.id}-${e.porta.numero}` : null;
  });
  protected readonly portaRecusou = computed(() => {
    const e = this.envio()?.entrega;
    return this.modo() === 'montar' && e?.tipo === 'fechada' ? `${e.servidor.id}-${e.porta.numero}` : null;
  });

  protected readonly explica = computed<{ texto: string; tom: string } | null>(() => {
    if (this.modo() === 'explorar') {
      const s = this.sel();
      if (!s) return { tom: '', texto: 'Toque no nome de um servidor para ver o endereço dele. Depois toque nas portas: cada número leva a um programa diferente dentro do mesmo aparelho.' };
      const srv = this.servidores().find((x) => x.id === s.servidor)!;
      if (s.porta === null) {
        return { tom: '', texto: `O endereço ${srv.ip} identifica o ${srv.nome.toLowerCase()} na rede, como o número de um prédio na rua. Mas dentro dele há vários programas atendendo ao mesmo tempo: as portas dizem qual.` };
      }
      const p = srv.portas.find((x) => x.numero === s.porta)!;
      return p.aberta
        ? { tom: 'ok', texto: `${srv.ip}:${p.numero}: no ${srv.nome.toLowerCase()}, a porta ${p.numero} leva a: ${p.servico}. Tudo que chega com esse número vai para esse programa.` }
        : { tom: 'risco', texto: `${srv.ip}:${p.numero}: ${p.servico}. Esta porta está fechada: ${p.motivo || 'o servidor recusa o que chega por ela'}.` };
    }
    if (this.modo() !== 'montar') return null;
    if (this.fim()) return { tom: 'ok', texto: 'Endereço escolhe o aparelho; porta escolhe o programa. Com os dois certos, o envio chega a quem deve. Porta fechada, ninguém entra, mesmo com o endereço certo.' };
    const e = this.envio()?.entrega;
    const d = this.desafioAtual()!;
    if (!e) return { tom: '', texto: 'Escolha o endereço (qual servidor) e a porta (qual programa dentro dele), e toque em Enviar.' };
    if (e.tipo === 'sem-destino') return { tom: 'risco', texto: 'Nenhum aparelho tem esse endereço nesta rede.' };
    if (this.acertou()) {
      return e.tipo === 'fechada'
        ? { tom: 'ok', texto: `Isso. O envio chegou ao ${e.servidor.nome.toLowerCase()}, mas a porta ${e.porta.numero} está fechada e o servidor recusou. ${d.explicacao}` }
        : { tom: 'ok', texto: `Chegou: ${e.servidor.ip} é o ${e.servidor.nome.toLowerCase()} e, na porta ${e.tipo === 'atendido' ? e.porta.numero : e.numero}, quem atende é ${e.tipo === 'atendido' ? e.porta.servico : 'ninguém'}. ${d.explicacao}` };
    }
    if (e.servidor.ip !== d.ip) {
      return { tom: 'risco', texto: `O envio foi para ${e.servidor.ip}, que é o ${e.servidor.nome.toLowerCase()}: prédio errado para este pedido. Veja em qual servidor está o programa que você procura e troque o endereço.` };
    }
    if (e.tipo === 'ninguem') {
      return { tom: 'aviso', texto: `Prédio certo, mas no ${e.servidor.nome.toLowerCase()} nenhum programa atende na porta ${e.numero}. É como bater numa sala vazia: o servidor responde que ali não tem ninguém. Escolha a porta do programa certo.` };
    }
    if (e.tipo === 'fechada') {
      return { tom: 'risco', texto: `A porta ${e.porta.numero} do ${e.servidor.nome.toLowerCase()} está fechada, e o servidor recusou. Não é esta a porta do pedido: procure a do programa certo.` };
    }
    return { tom: 'aviso', texto: `Chegou ao prédio certo, mas na porta ${e.porta.numero} quem atende é: ${e.porta.servico}. Programa errado para este pedido. Troque a porta.` };
  });

  // ---- tutorial e exercício ----
  readonly exercicioConcluido = computed<boolean | null>(() => (this.modo() === 'montar' ? this.fim() : null));

  readonly passosGuia = computed<readonly PassoGuia[]>(() => {
    const srv = this.servidores();
    switch (this.modo()) {
      case 'montar': {
        const d = this.desafios()[0];
        return [
          { alvo: '.rp-pedido', texto: 'Cada desafio é um pedido de alguém da rede. Você vai dizer para onde ele vai: qual servidor (o endereço) e qual programa lá dentro (a porta).' },
          { alvo: '.rp-srv', texto: `Antes de escolher, olhe os servidores à direita: cada um tem um endereço e uma lista de portas, cada porta com o programa que atende nela.` },
          { alvo: '.rp-op-ip .rp-op', clicar: true, texto: `Vamos resolver o primeiro juntos. O portal mora no servidor do portal, endereço ${d.ip}. Toque nesse endereço.` },
          { alvo: `.rp-op-porta .rp-op:nth-child(${this.numerosPorta().indexOf(d.porta) + 1})`, clicar: true, texto: `Dentro dele, o portal com cadeado atende na porta ${d.porta}. Toque na ${d.porta}.` },
          { alvo: '.rp-enviar .btn-primary', clicar: true, texto: 'O destino ficou completo: endereço e porta. Envie e acompanhe o envio indo até a sala certa.' },
          { alvo: '.vz-explica', texto: 'Aqui você lê o que aconteceu e por quê. Toque em Próximo desafio e resolva os outros sozinho; se errar, a cena conta onde o envio foi parar.' },
        ];
      }
      case 'conversas':
        return [
          { alvo: '.rp-progs', texto: `No notebook da Ana há três programas abertos. Repare no número ao lado de cada um: é a porta que o computador deu a ele, do lado da Ana.` },
          { alvo: '.vz-bt-play', clicar: true, texto: 'Toque no play e acompanhe cada envio saindo de um programa e indo para um servidor. Observe os dois números no envio: a porta de saída e a de chegada.' },
          { alvo: '.vz-narracao', texto: 'A narração explica cada passo. Preste atenção no passo da resposta: é a porta do lado da Ana que diz para qual aba ela vai.' },
        ];
      default:
        return [
          { alvo: '.rp-srv-cab', clicar: true, texto: `À direita há dois servidores. Toque no nome do primeiro: ele tem um endereço, ${srv[0].ip}, que é como o número do prédio na rua.` },
          { alvo: '.rp-porta', clicar: true, texto: 'Dentro do mesmo servidor, cada programa atende numa porta com número. Toque nesta porta e veja qual programa responde nela.' },
          { alvo: '.rp-porta.fechada', texto: 'Repare nesta porta com cadeado fechado: ela existe, mas o servidor recusa o que chega por ela. Toque nela e nas outras para comparar.' },
        ];
    }
  });
  readonly chaveGuia = computed(() => 'rede-portas:' + this.modo());

  constructor() {
    effect(() => {
      this.dados();
      untracked(() => {
        this.sel.set(null);
        this.desafio.set(0);
        this.limparEnvio();
        this.passo.set(0);
      });
    });
  }

  protected tocarServidor(id: string): void {
    if (this.modo() === 'explorar') this.sel.set({ servidor: id, porta: null });
  }

  protected tocarPorta(servidor: string, porta: number): void {
    if (this.modo() === 'explorar') {
      this.sel.set({ servidor, porta });
      return;
    }
    if (this.modo() === 'montar' && !this.fim() && !this.acertou()) {
      const s = this.servidores().find((x) => x.id === servidor);
      if (s) {
        this.ipEscolhido.set(s.ip);
        this.portaEscolhida.set(porta);
        this.envio.set(null);
      }
    }
  }

  protected escolherIp(ip: string): void {
    if (this.acertou()) return;
    this.ipEscolhido.set(ip);
    this.envio.set(null);
  }

  protected escolherPorta(n: number): void {
    if (this.acertou()) return;
    this.portaEscolhida.set(n);
    this.envio.set(null);
  }

  protected enviar(): void {
    const n = this.portaEscolhida();
    if (!this.ipEscolhido() || n === null) return;
    this.envio.set({ entrega: entregar(this.servidores(), this.ipEscolhido(), n), seq: ++this.seq });
  }

  protected proximo(): void {
    this.desafio.update((i) => i + 1);
    this.limparEnvio();
  }

  private limparEnvio(): void {
    this.ipEscolhido.set('');
    this.portaEscolhida.set(null);
    this.envio.set(null);
  }
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}
