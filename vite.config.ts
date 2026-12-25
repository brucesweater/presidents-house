import { defineConfig, type Plugin } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Dev-only helper: POST /__save?name=foo.png with a binary body writes
 * docs/screenshots/foo.png. Used to capture README screenshots from the
 * running app (see window.__WH__.captureTo). Never part of the production build.
 */
function devSave(): Plugin {
  return {
    name: 'dev-save-screenshots',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__save', (req, res) => {
        const url = new URL(req.url ?? '', 'http://localhost');
        const name = (url.searchParams.get('name') ?? 'shot.png').replace(/[^a-z0-9_.-]/gi, '_');
        const chunks: Buffer[] = [];
        req.on('data', (c: Buffer) => chunks.push(c));
        req.on('end', () => {
          const scratch = url.searchParams.get('dir') === 'scratch';
          const dir = resolve(process.cwd(), scratch ? '.scratch' : 'docs/screenshots');
          mkdirSync(dir, { recursive: true });
          writeFileSync(resolve(dir, name), Buffer.concat(chunks));
          res.statusCode = 200;
          res.end('ok');
        });
      });
    }
  };
}

export default defineConfig({
  base: './',
  plugins: [devSave()],
  server: { host: true, port: 5199, strictPort: true },
  preview: { host: true, port: 5198, strictPort: true },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 1500
  }
});
