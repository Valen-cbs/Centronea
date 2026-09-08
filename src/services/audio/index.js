/**
 * Módulo de Audio y Transcripción de Centronea (SOLID / GRASP).
 * 
 * Exporta servicios desacoplados para captura de micrófono y transcripción con IA.
 */
export { AudioRecorder } from './audioRecorder.js';
export {
  RemoteAITranscriptionStrategy,
  WebSpeechTranscriptionStrategy,
  HybridTranscriptionStrategy,
  defaultTranscriptionService,
  remoteAITranscriptionService,
  blobToBase64,
} from './transcriptionService.js';
export {
  SpeechSpeaker,
  defaultSpeechSpeaker,
  findBestVoice,
} from './speechSpeaker.js';
export {
  cleanTextForSpeech,
  formatSpokenNumber,
} from './speechCleaner.js';
export { neuralSpeechPlayer } from './neuralSpeechPlayer.js';
export { VoiceActivityDetector } from './voiceActivityDetector.js';

