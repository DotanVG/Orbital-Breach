import { MAX_LAUNCH_SPEED } from '../../../shared/constants';
import type { DamageState, EnemyPlayerInfo, FullPlayerInfo } from '../../../shared/schema';
import { isTouchDevice } from '../platform';
import { isInstructionsActivationKey } from '../input/instructionsInput';
import { createHudView, type HudElements } from './hud/hudView';
import { buildScoreboardHtml } from './hud/scoreboard';
import type { TutorialPrompt } from './hud/tutorial';
import * as THREE from 'three';
import { formatDistance, placeDestination } from './hud/destination';
import { inflateRect, placeHudHint, type HudRect } from './hud/hintPlacement';

const IS_MOBILE = isTouchDevice();
const CONTROL_SELECTOR = '#hud-help-toggle, .ob-session-launcher, .mob-btn, .mob-joystick-zone, .mob-power-track';
const HINT_GAP = 8;
const LAYOUT_REFRESH_SECONDS = 0.25;
const RETICLE_SIZE = 46;

export type GamePhase = 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'ROUND_END';

export interface TeamHintPalette {
  textColor: string;
  glowColor: string;
  panelBg: string;
  powerGradient: string;
}

export function getTeamHintPalette(team: 0 | 1): TeamHintPalette {
  return team === 0
    ? {
        textColor: '#aaffff',
        glowColor: '#00ffff',
        panelBg: 'rgba(0,8,8,0.9)',
        powerGradient: 'linear-gradient(90deg, rgba(116, 245, 255, 0.98), rgba(255, 223, 127, 0.92))',
      }
    : {
        textColor: '#ffaaff',
        glowColor: '#ff00ff',
        panelBg: 'rgba(8,0,8,0.9)',
        powerGradient: 'linear-gradient(90deg, rgba(255, 130, 239, 0.98), rgba(255, 214, 122, 0.92))',
      };
}

export function buildRoundEndHtml(
  result:
    | "tie"
    | { team: 0 | 1; kind?: "breach"; matchScore?: { team0: number; team1: number } }
    | { team: 0 | 1; kind: "freeze"; enemyTeam: 0 | 1; matchScore?: { team0: number; team1: number } }
    | { team: 0 | 1; kind: "disconnect" },
): string {
  if (result === "tie") {
    return `<span class="ob-round-end__line"><span class="ob-round-end__text">TIE</span></span>`;
  }

  const teamHtml = buildRoundEndTeamSpan(result.team);

  if (result.kind === "disconnect") {
    const disconnectedTeam = (1 - result.team) as 0 | 1;
    return `<span class="ob-round-end__line"><span class="ob-round-end__text">TECHNICAL WIN!</span></span><span class="ob-round-end__line"><span class="ob-round-end__text">All humans on </span>${buildRoundEndTeamSpan(disconnectedTeam)}<span class="ob-round-end__text"> disconnected</span></span>`;
  }

  if (result.matchScore) {
    return `<span class="ob-round-end__line">${teamHtml}<span class="ob-round-end__text">WINS</span><span class="ob-round-end__score">${result.matchScore.team0} - ${result.matchScore.team1}</span></span>`;
  }

  if (result.kind === "freeze") {
    return `<span class="ob-round-end__line">${teamHtml}<span class="ob-round-end__text">FROZE</span>${buildRoundEndTeamSpan(result.enemyTeam)}</span>`;
  }

  return `<span class="ob-round-end__line">${teamHtml}<span class="ob-round-end__text">BREACHED</span></span>`;
}

function buildRoundEndTeamSpan(team: 0 | 1): string {
  const teamLabel = team === 0 ? "CYAN" : "MAGENTA";
  const teamClass = team === 0
    ? "ob-round-end__team ob-round-end__team--cyan"
    : "ob-round-end__team ob-round-end__team--magenta";
  return `<span class="${teamClass}">${teamLabel}</span>`;
}

export interface HudState {
  score: { team0: number; team1: number };
  phase: GamePhase;
  countdown: number;
  roundTimeRemaining: number;
  playerPhase: string;
  launchPower: number;
  maxLaunchPower: number;
  nearBar: boolean;
  damage: DamageState;
  showPing: boolean;
  tabHeld: boolean;
  ownTeam: FullPlayerInfo[];
  enemyTeam: EnemyPlayerInfo[];
  tutorialPrompt: TutorialPrompt | null;
  helpVisible: boolean;
  introVisible: boolean;
  dt: number;
  team: 0 | 1;
}

