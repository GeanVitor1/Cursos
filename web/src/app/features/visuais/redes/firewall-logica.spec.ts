import { type RegraFirewall, alcanceDoInvasor, avaliarPacote, moverRegra } from './firewall-logica';

const REGRAS: RegraFirewall[] = [
  { id: 'r1', acao: 'permitir', de: 'internet', para: 'portal', porta: 443 },
  { id: 'r2', acao: 'permitir', de: 'interna', para: 'qualquer', porta: 'qualquer' },
  { id: 'r3', acao: 'bloquear', de: 'qualquer', para: 'qualquer', porta: 'qualquer' },
];

describe('firewall-logica', () => {
  it('a primeira regra que combina decide', () => {
    expect(avaliarPacote(REGRAS, { de: 'internet', para: ['portal', 'dmz'], porta: 443 }).regra?.id).toBe('r1');
    expect(avaliarPacote(REGRAS, { de: 'internet', para: ['portal', 'dmz'], porta: 22 })).toEqual({ acao: 'bloquear', regra: REGRAS[2] });
    expect(avaliarPacote(REGRAS, { de: 'interna', para: ['arquivos', 'interna'], porta: 445 }).acao).toBe('permitir');
  });

  it('a ordem muda o resultado', () => {
    const invertidas = [REGRAS[2], REGRAS[0], REGRAS[1]];
    expect(avaliarPacote(invertidas, { de: 'internet', para: ['portal'], porta: 443 }).acao).toBe('bloquear');
  });

  it('sem regra que combine, bloqueia', () => {
    expect(avaliarPacote([REGRAS[0]], { de: 'internet', para: ['arquivos'], porta: 3389 })).toEqual({ acao: 'bloquear', regra: null });
  });

  it('move regras sem sair da lista', () => {
    expect(moverRegra(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moverRegra(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
  });

  it('o invasor chega a tudo da mesma zona e só ao permitido na outra', () => {
    const zonas = { portal: 'dmz', banco: 'interna', arquivos: 'interna' } as const;
    expect(alcanceDoInvasor('portal', zonas, [{ de: 'portal', para: 'banco' }])).toEqual(['banco']);
    expect(alcanceDoInvasor('portal', { portal: 'interna', banco: 'interna', arquivos: 'interna' }, [])).toEqual(['banco', 'arquivos']);
  });
});
