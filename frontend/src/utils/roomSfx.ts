/**
 * Tiny browser-synthesised sound effects for cozy room interactions.
 * No audio assets needed — a short soft two-syllable whimper when petting the pet bed.
 */
let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx || sharedCtx.state === 'closed') {
    sharedCtx = new Ctor();
  }
  return sharedCtx;
}

/** Soft, low-volume puppy-like "嘤" whimper; safely ignored when audio is unavailable. */
export function playPetWhimper(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime + 0.01;

    const notes = [
      { t: 0, f0: 720, f1: 560, dur: 0.3, gain: 0.05 },
      { t: 0.24, f0: 620, f1: 455, dur: 0.4, gain: 0.042 },
    ];

    for (const n of notes) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.f0, now + n.t);
      osc.frequency.exponentialRampToValueAtTime(n.f1, now + n.t + n.dur);

      // Gentle 7Hz vibrato makes the sine feel like a small breathy whimper, not a beep
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 7.2;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 16;
      lfo.connect(lfoDepth);
      lfoDepth.connect(osc.frequency);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now + n.t);
      gain.gain.exponentialRampToValueAtTime(n.gain, now + n.t + 0.055);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.03);
      lfo.start(now + n.t);
      lfo.stop(now + n.t + n.dur + 0.03);
    }
  } catch {
    // Sound is a nice-to-have; never block the interaction
  }
}
