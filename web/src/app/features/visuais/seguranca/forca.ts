/**
 * Estimativa da força de uma senha do jeito que um programa de adivinhação a ataca: primeiro as listas de senhas
 * vazadas, depois palavras, nomes e a empresa, depois padrões humanos (palavra + ano + símbolo, trocas de letra por
 * símbolo), depois combinações de palavras e, por último, força bruta. A força é o número de tentativas até chegar
 * na senha, e o tempo assume uma cópia das senhas cifradas atacada a 10 bilhões de tentativas por segundo.
 *
 * Roda só no navegador, sobre o texto digitado: nada é enviado, salvo ou registrado. É uma estimativa didática
 * (ordem de grandeza), não um auditor de senhas.
 */

export const TENTATIVAS_POR_SEGUNDO = 1e10;

/** Etapas do ataque, na ordem em que o programa tenta. */
export type EtapaAtaque = 'lista' | 'dicionario' | 'padroes' | 'palavras' | 'forca-bruta';

export const ETAPAS: readonly { readonly id: EtapaAtaque; readonly rotulo: string; readonly detalhe: string }[] = [
  { id: 'lista', rotulo: 'Lista de senhas vazadas', detalhe: 'as senhas mais usadas, já descobertas em vazamentos' },
  { id: 'dicionario', rotulo: 'Palavras, nomes e a empresa', detalhe: 'dicionário, nomes próprios, times, a própria Daten' },
  { id: 'padroes', rotulo: 'Padrões humanos', detalhe: 'palavra + ano + símbolo, datas, sequências, @ no lugar de a' },
  { id: 'palavras', rotulo: 'Combinações de palavras', detalhe: 'três, quatro, cinco palavras de uma lista, com separador' },
  { id: 'forca-bruta', rotulo: 'Força bruta', detalhe: 'todas as combinações de caracteres, uma a uma' },
];

/** Um defeito encontrado na senha, com o trecho que o causou. */
export interface Padrao {
  readonly tipo: 'comum' | 'empresa' | 'ano' | 'data' | 'sequencia' | 'repeticao' | 'teclado' | 'palavra' | 'troca' | 'frase-conhecida' | 'curta' | 'nome';
  readonly trecho: string;
  readonly texto: string;
}

export interface Forca {
  readonly tamanho: number;
  readonly tipos: { readonly minusculas: boolean; readonly maiusculas: boolean; readonly numeros: boolean; readonly simbolos: boolean; readonly espacos: boolean };
  /** Tamanho do alfabeto usado (26, 52, 62, 95...). */
  readonly alfabeto: number;
  /** Tentativas para testar todas as combinações de caracteres desse tamanho e alfabeto. */
  readonly forcaBruta: number;
  /** Tentativas até o programa chegar nela, pela etapa mais rápida. */
  readonly tentativas: number;
  /** log10(tentativas), para a escala. */
  readonly log10: number;
  readonly segundos: number;
  readonly etapa: EtapaAtaque;
  readonly padroes: readonly Padrao[];
  /** Palavras de uma frase-senha (3 ou mais, separadas por hífen, ponto, espaço ou sublinhado); 0 se não for frase. */
  readonly palavras: number;
  readonly nivel: 'pessima' | 'fraca' | 'media' | 'forte' | 'muito-forte';
}

