# Ensinar demonstrando: metodologia visual e interativa

Este documento é a referência da metodologia de ensino da plataforma. As regras que valem para todo curso estão em [`conteudo/CLAUDE.md`](../../conteudo/CLAUDE.md), na seção "Ensinar demonstrando". Aqui ficam o porquê, a análise dos mockups e o catálogo de padrões visuais.

> **Princípio:** o aluno não lê sobre o assunto, ele vê, mexe, experimenta e entende. Texto explica o que a imagem mostra; nunca substitui o que poderia ser mostrado.

## 1. O que os mockups faziam bem

Os mockups estão em `C:\Projetos\Cursos` (abra `index.html` ou sirva a pasta com `npx --yes serve -l 5173 .`). As peças de referência:

| Mockup | Arquivo | O que ensina | Por que funciona |
|---|---|---|---|
| Ponte de solda | `js/screens/player.js`, `ILLO.ponte` | o que é a ponte e por que é curto | Dois pads, dois terminais, a solda unindo os dois. Só a ponte fica na cor de destaque, com uma anotação: "curto entre terminais". A pessoa vê o caminho elétrico indevido. |
| Solda fria | `ILLO.fria` | a diferença entre a junta boa e a fria | As duas lado a lado, na mesma escala. Filete côncavo e brilhante contra superfície opaca e granulada, com o ângulo de molhagem marcado. A diferença salta aos olhos. |
| No seu posto | `ILLO.bancada` | onde o defeito aparece no trabalho | Bancada 3, tapete ESD, placa e lupa de 10x sobre o J4, mostrando os pinos 3 e 4 ampliados. O conceito vira o lugar onde a pessoa trabalha. |
| Decisão + justificativa | `kind: 'decisao'` + `miniJ4()` | o que fazer diante do defeito | Uma figura mostra o caso (ponte de 0,3 mm). A pessoa escolhe a ação **e** o porquê, e cada alternativa explica o motivo. |
| Inspeção de monitores | `js/screens/monitor.js` + motor `TD.insp` em `simulacao.js` | achar e classificar defeitos de tela | Monitor realista na cabine. Ela troca o padrão de teste (branco, preto, RGB, cinza, gradiente, grade), passa a lupa com 2x, 4x e 8x (a partir de 4x aparecem os subpixels), marca e classifica. Distratores (poeira, reflexo) testam se ela reprova peça boa. Tem modo guiado com dica contextual ("mude para o padrão Preto") e modo avaliação, decisão final e retorno que ensina o porquê. |
| Calibração de confiança | `kind: 'confianca'` | metacognição | "Quão seguro você estava?" não muda a nota, mas faz o tema voltar mais cedo. |

O que torna essas experiências boas, e que todo curso deve repetir:

1. **Fidelidade técnica.** O desenho é coerente com a realidade: pads, filetes, ângulo de molhagem, subpixels RGB, vazamento vindo da borda. Nada de ícone genérico.
2. **Um destaque por vez.** Só o elemento que importa ganha a cor de destaque (a classe `pl-hot`). O resto fica neutro.
3. **Anotação no próprio desenho.** Linha de chamada mais um rótulo curto, em vez de um parágrafo embaixo.
4. **A interação revela o conceito.** No monitor, trocar o padrão é a própria lição: o pixel morto some no preto, o preso some no verde. A pessoa descobre a regra mexendo.
5. **Erros plausíveis e distratores.** A simulação cobra também o que **não** é defeito.
6. **O retorno ensina.** Cada acerto, erro ou falso positivo explica o porquê.
7. **O guiado vem antes da avaliação.** Primeiro com dicas e retorno a cada passo, depois sozinho.
8. **Tema e acessibilidade.** O SVG usa os tokens do tema (`var(--surface)`, `var(--copper)`), tem `role="img"` e `aria-label` descrevendo a cena, e funciona no toque.

O que o formato atual perdeu: a tela "Ponte de solda" de `inspecao-visual/02-defeitos-em-placas.md` é só texto. Nenhum curso usa sequer `tipo: imagem`. As trilhas de SQL representam servidor, banco e tabelas com tabelas Markdown e blocos de código. O motor de simulação foi portado para o Angular (`web/src/app/features/simulacao`), mas as ilustrações e as interações das telas de conceito ficaram para trás.

## 2. As perguntas antes de cada tela

Antes de escrever qualquer tela de conteúdo, responda, nesta ordem:

