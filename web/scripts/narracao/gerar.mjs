#!/usr/bin/env node
// Narração por voz das cenas (td-vz-passos). Leia web/scripts/narracao/LEIAME.md.
//
//   node web/scripts/narracao/gerar.mjs coletar          espera as falas que /dev/narracoes envia e grava falas.json
//   node web/scripts/narracao/gerar.mjs gerar            gera os áudios que faltam (voz Antonio, neural da Microsoft)
//   node web/scripts/narracao/gerar.mjs gerar --tudo     gera de novo todas as falas
//   node web/scripts/narracao/gerar.mjs amostra "texto"  gera uma fala avulsa em .trabalho/amostra.mp3
//   node web/scripts/narracao/gerar.mjs situacao         quantas falas têm áudio, quantas faltam, quais sobraram
//
// Com AZURE_SPEECH_KEY e AZURE_SPEECH_REGION (recurso Speech, plano gratuito F0), usa o Azure (o oficial).
// Sem elas, usa o edge-tts (a mesma voz, pelo serviço de leitura do Edge), bom para testar.
// Precisa do ffmpeg (FFMPEG aponta outro caminho) e, para o edge-tts, do EDGE_TTS (padrão: venv em %LOCALAPPDATA%\piper).

import { execFile, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { paraFala } from './pronuncia.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const WEB = join(AQUI, '..', '..');
const PASTA_AUDIO = join(WEB, 'public', 'narracao');
const INDICE = join(PASTA_AUDIO, 'indice.json');
const FALAS = join(AQUI, 'falas.json');
/** O que foi falado em cada áudio (texto convertido + voz): mudou a pronúncia ou a voz, a fala é gerada de novo. */
const GERADO = join(AQUI, 'gerado.json');
const TRABALHO = join(AQUI, '.trabalho');
const PORTA_COLETA = 4399;
const executar = promisify(execFile);

/** A voz escolhida: Antonio (pt-BR, neural da Microsoft), tom e velocidade originais. */
const VOZ = {
  nome: 'Antonio (pt-BR-AntonioNeural)',
  id: 'pt-BR-AntonioNeural',
  // Acabamento: tira o silêncio do começo e do fim (a pausa entre passos é do player) e iguala o volume.
  acabamento:
    'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse',
  // Volume em duas passadas, linear: mede a fala inteira e aplica um ganho só. O loudnorm de uma passada
  // ajusta o volume dentro da frase e faz o som "respirar"; isso deixava a voz mais artificial.
  volume: 'loudnorm=I=-16:TP=-1.5:LRA=11',
  // 128 kbps: o bruto do edge-tts já vem comprimido (48 kbps); recomprimir em taxa baixa somava perdas.
  kbps: 128,
  simultaneas: 4,
};

const AZURE = process.env.AZURE_SPEECH_KEY && process.env.AZURE_SPEECH_REGION;

// ---------------------------------------------------------------- chave (igual a web/.../comum/narracao.ts)

export function normalizarFala(texto) {
  return String(texto ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
}

export function chaveDaFala(texto) {
  return createHash('sha256').update(normalizarFala(texto), 'utf8').digest('hex').slice(0, 20);
}

/** Assinatura do que a voz diz numa fala: texto convertido para a fala + configuração da voz. */
function assinatura(texto) {
  return createHash('sha256').update(JSON.stringify([paraFala(texto), VOZ.id, VOZ.acabamento, VOZ.volume, 'linear', VOZ.kbps])).digest('hex').slice(0, 16);
}

// ---------------------------------------------------------------- comandos

function coletar() {
  const servidor = createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') return res.writeHead(204).end();
    if (req.method !== 'POST' || req.url !== '/falas') return res.writeHead(404).end();
    let corpo = '';
    req.on('data', (c) => (corpo += c));
    req.on('end', () => {
      try {
        const falas = [...new Set((JSON.parse(corpo).falas ?? []).map(normalizarFala).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
        writeFileSync(FALAS, JSON.stringify(falas, null, 2) + '\n', 'utf8');
        res.writeHead(200).end('ok');
        console.log(`${falas.length} fala(s) gravadas em ${FALAS}`);
        situacao();
        servidor.close();
      } catch (e) {
        res.writeHead(400).end(String(e));
      }
    });
  });
  servidor.listen(PORTA_COLETA, () =>
    console.log(`Esperando as falas em http://localhost:${PORTA_COLETA}/falas. Abra http://localhost:4310/dev/narracoes e toque em Coletar.`),
  );
}

function pendentes(falas, tudo) {
  const indice = lerIndice();
  const gerado = lerGerado();
  return falas.filter((f) => {
    const c = chaveDaFala(f);
    return tudo || !indice.falas[c] || gerado[c] !== assinatura(f);
  });
}

function situacao() {
  const falas = lerFalas();
  const indice = lerIndice();
  const chaves = new Set(falas.map(chaveDaFala));
  const faltam = pendentes(falas, false);
  const sobras = Object.keys(indice.falas).filter((c) => !chaves.has(c));
  const segundos = Object.values(indice.falas).reduce((s, d) => s + (Number(d) || 0), 0);
  const caracteres = faltam.reduce((s, f) => s + paraFala(f).length, 0);
  console.log(`${falas.length} fala(s) nas cenas · ${falas.length - faltam.length} com áudio da voz ${VOZ.nome} · ${faltam.length} para gerar (${caracteres} caracteres)`);
  console.log(`Áudio gravado: ${(segundos / 60).toFixed(1)} min. Gerando por: ${AZURE ? 'Azure' : 'edge-tts (sem AZURE_SPEECH_KEY)'}.`);
  if (sobras.length) {
    console.log(`${sobras.length} áudio(s) de falas que não existem mais (texto mudou ou cena saiu). Podem ser apagados de public/narracao/:`);
    for (const c of sobras.slice(0, 20)) console.log(`  ${c}.mp3`);
    if (sobras.length > 20) console.log(`  … e mais ${sobras.length - 20}`);
  }
}

async function gerar() {
  exigirFerramentas();
  const falas = pendentes(lerFalas(), Boolean(opcoes.tudo));
  if (!falas.length) return console.log(`Todas as falas já têm áudio da voz ${VOZ.nome}.`);
  console.log(`Gerando ${falas.length} fala(s) com a voz ${VOZ.nome}, por ${AZURE ? 'Azure' : 'edge-tts'}…`);
  mkdirSync(join(TRABALHO, 'bruto'), { recursive: true });
  mkdirSync(PASTA_AUDIO, { recursive: true });
  const indice = lerIndice();
  const gerado = lerGerado();
  let feitas = 0;
  const erros = [];
  const fila = [...falas];
  const trabalhador = async () => {
    for (let f = fila.shift(); f !== undefined; f = fila.shift()) {
      const c = chaveDaFala(f);
      try {
        indice.falas[c] = await falar(paraFala(f), join(TRABALHO, 'bruto', `${c}.mp3`), join(PASTA_AUDIO, `${c}.mp3`));
        gerado[c] = assinatura(f);
      } catch (e) {
        erros.push(`${c}: ${String(e.message ?? e).slice(0, 200)}`);
      }
      if (++feitas % 50 === 0 || feitas === falas.length) {
        gravarIndice(indice);
        gravarGerado(gerado);
        console.log(`  ${feitas}/${falas.length}`);
      }
    }
  };
  await Promise.all(Array.from({ length: VOZ.simultaneas }, trabalhador));
  gravarIndice(indice);
  gravarGerado(gerado);
  if (erros.length) console.log(`${erros.length} fala(s) falharam (rode "gerar" de novo para tentar só elas):\n  ${erros.slice(0, 10).join('\n  ')}`);
  situacao();
}

async function amostra(texto) {
  if (!texto) throw new Error('Informe o texto: gerar.mjs amostra "Seu texto"');
  exigirFerramentas();
  mkdirSync(TRABALHO, { recursive: true });
  console.log(`Fala: ${paraFala(texto)}`);
  const mp3 = join(TRABALHO, 'amostra.mp3');
  await falar(paraFala(texto), join(TRABALHO, 'amostra-bruta.mp3'), mp3);
  console.log(`Amostra em ${mp3}`);
}

// ---------------------------------------------------------------- voz

/** Sintetiza o texto, aplica o acabamento e grava o mp3 final. Devolve a duração em segundos. */
async function falar(texto, bruto, saida) {
  for (let tentativa = 1; ; tentativa++) {
    try {
      if (AZURE) await sintetizarAzure(texto, bruto);
      else await executar(edgeTts(), ['--voice', VOZ.id, '--text', texto, '--write-media', bruto]);
      break;
    } catch (e) {
      if (tentativa >= 4) throw e;
      await new Promise((r) => setTimeout(r, 1500 * tentativa));
    }
  }
  rodarFfmpeg(['-i', bruto, '-af', `${VOZ.acabamento},${volumeLinear(bruto)}`, '-ac', '1', '-ar', '24000', '-codec:a', 'libmp3lame', '-b:a', `${VOZ.kbps}k`, saida]);
  return duracao(saida);
}

/** Primeira passada do loudnorm: mede o volume da fala e devolve o filtro que aplica um ganho único (linear). */
function volumeLinear(bruto) {
  const r = spawnSync(ffmpeg(), ['-hide_banner', '-i', bruto, '-af', `${VOZ.acabamento},${VOZ.volume}:print_format=json`, '-f', 'null', '-']);
  const json = r.stderr.toString().match(/\{[^{}]*"input_i"[^{}]*\}/);
  if (!json) return VOZ.volume;
  const m = JSON.parse(json[0]);
  return `${VOZ.volume}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
}

async function sintetizarAzure(texto, saida) {
  const escapado = texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const ssml = `<speak version="1.0" xml:lang="pt-BR"><voice name="${VOZ.id}">${escapado}</voice></speak>`;
  const r = await fetch(`https://${process.env.AZURE_SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': process.env.AZURE_SPEECH_KEY,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'audio-48khz-192kbitrate-mono-mp3',
      'User-Agent': 'treinamentos-narracao',
    },
    body: ssml,
  });
  if (r.status === 429) throw new Error('Azure: limite de chamadas por segundo (429)');
  if (!r.ok) throw new Error(`Azure ${r.status}: ${(await r.text()).slice(0, 200)}`);
  writeFileSync(saida, Buffer.from(await r.arrayBuffer()));
}

