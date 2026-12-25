// Usage: npm ci && npm run build. Writes app.css, vendor/, fonts/ and sw.js next to index.html.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(process.argv[2] || join(here, '..'));
const mod = p => join(here, 'node_modules', p);
mkdirSync(join(out, 'vendor'), { recursive: true });
mkdirSync(join(out, 'fonts'), { recursive: true });

// Put the icons the app uses into index.html
const catIcons = readFileSync(join(out, 'categories.js'), 'utf8').match(/CAT_ICONS = \[(.*?)\]/)[1].match(/[\w-]+/g);
const icons = [...catIcons, 'chat-circle-dots'].map(n => [n, `regular/${n}`])
  .concat(['plus-circle', 'chart-pie-slice', 'list-bullets', 'folder-simple'].flatMap(n => [[n, `regular/${n}`], [`${n}-fill`, `fill/${n}-fill`]]))
  .concat(['caret-left', 'caret-right', 'magnifying-glass', 'x', 'table', 'export', 'cloud-arrow-up', 'cloud-arrow-down', 'trash', 'repeat', 'warning', 'printer', 'caret-up', 'caret-down', 'squares-four'].map(n => [n, `bold/${n}-bold`]));
const symbols = icons.map(([id, file]) => {
  const svg = readFileSync(mod(`@phosphor-icons/core/assets/${file}.svg`), 'utf8');
  return `<symbol id="i-${id}" viewBox="0 0 256 256">${svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'))}</symbol>`;
}).join('');
const page = readFileSync(join(out, 'index.html'), 'utf8');
writeFileSync(join(out, 'index.html'), page.replace(/<!-- icons:start -->.*<!-- icons:end -->/s,
  () => `<!-- icons:start --><svg width="0" height="0" class="absolute" aria-hidden="true">${symbols}</svg><!-- icons:end -->`));

execFileSync(process.execPath, [mod('tailwindcss/lib/cli.js'), '-c', join(here, 'tailwind.config.cjs'),
  '-i', join(here, 'app.src.css'), '-o', join(out, 'app.css'), '--minify',
  '--content', ['index.html', 'cloud.js', 'categories.js', 'plan.js'].map(f => join(out, f).replaceAll('\\', '/')).join(',')], { stdio: 'pipe', cwd: here });

const vendor = (from, to) => writeFileSync(join(out, 'vendor', to), readFileSync(mod(from), 'utf8')
  .replace(/https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\/firebase-app\.js/g, './firebase-app.js')
  .replace(/\n?\/\/# sourceMappingURL=.*\s*$/, '\n'));
vendor('firebase/firebase-app.js', 'firebase-app.js');
vendor('firebase/firebase-firestore.js', 'firebase-firestore.js');
vendor('chart.js/dist/chart.umd.js', 'chart.umd.js');

const fonts = ['thai', 'latin'].flatMap(s => [400, 500, 600, 700].map(w => `prompt-${s}-${w}`));
for (const f of fonts) copyFileSync(mod(`@fontsource/prompt/files/${f}-normal.woff2`), join(out, 'fonts', `${f}.woff2`));
copyFileSync(mod('@fontsource/prompt/LICENSE'), join(out, 'fonts', 'LICENSE.txt'));

// Tie each file to its content, so a browser cache can never mix files from two versions
let html = readFileSync(join(out, 'index.html'), 'utf8');
for (const f of ['apple-touch-icon.png', 'app.css', 'config.js', 'cloud.js', 'categories.js', 'plan.js', 'vendor/chart.umd.js']) {
  const hash = createHash('sha256').update(readFileSync(join(out, f))).digest('hex').slice(0, 8);
  const ref = new RegExp(`(href|src)="${f.replaceAll('.', '\\.')}(\\?v=\\w+)?"`, 'g');
  if (html.search(ref) < 0) throw new Error(`index.html does not load ${f}`);
  html = html.replace(ref, `$1="${f}?v=${hash}"`);
}
writeFileSync(join(out, 'index.html'), html);

const files = ['index.html', 'app.css', 'config.js', 'cloud.js', 'categories.js', 'plan.js', 'apple-touch-icon.png', 'icon-192.png',
  'vendor/chart.umd.js', 'vendor/firebase-app.js', 'vendor/firebase-firestore.js', ...fonts.map(f => `fonts/${f}.woff2`)];
const sums = Object.fromEntries(files.map(f =>
  [f, 'sha256-' + createHash('sha256').update(readFileSync(join(out, f))).digest('base64')]));
const version = createHash('sha256').update(JSON.stringify(sums)).digest('hex').slice(0, 12);
writeFileSync(join(out, 'sw.js'), readFileSync(join(here, 'sw.src.js'), 'utf8')
  .replace('// Generated from', '// Do not edit. Generated from')
  .replace('__VERSION__', version).replace('__FILES__', JSON.stringify(sums, null, 2)));
console.log('built', version);
