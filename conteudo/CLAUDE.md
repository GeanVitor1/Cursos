# Conteúdo como código

> **Vale para cursos e formações.** Todas as regras deste arquivo valem para qualquer curso e para qualquer formação (trilha), novos ou revisados: telas, cenas, exercícios, provas e a sequência dos cursos dentro da formação.

> **Use a skill `criar-curso`** (`.claude/skills/criar-curso/SKILL.md`) para todo curso, nível, lição, cena, exercício ou formação novos ou refeitos. Ela é o roteiro passo a passo (escopo → cena → componente → telas → voz → prova → definição de pronto); este arquivo continua sendo a fonte de verdade das regras. Mudou uma regra aqui? Atualize a skill também.

## Ensinar demonstrando (regra de toda lição)

Esta é uma plataforma de **aprendizado interativo**, não de leitura dividida em etapas. O padrão é ensinar **demonstrando**, não descrevendo: a pessoa vê, mexe, experimenta e entende. A referência de qualidade são os mockups de `C:\Projetos\Cursos`, em especial a simulação de inspeção de monitores (`js/screens/monitor.js`) e as ilustrações de ponte de solda, solda fria e bancada (`js/screens/player.js`). O porquê, a análise dos mockups e o catálogo de padrões estão em [`docs/conteudo/metodologia-visual.md`](../docs/conteudo/metodologia-visual.md). Leia esse documento antes de criar ou refazer qualquer curso.

Antes de escrever cada tela de conteúdo, responda:

1. Dá para **mostrar** em vez de dizer? Qual é o objeto, equipamento, interface ou processo real?
2. Dá para **simular** o que a pessoa faria no trabalho?
3. Uma **animação** passo a passo deixaria o processo claro?
4. A pessoa pode **mexer** em algo que faça a regra aparecer?
5. Há um **contraste** (certo × errado, antes × depois) que ensina?
6. Só se nada disso servir, a tela é texto. Isso é uma conclusão, não o ponto de partida.

Regras:

