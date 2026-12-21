import * as THREE from 'three';
import {
  ARENA_SIZE,
  BREACH_ROOM_D,
  BREACH_ROOM_W,
  BREACH_ROOM_H,
  DIAMOND_AABB_INSET,
  PLAYER_DIAMOND_AABB_INSET,
} from '../../../shared/constants';
import { type PhysicsState } from '../physics';
import { advanceBodyWorld, bodyClearsDiamond } from '../../../shared/bodyCollider';
import { frozenBodyPhase } from '../../../shared/bodyParts';
import type { QuaternionLike } from '../../../shared/hitZoneColliders';
import { GoalPlane, type GoalDef } from './goal';
import { BarObject } from './bar';
import { type GeneratedLayout } from './states';
import {
  makeArenaMaterial,
  makeDiamondMaterial,
  makeDiamondWireframeMaterial,
} from '../render/materials';
import { buildBreachWalls } from './breachWalls';
import { placePortalArenaBars } from './portalBars';
import { hasExitedBreachRoom, isDeepInBreachRoom, isInBreachRoom } from './breachRoomQueries';
import { bounceAgainstBoxes } from './obstacleCollision';
import { PortalEnergyWall } from './portalEnergyWall';

interface BreachRoom {
  team: 0 | 1;
  center: THREE.Vector3;
  openAxis: 'x' | 'y' | 'z';
  openSign: 1 | -1;
  group: THREE.Group;
}

/**
 * Arena: owns the scene-side geometry for the arena cube, its obstacles,
 * goal planes, grab bars, and the two breach rooms. Gameplay queries
 * (isInBreachRoom, getNearestBar, bounceObstacles) live here so the game
 * layer can stay Three.js-agnostic-ish.
 *
 * Non-trivial logic is delegated to sibling modules:
 *   breachWalls         — breach room wall construction
 *   portalBars          — arena-side portal grab bars
 *   breachRoomQueries   — pure inside-room predicates
 *   obstacleCollision   — AABB bounce math
 *
 * Diamond obstacles use OctahedronGeometry with a glowing wireframe overlay.
 * Bullet collision uses an inset AABB (×DIAMOND_AABB_INSET) so projectiles
 * pass through the invisible "corner" space around each crystal tip.
 */
export class Arena {
  private static readonly CAMERA_WALL_THICKNESS = 0.25;

  private obstaclesGroup = new THREE.Group();
  private wireframesGroup = new THREE.Group();  // diamond wireframe overlays

  // Separate AABB caches populated at loadLayout time.
  // physicsBoxes        — full AABB from geometry; used for camera collision.
  // playerCollisionBoxes — inset by PLAYER_DIAMOND_AABB_INSET; avoids invisible corner walls for player bounce.
  // bulletBoxes         — inset by DIAMOND_AABB_INSET; bullets pass through corner space.
  private physicsBoxes: THREE.Box3[] = [];
  private playerCollisionBoxes: THREE.Box3[] = [];
  private bulletBoxes:  THREE.Box3[] = [];

  private goalPlanes: GoalPlane[] = [];
  private barObjects: BarObject[] = [];
  private breachRooms: BreachRoom[] = [];
  private energyWalls: PortalEnergyWall[] = [];
  private currentLayout: GeneratedLayout | null = null;
  private readonly grabPointScratch = new THREE.Vector3();

  public constructor(private scene: THREE.Scene) {
    const cubeGeo = new THREE.BoxGeometry(ARENA_SIZE, ARENA_SIZE, ARENA_SIZE);
    const edges = new THREE.EdgesGeometry(cubeGeo);
    const lineSeg = new THREE.LineSegments(edges, makeArenaMaterial());
    scene.add(lineSeg);
    cubeGeo.dispose();

    scene.add(this.obstaclesGroup);
    scene.add(this.wireframesGroup);
  }

