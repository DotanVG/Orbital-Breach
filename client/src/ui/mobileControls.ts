import { InputManager } from '../input';

const MOBILE_LOOK_SCALE = 4.0;

const CSS = `
  .mob-overlay {
    position: fixed;
    inset: 0;
    z-index: 200;
    pointer-events: none;
    user-select: none;
    -webkit-user-select: none;
    touch-action: none;
  }
  .mob-look {
    position: absolute;
    inset: 0;
    pointer-events: all;
    touch-action: none;
  }
  .mob-joystick-zone {
    position: absolute;
    bottom: calc(48px + env(safe-area-inset-bottom, 0px));
    left: 24px;
    width: 128px;
    height: 128px;
    pointer-events: all;
    touch-action: none;
    z-index: 1;
  }
  .mob-joystick-base {
    width: 128px;
    height: 128px;
    border-radius: 64px;
    background: rgba(0, 255, 255, 0.07);
    border: 2px solid rgba(0, 255, 255, 0.22);
    position: relative;
  }
  .mob-joystick-thumb {
    position: absolute;
    width: 50px;
    height: 50px;
    border-radius: 25px;
    background: rgba(0, 255, 255, 0.28);
    border: 2px solid rgba(0, 255, 255, 0.55);
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    pointer-events: none;
  }
  .mob-power-track {
    position: absolute;
    left: 24px;
    bottom: calc(48px + env(safe-area-inset-bottom, 0px));
    width: 14px;
    height: min(180px, calc(100vh - 218px)); /* short landscape: stay below the tutorial card */
    background: rgba(0, 0, 0, 0.5);
    border: 1px solid rgba(0, 255, 255, 0.4);
    border-radius: 7px;
    z-index: 1;
    overflow: hidden;
    display: none;
    pointer-events: none;
  }
  .mob-power-fill {
    position: absolute;
    bottom: 0;
    left: 0;
    width: 100%;
    height: 0%;
    background: hsl(120, 90%, 55%);
    border-radius: 7px;
    transition: none;
  }
  .mob-btn {
    position: absolute;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: all;
    touch-action: none;
    font-family: 'Share Tech Mono', monospace;
    font-size: 10px;
    font-weight: 700;
    text-shadow: 0 1px 2px #000;
    letter-spacing: 1.5px;
    text-transform: uppercase;
    transition: background 0.08s ease, border-color 0.08s ease;
    -webkit-tap-highlight-color: transparent;
    z-index: 1;
  }
  .mob-btn-fire {
    width: 80px;
    height: 80px;
    bottom: calc(48px + env(safe-area-inset-bottom, 0px));
    right: 28px;
    background: rgba(46, 13, 30, 0.9);
    border: 2px solid rgba(255, 50, 100, 0.38);
    color: #ff7896;
  }
  .mob-btn-fire.mob-pressed {
    background: rgba(72, 17, 38, 0.94);
    border-color: rgba(255, 50, 100, 0.8);
  }
  .mob-btn-jump {
    width: 64px;
    height: 64px;
    bottom: calc(148px + env(safe-area-inset-bottom, 0px));
    right: 40px;
    background: rgba(7, 25, 34, 0.9);
    border: 2px solid rgba(0, 255, 255, 0.28);
    color: #00dcff;
  }
  .mob-btn-jump.mob-pressed {
    background: rgba(7, 50, 61, 0.94);
    border-color: rgba(0, 255, 255, 0.65);
  }
  .mob-btn-grab {
    width: 60px;
    height: 60px;
    bottom: calc(52px + env(safe-area-inset-bottom, 0px));
    right: 128px;
    background: rgba(34, 28, 10, 0.9);
    border: 2px solid rgba(255, 200, 0, 0.28);
    color: #ffc800;
    display: none;
  }
  .mob-btn-grab.mob-pressed {
    background: rgba(58, 43, 7, 0.94);
    border-color: rgba(255, 200, 0, 0.65);
  }
  .mob-btn-view {
    width: 52px;
    height: 26px;
    border-radius: 5px;
    bottom: calc(8px + env(safe-area-inset-bottom, 0px));
    left: 8px;
    background: rgba(20, 20, 40, 0.9);
    border: 1px solid rgba(180, 180, 255, 0.28);
    color: #b4b4ff;
    font-size: 9px;
    letter-spacing: 1px;
  }
  .mob-btn-view.mob-pressed {
    background: rgba(38, 38, 65, 0.94);
    border-color: rgba(180, 180, 255, 0.55);
  }
  /* Keep the iframe's center clear. Unlike the phone viewport, its game viewport can be only 225 px tall. */
  .ob-arcade .mob-overlay { --ob-action: clamp(44px, 15vw, 62px); }
  .ob-arcade .mob-joystick-zone {
    left: max(10px, env(safe-area-inset-left, 0px));
    bottom: calc(35px + env(safe-area-inset-bottom, 0px));
    width: clamp(70px, 27vw, 104px);
    height: clamp(70px, 27vw, 104px);
  }
  .ob-arcade .mob-joystick-base { width: 100%; height: 100%; box-sizing: border-box; }
  .ob-arcade .mob-joystick-thumb { width: 38px; height: 38px; }
  .ob-arcade .mob-power-track {
    left: max(10px, env(safe-area-inset-left, 0px));
    bottom: calc(38px + env(safe-area-inset-bottom, 0px));
    height: min(134px, 49vh);
  }
  .ob-arcade :is(.mob-btn-fire, .mob-btn-jump, .mob-btn-grab) {
    box-sizing: border-box;
    width: var(--ob-action);
    height: var(--ob-action);
    right: max(10px, env(safe-area-inset-right, 0px));
    bottom: calc(12px + env(safe-area-inset-bottom, 0px));
    font-size: 9px;
    letter-spacing: .05em;
  }
  .ob-arcade .mob-btn-jump { bottom: calc(21px + var(--ob-action) + env(safe-area-inset-bottom, 0px)); }
  .ob-arcade .mob-btn-grab { right: calc(max(10px, env(safe-area-inset-right, 0px)) + var(--ob-action) + 9px); }
`;

