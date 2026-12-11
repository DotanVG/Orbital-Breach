import { optionalStorage } from "./optionalStorage";
import {
  ASSET_CREDITS,
  AUDIO_CREDITS,
  GITHUB_REPO_URL,
  ITCH_IO_URL,
  NOAM_SOUNDCLOUD_URL,
} from "./creditsContent";
import { isApparentFullscreen, isFullscreenSupported, onFullscreenChange } from "./fullscreen";
import { getInstructionsContent, type InstructionsContent } from "./instructionsContent";
import { GITHUB_ICON_SVG, ITCH_ICON_SVG } from "./linkIcons";
import { escapeHtml } from "./escapeHtml";
import { isTouchDevice } from "../platform";

export interface SessionSettings {
  mouseSensitivity: number;
  musicVolume: number;
  soundtrackEnabled: boolean;
  fullscreenEnabled: boolean;
  sfxVolume: number;
  defaultCameraMode: "first" | "third";
  collisionVisEnabled: boolean;
}

export interface SessionMenuConfig {
  mainMenuLabel?: string | null;
  resumeLabel?: string | null;
  subtitle: string;
  title: string;
}

type SessionMenuView = "settings" | "instructions" | "credits";

export const SESSION_MENU_GEAR_ICON = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`;

const STORAGE_KEYS = {
  mouseSensitivity: "orbital_mouse_sensitivity",
  musicVolume: "orbital_music_volume",
  soundtrackEnabled: "orbital_soundtrack_enabled",
  fullscreenEnabled: "orbital_fullscreen_enabled",
  sfxVolume: "orbital_sfx_volume",
  defaultCameraMode: "orbital_default_camera_mode",
  collisionVisEnabled: "orbital_collision_vis",
} as const;

const DEFAULT_SETTINGS: SessionSettings = {
  mouseSensitivity: 0.002,
  soundtrackEnabled: true,
  fullscreenEnabled: true,
  musicVolume: 60,
  sfxVolume: 50,
  defaultCameraMode: "first",
  collisionVisEnabled: false,
};

const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;1,300&family=JetBrains+Mono:wght@300;400;500&display=swap');

  .ob-session-launcher {
    position: fixed;
    top: 16px;
    right: 16px;
    z-index: 420;
    display: none;
    align-items: center;
    justify-content: center;
    min-height: 38px;
    padding: 0 16px;
    border-radius: 0;
    border: 1px solid rgba(127, 252, 255, 0.22);
    background: rgba(4, 9, 14, 0.82);
    color: #effcff;
    cursor: pointer;
    font-family: "JetBrains Mono", monospace;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.18em;
    text-transform: uppercase;
    backdrop-filter: blur(12px);
    transition: border-color 0.2s, background 0.2s;
  }

  .ob-session-launcher:hover {
    border-color: rgba(127, 252, 255, 0.5);
    background: rgba(7, 15, 28, 0.92);
  }

  .ob-session-root {
    position: fixed;
    inset: 0;
    z-index: 430;
    display: none;
    align-items: center;
    justify-content: center;
    padding: 18px;
    background:
      radial-gradient(circle at top, rgba(16, 36, 54, 0.74), rgba(3, 8, 14, 0.92) 56%, rgba(2, 4, 7, 0.98)),
      linear-gradient(180deg, rgba(0, 0, 0, 0.34), rgba(0, 0, 0, 0.6));
    color: #effcff;
    font-family: "Cormorant Garamond", serif;
    overflow: hidden;
  }

  .ob-session-root * {
    box-sizing: border-box;
  }

  .ob-session-root::before,
  .ob-session-root::after {
    content: "";
    position: absolute;
    pointer-events: none;
  }

  .ob-session-root::before {
    inset: -28px;
    background: url("/assets/marketing/orbital-breach-bg.png") center / cover no-repeat;
    background-image: image-set(url("/assets/marketing/orbital-breach-bg.webp") type("image/webp"), url("/assets/marketing/orbital-breach-bg.png") type("image/png"));
    filter: blur(18px);
    opacity: 0.34;
    transform: scale(1.04);
  }

  .ob-session-root::after {
    inset: 0;
    background: rgba(1, 4, 8, 0.54);
  }

  .ob-session-panel {
    position: relative;
    z-index: 1;
  }

  .ob-session-panel {
    width: min(620px, calc(100vw - 36px));
    max-height: calc(100dvh - 36px);
    overflow: auto;
    border-radius: 0;
    border: 1px solid rgba(210, 220, 240, 0.16);
    background:
      radial-gradient(circle at top left, rgba(127, 252, 255, 0.07), rgba(127, 252, 255, 0) 30%),
      radial-gradient(circle at bottom right, rgba(255, 125, 248, 0.07), rgba(255, 125, 248, 0) 32%),
      rgba(5, 11, 17, 0.96);
    box-shadow: 0 28px 80px rgba(0, 0, 0, 0.55);
    backdrop-filter: blur(16px);
  }

  .ob-session-header,
  .ob-session-actions,
  .ob-session-settings {
    padding: 20px 22px;
  }

  .ob-session-header {
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  }

  .ob-session-kicker,
  .ob-session-subtitle,
  .ob-session-button,
  .ob-session-field-label,
  .ob-session-value,
  .ob-session-note,
  .ob-session-toggle-copy {
    font-family: "JetBrains Mono", monospace;
    text-transform: uppercase;
  }

  .ob-session-kicker {
    color: #8ea8ba;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.18em;
  }

  .ob-session-title {
    margin-top: 10px;
    font-size: clamp(28px, 4vw, 42px);
    font-weight: 700;
    letter-spacing: 0.08em;
    line-height: 0.95;
    text-transform: uppercase;
  }

  .ob-session-subtitle {
    margin-top: 12px;
    color: #cfe3ed;
    font-size: 11px;
    letter-spacing: 0.12em;
    line-height: 1.7;
  }

  .ob-session-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  }

  .ob-session-actions.ob-session-actions--single {
    grid-template-columns: minmax(0, 1fr);
  }

  .ob-session-button {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    position: relative;
    min-height: 50px;
    border-radius: 0;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(255, 255, 255, 0.03);
    color: #effcff;
    cursor: pointer;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.16em;
    text-align: center;
    transition: border-color 0.2s, background 0.2s, transform 0.2s;
  }

  .ob-session-button:hover {
    border-color: rgba(255, 255, 255, 0.3);
    background: rgba(255, 255, 255, 0.06);
    transform: translateY(-1px);
  }

  .ob-session-button--resume {
    border-color: rgba(127, 252, 255, 0.28);
  }

  .ob-session-button--resume:hover {
    border-color: rgba(127, 252, 255, 0.55);
    color: oklch(0.88 0.12 210);
  }

  .ob-session-button--exit {
    border-color: rgba(255, 140, 160, 0.28);
  }

  .ob-session-button--exit:hover {
    border-color: rgba(255, 140, 160, 0.55);
    color: #ffb1c0;
  }

  .ob-session-settings {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .ob-session-settings-card {
    border-radius: 0;
    border: 1px solid rgba(210, 220, 240, 0.08);
    background: rgba(255, 255, 255, 0.02);
    padding: 16px;
  }

  .ob-session-settings-title {
    font-family: "Cormorant Garamond", serif;
    font-size: 22px;
    font-weight: 300;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .ob-session-note {
    margin-top: 8px;
    color: #8ea8ba;
    font-size: 10px;
    letter-spacing: 0.12em;
    line-height: 1.6;
  }

  .ob-session-field + .ob-session-field {
    margin-top: 16px;
  }

  .ob-session-field-head {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    align-items: center;
  }

  .ob-session-field-label {
    color: #dffcff;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.12em;
  }

  .ob-session-value {
    color: #8ea8ba;
    font-size: 10px;
    letter-spacing: 0.12em;
  }

  .ob-session-range {
    width: 100%;
    margin-top: 10px;
    accent-color: #7ffcff;
  }

  .ob-session-toggle {
    display: flex;
    justify-content: space-between;
    gap: 14px;
    align-items: center;
    margin-top: 10px;
    padding: 12px 14px;
    border-radius: 0;
    border: 1px solid rgba(210, 220, 240, 0.08);
    background: rgba(255, 255, 255, 0.02);
  }

  .ob-session-toggle-copy {
    color: #cfe3ed;
    font-size: 10px;
    letter-spacing: 0.1em;
    line-height: 1.7;
  }

  .ob-session-checkbox {
    width: 20px;
    height: 20px;
    accent-color: #7ffcff;
  }

  .ob-session-select {
    width: 100%;
    margin-top: 10px;
    padding: 8px 10px;
    border-radius: 0;
    border: 1px solid rgba(210, 220, 240, 0.16);
    background: rgba(255, 255, 255, 0.04);
    color: #effcff;
    font-family: "JetBrains Mono", monospace;
    font-size: 10px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    accent-color: #7ffcff;
    cursor: pointer;
  }

  .ob-session-select:focus {
    outline: 1px solid rgba(127, 252, 255, 0.4);
  }

  .ob-session-view[hidden] {
    display: none !important;
  }

  .ob-session-instructions-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    margin-top: 16px;
  }

  .ob-session-instruction-item,
  .ob-session-control-row {
    min-width: 0;
    border: 1px solid rgba(210, 220, 240, 0.08);
    background:
      radial-gradient(circle at top left, rgba(127, 252, 255, 0.07), transparent 42%),
      radial-gradient(circle at bottom right, rgba(255, 125, 248, 0.07), transparent 44%),
      rgba(255, 255, 255, 0.02);
  }

  .ob-session-instruction-item {
    padding: 14px 16px;
  }

  .ob-session-instruction-item--wide {
    grid-column: 1 / -1;
  }

  .ob-session-instruction-title,
  .ob-session-control-key {
    font-family: "JetBrains Mono", monospace;
    color: #7ffcff;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  .ob-session-instruction-item:nth-child(even) .ob-session-instruction-title,
  .ob-session-control-row:nth-child(even) .ob-session-control-key {
    color: #ff9df8;
  }

  .ob-session-instruction-body {
    margin-top: 8px;
    color: #d7e7ee;
    font-size: 16px;
    line-height: 1.45;
    overflow-wrap: anywhere;
  }

  .ob-session-control-list {
    display: grid;
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.25fr);
    gap: 8px;
    margin-top: 16px;
  }

  .ob-session-control-row {
    display: contents;
  }

  .ob-session-control-key,
  .ob-session-control-action {
    min-width: 0;
    padding: 11px 12px;
    border: 1px solid rgba(210, 220, 240, 0.08);
    background: rgba(255, 255, 255, 0.02);
    overflow-wrap: anywhere;
  }

  .ob-session-control-action {
    color: #cfe3ed;
    font-size: 15px;
    line-height: 1.35;
  }

  .ob-session-card-actions {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
    margin-top: 16px;
  }

  .ob-session-inline-button {
    min-height: 42px;
    padding: 0 16px;
    border: 1px solid rgba(127, 252, 255, 0.22);
    background: rgba(127, 252, 255, 0.05);
    color: #effcff;
    cursor: pointer;
    font-family: "JetBrains Mono", monospace;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    transition: border-color 0.2s, background 0.2s, transform 0.2s;
  }

  .ob-session-inline-button:hover {
    border-color: rgba(127, 252, 255, 0.48);
    background: rgba(127, 252, 255, 0.1);
    transform: translateY(-1px);
  }

  .ob-session-inline-button--ghost {
    border-color: rgba(210, 220, 240, 0.16);
    background: rgba(255, 255, 255, 0.03);
  }

  .ob-session-inline-button--ghost:hover {
    border-color: rgba(210, 220, 240, 0.3);
    background: rgba(255, 255, 255, 0.06);
  }

  .ob-session-credit-list {
    display: grid;
    gap: 12px;
    margin-top: 16px;
  }

  .ob-session-credit-item {
    padding: 14px 16px;
    border: 1px solid rgba(210, 220, 240, 0.08);
    background: rgba(255, 255, 255, 0.02);
  }

  .ob-session-credit-name {
    color: #effcff;
    font-family: "JetBrains Mono", monospace;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  .ob-session-credit-detail {
    margin-top: 8px;
    color: #cfe3ed;
    font-size: 16px;
    line-height: 1.45;
  }
  .ob-session-credit-link {
    display: inline-block;
    margin-top: 6px;
    font-size: 11px;
    letter-spacing: 2px;
    color: var(--ob-cyan, #00e5ff);
    text-decoration: none;
    overflow-wrap: anywhere;
    word-break: break-word;
    opacity: .7;
    transition: opacity .2s;
  }
  .ob-session-credit-link:hover { opacity: 1; }

  .ob-session-link-grid {
    display: grid;
    gap: 12px;
    margin-top: 16px;
  }

  .ob-session-link {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 14px 16px;
    border: 1px solid rgba(210, 220, 240, 0.08);
    background: rgba(255, 255, 255, 0.02);
    color: #effcff;
    text-decoration: none;
    font-family: "JetBrains Mono", monospace;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    transition: border-color 0.2s, background 0.2s, transform 0.2s;
  }

  .ob-session-link:hover {
    border-color: rgba(127, 252, 255, 0.42);
    background: rgba(127, 252, 255, 0.06);
    transform: translateY(-1px);
  }

  .ob-session-link:focus-visible {
    outline: 1px solid rgba(127, 252, 255, 0.5);
    outline-offset: 2px;
  }

  @media (max-width: 640px) {
    .ob-session-actions {
      grid-template-columns: 1fr;
    }

    .ob-session-instructions-grid,
    .ob-session-control-list {
      grid-template-columns: 1fr;
    }

    .ob-session-launcher {
      top: 10px;
      right: 10px;
      font-size: 9px;
      min-height: 32px;
      padding: 0 12px;
    }

    .ob-session-root {
      padding: 10px;
      padding-top: calc(10px + env(safe-area-inset-top, 0px));
      padding-bottom: max(70px, calc(54px + env(safe-area-inset-bottom, 0px)));
      align-items: flex-start;
    }

    .ob-session-panel {
      width: 100%;
      max-height: calc(
        100dvh
        - (10px + env(safe-area-inset-top, 0px))
        - max(70px, calc(54px + env(safe-area-inset-bottom, 0px)))
      );
    }

    .ob-session-header,
    .ob-session-actions,
    .ob-session-settings {
      padding: 14px 16px;
    }
  }

  @media (max-height: 500px) {
    .ob-session-root {
      padding: 8px;
      padding-top: calc(8px + env(safe-area-inset-top, 0px));
      padding-bottom: max(54px, calc(44px + env(safe-area-inset-bottom, 0px)));
      align-items: flex-start;
    }

    .ob-session-panel {
      max-height: calc(100dvh - (8px + env(safe-area-inset-top, 0px)) - max(54px, calc(44px + env(safe-area-inset-bottom, 0px))));
    }

    .ob-session-title {
      font-size: clamp(20px, 4vw, 30px);
    }

    .ob-session-header,
    .ob-session-actions,
    .ob-session-settings {
      padding: 10px 14px;
    }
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

export class SessionMenu {
  private readonly launcher: HTMLButtonElement;
  private readonly root: HTMLDivElement;
  private readonly title: HTMLDivElement;
  private readonly subtitle: HTMLDivElement;
  private readonly resumeButton: HTMLButtonElement;
  private readonly mainMenuButton: HTMLButtonElement;
  private readonly settingsView: HTMLDivElement;
  private readonly instructionsView: HTMLDivElement;
  private readonly creditsView: HTMLDivElement;
  private readonly openInstructionsButton: HTMLButtonElement;
  private readonly openCreditsButton: HTMLButtonElement;
  private readonly backToSettingsFromInstructionsButton: HTMLButtonElement;
  private readonly backToSettingsButton: HTMLButtonElement;
  private readonly sensitivityInput: HTMLInputElement;
  private readonly sensitivityValue: HTMLSpanElement;
  private readonly soundtrackInput: HTMLInputElement;
  private readonly soundtrackValue: HTMLSpanElement;
  private readonly fullscreenInput: HTMLInputElement;
  private readonly fullscreenValue: HTMLSpanElement;
  private readonly musicInput: HTMLInputElement;
  private readonly musicValue: HTMLSpanElement;
  private readonly sfxInput: HTMLInputElement;
  private readonly sfxValue: HTMLSpanElement;
  private readonly cameraSelect: HTMLSelectElement;
  private readonly collisionVisInput: HTMLInputElement;
  private readonly collisionVisValue: HTMLSpanElement;
  private readonly disposeFullscreenListener: () => void;
  private readonly listenerAbort = new AbortController();
  private disposeRootListeners: (() => void) | null = null;
  private settings = loadSettings();
  private currentConfig: SessionMenuConfig | null = null;

  public onLauncherRequest: (() => void) | null = null;
  public onMainMenu: (() => void) | null = null;
  public onResume: (() => void) | null = null;
  public onSettingsChange: ((settings: SessionSettings) => void) | null = null;

  public constructor() {
    injectStyle();
    const instructionsContent = getInstructionsContent(isTouchDevice());

    this.launcher = document.createElement("button");
    this.launcher.type = "button";
    this.launcher.className = "ob-session-launcher";
    this.launcher.dataset.testid = "session-launcher";
    this.launcher.setAttribute("aria-label", "Settings");
    this.launcher.innerHTML = SESSION_MENU_GEAR_ICON;
    const handleLauncherClick = (): void => this.onLauncherRequest?.();
    const listenerOptions = { signal: this.listenerAbort.signal };
    this.launcher.addEventListener("click", handleLauncherClick, listenerOptions);
    document.body.appendChild(this.launcher);

    this.root = document.createElement("div");
    this.root.className = "ob-session-root";
    this.root.innerHTML = `
      <div class="ob-session-panel">
        <div class="ob-session-header">
          <div class="ob-session-kicker">Session Menu</div>
          <div id="session-menu-title" class="ob-session-title"></div>
          <div id="session-menu-subtitle" class="ob-session-subtitle"></div>
        </div>

        <div class="ob-session-actions">
          <button id="session-menu-resume" type="button" class="ob-session-button ob-session-button--resume"></button>
          <button id="session-menu-main" type="button" class="ob-session-button ob-session-button--exit"></button>
        </div>

        <div class="ob-session-settings">
          <div id="session-menu-settings-view" class="ob-session-view">
            <section class="ob-session-settings-card">
              <div class="ob-session-settings-title">Flight Settings</div>
              <div class="ob-session-note">Changes apply immediately.</div>

              <div class="ob-session-field">
                <div class="ob-session-field-head">
                  <span class="ob-session-field-label">Mouse Sensitivity</span>
                  <span id="session-menu-sensitivity-value" class="ob-session-value"></span>
                </div>
                <input id="session-menu-sensitivity" class="ob-session-range" type="range" min="5" max="40" step="1" />
              </div>

              <div class="ob-session-field">
                <div class="ob-session-field-head">
                  <span class="ob-session-field-label">Soundtrack</span>
                  <span id="session-menu-soundtrack-value" class="ob-session-value"></span>
                </div>
                <label class="ob-session-toggle">
                  <span class="ob-session-toggle-copy">Play music during menus and matches.</span>
                  <input id="session-menu-soundtrack" class="ob-session-checkbox" type="checkbox" />
                </label>
              </div>

              <div class="ob-session-field">
                <div class="ob-session-field-head">
                  <span class="ob-session-field-label">Fullscreen</span>
                  <span id="session-menu-fullscreen-value" class="ob-session-value"></span>
                </div>
                <label class="ob-session-toggle">
                  <span class="ob-session-toggle-copy">Use fullscreen when this browser allows it.</span>
                  <input id="session-menu-fullscreen" class="ob-session-checkbox" type="checkbox" />
                </label>
              </div>

              <div class="ob-session-field">
                <div class="ob-session-field-head">
                  <span class="ob-session-field-label">Music Level</span>
                  <span id="session-menu-music-value" class="ob-session-value"></span>
                </div>
                <input id="session-menu-music" class="ob-session-range" type="range" min="0" max="100" step="1" />
              </div>

              <div class="ob-session-field">
                <div class="ob-session-field-head">
                  <span class="ob-session-field-label">SFX Level</span>
                  <span id="session-menu-sfx-value" class="ob-session-value"></span>
                </div>
                <input id="session-menu-sfx" class="ob-session-range" type="range" min="0" max="100" step="1" />
              </div>

              <div class="ob-session-field">
                <div class="ob-session-field-head">
                  <span class="ob-session-field-label">Default Camera</span>
                </div>
                <select id="session-menu-camera" class="ob-session-select">
                  <option value="first">First Person</option>
                  <option value="third">Third Person</option>
                </select>
              </div>

              <div class="ob-session-field">
                <div class="ob-session-field-head">
                  <span class="ob-session-field-label">Collision Debug</span>
                  <span id="session-menu-collisionvis-value" class="ob-session-value"></span>
                </div>
                <label class="ob-session-toggle">
                  <span class="ob-session-toggle-copy">Overlay wireframe collision volumes — body box, pose hit zones, yellow grab reach, obstacle AABBs and breach bounds. Press [ in-game to toggle.</span>
                  <input id="session-menu-collisionvis" class="ob-session-checkbox" type="checkbox" />
                </label>
              </div>
            </section>

            <section class="ob-session-settings-card">
              <div class="ob-session-settings-title">Instructions</div>
              <div class="ob-session-note">Review objective, round flow, and scoring before launch.</div>
              <div class="ob-session-card-actions">
                <button id="session-menu-open-instructions" type="button" class="ob-session-inline-button">Open Instructions</button>
              </div>
            </section>

            <section class="ob-session-settings-card">
              <div class="ob-session-settings-title">Credits</div>
              <div class="ob-session-note">View music, sound, asset, and project credits.</div>
              <div class="ob-session-card-actions">
                <button id="session-menu-open-credits" type="button" class="ob-session-inline-button">Open Credits</button>
              </div>
            </section>
          </div>

          <div id="session-menu-instructions-view" class="ob-session-view" hidden>
            ${buildInstructionsHtml(instructionsContent)}

            <div class="ob-session-card-actions">
              <button id="session-menu-back-to-settings-from-instructions" type="button" class="ob-session-inline-button ob-session-inline-button--ghost">Back To Settings</button>
            </div>
          </div>

          <div id="session-menu-credits-view" class="ob-session-view" hidden>
            <section class="ob-session-settings-card">
              <div class="ob-session-settings-title">Project Links</div>
              <div class="ob-session-note">External pages open in a new tab.</div>
              <div class="ob-session-link-grid">
                <a class="ob-session-link" href="${GITHUB_REPO_URL}" target="_blank" rel="noreferrer noopener">
                  ${GITHUB_ICON_SVG}
                  <span>GITHUB REPO</span>
                  <span>&nearr;</span>
                </a>
                <a class="ob-session-link" href="${ITCH_IO_URL}" target="_blank" rel="noreferrer noopener">
                  ${ITCH_ICON_SVG}
                  <span>DOTANV.ITCH.IO</span>
                  <span>&nearr;</span>
                </a>
              </div>
            </section>

            <section class="ob-session-settings-card">
              <div class="ob-session-settings-title">Audio Credits</div>
              <div class="ob-session-note">Original soundtrack and sound design for Orbital Breach.</div>
              <div class="ob-session-credit-list">
                ${AUDIO_CREDITS.map((credit) => `
                  <article class="ob-session-credit-item">
                    <div class="ob-session-credit-name">${escapeHtml(credit.title)}</div>
                    <div class="ob-session-credit-detail">${escapeHtml(credit.detail)}</div>
                  </article>
                `).join("")}
              </div>
              <div class="ob-session-link-grid">
                <a class="ob-session-link" href="${NOAM_SOUNDCLOUD_URL}" target="_blank" rel="noreferrer noopener">
                  <span>NOAM OUZANA — SOUNDCLOUD</span>
                  <span>&nearr;</span>
                </a>
              </div>
            </section>

            <section class="ob-session-settings-card">
              <div class="ob-session-settings-title">Asset Credits</div>
              <div class="ob-session-note">3D assets featured in Orbital Breach.</div>
              <div class="ob-session-credit-list">
                ${ASSET_CREDITS.map((credit) => `
                  <article class="ob-session-credit-item">
                    <div class="ob-session-credit-name">${escapeHtml(credit.title)}</div>
                    <div class="ob-session-credit-detail">${escapeHtml(credit.detail)}</div>
                    ${credit.url ? `<a class="ob-session-credit-link" href="${escapeHtml(credit.url)}" target="_blank" rel="noreferrer noopener">${escapeHtml(credit.url)} &nearr;</a>` : ""}
                  </article>
                `).join("")}
              </div>
            </section>

            <div class="ob-session-card-actions">
              <button id="session-menu-back-to-settings" type="button" class="ob-session-inline-button ob-session-inline-button--ghost">Back To Settings</button>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(this.root);

    this.title = this.query("#session-menu-title");
    this.subtitle = this.query("#session-menu-subtitle");
    this.resumeButton = this.query("#session-menu-resume");
    this.mainMenuButton = this.query("#session-menu-main");
    this.settingsView = this.query("#session-menu-settings-view");
    this.instructionsView = this.query("#session-menu-instructions-view");
    this.creditsView = this.query("#session-menu-credits-view");
    this.openInstructionsButton = this.query("#session-menu-open-instructions");
    this.openCreditsButton = this.query("#session-menu-open-credits");
    this.backToSettingsFromInstructionsButton = this.query("#session-menu-back-to-settings-from-instructions");
    this.backToSettingsButton = this.query("#session-menu-back-to-settings");
    this.sensitivityInput = this.query("#session-menu-sensitivity");
    this.sensitivityValue = this.query("#session-menu-sensitivity-value");
    this.soundtrackInput = this.query("#session-menu-soundtrack");
    this.soundtrackValue = this.query("#session-menu-soundtrack-value");
    this.fullscreenInput = this.query("#session-menu-fullscreen");
    this.fullscreenValue = this.query("#session-menu-fullscreen-value");
    this.musicInput = this.query("#session-menu-music");
    this.musicValue = this.query("#session-menu-music-value");
    this.sfxInput = this.query("#session-menu-sfx");
    this.sfxValue = this.query("#session-menu-sfx-value");
    this.cameraSelect = this.query("#session-menu-camera");
    this.collisionVisInput = this.query("#session-menu-collisionvis");
    this.collisionVisValue = this.query("#session-menu-collisionvis-value");

    const handleResumeClick = (): void => this.onResume?.();
    const handleMainMenuClick = (): void => this.onMainMenu?.();
    const handleOpenInstructionsClick = (): void => this.showView("instructions");
    const handleOpenCreditsClick = (): void => this.showView("credits");
    const handleBackToSettingsFromInstructionsClick = (): void => this.showView("settings");
    const handleBackToSettingsClick = (): void => this.showView("settings");
    const handleSensitivityInput = (): void => {
      this.settings.mouseSensitivity = Number(this.sensitivityInput.value) / 10000;
      this.persistSettings();
      this.renderSettings();
      this.onSettingsChange?.(this.getSettings());
    };
    const handleSoundtrackChange = (): void => {
      this.settings.soundtrackEnabled = this.soundtrackInput.checked;
      this.persistSettings();
      this.renderSettings();
      this.onSettingsChange?.(this.getSettings());
    };
    const handleFullscreenChange = (): void => {
      this.settings.fullscreenEnabled = this.fullscreenInput.checked;
      this.persistSettings();
      this.renderSettings();
      this.onSettingsChange?.(this.getSettings());
    };
    const handleMusicInput = (): void => {
      this.settings.musicVolume = Number(this.musicInput.value);
      this.persistSettings();
      this.renderSettings();
      this.onSettingsChange?.(this.getSettings());
    };
    const handleSfxInput = (): void => {
      this.settings.sfxVolume = Number(this.sfxInput.value);
      this.persistSettings();
      this.renderSettings();
      this.onSettingsChange?.(this.getSettings());
    };
    const handleCameraChange = (): void => {
      this.settings.defaultCameraMode = this.cameraSelect.value === "third" ? "third" : "first";
      this.persistSettings();
      this.renderSettings();
      this.onSettingsChange?.(this.getSettings());
    };
    const handleCollisionVisChange = (): void => {
      this.settings.collisionVisEnabled = this.collisionVisInput.checked;
      this.persistSettings();
      this.renderSettings();
      this.onSettingsChange?.(this.getSettings());
    };

    this.resumeButton.addEventListener("click", handleResumeClick, listenerOptions);
    this.mainMenuButton.addEventListener("click", handleMainMenuClick, listenerOptions);
    this.openInstructionsButton.addEventListener("click", handleOpenInstructionsClick, listenerOptions);
    this.openCreditsButton.addEventListener("click", handleOpenCreditsClick, listenerOptions);
    this.backToSettingsFromInstructionsButton.addEventListener("click", handleBackToSettingsFromInstructionsClick, listenerOptions);
    this.backToSettingsButton.addEventListener("click", handleBackToSettingsClick, listenerOptions);
    this.sensitivityInput.addEventListener("input", handleSensitivityInput, listenerOptions);
    this.soundtrackInput.addEventListener("change", handleSoundtrackChange, listenerOptions);
    this.fullscreenInput.addEventListener("change", handleFullscreenChange, listenerOptions);
    this.musicInput.addEventListener("input", handleMusicInput, listenerOptions);
    this.sfxInput.addEventListener("input", handleSfxInput, listenerOptions);
    this.cameraSelect.addEventListener("change", handleCameraChange, listenerOptions);
    this.collisionVisInput.addEventListener("change", handleCollisionVisChange, listenerOptions);
    this.disposeFullscreenListener = onFullscreenChange(() => {
      this.syncFullscreenFromBrowser();
    });
    this.disposeRootListeners = () => {
      this.launcher.removeEventListener("click", handleLauncherClick);
      this.resumeButton.removeEventListener("click", handleResumeClick);
      this.mainMenuButton.removeEventListener("click", handleMainMenuClick);
      this.openInstructionsButton.removeEventListener("click", handleOpenInstructionsClick);
      this.openCreditsButton.removeEventListener("click", handleOpenCreditsClick);
      this.backToSettingsFromInstructionsButton.removeEventListener("click", handleBackToSettingsFromInstructionsClick);
      this.backToSettingsButton.removeEventListener("click", handleBackToSettingsClick);
      this.sensitivityInput.removeEventListener("input", handleSensitivityInput);
      this.soundtrackInput.removeEventListener("change", handleSoundtrackChange);
      this.fullscreenInput.removeEventListener("change", handleFullscreenChange);
      this.musicInput.removeEventListener("input", handleMusicInput);
      this.sfxInput.removeEventListener("input", handleSfxInput);
      this.cameraSelect.removeEventListener("change", handleCameraChange);
      this.collisionVisInput.removeEventListener("change", handleCollisionVisChange);
    };

    this.renderSettings();
  }

  public getSettings(): SessionSettings {
    return { ...this.settings };
  }

  public isOpen(): boolean {
    return this.root.style.display === "flex";
  }

  public open(config: SessionMenuConfig, initialView: SessionMenuView = "settings"): void {
    this.currentConfig = config;
    this.title.textContent = config.title;
    this.subtitle.textContent = config.subtitle;

    if (config.resumeLabel) {
      this.resumeButton.style.display = "flex";
      this.resumeButton.textContent = config.resumeLabel;
    } else {
      this.resumeButton.style.display = "none";
    }

    if (config.mainMenuLabel) {
      this.mainMenuButton.style.display = "flex";
      this.mainMenuButton.textContent = config.mainMenuLabel;
    } else {
      this.mainMenuButton.style.display = "none";
    }

    const actions = this.root.querySelector<HTMLElement>(".ob-session-actions");
    actions?.classList.toggle(
      "ob-session-actions--single",
      !config.resumeLabel || !config.mainMenuLabel,
    );

    this.showView(initialView);
    this.root.style.display = "flex";
  }

  public close(): void {
    this.showView("settings");
    this.root.style.display = "none";
  }

  public setLauncherVisible(visible: boolean): void {
    this.launcher.style.display = visible ? "inline-flex" : "none";
  }

  public syncFullscreenFromBrowser(notify = true): void {
    const fullscreenEnabled = isFullscreenSupported() && isApparentFullscreen();
    if (this.settings.fullscreenEnabled === fullscreenEnabled) {
      this.renderSettings();
      return;
    }

    this.settings.fullscreenEnabled = fullscreenEnabled;
    this.persistSettings();
    this.renderSettings();
    if (notify) this.onSettingsChange?.(this.getSettings());
  }

  public dispose(): void {
    this.listenerAbort.abort();
    this.disposeRootListeners?.();
    this.disposeRootListeners = null;
    this.disposeFullscreenListener();
    this.root.remove();
    this.launcher.remove();
  }

  private persistSettings(): void {
    optionalStorage.setItem(STORAGE_KEYS.mouseSensitivity, String(this.settings.mouseSensitivity));
    optionalStorage.setItem(STORAGE_KEYS.musicVolume, String(this.settings.musicVolume));
    optionalStorage.setItem(STORAGE_KEYS.fullscreenEnabled, String(this.settings.fullscreenEnabled));
    optionalStorage.setItem(STORAGE_KEYS.sfxVolume, String(this.settings.sfxVolume));
    optionalStorage.setItem(STORAGE_KEYS.defaultCameraMode, this.settings.defaultCameraMode);
    optionalStorage.setItem(STORAGE_KEYS.collisionVisEnabled, String(this.settings.collisionVisEnabled));
  }

  private renderSettings(): void {
    this.sensitivityInput.value = String(Math.round(this.settings.mouseSensitivity * 10000));
    this.sensitivityValue.textContent = `${(this.settings.mouseSensitivity * 1000).toFixed(1)}x`;
    this.soundtrackInput.checked = this.settings.soundtrackEnabled;
    this.soundtrackValue.textContent = this.settings.soundtrackEnabled ? "On" : "Off";
    const fullscreenSupported = isFullscreenSupported();
    this.fullscreenInput.checked = this.settings.fullscreenEnabled && fullscreenSupported;
    this.fullscreenInput.disabled = !fullscreenSupported;
    this.fullscreenValue.textContent = fullscreenSupported
      ? (this.settings.fullscreenEnabled ? "On" : "Off")
      : "Unavailable";
    this.musicInput.value = String(this.settings.musicVolume);
    this.musicValue.textContent = `${Math.round(this.settings.musicVolume)}%`;
    this.sfxInput.value = String(this.settings.sfxVolume);
    this.sfxValue.textContent = `${Math.round(this.settings.sfxVolume)}%`;
    this.cameraSelect.value = this.settings.defaultCameraMode;
    this.collisionVisInput.checked = this.settings.collisionVisEnabled;
    this.collisionVisValue.textContent = this.settings.collisionVisEnabled ? "On" : "Off";
  }

  private showView(view: SessionMenuView): void {
    this.settingsView.hidden = view !== "settings";
    this.instructionsView.hidden = view !== "instructions";
    this.creditsView.hidden = view !== "credits";

    if (!this.currentConfig) return;

    if (view === "instructions") {
      const instructionsContent = getInstructionsContent(isTouchDevice());
      this.title.textContent = instructionsContent.title;
      this.subtitle.textContent = instructionsContent.subtitle;
      return;
    }

    if (view === "credits") {
      this.title.textContent = "Credits";
      this.subtitle.textContent = "Music, sound, asset, and project credits for Orbital Breach.";
      return;
    }

    this.title.textContent = this.currentConfig.title;
    this.subtitle.textContent = this.currentConfig.subtitle;
  }

  private query<T extends HTMLElement>(selector: string): T {
    return this.root.querySelector<T>(selector) as T;
  }
}