  public loadLayout(layout: GeneratedLayout): void {
    this.currentLayout = layout;
    this.clearObstacles();
    this.clearGoalPlanes();
    this.clearBreachRooms();

    this.physicsBoxes = [];
    this.playerCollisionBoxes = [];
    this.bulletBoxes  = [];

    for (const obs of layout.obstacles) {
      // All obstacles are diamond (OctahedronGeometry)
      const rx = obs.size.x / 2;
      const ry = obs.size.y / 2;
      const rz = obs.size.z / 2;

      const geo = new THREE.OctahedronGeometry(1, 0);
      const mesh = new THREE.Mesh(geo, makeDiamondMaterial());
      mesh.scale.set(rx, ry, rz);
      mesh.position.set(obs.pos.x, obs.pos.y, obs.pos.z);
      this.obstaclesGroup.add(mesh);

      const edgesGeo = new THREE.EdgesGeometry(geo);
      const wireMesh = new THREE.LineSegments(edgesGeo, makeDiamondWireframeMaterial());
      wireMesh.scale.set(rx * 1.005, ry * 1.005, rz * 1.005);
      wireMesh.position.set(obs.pos.x, obs.pos.y, obs.pos.z);
      this.wireframesGroup.add(wireMesh);

      // Full AABB for camera collision
      const fullBox = new THREE.Box3(
        new THREE.Vector3(obs.pos.x - rx, obs.pos.y - ry, obs.pos.z - rz),
        new THREE.Vector3(obs.pos.x + rx, obs.pos.y + ry, obs.pos.z + rz),
      );
      this.physicsBoxes.push(fullBox);

      // Inset AABB for player collision — avoids invisible corner walls in octahedron empty space
      const px = rx * PLAYER_DIAMOND_AABB_INSET;
      const py = ry * PLAYER_DIAMOND_AABB_INSET;
      const pz = rz * PLAYER_DIAMOND_AABB_INSET;
      this.playerCollisionBoxes.push(new THREE.Box3(
        new THREE.Vector3(obs.pos.x - px, obs.pos.y - py, obs.pos.z - pz),
        new THREE.Vector3(obs.pos.x + px, obs.pos.y + py, obs.pos.z + pz),
      ));

      // Inset AABB for bullet collision — bullets pass through corner space
      const ix = rx * DIAMOND_AABB_INSET;
      const iy = ry * DIAMOND_AABB_INSET;
      const iz = rz * DIAMOND_AABB_INSET;
      this.bulletBoxes.push(new THREE.Box3(
        new THREE.Vector3(obs.pos.x - ix, obs.pos.y - iy, obs.pos.z - iz),
        new THREE.Vector3(obs.pos.x + ix, obs.pos.y + iy, obs.pos.z + iz),
      ));

      // Grab bars for this obstacle
      for (const barDef of obs.bars) {
        const worldPos = new THREE.Vector3(
          obs.pos.x + barDef.localPos.x,
          obs.pos.y + barDef.localPos.y,
          obs.pos.z + barDef.localPos.z,
        );
        this.barObjects.push(new BarObject(this.scene, worldPos, barDef.normal));
      }
    }

    // Wall bars — free-floating bars on non-portal arena walls
    for (const wb of layout.wallBars) {
      const worldPos = new THREE.Vector3(wb.pos.x, wb.pos.y, wb.pos.z);
      this.barObjects.push(new BarObject(this.scene, worldPos, wb.normal));
    }

    const { goalAxis, goalSigns } = layout;
    const goalDefs: GoalDef[] = [
      { axis: goalAxis, sign: goalSigns.team0, team: 0 },
      { axis: goalAxis, sign: goalSigns.team1, team: 1 },
    ];
    this.goalPlanes = goalDefs.map(def => new GoalPlane(def, this.scene));

    this.buildBreachRooms(goalAxis, goalSigns);
  }

  private buildBreachRooms(
    goalAxis: 'x' | 'y' | 'z',
    goalSigns: { team0: 1 | -1; team1: 1 | -1 },
  ): void {
    for (const team of [0, 1] as const) {
      const sign = team === 0 ? goalSigns.team0 : goalSigns.team1;

      // Room center sits just outside the arena on the goalAxis.
      const center = new THREE.Vector3();
      center[goalAxis] = sign * (ARENA_SIZE / 2 + BREACH_ROOM_D / 2);

      const group = new THREE.Group();
      group.position.copy(center);
      this.scene.add(group);

      // openSign = direction FROM back-wall TOWARD arena (opposite of goal sign).
      const openSign = (-sign) as 1 | -1;
      buildBreachWalls(group, team, goalAxis, openSign);

      this.breachRooms.push({ team, center, openAxis: goalAxis, openSign, group });
      this.energyWalls.push(new PortalEnergyWall(this.scene, goalAxis, sign, team));
    }

    placePortalArenaBars(this.scene, this.barObjects, goalAxis, goalSigns);
  }

