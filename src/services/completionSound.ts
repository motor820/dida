let audioContext: AudioContext | undefined;
let audioReady: Promise<void> | undefined;

export function prepareCompletionSound() {
  try {
    audioContext ??= new AudioContext();
    if (audioContext.state !== 'running') {
      audioReady = audioContext.resume().catch(() => {});
    }
  } catch {
    // Audio availability must not affect task completion.
  }
}

export async function playCompletionSound() {
  const context = audioContext;
  if (context && context.state !== 'running') await audioReady;
  if (!context || context.state !== 'running') return;

  try {
    const start = context.currentTime;
    // A short ascending major third with a soft attack and a quick fade.
    for (const [frequency, delay, volume] of [[659.25, 0, 0.09], [830.61, 0.075, 0.065]]) {
      const note = context.createOscillator();
      const envelope = context.createGain();
      const onset = start + delay;

      note.type = 'sine';
      note.frequency.value = frequency;
      envelope.gain.setValueAtTime(0, onset);
      envelope.gain.linearRampToValueAtTime(volume, onset + 0.012);
      envelope.gain.exponentialRampToValueAtTime(0.001, onset + 0.18);
      envelope.gain.linearRampToValueAtTime(0, onset + 0.19);
      note.connect(envelope).connect(context.destination);
      note.onended = () => {
        note.disconnect();
        envelope.disconnect();
      };
      note.start(onset);
      note.stop(onset + 0.19);
    }
  } catch {
    // Playback is best effort when the device's audio output is unavailable.
  }
}