- **Conceito novo vira cena.** Todo conceito com representação concreta (equipamento, defeito, interface, estrutura de dados, fluxo) é apresentado por um padrão visual do catálogo: ilustração anotada, comparação, cena no posto, explorador de estrutura, animação passo a passo, manipulação com resultado ao vivo, interface simulada, simulação de inspeção, decisão com cena ou montar na cena. Representar estrutura ou processo com caracteres, tabela Markdown ou bloco de código quando dá para mostrar é **erro de qualidade**.
- **Nada decorativo.** Todo elemento visual tem função pedagógica: diga o que a pessoa entende com ele que não entenderia sem. Ícone de enfeite, foto genérica e animação de efeito não contam.
- **Fidelidade técnica.** Desenhos coerentes com a realidade (proporções, comportamento, nomes). Um destaque por vez, anotação no próprio desenho, retorno que explica o porquê, distratores plausíveis, guiado antes da avaliação. Se houver dúvida técnica, pergunte antes de desenhar.
- **Exercício sobre a cena.** Sempre que possível, a prática acontece na própria cena (marcar, classificar, arrastar, ajustar), não só em alternativas de texto.
- **A explicação aparece sempre.** A cena mostra; o texto explica. Em toda tela visual, a explicação (o que é, como funciona, por quê, e as caixas `conceito`, `destaque`, `erro-comum`, `vida-real`...) fica **fora** de `:::leitura` e aparece nos dois modos, ao lado da cena. Uma tela que mostra só a cena e uma frase do tipo "toque no play" está incompleta: a pessoa vê o exemplo, mas ninguém explica o que ele quer dizer. O que pede toque vai em `acao:`, não no texto.
- **Dois modos, mesmo conteúdo.** Dentro de `:::leitura` fica só a **descrição do que a cena mostra** (o que acontece em cada passo, os valores na tela), para quem lê em vez de ver e para leitor de tela. Nenhuma explicação mora só ali. Os exercícios são os mesmos nos dois modos.
- **Celular e toque.** Toda cena funciona no toque e numa tela estreita.
- **A cena é a protagonista.** Não basta pôr uma ilustração pequena acima de um bloco de texto. O visual transmite o conhecimento (a pessoa manipula, observa a mudança, experimenta e vê a consequência), e o texto complementa. Terminal e bloco de código só quando o próprio código é o que se aprende, nunca no lugar de uma demonstração.
- **O catálogo ajuda, não limita.** Os componentes existentes facilitam, mas cada assunto merece a sua cena. Se reaproveitar um componente genérico trocando só textos e cores deixa a aula pior do que uma cena feita para o assunto, crie a cena nova: ilustração, animação, interface ou simulador próprios.
- **Ação do aluno sempre sinalizada na tela.** Se a cena só avança quando a pessoa clica, digita ou escolhe algo, a tela precisa dizer isso de forma visível, sem depender do texto ao lado. O player mostra a faixa **"Sua vez"** colada em cima da cena (no computador, a cena fica na coluna da direita e acompanha a rolagem do texto; a galeria faz igual) e faz pulsar os botões de ação (`.btn-primary`, `.vz-bt-play`, `.pc-acao` ou qualquer elemento com `data-acao`) até o primeiro toque. Em toda tela interativa, escreva o que fazer em `acao:` no `visual:` (ex.: `acao: clique em "Gravar venda" no Tiago e depois na Sofia.`). Em componente novo, marque o controle principal com `data-acao` se ele não usar uma dessas classes.
- **Só as opções do exemplo.** A cena mostra apenas a visão que a tela ensina. Se a demonstração é sobre banco de dados, não aparece o botão para trocar para planilha, e vice-versa. Se a tela fixou um cenário ou um modo (`modo:`, `cenario:`), as abas dos outros somem. Troca de visão só aparece quando comparar é o objetivo da tela, e pedida de forma explícita (`alternar: true`, `modos: [...]`, `cenarios: [...]`, `variacoes:`). Componente novo segue a mesma regra: valor fixado nos dados esconde a escolha.
- **Objetivo primeiro, "tchan" com propósito.** Antes de montar a cena, escreva numa frase o objetivo da tela (ex.: "na planilha, o salvamento de um colega apaga o do outro"). Tudo o que a pessoa precisa ler, escolher ou tocar serve a esse objetivo; o resto sai. Opção, aba, cenário, modo ou caminho a mais custa atenção e esforço, e espalha a lição: se a tela ensina a sobrescrita, mostre só o cenário da sobrescrita, não três. Variações viram telas próprias (cada uma com o seu objetivo) ou ficam de fora. Separe isso do **"tchan"**: animação, transição, ilustração caprichada e detalhe de realismo que deixam o momento bonito e memorável são bem-vindos quando **reforçam o objetivo** (o número que cai, o arquivo que apaga o outro, o cadeado que fecha) e **não pedem decisão nem leitura a mais**. Pergunte, para cada elemento: "isto ensina o objetivo, enfeita o objetivo ou desvia dele?". Ensina ou enfeita: fica. Desvia: sai. Na dúvida, corte. Os componentes seguem a mesma regra: sem dados na tela, mostram só o caso principal; opções extras só aparecem quando a tela pede de forma explícita.
- **Nenhum termo técnico antes de ser ensinado.** A tela, a cena, a faixa "Sua vez", as notas e as mensagens só usam palavras que a pessoa já aprendeu até aquela lição. Comando SQL, nome de cláusula (UPDATE, WHERE, CHECK...), "linha afetada", mensagem crua do banco, "Id" ou outra sigla não aparecem antes da lição que os ensina, nem "para entender visualmente". Diga em linguagem do dia a dia ("tirar 2 do estoque", "o banco recusou: o estoque não pode ficar negativo") ou mostre os dados sem código (sql-servidor, sql-tabela, sql-relacoes). Componentes que exibem código ou jargão têm um modo simples como padrão e só mostram o técnico quando a tela pede (ex.: `tecnico: true` na planilha-conflito). Ao revisar, leia cada cena como alguém que só fez as lições anteriores.
- **Nada cortado, nada com rolagem interna.** Card, cena, animação e exemplo mostram o conteúdo inteiro: a caixa cresce até caber tudo, no desktop e no celular. Proibido cortar o fim do conteúdo (ou deixá-lo atrás de uma barra de rolagem) enquanto sobra espaço na página. No CSS do componente, use `min-height` em vez de `height` fixo, não use `max-height` com `overflow: auto/hidden` para o conteúdo da cena e não abra uma etapa da cena como camada `position: absolute; inset: 0` por cima de outra: troque a etapa no fluxo normal (esconda a anterior), para o card acompanhar a altura. Rótulos posicionados à mão (como no `fluxo`) precisam de folga nas bordas também na tela estreita. Rolagem só na horizontal, quando o próprio conteúdo é largo (tabela, código). Na revisão visual, percorra todas as etapas da cena no desktop e no celular procurando conteúdo cortado.
- **Toda cena começa com tutorial guiado, com cursor (vale para todos os cursos).** Toda cena visual, de qualquer curso, abre na primeira vez um tutorial na própria tela: um cursor desliza até onde tocar, o lugar ganha destaque e um balão diz o que fazer, em passos curtos. Os passos são feitos de verdade (o passo com `clicar` só avança quando a pessoa toca onde o cursor mostra) e, nos exercícios, incluem **um exemplo resolvido** (o cursor aponta um acerto e a pessoa toca nele). O último passo diz como seguir sozinha. Ninguém pode precisar adivinhar a mecânica da cena. O botão "Como fazer", acima da cena, revê o tutorial a qualquer hora. Como funciona: o `td-visual` desenha o tutorial (`td-vz-guia`, em `web/src/app/features/visuais/comum/guia.ts`) com, nesta ordem, os passos de `tutorial:` da tela, os que o componente expõe em `passosGuia` ou o roteiro do componente em `comum/guias.ts` (um por componente e modo). **Componente novo de cena só fica pronto com o roteiro dele em `guias.ts`**; o teste `guias.spec.ts` falha se faltar. A tela só desliga com `tutorial: false` quando não há nada a tocar. Textos do tutorial seguem a regra de nenhum termo técnico antes da hora.
- **Tutorial e exercício ensinam, não só mandam clicar.** O tutorial fala como um instrutor sentado ao lado da pessoa: conta a situação com os dados da própria cena, diz o que observar e **por quê**, e mostra a consequência. "Toque aqui" sozinho é proibido; todo passo explica o que a pessoa está vendo ou o que vai acontecer. Exemplo (caixa-email, explorar): "Chegou um e-mail de 'TI Daten' com o assunto 'Seu acesso expira hoje às 17h'" → "o nome qualquer pessoa escreve; toque para ver o endereço de verdade" → "o final é daten-ti.com, os e-mails da empresa terminam em @daten.com.br" → "repare no tom: 'expira hoje às 17h' cria pressa" → "o botão parece levar à Microsoft, mas leva para daten-ti.com; toque" → "é um site clonado: digite e toque em Entrar" → "veja: seu e-mail e senha foram para o golpista". O roteiro usa os dados da tela (nome, endereço, trecho, valores), não frases genéricas: componente com dados variados monta os passos a partir deles (`passosGuia`), e a tela pode escrever os seus em `tutorial:`. Vale também para a faixa "Sua vez", os retornos e os enunciados dos exercícios: a pessoa entende a situação antes de agir.
- **Animação no ritmo de quem está aprendendo.** Animação que toca sozinha dá tempo de olhar a cena **e** ler a narração com calma: cada passo fica, no mínimo, 5 segundos e o tempo de leitura da narração (~150 palavras por minuto, mais 2,5 s para ver o que mudou). Movimentos que a pessoa precisa acompanhar (mensagem viajando, valor mudando) duram cerca de 2 s e não se atropelam. Quem controla o ritmo é o `td-vz-passos` (`tempoDoPasso` em `comum/passos.ts`): componente novo de animação usa ele, e o `intervalo` da cena só pode **aumentar** o tempo, nunca diminuir. Na dúvida, mais devagar: quem quer pressa usa o botão de avançar.
- **A narração é falada (vale para todos os cursos).** Em toda cena em passos, a narração de cada passo é **ouvida**, com a voz Antonio, e o mesmo texto aparece embaixo da cena: o play fala o passo e só avança quando a fala termina (mais um respiro para ver o que mudou). O botão de som da barra desliga a voz e deixa só o texto. Por isso escreva a narração (`texto:` dos passos, ou o que o componente calcula) **para ser dita em voz alta**, no estilo didático da regra abaixo. Criou ou mudou cena? Gere os áudios das falas novas seguindo `web/scripts/narracao/LEIAME.md`. Fala sem áudio aparece como texto até lá, então nada quebra, mas a tela só fica pronta com a voz.
- **Narração didática: conta a história e explica (vale para todos os cursos).** A voz é um instrutor contando o que acontece, não uma legenda que descreve a tela. Cada passo diz **quem faz o quê, por quê e o que isso causa**.
  - **Frase completa, com sujeito e verbo, e o nome com artigo:** "O Marcos clica no link", nunca "Marcos clica.". Nada de frase telegráfica de duas palavras nem de rótulo ("1ª leitura: a raiz.", "Resultado:").
  - **Intenção e consequência:** o que a pessoa pensa ao agir ("achando que é o mesmo site que acessa todos os dias") e o que acontece por causa disso ("e vai usar esse e-mail para tentar tirar informações da empresa").
  - **Diga o que a coisa faz, não leia a tela:** "um link falso pedindo para revalidar o acesso", não "o botão \"Revalidar acesso\"". Nada de aspas para citar rótulos, nada de parênteses, nada de símbolos (→, ≠, =, /, ×).
  - **Tamanho:** duas ou três frases por passo, umas 25 a 45 palavras. Português do dia a dia.
  - **Compare com o dia a dia:** o pacote é um envelope com remetente e destinatário, o switch é um carteiro que conhece cada mesa, o GROUP BY separa as linhas em montinhos, o ORDER BY arruma como uma pilha de notas. Uma comparação curta por cena já ajuda; não force em todo passo.
  - **Explique o porquê:** além do que acontece, diga por que funciona assim ou por que isso importa ("é por isso que a rede não fica congestionada", "sem ele, a ordem das linhas pode mudar a cada vez").
  - **Termo técnico explicado dentro da cena:** toda vez que um termo aparece pela primeira vez numa cena, venha junto uma explicação curta do que ele faz, mesmo que outra lição já o tenha ensinado.
  - **Exemplo do nível esperado.** "O switch funciona como um carteiro que conhece cada mesa da sala. Ele já tinha anotado que o endereço do Bruno fica na porta 2, então entrega só para ele. A Carla nem fica sabendo, e é por isso que a rede não fica congestionada." / "Agora o GROUP BY separa as linhas em montinhos, um para cada cidade. Cada montinho vai virar uma linha só no resultado." / "O ORDER BY organiza o resultado pelo total, do maior para o menor, como quem arruma notas da mais cara para a mais barata. Sem ele, a ordem das linhas pode mudar a cada vez."
  - **Endereço, IP e código só quando são o assunto do passo.** A voz lê "daten traço tê í ponto com"; siglas saem letra por letra.
  - **Fiel à cena:** os mesmos fatos, nomes e números que a animação mostra naquele passo, sem inventar passo novo.
  - Exemplo. Antes: "Chega o e-mail com o botão \"Revalidar acesso\". A isca é o link." / "Marcos clica. Abre uma página igual à do Microsoft 365, mas hospedada em daten-ti.com." / "Por trás, a página já entregou a senha ao golpista." Depois: "O golpista envia um e-mail se passando pela equipe de TI da empresa, com um link falso pedindo para revalidar o acesso." / "O Marcos acha que o e-mail é de alguém conhecido e clica no link. Abre uma página igual à que ele usa todo dia no trabalho." / "Mas, por trás da página, o golpista já recebeu as informações do Marcos: o e-mail e a senha."
