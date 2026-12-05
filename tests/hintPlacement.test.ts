import { describe, expect, it } from 'vitest';
import { placeHudHint, type HudRect } from '../client/src/render/hud/hintPlacement';

const bounds = { left: 8, top: 8, width: 374, height: 828 };
const overlaps = (a: HudRect, b: HudRect) => a.left < b.left + b.width && a.left + a.width > b.left
  && a.top < b.top + b.height && a.top + a.height > b.top;

describe('placeHudHint', () => {
  it('leaves an already safe hint in place', () => {
    expect(placeHudHint({ left: 20, top: 120, width: 200, height: 40 }, bounds, [])).toEqual({ left: 20, top: 120 });
  });

  it('moves launch guidance above the touch button with an eight-pixel gap', () => {
    const hint = { left: 12, top: 630, width: 366, height: 40 };
    const launch = { left: 286, top: 632, width: 64, height: 64 };
    expect(placeHudHint(hint, bounds, [launch])).toEqual({ left: 12, top: 584 });
  });

  it('clamps hints into the viewport while avoiding controls and previously placed hints', () => {
    const hint = { left: -40, top: 810, width: 180, height: 60 };
    const obstacles = [{ left: 24, top: 668, width: 128, height: 128 }, { left: 180, top: 760, width: 180, height: 60 }];
    const result = placeHudHint(hint, bounds, obstacles)!;
    expect(result.left).toBeGreaterThanOrEqual(8);
    expect(result.top).toBeGreaterThanOrEqual(8);
    expect(result.left + hint.width).toBeLessThanOrEqual(382);
    expect(result.top + hint.height).toBeLessThanOrEqual(836);
    for (const obstacle of obstacles) expect(overlaps({ ...hint, ...result }, obstacle)).toBe(false);
  });

  it('returns null rather than covering controls when there is no space', () => {
    expect(placeHudHint({ left: 0, top: 0, width: 400, height: 20 }, bounds, [])).toBeNull();
    expect(placeHudHint({ left: 20, top: 20, width: 200, height: 40 }, bounds, [bounds])).toBeNull();
  });
});
