import type { Exemplo } from '../exemplos';

/**
 * Exemplos das cenas de idiomas para a galeria (/dev/visuais), com os mesmos dados das telas do curso ingles-a1.
 */
const LUCAS = { id: 'lucas', nome: 'Lucas', de: 'Belo Horizonte', figura: '🧑🏽', voz: 'masculina', voce: true };
const EMMA = { id: 'emma', nome: 'Emma', de: 'Londres', figura: '👩🏼', voz: 'feminina' };

export const EXEMPLOS_IDIOMAS: readonly Exemplo[] = [
  {
    titulo: 'idioma-vocab: Inglês A1 · Cumprimentos do dia',
    visual: {
      componente: 'idioma-vocab',
      titulo: 'Cumprimentos do dia',
      contexto: 'Recepção do escritório',
      palavras: [
        { en: 'Hello', pt: 'Olá', figura: '👋', som: 'rê-LOU', uso: 'Serve a qualquer hora, com qualquer pessoa.' },
        { en: 'Hi', pt: 'Oi', figura: '🙂', som: 'RÁI', uso: 'Mais informal. Com colegas e amigos.' },
        { en: 'Good morning', pt: 'Bom dia', figura: '☀️', som: 'gud MÓR-nin', uso: 'Do começo do dia até o meio-dia.' },
        { en: 'Good afternoon', pt: 'Boa tarde', figura: '🌤️', som: 'gud éf-ter-NUN', uso: 'Do meio-dia até umas seis da tarde.' },
        { en: 'Good evening', pt: 'Boa noite', figura: '🌙', som: 'gud ÍV-nin', uso: 'Ao chegar em algum lugar, à noite.' },
      ],
      acao: 'toque em cada cartão para ouvir o cumprimento e ver quando se usa.',
    },
  },
  {
    titulo: 'idioma-vocab (ouvir): Inglês A1 · Thirteen ou thirty?',
    visual: {
      componente: 'idioma-vocab',
      modo: 'ouvir',
      titulo: 'Ouça e ache o número',
      contexto: 'Teen × ty',
      palavras: [
        { en: 'thirteen', pt: '13', figura: '1️⃣3️⃣', som: 'thâr-TÍN' },
        { en: 'thirty', pt: '30', figura: '3️⃣0️⃣', som: 'THÂR-ti' },
        { en: 'fourteen', pt: '14', figura: '1️⃣4️⃣', som: 'for-TÍN' },
        { en: 'forty', pt: '40', figura: '4️⃣0️⃣', som: 'FÓR-ti' },
      ],
      acao: 'toque em "Ouvir a palavra" e depois no cartão do número que você ouviu.',
    },
  },
  {
    titulo: 'idioma-dialogo: Inglês A1 · Saindo do escritório',
    visual: {
      componente: 'idioma-dialogo',
      titulo: 'Saindo do escritório',
      lugar: 'Recepção · 19h',
      figura: '🌆',
      personagens: [EMMA, LUCAS],
      falas: [
        { quem: 'emma', en: 'Hi, Lucas! How are you?', pt: 'Oi, Lucas! Como você está?' },
        {
          quem: 'lucas',
          pt: 'Estou bem, obrigado. E você?',
          escolhas: [
            { en: "I'm fine, thanks. And you?", certa: true },
            { en: 'My name is Lucas.', retorno: 'A Emma já sabe o nome dele. Ela perguntou como ele está: How are you?' },
          ],
        },
        { quem: 'emma', en: "I'm good, thanks. See you tomorrow!", pt: 'Estou bem, obrigada. Até amanhã!' },
        {
          quem: 'lucas',
          pt: 'Boa noite, Emma!',
          pergunta: 'São 7 da noite e o Lucas está indo embora. O que ele diz?',
          escolhas: [
            { en: 'Good night, Emma!', certa: true },
            { en: 'Good evening, Emma!', retorno: 'Good evening é para quem chega. O Lucas está saindo, então é Good night.' },
          ],
        },
      ],
      acao: 'avance a conversa e escolha as respostas do Lucas.',
    },
  },
  {
    titulo: 'idioma-montar: Inglês A1 · His e her',
    visual: {
      componente: 'idioma-montar',
      titulo: 'His e her',
      personagem: { nome: 'Emma', figura: '👩🏼' },
      frases: [
        { pt: 'O nome dela é Kate.', en: 'Her name is Kate.', situacao: 'A Emma fala da mãe dela.', extras: ['His'], porque: 'Kate é mulher, então o nome é dela, her name.' },
        { pt: 'O nome dele é Tom.', en: 'His name is Tom.', situacao: 'Agora ela fala do irmão.', extras: ['Her'], porque: 'Tom é homem, então o nome é dele, his name.' },
      ],
      acao: 'toque nas palavras na ordem certa e depois em "Conferir".',
    },
  },
];
