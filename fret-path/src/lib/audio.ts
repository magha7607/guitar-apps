let ctx: AudioContext | null = null;
let unlocked = false;
let soundOn = true;

export function setSoundOn(on: boolean) {
  soundOn = on;
}

export function isSoundOn() {
  return soundOn;
}

function context(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  return ctx;
}

/** iOS Safari only starts audio from a tap. Call this on the first pointer down. */
export async function unlockAudio() {
  const audio = context();
  if (audio.state === "suspended") await audio.resume();
  if (!unlocked) {
    const buffer = audio.createBuffer(1, 1, audio.sampleRate);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);
    source.start(0);
    unlocked = true;
  }
}

function pluckBuffer(audio: AudioContext, frequency: number, seconds: number): AudioBuffer {
  const rate = audio.sampleRate;
  const length = Math.floor(rate * seconds);
  const buffer = audio.createBuffer(1, length, rate);
  const data = buffer.getChannelData(0);
  const period = Math.max(2, Math.round(rate / frequency));
  for (let i = 0; i < period; i++) data[i] = Math.random() * 2 - 1;
  for (let i = period; i < length; i++) {
    const prev = data[i - period];
    const prev2 = data[i - period + 1] ?? prev;
    data[i] = 0.996 * 0.5 * (prev + prev2);
  }
  const fade = Math.floor(rate * 0.04);
  for (let i = 0; i < fade; i++) data[length - 1 - i] *= i / fade;
  return buffer;
}

export async function playMidi(midi: number, when = 0, duration = 1.15) {
  if (!soundOn) return;
  await unlockAudio();
  const audio = context();
  const source = audio.createBufferSource();
  source.buffer = pluckBuffer(audio, 440 * 2 ** ((midi - 69) / 12), duration);
  const gain = audio.createGain();
  gain.gain.value = 0.9;
  source.connect(gain);
  gain.connect(audio.destination);
  source.start(audio.currentTime + when);
}

export async function playMidis(midis: number[], gap = 0.38) {
  if (!soundOn) return;
  await unlockAudio();
  midis.forEach((midi, index) => {
    void playMidi(midi, index * gap, Math.max(0.7, gap * 1.6));
  });
}

export async function playChord(midis: number[]) {
  if (!soundOn) return;
  await unlockAudio();
  midis.forEach((midi, index) => {
    void playMidi(midi, index * 0.03, 1.4);
  });
}

let metroTimer: number | null = null;
let metroNext = 0;
let metroBeat = 0;

export function stopMetronome() {
  if (metroTimer !== null) {
    window.clearInterval(metroTimer);
    metroTimer = null;
  }
}

export async function startMetronome(bpm: number, onBeat?: (beat: number) => void) {
  stopMetronome();
  if (!soundOn) {
    onBeat?.(0);
    return;
  }
  await unlockAudio();
  const audio = context();
  const interval = 60 / bpm;
  metroBeat = 0;
  metroNext = audio.currentTime + 0.05;

  const schedule = () => {
    while (metroNext < audio.currentTime + 0.12) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      const accent = metroBeat % 4 === 0;
      osc.frequency.value = accent ? 1320 : 880;
      gain.gain.setValueAtTime(0.0001, metroNext);
      gain.gain.exponentialRampToValueAtTime(accent ? 0.22 : 0.14, metroNext + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, metroNext + 0.05);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(metroNext);
      osc.stop(metroNext + 0.06);
      const beat = metroBeat;
      const delay = Math.max(0, (metroNext - audio.currentTime) * 1000);
      window.setTimeout(() => onBeat?.(beat), delay);
      metroBeat += 1;
      metroNext += interval;
    }
  };
  schedule();
  metroTimer = window.setInterval(schedule, 25);
}

export async function clickFeedback(ok: boolean) {
  if (!soundOn) return;
  await unlockAudio();
  const audio = context();
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = "triangle";
  osc.frequency.value = ok ? 660 : 180;
  gain.gain.setValueAtTime(0.0001, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.08, audio.currentTime + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.16);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + 0.18);
}