  public isInBreachRoom(pos: THREE.Vector3, team: 0 | 1): boolean {
    const room = this.breachRooms[team];
    if (!room) return false;
    return isInBreachRoom(pos, { center: room.center, openAxis: room.openAxis });
  }

  /** BREACH → FLOATING test: only the open face (with its door open) is an exit. */
  public hasExitedBreachRoom(pos: THREE.Vector3, team: 0 | 1): boolean {
    const room = this.breachRooms[team];
    if (!room) return false;
    return hasExitedBreachRoom(pos, room, this.isGoalDoorOpen(team));
  }

  public isDeepInBreachRoom(pos: THREE.Vector3, team: 0 | 1, minDepth: number): boolean {
    const room = this.breachRooms[team];
    if (!room) return false;
    return isDeepInBreachRoom(pos, { center: room.center, openAxis: room.openAxis }, minDepth);
  }

  public getBreachRoomCenter(team: 0 | 1, target = new THREE.Vector3()): THREE.Vector3 {
    const center = this.breachRooms[team]?.center;
    return center ? target.copy(center) : target.set(0, 0, team === 0 ? -23 : 23);
  }

  public getBreachOpenAxis(team: 0 | 1): 'x' | 'y' | 'z' {
    return this.breachRooms[team]?.openAxis ?? 'z';
  }

  public getBreachOpenSign(team: 0 | 1): 1 | -1 {
    return this.breachRooms[team]?.openSign ?? (team === 0 ? 1 : -1);
  }

  public getNearestBar(pos: THREE.Vector3, radius: number, target?: THREE.Vector3, directionTarget?: THREE.Vector3): THREE.Vector3 | null {
    let nearest: THREE.Vector3 | null = null;
    let best = radius * radius;
    for (const bar of this.barObjects) {
      const grabPoint = bar.getGrabPoint(this.grabPointScratch);
      const d2 = pos.distanceToSquared(grabPoint);
      if (d2 < best) {
        best = d2;
        nearest = (nearest ?? target ?? new THREE.Vector3()).copy(grabPoint);
        if (directionTarget) bar.getDirection(directionTarget);
      }
    }
    return nearest;
  }

  public getAllBarGrabPoints(): THREE.Vector3[] {
    return this.barObjects.map((bar) => bar.getGrabPoint());
  }

  public setBarGrabTipsVisible(visible: boolean): void {
    if (!import.meta.env.DEV) return;
    for (const bar of this.barObjects) bar.setGrabTipVisible(visible);
  }

  /** `frozenSeconds`: time since the freeze started, so a held death pose gets its tight collider. */
  public advancePlayer(state: PhysicsState, dt: number, orientation: QuaternionLike, phase: string, frozenSeconds = 0): void {
    const axis=this.getBreachOpenAxis(0);
    const positiveTeam=this.getBreachOpenSign(0) === -1 ? 0 : 1;
    const faces={positive:this.isGoalDoorOpen(positiveTeam),negative:this.isGoalDoorOpen(positiveTeam === 0 ? 1 : 0)};
    // Edge-mounted rails sit in empty corners of the diamond's inset AABB.
    // A constrained hold must test the real faces before cancelling the grab.
    const boxes = phase === 'GRABBING' || phase === 'AIMING'
      ? this.playerCollisionBoxes.filter((_, i) => !bodyClearsDiamond(state.pos, orientation, phase, this.physicsBoxes[i]))
      : this.playerCollisionBoxes;
    advanceBodyWorld(state,dt,orientation,frozenBodyPhase(phase,frozenSeconds),boxes,phase === 'FROZEN' ? undefined : axis,faces);
  }

