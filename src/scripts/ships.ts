// High-detail original ships. Each kind is painted ONCE into an
// offscreen sprite (plating, greebles, pipes, vents, shading, rim light); the
// per-frame cost is a single drawImage plus a few additive glows.
// Coordinates: CSS px at scale 1, centred on 0,0, facing +x, lit from top-left.

import { dpr } from './env';

type Ctx = CanvasRenderingContext2D;
type Rng = () => number;

export interface Engine {
  x: number;
  y: number;
  r: number;
  rgb: string;
}

export interface Kind {
  w: number; // sprite box (CSS px at scale 1)
  h: number;
  r: number; // hit radius at scale 1
  speed: number; // px/s
  scale: [number, number];
  color: string; // debris colour
  engines: Engine[];
  paint: (c: Ctx, rng: Rng) => void;
  live?: (c: Ctx, t: number) => void; // animated bits drawn every frame
}

const TAU = Math.PI * 2;
// Covers the max on-screen scale (~1.875) at this screen's dpr. Matching it (2 at
// dpr 1, 3 at dpr 1.5) keeps downscaling small, so fine seams don't shimmer.
const SPRITE_SCALE = Math.ceil(1.875 * dpr);

// ---------- tiny utilities ----------

function mulberry32(seed: number): Rng {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Lighten (amt > 0) or darken (amt < 0) a #rrggbb colour. */
function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.round(amt > 0 ? v + (255 - v) * amt : v * (1 + amt));
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}

function path(pts: number[]) {
  const p = new Path2D();
  p.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]);
  p.closePath();
  return p;
}

function bounds(pts: number[]): [number, number, number, number] {
  const xs = pts.filter((_, i) => i % 2 === 0);
  const ys = pts.filter((_, i) => i % 2 === 1);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return [x, y, Math.max(...xs) - x, Math.max(...ys) - y];
}

// ---------- surface toolkit ----------

interface MetalOpts {
  plates?: number;
  greebles?: number;
  pipes?: number;
  rust?: number; // accent plates
  rustColor?: string;
}

/** Painted metal: lit gradient, plate mosaic with seams, bevelled greebles, pipes, inner shadow, rim light. */
function metal(c: Ctx, p: Path2D, box: [number, number, number, number], base: string, rng: Rng, o: MetalOpts = {}) {
  const [x, y, w, h] = box;
  const { plates = 30, greebles = 30, pipes = 3, rust = 0, rustColor = '#9c3b2e' } = o;

  c.save();
  const g = c.createLinearGradient(x, y, x + w * 0.35, y + h);
  g.addColorStop(0, shade(base, 0.35));
  g.addColorStop(0.45, base);
  g.addColorStop(1, shade(base, -0.5));
  c.fillStyle = g;
  c.fill(p);
  c.clip(p);

  // plate mosaic
  c.lineWidth = 0.25;
  for (let i = 0; i < plates; i++) {
    const pw = 2 + rng() * w * 0.22;
    const ph = 2 + rng() * h * 0.18;
    const px = x + rng() * w - pw / 2;
    const py = y + rng() * h - ph / 2;
    c.fillStyle = rng() < 0.5 ? `rgba(255,255,255,${0.03 + rng() * 0.08})` : `rgba(0,0,0,${0.04 + rng() * 0.12})`;
    c.fillRect(px, py, pw, ph);
    c.strokeStyle = 'rgba(0,0,0,0.4)';
    c.strokeRect(px, py, pw, ph);
  }

  // accent plates (faded paint)
  for (let i = 0; i < rust; i++) {
    c.globalAlpha = 0.55 + rng() * 0.3;
    c.fillStyle = rustColor;
    c.fillRect(x + rng() * w, y + rng() * h, 2 + rng() * w * 0.1, 2 + rng() * h * 0.08);
  }
  c.globalAlpha = 1;

  // pipes: dark body, lit top edge
  for (let i = 0; i < pipes; i++) {
    const py = y + h * (0.15 + rng() * 0.7);
    const x0 = x + rng() * w * 0.4;
    const x1 = x0 + w * (0.2 + rng() * 0.5);
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(0,0,0,0.45)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(x0, py);
    c.lineTo(x1, py);
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.35)';
    c.lineWidth = 0.45;
    c.beginPath();
    c.moveTo(x0, py - 0.4);
    c.lineTo(x1, py - 0.4);
    c.stroke();
  }

  // greebles: bevelled boxes (light top/left, shadow bottom/right)
  for (let i = 0; i < greebles; i++) {
    const gw = 0.8 + rng() * 3.2;
    const gh = 0.8 + rng() * 3.2;
    const gx = x + rng() * w;
    const gy = y + rng() * h;
    c.fillStyle = shade(base, -0.25 - rng() * 0.25);
    c.fillRect(gx, gy, gw, gh);
    c.fillStyle = 'rgba(255,255,255,0.45)';
    c.fillRect(gx, gy, gw, 0.3);
    c.fillRect(gx, gy, 0.3, gh);
    c.fillStyle = 'rgba(0,0,0,0.55)';
    c.fillRect(gx, gy + gh - 0.3, gw, 0.3);
    c.fillRect(gx + gw - 0.3, gy, 0.3, gh);
  }

  // ambient occlusion along the edge (clipped, so only the inner half shows)
  c.lineWidth = 5;
  c.strokeStyle = 'rgba(0,0,0,0.3)';
  c.stroke(p);
  c.restore();

  // rim light: bright on the lit side, dark on the far side
  const rim = c.createLinearGradient(x, y, x + w, y + h);
  rim.addColorStop(0, 'rgba(255,255,255,0.75)');
  rim.addColorStop(0.5, 'rgba(255,255,255,0.1)');
  rim.addColorStop(1, 'rgba(0,0,0,0.7)');
  c.lineWidth = 0.6;
  c.strokeStyle = rim;
  c.stroke(p);
}

