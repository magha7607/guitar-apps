import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const node = () => ({ connect: vi.fn(), disconnect: vi.fn(), gain: { value: 1 }, fftSize: 0, context: { sampleRate: 48000 }, getFloatTimeDomainData: vi.fn() });
vi.mock("../src/audio/engine", () => ({
  getAudioContext: () => ({ state: "running", sampleRate: 48000, destination: {}, createMediaStreamSource: node, createAnalyser: node, createGain: node }),
}));
import { MicTuner } from "../src/audio/mic";

function fakeStream() {
  const track = Object.assign(new EventTarget(), { stop: vi.fn() });
  return { track, stream: { getTracks: () => [track], getAudioTracks: () => [track] } };
}
const mic = (getUserMedia: unknown) => vi.stubGlobal("navigator", { mediaDevices: getUserMedia ? { getUserMedia } : undefined });
const err = (name: string) => Object.assign(new Error(name), { name });

let tuner: MicTuner;
beforeEach(() => { tuner = new MicTuner(); });
afterEach(() => { tuner.stop(); vi.unstubAllGlobals(); });

describe("microphone", () => {
  it("starts and releases the stream on stop", async () => {
    const { track, stream } = fakeStream();
    mic(async () => stream);
    expect(await tuner.start()).toBe("listening");
    tuner.stop();
    expect(track.stop).toHaveBeenCalled();
    expect(tuner.status).toBe("idle");
  });

  it("releases a stream granted after the player left", async () => {
    const { track, stream } = fakeStream();
    let grant!: (s: unknown) => void;
    mic(() => new Promise((r) => (grant = r)));
    const pending = tuner.start();
    tuner.stop();
    grant(stream);
    expect(await pending).toBe("idle");
    expect(track.stop).toHaveBeenCalled();
  });

  it("maps errors and retries without constraints", async () => {
    mic(async () => { throw err("NotAllowedError"); });
    expect(await tuner.start()).toBe("denied");
    mic(async () => { throw err("NotFoundError"); });
    expect(await tuner.start()).toBe("unavailable");
    mic(undefined);
    expect(await tuner.start()).toBe("unavailable");
    const { stream } = fakeStream();
    mic(vi.fn().mockRejectedValueOnce(err("OverconstrainedError")).mockResolvedValueOnce(stream));
    expect(await tuner.start()).toBe("listening");
  });

  it("reports an unplugged microphone", async () => {
    const { track, stream } = fakeStream();
    mic(async () => stream);
    const ended = vi.fn();
    tuner.onReading(() => undefined, ended);
    await tuner.start();
    track.dispatchEvent(new Event("ended"));
    expect(ended).toHaveBeenCalledOnce();
    expect(tuner.status).toBe("idle");
  });
});
