// Plays the real game in Chrome: the sandbox, the newest mini-games and a bot match on every map.
// Starts its own server and a production client build on spare ports and always stops them.
// Usage: node scripts/e2e-smoke.mjs <screenshotDir>   (build shared first; needs Google Chrome)
// Ports: E2E_SERVER_PORT (3101), E2E_CLIENT_PORT (5273).
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { MAP_CATALOG, TASK_DEFS, getPlayableArena } from '../shared/dist/index.js';

const shotDir = process.argv[2];
if (!shotDir) {
  console.error('Usage: node scripts/e2e-smoke.mjs <screenshotDir>');
  process.exit(1);
}
const shots = resolve(shotDir);
mkdirSync(shots, { recursive: true });

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 3101);
const CLIENT_PORT = Number(process.env.E2E_CLIENT_PORT ?? 5273);
const SERVER_URL = `http://localhost:${SERVER_PORT}`;
const CLIENT_URL = `http://localhost:${CLIENT_PORT}`;
const buildDir = mkdtempSync(join(tmpdir(), 'ns13-e2e-'));

const children = [];
const failures = [];
let browser = null;
let passed = 0;

function start(name, bin, args, cwd, env) {
  const child = spawn(bin, args, { cwd, env: { ...process.env, ...env }, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  child.log = '';
  const keep = d => (child.log = (child.log + d).slice(-4000));
  child.stdout.on('data', keep);
  child.stderr.on('data', keep);
  child.on('error', keep);
  child.label = name;
  children.push(child);
  return child;
}

function stopAll() {
  for (const c of children.splice(0)) {
    if (!c.pid) continue;
    try {
      process.kill(-c.pid, 'SIGTERM'); // The whole group we started, nothing else
    } catch {
      // Already gone
    }
  }
  rmSync(buildDir, { recursive: true, force: true });
}
process.on('exit', stopAll);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(130));

const sleep = ms => new Promise(r => setTimeout(r, ms));

function portInUse(port) {
  return new Promise(done => {
    const s = connect(port, 'localhost');
    s.once('connect', () => (s.destroy(), done(true)));
    s.once('error', () => done(false));
  });
}

async function waitFor(url, child) {
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) break;
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // Not up yet
    }
    await sleep(200);
  }
  throw new Error(`${child.label} did not start:\n${child.log}`);
}

async function check(page, name, fn) {
  try {
    await fn();
    passed++;
    console.log(`ok    ${name}`);
  } catch (err) {
    failures.push(name);
    console.log(`FAIL  ${name}\n      ${String(err.message ?? err).split('\n').slice(0, 4).join('\n      ')}`);
    await page.screenshot({ path: join(shots, `FAIL-${name.replace(/[^a-z0-9]+/gi, '-')}.png`) }).catch(() => {});
  }
}

const shortName = map => map.name.split('—')[0].trim();
const shot = (page, name) => page.screenshot({ path: join(shots, `${name}.png`) });

// ---------------------------------------------------------------- solvers

