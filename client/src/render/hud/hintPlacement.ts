export interface HudRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

const EPSILON = 1e-6; // touching edges are clear, whatever the float rounding
const overlaps = (a: HudRect, b: HudRect): boolean =>
  a.left < b.left + b.width - EPSILON && a.left + a.width > b.left + EPSILON
  && a.top < b.top + b.height - EPSILON && a.top + a.height > b.top + EPSILON;

export function inflateRect(rect: HudRect, gap: number): HudRect {
  return { left: rect.left - gap, top: rect.top - gap, width: rect.width + gap * 2, height: rect.height + gap * 2 };
}

/** Closest spot inside `bounds` where `rect` touches no obstacle; null when nothing fits. */
export function placeHudHint(rect: HudRect, bounds: HudRect, obstacles: readonly HudRect[]): HudRect | null {
  const right = bounds.left + bounds.width - rect.width;
  const bottom = bounds.top + bounds.height - rect.height;
  if (right < bounds.left || bottom < bounds.top) return null;
  const at = (x: number, y: number): HudRect => ({
    left: Math.max(bounds.left, Math.min(right, x)),
    top: Math.max(bounds.top, Math.min(bottom, y)),
    width: rect.width,
    height: rect.height,
  });
  const preferred = at(rect.left, rect.top);
  if (!obstacles.some(obstacle => overlaps(preferred, obstacle))) return preferred;

  // The nearest free spot always sits flush against an obstacle, a screen edge or the wanted line.
  const xs = [rect.left, bounds.left, right];
  const ys = [rect.top, bounds.top, bottom];
  for (const obstacle of obstacles) {
    xs.push(obstacle.left - rect.width, obstacle.left + obstacle.width);
    ys.push(obstacle.top - rect.height, obstacle.top + obstacle.height);
  }
  let best: HudRect | null = null;
  let bestDistance = Infinity;
  for (const x of xs) for (const y of ys) {
    const spot = at(x, y);
    const distance = (spot.left - rect.left) ** 2 + (spot.top - rect.top) ** 2;
    if (distance >= bestDistance || obstacles.some(obstacle => overlaps(spot, obstacle))) continue;
    best = spot;
    bestDistance = distance;
  }
  return best;
}
