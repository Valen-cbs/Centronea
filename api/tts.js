import nodeCrypto from 'node:crypto';
if (typeof globalThis.crypto === 'undefined') {
  globalThis.crypto = nodeCrypto;
}
if (typeof global !== 'undefined' && typeof global.crypto === 'undefined') {
  global.crypto = nodeCrypto;
}

import { createRouter } from './_lib/apiHandler.js';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { cleanTextForSpeech } from '../src/services/audio/speechCleaner.js';


async function handleTTS(req, res) {
  const rawText = req.method === 'POST' ? req.body?.text : req.query?.text;
  const voice = (req.query?.voice || req.body?.voice || 'es-AR-TomasNeural').trim();

  const cleanedText = cleanTextForSpeech(rawText || 'Hola, soy CentroAI.');

  if (!cleanedText) {
    return res.status(400).json({ error: 'El texto a sintetizar es requerido.' });
  }

  const rate = (req.query?.rate || req.body?.rate || '+4%').trim();

  // 1. Intentar con Microsoft Azure Neural TTS con streaming HTTP de baja latencia
  try {
    const tts = new MsEdgeTTS();
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(cleanedText, { rate });

    await new Promise((resolve, reject) => {
      let started = false;

      audioStream.on('data', (chunk) => {
        if (!started) {
          started = true;
          res.setHeader('Content-Type', 'audio/mpeg');
          res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
          res.setHeader('X-TTS-Voice', voice);
          res.setHeader('X-Accel-Buffering', 'no');
          res.statusCode = 200;
          if (typeof res.flushHeaders === 'function') {
            res.flushHeaders();
          }
        }
        res.write(chunk);
      });

      audioStream.on('end', () => {
        if (started) {
          res.end();
          resolve();
        } else {
          reject(new Error('Audio stream ended without emitting data'));
        }
      });

      audioStream.on('error', (err) => {
        if (!started) {
          reject(err);
        } else {
          console.warn('[TTS API] Error durante el streaming:', err.message);
          res.end();
          resolve();
        }
      });

      res.on?.('close', () => {
        if (!res.writableEnded) {
          try {
            audioStream.destroy?.();
          } catch (_) {}
        }
      });
    });

    return;
  } catch (edgeError) {
    if (res.headersSent) {
      console.warn('[TTS API] Error posterior a headers en Edge TTS:', edgeError.message);
      return res.end();
    }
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
