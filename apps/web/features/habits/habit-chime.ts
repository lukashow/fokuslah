/** Built-in soft habit chime; no media URL, recording or microphone. */
export function playHabitChime(): void {
  if (typeof AudioContext === 'undefined') return;
  try {
    const audio = new AudioContext();
    void audio
      .resume()
      .then(() => {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        const at = audio.currentTime;
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(660, at);
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(0.08, at + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.32);
        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.onended = () => {
          oscillator.disconnect();
          gain.disconnect();
          void audio.close().catch(() => undefined);
        };
        oscillator.start(at);
        oscillator.stop(at + 0.33);
      })
      .catch(() => undefined);
  } catch {
    /* Audio may be disabled by the browser; the visual reminder remains. */
  }
}