  public bounceObstacles(state: PhysicsState, orientation?: QuaternionLike, phase = 'BREACH'): void {
    bounceAgainstBoxes(state, this.playerCollisionBoxes, orientation, phase);
  }

  /** Full AABBs — used for camera collision. */
  public getObstacleAABBs(): THREE.Box3[] {
    return this.physicsBoxes.map(b => b.clone());
  }

  /** Inset AABBs for player bounce — avoids invisible corners on diamond obstacles. */
  public getPlayerCollisionAABBs(): THREE.Box3[] {
    return this.playerCollisionBoxes.map(b => b.clone());
  }

  /** Inset AABBs for bullets — diamond corners are passable. */
  public getObstacleBulletAABBs(): THREE.Box3[] {
    return this.bulletBoxes.map(b => b.clone());
  }

  public getThirdPersonCameraCollisionAABBs(): THREE.Box3[] {
    return [
      ...this.getObstacleAABBs(),
      ...this.getArenaWallAABBs(),
      ...this.getBreachRoomWallAABBs(),
      ...this.getClosedPortalBarrierAABBs(),
    ];
  }

  /**
   * Thin world-space slabs at each breach room portal opening (BREACH_ROOM_W × BREACH_ROOM_H).
   * Include these alongside obstacle AABBs in projectileSystem.update() so bullets are killed
   * exactly at the portal face and trigger the hit-flash at the energy wall position.
   */
  public getPortalBarrierAABBs(): THREE.Box3[] {
    return this.breachRooms.map((room) => {
      const { openAxis, openSign } = room;
      // The arena face (portal opening) is at sign * ARENA_SIZE/2 where sign = -openSign.
      const sign = (-openSign) as 1 | -1;
      const faceCoord = sign * (ARENA_SIZE / 2);
      const SLAB = 0.15; // half-thickness of the barrier slab
      const hw = BREACH_ROOM_W / 2;
      const hh = BREACH_ROOM_H / 2;
      const perpAxis: 'x' | 'z' = openAxis === 'x' ? 'z' : 'x';

      const min = new THREE.Vector3();
      const max = new THREE.Vector3();

      // Y (height — always world-Y)
      min.y = -hh;
      max.y = hh;

      // Perp axis (width — rooms are centered at perpAxis=0)
      if (perpAxis === 'x') {
        min.x = -hw;  max.x = hw;
      } else {
        min.z = -hw;  max.z = hw;
      }

      // Goal axis (thin slab at portal face)
      if (openAxis === 'x') {
        min.x = faceCoord - SLAB;  max.x = faceCoord + SLAB;
      } else if (openAxis === 'y') {
        min.y = faceCoord - SLAB;  max.y = faceCoord + SLAB;
      } else {
        min.z = faceCoord - SLAB;  max.z = faceCoord + SLAB;
      }

      return new THREE.Box3(min, max);
    });
  }

