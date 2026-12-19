import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { hasExitedBreachRoom, isInBreachRoom } from '../client/src/arena/breachRoomQueries';
import { clampBreachRoom } from '../client/src/physics';
import { breachFloorAnchorY } from '../shared/bodyCollider';
import { ARENA_SIZE, BREACH_GRAVITY, BREACH_ROOM_D, BREACH_WALK_SPEED } from '../shared/constants';

// DOT-130: walking into a breach-room wall must never count as leaving the room.
// Rooms as Arena builds them: centre outside the arena face, open face toward it.
const rooms = (['x', 'z'] as const).flatMap((openAxis) => ([1, -1] as const).map((sign) => {
  const center = new Vector3();
  center[openAxis] = sign * (ARENA_SIZE / 2 + BREACH_ROOM_D / 2);
  return { center, openAxis, openSign: (-sign) as 1 | -1 };
}));

const MODEL_FORWARD = new Vector3(0, 0, -1);

/** Walk 4 s at breach speed facing `forward` (as LocalPlayer.updateBreach does) and
 * return the first frame the exit test fires, or null. */
function walk(room: typeof rooms[number], forward: Vector3, doorOpen: boolean, exitTest: (pos: Vector3) => boolean): number | null {
  const q = new Quaternion().setFromUnitVectors(MODEL_FORWARD, forward);
  const s = { pos: new Vector3(room.center.x, breachFloorAnchorY(room.center.y), room.center.z), vel: new Vector3() };
  for (let frame = 0; frame < 240; frame++) {
    s.vel.x = forward.x * BREACH_WALK_SPEED;
    s.vel.z = forward.z * BREACH_WALK_SPEED;
    s.vel.y += BREACH_GRAVITY / 60;
    s.pos.addScaledVector(s.vel, 1 / 60);
    clampBreachRoom(s, room.center, room.openAxis, room.openSign, doorOpen, q, 'BREACH');
    if (exitTest(s.pos)) return frame;
  }
  return null;
}

const headings = Array.from({ length: 16 }, (_, k) => {
  const a = (k * Math.PI) / 8;
  return new Vector3(-Math.sin(a), 0, -Math.cos(a));
});

describe('breach room exit (DOT-130)', () => {
  it('walking into the back, side walls or a closed door never exits, in any room or heading', () => {
    for (const room of rooms) for (const forward of headings) for (const doorOpen of [true, false]) {
      const towardOpening = forward[room.openAxis] * room.openSign > 1e-9;
      if (doorOpen && towardOpening) continue;
      expect(walk(room, forward, doorOpen, (p) => hasExitedBreachRoom(p, room, doorOpen))).toBeNull();
    }
  });

  it('walking toward an open door still exits through the opening', () => {
    for (const room of rooms) for (const forward of headings) {
      if (forward[room.openAxis] * room.openSign < 0.5) continue;
      expect(walk(room, forward, true, (p) => hasExitedBreachRoom(p, room, true))).not.toBeNull();
    }
  });

  it('the old centre-only test lets the anchor through the back wall (the reported bug)', () => {
    const room = rooms[0];
    const intoBack = new Vector3(); intoBack[room.openAxis] = -room.openSign;
    expect(walk(room, intoBack, true, (p) => !isInBreachRoom(p, room))).not.toBeNull();
  });

  it('only the open face counts, and only while the door is open', () => {
    const room = { center: { x: 0, y: 0, z: 23 }, openAxis: 'z' as const, openSign: -1 as const };
    const openFace = 23 - BREACH_ROOM_D / 2, backFace = 23 + BREACH_ROOM_D / 2;
    expect(hasExitedBreachRoom({ x: 0, y: 0, z: openFace - 0.01 }, room, true)).toBe(true);
    expect(hasExitedBreachRoom({ x: 0, y: 0, z: openFace - 0.01 }, room, false)).toBe(false);
    expect(hasExitedBreachRoom({ x: 0, y: 0, z: openFace + 0.01 }, room, true)).toBe(false);
    expect(hasExitedBreachRoom({ x: 0, y: 0, z: backFace + 0.1 }, room, true)).toBe(false);
    expect(hasExitedBreachRoom({ x: 4.1, y: 0, z: 23 }, room, true)).toBe(false);
    expect(hasExitedBreachRoom({ x: 0, y: 3.1, z: 23 }, room, true)).toBe(false);
  });
});
