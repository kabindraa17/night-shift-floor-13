// Draws a schematic PNG of each map and prints validator problems.
// Usage: node scripts/map-preview.mjs <outDir> [mapId...]   (build shared first; needs Google Chrome)
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { MAP_CATALOG, computeAllDoorways, getPlayableArena, validateArena } from '../shared/dist/index.js';

const [outDir, ...ids] = process.argv.slice(2);
if (!outDir) {
  console.error('Usage: node scripts/map-preview.mjs <outDir> [mapId...]');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const line = (s, color, w) =>
  `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`;
const dot = (p, r, color, label = '') =>
  `<circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${color}"/>` +
  (label ? `<text x="${p.x + r + 3}" y="${p.y + 4}" font-size="13" fill="${color}">${esc(label)}</text>` : '');

function toSvg(a) {
  const wps = new Map(a.botWaypoints.map(w => [w.id, w]));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${a.width}" height="${a.height}" style="background:#02040a;font-family:monospace">
${a.rooms.map(r => `<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" fill="${r.floorColor}" stroke="${r.accent ?? '#223'}" stroke-width="2"/><text x="${r.x + 12}" y="${r.y + 26}" font-size="18" fill="#fff" opacity=".75">${esc(r.name)}${r.kind === 'corridor' ? ' (corridor)' : ''}</text>`).join('')}
${(a.decals ?? []).map(d => `<rect x="${d.x - d.width / 2}" y="${d.y - d.height / 2}" width="${d.width}" height="${d.height}" fill="none" stroke="#f0f" stroke-dasharray="4" transform="rotate(${((d.rotation ?? 0) * 180) / Math.PI} ${d.x} ${d.y})"/>`).join('')}
${a.props.map(p => `<rect x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}" fill="${p.solid ? '#64748b' : '#334155'}" fill-opacity="${p.solid ? 0.9 : 0.4}"/><text x="${p.x}" y="${p.y - 3}" font-size="11" fill="#94a3b8">${p.kind}</text>`).join('')}
${a.botWaypoints.flatMap(w => w.neighbors.filter(n => w.id < n && wps.has(n)).map(n => line({ x1: w.x, y1: w.y, x2: wps.get(n).x, y2: wps.get(n).y }, '#a855f755', 3))).join('')}
${computeAllDoorways(a).map(d => line(d, '#22c55e', 6)).join('')}
${a.walls.map(w => line(w, w.kind === 'GLASS' ? '#38bdf8' : '#e2e8f0', 10)).join('')}
${a.spawnPoints.map(s => dot(s, 6, '#4ade80')).join('')}
${a.shafts.map(s => dot(s, 12, '#fb923c', s.id)).join('')}
${a.taskNodes.map(n => dot(n, 9, '#facc15', `${n.taskType}${n.step !== undefined ? ':' + n.step : ''}`)).join('')}
${a.sabotageNodes.map(n => dot(n, 10, '#f43f5e', n.kind)).join('')}
${a.cctvCameras.map(c => dot(c, 8, '#22d3ee', c.name)).join('')}
${a.cctvDeskPos ? dot(a.cctvDeskPos, 10, '#22d3ee', 'CCTV DESK') : ''}
${a.bellPos ? dot(a.bellPos, 14, '#ef4444', 'BELL') : ''}
</svg>`;
}

const browser = await chromium.launch({ channel: 'chrome' });
for (const id of ids.length ? ids : MAP_CATALOG.map(m => m.id)) {
  const arena = getPlayableArena(id);
  const page = await browser.newPage({ viewport: { width: arena.width, height: arena.height }, deviceScaleFactor: 0.6 });
  await page.setContent(`<body style="margin:0">${toSvg(arena)}</body>`);
  const file = join(outDir, `${id}.png`);
  await page.screenshot({ path: file });
  await page.close();
  const problems = validateArena(arena);
  console.log(`${file}: ${problems.length} problem(s)`);
  for (const p of problems) console.log(`  - ${p}`);
}
await browser.close();
