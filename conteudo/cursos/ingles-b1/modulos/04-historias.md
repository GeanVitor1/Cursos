---
tipo: texto
titulo: Uma história no metrô
---
:::objetivos
- Usar **was** e **were** + verbo com **-ing** para o que estava acontecendo
- Contar uma interrupção com **when**: **I was reading when the train stopped**
- Usar **while**, **suddenly**, **then** e **in the end** para contar uma história
- Escolher entre **was doing** e **did**
:::

:::retoma
No A2 você contou o passado com **was**, **went** e **saw**: **We went to Brighton by train**.
:::

Na quarta-feira, o metrô do Lucas parou no meio do túnel por meia hora, e ele chegou atrasado. Na Tidewell, todo mundo quer saber o que aconteceu. Nesta lição você aprende a contar uma história com começo, meio e fim.
---
tipo: texto
titulo: O que estava acontecendo
visual:
  componente: idioma-montar
  titulo: was / were + -ing
  personagem: { nome: Lucas, figura: "🧑🏽" }
  frases:
    - pt: Eu estava lendo um livro.
      en: I was reading a book.
      situacao: O Lucas descreve o começo da viagem.
      extras: [read]
      porque: Para algo que estava em andamento, use was mais o verbo com -ing.
    - pt: As pessoas estavam olhando o celular.
      en: People were looking at their phones.
      situacao: E o que os outros passageiros faziam.
      extras: [was]
      porque: People é plural, então were looking.
    - pt: Estava chovendo lá fora.
      en: It was raining outside.
      situacao: E como estava o tempo.
      extras: [rained]
      porque: A chuva estava em andamento, então was raining, não rained.
  acao: toque nas palavras na ordem certa e depois em "Conferir".
---
:::conceito Passado contínuo
**was** ou **were** + verbo com **-ing** conta o que **estava acontecendo** num momento do passado: **I was reading a book**, eu estava lendo. É o "estava fazendo" do português. Serve para montar o cenário de uma história.
:::

:::leitura
Na cena, o Lucas monta três frases: I was reading a book (eu estava lendo um livro), People were looking at their phones (as pessoas estavam olhando o celular) e It was raining outside (estava chovendo lá fora). Em cada frase há uma peça a mais para despistar.
:::
---
tipo: atividade
formato: completar
titulo: was ou were + -ing
linguagem: en
codigo: |
  I {{1}} reading a book.
  Two children {{2}} playing with a ball.
  It {{3}} raining outside.
lacunas:
  - [was]
  - [were]
  - [was]
dicas:
  - É a mesma regra do was e do were.
  - Two children é plural.
explicacao: I was, it was, e two children were, porque são mais de uma pessoa. Depois vem o verbo com -ing.
---
Complete o cenário da história.
---
tipo: texto
titulo: Quando algo interrompe
visual:
  componente: idioma-dialogo
  titulo: O metrô parou
  lugar: Copa da Tidewell · quarta, 10h
  figura: "🚇"
  personagens:
    - { id: emma, nome: Emma, de: Londres, figura: "👩🏼", voz: feminina }
    - { id: lucas, nome: Lucas, de: Belo Horizonte, figura: "🧑🏽", voz: masculina, voce: true }
  falas:
    - { quem: emma, en: "Lucas! You're late. What happened?", pt: "Lucas! Você está atrasado. O que aconteceu?" }
    - quem: lucas
      pt: Eu estava lendo quando o trem parou de repente.
      escolhas:
        - { en: "I was reading when the train suddenly stopped.", certa: true }
        - { en: "I read when the train was suddenly stopping.", retorno: "A leitura estava em andamento, was reading. A parada foi rápida, uma ação só, stopped." }
        - { en: "I was reading when the train was stop.", retorno: "A parada interrompe a leitura, então vai no passado simples: stopped." }
    - { quem: emma, en: "Oh no! How long were you there?", pt: "Ah, não! Quanto tempo você ficou lá?" }
    - quem: lucas
      pt: Meia hora. Enquanto a gente esperava, um senhor começou a cantar!
      escolhas:
        - { en: "Half an hour. While we were waiting, an old man started singing!", certa: true }
        - { en: "Half an hour. When we were waiting, an old man was starting singing!", retorno: "Começar a cantar foi uma ação só, started. E while é o melhor para o que dura: while we were waiting." }
    - { quem: emma, en: "Only in London!", pt: "Só em Londres mesmo!" }
  acao: avance a conversa e escolha as respostas do Lucas.
---
:::conceito when e while
Numa história, a ação **longa** usa was + -ing, e a ação **curta** que interrompe usa o passado simples: **I was reading when the train stopped**. **when** costuma vir antes da ação curta; **while** (enquanto) antes da longa: **While we were waiting, a man started singing**.
:::

