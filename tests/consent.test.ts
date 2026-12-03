// Runs the shared consent snippet tests (node:test file shared with the Phaser games) under vitest.
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("shared cookie consent (client/public/consent.js)", () => {
  it("passes the shared consent suite", () => {
    const out = execFileSync(process.execPath, ["--test", resolve(__dirname, "consent.node.mjs")], {
      env: { ...process.env, CONSENT_JS: "../client/public/consent.js" },
      encoding: "utf8",
    });
    expect(out).toMatch(/# fail 0|ℹ fail 0/);
  });

  it("menu links privacy and reopens cookie settings", async () => {
    const { readFileSync } = await import("node:fs");
    const view = readFileSync(resolve(__dirname, "../client/src/ui/menu/menuView.ts"), "utf8");
    expect(view).toContain("PRIVACY_URL");
    expect(view).toContain("PRIVACY_ICON_SVG");
    expect(view).not.toContain('externalLink("PRIVACY", PRIVACY_URL, "")');
    expect(view).toContain("data-dv-consent-open");
    const html = readFileSync(resolve(__dirname, "../client/index.html"), "utf8");
    expect(html.indexOf('src="/analytics.js"')).toBeLessThan(html.indexOf('src="/consent.js"'));
  });
});
