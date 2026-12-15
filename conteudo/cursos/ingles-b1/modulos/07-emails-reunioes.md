---
tipo: texto
titulo: Primeira semana na Tidewell
---
:::objetivos
- Escrever um e-mail de trabalho: abertura, pedido, anexo e fechamento
- Diferenciar o tom **formal** do **informal**
- Participar de uma reunião: dar sua ideia, pedir para repetir e combinar o próximo passo
- Usar **I'm writing to...**, **Please find attached** e **Looking forward to...**
:::

:::retoma
Você já pede com educação (**Could you...?**, **I was wondering if...**) e dá opinião (**I think**, **I see your point, but...**).
:::

O Lucas assinou o contrato e começou a trabalhar de verdade na Tidewell. Agora, além de conversar, ele precisa escrever e-mails para clientes e falar em reuniões com a equipe da Emma. Nesta lição você aprende o inglês do escritório.
---
tipo: texto
titulo: As partes do e-mail
visual:
  componente: idioma-vocab
  titulo: Frases de e-mail
  contexto: Caixa de entrada da Tidewell
  palavras:
    - { en: Dear Ms Clarke, pt: Prezada Sra. Clarke, figura: "✉️", som: DÍR miz KLÁRK, uso: "Abertura formal, com o sobrenome." }
    - { en: "I'm writing to...", pt: Escrevo para..., figura: "✍️", som: áim RÁI-tin tu, uso: "Diz o motivo logo no começo." }
    - { en: Please find attached, pt: Segue em anexo, figura: "📎", som: PLÍZ fáind a-TÉTCHT, uso: "Please find attached the report." }
    - { en: Looking forward to hearing from you, pt: Aguardo o seu retorno, figura: "⏳", som: LÚ-kin FÓR-uerd, uso: "Depois de to, verbo com -ing." }
    - { en: Best regards, pt: Atenciosamente, figura: "🤝", som: BÉST ri-GÁRDZ, uso: "O fechamento mais comum." }
  acao: toque em cada cartão para ouvir e ver o significado.
