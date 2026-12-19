// Copies the Trainvo web app (the repo root) into native/www for the iPhone app.
import { cpSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const out = join(here, '..', 'www');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const files = ['index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png',
  'foods-usda.txt', 'privacy.html', 'terms.html', 'support.html', 'fonts', 'vendor'];
for (const f of files) {
  const src = join(root, f);
  if (!existsSync(src)) { console.error('Missing ' + f); process.exit(1); }
  cpSync(src, join(out, f), { recursive: true });
}
console.log('Copied the web app into native/www');
