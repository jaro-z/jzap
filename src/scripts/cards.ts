import { finePointer, reduceMotion } from './env';

// Flicker-in. Only elements that start fully below the viewport get hidden
// (.pending), so content is never hidden without JS and nothing visible at load
// flashes. Reloads, back/forward and #links restore a scroll position after the
// first observer report, so those loads skip the effect entirely.
const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
const freshVisit = (!nav || nav.type === 'navigate') && !location.hash && scrollY === 0;

const io = new IntersectionObserver(
  (entries) => {
    let batch = 0;
    for (const { target, isIntersecting, boundingClientRect } of entries) {
      const el = target as HTMLElement;
      if (!el.classList.contains('pending')) {
        // first report for this element
        if (!isIntersecting && boundingClientRect.top >= innerHeight) el.classList.add('pending');
        else io.unobserve(el);
        continue;
      }
      if (!isIntersecting) continue;
      io.unobserve(el);
      el.style.setProperty('--d', `${batch++ * 70}ms`); // stagger cards entering together
      el.classList.add('in');
    }
  },
  { rootMargin: '0px 0px -8% 0px' },
);
if (freshVisit) document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

// Pointer tilt + glare on link cards (desktop only).
if (finePointer && !reduceMotion) {
  document.querySelectorAll<HTMLElement>('a.card').forEach((card) => {
    let raf = 0;
    let px = 0;
    let py = 0;

    const apply = () => {
      raf = 0;
      const r = card.getBoundingClientRect();
      const x = (px - r.left) / r.width;
      const y = (py - r.top) / r.height;
      card.style.setProperty('--rx', `${(0.5 - y) * 8}deg`);
      card.style.setProperty('--ry', `${(x - 0.5) * 10}deg`);
      card.style.setProperty('--mx', `${x * 100}%`);
      card.style.setProperty('--my', `${y * 100}%`);
    };

    card.addEventListener('pointermove', (e) => {
      px = e.clientX;
      py = e.clientY;
      raf ||= requestAnimationFrame(apply);
    });

    card.addEventListener('pointerleave', () => {
      cancelAnimationFrame(raf);
      raf = 0;
      for (const v of ['--rx', '--ry', '--mx', '--my']) card.style.removeProperty(v);
    });
  });
}
