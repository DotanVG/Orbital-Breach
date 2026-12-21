import { injectDesignTokens } from "./designTokens";
import { escapeHtml } from "./escapeHtml";

export interface DebriefPlayer {
  id: string;
  name: string;
  team: 0 | 1;
  breaches: number;
  freezes: number;
  frozen: number;
  travelDistance: number;
  isBot: boolean;
  isSelf: boolean;
}

export interface DebriefAward {
  key: string;
  value: string;
  note: string;
}

export interface DebriefData {
  winningTeam: 0 | 1 | null;
  score: { team0: number; team1: number };
  players: DebriefPlayer[];
  awards?: DebriefAward[];
  playerTeam: 0 | 1;
  matchLabel: string;
  primaryActionLabel?: string;
  secondaryActionLabel?: string;
  showPrimaryAction?: boolean;
  showSecondaryAction?: boolean;
}

const CSS = `
  .ob-debrief-root {
    --ob-debrief-accent: oklch(0.82 0.15 210);
    --ob-debrief-accent-border: oklch(0.82 0.15 210 / 0.28);
    --ob-debrief-accent-glow: oklch(0.82 0.15 210 / 0.2);
    --ob-debrief-accent-surface: rgba(24, 52, 82, 0.3);
    --ob-debrief-accent-text: oklch(0.9 0.1 210);
    position: fixed; inset: 0; z-index: 450;
    display: flex; align-items: center; justify-content: center; padding: 18px;
    background:
      radial-gradient(circle at top, rgba(18, 41, 64, 0.48), rgba(4, 8, 18, 0.72) 55%, rgba(0, 0, 0, 0.82));
    color: #e8ecf4;
    font-family: "Cormorant Garamond", serif;
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    overflow: hidden;
    transition: opacity 320ms ease, visibility 320ms ease;
  }
  .ob-debrief-root * { box-sizing: border-box; }
  .ob-debrief-root::before,
  .ob-debrief-root::after {
    content: "";
    position: absolute;
    pointer-events: none;
  }
  .ob-debrief-root::before {
    inset: -28px;
    background: url("/assets/marketing/orbital-breach-bg.png") center / cover no-repeat;
    background-image: image-set(url("/assets/marketing/orbital-breach-bg.webp") type("image/webp"), url("/assets/marketing/orbital-breach-bg.png") type("image/png"));
    filter: blur(18px);
    opacity: 0.32;
    transform: scale(1.04);
  }
  .ob-debrief-root::after {
    inset: 0;
    background: rgba(1, 4, 8, 0.52);
  }
  .ob-debrief-root.ob-debrief-visible {
    opacity: 1;
    visibility: visible;
    pointer-events: auto;
  }
  .ob-debrief-root.ob-debrief-theme--cyan {
    --ob-debrief-accent: oklch(0.82 0.15 210);
    --ob-debrief-accent-border: oklch(0.82 0.15 210 / 0.28);
    --ob-debrief-accent-glow: oklch(0.82 0.15 210 / 0.2);
    --ob-debrief-accent-surface: rgba(24, 52, 82, 0.3);
    --ob-debrief-accent-text: oklch(0.9 0.1 210);
  }
  .ob-debrief-root.ob-debrief-theme--magenta {
    --ob-debrief-accent: oklch(0.72 0.25 330);
    --ob-debrief-accent-border: oklch(0.72 0.25 330 / 0.28);
    --ob-debrief-accent-glow: oklch(0.72 0.25 330 / 0.24);
    --ob-debrief-accent-surface: rgba(76, 22, 70, 0.3);
    --ob-debrief-accent-text: oklch(0.84 0.13 330);
  }

  .ob-debrief-wrap {
    position: relative;
    z-index: 1;
    width: min(1100px, 94vw);
    max-height: calc(100dvh - 36px);
    overflow: auto;
    display: grid;
    gap: 22px;
  }

  @media (hover: hover) and (pointer: fine) {
    .ob-debrief-wrap {
      scrollbar-width: none;
      -ms-overflow-style: none;
    }
    .ob-debrief-wrap::-webkit-scrollbar { display: none; }
  }

  /* ── Score head ── */
  .ob-debrief-head {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 20px;
    padding-bottom: 20px;
    border-bottom: 1px solid rgba(210, 220, 240, 0.08);
  }
  .ob-debrief-team-score { text-align: center; }
  .ob-debrief-team-score .ob-ds-name {
    font-family: "JetBrains Mono", monospace;
    font-size: 11px; letter-spacing: 5px;
    color: #9aa5b8; text-transform: uppercase;
  }
  .ob-debrief-team-score .ob-ds-num {
    font-size: 96px; font-weight: 300; line-height: 0.9;
  }
  .ob-debrief-team-score--cyan.ob-win .ob-ds-num {
    color: oklch(0.82 0.15 210);
    text-shadow: 0 0 40px oklch(0.82 0.15 210 / 0.2);
  }
  .ob-debrief-team-score--magenta.ob-win .ob-ds-num {
    color: oklch(0.72 0.25 330);
    text-shadow: 0 0 40px oklch(0.72 0.25 330 / 0.24);
  }
  .ob-debrief-team-score.ob-loss .ob-ds-num { color: #57637a; }

  .ob-debrief-verdict {
    font-size: 38px; letter-spacing: 0.1em; text-align: center; white-space: nowrap;
    color: var(--ob-debrief-accent-text);
    text-shadow: 0 0 20px var(--ob-debrief-accent-glow);
  }
  .ob-debrief-verdict .ob-dv-sub {
    display: block;
    font-family: "JetBrains Mono", monospace;
    font-size: 10px; letter-spacing: 4px;
    color: #57637a; margin-top: 8px; text-transform: uppercase;
  }

  /* Main grid */
  .ob-debrief-grid {
    display: grid;
    grid-template-columns: 2fr 1fr;
    gap: 18px;
    align-items: start;
  }

  .ob-debrief-panel {
    border: 1px solid rgba(210, 220, 240, 0.16);
    background: rgba(7, 10, 18, 0.55);
    backdrop-filter: blur(10px);
    padding: 20px 22px;
  }
  .ob-debrief-panel-head {
    display: flex; justify-content: space-between; align-items: center;
    font-family: "JetBrains Mono", monospace; font-size: 9px; letter-spacing: 4px;
    color: #57637a; text-transform: uppercase;
    padding-bottom: 12px; margin-bottom: 16px;
    border-bottom: 1px solid rgba(210, 220, 240, 0.08);
  }
  .ob-debrief-panel-head h3 {
    margin: 0; font-weight: 400; color: #9aa5b8; font-size: 10px; letter-spacing: 4px;
  }
  .ob-debrief-panel-head h3 .ob-dph-idx { color: var(--ob-debrief-accent); }

  /* Stats table */
  .ob-stats-table {
    width: 100%; border-collapse: collapse;
    font-family: "JetBrains Mono", monospace; font-size: 11px;
  }
  .ob-stats-table th, .ob-stats-table td {
    text-align: left; padding: 10px 12px;
    border-bottom: 1px solid rgba(210, 220, 240, 0.06);
    letter-spacing: 2px;
  }
  .ob-stats-table th {
    font-size: 9px; color: #57637a; letter-spacing: 3px;
    font-weight: 400; text-transform: uppercase;
  }
  .ob-stats-table td { color: #9aa5b8; }
  .ob-stats-table td.ob-pname {
    color: #e8ecf4;
    font-family: "Cormorant Garamond", serif;
    font-size: 15px; letter-spacing: 0.04em;
  }
  .ob-stats-table tr:hover td { background: rgba(255,255,255,0.03); color: #e8ecf4; }
  .ob-t-cyan    td.ob-pname::before,
  .ob-t-magenta td.ob-pname::before {
    content: ""; display: inline-block; width: 6px; height: 6px; border-radius: 50%;
    margin-right: 10px; vertical-align: middle;
  }
  .ob-t-cyan    td.ob-pname::before { background: oklch(0.82 0.15 210); }
  .ob-t-magenta td.ob-pname::before { background: oklch(0.72 0.25 330); }
  .ob-stats-table .ob-self td { color: #e8ecf4; }
  .ob-stats-table .ob-self td.ob-pname { font-weight: 500; }

  /* Awards */
  .ob-awards { display: grid; gap: 10px; }
  .ob-award {
    border: 1px solid rgba(210, 220, 240, 0.08);
    padding: 14px 16px;
    background: rgba(7, 10, 18, 0.45);
    display: grid; gap: 3px;
    transition: border-color 0.22s, background 0.22s;
  }
  .ob-award:hover { border-color: var(--ob-debrief-accent); background: var(--ob-debrief-accent-surface); }
  .ob-award-key {
    font-family: "JetBrains Mono", monospace; font-size: 9px; letter-spacing: 3px;
    color: #57637a; text-transform: uppercase;
  }
  .ob-award-val { font-size: 20px; letter-spacing: 0.04em; color: #e8ecf4; }
  .ob-award-note {
    font-family: "JetBrains Mono", monospace; font-size: 9px; letter-spacing: 2px;
    color: var(--ob-debrief-accent); margin-top: 2px;
  }

  /* Action buttons */
  .ob-debrief-actions { display: flex; gap: 12px; margin-top: 10px; }
  .ob-debrief-btn {
    flex: 1; position: relative;
    padding: 15px 20px;
    background: rgba(7, 10, 18, 0.55); backdrop-filter: blur(8px);
    border: 1px solid rgba(210, 220, 240, 0.16); color: #e8ecf4;
    font-family: "JetBrains Mono", monospace; font-size: 10px; letter-spacing: 5px;
    text-transform: uppercase; cursor: pointer;
    transition: border-color 0.22s, background 0.22s, transform 0.2s;
    display: flex; align-items: center; justify-content: center; gap: 10px;
  }
  .ob-debrief-btn:hover { border-color: rgba(210,220,240,0.3); background: rgba(20,30,50,0.7); transform: translateY(-1px); }
  .ob-debrief-btn--primary { border-color: var(--ob-debrief-accent-border); }
  .ob-debrief-btn--primary:hover { border-color: var(--ob-debrief-accent); color: var(--ob-debrief-accent-text); }

  /* Tablet: collapse grid to 1-col */
  @media (max-width: 900px) {
    .ob-debrief-grid { grid-template-columns: 1fr; }
    .ob-debrief-head { grid-template-columns: 1fr; gap: 12px; text-align: center; }
  }

  /* Mobile portrait */
  @media (max-width: 640px) and (orientation: portrait) {
    .ob-debrief-root {
      padding: 12px 10px;
      padding-top: calc(12px + env(safe-area-inset-top, 0px));
      padding-bottom: max(80px, calc(60px + env(safe-area-inset-bottom, 0px)));
      align-items: flex-start;
    }
    .ob-debrief-wrap {
      width: 100%;
      max-height: calc(
        100dvh
        - (12px + env(safe-area-inset-top, 0px))
        - max(80px, calc(60px + env(safe-area-inset-bottom, 0px)))
      );
      gap: 14px;
    }
    .ob-debrief-head { gap: 8px; padding-bottom: 14px; }
    .ob-debrief-team-score .ob-ds-num { font-size: 60px; }
    .ob-debrief-verdict { font-size: 26px; }
    .ob-debrief-panel { padding: 14px 14px; }
    .ob-stats-table th, .ob-stats-table td { padding: 8px 8px; }
    .ob-debrief-actions { flex-direction: column; gap: 8px; }
    .ob-debrief-btn { padding: 14px 16px; font-size: 9px; letter-spacing: 4px; }

    /* Reorder: actions, awards, then scoreboard */
    .ob-debrief-grid { display: flex; flex-direction: column; }
    .ob-debrief-side {
      display: flex;
      flex-direction: column;
      order: 0;
      width: 100%;
    }
    .ob-debrief-actions {
      order: -1;
      margin-top: 0;
      margin-bottom: 8px;
      width: 100%;
    }
    .ob-debrief-btn { width: 100%; justify-content: center; }
    .ob-awards { order: 0; width: 100%; }
    .ob-award { width: 100%; }
    .ob-debrief-grid > .ob-debrief-panel { order: 1; }
    #debrief-play-again { order: -1; }
  }

  /* Mobile landscape */
  @media (max-height: 500px) and (max-width: 900px) {
    .ob-debrief-root {
      padding: 8px 10px;
      padding-top: calc(8px + env(safe-area-inset-top, 0px));
      padding-bottom: max(60px, calc(44px + env(safe-area-inset-bottom, 0px)));
      align-items: flex-start;
    }
    .ob-debrief-wrap {
      width: 100%;
      max-height: calc(
        100dvh
        - (8px + env(safe-area-inset-top, 0px))
        - max(60px, calc(44px + env(safe-area-inset-bottom, 0px)))
      );
      gap: 10px;
    }
    .ob-debrief-head { padding-bottom: 10px; gap: 8px; }
    .ob-debrief-team-score .ob-ds-num { font-size: 44px; }
    .ob-debrief-verdict { font-size: 20px; }
    .ob-debrief-grid { display: flex; flex-direction: column; gap: 10px; }
    .ob-debrief-side { order: 0; width: 100%; }
    .ob-debrief-grid > .ob-debrief-panel { order: 1; width: 100%; }
    .ob-debrief-panel { padding: 10px 12px; }
    .ob-debrief-actions { margin-top: 8px; }
    .ob-debrief-btn { padding: 10px 14px; font-size: 9px; }
  }
  /* Keep the local victory stage visible while statistics remain interactive. */
  .ob-debrief-root.ob-debrief-celebration {
    background: none; pointer-events: none; justify-content: flex-end; padding: 16px;
  }
  .ob-debrief-celebration::before, .ob-debrief-celebration::after { display: none; }
  .ob-debrief-celebration .ob-debrief-wrap {
    pointer-events: auto; width: 46vw; max-height: calc(100dvh - 32px);
    padding: 18px; gap: 14px; background: rgba(4, 8, 18, 0.78);
    border: 1px solid var(--ob-debrief-accent-border);
    grid-template-columns: minmax(0, 1fr);
  }
  .ob-debrief-celebration .ob-debrief-head { grid-template-columns: 1fr auto 1fr; gap: 8px; padding-bottom: 12px; }
  .ob-debrief-celebration .ob-ds-num { font-size: 44px; }
  .ob-debrief-celebration .ob-ds-name { font-size: 9px; letter-spacing: 2px; }
  .ob-debrief-celebration .ob-debrief-verdict { font-size: 22px; white-space: normal; }
  .ob-debrief-celebration .ob-dv-sub { font-size: 8px; letter-spacing: 1px; }
  .ob-debrief-celebration .ob-debrief-grid { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .ob-debrief-celebration .ob-debrief-side { display: contents; }
  .ob-debrief-celebration .ob-debrief-actions {
    order: -1; position: sticky; top: 0; z-index: 2; margin: 0; width: 100%;
    background: #080c14;
  }
  .ob-debrief-celebration .ob-debrief-btn { padding: 14px 10px; letter-spacing: 2px; min-height: 44px; min-width: 0; overflow-wrap: anywhere; }
  .ob-debrief-celebration .ob-awards { order: 1; width: 100%; }
  .ob-debrief-celebration .ob-debrief-panel { width: 100%; padding: 12px; overflow-x: auto; }
  @media (orientation: portrait) {
    .ob-debrief-root.ob-debrief-celebration { align-items: flex-end; padding: 10px; }
    .ob-debrief-celebration .ob-debrief-wrap {
      width: 100%; max-height: 48dvh; padding: 12px;
      margin-bottom: env(safe-area-inset-bottom, 0px);
    }
  }
  @media (max-height: 500px) and (orientation: landscape) {
    .ob-debrief-root.ob-debrief-celebration { padding: 8px max(10px, env(safe-area-inset-right, 0px)); }
    .ob-debrief-celebration .ob-debrief-wrap { max-height: calc(100dvh - 16px); padding: 12px; }
    .ob-debrief-celebration .ob-debrief-head { gap: 6px; }
    .ob-debrief-celebration .ob-ds-num { font-size: 32px; }
    .ob-debrief-celebration .ob-debrief-verdict { font-size: 18px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .ob-debrief-root { transition: none; }
    .ob-debrief-btn { transition: none; }
    .ob-debrief-btn:hover { transform: none; }
  }
`;

