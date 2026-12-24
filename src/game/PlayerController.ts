import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld } from '../engine/PhysicsWorld';
import { InputManager } from '../engine/InputManager';
import { AudioEngine } from '../engine/AudioEngine';

export class PlayerController {
  public camera: THREE.PerspectiveCamera;
  public position = new THREE.Vector3(0, 1.6, 0);
  public velocity = new THREE.Vector3();

  public yaw = 0;
  public pitch = 0;
  public roll = 0;

  // Destiny-style vitals
  public health = 100;
  public maxHealth = 100;
  public shield = 100;
  public maxShield = 100;
  private timeSinceDamaged = 10;
  public damageFlash = 0;

  // Chef abilities
  public grenadeCooldown = 0;
  public readonly grenadeMaxCooldown = 7.5;
  public superCharge = 35; // 0..100
  public superActiveTimer = 0;
  public readonly superDuration = 10.0;

  // Movement state
  public isGrounded = false;
  public isSprinting = false;
  public isSliding = false;
  public isCrouching = false;
  public isGliding = false;
  public isMantling = false;
  public isInBakery = true;
  public speedlinesIntensity = 0;

  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private airJumpsUsed = 0;
  private glideFuel = 1.0;
  private slideTimer = 0;
  private slideDir = new THREE.Vector3();
  private mantleTimer = 0;
  private mantleTargetY = 0;

  private eyeHeight = 1.62;
  private bobPhase = 0;
  private footstepAccum = 0;
  public screenShake = 0;
  private recoilPitch = 0;
  private recoilYaw = 0;

  public body!: RAPIER.RigidBody;
  public collider!: RAPIER.Collider;
  public controller!: RAPIER.KinematicCharacterController;

  private physics: PhysicsWorld;
  private audio: AudioEngine;

  constructor(camera: THREE.PerspectiveCamera, physics: PhysicsWorld, audio: AudioEngine) {
    this.camera = camera;
    this.physics = physics;
    this.audio = audio;
  }

  public initPhysics(spawnPos: THREE.Vector3, spawnYaw = 0): void {
    const res = this.physics.createPlayerController();
    this.body = res.body;
    this.collider = res.collider;
    this.controller = res.controller;
    this.teleport(spawnPos, spawnYaw);
  }

  public teleport(pos: THREE.Vector3, yaw?: number): void {
    this.position.copy(pos);
    this.velocity.set(0, 0, 0);
    if (yaw !== undefined) {
      this.yaw = yaw;
      this.pitch = 0;
    }
    if (this.body) {
      this.body.setNextKinematicTranslation({ x: pos.x, y: pos.y + 0.92, z: pos.z });
      this.body.setTranslation({ x: pos.x, y: pos.y + 0.92, z: pos.z }, true);
    }
    this.isSliding = false;
    this.isGliding = false;
    this.isMantling = false;
  }

  public addRecoil(pitchKick: number, yawKick: number, shake = 0.08): void {
    this.recoilPitch += pitchKick;
    this.recoilYaw += yawKick;
    this.screenShake = Math.min(0.45, this.screenShake + shake);
  }

  public addSuperCharge(amount: number): void {
    if (this.superActiveTimer > 0) return;
    this.superCharge = Math.min(100, this.superCharge + amount);
  }

  public activateSuper(): boolean {
    if (this.superCharge < 100 || this.superActiveTimer > 0) return false;
    this.superCharge = 0;
    this.superActiveTimer = this.superDuration;
    this.shield = this.maxShield;
    this.health = Math.min(this.maxHealth, this.health + 35);
    this.grenadeCooldown = 0;
    this.screenShake = 0.32;
    this.audio.playOvenTimerSuper();
    return true;
  }

