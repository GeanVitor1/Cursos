import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, signal } from '@angular/core';
import { booleano, limitar, lista, novoPrefixo, numero, objeto, pontoNoSvg, texto, umDe } from './comum';
import {
  ACABAMENTOS, type Acabamento, type Curva, GEO_CHIP, type Pt, amostrar, anguloMolhagem, cantosTerminais, deslocamentoPara,
  direcao, maisBrilhante, normaisComGraos, percentualFora, reflexos, refletida,
} from './solda-calculo';

/**
 * Cena "solda": juntas de solda desenhadas como num manual técnico (corte lateral, vista frontal ou vista de cima),
 * com pad, terminal, filete e ângulo de molhagem. A interação revela o defeito: mover a luz (a junta boa reflete uma
 * faixa contínua de brilho que corre pelo filete; a fria espalha a luz e fica opaca), passar a lupa (a trinca fina e
 * os grãos só aparecem com aumento), energizar a ponte (a corrente atravessa de um pino para o outro) e arrastar o
 * componente desalinhado (o percentual fora do pad é medido ao vivo contra o limite da linha).
 *
 * Formato de `visual:` (YAML da tela):
 *
 * ```yaml
 * visual:
 *   componente: solda
 *   juntas: [boa, fria]          # obrigatório. Uma junta = ilustração anotada; várias = comparação na mesma escala.
 *                                # Tipos: boa, fria, insuficiente, excesso, ponte, pinos-ok, desalinhado,
 *                                # tombstone, danificado. Cada item pode ser um objeto:
 *                                #   { tipo: fria, rotulo: "R12, terminal esquerdo", texto: "explicação própria" }
 *   modo: comparar               # opcional: anotada | comparar (padrão: anotada com 1 junta, comparar com mais)
 *   luz: true                    # opcional: controle do ângulo da luz (padrão: true se houver junta em corte)
 *   luzInicial: 110              # opcional: ângulo inicial da luz, 35 a 165 graus (90 = de cima)
 *   liga: sem-chumbo             # opcional: sem-chumbo (padrão, a da Daten) | com-chumbo | alternar (a pessoa troca)
 *   lupa: true                   # opcional: lupa de 2×/4× sobre o desenho (padrão: true)
 *   nomes: true                  # opcional: false esconde o nome de cada junta (use em exercício)
 *   energizar: true              # opcional: botão que liga a placa e mostra a corrente na ponte (padrão: true)
 *   deslocamento: 10             # desalinhado: % da largura do terminal fora do pad (padrão: 10)
 *   giro: 0                      # desalinhado: giro do componente em graus (C7 da placa 4: 22)
 *   ajustavel: true              # desalinhado: a pessoa arrasta o componente (padrão: true se giro = 0)
 *   limite: 25                   # desalinhado: limite do critério, em % (padrão: 25, CTRL-07)
 *   rotuloComponente: C7         # desalinhado/danificado: nome na serigrafia (padrão: C7 / C15)
 * ```
 */
export interface DadosSolda {
  readonly juntas: readonly (TipoJunta | JuntaDados)[];
  readonly modo?: 'anotada' | 'comparar';
  readonly luz?: boolean;
  readonly luzInicial?: number;
  readonly liga?: 'sem-chumbo' | 'com-chumbo' | 'alternar';
  readonly lupa?: boolean;
  readonly nomes?: boolean;
  readonly energizar?: boolean;
  readonly deslocamento?: number;
  readonly giro?: number;
  readonly ajustavel?: boolean;
  readonly limite?: number;
  readonly rotuloComponente?: string;
}

export interface JuntaDados {
  readonly tipo: TipoJunta;
  /** Onde está a junta (aparece embaixo do desenho), como "R12, terminal esquerdo". */
  readonly rotulo?: string;
  /** Explicação própria, no lugar da padrão. */
  readonly texto?: string;
}

export const TIPOS_JUNTA = ['boa', 'fria', 'insuficiente', 'excesso', 'ponte', 'pinos-ok', 'desalinhado', 'tombstone', 'danificado'] as const;
export type TipoJunta = (typeof TIPOS_JUNTA)[number];
type Vista = 'corte' | 'frente' | 'cima';

interface Parte {
  readonly id: string;
  readonly nome: string;
  /** Ponto do desenho apontado pela chamada ("brilho" e "saliencia" são calculados). */
  readonly alvo: Pt;
  /** Onde o rótulo fica e para que lado o texto cresce. */
  readonly rotulo: Pt;
  readonly ancora?: 'start' | 'middle' | 'end';
  readonly linha2?: string;
  readonly texto: string;
}

interface Junta {
  readonly tipo: TipoJunta;
  readonly nome: string;
  readonly rotulo: string;
  readonly texto: string;
  readonly vista: Vista;
}

const NOMES: Record<TipoJunta, string> = {
  boa: 'Junta boa', fria: 'Solda fria', insuficiente: 'Solda insuficiente', excesso: 'Excesso de solda', ponte: 'Ponte de solda',
  'pinos-ok': 'Pinos sem ponte', desalinhado: 'Desalinhamento', tombstone: 'Tombstone', danificado: 'Componente danificado',
};
const VISTAS: Record<TipoJunta, Vista> = {
  boa: 'corte', fria: 'corte', insuficiente: 'corte', excesso: 'corte', tombstone: 'corte',
  ponte: 'frente', 'pinos-ok': 'frente', desalinhado: 'cima', danificado: 'cima',
};
const NOME_VISTA: Record<Vista, string> = { corte: 'corte lateral', frente: 'vista frontal', cima: 'vista de cima' };

/** Superfície (em corte) de cada junta que reflete luz e um ponto dentro da solda. */
const SUPERFICIES: Partial<Record<TipoJunta, { curva: Curva; dentro: Pt }>> = {
  boa: { curva: [{ x: 94, y: 176 }, { x: 118, y: 168 }, { x: 168, y: 162 }, { x: 176, y: 138 }], dentro: { x: 170, y: 172 } },
  insuficiente: { curva: [{ x: 144, y: 176 }, { x: 156, y: 174 }, { x: 173, y: 171 }, { x: 176, y: 160 }], dentro: { x: 174, y: 175 } },
  excesso: { curva: [{ x: 90, y: 176 }, { x: 66, y: 150 }, { x: 110, y: 106 }, { x: 190, y: 112 }], dentro: { x: 170, y: 150 } },
  fria: { curva: [{ x: 124, y: 176 }, { x: 116, y: 150 }, { x: 148, y: 136 }, { x: 172, y: 146 }], dentro: { x: 158, y: 168 } },
};

/** Centro do arco por onde a luminária anda e o olho de quem inspeciona (fixo, a 45°). */
const CENTRO_LUZ: Pt = { x: 130, y: 176 };
const RAIO_LUZ = 118;
const OLHO_GRAUS = 135;

