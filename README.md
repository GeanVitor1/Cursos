# Cursos

Plataforma pessoal de estudo. O site é estático (Angular) e guarda o progresso no próprio navegador; os cursos são escritos como texto em `conteudo/` e compilados para JSON.

## Estrutura

| Pasta | O que tem |
|---|---|
| `conteudo/` | Cursos em YAML + Markdown (`trilhas/<trilha>/cursos/<curso>/`), academias, competências e schemas. Regras de escrita em `conteudo/CLAUDE.md`. |
| `tools/conteudo/` | CLI em .NET que valida o conteúdo e exporta o JSON que o site lê. |
| `web/` | Front em Angular. A "API" roda dentro do navegador (`web/src/app/core/local/`) e salva tudo no `localStorage`. |
| `docs/conteudo/` | Guia do formato de conteúdo. |

## Comandos

Validar o conteúdo:

```powershell
dotnet run --project tools/conteudo -- validar
```

Exportar para o site (gera `web/public/conteudo/`):

```powershell
dotnet run --project tools/conteudo -- exportar
```

Rodar o site em desenvolvimento (http://localhost:4300):

```powershell
npm start --prefix web -- --port 4300
```

Testes e lint:

```powershell
npm run test:ci --prefix web
```

```powershell
npm run lint --prefix web
```

## Criar um curso

Use a skill `criar-curso` (`.claude/skills/criar-curso/SKILL.md`) ou siga `conteudo/CLAUDE.md`. Depois de escrever, rode `validar` e `exportar` e confira no site.

## Progresso

Fica no navegador (chave `cursos.estado.v1`). Em **Perfil** dá para baixar o estudo em JSON e carregar em outro aparelho.

## Publicação

O `vercel.json` na raiz compila `web/` e publica `web/dist/browser`. O JSON de `web/public/conteudo/` vai versionado, então exporte antes de publicar.

A versão antiga do projeto (site em JavaScript puro, com todos os cursos) está na branch `versao-antiga`.