- **Ninguém avança antes de terminar o exercício.** Tela com exercício na cena (caçar sinais, classificar, decidir, gravar as duas vendas...) trava o "Continuar" até a pessoa terminar, com o aviso "Termine o exercício da cena para continuar". Quem já viu a tela pode voltar e avançar livre. Todo componente com exercício expõe `exercicioConcluido` (sinal `boolean | null`; null = a cena não tem exercício) com a condição de fim do exercício, e o player usa isso; a galeria (`/dev/visuais`) mostra o estado embaixo da cena para conferir. Quando o exercício pode emperrar, ofereça uma saída que ainda ensina (ex.: "Mostrar os que faltam" depois de 3 tentativas), nunca um atalho que pula a lição. Componente novo de exercício só fica pronto com `exercicioConcluido`.
- **Retorno em linguagem do dia a dia.** As mensagens que a cena mostra depois de um toque (retorno, consequência, explicação) usam palavras simples e concretas: "o endereço lá em cima é x.com", não "mora em x.com"; "o final do endereço, depois do @", não "o dono do domínio" antes da lição que ensina domínio. Leia cada retorno em voz alta: se soar estranho ou figurado, reescreva.
- **Componente antes do curso.** O conteúdo continua sem HTML e sem SVG: a parte visual vem de componentes do front, chamados pelo nome e configurados por dados (veja "Telas visuais" abaixo). Se a lição precisa de um padrão que ainda não existe, construa primeiro o componente e só depois escreva a lição. Nenhum curso volta ao formato de texto porque falta um componente.
- **Padrão visual: nível das cenas de SQL ou melhor (vale para todos os cursos).** A régua de acabamento são as cenas `sql-servidor` e `planilha-conflito`. Toda cena e todo exercício, novo ou revisado, de qualquer curso, fica **no mesmo nível de detalhe ou acima**. O que essas cenas têm, e toda cena precisa ter:
  - **Objeto reconhecível e desenhado de verdade**, não um ícone de linha: o chassi do servidor com baias e LEDs, a planilha com faixa verde, colunas A/B e linhas numeradas, a pasta compartilhada com o caminho `\\servidor\comercial\estoque.xlsx`. Em redes: o switch com as portas e as luzes de link, o roteador com antenas, o notebook com a tela mostrando o que está aberto, o pacote como envelope com remetente e destinatário.
  - **Cor com significado e identidade**: cada sistema, pessoa ou aparelho tem a sua cor (Vendas azul, Financeiro verde...), a pessoa tem avatar com inicial, nome, setor e uma barra de cor no card. A cor marca quem é quem e o que mudou, não enfeita.
  - **Dados reais do exemplo dentro da cena**: valores, nomes, endereços, caminhos, totais, o antes e o depois (`60` riscado → `58`). A pessoa lê a situação na própria cena, não só no texto embaixo.
  - **Hierarquia e rótulos**: título com ícone, chip de contexto (ex.: `SQLDATEN01`), grupos com rótulo em caixa alta (SISTEMAS DA DATEN, BANCOS DE SISTEMA), setas com legenda do que passa por elas (`SQL →`, `← linhas`), rodapé de contexto (Endereço: …) quando ajuda.
  - **Narração falada** (voz, não texto embaixo da cena; o painel azul-claro só aparece com a voz desligada) e foco claro: o elemento ativo cheio e colorido; os outros atenuados, mas legíveis.
  - **A cena ocupa o palco**: nada de área vazia grande; o espaço mostra o que se ensina.

  **Proibido** (o que deixou as cenas de redes piores): ícones pequenos de linha em cinza claro sobre fundo pontilhado e vazio; nós que são só um ícone e um nome; o "dado" representado só por uma pílula com nome de arquivo; aparelhos inativos quase invisíveis; nenhum dado real do exemplo na cena. O componente genérico `fluxo` só serve para um diagrama abstrato de poucos passos; quando o assunto tem objeto concreto (aparelho, arquivo, pacote, tela, tabela), a cena é um componente próprio no nível acima, ou o `fluxo` é levado a esse nível. Antes de dar a cena por pronta, abra-a na galeria **ao lado** de `sql-servidor` e `planilha-conflito`: se ficou mais simples, mais apagada ou mais vazia, não está pronta.

  Em redes, aparelhos conversando (arquivo indo ao servidor, pedido e resposta, caminho até a internet, VPN) usam a cena **`rede-conversa`**, não o `fluxo`: cartão por aparelho com dono, setor e cor, a tela mostrando o que está aberto, a pasta do servidor com os arquivos, o meio de cada ligação (cabo, Wi-Fi, fibra, internet, túnel da VPN) e o que viaja como cartão com ícone, nome e tamanho. Formato dos dados no topo de `web/src/app/features/visuais/redes/rede-conversa.ts`.
