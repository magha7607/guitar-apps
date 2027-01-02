import { getAudioContext } from "./engine";
import { detectPitch, median, rms, type PitchReading } from "./pitch";

export type MicStatus = "idle" | "listening" | "denied" | "unavailable";

type Listener = (reading: PitchReading | null, level: number) => void;

export class MicTuner {
  status: MicStatus = "idle";
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private frame = 0;
  private history: number[] = [];
  private listener: Listener | null = null;
  private ignoreUntil = 0;

  onReading(listener: Listener) {
    this.listener = listener;
  }

  ignoreFor(ms: number) {
    this.ignoreUntil = performance.now() + ms;
  }

  async start(): Promise<MicStatus> {
    this.stop();
    if (!navigator.mediaDevices?.getUserMedia) {
      this.status = "unavailable";
      return this.status;
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        video: false,
      });
    } catch (error) {
      const name = error instanceof DOMException ? error.name : "";
      this.status = name === "NotAllowedError" || name === "PermissionDeniedError" ? "denied" : "unavailable";
      return this.status;
    }
    const audio = getAudioContext();
    if (!audio) {
      this.stop();
      this.status = "unavailable";
      return this.status;
    }
    this.source = audio.createMediaStreamSource(this.stream);
    this.analyser = audio.createAnalyser();
    this.analyser.fftSize = 8192;
    this.source.connect(this.analyser);
    this.status = "listening";
    this.history = [];
    this.tick();
    return this.status;
  }

  stop() {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.source?.disconnect();
    this.analyser?.disconnect();
    this.stream?.getTracks().forEach((track) => track.stop());
    this.source = null;
    this.analyser = null;
    this.stream = null;
    this.history = [];
    if (this.status === "listening") this.status = "idle";
  }

  private tick = () => {
    if (!this.analyser || this.status !== "listening") return;
    const buffer = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(buffer);
    const level = rms(buffer);
    if (performance.now() < this.ignoreUntil) {
      this.listener?.(null, level);
    } else {
      const reading = detectPitch(buffer, this.analyser.context.sampleRate, 55, 420);
      if (reading && reading.confidence >= 0.82) {
        this.history.push(reading.frequency);
        if (this.history.length > 5) this.history.shift();
        this.listener?.({ frequency: median(this.history), confidence: reading.confidence }, level);
      } else {
        this.history = [];
        this.listener?.(null, level);
      }
    }
    this.frame = requestAnimationFrame(this.tick);
  };
}

export const micTuner = new MicTuner();
