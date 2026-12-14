import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import { Icone } from '../../../shared/icone';
import type { PassoGuia } from '../comum/guia';
import { Aparelho } from './aparelho';
import { ALCANCE, type Central, type Envio, type Meio, type ResultadoEnvio, type Sinal, type TabelaSwitch, enviar, sinal } from './aparelhos-logica';

/**
 * Cena "rede-aparelhos": os aparelhos da rede de um escritório e o que cada um faz.
 *
 * ```yaml
 * visual:
 *   componente: rede-aparelhos
 *   modo: explorar        # explorar (padrão): toque em cada aparelho do escritório e veja o que ele faz
 *                         # identificar: desafios "qual aparelho faz isto?", respondidos tocando na cena
 *                         # hub-switch: quatro computadores e o aparelho do meio; envios mostram quem recebe cópia
 *                         # meios: cabo de cobre, fibra e sem fio; arraste a distância e veja até onde o sinal vai
 *   titulo: O rack do escritório          # opcional
 *   destaque: switch                      # explorar: aparelho já aberto ao começar (opcional)
 *   desafios:                             # identificar (opcional; há desafios padrão)
 *     - { pergunta: "Qual aparelho cria o Wi-Fi?", resposta: ponto-acesso, explicacao: "..." }
 *   aparelho: switch                      # hub-switch: fixa um só (padrão: hub e switch, para comparar)
 *   envios:                               # hub-switch (opcional; padrão: Ana→Carla, Carla→Ana, Ana→Carla)
 *     - { de: Ana, para: Carla, rotulo: planilha de pedidos }
 *   distancia: 60                         # meios: distância inicial em metros (opcional)
 * ```
 *
 * Exercício (trava o Continuar): explorar = tocar nos quatro aparelhos de rede; identificar = acertar todos os
 * desafios; hub-switch = fazer todos os envios em cada aparelho mostrado. meios não tem exercício.
 */
export interface DadosRedeAparelhos {
  readonly componente?: string;
  readonly modo?: 'explorar' | 'identificar' | 'hub-switch' | 'meios';
  readonly titulo?: string;
  readonly destaque?: string;
  readonly desafios?: readonly { readonly pergunta: string; readonly resposta: string; readonly explicacao?: string }[];
  readonly aparelho?: Central;
  readonly envios?: readonly { readonly de: string; readonly para: string; readonly rotulo?: string }[];
  readonly distancia?: number;
}

interface NoEscritorio {
  readonly id: string;
  readonly tipo: string;
  readonly rotulo: string;
  readonly sub: string;
  /** Posição no computador e no celular (0 a 100). */
  readonly x: number; readonly y: number; readonly xm: number; readonly ym: number;
  readonly rede: boolean;
  readonly faz: string;
  readonly onde: string;
}

const ESCRITORIO: readonly NoEscritorio[] = [
  {
    id: 'internet', tipo: 'internet', rotulo: 'Operadora', sub: 'a internet', x: 8, y: 9, xm: 2, ym: 0, rede: false,
    faz: 'Não é um aparelho do escritório: é a rede da operadora contratada, ligada a milhares de outras redes. É isso que chamamos de internet.',
    onde: 'Chega ao prédio por uma linha (normalmente uma fibra) que entra até o modem.',
  },
  {
    id: 'modem', tipo: 'modem', rotulo: 'Modem', sub: 'tradutor da linha', x: 31, y: 9, xm: 50, ym: 0, rede: true,
    faz: 'Traduz o sinal da linha da operadora (luz, na fibra) para o sinal da rede do escritório, e o contrário na volta. Sem ele, a linha chega mas ninguém entende.',
    onde: 'Fica onde a linha da operadora entra. Quem instala é a própria operadora. Na fibra, o técnico costuma chamá-lo de ONT.',
  },
  {
    id: 'roteador', tipo: 'roteador', rotulo: 'Roteador', sub: 'porta de saída', x: 56, y: 9, xm: 98, ym: 0, rede: true,
    faz: 'Liga a rede do escritório às outras redes. Tudo que sai para a internet passa por ele, e ele decide para onde mandar cada coisa.',
    onde: 'No rack, logo depois do modem. É a fronteira: de um lado a rede do escritório, do outro o mundo.',
  },
  {
    id: 'switch', tipo: 'switch', rotulo: 'Switch', sub: 'liga por cabo', x: 31, y: 50, xm: 30, ym: 34, rede: true,
    faz: 'Liga os aparelhos por cabo dentro do escritório. Aprende em qual tomada está cada um e entrega cada envio só na tomada certa.',
    onde: 'No rack, cheio de tomadas. Cada cabo azul que sai de uma mesa termina numa tomada dele.',
  },
  {
    id: 'ap', tipo: 'ponto-acesso', rotulo: 'Ponto de acesso', sub: 'cria o Wi-Fi', x: 76, y: 50, xm: 98, ym: 34, rede: true,
    faz: 'Faz para quem não tem cabo o que o switch faz por cabo: cria o Wi-Fi e liga notebooks e celulares à rede pelo ar.',
    onde: 'Preso no teto ou na parede das salas. Ele mesmo vai por cabo até o switch.',
  },
  {
    id: 'ana', tipo: 'desktop', rotulo: 'Ana', sub: 'computador', x: 7, y: 89, xm: 0, ym: 67, rede: false,
    faz: 'Um computador da rede. Todo aparelho que envia ou recebe dados pela rede é chamado de host: computador, impressora, celular, servidor.',
    onde: 'Na mesa da Ana, ligado por cabo a uma tomada do switch.',
  },
  {
    id: 'bruno', tipo: 'desktop', rotulo: 'Bruno', sub: 'computador', x: 23, y: 89, xm: 33, ym: 67, rede: false,
    faz: 'Outro host. Ele e a Ana estão na mesma rede: conseguem trocar arquivos sem passar pela internet.',
    onde: 'Na mesa do Bruno, também ligado ao switch por cabo.',
  },
  {
    id: 'impressora', tipo: 'impressora', rotulo: 'Impressora', sub: 'compartilhada', x: 40, y: 89, xm: 67, ym: 67, rede: false,
    faz: 'Também é um host: recebe os documentos que os computadores mandam imprimir pela rede.',
    onde: 'No corredor, ligada ao switch, para que todos imprimam nela.',
  },
  {
    id: 'notebook', tipo: 'notebook', rotulo: 'Notebook', sub: 'pelo Wi-Fi', x: 64, y: 89, xm: 60, ym: 100, rede: false,
    faz: 'Host sem cabo: fala com a rede pelo ar, através do ponto de acesso.',
    onde: 'Na sala de reunião, ligado ao Wi-Fi da empresa.',
  },
  {
    id: 'celular', tipo: 'celular', rotulo: 'Celular', sub: 'pelo Wi-Fi', x: 88, y: 89, xm: 98, ym: 100, rede: false,
    faz: 'Mais um host sem cabo. Para a rede, celular e notebook são iguais: aparelhos que mandam e recebem dados.',
    onde: 'No bolso de quem está no escritório, ligado ao mesmo Wi-Fi.',
  },
];

