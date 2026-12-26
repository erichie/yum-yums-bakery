import * as THREE from 'three';
import { AudioEngine } from '../engine/AudioEngine';
import { COMEDY_ALIEN_BARKS, BOSS_BARKS } from './NarrativeData';
import { ModelFactory } from './ModelFactory';
import type { WeaponId } from './WeaponTypes';

export type EnemyType = 'skitter' | 'trooper' | 'brute' | 'stalker' | 'scavenger' | 'boss';

export type VignettePose = 'mixer_panic' | 'rolling_pin_binoculars' | 'mitt_admire' | 'cactus_frost';

export interface EnemyProjectile {
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  damage: number;
  life: number;
  friendly?: boolean;
}

export interface ShockwaveRing {
  mesh: THREE.Mesh;
  center: THREE.Vector3;
  radius: number;
  maxRadius: number;
  speed: number;
  hitPlayer: boolean;
}

interface DeathBurst {
  group: THREE.Group;
  pieces: { m: THREE.Mesh; v: THREE.Vector3 }[];
  elapsed: number;
}

export interface EnemyInstance {
  id: string;
  type: EnemyType;
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  headMesh: THREE.Mesh;
  shieldMesh?: THREE.Mesh;
  innerChestMesh?: THREE.Object3D;
  jawMesh?: THREE.Object3D;
  vignettePose?: VignettePose;
  limbs: THREE.Object3D[];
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
  onPlayerIncomingAttack?: (origin: THREE.Vector3, damage: number, isProjectile: boolean) => {
    finalDamage: number;
    parried: boolean;
    reflectDir?: THREE.Vector3;
  };
  castWorldRay?: (origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number) => { distance: number } | null;
  onEnemyKilled: (enemy: EnemyInstance) => void;
  onBossDefeated: (pos: THREE.Vector3) => void;
  onSubtitle: (speaker: string, text: string, duration?: number) => void;
  onComicPopup: (text: string, worldPos: THREE.Vector3, color?: string) => void;
  onDamageNumber: (amount: number, crit: boolean, worldPos: THREE.Vector3) => void;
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
  private deathBursts: DeathBurst[] = [];
  private scene: THREE.Scene;
  private audio: AudioEngine;
  private callbacks: EnemySystemCallbacks;
  private idCounter = 0;

  constructor(scene: THREE.Scene, audio: AudioEngine, callbacks: EnemySystemCallbacks) {
    this.scene = scene;
    this.audio = audio;
    this.callbacks = callbacks;
  }

