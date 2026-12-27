import { describe, expect, it } from "vitest";
import { getVictoryDrift, getVictoryLayout, getVictoryMotion, selectVictoryPhase, shouldTickCombat } from "../client/src/game/victoryPresentationState";

describe("getVictoryLayout", () => {
  it("reserves separate dancer and statistics areas on desktop and phones", () => {
    for (const aspect of [16 / 9, 844 / 390, 393 / 852]) {
      const layout = getVictoryLayout(aspect);
      expect(layout.titleY).toBe(aspect < 1 ? 0.09 : 0.18);
      expect(layout.characterY).toBeGreaterThan(layout.titleY + 0.1);
      expect(layout.characterX).toBe(aspect < 1 ? 0.5 : 0.26);
      if (aspect < 1) expect(layout.characterY).toBeLessThan(0.4);
    }
  });
});

describe("selectVictoryPhase", () => {
  it.each(["BREACH", "FLOATING", "GRABBING", "AIMING"])("preserves the winning local pilot's %s state", phase => {
    expect(selectVictoryPhase(0, [{ team: 0, phase: "BREACH" }, { team: 0, phase, isSelf: true }])).toBe(phase);
  });

  it("selects a winning teammate when the local pilot lost or is frozen", () => {
    expect(selectVictoryPhase(1, [{ team: 0, phase: "GRABBING", isSelf: true }, { team: 1, phase: "FLOATING" }])).toBe("FLOATING");
    expect(selectVictoryPhase(0, [{ team: 0, phase: "FROZEN", isSelf: true }, { team: 0, phase: "AIMING" }])).toBe("AIMING");
  });

  it("still celebrates a technical/disconnect win without an available actor", () => {
    expect(selectVictoryPhase(1, [])).toBe("BREACH");
    expect(selectVictoryPhase(1, [{ team: 1, phase: "RESPAWNING" }])).toBe("BREACH");
  });
});

describe("getVictoryDrift", () => {
  it("keeps floating pilots moving within the presentation room", () => {
    expect(getVictoryDrift("FLOATING", 1)).not.toEqual(getVictoryDrift("FLOATING", 2));
    for (let elapsed = 0; elapsed < 20; elapsed += 0.1) {
      const drift = getVictoryDrift("FLOATING", elapsed);
      expect(Math.abs(drift.x)).toBeLessThanOrEqual(0.18);
      expect(Math.abs(drift.y)).toBeLessThanOrEqual(0.09);
    }
  });

  it.each(["GRABBING", "AIMING", "BREACH"] as const)("keeps %s anchored while limbs dance", phase => {
    expect(getVictoryDrift(phase, 1)).toEqual({ x: 0, y: 0 });
    expect(getVictoryDrift(phase, 2)).toEqual({ x: 0, y: 0 });
  });
});

describe("getVictoryMotion", () => {
  it("advances dance and camera together without a combat clock", () => {
    const frame = getVictoryMotion(2, 0.02, false);
    expect(frame.elapsed).toBeCloseTo(2.02);
    expect(frame.animationDt).toBe(0.02);
    expect(frame.orbitAngle).toBeCloseTo(0.25 + 2.02 * 0.35);
  });

  it("holds a stable pose and camera for reduced motion, including a live change", () => {
    expect(getVictoryMotion(15, 0.02, true)).toEqual({
      elapsed: 15, animationDt: 0, orbitAngle: 0.25,
    });
  });
});

describe("shouldTickCombat", () => {
  it("stops solo and online combat during celebration before and after statistics", () => {
    for (const mode of ["solo", "online"] as const) {
      for (const statsVisible of [false, true]) {
        expect(shouldTickCombat(mode, true, statsVisible, true)).toBe(false);
      }
    }
  });

  it("preserves ordinary gameplay and menu lifecycle gating", () => {
    expect(shouldTickCombat("solo", false, false, false)).toBe(true);
    expect(shouldTickCombat("online", false, false, true)).toBe(true);
    expect(shouldTickCombat("online", false, false, false)).toBe(false);
    expect(shouldTickCombat("menu", false, false, true)).toBe(false);
    expect(shouldTickCombat("solo", false, true, true)).toBe(false);
  });
});
