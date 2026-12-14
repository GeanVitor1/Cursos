import { lista, numero, objeto, texto, textos } from './dados';

/**
 * Lógica da cena sql-plano: lê os planos do YAML (árvore de operadores), posiciona os operadores como o SSMS
 * desenha (SELECT à esquerda, quem lê os dados à direita, o pai na altura do primeiro filho), calcula a espessura
 * de cada seta pelas linhas que passam e diz o que cada operador faz e de que ele é sinal (sql-avancado/06).
 * Funções puras: testáveis sem navegador.
 */

export interface Operador {
  readonly id: string;
  readonly op: string;
  readonly objeto?: string;
  /** Linhas reais que saem do operador (ou estimadas, se o plano for estimado). */
  readonly linhas?: number;
  readonly estimadas?: number;
  /** Custo do operador, em % do plano. */
  readonly custo?: number;
  /** Colunas que o operador devolve (Output List): no Key Lookup, as que faltavam no índice. */
  readonly colunas?: readonly string[];
  readonly nota?: string;
  readonly filhos: readonly Operador[];
}

export interface Plano {
  readonly titulo: string;
  readonly consulta?: string;
  readonly leituras?: number;
  readonly tempo?: string;
  readonly nota?: string;
  readonly raiz: Operador;
}

export function lerOperador(v: unknown, id = '0'): Operador | null {
  if (typeof v === 'string' && v.trim()) {
    const m = /^(.+?)\s*\(([^)]+)\)\s*$/.exec(v.trim());
    return { id, op: (m ? m[1] : v).trim(), objeto: m?.[2]?.trim(), filhos: [] };
  }
  const o = objeto(v);
  const op = texto(o['op']) || texto(o['operador']) || texto(o['nome']);
  if (!op) return null;
  const n = (x: unknown) => {
    const r = numero(x, NaN, 0);
    return Number.isFinite(r) ? r : undefined;
  };
  const filhos = lista(o['filhos']).map((f, i) => lerOperador(f, `${id}.${i}`)).filter((f): f is Operador => !!f);
  const cols = textos(o['colunas']);
  return {
    id, op, objeto: texto(o['objeto']) || texto(o['indice']) || undefined, linhas: n(o['linhas']), estimadas: n(o['estimadas']), custo: n(o['custo']),
    colunas: cols.length ? cols : typeof o['colunas'] === 'string' ? String(o['colunas']).split(',').map((s) => s.trim()) : undefined,
    nota: texto(o['nota']) || undefined, filhos,
  };
}

export function lerPlanos(v: unknown): Plano[] {
  return lista(v)
    .map(objeto)
    .map((p, i): Plano | null => {
      const fonte = p['operadores'] ?? p['raiz'] ?? p['plano'];
      const raiz = lerOperador(Array.isArray(fonte) ? fonte[0] : fonte, `${i}`);
      if (!raiz) return null;
      const lido = numero(p['leituras'], NaN, 0);
      return {
        titulo: texto(p['titulo'], `Plano ${i + 1}`), consulta: texto(p['consulta']) || undefined, leituras: Number.isFinite(lido) ? lido : undefined,
        tempo: texto(p['tempo']) || (typeof p['tempo'] === 'number' ? `${p['tempo']} ms` : undefined), nota: texto(p['nota']) || undefined, raiz,
      };
    })
    .filter((p): p is Plano => !!p);
}

export function todos(o: Operador): Operador[] {
  return [o, ...o.filhos.flatMap(todos)];
}

// ---- Desenho -------------------------------------------------------------------------------------------------------

export const NO_L = 156;
export const NO_A = 84;
export const VAO_X = 64;
export const VAO_Y = 30;

export interface NoDesenho {
  readonly o: Operador;
  readonly x: number;
  readonly y: number;
}

export interface Seta {
  readonly de: string;
  readonly para: string;
  readonly d: string;
  readonly largura: number;
  readonly linhas?: number;
  /** Onde escrever o número de linhas. */
  readonly rx: number;
  readonly ry: number;
}

export interface Desenho {
  readonly nos: readonly NoDesenho[];
  readonly setas: readonly Seta[];
  readonly largura: number;
  readonly altura: number;
}

