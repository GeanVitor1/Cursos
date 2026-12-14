import { beforeAll, describe, expect, it } from 'vitest';
import { bancoExemplo, formatar } from './banco';
import { Motor, type ResultadoConsulta, type ResultadoEfeito, analisar } from './motor';

// O projeto não tem @types/node: o acesso ao disco (só nos testes, que rodam no Node) vai sem tipos.
interface Fs {
  readFileSync(p: string, enc: 'utf8'): string;
  readdirSync(p: string): string[];
  existsSync(p: string): boolean;
}
declare const process: { cwd(): string };
const modFs = 'node:fs';
const fsP = import(/* @vite-ignore */ modFs) as Promise<Fs>;
const join = (...p: string[]) => p.join('/');

/**
 * Corpus da trilha de SQL: todo bloco ```sql das lições que vem seguido de :::resultado com tabela é executado
 * no motor das cenas, e o resultado precisa bater com o da lição. Garante que as cenas mostram o mesmo que o
 * texto (e pega erro de conta no conteúdo).
 *
 * Cada bloco roda num banco novo; se não bater, roda também no banco "acumulado" da lição (todos os blocos
 * anteriores executados em ordem), porque há exemplos que dependem de um INSERT/UPDATE/VIEW de antes.
 */
const RAIZ = join(process.cwd(), '..', 'conteudo', 'cursos');
// Só roda com a trilha de SQL no repositório (hoje não está: o curso deste site é o de inglês).
const TEM_SQL = (await fsP).existsSync(join(RAIZ, 'sql-fundamentos'));

interface Bloco {
  readonly onde: string;
  readonly sql: string;
  readonly esperado?: string[][];
}
interface Licao {
  readonly nome: string;
  readonly nivel: number;
  readonly hoje?: string;
  readonly blocos: Bloco[];
}

const NIVEIS: Record<string, number> = {
  'sql-fundamentos': 1, 'sql-iniciante': 2, 'sql-relacionamentos': 3, 'sql-agregacao': 4, 'sql-intermediario': 5, 'sql-avancado': 6, 'sql-profissional': 7,
};

/** Fora do alcance do motor das cenas: catálogo do sistema, procedures, DDL de tabela e estatísticas de leitura. */
const FORA = /\bsys\.|\bdm_|\bsp_|\bEXEC\b|CREATE\s+(PROC|TRIGGER|INDEX|TABLE)|SET\s+STATISTICS|SHOWPLAN/i;
/** Tabelas de comparação didática (não são a saída da consulta acima delas). */
const COMPARACAO = /Páginas lidas|Operador/i;

function celula(x: string): string {
  let c = x.trim().replace(/\\\|/g, '|');
  if (/^\*\*[^*].*\*\*$/.test(c)) c = c.slice(2, -2);
  c = c.replace(/^`|`$/g, '');
  return c;
}

function licoes(fs: Fs): Licao[] {
  const out: Licao[] = [];
  for (const curso of Object.keys(NIVEIS)) {
    const dir = join(RAIZ, curso, 'modulos');
    for (const arq of fs.readdirSync(dir).filter((f) => f.endsWith('.md'))) {
      const texto = fs.readFileSync(join(dir, arq), 'utf8').replace(/\r\n/g, '\n');
      const linhas = texto.split('\n');
      const hoje = /[Cc]onsidere hoje\W{0,4}(\d{4}-\d{2}-\d{2})/.exec(texto)?.[1];
      const blocos: Bloco[] = [];
      for (let i = 0; i < linhas.length; i++) {
        if (linhas[i].trim() !== '```sql') continue;
        let f = i + 1;
        while (f < linhas.length && linhas[f].trim() !== '```') f++;
        const sql = linhas.slice(i + 1, f).join('\n');
        let k = f + 1;
        while (k < linhas.length && !linhas[k].trim()) k++;
        let esperado: string[][] | undefined;
        if (linhas[k]?.startsWith(':::resultado')) {
          const tabela: string[] = [];
          let vazio = false;
          for (let j = k + 1; j < linhas.length && !linhas[j].startsWith(':::'); j++) {
            const l = linhas[j].trim();
            if (l.startsWith('|')) tabela.push(l);
            else if (/nenhuma linha/i.test(l)) vazio = true;
          }
          if (tabela.length >= 2 && COMPARACAO.test(tabela[0])) esperado = undefined;
          else if (tabela.length >= 2) {
            const linhasT = tabela.slice(2).map((l) => l.slice(1, -1).split(/(?<!\\)\|/).map(celula));
            esperado = linhasT.length === 1 && linhasT[0].every((c) => /nenhuma linha/i.test(c) || !c) ? [] : linhasT;
          } else if (vazio) esperado = [];
        }
        blocos.push({ onde: `${curso}/${arq}:${i + 1}`, sql, esperado });
        i = f;
      }
      out.push({ nome: `${curso}/${arq}`, nivel: NIVEIS[curso], hoje: hoje ? `${hoje} 14:32:07.153` : undefined, blocos });
    }
  }
  return out;
}

const normal = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * O que a lição mostraria: a última consulta do script; sem consulta, as linhas inseridas por um INSERT, ou
 * `efeito:N` para UPDATE/DELETE (a lição mostra antes/depois, que só dá para conferir pela quantidade).
 */
function obter(m: Motor, sql: string): string[][] | string {
  const r = m.executar(sql);
  const ultima = [...r.resultados].reverse().find((x) => x.k === 'consulta') as ResultadoConsulta | undefined;
  if (ultima) return ultima.linhas.map((l) => l.map((v, i) => normal(formatar(v, ultima.colunas[i].tipo, ultima.colunas[i].casas))));
  if (r.erro) return r.erro;
  const ef = [...r.resultados].reverse().find((x) => x.k === 'efeito') as ResultadoEfeito | undefined;
  if (!ef) return 'sem SELECT';
  if (ef.comando === 'INSERT') return ef.inseridas.map((i) => ef.depois[i].map((v, c) => normal(formatar(v, ef.colunas[c].tipo))));
  return `efeito:${ef.alteradas.length + ef.removidas.length}`;
}

