import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import type { PassoGuia } from '../comum/guia';
import {
  PESOS, abreviarIpv6, bitsDoOcteto, faixaDaRede, lerIpv4, lerIpv6, maiorSequenciaDeZeros, mesmaRede, prefixoParaHosts, semZerosAEsquerda, tipoDoIp,
} from './ip-logica';

/**
 * Cena "rede-ip": o endereço IP por dentro.
 *
 * ```yaml
 * visual:
 *   componente: rede-ip
 *   modo: bits          # bits (padrão): os quatro números do IPv4 e os 8 bits de cada um; toque nos bits
 *                       # mascara: arraste o prefixo (/8 a /30) e veja a parte da rede, a dos aparelhos e a faixa
 *                       # mesma-rede: quem envia decide se entrega direto ou manda para o gateway
 *                       # privado: classifique endereços em privado ou público
 *                       # ipv6: abrevie endereços IPv6 com as duas regras
 *   ip: 192.168.1.25    # bits, mascara (opcional)
 *   prefixo: 24         # mascara (opcional, começo do controle)
 *   missoes:            # bits: [{ alvo: 10, grupo: 1 }]   mascara: [{ texto: "...", precisa: 500 }]   (opcional)
 *   casos:              # mesma-rede: [{ origem: 192.168.1.25/24, destino: 192.168.2.10, nome: "a impressora do 2º andar" }]
 *                       # privado: [192.168.0.10, 200.150.10.8]
 *   enderecos: []       # ipv6 (opcional): endereços completos para abreviar
 * ```
 *
 * Exercício (trava o Continuar): bits e mascara com missões, mesma-rede, privado e ipv6.
 */
export interface DadosRedeIp {
  readonly componente?: string;
  readonly titulo?: string;
  readonly modo?: Modo;
  readonly ip?: string;
  readonly prefixo?: number;
  readonly missoes?: readonly { readonly alvo?: number; readonly grupo?: number; readonly texto?: string; readonly precisa?: number }[];
  readonly casos?: readonly (string | { readonly origem?: string; readonly destino?: string; readonly nome?: string })[];
  readonly enderecos?: readonly string[];
}

type Modo = 'bits' | 'mascara' | 'mesma-rede' | 'privado' | 'ipv6';

const MISSOES_BITS = [{ alvo: 10, grupo: 1 }, { alvo: 172, grupo: 1 }, { alvo: 255, grupo: 4 }];
const MISSOES_MASCARA = [
  { texto: 'A rede do escritório vai crescer para 500 aparelhos. Escolha o tamanho em que eles cabem sem sobrar demais.', precisa: 500 },
  { texto: 'A sala de treinamento terá até 60 aparelhos. Escolha a menor rede em que eles cabem.', precisa: 60 },
  { texto: 'A ligação entre dois roteadores só precisa de 2 endereços. Escolha a menor rede possível.', precisa: 2 },
];
const CASOS_MESMA = [
  { origem: '192.168.1.25/24', destino: '192.168.1.200', nome: 'a impressora da sala' },
  { origem: '192.168.1.25/24', destino: '192.168.2.10', nome: 'o servidor do 2º andar' },
  { origem: '192.168.1.25/24', destino: '8.8.8.8', nome: 'um servidor na internet' },
  { origem: '10.0.5.20/16', destino: '10.0.200.3', nome: 'o servidor de arquivos' },
  { origem: '192.168.1.25/26', destino: '192.168.1.100', nome: 'o computador do Bruno' },
];
const CASOS_PRIVADO = ['192.168.0.10', '200.150.10.8', '10.20.30.40', '172.20.1.5', '8.8.8.8', '172.32.0.1'];
const ENDERECOS_V6 = ['2001:0db8:0000:0000:0000:ff00:0042:8329', '2001:0db8:0000:0000:0001:0000:0000:0000'];

interface CasoMesma { readonly ip: readonly number[]; readonly prefixo: number; readonly destino: readonly number[]; readonly nome: string }

