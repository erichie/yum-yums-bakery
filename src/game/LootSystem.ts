import * as THREE from 'three';
import { WEAPON_ORDER, WEAPON_SPECS, WeaponId, WeaponSpec } from './WeaponTypes';
import { LAYER_SKIP_NORMAL } from '../engine/SceneOptimizer';
import { addInkOutline } from '../engine/SpiderVerseShader';

export type LootRarity = 'common' | 'uncommon' | 'rare' | 'legendary' | 'exotic';

export interface RarityMeta {
  id: LootRarity;
  tier: number; // 0..4
  label: string;
  css: string;
  hex: number;
  powerRange: [number, number];
  statMult: number;
  perkCount: number;
  bgTint: string;
}

export const RARITY_META: Record<LootRarity, RarityMeta> = {
  common: {
    id: 'common',
    tier: 0,
    label: 'COMMON',
    css: '#d8dce6',
    hex: 0xd8dce6,
    powerRange: [100, 118],
    statMult: 1.0,
    perkCount: 0,
    bgTint: 'rgba(216, 220, 230, 0.14)',
  },
  uncommon: {
    id: 'uncommon',
    tier: 1,
    label: 'UNCOMMON',
    css: '#36c968',
    hex: 0x36c968,
    powerRange: [122, 148],
    statMult: 1.08,
    perkCount: 1,
    bgTint: 'rgba(54, 201, 104, 0.16)',
  },
  rare: {
    id: 'rare',
    tier: 2,
    label: 'RARE',
    css: '#4aa8ff',
    hex: 0x4aa8ff,
    powerRange: [152, 188],
    statMult: 1.16,
    perkCount: 1,
    bgTint: 'rgba(74, 168, 255, 0.18)',
  },
  legendary: {
    id: 'legendary',
    tier: 3,
    label: 'LEGENDARY',
    css: '#b55cff',
    hex: 0xb55cff,
    powerRange: [192, 238],
    statMult: 1.26,
    perkCount: 2,
    bgTint: 'rgba(181, 92, 255, 0.22)',
  },
  exotic: {
    id: 'exotic',
    tier: 4,
    label: 'EXOTIC',
    css: '#ffcb3d',
    hex: 0xffcb3d,
    powerRange: [245, 280],
    statMult: 1.38,
    perkCount: 2,
    bgTint: 'rgba(255, 203, 61, 0.24)',
  },
};

export type PerkId =
  | 'rampage'
  | 'outlaw'
  | 'kill_clip'
  | 'rangefinder'
  | 'feeding_frenzy'
  | 'subsistence'
  | 'vorpal'
  | 'dragonfly'
  | 'demolitionist'
  | 'wellspring'
  | 'unrelenting'
  | 'high_impact';

export interface PerkSpec {
  id: PerkId;
  name: string;
  shortTag: string;
  description: string;
  rangedOnly?: boolean;
  meleeFriendly?: boolean;
}

export const PERK_SPECS: Record<PerkId, PerkSpec> = {
  rampage: {
    id: 'rampage',
    name: 'Kitchen Rush',
    shortTag: 'RUSH',
    description: 'Kills stack +12% weapon damage (up to 3×) for 5.5s.',
    meleeFriendly: true,
  },
  outlaw: {
    id: 'outlaw',
    name: 'Flash Proof',
    shortTag: 'OUTLAW',
    description: 'Precision headshot kills cut reload time by 45% for 5s.',
    rangedOnly: true,
  },
  kill_clip: {
    id: 'kill_clip',
    name: 'Double Batch',
    shortTag: 'BATCH+',
    description: 'Reloading within 4s of a kill grants +28% damage for 5s.',
    rangedOnly: true,
  },
  rangefinder: {
    id: 'rangefinder',
    name: 'Long Reach',
    shortTag: 'REACH',
    description: 'Aiming Down Sights pushes effective range & falloff +30% further.',
    rangedOnly: true,
  },
  feeding_frenzy: {
    id: 'feeding_frenzy',
    name: 'Speed Whisk',
    shortTag: 'RAPID',
    description: 'Boosts fire/swing speed by +14% continuously.',
    meleeFriendly: true,
  },
  subsistence: {
    id: 'subsistence',
    name: 'Bottomless Batter',
    shortTag: 'REFILL',
    description: 'Weapon kills instantly refill 25% of the magazine.',
    rangedOnly: true,
  },
  vorpal: {
    id: 'vorpal',
    name: 'Critique Killer',
    shortTag: 'VORPAL',
    description: '+24% bonus damage vs Brutes, Security Pylons, Drones & Gordon-X9.',
    meleeFriendly: true,
  },
  dragonfly: {
    id: 'dragonfly',
    name: 'Sugar Rush',
    shortTag: 'BLAST',
    description: 'Precision headshot kills detonate a 4.5m powdered-sugar blast (85 AoE).',
    rangedOnly: true,
  },
  demolitionist: {
    id: 'demolitionist',
    name: 'Yeast Surge',
    shortTag: 'DEMO',
    description: 'Kills refund 22% of Sourdough Bomb cooldown immediately.',
    meleeFriendly: true,
  },
  wellspring: {
    id: 'wellspring',
    name: '450°F Convection',
    shortTag: 'SUPER+',
    description: 'Kills generate +8% bonus 450°F Oven Super energy.',
    meleeFriendly: true,
  },
  unrelenting: {
    id: 'unrelenting',
    name: 'Fresh Out the Oven',
    shortTag: 'HEAL',
    description: 'Kills restore +14 Chef Grit HP and +18 Kinetic Shield.',
    meleeFriendly: true,
  },
  high_impact: {
    id: 'high_impact',
    name: 'Heavy Glaze',
    shortTag: 'HEAVY',
    description: 'Bottom half of the magazine deals +18% bonus damage.',
    rangedOnly: true,
  },
};