export function buildInstructionsHtml(content: InstructionsContent): string {
  const controlsHtml = content.controls.length > 0
    ? `
      <section class="ob-session-settings-card">
        <div class="ob-session-settings-title">Controls</div>
        <div class="ob-session-note">Keyboard and mouse bindings from the quick reference.</div>
        <div class="ob-session-control-list">
          ${content.controls.map((control) => `
            <div class="ob-session-control-row">
              <div class="ob-session-control-key">${escapeHtml(control.input)}</div>
              <div class="ob-session-control-action">${escapeHtml(control.action)}</div>
            </div>
          `).join("")}
        </div>
      </section>
    `
    : "";

  return `
    ${controlsHtml}

    <section class="ob-session-settings-card">
      <div class="ob-session-settings-title">Objective</div>
      <div class="ob-session-note">Cyan and Magenta fight to breach the opposing room.</div>
      <div class="ob-session-instructions-grid">
        ${content.objective.map((item) => buildInstructionItem(item)).join("")}
      </div>
    </section>

    <section class="ob-session-settings-card">
      <div class="ob-session-settings-title">Round Flow</div>
      <div class="ob-session-note">From breach-room launch to zero-G freeze fight.</div>
      <div class="ob-session-instructions-grid">
        ${content.roundFlow.map((item) => buildInstructionItem(item)).join("")}
      </div>
    </section>

    <section class="ob-session-settings-card">
      <div class="ob-session-settings-title">Winning</div>
      <div class="ob-session-note">How rounds score, how matches end, and what happens on timeout.</div>
      <div class="ob-session-instructions-grid">
        ${content.winningScenarios.map((item) => buildInstructionItem(item, true)).join("")}
      </div>
    </section>
  `;
}

