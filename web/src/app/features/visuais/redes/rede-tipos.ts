import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import { Icone } from '../../../shared/icone';
import type { PassoGuia } from '../comum/guia';
import { Aparelho } from './aparelho';

/**
 * Cena "rede-tipos": os tipos de rede pelo tamanho da área que cobrem, uma dentro da outra (PAN dentro da LAN,
 * dentro da MAN, dentro da WAN), mais os casos especiais (WLAN, SAN, VPN e nuvem), cada um no lugar onde acontece.
 *
 * ```yaml
 * visual:
 *   componente: rede-tipos
 *   modo: explorar        # explorar (padrão): toque nos rótulos para ver cada tipo
 *                         # classificar: casos do dia a dia para a pessoa dizer o tipo, tocando na cena
 *   casos:                # classificar (opcional; há oito casos padrão)
 *     - { texto: "O fone Bluetooth do técnico ligado ao celular dele.", tipo: pan }
 * ```
 *
 * Tipos: pan, lan, wlan, man, wan, san, vpn, nuvem. Exercício (trava o Continuar): classificar todos os casos.
 */
export interface DadosRedeTipos {
  readonly componente?: string;
  readonly modo?: 'explorar' | 'classificar';
  readonly titulo?: string;
  readonly casos?: readonly { readonly texto: string; readonly tipo: string }[];
}

type Tipo = 'pan' | 'lan' | 'wlan' | 'man' | 'wan' | 'san' | 'vpn' | 'nuvem';

const TIPOS: Readonly<Record<Tipo, { sigla: string; nome: string; area: string; texto: string; exemplo: string }>> = {
  pan: {
    sigla: 'PAN', nome: 'Rede pessoal', area: 'em volta de você',
    texto: 'Alcança poucos metros, em volta de uma pessoa. Liga os aparelhos que ela carrega, quase sempre por Bluetooth.',
    exemplo: 'O fone sem fio e o relógio conectados ao celular.',
  },
  lan: {
    sigla: 'LAN', nome: 'Rede local', area: 'um prédio',
    texto: 'Cobre um lugar só: uma casa, um andar, um prédio. Os aparelhos se ligam pelo switch e pelos pontos de acesso do próprio local, e a própria empresa cuida dela.',
    exemplo: 'Os computadores e a impressora do escritório, ligados ao mesmo switch.',
  },
  wlan: {
    sigla: 'WLAN', nome: 'Rede local sem fio', area: 'o Wi-Fi do prédio',
    texto: 'É uma LAN em que os aparelhos se ligam pelo ar, sem cabo: o Wi-Fi. O alcance é o mesmo de uma LAN, um prédio ou parte dele.',
    exemplo: 'Os notebooks da sala de reunião no Wi-Fi da empresa.',
  },
  man: {
    sigla: 'MAN', nome: 'Rede metropolitana', area: 'uma cidade',
    texto: 'Cobre uma cidade ou região. Liga prédios da mesma cidade, normalmente por fibra de uma operadora.',
    exemplo: 'A fábrica e o escritório, em bairros diferentes, ligados por fibra.',
  },
  wan: {
    sigla: 'WAN', nome: 'Rede de longa distância', area: 'cidades, estados e países',
    texto: 'Liga redes distantes, em outras cidades, estados ou países, usando a estrutura das operadoras. A internet é a maior WAN que existe.',
    exemplo: 'A matriz falando com a filial de outro estado.',
  },
  san: {
    sigla: 'SAN', nome: 'Rede de armazenamento', area: 'dentro do data center',
    texto: 'Uma rede separada e muito rápida, dentro do data center, só para os servidores gravarem e lerem nos discos de um equipamento de armazenamento (o storage). Ninguém do escritório usa diretamente.',
    exemplo: 'Os servidores do ERP gravando os dados nos discos do storage.',
  },
  vpn: {
    sigla: 'VPN', nome: 'Rede privada virtual', area: 'um túnel pela internet',
    texto: 'Um túnel protegido que passa por dentro da internet e faz um aparelho distante funcionar como se estivesse na rede da empresa. Ninguém no caminho consegue ler o que passa pelo túnel.',
    exemplo: 'O técnico, de casa, abrindo o ERP como se estivesse no escritório.',
  },
  nuvem: {
    sigla: 'Nuvem', nome: 'Nuvem', area: 'servidores de um provedor',
    texto: 'Servidores e redes de um provedor (como Microsoft, Amazon ou Google), usados pela internet. A empresa usa o serviço sem ter nem cuidar do equipamento.',
    exemplo: 'O e-mail da empresa rodando nos servidores da Microsoft.',
  },
};