export class MobileControls {
  private container: HTMLDivElement;
  private lookArea: HTMLDivElement;
  private joystickZone: HTMLDivElement;
  private joystickBase: HTMLDivElement;
  private joystickThumb: HTMLDivElement;
  private powerTrack: HTMLDivElement;
  private powerFill: HTMLDivElement;
  private fireBtn: HTMLDivElement;
  private jumpBtn: HTMLDivElement;
  private grabBtn: HTMLDivElement;
  private viewBtn: HTMLDivElement;

  public onViewToggle: (() => void) | null = null;

  private joystickPointerId = -1;
  private joystickCenterX = 0;
  private joystickCenterY = 0;
  private readonly JOYSTICK_RADIUS = 52;

  private lookPointers = new Map<number, { x: number; y: number }>();

  private styleEl: HTMLStyleElement | null = null;
  private input: InputManager;
  private phase = '';
  private readonly listenerAbort = new AbortController();
  private readonly listenerCleanups: Array<() => void> = [];

  constructor(input: InputManager) {
    this.input = input;

    this.styleEl = document.createElement('style');
    this.styleEl.textContent = CSS;
    document.head.appendChild(this.styleEl);

    this.container = document.createElement('div');
    this.container.className = 'mob-overlay';

    // Look area covers full screen; buttons/joystick sit on top (z-index: 1)
    this.lookArea = document.createElement('div');
    this.lookArea.className = 'mob-look';
    this.container.appendChild(this.lookArea);

    // Joystick zone
    this.joystickZone = document.createElement('div');
    this.joystickZone.className = 'mob-joystick-zone';
    this.joystickBase = document.createElement('div');
    this.joystickBase.className = 'mob-joystick-base';
    this.joystickThumb = document.createElement('div');
    this.joystickThumb.className = 'mob-joystick-thumb';
    this.joystickBase.appendChild(this.joystickThumb);
    this.joystickZone.appendChild(this.joystickBase);
    this.container.appendChild(this.joystickZone);

    // Vertical power track (replaces joystick area when grabbing/aiming)
    this.powerTrack = document.createElement('div');
    this.powerTrack.className = 'mob-power-track';
    this.powerFill = document.createElement('div');
    this.powerFill.className = 'mob-power-fill';
    this.powerTrack.appendChild(this.powerFill);
    this.container.appendChild(this.powerTrack);

    // Buttons (appended after look area → higher implicit z within same stacking context)
    this.fireBtn = this.makeBtn('mob-btn-fire', 'FIRE');
    this.jumpBtn = this.makeBtn('mob-btn-jump', 'JUMP');
    this.grabBtn = this.makeBtn('mob-btn-grab', 'GRAB');
    this.viewBtn = this.makeBtn('mob-btn-view', '3RD');
    this.container.appendChild(this.fireBtn);
    this.container.appendChild(this.jumpBtn);
    this.container.appendChild(this.grabBtn);
    this.container.appendChild(this.viewBtn);

    this.bindLookArea();
    this.bindJoystick();
    this.bindFireBtn();
    this.bindJumpBtn();
    this.bindGrabBtn();
    this.bindViewBtn();
  }

