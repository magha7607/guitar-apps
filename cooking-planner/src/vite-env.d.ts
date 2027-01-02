/// <reference types="vite/client" />

interface WakeLockSentinel extends EventTarget {
  released: boolean;
  release: () => Promise<void>;
}