const PARTES: Record<TipoJunta, readonly Parte[]> = {
  boa: [
    { id: 'filete', nome: 'Filete côncavo', alvo: { x: 140, y: 163 }, rotulo: { x: 292, y: 56 }, ancora: 'end', linha2: 'liso, do pad ao terminal',
      texto: 'O filete sobe do pad até o terminal curvado para dentro (côncavo), liso e contínuo: sinal de que a solda derreteu e molhou os dois metais.' },
    { id: 'angulo', nome: 'Ângulo de molhagem', alvo: { x: 104, y: 173 }, rotulo: { x: 8, y: 146 }, linha2: 'baixo: a solda molhou',
      texto: 'No pé do filete, a solda encontra o pad num ângulo baixo (bem menor que 90°): ela se espalhou como água num vidro limpo.' },
    { id: 'brilho', nome: 'Brilho contínuo', alvo: { x: 0, y: 0 }, rotulo: { x: 292, y: 56 }, ancora: 'end', linha2: 'corre pela junta',
      texto: 'Superfície lisa é um espelho curvo: o reflexo forma uma faixa só, que corre pelo filete quando você muda o ângulo da luz.' },
    { id: 'terminal', nome: 'Terminal', alvo: { x: 188, y: 128 }, rotulo: { x: 292, y: 104 }, ancora: 'end', linha2: 'capa metálica do componente',
      texto: 'O terminal é a capa metálica na ponta do componente. A solda boa sobe por ele e deixa o contorno visível.' },
    { id: 'pad', nome: 'Pad', alvo: { x: 112, y: 180 }, rotulo: { x: 10, y: 214 }, linha2: 'solda espalhada até a borda',
      texto: 'O pad é a ilha de cobre da placa. Na junta boa, a solda cobre o pad até a borda.' },
  ],
  fria: [
    { id: 'superficie', nome: 'Opaca e granulada', alvo: { x: 142, y: 150 }, rotulo: { x: 292, y: 56 }, ancora: 'end', linha2: 'a luz se espalha',
      texto: 'Cada grão da superfície aponta para um lado e espalha a luz: nenhum ângulo produz um reflexo forte. É a textura, não só a cor, que denuncia a solda fria.' },
    { id: 'angulo', nome: 'Ângulo acima de 90°', alvo: { x: 125, y: 170 }, rotulo: { x: 8, y: 132 }, linha2: 'não molhou: embolou',
      texto: 'A solda encontra o pad num ângulo acima de 90°: ela não se espalhou, ficou embolada em cima do metal.' },
    { id: 'contato', nome: 'Sem ligação', alvo: { x: 174, y: 160 }, rotulo: { x: 292, y: 104 }, ancora: 'end', linha2: 'só encostada no terminal',
      texto: 'Entre a solda e o terminal sobra uma fresta: a junta está só encostada. Conduz no teste e abre com calor e vibração.' },
    { id: 'pad', nome: 'Pad sem solda na borda', alvo: { x: 106, y: 180 }, rotulo: { x: 10, y: 214 }, linha2: 'a solda não se espalhou',
      texto: 'A solda não chega à borda do pad: parte do cobre fica descoberta, porque ela não molhou.' },
  ],
  insuficiente: [
    { id: 'pad', nome: 'Pad exposto', alvo: { x: 118, y: 180 }, rotulo: { x: 10, y: 214 }, linha2: 'faltou material',
      texto: 'Parte do pad fica descoberta: a solda molhou, mas não havia material para cobrir tudo.' },
    { id: 'filete', nome: 'Filete baixo', alvo: { x: 168, y: 168 }, rotulo: { x: 292, y: 56 }, ancora: 'end', linha2: 'não sobe no terminal',
      texto: 'O filete é liso e brilha, mas fica baixo: não chega a subir no terminal. Junta fraca, que trinca com o tempo.' },
  ],
  excesso: [
    { id: 'superficie', nome: 'Filete convexo', alvo: { x: 92, y: 138 }, rotulo: { x: 8, y: 40 }, linha2: 'volume demais',
      texto: 'Com solda demais, o filete fica estufado para fora (convexo) em vez de côncavo.' },
    { id: 'terminal', nome: 'Terminal escondido', alvo: { x: 198, y: 116 }, rotulo: { x: 292, y: 74 }, ancora: 'end', linha2: 'contorno invisível',
      texto: 'A solda cobre o terminal e esconde o contorno: não dá para confirmar se ela molhou. Perto de um pino vizinho, vira ponte.' },
    { id: 'angulo', nome: 'Ângulo acima de 90°', alvo: { x: 84, y: 170 }, rotulo: { x: 10, y: 214 },
      texto: 'O pé do filete forma um ângulo acima de 90° com o pad: o volume passou da borda.' },
  ],
  ponte: [
    { id: 'ponte', nome: 'Ponte', alvo: { x: 150, y: 168 }, rotulo: { x: 150, y: 96 }, ancora: 'middle', linha2: 'liga o pino 3 ao 4',
      texto: 'A solda fecha o vão e liga o pino 3 ao pino 4: o sinal de um passa para o outro. É curto-circuito, em qualquer tamanho.' },
    { id: 'filete', nome: 'Filetes dos pinos', alvo: { x: 66, y: 178 }, rotulo: { x: 8, y: 128 }, linha2: 'cada pino tem o seu',
      texto: 'Cada pino tem o próprio filete, normal. O defeito é só a massa que ocupa o vão entre eles.' },
  ],
  'pinos-ok': [
    { id: 'vao', nome: 'Vão aberto', alvo: { x: 150, y: 184 }, rotulo: { x: 150, y: 96 }, ancora: 'middle', linha2: 'sinais isolados',
      texto: 'Entre os pinos aparece a máscara da placa: o vão está aberto e cada sinal segue isolado. Compare os vãos de um mesmo conector.' },
  ],
  desalinhado: [
    { id: 'saliencia', nome: 'Terminal fora do pad', alvo: { x: 0, y: 0 }, rotulo: { x: 150, y: 222 }, ancora: 'middle',
      texto: 'Meça quanto da largura do terminal passou da borda do pad. Olhe de cima, sem inclinar: aqui importa a posição.' },
    { id: 'serigrafia', nome: 'Serigrafia', alvo: { x: 38, y: 64 }, rotulo: { x: 8, y: 30 }, linha2: 'não é referência',
      texto: 'O contorno impresso (serigrafia) pode estar deslocado também. A referência é sempre o pad de cobre, nunca a tinta.' },
  ],
  tombstone: [
    { id: 'terminal', nome: 'Terminal no ar', alvo: { x: 96, y: 40 }, rotulo: { x: 292, y: 40 }, ancora: 'end', linha2: 'circuito aberto',
      texto: 'O componente ficou em pé sobre um terminal: o outro está no ar e não toca o pad. Circuito aberto.' },
    { id: 'pad', nome: 'Pad sem terminal', alvo: { x: 230, y: 168 }, rotulo: { x: 292, y: 132 }, ancora: 'end', linha2: 'só a solda derretida',
      texto: 'No pad da direita sobrou só a solda. A solda de um lado derreteu primeiro e puxou o componente para cima.' },
  ],
  danificado: [
    { id: 'trinca', nome: 'Trinca', alvo: { x: 112, y: 120 }, rotulo: { x: 8, y: 30 }, linha2: 'nasce no terminal, em diagonal',
      texto: 'A trinca de flexão nasce junto ao terminal e corre em diagonal pelo corpo. É fina: passe a lupa. Pode virar curto meses depois.' },
    { id: 'lasca', nome: 'Lasca', alvo: { x: 199, y: 93 }, rotulo: { x: 292, y: 30 }, ancora: 'end', linha2: 'corpo lascado',
      texto: 'Um pedaço do corpo cerâmico saiu: dano de manuseio ou de placa flexionada.' },
  ],
};

const EXPLICA: Record<TipoJunta, string> = {
  boa: 'Filete côncavo, liso e contínuo do pad até o terminal, com ângulo de molhagem baixo. Mova a luz: o brilho corre pela junta numa faixa só.',
  fria: 'Superfície opaca e granulada, solda embolada que não se espalha até a borda do pad e ângulo acima de 90°. Mova a luz: nenhum brilho forte chega ao olho.',
  insuficiente: 'A solda molhou (é lisa e brilha), mas faltou material: o filete fica baixo e parte do pad fica exposta. Junta fraca, que trinca com o tempo.',
  excesso: 'Solda demais: o filete fica convexo e esconde o contorno do terminal, e não dá para confirmar a molhagem. Ao lado de outro pino, vira ponte.',
  ponte: 'A solda une os pinos 3 e 4 do J4: o sinal de um passa para o outro. Toque em Energizar para ver o caminho da corrente.',
  'pinos-ok': 'Cada pino com o seu filete e o vão aberto entre eles: os sinais seguem isolados.',
  desalinhado: '',
  tombstone: 'O componente ficou em pé sobre um terminal (tombstone, "lápide"): o outro terminal está no ar. Circuito aberto: reprova sempre.',
  danificado: 'Trinca e lasca no corpo do capacitor cerâmico. A trinca é fina e só aparece com aumento: passe a lupa sobre o corpo.',
};

