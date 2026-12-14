import { PRESETS_TERMINAL, confere, normalizarComando } from './terminal-missoes';

describe('terminal-missoes', () => {
  it('normaliza maiúsculas e espaços', () => {
    expect(normalizarComando('  PING   10.0.0.10 ')).toBe('ping 10.0.0.10');
  });

  it('aceita o comando e as alternativas, e recusa outro', () => {
    const m = PRESETS_TERMINAL['dns'].missoes[1];
    expect(confere('nslookup -type=MX daten.com.br', m)).toBe(true);
    expect(confere('nslookup -q=mx  daten.com.br', m)).toBe(true);
    expect(confere('nslookup daten.com.br', m)).toBe(false);
  });

  it('todo preset tem missões completas, e cada comando confere consigo mesmo', () => {
    for (const [nome, p] of Object.entries(PRESETS_TERMINAL)) {
      expect(p.missoes.length, nome).toBeGreaterThan(0);
      for (const m of p.missoes) {
        expect(confere(m.comando, m), m.comando).toBe(true);
        expect(m.saida && m.explicacao && m.dica && m.pedido, m.comando).toBeTruthy();
      }
    }
  });
});