  /**
   * Find the energy wall whose portal face is nearest `worldPos` and trigger
   * an impact ring + sparkle effect on it. Call this from the game loop whenever
   * a projectile hits a portal barrier AABB.
   */
  public triggerPortalImpact(worldPos: THREE.Vector3, bulletColor: number): void {
    let nearest: typeof this.energyWalls[0] | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < this.breachRooms.length; i++) {
      const room = this.breachRooms[i];
      const faceSign  = -room.openSign as 1 | -1;
      const faceCoord = faceSign * (ARENA_SIZE / 2);
      const d = room.openAxis === 'x'
        ? Math.abs(worldPos.x - faceCoord)
        : room.openAxis === 'y'
          ? Math.abs(worldPos.y - faceCoord)
          : Math.abs(worldPos.z - faceCoord);
      if (d < bestDist) { bestDist = d; nearest = this.energyWalls[i]; }
    }
    nearest?.spawnImpact(worldPos, bulletColor);
  }

  public getGoalPlanes(): GoalPlane[] {
    return this.goalPlanes;
  }

  public setPortalDoorsOpen(open: boolean): void {
    for (const goal of this.goalPlanes) goal.setDoorOpen(open);
  }

  public isGoalDoorOpen(team: 0 | 1): boolean {
    for (const goal of this.goalPlanes) {
      if (goal.getTeam() === team) return goal.isDoorOpen();
    }
    return false;
  }

  public update(dt: number): void {
    for (const bar of this.barObjects) bar.update(dt);
    for (const goal of this.goalPlanes) goal.update(dt);
    for (const wall of this.energyWalls) wall.update(dt);
  }

  private clearObstacles(): void {
    for (const child of [...this.obstaclesGroup.children]) {
      const mesh = child as THREE.Mesh;
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.obstaclesGroup.clear();

    for (const child of [...this.wireframesGroup.children]) {
      const ls = child as THREE.LineSegments;
      ls.geometry.dispose();
      (ls.material as THREE.Material).dispose();
    }
    this.wireframesGroup.clear();

    for (const bar of this.barObjects) bar.dispose();
    this.barObjects = [];
  }

  private clearGoalPlanes(): void {
    for (const g of this.goalPlanes) g.dispose();
    this.goalPlanes = [];
  }

  public getArenaWallAABBs(): THREE.Box3[] {
    if (!this.currentLayout) return [];

    const half = ARENA_SIZE / 2;
    const thickness = Arena.CAMERA_WALL_THICKNESS;
    const hw = BREACH_ROOM_W / 2;
    const hh = BREACH_ROOM_H / 2;
    const boxes: THREE.Box3[] = [];
    const addBox = (min: THREE.Vector3, max: THREE.Vector3): void => {
      boxes.push(new THREE.Box3(min, max));
    };

    if (this.currentLayout.goalAxis === 'z') {
      addBox(new THREE.Vector3(-half - thickness, -half, -half), new THREE.Vector3(-half + thickness, half, half));
      addBox(new THREE.Vector3(half - thickness, -half, -half), new THREE.Vector3(half + thickness, half, half));
      addBox(new THREE.Vector3(-half, -half - thickness, -half), new THREE.Vector3(half, -half + thickness, half));
      addBox(new THREE.Vector3(-half, half - thickness, -half), new THREE.Vector3(half, half + thickness, half));

      for (const sign of [-1, 1] as const) {
        const face = sign * half;
        addBox(new THREE.Vector3(-half, hh, face - thickness), new THREE.Vector3(half, half, face + thickness));
        addBox(new THREE.Vector3(-half, -half, face - thickness), new THREE.Vector3(half, -hh, face + thickness));
        addBox(new THREE.Vector3(-half, -hh, face - thickness), new THREE.Vector3(-hw, hh, face + thickness));
        addBox(new THREE.Vector3(hw, -hh, face - thickness), new THREE.Vector3(half, hh, face + thickness));
      }

      return boxes;
    }

    addBox(new THREE.Vector3(-half, -half - thickness, -half), new THREE.Vector3(half, -half + thickness, half));
    addBox(new THREE.Vector3(-half, half - thickness, -half), new THREE.Vector3(half, half + thickness, half));
    addBox(new THREE.Vector3(-half, -half, -half - thickness), new THREE.Vector3(half, half, -half + thickness));
    addBox(new THREE.Vector3(-half, -half, half - thickness), new THREE.Vector3(half, half, half + thickness));

    for (const sign of [-1, 1] as const) {
      const face = sign * half;
      addBox(new THREE.Vector3(face - thickness, hh, -half), new THREE.Vector3(face + thickness, half, half));
      addBox(new THREE.Vector3(face - thickness, -half, -half), new THREE.Vector3(face + thickness, -hh, half));
      addBox(new THREE.Vector3(face - thickness, -hh, -half), new THREE.Vector3(face + thickness, hh, -hw));
      addBox(new THREE.Vector3(face - thickness, -hh, hw), new THREE.Vector3(face + thickness, hh, half));
    }

    return boxes;
  }

  public getBreachRoomWallAABBs(): THREE.Box3[] {
    const thickness = Arena.CAMERA_WALL_THICKNESS;
    const hh = BREACH_ROOM_H / 2;
    const hw = BREACH_ROOM_W / 2;
    const hd = BREACH_ROOM_D / 2;

    return this.breachRooms.flatMap((room) => {
      const boxes: THREE.Box3[] = [];
      const addBox = (min: THREE.Vector3, max: THREE.Vector3): void => {
        boxes.push(new THREE.Box3(min, max));
      };

      if (room.openAxis === 'z') {
        addBox(
          new THREE.Vector3(room.center.x - hw, room.center.y - hh - thickness, room.center.z - hd),
          new THREE.Vector3(room.center.x + hw, room.center.y - hh + thickness, room.center.z + hd),
        );
        addBox(
          new THREE.Vector3(room.center.x - hw, room.center.y + hh - thickness, room.center.z - hd),
          new THREE.Vector3(room.center.x + hw, room.center.y + hh + thickness, room.center.z + hd),
        );
        addBox(
          new THREE.Vector3(room.center.x - hw - thickness, room.center.y - hh, room.center.z - hd),
          new THREE.Vector3(room.center.x - hw + thickness, room.center.y + hh, room.center.z + hd),
        );
        addBox(
          new THREE.Vector3(room.center.x + hw - thickness, room.center.y - hh, room.center.z - hd),
          new THREE.Vector3(room.center.x + hw + thickness, room.center.y + hh, room.center.z + hd),
        );
        const backZ = room.center.z + room.openSign * -hd;
        addBox(
          new THREE.Vector3(room.center.x - hw, room.center.y - hh, backZ - thickness),
          new THREE.Vector3(room.center.x + hw, room.center.y + hh, backZ + thickness),
        );
        return boxes;
      }

      addBox(
        new THREE.Vector3(room.center.x - hd, room.center.y - hh - thickness, room.center.z - hw),
        new THREE.Vector3(room.center.x + hd, room.center.y - hh + thickness, room.center.z + hw),
      );
      addBox(
        new THREE.Vector3(room.center.x - hd, room.center.y + hh - thickness, room.center.z - hw),
        new THREE.Vector3(room.center.x + hd, room.center.y + hh + thickness, room.center.z + hw),
      );
      addBox(
        new THREE.Vector3(room.center.x - hd, room.center.y - hh, room.center.z - hw - thickness),
        new THREE.Vector3(room.center.x + hd, room.center.y + hh, room.center.z - hw + thickness),
      );
      addBox(
        new THREE.Vector3(room.center.x - hd, room.center.y - hh, room.center.z + hw - thickness),
        new THREE.Vector3(room.center.x + hd, room.center.y + hh, room.center.z + hw + thickness),
      );
      const backX = room.center.x + room.openSign * -hd;
      addBox(
        new THREE.Vector3(backX - thickness, room.center.y - hh, room.center.z - hw),
        new THREE.Vector3(backX + thickness, room.center.y + hh, room.center.z + hw),
      );
      return boxes;
    });
  }

  private getClosedPortalBarrierAABBs(): THREE.Box3[] {
    return this.breachRooms.flatMap((room) => {
      if (this.isGoalDoorOpen(room.team)) return [];

      const sign = (-room.openSign) as 1 | -1;
      const faceCoord = sign * (ARENA_SIZE / 2);
      const slab = 0.15;
      const hw = BREACH_ROOM_W / 2;
      const hh = BREACH_ROOM_H / 2;
      const min = new THREE.Vector3();
      const max = new THREE.Vector3();

      min.y = -hh;
      max.y = hh;

      if (room.openAxis === 'x') {
        min.x = faceCoord - slab;
        max.x = faceCoord + slab;
        min.z = -hw;
        max.z = hw;
      } else {
        min.z = faceCoord - slab;
        max.z = faceCoord + slab;
        min.x = -hw;
        max.x = hw;
      }

      return [new THREE.Box3(min, max)];
    });
  }

  private clearBreachRooms(): void {
    for (const room of this.breachRooms) {
      this.scene.remove(room.group);
      for (const child of room.group.children) {
        const m = child as THREE.Mesh;
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    }
    this.breachRooms = [];
    for (const wall of this.energyWalls) wall.dispose();
    this.energyWalls = [];
  }

  public setState(_id: string): void {
    console.warn('setState() is deprecated; use loadLayout() instead');
  }

  public getCurrentStateId(): string {
    return this.currentLayout ? String(this.currentLayout.seed) : 'none';
  }
}