type TipoCabo = 'fibra' | 'cobre' | 'ar';
const CABOS: readonly { readonly de: string; readonly para: string; readonly tipo: TipoCabo }[] = [
  { de: 'internet', para: 'modem', tipo: 'fibra' },
  { de: 'modem', para: 'roteador', tipo: 'cobre' },
  { de: 'roteador', para: 'switch', tipo: 'cobre' },
  { de: 'switch', para: 'ap', tipo: 'cobre' },
  { de: 'switch', para: 'ana', tipo: 'cobre' },
  { de: 'switch', para: 'bruno', tipo: 'cobre' },
  { de: 'switch', para: 'impressora', tipo: 'cobre' },
  { de: 'ap', para: 'notebook', tipo: 'ar' },
  { de: 'ap', para: 'celular', tipo: 'ar' },
];

const DESAFIOS_PADRAO: readonly { pergunta: string; resposta: string; explicacao: string }[] = [
  {
    pergunta: 'A operadora trocou o cabo da rua por fibra. Qual aparelho traduz a luz que chega pela fibra para o sinal que a rede do escritório entende?',
    resposta: 'modem', explicacao: 'O modem fica na entrada da linha e traduz o sinal da operadora nos dois sentidos.',
  },
  {
    pergunta: 'A Ana abriu um site. Qual aparelho é a porta de saída do escritório e decide para onde mandar o pedido dela, fora daqui?',
    resposta: 'roteador', explicacao: 'O roteador liga a rede do escritório às outras redes: tudo que sai passa por ele.',
  },
  {
    pergunta: 'O Bruno mandou um arquivo para a impressora pelo cabo. Qual aparelho entrega o arquivo só na tomada da impressora?',
    resposta: 'switch', explicacao: 'O switch sabe em qual tomada está cada aparelho e entrega só onde deve.',
  },
  {
    pergunta: 'Chegou uma visita com notebook, sem cabo. Qual aparelho deixa o notebook entrar na rede pelo ar?',
    resposta: 'ap', explicacao: 'O ponto de acesso cria o Wi-Fi e liga à rede quem não tem cabo.',
  },
];

const PORTAS_HS: Readonly<Record<string, number>> = { Ana: 1, Bruno: 2, Carla: 3, Davi: 4 };
const POS_HS: Readonly<Record<string, { x: number; y: number }>> = {
  Ana: { x: 13, y: 17 }, Bruno: { x: 87, y: 17 }, Carla: { x: 13, y: 83 }, Davi: { x: 87, y: 83 },
};
const ENVIOS_PADRAO: readonly (Envio & { rotulo: string })[] = [
  { de: 'Ana', para: 'Carla', rotulo: 'planilha de pedidos' },
  { de: 'Carla', para: 'Ana', rotulo: 'resposta: recebi' },
  { de: 'Ana', para: 'Carla', rotulo: 'planilha corrigida' },
];

const MEIOS: readonly { id: Meio; nome: string; ve: string; chips: readonly string[] }[] = [
  {
    id: 'cobre', nome: 'Cabo de cobre', ve: 'o cabo de rede azul, com 4 pares de fios trançados dentro',
    chips: ['até 100 m por trecho', 'barato e fácil de instalar', 'sofre com interferência elétrica forte'],
  },
  {
    id: 'fibra', nome: 'Fibra óptica', ve: 'um fio de vidro fino como cabelo, que leva pulsos de luz',
    chips: ['quilômetros sem perder o sinal', 'imune a interferência elétrica', 'mais cara, pede cuidado ao dobrar'],
  },
  {
    id: 'sem-fio', nome: 'Sem fio (Wi-Fi)', ve: 'ondas de rádio entre o aparelho e o ponto de acesso',
    chips: ['sem cabo: liberdade para circular', 'algumas dezenas de metros', 'paredes e distância derrubam o sinal'],
  },
];