function metalPoly(c: Ctx, pts: number[], base: string, rng: Rng, o?: MetalOpts) {
  metal(c, path(pts), bounds(pts), base, rng, o);
}

function glass(c: Ctx, cx: number, cy: number, rx: number, ry: number) {
  const g = c.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
  g.addColorStop(0, '#5d8fb8');
  g.addColorStop(0.4, '#16283d');
  g.addColorStop(1, '#05080f');
  c.fillStyle = g;
  c.beginPath();
  c.ellipse(cx, cy, rx, ry, 0, 0, TAU);
  c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.6)';
  c.lineWidth = 0.6;
  c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.55)';
  c.beginPath();
  c.ellipse(cx - rx * 0.25, cy - ry * 0.45, rx * 0.45, ry * 0.18, -0.2, 0, TAU);
  c.fill();
}

function vent(c: Ctx, x: number, y: number, w: number, h: number) {
  c.fillStyle = '#1a1d23';
  c.fillRect(x, y, w, h);
  c.strokeStyle = 'rgba(140,150,165,0.55)';
  c.lineWidth = 0.35;
  for (let i = 1; i < h / 1.3; i++) {
    c.beginPath();
    c.moveTo(x + 0.4, y + i * 1.3);
    c.lineTo(x + w - 0.4, y + i * 1.3);
    c.stroke();
  }
  c.strokeStyle = 'rgba(255,255,255,0.35)';
  c.strokeRect(x, y, w, h);
}

function dish(c: Ctx, x: number, y: number, r: number) {
  const g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
  g.addColorStop(0, '#e6e9ee');
  g.addColorStop(0.7, '#9aa1ab');
  g.addColorStop(1, '#5b616b');
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
  c.strokeStyle = 'rgba(40,44,52,0.7)';
  c.lineWidth = 0.35;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    c.beginPath();
    c.moveTo(x + Math.cos(a) * r * 0.25, y + Math.sin(a) * r * 0.25);
    c.lineTo(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95);
    c.stroke();
  }
  c.lineWidth = 0.6;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.stroke();
  const k = c.createRadialGradient(x - r * 0.08, y - r * 0.08, 0, x, y, r * 0.22);
  k.addColorStop(0, '#fff');
  k.addColorStop(1, '#7d838c');
  c.fillStyle = k;
  c.beginPath();
  c.arc(x, y, r * 0.22, 0, TAU);
  c.fill();
}