---
:::conceito Estrutura do e-mail
Um e-mail de trabalho tem quatro partes: a **abertura** (Dear Ms Clarke), o **motivo** (I'm writing to...), o **pedido ou a informação** e o **fechamento** (Best regards). Com colegas, a abertura vira **Hi Emma** e o fechamento, **Thanks** ou **Cheers**.
:::

:::erro-comum
Escrever **Looking forward to hear from you**. Depois de **looking forward to**, o verbo vai com **-ing**: **Looking forward to hearing from you**.
:::

:::leitura
A cena mostra cinco cartões: Dear Ms Clarke (prezada Sra. Clarke), I'm writing to... (escrevo para...), Please find attached (segue em anexo), Looking forward to hearing from you (aguardo o seu retorno) e Best regards (atenciosamente), com a pronúncia aproximada e quando usar.
:::
---
tipo: atividade
formato: ordenar
titulo: Montando o e-mail
itens:
  - Dear Ms Clarke,
  - I'm writing to send you the new price list.
  - Please find attached the document.
  - Looking forward to hearing from you.
  - Best regards, Lucas Silva
dicas:
  - Começa pela abertura e termina pela assinatura.
  - O motivo vem antes do anexo.
explicacao: Abertura, motivo, anexo, a frase de expectativa e o fechamento com o nome. É a ordem de quase todo e-mail de trabalho.
---
O Lucas vai mandar a nova tabela de preços para uma cliente. Ponha as partes do e-mail na ordem.
---
tipo: texto
titulo: Formal ou informal?
visual:
  componente: idioma-montar
  titulo: O mesmo pedido, dois tons
  personagem: { nome: Lucas, figura: "🧑🏽" }
  frases:
    - pt: Poderia me enviar o relatório até sexta?
      en: Could you send me the report by Friday?
      situacao: Para a cliente, a Sra. Clarke.
      extras: [Send]
      porque: Com cliente, o pedido vem como pergunta educada, com Could you.
    - pt: Me manda o relatório até sexta?
      en: Can you send me the report by Friday?
      situacao: Para o Jake, colega de equipe.
      extras: [Could]
      porque: Com colega, Can you já é educado e soa mais próximo.
    - pt: Segue em anexo o contrato.
      en: Please find attached the contract.
      situacao: De volta para a cliente.
      extras: [Here]
      porque: É a frase formal para anexos. Com colega, basta I've attached the contract.
  acao: toque nas palavras na ordem certa e depois em "Conferir".
---
:::conceito by Friday
**by** + dia quer dizer **até** aquele dia, no máximo: **by Friday**, até sexta. **until** é **até** no sentido de duração: **I'm here until five**, fico aqui até as cinco.
:::

:::destaque
Formal: **Could you...?**, **Please find attached**, **Best regards**. Informal: **Can you...?**, **I've attached**, **Thanks** ou **Cheers**.
:::

:::leitura
Na cena, o Lucas monta três frases: Could you send me the report by Friday? (para a cliente), Can you send me the report by Friday? (para o Jake) e Please find attached the contract (segue em anexo o contrato). Em cada frase há uma peça a mais para despistar.
:::
---
tipo: atividade
formato: completar
titulo: O e-mail para a cliente
linguagem: en
codigo: |
  Dear Ms Clarke,
  I'm {{1}} to confirm our meeting on Monday.
  Please find {{2}} the agenda.
  Looking forward to {{3}} from you.
  Best regards, Lucas
lacunas:
  - [writing]
  - [attached]
  - [hearing]
dicas:
  - O motivo começa com I'm writing to.
  - Depois de looking forward to, o verbo leva -ing.
explicacao: I'm writing to confirm diz o motivo, Please find attached apresenta o anexo e Looking forward to hearing from you fecha com -ing depois de to.
---
Complete o e-mail do Lucas.
---
tipo: texto
titulo: Na reunião
visual:
  componente: idioma-dialogo
  titulo: Reunião de equipe
  lugar: Sala de reunião da Tidewell · terça, 10h
  figura: "📊"
  personagens:
    - { id: emma, nome: Emma, de: Londres, figura: "👩🏼", voz: feminina }
    - { id: lucas, nome: Lucas, de: Belo Horizonte, figura: "🧑🏽", voz: masculina, voce: true }
    - { id: jake, nome: Jake, de: Nova York, figura: "👨🏻‍🦰", voz: masculina }
  falas:
    - { quem: emma, en: "OK, let's get started. The client wants the project by the end of the month.", pt: "Bom, vamos começar. O cliente quer o projeto até o fim do mês." }
    - quem: lucas
      pt: Desculpa, você pode repetir a data?
      escolhas:
        - { en: "Sorry, could you repeat the date?", certa: true }
        - { en: "What? Say again the date.", retorno: "What sozinho soa grosseiro numa reunião. Peça com Sorry, could you repeat...?" }
        - { en: "Sorry, could you repeat me the date?", retorno: "Repeat não leva me: could you repeat the date?" }
    - { quem: emma, en: "Sure. The thirtieth. Any ideas?", pt: "Claro. Dia trinta. Alguma ideia?" }
    - quem: lucas
      pt: Eu tenho uma sugestão. Que tal dividirmos o trabalho em duas partes?
      escolhas:
        - { en: "I have a suggestion. How about splitting the work into two parts?", certa: true }
        - { en: "I have a suggestion. How about split the work into two parts?", retorno: "Depois de How about, o verbo vai com -ing: How about splitting." }
    - { quem: jake, en: "Good idea. I can do the first part.", pt: "Boa ideia. Eu posso fazer a primeira parte." }
    - { quem: emma, en: "Great. So, the next step is to send the plan to the client. Lucas, can you do that?", pt: "Ótimo. Então o próximo passo é mandar o plano para o cliente. Lucas, você pode fazer isso?" }
    - { quem: lucas, en: "Sure, I'll send it today.", pt: "Claro, eu mando hoje." }
  acao: avance a conversa e escolha as falas do Lucas.
---
:::conceito How about + -ing?
É um jeito leve de sugerir: **How about splitting the work?**, que tal dividir o trabalho? Também se usa **What about...?** e **Why don't we...?**: **Why don't we split the work?**
:::

:::vida-real Reunião em inglês
Em reunião, ninguém espera inglês perfeito, mas espera que você peça para repetir quando não entendeu. **Sorry, could you repeat that?** e **So, the next step is...** resolvem a maioria das reuniões.
:::

:::leitura
A Emma diz: OK, let's get started. The client wants the project by the end of the month. O Lucas escolhe: Sorry, could you repeat the date? Ela responde: Sure. The thirtieth. Any ideas? O Lucas escolhe: I have a suggestion. How about splitting the work into two parts? O Jake diz: Good idea. I can do the first part. A Emma diz: Great. So, the next step is to send the plan to the client. Lucas, can you do that? O Lucas responde: Sure, I'll send it today.
:::
---
tipo: atividade
formato: achar-erro
titulo: O fechamento
linguagem: en
codigo: |
  Dear Ms Clarke,
  I'm writing to send you the plan.
  Looking forward to hear from you.
  Best regards, Lucas Silva
linhaErrada: 3
dicas:
  - Depois de looking forward to, o verbo muda.
  - O verbo leva -ing.
explicacao: Na terceira linha o certo é Looking forward to hearing from you. Depois de looking forward to, o verbo vai com -ing.
---
O Lucas revisou o e-mail antes de mandar. Toque na linha que tem um erro.
---
tipo: atividade
formato: escolha
titulo: Com o colega
alternativas:
  - texto: "Hi Jake, can you check the file? Thanks!"
    correta: true
  - texto: "Dear Mr Jake, I am writing to request that you check the file. Best regards."
  - texto: "Jake. Check the file."
  - texto: "Dear Jake, please find attached my request to check."
dicas:
  - O Jake é colega e amigo.
  - Com colega, o tom é simples e educado.
explicacao: Hi Jake, can you check the file? Thanks! é o tom certo entre colegas. Dear Mr Jake soa formal demais, e Check the file soa como ordem.
---
O Lucas precisa pedir ao Jake que confira um arquivo. Qual mensagem tem o tom certo?
---
tipo: atividade
formato: verdadeiro-falso
titulo: by Friday
resposta: verdadeiro
dicas:
  - By com dia é o prazo máximo.
  - Until é para duração.
explicacao: Send it by Friday quer dizer mande até sexta, no máximo. Para duração, como fico até as cinco, o inglês usa until.
---
**Could you send it by Friday?** quer dizer que a pessoa precisa mandar **até sexta, no máximo**.
---
tipo: atividade
formato: escrever
titulo: O motivo do e-mail
linguagem: en
respostas:
  - I'm writing to confirm our meeting on Monday.
  - I am writing to confirm our meeting on Monday.
  - I'm writing to confirm the meeting on Monday.
  - I am writing to confirm the meeting on Monday.
  - I'm writing to confirm our Monday meeting.
esqueleto: "I'm ___ to confirm our meeting on ___."
dicas:
  - O motivo do e-mail começa com I'm writing to.
  - Confirmar é confirm, e segunda é Monday.
  - "A resposta completa: I'm writing to confirm our meeting on Monday."
explicacao: I'm writing to confirm our meeting on Monday quer dizer "escrevo para confirmar a nossa reunião de segunda". É a frase que diz o motivo logo no começo.
---
O Lucas escreve para a Sra. Clarke. Depois de **Dear Ms Clarke**, escreva a frase: **"Escrevo para confirmar a nossa reunião de segunda."**