- **Revisão visual.** Além da revisão no player descrita em "Padrão de qualidade", abra cada cena nos dois modos, no desktop e no celular, interaja com todos os controles e confira se cada elemento visual cumpre a função que você declarou. Compare com os mockups: se ficou abaixo deles, não está pronto.

### Telas visuais (`visual:`)

Qualquer tela de `texto`, `atividade` ou `questao` pode ter, no cabeçalho, um `visual:` com o nome do `componente` e os dados da cena. O corpo da tela tem duas partes:

- o texto **fora** de `:::leitura`, até 160 palavras, aparece nos dois modos: é a **explicação** (a caixa `conceito` com a definição, o como e o porquê, e as caixas `destaque`, `erro-comum`, `vida-real`, `retoma`...);
- o texto **dentro** de `:::leitura` só aparece no modo leitura: é a **descrição** do que a cena mostra, dita em texto (para quem lê e para leitor de tela). Caixa de explicação dentro dela é erro do validador; só `:::resultado` pode ficar ali.

```markdown
---
tipo: texto
titulo: O WHERE descarta linhas
visual:
  componente: sql-consulta
  consulta: SELECT Nome, Preco FROM Produtos WHERE Preco > 3000
---
:::conceito WHERE
O filtro da consulta: cada linha é testada contra a condição, e só as que passam seguem para o resultado. Ele roda antes de o `SELECT` escolher as colunas.
:::

::::leitura
Na cena, os cinco produtos passam um a um pelo filtro `Preco > 3000`; três saem e dois ficam...

:::resultado
| Nome | Preco |
|---|---|
| Notebook DR14 | 3899.00 |
:::
::::
```

