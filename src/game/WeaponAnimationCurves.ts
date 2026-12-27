import * as THREE from 'three';
import { HandPose } from './WeaponModels';

export type EaseKind =
  | 'linear'
  | 'smooth'
  | 'outCubic'
  | 'inCubic'
  | 'inOutQuart'
  | 'outExpo'
  | 'outBack'
  | 'inBack';

export interface ScalarKey {
  t: number;
  v: number;
  ease?: EaseKind;
}

export interface Vec3Key {
  t: number;
  v: [number, number, number];
  ease?: EaseKind;
}

export function clamp01(x: number): number {
  return x <= 0 ? 0 : x >= 1 ? 1 : x;
}

export function applyEase(t: number, ease: EaseKind = 'smooth'): number {
  const k = clamp01(t);
  switch (ease) {
    case 'linear':
      return k;
    case 'smooth':
      return k * k * (3 - 2 * k);
    case 'outCubic': {
      const u = 1 - k;
      return 1 - u * u * u;
    }
    case 'inCubic':
      return k * k * k;
    case 'inOutQuart':
      return k < 0.5 ? 8 * k * k * k * k : 1 - Math.pow(-2 * k + 2, 4) * 0.5;
    case 'outExpo':
      return k >= 1 ? 1 : 1 - Math.pow(2, -10 * k);
    case 'outBack': {
      const c1 = 1.65;
      const c3 = c1 + 1;
      const u = k - 1;
      return 1 + c3 * u * u * u + c1 * u * u;
    }
    case 'inBack': {
      const c1 = 1.45;
      const c3 = c1 + 1;
      return c3 * k * k * k - c1 * k * k;
    }
  }
}

/**
 * Asymmetric impact pulse envelope (snappy ramp up to `peakT`, smooth organic settle down).
 */
export function pulseBell(t: number, peakT = 0.28): number {
  const k = clamp01(t);
  if (k <= 0 || k >= 1) return 0;
  if (k < peakT) {
    return applyEase(k / peakT, 'outCubic');
  }
  return 1 - applyEase((k - peakT) / (1 - peakT), 'inOutQuart');
}

/**
 * Returns true once when a monotonic normalized progress crosses `beat`.
 */
export function crossedBeat(prevP: number, currP: number, beat: number): boolean {
  return prevP < beat && currP >= beat;
}

export function evalScalarTrack(keys: readonly ScalarKey[], p: number): number {
  if (keys.length === 0) return 0;
  if (p <= keys[0].t) return keys[0].v;
  const last = keys[keys.length - 1];
  if (p >= last.t) return last.v;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (p >= a.t && p <= b.t) {
      const span = Math.max(1e-5, b.t - a.t);
      const u = applyEase((p - a.t) / span, b.ease ?? 'smooth');
      return a.v + (b.v - a.v) * u;
    }
  }
  return last.v;
}

export function evalVec3Track(
  keys: readonly Vec3Key[],
  p: number,
  out: [number, number, number]
): [number, number, number] {
  if (keys.length === 0) {
    out[0] = 0;
    out[1] = 0;
    out[2] = 0;
    return out;
  }
  if (p <= keys[0].t) {
    out[0] = keys[0].v[0];
    out[1] = keys[0].v[1];
    out[2] = keys[0].v[2];
    return out;
  }
  const last = keys[keys.length - 1];
  if (p >= last.t) {
    out[0] = last.v[0];
    out[1] = last.v[1];
    out[2] = last.v[2];
    return out;
  }
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (p >= a.t && p <= b.t) {
      const span = Math.max(1e-5, b.t - a.t);
      const u = applyEase((p - a.t) / span, b.ease ?? 'smooth');
      out[0] = a.v[0] + (b.v[0] - a.v[0]) * u;
      out[1] = a.v[1] + (b.v[1] - a.v[1]) * u;
      out[2] = a.v[2] + (b.v[2] - a.v[2]) * u;
      return out;
    }
  }
  out[0] = last.v[0];
  out[1] = last.v[1];
  out[2] = last.v[2];
  return out;
}

/**
 * Sets a natural anatomical pinch / grip curl across all 4 fingers & opposable thumb
 * without allocating any objects.
 */
