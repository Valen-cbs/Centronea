import { useCallback, useEffect, useRef, useState } from 'react';

type VoiceMeter = { context: AudioContext; source: MediaStreamAudioSourceNode; frame: number; last: number };

/** El medidor posee su contexto y su frame; nunca modifica las pistas del grabador. */
export function useVoiceMeter(enabled: boolean) {
  const [audioLevel, setAudioLevel] = useState(0);
  const meterRef = useRef<VoiceMeter | null>(null);
  const stopMeter = useCallback(() => {
    const meter = meterRef.current;
    meterRef.current = null;
    if (meter) {
      cancelAnimationFrame(meter.frame);
      try { meter.source.disconnect(); } catch { /* Ya desconectado. */ }
      meter.context.close().catch(() => {});
    }
    setAudioLevel(0);
  }, []);

  const startMeter = useCallback((stream?: MediaStream | null) => {
    stopMeter();
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!enabled || !AudioContext || !stream?.getAudioTracks) return;
    let context: AudioContext | undefined;
    let source: MediaStreamAudioSourceNode | undefined;
    try {
      context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      source = context.createMediaStreamSource(stream);
      source.connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      const meter = { context, source, frame: 0, last: 0 };
      meterRef.current = meter;
      context.resume().catch(() => {});
      const sample = (time: number) => {
        if (meterRef.current !== meter) return;
        if (time - meter.last >= 80) {
          analyser.getByteTimeDomainData(samples);
          let energy = 0;
          for (const value of samples) energy += ((value - 128) / 128) ** 2;
          setAudioLevel(Math.min(1, Math.sqrt(energy / samples.length) * 6));
          meter.last = time;
        }
        meter.frame = requestAnimationFrame(sample);
      };
      meter.frame = requestAnimationFrame(sample);
    } catch {
      try { source?.disconnect(); } catch { /* El nodo pudo no conectarse. */ }
      context?.close().catch(() => {});
    }
  }, [enabled, stopMeter]);

  useEffect(() => stopMeter, [stopMeter]);
  return { audioLevel, startMeter, stopMeter };
}
