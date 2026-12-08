export interface HudRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Find the closest free position, leaving a gap around controls and earlier hints. */
export function placeHudHint(rect: HudRect, bounds: HudRect, obstacles: readonly HudRect[], gap = 8) {
  const right = bounds.left + bounds.width - rect.width;
  const bottom = bounds.top + bounds.height - rect.height;
  if (right < bounds.left || bottom < bounds.top) return null;
  const xs = [rect.left, bounds.left, right];
  const ys = [rect.top, bounds.top, bottom];
  for (const obstacle of obstacles) {
    xs.push(obstacle.left - rect.width - gap, obstacle.left + obstacle.width + gap);
    ys.push(obstacle.top - rect.height - gap, obstacle.top + obstacle.height + gap);
  }
  let best: { left: number; top: number } | null = null;
  let distance = Infinity;
  for (const x of xs) for (const y of ys) {
    const left = Math.max(bounds.left, Math.min(right, x));
    const top = Math.max(bounds.top, Math.min(bottom, y));
    if (obstacles.some(obstacle => left < obstacle.left + obstacle.width + gap
      && left + rect.width + gap > obstacle.left
      && top < obstacle.top + obstacle.height + gap
      && top + rect.height + gap > obstacle.top)) continue;
    const candidateDistance = (left - rect.left) ** 2 + (top - rect.top) ** 2;
    if (candidateDistance < distance) {
      distance = candidateDistance;
      best = { left, top };
    }
  }
  return best;
}
