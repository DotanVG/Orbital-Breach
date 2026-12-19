import { beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";

const avatarUpdate = vi.fn();

vi.mock("../client/src/match/simulatedPlayerAvatar", () => ({
  SimulatedPlayerAvatar: class {
    private readonly team: 0 | 1;
    public constructor(_scene: THREE.Scene, team: 0 | 1) {
      this.team = team;
    }
    public dispose(): void {}
    public update(...args: unknown[]): void {
      avatarUpdate(this.team, ...args);
    }
  },
}));

vi.mock("../client/src/player", () => ({
  LocalPlayer: class {},
}));

import { LocalMatch, type LocalMatchEvent } from "../client/src/match/localMatch";

interface FakePlayer {
  currentBreachTeam: 0 | 1;
  damage: { frozen: boolean; leftArm: boolean; rightArm: boolean; leftLeg: boolean; rightLeg: boolean };
  deaths: number;
  kills: number;
  phase: "BREACH" | "FLOATING" | "FROZEN";
  phys: { vel: THREE.Vector3 };
  resetForNewRound: ReturnType<typeof vi.fn>;
  team: 0 | 1;
  applyHit: ReturnType<typeof vi.fn>;
  syncWorldPosition: () => void;
  getVisualQuaternion: () => THREE.Quaternion;
  getPosition: () => THREE.Vector3;
}

function createFakePlayer(team: 0 | 1 = 0): FakePlayer {
  return {
    currentBreachTeam: team,
    damage: { frozen: false, leftArm: false, rightArm: false, leftLeg: false, rightLeg: false },
    deaths: 0,
    kills: 0,
    phase: "BREACH",
    phys: { vel: new THREE.Vector3() },
    resetForNewRound: vi.fn(),
    team,
    applyHit: vi.fn(() => false),
    syncWorldPosition: () => {},
    getVisualQuaternion: () => new THREE.Quaternion(),
    getPosition: () => new THREE.Vector3(0, 0, 0),
  };
}

describe("LocalMatch", () => {
  let events: LocalMatchEvent[];
  let match: LocalMatch;

  beforeEach(() => {
    avatarUpdate.mockClear();
    events = [];
    match = new LocalMatch(new THREE.Scene());
    match.onEvent = (event) => events.push(event);
    match.startNewGame({
      humanName: "Pilot",
      humanTeam: 0,
      teamSize: 1,
    });
  });

  it("awards an immediate round win when the last enemy is frozen", () => {
    const player = createFakePlayer();
    const enemyBot = (match as unknown as { bots: Array<{ id: string; name: string; phys: { pos: THREE.Vector3 } }> }).bots[0];

    match.handleProjectileHit(
      {
        direction: new THREE.Vector3(1, 0, 0),
        impactPoint: enemyBot.phys.pos.clone(), zone: 'head',
        ownerId: "local-player",
        targetId: enemyBot.id,
      },
      player as never,
      {} as never,
    );

    expect(events).toEqual([
      {
        type: "hitConfirm",
        team: 0,
      },
      {
        type: "freeze",
        killerName: "Pilot",
        killerTeam: 0,
        victimName: enemyBot.name,
        victimTeam: 1,
      },
      {
        type: "roundWin",
        winningTeam: 0,
        reason: "fullFreeze",
      },
    ]);
    expect(player.kills).toBe(1);
    expect(match.getScore()).toEqual({ team0: 1, team1: 0 });
  });

  it("emits a hit confirm when the local player lands a non-freezing hit", () => {
    const player = createFakePlayer();
    const enemyBot = (match as unknown as { bots: Array<{ id: string; phys: { pos: THREE.Vector3 } }> }).bots[0];

    match.handleProjectileHit(
      {
        direction: new THREE.Vector3(1, 0, 0),
        zone: 'leftLeg', impactPoint: enemyBot.phys.pos.clone().add(new THREE.Vector3(-0.07, -0.563, 0.283).applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(0,(enemyBot as any).rot.yaw,0)))),
        ownerId: "local-player",
        targetId: enemyBot.id,
      },
      player as never,
      {} as never,
    );

    expect(events).toEqual([
      {
        type: "hitConfirm",
        team: 0,
      },
    ]);
    expect(match.getScore()).toEqual({ team0: 0, team1: 0 });
  });

  it("normalizes round spawn slots onto the breach-room floor", () => {
    const player = createFakePlayer();
    const arena = {
      getAllBarGrabPoints: () => [],
      getBreachOpenAxis: () => "x" as const,
      getBreachOpenSign: (team: 0 | 1) => (team === 0 ? -1 : 1) as 1 | -1,
      getBreachRoomCenter: (team: 0 | 1) => new THREE.Vector3(team === 0 ? -18 : 18, 0, 0),
      getNearestBar: () => null,
      isDeepInBreachRoom: () => false,
      isGoalDoorOpen: () => false,
      isInBreachRoom: () => true,
    };

    match.resetForRound(arena as never, player as never);

    const playerSpawn = player.resetForNewRound.mock.calls[0]?.[1];
    const bots = (match as unknown as { bots: Array<{ phys: { pos: THREE.Vector3 } }> }).bots;

    expect(playerSpawn).toBeDefined();
    expect(playerSpawn.y).toBeCloseTo(-2.358, 4);
    expect(bots.every((bot) => Math.abs(bot.phys.pos.y + 2.358) < 1e-4)).toBe(true);
  });

  it("emits a score event for breach wins", () => {
    (match as unknown as { awardRoundPoint: (team: 0 | 1, scorerId: string, scorerName: string, reason: "breach" | "fullFreeze") => void })
      .awardRoundPoint(0, "local-player", "Pilot", "breach");

    expect(events).toEqual([
      {
        type: "score",
        scorerId: "local-player",
        scorerName: "Pilot",
        scorerTeam: 0,
      },
      {
        type: "roundWin",
        winningTeam: 0,
        reason: "breach",
      },
    ]);
    expect(match.getScore()).toEqual({ team0: 1, team1: 0 });
  });

  it("does not count breach scores as kills", () => {
    const player = createFakePlayer();
    player.phase = "FLOATING";
    player.getPosition = () => new THREE.Vector3(18, 0, 0);

    const arena = {
      isGoalDoorOpen: () => true,
      isDeepInBreachRoom: () => true,
      isInBreachRoom: () => true,
    };

    (match as unknown as { checkForBreachScore: (arenaArg: unknown, playerArg: unknown) => void })
      .checkForBreachScore(arena, player);

    expect(player.kills).toBe(0);
    expect(events).toEqual([
      {
        type: "score",
        scorerId: "local-player",
        scorerName: "Pilot",
        scorerTeam: 0,
      },
      {
        type: "roundWin",
        winningTeam: 0,
        reason: "breach",
      },
    ]);
  });

  it("still awards a breach score after the scorer snaps back into breach gravity", () => {
    const player = createFakePlayer();
    player.currentBreachTeam = 1;
    player.phase = "BREACH";
    player.getPosition = () => new THREE.Vector3(18, 0, 0);

    const arena = {
      isGoalDoorOpen: () => true,
      isDeepInBreachRoom: () => true,
      isInBreachRoom: () => true,
    };

    (match as unknown as { checkForBreachScore: (arenaArg: unknown, playerArg: unknown) => void })
      .checkForBreachScore(arena, player);

    expect(events).toEqual([
      {
        type: "score",
        scorerId: "local-player",
        scorerName: "Pilot",
        scorerTeam: 0,
      },
      {
        type: "roundWin",
        winningTeam: 0,
        reason: "breach",
      },
    ]);
    expect(match.getScore()).toEqual({ team0: 1, team1: 0 });
  });

  it("emits a tie without awarding points on timeout", () => {
    match.handleRoundTimeout();
    match.handleRoundTimeout();

    expect(events).toEqual([{ type: "roundTie" }]);
    expect(match.getScore()).toEqual({ team0: 0, team1: 0 });
  });

  // ── Breach detection: phase-dependent query selection ──────────────────────

  it("routes celebration only to winning-team bots", () => {
    match.dispose();
    match = new LocalMatch(new THREE.Scene());
    match.startNewGame({
      humanName: "Pilot",
      humanTeam: 0,
      teamSize: 2,
    });

    const player = createFakePlayer();
    const arena = {
      advancePlayer: () => {},
      bounceObstacles: () => {},
      getAllBarGrabPoints: () => [],
      getBreachOpenAxis: () => "x" as const,
      getBreachOpenSign: (team: 0 | 1) => (team === 0 ? -1 : 1) as 1 | -1,
      getBreachRoomCenter: (team: 0 | 1) => new THREE.Vector3(team === 0 ? -18 : 18, 0, 0),
      getNearestBar: () => null,
      hasExitedBreachRoom: () => false,
      isDeepInBreachRoom: () => false,
      isGoalDoorOpen: () => false,
      isInBreachRoom: () => true,
    };

    match.resetForRound(arena as never, player as never);
    avatarUpdate.mockClear();

    match.setCelebratingTeam(0);
    match.tick(1 / 60, arena as never, player as never, false);

    const ownTeamFlags = avatarUpdate.mock.calls
      .filter(([team]) => team === 0)
      .map((call) => call.at(-1));
    const enemyFlags = avatarUpdate.mock.calls
      .filter(([team]) => team === 1)
      .map((call) => call.at(-1));

    expect(ownTeamFlags.length).toBeGreaterThan(0);
    expect(enemyFlags.length).toBeGreaterThan(0);
    expect(ownTeamFlags.every((flag) => flag === true)).toBe(true);
    expect(enemyFlags.every((flag) => flag === false)).toBe(true);
  });

  it("does not score breach for BREACH-phase player when isInBreachRoom returns false", () => {
    const player = createFakePlayer();
    player.currentBreachTeam = 1;
    player.phase = "BREACH";
    player.getPosition = () => new THREE.Vector3(18, 0, 0);

    const arena = {
      isGoalDoorOpen: () => true,
      isDeepInBreachRoom: () => true,  // old path would have scored; should not be used for BREACH
      isInBreachRoom: () => false,     // BREACH path → no score
    };

    (match as unknown as { checkForBreachScore: (arenaArg: unknown, playerArg: unknown) => void })
      .checkForBreachScore(arena, player);

    expect(events).toEqual([]);
    expect(match.getScore()).toEqual({ team0: 0, team1: 0 });
  });

  it("scores breach for BREACH-phase player when isInBreachRoom returns true", () => {
    const player = createFakePlayer();
    player.currentBreachTeam = 1;
    player.phase = "BREACH";
    player.getPosition = () => new THREE.Vector3(18, 0, 0);

    const arena = {
      isGoalDoorOpen: () => true,
      isDeepInBreachRoom: () => false, // should not matter for BREACH phase
      isInBreachRoom: () => true,
    };

    (match as unknown as { checkForBreachScore: (arenaArg: unknown, playerArg: unknown) => void })
      .checkForBreachScore(arena, player);

    expect(events).toContainEqual({ type: "roundWin", winningTeam: 0, reason: "breach" });
    expect(match.getScore()).toEqual({ team0: 1, team1: 0 });
  });

  it("does not score breach when goal door is closed regardless of position", () => {
    const player = createFakePlayer();
    player.phase = "FLOATING";
    player.getPosition = () => new THREE.Vector3(18, 0, 0);

    const arena = {
      isGoalDoorOpen: () => false,
      isDeepInBreachRoom: () => true,
      isInBreachRoom: () => true,
    };

    (match as unknown as { checkForBreachScore: (arenaArg: unknown, playerArg: unknown) => void })
      .checkForBreachScore(arena, player);

    expect(events).toEqual([]);
  });

  // ── Bot breach entry carry state ────────────────────────────────────────────

  it("initialises bot breach entry carry fields to zero when match starts", () => {
    const bots = (match as unknown as {
      bots: Array<{ breachEntryCarry: THREE.Vector3; breachEntryCarryTimer: number }>;
    }).bots;

    expect(bots.length).toBeGreaterThan(0);
    for (const bot of bots) {
      expect(bot.breachEntryCarry.x).toBe(0);
      expect(bot.breachEntryCarry.y).toBe(0);
      expect(bot.breachEntryCarry.z).toBe(0);
      expect(bot.breachEntryCarryTimer).toBe(0);
    }
  });

  it("resets bot breach entry carry to zero on round reset", () => {
    const bots = (match as unknown as {
      bots: Array<{
        breachEntryCarry: THREE.Vector3;
        breachEntryCarryTimer: number;
        phys: { pos: THREE.Vector3 };
      }>;
    }).bots;

    // Manually set carry state to non-zero values to simulate mid-round state
    for (const bot of bots) {
      bot.breachEntryCarry.set(5, 3, 2);
      bot.breachEntryCarryTimer = 0.4;
    }

    const player = createFakePlayer();
    const arena = {
      getAllBarGrabPoints: () => [],
      getBreachOpenAxis: () => "x" as const,
      getBreachOpenSign: (team: 0 | 1) => (team === 0 ? -1 : 1) as 1 | -1,
      getBreachRoomCenter: (team: 0 | 1) => new THREE.Vector3(team === 0 ? -18 : 18, 0, 0),
      getNearestBar: () => null,
      isDeepInBreachRoom: () => false,
      isGoalDoorOpen: () => false,
      isInBreachRoom: () => true,
    };

    match.resetForRound(arena as never, player as never);

    for (const bot of bots) {
      expect(bot.breachEntryCarry.x).toBe(0);
      expect(bot.breachEntryCarry.y).toBe(0);
      expect(bot.breachEntryCarry.z).toBe(0);
      expect(bot.breachEntryCarryTimer).toBe(0);
    }
  });
});
