export const DEG = Math.PI / 180;

/** Normalizes a heading to the range [0, 360). */
export function normHeading(h: number): number {
  return ((h % 360) + 360) % 360;
}

/** Signed shortest turn from one heading to another, in (-180, 180]. Positive = right turn. */
export function headingDiff(from: number, to: number): number {
  let d = normHeading(to) - normHeading(from);
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

/** Bearing in degrees (0 = north, clockwise) from one point to another. x = east, y = north. */
export function bearing(fromX: number, fromY: number, toX: number, toY: number): number {
  return normHeading(Math.atan2(toX - fromX, toY - fromY) / DEG);
}

export function distance(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** Heading as spoken on the radio: three digits, 360 instead of 000. */
export function formatHeading(h: number): string {
  const r = Math.round(normHeading(h));
  return String(r === 0 ? 360 : r).padStart(3, '0');
}
