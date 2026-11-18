interface Window {
  dataLayer?: Array<Record<string, unknown>>;
  webkitAudioContext?: typeof AudioContext;
  SpeechRecognition?: new () => SpeechRecognition;
  webkitSpeechRecognition?: new () => SpeechRecognition;
}

interface WindowEventMap {
  'centronea:catalog-version-changed': CustomEvent<import('./catalog.js').CatalogVersionChange>;
}

interface Navigator {
  getUserMedia?: (constraints: MediaStreamConstraints, success: (stream: MediaStream) => void, failure: (error: unknown) => void) => void;
  webkitGetUserMedia?: (constraints: MediaStreamConstraints, success: (stream: MediaStream) => void, failure: (error: unknown) => void) => void;
  mozGetUserMedia?: (constraints: MediaStreamConstraints, success: (stream: MediaStream) => void, failure: (error: unknown) => void) => void;
}

declare module '*.webp' {
  const url: string;
  export default url;
}

declare module '*.css';