export class HUD {
  private view: HudElements;
  private hitConfirmTeam: 0 | 1 = 0;
  private hitConfirmTimer = 0;
  private readonly markerPoint = new THREE.Vector3();
  private guidanceOpacity = -1;
  private tutorialKey = '';
  private damageHtml = '';
  private layoutKey = '';
  private layoutAge = 0;
  /** Buttons and joystick on screen, with a gap around each. Nothing may cover them. */
  private controls: HTMLElement[] = [];
  private controlRects: HudRect[] = [];
  /** Score, cards and prompts: marker labels stay readable beside them. */
  private hintRects: HudRect[] = [];
  private readonly labelSizes = new Map<HTMLElement, { key: string; width: number; height: number }>();
  public onHelpToggle: (() => void) | null = null;
  public onIntroDismiss: (() => void) | null = null;

  public constructor(arcadeMode = false) {
    this.view = createHudView();
    this.view.root.classList.toggle('ob-hud-root--touch', IS_MOBILE);
    this.view.root.classList.toggle('ob-hud-root--arcade', arcadeMode);
    this.view.helpToggle.onclick = () => this.onHelpToggle?.();
    // H remains the keyboard shortcut; Space belongs to launch even on a focused launcher.
    const preventKeyboardToggle = (event: KeyboardEvent): void => {
      if (isInstructionsActivationKey(event.code)) event.preventDefault();
    };
    this.view.helpToggle.addEventListener('keydown', preventKeyboardToggle);
    this.view.helpToggle.addEventListener('keyup', preventKeyboardToggle);
    this.view.helpClose.onclick = () => this.onHelpToggle?.();
    this.view.introClose.onclick = () => this.onIntroDismiss?.();
    this.view.help.addEventListener('keydown', (event) => {
      if (event.key === 'Tab') {
        event.preventDefault();
        this.view.helpClose.focus();
      }
    });
  }

  public setHelpVisible(visible: boolean): void {
    this.view.help.classList.toggle('ob-help-visible', visible);
    this.view.help.setAttribute('aria-hidden', String(!visible));
    this.view.helpToggle.setAttribute('aria-expanded', String(visible));
    if (visible) this.view.helpClose.focus();
    else {
      this.view.helpClose.blur();
      this.view.helpToggle.blur();
    }
  }

  public updateNavigation(
    camera: THREE.PerspectiveCamera,
    position: THREE.Vector3,
    goal: THREE.Vector3 | null,
    goalName: string,
    grab: THREE.Vector3 | null,
    grabName: string,
    pulseGate: boolean,
    guidanceOpacity = 1,
  ): void {
    if (guidanceOpacity !== this.guidanceOpacity) {
      this.guidanceOpacity = guidanceOpacity;
      for (const el of [this.view.destination, this.view.cue, this.view.grab]) {
        el.style.opacity = String(guidanceOpacity);
        el.setAttribute('aria-hidden', String(guidanceOpacity === 0));
      }
    }
    camera.updateMatrixWorld();
    this.view.destination.style.setProperty('--gate-color', goalName.startsWith('CYAN') ? '#aaffff' : '#ff9df1');
    this.renderMarker(this.view.destination, camera, position, goal, goalName, pulseGate);
    this.renderMarker(this.view.cue, camera, position, grab, grabName, true);
  }

  private renderMarker(
    el: HTMLDivElement,
    camera: THREE.PerspectiveCamera,
    position: THREE.Vector3,
    target: THREE.Vector3 | null,
    name: string,
    pulse: boolean,
  ): void {
    el.style.display = target ? 'block' : 'none';
    if (!target) return;
    this.markerPoint.copy(target).applyMatrix4(camera.matrixWorldInverse);
    const placement = placeDestination(this.markerPoint, innerWidth, innerHeight, camera.fov);
    const bounds = screenBounds();
    const half = RETICLE_SIZE / 2;
    const wanted = { left: placement.x - half, top: placement.y - half, width: RETICLE_SIZE, height: RETICLE_SIZE };
    const reticleAt = placeHudHint(wanted, bounds, this.controlRects) ?? wanted;
    el.style.left = `${reticleAt.left + half}px`;
    el.style.top = `${reticleAt.top + half}px`;
    el.classList.toggle('is-edge', placement.edge);
    el.classList.toggle('ob-cue-pulse', pulse);
    const reticle = el.querySelector<HTMLElement>('.ob-marker__reticle')!;
    setText(reticle, placement.edge ? '↑' : el === this.view.cue ? '⊙' : '◇');
    reticle.style.transform = placement.edge ? `rotate(${placement.angle}deg)` : '';
    const distance = formatDistance(position.distanceTo(target));
    setText(el.querySelector('span')!, name);
    setText(el.querySelector('b')!, distance);

    // Keep the name readable and off the controls; the reticle stays on its world target.
    const label = el.querySelector<HTMLElement>('.ob-marker__label')!;
    const size = this.labelSize(label, `${name}|${distance.length}|${innerWidth}`);
    const labelWanted = {
      left: reticleAt.left + half - size.width / 2,
      top: el === this.view.cue ? reticleAt.top - 6 - size.height : reticleAt.top + RETICLE_SIZE,
      width: size.width,
      height: size.height,
    };
    const labelAt = placeHudHint(labelWanted, bounds, [...this.controlRects, ...this.hintRects, reticleAt]);
    label.style.visibility = labelAt ? '' : 'hidden';
    if (!labelAt) return;
    label.style.translate = `${labelAt.left - labelWanted.left}px ${labelAt.top - labelWanted.top}px`;
  }

