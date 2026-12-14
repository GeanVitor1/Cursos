import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import type { PassoGuia } from '../comum/guia';

/**
 * Cena "rede-http": as partes de uma mensagem HTTP (ou de um endereço) para tocar e entender, e os códigos de status.
 *
 * ```yaml
 * visual:
 *   componente: rede-http
 *   modo: explorar     # explorar (padrão): toque em cada parte e veja o que ela é
 *                      # encontrar: missões "toque na parte que..." (exercício)
 *                      # status: situações para escolher o código de status certo (exercício)
 *   conjunto: mensagem # mensagem (padrão): um pedido e a resposta | url: as partes de um endereço
 *                      # cookie: a resposta do login com Set-Cookie e o pedido seguinte com Cookie
 * ```
 *
 * Exercício (trava o Continuar): encontrar e status.
 */
export interface DadosRedeHttp {
  readonly componente?: string;
  readonly titulo?: string;
  readonly modo?: 'explorar' | 'encontrar' | 'status';
  readonly conjunto?: 'mensagem' | 'url' | 'cookie';
}

type Conjunto = 'mensagem' | 'url' | 'cookie';
interface Seg { readonly t: string; readonly p?: string }
interface Bloco { readonly rotulo: string; readonly linhas: readonly (readonly Seg[])[] }
interface Parte { readonly nome: string; readonly explica: string }
interface Missao { readonly pede: string; readonly parte: string }

