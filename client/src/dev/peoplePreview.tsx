import { createRoot } from 'react-dom/client';
import { SHIFT_BOTS, type KillAnimationStyle, type ShiftBotId } from '@ns13/shared';
import { BotAvatar } from '../components/BotAvatar';
import { EliminatedCutscene } from '../components/EliminatedCutscene';
import { KillAnimationCanvas } from '../components/KillAnimationCanvas';
import { drawCuffs } from '../engine/art/cuffs';
import { NightManagerSprite } from '../engine/art/nightManager';
import { drawDownedBot, drawShiftBot, type DrawShiftBotOptions } from '../engine/drawShiftBot';
import type { RenderedPlayer } from '../engine/Interpolator';
import '../index.css';

/**
 * Dev-only contact sheets of every character.
 * ?view=directions|walk|states|cuffs|portraits|downed|cutscene  ?zoom=<n>  ?t=<sec> freezes animation
 * ?only=<id,id>  ?manager adds the Night Manager
 * For the cutscene: ?only=<killer,victim>  ?style=<kill style>  ?cause=<takedown|stun|misfire>  ?full adds its titles
 */
const params = new URLSearchParams(window.location.search);
const view = params.get('view') ?? 'directions';
const zoom = Number(params.get('zoom') ?? 1.32);
const frozen = params.get('t');
const only = params.get('only')?.split(',');
const bots = SHIFT_BOTS.filter(b => !only || only.includes(b.id));
const root = document.getElementById('root') as HTMLElement;

function person(botId: ShiftBotId, patch: Partial<RenderedPlayer> = {}): RenderedPlayer {
  return {
    id: botId,
    name: SHIFT_BOTS.find(b => b.id === botId)?.name ?? botId,
    botId,
    isBot: false,
    isHost: false,
    connected: true,
    alive: true,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    aimAngle: Math.PI / 2,
    watchingCctv: false,
    workingTask: false,
    disguisedAsBotId: null,
    disguisedName: null,
    inShaft: false,
    shieldedForViewer: false,
    allyForViewer: false,
    spawnProtected: false,
    emote: null,
    isLocal: false,
    ...patch
  };
}

const DIRECTIONS = [2, 1, 0, 7, 6, 5, 4, 3].map(i => (i * Math.PI) / 4);

type State = [label: string, player: Partial<RenderedPlayer>, options?: Partial<DrawShiftBotOptions>];
const STATES: State[] = [
  ['local', { isLocal: true, isHost: true }],
  ['ally', { allyForViewer: true }],
  ['task', { workingTask: true, aimAngle: 0.4 }],
  ['repair', { workingTask: true, aimAngle: 2.6 }, { alertActive: true }],
  ['task away', { workingTask: true, aimAngle: -1.2 }],
  ['cctv', { watchingCctv: true, aimAngle: 0 }],
  ['ghost', { alive: false }],
  ['ghost local', { alive: false, isLocal: true, aimAngle: 0 }],
  ['lost', { connected: false }],
  ['spawn', { spawnProtected: true }],
  ['shield', {}, { shieldedForViewer: true }],
  ['alert', {}, { alertActive: true }],
  ['disguise', { disguisedAsBotId: 'mei', disguisedName: 'Ivory' }],
  ['strike 0', { aimAngle: 0 }, { attackPoseT: 0.1 }],
  ['strike 1', { aimAngle: 0 }, { attackPoseT: 0.5 }],
  ['stun', { aimAngle: 2.4 }, { attackPoseT: 0.5, attackAccent: '#38BDF8' }]
];

type Cell = (ctx: CanvasRenderingContext2D, botId: ShiftBotId, column: number, timeSec: number) => void;