let styleInjected = false;
function injectStyle(): void {
  if (styleInjected) return;
  styleInjected = true;
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
}

export function getDebriefThemeTeam(playerTeam: 0 | 1): 0 | 1 {
  return playerTeam;
}

export function getDebriefScoreStateClass(team: 0 | 1, winningTeam: 0 | 1 | null): "ob-win" | "ob-loss" {
  return winningTeam === team ? "ob-win" : "ob-loss";
}

export function sortDebriefPlayers(players: DebriefPlayer[], playerTeam: 0 | 1): DebriefPlayer[] {
  return [...players].sort((a, b) => {
    const aOwnTeam = a.team === playerTeam ? 0 : 1;
    const bOwnTeam = b.team === playerTeam ? 0 : 1;
    if (aOwnTeam !== bOwnTeam) return aOwnTeam - bOwnTeam;
    if (a.team !== b.team) return a.team - b.team;
    if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
    if (a.breaches !== b.breaches) return b.breaches - a.breaches;
    if (a.freezes !== b.freezes) return b.freezes - a.freezes;
    return a.name.localeCompare(b.name);
  });
}

export class DebriefScreen {
  private readonly root: HTMLDivElement;
  private actionListenerAbort: AbortController | null = null;
  private disposeActionListeners: (() => void) | null = null;
  private focusHandle: number | null = null;
  public onMainMenu: (() => void) | null = null;
  public onPlayAgain: (() => void) | null = null;

