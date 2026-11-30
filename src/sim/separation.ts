import type { Aircraft } from './aircraft';
import { distance } from './geometry';

export const SEPARATION = {
  lateral: 3, // NM: less than this with less than `vertical` feet is a loss of separation
  vertical: 1000, // feet
  warnLateral: 5, // NM: early warning distance
} as const;

export interface SeparationResult {
  violation: [Aircraft, Aircraft] | null;
  warnings: Set<number>;
}

/**
 * Checks every pair of aircraft. Aircraft established on different parallel runways are
 * exempt, the same way independent parallel approaches are in reality.
 */
export function checkSeparation(list: Aircraft[]): SeparationResult {
  const warnings = new Set<number>();
  let violation: [Aircraft, Aircraft] | null = null;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      if (a.established && b.established && a.clearedRunway !== b.clearedRunway) continue;
      if (Math.abs(a.altitude - b.altitude) >= SEPARATION.vertical) continue;
      const d = distance(a.x, a.y, b.x, b.y);
      if (d < SEPARATION.lateral) {
        violation ??= [a, b];
      } else if (d < SEPARATION.warnLateral) {
        warnings.add(a.id);
        warnings.add(b.id);
      }
    }
  }
  return { violation, warnings };
}
