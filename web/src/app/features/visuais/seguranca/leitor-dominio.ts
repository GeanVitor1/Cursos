import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import { Icone } from '../../../shared/icone';
import { Passos } from '../comum/passos';
import { EnderecoLido, LetraComparada, compararLetras, lerEndereco, pertenceA } from './dominio';

/**
 * Cena "leitor-dominio": como ler um endereço (link ou e-mail) para saber quem é o dono. O endereço aparece
 * desmontado em pedaços; a animação lê de trás para frente (fim do nome → terminação → dono → enfeite → veredito)
 * e a pessoa pode tocar no pedaço que acha que é o dono antes de ver a resposta. Com `oficial`, o veredito diz se o
 * endereço pertence a ele e, no modo `comparar`, mostra letra por letra onde um sósia difere. Há um campo para
 * testar qualquer endereço (nada sai do navegador).
 *
 * ```yaml
 * visual:
 *   componente: leitor-dominio
 *   oficial: daten.com.br            # opcional: o domínio verdadeiro, para o veredito
 *   modo: comparar                   # ler (padrão) | comparar (sósias: letra por letra)
 *   enderecos:
 *     - "https://portal.daten.com.br/entrar"
 *     - endereco: "https://portal.daten.com.br.acesso-seguro.net/entrar"
 *       nota: O nome da Daten está no começo, enfeitando.
 *     - { endereco: rnicrosoft.com, oficial: microsoft.com }   # oficial próprio deste endereço
 * ```
 */
export interface DadosLeitorDominio {
  readonly componente?: string;
  readonly titulo?: string;
  readonly oficial?: string;
  readonly modo?: 'ler' | 'comparar';
  readonly enderecos: readonly (string | { readonly endereco: string; readonly nota?: string; readonly oficial?: string })[];
}

type Papel = 'enfeite' | 'nome' | 'terminacao';

interface Pedaco {
  readonly texto: string;
  readonly papel: Papel;
  /** Ponto que segue o pedaço (só visual). */
  readonly ponto: boolean;
}

interface Item {
  readonly endereco: string;
  readonly nota: string;
  /** Oficial deste endereço (vazio: o oficial geral da cena). */
  readonly oficial: string;
  readonly lido: EnderecoLido;
}

const PADRAO: readonly Item[] = [
  'https://portal.daten.com.br/entrar',
  'https://portal.daten.com.br.acesso-seguro.net/entrar',
  'suporte@daten-ti.com',
].map((e) => ({ endereco: e, nota: '', oficial: '', lido: lerEndereco(e) }));

const TOTAL_PASSOS = 5;

