import * as THREE from 'three';
import { createStylizedMaterial, addInkOutline } from '../engine/SpiderVerseShader';
import { AudioEngine } from '../engine/AudioEngine';
import { COMEDY_ALIEN_BARKS, BOSS_BARKS } from './NarrativeData';

export type EnemyType = 'skitter' | 'trooper' | 'brute' | 'stalker' | 'boss';

export interface EnemyProjectile {
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  damage: number;
  life: number;
}

export interface ShockwaveRing {
  mesh: THREE.Mesh;
  center: THREE.Vector3;
  radius: number;
  maxRadius: number;
  speed: number;
  hitPlayer: boolean;
}

export interface EnemyInstance {
  id: string;
  type: EnemyType;
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  headMesh: THREE.Mesh;
  shieldMesh?: THREE.Mesh;
  homePos: THREE.Vector3;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  hp: number;
  maxHp: number;
  speed: number;
  aggroRange: number;
  alerted: boolean;
  alive: boolean;
  attackCooldown: number;
  frostedTimer: number;
  burnTimer: number;
  flinchTimer: number;
  animPhase: number;
  bossPhase: number;
  barkCooldown: number;
  hitMeshes: THREE.Object3D[];
}

export interface EnemySystemCallbacks {
  onPlayerDamage: (amount: number) => void;
  onEnemyKilled: (enemy: EnemyInstance) => void;
  onBossDefeated: (pos: THREE.Vector3) => void;
  onSubtitle: (speaker: string, text: string, duration?: number) => void;
  onComicPopup: (text: string, worldPos: THREE.Vector3, color?: string) => void;
  onHitConfirm: (crit: boolean, kill: boolean) => void;
}

/**
 * Alien Enemy AI & Grand Overlord Gordon-X9 Multi-Phase Boss System
 * Supports Destiny precision headshots, Frosting slow, Torch burn,
 * and Frosting + Torch "BRÛLÉED SHATTER!" elemental combos!
 */
