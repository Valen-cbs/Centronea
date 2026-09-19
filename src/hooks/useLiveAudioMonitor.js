import { useCallback, useEffect } from 'react';

/** Sincroniza niveles de voz y VAD con el estado visible de la sesión. */
export function useLiveAudioMonitor({ capture, player, activeRef, stateRef,
  transcriptRef, onVolume, onSpeechStart, onSilence }) {
  useEffect(() => player.onVolume((volume) => {
    if (activeRef.current && stateRef.current === 'speaking') onVolume(volume);
  }), [activeRef, onVolume, player, stateRef]);

  const stopMicAnalysis = useCallback(() => {
    try { capture.detector.stop(); } catch { /* El detector puede no haberse iniciado. */ }
  }, [capture]);

  const startMicAnalysis = useCallback((stream) => {
    if (!activeRef.current || stateRef.current !== 'listening') return;
    capture.detector.start({
      stream,
      audioCtx: player.getAudioContext(),
      onVolume: (volume) => { if (activeRef.current) onVolume(volume); },
      onSpeechStart: () => { if (activeRef.current) onSpeechStart?.(); },
      onSilenceDetected: (transcript) => {
        if (activeRef.current) onSilence(transcript || transcriptRef.current);
      },
      getTranscript: () => transcriptRef.current,
    });
  }, [activeRef, capture.detector, onSilence, onSpeechStart, onVolume, player, stateRef, transcriptRef]);

  return { startMicAnalysis, stopMicAnalysis };
}
