import { describe, expect, it } from 'vitest';
import { bearing, formatHeading, headingDiff, normHeading } from '../src/sim/geometry';

describe('geometry', () => {
  it('normalizes headings', () => {
    expect(normHeading(-90)).toBe(270);
    expect(normHeading(720)).toBe(0);
  });
  it('finds the shortest turn', () => {
    expect(headingDiff(350, 10)).toBe(20);
    expect(headingDiff(10, 350)).toBe(-20);
    expect(headingDiff(90, 270)).toBe(180);
  });
  it('computes bearings with north up', () => {
    expect(bearing(0, 0, 0, 1)).toBeCloseTo(0);
    expect(bearing(0, 0, 1, 0)).toBeCloseTo(90);
    expect(bearing(0, 0, -1, 0)).toBeCloseTo(270);
  });
  it('formats headings like on the radio', () => {
    expect(formatHeading(0)).toBe('360');
    expect(formatHeading(5)).toBe('005');
  });
});