- No modo leitura aparecem as duas partes (a explicação de fora e a descrição de dentro); não repita a explicação na descrição.
- Tabela de resultado dentro do texto de leitura (`:::resultado`): abra a leitura com **quatro** dois-pontos (`::::leitura`) e feche com `::::`. Sem caixa dentro, `:::leitura` basta.

- O modo **visual** é o padrão. A pessoa troca para **leitura** no topo do player, e a escolha fica salva. No modo leitura, a cena continua disponível em "Ver a demonstração".
- Os componentes e os dados que cada um aceita estão em `web/src/app/features/visuais/` (registro em `registro.ts`; o formato dos dados fica documentado no topo de cada componente). O validador confere o nome em `tools/conteudo/Pacotes/Visuais.cs`.
- Para testar uma cena sem login e sem banco, rode em `web/` `npx ng serve --port 4310 --ssl=false` (ou a configuração "galeria" de `.claude/launch.json`) e abra `http://localhost:4310/dev/visuais` (galeria só de desenvolvimento; `?e=N` abre o N-ésimo exemplo). Cada componente tem exemplos em `exemplos.ts` da sua pasta.
- **Componente novo:**
  1. crie-o em `web/src/app/features/visuais/<area>/`, com SVG que usa os tokens do tema e `.vz` de `styles/visuais.css`;
  2. registre-o em `registro.ts` e em `Visuais.Componentes` (`tools/conteudo/Pacotes/Visuais.cs`, com as chaves obrigatórias);
  3. adicione um exemplo à galeria e testes da lógica;
  4. confira na galeria, no tema claro e no escuro e com 375 px de largura.

O validador (`[qualidade]`) cobra, em cada lição:

- pelo menos **3 telas visuais**, e **metade das telas de conteúdo** com `visual:`;
- **no máximo 160 palavras fora de `:::leitura`** numa tela visual;
- nenhuma caixa de explicação (`conceito`, `destaque`, `nota`, `dica`, `atencao`, `erro-comum`, `vida-real`, `retoma`, `objetivos`) dentro de `:::leitura`;
- `:::leitura` só em tela com `visual:`.

O mínimo do validador não é a meta: a meta é que todo conceito com representação concreta seja demonstrado.

## O que esta pasta é

Esta pasta é a fonte de verdade dos cursos e trilhas do site. O site é estático: ele não lê esta pasta, lê o JSON que
o `td-conteudo` gera em `web/public/conteudo/`. Depois de mudar qualquer curso, rode na raiz do repositório:

```powershell
dotnet run --project tools/conteudo -- validar
dotnet run --project tools/conteudo -- exportar
```

O `exportar` valida antes e não grava nada se houver erro. Versione `conteudo/` e `web/public/conteudo/` juntos.

## Estrutura

```
conteudo/
  academias.yaml                  áreas que agrupam as trilhas
  competencias.yaml               competências e as trilhas de cada nível
  trilhas/<id>.yaml               cursos (níveis) em ordem
  cursos/<id>/curso.yaml          dados do curso e lista de módulos
  cursos/<id>/modulos/*.md        telas do curso
  cursos/<id>/avaliacao.yaml      prova do curso (opcional)
  cursos/<id>/simulacoes/*.json   simulações de inspeção, usadas por telas `simulacao`
  cursos/<id>/midia/              imagens (png, jpg, gif, webp, até 5 MB) e PDFs (até 20 MB)
  schemas/*.schema.json           formato de cada arquivo (o editor usa para autocompletar)
```

## Regras que o validador cobra

### Ids e públicos

- **Ids** usam letras minúsculas, números e hífen, como `phishing-basico`, com até 80 caracteres.
  - O id é igual ao nome do arquivo (trilha) ou da pasta (curso).
  - **Nunca mude o id de algo publicado.** Para o sistema, um id novo é um curso novo, e o antigo é arquivado junto com o progresso das pessoas.
- **Público** é obrigatório no `curso.yaml` por herança do formato. Neste site pessoal use sempre `ambos`.

### Versões e arquivamento

- **Versões**: qualquer mudança nos arquivos do curso gera uma versão nova e imutável.
  - `aoPublicarNovaVersao: manter` (padrão) deixa quem já começou terminar na versão antiga.
  - `migrar` faz quem já começou recomeçar na nova. Use só quando a versão antiga estiver errada.
- **Remover** um curso ou uma trilha do repositório o arquivo na plataforma. O histórico é mantido.

