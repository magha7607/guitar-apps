let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof AudioContext === "undefined") return null;
  if (!ctx) ctx = new AudioContext();
  return ctx;
}

export function unlockAudio(): void {
  const ac = audio();
  if (ac && ac.state === "suspended") void ac.resume();
}

export function tone(freq: number, duration = 0.09, type: OscillatorType = "triangle", gain = 0.05): void {
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  amp.gain.value = gain;
  osc.connect(amp);
  amp.connect(ac.destination);
  const now = ac.currentTime;
  amp.gain.setValueAtTime(gain, now);
  amp.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.start(now);
  osc.stop(now + duration);
}

export function sfxOk(): void {
  tone(523, 0.08);
  setTimeout(() => tone(784, 0.12), 70);
}

export function sfxBad(): void {
  tone(196, 0.16, "sawtooth", 0.04);
}

export function sfxClick(): void {
  tone(660, 0.05, "square", 0.03);
}

export function sfxSpark(): void {
  tone(988, 0.1, "sine", 0.04);
}