const CONJUNTOS: Record<Conjunto, { blocos: readonly Bloco[]; partes: Record<string, Parte>; missoes: readonly Missao[]; titulo: string }> = {
  mensagem: {
    titulo: 'Um pedido e a resposta',
    blocos: [
      {
        rotulo: 'Pedido do navegador',
        linhas: [
          [{ t: 'GET', p: 'metodo' }, { t: ' ' }, { t: '/pedidos/4471', p: 'caminho' }, { t: ' ' }, { t: 'HTTP/1.1', p: 'versao' }],
          [{ t: 'Host: portal.daten.com.br', p: 'host' }],
          [{ t: 'User-Agent: Mozilla/5.0 (Windows NT 10.0) Chrome/131', p: 'agente' }],
          [{ t: 'Accept: text/html', p: 'accept' }],
        ],
      },
      {
        rotulo: 'Resposta do servidor',
        linhas: [
          [{ t: 'HTTP/1.1', p: 'versao' }, { t: ' ' }, { t: '200 OK', p: 'status' }],
          [{ t: 'Content-Type: text/html; charset=utf-8', p: 'tipo' }],
          [{ t: 'Content-Length: 5120', p: 'tamanho' }],
          [{ t: '' }],
          [{ t: '<html> … a página do pedido 4471 … </html>', p: 'corpo' }],
        ],
      },
    ],
    partes: {
      metodo: { nome: 'Método', explica: 'O que o navegador quer fazer. GET quer dizer "me mostre". Para enviar um formulário, seria POST.' },
      caminho: { nome: 'Caminho', explica: 'Qual página ou recurso, dentro do site: aqui, o pedido 4471.' },
      versao: { nome: 'Versão do HTTP', explica: 'A versão do protocolo que os dois lados estão falando. Aparece no pedido e na resposta.' },
      host: { nome: 'Cabeçalho Host', explica: 'O nome do site. Um mesmo servidor pode ter vários sites, e é por este cabeçalho que ele sabe qual deles você quer.' },
      agente: { nome: 'Cabeçalho User-Agent', explica: 'Qual navegador e sistema fizeram o pedido. O servidor pode usar para adaptar a página.' },
      accept: { nome: 'Cabeçalho Accept', explica: 'O tipo de conteúdo que o navegador aceita receber: aqui, uma página (text/html).' },
      status: { nome: 'Código de status', explica: 'Diz em um número como foi o pedido. 200 OK: deu certo, a página vem logo abaixo.' },
      tipo: { nome: 'Cabeçalho Content-Type', explica: 'O tipo do conteúdo que está vindo: uma página HTML, em UTF-8. Para uma imagem seria image/png; para dados, application/json.' },
      tamanho: { nome: 'Cabeçalho Content-Length', explica: 'O tamanho do conteúdo, em bytes: 5120 bytes, cerca de 5 KB.' },
      corpo: { nome: 'Corpo', explica: 'O conteúdo em si, depois de uma linha em branco: a página que o navegador vai desenhar.' },
    },
    missoes: [
      { pede: 'Toque na parte que diz o que o navegador quer fazer.', parte: 'metodo' },
      { pede: 'Toque na parte que diz qual site o navegador quer.', parte: 'host' },
      { pede: 'Toque na parte que diz se o pedido deu certo.', parte: 'status' },
      { pede: 'Toque na parte que diz que tipo de conteúdo está vindo.', parte: 'tipo' },
      { pede: 'Toque na própria página que veio na resposta.', parte: 'corpo' },
    ],
  },
  url: {
    titulo: 'As partes de um endereço',
    blocos: [
      {
        rotulo: 'Endereço na barra do navegador',
        linhas: [[
          { t: 'https', p: 'esquema' }, { t: '://' }, { t: 'portal.daten.com.br', p: 'host' }, { t: ':443', p: 'porta' },
          { t: '/pedidos/busca', p: 'caminho' }, { t: '?cliente=Loja+Centro&pagina=2', p: 'consulta' }, { t: '#itens', p: 'fragmento' },
        ]],
      },
    ],
    partes: {
      esquema: { nome: 'Esquema', explica: 'O protocolo: https, a versão protegida do HTTP. Sem o s, a conversa vai aberta.' },
      host: { nome: 'Nome do site', explica: 'O nome que o DNS traduz em endereço IP, e que vai no cabeçalho Host do pedido.' },
      porta: { nome: 'Porta', explica: 'A porta do servidor. O https usa a 443 e o http a 80; quando é a padrão, o navegador esconde.' },
      caminho: { nome: 'Caminho', explica: 'Qual página ou recurso dentro do site: a busca de pedidos.' },
      consulta: { nome: 'Consulta (query string)', explica: 'Depois do ?, filtros em pares nome=valor, separados por &: cliente Loja Centro, página 2. O + é um espaço.' },
      fragmento: { nome: 'Fragmento', explica: 'Depois do #, um ponto dentro da página, para onde o navegador rola. Não vai para o servidor.' },
    },
    missoes: [
      { pede: 'Toque no nome que o DNS vai traduzir.', parte: 'host' },
      { pede: 'Toque na parte que diz qual página do site.', parte: 'caminho' },
      { pede: 'Toque nos filtros da busca: cliente e página.', parte: 'consulta' },
      { pede: 'Toque na parte que o navegador nem manda para o servidor.', parte: 'fragmento' },
      { pede: 'Toque na parte que diz que a conversa vai protegida.', parte: 'esquema' },
    ],
  },
  cookie: {
    titulo: 'O login e o pedido seguinte',
    blocos: [
      {
        rotulo: 'Resposta ao login',
        linhas: [
          [{ t: 'HTTP/1.1 302 Found', p: 'redireciona' }],
          [{ t: 'Location: /inicio', p: 'location' }],
          [{ t: 'Set-Cookie: ', p: 'setcookie' }, { t: 'sessao=8f3a2c91', p: 'valor' }, { t: '; ' }, { t: 'HttpOnly', p: 'httponly' }, { t: '; ' }, { t: 'Secure', p: 'secure' }],
        ],
      },
      {
        rotulo: 'Próximo pedido do navegador',
        linhas: [
          [{ t: 'GET /inicio HTTP/1.1' }],
          [{ t: 'Host: portal.daten.com.br' }],
          [{ t: 'Cookie: sessao=8f3a2c91', p: 'cookie' }],
        ],
      },
    ],
    partes: {
      redireciona: { nome: '302 Found', explica: 'O login deu certo, e o servidor manda o navegador ir para outra página.' },
      location: { nome: 'Cabeçalho Location', explica: 'Para onde ir: a página inicial. O navegador já faz o próximo pedido sozinho.' },
      setcookie: { nome: 'Set-Cookie', explica: 'O servidor pede ao navegador: guarde este valor e mande de volta em todo pedido a este site.' },
      valor: { nome: 'O valor do cookie', explica: 'Um número de sessão sorteado. No servidor, ele está ligado à Ana. Quem tiver esse número passa pela Ana: é como uma senha temporária.' },
      httponly: { nome: 'HttpOnly', explica: 'Os programas da página não conseguem ler este cookie. Um código malicioso injetado no site não consegue roubá-lo.' },
      secure: { nome: 'Secure', explica: 'O cookie só viaja em conexão https, nunca aberta.' },
      cookie: { nome: 'Cabeçalho Cookie', explica: 'O navegador devolve o valor guardado. É assim que o servidor sabe que este pedido é da Ana, sem pedir a senha de novo.' },
    },
    missoes: [
      { pede: 'Toque onde o servidor pede ao navegador para guardar um valor.', parte: 'setcookie' },
      { pede: 'Toque onde o navegador devolve o valor, no pedido seguinte.', parte: 'cookie' },
      { pede: 'Toque na proteção que impede os programas da página de ler o cookie.', parte: 'httponly' },
      { pede: 'Toque na proteção que só deixa o cookie viajar pelo https.', parte: 'secure' },
    ],
  },
};

