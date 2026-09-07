import { useState, useEffect, useRef, useCallback } from 'react';
import { defaultSpeechSpeaker } from '../services/audio/index.js';

const STORAGE_KEY = 'centronea_voice_reply_enabled';

/**
 * useSpeechSpeaker
 * Hook de React para reproducir las respuestas de CentroAI con voz ultra-realista.
 * Soporta Streaming en tiempo real por oraciones y corte instantáneo ante interrupción.
 */
export function useSpeechSpeaker({ speaker = defaultSpeechSpeaker } = {}) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceName, setVoiceName] = useState('');
  const [hasSupport, setHasSupport] = useState(false);

  // Preferencia del usuario: desactivado por defecto para el chat de texto tradicional.
  // La voz hablada queda dedicada para la experiencia CentroAI LIVE o si el usuario la enciende manualmente.
  const [isVoiceEnabled, setIsVoiceEnabled] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored !== null ? stored === 'true' : false;
    } catch {
      return false;
    }
  });

  const speakerRef = useRef(speaker);
  speakerRef.current = speaker;

  useEffect(() => {
    const s = speakerRef.current;
    if (!s) return;

    setHasSupport(s.isSupported());
    setIsSpeaking(s.isSpeaking);

    const unsubscribe = s.subscribe((state) => {
      setIsSpeaking(state.isSpeaking);
      if (state.voiceName) {
        setVoiceName(state.voiceName);
      }
    });

    return () => {
      unsubscribe();
      s.stop();
    };
  }, []);

  const toggleVoiceEnabled = useCallback(() => {
    setIsVoiceEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, String(next));
      } catch {}
      if (!next && speakerRef.current) {
        speakerRef.current.stop();
      }
      return next;
    });
  }, []);

  const startStreamingSpeech = useCallback(() => {
    if (!isVoiceEnabled || !speakerRef.current) return;
    speakerRef.current.startStream();
  }, [isVoiceEnabled]);

  const feedSpeechChunk = useCallback((chunk) => {
    if (!isVoiceEnabled || !speakerRef.current) return;
    speakerRef.current.feedChunk(chunk);
  }, [isVoiceEnabled]);

  const finishStreamingSpeech = useCallback(() => {
    if (!isVoiceEnabled || !speakerRef.current) return;
    speakerRef.current.finishStream();
  }, [isVoiceEnabled]);

  const speakText = useCallback((text) => {
    if (!isVoiceEnabled || !speakerRef.current) return;
    speakerRef.current.speakText(text);
  }, [isVoiceEnabled]);

  const stopSpeech = useCallback(() => {
    if (speakerRef.current) {
      speakerRef.current.stop();
    }
  }, []);

  return {
    isSpeaking,
    voiceName,
    hasSupport,
    isVoiceEnabled,
    setIsVoiceEnabled,
    toggleVoiceEnabled,
    startStreamingSpeech,
    feedSpeechChunk,
    finishStreamingSpeech,
    speakText,
    stopSpeech,
  };
}
