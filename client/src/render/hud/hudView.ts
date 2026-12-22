/**
 * Static DOM structure for the in-game HUD. Mutable nodes are addressed by
 * `id`, while the overall look is driven by a single injected stylesheet so
 * the menu, tutorial, scoreboard, and combat HUD share the same token set.
 */
const HUD_MARKUP = `
  <div id="hud-score-wrap" class="ob-score-cluster" data-testid="hud-score">
    <div class="ob-score-pill">
      <div id="hud-score-team0" class="ob-team-orb ob-team-orb--cyan"></div>
      <div id="hud-score" class="ob-score-value">0 - 0</div>
      <div id="hud-score-team1" class="ob-team-orb ob-team-orb--magenta"></div>
    </div>

    <div id="hud-round-timer" class="ob-round-timer">02:00</div>
  </div>

  <div id="hud-countdown" class="ob-countdown">10</div>
  <div id="hud-crosshair" class="ob-crosshair"></div>

  <div id="hud-grab" class="ob-prompt ob-prompt--grab">[E] GRAB BAR</div>

  <div id="hud-power-wrap" class="ob-power-wrap">
    <div class="ob-power-track">
      <div id="hud-power-bar" class="ob-power-bar"></div>
    </div>
    <div id="hud-power-label" class="ob-power-label">POWER 0%</div>
  </div>

  <div id="hud-damage" class="ob-damage-panel"></div>

  <div id="hud-destination" class="ob-marker ob-marker--gate">
    <div class="ob-marker__reticle" aria-hidden="true">◇</div>
    <div class="ob-marker__label"><span></span><b></b></div>
  </div>
  <div id="hud-cue" class="ob-marker ob-marker--grab">
    <div class="ob-marker__reticle" aria-hidden="true">⊙</div>
    <div class="ob-marker__label"><span></span><b></b></div>
  </div>

  <div id="hud-intro" class="ob-intro" role="status">
    <strong>FIRST FLIGHT</strong><span>Grab → Launch → Freeze / Breach</span>
    <button id="hud-intro-close" type="button" aria-label="Dismiss flight intro">×</button>
  </div>
  <button id="hud-help-toggle" class="ob-help-toggle" type="button" aria-label="Instructions" title="Instructions (H)" aria-controls="hud-help" aria-expanded="false" aria-keyshortcuts="H">?</button>

  <div id="hud-tutorial" class="ob-tutorial" role="status" data-testid="hud-tutorial">
    <div id="hud-tutorial-step" class="ob-tutorial__eyebrow">FIRST FLIGHT 1/4</div>
    <div id="hud-tutorial-title" class="ob-tutorial__title"></div>
    <div id="hud-tutorial-progress" class="ob-flight-progress" aria-label="Flight objectives">
      <span aria-label="Grab">⊙</span><span aria-label="Launch">↗</span><span aria-label="Fire">❄</span><span aria-label="Breach">◇</span>
    </div>
  </div>

  <div id="hud-round-end" class="ob-round-end"></div>
  <div id="hud-tab" class="ob-scoreboard-overlay" data-testid="scoreboard"></div>

  <div id="hud-help" class="ob-help-overlay" role="dialog" aria-modal="true" aria-labelledby="hud-help-title" aria-hidden="true">
    <div class="ob-help-panel">
      <div class="ob-help-header">
        <div id="hud-help-title" class="ob-help-title">Instructions</div>
        <button id="hud-help-close" class="ob-help-close" type="button">Close [H]</button>
      </div>
      <div id="hud-tutorial-body" class="ob-tutorial__body"></div>
      <div class="ob-help-grid">
        <div class="ob-help-mobile">
          <div class="ob-help-row"><span class="ob-help-key">Touch / Joystick</span><span class="ob-help-desc">Look / walk in the breach room</span></div>
          <div class="ob-help-row"><span class="ob-help-key">GRAB</span><span class="ob-help-desc">Hold a nearby rail</span></div>
          <div class="ob-help-row"><span class="ob-help-key">LAUNCH</span><span class="ob-help-desc">Hold, drag down, release</span></div>
          <div class="ob-help-row"><span class="ob-help-key">FIRE</span><span class="ob-help-desc">Freeze shot</span></div>
        </div>
        <div class="ob-help-desktop">
        <div class="ob-help-row"><span class="ob-help-key">WASD / Joystick</span><span class="ob-help-desc">Walk in the breach room</span></div>
        <div class="ob-help-row"><span class="ob-help-key">LMB / FIRE</span><span class="ob-help-desc">Freeze shot</span></div>
        <div class="ob-help-row"><span class="ob-help-key">E / GRAB</span><span class="ob-help-desc">Grab bar</span></div>
        <div class="ob-help-row"><span class="ob-help-key">Space + Mouse ↕</span><span class="ob-help-desc">Aim launch power</span></div>
        <div class="ob-help-row"><span class="ob-help-key">Space release</span><span class="ob-help-desc">Slingshot into zero-G</span></div>
        <div class="ob-help-row"><span class="ob-help-key">Tab</span><span class="ob-help-desc">Scoreboard</span></div>
        <div class="ob-help-row"><span class="ob-help-key">Esc</span><span class="ob-help-desc">Session menu</span></div>
        <div class="ob-help-row"><span class="ob-help-key">V</span><span class="ob-help-desc">Third-person toggle</span></div>
        </div>
        <div class="ob-help-row ob-help-row--goal">Breach the enemy gate OR freeze every enemy to score. First to 5 wins.</div>
      </div>
    </div>
  </div>
`;

