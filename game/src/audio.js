// audio.js — the garden's voice, synthesized with WebAudio: soft steps on
// stone, a brass chime for keys, a low toll for the Moon Gate, and a cold
// shiver when a wisp is close. No audio files, nothing to download.

let context = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!context) {
    if (typeof window === 'undefined') return null;
    const Factory = window.AudioContext || window.webkitAudioContext;
    if (!Factory) return null;
    context = new Factory();
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

function tone({ freq, end = freq, type = 'sine', seconds = 0.18, gain = 0.08, delay = 0 }) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, end), start + seconds);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.05);
}

export const sounds = {
  step() { tone({ freq: 190, end: 130, type: 'triangle', seconds: 0.07, gain: 0.018 }); },
  bump() { tone({ freq: 96, end: 70, type: 'triangle', seconds: 0.1, gain: 0.05 }); },
  chalk() { tone({ freq: 1400, end: 900, type: 'sawtooth', seconds: 0.06, gain: 0.012 }); },
  key() {
    tone({ freq: 880, seconds: 0.22, gain: 0.07 });
    tone({ freq: 1318, seconds: 0.3, gain: 0.06, delay: 0.09 });
    tone({ freq: 1760, seconds: 0.36, gain: 0.045, delay: 0.18 });
  },
  jar() {
    tone({ freq: 660, end: 990, seconds: 0.25, gain: 0.05 });
    tone({ freq: 990, end: 1320, seconds: 0.3, gain: 0.04, delay: 0.1 });
  },
  thorn() { tone({ freq: 420, end: 180, type: 'sawtooth', seconds: 0.16, gain: 0.04 }); },
  caught() {
    tone({ freq: 520, end: 110, type: 'sawtooth', seconds: 0.5, gain: 0.07 });
    tone({ freq: 261, end: 82, type: 'triangle', seconds: 0.55, gain: 0.07, delay: 0.05 });
  },
  hint() { tone({ freq: 523, end: 784, seconds: 0.3, gain: 0.05 }); },
  gateLocked() { tone({ freq: 174, end: 146, type: 'square', seconds: 0.16, gain: 0.035 }); },
  gateOpen() {
    tone({ freq: 392, seconds: 0.5, gain: 0.07 });
    tone({ freq: 587, seconds: 0.55, gain: 0.06, delay: 0.12 });
    tone({ freq: 784, seconds: 0.7, gain: 0.06, delay: 0.24 });
  },
  clear() {
    [523, 659, 784, 1046].forEach((freq, i) =>
      tone({ freq, seconds: 0.42, gain: 0.06, delay: i * 0.13 }));
  },
  click() { tone({ freq: 740, end: 620, seconds: 0.06, gain: 0.03 }); },
};
