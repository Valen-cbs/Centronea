import nodeCrypto from 'node:crypto';
if (typeof globalThis.crypto === 'undefined') {
  globalThis.crypto = nodeCrypto;
}
if (typeof global !== 'undefined' && typeof global.crypto === 'undefined') {
  global.crypto = nodeCrypto;
}

import { createRouter } from './_lib/apiHandler.js';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

// Regex para limpiar markdown, emojis y caracteres no pronunciables
const EMOJI_REGEX = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1FA00}-\u{1FAFF}\u{1F000}-\u{1F02F}\u{1F0A0}-\u{1F0FF}]/gu;
const MARKDOWN_LINK_REGEX = /\[([^\]]+)\]\([^)]+\)/g;
const URL_REGEX = /https?:\/\/\S+/gi;
const XML_TAGS_REGEX = /<[^>]+>/g;
const BULLET_REGEX = /^[ \t]*[-*•][ \t]+/gm;

function cleanTextForSpeech(text) {
  if (!text) return '';
  let cleaned = text;

  // Enlaces y URLs
  cleaned = cleaned.replace(MARKDOWN_LINK_REGEX, '$1');
  cleaned = cleaned.replace(URL_REGEX, '');
  cleaned = cleaned.replace(XML_TAGS_REGEX, '');

  // Markdown de estilo
  cleaned = cleaned.replace(/\*{1,3}([^*]+)\*{1,3}/g, '$1');
  cleaned = cleaned.replace(/_{1,3}([^_]+)_{1,3}/g, '$1');
  cleaned = cleaned.replace(/^#{1,6}\s+/gm, '');
  cleaned = cleaned.replace(BULLET_REGEX, '');

  // Emojis
  cleaned = cleaned.replace(EMOJI_REGEX, '');

  // Precios y monedas en español rioplatense
  cleaned = cleaned.replace(/USD\s*(\d{1,3}(?:\.\d{3})+|\d+)/gi, '$1 dólares');
  cleaned = cleaned.replace(/(?:ARS\s*)?\$(\d{1,3}(?:\.\d{3})+|\d+)/gi, '$1 pesos');
  cleaned = cleaned.replace(/(\d+)\s*km\b/gi, '$1 kilómetros');
  cleaned = cleaned.replace(/\b0\s*km\b/gi, 'cero kilómetro');
  cleaned = cleaned.replace(/\bDNI\b/gi, 'de ene i');

  cleaned = cleaned.replace(/\n+/g, '. ');
  cleaned = cleaned.replace(/\s+/g, ' ').trim();

  return cleaned;
}

async function handleTTS(req, res) {
  const rawText = req.method === 'POST' ? req.body?.text : req.query?.text;
  const voice = (req.query?.voice || req.body?.voice || 'es-AR-TomasNeural').trim();

  const cleanedText = cleanTextForSpeech(rawText || 'Hola, soy CentroAI.');

  if (!cleanedText) {
    return res.status(400).json({ error: 'El texto a sintetizar es requerido.' });
  }

  const rate = (req.query?.rate || req.body?.rate || '+10%').trim();

  // 1. Intentar con Microsoft Azure Neural TTS (Tomas - Español Argentina)
  try {
    const tts = new MsEdgeTTS();
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(cleanedText, { rate });

    const chunks = [];
    audioStream.on('data', (chunk) => chunks.push(chunk));

    await new Promise((resolve, reject) => {
      audioStream.on('end', resolve);
      audioStream.on('error', reject);
    });

    const buffer = Buffer.concat(chunks);

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', buffer.length);
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    res.setHeader('X-TTS-Voice', voice);
    res.statusCode = 200;
    return res.end(buffer);
  } catch (edgeError) {
    console.warn('[TTS API] Azure Edge TTS falló, usando fallback Google TTS:', edgeError.message);
  }

  // 2. Fallback de alta disponibilidad con Google TTS
  try {
    const fallbackUrl = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(
      cleanedText.slice(0, 200)
    )}&tl=es&client=tw-ob`;

    const response = await fetch(fallbackUrl);
    if (!response.ok) {
      throw new Error(`Google TTS respondió con status ${response.status}`);
    }

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-TTS-Voice', 'google-fallback');

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    if (res.send) {
      return res.status(200).send(buffer);
    }
    res.statusCode = 200;
    return res.end(buffer);
  } catch (fallbackError) {
    console.error('[TTS API Error] Ambos proveedores fallaron:', fallbackError);
    return res.status(500).json({ error: 'No se pudo generar el audio de voz.' });
  }
}

export default createRouter({
  GET: handleTTS,
  POST: handleTTS,
});