const HUD_CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;1,300&family=JetBrains+Mono:wght@300;400;500&display=swap');

  .ob-hud-root {
    --hud-cyan: oklch(0.82 0.15 210);
    --hud-cyan-soft: oklch(0.82 0.15 210 / 0.14);
    --hud-magenta: oklch(0.72 0.25 330);
    --hud-magenta-soft: oklch(0.72 0.25 330 / 0.22);
    --hud-team: var(--hud-cyan);
    --hud-team-soft: var(--hud-cyan-soft);
    --hud-team-glow: oklch(0.82 0.15 210 / 0.38);
    --hud-text: #e8ecf4;
    --hud-muted: #9aa5b8;
    --hud-panel: rgba(7, 10, 18, 0.9);
    --hud-panel-strong: rgba(7, 10, 18, 0.92);
    --hud-panel-border: rgba(210, 220, 240, 0.16);
    --hud-shadow: 0 18px 44px rgba(0, 0, 0, 0.34);
    position: fixed;
    z-index: 210;
    inset: 0;
    display: none;
    pointer-events: none;
    user-select: none;
    color: var(--hud-text);
    font-family: "Cormorant Garamond", serif;
  }

  .ob-hud-root * {
    box-sizing: border-box;
  }

  .ob-hud-root--cyan {
    --hud-team: var(--hud-cyan);
    --hud-team-soft: var(--hud-cyan-soft);
    --hud-team-glow: oklch(0.82 0.15 210 / 0.38);
  }

  .ob-hud-root--magenta {
    --hud-team: var(--hud-magenta);
    --hud-team-soft: var(--hud-magenta-soft);
    --hud-team-glow: oklch(0.72 0.25 330 / 0.42);
  }

  .ob-score-cluster {
    position: absolute;
    left: 50%;
    top: 18px;
    transform: translateX(-50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
  }

  .ob-score-pill,
  .ob-round-timer,
  .ob-prompt,
  .ob-power-wrap,
  .ob-damage-panel,
  .ob-tutorial,
  .ob-scoreboard-overlay {
    background:
      linear-gradient(135deg, rgba(116, 245, 255, 0.07), rgba(255, 130, 239, 0.05)),
      var(--hud-panel);
    border: 1px solid var(--hud-panel-border);
    box-shadow: var(--hud-shadow);
    backdrop-filter: blur(12px);
  }

  .ob-score-pill {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 11px 18px;
    border-radius: 999px;
  }

  .ob-team-orb {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 1px solid rgba(255, 255, 255, 0.6);
  }

  .ob-team-orb--cyan {
    background: radial-gradient(circle, rgba(203, 255, 255, 1) 0%, rgba(116, 245, 255, 0.96) 34%, rgba(116, 245, 255, 0.24) 72%, rgba(116, 245, 255, 0) 100%);
    box-shadow: 0 0 18px rgba(116, 245, 255, 0.75);
  }

  .ob-team-orb--magenta {
    background: radial-gradient(circle, rgba(255, 226, 252, 1) 0%, rgba(255, 130, 239, 0.95) 34%, rgba(255, 130, 239, 0.22) 72%, rgba(255, 130, 239, 0) 100%);
    box-shadow: 0 0 18px rgba(255, 130, 239, 0.68);
  }

  .ob-score-value {
    min-width: 112px;
    font-family: "Cormorant Garamond", serif;
    font-size: 26px;
    font-weight: 400;
    letter-spacing: 0.22em;
    text-align: center;
    text-transform: uppercase;
    text-shadow: 0 0 18px oklch(0.82 0.15 210 / 0.25);
  }

  .ob-round-timer {
    display: none;
    padding: 7px 13px 6px;
    border-radius: 4px;
    color: #e8ecf4;
    font-family: "JetBrains Mono", monospace;
    font-size: 13px;
    letter-spacing: 0.18em;
    text-transform: uppercase;
  }

  .ob-countdown {
    display: none;
    position: absolute;
    left: 50%;
    top: 38%;
    transform: translate(-50%, -50%);
    font-family: "Cormorant Garamond", serif;
    font-size: 92px;
    font-weight: 300;
    padding: 0 18px;
    border-radius: 18px;
    background: var(--hud-panel);
    letter-spacing: 0.08em;
    text-shadow: 0 0 40px oklch(0.82 0.15 210 / 0.9);
  }

  .ob-crosshair {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #ffffff;
    opacity: 0.85;
    box-shadow: 0 0 8px rgba(255, 255, 255, 0.3);
  }

  .ob-prompt {
    display: none;
    position: absolute;
    left: 50%;
    bottom: 27%;
    transform: translateX(-50%);
    padding: 10px 16px;
    border-radius: 999px;
    font-size: 15px;
    font-weight: 500;
    letter-spacing: 0.08em;
    text-align: center;
  }

  .ob-power-wrap {
    display: none;
    position: absolute;
    left: 50%;
    bottom: 20%;
    transform: translateX(-50%);
    width: min(280px, 72vw);
    padding: 11px 12px 10px;
    border-radius: 18px;
  }

  .ob-power-track {
    height: 12px;
    overflow: hidden;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.08);
  }

  .ob-power-bar {
    width: 0;
    height: 100%;
    border-radius: 999px;
    background: linear-gradient(90deg, rgba(116, 245, 255, 0.98), rgba(255, 223, 127, 0.92));
    box-shadow: 0 0 18px rgba(116, 245, 255, 0.3);
  }

  .ob-power-label {
    margin-top: 7px;
    color: var(--hud-team);
    font-family: "JetBrains Mono", monospace;
    font-size: 11px;
    letter-spacing: 0.12em;
    text-align: center;
    text-transform: uppercase;
    text-shadow: 0 0 8px var(--hud-team-glow);
  }

  .ob-damage-panel {
    position: absolute;
    left: 18px;
    bottom: 18px;
    display: none;
    flex-wrap: wrap;
    gap: 8px;
    width: min(360px, calc(100vw - 36px));
    padding: 12px;
    border-radius: 18px;
  }

  .ob-damage-pill {
    display: inline-flex;
    align-items: center;
    min-height: 32px;
    padding: 6px 10px;
    border-radius: 999px;
    font-family: "JetBrains Mono", monospace;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .ob-damage-pill--danger {
    color: #ffe1f0;
    background: rgba(255, 94, 165, 0.16);
    border: 1px solid rgba(255, 94, 165, 0.35);
  }

  .ob-damage-pill--warn {
    color: #ffe8cb;
    background: rgba(255, 170, 79, 0.14);
    border: 1px solid rgba(255, 170, 79, 0.28);
  }

  .ob-damage-pill--info {
    color: #ddfaff;
    background: rgba(116, 245, 255, 0.12);
    border: 1px solid rgba(116, 245, 255, 0.24);
  }

  .ob-tutorial {
    display: none;
    position: absolute;
    left: 18px;
    top: 120px;
    width: min(225px, calc(100vw - 36px));
    padding: 12px 15px;
    border-radius: 12px;
  }

  .ob-tutorial--cyan {
    border-color: rgba(116, 245, 255, 0.3);
    box-shadow:
      var(--hud-shadow),
      0 0 0 1px rgba(116, 245, 255, 0.08) inset;
  }

  .ob-tutorial--magenta {
    border-color: rgba(255, 130, 239, 0.34);
    box-shadow:
      var(--hud-shadow),
      0 0 0 1px rgba(255, 130, 239, 0.08) inset;
  }

  .ob-tutorial__eyebrow {
    color: var(--hud-team);
    font-family: "JetBrains Mono", monospace;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.18em;
    text-transform: uppercase;
  }

  .ob-tutorial__title {
    margin-top: 6px;
    color: var(--hud-team);
    font-family: "Cormorant Garamond", serif;
    font-size: 22px;
    font-weight: 400;
    letter-spacing: 0.06em;
  }

  .ob-tutorial__body {
    margin-bottom: 16px;
    color: var(--hud-text);
    font-family: "JetBrains Mono", monospace;
    font-size: 14px;
    line-height: 1.55;
    text-shadow: 0 0 10px var(--hud-team-glow);
  }

  .ob-round-end {
    display: none;
    position: absolute;
    inset: 0;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.18em;
    padding: 24px;
    background: linear-gradient(180deg, rgba(2, 8, 14, 0.38), rgba(2, 8, 14, 0.64));
    font-size: clamp(34px, 5vw, 56px);
    font-weight: 700;
    letter-spacing: 0.08em;
    text-align: center;
    text-transform: uppercase;
    text-shadow: 0 0 34px rgba(255, 255, 255, 0.28);
  }
  .ob-round-end__line {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.32em;
    padding: 0.12em 0.4em;
    border-radius: 4px;
    background: var(--hud-panel);
  }
  .ob-round-end__team--cyan {
    color: oklch(0.82 0.15 210);
    text-shadow: 0 0 34px oklch(0.82 0.15 210 / 0.5);
  }
  .ob-round-end__team--magenta {
    color: oklch(0.72 0.25 330);
    text-shadow: 0 0 34px oklch(0.72 0.25 330 / 0.5);
  }
  .ob-round-end__text,
  .ob-round-end__score {
    color: #e8ecf4;
  }

  .ob-scoreboard-overlay {
    display: none;
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: min(920px, 94vw);
    max-height: 80vh;
    overflow: auto;
    padding: 18px;
    border-radius: 28px;
    background:
      radial-gradient(circle at top, rgba(116, 245, 255, 0.12), rgba(116, 245, 255, 0) 34%),
      radial-gradient(circle at bottom right, rgba(255, 130, 239, 0.12), rgba(255, 130, 239, 0) 28%),
      var(--hud-panel-strong);
  }

  .ob-scoreboard {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .ob-scoreboard__meta {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    color: var(--hud-muted);
    font-family: "JetBrains Mono", monospace;
    font-size: 11px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  .ob-scoreboard__grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
  }

  .ob-scoreboard__panel {
    border-radius: 22px;
    border: 1px solid rgba(255, 255, 255, 0.08);
    background: rgba(255, 255, 255, 0.03);
    overflow: hidden;
  }

  .ob-scoreboard__panel--cyan {
    box-shadow: 0 0 0 1px rgba(116, 245, 255, 0.06) inset;
  }

  .ob-scoreboard__panel--magenta {
    box-shadow: 0 0 0 1px rgba(255, 130, 239, 0.06) inset;
  }

  .ob-scoreboard__header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding: 14px 16px 13px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  }

  .ob-scoreboard__title {
    font-size: 19px;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }

  .ob-scoreboard__subtitle {
    margin-top: 2px;
    color: var(--hud-muted);
    font-family: "JetBrains Mono", monospace;
    font-size: 10px;
    letter-spacing: 0.16em;
    text-transform: uppercase;
  }

  .ob-scoreboard__summary {
    color: var(--hud-muted);
    font-family: "JetBrains Mono", monospace;
    font-size: 10px;
    letter-spacing: 0.14em;
    text-align: right;
    text-transform: uppercase;
  }

  .ob-scoreboard__table {
    width: 100%;
    border-collapse: collapse;
  }

  .ob-scoreboard__table thead th {
    padding: 10px 16px;
    color: var(--hud-muted);
    font-family: "JetBrains Mono", monospace;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.14em;
    text-align: left;
    text-transform: uppercase;
  }

  .ob-scoreboard__table tbody tr {
    border-top: 1px solid rgba(255, 255, 255, 0.06);
  }

  .ob-scoreboard__table td {
    padding: 12px 16px;
    font-size: 14px;
    vertical-align: middle;
  }

  .ob-scoreboard__cell--numeric,
  .ob-scoreboard__cell--ping {
    width: 1%;
    white-space: nowrap;
    text-align: center;
    font-family: "JetBrains Mono", monospace;
  }

  .ob-scoreboard__name {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .ob-scoreboard__name-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ob-scoreboard__badge {
    display: inline-flex;
    align-items: center;
    height: 20px;
    padding: 0 7px;
    border-radius: 999px;
    font-family: "JetBrains Mono", monospace;
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .ob-scoreboard__badge--you {
    color: #dffcff;
    background: rgba(116, 245, 255, 0.16);
    border: 1px solid rgba(116, 245, 255, 0.34);
  }

  .ob-scoreboard__badge--bot {
    color: #ced9e8;
    background: rgba(157, 184, 200, 0.12);
    border: 1px solid rgba(157, 184, 200, 0.22);
  }

  .ob-scoreboard__freeze {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 86px;
    height: 26px;
    padding: 0 10px;
    border-radius: 999px;
    font-family: "JetBrains Mono", monospace;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .ob-scoreboard__freeze--clear {
    color: #dffcff;
    background: rgba(116, 245, 255, 0.16);
    border: 1px solid rgba(116, 245, 255, 0.28);
  }

  .ob-scoreboard__freeze--frozen {
    color: #ffe3f7;
    background: rgba(255, 130, 239, 0.18);
    border: 1px solid rgba(255, 130, 239, 0.3);
  }

  .ob-scoreboard__freeze--hidden {
    color: rgba(157, 184, 200, 0.78);
    background: rgba(157, 184, 200, 0.08);
    border: 1px solid rgba(157, 184, 200, 0.14);
  }

  .ob-scoreboard__empty {
    padding: 18px 16px 20px;
    color: var(--hud-muted);
    font-family: "JetBrains Mono", monospace;
    font-size: 12px;
    letter-spacing: 0.12em;
    text-align: center;
    text-transform: uppercase;
  }

  @media (max-width: 820px) {
    .ob-scoreboard__grid {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 640px) {
    .ob-score-cluster {
      top: 12px;
      gap: 6px;
    }

    .ob-score-pill {
      padding: 10px 14px;
      gap: 10px;
    }

    .ob-score-value {
      min-width: 90px;
      font-size: 20px;
      letter-spacing: 0.16em;
    }

    .ob-round-timer {
      font-size: 11px;
      letter-spacing: 0.14em;
    }

    .ob-countdown {
      font-size: 68px;
    }

    .ob-tutorial {
      top: 110px;
      padding: 12px 13px 13px;
    }

    .ob-tutorial__title {
      font-size: 17px;
    }

    .ob-tutorial__body {
      font-size: 12px;
      line-height: 1.5;
    }

    .ob-prompt {
      bottom: 29%;
      width: min(92vw, 420px);
      padding: 9px 12px;
      font-size: 13px;
      line-height: 1.35;
    }

    .ob-power-wrap {
      bottom: 18%;
      width: min(86vw, 320px);
    }

    .ob-damage-panel {
      left: 12px;
      right: 12px;
      bottom: 12px;
      width: auto;
      padding: 10px;
    }

    .ob-scoreboard-overlay {
      width: 96vw;
      padding: 12px;
      border-radius: 22px;
    }

    .ob-scoreboard__meta {
      flex-direction: column;
      align-items: flex-start;
    }

    .ob-scoreboard__header {
      padding: 12px 14px;
    }

    .ob-scoreboard__table thead th,
    .ob-scoreboard__table td {
      padding-left: 12px;
      padding-right: 12px;
    }
  }

  @media (max-height: 620px) {
    .ob-tutorial {
      top: 90px;
    }

    .ob-prompt {
      bottom: 24%;
    }

    .ob-power-wrap {
      bottom: 16%;
    }
  }

  /* ── HELP OVERLAY ── */
  .ob-help-overlay {
    position: absolute;
    inset: 0;
    display: none;
    align-items: center;
    justify-content: center;
    background: rgba(0, 0, 0, 0.6);
    z-index: 80;
    pointer-events: auto;
  }
  .ob-help-overlay.ob-help-visible {
    display: flex;
  }
  .ob-help-panel {
    background: rgba(7, 10, 18, 0.97);
    border: 1px solid rgba(210, 220, 240, 0.16);
    padding: 24px 28px;
    width: min(480px, 92vw);
    max-height: 88dvh;
    overflow: auto;
    touch-action: pan-y;
    overscroll-behavior: contain;
    max-width: min(480px, 92vw);
  }
  .ob-help-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 18px;
    padding-bottom: 12px;
    border-bottom: 1px solid rgba(210, 220, 240, 0.08);
  }
  .ob-help-title {
    font-family: "Cormorant Garamond", serif;
    font-size: 24px;
    font-weight: 300;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: #e8ecf4;
  }
  .ob-help-close {
    font-family: "JetBrains Mono", monospace;
    font-size: 12px;
    letter-spacing: 0.12em;
    color: var(--hud-muted);
    text-transform: uppercase;
  }
  .ob-help-grid {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .ob-help-desktop, .ob-help-mobile { flex-direction: column; gap: 10px; }
  .ob-help-desktop { display: flex; }
  .ob-help-mobile { display: none; }
  .ob-hud-root--touch .ob-help-desktop { display: none; }
  .ob-hud-root--touch .ob-help-mobile { display: flex; }
  .ob-help-row {
    display: flex;
    align-items: center;
    gap: 14px;
    font-family: "JetBrains Mono", monospace;
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.1em;
  }
  .ob-help-key {
    width: 42%;
    padding: 4px 8px;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(210, 220, 240, 0.1);
    color: var(--hud-cyan);
    text-align: center;
    flex-shrink: 0;
    font-size: 11px;
  }
  .ob-help-desc {
    color: var(--hud-muted);
  }
  .ob-help-row--goal {
    margin-top: 6px;
    padding-top: 12px;
    border-top: 1px solid rgba(210, 220, 240, 0.06);
    color: var(--hud-magenta);
    font-size: 12px;
    letter-spacing: 0.1em;
  }

  .ob-help-toggle, .ob-help-close, .ob-intro button {
    pointer-events: auto;
    color: var(--hud-text);
    background: var(--hud-panel-strong);
    border: 1px solid var(--hud-panel-border);
    border-radius: 6px;
    padding: 10px 12px;
    min-height: 44px;
    cursor: pointer;
  }
  .ob-help-toggle:focus-visible, .ob-help-close:focus-visible, .ob-intro button:focus-visible {
    outline: 2px solid #ffdf7f;
    outline-offset: 3px;
  }
  .ob-help-toggle {
    position: absolute;
    left: max(18px, env(safe-area-inset-left));
    top: max(18px, env(safe-area-inset-top));
    box-sizing: border-box;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border-radius: 50%;
    border-color: var(--hud-team);
    color: var(--hud-team);
    background: radial-gradient(circle at 35% 30%, var(--hud-team-soft), rgba(7, 10, 18, 0.94) 70%);
    box-shadow: 0 0 12px var(--hud-team-soft);
    text-shadow: 0 0 8px var(--hud-team-glow);
    font: 600 22px/1 "JetBrains Mono", monospace;
  }
  .ob-help-toggle:hover, .ob-help-toggle[aria-expanded="true"] { box-shadow: 0 0 18px var(--hud-team-glow); }
  .ob-intro {
    display: none;
    position: absolute;
    bottom: 32px;
    left: 50%;
    transform: translateX(-50%);
    width: max-content;
    max-width: 92vw;
    padding: 12px 54px 12px 18px;
    border: 1px solid #ffdf7f;
    border-radius: 10px;
    background: var(--hud-panel-strong);
    font: 14px/1.6 "JetBrains Mono", monospace;
  }
  .ob-intro strong { display: block; color: #ffdf7f; font-size: 11px; letter-spacing: .16em; }
  .ob-intro button { position: absolute; right: 4px; top: 4px; font-size: 20px; }
  .ob-flight-progress { display: flex; gap: 12px; margin-top: 10px; }
  .ob-flight-progress span { color: #9aa5b8; font: 20px monospace; }
  .ob-flight-progress .is-done { color: #aaffd6; }
  .ob-flight-progress .is-next { color: #ffdf7f; }
  .ob-marker {
    display: none;
    position: absolute;
    transform: translate(-50%, -23px);
    width: 200px;
    text-align: center;
    color: #ffdf7f;
    font: 12px/1.5 "JetBrains Mono", monospace;
    filter: drop-shadow(0 2px 3px #000);
  }
  .ob-marker--gate { color: var(--gate-color, #ff9df1); }
  .ob-marker__reticle { width: 46px; height: 46px; margin: auto; font: 38px/46px monospace; }
  .ob-marker__label { display: inline-flex; gap: 10px; padding: 4px 8px; border: 1px solid currentColor; border-radius: 5px; background: rgba(7,10,18,.94); position: absolute; top: 100%; left: 50%; width: max-content; max-width: 200px; transform: translateX(-50%); }
  .ob-marker__label b { color: #fff; white-space: nowrap; }
  .ob-hud-root--arcade .ob-marker__label { display: none; }
  .ob-hud-root--arcade .ob-score-cluster { top: 10px; gap: 4px; }
  .ob-hud-root--arcade .ob-score-pill { gap: 7px; padding: 5px 11px; }
  .ob-hud-root--arcade .ob-score-value { min-width: 58px; font-size: 20px; letter-spacing: .08em; }
  .ob-hud-root--arcade .ob-round-timer { padding: 3px 8px; font-size: 11px; }
  .ob-hud-root--arcade .ob-countdown {
    top: 66px;
    transform: translateX(-50%);
    padding: 0 8px;
    border-radius: 5px;
    font-size: 24px;
  }
  .ob-hud-root--arcade .ob-help-toggle, .ob-arcade .ob-session-launcher {
    box-sizing: border-box;
    width: 44px;
    min-height: 44px;
    padding: 0;
  }
  .ob-hud-root--arcade .ob-help-toggle { top: 10px; left: 10px; font-size: 18px; }
  .ob-arcade .ob-session-launcher { top: 10px; right: 10px; }
  .ob-marker--grab .ob-marker__label { top: auto; bottom: calc(100% + 6px); white-space: nowrap; }
  .ob-marker.is-edge .ob-marker__reticle { font-size: 25px; }
  .ob-cue-pulse .ob-marker__reticle,
  .ob-hud-root--touch[data-cue="grab"] ~ .mob-overlay .mob-btn-grab,
  .ob-hud-root--touch[data-cue="launch"] ~ .mob-overlay .mob-btn-jump,
  .ob-hud-root--touch[data-cue="fire"] ~ .mob-overlay .mob-btn-fire,
  .ob-hud-root[data-cue="launch"] .ob-power-wrap,
  .ob-hud-root[data-cue="launch"] .ob-prompt,
  .ob-hud-root[data-cue="fire"] .ob-crosshair {
    animation: ob-cue-breathe 1.8s ease-in-out infinite;
    outline: 2px solid #ffdf7f;
    outline-offset: 5px;
    border-radius: 8px;
  }
  .ob-hud-root[data-cue="fire"] .ob-crosshair { width: 16px !important; height: 16px !important; background: transparent !important; border: 1px solid #ffdf7f; border-radius: 50%; }
  @keyframes ob-cue-breathe { 0%, 100% { outline-color: rgba(255,223,127,.35); } 50% { outline-color: #ffdf7f; } }
  @media (max-width: 640px) {
    .ob-help-toggle { left: max(10px, env(safe-area-inset-left)); top: max(10px, env(safe-area-inset-top)); }
    .ob-intro { top: 210px; bottom: auto; font-size: 12px; }
    .ob-help-panel { padding: 16px; }
    .ob-tutorial { width: 180px; top: 90px; }
  }
  @media (max-height: 500px) {
    .ob-tutorial { top: 70px; padding: 8px 12px; }
    .ob-intro { top: auto; bottom: 12px; }
  }
  /* Touch: start hints in the free space around the thumbs (sizes in mobileControls.ts).
     HUD.layoutHints then moves anything that still touches a control. */
  .ob-hud-root--touch .ob-prompt {
    left: auto;
    right: 122px; /* beside LAUNCH, above GRAB */
    bottom: calc(126px + env(safe-area-inset-bottom, 0px));
    transform: none;
    width: max-content;
    max-width: min(270px, calc(100vw - 170px));
    border-radius: 18px;
  }
  .ob-hud-root--touch .ob-damage-panel {
    left: auto;
    right: 12px;
    top: 118px;
    bottom: auto;
    flex-direction: column;
    align-items: flex-end;
    gap: 6px;
    width: max-content;
    padding: 6px;
  }
  .ob-hud-root--touch .ob-damage-pill { min-height: 24px; padding: 3px 8px; font-size: 10px; }
  @media (orientation: landscape) {
    .ob-hud-root--touch .ob-prompt { right: 202px; bottom: calc(52px + env(safe-area-inset-bottom, 0px)); max-width: min(270px, calc(100vw - 260px)); }
    .ob-hud-root--touch .ob-intro { max-width: max(170px, calc(100vw - 410px)); }
  }
  @media (max-height: 380px) {
    .ob-hud-root--touch .ob-flight-progress { display: none; }
  }
  @media (prefers-reduced-motion: reduce) {
    .ob-cue-pulse .ob-marker__reticle,
    .ob-hud-root--touch[data-cue="grab"] ~ .mob-overlay .mob-btn-grab,
    .ob-hud-root--touch[data-cue="launch"] ~ .mob-overlay .mob-btn-jump,
    .ob-hud-root--touch[data-cue="fire"] ~ .mob-overlay .mob-btn-fire,
    .ob-hud-root[data-cue="launch"] .ob-power-wrap,
    .ob-hud-root[data-cue="launch"] .ob-prompt,
    .ob-hud-root[data-cue="fire"] .ob-crosshair { animation: none; outline-color: #ffdf7f; }
    .ob-score-pill,
    .ob-round-timer,
    .ob-prompt,
    .ob-power-wrap,
    .ob-damage-panel,
    .ob-tutorial,
    .ob-scoreboard-overlay {
      backdrop-filter: none;
    }
  }
`;

let hudStyleInjected = false;

function injectHudStyle(): void {
  if (hudStyleInjected) return;
  hudStyleInjected = true;
  const style = document.createElement("style");
  style.textContent = HUD_CSS;
  document.head.appendChild(style);
}

export interface HudElements {
  root: HTMLDivElement;
  scoreWrap: HTMLDivElement;
  countdown: HTMLDivElement;
  crosshair: HTMLDivElement;
  score: HTMLDivElement;
  scoreTeam0: HTMLDivElement;
  scoreTeam1: HTMLDivElement;
  roundTimer: HTMLDivElement;
  grab: HTMLDivElement;
  powerWrap: HTMLDivElement;
  powerBar: HTMLDivElement;
  powerLabel: HTMLDivElement;
  damage: HTMLDivElement;
  tutorial: HTMLDivElement;
  tutorialStep: HTMLDivElement;
  tutorialTitle: HTMLDivElement;
  tutorialBody: HTMLDivElement;
  tutorialProgress: HTMLDivElement;
  destination: HTMLDivElement;
  cue: HTMLDivElement;
  intro: HTMLDivElement;
  introClose: HTMLButtonElement;
  helpToggle: HTMLButtonElement;
  helpClose: HTMLButtonElement;
  roundEnd: HTMLDivElement;
  tab: HTMLDivElement;
  help: HTMLDivElement;
}

export function createHudView(): HudElements {
  injectHudStyle();

  const root = document.createElement("div");
  root.className = "ob-hud-root";
  root.innerHTML = HUD_MARKUP;
  document.body.appendChild(root);

  const q = <T extends HTMLElement = HTMLDivElement>(id: string): T =>
    root.querySelector<T>(`#${id}`) as T;

  return {
    root,
    scoreWrap: q("hud-score-wrap"),
    countdown: q("hud-countdown"),
    crosshair: q("hud-crosshair"),
    score: q("hud-score"),
    scoreTeam0: q("hud-score-team0"),
    scoreTeam1: q("hud-score-team1"),
    roundTimer: q("hud-round-timer"),
    grab: q("hud-grab"),
    powerWrap: q("hud-power-wrap"),
    powerBar: q("hud-power-bar"),
    powerLabel: q("hud-power-label"),
    damage: q("hud-damage"),
    tutorial: q("hud-tutorial"),
    tutorialStep: q("hud-tutorial-step"),
    tutorialTitle: q("hud-tutorial-title"),
    tutorialBody: q("hud-tutorial-body"),
    tutorialProgress: q("hud-tutorial-progress"),
    destination: q("hud-destination"),
    cue: q("hud-cue"),
    intro: q("hud-intro"),
    introClose: q("hud-intro-close"),
    helpToggle: q("hud-help-toggle"),
    helpClose: q("hud-help-close"),
    roundEnd: q("hud-round-end"),
    tab: q("hud-tab"),
    help: q("hud-help"),
  };
}
