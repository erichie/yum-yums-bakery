import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';

export interface DynamicBodyRecord {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  mesh: THREE.Object3D;
  tag?: string;
}

/**
 * Custom Rapier3D Physics World Wrapper
 * Manages static level geometry colliders, kinematic player character controller,
 * dynamic physics props/grenades, and world collision raycasts.
 */
export class PhysicsWorld {
  public world!: RAPIER.World;
  public ready = false;

  private staticColliders: RAPIER.Collider[] = [];
  private dynamicBodies: DynamicBodyRecord[] = [];
  private taggedColliders = new Map<string, RAPIER.Collider>();

  public async init(): Promise<void> {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -22.5, z: 0 });
    this.ready = true;
  }

  public resetWorld(): void {
    if (!this.ready) return;
    this.staticColliders = [];
    this.dynamicBodies = [];
    this.taggedColliders.clear();
    this.world.free();
    this.world = new RAPIER.World({ x: 0, y: -22.5, z: 0 });
  }

  public addStaticBox(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    tag?: string
  ): RAPIER.Collider {
    const desc = RAPIER.ColliderDesc.cuboid(sx * 0.5, sy * 0.5, sz * 0.5)
      .setTranslation(cx, cy, cz)
      .setFriction(0.6);
    const col = this.world.createCollider(desc);
    this.staticColliders.push(col);
    if (tag) {
      this.taggedColliders.set(tag, col);
    }
    return col;
  }

  public removeTaggedCollider(tag: string): void {
    const col = this.taggedColliders.get(tag);
    if (col) {
      this.world.removeCollider(col, true);
      this.taggedColliders.delete(tag);
    }
  }

  public createPlayerController(): {
    body: RAPIER.RigidBody;
    collider: RAPIER.Collider;
    controller: RAPIER.KinematicCharacterController;
  } {
    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 1.5, 0);
    const body = this.world.createRigidBody(bodyDesc);
    // Capsule: half-height 0.55 + radius 0.36 => total height ~1.82m
    const colDesc = RAPIER.ColliderDesc.capsule(0.55, 0.36);
    const collider = this.world.createCollider(colDesc, body);

    const controller = this.world.createCharacterController(0.04);
    controller.enableAutostep(0.45, 0.25, true);
    controller.enableSnapToGround(0.35);
    controller.setApplyImpulsesToDynamicBodies(true);
    controller.setMaxSlopeClimbAngle((52 * Math.PI) / 180);
    controller.setMinSlopeSlideAngle((60 * Math.PI) / 180);

    return { body, collider, controller };
  }

  public addDynamicSphere(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    radius: number,
    mesh: THREE.Object3D,
    restitution = 0.55,
    tag?: string
  ): DynamicBodyRecord {
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(pos.x, pos.y, pos.z)
      .setLinvel(vel.x, vel.y, vel.z)
      .setLinearDamping(0.35)
      .setAngularDamping(0.4);
    const body = this.world.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.ball(radius)
      .setRestitution(restitution)
      .setFriction(0.6)
      .setDensity(1.5);
    const collider = this.world.createCollider(colDesc, body);
    const rec: DynamicBodyRecord = { body, collider, mesh, tag };
    this.dynamicBodies.push(rec);
    return rec;
  }

  public removeDynamicBody(rec: DynamicBodyRecord): void {
    const idx = this.dynamicBodies.indexOf(rec);
    if (idx !== -1) this.dynamicBodies.splice(idx, 1);
    if (this.world.bodies.contains(rec.body.handle)) {
      this.world.removeRigidBody(rec.body);
    }
  }

  public step(dt: number): void {
    if (!this.ready) return;
    this.world.timestep = dt;
    this.world.step();

    for (const rec of this.dynamicBodies) {
      if (!this.world.bodies.contains(rec.body.handle)) continue;
      const t = rec.body.translation();
      const r = rec.body.rotation();
      rec.mesh.position.set(t.x, t.y, t.z);
      rec.mesh.quaternion.set(r.x, r.y, r.z, r.w);
    }
  }

  public castWorldRay(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number,
    excludeCollider?: RAPIER.Collider
  ): { point: THREE.Vector3; normal: THREE.Vector3; distance: number } | null {
    const ray = new RAPIER.Ray(
      { x: origin.x, y: origin.y, z: origin.z },
      { x: dir.x, y: dir.y, z: dir.z }
    );
    const hit = this.world.castRayAndGetNormal(
      ray,
      maxDist,
      true,
      undefined,
      undefined,
      excludeCollider
    );
    if (!hit) return null;
    const dist = hit.timeOfImpact;
    const p = origin.clone().addScaledVector(dir, dist);
    const n = new THREE.Vector3(hit.normal.x, hit.normal.y, hit.normal.z);
    return { point: p, normal: n, distance: dist };
  }
}