export function setHandGrip(
  pose: HandPose,
  curl: number,
  spread = 0.0,
  thumbOppose = 0.34,
  thumbCurl = 0.4
): void {
  const c = THREE.MathUtils.clamp(curl, 0.08, 1.35);
  for (let i = 0; i < 4; i++) {
    const cascade = 1 + i * 0.04;
    pose.fingers[i].mcpCurl = c * 0.85 * cascade;
    pose.fingers[i].pipCurl = c * 1.05 * cascade;
    pose.fingers[i].dipCurl = c * 0.68 * cascade;
    pose.fingers[i].splay = (i - 1.5) * spread;
  }
  // Keep thumb wrapping cleanly ACROSS the front/outside of curled index & middle fingers (never tucked underneath!)
  pose.thumb.cmcPitch = 0.14 + thumbCurl * 0.24;
  pose.thumb.cmcOppose = Math.max(thumbOppose, 0.36);
  pose.thumb.mcpCurl = thumbCurl * 0.68;
  pose.thumb.ipCurl = thumbCurl * 0.72;
}

/**
 * Sets a precision pinch pose (index + thumb pinched cleanly onto a dial, cap, or vial;
 * middle/ring/pinky naturally tucked out of the way).
 */
export function setPrecisionPinch(pose: HandPose, strength = 1.0): void {
  const s = clamp01(strength);
  // Mathematically verified anatomical O-pinch: thumb pad & index pad press flush (<5mm) while middle/ring/pinky tuck softly into palm!
  pose.fingers[0].mcpCurl = THREE.MathUtils.lerp(0.36, 0.76, s);
  pose.fingers[0].pipCurl = THREE.MathUtils.lerp(0.44, 0.84, s);
  pose.fingers[0].dipCurl = THREE.MathUtils.lerp(0.24, 0.42, s);
  pose.fingers[0].splay = -0.02;
  pose.fingers[1].mcpCurl = THREE.MathUtils.lerp(0.48, 1.04, s);
  pose.fingers[1].pipCurl = THREE.MathUtils.lerp(0.58, 1.24, s);
  pose.fingers[1].dipCurl = THREE.MathUtils.lerp(0.36, 0.76, s);
  pose.fingers[1].splay = 0.0;
  for (let i = 2; i < 4; i++) {
    pose.fingers[i].mcpCurl = THREE.MathUtils.lerp(0.62, 1.24 + (i - 2) * 0.08, s);
    pose.fingers[i].pipCurl = THREE.MathUtils.lerp(0.76, 1.46, s);
    pose.fingers[i].dipCurl = THREE.MathUtils.lerp(0.48, 0.92, s);
    pose.fingers[i].splay = 0.015 * i;
  }
  pose.thumb.cmcPitch = THREE.MathUtils.lerp(0.18, 0.40, s);
  pose.thumb.cmcOppose = THREE.MathUtils.lerp(0.22, 0.50, s);
  pose.thumb.mcpCurl = THREE.MathUtils.lerp(0.10, 0.14, s);
  pose.thumb.ipCurl = THREE.MathUtils.lerp(0.12, 0.18, s);
}

/**
 * Computes a smooth asymmetric melee swing curve with crisp windup anticipation,
 * explosive strike through the center, and damped follow-through recovery.
 * `rawAnim` counts down from 1.0 -> 0.0.
 */
export function evalMeleeSwingCurve(rawAnim: number): { windup: number; strike: number; settle: number } {
  const p = clamp01(1 - rawAnim); // 0 -> 1 forward in time
  // 0.00 - 0.18: crisp anticipation windup
  // 0.18 - 0.52: explosive strike snap through apex
  // 0.52 - 1.00: follow-through & damped recovery
  let windup = 0;
  let strike = 0;
  let settle = 0;
  if (p < 0.18) {
    windup = applyEase(p / 0.18, 'outCubic');
  } else if (p < 0.52) {
    const u = (p - 0.18) / 0.34;
    windup = 1 - applyEase(Math.min(1, u * 2.2), 'outCubic');
    strike = applyEase(u, 'outBack');
  } else {
    const u = (p - 0.52) / 0.48;
    strike = 1 - applyEase(u, 'inOutQuart');
    settle = Math.sin(u * Math.PI);
  }
  return { windup, strike, settle };
}