1. **Dá para mostrar em vez de dizer?** Qual é o objeto, equipamento, interface, estrutura ou processo real por trás do conceito?
2. **Dá para simular?** A pessoa pode fazer, numa versão segura, o que faria no trabalho: inspecionar, configurar, consultar, decidir?
3. **Movimento ajuda?** O conceito é um processo, uma sequência, um fluxo ou uma mudança de estado? Se for, anime passo a passo, com controle de avançar e voltar.
4. **Ela pode mexer?** Que controle (alternar, arrastar, ampliar, filtrar, editar um valor) faz a regra aparecer sozinha?
5. **Há um contraste que ensina?** Certo e errado, antes e depois, bom e defeituoso, lado a lado.
6. **Só sobrou texto?** Então o texto é a melhor forma, e isso precisa ser uma conclusão, não o ponto de partida.

**Proibido decorar.** Todo elemento visual responde a "o que a pessoa entende com isto que não entenderia sem?". Se a resposta for "fica mais bonito", ele sai. Ícone ilustrativo, foto de banco de imagens, mascote e animação de enfeite não contam como tela visual.

## 3. Catálogo de padrões

Cada padrão é um componente reutilizável no front, configurado pelo conteúdo. Escolha o que serve ao conceito, não o mais vistoso.

| Padrão | Quando usar | Interação | Exemplo |
|---|---|---|---|
| **Ilustração anotada** | anatomia de algo físico ou de uma interface | tocar num rótulo destaca a parte; camadas que se ligam e desligam | ponte de solda, portas de um servidor, campos de um cabeçalho de e-mail |
| **Comparação** | diferença entre certo e errado, ou antes e depois | lado a lado, ou um divisor arrastável sobre a mesma cena | solda boa × fria, URL legítima × falsa, consulta com e sem índice |
| **Cena no posto** | ligar o conceito ao lugar de trabalho | pontos clicáveis na cena | bancada 3 com lupa, cabine de inspeção, tela do ERP |
| **Explorador de estrutura** | hierarquias e relações | expandir e recolher níveis, seguir uma ligação | servidor → banco → esquema → tabela → colunas e linhas; chave estrangeira apontando para a linha da outra tabela |
| **Animação passo a passo** | processos, algoritmos, fluxos | avançar, voltar, pausar, velocidade; cada passo com uma frase | `WHERE` percorrendo as linhas e apagando as que não passam; `JOIN` ligando linhas; o caminho de um e-mail de phishing |
| **Manipulação com resultado ao vivo** | causa e efeito | alterar um parâmetro e ver o efeito na hora | mudar a condição e ver as linhas filtradas; comprimento da senha × tempo de quebra; padrão de teste × defeito visível |
| **Interface simulada** | uso de um sistema real | operar uma réplica funcional e segura | caixa de entrada com e-mails para examinar (passar o dedo sobre o link mostra o destino real); tela de 2FA; console SQL com o banco de exemplo |
| **Simulação de inspeção** | achar e classificar defeitos | lupa, troca de condição, marcar, classificar, decidir; guiado e avaliação | placa do lote 2291, monitor 0418 (já existe: `tipo: simulacao`) |
| **Decisão com cena** | julgamento diante de um caso | escolher a ação e o porquê sobre uma figura do caso | ponte de 0,3 mm no J4: retrabalhar ou aprovar? |
| **Montar na cena** | construir algo com as peças certas | arrastar peças para o lugar e conferir | montar o relacionamento entre tabelas; ordenar as etapas do atendimento sobre a planta do posto |

Os exercícios que já existem (`atividade`, `simulacao`) continuam. O que muda é que as telas de **conceito** deixam de ser texto corrido e passam a ser um destes padrões, e que os exercícios passam a acontecer **sobre** a cena sempre que possível.

## 4. Os dois modos: visual e leitura

O player oferece dois modos, que a pessoa alterna a qualquer momento e que fica salvo como preferência:

- **Visual e interativo** (padrão): a cena, a animação ou a simulação, com explicações curtas ao lado.
- **Leitura**: o mesmo conteúdo em texto corrido, com tabelas e uma descrição do que a cena mostra.

Regras:

