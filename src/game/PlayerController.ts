import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld } from '../engine/PhysicsWorld';
import { InputManager } from '../engine/InputManager';
import { AudioEngine } from '../engine/AudioEngine';

/**
 * Destiny-Grade FPS Movement Controller
 * Features:
 * - Weighted grounded acceleration & crisp counter-strafing
 * - Spring-damped heavy landing dip + impact thud scaled by fall velocity
 * - Subtle strafe camera roll + rhythmic sprint stride bob
 * - Explosive Destiny Crouch-Slide with momentum preservation & slide-jump carry
 * - Directional Baker's Lift / Double-Jump Glide (feather/cancel/re-engage while fuel lasts!)
 * - Auto ledge-mantle clamber with camera nod
 */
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
  public superCharge = 35;
  public superActiveTimer = 0;
  public readonly superDuration = 10.0;

  // Movement state
  public isGrounded = false;
  public wasGrounded = false;
  public isSprinting = false;
  public isSliding = false;
  public isCrouching = false;
  public isGliding = false;
  public isMantling = false;
  public isInBakery = true;
  public speedlinesIntensity = 0;
  public lastLookDeltaX = 0;
  public lastLookDeltaY = 0;
  public landingImpulse = 0; // exposed to WeaponSystem for heavy viewmodel drop!

  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private airJumpsUsed = 0;
  private glideFuel = 1.0;
  private slideTimer = 0;
  private slideCooldown = 0;
  private slideDir = new THREE.Vector3();
  private mantleTimer = 0;
  private mantleTargetY = 0;
  private peakFallSpeed = 0;

  // 2nd-order spring for heavy landing camera dip & FOV punch
  private landDipPos = 0;
  private landDipVel = 0;
  private fovPunch = 0;
  private strafeRoll = 0;

  private eyeHeight = 1.62;
  private bobPhase = 0;
  private footstepAccum = 0;
  public screenShake = 0;

  // Damped spring camera recoil (true Destiny kick & recovery)
  private recoilPitch = 0;
  private recoilPitchVel = 0;
  private recoilYaw = 0;
  private recoilYawVel = 0;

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

  public initPhysics(spawnPos: THREE.Vector3, spawnYaw = 0, spawnPitch = 0): void {
    const res = this.physics.createPlayerController();
    this.body = res.body;
    this.collider = res.collider;
    this.controller = res.controller;
    this.teleport(spawnPos, spawnYaw, spawnPitch);
  }

  public teleport(pos: THREE.Vector3, yaw?: number, pitch?: number): void {
    this.position.copy(pos);
    this.velocity.set(0, 0, 0);
    if (yaw !== undefined) {
      this.yaw = yaw;
      this.pitch = pitch ?? 0;
    } else if (pitch !== undefined) {
      this.pitch = pitch;
    }
    if (this.body) {
      this.body.setNextKinematicTranslation({ x: pos.x, y: pos.y + 0.92, z: pos.z });
      this.body.setTranslation({ x: pos.x, y: pos.y + 0.92, z: pos.z }, true);
    }
    this.isSliding = false;
    this.isGliding = false;
    this.isMantling = false;
    this.peakFallSpeed = 0;
    this.landDipPos = 0;
    this.landDipVel = 0;
  }

  public addRecoil(pitchKick: number, yawKick: number, shake = 0.08, fovKick = 0.0): void {
    this.recoilPitchVel += pitchKick * 18;
    this.recoilYawVel += yawKick * 16;
    this.screenShake = Math.min(0.48, this.screenShake + shake);
    this.fovPunch = Math.min(6.0, this.fovPunch + fovKick);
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
    this.health = Math.min(this.maxHealth, this.health + 40);
    this.grenadeCooldown = 0;
    this.screenShake = 0.36;
    this.fovPunch = 6.0;
    this.audio.playOvenTimerSuper();
    return true;
  }

  public takeDamage(amount: number): boolean {
    if (this.superActiveTimer > 0) {
      amount *= 0.45;
    }
    this.timeSinceDamaged = 0;
    this.damageFlash = Math.min(1.0, this.damageFlash + 0.65);
    this.screenShake = Math.min(0.45, this.screenShake + 0.18);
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

  public resetVitals(resetSuper = false): void {
    this.health = this.maxHealth;
    this.shield = this.maxShield;
    this.damageFlash = 0;
    this.superActiveTimer = 0;
    this.grenadeCooldown = 0;
    this.screenShake = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.recoilPitchVel = 0;
    this.recoilYawVel = 0;
    this.fovPunch = 0;
    this.speedlinesIntensity = 0;
    this.peakFallSpeed = 0;
    if (resetSuper) {
      this.superCharge = 35;
    }
  }

  public applyJumpPadBoost(velY: number): void {
    this.velocity.y = Math.max(this.velocity.y, velY);
    this.isGrounded = false;
    this.wasGrounded = false;
    this.coyoteTimer = 0;
    this.airJumpsUsed = 0;
    this.isSliding = false;
  }

  public getForward(): THREE.Vector3 {
    const fwd = new THREE.Vector3(0, 0, -1);
    const euler = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ');
    fwd.applyEuler(euler);
    return fwd.normalize();
  }

  public getEyePosition(): THREE.Vector3 {
    return new THREE.Vector3(this.position.x, this.position.y + this.eyeHeight + this.landDipPos, this.position.z);
  }

  /**
   * Called every render frame (outside the fixed 60Hz physics accumulator!) for zero-latency
   * mouse and 1:1 mobile touch aiming, plus optional touch aim-assist magnetism over targets.
   */
  public applyLook(dt: number, input: InputManager, isAds: boolean, onTarget: boolean, frozen = false): void {
    const look = input.consumeLook();
    const adsSens = isAds ? 0.58 : 1.0;
    const touchAssist = input.touchMode && onTarget ? 0.64 : 1.0;
    if (!frozen && input.isGameplayActive()) {
      // Scale both 1:1 tracking (via input.consumeLook) AND outer-rim / quick-turn turbo spin with Aim Sensitivity!
      const sensScale = THREE.MathUtils.clamp(input.sensitivity / 0.0021, 0.45, 2.4);
      const rimYaw = input.virtualLookX * 1.45 * sensScale * dt;
      const rimPitch = input.virtualLookY * 0.72 * sensScale * dt;
      this.lastLookDeltaX = (look.dx + rimYaw) * adsSens * touchAssist;
      this.lastLookDeltaY = (look.dy + rimPitch) * adsSens * touchAssist;
      this.yaw -= this.lastLookDeltaX;
      this.pitch -= this.lastLookDeltaY;
      this.pitch = Math.max(-Math.PI * 0.48, Math.min(Math.PI * 0.48, this.pitch));
    } else {
      this.lastLookDeltaX = 0;
      this.lastLookDeltaY = 0;
    }
    // Sync camera rotation immediately so rendering never waits a physics frame!
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw + this.recoilYaw;
    this.camera.rotation.x = Math.max(-Math.PI * 0.49, Math.min(Math.PI * 0.49, this.pitch + this.recoilPitch));
  }

  public update(dt: number, input: InputManager, isAds: boolean, frozen = false): void {
    this.landingImpulse = 0;
    this.timeSinceDamaged += dt;
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4);
    this.screenShake = Math.max(0, this.screenShake - dt * 2.9);
    this.fovPunch = THREE.MathUtils.lerp(this.fovPunch, 0, Math.min(1, dt * 11));
    if (this.slideCooldown > 0) this.slideCooldown = Math.max(0, this.slideCooldown - dt);

    if (this.timeSinceDamaged > 3.6 && this.shield < this.maxShield) {
      this.shield = Math.min(this.maxShield, this.shield + 32 * dt);
    }

    if (this.grenadeCooldown > 0) {
      this.grenadeCooldown = Math.max(0, this.grenadeCooldown - dt * (this.superActiveTimer > 0 ? 3.5 : 1));
    }

    if (this.superActiveTimer > 0) {
      this.superActiveTimer = Math.max(0, this.superActiveTimer - dt);
    } else if (!this.isInBakery) {
      this.superCharge = Math.min(100, this.superCharge + dt * 1.45);
    }

    // 2nd-Order Spring Camera Recoil (crisp upward kick + natural Destiny settle!)
    const recoilStiff = 125;
    const recoilDamp = 16;
    this.recoilPitchVel += (-recoilStiff * this.recoilPitch - recoilDamp * this.recoilPitchVel) * dt;
    this.recoilPitch += this.recoilPitchVel * dt;
    this.recoilYawVel += (-recoilStiff * this.recoilYaw - recoilDamp * this.recoilYawVel) * dt;
    this.recoilYaw += this.recoilYawVel * dt;
    this.pitch = Math.max(-Math.PI * 0.48, Math.min(Math.PI * 0.48, this.pitch));

    // 2nd-Order Spring for Heavy Landing Dip
    const landStiff = 150;
    const landDamp = 15;
    this.landDipVel += (-landStiff * this.landDipPos - landDamp * this.landDipVel) * dt;
    this.landDipPos += this.landDipVel * dt;

    if (frozen || !this.body || !this.controller) {
      this.updateCameraTransform(dt, isAds, 0);
      return;
    }

    const axes = input.getMoveAxes();
    const forwardInput = axes.forward;
    const rightInput = axes.right;
    const wantSprint = input.isDown('ShiftLeft') || input.isDown('ShiftRight') || input.virtualSprint;
    const wantCrouch = input.isDown('ControlLeft') || input.isDown('KeyC') || input.virtualCrouchToggled;
    const crouchJustPressed = input.wasPressed('ControlLeft') || input.wasPressed('KeyC');
    const mobileSlidePressed = input.wasPressed('MobileSlide');

    const forwardXZ = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const rightXZ = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wishVec = new THREE.Vector3()
      .addScaledVector(forwardXZ, forwardInput)
      .addScaledVector(rightXZ, rightInput);
    // Preserve true analog thumbstick magnitude (0..1) so gentle pushes creep/adjust instead of lurching to 100%!
    const wishMag = Math.min(1, wishVec.length());
    const wishDir = wishMag > 0.001 ? wishVec.clone().divideScalar(wishVec.length()) : new THREE.Vector3();

    const superMult = this.superActiveTimer > 0 ? 1.24 : 1.0;

    // Explosive Destiny Crouch-Slide! (Desktop: sprint+crouch; Mobile: dedicated SLIDE button works anytime!)
    const canSlide =
      this.isGrounded &&
      this.slideCooldown <= 0 &&
      !this.isSliding &&
      (mobileSlidePressed || (crouchJustPressed && (this.isSprinting || Math.hypot(this.velocity.x, this.velocity.z) > 6.8)));

    if (canSlide) {
      input.virtualCrouchToggled = false;
      this.isSliding = true;
      this.slideTimer = 0.66;
      this.slideCooldown = 0.9;
      this.slideDir.copy(wishDir.lengthSq() > 0.01 ? wishDir : forwardXZ).normalize();
      this.velocity.x = this.slideDir.x * 15.8 * superMult;
      this.velocity.z = this.slideDir.z * 15.8 * superMult;
      this.landDipVel -= 2.4;
      this.fovPunch = 4.2;
      this.audio.playSlide();
    }

    if (this.isSliding) {
      this.slideTimer -= dt;
      // Smooth weighty slide friction + subtle steering control
      const decay = Math.exp(-2.35 * dt);
      this.velocity.x *= decay;
      this.velocity.z *= decay;
      if (wishDir.lengthSq() > 0.01) {
        this.velocity.x += wishDir.x * 4.0 * dt;
        this.velocity.z += wishDir.z * 4.0 * dt;
      }
      if (this.slideTimer <= 0 || !this.isGrounded || Math.hypot(this.velocity.x, this.velocity.z) < 4.5) {
        this.isSliding = false;
      }
    } else {
      this.isCrouching = wantCrouch && this.isGrounded;
      this.isSprinting = wantSprint && forwardInput > 0.15 && !isAds && !this.isCrouching;
      const baseSpeed = this.isCrouching
        ? 3.8
        : this.isSprinting
          ? 10.6
          : isAds
            ? 4.7
            : 7.0;
      const targetSpeed = baseSpeed * superMult * wishMag;
      // Snappy Destiny start/stop ground traction (zero floaty ice-skating!)
      const isStopping = wishMag < 0.02;
      const accel = this.isGrounded ? (isStopping ? 24.0 : 18.5) : 6.4;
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
      if (this.velocity.y < this.peakFallSpeed) {
        this.peakFallSpeed = this.velocity.y;
      }
    }

    if (input.wasPressed('Space')) {
      this.jumpBufferTimer = 0.15;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    // Crisp, grounded Jump + Controlled Double-Jump (NO floaty moon-gravity flying when sprinting!)
    if (this.jumpBufferTimer > 0) {
      if (this.coyoteTimer > 0) {
        this.velocity.y = 9.4;
        if (this.isSliding) {
          // Crisp Destiny Slide-Jump carry (bounded so player never flies uncontrollably!)
          this.isSliding = false;
          this.velocity.x *= 1.04;
          this.velocity.z *= 1.04;
        }
        this.isGrounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.landDipVel += 1.4;
        this.audio.playJump(false);
      } else if (!this.isInBakery && this.airJumpsUsed === 0) {
        // Crisp single mid-air Destiny Hunter Double-Jump — no forward rocket launch, no float hover!
        this.airJumpsUsed = 1;
        this.velocity.y = 8.4;
        this.isGliding = false;
        this.jumpBufferTimer = 0;
        this.fovPunch = 1.6;
        this.audio.playJump(true);
      }
    }

    // Weighted Halo/Destiny Gravity (snappy ascent 31.5 m/s², heavier grounded descent 37.0 m/s² — ZERO float!)
    this.isGliding = false;
    const grav = this.velocity.y < 0 ? 37.0 : 31.5;
    this.velocity.y -= grav * dt;

    // Cap horizontal air speed while jumping so sprint-jumping never launches/flies across rooms!
    if (!this.isGrounded && !this.isSliding) {
      const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      const maxAirSpeed = 10.8 * superMult;
      if (hSpeed > maxAirSpeed) {
        const s = maxAirSpeed / hSpeed;
        this.velocity.x *= s;
        this.velocity.z *= s;
      }
    }

    // Auto-Mantle / Ledge Vault with camera clamber nod
    if (!this.isGrounded && !this.isMantling && forwardInput > 0 && this.velocity.y > -7.5) {
      const chestOrigin = new THREE.Vector3(this.position.x, this.position.y + 1.15, this.position.z);
      const headOrigin = new THREE.Vector3(this.position.x, this.position.y + 2.08, this.position.z);
      const chestHit = this.physics.castWorldRay(chestOrigin, forwardXZ, 0.82, this.collider);
      const headHit = this.physics.castWorldRay(headOrigin, forwardXZ, 0.98, this.collider);
      if (chestHit && !headHit) {
        this.isMantling = true;
        this.mantleTimer = 0.24;
        this.mantleTargetY = this.position.y + 1.2;
        this.velocity.y = 7.8;
        this.velocity.x = forwardXZ.x * 4.8;
        this.velocity.z = forwardXZ.z * 4.8;
        this.landDipVel -= 1.8;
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

    this.wasGrounded = this.isGrounded;
    this.isGrounded = this.controller.computedGrounded();

    // HEAVY LANDING IMPACT!
    if (this.isGrounded && !this.wasGrounded) {
      const impactMag = Math.min(1.0, Math.max(0, (-this.peakFallSpeed - 3.5) / 14.0));
      if (impactMag > 0.08) {
        this.landDipVel -= 2.8 + impactMag * 5.2;
        this.landingImpulse = 0.35 + impactMag * 0.9;
        this.screenShake = Math.min(0.32, this.screenShake + impactMag * 0.12);
        this.audio.playFootstep(!this.isInBakery);
        if (impactMag > 0.45) {
          this.audio.playSlide();
        }
      }
      this.peakFallSpeed = 0;
    }

    if (this.isGrounded && this.velocity.y < 0) {
      this.velocity.y = -0.8;
    } else if (desiredTranslation.y > 0.001 && corrected.y < desiredTranslation.y * 0.25) {
      // Prevent sticking to ceilings when jump-pad or jump velocity is blocked overhead
      this.velocity.y = 0;
    }

    // Weighty footsteps & stride bob
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.isGrounded && horizSpeed > 1.2 && !this.isSliding) {
      this.bobPhase += dt * horizSpeed * 1.48;
      this.footstepAccum += dt * horizSpeed;
      if (this.footstepAccum > 2.75) {
        this.footstepAccum = 0;
        this.audio.playFootstep(!this.isInBakery);
      }
    }

    const targetSpeedlines =
      this.isSliding
        ? 0.95
        : this.superActiveTimer > 0
          ? 0.65
          : this.isSprinting && horizSpeed > 8.6
            ? 0.28
            : 0.0;
    this.speedlinesIntensity = THREE.MathUtils.lerp(
      this.speedlinesIntensity,
      targetSpeedlines,
      Math.min(1, dt * 8)
    );

    this.updateCameraTransform(dt, isAds, rightInput);
  }

  private updateCameraTransform(dt: number, isAds: boolean, rightInput: number): void {
    const targetEye = this.isSliding ? 0.8 : this.isCrouching ? 1.12 : 1.62;
    this.eyeHeight = THREE.MathUtils.lerp(this.eyeHeight, targetEye, Math.min(1, dt * 13));

    const baseFov = isAds
      ? 54
      : this.isSliding
        ? 88
        : this.superActiveTimer > 0
          ? 84
          : this.isSprinting
            ? 81
            : 74;
    const targetFov = baseFov + this.fovPunch;
    if (Math.abs(this.camera.fov - targetFov) > 0.04) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 12));
      this.camera.updateProjectionMatrix();
    }

    // Destiny Strafe Roll + Slide Dutch Angle
    const targetRoll = this.isSliding ? -0.088 : -rightInput * (isAds ? 0.008 : 0.022);
    this.strafeRoll = THREE.MathUtils.lerp(this.strafeRoll, targetRoll, Math.min(1, dt * 10));
    this.roll = this.strafeRoll;

    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const bobAmp =
      this.isGrounded && !this.isSliding && horizSpeed > 1.0
        ? isAds
          ? 0.01
          : this.isSprinting
            ? 0.062
            : 0.038
        : 0;
    const bobY = Math.sin(this.bobPhase) * bobAmp;
    const bobX = Math.cos(this.bobPhase * 0.5) * bobAmp * 0.65;

    const shakeX = (Math.random() - 0.5) * this.screenShake * 0.16;
    const shakeY = (Math.random() - 0.5) * this.screenShake * 0.16;

    this.camera.position.set(
      this.position.x + bobX + shakeX,
      this.position.y + this.eyeHeight + this.landDipPos + bobY + shakeY,
      this.position.z
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(
      Math.max(-Math.PI * 0.48, Math.min(Math.PI * 0.48, this.pitch + this.recoilPitch)),
      this.yaw + this.recoilYaw,
      this.roll
    );
  }
}
