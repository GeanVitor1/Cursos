import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import { Icone } from '../../../shared/icone';
import { compararLetras, lerEndereco, pertenceA, type EnderecoLido } from './dominio';
import { MARCAS_TEMPO, TENTATIVAS_POR_SEGUNDO, estimarForca, gerarSenha, numeroLegivel, sortearPalavras, tempoLegivel } from './forca';

/**
 * Cena "cofre-senhas": o gerenciador de senhas por dentro, em quatro cenas.
 *
 * - `cofre`: o cofre trancado (o que fica guardado é só embaralhado), a senha-mestra que abre, e a comparação
 *   "antes" (a mesma senha com variações em tudo) × "com gerenciador" (uma senha diferente por site, ligada ao domínio).
 * - `preencher`: um navegador; a pessoa visita páginas e o gerenciador só oferece a senha no domínio salvo. Num
 *   domínio parecido ele se recusa, e a cena mostra letra por letra onde o endereço difere: ESSA é a lição. Copiar a
 *   senha do cofre e colar na página falsa tem consequência.
 * - `gerar`: o gerador (caracteres ou palavras), com tamanho e tipos ajustáveis e a força ao vivo.
 * - `mestra`: o cofre copiado num ataque (só a força da senha-mestra protege) × a senha-mestra roubada por phishing
 *   (aí os dois fatores seguram).
 *
 * Formato dos dados (todos opcionais):
 *
 * ```yaml
 * visual:
 *   componente: cofre-senhas
 *   cena: preencher                   # cofre | preencher | gerar | mestra (padrão cofre)
 *   conta: marcos@daten.com.br
 *   itens:                            # senhas no cofre (padrão: portal Daten, Microsoft 365, fornecedor, loja, banco)
 *     - { nome: Portal Daten, dominio: portal.daten.com.br, usuario: marcos@daten.com.br }
 *   paginas:                          # preencher: páginas para visitar (a primeira abre)
 *     - { endereco: "https://portal.daten.com.br/entrar", marca: Portal Daten }
 *     - { endereco: "https://portal.daten.com.br.acesso-seguro.net/entrar", marca: Portal Daten }
 *   mestras: [Daten2026!, girafa-tijolo-samba-nublado-pires]   # mestra: opções de senha-mestra
 * ```
 */
export interface DadosCofreSenhas {
  readonly componente?: string;
  readonly cena?: 'cofre' | 'preencher' | 'gerar' | 'mestra';
  readonly titulo?: string;
  readonly conta?: string;
  readonly itens?: readonly ItemCofre[];
  readonly paginas?: readonly { readonly endereco: string; readonly marca?: string }[];
  readonly mestras?: readonly string[];
}

export interface ItemCofre {
  readonly nome: string;
  readonly dominio: string;
  readonly usuario?: string;
  readonly senha?: string;
}

type Cena = 'cofre' | 'preencher' | 'gerar' | 'mestra';

const ITENS_PADRAO: readonly ItemCofre[] = [
  { nome: 'Portal Daten', dominio: 'portal.daten.com.br', senha: 'tR7#vQm2!xLp9@wZk4$e' },
  { nome: 'Microsoft 365', dominio: 'login.microsoftonline.com', senha: 'cobre-tucano-alface-vinil-trapo' },
  { nome: 'Portal de fornecedores', dominio: 'fornecedores.embalagens-sul.com.br', senha: 'Hn4!pW8z#Kq2@mVt6sYc' },
  { nome: 'CompraFácil', dominio: 'comprafacil.com.br', senha: 'b9$Lr2xQ!eT7wZ4#nPk8' },
  { nome: 'Banco (pessoal)', dominio: 'internetbanking.bancoexemplo.com.br', senha: 'Zm3@qR8!vK2#tW6$pL9x' },
];

/** Como as senhas ficavam antes do gerenciador: uma base com variações previsíveis. */
const ANTES = ['Girafa2024!', 'Girafa2024!', 'Girafa2024!Forn', 'Girafa2024!', 'Girafa2024!Banco'];

const TITULOS: Readonly<Record<Cena, string>> = {
  cofre: 'O cofre de senhas',
  preencher: 'O gerenciador só preenche no domínio certo',
  gerar: 'Gerador de senhas',
  mestra: 'A senha-mestra protege o cofre',
};

const TOTAL_CONTAS = 80;

