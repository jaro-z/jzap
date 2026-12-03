// Original sci-fi ships and drifters that cross the background. Drawn with plain
// canvas paths in CSS px, facing +x, centred on 0,0. Starfield draws them; the
// saber module calls hitFleet() to destroy them.
import { finePointer } from './env';

type Ctx = CanvasRenderingContext2D;
interface Kind {
  r: number; // hit radius at scale 1
  speed: number; // px/s
  spin: number; // rad/s; 0 = always faces its heading
  color: string; // debris colour
  draw: (c: Ctx, t: number) => void;
}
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

function poly(c: Ctx, pts: number[], fill: string, stroke?: string) {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = 1;
    c.stroke();
  }
}

function mirror(pts: number[]) {
  return pts.map((v, i) => (i % 2 ? -v : v));
}

function dot(c: Ctx, x: number, y: number, r: number, fill: string) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fillStyle = fill;
  c.fill();
}

/** Additive engine / blade glow: three stacked discs, no shadowBlur. */
function glow(c: Ctx, x: number, y: number, r: number, rgb: string, t = 0) {
  const f = 0.85 + 0.15 * Math.sin(t * 40 + x);
  const prev = c.globalCompositeOperation;
  c.globalCompositeOperation = 'lighter';
  for (const [k, a] of [
    [1, 0.18],
    [0.55, 0.45],
    [0.25, 1],
  ]) {
    dot(c, x, y, r * k * f, `rgba(${rgb},${a})`);
  }
  c.globalCompositeOperation = prev;
}

function blade(c: Ctx, x1: number, y1: number, x2: number, y2: number, rgb: string) {
  c.lineCap = 'round';
  for (const [w, col] of [
    [6, `rgba(${rgb},0.25)`],
    [3, `rgba(${rgb},0.8)`],
    [1.2, '#fff'],
  ] as const) {
    c.lineWidth = w;
    c.strokeStyle = col;
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
  }
}

const HULL = '#b9c1cd';
const EDGE = '#3c4352';

const rock = Array.from({ length: 10 }, (_, i) => {
  const a = (i / 10) * TAU;
  const r = 16 + Math.sin(i * 2.7) * 4 + (i % 3) * 1.5;
  return [Math.cos(a) * r, Math.sin(a) * r];
}).flat();