/** Senhas mais usadas (listas públicas de vazamentos, com as brasileiras). A posição dá a ordem de tentativa. */
const COMUNS = [
  '123456', '123456789', '12345678', '12345', '1234567', 'senha', 'password', '123123', '111111', '1234567890', 'qwerty',
  'abc123', '102030', '000000', '654321', 'senha123', 'mudar123', 'mudar@123', 'brasil', 'iloveyou', 'admin', 'admin123',
  'welcome', 'qwerty123', '123mudar', 'mudar', 'flamengo', 'corinthians', 'palmeiras', 'gremio', 'vasco', 'saopaulo',
  'santos', 'cruzeiro', 'botafogo', 'familia', 'jesus', 'deus', 'amor', 'teamo', 'princesa', 'gabriel', 'lucas', 'mateus',
  'daniel', 'felipe', 'rafael', 'bruno', 'pedro', 'joao', 'maria', 'ana', 'julia', 'beatriz', 'monkey', 'dragon', 'letmein',
  'sunshine', 'master', 'trustno1', 'passw0rd', 'p@ssw0rd', 'p@ssword', 'senha@123', 'senha1', 'teste', 'teste123', 'test',
  '1q2w3e4r', '1q2w3e', 'zaq12wsx', 'asdfgh', 'asdf1234', 'qwe123', 'abcd1234', 'aa123456', 'a123456', 'batman', 'superman',
  'primavera', 'verao', 'outono', 'inverno', 'balcao', 'empresa', 'trabalho', 'acesso', 'bemvindo', 'bem-vindo',
];

/** Palavras do dicionário que aparecem em senhas (amostra; o programa real usa centenas de milhares). */
const PALAVRAS = new Set([
  ...COMUNS.filter((c) => /^[a-z]+$/.test(c)),
  'casa', 'sol', 'lua', 'mar', 'vida', 'feliz', 'amigo', 'amiga', 'gato', 'cachorro', 'futebol', 'campeao', 'natal',
  'janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
  'segunda', 'sexta', 'sabado', 'domingo', 'azul', 'verde', 'vermelho', 'preto', 'branco', 'rosa', 'flor', 'estrela', 'anjo',
  'paz', 'esperanca', 'sorte', 'dinheiro', 'chefe', 'suporte', 'sistema', 'garantia', 'compras', 'financeiro', 'producao',
  'qualidade', 'reparo', 'assistencia', 'notebook', 'computador', 'escola', 'praia', 'cobre', 'tucano', 'alface', 'vinil',
  'trapo', 'girafa', 'tijolo', 'samba', 'nublado', 'pires', 'trilho', 'caneca', 'poente', 'salgado', 'nuvem', 'bigorna',
  'sabia', 'trinco', 'colher', 'farol', 'veludo', 'quiabo', 'quando', 'nasce', 'batatinha', 'love', 'hello', 'secret',
  'summer', 'winter', 'spring', 'house', 'money', 'football', 'amo',
]);

/** Frases conhecidas (versos, slogans, ditados) que entram nas listas como se fossem uma senha só (sem separadores). */
const FRASES = [
  'batatinhaquandonasce', 'euamoadaten', 'euteamo', 'deuseamor', 'deusefiel', 'vaicorinthians', 'flamengocampeao',
  'oratoroeuaroupadoreideroma', 'quemesperasemprealcanca', 'aguamoleempedraduratantobateatefura', 'tudoposso',
];

