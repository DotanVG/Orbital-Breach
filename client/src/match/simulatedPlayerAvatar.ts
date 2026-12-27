import * as THREE from "three";
import type { DamageState, PlayerPhase } from "../../../shared/schema";
import { loadAlienRenderClone } from "../player/alienRenderAsset";
import {
  ANIM_DEATH,
  frozenAnimationDt,
  ANIM_FLOAT,
  ANIM_IDLE_HOLD,
  ANIM_RUN_HOLD,
  ANIM_STANDING,
  PlayerAnimationController,
} from "../player/playerAnimationController";
import { PlayerDamageGlow } from "../player/playerDamageGlow";
import { applyBarHoldPose } from "../player/playerGrabPose";
import { applyFloatArmTilt, applyArmRecoil, RECOIL_DURATION } from "../player/playerAimPose";
import { applyVictoryDancePose, resetVictoryDancePose } from "../player/playerVictoryDance";
import { ThirdPersonGun } from "../player/playerThirdPersonGun";
import { PlayerNameTag } from "../render/playerNameTag";

export class SimulatedPlayerAvatar {
  private readonly animation = new PlayerAnimationController();
  private readonly damageGlow: PlayerDamageGlow;
  private disposed = false;
  private frozenHoldTimer = 0;
  private readonly gun = new ThirdPersonGun();
  private readonly materials = new Set<THREE.MeshStandardMaterial>();
  private readonly nameTag: PlayerNameTag;
  private recoilTimer = 0;
  private ready = false;
  private heldPoseLocked = false;
  private readonly root = new THREE.Group();
  private victoryDanceElapsed = 0;

