/** Lógica das cenas de roteamento: escolha da rota (prefixo mais longo) e menor caminho (Dijkstra). */
import { lerIpv4, mesmaRede } from './ip-logica';

export interface Rota { readonly destino: string; readonly prefixo: number; readonly saida: string }

/** A rota que o roteador usa: entre as que contêm o IP, a de prefixo mais longo (a mais específica). */
export function escolherRota(rotas: readonly Rota[], ip: string): Rota | null {
  const alvo = lerIpv4(ip);
  if (!alvo) return null;
  let melhor: Rota | null = null;
  for (const r of rotas) {
    const rede = lerIpv4(r.destino);
    if (!rede || !mesmaRede(alvo, rede, r.prefixo)) continue;
    if (!melhor || r.prefixo > melhor.prefixo) melhor = r;
  }
  return melhor;
}

export interface Enlace { readonly a: string; readonly b: string; readonly custo: number }

/** Menor caminho de origem a destino, ignorando enlaces caídos. null se não houver caminho. */
export function menorCaminho(enlaces: readonly Enlace[], origem: string, destino: string, caidos: readonly string[] = []):
  { readonly caminho: readonly string[]; readonly custo: number } | null {
  const ativos = enlaces.filter((e) => !caidos.includes(chaveEnlace(e.a, e.b)));
  const nos = new Set<string>([origem, destino]);
  ativos.forEach((e) => { nos.add(e.a); nos.add(e.b); });
  const dist = new Map<string, number>([...nos].map((n) => [n, Infinity]));
  const ant = new Map<string, string>();
  const abertos = new Set(nos);
  dist.set(origem, 0);
  while (abertos.size) {
    let u: string | null = null;
    for (const n of abertos) if (u === null || dist.get(n)! < dist.get(u)!) u = n;
    if (u === null || dist.get(u) === Infinity) break;
    abertos.delete(u);
    if (u === destino) break;
    for (const e of ativos) {
      const v = e.a === u ? e.b : e.b === u ? e.a : null;
      if (v === null || !abertos.has(v)) continue;
      const d = dist.get(u)! + e.custo;
      if (d < dist.get(v)!) { dist.set(v, d); ant.set(v, u); }
    }
  }
  if (dist.get(destino) === Infinity) return null;
  const caminho = [destino];
  while (caminho[0] !== origem) caminho.unshift(ant.get(caminho[0])!);
  return { caminho, custo: dist.get(destino)! };
}

/** Chave de um enlace sem direção ("A-B" e "B-A" viram "A-B"). */
export function chaveEnlace(a: string, b: string): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

/** Custo de um caminho dado (null se algum trecho não existir ou estiver caído). */
export function custoDoCaminho(enlaces: readonly Enlace[], caminho: readonly string[], caidos: readonly string[] = []): number | null {
  let total = 0;
  for (let i = 1; i < caminho.length; i++) {
    const k = chaveEnlace(caminho[i - 1], caminho[i]);
    const e = enlaces.find((x) => chaveEnlace(x.a, x.b) === k);
    if (!e || caidos.includes(k)) return null;
    total += e.custo;
  }
  return total;
}