const ALL_PERK_IDS: PerkId[] = Object.keys(PERK_SPECS) as PerkId[];

const EXOTIC_TITLES: Record<WeaponId, { title: string; trait: string }> = {
  knife: { title: 'SANTOKU OF SOL', trait: 'EXOTIC TRAIT: +15% Lunge Impact & Supercharged Plasma Edge' },
  frosting: { title: 'SWEET MERCY', trait: 'EXOTIC TRAIT: Cryo-Buttercream Overpressure (+20% Mag & Range)' },
  torch: { title: 'SOLAR BRÛLÉE', trait: 'EXOTIC TRAIT: Superheated Caramelizer Flame (+18% Impact & Range)' },
  shotgun: { title: 'FOURTH BAKER', trait: 'EXOTIC TRAIT: Tight-Choke Sifter Barrels (+25% Effective Falloff)' },
  waffle: { title: 'AEGIS GRIDDLE', trait: 'EXOTIC TRAIT: Reinforced Cast-Iron Bash & Extended Guard' },
  steam: { title: 'ESPRESSO SINGULARITY', trait: 'EXOTIC TRAIT: High-Bar Steam Beam (+22% Range & Stability)' },
  boomerang: { title: 'LEVIATHAN SLICER', trait: 'EXOTIC TRAIT: Hyper-Gyro Piercing Return Disc' },
  mixer: { title: 'CALAMITY WHISK', trait: 'EXOTIC TRAIT: Twin-Beater Overclock (+15% RPM & Mag)' },
  cookie: { title: 'SLEEPER DOUGH-DISC', trait: 'EXOTIC TRAIT: Hyper-Velocity Precision Rail (+25% Impact)' },
  siphon: { title: 'GLACIER CANISTER', trait: 'EXOTIC TRAIT: Cryo-Foam Cluster Payload (+20% Blast Impact)' },
  rollingpin: { title: 'GRAVITY MAUL', trait: 'EXOTIC TRAIT: Crushing Dough-Press Shockwaves' },
};

const RARITY_PREFIXES: Record<LootRarity, string[]> = {
  common: ['Worn', 'Standard', 'Galley', 'Recovered'],
  uncommon: ['Tempered', 'Seasoned', 'Artisan', 'Reinforced'],
  rare: ['Precision', 'Cryo-Tuned', 'Masterwork', 'Tactical'],
  legendary: ['Grand', 'Sovereign', 'Michelin-Grade', 'Starforged'],
  exotic: ['Exotic'],
};

export interface LootStatBars {
  impact: number; // 0..100
  range: number; // 0..100
  stability: number; // 0..100
  reload: number; // 0..100
  handling: number; // 0..100
}

export interface LootWeaponItem {
  uid: string;
  weaponId: WeaponId;
  rarity: LootRarity;
  power: number;
  displayName: string;
  exoticTrait?: string;
  stats: LootStatBars;
  perks: PerkId[];
  /** Effective gameplay spec computed from base WEAPON_SPECS + rarity + stat rolls + passive perks */
  rolledSpec: WeaponSpec;
}

export interface ActivePerkBuffState {
  rampageStacks: number;
  rampageTimer: number;
  outlawTimer: number;
  killClipPendingTimer: number;
  killClipActiveTimer: number;
}

export interface EngramDrop {
  id: string;
  item: LootWeaponItem;
  position: THREE.Vector3;
  baseY: number;
  mesh: THREE.Group;
  collected: boolean;
  age: number;
}

export interface LootCallbacks {
  onEngramDropped?: (drop: EngramDrop) => void;
  onEngramCollected?: (item: LootWeaponItem, autoEquippedSlot: number | null) => void;
  onLoadoutChanged?: () => void;
}

export const MAX_LOADOUT_SLOTS = 3;
export const MAX_INVENTORY_SIZE = 18;

/**
 * DESTINY-STYLE LOOT, 3-SLOT LOADOUT, INVENTORY & 3D ENGRAM DROP ENGINE
 * - 5 Rarities (Common / Uncommon / Rare / Legendary / Exotic) with scaled power & stat bars
 * - 12 Active Culinary Perks (Kitchen Rush, Flash Proof, Double Batch, Long Reach, Vorpal, Sugar Rush, etc.)
 * - 3 Equipped Weapon Slots [1/2/3] + 18-Slot Backpack Inventory + Dismantle into Culinary Shards
 * - 3D Spinning Faceted Engrams + Vertical Rarity Light Pillars with zero GPU leaks on dispose()
 */