  public takeDamage(amount: number): boolean {
    if (this.superActiveTimer > 0) {
      amount *= 0.45; // Damage resistance during 450F Overdrive
    }
    this.timeSinceDamaged = 0;
    this.damageFlash = Math.min(1.0, this.damageFlash + 0.65);
    this.screenShake = Math.min(0.4, this.screenShake + 0.16);
    this.audio.playPlayerHurt();

    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, amount);
      this.shield -= absorbed;
      amount -= absorbed;
    }
    if (amount > 0) {
      this.health = Math.max(0, this.health - amount);
    }
    return this.health <= 0;
  }

  public heal(amount: number): void {
    this.health = Math.min(this.maxHealth, this.health + amount);
    this.shield = Math.min(this.maxShield, this.shield + amount * 0.5);
  }

  public resetVitals(): void {
    this.health = this.maxHealth;
    this.shield = this.maxShield;
    this.damageFlash = 0;
    this.superActiveTimer = 0;
    this.grenadeCooldown = 0;
  }

  public getForward(): THREE.Vector3 {
    const fwd = new THREE.Vector3(0, 0, -1);
    const euler = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ');
    fwd.applyEuler(euler);
    return fwd.normalize();
  }

  public getEyePosition(): THREE.Vector3 {
    return new THREE.Vector3(this.position.x, this.position.y + this.eyeHeight, this.position.z);
  }

  public update(dt: number, input: InputManager, isAds: boolean, frozen = false): void {
    // Vitals & timers
    this.timeSinceDamaged += dt;
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4);
    this.screenShake = Math.max(0, this.screenShake - dt * 2.8);

    if (this.timeSinceDamaged > 3.8 && this.shield < this.maxShield) {
      this.shield = Math.min(this.maxShield, this.shield + 28 * dt);
    }

    if (this.grenadeCooldown > 0) {
      this.grenadeCooldown = Math.max(0, this.grenadeCooldown - dt * (this.superActiveTimer > 0 ? 3.5 : 1));
    }

    if (this.superActiveTimer > 0) {
      this.superActiveTimer = Math.max(0, this.superActiveTimer - dt);
    } else if (!this.isInBakery) {
      this.superCharge = Math.min(100, this.superCharge + dt * 1.4);
    }

    // Look input
    const look = input.consumeLook();
    const adsSens = isAds ? 0.62 : 1.0;
    if (!frozen && input.isGameplayActive()) {
      this.yaw -= look.dx * adsSens;
      this.pitch -= look.dy * adsSens;
    }

    // Apply spring recoil
    this.pitch += this.recoilPitch * dt * 14;
    this.yaw += this.recoilYaw * dt * 14;
    this.recoilPitch = THREE.MathUtils.lerp(this.recoilPitch, 0, Math.min(1, dt * 12));
    this.recoilYaw = THREE.MathUtils.lerp(this.recoilYaw, 0, Math.min(1, dt * 12));
    this.pitch = Math.max(-Math.PI * 0.48, Math.min(Math.PI * 0.48, this.pitch));

    if (frozen || !this.body || !this.controller) {
      this.updateCameraTransform(dt, isAds);
      return;
    }

    // Movement input vector in horizontal plane (desktop WASD + mobile virtual thumbstick)
    const axes = input.getMoveAxes();
    const forwardInput = axes.forward;
    const rightInput = axes.right;
    const wantSprint = input.isDown('ShiftLeft') || input.isDown('ShiftRight') || input.virtualSprint;
    const wantCrouch = input.isDown('ControlLeft') || input.isDown('KeyC');
    const crouchJustPressed = input.wasPressed('ControlLeft') || input.wasPressed('KeyC');

    const forwardXZ = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const rightXZ = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wishDir = new THREE.Vector3()
      .addScaledVector(forwardXZ, forwardInput)
      .addScaledVector(rightXZ, rightInput);
    if (wishDir.lengthSq() > 0.001) wishDir.normalize();

    const superMult = this.superActiveTimer > 0 ? 1.24 : 1.0;

    // Sprint & Destiny Crouch-Slide
    if (crouchJustPressed && this.isGrounded && (this.isSprinting || this.velocity.length() > 7.2) && !this.isSliding) {
      this.isSliding = true;
      this.slideTimer = 0.62;
      this.slideDir.copy(wishDir.lengthSq() > 0.01 ? wishDir : forwardXZ).normalize();
      this.velocity.x = this.slideDir.x * 14.8 * superMult;
      this.velocity.z = this.slideDir.z * 14.8 * superMult;
      this.audio.playSlide();
    }

    if (this.isSliding) {
      this.slideTimer -= dt;
      // Smooth slide deceleration
      this.velocity.x *= Math.max(0.5, 1 - dt * 2.1);
      this.velocity.z *= Math.max(0.5, 1 - dt * 2.1);
      if (this.slideTimer <= 0 || !this.isGrounded) {
        this.isSliding = false;
      }
    } else {
      this.isCrouching = wantCrouch && this.isGrounded;
      this.isSprinting = wantSprint && forwardInput > 0 && !isAds && !this.isCrouching;
      const baseSpeed = this.isCrouching
        ? 3.8
        : this.isSprinting
          ? 10.4
          : isAds
            ? 4.6
            : 6.8;
      const targetSpeed = baseSpeed * superMult;
      const accel = this.isGrounded ? 16.0 : 6.8;
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, wishDir.x * targetSpeed, Math.min(1, dt * accel));
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, wishDir.z * targetSpeed, Math.min(1, dt * accel));
    }

    // Coyote time & jump buffer
    if (this.isGrounded) {
      this.coyoteTimer = 0.14;
      this.airJumpsUsed = 0;
      this.glideFuel = 1.0;
      this.isGliding = false;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (input.wasPressed('Space')) {
      this.jumpBufferTimer = 0.15;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    // Jump & Destiny Baker's Double-Jump / Glide
    if (this.jumpBufferTimer > 0) {
      if (this.coyoteTimer > 0) {
        // Primary jump (carrying slide momentum if jumping out of a slide!)
        this.velocity.y = 8.4;
        if (this.isSliding) {
          this.isSliding = false;
          this.velocity.x *= 1.12;
          this.velocity.z *= 1.12;
        }
        this.isGrounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.audio.playJump(false);
      } else if (this.airJumpsUsed === 0 && !this.isInBakery) {
        // Destiny Lift / Double-Jump boost!
        this.airJumpsUsed = 1;
        this.velocity.y = Math.max(this.velocity.y * 0.3, 0) + 8.6;
        if (wishDir.lengthSq() > 0.01) {
          this.velocity.x += wishDir.x * 2.4;
          this.velocity.z += wishDir.z * 2.4;
        }
        this.isGliding = true;
        this.jumpBufferTimer = 0;
        this.audio.playJump(true);
      }
    }

    // Hold Space in mid-air to Glide (Destiny Warlock/Titan Lift feel)
    if (!this.isGrounded && this.airJumpsUsed > 0 && input.isDown('Space') && this.glideFuel > 0 && this.velocity.y < 1.2) {
      this.isGliding = true;
      this.glideFuel = Math.max(0, this.glideFuel - dt * 0.82);
      this.velocity.y = Math.max(this.velocity.y - 6.5 * dt, -1.6);
    } else {
      this.isGliding = false;
      this.velocity.y -= 22.5 * dt;
    }

    // Auto-Mantle / Ledge Vault Check when airborne & pressing forward toward a ledge
    if (!this.isGrounded && !this.isMantling && forwardInput > 0 && this.velocity.y > -6.5) {
      const chestOrigin = new THREE.Vector3(this.position.x, this.position.y + 1.15, this.position.z);
      const headOrigin = new THREE.Vector3(this.position.x, this.position.y + 2.05, this.position.z);
      const chestHit = this.physics.castWorldRay(chestOrigin, forwardXZ, 0.78, this.collider);
      const headHit = this.physics.castWorldRay(headOrigin, forwardXZ, 0.95, this.collider);
      if (chestHit && !headHit) {
        // Found a vaultable ledge!
        this.isMantling = true;
        this.mantleTimer = 0.22;
        this.mantleTargetY = this.position.y + 1.15;
        this.velocity.y = 7.4;
        this.velocity.x = forwardXZ.x * 4.5;
        this.velocity.z = forwardXZ.z * 4.5;
        this.audio.playJump(false);
      }
    }

    if (this.isMantling) {
      this.mantleTimer -= dt;
      if (this.mantleTimer <= 0 || this.position.y >= this.mantleTargetY) {
        this.isMantling = false;
      }
    }

    // Move Kinematic Character Controller in Rapier
    const desiredTranslation = {
      x: this.velocity.x * dt,
      y: this.velocity.y * dt,
      z: this.velocity.z * dt,
    };
    this.controller.computeColliderMovement(this.collider, desiredTranslation);
    const corrected = this.controller.computedMovement();
    const currentPos = this.body.translation();
    const nextX = currentPos.x + corrected.x;
    const nextY = currentPos.y + corrected.y;
    const nextZ = currentPos.z + corrected.z;

    this.body.setNextKinematicTranslation({ x: nextX, y: nextY, z: nextZ });
    this.position.set(nextX, nextY - 0.92, nextZ);

    this.isGrounded = this.controller.computedGrounded();
    if (this.isGrounded && this.velocity.y < 0) {
      this.velocity.y = -0.8;
    }

    // Footsteps & head bob
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.isGrounded && horizSpeed > 1.2 && !this.isSliding) {
      this.bobPhase += dt * horizSpeed * 1.45;
      this.footstepAccum += dt * horizSpeed;
      if (this.footstepAccum > 2.85) {
        this.footstepAccum = 0;
        this.audio.playFootstep(!this.isInBakery);
      }
    }

    // Speedlines intensity for Spider-Verse shader pass
    const targetSpeedlines =
      this.isSliding
        ? 0.95
        : this.superActiveTimer > 0
          ? 0.65
          : this.isSprinting && horizSpeed > 8.5
            ? 0.25
            : 0.0;
    this.speedlinesIntensity = THREE.MathUtils.lerp(
      this.speedlinesIntensity,
      targetSpeedlines,
      Math.min(1, dt * 8)
    );

    this.updateCameraTransform(dt, isAds);
  }

  private updateCameraTransform(dt: number, isAds: boolean): void {
    const targetEye = this.isSliding ? 0.88 : this.isCrouching ? 1.12 : 1.62;
    this.eyeHeight = THREE.MathUtils.lerp(this.eyeHeight, targetEye, Math.min(1, dt * 13));

    const targetFov = isAds
      ? 56
      : this.isSliding
        ? 86
        : this.superActiveTimer > 0
          ? 84
          : this.isSprinting
            ? 80
            : 74;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 11));
      this.camera.updateProjectionMatrix();
    }

    const targetRoll = this.isSliding ? -0.075 : 0;
    this.roll = THREE.MathUtils.lerp(this.roll, targetRoll, Math.min(1, dt * 10));

    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const bobAmp = this.isGrounded && !this.isSliding && horizSpeed > 1.0 ? (isAds ? 0.012 : 0.042) : 0;
    const bobY = Math.sin(this.bobPhase) * bobAmp;
    const bobX = Math.cos(this.bobPhase * 0.5) * bobAmp * 0.6;

    const shakeX = (Math.random() - 0.5) * this.screenShake * 0.16;
    const shakeY = (Math.random() - 0.5) * this.screenShake * 0.16;

    this.camera.position.set(
      this.position.x + bobX + shakeX,
      this.position.y + this.eyeHeight + bobY + shakeY,
      this.position.z
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.pitch, this.yaw, this.roll);
  }
}