/** Records the pads that light up while the badge pad plays its sequence. */
function recordPattern() {
  window.__pads = [];
  new MutationObserver(records => {
    for (const r of records) {
      if (r.attributeName === 'data-phase' && r.target.dataset.phase === 'watch') window.__pads = [];
      if (r.attributeName === 'data-lit' && r.target.dataset.lit === 'true') {
        const root = r.target.closest('[data-task="pattern"]');
        if (root?.dataset.phase === 'watch') {
          window.__pads.push([...root.querySelectorAll('[data-lit]')].indexOf(r.target));
        }
      }
    }
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-phase', 'data-lit'] });
}

async function solvePattern(page, withMistake) {
  const root = page.locator('[data-task="pattern"]');
  const pads = root.locator('[data-lit]');
  const readSequence = async (round, length) => {
    await page.locator(`[data-task="pattern"][data-phase="repeat"][data-round="${round}"]`).waitFor({ timeout: 10_000 });
    const seq = await page.evaluate(() => window.__pads);
    if (seq.length !== length) throw new Error(`Round ${round + 1} showed ${seq.length} pads, expected ${length}`);
    return seq;
  };
  if (withMistake) {
    const [first] = await readSequence(0, 3);
    await pads.nth((first + 1) % 6).click();
    await page.locator('[data-task="pattern"][data-phase="mistake"]').waitFor({ timeout: 2000 });
    await page.locator('[data-task="pattern"][data-phase="watch"]').waitFor({ timeout: 3000 });
  }
  for (let round = 0; round < 3; round++) {
    for (const pad of await readSequence(round, 3 + round)) {
      // Mouse in the first round, number keys after that
      if (round === 0) await pads.nth(pad).click();
      else await page.keyboard.press(String(pad + 1));
      await sleep(60);
    }
  }
}

async function solveOrderedTap(page, withMistake) {
  const root = page.locator('[data-task="ordered_tap"]');
  const order = await root.locator('[data-order]').evaluateAll(els => els.map(e => e.dataset.order));
  const slots = await root.locator('[data-snack]').evaluateAll(els => els.map(e => e.dataset.snack));
  if (withMistake) {
    await root.locator(`[data-snack="${order[0]}"]`).click();
    await root.locator(`[data-snack="${order[2]}"]`).click();
    await root.getByText('START OVER').waitFor({ timeout: 2000 });
    await root.getByText('0/5').waitFor({ timeout: 2000 });
  }
  for (const [i, id] of order.entries()) {
    if (i % 2 === 0) await root.locator(`[data-snack="${id}"]`).click();
    else await page.keyboard.press(String(slots.indexOf(id) + 1));
  }
}

async function solveTune(page) {
  for (const label of ['FREQUENCY', 'AMPLITUDE']) {
    const slider = page.locator('[data-task="tune"]').getByLabel(label);
    await slider.focus();
    await slider.press('Home');
    let tuned = false;
    for (let i = 0; i < 60 && !tuned; i++) {
      tuned = ((await slider.getAttribute('aria-valuetext', { timeout: 2000 })) ?? '').endsWith(', tuned');
      if (!tuned) await slider.press('ArrowRight');
    }
    if (!tuned) throw new Error(`${label} never tuned in`);
  }
}

/** Reads the clock and the note, dials the real time in and signs. */
async function solveNightLog(page, withMistake) {
  const root = page.locator('[data-task="night_log"]');
  const [, h, m] = /(\d+):(\d+)/.exec(await root.getByRole('img').getAttribute('aria-label'));
  const real = ((Number(h) % 12) * 60 + Number(m)) - Number(await root.locator('[data-clock-error]').getAttribute('data-clock-error'));
  if (withMistake) {
    await root.getByRole('button', { name: /sign the log/i }).click();
    await root.getByText('NOT THE REAL TIME').waitFor({ timeout: 2000 });
    await page.locator('[data-task="night_log"][data-phase="write"]').waitFor({ timeout: 3000 });
  }
  // The hour with the mouse, the minutes with the keyboard
  for (let i = 0; i < Math.floor(real / 60); i++) await root.getByRole('button', { name: /^hour later/i }).click();
  for (let i = 0; i < (real % 60) / 5; i++) await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
}

/** Tries every set of switches on paper, then flips the smallest one that works. */
async function solveSwitches(page, withMistake) {
  const root = page.locator('[data-task="switches"]');
  const switches = root.locator('[data-on]');
  if (withMistake) {
    await switches.first().click();
    await root.getByRole('button', { name: /undo all/i }).click();
  }
  const on = await switches.evaluateAll(els => els.map(e => e.dataset.on === 'true'));
  const cols = Number(await root.getAttribute('data-cols'));
  const joined = (a, b) => a === b || Math.abs(a - b) === cols || (Math.abs(a - b) === 1 && Math.floor(a / cols) === Math.floor(b / cols));
  const picks = set => on.map((_, i) => i).filter(i => set & (1 << i));
  const works = set => on.every((lit, i) => lit === (picks(set).filter(p => joined(p, i)).length % 2 === 0));
  const [best] = Array.from({ length: 1 << on.length }, (_, set) => set)
    .filter(works)
    .sort((a, b) => picks(a).length - picks(b).length);
  if (best === undefined) throw new Error('This panel cannot be solved');
  for (const [n, i] of picks(best).entries()) {
    if (n % 2 === 0) await switches.nth(i).click();
    else await page.keyboard.press(String(i + 1));
  }
}

async function solvePipes(page, withMistake) {
  const root = page.locator('[data-task="pipes"]');
  const phase = name => page.locator(`[data-task="pipes"][data-phase="${name}"]`);
  await root.locator('[data-loose="true"]').click();
  await phase('turn').waitFor({ timeout: 2000 });
  if (withMistake) {
    // Held without a break, it bangs
    await page.keyboard.down('Space');
    await phase('bang').waitFor({ timeout: 5000 });
    await page.keyboard.up('Space');
    await phase('turn').waitFor({ timeout: 3000 });
  }
  for (let i = 0; i < 30 && (await phase('turn').count()); i++) {
    await page.keyboard.down('Space');
    await sleep(500);
    await page.keyboard.up('Space');
    await sleep(400);
  }
}

async function solveDarkroom(page, withMistake) {
  const phase = name => page.locator(`[data-task="darkroom"][data-phase="${name}"]`);
  if (withMistake) {
    await page.keyboard.press('Space');
    await phase('dipped').waitFor({ timeout: 2000 });
    await page.keyboard.press('Space');
    await phase('ruined').waitFor({ timeout: 2000 });
    await phase('ready').waitFor({ timeout: 3000 });
  }
  for (let bath = 0; bath < 3; bath++) {
    await page.locator(`[data-task="darkroom"][data-phase="ready"][data-bath="${bath}"]`).waitFor({ timeout: 3000 });
    await page.keyboard.press('Space');
    // Lifts from inside the page, so a slow machine cannot miss the moment
    await page.waitForFunction(
      () => {
        const root = document.querySelector('[data-task="darkroom"][data-lift="true"]');
        root?.querySelector('button')?.click();
        return Boolean(root);
      },
      null,
      { timeout: 5000 }
    );
  }
}

const MINIGAMES = [
  { type: 'sign_night_log', view: 'night_log', solve: solveNightLog },
  { type: 'trip_switches', view: 'switches', solve: solveSwitches },
  { type: 'quiet_pipes', view: 'pipes', solve: solvePipes },
  { type: 'develop_photo', view: 'darkroom', solve: solveDarkroom },
  { type: 'badge_pattern', view: 'pattern', solve: solvePattern },
  { type: 'stock_vending', view: 'ordered_tap', solve: solveOrderedTap },
  { type: 'tune_intercom', view: 'tune', solve: solveTune }
];

// ---------------------------------------------------------------- scenarios

async function openLanding(context, problems) {
  const page = await context.newPage();
  page.on('pageerror', e => problems.push(`page error: ${e.message}`));
  page.on('console', m => {
    if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) problems.push(`console: ${m.text()} (${m.location().url})`);
  });
  await page.goto(CLIENT_URL);
  await page.getByLabel(/your name/i).fill('Smoke');
  return page;
}

async function runSandbox(context, problems) {
  const quick = await openLanding(context, problems);
  await check(quick, 'sandbox: one-click start', async () => {
    await quick.getByRole('button', { name: /tester sandbox/i }).click();
    await quick.getByText('TESTER SANDBOX').first().waitFor({ timeout: 15_000 });
  });
  await quick.close();

  // The rest uses a sandbox from the lobby, where the Night Manager can be switched off.
  // Otherwise it can catch the idle tester halfway through a mini-game.
  const page = await openLanding(context, problems);
  await page.getByRole('button', { name: /create lobby/i }).click();
  await page.getByLabel('Game Mode').selectOption('sandbox', { timeout: 15_000 });
  await page.getByRole('checkbox', { name: 'Night Manager' }).click();
  await page.getByRole('checkbox', { name: 'Night Manager', checked: false }).waitFor({ timeout: 5000 });
  await page.getByRole('button', { name: /start shift/i }).click();
  await page.getByText('TESTER SANDBOX').first().waitFor({ timeout: 15_000 });
  await sleep(1000);

  for (const [i, map] of MAP_CATALOG.entries()) {
    await check(page, `sandbox ${map.id}: switch map`, async () => {
      await page.getByRole('button', { name: /^world$/i }).click();
      await page.getByRole('button', { name: new RegExp(`^${shortName(map)}`) }).click();
      await sleep(1200);
      await shot(page, `sandbox-${map.id}`);
    });
    await page.getByRole('button', { name: /^tasks/i }).click();
    const consoles = getPlayableArena(map.id).taskNodes;
    for (const game of MINIGAMES) {
      const { name, steps } = TASK_DEFS[game.type];
      const launch = page.getByRole('button', { name: new RegExp(`^${name}`) });
      if (!consoles.some(n => n.taskType === game.type)) {
        await check(page, `sandbox ${map.id}: ${game.type} is off, as this map has no console for it`, async () => {
          if (await launch.isEnabled({ timeout: 3000 })) throw new Error('The task can be started without a console');
        });
        continue;
      }
      for (let step = 0; step < steps; step++) {
        const label = steps > 1 ? `${game.type} ${step + 1}/${steps}` : game.type;
        await check(page, `sandbox ${map.id}: solve ${label}`, async () => {
          const toast = page.getByText(step + 1 < steps ? `STEP ${step + 1}/${steps} COMPLETE!` : 'TASK COMPLETED!');
          await page.evaluate(() => (window.__pads = []));
          await launch.click();
          const view = page.locator(`[data-task="${game.view}"]`);
          await view.waitFor({ timeout: 5000 });
          await sleep(700);
          await shot(page, `task-${map.id}-${label.replace(/\W+/g, '-')}`);
          await game.solve(page, i === 0);
          await toast.waitFor({ timeout: 8000 });
          await view.waitFor({ state: 'detached', timeout: 5000 });
          await toast.waitFor({ state: 'detached', timeout: 5000 });
        });
        // Leave a half-finished game behind so it cannot fail the next check too
        if (await page.locator('[data-task]').count()) await page.keyboard.press('Escape');
      }
    }
  }
  await page.close();
}

async function runMatches(context, problems) {
  const page = await openLanding(context, problems);
  await page.getByRole('button', { name: /create lobby/i }).click();
  const startButton = page.getByRole('button', { name: /start shift/i });
  await startButton.waitFor({ timeout: 15_000 });
  await shot(page, 'lobby');

  for (const map of MAP_CATALOG) {
    await check(page, `match ${map.id}: starts and runs with bots`, async () => {
      await page.getByRole('button', { name: new RegExp(shortName(map)) }).first().click();
      await sleep(300);
      await startButton.click();
      await startButton.waitFor({ state: 'detached', timeout: 10_000 });
      await sleep(6000); // Role reveal, then a few seconds of play
      await page.keyboard.down('d');
      await sleep(600);
      await page.keyboard.up('d');
      await shot(page, `match-${map.id}`);
      const health = await (await fetch(`${SERVER_URL}/health`)).json();
      if (!health.ok || health.activeRooms < 1) throw new Error(`Unhealthy server: ${JSON.stringify(health)}`);
    });
    if (!(await startButton.count())) {
      await page.getByTitle('Return to Elevator Lobby').click({ timeout: 5000 });
      await startButton.waitFor({ timeout: 10_000 });
    }
  }
  await page.close();
}

// ---------------------------------------------------------------- main

try {
  for (const port of [SERVER_PORT, CLIENT_PORT]) {
    if (await portInUse(port)) throw new Error(`Port ${port} is in use; set E2E_SERVER_PORT / E2E_CLIENT_PORT`);
  }
  const vite = join(ROOT, 'client/node_modules/.bin/vite');
  const build = spawnSync(vite, ['build', '--outDir', buildDir, '--emptyOutDir'], {
    cwd: join(ROOT, 'client'),
    env: { ...process.env, VITE_SERVER_URL: SERVER_URL },
    encoding: 'utf8'
  });
  if (build.status !== 0) throw new Error(`Client build failed:\n${build.stderr}`);

  const server = start('server', join(ROOT, 'server/node_modules/.bin/tsx'), ['src/index.ts'], join(ROOT, 'server'), {
    PORT: String(SERVER_PORT),
    HOST: '0.0.0.0',
    CLIENT_ORIGIN: CLIENT_URL
  });
  const client = start('client', vite, ['preview', '--outDir', buildDir, '--port', String(CLIENT_PORT), '--strictPort'], join(ROOT, 'client'), {});
  await waitFor(`${SERVER_URL}/health`, server);
  await waitFor(CLIENT_URL, client);

  browser = await chromium.launch({ channel: 'chrome' });
  const problems = [];
  for (const [name, run] of [['sandbox', runSandbox], ['matches', runMatches]]) {
    const context = await browser.newContext({ viewport: { width: 1360, height: 860 } });
    await context.addInitScript(recordPattern);
    try {
      await run(context, problems);
    } catch (err) {
      failures.push(name);
      console.log(`FAIL  ${name} stopped early\n      ${String(err.message ?? err).split('\n').slice(0, 4).join('\n      ')}`);
      const [page] = context.pages();
      if (page) await shot(page, `FAIL-${name}`).catch(() => {});
    }
    await context.close();
  }
  for (const child of children) {
    if (child.exitCode !== null) failures.push(`${child.label} crashed:\n${child.log}`);
  }

  const unique = [...new Set(problems)];
  for (const p of unique) console.log(`BROWSER ERROR  ${p}`);
  console.log(`\n${passed} passed, ${failures.length} failed, ${unique.length} browser error(s). Screenshots: ${shots}`);
  process.exitCode = failures.length || unique.length ? 1 : 0;
} catch (err) {
  console.error(err.message ?? err);
  process.exitCode = 1;
} finally {
  await browser?.close();
  stopAll();
}
process.exit();