@Component({
  selector: 'td-vz-cofre-senhas',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz cf" [attr.aria-label]="titulo()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ titulo() }}</span>
        @if (cena() === 'cofre') {
          <div class="vz-seg cf-seg" role="group" aria-label="Comparar">
            <button type="button" [attr.aria-pressed]="!comGerenciador()" (click)="comGerenciador.set(false)">Antes</button>
            <button type="button" [attr.aria-pressed]="comGerenciador()" (click)="comGerenciador.set(true)">Com gerenciador</button>
          </div>
        }
        @if (cena() === 'mestra') {
          <div class="vz-seg cf-seg" role="group" aria-label="Ataque">
            <button type="button" [attr.aria-pressed]="ataque() === 'copia'" (click)="ataque.set('copia')">Cofre copiado</button>
            <button type="button" [attr.aria-pressed]="ataque() === 'phishing'" (click)="ataque.set('phishing')">Senha-mestra roubada</button>
          </div>
        }
      </div>
      <div class="vz-palco cf-palco">
        @switch (cena()) {
          <!-- ===================== COFRE ===================== -->
          @case ('cofre') {
            @if (!comGerenciador()) {
              <div class="cf-antes">
                <div class="cf-postit" aria-label="Papel colado no monitor">
                  <span class="cf-postit-t">senhas :)</span>
                  <span>Girafa2024!</span><span>Girafa2024!Banco</span><span>Girafa2024!Forn</span>
                </div>
                <ul class="cf-lista" aria-label="Contas e senhas antes do gerenciador">
                  @for (it of itens(); track it.dominio; let i = $index) {
                    <li class="cf-item">
                      <span class="cf-fav" [style.background]="cor(i)">{{ it.nome[0] }}</span>
                      <span class="cf-item-t"><b>{{ it.nome }}</b><span>{{ it.dominio }}</span></span>
                      <code class="cf-senha cf-repetida">{{ antes(i) }}</code>
                    </li>
                  }
                </ul>
                <div class="vz-explica risco"><strong>Uma base para {{ totalContas }} contas.</strong> Vazou uma, o golpista deduz as outras: é a mesma senha com um pedaço trocado. E o papel no monitor qualquer um lê.</div>
              </div>
            } @else if (!destrancado()) {
              <div class="cf-trancado">
                <div class="cf-cadeado"><td-icone nome="lock" [tamanho]="30" /></div>
                <b>Cofre trancado</b>
                <span class="cf-sub">O que fica guardado no notebook e na nuvem é só isto:</span>
                <code class="cf-blob" aria-label="Dados cifrados, ilegíveis">{{ blob }}</code>
                <div class="cf-mestra-campo"><td-icone nome="key" [tamanho]="14" /> Senha-mestra <span>•••••••••••••••••••••• (simulada)</span></div>
                <button type="button" class="btn btn-primary btn-sm" (click)="destrancar()">Destrancar com a senha-mestra + app</button>
              </div>
            } @else {
              <div class="cf-aberto">
                <div class="cf-aberto-cab">
                  <span class="vz-chip ok"><td-icone nome="lock-open" [tamanho]="13" /> {{ totalContas }} contas · {{ totalContas }} senhas diferentes</span>
                  <button type="button" class="btn btn-sm btn-quiet" (click)="destrancado.set(false)"><td-icone nome="lock" [tamanho]="14" /> Trancar</button>
                </div>
                <ul class="cf-lista" aria-label="Senhas no cofre">
                  @for (it of itens(); track it.dominio; let i = $index) {
                    <li class="cf-item">
                      <span class="cf-fav" [style.background]="cor(i)">{{ it.nome[0] }}</span>
                      <span class="cf-item-t"><b>{{ it.nome }}</b><span class="cf-dom"><td-icone nome="globe" [tamanho]="11" /> {{ it.dominio }}</span></span>
                      <code class="cf-senha">{{ revelado() === i ? it.senha : '••••••••••••' }}</code>
                      <button type="button" class="cf-olho" (click)="revelado.set(revelado() === i ? -1 : i)" [attr.aria-label]="(revelado() === i ? 'Esconder' : 'Mostrar') + ' a senha de ' + it.nome">
                        <td-icone [nome]="revelado() === i ? 'eye' : 'lock'" [tamanho]="14" />
                      </button>
                    </li>
                  }
                </ul>
                <div class="vz-explica ok"><strong>Cada senha presa a um domínio.</strong> Você decora só a senha-mestra; o cofre gera, guarda e preenche as outras, e só no site salvo.</div>
              </div>
            }
          }

          <!-- ===================== PREENCHER ===================== -->
          @case ('preencher') {
            <div class="cf-abas" role="tablist" aria-label="Páginas para visitar">
              @for (p of paginas(); track $index) {
                <button type="button" role="tab" class="cf-aba" [attr.aria-selected]="$index === pagina()" (click)="irPara($index)">
                  <span class="cf-aba-ic" [class.ok]="paginaVisitada($index) && combina($index)" [class.risco]="paginaVisitada($index) && !combina($index)">
                    @if (paginaVisitada($index)) { <td-icone [nome]="combina($index) ? 'check' : 'x'" [tamanho]="11" /> } @else { {{ $index + 1 }} }
                  </span>
                  <span class="cf-aba-url">{{ lido($index).host }}</span>
                </button>
              }
            </div>
            @if (paginaAtual(); as p) {
              <div class="cf-nav">
                <div class="cf-nav-barra">
                  <td-icone nome="lock" [tamanho]="12" />
                  <span class="cf-url">{{ p.lido.protocolo }}<span class="cf-deco">{{ p.lido.decoracao }}</span><b class="cf-dono" [class.risco]="!p.combina">{{ p.lido.dono }}</b><span class="cf-deco">{{ p.lido.caminho }}</span></span>
                </div>
                <div class="cf-pagina">
                  <div class="cf-login">
                    <div class="cf-login-marca">{{ p.marca }}</div>
                    <div class="cf-login-tit">Entrar</div>
                    <div class="cf-campo">{{ preenchido() ? conta() : 'E-mail' }}</div>
                    <div class="cf-campo cf-campo-senha">
                      <span>{{ preenchido() ? '••••••••••••' : 'Senha' }}</span>
                      <button type="button" class="cf-gerenciador" (click)="abrirSugestao()" [attr.aria-expanded]="sugestao()" aria-label="Gerenciador de senhas">
                        <td-icone nome="key" [tamanho]="14" />
                      </button>
                    </div>
                    @if (sugestao()) {
                      <div class="cf-sugestao" role="dialog" aria-label="Gerenciador de senhas">
                        @if (p.item; as it) {
                          <span class="cf-sug-t">Senha salva para {{ it.dominio }}</span>
                          <button type="button" class="cf-sug-item" (click)="preencher()"><td-icone nome="key" [tamanho]="13" /> <b>{{ conta() }}</b> · {{ it.nome }}</button>
                        } @else {
                          <span class="cf-sug-t risco"><td-icone nome="alert-triangle" [tamanho]="13" /> Nenhuma senha salva para {{ p.lido.dono }}</span>
                          @if (p.parecido; as par) {
                            <span class="cf-sug-sub">Você tem uma senha para <b>{{ par.dominio }}</b>, um domínio parecido, mas não igual.</span>
                          }
                          <button type="button" class="cf-sug-copiar" (click)="copiarColar()">Copiar a senha do cofre e colar mesmo assim</button>
                        }
                      </div>
                    }
                    <button type="button" class="btn btn-primary btn-sm" [disabled]="!preenchido()">Entrar</button>
                  </div>
                </div>
              </div>
              @if (!p.combina && p.comparacao.length && sugestao()) {
                <div class="cf-comparar" aria-label="Comparação letra por letra">
                  <div class="cf-comp-l"><span>Salvo</span><code>@for (c of p.comparacao; track $index) { <span [class.dif]="!c.igual">{{ c.oficial || '·' }}</span> }</code></div>
                  <div class="cf-comp-l"><span>Esta página</span><code>@for (c of p.comparacao; track $index) { <span [class.dif]="!c.igual">{{ c.visto || '·' }}</span> }</code></div>
                </div>
              }
              @if (retorno(); as r) {
                <div class="vz-explica" [class.ok]="r.tom === 'ok'" [class.risco]="r.tom === 'risco'" aria-live="polite"><strong>{{ r.rotulo }}.</strong> {{ r.texto }}</div>
              } @else {
                <p class="cf-dica"><td-icone nome="key" [tamanho]="13" /> Toque na chave do campo de senha: é o gerenciador oferecendo (ou não) a senha salva.</p>
              }
            }
          }

          <!-- ===================== GERAR ===================== -->
          @case ('gerar') {
            <div class="cf-gerar">
              <div class="vz-seg" role="group" aria-label="Tipo de senha">
                <button type="button" [attr.aria-pressed]="modoGerar() === 'caracteres'" (click)="modoGerar.set('caracteres'); gerar()">Caracteres</button>
                <button type="button" [attr.aria-pressed]="modoGerar() === 'palavras'" (click)="modoGerar.set('palavras'); gerar()">Palavras</button>
              </div>
              <div class="cf-gerada" aria-live="polite">
                <code class="cf-gerada-txt">{{ gerada() }}</code>
                <button type="button" class="btn btn-sm" (click)="gerar()"><td-icone nome="refresh-cw" [tamanho]="14" /> Gerar outra</button>
              </div>
              @if (modoGerar() === 'caracteres') {
                <label class="cf-ctrl">Tamanho: <b class="tnum">{{ tamanho() }}</b>
                  <input type="range" min="8" max="40" [value]="tamanho()" (input)="mudarTamanho($event)" aria-label="Tamanho da senha" />
                </label>
                <div class="cf-ctrls">
                  <label><input type="checkbox" [checked]="maiusculas()" (change)="maiusculas.set(!maiusculas()); gerar()" /> A-Z</label>
                  <label><input type="checkbox" [checked]="numeros()" (change)="numeros.set(!numeros()); gerar()" /> 0-9</label>
                  <label><input type="checkbox" [checked]="simbolos()" (change)="simbolos.set(!simbolos()); gerar()" /> !@#</label>
                </div>
              } @else {
                <label class="cf-ctrl">Palavras: <b class="tnum">{{ nPalavras() }}</b>
                  <input type="range" min="3" max="8" [value]="nPalavras()" (input)="mudarPalavras($event)" aria-label="Número de palavras" />
                </label>
              }
              <div class="cf-forca">
                <div class="cf-forca-cab"><span>Combinações possíveis: <b>{{ combinacoesTexto() }}</b></span><span class="cf-forca-t" [attr.data-tom]="tomGerada()">{{ tempoGerada() }}</span></div>
                <div class="cf-barra"><span [attr.data-tom]="tomGerada()" [style.width.%]="pct(logGerada())"></span>
                  @for (m of marcas; track m.rotulo) { <i [style.left.%]="pct(m.log10)" [attr.title]="m.rotulo"></i> }
                </div>
                <span class="cf-sub">{{ explicaGerada() }}</span>
              </div>
              <div class="cf-uso">
                <div><b>Gerada</b> para sites e sistemas web: o cofre lembra e preenche, você nem vê.</div>
                <div><b>Frase-senha decorada</b> só para o que você digita antes de o cofre abrir: a senha-mestra e o login do Windows.</div>
              </div>
            </div>
          }

          <!-- ===================== MESTRA ===================== -->
          @case ('mestra') {
            <div class="cf-mestra">
              <div class="cf-opcoes" role="group" aria-label="Senha-mestra">
                <span class="cf-sub">Escolha a senha-mestra:</span>
                @for (m of mestras(); track m) {
                  <button type="button" class="cf-op" [attr.aria-pressed]="m === mestra()" (click)="mestra.set(m)"><code>{{ m }}</code></button>
                }
                <label class="cf-2fa"><input type="checkbox" [checked]="doisFatores()" (change)="doisFatores.set(!doisFatores())" /> Dois fatores ativados no cofre</label>
              </div>
              @if (ataque() === 'copia') {
                <div class="cf-cena-ataque">
                  <div class="cf-arq"><td-icone nome="database" [tamanho]="18" /><span><b>cofre.dat</b> copiado num ataque ao serviço<br /><code class="cf-blob mini">{{ blob.slice(0, 64) }}</code></span></div>
                  <div class="cf-seta" aria-hidden="true"><span>o golpista testa senhas-mestras no computador dele, sem limite</span></div>
                  <div class="cf-veredito" [attr.data-tom]="tomMestra()">
                    <span class="cf-sub">Para abrir o cofre copiado ele precisa de</span>
                    <b class="cf-veredito-t">{{ tempoMestra() }}</b>
                  </div>
                  <div class="vz-explica" [class.risco]="tomMestra() === 'risco'" [class.ok]="tomMestra() === 'ok'" [class.aviso]="tomMestra() === 'aviso'">
                    @if (tomMestra() === 'ok') { <strong>O cofre resiste.</strong> } @else { <strong>O cofre abre.</strong> }
                    Aqui os dois fatores {{ doisFatores() ? 'estão ativos, mas' : 'nem estão ativos, e' }} não fazem diferença: o golpista já tem a cópia, não precisa entrar na sua conta. Só a força da senha-mestra protege.
                  </div>
                </div>
              } @else {
                <div class="cf-cena-ataque">
                  <div class="cf-arq risco"><td-icone nome="skull" [tamanho]="18" /><span>A senha-mestra <code>{{ mestra() }}</code> foi digitada numa página falsa. O golpista tenta entrar no cofre.</span></div>
                  @if (doisFatores()) {
                    <div class="cf-pede"><td-icone nome="smartphone" [tamanho]="16" /> O cofre pede o código do app do celular de {{ primeiroNome() }}. O golpista não tem.</div>
                    <div class="vz-explica ok"><strong>O cofre resiste.</strong> Com dois fatores, a senha-mestra sozinha não abre. Mesmo assim, troque-a já: ela está com o golpista.</div>
                  } @else {
                    <div class="cf-aberto-golpe">
                      @for (it of itens(); track it.dominio) { <span><td-icone nome="key" [tamanho]="12" /> {{ it.nome }}</span> }
                      <span>+ {{ totalContas - itens().length }} contas</span>
                    </div>
                    <div class="vz-explica risco"><strong>O cofre abre, e leva tudo.</strong> Força não ajuda quando a senha foi entregue. Por isso o cofre precisa dos dois fatores.</div>
                  }
                </div>
              }
            </div>
          }
        }
      </div>
    </figure>
  `,
  styles: `
    .cf-seg { margin-left: auto; }
    .cf-palco { display: flex; flex-direction: column; gap: 12px; }
    .cf-palco .vz-explica { margin: 0; }
    .cf-lista { list-style: none; margin: 0; padding: 0; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; overflow: hidden; }
    .cf-item { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-bottom: 1px solid var(--line); }
    .cf-item:last-child { border-bottom: 0; }
    .cf-fav { width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; color: #fff; font-weight: 700; flex: none; }
    .cf-item-t { display: flex; flex-direction: column; min-width: 0; flex: 1; font-size: var(--t-13); }
    .cf-item-t > span { color: var(--ink-3); font-size: var(--t-12); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .cf-dom { display: inline-flex; gap: 4px; align-items: center; font-family: var(--f-mono); }
    .cf-senha { font-family: var(--f-mono); font-size: 12.5px; background: var(--surface-2); border-radius: 6px; padding: 3px 7px; max-width: 44%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .cf-repetida { background: var(--risk-soft); color: var(--risk-ink); }
    .cf-olho { border: 0; background: transparent; color: var(--ink-2); width: 32px; height: 32px; border-radius: 8px; cursor: pointer; display: grid; place-items: center; flex: none; }
    .cf-olho:focus-visible { outline: 2px solid var(--accent); }
    .cf-antes { display: grid; grid-template-columns: 170px 1fr; gap: 12px; align-items: start; }
    .cf-antes .vz-explica { grid-column: 1 / -1; }
    .cf-postit { background: #FFE58F; color: #3A2E00; padding: 14px 12px 16px; transform: rotate(-3deg); box-shadow: 0 8px 18px -8px rgba(0,0,0,.4); display: flex; flex-direction: column; gap: 4px; font-family: "Comic Sans MS", "Segoe Print", var(--f-ui); font-size: 14px; }
    .cf-postit-t { font-weight: 700; text-decoration: underline; }
    .cf-trancado { display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 20px 16px; }
    .cf-cadeado { width: 60px; height: 60px; border-radius: 18px; display: grid; place-items: center; background: var(--accent-soft); color: var(--accent-ink); }
    .cf-sub { font-size: var(--t-12); color: var(--ink-3); }
    .cf-blob { font-family: var(--f-mono); font-size: 11.5px; color: var(--ink-3); background: var(--surface-2); border-radius: 8px; padding: 8px 10px; word-break: break-all; max-width: 520px; line-height: 1.5; }
    .cf-blob.mini { display: block; padding: 4px 6px; margin-top: 4px; font-size: 10.5px; }
    .cf-mestra-campo { display: flex; gap: 6px; align-items: center; font-size: var(--t-13); font-weight: 600; flex-wrap: wrap; justify-content: center; }
    .cf-mestra-campo span { font-weight: 400; color: var(--ink-3); font-family: var(--f-mono); font-size: 12px; }
    .cf-aberto { display: flex; flex-direction: column; gap: 10px; }
    .cf-aberto-cab { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
    .cf-abas { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; }
    .cf-aba { display: inline-flex; gap: 6px; align-items: center; border: 1px solid var(--line-strong); background: var(--surface); color: var(--ink-2); border-radius: 10px 10px 4px 4px; padding: 6px 10px; font: inherit; font-size: 12px; cursor: pointer; max-width: 260px; flex: none; }
    .cf-aba[aria-selected="true"] { border-color: var(--accent); color: var(--ink); background: var(--accent-soft); }
    .cf-aba:focus-visible { outline: 2px solid var(--accent); }
    .cf-aba-ic { width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center; background: var(--surface-3); font-size: 10.5px; font-weight: 700; flex: none; }
    .cf-aba-ic.ok { background: var(--ok); color: #fff; }
    .cf-aba-ic.risco { background: var(--risk); color: #fff; }
    .cf-aba-url { font-family: var(--f-mono); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .cf-nav { border: 1px solid var(--line-strong); border-radius: 12px; overflow: hidden; background: var(--surface); box-shadow: var(--shadow-2); }
    .cf-nav-barra { display: flex; gap: 6px; align-items: center; padding: 7px 12px; background: var(--surface-2); border-bottom: 1px solid var(--line); color: var(--ok-ink); }
    .cf-url { font-family: var(--f-mono); font-size: 12.5px; color: var(--ink-2); word-break: break-all; }
    .cf-deco { color: var(--ink-3); }
    .cf-dono { background: var(--ok-soft); color: var(--ok-ink); border-radius: 3px; padding: 0 2px; }
    .cf-dono.risco { background: var(--risk-soft); color: var(--risk-ink); }
    .cf-pagina { padding: 18px; background: var(--surface-2); }
    .cf-login { position: relative; max-width: 300px; margin: 0 auto; background: var(--surface); border-radius: 10px; padding: 16px; box-shadow: var(--shadow-1); display: flex; flex-direction: column; gap: 10px; }
    .cf-login-marca { font-weight: 700; color: var(--accent-ink); }
    .cf-login-tit { font-size: var(--t-20); font-weight: 650; }
    .cf-campo { border: 1.5px solid var(--line-strong); border-radius: 8px; padding: 8px 10px; font-size: var(--t-13); color: var(--ink-2); display: flex; justify-content: space-between; align-items: center; min-height: 40px; }
    .cf-campo-senha { padding-right: 4px; }
    .cf-gerenciador { width: 30px; height: 30px; border-radius: 7px; border: 0; background: var(--accent); color: var(--on-accent); cursor: pointer; display: grid; place-items: center; }
    .cf-gerenciador:focus-visible { outline: 2px solid var(--accent-ink); outline-offset: 2px; }
    .cf-sugestao { border: 1px solid var(--line-strong); border-radius: 10px; background: var(--surface); box-shadow: var(--shadow-pop); padding: 10px; display: flex; flex-direction: column; gap: 6px; animation: vz-surge var(--dur-slow) var(--ease); }
    .cf-sug-t { font-size: 11.5px; font-weight: 700; color: var(--ink-3); display: flex; gap: 5px; align-items: center; }
    .cf-sug-t.risco { color: var(--risk-ink); }
    .cf-sug-sub { font-size: var(--t-12); color: var(--ink-2); }
    .cf-sug-item { display: flex; gap: 6px; align-items: center; border: 0; background: var(--accent-soft); color: var(--ink); font: inherit; font-size: var(--t-12); border-radius: 8px; padding: 8px; cursor: pointer; text-align: left; }
    .cf-sug-copiar { border: 1px dashed var(--risk); background: transparent; color: var(--risk-ink); font: inherit; font-size: var(--t-12); border-radius: 8px; padding: 7px; cursor: pointer; }
    .cf-login .btn { align-self: flex-start; }
    .cf-comparar { display: flex; flex-direction: column; gap: 4px; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; overflow-x: auto; }
    .cf-comp-l { display: flex; gap: 10px; align-items: center; font-size: var(--t-12); color: var(--ink-3); }
    .cf-comp-l > span { width: 76px; flex: none; }
    .cf-comp-l code { font-family: var(--f-mono); font-size: 15px; color: var(--ink); display: flex; }
    .cf-comp-l code span { width: 1.05ch; text-align: center; }
    .cf-comp-l code span.dif { background: var(--risk-soft); color: var(--risk-ink); font-weight: 700; border-radius: 3px; }
    .cf-dica { margin: 0; font-size: var(--t-12); color: var(--ink-3); display: flex; gap: 6px; align-items: center; }
    .cf-gerar { display: flex; flex-direction: column; gap: 12px; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 14px; }
    .cf-gerar .vz-seg { align-self: flex-start; }
    .cf-gerada { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    .cf-gerada-txt { font-family: var(--f-mono); font-size: 18px; background: var(--surface-2); border-radius: 10px; padding: 10px 12px; flex: 1; min-width: 0; word-break: break-all; }
    .cf-ctrl { display: flex; gap: 10px; align-items: center; font-size: var(--t-13); flex-wrap: wrap; }
    .cf-ctrl input { flex: 1; min-width: 160px; accent-color: var(--accent); }
    .cf-ctrls { display: flex; gap: 14px; font-size: var(--t-13); flex-wrap: wrap; }
    .cf-ctrls label { display: inline-flex; gap: 6px; align-items: center; cursor: pointer; }
    .cf-forca { display: flex; flex-direction: column; gap: 6px; }
    .cf-forca-cab { display: flex; justify-content: space-between; gap: 8px; font-size: var(--t-13); flex-wrap: wrap; }
    .cf-forca-t { font-weight: 700; }
    .cf-forca-t[data-tom="ok"] { color: var(--ok-ink); }
    .cf-forca-t[data-tom="aviso"] { color: var(--warn-ink); }
    .cf-forca-t[data-tom="risco"] { color: var(--risk-ink); }
    .cf-barra { position: relative; height: 12px; border-radius: 6px; background: var(--surface-2); overflow: hidden; }
    .cf-barra span { display: block; height: 100%; background: var(--risk); border-radius: 6px; transition: width .6s var(--ease); }
    .cf-barra span[data-tom="ok"] { background: var(--ok); }
    .cf-barra span[data-tom="aviso"] { background: var(--warn); }
    .cf-barra i { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--line-strong); }
    .cf-uso { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: var(--t-12); color: var(--ink-2); }
    .cf-uso div { background: var(--surface-2); border-radius: 10px; padding: 8px 10px; }
    .cf-mestra { display: flex; flex-direction: column; gap: 12px; }
    .cf-opcoes { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .cf-op { border: 1.5px solid var(--line-strong); background: var(--surface); color: var(--ink); border-radius: 10px; padding: 6px 10px; cursor: pointer; font: inherit; max-width: 100%; }
    .cf-op code { font-family: var(--f-mono); font-size: 12.5px; word-break: break-all; }
    .cf-op[aria-pressed="true"] { border-color: var(--accent); background: var(--accent-soft); }
    .cf-op:focus-visible { outline: 2px solid var(--accent); }
    .cf-2fa { font-size: var(--t-13); display: inline-flex; gap: 6px; align-items: center; cursor: pointer; flex-basis: 100%; }
    .cf-cena-ataque { display: flex; flex-direction: column; gap: 10px; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 14px; }
    .cf-arq { display: flex; gap: 10px; align-items: flex-start; font-size: var(--t-13); min-width: 0; }
    .cf-arq > span { min-width: 0; }
    .cf-arq.risco td-icone { color: var(--risk); }
    .cf-seta { border-left: 2px dashed var(--risk); margin-left: 8px; padding: 4px 0 4px 12px; font-size: var(--t-12); color: var(--ink-3); }
    .cf-veredito { display: flex; flex-direction: column; gap: 2px; }
    .cf-veredito-t { font-size: var(--t-28); font-weight: 700; line-height: 1.1; }
    .cf-veredito[data-tom="risco"] .cf-veredito-t { color: var(--risk-ink); }
    .cf-veredito[data-tom="aviso"] .cf-veredito-t { color: var(--warn-ink); }
    .cf-veredito[data-tom="ok"] .cf-veredito-t { color: var(--ok-ink); }
    .cf-pede { display: flex; gap: 8px; align-items: center; background: var(--ok-soft); color: var(--ok-ink); border-radius: 10px; padding: 9px 12px; font-size: var(--t-13); font-weight: 600; }
    .cf-aberto-golpe { display: flex; flex-wrap: wrap; gap: 6px; }
    .cf-aberto-golpe span { display: inline-flex; gap: 5px; align-items: center; background: var(--risk-soft); color: var(--risk-ink); border-radius: 999px; padding: 3px 9px; font-size: var(--t-12); font-weight: 600; animation: vz-surge var(--dur-slow) var(--ease) both; }
    @media (max-width: 640px) {
      .cf-antes { grid-template-columns: 1fr; }
      .cf-postit { max-width: 200px; }
      .cf-uso { grid-template-columns: 1fr; }
      .cf-seg { margin-left: 0; }
      .cf-senha { max-width: 38%; }
      .cf-veredito-t { font-size: var(--t-20); }
    }
    @media (prefers-reduced-motion: reduce) {
      .cf-barra span { transition: none; }
    }
  `,
})
export default class CofreSenhas {
  readonly dados = input.required<DadosCofreSenhas>();

  protected readonly totalContas = TOTAL_CONTAS;
  protected readonly marcas = MARCAS_TEMPO;
  /** O que o cofre guarda: só embaralhado (texto fixo, ilustrativo). */
  protected readonly blob = 'U2FsdGVkX19vR3k2c2tQ0x9f3a7c1e4b8d2f6a0c9e5b7d3f1a8c6e4b2d0f9a7c5e3b1d8f6a4c2e0b9d7f5a3c1e8b6d4f2a0c9e7b5d3f1a6c4e2b0d8f6a4c2e9b7d5f3a1c8e6b4d2f0a9c7e5b3d1f8a6c4e2b0';

  protected readonly cena = computed<Cena>(() => {
    const c = this.dados()?.cena;
    return c === 'preencher' || c === 'gerar' || c === 'mestra' ? c : 'cofre';
  });
  protected readonly titulo = computed(() => texto(this.dados()?.titulo) || TITULOS[this.cena()]);
  protected readonly conta = computed(() => texto(this.dados()?.conta) || 'marcos@daten.com.br');
  protected readonly primeiroNome = computed(() => {
    const u = this.conta().split('@')[0].split(/[._]/)[0];
    return u ? u[0].toUpperCase() + u.slice(1) : 'você';
  });
  protected readonly itens = computed<readonly Required<ItemCofre>[]>(() => {
    const d = lista<ItemCofre>(this.dados()?.itens).filter((i) => i && i.dominio && i.nome);
    const base = d.length ? d : ITENS_PADRAO;
    return base.map((i, k) => ({ nome: i.nome, dominio: i.dominio, usuario: i.usuario || this.conta(), senha: i.senha || ITENS_PADRAO[k % ITENS_PADRAO.length].senha! }));
  });

  // ---- cofre ----
  protected readonly comGerenciador = signal(true);
  protected readonly destrancado = signal(false);
  protected readonly revelado = signal(-1);

  // ---- preencher ----
  protected readonly pagina = signal(0);
  protected readonly visitadas = signal<ReadonlySet<number>>(new Set());
  protected readonly sugestao = signal(false);
  protected readonly preenchido = signal(false);
  protected readonly retorno = signal<{ rotulo: string; texto: string; tom: 'ok' | 'risco' } | null>(null);
  protected readonly paginas = computed(() => {
    const p = lista<{ endereco: string; marca?: string }>(this.dados()?.paginas).filter((x) => x && x.endereco);
    return p.length ? p : [
      { endereco: 'https://portal.daten.com.br/entrar', marca: 'Portal Daten' },
      { endereco: 'https://portal.daten.com.br.acesso-seguro.net/entrar', marca: 'Portal Daten' },
      { endereco: 'https://datem.com.br/entrar', marca: 'Portal Daten' },
    ];
  });
  protected readonly paginaAtual = computed(() => {
    const p = this.paginas()[this.pagina()];
    if (!p) return null;
    const lido = lerEndereco(p.endereco);
    const item = this.itens().find((i) => pertenceA(p.endereco, i.dominio)) ?? null;
    const parecido = item ? null : this.maisParecido(lido);
    const letras = parecido ? compararLetras(lido.dono, lerEndereco(parecido.dominio).dono) : [];
    // Letra por letra só ajuda com sósia de poucas letras; com o domínio salvo usado de enfeite, a pista é o dono.
    const comparacao = letras.filter((c) => !c.igual).length <= 4 ? letras : [];
    return { lido, marca: p.marca || lido.dono, item, combina: !!item, parecido, comparacao };
  });

  // ---- gerar ----
  protected readonly modoGerar = signal<'caracteres' | 'palavras'>('caracteres');
  protected readonly tamanho = signal(20);
  protected readonly maiusculas = signal(true);
  protected readonly numeros = signal(true);
  protected readonly simbolos = signal(true);
  protected readonly nPalavras = signal(5);
  protected readonly gerada = signal('');
  /** Tentativas para testar tudo: a senha é sorteada, então vale a conta exata (alfabeto^tamanho ou 7.776^palavras). */
  protected readonly logGerada = computed(() => {
    if (this.modoGerar() === 'palavras') return this.nPalavras() * Math.log10(7776);
    const alfa = 25 + (this.maiusculas() ? 24 : 0) + (this.numeros() ? 8 : 0) + (this.simbolos() ? 11 : 0);
    return this.tamanho() * Math.log10(alfa);
  });
  protected readonly tempoGerada = computed(() => tempoLegivel(10 ** this.logGerada() / TENTATIVAS_POR_SEGUNDO));
  protected readonly tomGerada = computed(() => (this.logGerada() < 14 ? 'risco' : this.logGerada() < 17 ? 'aviso' : 'ok'));
  protected readonly combinacoesTexto = computed(() => {
    const l = this.logGerada();
    if (l < 6) return numeroLegivel(10 ** l).texto;
    const e = Math.floor(l);
    return `${(10 ** (l - e)).toFixed(1).replace('.', ',')} × 10${[...String(e)].map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+d]).join('')}`;
  });
  protected readonly explicaGerada = computed(() => this.modoGerar() === 'palavras'
    ? `Cada palavra sorteada de uma lista de 7.776 multiplica as combinações por 7.776. Boa para decorar.`
    : `Sorteada de verdade: nenhum padrão para o programa explorar, só a força bruta. Cada caractere a mais multiplica tudo.`);

  // ---- mestra ----
  protected readonly ataque = signal<'copia' | 'phishing'>('copia');
  protected readonly doisFatores = signal(false);
  protected readonly mestras = computed(() => {
    const m = lista<string>(this.dados()?.mestras).filter((x) => typeof x === 'string' && x);
    return m.length ? m : ['Daten2026!', 'Girafa2024!', 'girafa-tijolo-samba-nublado-pires'];
  });
  protected readonly mestra = signal('');
  private readonly forcaMestra = computed(() => estimarForca(this.mestra()));
  protected readonly tempoMestra = computed(() => tempoLegivel(this.forcaMestra().segundos));
  protected readonly tomMestra = computed(() => (this.forcaMestra().log10 < 14 ? 'risco' : this.forcaMestra().log10 < 17 ? 'aviso' : 'ok'));

  constructor() {
    effect(() => {
      this.dados();
      untracked(() => {
        this.comGerenciador.set(true);
        this.destrancado.set(false);
        this.revelado.set(-1);
        this.pagina.set(0);
        this.visitadas.set(new Set([0]));
        this.sugestao.set(false);
        this.preenchido.set(false);
        this.retorno.set(null);
        this.mestra.set(this.mestras()[0] ?? '');
        this.ataque.set('copia');
        this.doisFatores.set(false);
        this.gerar();
      });
    });
  }

  protected cor(i: number): string {
    return ['var(--d-qualidade)', 'var(--d-tecnologia)', 'var(--d-logistica)', 'var(--d-comercial)', 'var(--d-financeiro)'][i % 5];
  }

  protected antes(i: number): string {
    return ANTES[i % ANTES.length];
  }

  protected destrancar(): void {
    this.destrancado.set(true);
  }

  // ---- preencher ----
  protected lido(i: number) {
    return lerEndereco(this.paginas()[i]?.endereco ?? '');
  }

  protected combina(i: number): boolean {
    const e = this.paginas()[i]?.endereco ?? '';
    return this.itens().some((it) => pertenceA(e, it.dominio));
  }

  protected paginaVisitada(i: number): boolean {
    return this.visitadas().has(i);
  }

  protected irPara(i: number): void {
    this.pagina.set(i);
    this.visitadas.update((s) => new Set([...s, i]));
    this.sugestao.set(false);
    this.preenchido.set(false);
    this.retorno.set(null);
  }

  protected abrirSugestao(): void {
    this.sugestao.set(!this.sugestao());
    const p = this.paginaAtual();
    if (this.sugestao() && p && !p.item) {
      this.retorno.set({ rotulo: 'O gerenciador ficou quieto', texto: `Ele guarda a senha junto com o domínio e compara letra por letra. Esta página é de ${p.lido.dono}: não é o mesmo dono. Logotipo e cores iguais não enganam o gerenciador.`, tom: 'risco' });
    }
  }

  protected preencher(): void {
    const p = this.paginaAtual();
    this.preenchido.set(true);
    this.sugestao.set(false);
    this.retorno.set({ rotulo: 'Preencheu', texto: `O endereço é de ${p?.lido.dono}, o mesmo domínio salvo. Você nem precisou ver a senha.`, tom: 'ok' });
  }

  protected copiarColar(): void {
    const p = this.paginaAtual();
    this.preenchido.set(true);
    this.sugestao.set(false);
    this.retorno.set({ rotulo: 'Você entregou a senha', texto: `Copiar do cofre e colar contornou o único alarme que o golpista não engana. A senha foi para ${p?.lido.dono}. Quando o gerenciador não oferece a senha num site de sempre, feche a página e confira o domínio.`, tom: 'risco' });
  }

  /** Item do cofre que esta página imita: domínio salvo escrito dentro do endereço ou sósia de poucas letras. */
  private maisParecido(lido: EnderecoLido): Required<ItemCofre> | null {
    let melhor: Required<ItemCofre> | null = null;
    let menor = Infinity;
    for (const it of this.itens()) {
      const alvo = lerEndereco(it.dominio);
      const dif = compararLetras(lido.dono, alvo.dono).filter((c) => !c.igual).length;
      const contem = (!!alvo.host && lido.host.includes(alvo.host)) || (alvo.nome.length > 2 && lido.nome.includes(alvo.nome));
      const nota = contem ? dif - 100 : dif;
      if (nota < menor) {
        menor = nota;
        melhor = it;
      }
    }
    return melhor && (menor <= 3 || menor < -50) ? melhor : null;
  }

  // ---- gerar ----
  protected gerar(): void {
    this.gerada.set(this.modoGerar() === 'palavras'
      ? sortearPalavras(this.nPalavras()).join('-')
      : gerarSenha(this.tamanho(), { maiusculas: this.maiusculas(), numeros: this.numeros(), simbolos: this.simbolos() }));
  }

  protected mudarTamanho(ev: Event): void {
    this.tamanho.set(Number((ev.target as HTMLInputElement).value));
    this.gerar();
  }

  protected mudarPalavras(ev: Event): void {
    this.nPalavras.set(Number((ev.target as HTMLInputElement).value));
    this.gerar();
  }

  protected pct(log10: number): number {
    return Math.max(0, Math.min(100, (log10 / 32) * 100));
  }
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}

function lista<T>(v: unknown): readonly T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}
