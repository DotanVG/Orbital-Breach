import { describe, expect, it, vi } from 'vitest';
import { Box3, Quaternion, Scene, Vector3 } from 'three';

vi.mock('../client/src/match/simulatedPlayerAvatar', () => ({
  SimulatedPlayerAvatar: class { public update(): void {} public dispose(): void {} },
}));
vi.mock('../client/src/player', () => ({ LocalPlayer: class {} }));

import { LocalMatch } from '../client/src/match/localMatch';
import { Arena } from '../client/src/arena/arena';
import { BarObject } from '../client/src/arena/bar';
import { BAR_GRIP_LOCAL, barHoldQuaternion } from '../client/src/player/playerGrabPose';
import { BotController, type BotActor } from '../server/src/colyseus/botAI';
import { shouldServerSimulateHumanActor, stepActorWorld } from '../server/src/colyseus/onlineActorSimulation';
import { normalizeAuthoritativePhase } from '../server/src/colyseus/actorDamage';
import { generateArenaLayout } from '../shared/arena-gen';
import { GRAB_RADIUS, PLAYER_DIAMOND_AABB_INSET } from '../shared/constants';
import { quaternionFromYawPitchRoll } from '../shared/hitZoneColliders';

const layout = generateArenaLayout(1);
const boxes = (scale: number) => layout.obstacles.map(o => {
  const half = new Vector3(o.size.x, o.size.y, o.size.z).multiplyScalar(scale / 2);
  return new Box3(new Vector3().copy(o.pos).sub(half), new Vector3().copy(o.pos).add(half));
});

function railOf(scene: Scene, obstacle: number, bar: number): BarObject {
  const { pos, bars } = layout.obstacles[obstacle];
  return new BarObject(scene, new Vector3().copy(pos).add(bars[bar].localPos), bars[bar].normal);
}

function holdPose(rail: BarObject, yaw: number, pitch: number) {
  const q = quaternionFromYawPitchRoll(yaw, pitch);
  const orientation = barHoldQuaternion(new Quaternion(q.x, q.y, q.z, q.w), rail.getDirection(new Vector3()));
  return { orientation, pos: rail.getGrabPoint().sub(BAR_GRIP_LOCAL.clone().applyQuaternion(orientation)) };
}

describe('solo bots hold edge rails (DOT-126)', () => {
  // Legal floating spots within reach of a diamond-edge rail. Swapping to the hanging
  // pose before moving onto the rail clips the diamond and used to cancel the grab.
  it.each([
    { obstacle: 1, bar: 5, yaw: 1.27, pitch: 0.732, offset: [1.8095513, 0.0085093, 0.519762] },
    { obstacle: 1, bar: 4, yaw: 3.867, pitch: 0.502, offset: [-0.8129859, 0.1540587, -0.4787876] },
    { obstacle: 2, bar: 5, yaw: 0.645, pitch: 0.248, offset: [0.5851705, 0.3771196, 0.1176445] },
  ])('keeps the grab on obstacle $obstacle rail $bar', ({ obstacle, bar, yaw, pitch, offset }) => {
    const scene = new Scene(), arena = new Arena(scene), rail = railOf(scene, obstacle, bar);
    Object.assign(arena, { physicsBoxes: boxes(1), playerCollisionBoxes: boxes(PLAYER_DIAMOND_AABB_INSET), barObjects: [rail] });
    const match = new LocalMatch(scene);
    match.startNewGame({ humanName: 'Pilot', humanTeam: 0, teamSize: 1 });
    const pilot = {
      currentBreachTeam: 0, damage: { frozen: false }, phase: 'BREACH', phys: { vel: new Vector3() },
      syncWorldPosition: () => {}, getVisualQuaternion: () => new Quaternion(), getPosition: () => new Vector3(-18, -18, 18),
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const bot = (match as any).bots[0];
    const tip = rail.getGrabPoint();
    bot.phase = 'FLOATING';
    bot.phys.pos.copy(tip).add(new Vector3(...offset));
    expect(bot.phys.pos.distanceTo(tip)).toBeLessThan(GRAB_RADIUS);
    bot.brain.tick = () => ({ aimHeld: false, fire: false, fireDirection: null, grab: true, lookYaw: yaw, lookPitch: pitch, targetBar: tip, walkAxes: { x: 0, z: 0 } });

    for (let frame = 0; frame < 60; frame++) {
      match.tick(1 / 60, arena, pilot as never, true);
      expect(bot.phase, `frame ${frame}`).toBe('GRABBING');
      expect(bot.phys.pos.distanceTo(holdPose(rail, yaw, pitch).pos)).toBeLessThan(1e-6);
    }
  });
});

describe('server leaves grabbed players alone (DOT-126)', () => {
  const pose = holdPose(railOf(new Scene(), 1, 5), 1.27, 0.732);
  const held = (phase: string): BotActor => ({
    id: 'pilot', name: 'Pilot', team: 0, isBot: false, frozen: false, rightArm: false, phase, yaw: 1.27,
    posX: pose.pos.x, posY: pose.pos.y, posZ: pose.pos.z, velX: 0, velY: 0, velZ: 0,
    orientX: pose.orientation.x, orientY: pose.orientation.y, orientZ: pose.orientation.z, orientW: pose.orientation.w,
  });

  it('would push a legal hold off the rail if it ever ran obstacle collision on it', () => {
    const actor = held('GRABBING');
    stepActorWorld(actor, 0, layout.goalAxis as 'x' | 'z', boxes(PLAYER_DIAMOND_AABB_INSET));
    expect(new Vector3(actor.posX, actor.posY, actor.posZ).distanceTo(pose.pos)).toBeGreaterThan(0.1);
  });

  it.each(['GRABBING', 'AIMING'])('never steps or releases a %s player, however stale', phase => {
    const actor = held(phase), before = { ...actor };
    expect(shouldServerSimulateHumanActor(actor, 60_000)).toBe(false);
    expect(normalizeAuthoritativePhase(phase, { frozen: false, leftArm: false })).toBe(phase);
    new BotController<BotActor>().tick(1 / 20, [actor], layout.goalAxis as 'x' | 'z', layout.goalSigns, {
      applyFreeze: vi.fn(), awardBreachPoint: vi.fn(), broadcastShot: vi.fn(), isRoundResolved: () => false,
    }, boxes(PLAYER_DIAMOND_AABB_INSET));
    expect(actor).toEqual(before);
  });
});