/** Espessura da seta pelas linhas que passam (escala de log, como no SSMS: 1 linha é fina, milhões é grossa). */
export function espessura(linhas: number | undefined): number {
  if (linhas === undefined) return 2;
  return Math.round(Math.min(16, 1.5 + Math.log10(linhas + 1) * 2.4) * 10) / 10;
}

export function desenhar(raiz: Operador): Desenho {
  const nos: NoDesenho[] = [];
  const setas: Seta[] = [];
  let linha = 0;
  let prof = 0;
  const pos = new Map<string, { x: number; y: number }>();
  const visitar = (o: Operador, d: number): { x: number; y: number } => {
    prof = Math.max(prof, d);
    const x = d * (NO_L + VAO_X);
    let y: number;
    if (!o.filhos.length) {
      y = linha * (NO_A + VAO_Y);
      linha++;
      const p = { x, y };
      pos.set(o.id, p);
      nos.push({ o, x, y });
      return p;
    }
    const ps = o.filhos.map((f) => visitar(f, d + 1));
    y = ps[0].y;
    const p = { x, y };
    pos.set(o.id, p);
    nos.push({ o, x, y });
    o.filhos.forEach((f, i) => {
      const pf = ps[i];
      const x1 = pf.x;
      const y1 = pf.y + NO_A / 2;
      const x2 = x + NO_L;
      const y2 = y + NO_A / 2;
      const meio = (x1 + x2) / 2;
      const dd = y1 === y2 ? `M${x1} ${y1} L${x2 + 4} ${y2}` : `M${x1} ${y1} L${meio} ${y1} L${meio} ${y2} L${x2 + 4} ${y2}`;
      setas.push({ de: f.id, para: o.id, d: dd, largura: espessura(f.linhas ?? f.estimadas), linhas: f.linhas ?? f.estimadas, rx: x1 - 6, ry: y1 - 8 - espessura(f.linhas ?? f.estimadas) / 2 });
    });
    return p;
  };
  visitar(raiz, 0);
  return { nos, setas, largura: (prof + 1) * NO_L + prof * VAO_X, altura: Math.max(1, linha) * (NO_A + VAO_Y) - VAO_Y };
}

// ---- O que cada operador faz -----------------------------------------------------------------------------------------

export type Tom = 'bom' | 'atencao' | 'neutro';
export type Glifo = 'select' | 'seek' | 'scan' | 'lookup' | 'loop' | 'hash' | 'merge' | 'sort' | 'soma' | 'calc' | 'filtro' | 'top';

export interface Ficha {
  readonly texto: string;
  readonly sinal: string;
  readonly tom: Tom;
  readonly glifo: Glifo;
}