  /** Monospace: the size depends on the name and digit count. layoutHints clears the cache for font loads. */
  private labelSize(label: HTMLElement, key: string): { width: number; height: number } {
    let size = this.labelSizes.get(label);
    if (size?.key !== key) {
      size = { key, width: label.offsetWidth, height: label.offsetHeight };
      this.labelSizes.set(label, size);
    }
    return size;
  }

  public setVisible(visible: boolean): void {
    this.view.root.style.display = visible ? "block" : "none";
  }

  public showRoundEnd(message: string): void {
    this.view.roundEnd.innerHTML = message;
    this.view.roundEnd.style.display = 'flex';
  }

  public hideRoundEnd(): void {
    this.view.roundEnd.style.display = 'none';
  }

  public triggerHitConfirm(team: 0 | 1): void {
    this.hitConfirmTeam = team;
    this.hitConfirmTimer = 0.14;
  }

  public update(state: HudState): void {
    this.view.root.classList.toggle("ob-hud-root--cyan", state.team === 0);
    this.view.root.classList.toggle("ob-hud-root--magenta", state.team === 1);

    this.renderScore(state.phase, state.score);
    this.renderRoundTimer(state.phase, state.roundTimeRemaining);
    this.renderCountdown(state.phase, state.countdown);
    this.renderCrosshair(state.dt);
    this.renderGrabPrompt(state.playerPhase, state.nearBar, state.damage, state.team);
    this.renderPowerBar(state.playerPhase, state.launchPower, state.maxLaunchPower, state.team);
    this.renderDamage(state.damage);
    this.renderTutorial(state.phase, state.tutorialPrompt, state.team);
    this.renderScoreboard(state.tabHeld, state.ownTeam, state.enemyTeam, state.showPing, state.team);
    this.view.help.classList.toggle("ob-help-visible", state.helpVisible);
    this.view.intro.style.display = state.introVisible && !state.helpVisible
      && (state.phase === 'COUNTDOWN' || state.phase === 'PLAYING') ? 'block' : 'none';
    this.layoutHints(state.dt);
  }

  /** Move hint panels off the controls. Measures the DOM only when something visible changed,
   * plus a slow refresh for fonts, safe areas and controls toggled elsewhere. */
  private layoutHints(dt: number): void {
    // Most useful first: when a tiny screen has no room left, the last ones hide.
    const hints = [this.view.powerWrap, this.view.grab, this.view.tutorial, this.view.damage, this.view.intro];
    const key = [innerWidth, innerHeight, this.view.grab.textContent, this.tutorialKey, this.damageHtml,
      ...[...hints, ...this.controls].map(el => el.style.display)].join('|');
    this.layoutAge += dt;
    if (key === this.layoutKey && this.layoutAge < LAYOUT_REFRESH_SECONDS) return;
    this.layoutKey = key;
    this.layoutAge = 0;
    this.labelSizes.clear();

    this.controls = [...document.querySelectorAll<HTMLElement>(CONTROL_SELECTOR)];
    const measure = (el: HTMLElement): HudRect[] => {
      const rect = el.getBoundingClientRect();
      return rect.width && rect.height ? [inflateRect(rect, HINT_GAP)] : [];
    };
    this.controlRects = this.controls.flatMap(measure);
    this.hintRects = measure(this.view.scoreWrap);
    const crosshair = measure(this.view.crosshair);
    for (const el of hints) {
      el.style.translate = '';
      el.style.visibility = '';
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      const taken = [...this.controlRects, ...this.hintRects];
      const spot = placeHudHint(rect, screenBounds(), [...taken, ...crosshair]) ?? placeHudHint(rect, screenBounds(), taken);
      if (!spot) {
        el.style.visibility = 'hidden';
        continue;
      }
      el.style.translate = `${spot.left - rect.left}px ${spot.top - rect.top}px`;
      this.hintRects.push(inflateRect(spot, HINT_GAP));
    }
  }

