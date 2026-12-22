import type { PlayerPhase } from "../../../shared/schema";

/** Shared by the victory camera and its DOM title. Coordinates are from the top left. */
export function getVictoryLayout(aspect: number) {
  return {
    titleY: aspect < 1 ? 0.09 : 0.18,
    characterX: aspect < 1 ? 0.5 : 0.26,
    characterY: aspect < 1 ? 0.30 : 0.56,
  };
}

/** Prefer the local winning pilot, then a live teammate (including bot/disconnect wins). */
export function selectVictoryPhase(
  team: 0 | 1,
  actors: readonly { team: number; phase?: string; isSelf?: boolean }[],
): PlayerPhase {
  const winners = actors.filter(actor => actor.team === team
    && ["BREACH", "FLOATING", "GRABBING", "AIMING"].includes(actor.phase ?? ""));
  return (winners.find(actor => actor.isSelf)?.phase ?? winners[0]?.phase ?? "BREACH") as PlayerPhase;
}

/** Presentation drift stays inside the victory room; held and grounded pilots stay anchored. */
export function getVictoryDrift(phase: PlayerPhase, elapsed: number) {
  return phase === "FLOATING"
    ? { x: Math.sin(elapsed * 0.65) * 0.18, y: Math.sin(elapsed * 0.9) * 0.09 }
    : { x: 0, y: 0 };
}

export function getVictoryMotion(elapsed: number, dt: number, reducedMotion: boolean) {
  const nextElapsed = reducedMotion ? elapsed : elapsed + dt;
  return {
    elapsed: nextElapsed,
    animationDt: reducedMotion ? 0 : dt,
    orbitAngle: reducedMotion ? 0.25 : 0.25 + nextElapsed * 0.35,
  };
}

export function shouldTickCombat(
  mode: "menu" | "solo" | "online",
  celebrating: boolean,
  statisticsVisible: boolean,
  onlineGameActive: boolean,
): boolean {
  return !celebrating && !statisticsVisible
    && (mode === "solo" || (mode === "online" && onlineGameActive));
}
