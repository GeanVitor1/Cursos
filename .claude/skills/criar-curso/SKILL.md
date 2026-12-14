---
name: criar-curso
description: Fluxo obrigatório para criar, refazer ou ampliar qualquer curso, nível, lição, cena ou formação (trilha) do site de cursos (pasta conteudo/ e componentes em web/src/app/features/visuais/). Use SEMPRE que o pedido for "criar curso", "novo curso", "nova lição", "novo nível", "nova formação/trilha", "refazer/melhorar curso", "nova cena", "novo exercício", "componente visual de curso" ou gerar narração/voz das cenas. Garante o padrão visual das cenas (nível sql-servidor/planilha-conflito), exercícios na cena, tutorial com cursor, animação no ritmo certo e narração falada com a voz Antonio.
---

# Criar curso

Esta skill é o **roteiro de execução**. As regras completas (fonte de verdade) estão em
`conteudo/CLAUDE.md` e o porquê em `docs/conteudo/metodologia-visual.md`. **Leia os dois
antes de começar** — esta skill não substitui, ela garante que nada seja esquecido.

Meta: **todo curso novo fica tão bom visualmente quanto os melhores que já existem**
(SQL e Segurança). Se ficou mais simples, mais apagado ou mais vazio que eles, não está pronto.

> Antes de começar trabalho grande (curso inteiro, vários componentes, vários agentes),
> combine escopo e custo com o usuário. Responda sempre em pt-BR.

---

## Fase 0 — Combinar o escopo (antes de escrever qualquer coisa)

Confirme com o usuário, em uma mensagem curta:

1. **Assunto e para quem é** (nível de partida). No `curso.yaml`, `publico` é sempre `ambos`.
2. **Formação (trilha)**: é uma trilha nova ou entra numa existente? Quantos **níveis**
   (2 para tema curto, até 7 para formação técnica). Cada nível = um curso com prova.
3. **Dados de exemplo fixos** do curso (personagens com nome, setor e cor; sistema; valores).
   Os mesmos dados aparecem em todas as lições.
4. **Quais cenas novas** serão necessárias (componentes que ainda não existem).
5. Dúvida técnica sobre o assunto → **pergunte antes de desenhar**.

Entregue um **plano de níveis → lições → telas**, marcando para cada tela: objetivo em uma
frase, padrão visual escolhido (componente existente ou novo) e exercício.

---

## Fase 1 — Desenhar cada tela começando pela cena

Para cada tela de conteúdo, nesta ordem:

1. **Objetivo em uma frase** ("na planilha, o salvamento de um colega apaga o do outro").
2. Responda: dá para **mostrar**? **simular**? **animar**? a pessoa pode **mexer**? há
   **contraste** certo × errado? Texto puro é conclusão, nunca ponto de partida.
3. Escolha o componente em `web/src/app/features/visuais/registro.ts` (veja os exemplos em
   `exemplos.ts` de cada pasta). Se reaproveitar um genérico deixa a aula pior, **crie um
   componente próprio** (Fase 2). O `fluxo` só serve para diagrama abstrato de poucos passos.
4. Para cada elemento da cena pergunte: **ensina, enfeita ou desvia** do objetivo? Desvia → sai.
   Só as opções do exemplo (sem abas/modos/cenários extras, salvo quando comparar é o objetivo).
5. Nenhum **termo técnico** antes da lição que o ensina — nem na cena, nem no "Sua vez",
   nem no tutorial, nem nos retornos.

---

## Fase 2 — Componente novo (quando a cena não existe)

Componente antes do curso: o conteúdo não tem HTML/SVG, então construa a cena primeiro.

### Padrão visual obrigatório (régua: `sql-servidor` e `planilha-conflito`)

- **Objeto reconhecível desenhado de verdade** (chassi com baias e LEDs, planilha com faixa
  verde e colunas A/B, switch com portas e luzes, envelope com remetente/destinatário).
  Nunca ícone de linha cinza.
- **Cor com significado**: cada sistema/pessoa/aparelho tem sua cor; pessoa tem avatar com
  inicial, nome, setor e barra de cor.
- **Dados reais do exemplo dentro da cena**: nomes, valores, caminhos, antes × depois
  (`60` riscado → `58`).
- **Hierarquia**: título com ícone, chip de contexto, grupos com rótulo em CAIXA ALTA,
  setas com legenda do que passa por elas, rodapé de contexto.
