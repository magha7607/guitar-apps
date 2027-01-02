import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const r = (p) => fileURLToPath(new URL(p, import.meta.url));

// Prerender the page into index.html so content and meta tags ship as plain HTML.
function prerender() {
  let server;
  return {
    name: 'prerender',
    configureServer(s) { server = s; },
    handleHotUpdate({ file, server: s }) {
      if (/\/src\/(render|projects|content|art\/.*)\.js$/.test(file)) {
        s.ws.send({ type: 'full-reload' });
        return [];
      }
    },
    transformIndexHtml: {
      order: 'pre',
      async handler(html) {
        if (!html.includes('<!--app-body-->')) return html;
        const mod = server ? await server.ssrLoadModule('/src/render.js') : await import('./src/render.js');
        return html.replace('<!--app-head-->', () => mod.renderHead()).replace('<!--app-body-->', () => mod.renderBody());
      },
    },
  };
}

export default defineConfig({
  base: '/',
  plugins: [prerender()],
  build: { rollupOptions: { input: { main: r('./index.html'), 404: r('./404.html') } } },
});
