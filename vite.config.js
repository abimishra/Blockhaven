import { defineConfig } from 'vite';
import { execFileSync } from 'node:child_process';
import { readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Shown in the menu so a parent can tell which build an iPad is running (commit date + short hash).
function buildLabel() {
  try { return execFileSync('git', ['log', '-1', '--format=%cs %h'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch { return 'local build'; }
}

export default defineConfig({
  base: './',
  define: { __BUILD_LABEL__: JSON.stringify(buildLabel()) },
  preview: {
    allowedHosts: process.env.BLOCKHAVEN_LAN_HOST ? [process.env.BLOCKHAVEN_LAN_HOST.toLowerCase()] : [],
  },
  plugins: [{
    name: 'offline-shell',
    async closeBundle() {
      const files = await readdir('dist', { recursive: true, withFileTypes: true });
      const assets = files.filter(file => file.isFile()).map(file => {
        const directory = file.parentPath ?? file.path;
        return path.relative('dist', path.join(directory, file.name)).split(path.sep).join('/');
      }).filter(file => file !== 'sw.js');
      const version = `blockhaven-${Date.now()}`;
      await writeFile('dist/sw.js', `
const CACHE = ${JSON.stringify(version)};
const FILES = ${JSON.stringify(['./', ...assets.map(file => './' + file)])};
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('blockhaven-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) return;
  event.respondWith(caches.open(CACHE).then(async cache => {
    // Only generated app assets are precached; Origin variation must not hide cached modules.
    const cached = await cache.match(event.request, { ignoreSearch: true, ignoreVary: true });
    if (cached) return cached;
    try { return await fetch(event.request); }
    catch (error) {
      if (event.request.mode === 'navigate') return cache.match(new URL('./index.html', self.registration.scope));
      throw error;
    }
  }));
});
`);
    },
  }],
});