  public mount(): void {
    document.body.appendChild(this.container);
  }

  public show(): void {
    this.container.style.display = '';
  }

  public hide(): void {
    this.container.style.display = 'none';
    this.input.setMobileFireHeld(false);
    this.input.setMobileJumpHeld(false);
    this.input.setMobileMoveAxes(0, 0);
  }

  public isVisible(): boolean {
    return this.container.style.display !== 'none';
  }

  public dispose(): void {
    this.hide();
    this.listenerAbort.abort();
    for (const cleanup of this.listenerCleanups.splice(0).reverse()) {
      cleanup();
    }
    this.lookPointers.clear();
    this.joystickPointerId = -1;
    this.container.remove();
    this.styleEl?.remove();
    this.styleEl = null;
  }

  /** Called every frame from gameApp to sync controls to player state. */
  public setPhase(phase: string): void {
    this.phase = phase;
    const inGravity = phase === 'BREACH';
    const onBar = isAttachedToBar(phase);

    // Joystick: only in gravity (BREACH) walk mode
    this.joystickZone.style.display = inGravity ? '' : 'none';

    // Vertical power track: only when on a bar
    if (!onBar) {
      this.powerTrack.style.display = 'none';
    }

    // JUMP: only in gravity room or on bar; hidden while floating free
    const showJump = inGravity || onBar;
    this.jumpBtn.style.display = showJump ? 'flex' : 'none';
    this.jumpBtn.textContent = onBar ? 'LAUNCH' : 'JUMP';
    if (onBar) {
      this.grabBtn.classList.remove('mob-pressed');
    }
  }

  /** Called every frame — show GRAB button only when the player can grab a nearby bar. */
  public setNearBar(near: boolean, canGrab: boolean): void {
    const attached = isAttachedToBar(this.phase);
    const showGrab = canGrab && (near || attached);
    this.grabBtn.textContent = attached ? 'GRABBED' : 'GRAB';
    this.grabBtn.setAttribute('aria-pressed', String(attached));
    this.grabBtn.style.display = showGrab ? 'flex' : 'none';
    if (!showGrab) {
      this.grabBtn.classList.remove('mob-pressed');
    }
  }

  /** Called every frame — updates view toggle label to show the opposite of current mode. */
  public setViewMode(thirdPerson: boolean): void {
    this.viewBtn.textContent = thirdPerson ? '1ST' : '3RD';
  }

  /** Called every frame with normalised power (0–1) and whether to show the meter. */
  public setPowerLevel(pct: number, show: boolean): void {
    this.powerTrack.style.display = show ? 'block' : 'none';
    if (!show) return;

    const h = 120 - pct * 120;
    this.powerFill.style.height = `${(pct * 100).toFixed(1)}%`;
    this.powerFill.style.background = `hsl(${h}, 90%, 55%)`;
  }