- **Foco**: elemento ativo cheio e colorido; os outros atenuados, mas legíveis.
- **A cena ocupa o palco**: nada de área vazia grande.
- **Proibido**: fundo pontilhado vazio com ícones pequenos; nó que é só ícone + nome;
  dado representado só por pílula com nome de arquivo; aparelho inativo quase invisível.

### Checklist técnico do componente

- [ ] Criado em `web/src/app/features/visuais/<area>/`, SVG com tokens do tema e `.vz` de
      `styles/visuais.css`; `role="img"` e `aria-label`.
- [ ] Formato dos dados documentado no topo do arquivo.
- [ ] Registrado em `registro.ts` **e** em `Visuais.Componentes` (`tools/conteudo/Pacotes/Visuais.cs`, chaves obrigatórias).
- [ ] Exemplo em `exemplos.ts` da pasta (galeria `/dev/visuais`).
- [ ] Lógica separada em `*-logica.ts` com testes `*.spec.ts`.
- [ ] **Tutorial com cursor**: roteiro em `comum/guias.ts` (um por componente e modo) ou
      `passosGuia` montado com os dados da cena. `guias.spec.ts` falha se faltar.
- [ ] **Exercício na cena** expõe `exercicioConcluido` (`boolean | null`) — trava o Continuar.
      Se pode emperrar, saída que ainda ensina ("Mostrar os que faltam" após 3 tentativas).
- [ ] Controle principal com `.btn-primary`, `.vz-bt-play`, `.pc-acao` ou `data-acao`
      (faixa "Sua vez" pulsa nele).
- [ ] **Animação** usa `td-vz-passos` (`tempoDoPasso` em `comum/passos.ts`): passo ≥ 5 s +
      tempo de leitura; movimentos ~2 s, sem atropelar. `intervalo` só aumenta.
- [ ] **Nada cortado, sem rolagem interna**: `min-height` (nunca `height` fixo), sem
      `max-height`+`overflow` no conteúdo, sem etapa `position:absolute; inset:0` por cima.
- [ ] Valor fixado nos dados esconde a escolha (sem abas extras por padrão); modo técnico
      só com flag explícita (`tecnico: true`).
- [ ] Funciona no **toque** e em **375 px**, tema **claro e escuro**.

---

## Fase 3 — Escrever as telas (`conteudo/cursos/<id>/modulos/*.md`)

### Estrutura de cada lição (o validador cobra)

- Abre com tela de texto cujo primeiro bloco é `:::objetivos`.
- **≥ 3 telas visuais** e **metade das telas de conteúdo** com `visual:`.
- No máximo **2 telas de conteúdo seguidas** sem exercício.
- **≥ 4 exercícios** (meta: 6 a 9), ≥ 2 formatos na lição, ≥ 3 no curso.
- ≥ 1 `:::vida-real` com uma situação real de uso (viagem, trabalho, série, conversa).
- **Termina com exercício** (prefira `escrever` ou `completar`).
- Meta de profundidade: 12 a 20 telas por lição.
- Progressão: reconhecer (escolha, V/F) → montar (ordenar, pares, completar) →
  produzir (escrever, achar-erro); `:::retoma` para o que veio antes; `:::erro-comum`
  cobrado depois em `achar-erro`.

### Tela visual

- `visual:` com `componente`, dados da cena e **`acao:`** dizendo o que fazer, com a situação
  (ex.: `acao: clique em "Gravar venda" no Tiago e depois na Sofia.`).
- **Fora** de `:::leitura` (≤ 160 palavras, aparece nos dois modos): a **explicação** —
  `:::conceito`, o como, o porquê, `destaque`, `erro-comum`, `vida-real`.
- **Dentro** de `:::leitura`: só a **descrição** do que a cena mostra (passos, valores).
  Nenhuma caixa de explicação ali (só `:::resultado`, com `::::leitura` de 4 dois-pontos).
- `tutorial:` próprio quando o roteiro padrão do componente não conta a situação da tela.
  `tutorial: false` só se não há nada a tocar.

### Exercícios

- Sempre que possível **na cena** (marcar, classificar, arrastar, ajustar), não só alternativas.
- `atividade` > `questao`. Toda atividade: enunciado que conta a situação, 1–3 `dicas`
  (da sutil à direta), `explicacao` com o porquê.
- Distratores plausíveis. Em `escrever`/`completar`, liste **todas** as respostas certas
  razoáveis (quem acerta nunca é marcado errado).
- Retornos em linguagem do dia a dia, sem figura de linguagem — leia em voz alta.

