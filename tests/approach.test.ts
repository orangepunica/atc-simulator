import { describe, expect, it } from 'vitest';
import { createAircraft, stepAircraft } from '../src/sim/aircraft';
import { findRunway } from '../src/sim/airport';
import { approachGeometry, stepApproach } from '../src/sim/approach';

const rwy = findRunway('27R')!;

function fly(a: ReturnType<typeof createAircraft>, maxSeconds = 1200) {
  for (let t = 0; t < maxSeconds; t += 0.25) {
    const ev = stepApproach(a, rwy);
    if (ev === 'landed' || ev === 'goAround') return ev;
    stepAircraft(a, 0.25);
  }
  return 'timeout';
}

describe('approach', () => {
  it('measures distance and offset from the threshold', () => {
    const g = approachGeometry(rwy.thrX + 10, rwy.thrY + 1, rwy);
    expect(g.along).toBeCloseTo(10);
    expect(g.lateral).toBeCloseTo(1); // north of a westbound course is to the right
  });

  it('lands an aircraft that intercepts at a sensible altitude', () => {
    // 12 NM out, 2 NM south of the centerline, intercepting at 30 degrees.
    const a = createAircraft({ id: 1, callsign: 'TST1', x: rwy.thrX + 12, y: rwy.thrY - 2, heading: 300, altitude: 3000, speed: 200 });
    a.clearedRunway = rwy.name;
    expect(fly(a)).toBe('landed');
  });

  it('does not capture when far too high', () => {
    const a = createAircraft({ id: 1, callsign: 'TST1', x: rwy.thrX + 10, y: rwy.thrY - 1, heading: 315, altitude: 9000, speed: 220 });
    a.clearedRunway = rwy.name;
    let events = new Set<string>();
    for (let t = 0; t < 120; t += 0.25) {
      events.add(stepApproach(a, rwy));
      stepAircraft(a, 0.25);
    }
    expect(a.established).toBe(false);
    expect(events.has('tooHigh')).toBe(true);
  });

  it('does not capture when crossing the centerline at a steep angle', () => {
    const a = createAircraft({ id: 1, callsign: 'TST1', x: rwy.thrX + 10, y: rwy.thrY - 2, heading: 0, altitude: 3000, speed: 220 });
    a.clearedRunway = rwy.name;
    for (let t = 0; t < 120; t += 0.25) {
      stepApproach(a, rwy);
      stepAircraft(a, 0.25);
    }
    expect(a.established).toBe(false);
  });
});