- **A explicação aparece nos dois modos.** A cena mostra e o texto explica: a definição (caixa `conceito`), o como, o porquê e os alertas ficam fora de `:::leitura`, ao lado da cena. Uma cena sem explicação ao lado deixa a pessoa vendo o exemplo sem saber o que ele quer dizer.
- **Mesmo conteúdo, outra forma.** Todo conceito, exemplo, regra e alerta do modo visual existe no modo leitura, e vice-versa. Nenhum modo ensina algo a mais. Dentro de `:::leitura` fica só a descrição do que a cena mostra.
- **Os exercícios são os mesmos nos dois modos.** Atividades, questões e simulações não mudam: praticar não é opcional. No modo leitura, a simulação continua disponível, e o texto da tela descreve a cena para quem não a vê.
- **O texto de leitura é escrito junto com a cena**, no mesmo arquivo da tela, e serve também de alternativa para leitor de tela. Ele não é um resumo nem um "ver em texto" de última hora.
- **O modo leitura segue as regras de texto** de `conteudo/CLAUDE.md`: no máximo 220 palavras por tela, caixas de explicação, `:::vida-real`.

## 5. Como isso entra na plataforma

O conteúdo continua sendo Markdown sem HTML e sem SVG, por segurança e para manter as versões revisáveis em PR. A parte visual vem de **componentes do front**, que o conteúdo chama pelo nome e configura com dados, como a simulação já faz com `palco.cenario`.

- **Catálogo:** cada padrão da seção 3 vira um componente Angular em `web/src/app/features/visuais/` (ou nome equivalente), com um schema JSON em `conteudo/schemas/` e regras no validador.
- **Cenas reutilizáveis:** desenhos técnicos (placa, monitor, bancada, servidor, caixa de e-mail) ficam no front, em SVG com os tokens do tema, como `cena.ts` faz hoje. O conteúdo escolhe a cena e o que destacar.
- **Na tela:** uma tela visual declara o componente e os dados no cabeçalho, e o corpo Markdown é o texto do modo leitura.
- **Componente novo antes do curso:** se o conceito pede um padrão que ainda não existe, o componente é construído primeiro (front, schema, validador, testes), e só depois a lição. Não se troca a cena por texto "por enquanto".
- **Objetivo × tchan:** cada tela tem um objetivo escrito numa frase; opções, abas e cenários que não servem a ele saem. Efeito visual ("tchan") fica quando reforça o objetivo sem pedir decisão nem leitura a mais. Vale para cursos e formações (regra completa em `conteudo/CLAUDE.md`).
- **Tutorial guiado com cursor:** toda cena, em todos os cursos, abre na primeira vez um tutorial na própria tela (componente `td-vz-guia`, roteiros em `comum/guias.ts`): cursor indicando onde tocar, passos feitos de verdade e, nos exercícios, um exemplo resolvido. Detalhes em `conteudo/CLAUDE.md`.
- **Didático, não robótico:** tutorial, faixa "Sua vez", retornos e exercícios contam a situação com os dados da cena, dizem o que observar e por quê e mostram a consequência, como um instrutor ao lado. Nunca só "toque aqui".
- **Nada cortado:** o card da cena cresce até caber todo o conteúdo, em todas as etapas, no desktop e no celular. Sem `height` fixo, sem `max-height` com rolagem interna e sem etapa aberta como camada absoluta por cima da anterior (regra detalhada em `conteudo/CLAUDE.md`).
- **Fidelidade:** ao desenhar uma cena técnica, confira as proporções e o comportamento reais (como um pixel preso aparece em cada cor, como um índice é percorrido). Se houver dúvida técnica, pergunte antes de desenhar.

Estado em dezembro de 2026: só existem `tipo: simulacao` (cenários `placa` e `monitor`) e `tipo: imagem`. O tipo de tela visual, o catálogo de componentes, a alternância de modo no player e as regras do validador ainda precisam ser implementados.

## 6. Cursos atuais a refazer

| Curso | Hoje | Proposta visual |
|---|---|---|
| `sql-*` (7 níveis) | tabelas Markdown e blocos de código | explorador do banco de exemplo (servidor → banco → tabelas → linhas), animação de `SELECT`/`WHERE`/`ORDER BY` sobre as linhas, `JOIN` ligando linhas das duas tabelas, agregação agrupando linhas em baldes, índice como busca numa árvore × varredura, console SQL simulado com o banco de exemplo |
| `phishing-basico` | texto e listas de sinais | caixa de entrada simulada: examinar remetente, link e anexo; comparação de domínio legítimo × falso; WhatsApp e SMS simulados |
| `senhas-e-dois-fatores` | texto | medidor ao vivo de comprimento × tempo de quebra, animação do vazamento sendo reutilizado em outros sites, fluxo de 2FA passo a passo, cofre do gerenciador de senhas |
