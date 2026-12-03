export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
export const dpr = Math.min(devicePixelRatio || 1, 1.5);

/** Keep a canvas backing store matched to its CSS box (scaled by dpr). */
export function fitCanvas(canvas: HTMLCanvasElement, onResize: (w: number, h: number) => void) {
  new ResizeObserver(() => {
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (w === canvas.width && h === canvas.height) return;
    canvas.width = w;
    canvas.height = h;
    onResize(w, h);
  }).observe(canvas);
}