  public constructor(scene: THREE.Scene, team: 0 | 1, name = "", private readonly presentationOnly = false) {
    this.damageGlow = new PlayerDamageGlow(team);
    this.nameTag = new PlayerNameTag(name, team);
    this.root.add(this.nameTag.getObject());
    scene.add(this.root);

    void loadAlienRenderClone({ team, variant: "bot" })
      .then(({ body, bodyAnimations, helmet, helmetAnimations }) => {
        if (this.disposed) {
          // A rematch/exit may dispose the victory stage before its clone arrives.
          // Geometry is shared with the cached prototype; only materials are owned.
          for (const rig of [body, helmet]) {
            rig.traverse((object) => {
              if (!(object instanceof THREE.Mesh)) return;
              for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
                material.dispose();
              }
            });
          }
          return;
        }

        this.root.add(body);
        this.root.add(helmet);
        this.animation.registerRig(body, bodyAnimations);
        this.animation.registerRig(helmet, helmetAnimations);
        this.damageGlow.attachTo(body);
        if (!this.presentationOnly) this.gun.attachTo(body);
        this.gun.setVisible(!this.presentationOnly);
        this.collectMaterials();
        this.ready = true;
      })
      .catch((err: unknown) => {
        console.error("[SimulatedPlayerAvatar] failed to load alien render assets", err);
      });
  }

  public update(
    pos: THREE.Vector3,
    damage: DamageState,
    phase: PlayerPhase,
    orientation: THREE.Quaternion,
    dt: number,
    moveSpeed: number,
    celebrating = false,
  ): void {
    this.root.position.copy(pos);
    this.root.quaternion.copy(orientation);
    const visible = phase !== "RESPAWNING";
    this.root.visible = visible;
    this.gun.setVisible(visible && !this.presentationOnly);
    this.nameTag.setVisible(visible && !this.presentationOnly);
    this.damageGlow.update(damage, phase, dt);

    if (!this.ready) return;

    const shouldCelebrate = celebrating && !damage.frozen;
    const holding = phase === 'GRABBING' || phase === 'AIMING';
    if (holding && this.heldPoseLocked && !shouldCelebrate) {
      this.recoilTimer=0;
      this.applyPhaseVisuals(phase);
      return;
    }
    const heldPoseLocked = this.heldPoseLocked;
    this.heldPoseLocked = holding;
    const animation = shouldCelebrate
      ? ANIM_STANDING
      : selectAnimation(phase, moveSpeed);
    if (holding && !heldPoseLocked) this.animation.snapToAnimation(ANIM_STANDING);
    else this.animation.setTargetAnimation(animation);

    // Hold the frozen pose: land the ANIM_DEATH crossfade exactly on its end,
    // then tick the mixer with dt=0 so the alien doesn't keep flailing through
    // the death loop. Reset the timer whenever phase leaves FROZEN.
    const frozenBefore = this.frozenHoldTimer;
    if (phase === "FROZEN") {
      this.frozenHoldTimer += dt;
    } else {
      this.frozenHoldTimer = 0;
    }
    const animationDt = phase === "FROZEN" ? frozenAnimationDt(frozenBefore, dt) : dt;
    if (!holding) this.animation.tickMixers(animationDt);
    if (phase === 'FLOATING' && !shouldCelebrate) {
      this.animation.restoreFloatRightArmPose();
      applyFloatArmTilt(this.animation.getRigs());
    }

    if (!shouldCelebrate) {
      this.victoryDanceElapsed = 0;
      resetVictoryDancePose(this.animation.getRigs());
    }

    if (!shouldCelebrate && (phase === "GRABBING" || phase === "AIMING")) {
      this.animation.resetBreathing();
      applyBarHoldPose(this.animation.getRigs());
    } else if (shouldCelebrate) {
      this.animation.resetBreathing();
      if (holding && !heldPoseLocked) applyBarHoldPose(this.animation.getRigs());
      this.victoryDanceElapsed += dt;
      applyVictoryDancePose(this.animation.getRigs(), this.victoryDanceElapsed, holding);
    } else if (animation === ANIM_IDLE_HOLD) {
      this.animation.tickBreathing(dt);
    } else {
      this.animation.resetBreathing();
    }

    this.recoilTimer = Math.max(0, this.recoilTimer - dt);
    if (this.recoilTimer > 0 && phase !== 'GRABBING' && phase !== 'AIMING') {
      applyArmRecoil(this.animation.getRigs(), this.recoilTimer / RECOIL_DURATION);
    }

    this.applyPhaseVisuals(phase);
  }

  public triggerArmRecoil(): void {
    this.recoilTimer = RECOIL_DURATION;
  }

  public getMesh(): THREE.Group { return this.root; }

  public dispose(scene: THREE.Scene): void {
    this.disposed = true;
    this.damageGlow.dispose();
    this.gun.dispose();
    this.nameTag.dispose();
    scene.remove(this.root);
    for (const material of this.materials) {
      material.dispose();
    }
    this.materials.clear();
  }

  private collectMaterials(): void {
    this.root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const material of materials) {
        if (material instanceof THREE.MeshStandardMaterial) {
          this.materials.add(material);
        }
      }
    });
  }

  private applyPhaseVisuals(phase: PlayerPhase): void {
    for (const material of this.materials) {
      if (phase === "FROZEN") {
        material.transparent = true;
        material.opacity = material.name === "Glass" ? 0.12 : 0.35;
        material.emissiveIntensity = Math.min(material.emissiveIntensity, 0.08);
      } else if (material.name === "Glass") {
        material.transparent = true;
        material.opacity = 0.22;
        material.emissiveIntensity = 0;
      } else {
        material.transparent = false;
        material.opacity = 1;
        material.emissiveIntensity = Math.max(material.emissiveIntensity, 0.42);
      }
      material.needsUpdate = true;
    }
  }
}

function selectAnimation(phase: PlayerPhase, moveSpeed: number): string {
  if (phase === "FROZEN") return ANIM_DEATH;
  if (phase === "FLOATING") return ANIM_FLOAT;
  if (phase === "GRABBING" || phase === "AIMING") return ANIM_STANDING;
  if (phase === "BREACH" && moveSpeed > 0.25) return ANIM_RUN_HOLD;
  return ANIM_IDLE_HOLD;
}
