import { dpr, finePointer, fitCanvas, reduceMotion } from './env';
import { drawFleet, updateFleet } from './fleet';

const canvas = document.getElementById('stars') as HTMLCanvasElement | null;
const ctx = canvas?.getContext('2d');

if (canvas && ctx) {
  const COUNT = finePointer && innerWidth >= 768 ? 900 : 350;
  const DRIFT = 0.05; // depth units per second at rest
  const INTRO_SPEED = 2.8;
  const INTRO_MS = 1400;
  // far -> near: dim blue to bright white
  const COLORS = ['hsl(220 60% 72% / 0.35)', 'hsl(205 85% 80% / 0.6)', 'hsl(196 100% 90% / 0.85)', '#fff'];

  const xs = new Float32Array(COUNT);
  const ys = new Float32Array(COUNT);
  const zs = new Float32Array(COUNT);
  const spawn = (i: number, z: number) => {
    xs[i] = Math.random() * 2 - 1;
    ys[i] = Math.random() * 2 - 1;
    zs[i] = z;
  };
  for (let i = 0; i < COUNT; i++) spawn(i, 0.02 + Math.random() * 0.98);

  let w = 0;
  let h = 0;
  let cx = 0;
  let cy = 0;
  let offX = 0;
  let offY = 0;

  const draw = (speed: number, dt: number) => {
    if (!w) return; // not sized yet; respawning against a 0x0 box would flatten the field
    ctx.clearRect(0, 0, w, h);
    // per-axis scale: the far plane (z = 1) maps exactly onto the viewport
    const hw = w / 2;
    const hh = h / 2;
    const tail = Math.min(speed * 0.06, 0.3);
    const paths = COLORS.map(() => new Path2D());

    for (let i = 0; i < COUNT; i++) {
      const z = zs[i] - speed * dt;
      const sx = cx + (xs[i] / z) * hw;
      const sy = cy + (ys[i] / z) * hh;
      if (z < 0.02 || sx < 0 || sx > w || sy < 0 || sy > h) {
        spawn(i, 1);
        continue;
      }
      zs[i] = z;
      const pz = Math.min(z + tail, 1);
      const p = paths[Math.min(3, ((1 - z) * 4) | 0)];
      p.moveTo(cx + (xs[i] / pz) * hw, cy + (ys[i] / pz) * hh);
      p.lineTo(sx + 0.01, sy);
    }

    paths.forEach((p, b) => {
      ctx.lineWidth = (0.7 + b * 0.55) * dpr;
      ctx.strokeStyle = COLORS[b];
      ctx.stroke(p);
    });
  };

  fitCanvas(canvas, (cw, ch) => {
    w = cw;
    h = ch;
    cx = w / 2;
    cy = h / 2;
    ctx.lineCap = 'round';
    if (reduceMotion) draw(DRIFT, 0);
  });

  if (!reduceMotion) {
    if (finePointer) {
      addEventListener(
        'pointermove',
        (e) => {
          offX = (innerWidth / 2 - e.clientX) * 0.08 * dpr;
          offY = (innerHeight / 2 - e.clientY) * 0.08 * dpr;
        },
        { passive: true },
      );
    }

    const start = performance.now();
    let last = start;
    let lastScroll = scrollY;
    let boost = 0;

    const frame = (now: number) => {
      requestAnimationFrame(frame);
      if (now - last < 9) return; // halve 120Hz+ screens to ~60fps (battery); 60-100Hz untouched
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const t = Math.min((now - start) / INTRO_MS, 1);
      const intro = INTRO_SPEED * (1 - t) ** 3;

      const dy = scrollY - lastScroll;
      lastScroll = scrollY;
      const target = Math.min((Math.abs(dy) / dt) * 0.0012, 1.8);
      const k = 1 - Math.exp(-dt * 5);
      boost += (target - boost) * k;
      cx += (w / 2 + offX - cx) * k;
      cy += (h / 2 + offY - cy) * k;

      draw(DRIFT + intro + boost, dt);

      updateFleet(dt, dy, innerWidth, innerHeight);
      if (w) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawFleet(ctx);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
    };
    requestAnimationFrame(frame);
  }
}
