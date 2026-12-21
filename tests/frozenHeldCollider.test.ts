import { beforeAll, describe, expect, it } from 'vitest';
import { Box3, Quaternion, SkinnedMesh, Vector3 } from 'three';
import { bodyWorldBounds } from '../shared/bodyCollider';
import { FROZEN_SETTLE_SECONDS, bodyPartsForPhase, frozenBodyPhase } from '../shared/bodyParts';
import { bounceAgainstBoxes } from '../client/src/arena/obstacleCollision';
import { ANIM_FADE_SECONDS, frozenAnimationDt } from '../client/src/player/playerAnimationController';
import { sampleAlienPose } from './helpers/alienPose';

// DOT-124: the FROZEN collider covers every frame of the freeze crossfade from
// every origin pose, so a held frozen body stopped 12-30 cm short of walls.
// Once the crossfade lands, the pose is the same for every freeze.
const axes = ['x', 'y', 'z'] as const;
const held: Array<{ all: Vector3[]; zones: Record<string, Vector3[]> }> = [];
const zoneOf = (bone: string) => bone === 'Head' ? 'head' : /Arm|Shoulder|Palm|Finger|Thumb/.test(bone)
  ? (bone.endsWith('L') ? 'leftArm' : 'rightArm') : /Leg|Foot|Toe/.test(bone)
    ? (bone.endsWith('L') ? 'leftLeg' : 'rightLeg') : 'body';

beforeAll(async () => {
  for (const origin of ['BREACH', 'GRABBING', 'FLOATING']) {
    for (let frame = 0; frame <= (origin === 'FLOATING' ? 32 : 0); frame += 2) {
      const pose = await sampleAlienPose('FROZEN', ANIM_FADE_SECONDS, origin, frame / 16, true, true);
      const zones: Record<string, Vector3[]> = { ...pose.zoneVertices };
      // The helmet asset is always worn; classify its vertices like the body's.
      pose.helmetRoot.traverse((node: unknown) => {
        if (!(node instanceof SkinnedMesh)) return;
        const mesh = node;
        const { skinIndex, skinWeight, position } = mesh.geometry.attributes;
        for (let i = 0; i < position.count; i++) {
          let d = 0;
          for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, d)) d = k;
          const vertex = mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld);
          zones[zoneOf(mesh.skeleton.bones[skinIndex.getComponent(i, d)].name)].push(vertex);
        }
      });
      held.push({ all: Object.values(zones).flat(), zones });
    }
  }
}, 120000);

describe('frozen held-pose collider (DOT-124)', () => {
  it('lands the freeze crossfade exactly on its end at any frame rate, then holds', () => {
    expect(FROZEN_SETTLE_SECONDS).toBe(ANIM_FADE_SECONDS);
    for (const step of [1 / 144, 1 / 60, 0.021, 0.033]) {
      let frozen = 0, mixer = 0;
      for (let frame = 0; frame < 30; frame++) {
        mixer += frozenAnimationDt(frozen, step);
        frozen += step;
      }
      expect(mixer).toBeCloseTo(ANIM_FADE_SECONDS, 12);
    }
    expect(frozenAnimationDt(0.2, 0.016)).toBe(0);
  });

  it('switches physics to the held pose only once the crossfade is over', () => {
    expect(frozenBodyPhase('FROZEN', 0)).toBe('FROZEN');
    expect(frozenBodyPhase('FROZEN', FROZEN_SETTLE_SECONDS - 0.001)).toBe('FROZEN');
    expect(frozenBodyPhase('FROZEN', FROZEN_SETTLE_SECONDS)).toBe('FROZEN_HELD');
    expect(frozenBodyPhase('FLOATING', 5)).toBe('FLOATING');
  });

  it('every zone part covers its body and helmet vertices from every freeze origin', () => {
    for (const pose of held) for (const part of bodyPartsForPhase('FROZEN_HELD')) for (const a of axes) {
      let worst = -Infinity;
      for (const vertex of pose.zones[part.zone]) worst = Math.max(worst, Math.abs(vertex[a] - part.center[a]) - part.half[a]);
      expect(worst, `${part.zone} ${a}`).toBeLessThanOrEqual(1e-8);
    }
  });

  for (const axis of axes) it(`${axis}: the held body rests about 1 mm from a wall, where the old collider left over 12 cm on x`, () => {
    for (const sign of [-1, 1]) {
      const gaps: Record<string, number> = {};
      for (const phase of ['FROZEN', 'FROZEN_HELD']) {
        const obstacle = new Box3(new Vector3(-2, -2, -2), new Vector3(2, 2, 2));
        const body = bodyWorldBounds({ x: 0, y: 0, z: 0 }, new Quaternion(), phase);
        const center = new Vector3(); center[axis] = sign * (2 + body.half[axis] - 0.01);
        const state = { pos: center.sub(new Vector3(body.center.x, body.center.y, body.center.z)), vel: new Vector3() };
        state.vel[axis] = -sign * 20;
        bounceAgainstBoxes(state, [obstacle], new Quaternion(), phase);
        gaps[phase] = Infinity;
        for (const pose of held) {
          const box = new Box3().setFromPoints(pose.all);
          const support = sign === 1 ? box.min[axis] : box.max[axis];
          gaps[phase] = Math.min(gaps[phase], sign * (state.pos[axis] + support) - 2);
        }
      }
      expect(gaps.FROZEN_HELD, `${axis} face ${sign}`).toBeGreaterThanOrEqual(-1e-8);
      expect(gaps.FROZEN_HELD, `${axis} face ${sign}`).toBeLessThanOrEqual(0.0011);
      if (axis === 'x') expect(gaps.FROZEN, `old x face ${sign}`).toBeGreaterThan(0.12);
    }
  });
});
