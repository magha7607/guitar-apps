/** Procedural music and sound effects. No audio files. */
export type Track = "title" | "city" | "chill" | "concert" | "none";

type Song = { bpm: number; chords: number[][]; lead: (number | null)[]; drums: number; wave: OscillatorType };
const _ = null;
const SONGS: Record<Exclude<Track, "none">, Song> = {
  title: { bpm: 84, drums: 0, wave: "sine", chords: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 67]],
    lead: [76, _, 79, _, 83, _, 79, _, 76, _, 72, _, 76, _, _, _, 77, _, 76, _, 72, _, 69, _, 71, _, 74, _, 79, _, _, _] },
  city: { bpm: 108, drums: 1, wave: "triangle", chords: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]],
    lead: [72, _, 76, 79, _, 76, 74, _, 74, _, 71, 74, _, 79, _, _, 76, _, 72, 76, _, 81, 79, _, 77, _, 76, _, 72, _, _, _] },
  chill: { bpm: 76, drums: 0.5, wave: "sine", chords: [[62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71], [57, 60, 64, 67]],
    lead: [_, _, 81, _, 77, _, _, _, 74, _, _, 77, _, _, 79, _, _, _, 76, _, 79, _, 83, _, 81, _, _, _, 76, _, _, _] },
  concert: { bpm: 100, drums: 2, wave: "square", chords: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]],
    lead: [81, _, 81, 84, _, 83, 81, _, 77, _, 77, 81, _, 79, 77, _, 79, _, 79, 84, _, 83, 79, 76, 79, _, 83, _, 86, _, 83, _] },
};
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