/** Cylinder seen from above: shaded bar with a lit stripe. */
function cylinder(c: Ctx, x: number, y: number, w: number, h: number, base: string) {
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, shade(base, -0.3));
  g.addColorStop(0.3, shade(base, 0.45));
  g.addColorStop(0.6, base);
  g.addColorStop(1, shade(base, -0.6));
  c.fillStyle = g;
  c.fillRect(x, y, w, h);
  c.fillStyle = 'rgba(0,0,0,0.35)';
  for (let i = x + 3; i < x + w - 1; i += 4) c.fillRect(i, y, 0.35, h);
}

function nozzle(c: Ctx, x: number, y: number, r: number) {
  const g = c.createRadialGradient(x, y, r * 0.2, x, y, r);
  g.addColorStop(0, '#0c0f15');
  g.addColorStop(0.6, '#2b313b');
  g.addColorStop(0.85, '#9aa1ab');
  g.addColorStop(1, '#3a404a');
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}

function windows(c: Ctx, x0: number, x1: number, y: number, step: number, rng: Rng) {
  for (let x = x0; x < x1; x += step) {
    if (rng() < 0.25) continue;
    c.fillStyle = rng() < 0.15 ? 'rgba(140,210,255,0.95)' : 'rgba(255,226,160,0.95)';
    c.fillRect(x, y, 0.9, 0.7);
  }
}

// ---------- live helpers ----------

/** Additive engine glow with a stretched exhaust plume behind it. */
export function engineGlow(c: Ctx, e: Engine, t: number) {
  const f = 0.85 + 0.15 * Math.sin(t * 38 + e.y * 3);
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.translate(e.x, e.y);
  c.scale(2.6, 1);
  const g = c.createRadialGradient(-e.r * 0.3, 0, 0, -e.r * 0.3, 0, e.r * f);
  g.addColorStop(0, '#fff');
  g.addColorStop(0.25, `rgba(${e.rgb},0.9)`);
  g.addColorStop(1, `rgba(${e.rgb},0)`);
  c.fillStyle = g;
  c.beginPath();
  c.arc(-e.r * 0.3, 0, e.r * f, 0, TAU);
  c.fill();
  c.restore();
}