const FICHAS: readonly (readonly [string, Ficha])[] = [
  ['Clustered Index Seek', { texto: 'Desce direto na própria tabela pela chave do índice clusterizado.', sinal: 'busca pela chave (Id): ótimo', tom: 'bom', glifo: 'seek' }],
  ['Clustered Index Scan', { texto: 'Lê a tabela inteira pelo índice clusterizado, linha por linha.', sinal: 'filtro sem índice útil, ou com função na coluna', tom: 'atencao', glifo: 'scan' }],
  ['Index Seek', { texto: 'Desce pela árvore de um índice não clusterizado até o trecho que interessa e lê só ele.', sinal: 'filtro usando índice: bom', tom: 'bom', glifo: 'seek' }],
  ['Index Scan', { texto: 'Lê um índice não clusterizado inteiro, do começo ao fim.', sinal: 'a coluna está no índice, mas o filtro não deixa descer (função, conversão)', tom: 'atencao', glifo: 'scan' }],
  ['Table Scan', { texto: 'Lê inteira uma tabela sem índice clusterizado (heap).', sinal: 'tabela heap, falta índice', tom: 'atencao', glifo: 'scan' }],
  ['Key Lookup', { texto: 'Para cada linha achada no índice, volta à tabela pela chave buscar as colunas que o índice não tem.', sinal: 'índice sem as colunas do SELECT: avalie um INCLUDE', tom: 'atencao', glifo: 'lookup' }],
  ['RID Lookup', { texto: 'Como o Key Lookup, numa tabela heap: volta à linha pelo endereço físico.', sinal: 'índice sem as colunas do SELECT, numa tabela sem clusterizado', tom: 'atencao', glifo: 'lookup' }],
  ['Nested Loops', { texto: 'Para cada linha de cima, procura as correspondentes embaixo.', sinal: 'junção com poucas linhas: bom; com muitas, caro', tom: 'neutro', glifo: 'loop' }],
  ['Hash Match', { texto: 'Monta uma tabela de apoio (hash) para juntar ou agrupar muitas linhas de uma vez.', sinal: 'junção ou GROUP BY com muitas linhas', tom: 'neutro', glifo: 'hash' }],
  ['Merge Join', { texto: 'Junta duas entradas que já chegam ordenadas pela coluna da junção, de uma passada.', sinal: 'as duas pontas em ordem (índices na chave da junção)', tom: 'neutro', glifo: 'merge' }],
  ['Sort', { texto: 'Ordena as linhas antes de passar adiante. Com muitas linhas, pesa e pode usar a tempdb.', sinal: 'ORDER BY sem índice na ordem pedida', tom: 'atencao', glifo: 'sort' }],
  ['Stream Aggregate', { texto: 'Conta ou soma as linhas que já chegam em ordem, grupo a grupo.', sinal: 'GROUP BY ou COUNT sobre dados em ordem', tom: 'neutro', glifo: 'soma' }],
  ['Compute Scalar', { texto: 'Calcula uma expressão em cada linha (uma conta, uma conversão).', sinal: 'coluna calculada no SELECT: barato', tom: 'neutro', glifo: 'calc' }],
  ['Filter', { texto: 'Descarta linhas depois de lidas.', sinal: 'parte do filtro não pôde ser usada para descer no índice', tom: 'atencao', glifo: 'filtro' }],
  ['Top', { texto: 'Para de pedir linhas depois das N primeiras.', sinal: 'TOP ou OFFSET/FETCH', tom: 'neutro', glifo: 'top' }],
  ['SELECT', { texto: 'O resultado que volta para quem pediu. O plano se lê da direita para a esquerda: os dados nascem à direita e chegam aqui.', sinal: 'o fim do caminho', tom: 'neutro', glifo: 'select' }],
];

export function ficha(op: string): Ficha {
  const n = op.trim().toLowerCase();
  const f = FICHAS.find(([k]) => n === k.toLowerCase()) ?? FICHAS.find(([k]) => n.startsWith(k.toLowerCase()));
  return f?.[1] ?? { texto: 'Operador do plano.', sinal: 'veja as propriedades do operador', tom: 'neutro', glifo: 'calc' };
}

/** Linhas estimadas muito longe das reais (10× ou mais): sinal de estatística velha. */
export function estimativaErrada(o: Operador): boolean {
  if (o.linhas === undefined || o.estimadas === undefined) return false;
  const a = Math.max(1, o.linhas);
  const b = Math.max(1, o.estimadas);
  return Math.max(a, b) / Math.min(a, b) >= 10;
}

/** Operador mais caro do plano (o primeiro lugar a olhar). */
export function maisCaro(p: Plano): Operador | null {
  const os = todos(p.raiz).filter((o) => o.custo !== undefined);
  return os.length ? os.reduce((a, b) => ((b.custo ?? 0) > (a.custo ?? 0) ? b : a)) : null;
}

export function explicar(o: Operador): string {
  const f = ficha(o.op);
  const partes = [`${o.op}${o.objeto ? ` em ${o.objeto}` : ''}: ${f.texto}`];
  if (o.linhas !== undefined) partes.push(`Saem ${o.linhas.toLocaleString('pt-BR')} ${o.linhas === 1 ? 'linha' : 'linhas'}${o.estimadas !== undefined ? ` (o banco estimou ${o.estimadas.toLocaleString('pt-BR')})` : ''}.`);
  if (o.custo !== undefined) partes.push(`Custo: ${o.custo}% do plano.`);
  if (o.colunas?.length) partes.push(`Busca as colunas ${o.colunas.join(', ')}.`);
  if (estimativaErrada(o)) partes.push('A estimativa errou feio: estatísticas desatualizadas? UPDATE STATISTICS.');
  partes.push(`Sinal de: ${f.sinal}.`);
  if (o.nota) partes.push(o.nota);
  return partes.join(' ');
}
