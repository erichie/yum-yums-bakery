import * as THREE from 'three';
import { createSkinnedChefHand, prewarmSkinnedChefHandTextures } from './SkinnedChefHand';
import type { ChefHandRig } from './WeaponModels';

export function prewarmSculptedHandTextures(renderer: THREE.WebGLRenderer): void {
  prewarmSkinnedChefHandTextures(renderer);
}

export interface BareChefHandsRig {
  root: THREE.Group;
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  leftHandRig: ChefHandRig;
  rightHandRig: ChefHandRig;
  leftBasePos: THREE.Vector3;
  rightBasePos: THREE.Vector3;
  leftBaseRot: THREE.Euler;
  rightBaseRot: THREE.Euler;
}

/**
 * Builds the Act 1 Bakery seamless skinned anatomical chef hands pair
 * sharing the exact same 17-bone SkinnedChefHand mesh, 1024x1024 dorsal/palmar atlas,
 * and draped double-piped chef coat sleeves as all 11 retrofitted weapons.
 */
export function createSeamlessBareChefHandsRig(): BareChefHandsRig {
  const root = new THREE.Group();

  const leftHandRig = createSkinnedChefHand('left');
  const leftHand = leftHandRig.root;
  leftHandRig.forearmPivot.rotation.set(-0.22, -0.14, 0);
  const leftBasePos = new THREE.Vector3(-0.168, -0.146, -0.258);
  const leftBaseRot = new THREE.Euler(0.04, -0.40, 0.28, 'XYZ');
  leftHand.position.copy(leftBasePos);
  leftHand.rotation.copy(leftBaseRot);
  leftHand.scale.setScalar(1.08);

  const rightHandRig = createSkinnedChefHand('right');
  const rightHand = rightHandRig.root;
  rightHandRig.forearmPivot.rotation.set(-0.22, 0.14, 0);
  const rightBasePos = new THREE.Vector3(0.170, -0.148, -0.258);
  const rightBaseRot = new THREE.Euler(0.03, 0.40, -0.28, 'XYZ');
  rightHand.position.copy(rightBasePos);
  rightHand.rotation.copy(rightBaseRot);
  rightHand.scale.setScalar(1.08);

  root.add(leftHand, rightHand);
  return {
    root,
    leftHand,
    rightHand,
    leftHandRig,
    rightHandRig,
    leftBasePos,
    rightBasePos,
    leftBaseRot,
    rightBaseRot,
  };
}

export function createSeamlessBareChefHands(): THREE.Group {
  return createSeamlessBareChefHandsRig().root;
}