function blink(c: Ctx, x: number, y: number, rgb: string, on: boolean) {
  if (!on) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(x, y, 0, x, y, 3);
  g.addColorStop(0, '#fff');
  g.addColorStop(0.3, `rgba(${rgb},0.9)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, 3, 0, TAU);
  c.fill();
  c.restore();
}

// ---------- the fleet ----------

export const KINDS: Kind[] = [
  {
    // Strike fighter: forward-swept wings, nose canards, wingtip cannons
    w: 92,
    h: 74,
    r: 32,
    speed: 170,
    scale: [0.8, 1.3],
    color: '#c3c8cf',
    engines: [
      { x: -33, y: -8, r: 5, rgb: '255,170,90' },
      { x: -33, y: 8, r: 5, rgb: '255,170,90' },
    ],
    paint(c, rng) {
      for (const s of [-1, 1]) {
        const wing = [-2, 4, 9, 28, 3, 31, -22, 5].map((v, i) => (i % 2 ? v * s : v));
        metalPoly(c, wing, '#a3aab4', rng, { plates: 16, greebles: 14, pipes: 1 });
        c.save();
        c.clip(path(wing));
        c.fillStyle = 'rgba(214,154,44,0.9)';
        c.fillRect(-10, s > 0 ? 18 : -22, 22, 4);
        c.restore();
        cylinder(c, -4, s * 30 - 1.3, 30, 2.6, '#b8bec7');
        c.fillStyle = '#5a606a';
        c.fillRect(24, s * 30 - 0.9, 5, 1.8);
        metalPoly(c, [22, 4, 13, 11, 9, 4].map((v, i) => (i % 2 ? v * s : v)), '#8f97a2', rng, { plates: 2, greebles: 2 });
        cylinder(c, -32, s * 8 - 3, 20, 6, '#9aa1ab');
        nozzle(c, -32, s * 8, 3);
      }
      const body = [44, 0, 16, -4.6, -4, -6.6, -28, -6, -31, -3, -31, 3, -28, 6, -4, 6.6, 16, 4.6];
      metalPoly(c, body, '#c9ced5', rng, { plates: 26, greebles: 26, pipes: 2 });
      c.save();
      c.clip(path(body));
      c.fillStyle = 'rgba(214,154,44,0.9)';
      c.fillRect(30, -6, 2, 12);
      c.fillRect(-16, -7, 6, 14);
      c.restore();
      glass(c, 6, 0, 10, 3);
      vent(c, -24, -3, 5, 6);
    },
  },
  {
    // Corsair freighter: the hero hauler, heavily greebled with a sensor dish
    w: 132,
    h: 112,
    r: 50,
    speed: 85,
    scale: [0.75, 1.1],
    color: '#a3a7ad',
    engines: [
      { x: -52, y: -15, r: 7, rgb: '130,200,255' },
      { x: -52, y: 0, r: 7, rgb: '130,200,255' },
      { x: -52, y: 15, r: 7, rgb: '130,200,255' },
    ],
    paint(c, rng) {
      // outboard cargo pods
      for (const s of [-1, 1]) {
        metalPoly(c, [26, 42 * s, -30, 46 * s, -36, 40 * s, -30, 34 * s, 22, 32 * s, 30, 36 * s], '#8d9299', rng, {
          plates: 18,
          greebles: 22,
          pipes: 2,
          rust: 2,
        });
        metalPoly(c, [8, 26 * s, -8, 26 * s, -10, 36 * s, 6, 36 * s], '#7c8189', rng, { plates: 4, greebles: 6 });
      }
      const hull = new Path2D();
      hull.moveTo(50, 0);
      hull.bezierCurveTo(50, -22, 32, -40, 2, -41);
      hull.bezierCurveTo(-30, -41, -50, -28, -52, -12);
      hull.lineTo(-52, 12);
      hull.bezierCurveTo(-50, 28, -30, 41, 2, 41);
      hull.bezierCurveTo(32, 40, 50, 22, 50, 0);
      hull.closePath();
      metal(c, hull, [-52, -41, 102, 82], '#a8acb2', rng, { plates: 110, greebles: 150, pipes: 10, rust: 9 });

      // trench lines and raised spine
      c.save();
      c.clip(hull);
      c.strokeStyle = 'rgba(0,0,0,0.45)';
      c.lineWidth = 0.6;
      for (const a of [-0.9, -0.45, 0.45, 0.9]) {
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(Math.cos(a + Math.PI) * 60, Math.sin(a + Math.PI) * 60);
        c.stroke();
      }
      c.restore();
      metalPoly(c, [40, -5, -46, -6, -46, 6, 40, 5], '#b3b7bd', rng, { plates: 16, greebles: 30, pipes: 2 });
      for (const y of [-26, -16, 16, 26]) vent(c, -46, y - 3, 10, 6);
      for (const [x, y] of [
        [-20, -28],
        [-20, 22],
        [10, -30],
        [10, 24],
      ])
        vent(c, x, y, 12, 5);
      dish(c, -14, -15, 10);
      // dorsal turret
      const tur = new Path2D();
      tur.arc(12, 12, 7.5, 0, TAU);
      metal(c, tur, [4.5, 4.5, 15, 15], '#8d9299', rng, { plates: 6, greebles: 8 });
      cylinder(c, 15, 9.6, 14, 1.6, '#c3c8cf');
      cylinder(c, 15, 12.8, 14, 1.6, '#c3c8cf');
      glass(c, 11, 12, 3, 2.4);
      // cockpit tube and canopy
      cylinder(c, 30, -3.5, 18, 7, '#b8bdc4');
      glass(c, 47, 0, 4.5, 4);
      for (const y of [-15, 0, 15]) nozzle(c, -52, y, 4.5);
    },
    live(c, t) {
      blink(c, 26, -42, '255,70,70', Math.sin(t * 3) > 0.6);
      blink(c, 26, 42, '80,255,120', Math.sin(t * 3) > 0.6);
    },
  },
  {
    // Hammerhead cruiser: capital ship with tiered superstructure and lit decks
    w: 200,
    h: 72,
    r: 72,
    speed: 40,
    scale: [0.8, 1.15],
    color: '#7c8594',
    engines: [-12, -6, 0, 6, 12].map((y) => ({ x: -96, y, r: 5.5, rgb: '120,190,255' })),
    paint(c, rng) {
      const hull = [-92, -12, 44, -13, 44, -30, 78, -30, 90, -20, 90, 20, 78, 30, 44, 30, 44, 13, -92, 12];
      metalPoly(c, hull, '#7f8897', rng, { plates: 150, greebles: 210, pipes: 14, rust: 4, rustColor: '#7a3b33' });
      metalPoly(c, [30, -9, -60, -9, -64, -5, -64, 5, -60, 9, 30, 9], '#8f98a6', rng, { plates: 40, greebles: 60, pipes: 4 });
      metalPoly(c, [6, -6, -40, -6, -40, 6, 6, 6], '#a1a9b6', rng, { plates: 14, greebles: 20 });
      metalPoly(c, [-18, -4, -32, -4, -32, 4, -18, 4], '#b2b9c4', rng, { plates: 4, greebles: 6 });
      // bow hangar
      c.fillStyle = '#0b0f17';
      c.fillRect(80, -14, 6, 28);
      const hg = c.createLinearGradient(80, 0, 86, 0);
      hg.addColorStop(0, 'rgba(120,190,255,0)');
      hg.addColorStop(1, 'rgba(120,190,255,0.5)');
      c.fillStyle = hg;
      c.fillRect(80, -14, 6, 28);
      for (const y of [-11, -1, 11]) windows(c, -86, 40, y, 2.2, rng);
      for (const y of [-26, -20, 20, 26]) windows(c, 48, 86, y, 2, rng);
      windows(c, -31, -19, -1, 1.6, rng);
      for (const y of [-24, 18]) vent(c, 52, y, 14, 6);
      for (const y of [-12, -6, 0, 6, 12]) nozzle(c, -93, y, 3.2);
      c.strokeStyle = 'rgba(200,210,225,0.7)';
      c.lineWidth = 0.4;
      c.beginPath();
      c.moveTo(-25, -4);
      c.lineTo(-27, -16);
      c.moveTo(-21, -4);
      c.lineTo(-20, -12);
      c.stroke();
    },
    live(c, t) {
      blink(c, -27, -16, '255,80,80', Math.sin(t * 2.4) > 0.5);
      blink(c, 90, 0, '140,210,255', Math.sin(t * 2.4 + 2) > 0.5);
    },
  },
];

const sprites = new Map<Kind, HTMLCanvasElement>();

/** The kind's pre-painted sprite, painting it on first use. */
export function spriteFor(k: Kind) {
  let s = sprites.get(k);
  if (!s) {
    s = document.createElement('canvas');
    s.width = Math.ceil(k.w * SPRITE_SCALE);
    s.height = Math.ceil(k.h * SPRITE_SCALE);
    const c = s.getContext('2d')!;
    c.scale(SPRITE_SCALE, SPRITE_SCALE);
    c.translate(k.w / 2, k.h / 2);
    k.paint(c, mulberry32(KINDS.indexOf(k) * 7919 + 17));
    sprites.set(k, s);
  }
  return s;
}

/** Kinds whose sprite is already painted (safe to spawn without a hitch). */
export const warmKinds: Kind[] = [];

/** After load, paint one sprite per idle slice so painting never competes with first render. */
export function prewarmSprites() {
  const queue = [...KINDS].sort(() => Math.random() - 0.5);
  // timeout: the starfield keeps the main thread busy, so idle slices can starve
  const idle = (cb: () => void) =>
    'requestIdleCallback' in window ? requestIdleCallback(cb, { timeout: 1000 }) : setTimeout(cb, 50); // Safari < 18
  const next = () => {
    const k = queue.shift();
    if (!k) return;
    spriteFor(k);
    warmKinds.push(k);
    idle(next);
  };
  const start = () => idle(next);
  if (document.readyState === 'complete') start();
  else addEventListener('load', start, { once: true });
}
