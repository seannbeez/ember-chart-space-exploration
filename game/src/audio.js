// audio.js — procedural Web Audio: thrust rumble, scan ping, discovery
// chime, landing thud, chain arpeggio. No files, no network. M toggles mute.

export function createAudio() {
  return { ctx: null, muted: false, thrustGain: null };
}

function ensureCtx(audio) {
  if (audio.ctx || typeof window === "undefined") return audio.ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  audio.ctx = new AC();
  return audio.ctx;
}

function tone(audio, freq, dur, type, gain, slideTo) {
  if (audio.muted) return;
  const ctx = ensureCtx(audio);
  if (!ctx) return;
  if (ctx.state === "suspended") ctx.resume();
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type || "sine";
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
  g.gain.setValueAtTime(gain || 0.08, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + dur);
}

export function playThrust(audio, boost) { tone(audio, boost ? 72 : 58, 0.12, "sawtooth", 0.025, 44); }
export function playScanPing(audio) { tone(audio, 880, 0.35, "sine", 0.06, 1320); }
export function playDiscovery(audio, chain) {
  const base = 523 * Math.pow(1.059, Math.min(5, chain));
  tone(audio, base, 0.22, "triangle", 0.09);
  setTimeout(() => tone(audio, base * 1.5, 0.3, "triangle", 0.09), 90);
  setTimeout(() => tone(audio, base * 2, 0.42, "sine", 0.07), 190);
}
export function playLanding(audio) { tone(audio, 130, 0.28, "sine", 0.12, 62); }
export function playScrape(audio) { tone(audio, 220, 0.18, "square", 0.05, 90); }
export function playRefit(audio) { tone(audio, 392, 0.18, "triangle", 0.08); setTimeout(() => tone(audio, 587, 0.3, "triangle", 0.08), 110); }
export function playWin(audio) { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(audio, f, 0.5, "triangle", 0.09), i * 150)); }
export function playLose(audio) { tone(audio, 330, 0.8, "sine", 0.09, 110); }
export function toggleMute(audio) { audio.muted = !audio.muted; return audio.muted; }
