import * as THREE from "three";
import type { PlayerPhase } from "../../../shared/schema";
import { BAR_RADIUS } from "../../../shared/constants";
import { getVictoryDrift, getVictoryLayout, getVictoryMotion } from "../game/victoryPresentationState";
import { SimulatedPlayerAvatar } from "../match/simulatedPlayerAvatar";
import { BAR_GRIP_LOCAL } from "../player/playerGrabPose";

/** An end-screen-only scene. It never ticks players, AI, projectiles or networking. */
export class VictoryPresentation {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50);
  private readonly avatar: SimulatedPlayerAvatar;
  private readonly title = document.createElement("div");
  private readonly reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  private readonly origin = new THREE.Vector3();
  private readonly size = new THREE.Vector2();
  private readonly orientation = new THREE.Quaternion();
  private readonly focus = new THREE.Vector3();
  private framed = false;
  private readonly damage = { frozen: false, leftArm: false, rightArm: false, leftLeg: false, rightLeg: false };
  private elapsed = 0;
  private readonly rail: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial> | null;
  private readonly room: THREE.LineSegments<THREE.EdgesGeometry, THREE.LineBasicMaterial>;

  public constructor(team: 0 | 1, private readonly phase: PlayerPhase = "BREACH") {
    this.scene.background = new THREE.Color(0x080c14);
    this.scene.scale.setScalar(2.5);
    this.scene.add(new THREE.HemisphereLight(0xc9e6ff, 0x283047, 3));
    const light = new THREE.DirectionalLight(0xffffff, 2);
    light.position.set(3, 5, 4);
    this.scene.add(light);
    // Reuse the game's team-colored model and established victory pose.
    this.avatar = new SimulatedPlayerAvatar(this.scene, team, "", true);
    // A small presentation room gives floating motion a reference without simulating combat.
    const roomBox = new THREE.BoxGeometry(3.4, 2.6, 3.4);
    this.room = new THREE.LineSegments(new THREE.EdgesGeometry(roomBox),
      new THREE.LineBasicMaterial({ color: team === 0 ? 0x60efff : 0xff77df, transparent: true, opacity: 0.16 }));
    roomBox.dispose();
    this.room.position.y = 0.25;
    this.scene.add(this.room);
    this.rail = phase === "GRABBING" || phase === "AIMING"
      ? new THREE.Mesh(new THREE.CylinderGeometry(BAR_RADIUS, BAR_RADIUS, 1.4, 12),
        new THREE.MeshStandardMaterial({ color: 0xffb54a, metalness: 0.5, roughness: 0.4 }))
      : null;
    if (this.rail) {
      this.rail.rotation.z = Math.PI / 2;
      this.rail.position.copy(BAR_GRIP_LOCAL).add(new THREE.Vector3(-0.6, 0, 0));
      this.scene.add(this.rail);
    }
    this.title.className = "ob-victory-title";
    this.title.setAttribute("role", "status");
    this.title.dataset.phase = phase;
    this.title.textContent = `${team === 0 ? "CYAN" : "MAGENTA"} WINS`;
    this.title.style.cssText = `position:fixed;z-index:440;transform:translate(-50%,-50%);pointer-events:none;
      white-space:nowrap;font:600 clamp(18px,5vh,48px)/1.1 "JetBrains Mono",monospace;
      letter-spacing:.08em;color:${team === 0 ? "#60efff" : "#ff77df"};text-shadow:0 2px 18px #000;`;
    document.body.appendChild(this.title);
  }

  public render(renderer: THREE.WebGLRenderer, dt: number): void {
    renderer.getSize(this.size);
    const { x: width, y: height } = this.size;
    const layout = getVictoryLayout(width / height);
    const motion = getVictoryMotion(this.elapsed, dt, this.reducedMotion.matches);
    this.elapsed = motion.elapsed;
    const drift = getVictoryDrift(this.phase, this.elapsed);
    this.origin.set(drift.x, drift.y, 0);
    this.avatar.update(this.origin, this.damage, this.phase, this.orientation, motion.animationDt, 0, true);
    if (!this.framed && this.avatar.getMesh().getObjectByName("UpperArmR")) {
      // Hidden damage shells and name tags are not part of the dancer's visual bounds.
      const mesh = this.avatar.getMesh();
      // SkinnedMesh.updateMatrixWorld also refreshes its bind inverse after the stage scale.
      this.scene.updateMatrixWorld(true);
      const bounds = new THREE.Box3();
      mesh.traverseVisible(object => {
        if (!(object instanceof THREE.Mesh)) return;
        if (object instanceof THREE.SkinnedMesh) {
          object.computeBoundingBox();
          bounds.union(object.boundingBox!.clone().applyMatrix4(object.matrixWorld));
        } else {
          object.geometry.computeBoundingBox();
          bounds.union(object.geometry.boundingBox!.clone().applyMatrix4(object.matrixWorld));
        }
      });
      bounds.getCenter(this.focus);
      this.framed = true;
    }
    this.camera.aspect = width / height;
    const radius = width < height ? 7.5 : 4;
    this.camera.position.set(Math.sin(motion.orbitAngle) * radius, 1.2, Math.cos(motion.orbitAngle) * radius).add(this.focus);
    this.camera.lookAt(this.focus);
    this.camera.setViewOffset(width, height,
      (0.5 - layout.characterX) * width, (0.5 - layout.characterY) * height, width, height);
    this.title.style.left = `${layout.characterX * 100}%`;
    this.title.style.top = `${layout.titleY * 100}%`;
    renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.title.remove();
    this.avatar.dispose(this.scene);
    this.rail?.geometry.dispose();
    this.rail?.material.dispose();
    this.room.geometry.dispose();
    this.room.material.dispose();
    this.scene.clear();
  }
}
