/* global AudioWorkletProcessor, registerProcessor, sampleRate */
class DictationPcm extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Int16Array(2048);
    this.position = 0;
    this.phase = 0;
    this.sum = 0;
    this.count = 0;
  }
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    for (const sample of channel) {
      this.sum += sample;
      this.count++;
      this.phase += Math.min(16000, sampleRate);
      if (this.phase < sampleRate) continue;
      this.phase -= sampleRate;
      this.block[this.position++] = Math.round(Math.max(-1, Math.min(1, this.sum / this.count)) * 32767);
      this.sum = 0;
      this.count = 0;
      if (this.position === this.block.length) {
        this.port.postMessage(this.block, [this.block.buffer]);
        this.block = new Int16Array(2048);
        this.position = 0;
      }
    }
    return true;
  }
}
registerProcessor('dictation-pcm', DictationPcm);