interface Codigo { readonly c: number; readonly nome: string }
const CODIGOS: readonly Codigo[] = [
  { c: 200, nome: 'OK' }, { c: 201, nome: 'Created' }, { c: 301, nome: 'Moved Permanently' },
  { c: 401, nome: 'Unauthorized' }, { c: 403, nome: 'Forbidden' }, { c: 404, nome: 'Not Found' },
  { c: 500, nome: 'Internal Server Error' }, { c: 502, nome: 'Bad Gateway' }, { c: 503, nome: 'Service Unavailable' },
];
const CASOS_STATUS: readonly { texto: string; c: number; porque: string }[] = [
  { texto: 'A Ana abre o portal, e a página aparece normalmente.', c: 200, porque: '200 OK: deu certo, e a página veio na resposta.' },
  { texto: 'O sistema de vendas cadastra um pedido novo, e o servidor confirma que ele foi criado.', c: 201, porque: '201 Created: deu certo e algo novo foi criado.' },
  { texto: 'O endereço antigo, intranet.daten.com.br, mudou de vez para portal.daten.com.br.', c: 301, porque: '301: mudou de endereço para sempre. O navegador vai sozinho para o novo e lembra disso.' },
  { texto: 'O Bruno tenta abrir o relatório sem ter feito login.', c: 401, porque: '401: o servidor não sabe quem você é. Faça login primeiro.' },
  { texto: 'O Bruno fez login, mas tenta abrir a página do RH, que não é do setor dele.', c: 403, porque: '403: o servidor sabe quem você é, mas você não tem permissão para isto.' },
  { texto: 'A Carla digitou /pedidso/4471, com as letras trocadas.', c: 404, porque: '404: esse caminho não existe no site.' },
  { texto: 'Ao gravar o pedido, o código do sistema dá um erro que ninguém previu.', c: 500, porque: '500: o servidor falhou ao processar. O problema está nele, não em quem pediu.' },
  { texto: 'O IIS, na frente, tenta repassar o pedido ao sistema que roda atrás dele, mas recebe uma resposta inválida.', c: 502, porque: '502: quem está no meio do caminho recebeu uma resposta ruim do servidor de trás.' },
  { texto: 'O sistema está fora do ar para manutenção.', c: 503, porque: '503: o serviço está indisponível agora. Tente mais tarde.' },
];
const FAMILIAS: Record<string, string> = {
  '2': '2xx quer dizer que deu certo',
  '3': '3xx quer dizer que o conteúdo está em outro lugar',
  '4': '4xx quer dizer que o problema está no pedido, do lado de quem pediu',
  '5': '5xx quer dizer que o problema está no servidor',
};