@Component({
  selector: 'td-vz-leitor-dominio',
  imports: [Icone, Passos],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz ld" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        @if (oficial()) {
          <span class="vz-chip acento ld-oficial"><td-icone nome="shield-check" [tamanho]="13" /> Oficial: {{ oficialDono() }}</span>
        }
      </div>
      <div class="vz-palco ld-palco">
        <div class="ld-lista" role="tablist" aria-label="Endereços">
          @for (it of itens(); track $index) {
            <button type="button" role="tab" class="ld-tab" [attr.aria-selected]="$index === atual()" (click)="escolher($index)">
              @if (veredito($index); as v) {
                <span class="ld-tab-ic" [class.ok]="v === 'ok'" [class.risco]="v === 'risco'"><td-icone [nome]="v === 'ok' ? 'check' : 'x'" [tamanho]="11" /></span>
              } @else {
                <span class="ld-tab-ic">{{ $index + 1 }}</span>
              }
              <span class="ld-tab-t">{{ curto(it.endereco) }}</span>
            </button>
          }
        </div>

        @if (item(); as it) {
          <div class="ld-endereco" [attr.data-passo]="passo()" role="group" [attr.aria-label]="'Endereço: ' + it.endereco + '. Toque no pedaço que você acha que é o dono.'">
            @if (it.lido.protocolo) { <span class="ld-fixo ld-proto">{{ it.lido.protocolo }}</span> }
            @if (it.lido.usuario) { <span class="ld-fixo ld-usuario">{{ it.lido.usuario }}</span> }
            @for (p of pedacos(); track $index) {
              <button type="button" class="ld-ped" [attr.data-papel]="p.papel" [class.escolhido]="palpite() === $index"
                [attr.aria-label]="'Pedaço ' + p.texto" (click)="palpitar($index)">{{ p.texto }}</button>@if (p.ponto) {<span class="ld-ponto">.</span>}
            }
            @if (it.lido.porta) { <span class="ld-fixo">{{ it.lido.porta }}</span> }
            @if (it.lido.caminho) { <span class="ld-fixo ld-caminho">{{ it.lido.caminho }}</span> }
          </div>

          <div class="ld-regua" aria-hidden="true">
            @if (passo() >= 1) { <span class="ld-etq terminacao">terminação</span> }
            @if (passo() >= 2) { <span class="ld-etq nome">dono</span> }
            @if (passo() >= 3 && temEnfeite()) { <span class="ld-etq enfeite">enfeite: o dono escreve o que quiser</span> }
          </div>

          @if (retornoPalpite(); as r) {
            <div class="vz-explica" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</div>
          }

          @if (passo() === 4) {
            <div class="ld-veredito" [attr.data-tom]="tomVeredito()" aria-live="polite">
              <div class="ld-ver-l">
                <span class="ld-ver-ic"><td-icone [nome]="tomVeredito() === 'ok' ? 'shield-check' : tomVeredito() === 'risco' ? 'alert-triangle' : 'info'" [tamanho]="18" /></span>
                <span>Dono: <b class="ld-mono">{{ it.lido.dono || '?' }}</b>
                  @if (oficial()) { @if (pertence()) { · é {{ oficialDono() }} } @else { · não é {{ oficialDono() }} } }
                </span>
              </div>
              @if (comparar() && oficial() && !pertence() && comparacao().length) {
                <div class="ld-comp" aria-label="Comparação letra por letra com o oficial">
                  <div class="ld-comp-l"><span>Visto</span><code>@for (c of comparacao(); track $index) {<span [class.dif]="!c.igual">{{ c.visto || '·' }}</span>}</code></div>
                  <div class="ld-comp-l"><span>Oficial</span><code>@for (c of comparacao(); track $index) {<span [class.dif]="!c.igual">{{ c.oficial || '·' }}</span>}</code></div>
                  <span class="ld-comp-n">{{ difs() === 1 ? '1 diferença' : difs() + ' diferenças' }}: num olhar rápido, passa.</span>
                </div>
              }
              @if (it.nota) { <p class="ld-nota">{{ it.nota }}</p> }
            </div>
          }
        }

        <td-vz-passos [total]="totalPassos" [(atual)]="passo" [legenda]="narracao()" [intervalo]="3200" />

        <form class="ld-testar" (submit)="testar($event)">
          <label for="ld-campo-{{ uid }}">Teste outro endereço</label>
          <div class="ld-testar-l">
            <input id="ld-campo-{{ uid }}" type="text" inputmode="url" autocomplete="off" spellcheck="false" placeholder="cole um link ou e-mail"
              [value]="digitado()" (input)="digitado.set(campo($event))" />
            <button type="submit" class="btn btn-sm" [disabled]="!digitado().trim()">Ler</button>
          </div>
          <span class="ld-sub">Nada sai do navegador: a leitura é feita aqui, só com o texto.</span>
        </form>
      </div>
    </figure>
  `,
  styles: `
    .ld-oficial { margin-left: auto; }
    .ld-palco { display: flex; flex-direction: column; gap: 12px; }
    .ld-palco .vz-explica { margin: 0; }
    .ld-lista { display: flex; gap: 6px; flex-wrap: wrap; }
    .ld-tab { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; border: 1px solid var(--line-strong); background: var(--surface); color: var(--ink-2); border-radius: 999px; padding: 4px 10px 4px 4px; font: inherit; font-size: 12px; cursor: pointer; }
    .ld-tab[aria-selected="true"] { border-color: var(--accent); background: var(--accent-soft); color: var(--ink); }
    .ld-tab:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .ld-tab-ic { width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; background: var(--surface-3); font-weight: 700; font-size: 10.5px; flex: none; }
    .ld-tab-ic.ok { background: var(--ok); color: #fff; }
    .ld-tab-ic.risco { background: var(--risk); color: #fff; }
    .ld-tab-t { font-family: var(--f-mono); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    .ld-endereco { display: flex; flex-wrap: wrap; align-items: baseline; row-gap: 6px; padding: 18px 16px; background: var(--surface); border: 1px solid var(--line-strong); border-radius: 14px; font-family: var(--f-mono); font-size: clamp(15px, 2.4vw, 21px); line-height: 1.4; box-shadow: var(--shadow-1); word-break: break-all; }
    .ld-fixo { color: var(--ink-3); transition: opacity var(--dur) var(--ease); }
    .ld-ponto { color: var(--ink-3); }
    .ld-ped { font: inherit; color: var(--ink); background: transparent; border: 0; border-bottom: 2px solid transparent; border-radius: 4px; padding: 0 1px; cursor: pointer; transition: background var(--dur) var(--ease), color var(--dur) var(--ease), opacity var(--dur) var(--ease), border-color var(--dur) var(--ease); }
    .ld-ped:hover { background: var(--surface-2); }
    .ld-ped:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    .ld-ped.escolhido { border-bottom-color: var(--accent); }
    /* Passo 0: o fim do nome do servidor (o caminho perde força). */
    .ld-endereco[data-passo="0"] .ld-caminho, .ld-endereco[data-passo="0"] .ld-proto { opacity: .35; }
    /* Passo 1: a terminação. */
    .ld-endereco[data-passo="1"] .ld-ped[data-papel="terminacao"] { background: var(--info-soft, var(--accent-soft)); color: var(--accent-ink); }
    /* Passo 2 em diante: o dono (nome + terminação). */
    .ld-endereco:is([data-passo="2"], [data-passo="3"], [data-passo="4"]) .ld-ped:is([data-papel="nome"], [data-papel="terminacao"]) { background: var(--accent-soft); color: var(--accent-ink); font-weight: 700; }
    .ld-endereco:is([data-passo="1"], [data-passo="2"], [data-passo="3"], [data-passo="4"]) .ld-fixo { opacity: .35; }
    /* Passo 3: o enfeite. */
    .ld-endereco:is([data-passo="3"], [data-passo="4"]) .ld-ped[data-papel="enfeite"] { color: var(--ink-3); text-decoration: line-through; text-decoration-color: var(--warn); text-decoration-thickness: 2px; }
    .ld-endereco:is([data-passo="1"], [data-passo="2"]) .ld-ped[data-papel="enfeite"] { opacity: .45; }

    .ld-regua { display: flex; gap: 8px; flex-wrap: wrap; min-height: 22px; }
    .ld-etq { font-size: 11.5px; font-weight: 650; border-radius: 999px; padding: 2px 9px; animation: vz-surge var(--dur-slow) var(--ease) both; }
    .ld-etq.terminacao { background: var(--surface-2); color: var(--ink-2); }
    .ld-etq.nome { background: var(--accent-soft); color: var(--accent-ink); }
    .ld-etq.enfeite { background: var(--warn-soft); color: var(--warn-ink); }

    .ld-veredito { display: flex; flex-direction: column; gap: 10px; border-radius: 14px; padding: 12px 14px; background: var(--surface-2); border: 1px solid var(--line); animation: vz-surge var(--dur-slow) var(--ease) both; }
    .ld-veredito[data-tom="ok"] { background: var(--ok-soft); border-color: transparent; }
    .ld-veredito[data-tom="risco"] { background: var(--risk-soft); border-color: transparent; }
    .ld-ver-l { display: flex; gap: 10px; align-items: center; font-size: var(--t-14, 14px); }
    .ld-ver-ic { width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; background: var(--surface); flex: none; }
    .ld-veredito[data-tom="ok"] .ld-ver-ic { color: var(--ok-ink); }
    .ld-veredito[data-tom="risco"] .ld-ver-ic { color: var(--risk-ink); }
    .ld-mono { font-family: var(--f-mono); }
    .ld-nota { margin: 0; font-size: var(--t-13); color: var(--ink-2); }
    .ld-comp { display: flex; flex-direction: column; gap: 4px; background: var(--surface); border-radius: 10px; padding: 10px 12px; overflow-x: auto; }
    .ld-comp-l { display: flex; gap: 10px; align-items: center; font-size: var(--t-12); color: var(--ink-3); }
    .ld-comp-l > span { width: 52px; flex: none; }
    .ld-comp-l code { font-family: var(--f-mono); font-size: 17px; color: var(--ink); display: flex; }
    .ld-comp-l code span { width: 1.1ch; text-align: center; }
    .ld-comp-l code span.dif { background: var(--risk); color: #fff; font-weight: 700; border-radius: 3px; animation: vz-quente 1.2s var(--ease) 2; }
    .ld-comp-n { font-size: var(--t-12); color: var(--risk-ink); font-weight: 600; }

    .ld-testar { display: flex; flex-direction: column; gap: 4px; font-size: var(--t-13); }
    .ld-testar label { font-weight: 600; }
    .ld-testar-l { display: flex; gap: 8px; }
    .ld-testar input { flex: 1; min-width: 0; font-family: var(--f-mono); font-size: 13px; border: 1.5px solid var(--line-strong); border-radius: 8px; padding: 7px 10px; background: var(--surface); color: var(--ink); }
    .ld-testar input:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    .ld-sub { font-size: var(--t-12); color: var(--ink-3); }
    @media (max-width: 640px) {
      .ld-oficial { margin-left: 0; }
      .ld-endereco { padding: 14px 12px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .ld-ped, .ld-fixo { transition: none; }
      .ld-etq, .ld-veredito, .ld-comp-l code span.dif { animation: none; }
    }
  `,
})
export default class LeitorDominio {
  readonly dados = input.required<DadosLeitorDominio>();

  private static seq = 0;
  protected readonly uid = ++LeitorDominio.seq;
  protected readonly totalPassos = TOTAL_PASSOS;

  protected readonly titulo = computed(() => texto(this.dados()?.titulo) || 'Quem é o dono do endereço?');
  private readonly oficialGeral = computed(() => texto(this.dados()?.oficial).trim());
  protected readonly oficial = computed(() => this.item()?.oficial || this.oficialGeral());
  protected readonly oficialDono = computed(() => lerEndereco(this.oficial()).dono || this.oficial());
  protected readonly comparar = computed(() => this.dados()?.modo === 'comparar');

  private readonly extra = signal<Item | null>(null);
  protected readonly itens = computed<readonly Item[]>(() => {
    const brutos = Array.isArray(this.dados()?.enderecos) ? this.dados().enderecos : [];
    const lidos = brutos
      .map((e) => (typeof e === 'string' ? { endereco: e, nota: '', oficial: '' } : { endereco: texto(e?.endereco), nota: texto(e?.nota), oficial: texto(e?.oficial).trim() }))
      .filter((e) => e.endereco.trim())
      .map((e) => ({ ...e, lido: lerEndereco(e.endereco) }));
    const base = lidos.length ? lidos : PADRAO;
    const x = this.extra();
    return x ? [...base, x] : base;
  });

  protected readonly atual = signal(0);
  protected readonly passo = signal(0);
  protected readonly palpite = signal(-1);
  protected readonly digitado = signal('');
  private readonly vistos = signal<ReadonlySet<number>>(new Set());

  protected readonly item = computed(() => this.itens()[this.atual()] ?? null);

  protected readonly pedacos = computed<readonly Pedaco[]>(() => {
    const l = this.item()?.lido;
    if (!l || !l.host) return [];
    if (l.invalido) return [{ texto: l.host, papel: 'enfeite', ponto: false }];
    const deco = l.decoracao.replace(/\.$/, '');
    const partes: Pedaco[] = [];
    if (deco) for (const d of deco.split('.')) partes.push({ texto: d, papel: 'enfeite', ponto: true });
    partes.push({ texto: l.nome, papel: 'nome', ponto: true });
    const term = l.terminacao.split('.');
    term.forEach((t, i) => partes.push({ texto: t, papel: 'terminacao', ponto: i < term.length - 1 }));
    return partes;
  });

  protected readonly temEnfeite = computed(() => this.pedacos().some((p) => p.papel === 'enfeite'));
  protected readonly pertence = computed(() => !!this.oficial() && pertenceA(this.item()?.endereco ?? '', this.oficial()));
  protected readonly tomVeredito = computed(() => (!this.oficial() ? 'neutro' : this.pertence() ? 'ok' : 'risco'));
  protected readonly comparacao = computed<LetraComparada[]>(() => {
    const dono = this.item()?.lido.dono ?? '';
    return dono && this.oficialDono() ? compararLetras(dono, this.oficialDono()) : [];
  });
  protected readonly difs = computed(() => this.comparacao().filter((c) => !c.igual).length);

  protected readonly retornoPalpite = computed(() => {
    const i = this.palpite();
    const p = this.pedacos()[i];
    const l = this.item()?.lido;
    if (!p || !l) return null;
    if (p.papel === 'enfeite') {
      return { ok: false, texto: `"${p.texto}" é enfeite: fica à esquerda, e o dono escreve ali o que quiser. Olhe o que está colado no fim do nome.` };
    }
    return { ok: true, texto: `Isso. O dono é ${l.dono}: o nome colado antes da terminação .${l.terminacao}.` };
  });

  protected readonly narracao = computed(() => {
    const l = this.item()?.lido;
    if (!l) return '';
    if (l.invalido) {
      return 'Aqui não há um nome de dono para ler, porque o endereço não tem um nome com ponto ou é feito só de números. Endereço assim esconde quem está do outro lado, e por isso é motivo para desconfiar.';
    }
    const fim =
      l.tipo === 'email'
        ? 'Num e-mail, o domínio é tudo o que vem depois da arroba. Ele funciona como o sobrenome do endereço, que diz de que família ele é.'
        : l.tipo === 'link'
          ? 'Num link, o domínio funciona como o sobrenome do endereço e vai até a primeira barra. O que vem depois da barra é só o caminho dentro do site e não diz nada sobre o dono.'
          : 'Aqui o endereço é só o domínio, que funciona como um sobrenome: é ele que diz de quem o endereço é.';
    switch (this.passo()) {
      case 0:
        return `Para descobrir quem é o dono, comece pelo final do domínio, e não pelo começo. ${fim}`;
      case 1:
        return `Agora leia de trás para frente, da direita para a esquerda. A primeira coisa que aparece é a terminação, que neste endereço é ${l.terminacao}. Ela mostra o tipo ou o país do endereço, mas ainda não diz quem é o dono.`;
      case 2:
        return `O nome colado antes da terminação é o dono, que aqui é ${l.dono}. Só quem registrou esse nome controla o endereço, e ninguém mais consegue criar e-mails ou páginas com ele.`;
      case 3: {
        if (!this.temEnfeite()) return 'Aqui não há nada à esquerda do dono, nenhum enfeite para distrair. O domínio é só o nome do dono com a terminação, então a leitura é direta.';
        const enfeite = l.decoracao.replace(/\.$/, '');
        return `Tudo o que fica à esquerda do dono, como ${enfeite}, ele escreve como quiser, igual a quem pinta qualquer nome na fachada da própria loja. Por isso, um nome conhecido ali não prova nada.`;
      }
      default: {
        if (!this.oficial()) return `Então quem manda neste endereço é ${l.dono}. É esse nome que você confere antes de confiar, porque o resto do endereço qualquer um pode inventar.`;
        if (this.pertence()) return `Como o dono é ${l.dono}, que é o nome oficial, este endereço é mesmo de quem diz ser. O que vale é o final, e o final bate certinho com o verdadeiro.`;
        const naoE = `O dono é ${l.dono}, e não ${this.oficialDono()}.`;
        if (this.comparar() && this.difs() > 0 && this.difs() <= 3) {
          const quantos = this.difs() === 1 ? 'um caractere' : `${this.difs()} caracteres`;
          return `${naoE} É um sósia, um nome feito para parecer o verdadeiro, com só ${quantos} de diferença, como uma assinatura falsificada que engana quem lê com pressa.`;
        }
        return `${naoE} É outro dono, por mais que o endereço pareça familiar, e qualquer mensagem ou página que venha dele pode ser de um golpista.`;
      }
    }
  });

  constructor() {
    effect(() => {
      this.dados();
      untracked(() => {
        this.extra.set(null);
        this.vistos.set(new Set());
        this.escolher(0);
      });
    });
    effect(() => {
      if (this.passo() === TOTAL_PASSOS - 1) {
        const i = untracked(() => this.atual());
        untracked(() => this.vistos.update((s) => new Set([...s, i])));
      }
    });
  }

  protected escolher(i: number): void {
    this.atual.set(i);
    this.passo.set(0);
    this.palpite.set(-1);
  }

  protected palpitar(i: number): void {
    this.palpite.set(i);
  }

  protected veredito(i: number): 'ok' | 'risco' | null {
    const it = this.itens()[i];
    const oficial = it?.oficial || this.oficialGeral();
    if (!it || !this.vistos().has(i) || !oficial) return null;
    return pertenceA(it.endereco, oficial) ? 'ok' : 'risco';
  }

  protected curto(e: string): string {
    const l = lerEndereco(e);
    const s = l.usuario + l.host;
    return s.length > 34 ? s.slice(0, 33) + '…' : s;
  }

  protected campo(ev: Event): string {
    return (ev.target as HTMLInputElement).value;
  }

  protected testar(ev: Event): void {
    ev.preventDefault();
    const e = this.digitado().trim().slice(0, 300);
    if (!e) return;
    this.extra.set({ endereco: e, nota: '', oficial: '', lido: lerEndereco(e) });
    this.escolher(this.itens().length - 1);
  }
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}