const CASOS_PADRAO: readonly { texto: string; tipo: Tipo }[] = [
  { texto: 'O fone Bluetooth do técnico, ligado ao celular dele.', tipo: 'pan' },
  { texto: 'Os computadores do comercial, ligados por cabo ao switch do 2º andar.', tipo: 'lan' },
  { texto: 'Os notebooks da sala de reunião, ligados ao Wi-Fi da empresa.', tipo: 'wlan' },
  { texto: 'Uma fibra ligando a fábrica ao escritório comercial, do outro lado da mesma cidade.', tipo: 'man' },
  { texto: 'A matriz trocando dados com a filial, que fica em outro estado.', tipo: 'wan' },
  { texto: 'Os servidores do data center gravando nos discos do storage, por uma rede só deles.', tipo: 'san' },
  { texto: 'O técnico, de casa, abrindo o ERP como se estivesse dentro da empresa.', tipo: 'vpn' },
  { texto: 'O e-mail da empresa rodando em servidores da Microsoft, que a equipe usa pela internet.', tipo: 'nuvem' },
];

@Component({
  selector: 'td-vz-rede-tipos',
  imports: [Icone, Aparelho],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz rt" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        @if (classificar()) {
          <span class="vz-chip" [class.ok]="fim()">{{ fim() ? 'Todos classificados' : 'Caso ' + (caso() + 1) + ' de ' + casos().length }}</span>
        }
      </div>
      <div class="vz-palco rt-palco">
        @if (classificar()) {
          <div class="rt-caso" aria-live="polite">
            @if (!fim()) {
              <span class="rt-k">Caso {{ caso() + 1 }}: que tipo de rede é esta?</span>
              <p>{{ casoAtual()?.texto }}</p>
            } @else {
              <span class="rt-k ok">Pronto</span>
              <p>O tamanho da área separa PAN, LAN, MAN e WAN. WLAN é a LAN sem fio; SAN fica dentro do data center; VPN é um túnel pela internet; nuvem é usar a rede e os servidores de um provedor.</p>
            }
          </div>
        }

        <div class="rt-zona rt-wan" [class.sel]="marcado() === 'wan'">
          <button type="button" class="rt-rot" data-tipo="wan" [class.certo]="certos().has('wan')" [class.errado]="errado() === 'wan'" (click)="tocar('wan')"><b>WAN</b> cidades, estados, países</button>
          <div class="rt-corpo rt-corpo-wan">
            <div class="rt-zona rt-man" [class.sel]="marcado() === 'man'">
              <button type="button" class="rt-rot" data-tipo="man" [class.certo]="certos().has('man')" [class.errado]="errado() === 'man'" (click)="tocar('man')"><b>MAN</b> uma cidade</button>
              <div class="rt-corpo">
                <div class="rt-zona rt-lan" [class.sel]="marcado() === 'lan'">
                  <button type="button" class="rt-rot" data-tipo="lan" [class.certo]="certos().has('lan')" [class.errado]="errado() === 'lan'" (click)="tocar('lan')"><b>LAN</b> um prédio</button>
                  <div class="rt-corpo">
                    <div class="rt-zona rt-pan" [class.sel]="marcado() === 'pan'">
                      <button type="button" class="rt-rot" data-tipo="pan" [class.certo]="certos().has('pan')" [class.errado]="errado() === 'pan'" (click)="tocar('pan')"><b>PAN</b> em volta de você</button>
                      <div class="rt-corpo rt-icones" aria-hidden="true">
                        <span class="rt-ap"><td-vz-aparelho tipo="celular" /></span><span class="rt-ap"><td-vz-aparelho tipo="fone" /></span>
                      </div>
                    </div>
                    <div class="rt-icones" aria-hidden="true">
                      <span class="rt-ap"><td-vz-aparelho tipo="desktop" /></span><span class="rt-ap"><td-vz-aparelho tipo="switch" /></span><span class="rt-ap"><td-vz-aparelho tipo="impressora" /></span>
                    </div>
                    <button type="button" class="rt-esp" data-tipo="wlan" [class.sel]="marcado() === 'wlan'" [class.certo]="certos().has('wlan')" [class.errado]="errado() === 'wlan'" (click)="tocar('wlan')">
                      <span class="rt-ap"><td-vz-aparelho tipo="ponto-acesso" /></span><span><b>WLAN</b> o Wi-Fi do prédio</span>
                    </button>
                  </div>
                </div>
                <div class="rt-longe" aria-hidden="true">
                  <span class="rt-fibra"></span>
                  <span class="rt-ap grande"><td-vz-aparelho tipo="predio" /></span><span class="rt-leg">fábrica, outro bairro</span>
                </div>
              </div>
            </div>
            <div class="rt-coluna">
              <div class="rt-longe" aria-hidden="true">
                <span class="rt-ap grande"><td-vz-aparelho tipo="predio" /></span><span class="rt-leg">filial, outro estado</span>
              </div>
              <button type="button" class="rt-esp" data-tipo="nuvem" [class.sel]="marcado() === 'nuvem'" [class.certo]="certos().has('nuvem')" [class.errado]="errado() === 'nuvem'" (click)="tocar('nuvem')">
                <span class="rt-ap"><td-vz-aparelho tipo="internet" /></span><span><b>Nuvem</b> servidores de um provedor</span>
              </button>
              <button type="button" class="rt-esp" data-tipo="san" [class.sel]="marcado() === 'san'" [class.certo]="certos().has('san')" [class.errado]="errado() === 'san'" (click)="tocar('san')">
                <span class="rt-ap"><td-vz-aparelho tipo="servidor" /></span><span class="rt-ap"><td-vz-aparelho tipo="storage" /></span><span><b>SAN</b> dentro do data center</span>
              </button>
              <button type="button" class="rt-esp rt-vpn" data-tipo="vpn" [class.sel]="marcado() === 'vpn'" [class.certo]="certos().has('vpn')" [class.errado]="errado() === 'vpn'" (click)="tocar('vpn')">
                <span class="rt-ap"><td-vz-aparelho tipo="notebook" /></span><span class="rt-tunel" aria-hidden="true"><td-icone nome="lock" [tamanho]="12" /></span><span><b>VPN</b> túnel até a empresa</span>
              </button>
            </div>
          </div>
        </div>

        @if (!classificar()) {
          @if (fichaTipo(); as t) {
            <div class="rt-ficha" aria-live="polite">
              <b class="rt-ficha-t">{{ t.sigla }} · {{ t.nome }} <span>({{ t.area }})</span></b>
              <p>{{ t.texto }}</p>
              <p class="rt-ex"><td-icone nome="lightbulb" [tamanho]="14" /> {{ t.exemplo }}</p>
            </div>
          } @else {
            <p class="vz-explica">Toque nos rótulos. Comece pela PAN, a menor, no meio, e vá abrindo: cada rede cabe dentro da seguinte. Depois veja os casos especiais à direita.</p>
          }
        } @else if (retorno(); as r) {
          <p class="vz-explica" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p>
        }
      </div>
    </figure>
  `,
  styles: `
    .rt-palco { display: flex; flex-direction: column; gap: 12px; }
    .rt-palco .vz-explica { margin: 0; }
    .rt-caso { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .rt-caso p { margin: 4px 0 0; font-size: var(--t-15, 15px); line-height: 1.5; color: var(--ink); }
    .rt-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
    .rt-k.ok { color: var(--ok-ink); }
    .rt-zona { border-radius: 16px; border: 2px solid var(--zc); background: color-mix(in srgb, var(--zc) 7%, var(--surface)); padding: 8px; display: flex; flex-direction: column; gap: 8px; transition: box-shadow var(--dur), background var(--dur); }
    .rt-wan { --zc: #7a6be0; }
    .rt-man { --zc: #3fa0c4; }
    .rt-lan { --zc: var(--accent); }
    .rt-pan { --zc: #d07a3a; align-self: flex-start; }
    .rt-zona.sel { box-shadow: 0 0 0 4px color-mix(in srgb, var(--zc) 30%, transparent); background: color-mix(in srgb, var(--zc) 14%, var(--surface)); }
    .rt-corpo { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    .rt-corpo-wan { align-items: stretch; }
    .rt-corpo-wan > .rt-man { flex: 1 1 380px; }
    .rt-man .rt-corpo > .rt-lan { flex: 1 1 280px; }
    .rt-rot {
      align-self: flex-start; display: inline-flex; gap: 6px; align-items: baseline; border: 1.5px solid var(--zc, var(--line-strong)); background: var(--surface);
      border-radius: 999px; padding: 3px 11px; font: inherit; font-size: var(--t-12); color: var(--ink-2); cursor: pointer;
    }
    .rt-rot b { font-size: 13px; color: var(--ink); }
    .rt-rot:hover, .rt-rot:focus-visible, .rt-esp:hover, .rt-esp:focus-visible { outline: none; box-shadow: 0 0 0 3px var(--accent-soft); }
    .rt-icones { display: flex; gap: 6px; flex-wrap: wrap; }
    .rt-ap { width: 34px; height: 34px; color: var(--ink-2); display: inline-grid; }
    .rt-ap td-vz-aparelho { width: 34px; height: 34px; }
    .rt-ap.grande, .rt-ap.grande td-vz-aparelho { width: 40px; height: 40px; }
    .rt-esp {
      display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px 5px 6px; border-radius: 12px; border: 1.5px dashed var(--line-strong);
      background: var(--surface); font: inherit; font-size: var(--t-12); color: var(--ink-2); cursor: pointer; text-align: left;
    }
    .rt-esp b { font-size: 13px; color: var(--ink); margin-right: 4px; }
    .rt-esp.sel { border-style: solid; border-color: var(--accent); background: var(--accent-soft); }
    .rt-rot.certo, .rt-esp.certo { border-color: var(--ok); border-style: solid; background: var(--ok-soft); }
    .rt-rot.errado, .rt-esp.errado { border-color: var(--risk); border-style: solid; background: var(--risk-soft); animation: rt-nao .4s; }
    @keyframes rt-nao { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
    .rt-longe { display: flex; align-items: center; gap: 8px; }
    .rt-leg { font-size: 11.5px; color: var(--ink-3); }
    .rt-fibra { width: 34px; border-top: 2.6px solid var(--warn); }
    .rt-coluna { display: flex; flex-direction: column; gap: 8px; flex: 1 1 200px; justify-content: center; }
    .rt-tunel { display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 14px; border-radius: 7px; border: 1.5px dashed var(--ok); color: var(--ok-ink); }
    .rt-ficha { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); animation: vz-surge var(--dur-slow) var(--ease); }
    .rt-ficha-t { font-size: 15px; color: var(--ink); }
    .rt-ficha-t span { font-weight: 400; color: var(--ink-3); font-size: var(--t-13); }
    .rt-ficha p { margin: 6px 0 0; font-size: var(--t-14); line-height: 1.5; color: var(--ink-2); }
    .rt-ex { display: flex; gap: 6px; align-items: flex-start; color: var(--ink) !important; }
    @media (max-width: 640px) {
      .rt-zona { padding: 6px; border-radius: 13px; }
      .rt-corpo-wan > .rt-man, .rt-man .rt-corpo > .rt-lan { flex-basis: 100%; }
    }
  `,
})
export default class RedeTipos {
  readonly dados = input.required<DadosRedeTipos>();

  protected readonly classificar = computed(() => this.dados()?.modo === 'classificar');
  protected readonly titulo = computed(() => texto(this.dados()?.titulo) || (this.classificar() ? 'Que tipo de rede é esta?' : 'Os tipos de rede, do menor ao maior'));

  protected readonly casos = computed(() => {
    const c = Array.isArray(this.dados()?.casos) ? this.dados().casos! : [];
    const v = c.filter((x) => x && texto(x.texto) && x.tipo in TIPOS).map((x) => ({ texto: texto(x.texto), tipo: x.tipo as Tipo }));
    return v.length ? v : CASOS_PADRAO;
  });
  protected readonly caso = signal(0);
  protected readonly casoAtual = computed(() => this.casos()[this.caso()] ?? null);
  protected readonly fim = computed(() => this.caso() >= this.casos().length);
  protected readonly certos = signal<ReadonlySet<Tipo>>(new Set());
  protected readonly errado = signal<Tipo | null>(null);
  protected readonly retorno = signal<{ ok: boolean; texto: string } | null>(null);

  protected readonly sel = signal<Tipo | null>(null);
  protected readonly marcado = computed(() => (this.classificar() ? null : this.sel()));
  protected readonly fichaTipo = computed(() => (this.sel() ? TIPOS[this.sel()!] : null));

  readonly exercicioConcluido = computed<boolean | null>(() => (this.classificar() ? this.fim() : null));

  readonly passosGuia = computed<readonly PassoGuia[]>(() => {
    if (this.classificar()) {
      const c = this.casos()[0];
      return [
        { alvo: '.rt-caso', texto: 'Cada caso descreve uma ligação do dia a dia. Pergunte: que distância essa rede cobre? Ou é um dos casos especiais, à direita?' },
        { alvo: `[data-tipo="${c.tipo}"]`, clicar: true, texto: `Vamos fazer o primeiro juntos: "${c.texto}" ${c.tipo === 'pan' ? 'São aparelhos em volta de uma pessoa, a poucos metros: é a PAN. Toque nela.' : `A resposta é ${TIPOS[c.tipo].sigla}. Toque nela.`}` },
        { alvo: '.vz-explica', texto: 'Aqui aparece o porquê. Se escolher errado, a cena explica o que aquele tipo é de verdade, e você tenta de novo. Siga com os outros casos.' },
      ];
    }
    return [
      { alvo: '[data-tipo="pan"]', clicar: true, texto: 'As redes estão uma dentro da outra, da menor para a maior. Comece pela menor, a PAN, que cobre só o espaço em volta de uma pessoa. Toque nela.' },
      { alvo: '.rt-ficha', texto: 'A ficha diz o que a rede cobre e dá um exemplo. Agora vá abrindo: LAN (um prédio), MAN (uma cidade) e WAN (o resto do mundo).' },
      { alvo: '.rt-coluna', texto: 'À direita ficam os casos especiais: nuvem, SAN e VPN. A WLAN está dentro da LAN. Toque neles também.' },
    ];
  });
  readonly chaveGuia = computed(() => 'rede-tipos:' + (this.classificar() ? 'classificar' : 'explorar'));

  constructor() {
    effect(() => {
      this.dados();
      untracked(() => {
        this.caso.set(0);
        this.certos.set(new Set());
        this.errado.set(null);
        this.retorno.set(null);
        this.sel.set(null);
      });
    });
  }

  protected tocar(t: Tipo): void {
    if (!this.classificar()) {
      this.sel.set(t);
      return;
    }
    const c = this.casoAtual();
    if (!c) return;
    const info = TIPOS[t];
    if (t === c.tipo) {
      this.certos.update((s) => new Set([...s, t]));
      this.errado.set(null);
      this.retorno.set({ ok: true, texto: `Isso: ${info.sigla}, ${info.nome.toLowerCase()} (${info.area}). ${info.texto}` });
      this.caso.update((i) => i + 1);
    } else {
      this.errado.set(t);
      this.retorno.set({ ok: false, texto: `${info.sigla} não: ${info.sigla} é ${info.nome.toLowerCase()}, ${info.area}. Releia o caso: que distância ele cobre, ou que jeito especial de ligar ele usa?` });
    }
  }
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}
