![Orbital Breach](client/public/assets/marketing/orbital-breach-banner.png)

# Orbital Breach

<!-- deployment-links:begin -->
[![Open Production](https://img.shields.io/badge/Production-111827?style=for-the-badge&logo=vercel)](https://orbital-breach.vercel.app/) [![Open Staging](https://img.shields.io/badge/Staging-2563eb?style=for-the-badge&logo=vercel)](https://orbital-breach-git-staging-dotanvgs-projects.vercel.app/)

Staging requires authorized Vercel access.

Also playable on: [![Play on itch.io](https://img.shields.io/badge/itch.io-FA5C5C?style=flat-square&logo=itchdotio&logoColor=white)](https://dotanv.itch.io/orbital-breach) [![Play on Kamario](https://img.shields.io/badge/Kamario-6D28D9?style=flat-square)](https://kamario.games/play/orbital-breach/)
<!-- deployment-links:end -->

**Vibe Jam 2026 submission.** A zero-gravity team shooter about freezing the enemy squad, slingshotting through a debris arena, and physically breaching the opposing portal before they recover their formation.

[Play Orbital Breach](https://orbital-breach.vercel.app) | [Itch.io](https://dotanv.itch.io) | [Source](https://github.com/DotanVG/Orbital-Breach)

Cabinet embeds can opt into the compact local solo launcher with `?mode=arcade`. Regular links and `?embed=1` retain the full game menu. The arcade launcher starts a local bot match only when the player presses **Play solo**.

Orbital Breach runs in the browser with no account or install. The game supports solo bot matches, online multiplayer rooms, mobile touch controls, Vibe Jam portal handoff, and post-match debrief stats.

## The Match

Two teams, **Team Cyan** and **Team Magenta**, spawn in opposite breach rooms around a zero-G arena. Each round begins from gravity, then players jump, grab rails, charge a launch, and drift through the arena.

The freeze pistol disables enemies for the rest of the round. Limb hits matter: a damaged right arm blocks firing, damaged legs reduce launch power, and a full freeze strands the pilot. A round is won in one of two independent ways:

- **Breach** — a non-frozen player crosses into the enemy breach room through the open portal volume.
- **Full freeze** — every member of the enemy team is frozen at the same time.

Portal doors open at the start of every round, so the breach path is live from the first second — freezing the enemy team is not a prerequisite for breaching, it is its own win condition. Matches are first team to 5 round wins. Rounds have a 120-second hard cap and the online server runs authoritative match state at 20 Hz.

## Playlists

Solo and online share the same team sizes, with mode-specific labels in the UI:

| Team size | Online playlist | Solo menu label | Players |
| --- | --- | --- | --- |
| 1v1 | 1v1 Duel | 1v1 Skirmish | 2 |
| 2v2 | 2v2 Duos | 2v2 Duos | 4 |
| 5v5 | 5v5 Squads | 5v5 Squad Clash | 10 |
| 10v10 | 10v10 Rush | 10v10 Arena Rush | 20 |
| 20v20 | 20v20 War | 20v20 Zero-G War | 40 |

Solo fills every empty seat with AI pilots. Online rooms can be played human-only or filled with bots from the lobby.

## Multiplayer

The main menu has two online entry points:

- **Join Online** starts quick matchmaking with a standard `orbital_lobby` room.
- **Rooms & Invites** opens the server browser for public custom rooms, private/public room creation, invite detection, and direct joins.

Room creation supports:

- Public or private visibility.
- Custom room names up to 24 characters.
- Max player caps derived from the playlist sizes: 2, 4, 10, 20, or 40.
- Shareable invite URLs using the `roomId` query parameter.
- Copy/share buttons and a QR code for joining the exact room.

The online lobby shows:

- Current phase: `Lobby Open`, `Ready Check`, `Round Live`, or `Round Complete`.
- Room name, room id, playlist, round number, and score.
- Team Cyan and Team Magenta rosters with friendly/hostile labels.
- Human and bot seats, ready state, disconnected state, and your own pilot highlight.
- Controls for **Ready Check**, **Move To Cyan/Magenta**, **Fill Lobby**, **Humans Only**, **Settings**, and **Main Menu**.

The countdown starts when each connected human is ready and both teams are filled. Bots can fill open seats immediately, and a later human join reclaims a bot seat instead of overfilling the lobby.

## Controls

| Input | Action |
| --- | --- |
| Mouse | Look around |
| WASD | Walk inside breach rooms |
| E | Grab or release a rail |
| Space | Jump in breach rooms |
| Hold Space while grabbing | Charge launch |
| Mouse movement while charging | Aim launch power |
| Left mouse button | Fire freeze pistol |
| V | Toggle first-person / third-person view |
| B | Hold selfie / look-back view |
| Tab | Hold combat roster / scoreboard |
| Esc | Session menu / release cursor |
| H | Help overlay |

On touch devices, Orbital Breach swaps in mobile controls: a movement joystick in gravity, a look area in zero-G, GRAB, JUMP/LAUNCH, FIRE, and a 1ST/3RD camera toggle.

## Player-Facing Features

- Tutorial mode: an empty arena, bots off, and first-flight guidance.
- Main menu call signs with profanity filtering and local persistence.
- Zero-G rail launch movement with power meter and hit-zone penalties.
- Third-person camera with wall clipping protection.
- Tab scoreboard with team rosters, bot badges, frozen status, and ping columns online.
- Session menu with settings, credits, and safe online exit flows.
- Post-match debrief with final score, pilot stats, and awards.
- Winning-team victory dance animation at match end.
- Credits screen and external project links.
- Vibe Jam portal integration at `https://vibej.am/portal/2026`, including return portals for portal arrivals.

Debrief awards are generated from match stats:

- **Portal Ace** for the top breach scorer.
- **Deep Freeze** for the top freeze scorer.
- **Iron Pilot** for a human pilot who avoids being frozen.
- **Moon Walker** for the most travel distance.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Renderer | Three.js 0.187 |
| Client | TypeScript 5.9, Vite 7.1 |
| Multiplayer | `@colyseus/sdk` 0.17, `@colyseus/core` 0.17, `@colyseus/ws-transport` 0.17 |
| Server | Node.js runtime, Express 5.2, TypeScript 5.9 |
| Testing | Vitest suite in `tests/` plus the manual smoke checklist in `docs/TESTING.md` |
| Frontend hosting | Vercel |
| Backend hosting | Render |
| Analytics | Vercel Web Analytics and Speed Insights |

## Local Development

Prerequisites: Node 22.x (see .nvmrc) and npm.

Install dependencies:

```bash
npm install
npm install --prefix client
npm install --prefix server
```

Run the server and client in separate terminals:

```bash
# terminal 1
npm run dev --prefix server

# terminal 2
npm run dev --prefix client
```

Open [http://localhost:5173](http://localhost:5173). In development, the Vite server proxies `/matchmake` and `/ws` to the Colyseus server on `localhost:2567`.

Useful commands:

```bash
# test suite — run from the repo root after `npm install`
npm test

# client build + typecheck
npm run build --prefix client

# server build
npm run build --prefix server
```

Production online multiplayer requires `VITE_COLYSEUS_ENDPOINT` on the client. The server accepts `PORT`, `CLIENT_ORIGIN`, `PUBLIC_ADDRESS`, `NODE_ENV`, and `TRUST_PROXY_HOPS` (proxy hops for `req.ip`; unset means 1 in production and 0 in development). On Render the limiters key on `CF-Connecting-IP` when a hop is trusted.

## Development Tooling

### DEV collider debugging

- `[` toggles body boxes, hit zones and grab reach; `]` toggles the pose collider editor.
- `\` toggles the exposed 12 cm of grab bars for palm close-ups, retaining the shaft. Grip points and collision stay fixed. QA can call `debugOverlays.setBarGrabTipsVisible(false)` (or `true` to restore); the key and visibility mutations are guarded by `import.meta.env.DEV` and inactive in production.

This repo uses an AI-assisted workflow driven by [Symphony](https://github.com/openai/symphony), [Claude Code](https://docs.anthropic.com/claude-code), and Codex-compatible repo-local skills.

| File / Dir | Purpose |
| --- | --- |
| `WORKFLOW.md` | Symphony orchestration prompt and execution contract: tracker state routing, kickoff steps, validation expectations, PR handoff, and the `origin/staging` sync rules used by the orchestrator |
| `.claude/settings.json` | Shared Claude project settings, plugin wiring, and hooks |
| `.claude/hooks/` | Repository guardrails such as post-edit validation and git-operation safety checks |
| `.claude/skills/` | Repo-local Claude Code skills, including the canonical Graphify runbook |
| `.agents/skills/` | Codex repo-local skills; the Graphify adapter points to the canonical runbook without claiming cross-platform discovery |
| `.codex/hooks.json` | Optional Codex lifecycle hook that announces an existing local graph without building one |
| `.worktreeinclude` | Local-only Claude/Codex files copied into new worktrees when they exist locally |
| `CLAUDE.md` | Project memory: branch strategy, architecture invariants, and testing expectations |

Merge strategy follows the repo's documented branch flow: feature work targets `staging` first, and `staging` is promoted to `main` with a fast-forward sync after validation. The orchestration workflow always rebases or fast-forwards against `origin/staging` before active work.

The combination of Linear (issue tracking) + Symphony (orchestration) + Claude/Codex skills (implementation and verification) lets you assign tasks from any machine and have agents pick them up, branch, implement, and open PRs without a separate local planning layer.

### Knowledge Graph

Graphify is optional, local-only development tooling that turns source
relationships into a clustered JSON graph, an interactive HTML view and an
audit report. Install the verified `graphifyy` distribution (its command and
module are both named `graphify`):

```bash
uv tool install "graphifyy==0.9.30"
```

The same commands work in PowerShell and Bash:

```bash
# Full, source-focused rebuild (backs up an existing graph first)
node scripts/graphify.mjs build

# Incremental update after material structural changes
node scripts/graphify.mjs update

# Intentional bounded query
node scripts/graphify.mjs query "Which files must change when the shared multiplayer protocol changes?"

# Shortest path, node explanation and freshness/integration checks
node scripts/graphify.mjs path "InputManager" "ProjectileSystem"
node scripts/graphify.mjs explain "NetClient"
node scripts/graphify.mjs status
node scripts/graphify.mjs check
```

Equivalent npm aliases live in the tracked client package, for example
`npm run graph:build --prefix client` and
`npm run graph:query --prefix client -- "<question>"`. Graphify is not a client
dependency and is never included in the shipped bundle.

When an authenticated Claude Code CLI is available, builds use deterministic
AST extraction for code and semantic extraction for useful documentation.
Otherwise they fall back safely to code-only extraction; artwork, audio and
video are excluded by `.graphifyignore`. Generated files stay under
`graphify-out/` and are gitignored because they are machine-local, potentially
large and tied to a particular checkout state.

Claude Code discovers `.claude/skills/graphify/SKILL.md`; Codex discovers the
adapter at `.agents/skills/graphify/SKILL.md`; Symphony receives the policy
directly from `WORKFLOW.md`. Claude Code and Codex each have a lightweight
session hook that only announces a graph that already exists. Codex project
hooks activate only in trusted checkouts; `AGENTS.md` remains authoritative
when hooks are unavailable or disabled. For unfamiliar architecture, debugging,
cross-cutting or likely multi-file tasks, agents prefer a bounded graph query,
then open and verify source. They skip Graphify for clearly isolated edits, and
a missing graph never blocks work.

Run `node scripts/graphify.mjs status` to compare the graph's recorded commit
with `HEAD`, notice relevant working-tree changes and check Graphify's pending
semantic-update marker. Update after structural changes and perform a full
rebuild after a major refactor.

## Repository Map

- `client/src/game/` contains the runtime shell: `gameApp.ts`, round flow, projectile handling, portal handoff, overlays, and debrief routing.
- `client/src/match/` contains solo authority, online reconciliation, roster shaping, bots, and match adapters.
- `client/src/player/` contains local-player movement, animation, combat, spawn helpers, and third-person presentation.
- `client/src/arena/` contains procedural arena layout, breach-room queries, portal barriers, and obstacle collision helpers.
- `client/src/render/` contains the Three.js scene manager, HUD renderers, materials, and player-facing overlays.
- `client/src/ui/` contains the DOM UI stack: menu, room browser, multiplayer lobby, mobile controls, session menu, credits, instructions, and debrief.
- `client/src/net/` contains Colyseus client wiring, endpoint resolution, room-directory polling, reconciliation helpers, and backend wake-up support.
- `client/src/audio/` and `client/src/analytics/` contain sound playback and Vercel analytics wrappers.
- `server/src/colyseus/` contains the production multiplayer runtime: authoritative room lifecycle, state schema, damage handling, and room directory.
- `server/src/index.ts` bootstraps Express, Colyseus transport, CORS/security middleware, and the `/health`, `/wake`, and `/rooms` endpoints.
- `shared/` contains match constants, arena generation, multiplayer contracts, profanity filtering, hit logic, and shared schemas reused by client and server.
- `docs/` contains the long-form architecture and testing references used to keep README detail concise.
- `tests/` contains the Vitest coverage for gameplay rules, arena generation, online reconciliation, UI helpers, portal placement, analytics, debrief stats, and regressions.
- `.claude/`, `CLAUDE.md`, `WORKFLOW.md`, and `.worktreeinclude` contain the repo-local AI workflow configuration.

## Current Codebase Coverage

- Online drops reserve the same player and room for 20 seconds. Token-based reconnection retries with bounded exponential backoff, displays recovery/failure status, and closes the socket on return to the menu. After recovery fails, Retry rejoins by room ID. Disconnected reserved players cannot start or continue a lobby countdown; reconnecting restores their readiness.

Shipped and implemented:

- Page-load CI smoke checks the production build in headless Chromium on desktop and iPhone landscape, including direct welcome and embedded menu entry. Both console errors and uncaught page errors fail the check; unexpected external requests fail rather than being silently blocked. The broken third-party Vibe Jam badge script is removed; arena portals remain available.

- Projectile damage uses exact body/helmet triangle first contact. Four-triangle flat bone-local BVHs retain tight per-node runtime deformation certificates; the loose whole-bone hit pad is removed. Far projectile misses keep the checked all-rotation actor envelope and skip hierarchy signatures/live pose AABBs. Near queries carry the closest contact across trees, use tight per-tree world rejects with lazy axis bounds, and refine roots in entry order before preparing their skin/inverse palettes and bone-space rays. Reusable candidate flags deduplicate triangles. Integer root-sort results avoid fractional comparator allocations. Actual asset clips are sampled on a detached rig at load (4 Hz, per-node displacement plus margin); analytically rigid nodes record a sampled pad, but it is only counted for diagnostics (sampledPadNodeCount); their candidate bounds use the exact rigid bind box, so sampled pads do not change candidate selection. Blended nodes keep runtime certificates. Exceptional transforms and hierarchy changes retain fallback invalidation. Only candidate vertices are CPU-skinned, with original mesh/triangle tie ordering. Head damage, helmets and zone mapping are unchanged. The online server validates reported zones and plausibility without loading or skinning meshes.

- Browser-playable zero-G FPS with solo bot matches and Colyseus-backed online multiplayer.
- Quick match, room browser, private/public room creation, invite URLs, native share, and QR joins.
- Transport failures before a match trigger up to eight reconnect attempts with jittered exponential backoff (30 second cap). Mid-match drops get one attempt with a five-second deadline. Connection lost offers Retry and Back to menu; server/join rejections fail fast, successful retries clear invite URLs, and the status chip leaves space for phone HUD/menu controls. Rejoins target the same room with no seat reservation.
- Matchmaking gateway failures (HTTP 502/503/504) use that retry budget. Recoverable room message errors keep the current session; known fatal session errors still disconnect. Reconnect browser QA uses stable test IDs and button roles.
- Mobile touch controls, embed support for itch.io, and Vibe Jam portal handoff/return flow.
- Entering the game never requests motion or orientation permission. Mobile gameplay uses the existing touch controls.
- Local-player frame math reuses Vector3/Quaternion/Euler scratch objects; regression tests cover allocations and the previous facing/grip results. Pointer-lock helpers tolerate missing APIs, legacy void results, and rejected promises.
- Bar holds place only the left palm outside the bar surface (0-3 cm gap), with a reclined torso keeping the head and helmet clear; the right hand retains the aiming pistol. A bar-aligned frame supports vertical and diagonal bars while preserving the preferred up direction. CPU-skinned body/helmet tests guard mesh clearance, left-palm contact, right-hand clearance and fitted hang colliders. Attached poses test the actual diamond faces before rejecting an inset-box corner contact, so the first Grab/E press works on edge rails. Repeated presses cannot detach or queue a regrab; mobile shows GRABBED until launch. Solo bots move onto the rail in the frame they grab, so the same check cannot drop a legal grab. Solid-world obstructions still release the hold.
- Responsive main menu: tablet and phone mode grids, wrapping utilities, scrollable secondary actions, and an initially visible solo launcher on short landscape screens. Built-app headless QA covers ten phone/tablet/desktop viewports.
- Visual first-flight onboarding: rail/launch/freeze/gate highlights, named gate and rail distance markers, a brief dismissible intro, and a small team-colored `?` Instructions button (44px, labelled for screen readers; `H`, close with `H`/`Esc`). Reduced motion keeps highlights static; completed actions are remembered across rounds and the completed guide across visits.
- Gate/rail markers and control hints stay visible throughout onboarding, Tutorial replay, and the first full match. Later normal matches show four seconds of guidance, two short attention pulses, then a 1.25-second ease-out fade; reduced motion skips the pulses. Full-match completion uses the guarded local onboarding store and survives revisits.
- Tutorial cards, prompts, damage pills and gate/rail markers move to the nearest free spot around the touch controls, joystick, `?` and Menu buttons at any screen size; when a tiny screen has no room, the least urgent hint hides. `npm run test:touch-overlap` checks nine sizes in CI.
- Replay the entire guide and intro from **Tutorial** on the main menu (during a match: `Esc` → **Main Menu** → **Tutorial**; if Instructions is open, close it first). This resets onboarding and starts the existing empty arena with bots off. Instructions stay closed by default; the ordinary intro appears only once per browser origin.
- Closing Instructions blurs its controls; Space cannot activate the launcher (use `H`, pointer, or Enter). H is ignored in menus, lobbies, match-end celebrations, and debriefs without changing input state.
- Post-match debrief stats, awards, credits, analytics, and Speed Insights instrumentation.
- A local victory stage keeps the winning team's dance and camera running beneath interactive statistics without ticking combat. It keeps the winner's pose: breach and aiming/held wins dance on the spot (held pilots keep their left hand on a rail), and floating wins keep drifting inside a small presentation room. Wide screens show the dancer beside a slightly transparent results panel; portrait screens put the dancer above the results. Reduced motion holds the pose and camera still.
- Normal visits open on the original full-screen art and **Click to BREACH** button before the main menu; embed and portal visits skip it. Audio unlocks on a user gesture, and automatic fullscreen entry is limited to the welcome click when enabled. Title, description, Open Graph, and VideoGame/WebApplication JSON-LD stay in the document head, with no SEO body text or separate landing page.
- AI bot fill, ready checks, stale-player seat cleanup, and authoritative round/match scoring.
- Multiplayer server payload validation, WebSocket origin checks, a 200-frame/second client cap, and loopback adversarial tests for malformed traffic and disconnect cleanup.
- GitHub Actions typechecks the client and server and runs the Vitest suite on push and pull request. Lobby messages and `/matchmake` are rate-limited (240 requests per minute per client IP, draft-8 `RateLimit` headers). On Render the key is Cloudflare's `CF-Connecting-IP`, because one trusted `X-Forwarded-For` hop is the rotating edge address. The enforced content security policy frames the game for this origin and itch embedders.
- Damage tests use first contact with the current CPU-skinned body and helmet triangles, classified by dominant bone and stable triangle seams. No enclosing sphere or nearest-part fallback can turn empty space into a hit. Existing freeze/limb effects remain; measured exposure shares prioritize mesh accuracy over balance targets.
- World collision uses a shared six-part head/torso/limb compound fitted to CPU-skinned swim, hold and freeze poses. Oriented part tests leave empty envelope corners clear; wall/portal supports come from the compound. A swept compound AABB permits one step in clear space and skips complete fine intervals before possible contact; potential contacts retain smallest-part spacing, with bounds and SAT supports reused during translation. Per-part maximum-speed tests cover zero-thickness walls (arena clamp and SAT) and the thinnest real inset obstacle (2.8 m). The DEV collision overlay shows the physical parts separately from damage zones. Client prediction, server bots and stale actors share wall/portal/obstacle contacts and bounded-displacement substeps, including launch clearance. Spawn feet rest on the breach floor.
- The swimming box uses asymmetric sampled supports to close the pistol-side wall gap, with at most 3 cm of swinging limb graze. CPU-skinned face-contact tests cover the full swim cycle and freeze transitions, exact obstacle separation, and thin-wall parity at maximum speed. The frozen box encloses upright, swimming and hanging crossfades only for the 0.16 s death crossfade; the crossfade then lands exactly on its end at any frame rate, so every freeze holds one pose, and physics switches to a held-pose box (body + helmet, 1 mm padding) so a frozen body touches walls instead of stopping 12-30 cm short (DOT-124).
- Damage surfaces follow live animation, recoil, helmet geometry and frozen transitions. Shared segment/triangle math is engine independent; online damage still uses the existing client-reported zone contract, with server validation and consequences unchanged. Actor separation follows the rotated body centre. F1 model laterality and L1 yaw fallback remain guarded.
- DEV `[` shows the green compound world boxes, coloured current damage triangles and a faint yellow 3 m grab reach; `]` edits the legacy diagnostic pose table (not runtime damage geometry); `\` hides exposed bar tips for palm inspection. The 377-orientation guard also checks independent GLB joint/mesh projections and grip alignment.


Pending or transitional:

- `client/src/combat.ts` still carries a TODO to route firing through an active-weapon abstraction instead of the current fixed freeze-pistol path.

## Credits

Audio by **Noam Ouzana**: main theme, hit SFX, laser shots, and countdown audio.
[soundcloud.com/ouzana](https://soundcloud.com/ouzana)

3D assets by **Quaternius**:

- Animated Alien: `Alien.glb` and `Alien_Helmet.glb` for player and bot character rigs.
  [quaternius.com/packs/animatedalien.html](https://quaternius.com/packs/animatedalien.html)
- Sci-Fi Gun Pack: `Ray Gun.glb` for the first-person and third-person freeze pistol.
  [quaternius.com/packs/scifigun.html](https://quaternius.com/packs/scifigun.html)

## More Docs

Headless page-load smoke (Node 22+, after installing root and client dependencies):

```powershell
& node_modules/.bin/playwright.cmd install chromium
npm.cmd run build --prefix client
npm.cmd run test:page-load
```

CI runs the same smoke after the client production build and installs Chromium
with its Linux dependencies. The check serves `client/dist` on a free loopback
port and closes its browser and server on success or failure. It requires the
welcome button or solo menu button to become visible, then checks for zero console
errors and zero `pageerror` events through a one-second settling period. Only
Vercel's two hosted analytics loaders and Google Fonts CSS are stubbed; other
external requests fail the check. This does not verify hosted analytics, remote
fonts, deployment headers, real iOS Safari, or gameplay.

Headless menu QA (Node 22+, after installing client dependencies):

```powershell
# <qa-dir>: any folder outside the repo for Playwright and its browser downloads.
# <artifact-dir>: where screenshots and results are written.
npm install --prefix <qa-dir> playwright
$env:NODE_PATH = '<qa-dir>\node_modules'
$env:PLAYWRIGHT_BROWSERS_PATH = '<qa-dir>\browsers'
& <qa-dir>\node_modules\.bin\playwright.cmd install webkit chromium
npm run build --prefix client
node scripts/qa/menu-responsive.mjs --out <artifact-dir>
```

The script resolves Playwright from the repo or `NODE_PATH`, serves only the built
app on a free loopback port, and closes its headless browser and preview server.
It prefers WebKit device descriptors with exact viewport overrides and reports
Chromium fallback if WebKit cannot run the build. JSON/Markdown results include
document, body and menu overflow, initial solo visibility, button bounds,
scroll reachability, center hit tests, text bounds and 40px touch targets.
Viewport PNGs capture the initial menu; secondary controls may require vertical
scrolling. On viewports wider than 960px the footer (`.ob-bottombar`) must also stay
`position: fixed` and fully inside the viewport. Any failed check exits nonzero. Use `--dist <directory>` to check an
existing build (including a baseline). Google Fonts must be reachable; backend,
analytics and external widgets are blocked. Emulation does not verify real Safari.

- [Architecture](docs/ARCHITECTURE.md)
- [Testing](docs/TESTING.md)