  // ─── Private helpers ────────────────────────────────────────────────────────

  private makeBtn(className: string, label: string): HTMLDivElement {
    const el = document.createElement('div');
    el.className = `mob-btn ${className}`;
    el.textContent = label;
    return el;
  }

  private bindLookArea(): void {
    const listenerOptions = { signal: this.listenerAbort.signal };
    const handlePointerDown = (e: PointerEvent): void => {
      e.preventDefault();
      this.lookArea.setPointerCapture(e.pointerId);
      this.lookPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    };

    const handlePointerMove = (e: PointerEvent): void => {
      const prev = this.lookPointers.get(e.pointerId);
      if (!prev) return;
      const dx = (e.clientX - prev.x) * MOBILE_LOOK_SCALE;
      const dy = (e.clientY - prev.y) * MOBILE_LOOK_SCALE;
      this.input.setMobileLookDelta(dx, dy);
      this.lookPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    };

    const handlePointerEnd = (e: PointerEvent): void => {
      this.lookPointers.delete(e.pointerId);
    };

    this.lookArea.addEventListener('pointerdown', handlePointerDown, listenerOptions);
    this.lookArea.addEventListener('pointermove', handlePointerMove, listenerOptions);
    this.lookArea.addEventListener('pointerup', handlePointerEnd, listenerOptions);
    this.lookArea.addEventListener('pointercancel', handlePointerEnd, listenerOptions);
    this.listenerCleanups.push(() => {
      this.lookArea.removeEventListener('pointerdown', handlePointerDown);
      this.lookArea.removeEventListener('pointermove', handlePointerMove);
      this.lookArea.removeEventListener('pointerup', handlePointerEnd);
      this.lookArea.removeEventListener('pointercancel', handlePointerEnd);
    });
  }

  private bindJoystick(): void {
    const listenerOptions = { signal: this.listenerAbort.signal };
    const handlePointerDown = (e: PointerEvent): void => {
      e.preventDefault();
      e.stopPropagation();
      if (this.joystickPointerId !== -1) return;
      this.joystickPointerId = e.pointerId;
      this.joystickBase.setPointerCapture(e.pointerId);
      const rect = this.joystickBase.getBoundingClientRect();
      this.joystickCenterX = rect.left + rect.width / 2;
      this.joystickCenterY = rect.top + rect.height / 2;
      this.updateJoystick(e.clientX, e.clientY);
    };

    const handlePointerMove = (e: PointerEvent): void => {
      if (e.pointerId !== this.joystickPointerId) return;
      this.updateJoystick(e.clientX, e.clientY);
    };

    const handlePointerEnd = (e: PointerEvent): void => {
      if (e.pointerId !== this.joystickPointerId) return;
      this.joystickPointerId = -1;
      this.joystickThumb.style.transform = 'translate(-50%, -50%)';
      this.input.setMobileMoveAxes(0, 0);
    };

    this.joystickBase.addEventListener('pointerdown', handlePointerDown, listenerOptions);
    this.joystickBase.addEventListener('pointermove', handlePointerMove, listenerOptions);
    this.joystickBase.addEventListener('pointerup', handlePointerEnd, listenerOptions);
    this.joystickBase.addEventListener('pointercancel', handlePointerEnd, listenerOptions);
    this.listenerCleanups.push(() => {
      this.joystickBase.removeEventListener('pointerdown', handlePointerDown);
      this.joystickBase.removeEventListener('pointermove', handlePointerMove);
      this.joystickBase.removeEventListener('pointerup', handlePointerEnd);
      this.joystickBase.removeEventListener('pointercancel', handlePointerEnd);
    });
  }

