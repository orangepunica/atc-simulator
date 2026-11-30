import { bearing, formatHeading } from './sim/geometry';
import { Game, type LogEntry } from './sim/game';
import { type View, computeView, drawRadar, pickAircraft, toWorld } from './ui/radar';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const canvas = $<HTMLCanvasElement>('radar');
const ctx = canvas.getContext('2d')!;
const overlay = $('overlay');
const overlayTitle = $('overlay-title');
const overlayText = $('overlay-text');
const overlayHelp = $('overlay-help');
const overlayButton = $<HTMLButtonElement>('overlay-button');
const logList = $<HTMLOListElement>('log');
const ui = {
  score: $('score'),
  landed: $('landed'),
  clock: $('clock'),
  best: $('best'),
  callsign: $('sel-callsign'),
  heading: $('sel-heading'),
  altitude: $('sel-altitude'),
  speed: $('sel-speed'),
  status: $('sel-status'),
};
const commandButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-cmd]')];
const tempoButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-tempo]')];

const BEST_KEY = 'atc-simulator.best';
let best = readBest();
let game = new Game();
let running = false;
let tempo = 4;
let lastTempo = 4;
let selectedId: number | null = null;
let view: View = computeView(1, 1);
let cssWidth = 1;
let cssHeight = 1;
let renderedLogLength = -1;
let renderedLogTime = -1;