const DESCRICAO: Record<TipoJunta, string> = {
  boa: 'Corte lateral de uma junta boa: o filete de solda sobe do pad de cobre até o terminal do componente, côncavo e liso, com ângulo de molhagem baixo.',
  fria: 'Corte lateral de uma solda fria: solda embolada, opaca e granulada, que não chega à borda do pad, forma ângulo acima de 90° e deixa uma fresta junto ao terminal.',
  insuficiente: 'Corte lateral de uma solda insuficiente: filete liso, mas baixo, que não sobe no terminal, com parte do pad de cobre exposta.',
  excesso: 'Corte lateral de excesso de solda: filete convexo e estufado que cobre o terminal e passa da borda do pad.',
  ponte: 'Vista frontal dos pinos 3 e 4 do conector J4, cada um com o seu filete, e uma massa de solda fechando o vão entre eles: ponte de solda.',
  'pinos-ok': 'Vista frontal dos pinos 3 e 4 do conector J4, cada um com o seu filete, com o vão entre eles aberto.',
  desalinhado: 'Vista de cima de um capacitor sobre os seus dois pads de cobre, deslocado para o lado, com parte do terminal fora do pad.',
  tombstone: 'Corte lateral de um componente em pé sobre um terminal (tombstone): o outro terminal está no ar, longe do seu pad, que só tem solda.',
  danificado: 'Vista de cima de um capacitor cerâmico com uma trinca fina em diagonal junto ao terminal e uma lasca no corpo.',
};

const PINOS_FRENTE = [86, 214];

