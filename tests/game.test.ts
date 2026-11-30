import { describe, expect, it } from 'vitest';
import { AREA, Game, SCORE } from '../src/sim/game';

/** Small deterministic random generator so tests are repeatable. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

describe('game', () => {
  it('spawns an arrival at the edge right away', () => {
    const g = new Game(seeded(1));
    g.update(0.1);
    expect(g.aircraft).toHaveLength(1);
    const a = g.aircraft[0];
    expect(Math.max(Math.abs(a.x), Math.abs(a.y))).toBeGreaterThan(AREA - 2);
  });

  it('penalizes aircraft that leave the airspace', () => {
    const g = new Game(seeded(2));
    g.update(0.1);
    const a = g.aircraft[0];
    g.commandHeading(a.id, a.heading + 180);
    g.update(120);
    expect(g.find(a.id)).toBeUndefined();
    expect(g.score).toBe(SCORE.exit);
  });

  it('ends the game on loss of separation', () => {
    const g = new Game(seeded(3));
    g.update(0.1);
    const a = g.aircraft[0];
    const b = { ...a, id: 99, callsign: 'XXX1', trail: [], x: a.x + 1 };
    g.aircraft.push(b);
    g.update(0.25);
    expect(g.over).toBe(true);
    expect(g.overReason).toContain('XXX1');
  });

  it('cancels an approach clearance when given a new heading', () => {
    const g = new Game(seeded(4));
    g.update(0.1);
    const a = g.aircraft[0];
    g.clearApproach(a.id, '27L');
    expect(a.clearedRunway).toBe('27L');
    g.commandHeading(a.id, 180);
    expect(a.clearedRunway).toBeNull();
  });

  it('keeps assigned altitudes in the allowed range', () => {
    const g = new Game(seeded(5));
    g.update(0.1);
    const a = g.aircraft[0];
    g.commandAltitude(a.id, 500);
    expect(a.targetAltitude).toBe(2000);
    g.commandAltitude(a.id, 40000);
    expect(a.targetAltitude).toBe(15000);
  });

  it('scores a landing after an approach clearance', () => {
    const g = new Game(seeded(6));
    g.update(0.1);
    const a = g.aircraft[0];
    Object.assign(a, { x: 13, y: 0.75 - 1.5, heading: 300, targetHeading: 300, altitude: 3000, targetAltitude: 3000, speed: 200, targetSpeed: 200 });
    g.clearApproach(a.id, '27R');
    for (let t = 0; t < 400 && g.landed === 0; t += 1) g.update(1);
    expect(g.landed).toBe(1);
    expect(g.score).toBe(SCORE.landing);
  });
});