const KINDS: Kind[] = [
  {
    // split-wing strike fighter
    r: 30,
    speed: 170,
    spin: 0,
    color: HULL,
    draw(c, t) {
      const wing = [-4, -3, -20, -21, -26, -20, -15, -3];
      poly(c, wing, '#8f98a8', EDGE);
      poly(c, mirror(wing), '#8f98a8', EDGE);
      c.strokeStyle = '#d7dde6';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(-24, -20.5);
      c.lineTo(4, -20.5);
      c.moveTo(-24, 20.5);
      c.lineTo(4, 20.5);
      c.stroke();
      poly(c, [34, 0, 10, -4, -20, -5, -24, -3, -24, 3, -20, 5, 10, 4], HULL, EDGE);
      poly(c, [-6, -4.6, 2, -4.2, 2, 4.2, -6, 4.6], '#e8743b');
      dot(c, 9, 0, 2.6, '#16202f');
      glow(c, -25, 0, 8, '255,140,90', t);
    },
  },
  {
    // twin-blade interceptor
    r: 26,
    speed: 200,
    spin: 0,
    color: '#5d6577',
    draw(c, t) {
      const b = [6, -6, -12, -27, -19, -27, -5, -6];
      poly(c, b, '#272c37', '#8a93a6');
      poly(c, mirror(b), '#272c37', '#8a93a6');
      dot(c, 0, 0, 8.5, '#5d6577');
      dot(c, 1.5, 0, 4.8, '#0e1320');
      c.strokeStyle = '#8a93a6';
      c.lineWidth = 1;
      c.stroke();
      glow(c, -9, 0, 6, '140,210,255', t);
    },
  },
  {
    // container hauler
    r: 32,
    speed: 75,
    spin: 0,
    color: '#8c8f86',
    draw(c, t) {
      glow(c, -31, -5, 8, '130,190,255', t);
      glow(c, -31, 5, 8, '130,190,255', t + 1);
      c.fillStyle = '#7d8079';
      c.fillRect(-29, -9, 47, 18);
      const crates: [number, number, string][] = [
        [-27, -13, '#b0643a'],
        [-11, -13, '#3f7d7a'],
        [-27, 3, '#3f7d7a'],
        [-11, 3, '#c8a24a'],
      ];
      for (const [x, y, col] of crates) {
        c.fillStyle = col;
        c.fillRect(x, y, 14, 10);
      }
      poly(c, [18, -7, 31, -3, 31, 3, 18, 7], '#c9ccc3', EDGE);
      dot(c, 26, 0, 1.8, '#16202f');
    },
  },
  {
    // hammerhead cruiser
    r: 58,
    speed: 38,
    spin: 0,
    color: '#6f7787',
    draw(c, t) {
      for (const y of [-4, 0, 4]) glow(c, -57, y, 6, '120,200,255', t + y);
      poly(c, [-55, -6, 30, -6, 30, -17, 52, -17, 52, 17, 30, 17, 30, 6, -55, 6], '#6f7787', EDGE);
      c.fillStyle = '#58606f';
      c.fillRect(-24, -11, 16, 5);
      c.fillRect(-2, -10, 8, 4);
      c.fillStyle = 'rgba(255,220,140,0.9)';
      for (let x = -48; x < 26; x += 6) c.fillRect(x, -1, 1.4, 1.4);
    },
  },
  {
    // orb droid
    r: 15,
    speed: 65,
    spin: 0.6,
    color: '#d9dde4',
    draw(c, t) {
      glow(c, -13, 0, 5, '140,210,255', t);
      dot(c, 0, 0, 11, '#d9dde4');
      c.strokeStyle = '#8f98a8';
      c.lineWidth = 1;
      c.beginPath();
      c.arc(0, 0, 7.5, 0, TAU);
      c.stroke();
      c.beginPath();
      c.moveTo(0, -11);
      c.lineTo(-5, -20);
      c.stroke();
      dot(c, 5, 0, 3.4, '#ff3b3b');
      glow(c, 5, 0, 5, '255,60,60', t);
      if (Math.sin(t * 4) > 0) glow(c, -5, -20, 4, '255,80,80');
    },
  },
  {
    // robed wanderer with a glowing blade, tumbling gently
    r: 22,
    speed: 45,
    spin: 0.5,
    color: '#6b4a2e',
    draw(c) {
      blade(c, 7, 1, 27, -19, '110,255,140');
      poly(c, [-8, -5, 8, -5, 13, 20, -13, 20], '#6b4a2e', '#3a2717');
      c.fillStyle = '#3a2717';
      c.fillRect(-9, 4, 18, 2);
      dot(c, 0, -12, 8, '#4e3420');
      dot(c, 1, -11, 4.5, '#1b130c');
    },
  },
  {
    // jetpack trooper, flailing slightly
    r: 20,
    speed: 55,
    spin: 0.7,
    color: '#e8ebef',
    draw(c, t) {
      glow(c, -9, 16, 7, '255,150,60', t);
      c.fillStyle = '#7d8592';
      c.fillRect(-12, -3, 5, 14);
      c.strokeStyle = '#e8ebef';
      c.lineCap = 'round';
      c.lineWidth = 3.5;
      const kick = Math.sin(t * 6) * 3;
      c.beginPath();
      c.moveTo(-3, 13);
      c.lineTo(-5 - kick, 23);
      c.moveTo(3, 13);
      c.lineTo(5 + kick, 23);
      c.moveTo(-6, 0);
      c.lineTo(-12, 8 + kick);
      c.moveTo(6, 0);
      c.lineTo(13, -6 - kick);
      c.stroke();
      c.fillStyle = '#e8ebef';
      c.fillRect(-6, -4, 12, 18);
      dot(c, 0, -11, 7, '#e8ebef');
      poly(c, [-4, -12, 5, -12, 4, -8, -3, -8], '#11151c');
    },
  },
  {
    // asteroid
    r: 18,
    speed: 50,
    spin: 0.8,
    color: '#6d6359',
    draw(c) {
      poly(c, rock, '#6d6359', '#3b342e');
      dot(c, -5, -4, 3.5, '#574f47');
      dot(c, 6, 5, 2.5, '#574f47');
      dot(c, 3, -8, 1.8, '#574f47');
    },
  },
];

const MAX = finePointer && innerWidth >= 768 ? 5 : 3;
const ships: Ship[] = [];
let cooldown = 0.8;

function spawn(vw: number, vh: number) {
  const k = KINDS[(Math.random() * KINDS.length) | 0];
  const s = rand(0.9, 1.7) * (vw < 768 ? 0.7 : 1);
  const sp = k.speed * rand(0.75, 1.25);
  const fromLeft = Math.random() < 0.5;
  const m = k.r * s + 30;
  const vx = fromLeft ? sp : -sp;
  const vy = sp * rand(-0.2, 0.2);
  ships.push({
    k,
    s,
    x: fromLeft ? -m : vw + m,
    y: vh * rand(0.08, 0.92),
    vx,
    vy,
    rot: k.spin ? rand(0, TAU) : Math.atan2(vy, vx),
    vr: k.spin * (Math.random() < 0.5 ? -1 : 1),
    t: rand(0, 10),
  });
}

/** Advance the fleet. scrollDy (CSS px) adds a little depth parallax. */
export function updateFleet(dt: number, scrollDy: number, vw: number, vh: number) {
  cooldown -= dt;
  if (cooldown <= 0 && ships.length < MAX) {
    spawn(vw, vh);
    cooldown = rand(1.2, 3.8);
  }
  for (let i = ships.length - 1; i >= 0; i--) {
    const sh = ships[i];
    sh.t += dt;
    sh.x += sh.vx * dt;
    sh.y += sh.vy * dt - scrollDy * 0.35 * sh.s;
    sh.rot += sh.vr * dt;
    const m = sh.k.r * sh.s + 80;
    if (sh.x < -m || sh.x > vw + m || sh.y < -m - 200 || sh.y > vh + m + 200) ships.splice(i, 1);
  }
}

/** Draw in CSS px; caller sets the dpr transform. Smaller = farther = dimmer. */
export function drawFleet(c: Ctx) {
  for (const sh of ships) {
    c.save();
    c.translate(sh.x, sh.y);
    c.rotate(sh.rot);
    c.scale(sh.s, sh.s);
    c.globalAlpha = Math.min(1, 0.45 + 0.4 * sh.s);
    sh.k.draw(c, sh.t);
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
