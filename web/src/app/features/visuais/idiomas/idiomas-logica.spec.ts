import { embaralhar, frasesIguais, normalizarFrase, pecasDaFrase, pontuacaoFinal, primeiroErro } from './idiomas-logica';
import { escolherVoz } from './fala';

describe('lógica das cenas de idiomas', () => {
  it('normaliza maiúsculas, pontuação e apóstrofo', () => {
    expect(normalizarFrase('  Hi!  My name is Ana. ')).toBe('hi my name is ana');
    expect(normalizarFrase('I’m fine, thanks.')).toBe("i'm fine thanks");
  });

  it('separa as peças sem a pontuação do fim', () => {
    expect(pecasDaFrase('What is your name?')).toEqual(['What', 'is', 'your', 'name']);
    expect(pecasDaFrase("I'm twenty-one years old.")).toEqual(["I'm", 'twenty-one', 'years', 'old']);
    expect(pontuacaoFinal('What is your name?')).toBe('?');
    expect(pontuacaoFinal('Hello')).toBe('');
  });

  it('compara a frase montada com a certa e as aceitas', () => {
    expect(frasesIguais(['my', 'name', 'is', 'Ana'], 'My name is Ana.')).toBe(true);
    expect(frasesIguais(['name', 'my', 'is', 'Ana'], 'My name is Ana.')).toBe(false);
    expect(frasesIguais(['I', 'am', 'Ana'], 'My name is Ana.', ['I am Ana.'])).toBe(true);
  });

  it('acha a primeira peça fora do lugar', () => {
    expect(primeiroErro(['My', 'is'], 'My name is Ana.')).toBe(1);
    expect(primeiroErro(['My', 'name'], 'My name is Ana.')).toBe(-1);
  });

  it('embaralha sempre igual e nunca na ordem original', () => {
    const itens = ['My', 'name', 'is', 'Ana'];
    const a = embaralhar(itens, 'x');
    expect(a).toEqual(embaralhar(itens, 'x'));
    expect(a).not.toEqual(itens);
    expect([...a].sort()).toEqual([...itens].sort());
    expect(embaralhar(['só'], 'y')).toEqual(['só']);
  });

  it('escolhe a voz do idioma, preferindo a de melhor qualidade', () => {
    const v = (name: string, lang: string) => ({ name, lang }) as SpeechSynthesisVoice;
    const vozes = [v('Maria', 'pt-BR'), v('Daniel', 'en-GB'), v('Aria Online (Natural)', 'en-US'), v('Basic', 'en-US')];
    expect(escolherVoz(vozes, 'en-US')?.name).toBe('Aria Online (Natural)');
    expect(escolherVoz([v('Maria', 'pt-BR')], 'en-US')).toBeNull();
  });
});