  private updateJoystick(clientX: number, clientY: number): void {
    const dx = clientX - this.joystickCenterX;
    const dy = clientY - this.joystickCenterY;
    const len = Math.sqrt(dx * dx + dy * dy);
    const clamped = Math.min(len, this.JOYSTICK_RADIUS);
    const nx = len > 0 ? dx / len : 0;
    const ny = len > 0 ? dy / len : 0;

    this.joystickThumb.style.transform =
      `translate(calc(-50% + ${nx * clamped}px), calc(-50% + ${ny * clamped}px))`;

    // normX: right=+1 (strafe right), normZ: up on screen=+1 (forward)
    this.input.setMobileMoveAxes(
      nx * (clamped / this.JOYSTICK_RADIUS),
      -ny * (clamped / this.JOYSTICK_RADIUS),
    );
  }

  // FIRE: hold = shoot; drag = look (issues 2D + 3)
  private bindFireBtn(): void {
    const listenerOptions = { signal: this.listenerAbort.signal };
    const lastPos = new Map<number, { x: number; y: number }>();
    const active = new Set<number>();

    const handlePointerDown = (e: PointerEvent): void => {
      e.preventDefault();
      e.stopPropagation();
      this.fireBtn.setPointerCapture(e.pointerId);
      active.add(e.pointerId);
      lastPos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.fireBtn.classList.add('mob-pressed');
      this.input.setMobileFireHeld(true);
    };

    const handlePointerMove = (e: PointerEvent): void => {
      const prev = lastPos.get(e.pointerId);
      if (!prev) return;
      const dx = (e.clientX - prev.x) * MOBILE_LOOK_SCALE;
      const dy = (e.clientY - prev.y) * MOBILE_LOOK_SCALE;
      this.input.setMobileLookDelta(dx, dy);
      lastPos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    };

    const handlePointerEnd = (e: PointerEvent): void => {
      active.delete(e.pointerId);
      lastPos.delete(e.pointerId);
      if (active.size === 0) {
        this.fireBtn.classList.remove('mob-pressed');
        this.input.setMobileFireHeld(false);
      }
    };
    this.fireBtn.addEventListener('pointerdown', handlePointerDown, listenerOptions);
    this.fireBtn.addEventListener('pointermove', handlePointerMove, listenerOptions);
    this.fireBtn.addEventListener('pointerup', handlePointerEnd, listenerOptions);
    this.fireBtn.addEventListener('pointercancel', handlePointerEnd, listenerOptions);
    this.listenerCleanups.push(() => {
      this.fireBtn.removeEventListener('pointerdown', handlePointerDown);
      this.fireBtn.removeEventListener('pointermove', handlePointerMove);
      this.fireBtn.removeEventListener('pointerup', handlePointerEnd);
      this.fireBtn.removeEventListener('pointercancel', handlePointerEnd);
    });
  }

  // JUMP / LAUNCH: hold = Space (charge); drag down = charge power via aimingActive routing;
  // drag horizontal = look. Single-finger launch with haptic feedback.
  private bindJumpBtn(): void {
    const listenerOptions = { signal: this.listenerAbort.signal };
    const lastPos = new Map<number, { x: number; y: number }>();
    const active = new Set<number>();

    const handlePointerDown = (e: PointerEvent): void => {
      e.preventDefault();
      e.stopPropagation();
      this.jumpBtn.setPointerCapture(e.pointerId);
      active.add(e.pointerId);
      lastPos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.jumpBtn.classList.add('mob-pressed');
      this.input.setMobileJumpHeld(true);
    };

    const handlePointerMove = (e: PointerEvent): void => {
      const prev = lastPos.get(e.pointerId);
      if (!prev) return;
      // setMobileLookDelta handles routing: when aimingActive, dy → aimDy (charge);
      // otherwise dy → touchLookDy (look up/down). dx always → look left/right.
      const dx = (e.clientX - prev.x) * MOBILE_LOOK_SCALE;
      const dy = (e.clientY - prev.y) * MOBILE_LOOK_SCALE;
      this.input.setMobileLookDelta(dx, dy);
      lastPos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    };

    const handlePointerEnd = (e: PointerEvent): void => {
      active.delete(e.pointerId);
      lastPos.delete(e.pointerId);
      if (active.size === 0) {
        this.jumpBtn.classList.remove('mob-pressed');
        this.input.setMobileJumpHeld(false);
      }
    };
    this.jumpBtn.addEventListener('pointerdown', handlePointerDown, listenerOptions);
    this.jumpBtn.addEventListener('pointermove', handlePointerMove, listenerOptions);
    this.jumpBtn.addEventListener('pointerup', handlePointerEnd, listenerOptions);
    this.jumpBtn.addEventListener('pointercancel', handlePointerEnd, listenerOptions);
    this.listenerCleanups.push(() => {
      this.jumpBtn.removeEventListener('pointerdown', handlePointerDown);
      this.jumpBtn.removeEventListener('pointermove', handlePointerMove);
      this.jumpBtn.removeEventListener('pointerup', handlePointerEnd);
      this.jumpBtn.removeEventListener('pointercancel', handlePointerEnd);
    });
  }

