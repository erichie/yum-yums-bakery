export type WeaponId =
  | 'knife'
  | 'frosting'
  | 'torch'
  | 'shotgun'
  | 'waffle'
  | 'steam'
  | 'boomerang'
  | 'mixer'
  | 'cookie'
  | 'siphon'
  | 'rollingpin';

export const WEAPON_ORDER: readonly WeaponId[] = [
  'knife',
  'frosting',
  'torch',
  'shotgun',
  'waffle',
  'steam',
  'boomerang',
  'mixer',
  'cookie',
  'siphon',
  'rollingpin',
];

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortName: string;
  slot: number;
  keyLabel: string;
  magSize: number;
  fireRate: number;
  reloadTime: number;
  damage: number;
  range: number;
  /** Distance (m) where 100% full damage begins tapering off */
  falloffStart: number;
  /** Distance (m) where damage reaches its minFalloffMult floor */
  falloffEnd: number;
  /** Minimum damage multiplier at/beyond falloffEnd (0.30..1.0) */
  minFalloffMult: number;
  spread: number;
  adsSpread: number;
  pellets: number;
  recoilPitch: number;
  recoilYaw: number;
  isMelee?: boolean;
  automatic?: boolean;
  color: number;
  altLabel?: string;
}

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  knife: {
    id: 'knife',
    name: "CHEF'S KNIFE",
    shortName: 'KNIFE',
    slot: 1,
    keyLabel: '1',
    magSize: 0,
    fireRate: 0.34,
    reloadTime: 0.7,
    damage: 58,
    range: 3.4,
    falloffStart: 3.4,
    falloffEnd: 3.4,
    minFalloffMult: 1.0,
    spread: 0,
    adsSpread: 0,
    pellets: 1,
    recoilPitch: 0.025,
    recoilYaw: 0.015,
    isMelee: true,
    automatic: true,
    color: 0x2cf4e6,
    altLabel: 'MELEE • RMB LUNGE',
  },
  frosting: {
    id: 'frosting',
    name: 'FROSTING PIPING BAG',
    shortName: 'PIPING BAG',
    slot: 2,
    keyLabel: '2',
    magSize: 24,
    fireRate: 0.145,
    reloadTime: 1.35,
    damage: 22,
    range: 55,
    falloffStart: 20,
    falloffEnd: 46,
    minFalloffMult: 0.5,
    spread: 0.024,
    adsSpread: 0.006,
    pellets: 1,
    recoilPitch: 0.022,
    recoilYaw: 0.008,
    automatic: true,
    color: 0xff5da2,
  },
  torch: {
    id: 'torch',
    name: 'KITCHEN BLOWTORCH',
    shortName: 'TORCH',
    slot: 3,
    keyLabel: '3',
    magSize: 36,
    fireRate: 0.095,
    reloadTime: 1.45,
    damage: 18,
    range: 32,
    falloffStart: 10,
    falloffEnd: 24,
    minFalloffMult: 0.4,
    spread: 0.018,
    adsSpread: 0.005,
    pellets: 1,
    recoilPitch: 0.014,
    recoilYaw: 0.007,
    automatic: true,
    color: 0xffae2b,
  },
  shotgun: {
    id: 'shotgun',
    name: 'FLOUR SIFTER',
    shortName: 'SIFTER',
    slot: 4,
    keyLabel: '4',
    magSize: 6,
    fireRate: 0.68,
    reloadTime: 1.55,
    damage: 17,
    range: 24,
    falloffStart: 7.5,
    falloffEnd: 17,
    minFalloffMult: 0.3,
    spread: 0.088,
    adsSpread: 0.052,
    pellets: 8,
    recoilPitch: 0.11,
    recoilYaw: 0.032,
    automatic: false,
    color: 0xfff3d6,
  },
  waffle: {
    id: 'waffle',
    name: 'WAFFLE IRON SHIELD',
    shortName: 'WAFFLE',
    slot: 5,
    keyLabel: '5',
    magSize: 4,
    fireRate: 0.55,
    reloadTime: 1.1,
    damage: 72,
    range: 3.2,
    falloffStart: 3.2,
    falloffEnd: 3.2,
    minFalloffMult: 1.0,
    spread: 0,
    adsSpread: 0,
    pellets: 1,
    recoilPitch: 0.035,
    recoilYaw: 0.018,
    isMelee: false,
    automatic: false,
    color: 0x2cf4e6,
    altLabel: 'RMB BLOCK / PARRY',
  },
  steam: {
    id: 'steam',
    name: 'ESPRESSO STEAM WAND',
    shortName: 'STEAM WAND',
    slot: 6,
    keyLabel: '6',
    magSize: 40,
    fireRate: 0.085,
    reloadTime: 1.25,
    damage: 14,
    range: 24,
    falloffStart: 9,
    falloffEnd: 20,
    minFalloffMult: 0.38,
    spread: 0.022,
    adsSpread: 0.012,
    pellets: 1,
    recoilPitch: 0.011,
    recoilYaw: 0.006,
    automatic: true,
    color: 0x4ef6ff,
    altLabel: 'RMB STEAM PURGE',
  },
  boomerang: {
    id: 'boomerang',
    name: 'PIE SERVER BOOMERANG',
    shortName: 'PIE SERVER',
    slot: 7,
    keyLabel: '7',
    magSize: 1,
    fireRate: 0.45,
    reloadTime: 0.55,
    damage: 78,
    range: 28,
    falloffStart: 16,
    falloffEnd: 28,
    minFalloffMult: 0.6,
    spread: 0,
    adsSpread: 0,
    pellets: 1,
    recoilPitch: 0.03,
    recoilYaw: 0.015,
    automatic: false,
    color: 0x7b4dff,
    altLabel: '[R] GYRO RECALL',
  },
  mixer: {
    id: 'mixer',
    name: 'RETRO HAND MIXER',
    shortName: 'HAND MIXER',
    slot: 8,
    keyLabel: '8',
    magSize: 42,
    fireRate: 0.08,
    reloadTime: 1.25,
    damage: 16,
    range: 42,
    falloffStart: 14,
    falloffEnd: 32,
    minFalloffMult: 0.44,
    spread: 0.034,
    adsSpread: 0.014,
    pellets: 1,
    recoilPitch: 0.015,
    recoilYaw: 0.01,
    automatic: true,
    color: 0x3ef3ff,
  },
  cookie: {
    id: 'cookie',
    name: 'COOKIE PRESS RAILGUN',
    shortName: 'COOKIE PRESS',
    slot: 9,
    keyLabel: '9',
    magSize: 10,
    fireRate: 0.38,
    reloadTime: 1.4,
    damage: 68,
    range: 85,
    falloffStart: 38,
    falloffEnd: 82,
    minFalloffMult: 0.72,
    spread: 0.004,
    adsSpread: 0.0,
    pellets: 1,
    recoilPitch: 0.048,
    recoilYaw: 0.012,
    automatic: false,
    color: 0xff5da2,
  },
  siphon: {
    id: 'siphon',
    name: 'WHIPPED CREAM SIPHON',
    shortName: 'CREAM SIPHON',
    slot: 10,
    keyLabel: '0',
    magSize: 5,
    fireRate: 0.72,
    reloadTime: 1.5,
    damage: 88,
    range: 45,
    falloffStart: 22,
    falloffEnd: 42,
    minFalloffMult: 0.58,
    spread: 0.01,
    adsSpread: 0.004,
    pellets: 1,
    recoilPitch: 0.075,
    recoilYaw: 0.02,
    automatic: false,
    color: 0x6cf7e8,
  },
  rollingpin: {
    id: 'rollingpin',
    name: 'HEAVY ROLLING PIN',
    shortName: 'ROLLING PIN',
    slot: 11,
    keyLabel: '-',
    magSize: 0,
    fireRate: 0.58,
    reloadTime: 0.85,
    damage: 86,
    range: 3.6,
    falloffStart: 3.6,
    falloffEnd: 3.6,
    minFalloffMult: 1.0,
    spread: 0,
    adsSpread: 0,
    pellets: 1,
    recoilPitch: 0.045,
    recoilYaw: 0.022,
    isMelee: true,
    automatic: false,
    color: 0xa86bff,
    altLabel: 'MAUL • RMB GRAVITY SLAM',
  },
};

export const WEAPONS: Record<WeaponId, WeaponSpec> = WEAPON_SPECS;

/**
 * Destiny-style weapon range damage falloff curve.
 * - Full 1.0x damage up to effective falloffStart (extended 1.22x when ADS + rolled range/Rangefinder multipliers).
 * - Linearly tapers down to spec.minFalloffMult at effective falloffEnd.
 * - Melee weapons always deal 1.0x within melee reach.
 */
export function computeRangeDamageMult(
  spec: Pick<WeaponSpec, 'isMelee' | 'falloffStart' | 'falloffEnd' | 'minFalloffMult'>,
  distMeters: number,
  isAds = false,
  extraRangeMult = 1.0
): number {
  if (spec.isMelee || spec.minFalloffMult >= 0.999) return 1.0;
  const zoomMult = isAds ? 1.22 : 1.0;
  const start = Math.max(0.5, spec.falloffStart * zoomMult * extraRangeMult);
  const end = Math.max(start + 1.0, spec.falloffEnd * zoomMult * extraRangeMult);
  if (distMeters <= start) return 1.0;
  if (distMeters >= end) return spec.minFalloffMult;
  const t = (distMeters - start) / (end - start);
  return 1.0 - t * (1.0 - spec.minFalloffMult);
}