class Sound {
  private ctx: AudioContext | null = null;
  private music!: GainNode;
  private sfx!: GainNode;
  private noise!: AudioBuffer;
  private track: Track = "none";
  private step = 0;
  private nextT = 0;
  private vol = { music: 0.5, sfx: 0.7 };

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC(); } catch { return; }
      const comp = this.ctx.createDynamicsCompressor();
      comp.connect(this.ctx.destination);
      this.music = this.ctx.createGain();
      this.sfx = this.ctx.createGain();
      this.music.connect(comp);
      this.sfx.connect(comp);
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.setVolume(this.vol.music, this.vol.sfx);
      setInterval(() => this.schedule(), 60);
      document.addEventListener("visibilitychange", () => { if (document.hidden) void this.ctx?.suspend().catch(() => {}); else void this.ctx?.resume().catch(() => {}); });
    }
    // iOS reports "interrupted" after calls or app switching.
    if (this.ctx.state !== "running" && !document.hidden) void this.ctx.resume().catch(() => {});
  }

  setVolume(music: number, sfx: number) {
    this.vol = { music, sfx };
    if (!this.ctx) return;
    this.music.gain.value = music * 0.5;
    this.sfx.gain.value = sfx * 0.8;
  }

  play(track: Track, delay = 0.08) {
    if (track === this.track) return;
    this.track = track;
    this.step = 0;
    if (this.ctx) this.nextT = this.ctx.currentTime + delay;
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || this.track === "none" || ctx.state !== "running") return;
    const song = SONGS[this.track];
    const dt = 30 / song.bpm;
    if (this.nextT < ctx.currentTime - 0.2) this.nextT = ctx.currentTime + 0.05;
    while (this.nextT < ctx.currentTime + 0.25) {
      if (this.vol.music > 0) this.playStep(song, this.step, this.nextT, dt);
      this.step += 1;
      this.nextT += dt;
    }
  }

  private playStep(s: Song, step: number, t: number, dt: number) {
    const i = step % 32, bar = Math.floor(i / 8), b = i % 8;
    const ch = s.chords[bar];
    const out = this.music;
    if (b === 0) for (const n of ch) this.tone(hz(n), dt * 8, "sine", 0.07, t, out, 0.3);
    if (b % 2 === 0 || s.drums > 1) this.tone(hz(ch[(b + bar) % ch.length] + 12), dt * 1.5, "triangle", 0.035, t, out);
    if (b === 0 || b === 3 || b === 4 || (s.drums > 1 && b === 6)) this.tone(hz(ch[0] - 24 + 12 * (ch[0] < 58 ? 1 : 0)), dt * 2, "triangle", 0.16, t, out);
    const lead = s.lead[i];
    const section = Math.floor(step / 32) % 4;
    if (lead && (section !== 3 || s.drums > 1)) this.tone(hz(lead), dt * 2.2, s.wave, s.wave === "square" ? 0.035 : 0.09, t, out);
    if (s.drums >= 1 || (s.drums > 0 && section % 2)) {
      if (b === 0 || b === 4 || (s.drums > 1 && b % 2 === 0)) this.tone(140, 0.18, "sine", 0.35, t, out, 0.005, 40);
      if (b === 2 || b === 6) this.hiss(0.14, 0.12, 1800, t, out);
      this.hiss(0.04, b % 2 ? 0.05 : 0.025, 7000, t, out);
    }
  }

  private tone(f: number, dur: number, type: OscillatorType, vol: number, t: number, out: AudioNode, attack = 0.01, slideTo?: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private hiss(dur: number, vol: number, freq: number, t: number, out: AudioNode, type: BiquadFilterType = "bandpass") {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noise;
    f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  private seq(notes: number[], gap = 0.08, dur = 0.18, type: OscillatorType = "triangle", vol = 0.18) {
    if (!this.ctx || this.vol.sfx <= 0) return;
    const t = this.ctx.currentTime;
    notes.forEach((n, i) => this.tone(hz(n), dur, type, vol, t + i * gap, this.sfx));
  }
  private fx(f: (t: number) => void) { if (this.ctx && this.vol.sfx > 0) f(this.ctx.currentTime); }

  click() { this.seq([84], 0, 0.06, "sine", 0.12); }
  open() { this.seq([72, 79], 0.05, 0.12, "sine", 0.12); }
  ok() { this.seq([72, 76, 79], 0.07); }
  bad() { this.seq([64, 60], 0.12, 0.2, "triangle", 0.16); }
  coin() { this.seq([88, 93], 0.07, 0.25, "square", 0.05); }
  spark() { this.seq([84, 88, 91, 96], 0.05, 0.25, "sine", 0.14); }
  fanfare() { this.seq([72, 76, 79, 84, 79, 84, 88], 0.1, 0.4); this.seq([48, 55, 60], 0.2, 0.6, "sine", 0.2); }
  talk() { this.seq([76 + Math.floor(Math.random() * 5)], 0, 0.05, "sine", 0.06); }
  note(lane: number) { this.seq([[72, 76, 79, 84][lane % 4]], 0, 0.4, "sine", 0.25); this.seq([[84, 88, 91, 96][lane % 4]], 0, 0.2, "triangle", 0.06); }
  jump() { this.fx((t) => this.tone(300, 0.18, "sine", 0.15, t, this.sfx, 0.01, 620)); }
  shutter() { this.fx((t) => { this.hiss(0.05, 0.4, 3000, t, this.sfx); this.hiss(0.08, 0.3, 2000, t + 0.07, this.sfx); }); }
  train() { this.seq([67, 72, 76], 0.18, 0.5, "sine", 0.16); this.fx((t) => this.hiss(1.2, 0.12, 500, t + 0.3, this.sfx, "lowpass")); }
  horn() { this.seq([76, 76], 0.14, 0.1, "square", 0.05); }
  cheer() { this.fx((t) => { this.hiss(2.5, 0.25, 1200, t, this.sfx); this.hiss(2, 0.15, 2500, t + 0.2, this.sfx); }); }
  boom() { this.fx((t) => { this.hiss(0.8, 0.2, 400, t, this.sfx, "lowpass"); this.hiss(0.6, 0.05, 5000, t + 0.15, this.sfx); }); }
}
export const sound = new Sound();
