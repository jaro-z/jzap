import { dpr, finePointer, fitCanvas, reduceMotion } from './env';
import { hitFleet, type Wreck } from './fleet';

const canvas = document.getElementById('saber') as HTMLCanvasElement | null;
const ctx = canvas?.getContext('2d');

// Overlay above content: cursor trail (mouse only), click/tap saber swings, and
// explosions when a swing catches a ship. All coordinates are canvas px (CSS px * dpr).
if (canvas && ctx && !reduceMotion) {
  const TRAIL_MS = 180;
  const MAX_POINTS = 40;
  const MIN_STEP = 2.5 * dpr; // skip coalesced points closer than this
  const SWING_MS = 170;
  const SWING_FADE_MS = 220;
  const REACH = 72; // CSS px, blade length and hit radius
  const BLADES = ['80,200,255', '110,255,140', '190,120,255'];

  const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
  const easeOut = (p: number) => 1 - (1 - p) ** 3;

  type Point = { x: number; y: number; t: number };
  type Swing = { x: number; y: number; t: number; a0: number; dir: 1 | -1; rgb: string };
  type Spark = { x: number; y: number; vx: number; vy: number; t: number; life: number; color: string; chunk: boolean; rot: number };
  type Ring = { x: number; y: number; t: number; size: number };

  const pts: Point[] = [];
  const swings: Swing[] = [];
  const sparks: Spark[] = [];
  const rings: Ring[] = [];
  let running = false;
  let last = 0;
  const taps = new Map<number, { x: number; y: number; t: number }>();
  let swingDir: 1 | -1 = 1;

  // context state resets on resize, so set it here rather than every frame
  fitCanvas(canvas, () => {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
  });

  const line = (x1: number, y1: number, x2: number, y2: number, width: number, color: string) => {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };

  const drawTrail = (now: number) => {
    while (pts.length && now - pts[0].t > TRAIL_MS) pts.shift();
    for (const [width, color] of [
      [18, 'hsl(196 100% 50% / 0.12)'],
      [7, 'hsl(196 100% 62% / 0.5)'],
      [2.2, '#fff'],
    ] as const) {
      for (let i = 1; i < pts.length; i++) {
        const life = clamp01(1 - (now - pts[i].t) / TRAIL_MS);
        ctx.globalAlpha = life;
        line(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, width * dpr * (0.3 + 0.7 * life), color);
      }
    }
  };

  const drawSwings = (now: number) => {
    const reach = REACH * dpr;
    for (let i = swings.length - 1; i >= 0; i--) {
      const s = swings[i];
      const age = now - s.t;
      if (age > SWING_MS + SWING_FADE_MS) {
        swings.splice(i, 1);
        continue;
      }
      const head = s.a0 + s.dir * 2.5 * easeOut(clamp01(age / SWING_MS));
      const fade = clamp01(1 - (age - SWING_MS) / SWING_FADE_MS);
      const ccw = s.dir < 0;

      // motion smear: a faint annular wedge over the swept arc, brighter just behind the blade
      const wedge = (from: number, alpha: number) => {
        ctx.globalAlpha = alpha * fade;
        ctx.fillStyle = `rgb(${s.rgb})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, reach, from, head, ccw);
        ctx.arc(s.x, s.y, reach * 0.2, head, from, !ccw);
        ctx.closePath();
        ctx.fill();
      };
      wedge(s.a0, 0.1);
      wedge(head - s.dir * Math.min(0.5, Math.abs(head - s.a0)), 0.22);

      // the blade itself
      ctx.globalAlpha = fade;
      const cos = Math.cos(head);
      const sin = Math.sin(head);
      const x1 = s.x + cos * reach * 0.15;
      const y1 = s.y + sin * reach * 0.15;
      const x2 = s.x + cos * reach;
      const y2 = s.y + sin * reach;
      line(x1, y1, x2, y2, 14 * dpr, `rgba(${s.rgb},0.25)`);
      line(x1, y1, x2, y2, 6 * dpr, `rgba(${s.rgb},0.8)`);
      line(x1, y1, x2, y2, 2.4 * dpr, '#fff');
    }
  };

  const explode = ({ x, y, size, color }: Wreck, now: number) => {
    const cx = x * dpr;
    const cy = y * dpr;
    rings.push({ x: cx, y: cy, t: now, size: size * dpr });
    const hot = ['#fff', '#ffe08a', '#ffb347', '#ff6a3d'];
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * Math.PI * 2;
      const chunk = i < 9;
      const v = (chunk ? 60 + Math.random() * 140 : 120 + Math.random() * 380) * dpr * (0.6 + size / 60);
      sparks.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        t: now,
        life: chunk ? 900 + Math.random() * 500 : 350 + Math.random() * 450,
        color: chunk ? color : hot[(Math.random() * hot.length) | 0],
        chunk,
        rot: Math.random() * 6,
      });
    }
  };

  const drawExplosions = (now: number, dt: number) => {
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      const p = Math.max(0, now - r.t) / 500;
      if (p >= 1) {
        rings.splice(i, 1);
        continue;
      }
      const e = easeOut(clamp01(p));
      // flash
      if (p < 0.3) {
        const fr = r.size * (0.6 + e * 1.6);
        const g = ctx.createRadialGradient(r.x, r.y, 0, r.x, r.y, fr);
        g.addColorStop(0, '#fff');
        g.addColorStop(0.35, 'rgba(255,200,110,0.8)');
        g.addColorStop(1, 'rgba(255,120,60,0)');
        ctx.globalAlpha = clamp01(1 - p / 0.3);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(r.x, r.y, fr, 0, Math.PI * 2);
        ctx.fill();
      }
      // shockwave
      ctx.globalAlpha = 1 - e;
      ctx.lineWidth = 3 * dpr;
      ctx.strokeStyle = 'rgba(255,210,150,0.9)';
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.size * (0.4 + e * 1.6), 0, Math.PI * 2);
      ctx.stroke();
    }

    const drag = Math.exp(-2.8 * dt);
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      const age = clamp01((now - s.t) / s.life);
      if (age >= 1) {
        sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= drag;
      s.vy *= drag;
      ctx.globalAlpha = 1 - age;
      if (s.chunk) {
        s.rot += dt * 8;
        ctx.globalCompositeOperation = 'source-over';
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.fillStyle = s.color;
        const k = 4 * dpr * (1 - age * 0.5);
        ctx.fillRect(-k, -k * 0.6, k * 2, k * 1.2);
        ctx.restore();
        ctx.globalCompositeOperation = 'lighter';
      } else {
        line(s.x - s.vx * 0.03, s.y - s.vy * 0.03, s.x, s.y, 2 * dpr * (1 - age), s.color);
      }
    }
  };

  const alive = () => pts.length + swings.length + sparks.length + rings.length > 0;

  const frame = () => {
    // same clock the events are stamped with, so ages are never negative
    const now = performance.now();
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
    last = now;
    try {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawTrail(now);
      drawSwings(now);
      drawExplosions(now, dt);
    } finally {
      // never let a drawing error leave `running` stuck true with no frame queued
      ctx.globalAlpha = 1;
      running = alive();
      if (running) requestAnimationFrame(frame);
      else last = 0;
    }
  };

  const kick = () => {
    if (!running) {
      running = true;
      requestAnimationFrame(frame);
    }
  };

  const swing = (clientX: number, clientY: number) => {
    const now = performance.now();
    swingDir = swingDir === 1 ? -1 : 1;
    swings.push({
      x: clientX * dpr,
      y: clientY * dpr,
      t: now,
      a0: Math.random() * Math.PI * 2,
      dir: swingDir,
      rgb: BLADES[Math.random() < 0.7 ? 0 : 1 + ((Math.random() * 2) | 0)],
    });
    for (const wreck of hitFleet(clientX, clientY, REACH)) explode(wreck, now);
    kick();
  };

  if (finePointer) {
    addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerType !== 'mouse') return;
        const coalesced = e.getCoalescedEvents?.();
        for (const c of coalesced?.length ? coalesced : [e]) {
          const x = c.clientX * dpr;
          const y = c.clientY * dpr;
          const prev = pts[pts.length - 1];
          if (prev && Math.hypot(x - prev.x, y - prev.y) < MIN_STEP) continue;
          pts.push({ x, y, t: performance.now() });
        }
        if (pts.length > MAX_POINTS) pts.splice(0, pts.length - MAX_POINTS);
        kick();
      },
      { passive: true },
    );
  }

  // Mouse swings on press (feels instant). Touch/pen swing on a short, still tap
  // (pointerup), so scroll gestures (which fire pointercancel) never swing. Not
  // using `click`: iOS Safari doesn't send it for taps on plain background.
  addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') {
      if (e.button === 0) swing(e.clientX, e.clientY);
    } else {
      taps.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
    }
  });
  addEventListener('pointerup', (e) => {
    const tap = taps.get(e.pointerId);
    taps.delete(e.pointerId);
    if (tap && performance.now() - tap.t < 500 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 12) {
      swing(e.clientX, e.clientY);
    }
  });
  addEventListener('pointercancel', (e) => taps.delete(e.pointerId));
}
