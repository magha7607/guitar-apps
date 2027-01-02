import { getAudioContext } from "./engine";
import { rms } from "./pitch";
import { ANALYSIS_INTERVAL_MS, TunerPipeline, windowSizeFor } from "./tunerPipeline";
import type { TrackedPitch } from "./tunerTrack";

export type MicStatus = "idle" | "starting" | "listening" | "denied" | "unavailable";

type Listener = (reading: TrackedPitch | null, level: number) => void;

const CONSTRAINTS: MediaStreamConstraints = {
  audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
  video: false,
};

function errorName(error: unknown): string {
  return error && typeof error === "object" && "name" in error ? String((error as { name: unknown }).name) : "";
}

export function statusForError(error: unknown): MicStatus {
  const name = errorName(error);
  return name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError" ? "denied" : "unavailable";
}

export class MicTuner {
  status: MicStatus = "idle";
  private stream: MediaStream | null = null;
  private nodes: AudioNode[] = [];
  private analyser: AnalyserNode | null = null;
  private buffer: Float32Array<ArrayBuffer> | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private pipeline = new TunerPipeline();
  private listener: Listener | null = null;
  private onEnded: (() => void) | null = null;
  private ignoreUntil = 0;
  private session = 0;

  onReading(listener: Listener | null, onEnded: (() => void) | null = null) {
    this.listener = listener;
    this.onEnded = onEnded;
  }

  ignoreFor(ms: number) {
    this.ignoreUntil = performance.now() + ms;
    this.pipeline.reset();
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
    this.status = "starting";
    let stream: MediaStream;
    try {
      try {
        stream = await navigator.mediaDevices.getUserMedia(CONSTRAINTS);
      } catch (error) {
        if (errorName(error) !== "OverconstrainedError") throw error;
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      }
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
      if (audio.state !== "running") await Promise.race([audio.resume(), new Promise((r) => setTimeout(r, 1000))]);
      if (session !== this.session) return "idle";
      const source = audio.createMediaStreamSource(stream);
      const analyser = audio.createAnalyser();
      analyser.fftSize = windowSizeFor(audio.sampleRate);
      analyser.smoothingTimeConstant = 0;
      // A silent path to the output keeps Safari pulling samples through the analyser.
      const sink = audio.createGain();
      sink.gain.value = 0;
      source.connect(analyser);
      analyser.connect(sink);
      sink.connect(audio.destination);
      this.nodes = [source, analyser, sink];
      this.analyser = analyser;
      this.buffer = new Float32Array(analyser.fftSize);
    } catch {
      this.stop();
      this.status = "unavailable";
      return this.status;
    }
    stream.getAudioTracks().forEach((track) =>
      track.addEventListener("ended", () => {
        if (session !== this.session) return;
        this.stop();
        this.onEnded?.();
      }),
    );
    this.status = "listening";
    this.pipeline.reset();
    this.timer = setInterval(this.tick, ANALYSIS_INTERVAL_MS);
    return this.status;
  }

  stop() {
    this.session += 1;
    if (this.timer != null) clearInterval(this.timer);
    this.timer = null;
    this.nodes.forEach((node) => node.disconnect());
    this.nodes = [];
    this.stream?.getTracks().forEach((track) => track.stop());
    this.analyser = null;
    this.buffer = null;
    this.stream = null;
    this.ignoreUntil = 0;
    this.pipeline.reset();
    this.status = "idle";
  }

  private tick = () => {
    if (!this.analyser || !this.buffer || this.status !== "listening") return;
    this.analyser.getFloatTimeDomainData(this.buffer);
    const now = performance.now();
    if (now < this.ignoreUntil) {
      this.listener?.(null, rms(this.buffer));
      return;
    }
    const { pitch, level } = this.pipeline.process(this.buffer, this.analyser.context.sampleRate, now);
    this.listener?.(pitch, level);
  };
}

export const micTuner = new MicTuner();
