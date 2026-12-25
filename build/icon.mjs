// Usage: node build/icon.mjs <path to Chrome or Edge>. Renders icon.svg to the PNG sizes the app uses.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), 'icon-'));
const font = readFileSync(join(here, '../fonts/prompt-thai-700.woff2')).toString('base64');
for (const [name, size] of [['icon-512.png', 512], ['icon-192.png', 192], ['apple-touch-icon.png', 180]]) {
  const html = join(tmp, `${size}.html`);
  writeFileSync(html, `<meta charset="utf-8"><style>@font-face{font-family:Prompt;font-weight:700;src:url(data:font/woff2;base64,${font})}body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${readFileSync(join(here, 'icon.svg'), 'utf8')}`);
  execFileSync(process.argv[2], ['--headless=new', `--user-data-dir=${join(tmp, 'p')}`, '--hide-scrollbars', `--window-size=${size},${size}`,
    `--screenshot=${join(here, '..', name)}`, pathToFileURL(html).href], { stdio: 'pipe' });
}