function readBest(): number {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(score: number): void {
  try {
    localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // Storage can be unavailable (private mode); the record then lasts only this visit.
  }
}

function resize(): void {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  cssWidth = Math.max(1, rect.width);
  cssHeight = Math.max(1, rect.height);
  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(cssHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  view = computeView(cssWidth, cssHeight);
}
new ResizeObserver(resize).observe(canvas);

function start(): void {
  game = new Game();
  selectedId = null;
  renderedLogLength = -1;
  running = true;
  overlay.hidden = true;
  setTempo(lastTempo || 4);
}

function setTempo(t: number): void {
  tempo = t;
  if (t > 0) lastTempo = t;
  for (const b of tempoButtons) b.classList.toggle('active', Number(b.dataset.tempo) === t);
}

function endGame(): void {
  running = false;
  const record = game.score > best;
  if (record) {
    best = game.score;
    saveBest(best);
  }
  overlayTitle.textContent = 'Spiel vorbei';
  overlayText.textContent = `${game.overReason}. Du hast ${game.landed} Flugzeuge gelandet und ${game.score} Punkte erreicht${record ? ', neuer Rekord!' : '.'}`;
  overlayHelp.hidden = true;
  overlayButton.textContent = 'Nochmal';
  overlay.hidden = false;
}

function selected() {
  return selectedId === null ? undefined : game.find(selectedId);
}

function command(cmd: string, value: number | string): void {
  const a = selected();
  if (!a || !running) return;
  switch (cmd) {
    case 'hdg':
      game.commandHeading(a.id, a.targetHeading + Number(value));
      break;
    case 'alt':
      game.commandAltitude(a.id, a.targetAltitude + Number(value));
      break;
    case 'spd':
      game.commandSpeed(a.id, a.targetSpeed + Number(value));
      break;
    case 'ils':
      game.clearApproach(a.id, String(value));
      break;
  }
}

function cycleSelection(): void {
  const list = game.aircraft;
  if (list.length === 0) return;
  const i = list.findIndex((a) => a.id === selectedId);
  selectedId = list[(i + 1) % list.length].id;
}

canvas.addEventListener('pointerdown', (e) => {
  if (!running) return;
  const rect = canvas.getBoundingClientRect();
  const px = e.clientX - rect.left;
  const py = e.clientY - rect.top;
  const hit = pickAircraft(game, view, px, py, e.pointerType === 'touch' ? 26 : 16);
  if (hit) {
    selectedId = hit.id;
    return;
  }
  const a = selected();
  if (!a) return;
  const [wx, wy] = toWorld(view, px, py);
  game.commandHeading(a.id, Math.round(bearing(a.x, a.y, wx, wy) / 5) * 5);
});

for (const b of commandButtons) {
  b.addEventListener('click', () => command(b.dataset.cmd!, b.dataset.runway ?? Number(b.dataset.delta)));
}
for (const b of tempoButtons) {
  b.addEventListener('click', () => setTempo(Number(b.dataset.tempo)));
}
overlayButton.addEventListener('click', start);

window.addEventListener('keydown', (e) => {
  if (!running) {
    if (e.key === 'Enter') start();
    return;
  }
  const big = e.shiftKey ? 3 : 1;
  const handled: Record<string, () => void> = {
    ArrowLeft: () => command('hdg', -10 * big),
    ArrowRight: () => command('hdg', 10 * big),
    ArrowUp: () => command('alt', 1000),
    ArrowDown: () => command('alt', -1000),
    '+': () => command('spd', 10),
    '=': () => command('spd', 10),
    '-': () => command('spd', -10),
    l: () => command('ils', '27L'),
    r: () => command('ils', '27R'),
    Tab: cycleSelection,
    ' ': () => setTempo(tempo === 0 ? lastTempo : 0),
    Escape: () => (selectedId = null),
  };
  const fn = handled[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (fn) {
    e.preventDefault();
    fn();
  }
});

function formatClock(seconds: number): string {
  const s = Math.floor(seconds);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function renderLog(log: LogEntry[]): void {
  const last = log[log.length - 1];
  if (log.length === renderedLogLength && (last?.time ?? 0) === renderedLogTime) return;
  renderedLogLength = log.length;
  renderedLogTime = last?.time ?? 0;
  logList.replaceChildren(
    ...log
      .slice(-40)
      .reverse()
      .map((entry) => {
        const li = document.createElement('li');
        li.className = entry.kind;
        const time = document.createElement('time');
        time.textContent = formatClock(entry.time);
        li.append(time, entry.text);
        return li;
      }),
  );
}

function renderPanel(): void {
  ui.score.textContent = String(game.score);
  ui.landed.textContent = String(game.landed);
  ui.clock.textContent = formatClock(game.time);
  ui.best.textContent = String(Math.max(best, game.score));

  const a = selected();
  if (!a && selectedId !== null) selectedId = null;
  for (const b of commandButtons) b.disabled = !a || !running;
  if (!a) {
    ui.callsign.textContent = 'Kein Flugzeug gewählt';
    ui.heading.textContent = ui.altitude.textContent = ui.speed.textContent = ui.status.textContent = '–';
    return;
  }
  const arrow = (now: string, target: string) => (now === target ? now : `${now} → ${target}`);
  ui.callsign.textContent = a.callsign;
  ui.heading.textContent = arrow(formatHeading(a.heading), formatHeading(a.targetHeading));
  ui.altitude.textContent = arrow(`${Math.round(a.altitude / 100) * 100} ft`, `${a.targetAltitude} ft`);
  ui.speed.textContent = arrow(`${Math.round(a.speed)} kt`, `${a.targetSpeed} kt`);
  ui.status.textContent = a.established
    ? `Im Endanflug ${a.clearedRunway}`
    : a.clearedRunway
      ? `Freigabe ILS ${a.clearedRunway}, sucht Leitstrahl`
      : 'Unter Radarführung';
}

let lastFrame = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (running) {
    game.update(dt * tempo);
    if (game.over) endGame();
  }
  drawRadar(ctx, game, view, cssWidth, cssHeight, selectedId);
  renderPanel();
  renderLog(game.log);
  requestAnimationFrame(frame);
}

overlayText.textContent = 'Lotse Flugzeuge sicher auf die beiden Landebahnen. Jede Landung bringt 100 Punkte, Durchstarten kostet 25, wer den Luftraum verlässt, kostet 50.';
resize();
requestAnimationFrame(frame);