export class EnemySystem {
  public enemies: EnemyInstance[] = [];
  private projectiles: EnemyProjectile[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private scene: THREE.Scene;
  private audio: AudioEngine;
  private callbacks: EnemySystemCallbacks;
  private idCounter = 0;

  constructor(scene: THREE.Scene, audio: AudioEngine, callbacks: EnemySystemCallbacks) {
    this.scene = scene;
    this.audio = audio;
    this.callbacks = callbacks;
  }

  public clear(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.group);
    }
    this.enemies = [];
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
    }
    this.projectiles = [];
    for (const s of this.shockwaves) {
      this.scene.remove(s.mesh);
    }
    this.shockwaves = [];
  }

  public populateAlienShip(): void {
    this.clear();

    // Wing 1: Detention Corridor (first encounters after grabbing Chef Knife!)
    this.spawn('skitter', new THREE.Vector3(0.5, 0, -10.5), 11);
    this.spawn('trooper', new THREE.Vector3(-1.8, 0, -16.5), 14);

    // Central Atrium Guards
    this.spawn('skitter', new THREE.Vector3(-5, 0, -28), 15);
    this.spawn('trooper', new THREE.Vector3(5, 0, -35), 16);

    // Wing 2 (West): Mess Hall & Test Kitchen (comedy aliens inspecting your gear!)
    this.spawn('trooper', new THREE.Vector3(-25, 0, -26.8), 15); // Inspecting rolling pin!
    this.spawn('trooper', new THREE.Vector3(-29, 0, -33.2), 16); // Panicking at Speed-10 Stand Mixer!
    this.spawn('skitter', new THREE.Vector3(-21, 0, -37), 15);
    this.spawn('brute', new THREE.Vector3(-34, 0, -34), 17); // Sheet-pan shield brute!

    // Wing 3 (East): Hydroponics & Cryo Storage (horror stalkers + vertical combat!)
    this.spawn('stalker', new THREE.Vector3(18, 0, -32), 16);
    this.spawn('skitter', new THREE.Vector3(26, 0, -28), 15);
    this.spawn('brute', new THREE.Vector3(31, 0, -37), 17);
    this.spawn('trooper', new THREE.Vector3(34, 4.05, -29), 18); // Upper catwalk sniper!
    this.spawn('stalker', new THREE.Vector3(35, 4.05, -38), 16); // Upper cryo lurker!
  }

  public spawnBoss(): EnemyInstance {
    const boss = this.spawn('boss', new THREE.Vector3(0, 0.9, -73), 38);
    boss.alerted = true;
    this.audio.playAlienBark(0.58);
    this.callbacks.onSubtitle('OVERLORD GORDON-X9', BOSS_BARKS[0], 5.0);
    return boss;
  }

  public spawn(type: EnemyType, pos: THREE.Vector3, aggroRange = 16): EnemyInstance {
    const g = new THREE.Group();
    g.position.copy(pos);

    let hp = 85;
    let speed = 4.2;
    let bodyMesh: THREE.Mesh;
    let headMesh: THREE.Mesh;
    let shieldMesh: THREE.Mesh | undefined;
    const hitMeshes: THREE.Object3D[] = [];

    if (type === 'skitter') {
      hp = 60;
      speed = 6.6;
      const chitin = createStylizedMaterial({ color: 0x3b286b, rimColor: 0x7dff5b, roughness: 0.45 });
      bodyMesh = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), chitin);
      bodyMesh.scale.set(1.1, 0.72, 1.35);
      bodyMesh.position.y = 0.48;
      addInkOutline(bodyMesh, 1.06);

      headMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 10, 10),
        createStylizedMaterial({ color: 0x7dff5b, emissive: 0x34a832, emissiveIntensity: 0.65 })
      );
      headMesh.position.set(0, 0.62, 0.42);
      // Stolen Pink Cupcake Liner worn as a tiny hat!!
      const liner = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.14, 0.16, 10),
        createStylizedMaterial({ color: 0xff5da2, rimColor: 0xffffff })
      );
      liner.position.y = 0.25;
      headMesh.add(liner);

      g.add(bodyMesh, headMesh);
    } else if (type === 'trooper') {
      hp = 105;
      speed = 4.1;
      const skin = createStylizedMaterial({ color: 0x2d7d69, rimColor: 0x2cf4e6, roughness: 0.45 });
      bodyMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.85, 8, 12), skin);
      bodyMesh.position.y = 0.95;
      addInkOutline(bodyMesh, 1.05);

      headMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 12, 12),
        createStylizedMaterial({ color: 0x43c99f, emissive: 0x165947, emissiveIntensity: 0.4, rimColor: 0xffae2b })
      );
      headMesh.position.set(0, 1.72, 0.05);
      addInkOutline(headMesh, 1.06);

      // Glowing eyes
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffae2b });
      const eL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), eyeMat);
      eL.position.set(-0.12, 0.04, 0.26);
      const eR = eL.clone();
      eR.position.x = 0.12;
      headMesh.add(eL, eR);

      // Comedic bright yellow Oven Mitts on its arms!!
      const mittMat = createStylizedMaterial({ color: 0xffcc29, rimColor: 0xff5da2 });
      for (const sx of [-0.46, 0.46]) {
        const mitt = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.26), mittMat);
        mitt.position.set(sx, 1.05, 0.32);
        addInkOutline(mitt, 1.06);
        g.add(mitt);
      }
      g.add(bodyMesh, headMesh);
    } else if (type === 'brute') {
      hp = 210;
      speed = 3.1;
      const armor = createStylizedMaterial({ color: 0x3b2247, metalness: 0.45, roughness: 0.4, rimColor: 0xff5da2 });
      bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.55, 0.85), armor);
      bodyMesh.position.y = 1.05;
      addInkOutline(bodyMesh, 1.04);

      headMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.35, 12, 12),
        createStylizedMaterial({ color: 0xff5da2, emissive: 0x9c1c56, emissiveIntensity: 0.6 })
      );
      headMesh.position.set(0, 2.08, 0.1);
      addInkOutline(headMesh, 1.06);

      // Giant Stolen Nordic-Ware Baking Cookie Sheet held as a Riot Shield!!
      shieldMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.25, 1.45, 0.1),
        createStylizedMaterial({ color: 0xd0dce8, metalness: 0.85, roughness: 0.2, rimColor: 0x2cf4e6 })
      );
      shieldMesh.position.set(0.15, 1.1, 0.72);
      addInkOutline(shieldMesh, 1.04);

      g.add(bodyMesh, headMesh, shieldMesh);
    } else if (type === 'stalker') {
      hp = 125;
      speed = 6.1;
      const ghostMat = createStylizedMaterial({
        color: 0x452878,
        emissive: 0x7b4dff,
        emissiveIntensity: 0.5,
        transparent: true,
        opacity: 0.46,
        rimColor: 0x2cf4e6,
        rimStrength: 0.9,
      });
      bodyMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.15, 8, 12), ghostMat);
      bodyMesh.position.y = 1.05;

      headMesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.34, 0),
        createStylizedMaterial({ color: 0x2cf4e6, emissive: 0x2cf4e6, emissiveIntensity: 0.85 })
      );
      headMesh.position.set(0, 1.92, 0.12);

      g.add(bodyMesh, headMesh);
    } else {
      // GRAND OVERLORD GORDON-X9 (BOSS)
      hp = 1450;
      speed = 4.6;
      const bossArmor = createStylizedMaterial({
        color: 0x2a1438,
        metalness: 0.55,
        roughness: 0.3,
        rimColor: 0xffae2b,
        rimStrength: 0.85,
      });
      bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.7, 1.5), bossArmor);
      bodyMesh.position.y = 1.65;
      addInkOutline(bodyMesh, 1.03);

      // Glowing Core on chest
      const chestCore = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.55, 0),
        new THREE.MeshBasicMaterial({ color: 0xff2e55 })
      );
      chestCore.position.set(0, 1.8, 0.85);
      g.add(chestCore);

      // Head + Giant Glowing Holographic Executive Chef's Toque (CRIT WEAKSPOT!)
      headMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.62, 14, 14),
        createStylizedMaterial({ color: 0xff5da2, emissive: 0xb52465, emissiveIntensity: 0.7, rimColor: 0x2cf4e6 })
      );
      headMesh.position.set(0, 3.45, 0.1);
      addInkOutline(headMesh, 1.05);

      const toqueBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.56, 0.8, 14),
        createStylizedMaterial({
          color: 0xfff8eb,
          emissive: 0x2cf4e6,
          emissiveIntensity: 0.5,
          transparent: true,
          opacity: 0.85,
        })
      );
      toqueBase.position.y = 0.75;
      const toquePuff = new THREE.Mesh(
        new THREE.SphereGeometry(0.82, 14, 12),
        createStylizedMaterial({
          color: 0xfff8eb,
          emissive: 0xffae2b,
          emissiveIntensity: 0.45,
          transparent: true,
          opacity: 0.85,
        })
      );
      toquePuff.position.y = 1.3;
      headMesh.add(toqueBase, toquePuff);

      // Giant stolen Industrial Stand-Mixer Flail arm
      const flail = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.24, 1.4, 12),
        createStylizedMaterial({ color: 0xe63946, rimColor: 0xffae2b })
      );
      flail.position.set(1.45, 1.8, 0.75);
      flail.rotation.x = Math.PI / 3;
      addInkOutline(flail, 1.04);
      g.add(bodyMesh, headMesh, flail);
    }

    const id = `enemy_${++this.idCounter}`;
    bodyMesh.userData = { enemyId: id, part: 'body' };
    headMesh.userData = { enemyId: id, part: 'head' };
    hitMeshes.push(bodyMesh, headMesh);
    if (shieldMesh) {
      shieldMesh.userData = { enemyId: id, part: 'shield' };
      hitMeshes.push(shieldMesh);
    }

    const inst: EnemyInstance = {
      id,
      type,
      group: g,
      bodyMesh,
      headMesh,
      shieldMesh,
      homePos: pos.clone(),
      position: pos.clone(),
      velocity: new THREE.Vector3(),
      hp,
      maxHp: hp,
      speed,
      aggroRange,
      alerted: false,
      alive: true,
      attackCooldown: 1.0 + Math.random(),
      frostedTimer: 0,
      burnTimer: 0,
      flinchTimer: 0,
      animPhase: Math.random() * 10,
      bossPhase: 1,
      barkCooldown: 3 + Math.random() * 5,
      hitMeshes,
    };

    this.scene.add(g);
    this.enemies.push(inst);
    return inst;
  }

  public getRaycastTargets(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    for (const e of this.enemies) {
      if (!e.alive) continue;
      for (const m of e.hitMeshes) out.push(m);
    }
    return out;
  }

  public getBoss(): EnemyInstance | null {
    return this.enemies.find((e) => e.type === 'boss' && e.alive) ?? null;
  }

  public getActiveCombatCount(): number {
    return this.enemies.filter((e) => e.alive && e.alerted).length;
  }

  public damageEnemy(
    enemyId: string,
    part: 'head' | 'body' | 'shield',
    rawDamage: number,
    weaponId: 'knife' | 'frosting' | 'torch' | 'shotgun' | 'grenade',
    hitPoint: THREE.Vector3
  ): void {
    const e = this.enemies.find((x) => x.id === enemyId && x.alive);
    if (!e) return;

    e.alerted = true;
    e.flinchTimer = 0.15;

    let dmg = rawDamage;
    let isCrit = part === 'head';

    // Sheet-Pan Brute shield deflection!
    if (part === 'shield' && weaponId !== 'torch' && weaponId !== 'grenade') {
      dmg *= 0.2;
      this.callbacks.onComicPopup('CLANG!', hitPoint, '#2cf4e6');
    } else if (isCrit) {
      dmg *= 1.95;
    }

    // Elemental Frosting + Torch "BRÛLÉED SHATTER!" Combo!!
    if (weaponId === 'frosting') {
      e.frostedTimer = 5.0;
      if (Math.random() < 0.35) {
        this.callbacks.onComicPopup('GLAZED!', hitPoint, '#ff5da2');
      }
    } else if (weaponId === 'torch') {
      if (e.frostedTimer > 0) {
        // HUGE ELEMENTAL SHATTER COMBO!
        e.frostedTimer = 0;
        dmg += 68;
        isCrit = true;
        this.audio.playShatterCombo();
        this.callbacks.onComicPopup('BRÛLÉED SHATTER!!', hitPoint.clone().add(new THREE.Vector3(0, 0.5, 0)), '#ffae2b');
      } else {
        e.burnTimer = 3.2;
      }
    } else if (weaponId === 'knife' && isCrit) {
      this.callbacks.onComicPopup('SLICED!', hitPoint, '#2cf4e6');
    } else if (weaponId === 'shotgun' && rawDamage > 15 && Math.random() < 0.25) {
      this.callbacks.onComicPopup('BREADED!', hitPoint, '#fff3d6');
    }

    e.hp -= dmg;

    // Boss phase transitions!
    if (e.type === 'boss') {
      const ratio = e.hp / e.maxHp;
      if (e.bossPhase === 1 && ratio < 0.65) {
        e.bossPhase = 2;
        this.audio.playAlienBark(0.5);
        this.callbacks.onSubtitle('OVERLORD GORDON-X9', BOSS_BARKS[3], 5.0);
        this.spawn('skitter', new THREE.Vector3(-8, 0, -64), 35);
        this.spawn('skitter', new THREE.Vector3(8, 0, -64), 35);
        this.spawnShockwave(e.position.clone());
      } else if (e.bossPhase === 2 && ratio < 0.32) {
        e.bossPhase = 3;
        this.audio.playAlienBark(0.45);
        this.callbacks.onSubtitle('OVERLORD GORDON-X9', BOSS_BARKS[4], 5.0);
        this.spawn('trooper', new THREE.Vector3(-9, 0, -59), 35);
        this.spawn('trooper', new THREE.Vector3(9, 0, -59), 35);
        this.spawnShockwave(e.position.clone());
      }
    }

    const killed = e.hp <= 0;
    this.audio.playHitmarker(isCrit, killed);
    this.callbacks.onHitConfirm(isCrit, killed);

    if (killed) {
      this.killEnemy(e);
    }
  }

  public applyAreaDamage(center: THREE.Vector3, radius: number, maxDamage: number): void {
    for (const e of [...this.enemies]) {
      if (!e.alive) continue;
      const dist = e.position.distanceTo(center);
      if (dist <= radius) {
        const falloff = 1 - (dist / radius) * 0.55;
        this.damageEnemy(e.id, 'body', maxDamage * falloff, 'grenade', e.position.clone().add(new THREE.Vector3(0, 1.2, 0)));
      }
    }
  }

  private killEnemy(e: EnemyInstance): void {
    e.alive = false;
    const deathPos = e.position.clone().add(new THREE.Vector3(0, 1.1, 0));
    this.scene.remove(e.group);
    this.spawnDeathBurst(deathPos, e.type === 'boss' ? 0xffae2b : 0xff5da2);
    this.callbacks.onComicPopup(
      e.type === 'boss' ? 'ORDER UP!!' : ['86’D!', 'BAKED!', 'TOASTED!', 'WHISKED!'][Math.floor(Math.random() * 4)],
      deathPos,
      '#ffae2b'
    );
    this.callbacks.onEnemyKilled(e);
    if (e.type === 'boss') {
      this.callbacks.onBossDefeated(e.position.clone());
    }
  }

  private spawnDeathBurst(pos: THREE.Vector3, color: number): void {
    const group = new THREE.Group();
    group.position.copy(pos);
    const pieces: { m: THREE.Mesh; v: THREE.Vector3 }[] = [];
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.16, 0),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? color : 0x2cf4e6 })
      );
      const v = new THREE.Vector3((Math.random() - 0.5) * 8, 2 + Math.random() * 6, (Math.random() - 0.5) * 8);
      group.add(m);
      pieces.push({ m, v });
    }
    this.scene.add(group);
    const start = performance.now();
    const tick = () => {
      const elapsed = (performance.now() - start) / 1000;
      if (elapsed > 0.65) {
        this.scene.remove(group);
        return;
      }
      for (const p of pieces) {
        p.m.position.addScaledVector(p.v, 0.016);
        p.v.y -= 18 * 0.016;
        p.m.scale.setScalar(Math.max(0.01, 1 - elapsed / 0.65));
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  private spawnProjectile(origin: THREE.Vector3, target: THREE.Vector3, speed: number, damage: number, color = 0x7dff5b): void {
    const dir = target.clone().sub(origin).normalize();
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 8),
      new THREE.MeshBasicMaterial({ color })
    );
    mesh.position.copy(origin);
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      position: origin.clone(),
      velocity: dir.multiplyScalar(speed),
      damage,
      life: 4.0,
    });
  }

  private spawnShockwave(center: THREE.Vector3): void {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 1.35, 32),
      new THREE.MeshBasicMaterial({ color: 0xffae2b, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(center.x, 0.22, center.z);
    this.scene.add(mesh);
    this.shockwaves.push({
      mesh,
      center: center.clone(),
      radius: 1.0,
      maxRadius: 24,
      speed: 11.5,
      hitPlayer: false,
    });
  }

  public update(dt: number, playerPos: THREE.Vector3): void {
    // Update Enemies
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.animPhase += dt * (e.frostedTimer > 0 ? 3 : 7);

      // Status effects (Frosting slow + Torch burn DoT)
      if (e.frostedTimer > 0) e.frostedTimer = Math.max(0, e.frostedTimer - dt);
      if (e.burnTimer > 0) {
        e.burnTimer = Math.max(0, e.burnTimer - dt);
        e.hp -= 14 * dt;
        if (e.hp <= 0) {
          this.killEnemy(e);
          continue;
        }
      }
      if (e.flinchTimer > 0) e.flinchTimer = Math.max(0, e.flinchTimer - dt);

      // Visual tinting for frosted / burning / flinching / stalker shimmer
      const bodyMat = e.bodyMesh.material as THREE.MeshStandardMaterial;
      if (e.flinchTimer > 0) {
        bodyMat.emissive.setHex(0xffffff);
        bodyMat.emissiveIntensity = 0.85;
      } else if (e.frostedTimer > 0) {
        bodyMat.emissive.setHex(0xff5da2);
        bodyMat.emissiveIntensity = 0.6;
      } else if (e.burnTimer > 0) {
        bodyMat.emissive.setHex(0xff7b1c);
        bodyMat.emissiveIntensity = 0.7;
      } else {
        bodyMat.emissive.setHex(e.type === 'stalker' ? 0x7b4dff : 0x000000);
        bodyMat.emissiveIntensity = e.type === 'stalker' ? 0.45 : 0;
      }

      if (e.type === 'stalker') {
        bodyMat.opacity = 0.22 + (Math.sin(e.animPhase * 1.4) * 0.5 + 0.5) * 0.52;
      }

      const toPlayer = new THREE.Vector3(playerPos.x - e.position.x, 0, playerPos.z - e.position.z);
      const dist = toPlayer.length();
      const verticalDiff = Math.abs(playerPos.y - e.position.y);

      if (!e.alerted && dist < e.aggroRange && verticalDiff < 4.5) {
        e.alerted = true;
        this.audio.playAlienBark(e.type === 'boss' ? 0.55 : e.type === 'brute' ? 0.75 : 1.15);
        if (Math.random() < 0.55 && e.type !== 'boss') {
          const line = COMEDY_ALIEN_BARKS[Math.floor(Math.random() * COMEDY_ALIEN_BARKS.length)];
          this.callbacks.onSubtitle('ALIEN CREW', line, 3.6);
        }
      }

      if (!e.alerted) {
        // Idle bobbing (examining stolen kitchen tools!)
        e.group.position.y = e.position.y + Math.sin(e.animPhase * 0.5) * 0.06;
        e.group.rotation.y += dt * 0.35;
        continue;
      }

      // Face player smoothly
      const targetYaw = Math.atan2(toPlayer.x, toPlayer.z);
      e.group.rotation.y = targetYaw;

      const slowMult = e.frostedTimer > 0 ? 0.45 : 1.0;
      const moveSpeed = e.speed * slowMult * (e.type === 'boss' && e.bossPhase === 3 ? 1.28 : 1.0);

      // Keep melee enemies rushing & ranged enemies at mid-range
      const preferredDist = e.type === 'trooper' ? 8.5 : e.type === 'boss' ? 9.0 : 1.85;
      if (dist > preferredDist && verticalDiff < 4.2) {
        const dir = toPlayer.clone().normalize();
        e.position.x += dir.x * moveSpeed * dt;
        e.position.z += dir.z * moveSpeed * dt;
      } else if (e.type === 'trooper' && dist < 5.5) {
        // Strafe sidestep
        const strafe = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x).normalize();
        e.position.x += strafe.x * moveSpeed * 0.65 * dt;
        e.position.z += strafe.z * moveSpeed * 0.65 * dt;
      }

      // Subtle bounce gait
      e.group.position.set(e.position.x, e.position.y + Math.abs(Math.sin(e.animPhase)) * 0.14, e.position.z);

      // Combat attacks
      e.attackCooldown -= dt * slowMult;
      if (e.attackCooldown <= 0) {
        const aimPos = playerPos.clone().add(new THREE.Vector3(0, 1.15, 0));
        if (e.type === 'skitter' || e.type === 'stalker' || e.type === 'brute') {
          if (dist < 2.65 && verticalDiff < 2.2) {
            const dmg = e.type === 'brute' ? 24 : e.type === 'stalker' ? 20 : 14;
            this.callbacks.onPlayerDamage(dmg);
            this.audio.playAlienBark(e.type === 'brute' ? 0.7 : 1.35);
            e.attackCooldown = e.type === 'brute' ? 1.5 : 1.05;
          }
        } else if (e.type === 'trooper') {
          if (dist < 26) {
            const muzzle = e.position.clone().add(new THREE.Vector3(0, 1.35, 0));
            this.spawnProjectile(muzzle, aimPos, 15.5, 13, 0x7dff5b);
            e.attackCooldown = 1.65 + Math.random() * 0.5;
          }
        } else if (e.type === 'boss') {
          const muzzle = e.position.clone().add(new THREE.Vector3(0, 2.3, 0));
          // Triple Plasma Fondue Fan Barrage!
          const count = e.bossPhase === 3 ? 5 : 3;
          for (let i = 0; i < count; i++) {
            const spreadOffset = (i - (count - 1) / 2) * 1.4;
            const target = aimPos.clone().add(new THREE.Vector3(spreadOffset, 0, spreadOffset * 0.4));
            this.spawnProjectile(muzzle, target, 17.5, 16, 0xffae2b);
          }
          // Periodic Jumpable Shockwave Ring in Phase 2+!
          if (e.bossPhase >= 2 && Math.random() < 0.45) {
            this.spawnShockwave(e.position.clone());
          }
          e.attackCooldown = e.bossPhase === 3 ? 1.25 : 1.75;
        }
      }

      // Boss comedic trash-talk barks
      if (e.type === 'boss') {
        e.barkCooldown -= dt;
        if (e.barkCooldown <= 0) {
          e.barkCooldown = 9.5;
          const line = BOSS_BARKS[1 + Math.floor(Math.random() * 2)];
          this.audio.playAlienBark(0.55);
          this.callbacks.onSubtitle('OVERLORD GORDON-X9', line, 4.2);
        }
      }
    }

    // Update Enemy Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.position.addScaledVector(p.velocity, dt);
      p.mesh.position.copy(p.position);

      const playerCenter = playerPos.clone().add(new THREE.Vector3(0, 1.0, 0));
      if (p.position.distanceTo(playerCenter) < 0.95) {
        this.callbacks.onPlayerDamage(p.damage);
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // Update Jumpable Boss Shockwave Rings
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += sw.speed * dt;
      sw.mesh.scale.setScalar(sw.radius);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - sw.radius / sw.maxRadius);

      if (!sw.hitPlayer) {
        const horizDist = Math.hypot(playerPos.x - sw.center.x, playerPos.z - sw.center.z);
        // Player can Destiny Double-Jump right over the ring!
        if (Math.abs(horizDist - sw.radius) < 0.95 && playerPos.y < 1.15) {
          sw.hitPlayer = true;
          this.callbacks.onPlayerDamage(22);
          this.callbacks.onComicPopup('JUMP OVER IT!', playerPos.clone().add(new THREE.Vector3(0, 1.6, 0)), '#ff2e55');
        }
      }

      if (sw.radius >= sw.maxRadius) {
        this.scene.remove(sw.mesh);
        this.shockwaves.splice(i, 1);
      }
    }
  }
}