@Component({
  selector: 'td-vz-solda',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="vz sd" [class.sd-uma]="anotada()">
      <div class="vz-cab">
        <span class="vz-cab-titulo">{{ anotada() ? juntas()[0].nome : 'Comparação na mesma escala' }}</span>
        <span class="sd-cab-ctl">
          @if (liga() === 'alternar') {
            <span class="vz-seg" role="group" aria-label="Liga da solda">
              <button type="button" [attr.aria-pressed]="!comChumbo()" (click)="comChumbo.set(false)">Sem chumbo</button>
              <button type="button" [attr.aria-pressed]="comChumbo()" (click)="comChumbo.set(true)">Com chumbo</button>
            </span>
          }
          @if (temPonte()) {
            <button type="button" class="vz-chip sd-bt" [class.risco]="energizada()" [attr.aria-pressed]="energizada()" (click)="energizada.set(!energizada())">
              {{ energizada() ? 'Desligar' : 'Energizar' }}
            </button>
          }
          @if (usaLupa()) {
            <span class="vz-seg" role="group" aria-label="Lupa">
              <button type="button" [attr.aria-pressed]="lupaZoom() === 0" (click)="ligarLupa(0)">Sem lupa</button>
              <button type="button" [attr.aria-pressed]="lupaZoom() === 2" (click)="ligarLupa(2)">2×</button>
              <button type="button" [attr.aria-pressed]="lupaZoom() === 4" (click)="ligarLupa(4)">4×</button>
            </span>
          }
        </span>
      </div>

      <div class="vz-palco">
        <div class="sd-grade">
          @for (j of juntas(); track $index; let i = $index) {
            <div class="sd-cel" [class.on]="!anotada() && sel() === i">
              <svg viewBox="0 0 300 240" role="img" [attr.aria-label]="descricao(j)" tabindex="0" class="sd-svg"
                [class.sd-arrastando]="arrastando() !== null"
                (pointerdown)="apertou($event, i)" (pointermove)="moveu($event, i)" (pointerup)="soltou()" (pointercancel)="soltou()"
                (keydown)="tecla($event, i)" (focus)="sel.set(i)">
                <defs>
                  <linearGradient [attr.id]="pid(i, 'sd')" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stop-color="#eef1f4" /><stop offset=".45" stop-color="#b9bfc6" /><stop offset="1" stop-color="#7c848d" />
                  </linearGradient>
                  <linearGradient [attr.id]="pid(i, 'fr')" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stop-color="#a9aca2" /><stop offset="1" stop-color="#7f8279" />
                  </linearGradient>
                  <linearGradient [attr.id]="pid(i, 'cap')" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stop-color="#e3e6ea" /><stop offset="1" stop-color="#959ca4" />
                  </linearGradient>
                  <linearGradient [attr.id]="pid(i, 'cu')" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stop-color="#e4a466" /><stop offset="1" stop-color="#a9652f" />
                  </linearGradient>
                  <linearGradient [attr.id]="pid(i, 'pino')" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0" stop-color="#b8923e" /><stop offset=".45" stop-color="#f3dc98" /><stop offset="1" stop-color="#a8812f" />
                  </linearGradient>
                  <pattern [attr.id]="pid(i, 'fibra')" width="9" height="9" patternUnits="userSpaceOnUse">
                    <path d="M0 9 L9 0" stroke="#a08f63" stroke-width=".6" opacity=".45" />
                  </pattern>
                  <clipPath [attr.id]="pid(i, 'cf')"><path [attr.d]="filetePath('fria')" /></clipPath>
                  <clipPath [attr.id]="pid(i, 'lente')"><circle [attr.cx]="lente(i).x" [attr.cy]="lente(i).y" r="50" /></clipPath>
                </defs>

                <rect width="300" height="240" rx="10" class="sd-fundo" />
                <g [attr.id]="pid(i, 'cena')">
                  @switch (j.vista) {
                    @case ('corte') {
                      <!-- Laminado (FR-4) em corte, máscara de solda e pad de cobre -->
                      <rect x="0" y="184" width="300" height="56" fill="#cbb98a" />
                      <rect x="0" y="184" width="300" height="56" [attr.fill]="'url(#' + pid(i, 'fibra') + ')'" />
                      @if (j.tipo === 'tombstone') {
                        <rect x="0" y="178" width="300" height="6" fill="#2f7d4f" />
                        <rect x="30" y="176" width="70" height="8" [attr.fill]="'url(#' + pid(i, 'cu') + ')'" />
                        <rect x="196" y="176" width="70" height="8" [attr.fill]="'url(#' + pid(i, 'cu') + ')'" [class.sd-quente]="parte() === 'pad'" />
                        <!-- Componente em pé: gira sobre o terminal esquerdo -->
                        <g transform="rotate(-68 44 172)">
                          <rect x="44" y="128" width="150" height="44" rx="3" [attr.fill]="'url(#' + pid(i, 'cap') + ')'" stroke="#565d66" stroke-width=".8" />
                          <rect x="62" y="130" width="114" height="40" fill="#2a2e34" />
                          <rect x="62" y="130" width="114" height="5" fill="#15181c" />
                          <rect x="174" y="128" width="20" height="44" rx="3" fill="none" [class.sd-quente]="parte() === 'terminal'" stroke="transparent" stroke-width="2" />
                        </g>
                        <path d="M26 176 C28 168 34 160 42 166 L52 156 C62 164 78 172 98 176 Z" [attr.fill]="'url(#' + pid(i, 'sd') + ')'" stroke="#565d66" stroke-width=".8" />
                        <path d="M198 176 C204 163 258 163 264 176 Z" [attr.fill]="'url(#' + pid(i, 'sd') + ')'" stroke="#565d66" stroke-width=".8" />
                        <path d="M214 170 C222 166 236 166 244 169" stroke="#fff" stroke-width="2" fill="none" opacity=".7" stroke-linecap="round" />
                      } @else {
                        <rect x="0" y="178" width="92" height="6" fill="#2f7d4f" />
                        <rect x="92" y="176" width="124" height="8" [attr.fill]="'url(#' + pid(i, 'cu') + ')'" [class.sd-quente]="parte() === 'pad'" />
                        <rect x="216" y="178" width="84" height="6" fill="#2f7d4f" />
                        <!-- Terminal (capa metálica) e corpo do componente, que segue para a direita -->
                        <rect x="176" y="124" width="44" height="48" rx="3" [attr.fill]="'url(#' + pid(i, 'cap') + ')'" stroke="#565d66" stroke-width=".8"
                          [class.sd-quente]="parte() === 'terminal'" />
                        <rect x="198" y="127" width="102" height="42" fill="#2a2e34" stroke="#565d66" stroke-width=".8" />
                        <rect x="198" y="127" width="102" height="5" fill="#15181c" />
                        <rect x="176" y="172" width="44" height="4" [attr.fill]="j.tipo === 'fria' ? '#8d9088' : '#b9bfc6'" />
                        <!-- Filete -->
                        <path [attr.d]="filetePath(j.tipo)" [attr.fill]="'url(#' + pid(i, j.tipo === 'fria' ? 'fr' : 'sd') + ')'"
                          stroke="#565d66" stroke-width=".9" [class.sd-quente]="parte() === 'filete' || parte() === 'superficie'" />
                        @if (j.tipo === 'fria') {
                          <g [attr.clip-path]="'url(#' + pid(i, 'cf') + ')'">
                            @for (g of graos; track $index) {
                              <circle [attr.cx]="g.x" [attr.cy]="g.y" [attr.r]="g.r" [attr.fill]="g.claro ? '#c9ccc2' : '#5f625b'" [attr.opacity]="g.o" />
                            }
                          </g>
                          <path d="M174.6 150 V172" stroke="#1d2024" stroke-width="1.6" [class.sd-quente-l]="parte() === 'contato'" />
                        }
                        <!-- Reflexo especular ao longo da superfície (muda com a luz) -->
                        @for (s of brilhos(j.tipo); track $index) {
                          <line [attr.x1]="s.a.x" [attr.y1]="s.a.y" [attr.x2]="s.b.x" [attr.y2]="s.b.y" stroke="#ffffff"
                            [attr.stroke-width]="j.tipo === 'fria' ? 2.2 : 3.4" stroke-linecap="round" [attr.opacity]="s.o" />
                        }
                      }
                    }
                    @case ('frente') {
                      <rect x="0" y="190" width="300" height="50" fill="#cbb98a" />
                      <rect x="0" y="190" width="300" height="50" [attr.fill]="'url(#' + pid(i, 'fibra') + ')'" />
                      <rect x="0" y="186" width="300" height="4" fill="#2f7d4f" />
                      <!-- Corpo plástico do conector J4 -->
                      <rect x="24" y="14" width="252" height="40" rx="4" fill="#24282e" />
                      <rect x="24" y="14" width="252" height="6" rx="3" fill="#353a42" />
                      <text x="36" y="40" class="sd-silk">J4</text>
                      @for (px of pinosFrente; track px; let k = $index) {
                        <rect [attr.x]="px - 40" y="182" width="80" height="8" [attr.fill]="'url(#' + pid(i, 'cu') + ')'" />
                        <rect [attr.x]="px - 10" y="50" width="20" height="134" rx="2" [attr.fill]="'url(#' + pid(i, 'pino') + ')'" stroke="#8a6d2a" stroke-width=".7" />
                        <path [attr.d]="'M' + (px - 36) + ' 182 C' + (px - 22) + ' 180 ' + (px - 12) + ' 172 ' + (px - 10) + ' 148 L' + (px - 10) + ' 182 Z'"
                          [attr.fill]="'url(#' + pid(i, 'sd') + ')'" stroke="#565d66" stroke-width=".8" [class.sd-quente]="parte() === 'filete'" />
                        <path [attr.d]="'M' + (px + 36) + ' 182 C' + (px + 22) + ' 180 ' + (px + 12) + ' 172 ' + (px + 10) + ' 148 L' + (px + 10) + ' 182 Z'"
                          [attr.fill]="'url(#' + pid(i, 'sd') + ')'" stroke="#565d66" stroke-width=".8" [class.sd-quente]="parte() === 'filete'" />
                        <path [attr.d]="'M' + (px - 26) + ' 177 C' + (px - 18) + ' 172 ' + (px - 13) + ' 166 ' + (px - 12) + ' 156'" stroke="#fff" stroke-width="2" fill="none" opacity=".75" stroke-linecap="round" />
                        <text [attr.x]="px" y="214" text-anchor="middle" class="sd-cota">pino {{ k + 3 }}</text>
                      }
                      @if (j.tipo === 'ponte') {
                        <path d="M106 182 C116 150 184 150 194 182 C166 186 134 186 106 182 Z" [attr.fill]="'url(#' + pid(i, 'sd') + ')'"
                          stroke="#565d66" stroke-width=".9" class="sd-ponte" [class.sd-quente]="parte() === 'ponte'" />
                        <path d="M124 166 C138 158 162 158 176 166" stroke="#fff" stroke-width="2.4" fill="none" opacity=".85" stroke-linecap="round" />
                      } @else {
                        <rect x="126" y="186" width="48" height="4" fill="#2f7d4f" [class.sd-quente]="parte() === 'vao'" />
                      }
                    }
                    @case ('cima') {
                      <rect x="6" y="6" width="288" height="228" rx="8" fill="#2f7d4f" />
                      <rect x="46" y="82" width="64" height="76" rx="2" [attr.fill]="'url(#' + pid(i, 'cu') + ')'" />
                      <rect x="190" y="82" width="64" height="76" rx="2" [attr.fill]="'url(#' + pid(i, 'cu') + ')'" />
                      <!-- Serigrafia: contorno e nome impressos (tinta, não posição) -->
                      <rect x="38" y="64" width="224" height="112" rx="3" fill="none" stroke="#e8efe9" stroke-width="1.2" opacity=".75"
                        [class.sd-quente]="parte() === 'serigrafia'" />
                      <text x="150" y="58" text-anchor="middle" class="sd-silk">{{ rotuloComponente(j) }}</text>
                      @if (j.tipo === 'desalinhado') {
                        <g [attr.transform]="transformChip()">
                          <rect x="60" y="88" width="180" height="64" rx="3" fill="#c8a97e" stroke="#8a6f4a" stroke-width=".8" />
                          <rect x="60" y="88" width="34" height="64" rx="3" [attr.fill]="'url(#' + pid(i, 'cap') + ')'" stroke="#565d66" stroke-width=".8" />
                          <rect x="206" y="88" width="34" height="64" rx="3" [attr.fill]="'url(#' + pid(i, 'cap') + ')'" stroke="#565d66" stroke-width=".8" />
                        </g>
                        <!-- Borda do pad e quanto do terminal passou dela -->
                        @if (medida(); as m) {
                          <line [attr.x1]="m.x - 40" [attr.y1]="m.borda" [attr.x2]="m.x + 40" [attr.y2]="m.borda" class="sd-cota-l" stroke-dasharray="3 3" />
                          @if (m.p > 0) {
                            <line [attr.x1]="m.x" [attr.y1]="m.borda" [attr.x2]="m.x" [attr.y2]="m.canto" class="sd-medida" />
                            <line [attr.x1]="m.x - 6" [attr.y1]="m.canto" [attr.x2]="m.x + 6" [attr.y2]="m.canto" class="sd-medida" />
                          }
                        }
                      } @else {
                        <path d="M46 96 C52 92 58 92 62 96 L62 144 C58 148 52 148 46 144 Z" [attr.fill]="'url(#' + pid(i, 'sd') + ')'" />
                        <path d="M254 96 C248 92 242 92 238 96 L238 144 C242 148 248 148 254 144 Z" [attr.fill]="'url(#' + pid(i, 'sd') + ')'" />
                        <rect x="60" y="88" width="180" height="64" rx="3" fill="#c8a97e" stroke="#8a6f4a" stroke-width=".8" />
                        <rect x="60" y="88" width="34" height="64" rx="3" [attr.fill]="'url(#' + pid(i, 'cap') + ')'" stroke="#565d66" stroke-width=".8" />
                        <rect x="206" y="88" width="34" height="64" rx="3" [attr.fill]="'url(#' + pid(i, 'cap') + ')'" stroke="#565d66" stroke-width=".8" />
                        <!-- Lasca no canto do corpo e trinca de flexão junto ao terminal -->
                        <path d="M184 88 L206 88 L206 101 L199 98 L193 95 L188 92 Z" fill="#ece1ca" stroke="#7a6446" stroke-width=".6"
                          [class.sd-quente]="parte() === 'lasca'" />
                        <path d="M96 92 L103 103 L108 112 L116 125 L121 139 L124 151" fill="none" stroke="#3a2e22" stroke-width=".85" stroke-linejoin="round" />
                        <path d="M97 92.5 L104 103.5 L109 112.5 L117 125.5 L122 139.5" fill="none" stroke="#f4ead6" stroke-width=".4" />
                      }
                    }
                  }
                </g>

                <!-- Luminária, olho e raios (só nas juntas em corte, que refletem) -->
                @if (mostraLuz() && j.vista === 'corte' && j.tipo !== 'tombstone') {
                  @if (raios(j.tipo); as r) {
                    @for (q of r.incidentes; track $index) {
                      <line [attr.x1]="lampada().x" [attr.y1]="lampada().y" [attr.x2]="q.x" [attr.y2]="q.y" class="sd-raio" stroke-dasharray="4 4" />
                    }
                    @for (q of r.saidas; track $index) {
                      <line [attr.x1]="q.a.x" [attr.y1]="q.a.y" [attr.x2]="q.b.x" [attr.y2]="q.b.y" class="sd-raio" [attr.opacity]="q.o" />
                    }
                  }
                  <g class="sd-olho" [attr.transform]="'translate(' + olho.x + ' ' + olho.y + ')'">
                    <path d="M-11 0 Q0 -8 11 0 Q0 8 -11 0 Z" class="sd-olho-c" /><circle r="3.2" class="sd-olho-p" />
                    <text y="-11" text-anchor="middle" class="sd-cota">olho</text>
                  </g>
                  <g class="sd-lampada" (pointerdown)="pegarLampada($event)">
                    <circle [attr.cx]="lampada().x" [attr.cy]="lampada().y" r="20" class="sd-halo" />
                    <circle [attr.cx]="lampada().x" [attr.cy]="lampada().y" r="9" class="sd-luz" />
                    <circle [attr.cx]="lampada().x" [attr.cy]="lampada().y" r="22" fill="transparent" />
                  </g>
                }

                @if (energizada() && j.vista === 'frente') {
                  @if (j.tipo === 'ponte') {
                    <path d="M86 58 V170 Q150 192 214 170 V58" class="sd-corrente sd-curto" />
                    <text x="72" y="84" text-anchor="end" class="sd-tensao">3,3 V</text>
                    <text x="228" y="84" class="sd-tensao sd-risco">3,3 V</text>
                    <text x="228" y="98" class="sd-cota">deveria ser 0 V</text>
                    <text x="150" y="232" text-anchor="middle" class="sd-lbl sd-risco">curto</text>
                  } @else {
                    <path d="M86 58 V176 H40" class="sd-corrente" />
                    <text x="72" y="84" text-anchor="end" class="sd-tensao">3,3 V</text>
                    <text x="228" y="84" class="sd-tensao">0 V</text>
                  }
                }

                <!-- Lupa: o mesmo desenho ampliado dentro do círculo -->
                @if (lupaZoom() > 0 && sel() === i) {
                  <g [attr.clip-path]="'url(#' + pid(i, 'lente') + ')'" class="sd-lente-c">
                    <rect width="300" height="240" class="sd-fundo" />
                    <use [attr.href]="'#' + pid(i, 'cena')"
                      [attr.transform]="'translate(' + lente(i).x + ' ' + lente(i).y + ') scale(' + lupaZoom() + ') translate(' + -lente(i).x + ' ' + -lente(i).y + ')'" />
                  </g>
                  <circle [attr.cx]="lente(i).x" [attr.cy]="lente(i).y" r="50" class="sd-lente" />
                  <text [attr.x]="lente(i).x + 36" [attr.y]="lente(i).y + 46" class="sd-cota sd-lente-z">{{ lupaZoom() }}×</text>
                }

                <!-- Anotação: uma chamada por vez, no próprio desenho -->
                @if (anotada() || sel() === i) {
                  @if (chamada(j, i); as c) {
                    <g class="sd-nota">
                      <path [attr.d]="c.linha" class="sd-nota-l" />
                      <circle [attr.cx]="c.alvo.x" [attr.cy]="c.alvo.y" r="3.5" class="sd-nota-p" />
                      <text [attr.x]="c.rotulo.x" [attr.y]="c.rotulo.y" [attr.text-anchor]="c.ancora" class="sd-lbl">{{ c.nome }}</text>
                      @if (c.linha2) {
                        <text [attr.x]="c.rotulo.x" [attr.y]="c.rotulo.y + 15" [attr.text-anchor]="c.ancora" class="sd-cota">{{ c.linha2 }}</text>
                      }
                    </g>
                  }
                  @if (parte() === 'angulo' && j.vista === 'corte' && arcoMolhagem(j.tipo); as a) {
                    <path [attr.d]="a.d" class="sd-arco" />
                  }
                }
              </svg>
              @if (!anotada() || j.rotulo) {
                <button type="button" class="sd-nome" (click)="selecionar(i)" [attr.aria-pressed]="!anotada() ? sel() === i : null">
                  <span class="sd-nome-t">{{ nomes() ? j.nome : 'Junta ' + (i + 1) }}</span>
                  <span class="sd-nome-s">{{ j.rotulo || nomeVista(j.vista) }}</span>
                </button>
              }
            </div>
          }
        </div>
      </div>

      @if (mostraLuz() || ajusta()) {
        <div class="sd-ctl">
          @if (mostraLuz()) {
            <label class="sd-faixa">
              <span>Ângulo da luz <strong class="tnum">{{ luzRotulo() }}</strong></span>
              <input type="range" min="35" max="165" step="1" [value]="luz()" (input)="luz.set(+$any($event.target).value)"
                aria-label="Ângulo da luz sobre a junta" [attr.aria-valuetext]="luzRotulo()" />
            </label>
          }
          @if (ajusta()) {
            <label class="sd-faixa">
              <span>Terminal fora do pad <strong class="tnum">{{ percentual() }}%</strong></span>
              <input type="range" min="0" max="60" step="1" [value]="deslocamento()" (input)="deslocamento.set(+$any($event.target).value)"
                aria-label="Quanto do terminal fica fora do pad, em porcentagem" [attr.aria-valuetext]="percentual() + '% fora do pad'" />
            </label>
          }
        </div>
      }

      @if (partesAtivas().length > 1) {
        <div class="sd-partes" role="group" aria-label="Partes da junta">
          @for (p of partesAtivas(); track p.id) {
            <button type="button" class="vz-chip" [class.acento]="parte() === p.id" [attr.aria-pressed]="parte() === p.id" (click)="escolherParte(p.id)">{{ p.nome }}</button>
          }
        </div>
      }

      <p class="vz-explica" [class.ok]="tom() === 'ok'" [class.risco]="tom() === 'risco'" aria-live="polite">
        @if (veredito(); as v) { <strong>{{ v }}</strong> }
        {{ explicacao() }}
      </p>
    </figure>
  `,
  styles: `
    :host { display: block; }
    .sd-cab-ctl { display: inline-flex; gap: 8px; flex-wrap: wrap; margin-left: auto; align-items: center; }
    .sd-bt { cursor: pointer; font: inherit; font-size: var(--t-12); font-weight: 600; padding: 6px 12px; }
    .sd-bt:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .sd-grade { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
    .sd-uma .sd-grade { grid-template-columns: minmax(0, 620px); justify-content: center; }
    .sd-cel { display: flex; flex-direction: column; gap: 6px; border-radius: 12px; padding: 4px; border: 2px solid transparent; transition: border-color var(--dur-fast); }
    .sd-cel.on { border-color: rgba(var(--accent-rgb), .55); }
    .sd-svg { display: block; width: 100%; height: auto; border-radius: 10px; touch-action: none; cursor: crosshair; }
    .sd-svg:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .sd-fundo { fill: var(--surface); }
    .sd-nome { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; border: 0; background: transparent; padding: 2px 6px 4px;
      font: inherit; color: var(--ink); cursor: pointer; text-align: left; border-radius: 8px; }
    .sd-nome:focus-visible { outline: 2px solid var(--accent); }
    .sd-nome-t { font-weight: 600; font-size: var(--t-14); }
    .sd-nome-s { font-size: var(--t-12); color: var(--ink-3); font-family: var(--f-mono); }
    .sd-ctl { display: flex; flex-wrap: wrap; gap: 12px 24px; padding: 12px 16px 0; }
    .sd-faixa { display: flex; flex-direction: column; gap: 4px; flex: 1 1 220px; font-size: var(--t-13); color: var(--ink-2); }
    .sd-faixa input { width: 100%; accent-color: var(--accent); min-height: 28px; }
    .sd-partes { display: flex; flex-wrap: wrap; gap: 6px; padding: 12px 16px 0; }
    .sd-partes .vz-chip { cursor: pointer; font: inherit; font-size: var(--t-12); font-weight: 600; padding: 6px 11px; }
    .sd-partes .vz-chip:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    svg text { font-family: var(--f-ui); }
    .sd-lbl { font-size: 13px; font-weight: 650; fill: var(--accent-ink); paint-order: stroke; stroke: var(--surface); stroke-width: 3px; stroke-linejoin: round; }
    .sd-cota { font-size: 10.5px; fill: var(--ink-2); font-family: var(--f-mono) !important; paint-order: stroke; stroke: var(--surface); stroke-width: 3px; stroke-linejoin: round; }
    .sd-silk { font: 700 12px var(--f-mono); fill: #e8efe9; letter-spacing: .06em; }
    .sd-tensao { font: 700 11px var(--f-mono); fill: var(--ok-ink); paint-order: stroke; stroke: var(--surface); stroke-width: 3px; }
    .sd-risco { fill: var(--risk-ink); }
    .sd-nota { animation: vz-surge var(--dur-slow) var(--ease); }
    .sd-nota-l { fill: none; stroke: var(--accent); stroke-width: 1.3; }
    .sd-nota-p { fill: var(--accent); }
    .sd-arco { fill: none; stroke: var(--accent); stroke-width: 2; }
    .sd-quente { stroke: var(--accent) !important; stroke-width: 2.2 !important; }
    .sd-quente-l { stroke: var(--accent) !important; stroke-width: 2 !important; }
    .sd-cota-l { stroke: #f4f1e8; stroke-width: 1; opacity: .9; }
    .sd-medida { stroke: var(--warn); stroke-width: 2.4; }
    .sd-luz { fill: var(--xp); stroke: var(--xp-ink); stroke-width: 1.2; }
    .sd-halo { fill: var(--xp); opacity: .22; }
    .sd-lampada { cursor: grab; }
    .sd-arrastando .sd-lampada { cursor: grabbing; }
    .sd-raio { stroke: var(--xp); stroke-width: 1.6; }
    .sd-olho-c { fill: var(--surface); stroke: var(--ink-2); stroke-width: 1.2; }
    .sd-olho-p { fill: var(--ink); }
    .sd-lente { fill: none; stroke: var(--ink-2); stroke-width: 2.5; }
    .sd-lente-c { pointer-events: none; }
    .sd-lente-z { font-weight: 700; }
    .sd-corrente { fill: none; stroke: var(--ok); stroke-width: 3; stroke-dasharray: 7 7; stroke-linecap: round; animation: sd-flui 900ms linear infinite; }
    .sd-curto { stroke: var(--risk); }
    @keyframes sd-flui { to { stroke-dashoffset: -14; } }
    @media (prefers-reduced-motion: reduce) { .sd-corrente { animation: none; stroke-dasharray: none; } }
  `,
})
export default class Solda {
  readonly dados = input.required<DadosSolda>();

  private readonly prefixo = novoPrefixo('sd');
  protected readonly pinosFrente = PINOS_FRENTE;
  protected readonly olho: Pt = { x: CENTRO_LUZ.x + 104 * direcao(OLHO_GRAUS).x, y: CENTRO_LUZ.y + 104 * direcao(OLHO_GRAUS).y };

  /** Juntas normalizadas (tipos desconhecidos saem; sem nenhuma, mostra a junta boa). */
  protected readonly juntas = computed<Junta[]>(() => {
    const out: Junta[] = [];
    for (const item of lista(this.dados().juntas)) {
      const o = typeof item === 'string' ? { tipo: item } : objeto(item);
      const tipo = umDe(o['tipo'], TIPOS_JUNTA, 'boa');
      if (typeof o['tipo'] !== 'string' || !(TIPOS_JUNTA as readonly string[]).includes(o['tipo'])) continue;
      out.push({ tipo, nome: NOMES[tipo], rotulo: texto(o['rotulo']), texto: texto(o['texto']), vista: VISTAS[tipo] });
    }
    return out.length ? out.slice(0, 6) : [{ tipo: 'boa', nome: NOMES.boa, rotulo: '', texto: '', vista: 'corte' }];
  });

  protected readonly anotada = computed(() => {
    const m = this.dados().modo;
    return m === 'anotada' || (m !== 'comparar' && this.juntas().length === 1);
  });
  protected readonly nomes = computed(() => booleano(this.dados().nomes, true));
  protected readonly liga = computed(() => umDe(this.dados().liga, ['sem-chumbo', 'com-chumbo', 'alternar'] as const, 'sem-chumbo'));
  protected readonly comChumbo = linkedSignal(() => this.liga() === 'com-chumbo');
  protected readonly mostraLuz = computed(() =>
    booleano(this.dados().luz, true) && this.juntas().some((j) => j.vista === 'corte' && j.tipo !== 'tombstone'));
  protected readonly usaLupa = computed(() => booleano(this.dados().lupa, true));
  protected readonly temPonte = computed(() => booleano(this.dados().energizar, true) && this.juntas().some((j) => j.vista === 'frente'));
  protected readonly limite = computed(() => numero(this.dados().limite, 25, 1, 100));
  protected readonly giro = computed(() => numero(this.dados().giro, 0, -45, 45));
  protected readonly ajusta = computed(() => this.juntas().some((j) => j.tipo === 'desalinhado') && booleano(this.dados().ajustavel, this.giro() === 0));

  /** Junta selecionada. Na comparação, a primeira com defeito começa selecionada (a boa é a referência). */
  protected readonly sel = linkedSignal(() => {
    const js = this.juntas();
    const def = js.findIndex((j) => j.tipo !== 'boa' && j.tipo !== 'pinos-ok');
    return js.length > 1 && def > 0 ? def : 0;
  });
  protected readonly luz = linkedSignal(() => numero(this.dados().luzInicial, 110, 35, 165));
  protected readonly deslocamento = linkedSignal(() => numero(this.dados().deslocamento, 10, 0, 60));
  protected readonly energizada = signal(false);
  protected readonly lupaZoom = signal(0);
  private readonly lentes = signal<Record<number, Pt>>({});
  protected readonly arrastando = signal<'luz' | 'lente' | null>(null);
  /** Parte destacada (uma por vez). Sem escolha, a principal da junta selecionada. */
  private readonly parteEscolhida = signal<{ sel: number; id: string } | null>(null);

  protected readonly juntaAtiva = computed(() => this.juntas()[Math.min(this.sel(), this.juntas().length - 1)]);
  protected readonly partesAtivas = computed(() => PARTES[this.juntaAtiva().tipo]);
  protected readonly parte = computed(() => {
    const e = this.parteEscolhida();
    const ps = this.partesAtivas();
    if (e && e.sel === this.sel() && ps.some((p) => p.id === e.id)) return e.id;
    return ps[0]?.id ?? '';
  });

  protected escolherParte(id: string): void {
    this.parteEscolhida.set({ sel: this.sel(), id });
  }

  private readonly acabamento = computed<Acabamento>(() => (this.comChumbo() ? ACABAMENTOS.comChumbo : ACABAMENTOS.semChumbo));

  protected pid(i: number, nome: string): string {
    return `${this.prefixo}${i}-${nome}`;
  }

  protected nomeVista(v: Vista): string {
    return NOME_VISTA[v];
  }

  protected descricao(j: Junta): string {
    return `${j.nome}${j.rotulo ? ', ' + j.rotulo : ''}. ${DESCRICAO[j.tipo]}`;
  }

  /** Nome impresso na serigrafia: o dos dados, o do rótulo da junta ("C9, ...") ou o da placa 4. */
  protected rotuloComponente(j: Junta): string {
    const doRotulo = /^[A-Z]{1,2}\d{1,3}\b/.exec(j.rotulo)?.[0];
    return texto(this.dados().rotuloComponente, doRotulo ?? (j.tipo === 'danificado' ? 'C15' : 'C7'));
  }

  protected filetePath(tipo: TipoJunta): string {
    switch (tipo) {
      case 'boa': return 'M94 176 C118 168 168 162 176 138 L176 176 Z';
      case 'insuficiente': return 'M144 176 C156 174 173 171 176 160 L176 176 Z';
      case 'excesso': return 'M90 176 C66 150 110 106 190 112 C206 113 216 117 221 125 L220 176 Z';
      case 'fria': return 'M124 176 C116 150 148 136 172 146 L174 150 L174 176 Z';
      default: return '';
    }
  }

  /** Grãos da solda fria (fixos: a textura não muda a cada desenho). */
  protected readonly graos = (() => {
    const out: { x: number; y: number; r: number; claro: boolean; o: number }[] = [];
    let s = 11;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 150; k++) out.push({ x: 116 + r() * 60, y: 136 + r() * 42, r: 0.5 + r() * 1.3, claro: r() > 0.55, o: 0.35 + r() * 0.5 });
    return out;
  })();

  private acabamentoDe(tipo: TipoJunta): Acabamento {
    return tipo === 'fria' ? ACABAMENTOS.fria : this.acabamento();
  }

  /** Segmentos de brilho ao longo da superfície, com a opacidade do reflexo que chega ao olho. */
  protected brilhos(tipo: TipoJunta): { a: Pt; b: Pt; o: number }[] {
    const s = SUPERFICIES[tipo];
    if (!s || !this.mostraLuz()) return [];
    const am = amostrar(s.curva, 48, s.dentro);
    const i = reflexos(am, this.luz(), OLHO_GRAUS, this.acabamentoDe(tipo));
    const out: { a: Pt; b: Pt; o: number }[] = [];
    const recuo = tipo === 'fria' ? 1.6 : 2.2;
    for (let k = 0; k < am.length - 1; k++) {
      const o = Math.max(i[k], i[k + 1]);
      if (o < 0.04) continue;
      const a = { x: am[k].p.x - am[k].n.x * recuo, y: am[k].p.y - am[k].n.y * recuo };
      const b = { x: am[k + 1].p.x - am[k + 1].n.x * recuo, y: am[k + 1].p.y - am[k + 1].n.y * recuo };
      out.push({ a, b, o: Math.min(1, o) });
    }
    return out;
  }

  protected readonly lampada = computed<Pt>(() => {
    const d = direcao(this.luz());
    return { x: CENTRO_LUZ.x + RAIO_LUZ * d.x, y: CENTRO_LUZ.y + RAIO_LUZ * d.y };
  });

  protected readonly luzRotulo = computed(() => {
    const g = this.luz();
    const lado = g > 98 ? 'pela esquerda' : g < 82 ? 'pela direita' : 'de cima';
    return `${g}° (${lado})`;
  });

  /** Raios: o que entra e o que sai. Na junta lisa, um raio forte vai para o olho; na fria, a luz se espalha fraca. */
  protected raios(tipo: TipoJunta): { incidentes: Pt[]; saidas: { a: Pt; b: Pt; o: number }[] } | null {
    const s = SUPERFICIES[tipo];
    if (!s) return null;
    const am = amostrar(s.curva, 48, s.dentro);
    const ac = this.acabamentoDe(tipo);
    if (ac.rugosidade > 10) {
      const ns = normaisComGraos(am, ac.rugosidade);
      const idx = [8, 17, 26, 35, 43];
      return {
        incidentes: idx.map((k) => am[k].p),
        saidas: idx.map((k) => {
          const r = refletida(ns[k], this.luz());
          return { a: am[k].p, b: { x: am[k].p.x + r.x * 34, y: am[k].p.y + r.y * 34 }, o: 0.55 };
        }),
      };
    }
    const k = maisBrilhante(reflexos(am, this.luz(), OLHO_GRAUS, ac), 0.15);
    if (k < 0) return { incidentes: [], saidas: [] };
    const r = refletida(am[k].n, this.luz());
    const p = am[k].p;
    const ate = Math.hypot(this.olho.x - p.x, this.olho.y - p.y) - 14;
    return { incidentes: [p], saidas: [{ a: p, b: { x: p.x + r.x * ate, y: p.y + r.y * ate }, o: 1 }] };
  }

  /** Arco do ângulo de molhagem no pé do filete. */
  protected arcoMolhagem(tipo: TipoJunta): { d: string } | null {
    const s = SUPERFICIES[tipo];
    if (!s) return null;
    const p0 = s.curva[0];
    const th = anguloMolhagem(s.curva);
    const r = 20;
    const fim = direcao(th);
    return { d: `M${p0.x + r} ${p0.y} A${r} ${r} 0 0 0 ${p0.x + r * fim.x} ${p0.y + r * fim.y}` };
  }

  // ---------- Desalinhamento ----------
  protected readonly percentual = computed(() =>
    this.giro() !== 0 && !this.ajusta() ? percentualFora(this.giro(), 0) : percentualFora(this.giro(), deslocamentoPara(this.deslocamento())));

  private readonly desloc = computed(() => (this.giro() !== 0 && !this.ajusta() ? 0 : deslocamentoPara(this.deslocamento())));

  protected readonly transformChip = computed(() => `translate(0 ${this.desloc()}) rotate(${this.giro()} ${GEO_CHIP.cx} ${GEO_CHIP.cy})`);

  /** Canto do terminal mais saliente e a borda do pad que ele passou. */
  protected readonly medida = computed(() => {
    const cantos = cantosTerminais(this.giro(), this.desloc());
    const topo = GEO_CHIP.cy - GEO_CHIP.meioPad, base = GEO_CHIP.cy + GEO_CHIP.meioPad;
    let melhor = cantos[0], fora = -Infinity, borda = base;
    for (const c of cantos) {
      const f = Math.max(topo - c.y, c.y - base);
      if (f > fora) { fora = f; melhor = c; borda = topo - c.y > c.y - base ? topo : base; }
    }
    return { x: limitar(melhor.x, 20, 280), canto: melhor.y, borda, p: this.percentual() };
  });

  protected readonly veredito = computed(() => {
    const j = this.juntaAtiva();
    if (j.tipo === 'desalinhado') return this.percentual() <= this.limite() ? 'Aceitável.' : 'Reprova: retrabalho.';
    return '';
  });

  protected readonly tom = computed(() => {
    const j = this.juntaAtiva();
    if (j.tipo === 'desalinhado') return this.percentual() <= this.limite() ? 'ok' : 'risco';
    if (j.tipo === 'boa' || j.tipo === 'pinos-ok') return 'ok';
    return 'risco';
  });

  protected readonly explicacao = computed(() => {
    const j = this.juntaAtiva();
    const escolhida = this.parteEscolhida();
    const p = this.partesAtivas().find((x) => x.id === this.parte());
    if (j.tipo === 'desalinhado') {
      const base = `${this.percentual()}% da largura do terminal está fora do pad; o limite da linha é ${this.limite()}%.`;
      if (escolhida?.sel === this.sel() && p && p.id !== 'saliencia') return `${base} ${p.texto}`;
      return j.texto ? `${base} ${j.texto}` : `${base} ${this.ajusta() ? 'Arraste o controle e veja quando o critério reprova.' : ''}`.trim();
    }
    if (escolhida?.sel === this.sel() && p) return p.texto;
    return j.texto || EXPLICA[j.tipo];
  });

  /** Chamada da parte destacada (na comparação, só a principal de cada junta). */
  protected chamada(j: Junta, i: number): { linha: string; alvo: Pt; rotulo: Pt; ancora: string; nome: string; linha2?: string } | null {
    const ps = PARTES[j.tipo];
    const id = i === this.sel() ? this.parte() : ps[0]?.id;
    const p = ps.find((x) => x.id === id) ?? ps[0];
    if (!p) return null;
    let alvo = p.alvo;
    let nome = p.nome;
    let linha2 = p.linha2;
    if (p.id === 'brilho') {
      const s = SUPERFICIES[j.tipo];
      if (!s) return null;
      const am = amostrar(s.curva, 48, s.dentro);
      const k = maisBrilhante(reflexos(am, this.luz(), OLHO_GRAUS, this.acabamentoDe(j.tipo)), 0.15);
      if (k < 0) { nome = 'Sem reflexo agora'; linha2 = 'mova a luz'; alvo = am[24].p; } else alvo = am[k].p;
    }
    if (p.id === 'angulo' && SUPERFICIES[j.tipo]) {
      const th = anguloMolhagem(SUPERFICIES[j.tipo]!.curva);
      nome = `θ ≈ ${th}°`;
      linha2 = th < 90 ? 'molhou: menor que 90°' : 'não molhou: maior que 90°';
    }
    if (p.id === 'saliencia') {
      const m = this.medida();
      alvo = { x: m.x, y: (m.canto + m.borda) / 2 };
      nome = `${this.percentual()}% do terminal fora do pad`;
      linha2 = `limite da linha: ${this.limite()}%`;
      if (m.p <= 0) alvo = { x: m.x, y: m.borda };
      return { linha: `M${alvo.x} ${alvo.y} L${p.rotulo.x} ${p.rotulo.y - 30}`, alvo, rotulo: { x: p.rotulo.x, y: p.rotulo.y - 16 }, ancora: 'middle', nome, linha2 };
    }
    const ancora = p.ancora ?? 'start';
    // Linha de chamada: sobe (ou desce) do alvo até a linha do rótulo e corre sob o texto, como no manual.
    const acima = p.rotulo.y < alvo.y;
    const ly = acima ? p.rotulo.y + (linha2 ? 20 : 5) : p.rotulo.y - 15;
    const meio = ancora === 'middle' ? `M${alvo.x} ${alvo.y} L${p.rotulo.x} ${ly}` : `M${alvo.x} ${alvo.y} L${alvo.x} ${ly} H${p.rotulo.x}`;
    return { linha: meio, alvo, rotulo: p.rotulo, ancora, nome, linha2 };
  }

  // ---------- Interação ----------
  protected selecionar(i: number): void {
    this.sel.set(i);
  }

  protected ligarLupa(z: number): void {
    this.lupaZoom.set(z);
  }

  /** Posição da lente na junta i (começa sobre a parte principal, para funcionar no toque sem arrastar). */
  protected lente(i: number): Pt {
    const l = this.lentes()[i];
    if (l) return l;
    const j = this.juntas()[i];
    if (!j) return { x: 150, y: 120 };
    if (j.tipo === 'danificado') return { x: 116, y: 122 };
    if (j.tipo === 'fria') return { x: 146, y: 160 };
    if (j.tipo === 'ponte' || j.tipo === 'pinos-ok') return { x: 150, y: 172 };
    if (j.tipo === 'desalinhado') return { x: 76, y: 92 };
    return { x: 150, y: 158 };
  }

  private moverLente(i: number, p: Pt): void {
    this.lentes.update((l) => ({ ...l, [i]: { x: limitar(p.x, 10, 290), y: limitar(p.y, 10, 230) } }));
  }

  protected pegarLampada(e: PointerEvent): void {
    e.stopPropagation();
    this.arrastando.set('luz');
    (e.currentTarget as Element).closest('svg')?.setPointerCapture?.(e.pointerId);
  }

  protected apertou(e: PointerEvent, i: number): void {
    this.sel.set(i);
    if (this.arrastando() === 'luz') return;
    if (this.lupaZoom() > 0) {
      this.arrastando.set('lente');
      (e.currentTarget as SVGSVGElement).setPointerCapture?.(e.pointerId);
      this.moverLente(i, pontoNoSvg(e.currentTarget as SVGSVGElement, e));
    }
  }

  protected moveu(e: PointerEvent, i: number): void {
    const svg = e.currentTarget as SVGSVGElement;
    const modo = this.arrastando();
    if (modo === 'luz') {
      const p = pontoNoSvg(svg, e);
      const g = (Math.atan2(-(p.y - CENTRO_LUZ.y), p.x - CENTRO_LUZ.x) * 180) / Math.PI;
      this.luz.set(Math.round(limitar(g < -90 ? 180 : g, 35, 165)));
    } else if (modo === 'lente' || (this.lupaZoom() > 0 && e.pointerType === 'mouse' && this.sel() === i)) {
      this.moverLente(i, pontoNoSvg(svg, e));
    }
  }

  protected soltou(): void {
    this.arrastando.set(null);
  }

  protected tecla(e: KeyboardEvent, i: number): void {
    if (this.lupaZoom() === 0) return;
    const passo = e.shiftKey ? 20 : 8;
    const d: Record<string, Pt> = { ArrowLeft: { x: -passo, y: 0 }, ArrowRight: { x: passo, y: 0 }, ArrowUp: { x: 0, y: -passo }, ArrowDown: { x: 0, y: passo } };
    const v = d[e.key];
    if (!v) return;
    e.preventDefault();
    const l = this.lente(i);
    this.moverLente(i, { x: l.x + v.x, y: l.y + v.y });
  }
}
