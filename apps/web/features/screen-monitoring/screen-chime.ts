/** Built-in chime; no media URL, remote lookup, recording or microphone. */
export class ScreenChime {
  private audio?: AudioContext;
  async play(soundId: string, volume: number) {
    // chime-soft is the shipped catalog entry. Never treat arbitrary IDs as URLs.
    if (soundId !== 'chime-soft' || volume <= 0 || typeof AudioContext === 'undefined') return;
    try {
      const audio = (this.audio ??= new AudioContext());
      if (audio.state !== 'running') {
        await audio.resume();
        // Stop/acknowledge can happen while a browser waits for audio activation.
        if (audio !== this.audio) return;
      }
      const oscillator = audio.createOscillator(),
        gain = audio.createGain(),
        at = audio.currentTime;
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(660, at);
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime((0.12 * Math.min(100, volume)) / 100, at + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.32);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
      oscillator.start(at);
      oscillator.stop(at + 0.33);
    } catch {
      /* Audio may be disabled by the browser; the visual alert remains independent. */
    }
  }
  stop() {
    if (this.audio) void this.audio.close().catch(() => undefined);
    this.audio = undefined;
  }
}
