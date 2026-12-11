import { afterEach, describe, expect, it, vi } from "vitest";

import { optionalStorage } from "../client/src/ui/optionalStorage";

describe("optional menu preferences", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses browser storage when permitted", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    });
    optionalStorage.setItem("setting", "value");
    expect(store.get("setting")).toBe("value");
    expect(optionalStorage.getItem("setting")).toBe("value");
    optionalStorage.removeItem("setting");
    expect(store.has("setting")).toBe(false);
  });

  it("keeps preferences in memory when third-party storage is denied", () => {
    const deny = (): never => { throw new DOMException("Storage is denied", "SecurityError"); };
    vi.stubGlobal("localStorage", { getItem: deny, setItem: deny, removeItem: deny });
    expect(optionalStorage.getItem("arcade-setting")).toBeNull();
    optionalStorage.setItem("arcade-setting", "local-only");
    expect(optionalStorage.getItem("arcade-setting")).toBe("local-only");
    optionalStorage.removeItem("arcade-setting");
    expect(optionalStorage.getItem("arcade-setting")).toBeNull();
  });
});