const VIEWS: Record<string, { columns: number; width: number; cell: Cell; labels?: string[] }> = {
  directions: {
    columns: 8,
    width: 62,
    cell: (ctx, botId, i, timeSec) =>
      drawShiftBot(ctx, { player: person(botId, { aimAngle: DIRECTIONS[i] }), timeSec, hideNamePill: true })
  },
  walk: {
    columns: 12,
    width: 62,
    cell: (ctx, botId, i, timeSec) => {
      const aimAngle = [0, Math.PI / 2, -Math.PI / 2][Math.floor(i / 4)];
      const player = person(botId, { aimAngle, vx: Math.cos(aimAngle) * 200, vy: Math.sin(aimAngle) * 200 });
      drawShiftBot(ctx, { player, timeSec: timeSec + (i % 4) * 0.131, hideNamePill: true });
    }
  },
  states: {
    columns: STATES.length,
    width: 88,
    labels: STATES.map(s => s[0]),
    cell: (ctx, botId, i, timeSec) =>
      drawShiftBot(ctx, { player: person(botId, STATES[i][1]), timeSec, ...STATES[i][2] })
  },
  cuffs: {
    columns: 4,
    width: 180,
    cell: (ctx, botId, i, timeSec) => {
      const gap = [20, 34, 46, 60][i];
      const a = person(botId, { x: -gap, aimAngle: DIRECTIONS[i * 2] });
      const b = person('brown', { id: 'other', x: gap, aimAngle: DIRECTIONS[i] });
      for (const player of [a, b]) drawShiftBot(ctx, { player, timeSec });
      drawCuffs(ctx, { a: { x: -gap, y: 0 }, b: { x: gap, y: 0 } }, [a, b]);
    }
  },
  downed: {
    columns: 6,
    width: 104,
    cell: (ctx, botId, i, timeSec) => drawDownedBot(ctx, 0, 0, botId, timeSec, [1, 0.1, 0.3, 0.5, 0.75, 1][i])
  }
};

function drawSheet(spec: (typeof VIEWS)[string]): void {
  const rowH = 78;
  const dpr = window.devicePixelRatio || 1;
  const canvas = document.createElement('canvas');
  const width = (spec.columns * spec.width + 40) * zoom;
  const height = (bots.length * rowH + 30) * zoom;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.background = '#3A4458';
  canvas.style.width = `${width}px`;
  root.append(canvas);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const manager = new NightManagerSprite();
  let drawMs = 0;
  const draw = (nowMs: number) => {
    const t = frozen === null ? nowMs / 1000 : Number(frozen);
    ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const started = performance.now();
    bots.forEach((bot, row) => {
      for (let i = 0; i < spec.columns; i++) {
        ctx.save();
        ctx.translate((i + 0.5) * spec.width, row * rowH + 58);
        spec.cell(ctx, bot.id, i, t);
        ctx.restore();
      }
    });
    drawMs = drawMs * 0.95 + (performance.now() - started) * 0.05;
    canvas.dataset.drawMs = drawMs.toFixed(3);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '9px sans-serif';
    ctx.textAlign = 'center';
    spec.labels?.forEach((label, i) => ctx.fillText(label, (i + 0.5) * spec.width, 9));
    if (params.has('manager')) {
      for (const item of manager.items(ctx, { x: spec.width * 2, y: 136, angle: 1, mode: 'roam' }, nowMs)) item.draw();
    }
    if (frozen === null) requestAnimationFrame(draw);
  };
  draw(performance.now());
}

if (view === 'portraits') {
  createRoot(root).render(
    <div className="flex flex-col gap-2 p-3">
      {bots.map(b => (
        <div key={b.id} className="flex items-end gap-3">
          {[24, 30, 38, 44, 56, 66, 84, 104].map(size => (
            <BotAvatar key={size} botId={b.id} size={size} className="bg-slate-900" />
          ))}
          <BotAvatar botId={b.id} size={40} dead className="bg-slate-900" />
          <BotAvatar botId={b.id} size={104} dead className="bg-slate-900" />
          <span className="text-xs text-slate-300">
            {b.colorName}, {b.job}
          </span>
        </div>
      ))}
    </div>
  );
} else if (view === 'cutscene') {
  const [attacker = 'red', victim = 'elena'] = only ?? [];
  const cause = (params.get('cause') ?? 'takedown') as 'takedown' | 'stun' | 'misfire';
  const killStyle = (params.get('style') ?? 'blade_slash') as KillAnimationStyle;
  const attackerBotId = attacker as ShiftBotId;
  const victimBotId = victim as ShiftBotId;
  createRoot(root).render(
    params.has('full') ? (
      <EliminatedCutscene
        data={{ attackerBotId, victimBotId, attackerName: 'Ana', victimName: 'Ben', cause, killStyle, perspective: 'victim' }}
        onDismiss={() => undefined}
      />
    ) : (
      <div style={{ width: 720 }}>
        <KillAnimationCanvas {...{ attackerBotId, victimBotId, cause, killStyle }} durationMs={2500} />
      </div>
    )
  );
} else {
  drawSheet(VIEWS[view] ?? VIEWS.directions);
}