@Component({
  selector: 'td-vz-rede-http',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz rh" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        @switch (modo()) {
          @case ('explorar') { <span class="vz-chip" [class.ok]="vistas().size === totalPartes()">{{ vistas().size }} de {{ totalPartes() }} partes vistas</span> }
          @case ('encontrar') { <span class="vz-chip" [class.ok]="fim()">{{ fim() ? 'Todas encontradas' : 'Missão ' + (indice() + 1) + ' de ' + missoes().length }}</span> }
          @case ('status') { <span class="vz-chip" [class.ok]="fim()">{{ fim() ? 'Todos certos' : 'Caso ' + (indice() + 1) + ' de ' + casos.length }}</span> }
        }
      </div>
      <div class="vz-palco rh-palco">
        @if (modo() === 'status') {
          <div class="rh-caso" aria-live="polite">
            @if (casoAtual(); as c) {
              <span class="rh-k">Caso {{ indice() + 1 }}</span><p>{{ c.texto }}</p>
            } @else {
              <span class="rh-k ok">Pronto</span><p>Pelo primeiro número: 2 deu certo, 3 está em outro lugar, 4 o problema é do pedido, 5 o problema é do servidor.</p>
            }
          </div>
          <div class="rh-codigos">
            @for (k of codigos; track k.c) {
              <button type="button" class="rh-cod" [attr.data-codigo]="k.c" [attr.data-familia]="(k.c + '')[0]" [class.errado]="erro() === k.c" [disabled]="fim()" (click)="escolherCodigo(k.c)">
                <b class="tnum">{{ k.c }}</b><span>{{ k.nome }}</span>
              </button>
            }
          </div>
        } @else {
          @if (modo() === 'encontrar') {
            <div class="rh-caso" aria-live="polite">
              @if (missaoAtual(); as m) { <span class="rh-k">Missão {{ indice() + 1 }}</span><p>{{ m.pede }}</p> }
              @else { <span class="rh-k ok">Pronto</span><p>Você reconhece cada parte. É assim que a TI lê um pedido na ferramenta do navegador.</p> }
            </div>
          }
          @for (b of blocos(); track b.rotulo) {
            <div class="rh-bloco" [class.url]="conjunto() === 'url'">
              <span class="rh-bloco-t">{{ b.rotulo }}</span>
              <div class="rh-msg">
                @for (l of b.linhas; track $index) {
                  <div class="rh-linha">@for (s of l; track $index) {@if (s.p) {<button type="button" class="rh-parte" [attr.data-parte]="s.p" [class.vista]="modo() === 'explorar' && vistas().has(s.p)" [class.sel]="sel() === s.p" [class.errado]="erroParte() === s.p" [class.achada]="achadas().has(s.p)" (click)="tocar(s.p)">{{ s.t }}</button>} @else {<span>{{ s.t || ' ' }}</span>}}</div>
                }
              </div>
            </div>
          }
          @if (modo() === 'explorar') {
            @if (parteSel(); as p) {
              <div class="rh-info" aria-live="polite"><b>{{ p.nome }}</b><p>{{ p.explica }}</p></div>
            } @else {
              <p class="rh-dica">Toque numa parte destacada para ver o que ela é.</p>
            }
          }
        }
        @if (retorno(); as r) { <p class="vz-explica" [class.ok]="r.ok" [class.risco]="!r.ok" aria-live="polite">{{ r.texto }}</p> }
      </div>
    </figure>
  `,
  styles: `
    .rh-palco { display: flex; flex-direction: column; gap: 12px; }
    .rh-palco .vz-explica { margin: 0; }
    .rh-caso, .rh-info { padding: 12px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
    .rh-caso p, .rh-info p { margin: 4px 0 0; font-size: var(--t-15, 15px); line-height: 1.5; color: var(--ink); }
    .rh-info b { font-size: var(--t-15, 15px); color: var(--accent-ink); }
    .rh-k { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
    .rh-k.ok { color: var(--ok-ink); }
    .rh-dica { margin: 0; font-size: var(--t-13); color: var(--ink-3); }
    .rh-bloco { display: flex; flex-direction: column; gap: 4px; }
    .rh-bloco-t { font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: var(--ink-3); }
    .rh-msg { padding: 10px 12px; border-radius: 10px; background: var(--surface); border: 1px solid var(--line); font: 13px/1.9 var(--f-mono); color: var(--ink-2); }
    .rh-bloco.url .rh-msg { font-size: 15px; }
    .rh-linha { white-space: pre-wrap; overflow-wrap: anywhere; }
    .rh-parte {
      font: inherit; color: var(--ink); background: var(--accent-soft); border: 0; border-bottom: 2px solid var(--accent); border-radius: 4px;
      padding: 1px 3px; cursor: pointer; text-align: left; overflow-wrap: anywhere; white-space: pre-wrap;
    }
    .rh-parte:hover { background: var(--accent); color: var(--on-accent); }
    .rh-parte.vista { background: var(--ok-soft); border-bottom-color: var(--ok); }
    .rh-parte.sel { background: var(--accent); color: var(--on-accent); }
    .rh-parte.achada { background: var(--ok); color: var(--on-accent); border-bottom-color: var(--ok-ink); }
    .rh-parte.errado { background: var(--risk-soft); border-bottom-color: var(--risk); animation: rh-nao .4s; }
    .rh-codigos { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
    .rh-cod { display: flex; flex-direction: column; gap: 2px; align-items: flex-start; padding: 9px 11px; border-radius: 10px; border: 1.5px solid var(--line-strong); background: var(--surface); font: inherit; cursor: pointer; text-align: left; }
    .rh-cod b { font: 700 17px/1.1 var(--f-mono); color: var(--ink); }
    .rh-cod span { font-size: 12px; color: var(--ink-2); }
    .rh-cod[data-familia="2"] { border-left: 4px solid var(--ok); }
    .rh-cod[data-familia="3"] { border-left: 4px solid var(--accent); }
    .rh-cod[data-familia="4"] { border-left: 4px solid var(--warn); }
    .rh-cod[data-familia="5"] { border-left: 4px solid var(--risk); }
    .rh-cod:hover:not(:disabled) { border-color: var(--accent); }
    .rh-cod:disabled { cursor: default; opacity: .7; }
    .rh-cod.errado { border-color: var(--risk); animation: rh-nao .4s; }
    @keyframes rh-nao { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
    @media (max-width: 640px) {
      .rh-msg { font-size: 12px; padding: 8px 10px; }
      .rh-bloco.url .rh-msg { font-size: 14px; }
      .rh-codigos { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
  `,
})
export default class RedeHttp {
  readonly dados = input.required<DadosRedeHttp>();
  protected readonly codigos = CODIGOS;
  protected readonly casos = CASOS_STATUS;

  protected readonly modo = computed<'explorar' | 'encontrar' | 'status'>(() => {
    const m = this.dados()?.modo;
    return m === 'encontrar' || m === 'status' ? m : 'explorar';
  });
  protected readonly conjunto = computed<Conjunto>(() => {
    const c = this.dados()?.conjunto;
    return c === 'url' || c === 'cookie' ? c : 'mensagem';
  });
  private readonly dadosConj = computed(() => CONJUNTOS[this.conjunto()]);
  protected readonly blocos = computed(() => this.dadosConj().blocos);
  protected readonly missoes = computed(() => this.dadosConj().missoes);
  protected readonly totalPartes = computed(() => Object.keys(this.dadosConj().partes).length);
  protected readonly titulo = computed(() => (typeof this.dados()?.titulo === 'string' && this.dados().titulo)
    || (this.modo() === 'status' ? 'Qual é o código de status?' : this.dadosConj().titulo));

  protected readonly sel = signal<string | null>(null);
  protected readonly vistas = signal<ReadonlySet<string>>(new Set());
  protected readonly indice = signal(0);
  protected readonly achadas = signal<ReadonlySet<string>>(new Set());
  protected readonly erroParte = signal<string | null>(null);
  protected readonly erro = signal<number | null>(null);
  protected readonly retorno = signal<{ ok: boolean; texto: string } | null>(null);

  protected readonly parteSel = computed(() => (this.sel() ? this.dadosConj().partes[this.sel()!] ?? null : null));
  protected readonly missaoAtual = computed(() => this.missoes()[this.indice()] ?? null);
  protected readonly casoAtual = computed(() => CASOS_STATUS[this.indice()] ?? null);
  protected readonly fim = computed(() => this.indice() >= (this.modo() === 'status' ? CASOS_STATUS.length : this.missoes().length));

  readonly exercicioConcluido = computed<boolean | null>(() => (this.modo() === 'explorar' ? null : this.fim()));

  readonly passosGuia = computed<readonly PassoGuia[]>(() => {
    const partes = this.dadosConj().partes;
    switch (this.modo()) {
      case 'status': {
        const c = CASOS_STATUS[0];
        return [
          { alvo: '.rh-codigos', texto: 'Estes são os códigos que o servidor devolve. O primeiro número diz a família: 2 deu certo, 3 está em outro lugar, 4 o problema é do pedido, 5 o problema é do servidor.' },
          { alvo: `.rh-cod[data-codigo="${c.c}"]`, clicar: true, texto: `Primeiro caso: "${c.texto}" Deu tudo certo, então é da família 2: toque em 200 OK.` },
          { alvo: '.rh-caso', texto: 'Para os próximos, decida primeiro a família e depois o código exato. Se errar, a explicação diz por quê.' },
        ];
      }
      case 'encontrar': {
        const m = this.missoes()[0];
        return [
          { alvo: '.rh-caso', texto: `Cada missão descreve uma parte pelo que ela faz. A primeira: ${m.pede.toLowerCase()}` },
          { alvo: `.rh-parte[data-parte="${m.parte}"]`, clicar: true, texto: `É esta: ${partes[m.parte].nome}. ${partes[m.parte].explica} Toque nela.` },
          { alvo: '.rh-caso', texto: 'Agora siga sozinho com as próximas missões.' },
        ];
      }
      default: {
        const primeira = this.blocos()[0].linhas.flat().find((s) => s.p)!.p!;
        return [
          { alvo: '.rh-msg', texto: this.conjunto() === 'url'
            ? 'Este é um endereço completo, como aparece na barra do navegador. Cada parte destacada tem uma função.'
            : 'Em cima, o que o navegador manda; embaixo, o que o servidor responde. É texto simples, linha por linha. Cada parte destacada tem uma função.' },
          { alvo: `.rh-parte[data-parte="${primeira}"]`, clicar: true, texto: `Comece por aqui: toque em "${partes[primeira].nome}" e leia a explicação que aparece embaixo.` },
          { alvo: '.rh-info', texto: 'Toque nas outras partes até ver todas. O contador lá em cima mostra quantas faltam.' },
        ];
      }
    }
  });
  readonly chaveGuia = computed(() => `rede-http:${this.modo()}:${this.conjunto()}`);

  constructor() {
    effect(() => {
      this.dados();
      untracked(() => {
        this.sel.set(null);
        this.vistas.set(new Set());
        this.indice.set(0);
        this.achadas.set(new Set());
        this.erroParte.set(null);
        this.erro.set(null);
        this.retorno.set(null);
      });
    });
  }

  protected tocar(p: string): void {
    if (this.modo() === 'explorar') {
      this.sel.set(p);
      this.vistas.update((v) => new Set([...v, p]));
      return;
    }
    const m = this.missaoAtual();
    if (!m) return;
    const partes = this.dadosConj().partes;
    if (p === m.parte) {
      this.erroParte.set(null);
      this.achadas.update((a) => new Set([...a, p]));
      this.retorno.set({ ok: true, texto: `Isso: ${partes[p].nome}. ${partes[p].explica}` });
      this.indice.update((i) => i + 1);
    } else {
      this.erroParte.set(p);
      this.retorno.set({ ok: false, texto: `Você tocou em ${partes[p].nome}: ${partes[p].explica} Procure outra parte.` });
    }
  }

  protected escolherCodigo(c: number): void {
    const caso = this.casoAtual();
    if (!caso) return;
    if (c === caso.c) {
      this.erro.set(null);
      this.retorno.set({ ok: true, texto: caso.porque });
      this.indice.update((i) => i + 1);
      return;
    }
    this.erro.set(c);
    const fe = String(c)[0];
    const fc = String(caso.c)[0];
    this.retorno.set({
      ok: false,
      texto: fe === fc
        ? `A família está certa (${FAMILIAS[fc]}), mas o código exato não. Releia o caso.`
        : `${c} não: ${FAMILIAS[fe]}. Aqui, ${FAMILIAS[fc]}.`,
    });
  }
}
