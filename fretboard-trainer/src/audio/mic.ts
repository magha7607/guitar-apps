import { getAudioContext } from "./engine";
import { detectPitch, PITCH_MAX_HZ, PITCH_MIN_HZ, rms, type PitchReading } from "./pitch";
import { PitchSmoother } from "./tunerTrack";

export type MicStatus = "idle" | "listening" | "denied" | "unavailable";

type Listener = (reading: PitchReading | null, level: number) => void;

export class MicTuner {
  status: MicStatus = "idle";
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private frame = 0;
  private smoother = new PitchSmoother();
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
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
        },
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
    this.analyser.smoothingTimeConstant = 0;
    this.source.connect(this.analyser);
    this.status = "listening";
    this.smoother.reset();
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
    this.smoother.reset();
    if (this.status === "listening") this.status = "idle";
  }

  private tick = () => {
    if (!this.analyser || this.status !== "listening") return;
    const buffer = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(buffer);
    const level = rms(buffer);
    const now = performance.now();
    if (now < this.ignoreUntil) {
      this.listener?.(null, level);
    } else {
      const sampleRate = this.analyser.context.sampleRate;
      const reading = detectPitch(buffer, sampleRate, PITCH_MIN_HZ, PITCH_MAX_HZ);
      const tracked = this.smoother.push(reading?.frequency ?? null, reading?.confidence ?? 0, now);
      this.listener?.(tracked ? { frequency: tracked.frequency, confidence: tracked.confidence } : null, level);
    }
    this.frame = requestAnimationFrame(this.tick);
  };
}

export const micTuner = new MicTuner();