### Tutorial e retorno ensinam

Fale como instrutor sentado ao lado: conte a situação com os dados da cena, diga o que
observar e **por quê**, mostre a consequência. "Toque aqui" sozinho é proibido. Inclua um
exemplo resolvido nos exercícios; o último passo diz como seguir sozinha.

---

## Fase 4 — Voz (narração falada, voz Antonio)

Toda cena em passos é **falada**. Escreva o `texto:` de cada passo **para ser dito em voz alta**:

- Frase completa com sujeito, verbo e artigo ("O Marcos clica no link", nunca "Marcos clica.").
- Quem faz o quê, **por quê** e **o que isso causa**. 2–3 frases, 25–45 palavras.
- Diga o que a coisa faz, não leia a tela. **Sem** aspas citando rótulos, parênteses ou
  símbolos (→, ≠, =, /, ×).
- Uma comparação com o dia a dia por cena (carteiro, montinhos, pilha de notas).
- Termo técnico explicado na primeira vez em cada cena.
- Fiel à cena: mesmos nomes e números do passo, sem inventar passo.
- Sigla lida errado → acrescente em `SIGLAS` de `web/scripts/narracao/pronuncia.mjs`.

**Gerar os áudios** (siga `web/scripts/narracao/LEIAME.md`):

1. Raiz: `dotnet run --project tools/conteudo -- exportar-visuais`
2. `web/`: `npm run narracao:coletar` + galeria `npx ng serve --port 4310 --ssl=false` →
   `http://localhost:4310/dev/narracoes` → **Coletar**.
3. `npm run narracao:gerar`; conferir com `npm run narracao:situacao`.
4. Ouvir algumas cenas em `/dev/narracoes?cena=N`.
5. Versionar `public/narracao/`, `scripts/narracao/falas.json` e `gerado.json`.

A tela só está pronta **com a voz**.

## Vídeo

- Preferência é **cena animada** (`td-vz-passos` com voz), não vídeo gravado: ela usa os dados
  do curso, é narrada e fica no padrão visual.
- `tipo: video` só quando há gravação real que a cena não substitui (ex.: um procedimento
  físico). Só link YouTube/Vimeo, nunca arquivo; `minimoAssistido` definido; texto abaixo
  explicando o que observar. Vídeo **não conta** como tela visual nem substitui exercício.

---

## Fase 5 — Curso, prova e formação

- `curso.yaml`: id = pasta (minúsculas, hífen; **nunca mude id publicado**), título
  `"Assunto · Nível N: Nome"` entre aspas, descrição começando por "Para quem…",
  `duracaoMinutos` honesto (1–4 min por tela), competências existentes em `competencias.yaml`.
- `avaliacao.yaml` obrigatória: tópicos apontando para módulos, uma `correta` por questão,
  sem `explicacao`, banco ≈ 2× `questoesPorTentativa`.
- Entra numa trilha (`trilhas/<id>.yaml`, ordem = ordem dos níveis); na UI "Trilha" é
  **Formação**. Nunca uma trilha por nível.
- Markdown sem HTML; mídia em `midia/` (sem SVG), toda mídia usada.

---

## Fase 6 — Pronto? (Definição de pronto — não pule)

1. **Validador e exportação**: `dotnet run --project tools/conteudo -- validar` sem erros, depois
   `dotnet run --project tools/conteudo -- exportar` (o site lê `web/public/conteudo/`).
2. **Testes do front** dos componentes novos (incluindo `guias.spec.ts`).
3. **Galeria lado a lado**: abra cada cena nova em `/dev/visuais` **junto de**
   `sql-servidor` e `planilha-conflito`. Mais simples/apagada/vazia → volta para a Fase 2.
4. **Revisão no player**, desktop **e** 375 px, claro **e** escuro, modo visual **e** leitura:
   - percorra todas as etapas de cada cena procurando conteúdo cortado;
   - tutorial abre sozinho e "Como fazer" revê;
   - faixa "Sua vez" aparece e o botão pulsa;
   - Continuar fica travado até terminar o exercício;
   - cada exercício errando e acertando; respostas aceitas cobrem as formas certas;
   - play fala cada passo com a voz e só avança ao fim da fala.
5. **Leia cada cena como alguém que só fez as lições anteriores** (nenhum termo antes da hora).
6. Versione `conteudo/` e `web/public/conteudo/` juntos.

Só então diga que está pronto — e diga o que foi e o que não foi verificado.
