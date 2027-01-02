// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShareButton } from "../src/components/ui";
import { appShare } from "../src/share";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const define = (key: string, value: unknown) => Object.defineProperty(navigator, key, { value, configurable: true });

beforeEach(async () => {
  vi.useFakeTimers();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root.render(<ShareButton payload={appShare} label="Share progress" />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  ["share", "canShare", "clipboard"].forEach((k) => define(k, undefined));
  vi.useRealTimers();
});

const click = () => act(async () => host.querySelector("button")!.click());
const status = () => host.querySelector("[role=status]")!.textContent;

describe("ShareButton", () => {
  it("opens the share sheet", async () => {
    const share = vi.fn(async () => undefined);
    define("share", share);
    await click();
    expect(share).toHaveBeenCalledWith(appShare());
    expect(status()).toBe("");
  });

  it("stays quiet when the sheet is dismissed and works again after", async () => {
    const share = vi.fn(async () => { throw new DOMException("cancel", "AbortError"); });
    const writeText = vi.fn(async () => undefined);
    define("share", share);
    define("clipboard", { writeText });
    await click();
    await click();
    expect(share).toHaveBeenCalledTimes(2);
    expect(writeText).not.toHaveBeenCalled();
    expect(status()).toBe("");
  });

  it("copies the link and confirms briefly", async () => {
    const writeText = vi.fn(async () => undefined);
    define("clipboard", { writeText });
    await click();
    expect(writeText).toHaveBeenCalledOnce();
    expect(status()).toBe("Link copied");
    await act(async () => vi.advanceTimersByTime(3000));
    expect(status()).toBe("");
  });

  it("uses the legacy copy path without the clipboard API", async () => {
    document.execCommand = vi.fn(() => true);
    await click();
    expect(document.execCommand).toHaveBeenCalledWith("copy");
    expect(status()).toBe("Link copied");
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("shows the address when copying fails", async () => {
    document.execCommand = vi.fn(() => false);
    await click();
    expect(status()).toContain("trainer.murtazaagha.com");
  });
});