@Component({
  selector: 'td-vz-rede-aparelhos',
  imports: [Icone, Aparelho],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz ra" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        @if (modo() === 'explorar') {
          <span class="vz-chip" [class.ok]="faltamVer() === 0">{{ faltamVer() === 0 ? 'Você viu os quatro aparelhos de rede' : 'Aparelhos de rede vistos: ' + vistosRede() + ' de 4' }}</span>
        }
        @if (modo() === 'identificar') {
          <span class="vz-chip" [class.ok]="desafioFim()">{{ desafioFim() ? 'Todos certos' : 'Desafio ' + (desafio() + 1) + ' de ' + desafios().length }}</span>
        }
        @if (modo() === 'hub-switch' && centrais().length > 1) {
          <div class="vz-seg ra-centrais" role="group" aria-label="Aparelho do meio">
            @for (c of centrais(); track c) {
              <button type="button" [attr.aria-pressed]="c === central()" (click)="trocarCentral(c)">
                @if (concluidas().has(c)) { <td-icone nome="check" [tamanho]="13" /> }
                {{ c === 'hub' ? 'Hub' : 'Switch' }}
              </button>
            }
          </div>
        }
      </div>

      @switch (modo()) {
        @case ('meios') {
          <div class="vz-palco ra-meios">
            <label class="ra-ctl">
              <span>Distância entre os dois aparelhos: <b class="tnum">{{ distanciaTexto() }}</b></span>
              <input type="range" min="0" max="100" step="1" [value]="posDistancia()" (input)="mudarDistancia($event)" aria-label="Distância" data-acao />
              <span class="ra-escala" aria-hidden="true"><span>1 m</span><span>10 m</span><span>100 m</span><span>1 km</span><span>10 km</span><span>50 km</span></span>
            </label>
            <label class="ra-ctl ra-ctl-curto">
              <span>Paredes no caminho: <b class="tnum">{{ paredes() }}</b> <span class="ra-sub">(só atrapalham o sem fio)</span></span>
              <input type="range" min="0" max="3" step="1" [value]="paredes()" (input)="mudarParedes($event)" aria-label="Paredes no caminho" />
            </label>
            @for (m of meios(); track m.id) {
              <div class="ra-meio" [attr.data-sinal]="m.sinal">
                <div class="ra-meio-cab">
                  <span class="ra-meio-ilus" aria-hidden="true">
                    <svg viewBox="0 0 64 40">
                      @switch (m.id) {
                        @case ('cobre') {
                          <circle cx="32" cy="20" r="17" class="ra-capa" />
                          <circle cx="24" cy="14" r="4.4" fill="#e9893a" /><circle cx="40" cy="14" r="4.4" fill="#3c8b4c" />
                          <circle cx="24" cy="26" r="4.4" fill="#2f63c9" /><circle cx="40" cy="26" r="4.4" fill="#8a5a3b" />
                        }
                        @case ('fibra') {
                          <circle cx="32" cy="20" r="17" class="ra-capa" /><circle cx="32" cy="20" r="9" class="ra-casca" />
                          <circle cx="32" cy="20" r="3.2" class="ra-luz" />
                        }
                        @case ('sem-fio') {
                          <path d="M14 26a26 26 0 0 1 36 0M20 31a17 17 0 0 1 24 0M26 36a8 8 0 0 1 12 0" class="ra-onda" />
                          <circle cx="32" cy="38" r="2.2" class="ra-luz" />
                        }
                      }
                    </svg>
                  </span>
                  <div><b>{{ m.nome }}</b><span class="ra-meio-ve">{{ m.ve }}</span></div>
                  <span class="vz-chip ra-sinal" [class.ok]="m.sinal === 'bom'" [class.aviso]="m.sinal === 'fraco'" [class.risco]="m.sinal === 'sem'">
                    {{ m.sinal === 'bom' ? 'Chega bem' : m.sinal === 'fraco' ? 'Chega fraco, com falhas' : 'Não chega' }}
                  </span>
                </div>
                <div class="ra-trilho" aria-hidden="true">
                  <span class="ra-ponta"><td-vz-aparelho tipo="switch" /></span>
                  <span class="ra-linha" [attr.data-meio]="m.id"><span class="ra-pulso"></span></span>
                  <span class="ra-ponta"><td-vz-aparelho [tipo]="m.id === 'sem-fio' ? 'notebook' : 'desktop'" /></span>
                </div>
                <div class="ra-chips">@for (c of m.chips; track c) { <span>{{ c }}</span> }</div>
              </div>
            }
            <p class="vz-explica" aria-live="polite">{{ explicaMeios() }}</p>
          </div>
        }

        @case ('hub-switch') {
          <div class="vz-palco ra-hs-palco">
            <div class="ra-area ra-area-hs" role="img" [attr.aria-label]="descricaoHs()"><div class="ra-camada">
              <svg class="ra-linhas" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                @for (p of hosts(); track p.nome) {
                  <line x1="50" y1="50" [attr.x2]="p.x" [attr.y2]="p.y" vector-effect="non-scaling-stroke" class="ra-cabo"
                    [class.ativo]="ultimo() && (p.nome === ultimoEnvio()?.de || ultimo()!.copias.includes(p.nome))" />
                }
              </svg>
              @for (p of hosts(); track p.nome) {
                <span class="ra-porta tnum" [style.left.%]="50 + (p.x - 50) * .3" [style.top.%]="50 + (p.y - 50) * .3">{{ p.porta }}</span>
              }
              <div class="ra-no ra-no-central" [style.left.%]="50" [style.top.%]="50" [class.pisca]="!!ultimo()">
                <span class="ra-ic"><td-vz-aparelho [tipo]="central()" /></span>
                <span class="ra-rot">{{ central() === 'hub' ? 'Hub' : 'Switch' }}</span>
              </div>
              @for (p of hosts(); track p.nome) {
                <div class="ra-no" [style.left.%]="p.x" [style.top.%]="p.y" [attr.data-papel]="p.papel">
                  <span class="ra-ic"><td-vz-aparelho tipo="desktop" />
                    @if (p.papel === 'recebeu') { <span class="ra-selo ok"><td-icone nome="check" [tamanho]="11" /></span> }
                    @if (p.papel === 'descartou') { <span class="ra-selo risco"><td-icone nome="x" [tamanho]="11" /></span> }
                  </span>
                  <span class="ra-rot">{{ p.nome }}</span>
                  <span class="ra-sub">{{ p.legenda }}</span>
                </div>
              }
              @if (ultimo(); as u) {
                @for (v of viagens(); track v.chave) {
                  <span class="ra-env" [class.copia]="v.copia" [class.descarta]="v.descarta" aria-hidden="true"
                    [style.--x0]="v.x0 + '%'" [style.--y0]="v.y0 + '%'" [style.--x1]="v.x1 + '%'" [style.--y1]="v.y1 + '%'" [style.animation-delay]="v.atraso + 'ms'"></span>
                }
              }
            </div></div>
            <div class="ra-hs-baixo">
              <div class="ra-tabela" aria-label="Memória do aparelho do meio">
                <b>{{ central() === 'hub' ? 'Memória do hub' : 'Memória do switch' }}</b>
                @if (central() === 'hub') {
                  <span class="ra-sub">O hub não guarda nada: repete tudo em todas as tomadas, sempre.</span>
                } @else if (linhasTabela().length === 0) {
                  <span class="ra-sub">Vazia: ainda não sabe onde está ninguém.</span>
                } @else {
                  @for (l of linhasTabela(); track l.nome) {
                    <span class="ra-tab-l" [class.nova]="l.nome === ultimo()?.aprendeu"><span class="tnum">tomada {{ l.porta }}</span><b>{{ l.nome }}</b></span>
                  }
                }
              </div>
              <div class="ra-hs-acao">
                @if (proximoEnvio(); as p) {
                  <span class="ra-prox">Envio {{ feitos() + 1 }} de {{ envios().length }}: <b>{{ p.de }}</b> manda <i>{{ p.rotulo }}</i> para <b>{{ p.para }}</b></span>
                  <button type="button" class="btn btn-primary btn-sm" (click)="fazerEnvio()">Enviar</button>
                } @else {
                  <span class="ra-prox">Os {{ envios().length }} envios foram feitos{{ centrais().length > 1 && !concluidas().has(outra()) ? '. Agora troque para o ' + (outra() === 'hub' ? 'hub' : 'switch') + ' e compare.' : '.' }}</span>
                  <button type="button" class="btn btn-sm" (click)="recomecarHs()"><td-icone nome="rotate-ccw" [tamanho]="14" /> Recomeçar</button>
                }
              </div>
            </div>
            @if (explicaHs()) { <p class="vz-explica" [class.aviso]="central() === 'hub' || ultimo()?.inundou" aria-live="polite">{{ explicaHs() }}</p> }
          </div>
        }

        @default {
          <div class="vz-palco ra-palco">
            @if (modo() === 'identificar') {
              <div class="ra-desafio" aria-live="polite">
                @if (!desafioFim()) {
                  <span class="ra-desafio-n">Desafio {{ desafio() + 1 }}</span>
                  <p>{{ desafioAtual()?.pergunta }}</p>
                } @else {
                  <span class="ra-desafio-n ok">Pronto</span>
                  <p>Você reconheceu os quatro aparelhos pelo que cada um faz: modem traduz a linha, roteador é a saída, switch liga por cabo, ponto de acesso liga pelo ar.</p>
                }
              </div>
            }
            <div class="ra-area ra-area-esc" role="group" [attr.aria-label]="'Rede do escritório. ' + (modo() === 'identificar' ? 'Toque no aparelho que responde ao desafio.' : 'Toque num aparelho para ver o que ele faz.')">
              <div class="ra-camada">
              <div class="ra-zona z-rua ra-so-pc" aria-hidden="true"><span>Rua</span></div>
              <div class="ra-zona z-rack ra-so-pc" aria-hidden="true"><span>Rack da TI</span></div>
              <div class="ra-zona z-sala ra-so-pc" aria-hidden="true"><span>Escritório</span></div>
              <svg class="ra-linhas ra-so-pc" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                @for (c of cabos(); track c.chave) {
                  <line [attr.x1]="c.x1" [attr.y1]="c.y1" [attr.x2]="c.x2" [attr.y2]="c.y2" vector-effect="non-scaling-stroke" class="ra-cabo" [attr.data-tipo]="c.tipo" [class.ativo]="c.ativo" />
                }
              </svg>
              <svg class="ra-linhas ra-so-cel" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                @for (c of cabos(); track c.chave) {
                  <line [attr.x1]="c.x1m" [attr.y1]="c.y1m" [attr.x2]="c.x2m" [attr.y2]="c.y2m" vector-effect="non-scaling-stroke" class="ra-cabo" [attr.data-tipo]="c.tipo" [class.ativo]="c.ativo" />
                }
              </svg>
              @for (n of nos; track n.id) {
                <button type="button" class="ra-no ra-no-bt" [attr.data-id]="n.id" [class.rede]="n.rede" [class.sel]="sel() === n.id"
                  [class.visto]="modo() === 'explorar' && vistos().has(n.id)" [class.certo]="certos().has(n.id)" [class.errado]="errado() === n.id"
                  [style.--x]="n.x + '%'" [style.--y]="n.y + '%'" [style.--xm]="n.xm + '%'" [style.--ym]="n.ym + '%'"
                  [attr.aria-pressed]="sel() === n.id" (click)="tocar(n.id)">
                  <span class="ra-ic"><td-vz-aparelho [tipo]="n.tipo" />
                    @if (modo() === 'explorar' && n.rede && vistos().has(n.id)) { <span class="ra-selo ok"><td-icone nome="check" [tamanho]="11" /></span> }
                    @if (certos().has(n.id)) { <span class="ra-selo ok"><td-icone nome="check" [tamanho]="11" /></span> }
                  </span>
                  <span class="ra-rot">{{ n.rotulo }}</span>
                  @if (modo() === 'explorar' || certos().has(n.id)) { <span class="ra-sub">{{ n.sub }}</span> }
                </button>
              }
              </div>
              <span class="ra-legenda" aria-hidden="true">
                <span><i class="ra-leg fibra"></i>fibra</span><span><i class="ra-leg cobre"></i>cabo de rede</span><span><i class="ra-leg ar"></i>sem fio</span>
              </span>
            </div>
            @if (modo() === 'explorar') {
              @if (noSel(); as n) {
                <div class="ra-ficha" aria-live="polite">
                  <span class="ra-ficha-ic"><td-vz-aparelho [tipo]="n.tipo" /></span>
                  <div>
                    <b class="ra-ficha-t">{{ n.rotulo }}</b>
                    <p><span class="ra-ficha-k">O que faz</span>{{ n.faz }}</p>
                    <p><span class="ra-ficha-k">Onde fica</span>{{ n.onde }}</p>
                  </div>
                </div>
              } @else {
                <p class="vz-explica">Toque num aparelho do desenho. Comece pela operadora, à esquerda, e siga os cabos até os computadores.</p>
              }
            } @else if (retorno(); as r) {
              <p class="vz-explica" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p>
            }
          </div>
        }
      }
    </figure>
  `,
  styles: `
    .ra-palco, .ra-hs-palco, .ra-meios { display: flex; flex-direction: column; gap: 12px; }
    .ra-palco .vz-explica, .ra-hs-palco .vz-explica, .ra-meios .vz-explica { margin: 0; }
    .ra-area {
      position: relative; width: 100%; aspect-ratio: 1.55; min-height: 300px; border-radius: 12px; border: 1px solid var(--line);
      background: linear-gradient(180deg, color-mix(in srgb, var(--accent) 4%, var(--surface)), var(--surface));
    }
    .ra-area-hs { aspect-ratio: 1.9; }
    .ra-camada { position: absolute; inset: 36px 48px 54px; }
    .ra-area-hs .ra-camada { inset: 42px 60px 54px; }
    .ra-zona { position: absolute; border: 1.5px dashed var(--line-strong); border-radius: 14px; background: color-mix(in srgb, var(--surface-2) 70%, transparent); pointer-events: none; }
    .ra-zona span { position: absolute; top: 6px; left: 10px; font-size: 10.5px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: var(--ink-3); }
    .ra-zona.z-rua { left: -7%; top: -17%; width: 25%; height: 46%; }
    .ra-zona.z-rack { left: 20%; top: -17%; width: 48%; height: 84%; background: color-mix(in srgb, #64748b 8%, var(--surface)); }
    .ra-zona.z-sala { left: -7%; top: 70%; width: 114%; height: 37%; background: color-mix(in srgb, #3b82f6 5%, var(--surface)); }
    .ra-linhas { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
    .ra-so-cel { display: none; }
    .ra-cabo { stroke: var(--line-strong); stroke-width: 2.4; fill: none; transition: stroke var(--dur) var(--ease); }
    .ra-cabo[data-tipo="fibra"] { stroke: var(--warn); stroke-width: 2.6; }
    .ra-cabo[data-tipo="cobre"] { stroke: color-mix(in srgb, var(--accent) 55%, var(--line-strong)); }
    .ra-cabo[data-tipo="ar"] { stroke-dasharray: 3 5; stroke: var(--ink-3); }
    .ra-cabo.ativo { stroke: var(--accent); stroke-width: 3; stroke-dasharray: 7 6; animation: ra-corre 1s linear infinite; }
    @keyframes ra-corre { to { stroke-dashoffset: -13; } }
    .ra-no {
      position: absolute; transform: translate(-50%, -30px); display: flex; flex-direction: column; align-items: center; gap: 2px;
      width: max-content; max-width: 26%; text-align: center; color: var(--ink-2);
    }
    .ra-no-bt { left: var(--x); top: var(--y); background: none; border: 0; padding: 0; font: inherit; cursor: pointer; }
    .ra-ic {
      position: relative; width: 62px; height: 62px; border-radius: 16px; display: grid; place-items: center; padding: 6px;
      background: var(--surface); border: 1.5px solid var(--line-strong); box-shadow: var(--shadow-1); transition: border-color var(--dur), box-shadow var(--dur), background var(--dur);
    }
    .ra-ic td-vz-aparelho { width: 48px; height: 48px; }
    .ra-no-bt.rede .ra-ic { border-width: 2px; }
    .ra-no-bt:hover .ra-ic, .ra-no-bt:focus-visible .ra-ic { border-color: var(--accent); }
    .ra-no-bt:focus-visible { outline: none; }
    .ra-no-bt.sel .ra-ic { border-color: var(--accent); background: var(--accent-soft); box-shadow: 0 0 0 4px var(--accent-soft); color: var(--accent-ink); }
    .ra-no-bt.certo .ra-ic { border-color: var(--ok); background: var(--ok-soft); color: var(--ok-ink); }
    .ra-no-bt.errado .ra-ic { border-color: var(--risk); background: var(--risk-soft); animation: ra-nao .4s; }
    @keyframes ra-nao { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
    .ra-rot { font-size: 13px; font-weight: 650; color: var(--ink); line-height: 1.2; }
    .ra-sub { font-size: 11.5px; color: var(--ink-3); line-height: 1.25; }
    .ra-selo { position: absolute; right: -7px; top: -7px; width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; color: #fff; box-shadow: 0 0 0 2.5px var(--surface); }
    .ra-selo.ok { background: var(--ok); }
    .ra-selo.risco { background: var(--risk); }
    .ra-legenda { position: absolute; left: 10px; bottom: 8px; display: flex; gap: 12px; font-size: 11.5px; color: var(--ink-3); flex-wrap: wrap; }
    .ra-legenda > span { display: inline-flex; align-items: center; gap: 5px; }
    .ra-leg { width: 18px; height: 0; border-top: 2.6px solid; display: inline-block; }
    .ra-leg.fibra { border-color: var(--warn); }
    .ra-leg.cobre { border-color: color-mix(in srgb, var(--accent) 55%, var(--line-strong)); }
    .ra-leg.ar { border-top-style: dashed; border-color: var(--ink-3); }

    .ra-ficha { display: flex; gap: 12px; align-items: flex-start; padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); animation: vz-surge var(--dur-slow) var(--ease); }
    .ra-ficha-ic { width: 46px; height: 46px; flex: none; color: var(--accent-ink); }
    .ra-ficha-t { font-size: 15px; color: var(--ink); }
    .ra-ficha p { margin: 6px 0 0; font-size: var(--t-14); line-height: 1.5; color: var(--ink-2); }
    .ra-ficha-k { display: block; font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--ink-3); }

    .ra-desafio { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .ra-desafio p { margin: 4px 0 0; font-size: var(--t-15, 15px); line-height: 1.5; color: var(--ink); }
    .ra-desafio-n { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
    .ra-desafio-n.ok { color: var(--ok-ink); }

    /* hub × switch */
    .ra-porta {
      position: absolute; transform: translate(-50%, -50%); font-size: 11px; font-weight: 700; color: var(--ink-3); background: var(--surface);
      border: 1px solid var(--line); border-radius: 6px; padding: 0 5px;
    }
    .ra-no-central .ra-ic { width: 72px; height: 60px; border-width: 2px; }
    .ra-no-central .ra-ic td-vz-aparelho { width: 56px; height: 46px; }
    .ra-no-central.pisca .ra-ic { animation: vz-quente 2.2s ease-in-out 1; }
    .ra-no[data-papel="enviou"] .ra-ic { border-color: var(--accent); background: var(--accent-soft); }
    .ra-no[data-papel="recebeu"] .ra-ic { border-color: var(--ok); background: var(--ok-soft); }
    .ra-no[data-papel="descartou"] .ra-ic { border-color: var(--risk); border-style: dashed; }
    .ra-no[data-papel="descartou"] .ra-sub { color: var(--risk-ink); font-weight: 600; }
    .ra-no[data-papel="recebeu"] .ra-sub { color: var(--ok-ink); font-weight: 600; }
    .ra-env {
      position: absolute; width: 18px; height: 13px; border-radius: 3px; background: var(--accent); box-shadow: var(--shadow-2);
      transform: translate(-50%, -50%); left: var(--x1); top: var(--y1); opacity: 0; animation: ra-viaja 1.8s var(--ease) both; z-index: 2;
    }
    .ra-env::after { content: ''; position: absolute; inset: 2px 3px auto; height: 4px; border-bottom: 1.5px solid rgba(255,255,255,.8); }
    .ra-env.descarta { background: var(--risk); }
    .ra-env.copia:not(.descarta) { background: var(--ok); }
    @keyframes ra-viaja {
      0% { left: var(--x0); top: var(--y0); opacity: 0; }
      12% { opacity: 1; }
      88% { opacity: 1; }
      100% { left: var(--x1); top: var(--y1); opacity: 0; }
    }
    .ra-hs-baixo { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr); gap: 12px; align-items: start; }
    .ra-tabela { display: flex; flex-direction: column; gap: 4px; padding: 10px 12px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); font-size: var(--t-13); min-height: 92px; }
    .ra-tab-l { display: flex; justify-content: space-between; gap: 10px; padding: 3px 8px; border-radius: 6px; background: var(--surface-2); }
    .ra-tab-l.nova { background: var(--accent-soft); animation: vz-surge var(--dur-slow) var(--ease); }
    .ra-hs-acao { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); font-size: var(--t-14); }
    .ra-prox { line-height: 1.45; }

    /* meios */
    .ra-ctl { display: flex; flex-direction: column; gap: 4px; font-size: var(--t-14); }
    .ra-ctl input { width: 100%; accent-color: var(--accent); }
    .ra-ctl-curto input { max-width: 260px; }
    .ra-escala { display: flex; justify-content: space-between; font-size: 11px; color: var(--ink-3); }
    .ra-meio { display: flex; flex-direction: column; gap: 8px; padding: 12px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .ra-meio-cab { display: flex; gap: 12px; align-items: center; }
    .ra-meio-cab > div { display: flex; flex-direction: column; flex: 1; min-width: 0; font-size: var(--t-14); }
    .ra-meio-ve { font-size: var(--t-12); color: var(--ink-3); }
    .ra-meio-ilus { width: 56px; height: 36px; flex: none; }
    .ra-meio-ilus svg { width: 100%; height: 100%; }
    .ra-capa { fill: var(--surface-3); stroke: var(--ink-3); stroke-width: 1.5; }
    .ra-casca { fill: var(--surface); stroke: var(--ink-3); stroke-width: 1; }
    .ra-luz { fill: var(--warn); filter: drop-shadow(0 0 3px var(--warn)); }
    .ra-onda { fill: none; stroke: var(--accent); stroke-width: 2.4; stroke-linecap: round; }
    .ra-sinal { flex: none; }
    .ra-trilho { display: flex; align-items: center; gap: 8px; }
    .ra-ponta { width: 34px; height: 34px; flex: none; color: var(--ink-2); }
    .ra-ponta td-vz-aparelho { width: 34px; height: 34px; }
    .ra-linha { position: relative; flex: 1; height: 6px; border-radius: 3px; background: var(--surface-3); overflow: hidden; }
    .ra-linha[data-meio="sem-fio"] { background: repeating-linear-gradient(90deg, var(--surface-3) 0 6px, transparent 6px 11px); }
    .ra-pulso { position: absolute; top: 0; bottom: 0; width: 26%; border-radius: 3px; background: var(--ok); animation: ra-pulso 1.6s linear infinite; }
    .ra-meio[data-sinal="fraco"] .ra-pulso { background: var(--warn); animation-name: ra-pulso-fraco; }
    .ra-meio[data-sinal="sem"] .ra-pulso { background: var(--risk); animation-name: ra-pulso-sem; }
    @keyframes ra-pulso { from { left: -26%; } to { left: 100%; } }
    @keyframes ra-pulso-fraco { 0% { left: -26%; opacity: 1; } 100% { left: 100%; opacity: .15; } }
    @keyframes ra-pulso-sem { 0% { left: -26%; opacity: 1; } 55% { left: 45%; opacity: 0; } 100% { left: 45%; opacity: 0; } }
    .ra-chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .ra-chips span { font-size: 11.5px; padding: 2px 8px; border-radius: 999px; background: var(--surface-2); color: var(--ink-2); }

    @media (max-width: 640px) {
      .ra-area { aspect-ratio: .92; min-height: 0; }
      .ra-area-esc { aspect-ratio: .7; }
      .ra-area-esc .ra-no-bt:not(.rede) .ra-sub { display: none; }
      .ra-area-hs { aspect-ratio: 1.05; }
      .ra-so-pc { display: none; }
      .ra-so-cel { display: block; }
      .ra-camada { inset: 30px 30px 64px; }
      .ra-area-hs .ra-camada { inset: 40px 40px 56px; }
      .ra-no-bt { left: var(--xm); top: var(--ym); max-width: 32%; }
      .ra-ic { width: 44px; height: 44px; border-radius: 12px; padding: 5px; }
      .ra-ic td-vz-aparelho { width: 32px; height: 32px; }
      .ra-no { transform: translate(-50%, -24px); }
      .ra-rot { font-size: 12px; }
      .ra-sub { font-size: 10.5px; }
      .ra-hs-baixo { grid-template-columns: 1fr; }
      .ra-meio-cab { flex-wrap: wrap; }
    }
    @media (prefers-reduced-motion: reduce) {
      .ra-env { animation-duration: .01s; }
      .ra-cabo.ativo, .ra-pulso { animation: none; }
    }
  `,
})
export default class RedeAparelhos {
  readonly dados = input.required<DadosRedeAparelhos>();

  protected readonly nos = ESCRITORIO;
  protected readonly modo = computed(() => {
    const m = this.dados()?.modo;
    return m === 'identificar' || m === 'hub-switch' || m === 'meios' ? m : 'explorar';
  });
  protected readonly titulo = computed(() => texto(this.dados()?.titulo) || ({
    explorar: 'A rede de um escritório', identificar: 'Qual aparelho faz isto?', 'hub-switch': 'Quem recebe o que foi enviado?', meios: 'Até onde o sinal vai?',
  } as const)[this.modo()]);

  // ---- explorar / identificar ----
  protected readonly sel = signal<string | null>(null);
  protected readonly vistos = signal<ReadonlySet<string>>(new Set());
  protected readonly noSel = computed(() => ESCRITORIO.find((n) => n.id === this.sel()) ?? null);
  protected readonly vistosRede = computed(() => ESCRITORIO.filter((n) => n.rede && this.vistos().has(n.id)).length);
  protected readonly faltamVer = computed(() => 4 - this.vistosRede());

  protected readonly desafios = computed(() => {
    const d = Array.isArray(this.dados()?.desafios) ? this.dados().desafios! : [];
    const validos = d.filter((x) => x && texto(x.pergunta) && ESCRITORIO.some((n) => n.id === x.resposta))
      .map((x) => ({ pergunta: texto(x.pergunta), resposta: x.resposta, explicacao: texto(x.explicacao) }));
    return validos.length ? validos : DESAFIOS_PADRAO;
  });
  protected readonly desafio = signal(0);
  protected readonly certos = signal<ReadonlySet<string>>(new Set());
  protected readonly errado = signal<string | null>(null);
  protected readonly retorno = signal<{ ok: boolean; texto: string } | null>(null);
  protected readonly desafioAtual = computed(() => this.desafios()[this.desafio()] ?? null);
  protected readonly desafioFim = computed(() => this.desafio() >= this.desafios().length);

  protected readonly cabos = computed(() => {
    const por = new Map(ESCRITORIO.map((n) => [n.id, n]));
    const s = this.sel();
    return CABOS.map((c) => {
      const a = por.get(c.de)!;
      const b = por.get(c.para)!;
      return {
        chave: c.de + c.para, tipo: c.tipo, ativo: this.modo() === 'explorar' && !!s && (c.de === s || c.para === s),
        x1: a.x, y1: a.y, x2: b.x, y2: b.y, x1m: a.xm, y1m: a.ym, x2m: b.xm, y2m: b.ym,
      };
    });
  });

  // ---- hub × switch ----
  protected readonly centrais = computed<readonly Central[]>(() => {
    const a = this.dados()?.aparelho;
    return a === 'hub' || a === 'switch' ? [a] : ['hub', 'switch'];
  });
  protected readonly central = signal<Central>('hub');
  protected readonly outra = computed<Central>(() => (this.central() === 'hub' ? 'switch' : 'hub'));
  protected readonly envios = computed(() => {
    const e = Array.isArray(this.dados()?.envios) ? this.dados().envios! : [];
    const v = e.filter((x) => x && PORTAS_HS[x.de] && PORTAS_HS[x.para] && x.de !== x.para).map((x) => ({ de: x.de, para: x.para, rotulo: texto(x.rotulo) || 'um arquivo' }));
    return v.length ? v : ENVIOS_PADRAO;
  });
  protected readonly feitos = signal(0);
  private readonly resultados = signal<readonly ResultadoEnvio[]>([]);
  protected readonly concluidas = signal<ReadonlySet<Central>>(new Set());
  protected readonly ultimo = computed(() => this.resultados().at(-1) ?? null);
  protected readonly ultimoEnvio = computed(() => (this.feitos() > 0 ? this.envios()[this.feitos() - 1] : null));
  protected readonly proximoEnvio = computed(() => this.envios()[this.feitos()] ?? null);
  private readonly tabela = computed<TabelaSwitch>(() => this.ultimo()?.tabela ?? {});
  protected readonly linhasTabela = computed(() => Object.entries(this.tabela()).map(([nome, porta]) => ({ nome, porta })).sort((a, b) => a.porta - b.porta));

  protected readonly hosts = computed(() => {
    const u = this.ultimo();
    const e = this.ultimoEnvio();
    return Object.keys(PORTAS_HS).map((nome) => {
      const p = POS_HS[nome];
      let papel = '';
      let legenda = `tomada ${PORTAS_HS[nome]}`;
      if (u && e) {
        if (nome === e.de) { papel = 'enviou'; legenda = 'enviou'; }
        else if (u.copias.includes(nome)) {
          papel = nome === e.para ? 'recebeu' : 'descartou';
          legenda = nome === e.para ? 'recebeu' : 'descartou: não era para mim';
        }
      }
      return { nome, porta: PORTAS_HS[nome], x: p.x, y: p.y, papel, legenda };
    });
  });

  protected readonly viagens = computed(() => {
    const u = this.ultimo();
    const e = this.ultimoEnvio();
    if (!u || !e) return [];
    const k = `${this.central()}-${this.feitos()}`;
    const a = POS_HS[e.de];
    const ida = { chave: k + 'ida', x0: a.x, y0: a.y, x1: 50, y1: 50, atraso: 0, copia: false, descarta: false };
    const voltas = u.copias.map((c, i) => {
      const b = POS_HS[c];
      return { chave: k + c + i, x0: 50, y0: 50, x1: b.x, y1: b.y, atraso: 1600, copia: true, descarta: c !== e.para };
    });
    return [ida, ...voltas];
  });

  protected readonly explicaHs = computed(() => {
    const u = this.ultimo();
    const e = this.ultimoEnvio();
    if (!u || !e) {
      return this.central() === 'hub'
        ? 'O hub é o aparelho mais antigo e simples: tudo que entra numa tomada ele repete em todas as outras. Toque em Enviar e veja quem recebe.'
        : 'O switch aprende em qual tomada está cada computador. Toque em Enviar e acompanhe a memória dele, embaixo.';
    }
    const outros = u.copias.filter((c) => c !== e.para);
    if (this.central() === 'hub') {
      return `O hub repetiu "${e.rotulo}" nas tomadas de ${lista(u.copias)}. Só ${e.para} aproveita; ${lista(outros)} recebe${outros.length > 1 ? 'm' : ''} e joga${outros.length > 1 ? 'm' : ''} fora. Enquanto isso, o fio fica ocupado para todo mundo.`;
    }
    if (u.inundou) {
      return `O switch anotou: ${e.de} está na tomada ${PORTAS_HS[e.de]}. Ele ainda não sabe onde está ${e.para}, então desta vez mandou para todas as tomadas, como um hub. Quando ${e.para} responder, ele aprende.`;
    }
    return `${u.aprendeu ? `O switch anotou que ${e.de} está na tomada ${PORTAS_HS[e.de]}. ` : ''}Ele já sabia que ${e.para} está na tomada ${PORTAS_HS[e.para]} e entregou só lá. ${lista(Object.keys(PORTAS_HS).filter((n) => n !== e.de && n !== e.para))} nem ficaram sabendo.`;
  });

  protected readonly descricaoHs = computed(() =>
    `${this.central() === 'hub' ? 'Hub' : 'Switch'} no meio, ligado a Ana (tomada 1), Bruno (2), Carla (3) e Davi (4). ${this.explicaHs()}`);

  // ---- meios ----
  protected readonly posDistancia = signal(50);
  protected readonly paredes = signal(0);
  /** Escala logarítmica: 0 → 1 m, 100 → 50 km. */
  protected readonly metros = computed(() => Math.round(Math.pow(10, (this.posDistancia() / 100) * Math.log10(50000))));
  protected readonly distanciaTexto = computed(() => {
    const m = this.metros();
    return m >= 1000 ? `${(m / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km` : `${m} m`;
  });
  protected readonly meios = computed(() => MEIOS.map((m) => ({ ...m, sinal: sinal(m.id, this.metros(), this.paredes()) as Sinal })));
  protected readonly explicaMeios = computed(() => {
    const s = Object.fromEntries(this.meios().map((m) => [m.id, m.sinal])) as Record<Meio, Sinal>;
    const d = this.distanciaTexto();
    if (s['sem-fio'] === 'bom') return `A ${d}, os três chegam bem. Para curtas distâncias, o Wi-Fi resolve sem cabo.`;
    if (s.cobre === 'bom') {
      return `A ${d}${this.paredes() ? ` e com ${this.paredes()} parede${this.paredes() > 1 ? 's' : ''}` : ''}, o Wi-Fi ${s['sem-fio'] === 'fraco' ? 'já falha' : 'não chega'}. O cabo de cobre ainda vai bem: ele aguenta até ${ALCANCE.cobre.bom} m por trecho.`;
    }
    if (s.fibra === 'bom') return `A ${d}, só a fibra chega bem. É por isso que ela liga prédios entre si e leva a internet da operadora até a empresa.`;
    return `A ${d}, nem a fibra de prédio chega sozinha: a operadora usa equipamentos no meio do caminho para regenerar o sinal.`;
  });

  // ---- tutorial e exercício ----
  readonly exercicioConcluido = computed<boolean | null>(() => {
    switch (this.modo()) {
      case 'explorar': return this.faltamVer() === 0;
      case 'identificar': return this.desafioFim();
      case 'hub-switch': return this.centrais().every((c) => this.concluidas().has(c));
      default: return null;
    }
  });

  readonly passosGuia = computed<readonly PassoGuia[]>(() => {
    switch (this.modo()) {
      case 'identificar': {
        const d = this.desafios()[0];
        return [
          { alvo: '.ra-desafio', texto: 'Cada desafio conta uma situação do escritório. Leia e pense em qual aparelho resolve: não precisa decorar nomes, pense no que cada um faz.' },
          { alvo: `.ra-no-bt[data-id="${d.resposta}"]`, clicar: true, texto: `Vamos fazer o primeiro juntos. "${resumo(d.pergunta)}" A resposta é este aparelho: toque nele.` },
          { alvo: '.vz-explica', texto: 'Aqui aparece o porquê. Se tocar no aparelho errado, a cena conta o que ele faz de verdade, e você tenta de novo. Siga com os próximos desafios.' },
        ];
      }
      case 'hub-switch':
        return [
          { alvo: '.ra-no-central', texto: `Quatro computadores ligados a um ${this.centrais().length > 1 ? 'aparelho no meio. Primeiro ele é um hub; depois você troca para o switch' : this.central()}. A pergunta é: quando a Ana manda algo para a Carla, quem mais recebe?` },
          { alvo: '.ra-hs-acao .btn-primary', clicar: true, texto: 'Toque em Enviar para a Ana mandar a planilha para a Carla. Repare em quem fica verde (recebeu) e quem fica vermelho (recebeu sem precisar e jogou fora).' },
          { alvo: '.ra-tabela', texto: 'Aqui fica a memória do aparelho do meio. O hub não lembra de nada; o switch vai anotando em qual tomada está cada um. Faça os outros envios e acompanhe.' },
          ...(this.centrais().length > 1 ? [{ alvo: '.ra-centrais', texto: 'Terminou os envios? Troque para o switch e faça os mesmos envios. Compare quem recebe cópia em cada um.' }] : []),
        ];
      case 'meios':
        return [
          { alvo: '.ra-ctl input', texto: 'Arraste para aumentar a distância entre os dois aparelhos. Comece perto, a poucos metros, e vá afastando: veja em que ponto cada meio deixa de chegar.' },
          { alvo: '.ra-ctl-curto input', texto: 'Paredes atrapalham o Wi-Fi, que viaja pelo ar. Coloque uma ou duas e veja o alcance do sem fio encolher; os cabos não mudam.' },
          { alvo: '.vz-explica', texto: 'Aqui a cena resume o que mudou e por quê. Explore até ver os três meios chegarem bem, fraco e não chegarem.' },
        ];
      default:
        return [
          { alvo: '.ra-no-bt[data-id="internet"]', texto: 'Esta é a rede de um escritório. Os dados chegam pela operadora, à esquerda, e seguem pelos cabos até os computadores. A cor da linha mostra o tipo de cabo.' },
          { alvo: '.ra-no-bt[data-id="modem"]', clicar: true, texto: 'O primeiro aparelho depois da operadora é o modem. Toque nele para ver o que ele faz e onde fica.' },
          { alvo: '.ra-ficha', texto: 'A ficha conta o que o aparelho faz e onde você o encontra no escritório. Repare que o cabo dele acende no desenho.' },
          { alvo: '.vz-cab .vz-chip', texto: 'Faltam o roteador, o switch e o ponto de acesso. Toque em cada um, na ordem dos cabos, e veja por onde os dados passam.' },
        ];
    }
  });
  readonly chaveGuia = computed(() => 'rede-aparelhos:' + this.modo());

  constructor() {
    effect(() => {
      const d = this.dados();
      untracked(() => {
        const ini = this.modo() === 'explorar' && ESCRITORIO.some((n) => n.id === d?.destaque) ? d.destaque! : null;
        this.sel.set(ini);
        this.vistos.set(ini ? new Set([ini]) : new Set());
        this.desafio.set(0);
        this.certos.set(new Set());
        this.errado.set(null);
        this.retorno.set(null);
        this.central.set(this.centrais()[0]);
        this.concluidas.set(new Set());
        this.recomecarHs();
        const dist = Number(d?.distancia);
        this.posDistancia.set(Number.isFinite(dist) && dist > 0 ? Math.round((Math.log10(Math.min(50000, Math.max(1, dist))) / Math.log10(50000)) * 100) : 50);
        this.paredes.set(0);
      });
    });
  }

  protected tocar(id: string): void {
    if (this.modo() === 'explorar') {
      this.sel.set(id);
      this.vistos.update((s) => new Set([...s, id]));
      return;
    }
    const d = this.desafioAtual();
    if (!d) return;
    const n = ESCRITORIO.find((x) => x.id === id)!;
    if (id === d.resposta) {
      this.certos.update((s) => new Set([...s, id]));
      this.errado.set(null);
      this.retorno.set({ ok: true, texto: `Isso: ${n.rotulo.toLowerCase()}. ${d.explicacao}` });
      this.desafio.update((i) => i + 1);
    } else {
      this.errado.set(id);
      this.retorno.set({ ok: false, texto: `${n.rotulo} não. ${n.faz} Releia o desafio e tente outro aparelho.` });
    }
  }

  protected trocarCentral(c: Central): void {
    this.central.set(c);
    this.recomecarHs();
  }

  protected fazerEnvio(): void {
    const e = this.proximoEnvio();
    if (!e) return;
    const r = enviar(this.central(), PORTAS_HS, this.tabela(), e);
    this.resultados.update((l) => [...l, r]);
    this.feitos.update((f) => f + 1);
    if (this.feitos() >= this.envios().length) this.concluidas.update((s) => new Set([...s, this.central()]));
  }

  protected recomecarHs(): void {
    this.feitos.set(0);
    this.resultados.set([]);
  }

  protected mudarDistancia(ev: Event): void {
    this.posDistancia.set(Number((ev.target as HTMLInputElement).value));
  }

  protected mudarParedes(ev: Event): void {
    this.paredes.set(Number((ev.target as HTMLInputElement).value));
  }
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}

function lista(nomes: readonly string[]): string {
  if (nomes.length <= 1) return nomes.join('');
  return nomes.slice(0, -1).join(', ') + ' e ' + nomes.at(-1);
}

function resumo(t: string): string {
  return t.length > 140 ? t.slice(0, 137) + '…' : t;
}
