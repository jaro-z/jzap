// Ships and drifters crossing the background. Starfield calls updateFleet/drawFleet
// each frame (CSS px, dpr transform set by the caller); the saber module calls
// hitFleet() to destroy them.
import { finePointer } from './env';
import { engineGlow, prewarmSprites, spriteFor, warmKinds, type Kind } from './ships';

interface Ship {
  k: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  s: number;
  rot: number;
  vr: number;
  t: number;
}
export interface Wreck {
  x: number;
  y: number;
  size: number;
  color: string;
}

const TAU = Math.PI * 2;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

const MAX = finePointer && innerWidth >= 768 ? 5 : 3;
const ships: Ship[] = [];
let cooldown = 0.8;

prewarmSprites();

function spawn(vw: number, vh: number) {
  const k = warmKinds[(Math.random() * warmKinds.length) | 0];
  const s = rand(k.scale[0], k.scale[1]) * (vw < 768 ? 0.65 : 1.25);
  const sp = k.speed * rand(0.75, 1.25);
  const fromLeft = Math.random() < 0.5;
  const m = (Math.max(k.w, k.h) / 2) * s + 20;
  const vx = fromLeft ? sp : -sp;
  const vy = sp * rand(-0.15, 0.15);
  ships.push({
    k,
    s,
    x: fromLeft ? -m : vw + m,
    y: vh * rand(0.08, 0.92),
    vx,
    vy,
    rot: k.spin ? rand(0, TAU) : 0,
    vr: k.spin * (Math.random() < 0.5 ? -1 : 1),
    t: rand(0, 10),
  });
}

/** Advance the fleet. scrollDy (CSS px) adds a little depth parallax. */
export function updateFleet(dt: number, scrollDy: number, vw: number, vh: number) {
  cooldown -= dt;
  if (cooldown <= 0 && ships.length < MAX && warmKinds.length) {
    spawn(vw, vh);
    cooldown = rand(1.2, 3.8);
  }
  for (let i = ships.length - 1; i >= 0; i--) {
    const sh = ships[i];
    sh.t += dt;
    sh.x += sh.vx * dt;
    sh.y += sh.vy * dt - scrollDy * 0.35 * sh.s;
    sh.rot += sh.vr * dt;
    const m = (Math.max(sh.k.w, sh.k.h) / 2) * sh.s + 60;
    if (sh.x < -m || sh.x > vw + m || sh.y < -m - 200 || sh.y > vh + m + 200) ships.splice(i, 1);
  }
}

/**
 * Draw in CSS px; caller sets the dpr transform. Ships flying left are mirrored
 * rather than rotated 180deg, so their baked top-left lighting stays on top.
 * Smaller = farther = dimmer.
 */
export function drawFleet(c: CanvasRenderingContext2D) {
  for (const sh of ships) {
    const { k } = sh;
    c.save();
    c.translate(sh.x, sh.y);
    if (k.spin) c.rotate(sh.rot);
    else {
      c.scale(Math.sign(sh.vx) || 1, 1);
      c.rotate(Math.atan2(sh.vy, Math.abs(sh.vx)));
    }
    c.scale(sh.s, sh.s);
    c.globalAlpha = Math.min(1, 0.55 + 0.4 * sh.s);
    for (const e of k.engines) engineGlow(c, e, sh.t);
    c.drawImage(spriteFor(k), -k.w / 2, -k.h / 2, k.w, k.h);
    k.live?.(c, sh.t);
    c.restore();
  }
}

/** Remove every ship within `radius` CSS px of x,y (plus its own size) and return the wrecks. */
export function hitFleet(x: number, y: number, radius: number): Wreck[] {
  const wrecks: Wreck[] = [];
  for (let i = ships.length - 1; i >= 0; i--) {
    const sh = ships[i];
    const size = sh.k.r * sh.s;
    if (Math.hypot(sh.x - x, sh.y - y) <= radius + size * 0.6) {
      wrecks.push({ x: sh.x, y: sh.y, size, color: sh.k.color });
      ships.splice(i, 1);
    }
  }
  if (wrecks.length) cooldown = Math.min(cooldown, 0.8); // send in the next one quickly
  return wrecks;
}
