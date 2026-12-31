// Tạo src/features/pictures/pics.json (từ → icon minh họa) từ scripts/pictures-map.txt và bộ Fluent Emoji Flat (Microsoft, MIT).
// Chạy: node scripts/build-pictures.js <đường dẫn icons.json của @iconify-json/fluent-emoji-flat>
import { readFileSync, writeFileSync } from 'node:fs';

const src = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const ALIAS = {
  'hand-gift': 'wrapped-gift', 'hand-holding': 'pinching-hand', poop: 'pile-of-poo',
};
const SKIN = (n) => src.icons[n] || src.icons[`${n}-medium-light`] || src.icons[`${n}-light`];
const flag = (inner) => `<clipPath id="c"><rect x="2" y="6" width="28" height="20" rx="3"/></clipPath><g clip-path="url(#c)">${inner}</g><rect x="2.4" y="6.4" width="27.2" height="19.2" rx="2.6" fill="none" stroke="#000" stroke-opacity=".14" stroke-width=".8"/>`;
const rows = (...c) => c.map((f, i) => `<rect x="2" y="${6 + (20 / c.length) * i}" width="28" height="${20 / c.length + 0.1}" fill="${f}"/>`).join('');
const cols = (...c) => c.map((f, i) => `<rect x="${2 + (28 / c.length) * i}" y="6" width="${28 / c.length + 0.1}" height="20" fill="${f}"/>`).join('');
const star = (cx, cy, r, f, rot = 0) => `<path fill="${f}" d="${Array.from({ length: 10 }, (_, i) => { const a = rot - Math.PI / 2 + (i * Math.PI) / 5; const R = i % 2 ? r * 0.382 : r; return `${i ? 'L' : 'M'}${(cx + R * Math.cos(a)).toFixed(2)} ${(cy + R * Math.sin(a)).toFixed(2)}`; }).join('')}z"/>`;
const tint = (c) => `<circle cx="16" cy="16" r="12.5" fill="${c}" stroke="#000" stroke-opacity=".18"/><path d="M8.5 13a8.5 8.5 0 0 1 6-5.6" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2" stroke-linecap="round"/>`;
const bar = (x, y, rot, gap) => `<g transform="translate(${x} ${y}) rotate(${rot})" stroke="#222" stroke-width=".9">${[-1.4, 0, 1.4].map((dy, i) => (gap.includes(i) ? `<path d="M-2.2 ${dy}h1.9M.3 ${dy}h1.9"/>` : `<path d="M-2.2 ${dy}h4.4"/>`)).join('')}</g>`;
const OWN = {
  'flag-cn': flag(`${rows('#de2910')}${star(7.5, 11.5, 3.2, '#ffde00')}${star(12, 8.4, 1.1, '#ffde00', 0.4)}${star(13.8, 10.6, 1.1, '#ffde00', 0.1)}${star(13.8, 13.4, 1.1, '#ffde00', -0.2)}${star(12, 15.6, 1.1, '#ffde00', 0.5)}`),
  'flag-fr': flag(cols('#0055a4', '#fff', '#ef4135')),
  'flag-de': flag(rows('#111', '#d00', '#ffce00')),
  'flag-ru': flag(rows('#fff', '#0039a6', '#d52b1e')),
  'flag-jp': flag(`${rows('#fff')}<circle cx="16" cy="16" r="5.6" fill="#bc002d"/>`),
  'flag-es': flag('<rect x="2" y="6" width="28" height="20" fill="#c60b1e"/><rect x="2" y="11" width="28" height="10" fill="#ffc400"/>'),
  'flag-gb': flag('<rect x="2" y="6" width="28" height="20" fill="#012169"/><path d="M2 6l28 20M30 6 2 26" stroke="#fff" stroke-width="4"/><path d="M2 6l28 20M30 6 2 26" stroke="#c8102e" stroke-width="1.4"/><path d="M16 6v20M2 16h28" stroke="#fff" stroke-width="6"/><path d="M16 6v20M2 16h28" stroke="#c8102e" stroke-width="3.4"/>'),
  'flag-us': flag(`${rows(...Array.from({ length: 13 }, (_, i) => (i % 2 ? '#fff' : '#b22234')))}<rect x="2" y="6" width="12" height="10.8" fill="#3c3b6e"/>${[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3].map((c) => star(3.9 + c * 2.8, 7.6 + r * 2.5, 0.8, '#fff'))).join('')}`),
  'flag-kr': flag(`${rows('#fff')}<g transform="rotate(34 16 16)"><path d="M11 16a5 5 0 0 1 10 0z" fill="#cd2e3a"/><path d="M11 16a5 5 0 0 0 10 0z" fill="#0047a0"/><circle cx="13.5" cy="16" r="2.5" fill="#cd2e3a"/><circle cx="18.5" cy="16" r="2.5" fill="#0047a0"/></g>${bar(7.4, 10.2, -56, [])}${bar(24.6, 21.8, -56, [0, 1, 2])}${bar(24.6, 10.2, 56, [0, 2])}${bar(7.4, 21.8, 56, [1])}`),
  'tint-white': tint('#ffffff'), 'tint-black': tint('#1c1c1f'), 'tint-red': tint('#e0303a'), 'tint-blue': tint('#2f7de1'), 'tint-green': tint('#2fa35a'),
  'traffic-light': '<rect x="10" y="3" width="12" height="26" rx="4" fill="#4a4a55"/><circle cx="16" cy="8.5" r="3" fill="#e0303a"/><circle cx="16" cy="16" r="3" fill="#f7c531"/><circle cx="16" cy="23.5" r="3" fill="#2fa35a"/>',
  sweater: '<path fill="#e0566f" d="M11 5 5 8 2.5 19l4.5 1 1.5-5v12h15V15l1.5 5 4.5-1L27 8l-6-3c-1 2.4-2.8 3.6-5 3.6S12 7.4 11 5z"/><path stroke="#ffd1dc" stroke-width="1.6" fill="none" d="m8.5 18 2.5-2 2.5 2 2.5-2 2.5 2 2.5-2 2.5 2"/><path fill="#b93a53" d="M8.5 25h15v2.5h-15zM11 5c1 2.4 2.8 3.6 5 3.6S20 7.4 21 5l-1.6-.6C18.6 6 17.5 6.8 16 6.8S13.4 6 12.6 4.4z"/>',
  'man-woman': '<circle cx="10" cy="9" r="4.2" fill="#f2c6a0"/><path fill="#5b3a2c" d="M5.6 9c-.4-4 2-6 4.4-6s4.8 2 4.4 6c-1-2.4-2.4-3-4.4-3s-3.4.6-4.4 3z"/><path fill="#2f7de1" d="M3 28c0-8 2.6-13 7-13s7 5 7 13z"/><circle cx="22" cy="10" r="4.2" fill="#f2c6a0"/><path fill="#2b1a1e" d="M16.6 16c-.6-9 2.2-11.4 5.4-11.4S28 7 27.4 16l-2-1c.4-4-.6-5.6-3.4-6.4-2.8.8-3.8 2.4-3.4 6.4z"/><path fill="#e0566f" d="M15 28c0-8 2.6-12 7-12s7 4 7 12z"/>',
};
const words = {};
const names = new Set();
const bad = [];
for (const line of readFileSync(new URL('./pictures-map.txt', import.meta.url), 'utf8').split(/\r?\n/)) {
  if (!line || line.startsWith('#')) continue;
  const [w, spec] = line.split('=');
  const parts = spec.trim().split('+').map((n) => ALIAS[n] || n);
  for (const n of parts) { if (OWN[n] || SKIN(n)) names.add(n); else bad.push(`${w}: ${n}`); }
  words[w.trim()] = parts;
}
if (bad.length) { console.error('Không có icon:\n' + bad.join('\n')); process.exit(1); }
const icons = {};
for (const n of [...names].sort()) icons[n] = OWN[n] || SKIN(n).body;
const vocab = ['hanngu1', 'hanngu2'].flatMap((f) => readFileSync(new URL(`../data/vocab/${f}.csv`, import.meta.url), 'utf8').split(/\r?\n/).slice(1).map((l) => l.split(',')[1]).filter(Boolean));
const unknown = Object.keys(words).filter((w) => !vocab.includes(w));
writeFileSync(new URL('../src/features/pictures/pics.json', import.meta.url), JSON.stringify({ words }));
writeFileSync(new URL('../src/features/pictures/icons.json', import.meta.url), JSON.stringify(icons));
console.log(`${Object.keys(words).length} từ có hình / ${new Set(vocab).size} từ; ${names.size} icon; ${(JSON.stringify(icons).length / 1024).toFixed(0)} KB`, unknown.length ? `\nkhông thấy trong từ vựng: ${unknown.join(' ')}` : '');