function edgeTts() {
  return process.env.EDGE_TTS || join(process.env.LOCALAPPDATA ?? '', 'piper', 'venv', 'Scripts', 'edge-tts.exe');
}

// ---------------------------------------------------------------- ffmpeg

function ffmpeg() {
  return process.env.FFMPEG || 'ffmpeg';
}

function exigirFerramentas() {
  if (spawnSync(ffmpeg(), ['-version']).status !== 0) {
    console.error('Não achei o ffmpeg. Instale com: winget install Gyan.FFmpeg (e abra um terminal novo), ou aponte a variável FFMPEG para o ffmpeg.exe.');
    process.exit(2);
  }
  if (!AZURE && !existsSync(edgeTts())) {
    console.error(`Sem AZURE_SPEECH_KEY/AZURE_SPEECH_REGION e sem o edge-tts (${edgeTts()}). Veja a instalação no LEIAME.md.`);
    process.exit(2);
  }
}

function rodarFfmpeg(args) {
  const r = spawnSync(ffmpeg(), ['-hide_banner', '-loglevel', 'error', '-y', ...args]);
  if (r.status !== 0) throw new Error(`ffmpeg: ${r.stderr?.toString().slice(0, 300)}`);
}

/** Duração de um mp3, em segundos (uma casa), lida pelo ffmpeg. */
function duracao(arquivo) {
  const r = spawnSync(ffmpeg(), ['-hide_banner', '-i', arquivo, '-f', 'null', '-']);
  const m = [...r.stderr.toString().matchAll(/time=(\d+):(\d+):([\d.]+)/g)].at(-1);
  return m ? Math.round((+m[1] * 3600 + +m[2] * 60 + +m[3]) * 10) / 10 : 0;
}

