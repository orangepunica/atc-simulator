import { type Aircraft, PERF, createAircraft, stepAircraft } from './aircraft';
import { RUNWAYS, findRunway } from './airport';
import { stepApproach } from './approach';
import { bearing, clamp, distance, formatHeading, headingDiff, normHeading } from './geometry';
import { checkSeparation } from './separation';

/** Half the side length of the square airspace, in nautical miles. */
export const AREA = 30;
export const SCORE = { landing: 100, goAround: -25, exit: -50 } as const;

export type LogKind = 'atc' | 'pilot' | 'info' | 'warn' | 'good';
export interface LogEntry {
  time: number;
  text: string;
  kind: LogKind;
}

const AIRLINES = ['DLH', 'EWG', 'CFG', 'BAW', 'AFR', 'KLM', 'SWR', 'AUA', 'RYR', 'EZY', 'SAS', 'THY'];
const MAX_STEP = 0.25;

export class Game {
  aircraft: Aircraft[] = [];
  time = 0;
  score = 0;
  landed = 0;
  over = false;
  overReason = '';
  log: LogEntry[] = [];
  warnings = new Set<number>();
  violation: [Aircraft, Aircraft] | null = null;

  private nextId = 1;
  private nextSpawn = 0;
  private tooHighWarned = new Set<number>();

  constructor(private readonly rng: () => number = Math.random) {}

  /** Advances the simulation by dt seconds of simulated time. */
  update(dt: number): void {
    while (dt > 0 && !this.over) {
      const step = Math.min(dt, MAX_STEP);
      this.tick(step);
      dt -= step;
    }
  }

  /** Seconds between new arrivals; shrinks as the game goes on. */
  spawnInterval(): number {
    return Math.max(35, 100 - this.time / 15);
  }

  find(id: number): Aircraft | undefined {
    return this.aircraft.find((a) => a.id === id);
  }

  commandHeading(id: number, heading: number): void {
    const a = this.find(id);
    if (!a) return;
    const h = normHeading(Math.round(heading));
    this.cancelApproach(a);
    const turn = headingDiff(a.heading, h);
    a.targetHeading = h;
    const dir = Math.abs(turn) < 1 ? 'fly' : turn > 0 ? 'turn right' : 'turn left';
    this.say(`${a.callsign}, ${dir} heading ${formatHeading(h)}`, 'atc');
  }

  commandAltitude(id: number, altitude: number): void {
    const a = this.find(id);
    if (!a) return;
    const alt = clamp(Math.round(altitude / 1000) * 1000, PERF.minAltitude, PERF.maxAltitude);
    if (a.established) this.cancelApproach(a);
    a.targetAltitude = alt;
    this.tooHighWarned.delete(a.id);
    const verb = alt > a.altitude ? 'climb' : alt < a.altitude ? 'descend' : 'maintain';
    this.say(`${a.callsign}, ${verb} ${alt} feet`, 'atc');
  }

  commandSpeed(id: number, speed: number): void {
    const a = this.find(id);
    if (!a) return;
    const spd = clamp(Math.round(speed / 10) * 10, PERF.minSpeed, PERF.maxSpeed);
    a.targetSpeed = spd;
    this.say(`${a.callsign}, speed ${spd} knots`, 'atc');
  }

  clearApproach(id: number, runway: string): void {
    const a = this.find(id);
    if (!a || !findRunway(runway)) return;
    a.clearedRunway = runway;
    a.established = false;
    this.tooHighWarned.delete(a.id);
    this.say(`${a.callsign}, cleared ILS approach runway ${runway}`, 'atc');
  }

  private cancelApproach(a: Aircraft): void {
    if (!a.clearedRunway) return;
    a.clearedRunway = null;
    a.established = false;
  }

  private say(text: string, kind: LogKind): void {
    this.log.push({ time: this.time, text, kind });
    if (this.log.length > 200) this.log.shift();
  }

  private tick(dt: number): void {
    this.time += dt;
    if (this.time >= this.nextSpawn) {
      this.nextSpawn = this.trySpawn() ? this.time + this.spawnInterval() : this.time + 5;
    }

    const removed = new Set<number>();
    for (const a of this.aircraft) {
      const rwy = a.clearedRunway ? findRunway(a.clearedRunway) : undefined;
      if (rwy) {
        switch (stepApproach(a, rwy)) {
          case 'captured':
            this.say(`${a.callsign}, established localizer ${rwy.name}`, 'pilot');
            break;
          case 'tooHigh':
            if (!this.tooHighWarned.has(a.id)) {
              this.tooHighWarned.add(a.id);
              this.say(`${a.callsign} ist zu hoch für den Anflug und fliegt durch den Leitstrahl`, 'warn');
            }
            break;
          case 'landed':
            removed.add(a.id);
            this.score += SCORE.landing;
            this.landed++;
            this.say(`${a.callsign} ist auf ${rwy.name} gelandet (+${SCORE.landing})`, 'good');
            continue;
          case 'goAround':
            a.clearedRunway = null;
            a.established = false;
            a.targetHeading = rwy.heading;
            a.targetAltitude = 3000;
            a.targetSpeed = 200;
            this.score += SCORE.goAround;
            this.say(`${a.callsign}, going around (${SCORE.goAround})`, 'pilot');
            break;
        }
      }
      stepAircraft(a, dt);
      if (Math.abs(a.x) > AREA + 1 || Math.abs(a.y) > AREA + 1) {
        removed.add(a.id);
        this.score += SCORE.exit;
        this.say(`${a.callsign} hat den Luftraum verlassen (${SCORE.exit})`, 'warn');
      }
    }
    if (removed.size > 0) {
      this.aircraft = this.aircraft.filter((a) => !removed.has(a.id));
      for (const id of removed) this.tooHighWarned.delete(id);
    }

    const sep = checkSeparation(this.aircraft);
    this.warnings = sep.warnings;
    if (sep.violation) {
      this.violation = sep.violation;
      this.over = true;
      const [a, b] = sep.violation;
      this.overReason = `Staffelungsunterschreitung zwischen ${a.callsign} und ${b.callsign}`;
      this.say(this.overReason, 'warn');
    }
  }

  /** Places a new arrival on the edge of the airspace, heading roughly for the airport. */
  private trySpawn(): boolean {
    for (let attempt = 0; attempt < 10; attempt++) {
      const along = (this.rng() * 2 - 1) * (AREA - 5);
      const edge = AREA - 1;
      const side = Math.floor(this.rng() * 4);
      const [x, y] = [
        [along, edge],
        [edge, along],
        [along, -edge],
        [-edge, along],
      ][side];
      if (this.aircraft.some((o) => distance(o.x, o.y, x, y) < 10)) continue;
      const heading = normHeading(Math.round((bearing(x, y, 0, 0) + (this.rng() * 50 - 25)) / 5) * 5);
      const altitude = 7000 + Math.floor(this.rng() * 6) * 1000;
      const a = createAircraft({ id: this.nextId++, callsign: this.newCallsign(), x, y, heading, altitude, speed: 250 });
      this.aircraft.push(a);
      this.say(`${a.callsign}, radar contact, ${altitude} feet`, 'atc');
      return true;
    }
    return false;
  }

  private newCallsign(): string {
    for (;;) {
      const airline = AIRLINES[Math.floor(this.rng() * AIRLINES.length)];
      const number = 100 + Math.floor(this.rng() * 9900);
      const callsign = `${airline}${number}`;
      if (!this.aircraft.some((a) => a.callsign === callsign)) return callsign;
    }
  }
}

export { RUNWAYS };