  private renderScore(
    phase: GamePhase,
    score: { team0: number; team1: number },
  ): void {
    const show = phase !== 'LOBBY';
    this.view.scoreWrap.style.display = show ? 'flex' : 'none';
    if (!show) return;

    this.view.score.textContent = `${score.team0}  -  ${score.team1}`;
    this.view.scoreTeam0.style.opacity = '1';
    this.view.scoreTeam1.style.opacity = '1';
  }

  private renderRoundTimer(phase: GamePhase, roundTimeRemaining: number): void {
    const show = phase === 'COUNTDOWN' || phase === 'PLAYING';
    this.view.roundTimer.style.display = show ? 'block' : 'none';
    if (!show) return;

    const totalSeconds = Math.max(0, Math.ceil(roundTimeRemaining));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    this.view.roundTimer.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }

  private renderCountdown(phase: GamePhase, countdown: number): void {
    if (phase === 'COUNTDOWN' && countdown > 0) {
      this.view.countdown.style.display = 'block';
      this.view.countdown.textContent = String(Math.ceil(countdown));
    } else {
      this.view.countdown.style.display = 'none';
    }
  }

  private renderCrosshair(dt: number): void {
    this.hitConfirmTimer = Math.max(0, this.hitConfirmTimer - dt);
    const pulse = this.hitConfirmTimer > 0 ? this.hitConfirmTimer / 0.14 : 0;
    const glowColor = this.hitConfirmTeam === 0 ? '#00ffff' : '#ff00ff';
    const scale = 1 + pulse * 0.5;
    const size = 6 + pulse * 2;

    this.view.crosshair.style.width = `${size.toFixed(2)}px`;
    this.view.crosshair.style.height = `${size.toFixed(2)}px`;
    this.view.crosshair.style.transform = `translate(-50%,-50%) scale(${scale.toFixed(3)})`;
    this.view.crosshair.style.background = pulse > 0 ? glowColor : '#ffffff';
    this.view.crosshair.style.opacity = pulse > 0 ? '1' : '0.85';
    this.view.crosshair.style.boxShadow = pulse > 0
      ? `0 0 ${12 + pulse * 10}px ${glowColor}`
      : '0 0 8px rgba(255,255,255,0.3)';
  }

  private renderGrabPrompt(
    playerPhase: string,
    nearBar: boolean,
    damage: DamageState,
    team: 0 | 1,
  ): void {
    const el = this.view.grab;
    const palette = getTeamHintPalette(team);
    let promptText = '';
    let show = false;

    if (playerPhase === 'AIMING') {
      if (!IS_MOBILE) {
        show = true;
        promptText = 'Pull mouse down to charge power - release [SPACE] to launch';
        el.style.fontSize = '14px';
        el.style.color = palette.textColor;
        el.style.textShadow = `0 0 8px ${palette.glowColor}`;
      }
    } else if (playerPhase === 'GRABBING') {
      show = true;
      promptText = IS_MOBILE
        ? 'Hold LAUNCH and drag down to charge'
        : 'Hold [SPACE] to aim';
      el.style.fontSize = IS_MOBILE ? '13px' : '15px';
      el.style.color = palette.textColor;
      el.style.textShadow = `0 0 8px ${palette.glowColor}`;
    } else if (
      nearBar
      && (playerPhase === 'FLOATING' || playerPhase === 'BREACH')
      && !damage.leftArm
      && !damage.frozen
    ) {
      if (!IS_MOBILE) {
        show = true;
        promptText = '[E]  GRAB BAR';
        el.style.fontSize = '17px';
        el.style.color = palette.textColor;
        el.style.textShadow = `0 0 8px ${palette.glowColor}`;
      }
    }

    el.style.display = show ? 'block' : 'none';
    if (show) setText(el, promptText);
  }

