import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { serviceWorkerPlugin } from "./build/sw-plugin.mjs";

export default defineConfig({
  plugins: [react(), serviceWorkerPlugin()],
  base: "/",
  build: {
    sourcemap: false,
    assetsInlineLimit: 0,
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.{ts,tsx}"],
  },
});