:::vida-real Explicando um atraso
Atraso no metrô é comum em Londres, e explicar com uma frase completa evita mal-entendido. Com **I was reading when the train stopped**, o Lucas conta o que aconteceu, e a Emma entende na hora.
:::

:::leitura
A Emma pergunta: Lucas! You're late. What happened? O Lucas escolhe: I was reading when the train suddenly stopped. Ela pergunta: Oh no! How long were you there? O Lucas escolhe: Half an hour. While we were waiting, an old man started singing! A Emma diz: Only in London!
:::
---
tipo: atividade
formato: escolha
titulo: A ação longa e a curta
alternativas:
  - texto: I was cooking when the phone rang.
    correta: true
  - texto: I cooked when the phone was ringing.
  - texto: I was cooking when the phone was ring.
  - texto: I cook when the phone rang.
dicas:
  - Cozinhar demora; o telefone tocou de repente.
  - A ação longa leva was e -ing; a curta, o passado simples.
explicacao: I was cooking when the phone rang. Cozinhar estava em andamento, was cooking, e o telefone tocou de repente, rang, o passado de ring.
---
A Sarah conta que o telefone tocou no meio do jantar. Qual frase está certa?
---
tipo: texto
titulo: Palavras que contam histórias
visual:
  componente: idioma-vocab
  titulo: Ligando a história
  contexto: Começo, meio e fim
  palavras:
    - { en: at first, pt: no começo, figura: "1️⃣", som: ét FÂRST, uso: "At first, everything was normal." }
    - { en: suddenly, pt: de repente, figura: "⚡", som: SÂ-den-li, uso: "Suddenly, the train stopped." }
    - { en: then, pt: então / depois, figura: "➡️", som: DHÉN, uso: "Then the lights went off." }
    - { en: after that, pt: depois disso, figura: "⏭️", som: ÁF-ter DHÉT, uso: "After that, we waited." }
    - { en: in the end, pt: no fim, figura: "🏁", som: in dhi ÉND, uso: "In the end, I was only 30 minutes late." }
  acao: toque em cada cartão para ouvir e ver o significado.
---
:::conceito in the end / at the end
**in the end** quer dizer "no fim das contas", o resultado da história. **at the end** é o final de algo concreto: **at the end of the film**, no fim do filme.
:::

:::leitura
A cena mostra cinco cartões: at first (no começo), suddenly (de repente), then (então ou depois), after that (depois disso) e in the end (no fim), com a pronúncia aproximada e um exemplo.
:::
---
tipo: atividade
formato: ordenar
titulo: A história em ordem
itens:
  - At first, everything was normal.
  - Suddenly, the train stopped.
  - After that, we waited for thirty minutes.
  - In the end, I arrived at ten.
dicas:
  - At first abre a história.
  - In the end fecha a história.
explicacao: At first começa, suddenly traz a surpresa, after that continua, e in the end conta como terminou.
---
O Lucas escreveu a história do metrô para a Bia. Ponha as frases na ordem certa.
---
tipo: atividade
formato: achar-erro
titulo: Andamento ou ação rápida?
linguagem: en
codigo: |
  I was reading a book.
  It was raining outside.
  Suddenly, the train was stop.
  In the end, I arrived at ten.
linhaErrada: 3
dicas:
  - Procure a ação rápida escrita do jeito errado.
  - A parada foi de repente, uma ação só.
explicacao: Na terceira linha o certo é Suddenly, the train stopped. A parada foi uma ação rápida, então vai no passado simples.
---
Toque na linha da história que tem um erro.
---
tipo: atividade
formato: verdadeiro-falso
titulo: in the end
resposta: verdadeiro
dicas:
  - Pense em como a história do metrô terminou.
  - At the end é para o fim de algo concreto.
explicacao: in the end quer dizer no fim das contas, o resultado da história. At the end é o final de algo concreto, como at the end of the film.
---
**In the end, I was only thirty minutes late** quer dizer **"no fim das contas, eu só me atrasei trinta minutos"**.
---
tipo: atividade
formato: escrever
titulo: Conte o que aconteceu
linguagem: en
respostas:
  - I was reading when the train stopped.
  - I was reading when the train suddenly stopped.
  - I was reading a book when the train stopped.
  - When the train stopped, I was reading.
esqueleto: "I was ___ when the train ___."
dicas:
  - A leitura estava em andamento, was reading.
  - A parada interrompe, stopped.
  - "A resposta completa: I was reading when the train stopped."
explicacao: I was reading when the train stopped quer dizer "eu estava lendo quando o trem parou". Was reading é a ação longa, e stopped é a curta que interrompe.
---
O Jake chega e também quer saber do atraso. Escreva em inglês: **"Eu estava lendo quando o trem parou."**