  private renderPowerBar(
    playerPhase: string,
    launchPower: number,
    maxLaunchPower: number,
    team: 0 | 1,
  ): void {
    if (IS_MOBILE) {
      this.view.powerWrap.style.display = 'none';
      return;
    }

    const showBar = playerPhase === 'GRABBING' || playerPhase === 'AIMING';
    this.view.powerWrap.style.display = showBar ? 'block' : 'none';

    // Bar uses absolute MAX_LAUNCH_SPEED as its 100% mark so leg damage shows
    // as a cap the player can *see* — the charge refuses to climb past the
    // wounded-leg fraction even though the bar is still scaled to full power.
    const denominator = MAX_LAUNCH_SPEED > 0 ? MAX_LAUNCH_SPEED : 1;
    const pct = (launchPower / denominator) * 100;
    const capPct = (maxLaunchPower / denominator) * 100;
    this.view.powerBar.style.width = `${pct.toFixed(1)}%`;
    this.view.powerLabel.textContent = capPct < 99.9
      ? `POWER  ${Math.round(pct)}% (CAP ${Math.round(capPct)}%)`
      : `POWER  ${Math.round(pct)}%`;
    const palette = getTeamHintPalette(team);
    this.view.powerBar.style.background = palette.powerGradient;
    this.view.powerLabel.style.color = palette.textColor;
    this.view.powerLabel.style.textShadow = `0 0 8px ${palette.glowColor}`;
  }

  private renderDamage(damage: DamageState): void {
    const parts: Array<{ label: string; tone: "danger" | "warn" | "info" }> = [];
    if (damage.frozen) parts.push({ label: "FROZEN", tone: "danger" });
    if (damage.leftArm) parts.push({ label: "LEFT ARM OFFLINE", tone: "warn" });
    if (damage.rightArm) parts.push({ label: "RIGHT ARM OFFLINE", tone: "warn" });
    if (damage.leftLeg && damage.rightLeg) {
      parts.push({ label: "BOTH LEGS 50% LAUNCH", tone: "info" });
    } else if (damage.leftLeg) {
      parts.push({ label: "LEFT LEG 75% LAUNCH", tone: "info" });
    } else if (damage.rightLeg) {
      parts.push({ label: "RIGHT LEG 75% LAUNCH", tone: "info" });
    }

    this.view.damage.style.display = parts.length > 0 ? "flex" : "none";
    const html = parts
      .map((part) => `<span class="ob-damage-pill ob-damage-pill--${part.tone}">${part.label}</span>`)
      .join("");
    if (html === this.damageHtml) return;
    this.damageHtml = html;
    this.view.damage.innerHTML = html;
  }

  private renderScoreboard(
    tabHeld: boolean,
    ownTeam: FullPlayerInfo[],
    enemyTeam: EnemyPlayerInfo[],
    showPing: boolean,
    team: 0 | 1,
  ): void {
    this.view.tab.style.display = tabHeld ? 'block' : 'none';
    if (tabHeld) {
      this.view.tab.innerHTML = buildScoreboardHtml(ownTeam, enemyTeam, {
        ownTeamId: team,
        showPing,
      });
    }
  }

  private renderTutorial(
    phase: GamePhase,
    prompt: TutorialPrompt | null,
    team: 0 | 1,
  ): void {
    const show = prompt !== null && (phase === "COUNTDOWN" || phase === "PLAYING");
    const key = show && prompt ? `${team}|${prompt.progress}|${prompt.title}|${prompt.body}|${prompt.completed.join()}` : `hidden|${prompt?.body ?? ''}`;
    if (key === this.tutorialKey) return;
    this.tutorialKey = key;
    this.view.root.dataset.cue = show ? prompt?.cue ?? '' : '';
    this.view.tutorialBody.textContent = prompt?.body ?? 'Float through the enemy gate or freeze every enemy to score.';
    this.view.tutorial.style.display = show ? "block" : "none";
    if (!show || !prompt) return;

    this.view.tutorial.classList.toggle("ob-tutorial--cyan", team === 0);
    this.view.tutorial.classList.toggle("ob-tutorial--magenta", team === 1);
    this.view.tutorialStep.textContent = prompt.progress;
    this.view.tutorialTitle.textContent = prompt.title;
    for (let i = 0; i < this.view.tutorialProgress.children.length; i++) {
      const el = this.view.tutorialProgress.children[i];
      el.classList.toggle('is-done', prompt.completed[i]);
      el.classList.toggle('is-next', i === prompt.completed.indexOf(false));
      el.textContent = prompt.completed[i] ? '✓' : ['⊙', '↗', '❄', '◇'][i];
      el.setAttribute('aria-label', `${['Grab', 'Launch', 'Fire', 'Breach'][i]}: ${prompt.completed[i] ? 'done' : 'pending'}`);
    }
  }
}

/** Usable screen area for hints, with a small margin. */
function screenBounds(): HudRect {
  return { left: HINT_GAP, top: HINT_GAP, width: innerWidth - HINT_GAP * 2, height: innerHeight - HINT_GAP * 2 };
}

function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}
