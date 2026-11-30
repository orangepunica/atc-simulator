import { describe, expect, it } from 'vitest';
import { createAircraft } from '../src/sim/aircraft';
import { checkSeparation } from '../src/sim/separation';

const make = (id: number, x: number, altitude: number) =>
  createAircraft({ id, callsign: `T${id}`, x, y: 0, heading: 90, altitude, speed: 250 });

describe('separation', () => {
  it('flags aircraft closer than 3 NM and 1000 ft', () => {
    expect(checkSeparation([make(1, 0, 5000), make(2, 2, 5500)]).violation).not.toBeNull();
  });
  it('accepts 1000 ft vertical separation', () => {
    expect(checkSeparation([make(1, 0, 5000), make(2, 0.5, 6000)]).violation).toBeNull();
  });
  it('warns between 3 and 5 NM', () => {
    const r = checkSeparation([make(1, 0, 5000), make(2, 4, 5000)]);
    expect(r.violation).toBeNull();
    expect([...r.warnings].sort()).toEqual([1, 2]);
  });
  it('exempts aircraft established on different parallel runways', () => {
    const a = make(1, 0, 3000);
    const b = make(2, 0.5, 3000);
    Object.assign(a, { clearedRunway: '27L', established: true });
    Object.assign(b, { clearedRunway: '27R', established: true });
    expect(checkSeparation([a, b]).violation).toBeNull();
  });
});
