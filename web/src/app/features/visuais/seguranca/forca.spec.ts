import { estimarForca, gerarSenha, numeroLegivel, sortearPalavras, tempoLegivel } from './forca';

describe('estimarForca', () => {
  it('senha da lista de vazadas cai na primeira etapa', () => {
    const f = estimarForca('123456');
    expect(f.etapa).toBe('lista');
    expect(f.segundos).toBeLessThan(1);
    expect(f.padroes.map((p) => p.tipo)).toContain('comum');
  });

  it('desfaz as trocas de letra por símbolo: P@ssw0rd é password', () => {
    const f = estimarForca('P@ssw0rd');
    expect(f.etapa).toBe('lista');
    expect(f.nivel).toBe('pessima');
  });

  it('empresa + ano + símbolo é padrão testado cedo, apesar de ter os quatro tipos de caractere', () => {
    const f = estimarForca('Daten@2026');
    expect(f.tipos).toEqual({ minusculas: true, maiusculas: true, numeros: true, simbolos: true, espacos: false });
    expect(f.etapa).toBe('padroes');
    expect(f.segundos).toBeLessThan(1);
    const tipos = f.padroes.map((p) => p.tipo);
    expect(tipos).toContain('empresa');
    expect(tipos).toContain('ano');
    expect(tipos).not.toContain('troca');
  });

  it('reconhece palavra com trocas e ano: Pr1m@v3r@2026', () => {
    const f = estimarForca('Pr1m@v3r@2026');
    expect(f.etapa).toBe('padroes');
    expect(f.padroes.map((p) => p.tipo)).toEqual(expect.arrayContaining(['palavra', 'troca', 'ano']));
    expect(f.segundos).toBeLessThan(60);
  });

  it('nome + ano de nascimento', () => {
    const f = estimarForca('Joao1985');
    expect(f.padroes.map((p) => p.tipo)).toEqual(expect.arrayContaining(['palavra', 'ano']));
    expect(f.nivel).toBe('pessima');
  });

  it('frase conhecida entra como senha da lista', () => {
    expect(estimarForca('batatinha-quando-nasce').etapa).toBe('lista');
  });

  it('8 caracteres sorteados: força bruta de 95^8, cerca de 8 dias (tabela da lição)', () => {
    const f = estimarForca('Xk9#mQ2!');
    expect(f.etapa).toBe('forca-bruta');
    expect(f.alfabeto).toBe(95);
    expect(f.tentativas).toBeCloseTo(Math.pow(95, 8), -10);
    expect(tempoLegivel(f.segundos)).toBe('8 dias');
  });

  it('5 palavras sorteadas: 7776^5, cerca de 90 anos', () => {
    const f = estimarForca('girafa-tijolo-samba-nublado-pires');
    expect(f.etapa).toBe('palavras');
    expect(f.palavras).toBe(5);
    expect(f.tentativas).toBeCloseTo(Math.pow(7776, 5), -14);
    expect(tempoLegivel(f.segundos)).toBe('90 anos');
    expect(f.nivel).toBe('forte');
  });

  it('cada palavra a mais multiplica a força por 7.776', () => {
    const quatro = estimarForca('cobre-tucano-alface-vinil');
    const cinco = estimarForca('cobre-tucano-alface-vinil-trapo');
    expect(cinco.tentativas / quatro.tentativas).toBeCloseTo(7776, 0);
  });

  it('a empresa dentro da frase pesa pouco', () => {
    expect(estimarForca('eu-amo-a-daten').etapa).toBe('lista');
    const f = estimarForca('cobre-daten-tucano');
    expect(f.etapa).toBe('palavras');
    expect(f.padroes.map((p) => p.tipo)).toContain('empresa');
    expect(f.segundos).toBeLessThan(1);
  });

  it('trocar só o número do fim não fortalece', () => {
    const a = estimarForca('Primavera#01');
    const b = estimarForca('Primavera#02');
    expect(a.etapa).toBe('padroes');
    expect(Math.abs(a.log10 - b.log10)).toBeLessThan(0.01);
  });

  it('senha vazia e curta', () => {
    expect(estimarForca('').tentativas).toBe(1);
    expect(estimarForca('aZ9#').padroes.map((p) => p.tipo)).toContain('curta');
  });

  it('nunca passa da força bruta', () => {
    for (const s of ['abc', 'Daten2026!', 'qwerty123', 'tR7#vQm2!xLp9@wZk4$e']) {
      const f = estimarForca(s);
      expect(f.tentativas).toBeLessThanOrEqual(f.forcaBruta);
    }
  });
});

describe('tempoLegivel e numeroLegivel', () => {
  it('ordens de grandeza', () => {
    expect(tempoLegivel(0.2)).toBe('menos de 1 segundo');
    expect(tempoLegivel(180)).toBe('3 minutos');
    expect(tempoLegivel(2.2e13)).toBe('700 mil anos');
    expect(tempoLegivel(1e30)).toBe('mais que a idade do universo');
  });

  it('notação científica em português', () => {
    expect(numeroLegivel(6.634e15)).toMatchObject({ mantissa: '6,6', expoente: 15 });
    expect(numeroLegivel(1500).texto).toBe('1.500');
  });
});

describe('geradores', () => {
  it('sorteia palavras da lista com o gerador informado', () => {
    let i = 0;
    const p = sortearPalavras(3, () => i++);
    expect(p).toEqual(['girafa', 'tijolo', 'samba']);
  });

  it('senha gerada respeita tamanho e tipos', () => {
    const s = gerarSenha(20, { maiusculas: false, numeros: true, simbolos: false });
    expect(s).toHaveLength(20);
    expect(s).toMatch(/^[a-z2-9]+$/);
  });
});
