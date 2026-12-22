import { describe, expect, it } from 'vitest';
import { inflateRect, placeHudHint, type HudRect } from '../client/src/render/hud/hintPlacement';

const phone = { left: 8, top: 8, width: 828, height: 374 }; // 844x390 with an 8px margin
const grab = inflateRect({ left: 656, top: 278, width: 60, height: 60 }, 8);
const launch = inflateRect({ left: 740, top: 178, width: 64, height: 64 }, 8);
const fire = inflateRect({ left: 736, top: 262, width: 80, height: 80 }, 8);
const hits = (a: HudRect, b: HudRect) => a.left < b.left + b.width && a.left + a.width > b.left && a.top < b.top + b.height && a.top + a.height > b.top;

describe('placeHudHint', () => {
  it('leaves a hint alone when it is already clear', () => {
    const hint = { left: 300, top: 200, width: 120, height: 30 };
    expect(placeHudHint(hint, phone, [grab, launch, fire])).toEqual(hint);
  });

  it('moves the gate label off the Grab button by the shortest way (DOT-126, 844x390)', () => {
    const label = { left: 600, top: 290, width: 150, height: 28 };
    const placed = placeHudHint(label, phone, [grab, launch, fire])!;
    for (const button of [grab, launch, fire]) expect(hits(placed, button)).toBe(false);
    expect(placed).toEqual({ ...label, left: 578, top: 242 }); // 48px up and 22px left beats 102px left
  });

  it('keeps hints on screen and reports when nothing fits', () => {
    expect(placeHudHint({ left: -50, top: 500, width: 100, height: 30 }, phone, [])).toEqual({ left: 8, top: 352, width: 100, height: 30 });
    expect(placeHudHint({ left: 0, top: 0, width: 900, height: 30 }, phone, [])).toBeNull();
    expect(placeHudHint({ left: 100, top: 100, width: 50, height: 30 }, phone, [phone])).toBeNull();
  });
});
