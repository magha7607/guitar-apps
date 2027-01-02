import { getAudioContext } from "./engine";
import { ANALYSIS_INTERVAL_MS, TunerEngine, frameSizeFor } from "./tunerEngine";
import type { TrackedPitch } from "./tunerTrack";

export type MicStatus = "idle" | "listening" | "denied" | "unavailable";

type Listener = (reading: TrackedPitch | null, level: number) => void;

export function statusForError(error: unknown): MicStatus {
  const name = (error as { name?: string } | null)?.name ?? "";
  return name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError" ? "denied" : "unavailable";
}

export class MicTuner {
  status: MicStatus = "idle";
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private sink: GainNode | null = null;
  private buffer: Float32Array<ArrayBuffer> | null = null;
  private frame = 0;
  private lastRun = 0;
  private session = 0;
  private engine = new TunerEngine();
  private listener: Listener | null = null;
  private ended: (() => void) | null = null;
  private ignoreUntil = 0;

  onReading(listener: Listener) {
    this.listener = listener;
  }

  /** Called when the microphone goes away on its own, for example when a headset is unplugged. */
  onEnded(listener: (() => void) | null) {
    this.ended = listener;
  }

  setTargets(targets: readonly number[]) {
    this.engine.setTargets(targets);
  }

  ignoreFor(ms: number) {
    this.ignoreUntil = performance.now() + ms;
    this.engine.reset();
  }

  async start(): Promise<MicStatus> {
    this.stop();
    const session = this.session;
    if (!navigator.mediaDevices?.getUserMedia) {
      this.status = "unavailable";
      return this.status;
    }
    // Create the context inside the tap so iOS lets it run.
    const audio = getAudioContext();
    if (!audio) {
      this.status = "unavailable";
      return this.status;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
        },
        video: false,
      });
    } catch (error) {
      if (session !== this.session) return "idle";
      this.status = statusForError(error);
      return this.status;
    }
    // The player left or cancelled while the permission prompt was open.
    if (session !== this.session) {
      stream.getTracks().forEach((track) => track.stop());
      return "idle";
    }
    this.stream = stream;
    try {
      if (audio.state !== "running") void audio.resume().catch(() => undefined);
      this.source = audio.createMediaStreamSource(stream);
      this.analyser = audio.createAnalyser();
      this.analyser.fftSize = frameSizeFor(audio.sampleRate);
      this.analyser.smoothingTimeConstant = 0;
      this.buffer = new Float32Array(this.analyser.fftSize);
      // Some WebKit versions only pull audio through nodes connected to the output.
      this.sink = audio.createGain();
      this.sink.gain.value = 0;
      this.source.connect(this.analyser);
      this.analyser.connect(this.sink);
      this.sink.connect(audio.destination);
    } catch {
      this.stop();
      this.status = "unavailable";
      return this.status;
    }
    stream.getAudioTracks().forEach((track) => {
      track.addEventListener("ended", () => {
        if (this.stream !== stream) return;
        this.stop();
        this.ended?.();
      });
    });
    this.status = "listening";
    this.engine.reset();
    this.ignoreUntil = 0;
    this.lastRun = 0;
    this.frame = requestAnimationFrame(this.tick);
    return this.status;
  }

  stop() {
    this.session += 1;
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.source?.disconnect();
    this.analyser?.disconnect();
    this.sink?.disconnect();
    this.stream?.getTracks().forEach((track) => track.stop());
    this.source = null;
    this.analyser = null;
    this.sink = null;
    this.buffer = null;
    this.stream = null;
    this.engine.reset();
    if (this.status === "listening") this.status = "idle";
  }

  private tick = () => {
    if (!this.analyser || !this.buffer || this.status !== "listening") return;
    this.frame = requestAnimationFrame(this.tick);
    const now = performance.now();
    if (now - this.lastRun < ANALYSIS_INTERVAL_MS) return;
    this.lastRun = now;
    if (now < this.ignoreUntil) {
      this.listener?.(null, 0);
      return;
    }
    this.analyser.getFloatTimeDomainData(this.buffer);
    const { pitch, level } = this.engine.process(this.buffer, this.analyser.context.sampleRate, now);
    this.listener?.(pitch, level);
  };
}

export const micTuner = new MicTuner();