  private disposeObjectTree(root: THREE.Object3D): void {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
        mesh.geometry.dispose();
      }
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          for (const m of mesh.material) {
            m.dispose();
          }
        } else if (typeof mesh.material.dispose === 'function') {
          mesh.material.dispose();
        }
      }
    });
  }

  public clear(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.group);
      this.disposeObjectTree(e.group);
      const maybeRing = (e as EnemyInstance & { telegraphRing?: THREE.Object3D }).telegraphRing;
      if (maybeRing) {
        this.scene.remove(maybeRing);
        this.disposeObjectTree(maybeRing);
      }
    }
    this.enemies = [];
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
      this.disposeObjectTree(p.mesh);
    }
    this.projectiles = [];
    for (const s of this.shockwaves) {
      this.scene.remove(s.mesh);
      this.disposeObjectTree(s.mesh);
    }
    this.shockwaves = [];
    for (const b of this.deathBursts) {
      this.scene.remove(b.group);
      this.disposeObjectTree(b.group);
    }
    this.deathBursts = [];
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

  public populateStrikeGraybox(): void {
    this.clear();

    // Encounter 1: Zone 1 Detention Block & Security Concourse (4 enemies)
    this.spawn('skitter', new THREE.Vector3(-3, 0, -4), 16);
    this.spawn('skitter', new THREE.Vector3(4, 0, -7), 16);
    this.spawn('trooper', new THREE.Vector3(0, 0, -11.5), 18);
    this.spawn('trooper', new THREE.Vector3(-8, 4.05, -14), 22); // Upper security catwalk sniper!

    // Encounter 2: Zone 2 Cryo-Cargo Conveyor Trench (6 enemies)
    this.spawn('skitter', new THREE.Vector3(-4, 0, -40), 22);
    this.spawn('skitter', new THREE.Vector3(5, 0, -44), 22);
    this.spawn('trooper', new THREE.Vector3(-6, 4.65, -54), 26); // Mid-trench cross-bridge!
    this.spawn('trooper', new THREE.Vector3(6, 4.65, -54), 26); // Mid-trench cross-bridge!
    this.spawn('stalker', new THREE.Vector3(12, 0, -62), 20); // East flank lane lurker!
    this.spawn('brute', new THREE.Vector3(0, 0, -70), 22); // North trench barricade brute!

    // Encounter 3: Zone 3 3-Tier Central Culinary Atrium (6 enemies)
    this.spawn('skitter', new THREE.Vector3(-8, 0, -94), 20);
    this.spawn('skitter', new THREE.Vector3(8, 0, -98), 20);
    this.spawn('trooper', new THREE.Vector3(-19.5, 4.45, -104), 26); // Tier 2 West Mezzanine!
    this.spawn('trooper', new THREE.Vector3(19.5, 4.45, -108), 26); // Tier 2 East Mezzanine!
    this.spawn('brute', new THREE.Vector3(0, 0, -114), 20); // Core ring guard!
    this.spawn('stalker', new THREE.Vector3(10, 0, -118), 20);

    // Encounter 4A: Zone 4A West Mess Hall, Test Kitchen & Sub-Zero Freezer (8 enemies)
    this.spawn('trooper', new THREE.Vector3(-46, 0, -98), 18); // Inspecting rolling pin!
    this.spawn('trooper', new THREE.Vector3(-53, 0, -104), 18); // Panicking at Speed-10 Stand Mixer!
    this.spawn('skitter', new THREE.Vector3(-44, 0, -110), 18);
    this.spawn('skitter', new THREE.Vector3(-58, 0, -112), 18);
    this.spawn('brute', new THREE.Vector3(-64, 0, -106), 19); // Guarding freezer door!
    this.spawn('stalker', new THREE.Vector3(-73, 0, -104), 18); // Freezer cryo ambush!
    this.spawn('stalker', new THREE.Vector3(-79, 0, -114), 18);
    this.spawn('brute', new THREE.Vector3(-75, 0, -120), 18); // West Power Coupling defender!

    // Encounter 4B: Zone 4B East Hydroponics Bio-Dome Chasm & Control Deck (7 enemies)
    this.spawn('stalker', new THREE.Vector3(46, -2.0, -100), 20); // Sunken basin!
    this.spawn('stalker', new THREE.Vector3(52, -2.0, -112), 20);
    this.spawn('trooper', new THREE.Vector3(55, 2.45, -96), 24); // Mid chasm bridge sniper!
    this.spawn('trooper', new THREE.Vector3(60, 2.45, -108), 24);
    this.spawn('skitter', new THREE.Vector3(73, 6.05, -100), 20); // Upper Control Deck!
    this.spawn('skitter', new THREE.Vector3(75, 6.05, -110), 20);
    this.spawn('brute', new THREE.Vector3(76, 6.05, -116), 20); // East Power Coupling defender!

    // Encounter 5: Zone 5 Orbital Viewing Promenade Honor Guard Gauntlet (7 enemies)
    this.spawn('skitter', new THREE.Vector3(-6, 0, -138), 22);
    this.spawn('skitter', new THREE.Vector3(6, 0, -140), 22);
    this.spawn('trooper', new THREE.Vector3(-13.5, 4.75, -158), 28); // West Sniper Alcove!
    this.spawn('trooper', new THREE.Vector3(13.5, 4.75, -158), 28); // East Sniper Alcove!
    this.spawn('stalker', new THREE.Vector3(0, 1.5, -158), 22);
    this.spawn('brute', new THREE.Vector3(-5, 3.0, -176), 22); // Airlock Honor Guard!
    this.spawn('brute', new THREE.Vector3(5, 3.0, -176), 22); // Airlock Honor Guard!
  }

  public populateStrikeCampaign(): void {
    this.clear();

    // Encounter 1: Zone 1 Detention Block & Security Concourse (4 enemies)
    this.spawn('skitter', new THREE.Vector3(-3, 0, -4), 16);
    this.spawn('skitter', new THREE.Vector3(4, 0, -7), 16);
    this.spawn('scavenger', new THREE.Vector3(0, 0, -11.5), 18, 'mitt_admire');
    this.spawn('trooper', new THREE.Vector3(-8, 4.05, -14), 22); // Upper security catwalk sniper!

    // Encounter 2: Zone 2 Cryo-Cargo Conveyor Trench (7 enemies)
    this.spawn('skitter', new THREE.Vector3(-4, 0, -40), 22);
    this.spawn('skitter', new THREE.Vector3(5, 0, -44), 22);
    this.spawn('scavenger', new THREE.Vector3(-8.5, 0, -48), 20);
    this.spawn('trooper', new THREE.Vector3(-6, 4.65, -54), 26); // Mid-trench cross-bridge!
    this.spawn('trooper', new THREE.Vector3(6, 4.65, -54), 26); // Mid-trench cross-bridge!
    this.spawn('stalker', new THREE.Vector3(12, 0, -62), 20); // East flank lane lurker!
    this.spawn('brute', new THREE.Vector3(0, 0, -70), 22); // North trench barricade brute!

    // Encounter 3: Zone 3 3-Tier Central Culinary Atrium (7 enemies)
    this.spawn('skitter', new THREE.Vector3(-8, 0, -94), 20);
    this.spawn('skitter', new THREE.Vector3(8, 0, -98), 20);
    this.spawn('scavenger', new THREE.Vector3(0, 0, -96), 20, 'mitt_admire');
    this.spawn('trooper', new THREE.Vector3(-19.5, 4.45, -104), 26); // Tier 2 West Mezzanine!
    this.spawn('trooper', new THREE.Vector3(19.5, 4.45, -108), 26); // Tier 2 East Mezzanine!
    this.spawn('brute', new THREE.Vector3(0, 0, -114), 20); // Core ring guard!
    this.spawn('stalker', new THREE.Vector3(10, 0, -118), 20);

    // Encounter 4A: Zone 4A West Mess Hall, Test Kitchen & Sub-Zero Freezer (9 enemies + Comedy Vignettes!)
    this.spawn('scavenger', new THREE.Vector3(-48, 0, -98), 16, 'rolling_pin_binoculars');
    this.spawn('scavenger', new THREE.Vector3(-54, 0, -101.2), 16, 'mixer_panic');
    this.spawn('scavenger', new THREE.Vector3(-44, 0, -106), 18, 'mitt_admire');
    this.spawn('skitter', new THREE.Vector3(-44, 0, -110), 18);
    this.spawn('skitter', new THREE.Vector3(-58, 0, -112), 18);
    this.spawn('brute', new THREE.Vector3(-64, 0, -106), 19); // Guarding freezer door!
    this.spawn('stalker', new THREE.Vector3(-73, 0, -104), 18); // Freezer cryo ambush!
    this.spawn('stalker', new THREE.Vector3(-79, 0, -114), 18);
    this.spawn('brute', new THREE.Vector3(-75, 0, -120), 18); // West Power Coupling defender!

    // Encounter 4B: Zone 4B East Hydroponics Bio-Dome Chasm & Control Deck (8 enemies)
    this.spawn('stalker', new THREE.Vector3(46, -2.0, -100), 20); // Sunken basin!
    this.spawn('stalker', new THREE.Vector3(52, -2.0, -112), 20);
    this.spawn('scavenger', new THREE.Vector3(48.5, -2.0, -94.5), 18, 'cactus_frost'); // Frosting spice vat!
    this.spawn('trooper', new THREE.Vector3(55, 2.45, -96), 24); // Mid chasm bridge sniper!
    this.spawn('trooper', new THREE.Vector3(60, 2.45, -108), 24);
    this.spawn('skitter', new THREE.Vector3(73, 6.05, -100), 20); // Upper Control Deck!
    this.spawn('skitter', new THREE.Vector3(75, 6.05, -110), 20);
    this.spawn('brute', new THREE.Vector3(76, 6.05, -116), 20); // East Power Coupling defender!

    // Encounter 5: Zone 5 Orbital Viewing Promenade Honor Guard Gauntlet (7 enemies)
    this.spawn('skitter', new THREE.Vector3(-6, 0, -138), 22);
    this.spawn('skitter', new THREE.Vector3(6, 0, -140), 22);
    this.spawn('trooper', new THREE.Vector3(-13.5, 4.75, -158), 28); // West Sniper Alcove!
    this.spawn('trooper', new THREE.Vector3(13.5, 4.75, -158), 28); // East Sniper Alcove!
    this.spawn('stalker', new THREE.Vector3(0, 1.5, -158), 22);
    this.spawn('brute', new THREE.Vector3(-5, 3.0, -176), 22); // Airlock Honor Guard!
    this.spawn('brute', new THREE.Vector3(5, 3.0, -176), 22); // Airlock Honor Guard!
  }

  public spawnBoss(pos = new THREE.Vector3(0, 0.9, -73)): EnemyInstance {
    const boss = this.spawn('boss', pos.clone(), 46);
    boss.alerted = true;
    this.audio.playAlienBark(0.58);
    this.callbacks.onSubtitle('OVERLORD GORDON-X9', BOSS_BARKS[0], 5.0);
    return boss;
  }

  public spawn(
    type: EnemyType,
    pos: THREE.Vector3,
    aggroRange = 16,
    vignettePose?: VignettePose
  ): EnemyInstance {
    let hp = 85;
    let speed = 4.2;
    let g: THREE.Group;
    let bodyMesh: THREE.Mesh;
    let headMesh: THREE.Mesh;
    let shieldMesh: THREE.Mesh | undefined;
    let innerChestMesh: THREE.Object3D | undefined;
    let jawMesh: THREE.Object3D | undefined;
    let limbs: THREE.Object3D[] = [];
    const hitMeshes: THREE.Object3D[] = [];

    if (type === 'skitter') {
      hp = 60;
      speed = 6.6;
      const m = ModelFactory.createSkitterModel();
      g = m.group;
      bodyMesh = m.body;
      headMesh = m.head;
      limbs = m.limbs;
    } else if (type === 'trooper') {
      hp = 105;
      speed = 4.1;
      const m = ModelFactory.createTrooperModel();
      g = m.group;
      bodyMesh = m.body;
      headMesh = m.head;
      limbs = m.limbs;
    } else if (type === 'scavenger') {
      hp = 75;
      speed = 5.2;
      const propType =
        vignettePose === 'rolling_pin_binoculars'
          ? 'rollingPin'
          : vignettePose === 'mixer_panic'
            ? 'ladle'
            : vignettePose === 'cactus_frost'
              ? 'ladle'
              : 'whisk';
      const m = ModelFactory.createScavengerModel(propType);
      g = m.group;
      bodyMesh = m.body;
      headMesh = m.head;
      jawMesh = m.jaw;
      limbs = m.limbs;
    } else if (type === 'brute') {
      hp = 210;
      speed = 3.1;
      const m = ModelFactory.createBruteModel();
      g = m.group;
      bodyMesh = m.body;
      headMesh = m.head;
      shieldMesh = m.shield;
      limbs = m.limbs;
    } else if (type === 'stalker') {
      hp = 125;
      speed = 6.1;
      const m = ModelFactory.createStalkerModel();
      g = m.group;
      bodyMesh = m.body;
      headMesh = m.head;
      limbs = m.limbs;
    } else {
      hp = 1450;
      speed = 4.6;
      const m = ModelFactory.createBossGordonX9Model();
      g = m.group;
      bodyMesh = m.body;
      headMesh = m.head;
      innerChestMesh = m.innerChest;
      jawMesh = m.jaw;
      limbs = m.limbs;
    }

    g.position.copy(pos);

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
      innerChestMesh,
      jawMesh,
      vignettePose,
      limbs,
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

  private resetVignettePose(e: EnemyInstance): void {
    e.group.rotation.z = 0;
    e.headMesh.rotation.set(0, 0, 0);
    if (e.jawMesh) e.jawMesh.rotation.set(0, 0, 0);
    for (const limb of e.limbs) {
      limb.rotation.set(0, 0, 0);
    }
  }

  public damageEnemy(
    enemyId: string,
    part: 'head' | 'body' | 'shield',
    rawDamage: number,
    weaponId: WeaponId | 'grenade',
    hitPoint: THREE.Vector3
  ): void {
    const e = this.enemies.find((x) => x.id === enemyId && x.alive);
    if (!e) return;

    if (!e.alerted) {
      e.alerted = true;
      this.resetVignettePose(e);
    }
    e.flinchTimer = 0.15;

    let dmg = rawDamage;
    let isCrit = part === 'head';

    // Sheet-Pan Brute shield deflection!
    const bypassShield =
      weaponId === 'torch' ||
      weaponId === 'grenade' ||
      weaponId === 'siphon' ||
      weaponId === 'rollingpin' ||
      weaponId === 'waffle';
    if (part === 'shield' && !bypassShield) {
      dmg *= 0.2;
      this.callbacks.onComicPopup('CLANG!', hitPoint, '#2cf4e6');
    } else if (isCrit) {
      dmg *= 1.95;
    }

    // Elemental Frosting / Siphon / Steam + Torch "BRÛLÉED SHATTER!" Combo!!
    if (weaponId === 'frosting' || weaponId === 'siphon' || weaponId === 'steam') {
      const chillDur = weaponId === 'siphon' ? 5.5 : weaponId === 'steam' ? 3.0 : 5.0;
      e.frostedTimer = Math.max(e.frostedTimer, chillDur);
      if (Math.random() < 0.35) {
        const tag = weaponId === 'steam' ? 'STEAMED!' : weaponId === 'siphon' ? 'WHIPPED!' : 'GLAZED!';
        this.callbacks.onComicPopup(tag, hitPoint, weaponId === 'steam' ? '#2cf4e6' : '#ff5da2');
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
    } else if (weaponId === 'rollingpin') {
      this.callbacks.onComicPopup('FLATTENED!', hitPoint, '#ffae2b');
    } else if (weaponId === 'waffle') {
      this.callbacks.onComicPopup('WAFFLED!', hitPoint, '#2cf4e6');
    } else if (weaponId === 'boomerang' && isCrit) {
      this.callbacks.onComicPopup('SLICE RETURN!', hitPoint, '#2cf4e6');
    } else if (weaponId === 'cookie' && isCrit) {
      this.callbacks.onComicPopup('CRISPED!', hitPoint, '#ffae2b');
    }

    e.hp -= dmg;
    this.callbacks.onDamageNumber(Math.round(dmg), isCrit, hitPoint);

    // Physical knockback kick on heavy hits
    const kb =
      weaponId === 'rollingpin'
        ? 1.15
        : weaponId === 'waffle'
          ? 0.95
          : weaponId === 'grenade'
            ? 0.85
            : weaponId === 'siphon'
              ? 0.65
              : weaponId === 'shotgun'
                ? 0.55
                : weaponId === 'knife'
                  ? 0.45
                  : weaponId === 'boomerang' || weaponId === 'steam'
                    ? 0.35
                    : 0;
    if (e.type !== 'boss' && kb > 0) {
      const away = e.position.clone().sub(hitPoint);
      away.y = 0;
      if (away.lengthSq() > 0.001) {
        away.normalize();
        if (!this.isBlockedByWorld(e.position, away, kb + 0.4)) {
          e.position.addScaledVector(away, kb);
        }
      }
    }

    // Boss phase transitions!
    if (e.type === 'boss') {
      const ratio = e.hp / e.maxHp;
      const arenaFloorY = e.homePos.y > 2.5 ? 3.0 : 0.0;
      const addZ = e.homePos.z + 10;
      if (e.bossPhase === 1 && ratio < 0.65) {
        e.bossPhase = 2;
        if (e.innerChestMesh) e.innerChestMesh.visible = true;
        this.audio.playAlienBark(0.5);
        this.callbacks.onSubtitle('OVERLORD GORDON-X9', BOSS_BARKS[3], 5.0);
        this.spawn('skitter', new THREE.Vector3(-8, arenaFloorY, addZ), 40);
        this.spawn('skitter', new THREE.Vector3(8, arenaFloorY, addZ), 40);
        this.spawnShockwave(new THREE.Vector3(e.position.x, arenaFloorY, e.position.z));
      } else if (e.bossPhase === 2 && ratio < 0.32) {
        e.bossPhase = 3;
        if (e.innerChestMesh) e.innerChestMesh.visible = true;
        this.audio.playAlienBark(0.45);
        this.callbacks.onSubtitle('OVERLORD GORDON-X9', BOSS_BARKS[4], 5.0);
        this.spawn('trooper', new THREE.Vector3(-9, arenaFloorY, addZ + 5), 40);
        this.spawn('trooper', new THREE.Vector3(9, arenaFloorY, addZ + 5), 40);
        this.spawnShockwave(new THREE.Vector3(e.position.x, arenaFloorY, e.position.z));
      }
    }

    const killed = e.hp <= 0;
    this.audio.playHitmarker(isCrit, killed);
    this.callbacks.onHitConfirm(isCrit, killed);

    if (killed) {
      this.killEnemy(e);
    }
  }

  public applyAreaDamage(
    center: THREE.Vector3,
    radius: number,
    maxDamage: number,
    source: 'grenade' | 'siphon' | 'rollingpin' | 'steam' = 'grenade'
  ): void {
    for (const e of [...this.enemies]) {
      if (!e.alive) continue;
      const enemyMid = e.position.clone().add(new THREE.Vector3(0, e.type === 'boss' ? 1.8 : 0.9, 0));
      const dist = enemyMid.distanceTo(center);
      if (dist <= radius + (e.type === 'boss' ? 1.2 : 0.4)) {
        const falloff = Math.max(0.35, 1 - (dist / Math.max(0.5, radius)) * 0.55);
        this.damageEnemy(e.id, 'body', maxDamage * falloff, source, enemyMid);
      }
    }
  }

  public damageAlongSegment(
    prevPos: THREE.Vector3,
    nextPos: THREE.Vector3,
    damage: number,
    weaponId: WeaponId,
    alreadyHitIds: Set<string>
  ): void {
    const seg = nextPos.clone().sub(prevPos);
    const segLenSq = seg.lengthSq();
    for (const e of [...this.enemies]) {
      if (!e.alive || alreadyHitIds.has(e.id)) continue;
      const bodyCenter = e.position.clone().add(new THREE.Vector3(0, e.type === 'boss' ? 1.9 : 1.05, 0));
      const headCenter = e.position.clone().add(new THREE.Vector3(0, e.type === 'boss' ? 3.7 : 1.85, 0));

      const closestOnSeg = (pt: THREE.Vector3) => {
        if (segLenSq < 1e-6) return prevPos.clone();
        const t = THREE.MathUtils.clamp(pt.clone().sub(prevPos).dot(seg) / segLenSq, 0, 1);
        return prevPos.clone().addScaledVector(seg, t);
      };

      const hitRadius = e.type === 'boss' ? 1.95 : 1.1;
      const headPt = closestOnSeg(headCenter);
      if (headPt.distanceTo(headCenter) <= hitRadius * 0.72) {
        alreadyHitIds.add(e.id);
        this.damageEnemy(e.id, 'head', damage, weaponId, headPt);
        continue;
      }
      const bodyPt = closestOnSeg(bodyCenter);
      if (bodyPt.distanceTo(bodyCenter) <= hitRadius) {
        alreadyHitIds.add(e.id);
        this.damageEnemy(e.id, 'body', damage, weaponId, bodyPt);
      }
    }
  }

  public findNearestEnemyHit(pos: THREE.Vector3, radius: number): EnemyInstance | null {
    let best: EnemyInstance | null = null;
    let bestDist = Infinity;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const center = e.position.clone().add(new THREE.Vector3(0, e.type === 'boss' ? 1.8 : 1.0, 0));
      const d = pos.distanceTo(center);
      const hitThreshold = radius + (e.type === 'boss' ? 1.5 : 0.75);
      if (d <= hitThreshold && d < bestDist) {
        best = e;
        bestDist = d;
      }
    }
    return best;
  }

  private isBlockedByWorld(pos: THREE.Vector3, dir: THREE.Vector3, maxDist: number): boolean {
    if (!this.callbacks.castWorldRay) return false;
    const origin = new THREE.Vector3(pos.x, pos.y + 0.9, pos.z);
    const hit = this.callbacks.castWorldRay(origin, dir, maxDist);
    return Boolean(hit && hit.distance < maxDist);
  }

  private killEnemy(e: EnemyInstance): void {
    e.alive = false;
    const deathPos = e.position.clone().add(new THREE.Vector3(0, 1.1, 0));
    this.scene.remove(e.group);
    this.disposeObjectTree(e.group);
    const maybeRing = (e as EnemyInstance & { telegraphRing?: THREE.Object3D }).telegraphRing;
    if (maybeRing) {
      this.scene.remove(maybeRing);
      this.disposeObjectTree(maybeRing);
    }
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
    this.deathBursts.push({ group, pieces, elapsed: 0 });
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
    mesh.position.set(center.x, center.y + 0.22, center.z);
    this.scene.add(mesh);
    this.shockwaves.push({
      mesh,
      center: center.clone(),
      radius: 1.0,
      maxRadius: 28,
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
        this.resetVignettePose(e);
        this.audio.playAlienBark(e.type === 'boss' ? 0.55 : e.type === 'brute' ? 0.75 : 1.15);
        if (Math.random() < 0.55 && e.type !== 'boss') {
          const line = COMEDY_ALIEN_BARKS[Math.floor(Math.random() * COMEDY_ALIEN_BARKS.length)];
          this.callbacks.onSubtitle('ALIEN CREW', line, 3.6);
        }
      }

      if (!e.alerted) {
        const t = e.animPhase;
        if (e.vignettePose === 'mixer_panic') {
          e.group.rotation.y = Math.PI;
          e.group.rotation.z = Math.sin(t * 2.2) * 0.08;
          e.group.position.y = e.position.y + Math.abs(Math.sin(t * 1.6)) * 0.14;
          if (e.limbs[1]) {
            e.limbs[1].rotation.x = -2.15 + Math.sin(t * 2.4) * 0.35;
            e.limbs[1].rotation.z = 0.35;
          }
          if (e.limbs[3]) {
            e.limbs[3].rotation.x = -2.15 - Math.sin(t * 2.4) * 0.35;
            e.limbs[3].rotation.z = -0.35;
          }
          if (e.jawMesh) e.jawMesh.rotation.x = 0.42 + Math.sin(t * 2.0) * 0.18;
        } else if (e.vignettePose === 'rolling_pin_binoculars') {
          e.group.rotation.y = Math.sin(t * 0.25) * 0.55;
          e.group.position.y = e.position.y + Math.sin(t * 0.5) * 0.04;
          e.headMesh.rotation.z = Math.sin(t * 0.35) * 0.1;
          if (e.limbs[1]) {
            e.limbs[1].rotation.x = -1.6;
            e.limbs[1].rotation.z = -0.28;
          }
          if (e.limbs[3]) {
            e.limbs[3].rotation.x = -1.6;
            e.limbs[3].rotation.z = 0.28;
          }
        } else if (e.vignettePose === 'mitt_admire') {
          e.group.position.y = e.position.y + Math.sin(t * 0.45) * 0.05;
          e.headMesh.rotation.y = Math.sin(t * 0.45) * 0.38;
          if (e.limbs[1]) {
            e.limbs[1].rotation.x = -1.15 + Math.sin(t * 0.55) * 0.18;
            e.limbs[1].rotation.z = -0.2;
          }
          if (e.limbs[3]) {
            e.limbs[3].rotation.x = -1.05 - Math.sin(t * 0.55) * 0.18;
            e.limbs[3].rotation.z = 0.2;
          }
          if (e.jawMesh) e.jawMesh.rotation.x = 0.16 + Math.abs(Math.sin(t * 0.6)) * 0.14;
        } else if (e.vignettePose === 'cactus_frost') {
          e.group.rotation.y = Math.PI * 0.75 + Math.sin(t * 0.2) * 0.15;
          e.group.position.y = e.position.y + Math.abs(Math.sin(t * 0.6)) * 0.07;
          if (e.limbs[1]) e.limbs[1].rotation.x = -0.55;
          if (e.limbs[3]) e.limbs[3].rotation.x = -1.2 + Math.sin(t * 0.85) * 0.28;
          if (e.jawMesh) e.jawMesh.rotation.x = 0.28;
        } else {
          // Idle bobbing (examining stolen kitchen tools!)
          e.group.position.y = e.position.y + Math.sin(t * 0.5) * 0.06;
          e.group.rotation.y += dt * 0.35;
        }
        continue;
      }

      // Face player smoothly
      const targetYaw = Math.atan2(toPlayer.x, toPlayer.z);
      e.group.rotation.y = targetYaw;

      const slowMult = e.frostedTimer > 0 ? 0.45 : 1.0;
      const moveSpeed = e.speed * slowMult * (e.type === 'boss' && e.bossPhase === 3 ? 1.28 : 1.0);

      // Keep melee enemies rushing & ranged enemies at mid-range, leashed cleanly to their arena/catwalk!
      const isElevatedPerch = e.type === 'trooper' && (e.homePos.y > 3.5 || (e.homePos.y > 1.8 && e.homePos.z > -180));
      const leashDist = isElevatedPerch ? 2.4 : e.type === 'boss' ? 16.0 : 12.0;
      const preferredDist = e.type === 'trooper' ? 8.5 : e.type === 'boss' ? 9.0 : 1.85;
      const prevX = e.position.x;
      const prevZ = e.position.z;

      let dx = 0;
      let dz = 0;
      if (!isElevatedPerch && dist > preferredDist && verticalDiff < 4.2) {
        const dir = toPlayer.clone().normalize();
        dx = dir.x * moveSpeed * dt;
        dz = dir.z * moveSpeed * dt;
      } else if (e.type === 'trooper' && dist < (isElevatedPerch ? 22 : 5.5)) {
        // Strafe sidestep
        const strafe = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x).normalize();
        dx = strafe.x * moveSpeed * 0.55 * dt;
        dz = strafe.z * moveSpeed * 0.55 * dt;
      }

      // Wall/island/door clearance via castWorldRay (y + 0.9, 0.75m) with axis slide fallback
      if (Math.abs(dx) > 1e-5 || Math.abs(dz) > 1e-5) {
        const moveVec = new THREE.Vector3(dx, 0, dz);
        const moveDir = moveVec.clone().normalize();
        if (!this.isBlockedByWorld(e.position, moveDir, 0.75)) {
          e.position.x += dx;
          e.position.z += dz;
        } else {
          // Try sliding along X or Z independently
          const xDir = new THREE.Vector3(Math.sign(dx), 0, 0);
          const zDir = new THREE.Vector3(0, 0, Math.sign(dz));
          if (Math.abs(dx) > 1e-5 && !this.isBlockedByWorld(e.position, xDir, 0.75)) {
            e.position.x += dx;
          } else if (Math.abs(dz) > 1e-5 && !this.isBlockedByWorld(e.position, zDir, 0.75)) {
            e.position.z += dz;
          }
        }
      }

      if (Math.hypot(e.position.x - e.homePos.x, e.position.z - e.homePos.z) > leashDist) {
        e.position.x = prevX;
        e.position.z = prevZ;
      }

      // Gordon-X9 Zone 6 Dais (Y = 3.90m) vs Bridge Arena Floor (Y = 3.0m) height tracking
      if (e.type === 'boss' && e.homePos.y > 2.5) {
        const onDais = Math.abs(e.position.x) <= 6.2 && e.position.z <= -226.3 && e.position.z >= -233.7;
        const targetFloorY = onDais ? 3.9 : 3.0;
        e.position.y = THREE.MathUtils.lerp(e.position.y, targetFloorY, Math.min(1, dt * 8));
      }

      // Subtle bounce gait + articulated limb animation!
      e.group.position.set(e.position.x, e.position.y + Math.abs(Math.sin(e.animPhase)) * 0.14, e.position.z);
      e.limbs.forEach((limb, idx) => {
        const swing = Math.sin(e.animPhase * (e.type === 'skitter' ? 2.2 : 1.1) + idx * Math.PI * 0.75);
        limb.rotation.x = swing * (e.type === 'boss' ? 0.36 : 0.42);
      });
      if (e.jawMesh && e.type === 'boss') {
        e.jawMesh.rotation.x = e.bossPhase >= 2 ? 0.2 + Math.abs(Math.sin(e.animPhase * 0.7)) * 0.25 : 0.08;
      }

      // Combat attacks
      e.attackCooldown -= dt * slowMult;
      if (e.attackCooldown <= 0) {
        const aimPos = playerPos.clone().add(new THREE.Vector3(0, 1.15, 0));
        if (e.type === 'skitter' || e.type === 'stalker' || e.type === 'brute' || e.type === 'scavenger') {
          if (dist < 2.65 && verticalDiff < 2.2) {
            let meleeBlocked = false;
            if (this.callbacks.castWorldRay) {
              const enemyEye = e.position.clone().add(new THREE.Vector3(0, 1.1, 0));
              const playerChest = playerPos.clone().add(new THREE.Vector3(0, 1.1, 0));
              const toPlayer3D = playerChest.sub(enemyEye);
              const distToPlayer = toPlayer3D.length();
              if (distToPlayer > 0.01) {
                const rayDir = toPlayer3D.divideScalar(distToPlayer);
                const hit = this.callbacks.castWorldRay(enemyEye, rayDir, distToPlayer);
                if (hit && hit.distance < distToPlayer - 0.25) {
                  meleeBlocked = true;
                }
              }
            }
            if (!meleeBlocked) {
              const rawDmg = e.type === 'brute' ? 24 : e.type === 'stalker' ? 20 : e.type === 'scavenger' ? 12 : 14;
              let finalDmg = rawDmg;
              if (this.callbacks.onPlayerIncomingAttack) {
                const res = this.callbacks.onPlayerIncomingAttack(
                  e.position.clone().add(new THREE.Vector3(0, 1.0, 0)),
                  rawDmg,
                  false
                );
                finalDmg = res.finalDamage;
                if (res.parried) {
                  e.flinchTimer = 0.45;
                  this.callbacks.onComicPopup('PARRIED!', e.position.clone().add(new THREE.Vector3(0, 1.5, 0)), '#2cf4e6');
                }
              }
              if (finalDmg > 0) {
                this.callbacks.onPlayerDamage(finalDmg);
              }
              this.audio.playAlienBark(e.type === 'brute' ? 0.7 : 1.35);
              e.attackCooldown = e.type === 'brute' ? 1.5 : 1.05;
            }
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
            const arenaFloorY = e.homePos.y > 2.5 ? 3.0 : 0.0;
            this.spawnShockwave(new THREE.Vector3(e.position.x, arenaFloorY, e.position.z));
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

    // Update Enemy & Reflected Projectiles (with World Occlusion + Waffle Shield Parry!)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      const stepVec = p.velocity.clone().multiplyScalar(dt);
      const stepDist = stepVec.length();

      if (stepDist > 1e-4 && this.callbacks.castWorldRay) {
        const stepDir = stepVec.clone().divideScalar(stepDist);
        const worldHit = this.callbacks.castWorldRay(p.position, stepDir, stepDist + 0.15);
        if (worldHit) {
          this.scene.remove(p.mesh);
          p.mesh.geometry.dispose();
          (p.mesh.material as THREE.Material).dispose();
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      p.position.add(stepVec);
      p.mesh.position.copy(p.position);

      if (p.friendly) {
        let hitEnemy = false;
        for (const e of [...this.enemies]) {
          if (!e.alive) continue;
          const enemyCenter = e.position.clone().add(new THREE.Vector3(0, e.type === 'boss' ? 1.9 : 1.1, 0));
          const hitRad = e.type === 'boss' ? 2.1 : 1.15;
          if (p.position.distanceTo(enemyCenter) < hitRad) {
            this.damageEnemy(e.id, 'body', p.damage, 'waffle', p.position.clone());
            hitEnemy = true;
            break;
          }
        }
        if (hitEnemy || p.life <= 0) {
          this.scene.remove(p.mesh);
          p.mesh.geometry.dispose();
          (p.mesh.material as THREE.Material).dispose();
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      const playerCenter = playerPos.clone().add(new THREE.Vector3(0, 1.0, 0));
      if (p.position.distanceTo(playerCenter) < 0.95) {
        if (this.callbacks.onPlayerIncomingAttack) {
          const res = this.callbacks.onPlayerIncomingAttack(p.position.clone(), p.damage, true);
          if (res.parried) {
            p.friendly = true;
            p.damage *= 2.2;
            const reflectDir = res.reflectDir
              ? res.reflectDir.clone().normalize()
              : p.velocity.clone().negate().normalize();
            const speed = Math.max(24, p.velocity.length() * 1.45);
            p.velocity.copy(reflectDir.multiplyScalar(speed));
            p.life = 2.8;
            (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(0x2cf4e6);
            this.callbacks.onComicPopup('PARRY!!', p.position.clone(), '#2cf4e6');
            continue;
          }
          if (res.finalDamage > 0) {
            this.callbacks.onPlayerDamage(res.finalDamage);
          }
        } else {
          this.callbacks.onPlayerDamage(p.damage);
        }
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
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
        if (Math.abs(horizDist - sw.radius) < 0.95 && playerPos.y < sw.center.y + 1.15) {
          sw.hitPlayer = true;
          let swDmg = 22;
          if (this.callbacks.onPlayerIncomingAttack) {
            const res = this.callbacks.onPlayerIncomingAttack(sw.center.clone(), swDmg, false);
            swDmg = res.finalDamage;
          }
          if (swDmg > 0) {
            this.callbacks.onPlayerDamage(swDmg);
            this.callbacks.onComicPopup('JUMP OVER IT!', playerPos.clone().add(new THREE.Vector3(0, 1.6, 0)), '#ff2e55');
          }
        }
      }

      if (sw.radius >= sw.maxRadius) {
        this.scene.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      }
    }

    // Update Death-Burst Particle Effects
    for (let i = this.deathBursts.length - 1; i >= 0; i--) {
      const b = this.deathBursts[i];
      b.elapsed += dt;
      if (b.elapsed >= 0.65) {
        this.scene.remove(b.group);
        this.disposeObjectTree(b.group);
        this.deathBursts.splice(i, 1);
        continue;
      }
      const scale = Math.max(0.01, 1 - b.elapsed / 0.65);
      for (const p of b.pieces) {
        p.m.position.addScaledVector(p.v, dt);
        p.v.y -= 18 * dt;
        p.m.scale.setScalar(scale);
      }
    }
  }
}
