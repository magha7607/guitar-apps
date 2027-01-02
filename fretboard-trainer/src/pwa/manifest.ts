/** Build-time helpers for the generated service worker. */

const SKIP = new Set(["index.html", "sw.js", "_headers", "_redirects", "og-image.png"]);

export function precacheList(files: readonly string[]): string[] {
  return [...new Set(files.map((file) => file.replace(/\\/g, "/").replace(/^\/+/, "")))]
    .filter((file) => file && !SKIP.has(file) && !file.endsWith(".map") && !file.split("/").some((part) => part.startsWith(".")))
    .sort()
    .map((file) => `/${file}`);
}

export function renderServiceWorker(template: string, version: string, files: readonly string[]): string {
  if (!template.includes('"__SW_VERSION__"') || !template.includes('["__SW_PRECACHE__"]')) {
    throw new Error("Service worker template is missing its placeholders");
  }
  return template
    .replace('"__SW_VERSION__"', JSON.stringify(version))
    .replace('["__SW_PRECACHE__"]', JSON.stringify(precacheList(files)));
}