  public constructor() {
    injectDesignTokens();
    injectStyle();
    this.root = document.createElement("div");
    this.root.className = "ob-debrief-root";
    document.body.appendChild(this.root);
  }

  public isVisible(): boolean {
    return this.root.classList.contains("ob-debrief-visible");
  }

  public show(data: DebriefData, celebrating = false): void {
    if (this.focusHandle !== null) cancelAnimationFrame(this.focusHandle);
    this.actionListenerAbort?.abort();
    this.actionListenerAbort = null;
    this.disposeActionListeners?.();
    this.disposeActionListeners = null;
    this.root.innerHTML = this.buildHtml(data);
    this.root.classList.toggle("ob-debrief-celebration", celebrating);
    this.root.classList.toggle("ob-debrief-theme--cyan", getDebriefThemeTeam(data.playerTeam) === 0);
    this.root.classList.toggle("ob-debrief-theme--magenta", getDebriefThemeTeam(data.playerTeam) === 1);
    this.root.classList.add("ob-debrief-visible");

    const mainMenuButton = this.root.querySelector<HTMLButtonElement>("#debrief-main-menu");
    if (mainMenuButton && data.secondaryActionLabel) {
      mainMenuButton.textContent = data.secondaryActionLabel;
    }
    const primaryActionButton = this.root.querySelector<HTMLButtonElement>("#debrief-play-again");
    if (primaryActionButton && data.primaryActionLabel) {
      primaryActionButton.textContent = data.primaryActionLabel;
    }

    const handleMainMenu = (): void => {
      this.hide();
      this.onMainMenu?.();
    };
    const handlePlayAgain = (): void => {
      this.hide();
      this.onPlayAgain?.();
    };
    const listenerAbort = new AbortController();
    this.actionListenerAbort = listenerAbort;
    const listenerOptions = { signal: listenerAbort.signal };

    mainMenuButton?.addEventListener("click", handleMainMenu, listenerOptions);
    primaryActionButton?.addEventListener("click", handlePlayAgain, listenerOptions);

    this.disposeActionListeners = () => {
      mainMenuButton?.removeEventListener("click", handleMainMenu);
      primaryActionButton?.removeEventListener("click", handlePlayAgain);
    };

    const focusTarget = primaryActionButton ?? mainMenuButton;
    this.focusHandle = requestAnimationFrame(() => {
      this.focusHandle = null;
      focusTarget?.focus({ preventScroll: true });
    });
  }

