import type { Aircraft } from '../sim/aircraft';
import { RUNWAYS } from '../sim/airport';
import { DEG } from '../sim/geometry';
import { AREA, type Game } from '../sim/game';

export interface View {
  cx: number;
  cy: number;
  /** Pixels per nautical mile. */
  scale: number;
}

const C = {
  bg: '#050d0a',
  ring: '#12352a',
  ringText: '#2f6b52',
  boundary: '#1f5a43',
  runway: '#d8e6df',
  centerline: '#3b7a5f',
  blip: '#b8ffd6',
  trail: '#4f9e7b',
  select: '#ffd166',
  warn: '#ffb347',
  bad: '#ff5c5c',
  cleared: '#9ad1ff',
};

export function computeView(width: number, height: number): View {
  return { cx: width / 2, cy: height / 2, scale: Math.min(width, height) / (2 * AREA + 2) };
}

export function toScreen(v: View, x: number, y: number): [number, number] {
  return [v.cx + x * v.scale, v.cy - y * v.scale];
}

export function toWorld(v: View, px: number, py: number): [number, number] {
  return [(px - v.cx) / v.scale, -(py - v.cy) / v.scale];
}

export function drawRadar(ctx: CanvasRenderingContext2D, game: Game, v: View, width: number, height: number, selectedId: number | null): void {
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, width, height);
  drawScope(ctx, v);
  drawAirport(ctx, v);
  for (const a of game.aircraft) {
    const conflict = game.violation?.some((o) => o.id === a.id) ?? false;
    drawAircraft(ctx, v, a, a.id === selectedId, conflict ? C.bad : game.warnings.has(a.id) ? C.warn : null);
  }
}

function drawScope(ctx: CanvasRenderingContext2D, v: View): void {
  ctx.lineWidth = 1;
  ctx.font = '11px ui-monospace, monospace';
  for (let r = 5; r <= AREA; r += 5) {
    ctx.strokeStyle = C.ring;
    ctx.beginPath();
    ctx.arc(v.cx, v.cy, r * v.scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = C.ringText;
    ctx.fillText(`${r}`, v.cx + 3, v.cy - r * v.scale - 3);
  }
  const [x0, y0] = toScreen(v, -AREA, AREA);
  ctx.strokeStyle = C.boundary;
  ctx.setLineDash([2, 6]);
  ctx.strokeRect(x0, y0, 2 * AREA * v.scale, 2 * AREA * v.scale);
  ctx.setLineDash([]);
}

function drawAirport(ctx: CanvasRenderingContext2D, v: View): void {
  for (const r of RUNWAYS) {
    const ux = Math.sin(r.heading * DEG);
    const uy = Math.cos(r.heading * DEG);
    // Extended centerline with a tick every 5 NM.
    const [tx, ty] = toScreen(v, r.thrX, r.thrY);
    const [fx, fy] = toScreen(v, r.thrX - ux * 20, r.thrY - uy * 20);
    ctx.strokeStyle = C.centerline;
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(fx, fy);
    ctx.stroke();
    ctx.setLineDash([]);
    for (let d = 5; d <= 20; d += 5) {
      const [px, py] = toScreen(v, r.thrX - ux * d, r.thrY - uy * d);
      ctx.beginPath();
      ctx.moveTo(px - uy * 4, py - ux * 4);
      ctx.lineTo(px + uy * 4, py + ux * 4);
      ctx.stroke();
    }
    const [ex, ey] = toScreen(v, r.endX, r.endY);
    ctx.strokeStyle = C.runway;
    ctx.lineWidth = Math.max(3, v.scale * 0.12);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.fillStyle = C.runway;
    ctx.font = '11px ui-monospace, monospace';
    ctx.fillText(r.name, tx + 6, ty + (r.thrY < 0 ? 12 : -4));
  }
}

function drawAircraft(ctx: CanvasRenderingContext2D, v: View, a: Aircraft, selected: boolean, alert: string | null): void {
  const [px, py] = toScreen(v, a.x, a.y);
  const color = selected ? C.select : alert ?? C.blip;

  ctx.fillStyle = C.trail;
  for (const t of a.trail) {
    const [tx, ty] = toScreen(v, t.x, t.y);
    ctx.fillRect(tx - 1, ty - 1, 2, 2);
  }

  // Where the aircraft will be in one minute.
  const lead = a.speed / 60;
  const [lx, ly] = toScreen(v, a.x + Math.sin(a.heading * DEG) * lead, a.y + Math.cos(a.heading * DEG) * lead);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(lx, ly);
  ctx.stroke();

  ctx.lineWidth = selected ? 2 : 1.5;
  ctx.strokeRect(px - 4, py - 4, 8, 8);

  if (alert) {
    // Half the minimum distance: two touching circles mean 3 NM.
    ctx.strokeStyle = alert;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(px, py, 1.5 * v.scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const alt = Math.round(a.altitude / 100).toString().padStart(3, '0');
  const dAlt = a.targetAltitude - a.altitude;
  const altTag = Math.abs(dAlt) < 50 ? alt : `${alt}${dAlt > 0 ? '↑' : '↓'}${Math.round(a.targetAltitude / 100).toString().padStart(3, '0')}`;
  const spd = Math.round(a.speed / 10).toString();
  ctx.fillStyle = color;
  ctx.font = `${selected ? 'bold ' : ''}12px ui-monospace, monospace`;
  ctx.fillText(a.callsign, px + 10, py - 10);
  ctx.fillText(`${altTag} ${spd}`, px + 10, py + 3);
  if (a.clearedRunway) {
    ctx.fillStyle = C.cleared;
    ctx.fillText(`ILS ${a.clearedRunway}${a.established ? ' ✓' : ''}`, px + 10, py + 16);
  }
}

/** Returns the aircraft closest to a screen point, if one is within `radius` pixels. */
export function pickAircraft(game: Game, v: View, px: number, py: number, radius: number): Aircraft | null {
  let best: Aircraft | null = null;
  let bestDist = radius;
  for (const a of game.aircraft) {
    const [ax, ay] = toScreen(v, a.x, a.y);
    // The data tag sits to the right of the blip, so count taps on it too.
    const d = Math.min(Math.hypot(ax - px, ay - py), px >= ax && px <= ax + 80 && Math.abs(py - ay) <= 16 ? 0 : Infinity);
    if (d < bestDist) {
      bestDist = d;
      best = a;
    }
  }
  return best;
}