### Formato do texto

- **Markdown sem HTML**: tags HTML são erro.
  - Use negrito, itálico, `código`, listas, citações (`>`), títulos `##` a `####`, blocos de código e tabelas (linha de cabeçalho, depois `|---|---|`, depois as linhas).
  - Links são só `https://`.
- **Mídia** fica em `midia/` e cada arquivo precisa ser usado por alguma tela.
  - SVG não é aceito.
  - O tipo do arquivo é conferido pelo conteúdo, não pela extensão.
- **Vídeos** só do YouTube ou do Vimeo, pelo link. Nunca suba arquivo de vídeo.

## Telas

Cada arquivo `modulos/*.md` é uma sequência de telas. Cada tela começa com um cabeçalho YAML entre linhas `---`, seguido do corpo em Markdown:

```markdown
---
tipo: texto
titulo: Título da tela
---
Corpo em **Markdown**.
---
tipo: video
titulo: Assista
url: https://www.youtube.com/watch?v=XXXXXXXXXXX
minimoAssistido: 80
---
Texto opcional abaixo do vídeo.
---
tipo: imagem
titulo: O fluxo
arquivo: midia/fluxo.png
alt: Descrição da imagem para quem usa leitor de tela
legenda: Opcional
---
tipo: documento
titulo: Manual para consulta
arquivo: midia/manual.pdf
---
tipo: questao
titulo: Teste rápido
alternativas:
  - texto: Alternativa errada
    explicacao: Por que está errada (aparece depois da resposta)
  - texto: Alternativa certa
    correta: true
    explicacao: Por que está certa
---
Enunciado da questão (obrigatório).
```

Além de texto, vídeo, imagem, documento e questão, há a tela **atividade** (exercício prático, abaixo) e as **caixas de explicação**, que vão dentro do Markdown de qualquer tela.

O que cada tipo exige:

- **Vídeo**: `minimoAssistido` é a porcentagem que a pessoa precisa assistir para avançar.
- **Questão**: precisa de 2 a 6 alternativas, com pelo menos uma `correta: true`. O gabarito nunca vai para o navegador; a correção é feita no servidor.
- **Simulação**: `arquivo: simulacoes/<nome>.json` (veja abaixo). O "Continuar" só libera depois de uma entrega aprovada.

  ```markdown
  ---
  tipo: simulacao
  titulo: Inspecione a placa do lote 2291
  arquivo: simulacoes/placa-lote-2291.json
  ---
  Texto opcional antes da simulação.
  ```

## Caixas de explicação

Dentro do corpo de uma tela, um bloco entre `:::estilo Título` e `:::` vira uma caixa destacada. Pode conter texto, listas, código e tabelas (não outra caixa).

```markdown
:::conceito SELECT
O comando que **consulta** dados. Ele diz o que você quer ver.
:::
```

| Estilo | Para quê | Título |
|---|---|---|
| `objetivos` | o que a pessoa vai conseguir fazer ao fim da lição (lista curta, com verbos) | não |
| `conceito` | termo novo: definição curta + exemplo | obrigatório: o termo |
| `retoma` | relembra o que já foi visto antes de construir em cima | não |
| `nota` | informação complementar | não |
| `dica` | atalho, boa prática | não |
| `atencao` | risco, erro caro | não |
| `erro-comum` | o erro que quase todo mundo comete, e como evitar | não |
| `destaque` | a regra prática que a pessoa leva da tela | não |
| `vida-real` | situação real em que você usaria isso (viagem, trabalho, série, conversa) | obrigatório: a situação |
| `resultado` | o que um comando ou ação produz (em geral uma tabela) | não |