const SEQUENCIAS = ['0123456789', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1qaz2wsx3edc', 'qazwsxedc'];

const TROCAS: Readonly<Record<string, string>> = { '@': 'a', '4': 'a', '0': 'o', '3': 'e', '1': 'i', '!': 'i', '$': 's', '5': 's', '7': 't' };

/** Separadores que transformam a senha numa frase de palavras. */
const SEPARADOR = /[\s\-._]+/;

const LETRA = /[a-zA-Zà-ÿÀ-Þ]/;

function semAcento(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function desfazerTrocas(s: string): { texto: string; trocas: number } {
  let trocas = 0;
  const texto = [...s].map((c) => {
    const t = TROCAS[c];
    if (t) {
      trocas++;
      return t;
    }
    return c;
  }).join('');
  return { texto, trocas };
}

function ehSequencia(s: string): boolean {
  if (s.length < 3) return false;
  const l = s.toLowerCase();
  return SEQUENCIAS.some((seq) => seq.includes(l) || [...seq].reverse().join('').includes(l));
}

function ehRepeticao(s: string): boolean {
  return s.length >= 3 && /^(.+?)\1+$/.test(s);
}

function anoOuData(d: string): 'ano' | 'data' | null {
  if (/^(19|20)\d\d$/.test(d)) return 'ano';
  if (d.length >= 4 && /^(0?[1-9]|[12]\d|3[01])(0?[1-9]|1[0-2])((19|20)?\d\d)$/.test(d)) return 'data';
  return null;
}

/** Tamanho do alfabeto pelos tipos de caractere presentes. */
function alfabetoDe(s: string): { alfabeto: number; tipos: Forca['tipos'] } {
  const tipos = {
    minusculas: /[a-zß-ÿ]/.test(s),
    maiusculas: /[A-ZÀ-Þ]/.test(s),
    numeros: /\d/.test(s),
    simbolos: /[^a-zA-Z0-9à-ÿÀ-Þ\s]/.test(s),
    espacos: /\s/.test(s),
  };
  const alfabeto = (tipos.minusculas ? 26 : 0) + (tipos.maiusculas ? 26 : 0) + (tipos.numeros ? 10 : 0) + (tipos.simbolos ? 33 : 0) + (tipos.espacos ? 1 : 0);
  return { alfabeto: Math.max(alfabeto, 1), tipos };
}

/** Pedaço de uma senha: letras (com trocas como @ no lugar de a), números ou símbolos seguidos. */
interface Pedaco {
  texto: string;
  readonly classe: 'letras' | 'numeros' | 'simbolos';
}

function classeDe(c: string): Pedaco['classe'] {
  return LETRA.test(c) ? 'letras' : /\d/.test(c) ? 'numeros' : 'simbolos';
}

/**
 * Separa a senha em pedaços. Um caractere de troca (@ 4 0 3 1 ! $ 5 7) entre duas letras conta como letra
 * (P@ssw0rd é uma palavra só); na ponta de uma palavra, só se completar uma palavra conhecida (Pr1m@v3r@).
 */
function pedacos(s: string, conhecida: (base: string) => boolean): Pedaco[] {
  const cs = [...s];
  const classes = cs.map(classeDe);
  for (let i = 1; i < cs.length - 1; i++) {
    if (TROCAS[cs[i]] && classes[i - 1] === 'letras' && LETRA.test(cs[i + 1])) classes[i] = 'letras';
  }
  const saida: Pedaco[] = [];
  for (let i = 0; i < cs.length; i++) {
    const ult = saida[saida.length - 1];
    if (ult && ult.classe === classes[i]) ult.texto += cs[i];
    else saida.push({ texto: cs[i], classe: classes[i] });
  }
  const base = (t: string) => desfazerTrocas(semAcento(t.toLowerCase())).texto;
  for (let i = 0; i < saida.length; i++) {
    const p = saida[i];
    if (p.classe !== 'letras') continue;
    const prox = saida[i + 1];
    const primeiro = prox ? [...prox.texto][0] : '';
    if (prox && TROCAS[primeiro] && !conhecida(base(p.texto)) && conhecida(base(p.texto + primeiro))) {
      p.texto += primeiro;
      prox.texto = [...prox.texto].slice(1).join('');
      if (!prox.texto) saida.splice(i + 1, 1);
    }
    const ant = saida[i - 1];
    const ultimo = ant ? [...ant.texto][[...ant.texto].length - 1] : '';
    if (ant && TROCAS[ultimo] && !conhecida(base(p.texto)) && conhecida(base(ultimo + p.texto))) {
      p.texto = ultimo + p.texto;
      ant.texto = [...ant.texto].slice(0, -1).join('');
      if (!ant.texto) {
        saida.splice(i - 1, 1);
        i--;
      }
    }
  }
  return saida;
}

/** Opções da estimativa: nomes que o atacante testa cedo contra quem trabalha na empresa. */
export interface OpcoesForca {
  /** Nome da empresa e marcas (minúsculas, sem acento). Padrão: daten. */
  readonly empresa?: readonly string[];
  /** Nomes próprios ligados à pessoa (minúsculas). */
  readonly nomes?: readonly string[];
}

/** Estima a força da senha. Pura e determinística (os testes dependem disso). */
export function estimarForca(senha: string, opcoes: OpcoesForca = {}): Forca {
  const s = senha ?? '';
  const empresa = (opcoes.empresa ?? ['daten']).map((e) => semAcento(e.toLowerCase()));
  const nomes = new Set((opcoes.nomes ?? []).map((n) => semAcento(n.toLowerCase())));
  const tamanho = [...s].length;
  const { alfabeto, tipos } = alfabetoDe(s);
  const forcaBruta = tamanho === 0 ? 1 : Math.pow(alfabeto, tamanho);
  const padroes: Padrao[] = [];
  const norm = semAcento(s.toLowerCase());
  const compacto = norm.replace(/[\s\-._]+/g, '');

  if (tamanho === 0) return montar(s, tipos, alfabeto, 1, 1, 'lista', [], 0);

  // 1) Lista de senhas vazadas: a senha inteira (ou ela com as trocas desfeitas) está na lista.
  const desfeita = desfazerTrocas(norm);
  const posicoes = [norm, compacto, desfeita.texto].map((x) => COMUNS.indexOf(x)).filter((i) => i >= 0);
  if (posicoes.length > 0) {
    padroes.push({ tipo: 'comum', trecho: s, texto: 'Está entre as senhas mais usadas: aparece nas listas de vazamentos.' });
    const tent = (Math.min(...posicoes) + 1) * (desfeita.trocas > 0 ? 8 : 1) * (s !== s.toLowerCase() ? 2 : 1);
    return montar(s, tipos, alfabeto, forcaBruta, tent, 'lista', padroes, 0);
  }
  if (FRASES.includes(compacto) || FRASES.includes(desfeita.texto.replace(/[\s\-._]+/g, ''))) {
    padroes.push({ tipo: 'frase-conhecida', trecho: s, texto: 'Frase conhecida (verso, slogan, ditado): está nas listas como uma senha só.' });
    return montar(s, tipos, alfabeto, forcaBruta, 5e4, 'lista', padroes, 0);
  }

  // Frase-senha: 3 ou mais palavras separadas. Cada palavra vale uma escolha numa lista de 7.776 (5 dados).
  const palavrasFrase = norm.split(SEPARADOR).filter((p) => p.length > 0);
  let estimativaFrase = Infinity;
  if (palavrasFrase.length >= 3 && palavrasFrase.every((p) => /^[a-z]+$/.test(desfazerTrocas(p).texto))) {
    let t = 1;
    for (const p of palavrasFrase) {
      const b = desfazerTrocas(p).texto;
      if (empresa.includes(b) || nomes.has(b)) {
        t *= 10;
        padroes.push({ tipo: empresa.includes(b) ? 'empresa' : 'nome', trecho: p, texto: `"${p}" é o nome da empresa ou de alguém: entra cedo nas combinações.` });
      } else if (b.length <= 2) {
        t *= 50;
      } else {
        t *= 7776;
      }
    }
    estimativaFrase = t;
  }

  // 2) e 3) Dicionário e padrões: um pedaço reconhecido (palavra, nome, empresa, ano, data, sequência, repetição)
  // vale bem menos que sorteado. Pedaço sem padrão vale a força bruta do alfabeto inteiro. Símbolo solto ou
  // número curto entre partes reconhecidas é a "cola" que todo mundo usa (!, @, 1, 12): vale pouco.
  const conhecida = (b: string) => PALAVRAS.has(b) || empresa.some((e) => b.includes(e)) || nomes.has(b);
  const partes = pedacos(s, conhecida);
  interface Avaliado { readonly p: Pedaco; readonly valor: number; readonly padrao?: Padrao; readonly cola?: boolean; readonly trocas?: number }
  const avaliados: Avaliado[] = partes.map((p): Avaliado => {
    const len = [...p.texto].length;
    const bruto = Math.pow(alfabeto, len);
    const baixo = semAcento(p.texto.toLowerCase());
    const reconhecido = (valor: number, padrao: Padrao, trocas = 0): Avaliado => (valor < bruto ? { p, valor, padrao, trocas } : { p, valor: bruto });
    if (p.classe === 'letras') {
      const { texto: b, trocas } = desfazerTrocas(baixo);
      const maius = [...p.texto].filter((c) => /[A-ZÀ-Þ]/.test(c)).length;
      const caixa = maius === 0 ? 1 : /^[A-ZÀ-Þ][^A-ZÀ-Þ]*$/.test(p.texto) || p.texto === p.texto.toUpperCase() ? 2 : 2 ** Math.min(6, maius);
      const fatorTroca = trocas > 0 ? 2 ** Math.min(trocas, 4) : 1;
      const achouEmpresa = empresa.find((e) => b.includes(e));
      if (achouEmpresa) {
        const sobra = b.replace(achouEmpresa, '');
        return reconhecido(10 * caixa * fatorTroca * (sobra ? Math.pow(26, sobra.length) : 1), { tipo: 'empresa', trecho: p.texto, texto: 'Usa o nome da empresa: é das primeiras coisas testadas contra quem trabalha nela.' }, trocas);
      }
      if (nomes.has(b)) return reconhecido(1e4 * caixa * fatorTroca, { tipo: 'nome', trecho: p.texto, texto: 'É um nome próprio ligado a você: aparece nas suas redes sociais.' }, trocas);
      if (PALAVRAS.has(b)) return reconhecido(5e4 * caixa * fatorTroca, { tipo: 'palavra', trecho: p.texto, texto: `"${p.texto}" é uma palavra do dicionário.` }, trocas);
      if (ehSequencia(b)) return reconhecido(50 * caixa, { tipo: 'teclado', trecho: p.texto, texto: 'Sequência do alfabeto ou do teclado (abc, qwerty, asdf).' });
      if (ehRepeticao(b)) return reconhecido(26 * len, { tipo: 'repeticao', trecho: p.texto, texto: 'Letras repetidas.' });
      return { p, valor: bruto };
    }
    if (p.classe === 'numeros') {
      const ad = anoOuData(p.texto);
      if (ad === 'ano') return reconhecido(200, { tipo: 'ano', trecho: p.texto, texto: 'Um ano (de nascimento, o atual): o programa testa todos, de 1900 a 2099.' });
      if (ad === 'data') return reconhecido(36500, { tipo: 'data', trecho: p.texto, texto: 'Parece uma data: há só cerca de 36 mil datas em cem anos.' });
      if (len >= 3 && ehSequencia(p.texto)) return reconhecido(20, { tipo: 'sequencia', trecho: p.texto, texto: 'Sequência de números (123, 789...).' });
      if (ehRepeticao(p.texto)) return reconhecido(10 * len, { tipo: 'repeticao', trecho: p.texto, texto: 'Números repetidos.' });
      if (len <= 2) return { p, valor: Math.min(bruto, 10 ** len), cola: true };
      return { p, valor: bruto };
    }
    if (len === 1) return { p, valor: Math.min(bruto, 10), cola: true };
    return { p, valor: bruto };
  });
  const algumReconhecido = avaliados.some((a) => a.padrao);
  let estimativa = forcaBruta;
  if (algumReconhecido) {
    estimativa = avaliados.reduce((t, a) => t * a.valor, 1);
    if (partes.length > 1) estimativa *= Math.min(24, partes.length * 2);
    for (const a of avaliados) {
      if (!a.padrao) continue;
      padroes.push(a.padrao);
      if (a.trocas) padroes.push({ tipo: 'troca', trecho: a.p.texto, texto: 'Letras trocadas por símbolos parecidos (@ por a, 0 por o): o programa testa essas trocas automaticamente.' });
    }
  }
  const soUmaPalavra = avaliados.length === 1 && !!avaliados[0].padrao && ['palavra', 'nome', 'empresa'].includes(avaliados[0].padrao.tipo);

  if (tamanho < 8) {
    padroes.push({ tipo: 'curta', trecho: s, texto: `Só ${tamanho} caracteres: poucos demais, mesmo sorteados.` });
  }

  let tentativas = forcaBruta;
  let etapa: EtapaAtaque = 'forca-bruta';
  if (estimativaFrase < tentativas) {
    tentativas = estimativaFrase;
    etapa = 'palavras';
  }
  if (algumReconhecido && estimativa < tentativas) {
    tentativas = estimativa;
    etapa = soUmaPalavra ? 'dicionario' : 'padroes';
  }
  const palavras = palavrasFrase.length >= 3 ? palavrasFrase.length : 0;
  if (etapa === 'forca-bruta' || etapa === 'palavras') {
    // Sem padrão que pese: só o tamanho (e, na frase, a empresa ou um nome) conta.
    const relevantes = padroes.filter((p) => p.tipo === 'curta' || (etapa === 'palavras' && (p.tipo === 'empresa' || p.tipo === 'nome')));
    return montar(s, tipos, alfabeto, forcaBruta, tentativas, etapa, dedup(relevantes), palavras);
  }
  return montar(s, tipos, alfabeto, forcaBruta, tentativas, etapa, dedup(padroes), palavras);
}

function dedup(p: Padrao[]): Padrao[] {
  const vistos = new Set<string>();
  return p.filter((x) => {
    const k = x.tipo + '|' + x.trecho;
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}

function montar(senha: string, tipos: Forca['tipos'], alfabeto: number, forcaBruta: number, tentativas: number, etapa: EtapaAtaque, padroes: Padrao[], palavras: number): Forca {
  const t = Math.max(1, Math.min(tentativas, forcaBruta));
  const log10 = Math.log10(t);
  const segundos = t / TENTATIVAS_POR_SEGUNDO;
  const nivel: Forca['nivel'] = log10 < 10 ? 'pessima' : log10 < 14 ? 'fraca' : log10 < 17 ? 'media' : log10 < 21 ? 'forte' : 'muito-forte';
  return { tamanho: [...senha].length, tipos, alfabeto, forcaBruta, tentativas: t, log10, segundos, etapa, padroes, palavras, nivel };
}

/** Tempo em português, por ordem de grandeza: "menos de 1 segundo", "3 minutos", "8 dias", "90 anos", "700 mil anos". */
export function tempoLegivel(segundos: number): string {
  if (!Number.isFinite(segundos)) return 'para sempre';
  if (segundos < 1) return 'menos de 1 segundo';
  const unidades: [number, string, string][] = [
    [60, 'segundo', 'segundos'],
    [60, 'minuto', 'minutos'],
    [24, 'hora', 'horas'],
    [365.25, 'dia', 'dias'],
  ];
  let v = segundos;
  for (const [limite, um, varios] of unidades) {
    if (v < limite) return `${arred(v)} ${arred(v) === '1' ? um : varios}`;
    v /= limite;
  }
  if (v < 1e3) return `${arred(v)} ${arred(v) === '1' ? 'ano' : 'anos'}`;
  if (v < 1e6) return `${arred(v / 1e3)} mil anos`;
  if (v < 1e9) return `${arred(v / 1e6)} ${arred(v / 1e6) === '1' ? 'milhão' : 'milhões'} de anos`;
  if (v < 1e10) return `${arred(v / 1e9)} ${arred(v / 1e9) === '1' ? 'bilhão' : 'bilhões'} de anos`;
  return 'mais que a idade do universo';
}

function arred(v: number): string {
  if (v < 10) return String(Math.max(1, Math.round(v)));
  if (v < 100) return String(Math.round(v));
  return String(Math.round(v / 10) * 10);
}

/** Número legível: abaixo de 1 milhão, por extenso; acima, "6,6 × 10^15" (mantissa e expoente separados). */
export function numeroLegivel(n: number): { texto: string; mantissa?: string; expoente?: number } {
  if (!Number.isFinite(n)) return { texto: '∞' };
  if (n < 1e6) return { texto: Math.round(n).toLocaleString('pt-BR') };
  const e = Math.floor(Math.log10(n));
  const m = n / 10 ** e;
  const mantissa = m.toFixed(1).replace('.', ',');
  return { texto: `${mantissa} × 10^${e}`, mantissa, expoente: e };
}

/** Marcas de tempo da escala logarítmica (em tentativas, à velocidade do ataque). */
export const MARCAS_TEMPO: readonly { readonly rotulo: string; readonly log10: number }[] = [
  { rotulo: '1 s', log10: Math.log10(TENTATIVAS_POR_SEGUNDO) },
  { rotulo: '1 hora', log10: Math.log10(TENTATIVAS_POR_SEGUNDO * 3600) },
  { rotulo: '1 dia', log10: Math.log10(TENTATIVAS_POR_SEGUNDO * 86400) },
  { rotulo: '1 ano', log10: Math.log10(TENTATIVAS_POR_SEGUNDO * 31557600) },
  { rotulo: 'mil anos', log10: Math.log10(TENTATIVAS_POR_SEGUNDO * 31557600 * 1e3) },
  { rotulo: '1 milhão de anos', log10: Math.log10(TENTATIVAS_POR_SEGUNDO * 31557600 * 1e6) },
];

/** Lista de palavras para sortear frases-senha na cena (amostra didática; um gerador real usa 7.776 palavras). */
export const PALAVRAS_SORTEIO: readonly string[] = [
  'girafa', 'tijolo', 'samba', 'nublado', 'pires', 'cobre', 'tucano', 'alface', 'vinil', 'trapo', 'trilho', 'caneca', 'poente',
  'salgado', 'nuvem', 'bigorna', 'trinco', 'colher', 'farol', 'veludo', 'quiabo', 'jabuti', 'pipoca', 'lanterna', 'cometa',
  'abacate', 'bambu', 'chinelo', 'dentista', 'escada', 'fivela', 'goiaba', 'harpa', 'iguana', 'jangada', 'ladrilho', 'mochila',
  'novelo', 'orvalho', 'pandeiro', 'quintal', 'rabanete', 'sabonete', 'tambor', 'umbigo', 'vassoura', 'xadrez', 'zabumba',
  'agulha', 'balde', 'cenoura', 'domino', 'esquilo', 'formiga', 'gaveta', 'helice', 'jacare', 'kiwi', 'limao', 'martelo',
];

/** Sorteia n palavras com o gerador seguro do navegador (nunca Math.random para senha). */
export function sortearPalavras(n: number, aleatorio: (max: number) => number = sorteioSeguro): string[] {
  return Array.from({ length: n }, () => PALAVRAS_SORTEIO[aleatorio(PALAVRAS_SORTEIO.length)]);
}

/** Inteiro em [0, max) com crypto.getRandomValues, sem viés de módulo. */
export function sorteioSeguro(max: number): number {
  const limite = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  do {
    globalThis.crypto.getRandomValues(buf);
  } while (buf[0] >= limite);
  return buf[0] % max;
}

/** Senha aleatória de caracteres, para o gerador do cofre. */
export function gerarSenha(tamanho: number, opcoes: { maiusculas: boolean; numeros: boolean; simbolos: boolean }, aleatorio: (max: number) => number = sorteioSeguro): string {
  let alfabeto = 'abcdefghijkmnopqrstuvwxyz';
  if (opcoes.maiusculas) alfabeto += 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  if (opcoes.numeros) alfabeto += '23456789';
  if (opcoes.simbolos) alfabeto += '!@#$%&*?+-=';
  return Array.from({ length: Math.max(1, tamanho) }, () => alfabeto[aleatorio(alfabeto.length)]).join('');
}
