import { chatApi } from '../../lib/apiClient.js';
import { readTextStream } from '../textStream.js';

/** Transporta un turno Live sin conocer React, el micrófono ni el reproductor. */
export async function streamLiveConversation({ history, currentCarId = undefined, signal, onChunk,
  streamChat = chatApi.streamChat }) {
  const response = await streamChat({
    messages: history,
    sessionId: 'live-voice-session',
    mode: 'live',
    currentCarId,
    signal,
  });
  let text = '';
  for await (const chunk of readTextStream(response, signal)) {
    signal?.throwIfAborted();
    text += chunk;
    onChunk?.(chunk, text);
  }
  return { text, history: [...history, { role: 'assistant', content: text }] };
}

/** Coordina un turno de respuesta entre texto streaming y audio por oraciones. */
export async function runLiveAssistantTurn({ history, currentCarId = undefined, userText, signal, player,
  isActive, canResume, schedule, onState, onText, onHistory, onProcessing, onError,
  streamConversation = streamLiveConversation }) {
  const resume = () => { if (canResume()) onState('listening-requested'); };
  player.startStream({
    voice: 'es-AR-TomasNeural',
    onStart: () => { if (isActive()) onState('speaking'); },
    onEnd: () => {
      onProcessing(false);
      if (canResume()) schedule(resume, 120);
      else if (isActive()) onState('idle');
    },
    onError: (error) => {
      onProcessing(false);
      onError(error, 'playback');
      resume();
    },
  });

  const withUser = [...history, { role: 'user', content: userText }];
  onHistory(withUser);
  try {
    const result = await streamConversation({
      history: withUser,
      currentCarId,
      signal,
      onChunk: (chunk, fullText) => {
        if (!isActive()) return;
        player.feedChunk(chunk);
        onText(fullText);
      },
    });
    if (signal.aborted || !isActive()) {
      player.stop();
      onProcessing(false);
      return;
    }
    player.finishStream();
    onHistory(result.history);
  } catch (error) {
    player.stop();
    onProcessing(false);
    if (error?.name === 'AbortError' || signal.aborted || !isActive()) return;
    onError(error, 'request');
    schedule(resume, 2200);
  }
}