function buildInstructionItem(item: { title: string; body: string }, wide = false): string {
  return `
    <article class="ob-session-instruction-item${wide ? " ob-session-instruction-item--wide" : ""}">
      <div class="ob-session-instruction-title">${escapeHtml(item.title)}</div>
      <div class="ob-session-instruction-body">${escapeHtml(item.body)}</div>
    </article>
  `;
}

function loadSettings(): SessionSettings {
  const rawSensitivity = optionalStorage.getItem(STORAGE_KEYS.mouseSensitivity);
  const sensitivity = rawSensitivity !== null ? parseFloat(rawSensitivity) : DEFAULT_SETTINGS.mouseSensitivity;
  // Always default music to ON — never persist "off" state across sessions.
  // Stale "0" values from prior sessions would silently gate all audio on mobile.
  optionalStorage.removeItem(STORAGE_KEYS.soundtrackEnabled);
  const fullscreenEnabled = isFullscreenSupported()
    ? optionalStorage.getItem(STORAGE_KEYS.fullscreenEnabled)
    : "false";
  const rawMusicVolume = optionalStorage.getItem(STORAGE_KEYS.musicVolume);
  const musicVolume = rawMusicVolume !== null ? parseFloat(rawMusicVolume) : DEFAULT_SETTINGS.musicVolume;
  const rawSfxVolume = optionalStorage.getItem(STORAGE_KEYS.sfxVolume);
  const sfxVolume = rawSfxVolume !== null ? parseFloat(rawSfxVolume) : DEFAULT_SETTINGS.sfxVolume;
  const savedCameraMode = optionalStorage.getItem(STORAGE_KEYS.defaultCameraMode);

  return {
    mouseSensitivity: Number.isFinite(sensitivity) ? clamp(sensitivity, 0.0005, 0.004) : DEFAULT_SETTINGS.mouseSensitivity,
    soundtrackEnabled: true,
    fullscreenEnabled: fullscreenEnabled == null ? DEFAULT_SETTINGS.fullscreenEnabled : fullscreenEnabled === "true",
    musicVolume: Number.isFinite(musicVolume) ? clamp(musicVolume, 0, 100) : DEFAULT_SETTINGS.musicVolume,
    sfxVolume: Number.isFinite(sfxVolume) ? clamp(sfxVolume, 0, 100) : DEFAULT_SETTINGS.sfxVolume,
    defaultCameraMode: savedCameraMode === "third" ? "third" : "first",
    collisionVisEnabled: optionalStorage.getItem(STORAGE_KEYS.collisionVisEnabled) === "true",
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