export class LootSystem {
  public group = new THREE.Group();
  public loadout: (LootWeaponItem | null)[] = [null, null, null];
  public activeSlot = 0; // 0, 1, or 2
  public inventory: LootWeaponItem[] = [];
  public engrams: EngramDrop[] = [];
  public shards = 0;
  public killsThisRun = 0;

  // Dynamic Combat Perk Buffs (reset on weapon switch or timer expiry)
  public buffs: ActivePerkBuffState = {
    rampageStacks: 0,
    rampageTimer: 0,
    outlawTimer: 0,
    killClipPendingTimer: 0,
    killClipActiveTimer: 0,
  };

  private uidSeq = 1;
  private engramSeq = 1;
  private sceneRef: THREE.Scene | null = null;
  private callbacks: LootCallbacks;
  private animTime = 0;
  private pickupCheckScratch = new THREE.Vector3();

  constructor(callbacks: LootCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public reset(scene: THREE.Scene): void {
    this.dispose();
    this.sceneRef = scene;
    this.loadout = [null, null, null];
    this.activeSlot = 0;
    this.inventory = [];
    this.engrams = [];
    this.shards = 0;
    this.killsThisRun = 0;
    this.resetBuffs();
    this.group = new THREE.Group();
    scene.add(this.group);
  }

  public resetBuffs(): void {
    this.buffs.rampageStacks = 0;
    this.buffs.rampageTimer = 0;
    this.buffs.outlawTimer = 0;
    this.buffs.killClipPendingTimer = 0;
    this.buffs.killClipActiveTimer = 0;
  }

  public dispose(): void {
    for (const drop of this.engrams) {
      this.disposeObjectTree(drop.mesh);
    }
    this.engrams = [];
    this.disposeObjectTree(this.group);
    if (this.group.parent) {
      this.group.parent.remove(this.group);
    }
    this.group.clear();
    this.sceneRef = null;
  }

  private disposeObjectTree(root: THREE.Object3D): void {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry && !geos.has(m.geometry)) {
        geos.add(m.geometry);
        m.geometry.dispose();
      }
      if (m.material) {
        const list = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of list) {
          if (mat && !mat.userData?.sharedCached && !mats.has(mat)) {
            mats.add(mat);
            mat.dispose();
          }
        }
      }
    });
  }

  /**
   * Generates a rolled Destiny-style weapon item with rarity-scaled stats, perks, and rolledSpec.
   */
  public rollWeapon(
    weaponId?: WeaponId,
    forcedRarity?: LootRarity,
    zoneDepth = 1
  ): LootWeaponItem {
    const wid: WeaponId =
      weaponId ?? WEAPON_ORDER[Math.floor(Math.random() * WEAPON_ORDER.length)];
    const rarity: LootRarity = forcedRarity ?? this.rollRarity(zoneDepth);
    const meta = RARITY_META[rarity];
    const base = WEAPON_SPECS[wid];

    const rand01 = () => Math.random();
    const power = Math.round(
      meta.powerRange[0] + rand01() * (meta.powerRange[1] - meta.powerRange[0])
    );

    // Base stat bar anchors (0..100) tailored per weapon archetype + rarity bonus + random roll variance
    const tierBonus = meta.tier * 11;
    const clampBar = (v: number) => Math.max(12, Math.min(100, Math.round(v)));
    const baseImpactBar = Math.min(92, (base.damage * (base.pellets > 1 ? 4.2 : 1.0)) * 0.72 + 16);
    const baseRangeBar = base.isMelee ? 18 : Math.min(94, (base.falloffEnd / 85) * 86 + 10);
    const baseStabBar = Math.min(92, Math.max(24, 84 - base.recoilPitch * 520));
    const baseRelBar = Math.min(92, Math.max(22, 92 - base.reloadTime * 34));
    const baseHandBar = base.isMelee ? 80 : Math.min(90, Math.max(30, 74 - base.fireRate * 32));

    const rollDelta = () => (rand01() - 0.35) * 22;
    const stats: LootStatBars = {
      impact: clampBar(baseImpactBar * 0.75 + tierBonus + rollDelta()),
      range: clampBar(baseRangeBar * 0.78 + tierBonus + rollDelta()),
      stability: clampBar(baseStabBar * 0.78 + tierBonus + rollDelta()),
      reload: clampBar(baseRelBar * 0.78 + tierBonus + rollDelta()),
      handling: clampBar(baseHandBar * 0.78 + tierBonus + rollDelta()),
    };

    // Roll unique compatible perks
    const eligiblePerks = ALL_PERK_IDS.filter((pid) => {
      const p = PERK_SPECS[pid];
      if (base.isMelee && p.rangedOnly) return false;
      if (wid === 'waffle' && (pid === 'outlaw' || pid === 'dragonfly' || pid === 'rangefinder')) return false;
      if (wid === 'boomerang' && (pid === 'subsistence' || pid === 'high_impact')) return false;
      return true;
    });
    const perks: PerkId[] = [];
    const pool = [...eligiblePerks];
    for (let i = 0; i < meta.perkCount && pool.length > 0; i++) {
      const pick = Math.floor(rand01() * pool.length);
      perks.push(pool.splice(pick, 1)[0]);
    }

    // Compute real gameplay rolledSpec from rarity + rolled stat bars + passive perks!
    const impactMult = meta.statMult * (0.94 + (stats.impact / 100) * 0.16);
    const rangeMult = base.isMelee ? 1.0 : 0.88 + (stats.range / 100) * 0.36 + (rarity === 'exotic' ? 0.12 : 0);
    const recoilScale = Math.max(0.55, 1.08 - (stats.stability / 100) * 0.42);
    const reloadScale = Math.max(0.68, 1.1 - (stats.reload / 100) * 0.36);
    const rpmMult = perks.includes('feeding_frenzy') ? 0.88 : 1.0;
    const magBonus =
      base.magSize > 1
        ? Math.round(base.magSize * (meta.tier * 0.06 + (rarity === 'exotic' ? 0.14 : 0)))
        : 0;

    const rolledSpec: WeaponSpec = {
      ...base,
      damage: Math.max(1, Math.round(base.damage * impactMult * 10) / 10),
      magSize: base.magSize + magBonus,
      fireRate: Math.max(0.055, Number((base.fireRate * rpmMult).toFixed(4))),
      reloadTime: Math.max(0.45, Number((base.reloadTime * reloadScale).toFixed(3))),
      range: base.isMelee ? base.range : Math.round(base.range * Math.max(1.0, rangeMult)),
      falloffStart: base.isMelee ? base.falloffStart : Number((base.falloffStart * rangeMult).toFixed(1)),
      falloffEnd: base.isMelee ? base.falloffEnd : Number((base.falloffEnd * rangeMult).toFixed(1)),
      spread: Number((base.spread * Math.max(0.65, 1.05 - (stats.range / 100) * 0.25)).toFixed(4)),
      adsSpread: Number((base.adsSpread * Math.max(0.5, 1.02 - (stats.stability / 100) * 0.3)).toFixed(4)),
      recoilPitch: Number((base.recoilPitch * recoilScale).toFixed(4)),
      recoilYaw: Number((base.recoilYaw * recoilScale).toFixed(4)),
    };

    const exoticInfo = rarity === 'exotic' ? EXOTIC_TITLES[wid] : null;
    const prefixes = RARITY_PREFIXES[rarity];
    const prefix = prefixes[Math.floor(rand01() * prefixes.length)];
    const displayName = exoticInfo ? exoticInfo.title : `${prefix.toUpperCase()} ${base.name}`;

    return {
      uid: `loot_${this.uidSeq++}`,
      weaponId: wid,
      rarity,
      power,
      displayName,
      exoticTrait: exoticInfo?.trait,
      stats,
      perks,
      rolledSpec,
    };
  }

  public rollRarity(zoneDepth = 1, isElite = false, isBoss = false): LootRarity {
    if (isBoss) return 'exotic';
    const r = Math.random();
    if (isElite) {
      if (r < 0.14 + zoneDepth * 0.03) return 'exotic';
      if (r < 0.62) return 'legendary';
      return 'rare';
    }
    const exoticCut = Math.min(0.08, 0.015 + zoneDepth * 0.014);
    const legCut = exoticCut + Math.min(0.32, 0.10 + zoneDepth * 0.05);
    const rareCut = legCut + 0.34;
    const uncCut = rareCut + 0.28;
    if (r < exoticCut) return 'exotic';
    if (r < legCut) return 'legendary';
    if (r < rareCut) return 'rare';
    if (r < uncCut) return 'uncommon';
    return 'common';
  }

  /**
   * Spawns a glowing spinning 3D Destiny Engram + vertical light pillar at world position!
   */
  public spawnEngramAt(
    pos: THREE.Vector3,
    opts: { weaponId?: WeaponId; rarity?: LootRarity; zoneDepth?: number; isElite?: boolean; isBoss?: boolean } = {}
  ): EngramDrop | null {
    if (!this.sceneRef) return null;
    const rarity = opts.rarity ?? this.rollRarity(opts.zoneDepth ?? 1, opts.isElite, opts.isBoss);
    const item = this.rollWeapon(opts.weaponId, rarity, opts.zoneDepth ?? 1);
    const meta = RARITY_META[item.rarity];

    const mesh = new THREE.Group();
    const dropPos = pos.clone();
    dropPos.y = Math.max(pos.y, -2.0) + 0.56;
    mesh.position.copy(dropPos);

    // =========================================================================
    // ICONIC GLOWING 3D DESTINY LOOT CUPCAKE (Pleated Wrapper + Cake + Piped Rarity Frosting + Sprinkles + Cherry/Star!)
    // =========================================================================
    const cupcake = new THREE.Group();
    cupcake.scale.setScalar(1.18);

    // 1. Pleated Fluted Bakery Paper Cup Liner
    const linerMat = new THREE.MeshStandardMaterial({
      color: item.rarity === 'exotic' ? 0xf5d78e : 0xf4e3c6,
      emissive: meta.hex,
      emissiveIntensity: item.rarity === 'exotic' ? 0.28 : 0.12,
      roughness: 0.72,
      metalness: item.rarity === 'exotic' ? 0.35 : 0.08,
    });
    const liner = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.175, 0.23, 14), linerMat);
    liner.position.y = -0.14;
    addInkOutline(liner, 1.05);
    cupcake.add(liner);

    // Fluted paper pleats wrapping the liner
    const pleatMat = new THREE.MeshStandardMaterial({
      color: item.rarity === 'exotic' ? 0xd8a83e : 0xdcc29a,
      roughness: 0.8,
      metalness: 0.1,
    });
    for (let p = 0; p < 10; p++) {
      const ang = (p / 10) * Math.PI * 2;
      const pleat = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.22, 0.03), pleatMat);
      pleat.position.set(Math.cos(ang) * 0.205, -0.14, Math.sin(ang) * 0.205);
      pleat.rotation.y = -ang;
      pleat.rotation.z = -0.26;
      cupcake.add(pleat);
    }

    // 2. Golden Baked Sponge Cake Muffin Dome
    const cakeMat = new THREE.MeshStandardMaterial({
      color: 0xd99b52,
      emissive: 0x6b3a10,
      emissiveIntensity: 0.18,
      roughness: 0.75,
    });
    const cakeDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.248, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      cakeMat
    );
    cakeDome.position.y = -0.04;
    addInkOutline(cakeDome, 1.04);
    cupcake.add(cakeDome);

    // 3. Tall Glossy Multi-Tier Piped Rarity Frosting Swirl!
    const frostingMat = new THREE.MeshStandardMaterial({
      color: meta.hex,
      emissive: meta.hex,
      emissiveIntensity: item.rarity === 'exotic' ? 1.15 : item.rarity === 'legendary' ? 0.92 : 0.68,
      roughness: 0.22,
      metalness: item.rarity === 'exotic' ? 0.28 : 0.08,
    });
    const swirl1 = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.078, 10, 18), frostingMat);
    swirl1.rotation.x = Math.PI / 2;
    swirl1.position.y = 0.065;
    addInkOutline(swirl1, 1.05);

    const swirl2 = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.066, 10, 16), frostingMat);
    swirl2.rotation.x = Math.PI / 2;
    swirl2.position.y = 0.16;
    addInkOutline(swirl2, 1.05);

    const swirl3 = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.052, 8, 14), frostingMat);
    swirl3.rotation.x = Math.PI / 2;
    swirl3.position.y = 0.245;

    const swirlPeak = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.13, 10), frostingMat);
    swirlPeak.position.set(0.01, 0.32, 0);
    swirlPeak.rotation.z = -0.18;
    cupcake.add(swirl1, swirl2, swirl3, swirlPeak);

    // 4. Colorful Bakery Sprinkles nestled across the frosting swirl
    const sprinkleColors = [0xffffff, 0xff5da2, 0x4ef6ff, 0xffe03d, 0x7dff5b];
    for (let s = 0; s < 10; s++) {
      const ang = (s / 10) * Math.PI * 2 + 0.3;
      const tier = s % 2;
      const rad = tier === 0 ? 0.238 : 0.175;
      const sy = tier === 0 ? 0.085 : 0.185;
      const spr = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.012, 0.032, 3, 5),
        new THREE.MeshBasicMaterial({ color: sprinkleColors[s % sprinkleColors.length] })
      );
      spr.position.set(Math.cos(ang) * rad, sy, Math.sin(ang) * rad);
      spr.rotation.set(0.5 + (s % 3) * 0.4, ang, 0.7);
      spr.userData.skipNormalOutline = true;
      spr.layers.set(LAYER_SKIP_NORMAL);
      cupcake.add(spr);
    }

    // 5. Glowing Cherry Topper (or Radiant Golden Star Topper on Exotics!)
    if (item.rarity === 'exotic') {
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.092, 0),
        new THREE.MeshBasicMaterial({ color: 0xfff7b8 })
      );
      star.position.set(0, 0.42, 0);
      star.userData.skipNormalOutline = true;
      star.layers.set(LAYER_SKIP_NORMAL);
      cupcake.add(star);
    } else {
      const cherry = new THREE.Mesh(
        new THREE.SphereGeometry(0.068, 12, 10),
        new THREE.MeshStandardMaterial({
          color: 0xff2248,
          emissive: 0xff1e42,
          emissiveIntensity: 0.7,
          roughness: 0.15,
        })
      );
      cherry.position.set(0, 0.39, 0);
      addInkOutline(cherry, 1.07);
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.008, 0.095, 6),
        new THREE.MeshBasicMaterial({ color: 0x4ae868 })
      );
      stem.position.set(0.02, 0.465, 0);
      stem.rotation.z = -0.35;
      cupcake.add(cherry, stem);
    }

    // Slight heroic tilt so the piped frosting & cherry read cleanly at eye level!
    cupcake.rotation.z = 0.08;
    mesh.add(cupcake);

    // Tall Vertical Destiny Loot Light Beam Pillar (taller & brighter for Legendary/Exotic!)
    const beamH = 3.2 + meta.tier * 1.15;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.25, beamH, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: meta.hex,
        transparent: true,
        opacity: 0.24 + meta.tier * 0.055,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    beam.position.y = beamH * 0.5 - 0.32;
    beam.userData.skipNormalOutline = true;
    beam.layers.set(LAYER_SKIP_NORMAL);

    // Ground Halo Ring
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.62, 22),
      new THREE.MeshBasicMaterial({
        color: meta.hex,
        transparent: true,
        opacity: 0.74,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.48;
    halo.userData.skipNormalOutline = true;
    halo.layers.set(LAYER_SKIP_NORMAL);

    mesh.add(beam, halo);
    this.group.add(mesh);

    const drop: EngramDrop = {
      id: `engram_${this.engramSeq++}`,
      item,
      position: dropPos,
      baseY: dropPos.y,
      mesh,
      collected: false,
      age: 0,
    };
    this.engrams.push(drop);
    this.callbacks.onEngramDropped?.(drop);
    return drop;
  }

  /**
   * Smart Enemy Kill Loot Roll:
   * - Kill #1 (Detention Guard): 100% guaranteed Uncommon Frosting Piping Bag so player immediately gets a ranged gun!
   * - Kill #2: 100% guaranteed Rare ranged weapon (Hand Mixer / Blowtorch / Flour Sifter) so 3-slot loadout fills early!
   * - Brutes: 100% guaranteed Rare/Legendary/Exotic Engram!
   * - Boss (Gordon-X9): 100% guaranteed EXOTIC Engram!
   * - Regular enemies: 55% drop rate with zone-scaled rarity!
   */
  public handleEnemyDeathDrop(
    enemyType: string,
    pos: THREE.Vector3,
    zoneDepth: number
  ): EngramDrop | null {
    this.killsThisRun++;
    if (enemyType === 'boss') {
      return this.spawnEngramAt(pos, { rarity: 'exotic', zoneDepth: 6, isBoss: true });
    }
    if (this.killsThisRun === 1) {
      return this.spawnEngramAt(pos, { weaponId: 'frosting', rarity: 'uncommon', zoneDepth });
    }
    if (this.killsThisRun === 2) {
      const earlyPool: WeaponId[] = ['mixer', 'torch', 'shotgun', 'cookie'];
      const pick = earlyPool[Math.floor(Math.random() * earlyPool.length)];
      return this.spawnEngramAt(pos, { weaponId: pick, rarity: 'rare', zoneDepth });
    }
    if (enemyType === 'brute') {
      return this.spawnEngramAt(pos, { zoneDepth, isElite: true });
    }
    // 55% drop chance on standard enemies!
    if (Math.random() <= 0.55) {
      // Avoid dropping melee-only too often when player already has Chef's Knife
      const rangedPool: WeaponId[] = [
        'frosting',
        'torch',
        'shotgun',
        'mixer',
        'cookie',
        'steam',
        'boomerang',
        'siphon',
        'waffle',
        'rollingpin',
        'knife',
      ];
      const wid = rangedPool[Math.floor(Math.random() * rangedPool.length)];
      return this.spawnEngramAt(pos, { weaponId: wid, zoneDepth });
    }
    return null;
  }

  /**
   * Adds an acquired LootWeaponItem: auto-equips into first empty Loadout slot (0..2),
   * otherwise stores in Backpack Inventory (evicting lowest-power item if > MAX_INVENTORY_SIZE).
   */
  public acquireItem(item: LootWeaponItem): { autoEquippedSlot: number | null } {
    const emptySlot = this.loadout.findIndex((s) => s === null);
    if (emptySlot !== -1) {
      this.loadout[emptySlot] = item;
      this.callbacks.onLoadoutChanged?.();
      return { autoEquippedSlot: emptySlot };
    }
    this.inventory.push(item);
    this.sortInventory();
    if (this.inventory.length > MAX_INVENTORY_SIZE) {
      this.inventory.pop();
      this.shards += 3;
    }
    this.callbacks.onLoadoutChanged?.();
    return { autoEquippedSlot: null };
  }

  public sortInventory(): void {
    this.inventory.sort((a, b) => {
      const td = RARITY_META[b.rarity].tier - RARITY_META[a.rarity].tier;
      if (td !== 0) return td;
      return b.power - a.power;
    });
  }

  public getActiveItem(): LootWeaponItem | null {
    return this.loadout[this.activeSlot] ?? null;
  }

  public selectSlot(slotIndex: number): LootWeaponItem | null {
    if (slotIndex < 0 || slotIndex >= MAX_LOADOUT_SLOTS) return null;
    if (!this.loadout[slotIndex]) return null;
    if (this.activeSlot !== slotIndex) {
      this.activeSlot = slotIndex;
      this.resetBuffs();
      this.callbacks.onLoadoutChanged?.();
    }
    return this.loadout[slotIndex];
  }

  public cycleSlot(dir = 1): LootWeaponItem | null {
    const filled = this.loadout
      .map((item, idx) => (item ? idx : -1))
      .filter((idx) => idx >= 0);
    if (filled.length <= 1) return this.getActiveItem();
    const curPos = filled.indexOf(this.activeSlot);
    const nextIdx = filled[(curPos + dir + filled.length) % filled.length];
    return this.selectSlot(nextIdx);
  }

  /**
   * Equips an item from Backpack Inventory into Loadout slot (0, 1, or 2), swapping any displaced item back to Backpack.
   */
  public equipFromInventory(uid: string, targetSlot: number): boolean {
    if (targetSlot < 0 || targetSlot >= MAX_LOADOUT_SLOTS) return false;
    const invIdx = this.inventory.findIndex((i) => i.uid === uid);
    if (invIdx === -1) return false;
    const incoming = this.inventory.splice(invIdx, 1)[0];
    const displaced = this.loadout[targetSlot];
    this.loadout[targetSlot] = incoming;
    if (displaced) {
      this.inventory.push(displaced);
      this.sortInventory();
    }
    this.activeSlot = targetSlot;
    this.resetBuffs();
    this.callbacks.onLoadoutChanged?.();
    return true;
  }

  public dismantleFromInventory(uid: string): { dismantled: boolean; shardsGained: number } {
    const idx = this.inventory.findIndex((i) => i.uid === uid);
    if (idx === -1) return { dismantled: false, shardsGained: 0 };
    const item = this.inventory.splice(idx, 1)[0];
    const gain = 2 + RARITY_META[item.rarity].tier * 3;
    this.shards += gain;
    this.callbacks.onLoadoutChanged?.();
    return { dismantled: true, shardsGained: gain };
  }

  /**
   * Finds or rolls a weapon by WeaponId into the active loadout (used by Chapter Select & debug/QA helpers).
   */
  public ensureWeaponInLoadout(weaponId: WeaponId, rarity: LootRarity = 'rare', makeActive = true): LootWeaponItem {
    // Check if already in loadout
    const existingSlot = this.loadout.findIndex((i) => i?.weaponId === weaponId);
    if (existingSlot !== -1) {
      if (makeActive) this.activeSlot = existingSlot;
      this.callbacks.onLoadoutChanged?.();
      return this.loadout[existingSlot]!;
    }
    // Check backpack first
    const invItem = this.inventory.find((i) => i.weaponId === weaponId);
    if (invItem) {
      const slot = this.loadout.findIndex((i) => i === null);
      const targetSlot = slot !== -1 ? slot : this.activeSlot;
      this.equipFromInventory(invItem.uid, targetSlot);
      return this.loadout[targetSlot]!;
    }
    // Roll fresh item and place into empty slot or active slot
    const item = this.rollWeapon(weaponId, rarity, 2);
    const emptySlot = this.loadout.findIndex((i) => i === null);
    const targetSlot = emptySlot !== -1 ? emptySlot : this.activeSlot;
    const prev = this.loadout[targetSlot];
    this.loadout[targetSlot] = item;
    if (prev) {
      this.inventory.push(prev);
      this.sortInventory();
    }
    if (makeActive) this.activeSlot = targetSlot;
    this.callbacks.onLoadoutChanged?.();
    return item;
  }

  public hasPerk(perkId: PerkId): boolean {
    const active = this.getActiveItem();
    return Boolean(active?.perks.includes(perkId));
  }

  /**
   * Computes total bonus damage multiplier from active Destiny Perks on the currently equipped weapon!
   */
  public getActiveDamageBonusMult(opts: {
    isEliteOrBoss: boolean;
    ammoRatio: number;
  }): number {
    const active = this.getActiveItem();
    if (!active) return 1.0;
    let mult = 1.0;
    if (this.buffs.rampageStacks > 0 && this.buffs.rampageTimer > 0) {
      mult *= 1.0 + this.buffs.rampageStacks * 0.12;
    }
    if (this.buffs.killClipActiveTimer > 0) {
      mult *= 1.28;
    }
    if (opts.isEliteOrBoss && active.perks.includes('vorpal')) {
      mult *= 1.24;
    }
    if (opts.ammoRatio <= 0.5 && active.perks.includes('high_impact')) {
      mult *= 1.18;
    }
    return mult;
  }

  public getRangefinderAdsBonus(isAds: boolean): number {
    if (!isAds) return 1.0;
    return this.hasPerk('rangefinder') ? 1.3 : 1.0;
  }

  public getReloadSpeedMult(): number {
    return this.buffs.outlawTimer > 0 && this.hasPerk('outlaw') ? 1.82 : 1.0;
  }

  /**
   * Triggers Destiny on-kill perks (Kitchen Rush, Flash Proof, Double Batch, Subsistence, Demolitionist, Wellspring, Unrelenting, Sugar Rush)!
   */
  public onWeaponKill(isCrit: boolean): {
    refillFraction: number;
    grenadeRefundFraction: number;
    superBonus: number;
    healHp: number;
    healShield: number;
    triggerDragonfly: boolean;
    triggeredLabels: string[];
  } {
    const active = this.getActiveItem();
    const out = {
      refillFraction: 0,
      grenadeRefundFraction: 0,
      superBonus: 0,
      healHp: 0,
      healShield: 0,
      triggerDragonfly: false,
      triggeredLabels: [] as string[],
    };
    if (!active) return out;

    if (active.perks.includes('rampage')) {
      this.buffs.rampageStacks = Math.min(3, this.buffs.rampageStacks + 1);
      this.buffs.rampageTimer = 5.5;
      out.triggeredLabels.push(`KITCHEN RUSH ×${this.buffs.rampageStacks}`);
    }
    if (active.perks.includes('outlaw') && isCrit) {
      this.buffs.outlawTimer = 5.0;
      out.triggeredLabels.push('FLASH PROOF!');
    }
    if (active.perks.includes('kill_clip')) {
      this.buffs.killClipPendingTimer = 4.2;
    }
    if (active.perks.includes('subsistence')) {
      out.refillFraction = 0.25;
      out.triggeredLabels.push('BOTTOMLESS BATTER');
    }
    if (active.perks.includes('demolitionist')) {
      out.grenadeRefundFraction = 0.22;
    }
    if (active.perks.includes('wellspring')) {
      out.superBonus = 8;
    }
    if (active.perks.includes('unrelenting')) {
      out.healHp = 14;
      out.healShield = 18;
      out.triggeredLabels.push('FRESH HEAL!');
    }
    if (active.perks.includes('dragonfly') && isCrit) {
      out.triggerDragonfly = true;
      out.triggeredLabels.push('SUGAR RUSH BLAST!');
    }
    return out;
  }

  public onReloadCompleted(): boolean {
    if (this.buffs.killClipPendingTimer > 0 && this.hasPerk('kill_clip')) {
      this.buffs.killClipPendingTimer = 0;
      this.buffs.killClipActiveTimer = 5.0;
      return true;
    }
    return false;
  }

  public getActiveBuffTags(): string[] {
    const tags: string[] = [];
    if (this.buffs.rampageStacks > 0 && this.buffs.rampageTimer > 0) {
      tags.push(`RUSH ×${this.buffs.rampageStacks} (${this.buffs.rampageTimer.toFixed(1)}s)`);
    }
    if (this.buffs.killClipActiveTimer > 0) {
      tags.push(`DOUBLE BATCH (${this.buffs.killClipActiveTimer.toFixed(1)}s)`);
    }
    if (this.buffs.outlawTimer > 0) {
      tags.push(`FLASH PROOF (${this.buffs.outlawTimer.toFixed(1)}s)`);
    }
    return tags;
  }

  public update(dt: number, playerPos: THREE.Vector3): void {
    this.animTime += dt;

    // Tick active Destiny perk buff timers
    if (this.buffs.rampageTimer > 0) {
      this.buffs.rampageTimer = Math.max(0, this.buffs.rampageTimer - dt);
      if (this.buffs.rampageTimer <= 0) this.buffs.rampageStacks = 0;
    }
    if (this.buffs.outlawTimer > 0) {
      this.buffs.outlawTimer = Math.max(0, this.buffs.outlawTimer - dt);
    }
    if (this.buffs.killClipPendingTimer > 0) {
      this.buffs.killClipPendingTimer = Math.max(0, this.buffs.killClipPendingTimer - dt);
    }
    if (this.buffs.killClipActiveTimer > 0) {
      this.buffs.killClipActiveTimer = Math.max(0, this.buffs.killClipActiveTimer - dt);
    }

    // Animate & check walk-over auto-pickup on glowing 3D Engram drops!
    this.pickupCheckScratch.set(playerPos.x, playerPos.y + 0.85, playerPos.z);
    for (let i = this.engrams.length - 1; i >= 0; i--) {
      const drop = this.engrams[i];
      if (drop.collected) continue;
      drop.age += dt;
      drop.mesh.rotation.y += dt * 1.9;
      drop.mesh.position.y = drop.baseY + Math.sin(this.animTime * 3.1 + i) * 0.14;

      if (drop.age > 0.18 && this.pickupCheckScratch.distanceTo(drop.mesh.position) <= 2.25) {
        drop.collected = true;
        this.group.remove(drop.mesh);
        this.disposeObjectTree(drop.mesh);
        this.engrams.splice(i, 1);

        const { autoEquippedSlot } = this.acquireItem(drop.item);
        this.callbacks.onEngramCollected?.(drop.item, autoEquippedSlot);
      }
    }
  }
}
