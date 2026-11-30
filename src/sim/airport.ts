export interface Runway {
  name: string;
  /** Landing threshold, in nautical miles from the airport reference point. */
  thrX: number;
  thrY: number;
  /** Far end of the runway. */
  endX: number;
  endY: number;
  /** Landing direction in degrees. */
  heading: number;
}

/** Two parallel runways, landing westbound. 27L is the southern one. */
export const RUNWAYS: Runway[] = [
  { name: '27L', thrX: 1, thrY: -0.75, endX: -1, endY: -0.75, heading: 270 },
  { name: '27R', thrX: 1, thrY: 0.75, endX: -1, endY: 0.75, heading: 270 },
];

export function findRunway(name: string): Runway | undefined {
  return RUNWAYS.find((r) => r.name === name);
}
