import { describe, expect, it } from 'vitest';
import { PERF, createAircraft, stepAircraft } from '../src/sim/aircraft';

const base = { id: 1, callsign: 'TST1', x: 0, y: 0, heading: 90, altitude: 5000, speed: 240 };

describe('aircraft', () => {
  it('moves along its heading', () => {
    const a = createAircraft(base);
    stepAircraft(a, 60);
    expect(a.x).toBeCloseTo(4); // 240 kt for one minute
    expect(a.y).toBeCloseTo(0);
  });
  it('turns at standard rate the short way', () => {
    const a = createAircraft({ ...base, heading: 10 });
    a.targetHeading = 340;
    stepAircraft(a, 5);
    expect(a.heading).toBeCloseTo(355);
    stepAircraft(a, 10);
    expect(a.heading).toBeCloseTo(340);
  });
  it('climbs and descends at limited rates', () => {
    const a = createAircraft(base);
    a.targetAltitude = 9000;
    stepAircraft(a, 60);
    expect(a.altitude).toBeCloseTo(5000 + PERF.climbRate * 60);
    a.targetAltitude = 2000;
    for (let i = 0; i < 400; i++) stepAircraft(a, 1);
    expect(a.altitude).toBe(2000);
  });
});