@Component({
  selector: 'td-vz-rede-ip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz ri" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        @if (chip(); as c) { <span class="vz-chip" [class.ok]="c.ok">{{ c.texto }}</span> }
      </div>
      <div class="vz-palco ri-palco">
        @switch (modo()) {
          @case ('bits') {
            @if (missaoBits(); as m) {
              <div class="ri-missao" aria-live="polite"><span class="ri-k">Missão {{ idxBits() + 1 }}</span><p>Monte o número <b class="tnum">{{ m.alvo }}</b> no {{ m.grupo }}º grupo, ligando e desligando os bits.</p></div>
            } @else if (temMissoesBits() && fimBits()) {
              <div class="ri-missao ok"><span class="ri-k">Pronto</span><p>Cada bit ligado soma o seu peso. 8 bits vão de 0 (todos desligados) a 255 (todos ligados): por isso nenhum número do IPv4 passa de 255.</p></div>
            }
            <div class="ri-end" role="group" aria-label="Endereço IP: toque num número para abrir os bits dele">
              @for (o of octetos(); track $index; let i = $index) {
                @if (i) { <span class="ri-ponto">.</span> }
                <button type="button" class="ri-oct tnum" [class.sel]="grupo() === i" [attr.aria-pressed]="grupo() === i" [disabled]="temMissoesBits()" (click)="grupo.set(i)">{{ o }}</button>
              }
            </div>
            <div class="ri-bits" role="group" [attr.aria-label]="'Bits do ' + (grupo() + 1) + 'º número'">
              @for (b of bitsGrupo(); track $index; let i = $index) {
                <button type="button" class="ri-bit" data-acao [class.on]="b" [attr.aria-pressed]="!!b" [attr.aria-label]="'Bit de peso ' + pesos[i] + (b ? ', ligado' : ', desligado')" (click)="virar(i)">
                  <span class="ri-peso tnum">{{ pesos[i] }}</span><b class="tnum">{{ b }}</b>
                </button>
              }
            </div>
            <p class="ri-soma tnum" aria-live="polite">{{ somaTexto() }}</p>
            @if (retornoBits(); as r) { <p class="vz-explica ok">{{ r }}</p> }
          }

          @case ('mascara') {
            @if (missaoMasc(); as m) {
              <div class="ri-missao" [class.ok]="mascCerta()" aria-live="polite">
                <span class="ri-k">{{ mascCerta() ? 'Missão cumprida' : 'Missão ' + (idxMasc() + 1) }}</span>
                <p>{{ m.texto }}</p>
                @if (mascCerta()) {
                  <p class="ri-sub">/{{ prefixo() }} dá {{ faixa().utilizaveis }} endereços para aparelhos: cabem os {{ m.precisa }}, e um bit a mais para a rede já não caberia.</p>
                  <button type="button" class="btn btn-primary btn-sm" (click)="proximaMasc()">{{ idxMasc() + 1 < missoesMasc().length ? 'Próxima missão' : 'Concluir' }}</button>
                } @else if (dicaMasc()) { <p class="ri-sub aviso">{{ dicaMasc() }}</p> }
              </div>
            } @else if (temMissoesMasc()) {
              <div class="ri-missao ok"><span class="ri-k">Pronto</span><p>Quanto maior o prefixo, mais bits ficam para a rede e menos para os aparelhos: cada bit a mais divide a rede ao meio.</p></div>
            }
            <div class="ri-tira" role="img" [attr.aria-label]="'Endereço ' + ipTexto() + ' com prefixo /' + prefixo() + ': ' + prefixo() + ' bits de rede e ' + (32 - prefixo()) + ' de aparelhos.'">
              <div class="ri-tira-linha"><span class="ri-tira-k">Endereço</span>
                <div class="ri-32">
                  @for (g of bits32(); track $index; let gi = $index) {
                    <span class="ri-g">
                      @for (b of g; track $index; let bi = $index) { <i class="tnum" [class.rede]="gi * 8 + bi < prefixo()">{{ b }}</i> }
                    </span>
                  }
                </div>
              </div>
              <div class="ri-tira-linha"><span class="ri-tira-k">Máscara</span>
                <div class="ri-32">
                  @for (g of [0, 1, 2, 3]; track g) {
                    <span class="ri-g">
                      @for (bi of [0, 1, 2, 3, 4, 5, 6, 7]; track bi) { <i class="tnum m" [class.rede]="g * 8 + bi < prefixo()">{{ g * 8 + bi < prefixo() ? 1 : 0 }}</i> }
                    </span>
                  }
                </div>
              </div>
              <div class="ri-leg"><span><i class="rede"></i>parte da rede ({{ prefixo() }} bits)</span><span><i></i>parte dos aparelhos ({{ 32 - prefixo() }} bits)</span></div>
            </div>
            <label class="ri-ctl">
              <span>Prefixo <b class="tnum">/{{ prefixo() }}</b> · máscara <b class="tnum">{{ faixa().mascara }}</b></span>
              <input type="range" min="8" max="30" step="1" [value]="prefixo()" (input)="prefixo.set(num($event))" aria-label="Prefixo" />
            </label>
            <dl class="ri-faixa">
              <div><dt>Endereço da rede</dt><dd class="tnum">{{ faixa().rede }}</dd></div>
              <div><dt>Primeiro aparelho</dt><dd class="tnum">{{ faixa().primeiro }}</dd></div>
              <div><dt>Último aparelho</dt><dd class="tnum">{{ faixa().ultimo }}</dd></div>
              <div><dt>Broadcast (todos)</dt><dd class="tnum">{{ faixa().broadcast }}</dd></div>
              <div class="destaque"><dt>Aparelhos possíveis</dt><dd class="tnum">{{ faixa().utilizaveis.toLocaleString('pt-BR') }}</dd></div>
            </dl>
          }

          @case ('mesma-rede') {
            @if (casoMesma(); as c) {
              <div class="ri-cena-mr">
                <div class="ri-mr-ponta"><span class="ri-k">Quem envia</span><b class="tnum">{{ ipStr(c.ip) }}/{{ c.prefixo }}</b>
                  <span class="ri-sub">rede de {{ faixaCaso().primeiro }} a {{ faixaCaso().ultimo }}</span></div>
                <span class="ri-mr-seta" aria-hidden="true">→</span>
                <div class="ri-mr-ponta"><span class="ri-k">Destino: {{ c.nome }}</span><b class="tnum">{{ ipStr(c.destino) }}</b></div>
              </div>
              <div class="ri-ops">
                <button type="button" class="ri-op" data-op="direto" [class.errado]="erroMr() === 'direto'" (click)="responderMr(true)"><b>Mesma rede</b><span>entrega direto</span></button>
                <button type="button" class="ri-op" data-op="gateway" [class.errado]="erroMr() === 'gateway'" (click)="responderMr(false)"><b>Outra rede</b><span>manda para o gateway</span></button>
              </div>
            } @else {
              <div class="ri-missao ok"><span class="ri-k">Pronto</span><p>Quem envia aplica a própria máscara: se o destino cai dentro da sua faixa, entrega direto; se não, manda para o gateway, o roteador da rede.</p></div>
            }
            @if (retornoMr(); as r) { <p class="vz-explica" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p> }
          }

          @case ('privado') {
            <div class="ri-ref">
              <span class="ri-k">Faixas privadas (só dentro de uma rede)</span>
              <ul><li class="tnum">10.0.0.0 a 10.255.255.255</li><li class="tnum">172.16.0.0 a 172.31.255.255</li><li class="tnum">192.168.0.0 a 192.168.255.255</li></ul>
            </div>
            @if (casoPriv(); as ip) {
              <div class="ri-grande tnum" aria-live="polite">{{ ip }}</div>
              <div class="ri-ops">
                <button type="button" class="ri-op" data-op="privado" [class.errado]="erroPriv() === 'privado'" (click)="responderPriv('privado')"><b>Privado</b><span>só dentro de uma rede</span></button>
                <button type="button" class="ri-op" data-op="publico" [class.errado]="erroPriv() === 'publico'" (click)="responderPriv('publico')"><b>Público</b><span>anda na internet</span></button>
              </div>
            } @else {
              <div class="ri-missao ok"><span class="ri-k">Pronto</span><p>Endereços privados se repetem em milhões de redes e não andam na internet. Para sair, o roteador troca o privado pelo público da empresa.</p></div>
            }
            @if (retornoPriv(); as r) { <p class="vz-explica" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p> }
          }

          @case ('ipv6') {
            @if (grupos6(); as g) {
              <div class="ri-v6" role="group" aria-label="Endereço IPv6 em 8 grupos">
                @if (!colapsado()) {
                  @for (x of gruposVista(); track $index; let i = $index) {
                    @if (i) { <span class="ri-dp">:</span> }
                    <button type="button" class="ri-g6 tnum" [class.int]="i >= 4" [class.zero]="zerosTirados() && x === '0'" [class.errado]="erro6() === i"
                      [disabled]="!zerosTirados() || x !== '0'" (click)="tocarZero(i)">{{ x }}</button>
                  }
                } @else {
                  <span class="ri-v6-final tnum">{{ final6() }}</span>
                }
              </div>
              <div class="ri-leg"><span><i class="rede"></i>prefixo da rede (64 bits)</span><span><i class="int"></i>identificação do aparelho (64 bits)</span></div>
              <div class="ri-v6-acoes">
                @if (!zerosTirados()) {
                  <button type="button" class="btn btn-primary btn-sm" data-acao (click)="zerosTirados.set(true)">Regra 1: tirar os zeros à esquerda</button>
                } @else if (!colapsado()) {
                  <p class="ri-sub">Regra 2: toque no primeiro grupo da sequência de zeros que vai virar "::". Só pode haver um "::" no endereço.</p>
                } @else {
                  <button type="button" class="btn btn-primary btn-sm" (click)="proximo6()">{{ idx6() + 1 < enderecos6().length ? 'Próximo endereço' : 'Concluir' }}</button>
                }
              </div>
            } @else {
              <div class="ri-missao ok"><span class="ri-k">Pronto</span><p>Regra 1: tire os zeros à esquerda de cada grupo. Regra 2: troque uma sequência de grupos zerados, a mais longa, por "::".</p></div>
            }
            @if (retorno6(); as r) { <p class="vz-explica" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p> }
          }
        }
      </div>
    </figure>
  `,
  styles: `
    .ri-palco { display: flex; flex-direction: column; gap: 12px; }
    .ri-palco .vz-explica { margin: 0; }
    .ri-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
    .ri-sub { margin: 0; font-size: var(--t-13); color: var(--ink-2); line-height: 1.45; }
    .ri-sub.aviso { color: var(--warn-ink); }
    .ri-missao { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
    .ri-missao p { margin: 0; font-size: var(--t-14); line-height: 1.5; color: var(--ink); }
    .ri-missao.ok { background: var(--ok-soft); border-color: transparent; }
    .ri-missao.ok .ri-k { color: var(--ok-ink); }

    .ri-end { display: flex; justify-content: center; align-items: baseline; gap: 4px; flex-wrap: wrap; padding: 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .ri-oct { min-width: 64px; padding: 8px 10px; border-radius: 10px; border: 1.5px solid var(--line-strong); background: var(--surface); font: 700 26px/1 var(--f-mono); color: var(--ink); cursor: pointer; }
    .ri-oct.sel { border-color: var(--accent); background: var(--accent-soft); color: var(--accent-ink); }
    .ri-oct:disabled { cursor: default; }
    .ri-oct:disabled:not(.sel) { opacity: .6; }
    .ri-ponto { font: 700 26px/1 var(--f-mono); color: var(--ink-3); }
    .ri-bits { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 6px; }
    .ri-bit {
      display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 8px 2px; border-radius: 10px; cursor: pointer; font: inherit;
      background: var(--surface); border: 1.5px solid var(--line-strong); color: var(--ink-3);
    }
    .ri-bit b { font: 700 22px/1 var(--f-mono); }
    .ri-bit.on { background: var(--accent); border-color: var(--accent-ink); color: var(--on-accent); }
    .ri-peso { font-size: 11.5px; font-weight: 650; }
    .ri-soma { margin: 0; text-align: center; font-size: var(--t-15, 15px); color: var(--ink); font-weight: 650; }

    .ri-tira { display: flex; flex-direction: column; gap: 8px; padding: 12px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .ri-tira-linha { display: flex; flex-direction: column; gap: 3px; }
    .ri-tira-k { font-size: 11.5px; color: var(--ink-3); font-weight: 650; }
    .ri-32 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
    .ri-g { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 1px; }
    .ri-g i { font: 700 12px/1.9 var(--f-mono); font-style: normal; text-align: center; border-radius: 3px; background: var(--ok-soft); color: var(--ok-ink); transition: background var(--dur), color var(--dur); }
    .ri-g i.rede { background: var(--accent); color: var(--on-accent); }
    .ri-leg { display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: var(--t-12); color: var(--ink-2); }
    .ri-leg span { display: inline-flex; align-items: center; gap: 5px; }
    .ri-leg i { width: 11px; height: 11px; border-radius: 3px; display: inline-block; background: var(--ok-soft); border: 1px solid var(--ok); }
    .ri-leg i.rede { background: var(--accent); border-color: var(--accent); }
    .ri-leg i.int { background: var(--warn-soft); border-color: var(--warn); }
    .ri-ctl { display: flex; flex-direction: column; gap: 5px; font-size: var(--t-14); padding: 10px 12px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .ri-ctl input { width: 100%; accent-color: var(--accent); }
    .ri-faixa { margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; }
    .ri-faixa div { padding: 8px 10px; border-radius: 10px; background: var(--surface); border: 1px solid var(--line); }
    .ri-faixa div.destaque { border-color: var(--accent); background: var(--accent-soft); }
    .ri-faixa dt { font-size: 11.5px; color: var(--ink-3); }
    .ri-faixa dd { margin: 2px 0 0; font: 700 var(--t-15, 15px)/1.3 var(--f-mono); color: var(--ink); }

    .ri-cena-mr { display: grid; grid-template-columns: 1fr auto 1fr; gap: 10px; align-items: center; padding: 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .ri-mr-ponta { display: flex; flex-direction: column; gap: 3px; }
    .ri-mr-ponta b { font: 700 18px/1.2 var(--f-mono); color: var(--ink); }
    .ri-mr-seta { font-size: 24px; color: var(--ink-3); }
    .ri-ops { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .ri-op { display: flex; flex-direction: column; gap: 2px; align-items: flex-start; padding: 12px 14px; border-radius: 12px; border: 1.5px solid var(--line-strong); background: var(--surface); font: inherit; cursor: pointer; text-align: left; }
    .ri-op b { font-size: var(--t-15, 15px); color: var(--ink); }
    .ri-op span { font-size: var(--t-13); color: var(--ink-2); }
    .ri-op:hover { border-color: var(--accent); }
    .ri-op.errado { border-color: var(--risk); animation: ri-nao .4s; }
    @keyframes ri-nao { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }

    .ri-ref { padding: 10px 14px; border-radius: 12px; background: var(--surface-2); border: 1px solid var(--line); }
    .ri-ref ul { margin: 4px 0 0; padding-left: 18px; font-size: var(--t-14); color: var(--ink); }
    .ri-grande { text-align: center; padding: 16px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); font: 700 28px/1.2 var(--f-mono); color: var(--ink); }

    .ri-v6 { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 3px; padding: 14px 10px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .ri-g6 { min-width: 44px; padding: 7px 6px; border-radius: 8px; border: 1.5px solid var(--accent); background: var(--accent-soft); color: var(--ink); font: 700 15px/1 var(--f-mono); }
    .ri-g6.int { border-color: var(--warn); background: var(--warn-soft); }
    .ri-g6:disabled { cursor: default; }
    .ri-g6.zero:not(:disabled) { cursor: pointer; box-shadow: 0 0 0 3px var(--accent-soft); border-style: dashed; }
    .ri-g6.errado { border-color: var(--risk); animation: ri-nao .4s; }
    .ri-dp { font: 700 16px/1 var(--f-mono); color: var(--ink-3); }
    .ri-v6-final { font: 700 20px/1.3 var(--f-mono); color: var(--ok-ink); word-break: break-all; text-align: center; animation: vz-surge var(--dur-slow) var(--ease); }
    .ri-v6-acoes { display: flex; justify-content: center; }

    @media (max-width: 640px) {
      .ri-oct { min-width: 52px; font-size: 21px; padding: 7px 6px; }
      .ri-ponto { font-size: 21px; }
      .ri-bits { gap: 3px; }
      .ri-bit b { font-size: 18px; }
      .ri-peso { font-size: 10.5px; }
      .ri-32 { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 10px; }
      .ri-cena-mr { grid-template-columns: 1fr; }
      .ri-mr-seta { transform: rotate(90deg); justify-self: center; }
      .ri-grande { font-size: 23px; }
      .ri-g6 { min-width: 40px; font-size: 13.5px; }
    }
  `,
})
export default class RedeIp {
  readonly dados = input.required<DadosRedeIp>();
  protected readonly pesos = PESOS;
  protected readonly ipStr = (o: readonly number[]) => o.join('.');

  protected readonly modo = computed<Modo>(() => {
    const m = this.dados()?.modo;
    return m === 'mascara' || m === 'mesma-rede' || m === 'privado' || m === 'ipv6' ? m : 'bits';
  });
  protected readonly titulo = computed(() => texto(this.dados()?.titulo) || ({
    bits: 'O endereço IP é feito de bits',
    mascara: 'A máscara separa a rede dos aparelhos',
    'mesma-rede': 'Entrega direto ou manda para o gateway?',
    privado: 'Privado ou público?',
    ipv6: 'Abreviando o IPv6',
  } as Record<Modo, string>)[this.modo()]);
  private readonly ipBase = computed(() => lerIpv4(texto(this.dados()?.ip)) ?? [192, 168, 1, 25]);
  protected readonly num = (ev: Event) => Number((ev.target as HTMLInputElement).value);

  // ---- bits ----
  protected readonly octetos = signal<readonly number[]>([192, 168, 1, 25]);
  protected readonly grupo = signal(0);
  protected readonly missoesBits = computed(() => {
    const m = Array.isArray(this.dados()?.missoes) ? this.dados().missoes! : [];
    const v = m.filter((x) => Number.isInteger(x?.alvo) && x.alvo! >= 0 && x.alvo! <= 255)
      .map((x) => ({ alvo: x.alvo!, grupo: Math.min(4, Math.max(1, Math.round(Number(x.grupo) || 1))) }));
    return v.length ? v : this.dados()?.missoes ? MISSOES_BITS : [];
  });
  protected readonly temMissoesBits = computed(() => this.missoesBits().length > 0);
  protected readonly idxBits = signal(0);
  protected readonly missaoBits = computed(() => this.missoesBits()[this.idxBits()] ?? null);
  protected readonly fimBits = computed(() => this.idxBits() >= this.missoesBits().length);
  protected readonly retornoBits = signal('');
  protected readonly bitsGrupo = computed(() => bitsDoOcteto(this.octetos()[this.grupo()]));
  protected readonly somaTexto = computed(() => {
    const b = this.bitsGrupo();
    const partes = b.map((x, i) => (x ? PESOS[i] : 0)).filter((x) => x);
    const v = this.octetos()[this.grupo()];
    return partes.length ? `${partes.join(' + ')} = ${v}` : 'Todos desligados = 0';
  });

  // ---- mascara ----
  protected readonly prefixo = signal(24);
  protected readonly ipTexto = computed(() => this.ipBase().join('.'));
  protected readonly faixa = computed(() => faixaDaRede(this.ipBase(), this.prefixo()));
  protected readonly bits32 = computed(() => this.ipBase().map((o) => bitsDoOcteto(o)));
  protected readonly missoesMasc = computed(() => {
    const m = Array.isArray(this.dados()?.missoes) ? this.dados().missoes! : [];
    const v = m.filter((x) => texto(x?.texto) && Number(x.precisa) >= 1).map((x) => ({ texto: texto(x.texto), precisa: Math.round(Number(x.precisa)) }));
    return v.length ? v : this.dados()?.missoes ? MISSOES_MASCARA : [];
  });
  protected readonly temMissoesMasc = computed(() => this.missoesMasc().length > 0);
  protected readonly idxMasc = signal(0);
  protected readonly missaoMasc = computed(() => this.missoesMasc()[this.idxMasc()] ?? null);
  protected readonly mascCerta = computed(() => {
    const m = this.missaoMasc();
    return !!m && this.prefixo() === prefixoParaHosts(m.precisa);
  });
  protected readonly dicaMasc = computed(() => {
    const m = this.missaoMasc();
    if (!m || this.mascCerta()) return '';
    const u = this.faixa().utilizaveis;
    return u < m.precisa
      ? `Com /${this.prefixo()} só cabem ${u.toLocaleString('pt-BR')} aparelhos. Diminua o prefixo para sobrar mais bits para os aparelhos.`
      : `Cabem ${u.toLocaleString('pt-BR')} aparelhos: sobra muito. Aumente o prefixo enquanto ainda couberem os ${m.precisa}.`;
  });

  // ---- mesma-rede ----
  protected readonly casosMesma = computed<readonly CasoMesma[]>(() => {
    const c = Array.isArray(this.dados()?.casos) ? this.dados().casos! : [];
    const ler = (x: { origem?: string; destino?: string; nome?: string }): CasoMesma | null => {
      const [ip, p] = texto(x.origem).split('/');
      const o = lerIpv4(ip);
      const d = lerIpv4(texto(x.destino));
      const pre = Number(p);
      return o && d && pre >= 1 && pre <= 30 ? { ip: o, prefixo: pre, destino: d, nome: texto(x.nome) || 'o destino' } : null;
    };
    const v = c.map((x) => (typeof x === 'object' && x ? ler(x) : null)).filter((x): x is CasoMesma => !!x);
    return v.length ? v : CASOS_MESMA.map((x) => ler(x)!);
  });
  protected readonly idxMr = signal(0);
  protected readonly casoMesma = computed(() => this.casosMesma()[this.idxMr()] ?? null);
  protected readonly faixaCaso = computed(() => {
    const c = this.casoMesma() ?? this.casosMesma()[0];
    return faixaDaRede(c.ip, c.prefixo);
  });
  protected readonly erroMr = signal<'direto' | 'gateway' | null>(null);
  protected readonly retornoMr = signal<{ ok: boolean; texto: string } | null>(null);

  // ---- privado ----
  protected readonly casosPriv = computed(() => {
    const c = Array.isArray(this.dados()?.casos) ? this.dados().casos! : [];
    const v = c.map((x) => (typeof x === 'string' && lerIpv4(x) && tipoDoIp(lerIpv4(x)!) !== 'especial' ? x : null)).filter((x): x is string => !!x);
    return v.length ? v : CASOS_PRIVADO;
  });
  protected readonly idxPriv = signal(0);
  protected readonly casoPriv = computed(() => this.casosPriv()[this.idxPriv()] ?? null);
  protected readonly erroPriv = signal<'privado' | 'publico' | null>(null);
  protected readonly retornoPriv = signal<{ ok: boolean; texto: string } | null>(null);

  // ---- ipv6 ----
  protected readonly enderecos6 = computed(() => {
    const e = Array.isArray(this.dados()?.enderecos) ? this.dados().enderecos! : [];
    const v = e.map((x) => lerIpv6(texto(x))).filter((x): x is readonly string[] => !!x && !!maiorSequenciaDeZeros(x));
    return v.length ? v : ENDERECOS_V6.map((x) => lerIpv6(x)!);
  });
  protected readonly idx6 = signal(0);
  protected readonly grupos6 = computed(() => this.enderecos6()[this.idx6()] ?? null);
  protected readonly zerosTirados = signal(false);
  protected readonly colapsado = signal(false);
  protected readonly erro6 = signal<number | null>(null);
  protected readonly retorno6 = signal<{ ok: boolean; texto: string } | null>(null);
  protected readonly gruposVista = computed(() => {
    const g = this.grupos6() ?? [];
    return this.zerosTirados() ? semZerosAEsquerda(g) : g;
  });
  protected readonly final6 = computed(() => abreviarIpv6(this.grupos6() ?? []));

  // ---- comum ----
  protected readonly chip = computed<{ texto: string; ok: boolean } | null>(() => {
    const cont = (i: number, n: number, nome: string) => (i >= n ? { texto: 'Concluído', ok: true } : { texto: `${nome} ${i + 1} de ${n}`, ok: false });
    switch (this.modo()) {
      case 'bits': return this.temMissoesBits() ? cont(this.idxBits(), this.missoesBits().length, 'Missão') : null;
      case 'mascara': return this.temMissoesMasc() ? cont(this.idxMasc(), this.missoesMasc().length, 'Missão') : null;
      case 'mesma-rede': return cont(this.idxMr(), this.casosMesma().length, 'Caso');
      case 'privado': return cont(this.idxPriv(), this.casosPriv().length, 'Endereço');
      default: return cont(this.idx6(), this.enderecos6().length, 'Endereço');
    }
  });

  readonly exercicioConcluido = computed<boolean | null>(() => {
    switch (this.modo()) {
      case 'bits': return this.temMissoesBits() ? this.fimBits() : null;
      case 'mascara': return this.temMissoesMasc() ? this.idxMasc() >= this.missoesMasc().length : null;
      case 'mesma-rede': return this.idxMr() >= this.casosMesma().length;
      case 'privado': return this.idxPriv() >= this.casosPriv().length;
      default: return this.idx6() >= this.enderecos6().length;
    }
  });

  readonly passosGuia = computed<readonly PassoGuia[]>(() => {
    switch (this.modo()) {
      case 'bits': {
        const m = this.missoesBits()[0];
        if (m) {
          const liga = PESOS.filter((p) => m.alvo & p);
          return [
            { alvo: '.ri-missao', texto: `A missão pede o número ${m.alvo}. Cada número do endereço é feito de 8 bits, e cada bit ligado soma o peso escrito em cima dele.` },
            { alvo: `.ri-bit:nth-child(${PESOS.indexOf(liga[0] as (typeof PESOS)[number]) + 1})`, clicar: true, texto: `${m.alvo} = ${liga.join(' + ')}. Comece ligando o bit de peso ${liga[0]}. Toque nele.` },
            { alvo: '.ri-soma', texto: `A conta aparece aqui embaixo. Ligue os outros bits que faltam (${liga.slice(1).join(', ') || 'nenhum'}) e desligue os que sobrarem até a soma dar ${m.alvo}.` },
          ];
        }
        return [
          { alvo: '.ri-end', texto: `Este é o endereço ${this.ipBase().join('.')}: quatro números separados por pontos. Para o computador, cada um é um grupo de 8 bits.` },
          { alvo: '.ri-bit:nth-child(1)', clicar: true, texto: 'Estes são os 8 bits do primeiro número. Cada um vale o peso escrito em cima: 128, 64, 32... Toque no primeiro bit e veja o número mudar.' },
          { alvo: '.ri-soma', texto: 'O número é a soma dos pesos dos bits ligados. Toque nos outros números do endereço para ver os bits deles também.' },
        ];
      }
      case 'mascara':
        return [
          { alvo: '.ri-tira', texto: `O endereço ${this.ipTexto()} tem 32 bits. A máscara diz quantos deles, a partir da esquerda, são da rede (em azul); o resto identifica cada aparelho (em verde).` },
          { alvo: '.ri-ctl input', texto: 'Arraste o prefixo. Com /24, os 3 primeiros números são da rede. Aumente e veja a parte azul crescer e a rede encolher.' },
          { alvo: '.ri-faixa', texto: 'Aqui aparece a rede que você criou: o primeiro e o último endereço para aparelhos e quantos aparelhos cabem nela.' },
        ];
      case 'mesma-rede': {
        const c = this.casosMesma()[0];
        const ok = mesmaRede(c.ip, c.destino, c.prefixo);
        return [
          { alvo: '.ri-cena-mr', texto: `O computador ${c.ip.join('.')}/${c.prefixo} quer falar com ${c.nome}, ${c.destino.join('.')}. Primeiro ele olha a faixa da própria rede, escrita embaixo do endereço dele.` },
          { alvo: `.ri-op[data-op="${ok ? 'direto' : 'gateway'}"]`, clicar: true, texto: ok ? `${c.destino.join('.')} cai dentro dessa faixa: é a mesma rede, então ele entrega direto. Toque em "Mesma rede".` : `${c.destino.join('.')} fica fora dessa faixa: é outra rede, então ele manda para o gateway. Toque em "Outra rede".` },
          { alvo: '.vz-explica', texto: 'A explicação diz por quê. Faça os outros casos: atenção quando o prefixo muda, porque a faixa muda junto.' },
        ];
      }
      case 'privado': {
        const ip = this.casosPriv()[0];
        const t = tipoDoIp(lerIpv4(ip)!);
        return [
          { alvo: '.ri-ref', texto: 'Estas três faixas são privadas: qualquer empresa usa dentro da própria rede, e elas não andam na internet. Todo o resto é público.' },
          { alvo: `.ri-op[data-op="${t}"]`, clicar: true, texto: `${ip} ${t === 'privado' ? 'está numa das faixas privadas. Toque em "Privado".' : 'não está em nenhuma das faixas privadas. Toque em "Público".'}` },
          { alvo: '.vz-explica', texto: 'Siga com os outros endereços. Cuidado com o 172: só de 172.16 a 172.31 é privado.' },
        ];
      }
      default:
        return [
          { alvo: '.ri-v6', texto: 'Um endereço IPv6 tem 128 bits, escritos em 8 grupos de 4 dígitos que vão de 0 a 9 e de a até f. Os 4 primeiros grupos são da rede; os 4 últimos, do aparelho.' },
          { alvo: '.ri-v6-acoes .btn', clicar: true, texto: 'Endereço tão longo cansa de digitar. Regra 1: os zeros à esquerda de cada grupo podem sair, como 0db8 que vira db8. Toque no botão.' },
          { alvo: '.ri-g6.zero', texto: 'Regra 2: uma sequência de grupos zerados vira "::". Toque no primeiro zero da sequência mais longa.' },
        ];
    }
  });
  readonly chaveGuia = computed(() => 'rede-ip:' + this.modo() + (this.modo() === 'bits' && this.temMissoesBits() ? ':missoes' : ''));

  constructor() {
    effect(() => {
      const d = this.dados();
      untracked(() => {
        this.octetos.set(this.ipBase());
        const p = Number(d?.prefixo);
        this.prefixo.set(Number.isInteger(p) && p >= 8 && p <= 30 ? p : 24);
        this.idxBits.set(0);
        this.retornoBits.set('');
        this.grupo.set(this.missoesBits()[0] ? this.missoesBits()[0].grupo - 1 : 0);
        this.idxMasc.set(0);
        this.idxMr.set(0);
        this.erroMr.set(null);
        this.retornoMr.set(null);
        this.idxPriv.set(0);
        this.erroPriv.set(null);
        this.retornoPriv.set(null);
        this.idx6.set(0);
        this.zerosTirados.set(false);
        this.colapsado.set(false);
        this.erro6.set(null);
        this.retorno6.set(null);
      });
    });
  }

  protected virar(i: number): void {
    const g = this.grupo();
    this.octetos.update((o) => o.map((v, k) => (k === g ? v ^ PESOS[i] : v)));
    const m = this.missaoBits();
    if (m && this.octetos()[g] === m.alvo) {
      const partes = PESOS.filter((p) => m.alvo & p);
      this.retornoBits.set(`Isso: ${partes.length ? partes.join(' + ') : 'nenhum bit ligado'} = ${m.alvo}. O endereço ficou ${this.octetos().join('.')}.`);
      this.idxBits.update((x) => x + 1);
      const prox = this.missaoBits();
      if (prox) this.grupo.set(prox.grupo - 1);
    }
  }

  protected proximaMasc(): void {
    this.idxMasc.update((i) => i + 1);
  }

  protected responderMr(direto: boolean): void {
    const c = this.casoMesma();
    if (!c) return;
    const f = faixaDaRede(c.ip, c.prefixo);
    const igual = mesmaRede(c.ip, c.destino, c.prefixo);
    const faixa = `a rede de ${c.ip.join('.')}/${c.prefixo} vai de ${f.primeiro} a ${f.ultimo}`;
    if (direto === igual) {
      this.erroMr.set(null);
      this.retornoMr.set({ ok: true, texto: igual
        ? `Isso: ${faixa}, e ${c.destino.join('.')} está dentro. Entrega direto, sem passar pelo roteador.`
        : `Isso: ${faixa}, e ${c.destino.join('.')} fica fora. O pacote vai para o gateway, que leva para a outra rede.` });
      this.idxMr.update((i) => i + 1);
    } else {
      this.erroMr.set(direto ? 'direto' : 'gateway');
      this.retornoMr.set({ ok: false, texto: `Confira a faixa: ${faixa}. ${c.destino.join('.')} está ${igual ? 'dentro' : 'fora'} dela.${c.prefixo !== 24 ? ` Com /${c.prefixo}, a faixa não é a mesma de uma rede /24.` : ''}` });
    }
  }

  protected responderPriv(r: 'privado' | 'publico'): void {
    const ip = this.casoPriv();
    if (!ip) return;
    const o = lerIpv4(ip)!;
    const t = tipoDoIp(o);
    const porque = t === 'privado'
      ? `${ip} está na faixa privada ${o[0] === 10 ? '10.x.x.x' : o[0] === 172 ? 'de 172.16 a 172.31' : '192.168.x.x'}`
      : o[0] === 172 ? `${ip} começa com 172, mas a faixa privada vai só de 172.16 a 172.31` : `${ip} não está em nenhuma das três faixas privadas`;
    if (r === t) {
      this.erroPriv.set(null);
      this.retornoPriv.set({ ok: true, texto: `Isso: ${porque}. ${t === 'privado' ? 'Ele só existe dentro de uma rede.' : 'Ele pode ser alcançado pela internet.'}` });
      this.idxPriv.update((i) => i + 1);
    } else {
      this.erroPriv.set(r);
      this.retornoPriv.set({ ok: false, texto: `Não: ${porque}. Compare com as faixas no quadro de cima.` });
    }
  }

  protected tocarZero(i: number): void {
    const g = this.grupos6();
    if (!g || !this.zerosTirados()) return;
    const z = maiorSequenciaDeZeros(g)!;
    if (i >= z.inicio && i < z.inicio + z.tamanho) {
      this.erro6.set(null);
      this.colapsado.set(true);
      this.retorno6.set({ ok: true, texto: `Isso: os ${z.tamanho} grupos zerados viram "::". Quem lê sabe quantos faltam, porque o endereço sempre tem 8 grupos.` });
    } else {
      this.erro6.set(i);
      this.retorno6.set({ ok: false, texto: /^0+$/.test(g[i]) && (g[i - 1] !== undefined && /^0+$/.test(g[i - 1]) || g[i + 1] !== undefined && /^0+$/.test(g[i + 1]))
        ? 'Essa sequência de zeros é mais curta. O "::" só pode aparecer uma vez: use na sequência mais longa, que economiza mais.'
        : 'Um zero sozinho fica como "0": o "::" serve para uma sequência de dois ou mais grupos zerados.' });
    }
  }

  protected proximo6(): void {
    this.idx6.update((i) => i + 1);
    this.zerosTirados.set(false);
    this.colapsado.set(false);
    this.retorno6.set(null);
  }
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}