  // VIEW TOGGLE: tap = switch 1st/3rd person
  private bindViewBtn(): void {
    const listenerOptions = { signal: this.listenerAbort.signal };
    const handlePointerDown = (e: PointerEvent): void => {
      e.preventDefault();
      e.stopPropagation();
      this.viewBtn.classList.add('mob-pressed');
      this.onViewToggle?.();
    };
    const handlePointerEnd = (): void => { this.viewBtn.classList.remove('mob-pressed'); };
    this.viewBtn.addEventListener('pointerdown', handlePointerDown, listenerOptions);
    this.viewBtn.addEventListener('pointerup', handlePointerEnd, listenerOptions);
    this.viewBtn.addEventListener('pointercancel', handlePointerEnd, listenerOptions);
    this.listenerCleanups.push(() => {
      this.viewBtn.removeEventListener('pointerdown', handlePointerDown);
      this.viewBtn.removeEventListener('pointerup', handlePointerEnd);
      this.viewBtn.removeEventListener('pointercancel', handlePointerEnd);
    });
  }

  // GRAB: one-shot press; drag = look
  private bindGrabBtn(): void {
    const listenerOptions = { signal: this.listenerAbort.signal };
    const lastPos = new Map<number, { x: number; y: number }>();
    const active = new Set<number>();

    const handlePointerDown = (e: PointerEvent): void => {
      e.preventDefault();
      e.stopPropagation();
      this.grabBtn.setPointerCapture(e.pointerId);
      active.add(e.pointerId);
      lastPos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.grabBtn.classList.add('mob-pressed');
      this.input.pressMobileGrab();
    };

    const handlePointerMove = (e: PointerEvent): void => {
      const prev = lastPos.get(e.pointerId);
      if (!prev) return;
      const dx = (e.clientX - prev.x) * MOBILE_LOOK_SCALE;
      const dy = (e.clientY - prev.y) * MOBILE_LOOK_SCALE;
      this.input.setMobileLookDelta(dx, dy);
      lastPos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    };

    const handlePointerEnd = (e: PointerEvent): void => {
      active.delete(e.pointerId);
      lastPos.delete(e.pointerId);
      if (active.size === 0) {
        this.grabBtn.classList.remove('mob-pressed');
      }
    };
    this.grabBtn.addEventListener('pointerdown', handlePointerDown, listenerOptions);
    this.grabBtn.addEventListener('pointermove', handlePointerMove, listenerOptions);
    this.grabBtn.addEventListener('pointerup', handlePointerEnd, listenerOptions);
    this.grabBtn.addEventListener('pointercancel', handlePointerEnd, listenerOptions);
    this.listenerCleanups.push(() => {
      this.grabBtn.removeEventListener('pointerdown', handlePointerDown);
      this.grabBtn.removeEventListener('pointermove', handlePointerMove);
      this.grabBtn.removeEventListener('pointerup', handlePointerEnd);
      this.grabBtn.removeEventListener('pointercancel', handlePointerEnd);
    });
  }
}

function isAttachedToBar(phase: string): boolean {
  return phase === 'GRABBING' || phase === 'AIMING';
}