  public hide(): void {
    if (this.focusHandle !== null) cancelAnimationFrame(this.focusHandle);
    this.focusHandle = null;
    this.actionListenerAbort?.abort();
    this.actionListenerAbort = null;
    this.disposeActionListeners?.();
    this.disposeActionListeners = null;
    this.root.classList.remove("ob-debrief-visible");
  }

  public dispose(): void {
    this.hide();
    this.root.remove();
  }

  private buildHtml(data: DebriefData): string {
    const { score, winningTeam, players, playerTeam, matchLabel } = data;
    const showSecondaryAction = data.showSecondaryAction ?? true;
    const showPrimaryAction = data.showPrimaryAction ?? true;
    const mainMenuLabel = data.secondaryActionLabel ?? "Main Menu";
    const primaryActionLabel = data.primaryActionLabel ?? "Play Again";

    const team0StateClass = getDebriefScoreStateClass(0, winningTeam);
    const team1StateClass = getDebriefScoreStateClass(1, winningTeam);
    const verdictText = winningTeam === playerTeam ? "VICTORY"
      : winningTeam === null ? "DRAW"
      : "DEFEAT";

    const winnerText = winningTeam === null
      ? `Winner - Draw / ${matchLabel}`
      : `Winner - ${winningTeam === 0 ? "Team Cyan" : "Team Magenta"} / ${matchLabel}`;

    const sortedPlayers = sortDebriefPlayers(players, playerTeam);

    const tableRows = sortedPlayers.map((p) => {
      const teamCls = p.team === 0 ? "ob-t-cyan" : "ob-t-magenta";
      const selfCls = p.isSelf ? " ob-self" : "";
      return `<tr class="${teamCls}${selfCls}">
        <td class="ob-pname">${escapeHtml(p.name)}${p.isBot ? " <small style='opacity:.4;font-size:9px;font-family:var(--ob-mono,monospace)'>[BOT]</small>" : ""}</td>
        <td>${p.breaches}</td>
        <td>${p.freezes}</td>
        <td>${p.frozen}</td>
      </tr>`;
    }).join("");

    const awards = this.buildAwards(data.awards);
    const secondaryAction = showSecondaryAction
      ? `<button class="ob-debrief-btn" id="debrief-main-menu">${escapeHtml(mainMenuLabel)}</button>`
      : "";
    const primaryAction = showPrimaryAction
      ? `<button class="ob-debrief-btn ob-debrief-btn--primary" id="debrief-play-again">${escapeHtml(primaryActionLabel)}</button>`
      : "";

    return `
      <div class="ob-debrief-wrap">
        <div class="ob-debrief-head">
          <div class="ob-debrief-team-score ob-debrief-team-score--cyan ${team0StateClass}">
            <div class="ob-ds-name">Team Cyan</div>
            <div class="ob-ds-num">${score.team0}</div>
          </div>
          <div class="ob-debrief-verdict">
            ${verdictText}
            <span class="ob-dv-sub">${escapeHtml(winnerText)}</span>
          </div>
          <div class="ob-debrief-team-score ob-debrief-team-score--magenta ${team1StateClass}">
            <div class="ob-ds-name">Team Magenta</div>
            <div class="ob-ds-num">${score.team1}</div>
          </div>
        </div>

        <div class="ob-debrief-grid">
          <div class="ob-debrief-panel">
            <div class="ob-debrief-panel-head">
              <h3>Scoreboard <span class="ob-dph-idx">// final</span></h3>
              <span>${players.length} PILOTS</span>
            </div>
            <table class="ob-stats-table">
              <thead>
                <tr><th>Pilot</th><th>Breaches</th><th>Freezes</th><th>Frozen</th></tr>
              </thead>
              <tbody>${tableRows}</tbody>
            </table>
          </div>

          <div class="ob-debrief-side">
            <div class="ob-awards">${awards}</div>
            <div class="ob-debrief-actions">
              ${secondaryAction}
              ${primaryAction}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  private buildAwards(awards: DebriefAward[] | undefined): string {
    const award = (key: string, val: string, note: string) =>
      `<div class="ob-award">
        <span class="ob-award-key">${escapeHtml(key)}</span>
        <span class="ob-award-val">${escapeHtml(val)}</span>
        <span class="ob-award-note">${escapeHtml(note)}</span>
      </div>`;

    return (awards ?? [{ key: "Round Complete", value: "-", note: "match concluded" }])
      .map((entry) => award(entry.key, entry.value, entry.note))
      .join("");
  }
}
