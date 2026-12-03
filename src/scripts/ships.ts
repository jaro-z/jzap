// High-detail original ships and drifters. Each kind is painted ONCE into an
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
  spin: number; // rad/s; 0 = faces its heading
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

function saberBlade(c: Ctx, x1: number, y1: number, x2: number, y2: number, rgb: string) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';
  for (const [w, col] of [
    [7, `rgba(${rgb},0.22)`],
    [3.4, `rgba(${rgb},0.75)`],
    [1.3, '#fff'],
  ] as const) {
    c.lineWidth = w;
    c.strokeStyle = col;
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
  }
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
    spin: 0,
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
    // Interceptor: wedge pod between two swept, cell-paneled wings
    w: 74,
    h: 80,
    r: 30,
    speed: 200,
    spin: 0,
    scale: [0.8, 1.25],
    color: '#4b5363',
    engines: [
      { x: -13, y: -3, r: 3.5, rgb: '140,210,255' },
      { x: -13, y: 3, r: 3.5, rgb: '140,210,255' },
    ],
    paint(c, rng) {
      for (const s of [-1, 1]) {
        const wing = new Path2D();
        wing.moveTo(14, 9 * s);
        wing.quadraticCurveTo(4, 30 * s, -26, 37 * s);
        wing.lineTo(-20, 30 * s);
        wing.quadraticCurveTo(-6, 22 * s, -4, 9 * s);
        wing.closePath();
        c.save();
        const g = c.createLinearGradient(-26, 0, 14, 0);
        g.addColorStop(0, '#1b1f28');
        g.addColorStop(1, '#353c4a');
        c.fillStyle = g;
        c.fill(wing);
        c.clip(wing);
        c.strokeStyle = 'rgba(130,150,185,0.35)';
        c.lineWidth = 0.35;
        for (let i = -30; i < 20; i += 2.6) {
          c.beginPath();
          c.moveTo(i, 0);
          c.lineTo(i - 14, 40 * s);
          c.stroke();
        }
        for (let j = 9; j < 40; j += 2.6) {
          c.beginPath();
          c.moveTo(-30, j * s);
          c.lineTo(20, j * s);
          c.stroke();
        }
        for (let i = 0; i < 14; i++) {
          c.fillStyle = `rgba(90,140,200,${0.08 + rng() * 0.15})`;
          c.fillRect(-24 + rng() * 34, s * (10 + rng() * 26), 2.4, 2.4);
        }
        c.restore();
        c.strokeStyle = '#a7afbd';
        c.lineWidth = 1;
        c.stroke(wing);
        metalPoly(c, [6, 6 * s, -6, 6 * s, -8, 10 * s, 8, 10 * s], '#6d7584', rng, { plates: 4, greebles: 4 });
      }
      const pod = [16, 0, 8, -8, -10, -9, -14, -5, -14, 5, -10, 9, 8, 8];
      metalPoly(c, pod, '#79818f', rng, { plates: 14, greebles: 16, pipes: 1 });
      glass(c, 7, 0, 7, 2.6);
      vent(c, -11, -6.5, 5, 3);
      vent(c, -11, 3.5, 5, 3);
    },
  },
  {
    // Corsair freighter: the hero hauler, heavily greebled with a sensor dish
    w: 132,
    h: 112,
    r: 50,
    speed: 85,
    spin: 0,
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
    spin: 0,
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
  {
    // Container hauler: spine frame carrying painted cargo boxes
    w: 104,
    h: 50,
    r: 38,
    speed: 75,
    spin: 0,
    scale: [0.8, 1.2],
    color: '#8c8f86',
    engines: [
      { x: -47, y: -6, r: 6, rgb: '130,190,255' },
      { x: -47, y: 6, r: 6, rgb: '130,190,255' },
    ],
    paint(c, rng) {
      metalPoly(c, [34, -4, -44, -4, -44, 4, 34, 4], '#6f736c', rng, { plates: 10, greebles: 16, pipes: 1 });
      const colors = ['#b0643a', '#3f7d7a', '#c8a24a', '#5c6f9a', '#8b3f3a', '#4d7a4a'];
      let i = 0;
      for (const x of [-38, -22, -6, 10]) {
        for (const y of [-19, 5]) {
          const base = colors[(i++ + ((rng() * 6) | 0)) % colors.length];
          metalPoly(c, [x + 14, y, x, y, x, y + 13, x + 14, y + 13], base, rng, { plates: 3, greebles: 2 });
          c.fillStyle = 'rgba(0,0,0,0.3)';
          for (let k = x + 2; k < x + 14; k += 2) c.fillRect(k, y + 0.6, 0.3, 11.8);
          c.fillStyle = 'rgba(255,255,255,0.7)';
          c.fillRect(x + 2, y + 2, 3, 1.4);
        }
      }
      metalPoly(c, [48, 0, 42, -9, 28, -10, 26, 10, 42, 9], '#c4c7be', rng, { plates: 8, greebles: 12 });
      glass(c, 41, 0, 4, 5);
      metalPoly(c, [-42, -11, -50, -11, -50, 11, -42, 11], '#6a6e68', rng, { plates: 4, greebles: 8 });
      nozzle(c, -49, -6, 3.6);
      nozzle(c, -49, 6, 3.6);
    },
  },
  {
    // Orb droid: polished sphere with hatches, antenna and a red eye
    w: 40,
    h: 48,
    r: 17,
    speed: 65,
    spin: 0.6,
    scale: [0.9, 1.4],
    color: '#d9dde4',
    engines: [{ x: -14, y: 0, r: 4, rgb: '140,210,255' }],
    paint(c) {
      c.strokeStyle = '#8f98a8';
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(-1, -11);
      c.lineTo(-6, -21);
      c.stroke();
      const g = c.createRadialGradient(-4, -5, 1, 0, 0, 13);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.5, '#cfd4dc');
      g.addColorStop(1, '#5d6470');
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, 12, 0, TAU);
      c.fill();
      c.strokeStyle = 'rgba(60,66,78,0.6)';
      c.lineWidth = 0.5;
      for (const r of [5, 9]) {
        c.beginPath();
        c.arc(0, 0, r, -1.2, 1.9);
        c.stroke();
      }
      c.fillStyle = '#3d6fb6';
      c.fillRect(-8, 3, 4, 2.4);
      c.fillRect(-4, -9, 3, 2);
      vent(c, -9, -3, 4, 4);
      const eye = c.createRadialGradient(6, 0, 0, 6, 0, 4);
      eye.addColorStop(0, '#2a0606');
      eye.addColorStop(1, '#090a0d');
      c.fillStyle = eye;
      c.beginPath();
      c.arc(6, 0, 4, 0, TAU);
      c.fill();
    },
    live(c, t) {
      blink(c, 6, 0, '255,50,50', true);
      blink(c, -6, -21, '255,80,80', Math.sin(t * 4) > 0);
    },
  },
  {
    // Robed wanderer drifting with a glowing blade
    w: 56,
    h: 64,
    r: 22,
    speed: 45,
    spin: 0.5,
    scale: [0.9, 1.4],
    color: '#3f4a5a',
    engines: [],
    paint(c) {
      const robe = new Path2D();
      robe.moveTo(-8, -6);
      robe.quadraticCurveTo(0, -9, 8, -6);
      robe.quadraticCurveTo(13, 8, 15, 22);
      robe.quadraticCurveTo(0, 26, -15, 22);
      robe.quadraticCurveTo(-13, 8, -8, -6);
      const g = c.createLinearGradient(-15, -6, 15, 22);
      g.addColorStop(0, '#6f7c8c');
      g.addColorStop(0.5, '#3f4a5a');
      g.addColorStop(1, '#1a2029');
      c.fillStyle = g;
      c.fill(robe);
      c.strokeStyle = 'rgba(30,18,8,0.6)';
      c.lineWidth = 0.6;
      for (const x of [-7, -2, 3, 8]) {
        c.beginPath();
        c.moveTo(x * 0.6, -3);
        c.quadraticCurveTo(x, 10, x * 1.4, 22);
        c.stroke();
      }
      c.fillStyle = '#b08a3e';
      c.fillRect(-10, 5, 20, 2.2);
      // sleeve reaching to the hilt
      c.strokeStyle = '#4a5666';
      c.lineWidth = 4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(5, -1);
      c.lineTo(11, 3);
      c.stroke();
      c.fillStyle = '#d6b08c';
      c.beginPath();
      c.arc(12, 3.5, 1.6, 0, TAU);
      c.fill();
      cylinder(c, 11, 1.5, 5, 2.2, '#c0c4ca');
      // hood
      const hood = c.createRadialGradient(-2, -14, 1, 0, -12, 9);
      hood.addColorStop(0, '#5f6b7b');
      hood.addColorStop(1, '#262d38');
      c.fillStyle = hood;
      c.beginPath();
      c.arc(0, -12, 8.5, 0, TAU);
      c.fill();
      const face = c.createRadialGradient(1.5, -11, 0, 1.5, -11, 5);
      face.addColorStop(0, '#0d0805');
      face.addColorStop(1, '#2a1a0e');
      c.fillStyle = face;
      c.beginPath();
      c.ellipse(1.5, -11, 4.2, 5, 0, 0, TAU);
      c.fill();
    },
    live(c) {
      saberBlade(c, 16, 2, 33, -16, '255,190,80');
    },
  },
  {
    // Jetpack trooper, tumbling
    w: 52,
    h: 64,
    r: 21,
    speed: 55,
    spin: 0.7,
    scale: [0.9, 1.4],
    color: '#e8ebef',
    engines: [{ x: -10, y: 16, r: 5, rgb: '255,150,60' }],
    paint(c, rng) {
      metalPoly(c, [-8, -4, -14, -4, -14, 13, -8, 13], '#6f7784', rng, { plates: 4, greebles: 6 });
      nozzle(c, -11, 14.5, 2.4);
      const armor = (x: number, y: number, w: number, h: number) => {
        const g = c.createLinearGradient(x, y, x + w, y + h);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.6, '#d9dde3');
        g.addColorStop(1, '#8e96a3');
        c.fillStyle = g;
        c.beginPath();
        if ('roundRect' in c) c.roundRect(x, y, w, h, 1.6);
        else (c as Ctx).rect(x, y, w, h); // Safari < 16
        c.fill();
        c.strokeStyle = 'rgba(40,46,58,0.6)';
        c.lineWidth = 0.4;
        c.stroke();
      };
      armor(-5, 12, 4, 11); // legs
      armor(1.5, 12, 4, 11);
      armor(-12, -1, 4, 9); // arms
      armor(8, -6, 4, 9);
      armor(-7, -5, 14, 18); // torso
      c.fillStyle = '#2d333d';
      c.fillRect(-7, 5, 14, 1.4);
      c.fillRect(-2, -3, 4, 6);
      c.fillStyle = 'rgba(80,140,220,0.9)';
      c.fillRect(-1, -1, 2, 1);
      const helm = c.createRadialGradient(-2.5, -14.5, 1, 0, -11, 8);
      helm.addColorStop(0, '#ffffff');
      helm.addColorStop(0.7, '#d5d9df');
      helm.addColorStop(1, '#7f8794');
      c.fillStyle = helm;
      c.beginPath();
      c.arc(0, -11, 7.2, 0, TAU);
      c.fill();
      const visor = new Path2D();
      visor.moveTo(-5, -12.5);
      visor.quadraticCurveTo(0, -14, 5, -12.5);
      visor.lineTo(4, -8.5);
      visor.quadraticCurveTo(0, -7.5, -4, -8.5);
      visor.closePath();
      c.fillStyle = '#0b0e14';
      c.fill(visor);
      c.fillStyle = 'rgba(140,200,255,0.5)';
      c.fillRect(-3.5, -12.4, 3, 0.8);
    },
  },
  {
    // Asteroid: lit rock with shaded craters
    w: 52,
    h: 52,
    r: 20,
    speed: 50,
    spin: 0.8,
    scale: [0.9, 1.5],
    color: '#6d6359',
    engines: [],
    paint(c, rng) {
      const pts: number[] = [];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        const r = 17 + rng() * 6;
        pts.push(Math.cos(a) * r, Math.sin(a) * r);
      }
      const rock = path(pts);
      const g = c.createRadialGradient(-8, -8, 2, 0, 0, 24);
      g.addColorStop(0, '#a39684');
      g.addColorStop(0.55, '#6d6359');
      g.addColorStop(1, '#2c2520');
      c.fillStyle = g;
      c.fill(rock);
      c.save();
      c.clip(rock);
      for (let i = 0; i < 260; i++) {
        c.fillStyle = rng() < 0.5 ? 'rgba(255,240,220,0.12)' : 'rgba(0,0,0,0.18)';
        c.fillRect(-23 + rng() * 46, -23 + rng() * 46, 0.7, 0.7);
      }
      for (let i = 0; i < 9; i++) {
        const cx = -14 + rng() * 28;
        const cy = -14 + rng() * 28;
        const cr = 1.5 + rng() * 4;
        const cg = c.createLinearGradient(cx - cr, cy - cr, cx + cr, cy + cr);
        cg.addColorStop(0, 'rgba(0,0,0,0.55)');
        cg.addColorStop(0.7, 'rgba(0,0,0,0.15)');
        cg.addColorStop(1, 'rgba(255,240,220,0.35)');
        c.fillStyle = cg;
        c.beginPath();
        c.arc(cx, cy, cr, 0, TAU);
        c.fill();
      }
      c.lineWidth = 6;
      c.strokeStyle = 'rgba(0,0,0,0.3)';
      c.stroke(rock);
      c.restore();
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
