import { BUILDING_RADIUS, type Building, type Town } from './town';
import { building, REACH, target, type Car, type GameState } from './engine';
import { TUNING } from './tuning';
import { ROAD_HALF_WIDTH, YARD } from './world';

// Draws one frame of Truck Town on a 2D canvas. Everything here is looks only.

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  /** A short text or emoji instead of a confetti square. */
  text?: string;
}

export interface Scenery {
  trees: { x: number; y: number; emoji: string }[];
  tufts: { x: number; y: number }[];
  ponds: { x: number; y: number; rx: number; ry: number }[];
}

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

const CONFETTI = ['#ff6b6b', '#ffd43b', '#69db7c', '#4dabf7', '#da77f2', '#ff922b'];

export function confetti(x: number, y: number, count: number): Particle[] {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    const v = 220 + Math.random() * 380;
    return {
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 200,
      life: 1.2 + Math.random() * 0.6,
      color: CONFETTI[i % CONFETTI.length],
    };
  });
}

export function makeScenery(town: Town): Scenery {
  let s = town.width * 7 + town.height;
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  const nearRoad = (x: number, y: number) =>
    town.roads.some((r) => {
      const a = building(town, r.a);
      const b = building(town, r.b);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(a.x + dx * t - x, a.y + dy * t - y) < ROAD_HALF_WIDTH + 40;
    });
  const clear = (x: number, y: number, r: number) =>
    !town.buildings.some((b) => Math.hypot(b.x - x, b.y - y) < BUILDING_RADIUS + 80 + r) &&
    !town.roads.some((road) => {
      const a = building(town, road.a);
      const b = building(town, road.b);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(a.x + dx * t - x, a.y + dy * t - y) < ROAD_HALF_WIDTH + 30 + r;
    }) &&
    !town.stars.some((st) => Math.hypot(st.x - x, st.y - y) < 50 + r);
  // A few ponds where there is room for them.
  const ponds: Scenery['ponds'] = [];
  for (let i = 0; i < 60 && ponds.length < 3; i++) {
    const rx = 70 + rand() * 60;
    const ry = rx * (0.55 + rand() * 0.2);
    const x = 100 + rand() * (town.width - 200);
    const y = 100 + rand() * (town.height - 200);
    if (clear(x, y, rx) && !ponds.some((p) => Math.hypot(p.x - x, p.y - y) < 400)) {
      ponds.push({ x, y, rx, ry });
    }
  }
  const trees: Scenery['trees'] = [];
  for (let i = 0; i < 140 && trees.length < 70; i++) {
    const x = 60 + rand() * (town.width - 120);
    const y = 60 + rand() * (town.height - 120);
    if (town.buildings.some((b) => Math.hypot(b.x - x, b.y - y) < BUILDING_RADIUS + 120)) continue;
    if (nearRoad(x, y)) continue;
    if (town.stars.some((st) => Math.hypot(st.x - x, st.y - y) < 70)) continue;
    if (ponds.some((p) => Math.hypot(p.x - x, p.y - y) < p.rx + 40)) continue;
    const r = rand();
    const look = r < 0.5 ? '🌳' : r < 0.65 ? '🌲' : r < 0.75 ? '🏡' : r < 0.88 ? '🌷' : '🌻';
    trees.push({ x, y, emoji: look });
  }
  const tufts = Array.from({ length: 260 }, () => ({
    x: rand() * town.width,
    y: rand() * town.height,
  }));
  return { trees, tufts, ponds };
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function emoji(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number) {
  ctx.font = `${size}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

/**
 * How a road looks so far: today's roads are grey, and a road turns green (new) or
 * orange (changed) once a delivery has added a relationship to it. Null: not built yet.
 */
export type RoadKind = 'road' | 'broken' | 'faded';

export function roadLook(
  town: Town,
  s: GameState,
  roadId: string,
): { edge: string; mini: string; kind: RoadKind; refused: boolean } | null {
  const road = town.roads.find((r) => r.id === roadId)!;
  const done = town.missions.slice(0, s.mission).filter((m) => m.roadId === roadId);
  const showed = done.filter((m) => s.outcomes[m.id] !== 'no-show');
  const refused = done.some((m) => s.outcomes[m.id] === 'no-show');
  const alive = road.baselineIds.filter((id) => !s.faded.includes(id));
  if (showed.some((m) => m.status === 'changed'))
    return { edge: '#ff922b', mini: '#ff922b', kind: 'road', refused };
  if (showed.length > 0) return { edge: '#20c997', mini: '#12b886', kind: 'road', refused };
  if (alive.length > 0) return { edge: '#d9d2c3', mini: '#868e96', kind: 'road', refused };
  if (road.baselineIds.length > 0)
    return { edge: '#d9d2c3', mini: '#ced4da', kind: 'faded', refused };
  if (refused) return { edge: '#e03131', mini: '#e03131', kind: 'broken', refused };
  return null;
}

function drawBroken(ctx: CanvasRenderingContext2D, a: Building, b: Building) {
  ctx.lineCap = 'butt';
  ctx.strokeStyle = 'rgba(224, 49, 49, 0.85)';
  ctx.lineWidth = 30;
  ctx.setLineDash([60, 46]);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawMarker(ctx: CanvasRenderingContext2D, a: Building, b: Building, text: string) {
  const x = (a.x + b.x) / 2;
  const y = (a.y + b.y) / 2;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x, y, 30, 0, Math.PI * 2);
  ctx.fill();
  emoji(ctx, text, x, y, 36);
}

/** A two-lane road: shoulder in the road's colour, asphalt, white edge lines, yellow centre line. */
function drawRoad(ctx: CanvasRenderingContext2D, a: Building, b: Building, edge: string) {
  const half = TUNING.road.asphaltHalf;
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const nx = -(b.y - a.y) / len;
  const ny = (b.x - a.x) / len;
  const line = (off: number) => {
    ctx.beginPath();
    ctx.moveTo(a.x + nx * off, a.y + ny * off);
    ctx.lineTo(b.x + nx * off, b.y + ny * off);
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  ctx.strokeStyle = edge;
  ctx.lineWidth = half * 2 + 16;
  line(0);
  ctx.strokeStyle = '#5b5f66';
  ctx.lineWidth = half * 2;
  line(0);
  ctx.lineCap = 'butt';
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 4;
  line(half - 8);
  line(-(half - 8));
  ctx.strokeStyle = '#ffe066';
  ctx.lineWidth = 5;
  ctx.setLineDash([26, 22]);
  line(0);
  ctx.setLineDash([]);
}

function drawBuilding(ctx: CanvasRenderingContext2D, b: Building, glow: boolean, t: number) {
  const size = BUILDING_RADIUS * 1.7;
  if (glow) {
    const pulse = 1 + Math.sin(t * 5) * 0.08;
    ctx.fillStyle = 'rgba(255, 236, 120, 0.45)';
    ctx.beginPath();
    ctx.arc(b.x, b.y, (REACH - 24) * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd43b';
    ctx.lineWidth = 8;
    ctx.setLineDash([18, 14]);
    ctx.lineDashOffset = -t * 60;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
  }
  // Shadow, walls, roof stripe.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  roundRect(ctx, b.x - size / 2 + 8, b.y - size / 2 + 12, size, size, 28);
  ctx.fill();
  ctx.fillStyle = b.color;
  roundRect(ctx, b.x - size / 2, b.y - size / 2, size, size, 28);
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#fff';
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(b.x, b.y - 6, 50, 0, Math.PI * 2);
  ctx.fill();
  emoji(ctx, b.emoji, b.x, b.y - 4, 62);

  // Name tag.
  ctx.font = '600 22px Geist, system-ui, sans-serif';
  const w = ctx.measureText(b.name).width + 28;
  ctx.fillStyle = '#fff';
  roundRect(ctx, b.x - w / 2, b.y + size / 2 + 8, w, 36, 18);
  ctx.fill();
  ctx.fillStyle = '#1a1814';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.name, b.x, b.y + size / 2 + 27);
}

function drawTruck(ctx: CanvasRenderingContext2D, s: GameState) {
  const { x, y, angle } = s.truck;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  roundRect(ctx, -44, -22, 92, 50, 10);
  ctx.fill();
  // Trailer.
  ctx.fillStyle = '#f1f3f5';
  roundRect(ctx, -48, -26, 62, 52, 8);
  ctx.fill();
  ctx.strokeStyle = '#1c7ed6';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Cab.
  ctx.fillStyle = '#1c7ed6';
  roundRect(ctx, 16, -24, 34, 48, 9);
  ctx.fill();
  ctx.fillStyle = '#a5d8ff';
  roundRect(ctx, 36, -18, 10, 36, 4);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#222';
  for (const [wx, wy] of [
    [-38, -29],
    [-38, 23],
    [-8, -29],
    [-8, 23],
    [28, -29],
    [28, 23],
  ]) {
    roundRect(ctx, wx, wy, 14, 6, 2);
    ctx.fill();
  }
  if (s.carrying) {
    ctx.rotate(-angle);
    emoji(ctx, '📦', -6, -2, 40);
  }
  ctx.restore();
}

function drawCar(ctx: CanvasRenderingContext2D, c: Car) {
  if (c.alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = c.alpha;
  ctx.translate(c.x, c.y);
  ctx.rotate(c.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  roundRect(ctx, -20, -10, 44, 26, 8);
  ctx.fill();
  ctx.fillStyle = c.color;
  roundRect(ctx, -24, -14, 48, 28, 9);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  roundRect(ctx, 2, -10, 12, 20, 3);
  ctx.fill();
  // Hazard lights while it waits on the shoulder for the truck to pass.
  if (c.asideFor > 0 && Math.floor(c.asideFor * 4) % 2 === 0) {
    ctx.fillStyle = '#ffa94d';
    for (const [hx, hy] of [
      [-24, -14],
      [-24, 10],
      [20, -14],
      [20, 10],
    ]) {
      ctx.fillRect(hx, hy, 5, 4);
    }
  }
  ctx.restore();
}

/** Draws the world, then the screen-space bits: the pointer arrow and the mini-map. */
export function drawFrame(
  ctx: CanvasRenderingContext2D,
  town: Town,
  s: GameState,
  scenery: Scenery,
  particles: Particle[],
  cam: Camera,
  view: { w: number; h: number },
  opts: { minimap?: boolean } = {},
) {
  const t = s.time;
  ctx.save();
  ctx.fillStyle = '#86cf72';
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.translate(view.w / 2, view.h / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  // Ground.
  ctx.fillStyle = '#7cc86b';
  ctx.fillRect(0, 0, town.width, town.height);
  ctx.fillStyle = '#6fbb5f';
  for (const tuft of scenery.tufts) ctx.fillRect(tuft.x, tuft.y, 10, 4);
  for (const p of scenery.ponds) {
    ctx.fillStyle = '#5fb0d9';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d8efc9';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(p.x - p.rx * 0.3, p.y - p.ry * 0.3, p.rx * 0.3, p.ry * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#5a9e4b';
  ctx.lineWidth = 16;
  ctx.strokeRect(0, 0, town.width, town.height);

  // The road to the next stop, as a dotted "plan" line.
  const m = town.missions[s.mission];
  if (m && !s.done) {
    const a = building(town, m.from);
    const b = building(town, m.to);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.setLineDash([2, 30]);
    ctx.lineDashOffset = -t * 50;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
  }

  // Each building stands in a paved yard. It counts as road, so it should look like one.
  for (const b of town.buildings) {
    ctx.fillStyle = 'rgba(232, 224, 204, 0.55)';
    ctx.beginPath();
    ctx.arc(b.x, b.y, YARD - 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(201, 193, 175, 0.8)';
    ctx.lineWidth = 6;
    ctx.setLineDash([18, 14]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Roads: today's, then the ones built by deliveries.
  for (const r of town.roads) {
    const look = roadLook(town, s, r.id);
    if (!look) continue;
    const a = building(town, r.a);
    const b = building(town, r.b);
    if (look.kind === 'broken') drawBroken(ctx, a, b);
    else {
      ctx.globalAlpha = look.kind === 'faded' ? 0.3 : 1;
      drawRoad(ctx, a, b, look.edge);
      ctx.globalAlpha = 1;
    }
  }
  // Markers on top: a no-show and a faded relationship are named on the road itself.
  for (const r of town.roads) {
    const look = roadLook(town, s, r.id);
    if (!look) continue;
    const a = building(town, r.a);
    const b = building(town, r.b);
    if (look.refused || look.kind === 'broken') drawMarker(ctx, a, b, '🚫');
    else if (look.kind === 'faded' || r.baselineIds.some((id) => s.faded.includes(id)))
      drawMarker(ctx, a, b, '🍂');
  }

  for (const tree of scenery.trees)
    emoji(
      ctx,
      tree.emoji,
      tree.x,
      tree.y,
      tree.emoji === '🌳' || tree.emoji === '🌲' ? 58 : tree.emoji === '🏡' ? 50 : 34,
    );

  town.stars.forEach((st, i) => {
    if (s.starsLeft[i]) emoji(ctx, '⭐', st.x, st.y + Math.sin(t * 4 + i) * 5, 36);
  });

  const goal = target(town, s);
  for (const b of town.buildings) drawBuilding(ctx, b, goal?.id === b.id, t);

  // Bouncing arrow and a waiting box over the next stop.
  if (goal) {
    const bob = Math.sin(t * 6) * 10;
    if (!s.carrying) emoji(ctx, '📦', goal.x + 64, goal.y - 70 + bob * 0.5, 46);
    emoji(ctx, '⬇️', goal.x, goal.y - BUILDING_RADIUS - 70 + bob, 64);
  }

  for (const c of s.traffic.cars) drawCar(ctx, c);
  drawTruck(ctx, s);

  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    if (p.text) {
      ctx.font = '700 34px Geist, system-ui, sans-serif';
      emoji(ctx, p.text, p.x, p.y, 34);
    } else {
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 6, p.y - 4, 12, 8);
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Edge arrow when the next stop is off screen.
  if (goal) {
    const sx = (goal.x - cam.x) * cam.zoom + view.w / 2;
    const sy = (goal.y - cam.y) * cam.zoom + view.h / 2;
    const pad = 56;
    const off = sx < 0 || sy < 0 || sx > view.w || sy > view.h;
    if (off) {
      const cx = view.w / 2;
      const cy = view.h / 2;
      const ang = Math.atan2(sy - cy, sx - cx);
      const kx = (cx - pad) / Math.abs(Math.cos(ang) || 1e-6);
      const ky = (cy - pad) / Math.abs(Math.sin(ang) || 1e-6);
      const r = Math.min(kx, ky);
      const ax = cx + Math.cos(ang) * r;
      const ay = cy + Math.sin(ang) * r;
      const pulse = 1 + Math.sin(t * 6) * 0.08;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.fillStyle = '#ffd43b';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 36 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(48 * pulse, 0);
      ctx.lineTo(30, -16);
      ctx.lineTo(30, 16);
      ctx.closePath();
      ctx.fillStyle = '#ffd43b';
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      emoji(ctx, goal.emoji, ax, ay, 34);
    }
  }

  if (opts.minimap !== false) drawMinimap(ctx, town, s, view);
}

function drawMinimap(
  ctx: CanvasRenderingContext2D,
  town: Town,
  s: GameState,
  view: { w: number; h: number },
) {
  const w = Math.min(220, view.w * 0.32);
  const h = (w * town.height) / town.width;
  const x0 = 14;
  const y0 = view.h - h - 14;
  const k = w / town.width;
  ctx.save();
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = '#fff';
  roundRect(ctx, x0 - 6, y0 - 6, w + 12, h + 12, 14);
  ctx.fill();
  ctx.fillStyle = '#b7e4a8';
  roundRect(ctx, x0, y0, w, h, 10);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineCap = 'round';
  for (const r of town.roads) {
    const look = roadLook(town, s, r.id);
    if (!look) continue;
    const a = building(town, r.a);
    const b = building(town, r.b);
    ctx.strokeStyle = look.mini;
    ctx.lineWidth = 4;
    ctx.setLineDash(look.kind === 'broken' ? [5, 4] : []);
    ctx.beginPath();
    ctx.moveTo(x0 + a.x * k, y0 + a.y * k);
    ctx.lineTo(x0 + b.x * k, y0 + b.y * k);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const goal = target(town, s);
  for (const b of town.buildings) {
    const isGoal = goal?.id === b.id;
    ctx.fillStyle = isGoal ? '#ffd43b' : b.color;
    ctx.beginPath();
    ctx.arc(x0 + b.x * k, y0 + b.y * k, isGoal ? 9 + Math.sin(s.time * 6) * 2 : 6, 0, Math.PI * 2);
    ctx.fill();
    if (isGoal) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#1c7ed6';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x0 + s.truck.x * k, y0 + s.truck.y * k, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