const confere = (obtido: string[][] | string, esperado: string[][]) =>
  typeof obtido === 'string' ? obtido === `efeito:${esperado.length}` : JSON.stringify(obtido) === JSON.stringify(esperado.map((x) => x.map(normal)));

describe.skipIf(!TEM_SQL)('Corpus da trilha de SQL', () => {
  let todas: Licao[] = [];
  beforeAll(async () => (todas = licoes(await fsP)));

  it('encontra os exemplos', () => {
    expect(todas.flatMap((l) => l.blocos).filter((b) => b.esperado).length).toBeGreaterThan(50);
  });

  it('cada exemplo com :::resultado dá o mesmo resultado no motor', () => {
    const falhas: string[] = [];
    let total = 0;
    let fora = 0;
    for (const l of todas) {
      const acumulado = new Motor(bancoExemplo(l.nivel), l.hoje);
      for (const [bi, b] of l.blocos.entries()) {
        const pulado = FORA.test(b.sql);
        let doAcumulado: string[][] | string = 'pulado';
        if (!pulado) doAcumulado = obter(acumulado, b.sql);
        if (!b.esperado) continue;
        if (pulado) {
          fora++;
          continue;
        }
        total++;
        try {
          analisar(b.sql);
        } catch (e) {
          falhas.push(`${b.onde}: não analisa: ${(e as Error).message}`);
          continue;
        }
        const novo = obter(new Motor(bancoExemplo(l.nivel), l.hoje), b.sql);
        if (confere(novo, b.esperado) || confere(doAcumulado, b.esperado)) continue;
        // Sequência curta: a lição mostra uma sessão passo a passo (BEGIN TRAN; ... depois ROLLBACK).
        const emSequencia = [1, 2, 3].some((k) => {
          if (bi < k) return false;
          const m = new Motor(bancoExemplo(l.nivel), l.hoje);
          l.blocos.slice(bi - k, bi).forEach((x) => m.executar(x.sql));
          return confere(obter(m, b.sql), b.esperado!);
        });
        if (emSequencia) continue;
        const mostra = (x: string[][] | string) => (typeof x === 'string' ? x : JSON.stringify(x.slice(0, 4)));
        falhas.push(`${b.onde}: esperado ${JSON.stringify(b.esperado.slice(0, 4))} obtido ${mostra(novo)} | acumulado ${mostra(doAcumulado)}`);
      }
    }
    console.log(`${total - falhas.length}/${total} exemplos conferem (${fora} fora do alcance do motor).\n` + falhas.join('\n'));
    expect(falhas.length).toBe(0);
  });
});

/**
 * Toda cena sql-consulta das lições (a consulta e cada variação) precisa rodar no motor. Erro só vale quando a
 * própria nota da variação diz que é erro (a cena mostrando o erro de propósito).
 */
describe.skipIf(!TEM_SQL)('Cenas sql-consulta das lições', () => {
  interface Yaml {
    load(s: string): unknown;
  }
  const modYaml = 'js-yaml';

  it('cada consulta das cenas roda no banco da cena', async () => {
    const fs = await fsP;
    let yaml: Yaml;
    try {
      yaml = (await import(/* @vite-ignore */ modYaml)) as Yaml;
    } catch {
      return; // js-yaml ausente: o validador do backend continua conferindo o formato.
    }
    const { motorDosDados, objeto, lista, texto } = await import('./dados');
    const falhas: string[] = [];
    let total = 0;
    for (const curso of fs.readdirSync(RAIZ)) {
      let arqs: string[];
      try {
        arqs = fs.readdirSync(join(RAIZ, curso, 'modulos')).filter((f) => f.endsWith('.md'));
      } catch {
        continue;
      }
      for (const arq of arqs) {
        const partes = fs.readFileSync(join(RAIZ, curso, 'modulos', arq), 'utf8').replace(/\r\n/g, '\n').split(/^---$/m);
        for (let i = 1; i < partes.length; i += 2) {
          let cab: Record<string, unknown>;
          try {
            cab = objeto(yaml.load(partes[i]));
          } catch {
            continue;
          }
          const v = objeto(cab['visual']);
          if (v['componente'] !== 'sql-consulta') continue;
          const casos = [{ rotulo: 'consulta', consulta: texto(v['consulta']), nota: texto(v['nota']) }, ...lista(v['variacoes']).map(objeto).map((x) => ({ rotulo: texto(x['rotulo']), consulta: texto(x['consulta']), nota: texto(x['nota']) }))];
          for (const c of casos.filter((x) => x.consulta)) {
            total++;
            const { motor, erroPreparo } = motorDosDados(v);
            const r = motor.executar(c.consulta);
            const proposital = /erro|recus|falh|não existe|inválid/i.test(c.nota);
            if (erroPreparo) falhas.push(`${curso}/${arq} "${texto(cab['titulo'])}": preparo falhou: ${erroPreparo}`);
            else if (r.erro && !proposital) falhas.push(`${curso}/${arq} "${texto(cab['titulo'])}" [${c.rotulo}]: ${r.erro}`);
            else if (!r.erro && proposital && /erro/i.test(c.nota)) falhas.push(`${curso}/${arq} "${texto(cab['titulo'])}" [${c.rotulo}]: a nota fala de erro, mas a consulta rodou.`);
          }
        }
      }
    }
    console.log(`${total} consultas de cenas conferidas.`);
    expect(falhas).toEqual([]);
  });
});
