import { defineConfig, loadEnv } from 'vite';
import { synthesize } from './server/tts.js';
import { sendSms, provider } from './server/sms.js';
import react from '@vitejs/plugin-react';
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';

// Files in public/ that the app needs offline. The big AI files in public/vendor are
// left out on purpose: the service worker caches them the first time they are used.
const SKIP_PUBLIC = [/^vendor\//, /^icons\/preview\.png$/];

function listFiles(dir, root = dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full, root) : [relative(root, full).split(sep).join('/')];
  });
}

/**
 * Writes dist/sw.js from src/sw.template.js. Vite gives every built file a hashed name,
 * so the list of files to cache for offline use is only known after the build.
 */
function serviceWorker() {
  let outDir = 'dist';
  let publicDir = 'public';
  return {
    name: 'sakai-service-worker',
    apply: 'build',
    configResolved(config) { outDir = config.build.outDir; publicDir = config.publicDir; },
    writeBundle(_options, bundle) {
      const built = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
      const fromPublic = listFiles(publicDir).filter((f) => !SKIP_PUBLIC.some((re) => re.test(f)));
      const shell = ['./', ...new Set([...built, ...fromPublic])].sort();
      const version = createHash('sha256').update(shell.join('\n')).digest('hex').slice(0, 12);
      const source = readFileSync('src/sw.template.js', 'utf8')
        .replace('__VERSION__', `sakai-${version}`)
        .replace('__SHELL__', JSON.stringify(shell, null, 2));
      writeFileSync(join(outDir, 'sw.js'), source);
    },
  };
}

/** In `npm run dev` / `npm run preview`, answer /api/tts and /api/sms the way the Vercel functions do. */
function localApi(env) {
  const json = (res, status, obj) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); };
  const handle = (req, res, next) => {
    const path = req.url.split('?')[0];
    if (path === '/api/sms' && req.method === 'GET') return json(res, 200, { enabled: !!provider(env) });
    if (path === '/api/tts' && req.method === 'GET') return json(res, 200, { enabled: !!env.ELEVENLABS_API_KEY });
    if (!['/api/tts', '/api/sms'].includes(path) || req.method !== 'POST') return next();
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', async () => {
      try {
        const data = JSON.parse(body || '{}');
        if (path === '/api/sms') { const r = await sendSms(data, env); return json(res, r.status, r.error ? { error: r.error } : { ok: true }); }
        const r = await synthesize(data, env);
        if (r.error) return json(res, r.status, { error: r.error });
        res.statusCode = 200; res.setHeader('Content-Type', 'audio/mpeg'); res.end(r.audio);
      } catch (e) { json(res, 500, { error: String(e.message || e) }); }
    });
  };
  return {
    name: 'sakai-local-api',
    configureServer(server) { server.middlewares.use(handle); },
    configurePreviewServer(server) { server.middlewares.use(handle); },
  };
}

export default defineConfig(({ mode }) => ({
  base: '/',
  plugins: [react(), serviceWorker(), localApi({ ...process.env, ...loadEnv(mode, process.cwd(), ['ELEVENLABS_', 'SEMAPHORE_', 'TWILIO_']) })],
  build: {
    outDir: 'dist',
    // Leaflet and React together are a little over the default warning size; that is expected.
    chunkSizeWarningLimit: 700,
  },
}));