Em bloco de código, informe a linguagem depois das crases (```sql): ela aparece no canto do bloco.

## Atividades (`tipo: atividade`)

Exercício corrigido pela plataforma. A pessoa monta a resposta e clica em **Verificar**. Cada erro libera a próxima dica. Depois da última dica, mais um erro mostra a resposta e a explicação, e só então o "Continuar" libera. Acertar de primeira conta na nota da lição.

Toda atividade tem:

- o **enunciado** no corpo da tela (pode ter tabela e código de contexto);
- `formato`;
- `dicas`: de 1 a 3, da mais sutil à mais direta;
- `explicacao`: por que a resposta certa é a certa.

Os formatos:

| Formato | A pessoa... | Campos |
|---|---|---|
| `escolha` | escolhe uma alternativa (a ordem é embaralhada) | `alternativas` (texto, uma `correta: true`; sem explicação por alternativa) |
| `verdadeiro-falso` | diz se a afirmação é verdadeira | `resposta: verdadeiro` ou `falso` |
| `completar` | preenche lacunas no código | `codigo` com `{{1}}`, `{{2}}`...; `lacunas`: respostas aceitas de cada uma |
| `ordenar` | monta os blocos na ordem certa | `itens`, já na ordem certa (3 a 8) |
| `pares` | liga cada item ao par | `pares`: lista de `[esquerda, direita]` (3 a 6) |
| `escrever` | escreve o código inteiro | `respostas` aceitas (a primeira é a mostrada); `esqueleto` opcional |
| `achar-erro` | toca na linha errada | `codigo` (3 ou mais linhas, use `|` no YAML); `linhaErrada` |

`linguagem: sql` (opcional) rotula o código em completar, escrever e achar-erro.

Em `completar` e `escrever`, a correção ignora:

- maiúsculas;
- espaços e quebras de linha extras;
- espaço em volta de vírgula, parênteses e operadores;
- o `;` final.

Entre aspas simples, maiúsculas também não importam (como no SQL Server), mas os espaços sim.

Liste em `respostas` todas as formas corretas razoáveis, por exemplo:

- outra ordem de colunas que o enunciado aceite;
- `<>` e `!=`;
- com e sem `AS`;
- `INNER JOIN` e `JOIN`.

Quem acerta nunca pode ser marcado como errado.

```markdown
---
tipo: atividade
formato: escrever
titulo: Seu primeiro SELECT completo
linguagem: sql
esqueleto: |
  SELECT ___
  FROM ___;
respostas:
  - SELECT Nome, Preco FROM Produtos;
  - SELECT Preco, Nome FROM Produtos;
dicas:
  - Comece com SELECT e liste as colunas separadas por vírgula.
  - A tabela vem depois de FROM. Estrutura completa, SELECT colunas FROM tabela.
explicacao: SELECT diz o que você quer ver; FROM diz de onde vem. Sem WHERE, todas as linhas voltam.
---
Escreva a consulta que retorna o **nome** e o **preço** de todos os produtos.
```

Cuidado com o YAML: valor com `: ` (dois-pontos e espaço), `#`, ou que começa com `[`, `{`, `*`, `'` ou `"` precisa de aspas. Para código de várias linhas, use `|`.

## Prova (`avaliacao.yaml`)

Opcional. Com prova, as telas param em 99% e o curso só conclui quando a pessoa é aprovada. As tentativas são ilimitadas e a primeira aprovação é a nota oficial.

```yaml
# yaml-language-server: $schema=../../schemas/avaliacao.schema.json
notaMinima: 70              # % de acertos para aprovar
questoesPorTentativa: 5     # sorteadas do banco a cada tentativa (padrão: todas)
embaralharQuestoes: true
embaralharAlternativas: true
topicos:
  - id: placas
    titulo: Defeitos em placas
    modulo: 01-placas.md    # quem erra recebe o link para revisar este módulo
questoes:
  - id: ponte-de-solda      # estável: nunca reutilize para outra pergunta
    topico: placas
    enunciado: Texto em Markdown.
    alternativas:
      - texto: Errada
      - texto: Certa
        correta: true
```

- Exatamente uma alternativa `correta` por questão, e sem `explicacao`: a prova não revela o gabarito, só os tópicos a revisar.
- Todo tópico aponta para um módulo do curso, e toda questão para um tópico.
- Deixe o banco com cerca do dobro de `questoesPorTentativa`, para cada tentativa ser diferente da anterior.

## Simulações (`simulacoes/*.json`)

A pessoa marca pontos na peça, classifica cada marcação e decide o que fazer com a peça. Pode treinar no modo guiado (retorno a cada marcação e dicas) ou fazer a entrega. Posições, explicações e respostas certas nunca vão para o navegador. O formato completo está em `schemas/simulacao.schema.json`.

- `palco.cenario` usa um desenho embutido no front, e os pontos **precisam** usar as coordenadas desse desenho:
  - `placa` (800×560, área [30,30,770,530]): ponte de solda (556,142), solda fria (272,318), componente desalinhado (471,391); distratores: resíduo de fluxo (178,168), serigrafia (150,264), etiqueta (648,470).
  - `monitor` (1000×680, área [90,44,910,504]): pixel morto (324,190, no branco), pixel preso (706,140, no preto), vazamento de luz (caixa [90,400,300,504], no preto), mura (562,330, no cinza), banding (caixa [596,44,704,504], no gradiente); distratores: poeira (240,379) e reflexo (caixa [770,44,910,170]).
- Para qualquer outra peça, use `palco.imagem` com uma foto de `midia/` (mais `largura`, `altura` e `area`), e meça as coordenadas na foto.
- `classes` lista o que a pessoa pode escolher; exatamente uma é `aceitavel: true`. Distratores (`defeito: false`) testam se a pessoa reprova peça boa.
- Cada defeito precisa de `acerto` e `naoEncontrado`; cada distrator, de `falsoPositivo`. Esses textos são a aula: explique o porquê.
- `decisao` (opcional) pergunta o que fazer com a peça, com exatamente uma ação `correta`.

## Competências (`competencias.yaml`)

Cada competência tem até 4 níveis, em ordem. A pessoa atinge um nível quando conclui todas as trilhas dele e as dos níveis anteriores. Os ids citados em `competencias:` do `curso.yaml` precisam existir aqui.

```yaml
# yaml-language-server: $schema=schemas/competencias.schema.json
competencias:
  - id: seguranca-da-informacao
    titulo: Segurança da informação
    niveis:
      - titulo: Iniciante
        trilhas: [seguranca-da-informacao]
```

## Padrão de qualidade (o validador cobra)

Todo curso precisa ser uma **aula de verdade**, não um texto com uma pergunta no fim. A lição segue esta sequência:

1. diz o que a pessoa vai aprender;
2. explica um pouco;
3. faz praticar logo em seguida;
4. mostra onde isso aparece no trabalho;
5. termina com a pessoa fazendo.

Cada **módulo é uma lição**, e a página da trilha mostra as lições uma a uma.

O validador (`[qualidade]`) recusa o curso quando falta qualquer um destes pontos:

- **Abertura:** a lição começa com uma tela de texto cujo primeiro bloco é `:::objetivos`.
- **Pouca leitura seguida:** no máximo 2 telas de conteúdo seguidas sem um exercício.
- **Telas curtas:** no máximo 220 palavras de texto corrido por tela. Código e tabelas não contam.
- **Prática suficiente:** pelo menos 4 exercícios (questões e atividades) por lição, de pelo menos 2 formatos diferentes, e pelo menos 3 formatos no curso.
- **Exemplo do trabalho:** ao menos uma caixa `:::vida-real` por lição.
- **Fechamento:** a lição termina com um exercício. Prefira `escrever` ou `completar`: a pessoa sai fazendo.
- **Prova:** todo curso tem `avaliacao.yaml`. É ela que libera o próximo nível.
- **Duração honesta:** `duracaoMinutos` entre 1 e 4 minutos por tela.

Passar no validador é o mínimo. Antes de dar um curso por pronto:

1. **Profundidade de referência.** Para um assunto técnico, a referência é a de uma formação completa, não a de um resumo. A trilha de SQL tem 7 níveis e cerca de 40 lições. Cada lição tem de 12 a 20 telas, com 6 a 9 exercícios.
2. **Cada conceito novo:**
   - apresente-o numa caixa `conceito`;
   - mostre um exemplo com o resultado (`:::resultado` com tabela);
   - faça a pessoa praticar em seguida;
   - explique o porquê, não só o como.
3. **Progressão:**
   - comece por reconhecer (escolha, verdadeiro-falso);
   - passe para montar (ordenar, pares, completar);
   - termine produzindo (escrever, achar-erro);
   - retome o que veio antes com `:::retoma`.
4. **Erros comuns:** mostre-os com `:::erro-comum` e cobre-os em `achar-erro`.
5. **Dados de exemplo:** use sempre os mesmos dados, para a pessoa reconhecer as tabelas de uma lição para a outra. Na trilha de SQL, use o banco de exemplo de `docs/conteudo/banco-exemplo-sql.md`.
6. **Revisão no player:** abra o curso no player e passe por todas as telas. Confira:
   - as tabelas, o código e as caixas;
   - cada exercício, errando e acertando;
   - se a resposta aceita cobre as formas certas.

   Só então diga que está pronto.

## Cursos separados por níveis

Todo assunto é **uma trilha só**, e dentro dela ficam os **níveis**, em ordem. Cada nível é um curso, e cada módulo do curso é uma lição. Exemplo: a trilha `sql-e-banco-de-dados` tem os níveis `sql-fundamentos`, `sql-iniciante`, `sql-relacionamentos` e assim por diante, até `sql-profissional`.

- **A plataforma faz tudo em ordem**:
  - um nível só abre depois que o anterior for concluído, ou seja, depois da aprovação na prova;
  - dentro do nível, uma lição só abre depois da anterior;
  - os seguintes aparecem com cadeado.

  Isso vale para toda trilha, então a ordem em `cursos:` é a ordem dos níveis.
- Cada nível é um curso com a sua prova (`avaliacao.yaml`). Assim a pessoa só passa para o próximo nível quando prova que domina o atual.
- Ids dos cursos com o assunto e o nível (`sql-fundamentos`, `sql-avancado`).
- Títulos no formato `"Assunto · Nível 1: Básico"`, entre aspas por causa dos dois-pontos.
- A descrição de cada nível começa dizendo para quem é ("Para quem nunca escreveu SQL.").
- Não crie uma trilha por nível: o catálogo mostraria os níveis soltos, como se fossem assuntos diferentes.

Use quantos níveis o assunto pedir: de 2, para um tema curto, a 7, para uma formação técnica. Nenhum nível repete conteúdo de outro: o nível seguinte parte do que o anterior ensinou.

## Como escrever um curso bom

- Comece pela cena, não pelo texto (veja "Ensinar demonstrando" no início deste arquivo).
- Escreva para alguém com pressa, no celular: uma ideia por tela.
- Fale com a pessoa ("você") e use exemplos do dia a dia (viagem, trabalho, séries, músicas, conversa).
- Prefira `atividade` a `questao`: a atividade tem dicas, explicação e vários formatos. Numa `questao`, toda alternativa precisa de `explicacao`, inclusive as erradas.
- As alternativas erradas devem ser plausíveis, nunca absurdas.
- Uma `duracaoMinutos` honesta é de cerca de 1 minuto por tela de texto, mais a duração dos vídeos.
- Depois de criar o curso, coloque-o em pelo menos uma trilha. Sem trilha, ninguém consegue estudá-lo.

## Modelo de curso novo

1. Crie `cursos/<id>/curso.yaml`:

   ```yaml
   # yaml-language-server: $schema=../../schemas/curso.schema.json
   id: meu-curso
   titulo: Título do curso
   descricao: Uma ou duas frases sobre o que a pessoa vai aprender.
   versao: "1.0"
   publico: ambos
   competencias:
     - nome-da-competencia
   duracaoMinutos: 10
   xp: 50
   aoPublicarNovaVersao: manter
   modulos:
     - arquivo: 01-introducao.md
       titulo: Introdução
   ```

2. Crie as telas em `cursos/<id>/modulos/01-introducao.md`.
3. Acrescente o id do curso em `cursos:` de uma trilha em `trilhas/`.
4. Rode `validar` e `exportar` (veja "O que esta pasta é") e confira no site.
