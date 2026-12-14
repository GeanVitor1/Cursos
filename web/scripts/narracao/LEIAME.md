# Narração por voz das cenas

Toda cena em passos (`td-vz-passos`) é **falada** em vez de escrita: no play, a voz conta cada passo e a cena avança
quando a fala termina. O texto continua no leitor de tela e volta a aparecer quando a pessoa desliga a voz (botão de
som na barra da cena) ou quando a fala ainda não tem áudio.

- Voz: **Antonio** (`pt-BR-AntonioNeural`, neural da Microsoft), tom e velocidade originais, a mesma para todos os
  cursos. Configuração no topo de `gerar.mjs`, em `VOZ`.
- Texto: a narração segue a regra "Narração didática" de `conteudo/CLAUDE.md` (conta a história e explica).
- Pronúncia: `pronuncia.mjs` reescreve só o que a voz ouve (siglas letra por letra, endereços com "ponto" e "traço",
  SQL em minúsculas, símbolos), sem mudar a legenda. Sigla lida errado? Acrescente em `SIGLAS`.
- Áudios: `web/public/narracao/<chave>.mp3` + `indice.json` (vão junto com o front, sem banco e sem importação).
- Chave: SHA-256 do texto da fala (normalizado). Mudou o texto, a fala fica sem áudio até gerar de novo; nada toca
  errado. Por isso não há migração de banco: o conteúdo dos cursos não muda.
- `gerado.json` guarda o que cada áudio fala de fato (texto convertido + voz): mudou o dicionário ou a `VOZ`, o
  `gerar` refaz só as falas afetadas.

## Instalar (uma vez por máquina)

- ffmpeg: `winget install Gyan.FFmpeg`.
- **Azure (oficial, gratuito):** crie um recurso **Speech** no plano **Free (F0)** (500 mil caracteres por mês; todos
  os cursos somam cerca de 125 mil) e defina `AZURE_SPEECH_KEY` e `AZURE_SPEECH_REGION` (ex.: `brazilsouth`) nas
  variáveis de ambiente do usuário.
- Sem a chave, o gerador usa o edge-tts (a mesma voz, pelo serviço de leitura do Edge), bom para testar:
  `py -3.12 -m venv "$env:LOCALAPPDATApiperenv"` e `& "$env:LOCALAPPDATApiperenvScriptspython.exe" -m pip install edge-tts`
  (outro caminho: variável `EDGE_TTS`).

## Gerar os áudios (depois de criar ou mudar cenas)

1. Exportar as cenas de todos os cursos (na raiz do repositório):

   ```powershell
   dotnet run --project tools/conteudo -- exportar-visuais
   ```

2. Juntar as falas: em `web/`, rode `npm run narracao:coletar` (fica esperando), suba a galeria
   (`npx ng serve --port 4310 --ssl=false`), abra `http://localhost:4310/dev/narracoes` e toque em **Coletar**. A página
   passa por todas as cenas, todos os passos e todas as variações e envia as falas para `falas.json`.
   (Parte das falas é calculada pelo componente, por isso a coleta roda num navegador de verdade.)

3. Gerar o que falta: `npm run narracao:gerar` (as ~1200 falas levam uns 15 minutos; só gera o que é novo ou mudou).
   `npm run narracao:situacao` mostra quantas falas têm áudio e quais áudios sobraram (texto mudou ou cena saiu).

4. Ouça algumas cenas (`http://localhost:4310/dev/narracoes?cena=N`) e faça o commit de `public/narracao/`,
   `scripts/narracao/falas.json` e `scripts/narracao/gerado.json`.

Para testar a voz com um texto avulso: `node scripts/narracao/gerar.mjs amostra "Seu texto"` (gera
`scripts/narracao/.trabalho/amostra.mp3` e mostra o texto como a voz o lê).
