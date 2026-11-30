import type { Aircraft } from './aircraft';
import type { Runway } from './airport';
import { DEG, clamp, headingDiff, normHeading } from './geometry';

/** 3 degree glideslope: about 318 feet per nautical mile. */
export const GS_FEET_PER_NM = 318;
export const CAPTURE = {
  maxAlong: 22, // NM from threshold
  minAlong: 1,
  maxLateral: 0.5, // NM either side of the centerline
  maxIntercept: 45, // degrees between aircraft heading and runway heading
  maxAboveGlideslope: 1500, // feet
} as const;
export const LANDING = { maxAltitude: 500, maxLateral: 0.3 } as const;

export interface ApproachGeometry {
  /** Distance before the threshold along the extended centerline (positive = on approach). */
  along: number;
  /** Offset from the centerline, positive = right of the landing course. */
  lateral: number;
}

export function approachGeometry(x: number, y: number, rwy: Runway): ApproachGeometry {
  const ux = Math.sin(rwy.heading * DEG);
  const uy = Math.cos(rwy.heading * DEG);
  const dx = x - rwy.thrX;
  const dy = y - rwy.thrY;
  return { along: -(dx * ux + dy * uy), lateral: dx * uy - dy * ux };
}

export function glideslopeAltitude(along: number): number {
  return Math.max(0, along * GS_FEET_PER_NM);
}

export type CaptureProblem = 'range' | 'lateral' | 'angle' | 'high';

/** Returns null when the aircraft can capture the localizer right now, else the first reason it cannot. */
export function captureProblem(a: Aircraft, g: ApproachGeometry, rwy: Runway): CaptureProblem | null {
  if (g.along < CAPTURE.minAlong || g.along > CAPTURE.maxAlong) return 'range';
  if (Math.abs(g.lateral) > CAPTURE.maxLateral) return 'lateral';
  if (Math.abs(headingDiff(a.heading, rwy.heading)) > CAPTURE.maxIntercept) return 'angle';
  if (a.altitude > glideslopeAltitude(g.along) + CAPTURE.maxAboveGlideslope) return 'high';
  return null;
}

export type ApproachEvent = 'none' | 'captured' | 'tooHigh' | 'landed' | 'goAround';

/**
 * Flies the approach for an aircraft cleared to `rwy`. Before capture it only watches for
 * the localizer; once established it steers along the centerline and down the glideslope.
 */
export function stepApproach(a: Aircraft, rwy: Runway): ApproachEvent {
  const g = approachGeometry(a.x, a.y, rwy);
  if (!a.established) {
    const problem = captureProblem(a, g, rwy);
    if (problem === null) {
      a.established = true;
      return 'captured';
    }
    return problem === 'high' ? 'tooHigh' : 'none';
  }

  if (g.along <= 0) {
    return a.altitude <= LANDING.maxAltitude && Math.abs(g.lateral) <= LANDING.maxLateral ? 'landed' : 'goAround';
  }
  if (Math.abs(g.lateral) > 1.5) return 'goAround';

  a.targetHeading = normHeading(rwy.heading - clamp(g.lateral * 45, -30, 30));
  a.targetAltitude = Math.min(a.targetAltitude, glideslopeAltitude(g.along));
  a.targetSpeed = g.along > 6 ? Math.min(a.targetSpeed, 180) : 150;
  return 'none';
}
