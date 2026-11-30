import { DEG, clamp, headingDiff, normHeading } from './geometry';

/** Performance limits shared by all aircraft. Rates are per second of simulated time. */
export const PERF = {
  turnRate: 3, // degrees per second (standard rate turn)
  climbRate: 2500 / 60, // feet per second
  descentRate: 2000 / 60, // feet per second
  accel: 1.5, // knots per second
  minSpeed: 140,
  maxSpeed: 320,
  minAltitude: 2000, // lowest altitude the controller may assign
  maxAltitude: 15000,
} as const;

export interface Aircraft {
  id: number;
  callsign: string;
  /** Position in nautical miles, x = east, y = north, airport at the origin. */
  x: number;
  y: number;
  heading: number;
  altitude: number;
  speed: number;
  targetHeading: number;
  targetAltitude: number;
  targetSpeed: number;
  /** Runway the aircraft is cleared to land on, if any. */
  clearedRunway: string | null;
  /** True once the aircraft has captured the localizer of its cleared runway. */
  established: boolean;
  trail: { x: number; y: number }[];
  trailTimer: number;
}

export function createAircraft(init: {
  id: number;
  callsign: string;
  x: number;
  y: number;
  heading: number;
  altitude: number;
  speed: number;
}): Aircraft {
  return {
    ...init,
    targetHeading: init.heading,
    targetAltitude: init.altitude,
    targetSpeed: init.speed,
    clearedRunway: null,
    established: false,
    trail: [],
    trailTimer: 0,
  };
}

const TRAIL_INTERVAL = 5;
const TRAIL_LENGTH = 8;

/** Advances one aircraft by dt seconds towards its target heading, altitude and speed. */
export function stepAircraft(a: Aircraft, dt: number): void {
  const maxTurn = PERF.turnRate * dt;
  a.heading = normHeading(a.heading + clamp(headingDiff(a.heading, a.targetHeading), -maxTurn, maxTurn));

  const da = a.targetAltitude - a.altitude;
  const rate = da > 0 ? PERF.climbRate : PERF.descentRate;
  a.altitude += clamp(da, -rate * dt, rate * dt);

  const dv = a.targetSpeed - a.speed;
  a.speed += clamp(dv, -PERF.accel * dt, PERF.accel * dt);

  a.trailTimer += dt;
  if (a.trailTimer >= TRAIL_INTERVAL) {
    a.trailTimer -= TRAIL_INTERVAL;
    a.trail.push({ x: a.x, y: a.y });
    if (a.trail.length > TRAIL_LENGTH) a.trail.shift();
  }

  const nmPerSecond = a.speed / 3600;
  a.x += Math.sin(a.heading * DEG) * nmPerSecond * dt;
  a.y += Math.cos(a.heading * DEG) * nmPerSecond * dt;
}
