// Average over each 16 kHz sample interval and emit 40 ms of little-endian PCM per message.
class Microphone extends AudioWorkletProcessor {
  interval = sampleRate / 16000;
  remaining = this.interval;
  sum = 0;
  offset = 0;
  chunk = new DataView(new ArrayBuffer(1280));

  process(inputs) {
    for (const sample of inputs[0]?.[0] ?? []) {
      const consumed = Math.min(1, this.remaining);
      this.sum += sample * consumed;
      this.remaining -= consumed;
      if (this.remaining > 1e-8) continue;
      const value = Math.max(-1, Math.min(1, this.sum / this.interval));
      this.chunk.setInt16(this.offset, value * (value < 0 ? 32768 : 32767), true);
      this.offset += 2;
      if (this.offset === this.chunk.byteLength) {
        this.port.postMessage(this.chunk.buffer, [this.chunk.buffer]);
        this.chunk = new DataView(new ArrayBuffer(1280));
        this.offset = 0;
      }
      const carry = 1 - consumed;
      this.remaining = this.interval - carry;
      this.sum = sample * carry;
    }
    return true;
  }
}
registerProcessor('torto-microphone', Microphone);
