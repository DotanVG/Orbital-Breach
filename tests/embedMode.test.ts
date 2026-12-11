import { describe, expect, it } from "vitest";

import { isArcadeMode, isEmbedMode } from "../client/src/embed";

describe("isArcadeMode", () => {
  it("only enables arcade from its exact explicit flag and leaves portal precedence intact", () => {
    expect(isArcadeMode("?embed=1&mode=arcade")).toBe(true);
    expect(isArcadeMode("?mode=arcade")).toBe(true);
    expect(isArcadeMode("?embed=1")).toBe(false);
    expect(isArcadeMode("?mode=ARCADE")).toBe(false);
    expect(isArcadeMode("?mode=arcade&portal=true")).toBe(false);
  });
});

describe("isEmbedMode", () => {
  it("returns true when embed is explicitly enabled", () => {
    expect(isEmbedMode("?embed=1")).toBe(true);
  });

  it("returns false for missing or disabled embed params", () => {
    expect(isEmbedMode("")).toBe(false);
    expect(isEmbedMode("?embed=0")).toBe(false);
    expect(isEmbedMode("?embed=true")).toBe(false);
  });

  it("handles embed alongside other query params", () => {
    expect(isEmbedMode("?roomId=abc&embed=1")).toBe(true);
  });
});
