// Embedded mobile arcade smoke: npm run build --prefix client && node scripts/qa/arcade-embed.mjs
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium, webkit } from "playwright";

const require = createRequire(import.meta.url);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const client = resolve(root, "client");
const { preview } = await import(pathToFileURL(require.resolve("vite", { paths: [client] })));
const server = await preview({ configFile: false, root: client, preview: { host: "127.0.0.1", port: 0, open: false } });
const base = `http://127.0.0.1:${server.httpServer.address().port}`;
const output = process.env.ARCADE_QA_OUT;
if (output) await mkdir(output, { recursive: true });
const engine = process.env.ARCADE_QA_ENGINE || "chromium";
const launchConfig = engine === "webkit"
  ? { executablePath: process.env.ARCADE_QA_WEBKIT_EXECUTABLE }
  : { channel: process.env.ARCADE_QA_CHROMIUM_CHANNEL || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] };
let browser;
try {
  browser = await (engine === "webkit" ? webkit : chromium).launch(launchConfig);
  for (const [width, height, frameWidth, frameHeight] of [[390, 844, 370, 580], [844, 390, 410, 225]]) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
    const page = await context.newPage();
    const errors = [];
    const network = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("websocket", socket => network.push(socket.url()));
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.hostname === "fonts.googleapis.com") return route.fulfill({ contentType: "text/css", body: "" });
      if ([ "/_vercel/insights/script.js", "/_vercel/speed-insights/script.js" ].includes(url.pathname)) {
        return route.fulfill({ contentType: "application/javascript", body: "" });
      }
      if (url.origin === base) return route.continue();
      network.push(url.href);
      return route.fulfill({ status: 204 });
    });
    try {
      const search = width === 390 ? "?mode=arcade" : "?embed=1&amp;mode=arcade";
      await page.setContent(`<meta name="viewport" content="width=device-width,initial-scale=1"><iframe title="Arcade test" allow="autoplay; gamepad" sandbox="allow-scripts allow-same-origin allow-pointer-lock" src="${base}/${search}" style="border:0;width:${frameWidth}px;height:${frameHeight}px"></iframe>`);
      const game = page.frameLocator("iframe");
      const launch = game.getByRole("button", { name: "Play solo" });
      await launch.waitFor({ timeout: 30000 });
      assert.equal(await game.locator("#btn-play-online, #wc-btn").count(), 0);
      assert.equal(await game.locator(".ob-hud-root").isVisible(), false, "the match waits for a gesture");
      const decline = game.getByRole("button", { name: "Decline" });
      if (await decline.isVisible()) await decline.tap();
      await launch.tap();
      await game.locator(".ob-hud-root").waitFor();
      await game.locator("#hud-score-wrap").waitFor();
      await game.locator("#hud-round-timer").waitFor();
      assert.equal(await game.locator("#hud-tutorial").isVisible(), false);
      assert.equal(await game.locator("#hud-intro").isVisible(), false);
      assert.equal(await game.locator("#hud-destination .ob-marker__label").isVisible(), false);
      assert.equal(await game.locator("#hud-cue .ob-marker__label").isVisible(), false);
      const move = game.locator(".mob-joystick-zone");
      const jump = game.locator(".mob-btn-jump");
      const fire = game.locator(".mob-btn-fire");
      await Promise.all([move.waitFor(), jump.waitFor(), fire.waitFor()]);
      const j = await jump.boundingBox(), f = await fire.boundingBox(), m = await move.boundingBox();
      assert.ok(j.width >= 44 && f.width >= 44, "the touch actions remain at least 44px");
      assert.ok(j.y + j.height <= f.y && m.x + m.width < f.x, "touch actions do not overlap");
      const help = game.getByRole("button", { name: /Instructions/ });
      const settings = game.getByRole("button", { name: "Settings", exact: true });
      const helpBox = await help.boundingBox(), settingsBox = await settings.boundingBox();
      const scoreBox = await game.locator(".ob-score-pill").boundingBox();
      assert.ok(helpBox.x + helpBox.width <= scoreBox.x && scoreBox.x + scoreBox.width <= settingsBox.x, "help, score, and settings do not overlap");
      if (output) await page.screenshot({ path: resolve(output, `orbital-arcade-${engine}-${width}x${height}.png`) });
      await fire.tap({ trial: true });
      await help.tap();
      await game.getByRole("dialog", { name: "Instructions" }).waitFor();
      await game.getByRole("button", { name: /Close/ }).tap();
      await settings.tap();
      await game.getByRole("button", { name: "Resume Match", exact: true }).waitFor();
      const persistent = await game.locator("body").evaluate(() => { try { return Object.keys(localStorage).filter(key => key.startsWith("orbital_first_") || key === "orbital_visual_intro_v1"); } catch { return []; } });
      assert.deepEqual(persistent, [], "arcade never changes ordinary tutorial progress");
      assert.deepEqual(network, [], "local arcade does not wake or contact a backend");
      assert.deepEqual(errors, []);
      console.log(`${engine} ${width}x${height} iframe ${frameWidth}x${frameHeight}: arcade mode passed`);
    } finally {
      await context.close();
    }
  }

  // Normal and older embed URLs continue to render the original welcome and menu.
  const normal = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await normal.route("**/*", route => new URL(route.request().url()).origin === base ? route.continue() : route.fulfill({ status: 204 }));
  await normal.goto(base + "/");
  await normal.locator("#wc-btn").waitFor();
  assert.equal(await normal.locator("#arcade-menu").count(), 0);
  await normal.goto(base + "/?embed=1");
  await normal.locator("#btn-play-solo").waitFor();
  await normal.locator("#btn-play-tutorial").waitFor();
  assert.equal(await normal.locator("#arcade-menu").count(), 0);
  console.log(`${engine}: normal welcome and embed-only menu still work`);
} finally {
  try { await browser?.close(); }
  finally { await server.close(); }
}