// ---------------------------------------------------------------- arquivos

function lerFalas() {
  if (!existsSync(FALAS)) {
    console.error(`Não achei ${FALAS}. Rode "gerar.mjs coletar" e a coleta em /dev/narracoes primeiro.`);
    process.exit(2);
  }
  return JSON.parse(readFileSync(FALAS, 'utf8'));
}

function lerIndice() {
  const base = { voz: VOZ.nome, falas: {} };
  if (!existsSync(INDICE)) return base;
  const i = JSON.parse(readFileSync(INDICE, 'utf8'));
  // Só vale o que tem o arquivo de áudio de verdade.
  const arquivos = new Set(existsSync(PASTA_AUDIO) ? readdirSync(PASTA_AUDIO) : []);
  return { ...base, falas: Object.fromEntries(Object.entries(i.falas ?? {}).filter(([c]) => arquivos.has(`${c}.mp3`))) };
}

function gravarIndice(indice) {
  mkdirSync(PASTA_AUDIO, { recursive: true });
  const falas = Object.fromEntries(Object.entries(indice.falas).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(INDICE, JSON.stringify({ voz: VOZ.nome, falas }, null, 1) + '\n', 'utf8');
}

function lerGerado() {
  return existsSync(GERADO) ? JSON.parse(readFileSync(GERADO, 'utf8')) : {};
}

function gravarGerado(gerado) {
  const ordenado = Object.fromEntries(Object.entries(gerado).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(GERADO, JSON.stringify(ordenado, null, 1) + '\n', 'utf8');
}

function lerOpcoes(args) {
  const o = { _: [] };
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) o[args[i].slice(2)] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
    else o._.push(args[i]);
  }
  return o;
}

// ---------------------------------------------------------------- comando escolhido

const [comando, ...resto] = process.argv.slice(2);
const opcoes = lerOpcoes(resto);

switch (comando) {
  case 'coletar':
    coletar();
    break;
  case 'gerar':
    await gerar();
    break;
  case 'amostra':
    await amostra(opcoes._.join(' '));
    break;
  case 'situacao':
    situacao();
    break;
  default:
    console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 13).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
    process.exit(comando ? 1 : 0);
}
