import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { createStylizedMaterial, addInkOutline, ProceduralTextures } from '../engine/SpiderVerseShader';
import { ProceduralPBR } from '../engine/ProceduralPBR';
import { createWaterCausticsMaterial } from '../engine/CausticsShader';
import { PhysicsWorld } from '../engine/PhysicsWorld';
import { Interactable } from './BakeryPrologue';
import { WeaponId } from './WeaponSystem';
import { RECIPE_PAGES } from './NarrativeData';
import { ModelFactory } from './ModelFactory';

export interface WorldBubbleAnchor {
  id: string;
  position: THREE.Vector3;
  text: string;
  active: boolean;
}

export interface ShipPickup {
  id: string;
  kind: 'weapon' | 'page' | 'medkit';
  weaponId?: WeaponId;
  pageId?: number;
  mesh: THREE.Group;
  position: THREE.Vector3;
  collected: boolean;
}

export interface AlienShipCallbacks {
  onPickupWeapon: (id: WeaponId) => void;
  onPickupPage: (pageId: number) => void;
  onPickupMedkit: () => void;
  onCellBreakout: () => void;
  onBridgeDoorOpen: () => void;
  onEscapeShip: () => void;
  onSubtitle: (speaker: string, text: string, duration?: number) => void;
  onToast: (msg: string) => void;
}

/**
 * ACT 2-4: ALIEN MOTHERSHIP "M.V. EPICUREAN"
 * Interconnected 4-Wing Sci-Fi Horror Spaceship in Spider-Verse Cel-Halftone Lighting:
 *  1. Holding Bay & Detention Deck (z: +3 to -20) — Cell breakout, recover Chef Knife & Page #1
 *  2. Central Atrium Hub (x: -10..10, z: -20..-42) — Sky-dome space view, wing navigation
 *  3. West Wing: Alien Mess Hall & Test Kitchen (x: -10..-38) — Comedic Stand Mixer / Rolling Pin scenes, Frosting Gun, Pages #2 & #3
 *  4. East Wing: Hydroponics & Cryo Storage (x: +10..+40) — Multi-level Destiny double-jump/glide catwalks, Torch & Flour Shotgun, Pages #4, #5 & #6
 *  5. North Wing: The Grand Galley Bridge (z: -44..-80) — Giant ringed planet viewport, Overlord Gordon-X9 Boss Arena, Page #7 & Escape Pod!
 */
export class AlienShipBuilder {
  public group = new THREE.Group();
  public interactables: Interactable[] = [];
  public pickups: ShipPickup[] = [];
  public bubbles: WorldBubbleAnchor[] = [];
  public flickeringLights: { light: THREE.PointLight; baseIntensity: number; speed: number; phase: number }[] = [];
  public jumpPads: { position: THREE.Vector3; boostY: number }[] = [];

  private cellBarrierMesh!: THREE.Mesh;
  private bridgeDoorMesh!: THREE.Mesh;
  public cellBroken = false;
  public bridgeDoorOpen = false;
  public bossTriggered = false;
  public escapeUnlocked = false;
  private spinProps: THREE.Object3D[] = [];
  private animatedShaderMats: THREE.ShaderMaterial[] = [];
  private planetMesh!: THREE.Group;
  private physics!: PhysicsWorld;
  private callbacks: AlienShipCallbacks;

  constructor(callbacks: AlienShipCallbacks) {
    this.callbacks = callbacks;
  }

  public build(scene: THREE.Scene, physics: PhysicsWorld): void {
    this.physics = physics;
    this.group.clear();
    this.interactables = [];
    this.pickups = [];
    this.bubbles = [];
    this.flickeringLights = [];
    this.jumpPads = [];
    this.spinProps = [];
    this.animatedShaderMats = [];
    this.cellBroken = false;
    this.bridgeDoorOpen = false;
    this.bossTriggered = false;
    this.escapeUnlocked = false;

    // Full Procedural Noise + Tangent-Space Normal Map + Paired Roughness Map + Crevice AO!
    const hullPbr = ProceduralPBR.alienHull(4, 2);
    const hullMat = createStylizedMaterial({
      map: hullPbr.map,
      normalMap: hullPbr.normalMap,
      normalScale: 1.35,
      roughnessMap: hullPbr.roughnessMap,
      metalness: 0.48,
      rimColor: 0x2cf4e6,
      rimStrength: 0.52,
    });
    const floorPbr = ProceduralPBR.alienFloor(6, 6);
    const floorMat = createStylizedMaterial({
      map: floorPbr.map,
      normalMap: floorPbr.normalMap,
      normalScale: 1.25,
      roughnessMap: floorPbr.roughnessMap,
      metalness: 0.42,
      rimColor: 0x7b4dff,
      rimStrength: 0.36,
    });
    const darkMetalMat = createStylizedMaterial({
      color: 0x232744,
      roughness: 0.38,
      metalness: 0.62,
      rimColor: 0xff5da2,
      rimStrength: 0.52,
    });
    const hazardMat = createStylizedMaterial({
      map: ProceduralTextures.hazardStripe(4, 1),
      roughness: 0.5,
      rimColor: 0xffae2b,
    });
    const cryoMat = createStylizedMaterial({
      color: 0x254866,
      roughness: 0.25,
      metalness: 0.2,
      rimColor: 0x6cf7ff,
      rimStrength: 0.6,
    });

    const addBox = (
      x: number,
      y: number,
      z: number,
      sx: number,
      sy: number,
      sz: number,
      mat: THREE.Material,
      solid = true,
      tag?: string
    ): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
      if (solid) physics.addStaticBox(x, y, z, sx, sy, sz, tag);
      return m;
    };

    const addLight = (
      x: number,
      y: number,
      z: number,
      color: number,
      intensity: number,
      distance: number,
      flicker = false
    ) => {
      // Grounded Prey/Dead Space sci-fi falloff (decay = 1.35) — moody yet crisp & readable
      const scaledIntensity = intensity * 2.65;
      const pt = new THREE.PointLight(color, scaledIntensity, distance * 1.35, 1.35);
      pt.position.set(x, y, z);
      this.group.add(pt);
      if (flicker) {
        this.flickeringLights.push({
          light: pt,
          baseIntensity: scaledIntensity,
          speed: 9 + Math.random() * 14,
          phase: Math.random() * 10,
        });
      }
      // Visible glowing fixture strip
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.1, 0.32),
        new THREE.MeshBasicMaterial({ color })
      );
      strip.position.set(x, y + 0.12, z);
      this.group.add(strip);
    };

    const addSign = (x: number, y: number, z: number, ry: number, title: string, sub: string, accent: string) => {
      const s = new THREE.Mesh(
        new THREE.PlaneGeometry(2.6, 1.25),
        new THREE.MeshBasicMaterial({ map: ProceduralTextures.alienSign(title, sub, accent) })
      );
      s.position.set(x, y, z);
      s.rotation.y = ry;
      this.group.add(s);
    };

    // --- GLOBAL SPACE BACKDROP & LIGHTING ---
    // Moody Prey/Dead Space sci-fi palette with Soft Directional Shadows (2048x2048 PCFSoftShadowMap!)
    const hemi = new THREE.HemisphereLight(0x5b6cb8, 0x1c1236, 0.65);
    this.group.add(hemi);
    const rimDir = new THREE.DirectionalLight(0x9be2ff, 1.15);
    rimDir.position.set(18, 28, -14);
    rimDir.target.position.set(0, 0, -42);
    rimDir.castShadow = true;
    rimDir.shadow.mapSize.set(2048, 2048);
    rimDir.shadow.camera.near = 2;
    rimDir.shadow.camera.far = 115;
    rimDir.shadow.camera.left = -46;
    rimDir.shadow.camera.right = 46;
    rimDir.shadow.camera.top = 48;
    rimDir.shadow.camera.bottom = -48;
    rimDir.shadow.bias = -0.0006;
    rimDir.shadow.normalBias = 0.04;
    rimDir.shadow.radius = 3.2;
    this.group.add(rimDir, rimDir.target);
    this.buildSpaceBackdrop();

    // Floating Zero-G Spores / Dust Motes across the entire Mothership
    const shipParticles = ModelFactory.createAmbientParticles(
      340,
      new THREE.Vector3(-40, 0.6, -80),
      new THREE.Vector3(40, 9.0, 4),
      [0x2cf4e6, 0xff5da2, 0xffae2b, 0x7dff5b],
      0.11
    );
    this.group.add(shipParticles);

    // =========================================================================
    // WING 1: HOLDING CELL & DETENTION CORRIDOR (x: -5..5, z: +4..-20)
    // =========================================================================
    addBox(0, -0.25, -8, 12, 0.5, 25, floorMat, true);
    addBox(0, 4.4, -8, 12, 0.5, 25, darkMetalMat, true);
    addBox(-6, 2.1, -8, 0.6, 4.6, 25, hullMat, true);
    addBox(6, 2.1, -8, 0.6, 4.6, 25, hullMat, true);
    addBox(0, 2.1, 4.2, 12, 4.6, 0.6, hullMat, true);

    // Holding Cell Force-Field Barrier at z = -2.6 (sleek clear energy glass + neon laser bars so you see straight down the detention corridor!)
    const barrierMat = new THREE.MeshStandardMaterial({
      color: 0x2cf4e6,
      emissive: 0x16808a,
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.11,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.cellBarrierMesh = addBox(0, 2.0, -2.6, 11.4, 4.0, 0.16, barrierMat, true, 'cell_barrier');
    for (let bx = -4.2; bx <= 4.2; bx += 1.4) {
      const laserBar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.032, 4.0, 8),
        new THREE.MeshBasicMaterial({ color: 0x2cf4e6, transparent: true, opacity: 0.65 })
      );
      laserBar.position.set(bx, 0, 0);
      this.cellBarrierMesh.add(laserBar);
    }

    // Cell Power Terminal just inside cell edge (press E to short-circuit & break out!)
    const cellPanel = addBox(2.2, 1.35, -2.1, 0.55, 0.9, 0.35, hazardMat, true);
    const sparkLight = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.28, 0.38),
      new THREE.MeshBasicMaterial({ color: 0xff2e55 })
    );
    sparkLight.position.set(2.2, 1.55, -2.1);
    this.group.add(sparkLight);
    addInkOutline(cellPanel, 1.04);

    this.interactables.push({
      id: 'cell_override',
      label: 'Overload Flickering Cell Force-Field',
      position: new THREE.Vector3(2.2, 1.4, -2.1),
      radius: 2.8,
      active: true,
      onInteract: () => this.openHoldingCell(),
    });

    // Evidence Cart outside cell with your CHEF KNIFE SWORD & Recipe Page #1!
    addBox(-2.2, 0.5, -5.8, 1.6, 1.0, 1.0, darkMetalMat, true);
    this.spawnWeaponPickup('knife', new THREE.Vector3(-2.2, 1.35, -5.8));
    this.spawnPagePickup(1, new THREE.Vector3(2.6, 1.2, -11.5));

    // Spilled Flour Trail & Pink Frosting Splatter leading toward Atrium!
    for (let i = 0; i < 6; i++) {
      const flour = new THREE.Mesh(
        new THREE.CircleGeometry(0.45 + (i % 3) * 0.2, 10),
        new THREE.MeshBasicMaterial({ color: 0xfff3d6, transparent: true, opacity: 0.55 })
      );
      flour.rotation.x = -Math.PI / 2;
      flour.position.set(Math.sin(i) * 1.4, 0.02, -6 - i * 2.3);
      this.group.add(flour);
    }

    // Detention corridor arches, security console, volumetric light shafts & moody flickering lights
    for (const az of [-5.2, -10.5, -15.8]) {
      const arch = ModelFactory.createSciFiCorridorArch(11.6, 4.3, az === -10.5 ? 0xff5da2 : 0x2cf4e6);
      arch.position.set(0, 0, az);
      this.group.add(arch);
    }
    const detConsole = ModelFactory.createSciFiConsole('CELL-04 LOCK', '#2cf4e6');
    detConsole.position.set(4.5, 0, -6.2);
    detConsole.rotation.y = -Math.PI / 2;
    this.group.add(detConsole);

    const cellShaft = ModelFactory.createVolumetricShaft(0.9, 2.2, 4.2, 0x2cf4e6, 0.14);
    cellShaft.position.set(0, 2.1, 0.5);
    this.group.add(cellShaft);
    if (cellShaft.userData.animatedShaderMat) this.animatedShaderMats.push(cellShaft.userData.animatedShaderMat);

    // Shimmering Cryo Condensation Water Puddle with Animated Voronoi Caustics right in Detention Corridor!
    const cryoPuddleMat = createWaterCausticsMaterial({
      baseColor: 0x0b2a3d,
      causticColor: 0x4ef6ff,
      opacity: 0.45,
      scale: 5.5,
      speed: 0.9,
    });
    const cryoPuddle = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 6.2), cryoPuddleMat);
    cryoPuddle.rotation.x = -Math.PI / 2;
    cryoPuddle.position.set(0.2, 0.025, -8.8);
    this.group.add(cryoPuddle);
    this.animatedShaderMats.push(cryoPuddleMat);

    addBox(2.8, 0.65, -13.5, 1.8, 1.3, 1.6, darkMetalMat, true);
    addBox(-2.6, 0.65, -16.5, 1.8, 1.3, 1.6, hazardMat, true);
    addLight(0, 3.8, 0.5, 0x2cf4e6, 3.2, 14, false);
    addLight(0, 3.8, -8.0, 0xff5da2, 2.8, 16, true);
    addLight(0, 3.8, -15.5, 0xffae2b, 3.2, 16, true);
    addSign(0, 3.3, -19.5, 0, 'CENTRAL ATRIUM', 'M.V. EPICUREAN DECK 4', '#2cf4e6');

    // =========================================================================
    // CENTRAL ATRIUM HUB (x: -11..11, z: -20..-44)
    // =========================================================================
    addBox(0, -0.25, -32, 22, 0.5, 24, floorMat, true);
    // High vaulted ceiling with skylight glass looking into space!
    addBox(-7.5, 8.2, -32, 7, 0.5, 24, darkMetalMat, true);
    addBox(7.5, 8.2, -32, 7, 0.5, 24, darkMetalMat, true);
    // South wall flanks around Detention doorway
    addBox(-8.2, 4.0, -20, 5.6, 8.0, 0.6, hullMat, true);
    addBox(8.2, 4.0, -20, 5.6, 8.0, 0.6, hullMat, true);
    // West wall flanks around Mess Hall doorway (z: -28..-36 open)
    addBox(-11, 4.0, -23.5, 0.6, 8.0, 7, hullMat, true);
    addBox(-11, 4.0, -40.5, 0.6, 8.0, 7, hullMat, true);
    // East wall flanks around Hydroponics doorway (z: -28..-36 open)
    addBox(11, 4.0, -23.5, 0.6, 8.0, 7, hullMat, true);
    addBox(11, 4.0, -40.5, 0.6, 8.0, 7, hullMat, true);
    // North wall flanks around Grand Bridge Blast Door (x: -4..4)
    addBox(-7.5, 4.0, -44, 7, 8.0, 0.8, hullMat, true);
    addBox(7.5, 4.0, -44, 7, 8.0, 0.8, hullMat, true);

    // Center Monument Hologram (rotating glowing croissant/donut alien shrine!)
    const plinth = addBox(0, 0.55, -32, 3.2, 1.1, 3.2, darkMetalMat, true);
    addInkOutline(plinth, 1.03);
    const holoDonut = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.36, 14, 24),
      createStylizedMaterial({
        color: 0xff5da2,
        emissive: 0xff5da2,
        emissiveIntensity: 0.75,
        rimColor: 0x2cf4e6,
      })
    );
    holoDonut.position.set(0, 2.4, -32);
    addInkOutline(holoDonut, 1.04);
    this.group.add(holoDonut);
    this.spinProps.push(holoDonut);

    // Bridge Blast Door at z = -44
    this.bridgeDoorMesh = addBox(0, 2.5, -44, 8.0, 5.0, 0.6, hazardMat, true, 'bridge_door');
    this.interactables.push({
      id: 'bridge_console',
      label: 'Unlock Grand Galley Bridge (Requires 4+ Recipe Pages)',
      position: new THREE.Vector3(3.4, 1.4, -42.6),
      radius: 3.0,
      active: true,
      onInteract: () => this.callbacks.onBridgeDoorOpen(),
    });
    addBox(3.4, 0.9, -42.9, 0.9, 1.8, 0.6, darkMetalMat, true);

    addSign(-10.5, 4.5, -32, Math.PI / 2, 'MESS HALL', '← TEST KITCHEN & MIXER', '#ff5da2');
    addSign(10.5, 4.5, -32, -Math.PI / 2, 'HYDROPONICS', 'CRYO STORAGE & CATWALKS →', '#7dff5b');
    addSign(0, 5.8, -43.4, 0, 'GRAND GALLEY BRIDGE', 'EXECUTIVE OVERLORD GORDON-X9', '#ffae2b');

    addLight(0, 6.2, -32, 0x7b4dff, 4.8, 28, false);
    addLight(-7, 5.2, -32, 0xff5da2, 3.4, 18, false);
    addLight(7, 5.2, -32, 0x7dff5b, 3.4, 18, false);
    addLight(0, 4.5, -41, 0xffae2b, 3.4, 16, true);

    // Atrium Volumetric Skylight Beam + Holo Consoles + Polished Planar Mirror Deck Ring!
    const atriumShaft = ModelFactory.createVolumetricShaft(2.2, 4.6, 8.2, 0x7b4dff, 0.14);
    atriumShaft.position.set(0, 4.1, -32);
    this.group.add(atriumShaft);
    if (atriumShaft.userData.animatedShaderMat) this.animatedShaderMats.push(atriumShaft.userData.animatedShaderMat);
    const bridgeTerm = ModelFactory.createSciFiConsole('BRIDGE SEAL', '#ffae2b');
    bridgeTerm.position.set(3.4, 0, -42.5);
    this.group.add(bridgeTerm);

    const atriumReflector = new Reflector(new THREE.CircleGeometry(6.2, 32), {
      clipBias: 0.003,
      textureWidth: 512,
      textureHeight: 512,
      color: 0x4c4875,
    });
    atriumReflector.rotation.x = -Math.PI / 2;
    atriumReflector.position.set(0, 0.012, -32);
    this.group.add(atriumReflector);

    // Medkit in Atrium
    this.spawnMedkit(new THREE.Vector3(-4.5, 0.7, -24));

    // =========================================================================
    // WING 2 (WEST): ALIEN MESS HALL & TEST KITCHEN (x: -11..-39, z: -22..-44)
    // =========================================================================
    addBox(-25, -0.25, -33, 28, 0.5, 22, floorMat, true);
    addBox(-25, 5.8, -33, 28, 0.5, 22, darkMetalMat, true);
    addBox(-25, 2.8, -22, 28, 6.0, 0.6, hullMat, true);
    addBox(-25, 2.8, -44, 28, 6.0, 0.6, hullMat, true);
    addBox(-39, 2.8, -33, 0.6, 6.0, 22, hullMat, true);

    // Mess Hall Banquet Tables + Cover Benches
    addBox(-19, 0.55, -28, 5.5, 1.1, 1.8, darkMetalMat, true);
    addBox(-19, 0.55, -38, 5.5, 1.1, 1.8, darkMetalMat, true);

    // COMEDY VIGNETTE #1: Runaway Sculpted Stand Mixer spinning wildly at Speed 10!
    const mixerTable = addBox(-31, 0.55, -33, 3.4, 1.1, 2.4, darkMetalMat, true);
    addInkOutline(mixerTable, 1.02);
    const chaoticMixer = ModelFactory.createDetailedStandMixer(true);
    chaoticMixer.position.set(-31, 1.12, -33);
    this.group.add(chaoticMixer);
    this.spinProps.push(chaoticMixer);
    this.bubbles.push({
      id: 'bubble_mixer',
      position: new THREE.Vector3(-31, 3.1, -33),
      text: '🛸 "IT’S AT SPEED 10! MY TENTACLE IS STUCK IN THE DOUGH HOOK!"',
      active: true,
    });

    // COMEDY VIGNETTE #2: Alien Staring Through Rolling Pin Like Binoculars + Oven Mitt Pedestal
    addBox(-25, 0.55, -25.5, 2.4, 1.1, 1.4, darkMetalMat, true);
    const rollingPin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 0.9, 12),
      createStylizedMaterial({ color: 0xc98849, rimColor: 0xffae2b })
    );
    rollingPin.rotation.z = Math.PI / 2;
    rollingPin.position.set(-25, 1.28, -25.5);
    addInkOutline(rollingPin, 1.06);
    this.group.add(rollingPin);
    this.bubbles.push({
      id: 'bubble_rollingpin',
      position: new THREE.Vector3(-25, 2.7, -25.5),
      text: '🛸 "BROKEN EARTH TELESCOPE! EVERYTHING LOOKS LIKE WOOD!"',
      active: true,
    });

    // COMEDY VIGNETTE #3: Glowing Plasma Rock Inside Stolen Bakery Microwave
    addBox(-35, 0.55, -39, 2.4, 1.1, 1.6, darkMetalMat, true);
    const micro = addBox(-35, 1.45, -39, 1.0, 0.65, 0.7, createStylizedMaterial({ color: 0xe6e6f0, rimColor: 0x7dff5b }), false);
    addInkOutline(micro, 1.04);
    const microWindow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.55, 0.36),
      new THREE.MeshBasicMaterial({ color: 0x7dff5b })
    );
    microWindow.position.set(-34.48, 1.45, -39);
    microWindow.rotation.y = Math.PI / 2;
    this.group.add(microWindow);

    // FROSTING CANNON MK-IV Pedestal + Recipe Pages #2 & #3!
    addBox(-23, 0.55, -33, 1.6, 1.1, 1.6, hazardMat, true);
    this.spawnWeaponPickup('frosting', new THREE.Vector3(-23, 1.65, -33));
    this.spawnPagePickup(2, new THREE.Vector3(-19, 1.55, -28));
    this.spawnPagePickup(3, new THREE.Vector3(-36, 1.55, -26));
    this.spawnMedkit(new THREE.Vector3(-36, 0.7, -33));

    // Mess Hall Sci-Fi Arches, Culinary Research Console, & Overhead Spotlight on Chaotic Mixer!
    for (const mx of [-16, -26, -35]) {
      const mArch = ModelFactory.createSciFiCorridorArch(21.4, 5.7, mx === -26 ? 0xff5da2 : 0x2cf4e6);
      mArch.rotation.y = Math.PI / 2;
      mArch.position.set(mx, 0, -33);
      this.group.add(mArch);
    }
    const messConsole = ModelFactory.createSciFiConsole('MIXER LAB', '#ff5da2');
    messConsole.position.set(-29, 0, -23.5);
    this.group.add(messConsole);
    const mixerShaft = ModelFactory.createVolumetricShaft(1.2, 2.6, 5.6, 0xff5da2, 0.14);
    mixerShaft.position.set(-31, 2.8, -33);
    this.group.add(mixerShaft);
    if (mixerShaft.userData.animatedShaderMat) this.animatedShaderMats.push(mixerShaft.userData.animatedShaderMat);

    addLight(-18, 5.1, -33, 0xff5da2, 4.2, 24, false);
    addLight(-30, 5.1, -28, 0x2cf4e6, 3.8, 22, true);
    addLight(-32, 5.1, -38, 0x7dff5b, 4.0, 22, false);

    // =========================================================================
    // WING 3 (EAST): HYDROPONICS & CRYO STORAGE (x: +11..+41, z: -20..-46)
    // Built for Destiny Double-Jump / Glide / Mantle Verticality!
    // =========================================================================
    addBox(26, -0.25, -33, 30, 0.5, 26, floorMat, true);
    addBox(26, 9.4, -33, 30, 0.5, 26, darkMetalMat, true);
    addBox(26, 4.6, -20, 30, 9.6, 0.6, hullMat, true);
    addBox(26, 4.6, -46, 30, 9.6, 0.6, hullMat, true);
    addBox(41, 4.6, -33, 0.6, 9.6, 26, cryoMat, true);

    // Bioluminescent Alien Spice Vats (Subsurface Scattering organic glow!)
    for (const [vx, vz] of [
      [18, -26],
      [18, -39],
      [28, -26],
      [28, -39],
    ]) {
      const vatBase = addBox(vx, 0.6, vz, 2.2, 1.2, 2.2, darkMetalMat, true);
      addInkOutline(vatBase, 1.03);
      const pod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.78, 0.78, 2.8, 16),
        createStylizedMaterial({
          color: 0x39ff9c,
          emissive: 0x16b874,
          emissiveIntensity: 0.65,
          transparent: true,
          opacity: 0.78,
          rimColor: 0x2cf4e6,
          sssColor: 0x7dff9a,
          sssStrength: 0.55,
        })
      );
      pod.position.set(vx, 2.5, vz);
      this.group.add(pod);
    }

    // HYDROPONICS BIOLUMINESCENT WATER BASIN: Real-Time Planar Reflection + Animated Voronoi Water Caustics!
    const hydroReflector = new Reflector(new THREE.PlaneGeometry(18, 18), {
      clipBias: 0.003,
      textureWidth: 512,
      textureHeight: 512,
      color: 0x2f6b66,
    });
    hydroReflector.rotation.x = -Math.PI / 2;
    hydroReflector.position.set(24, 0.012, -33);
    this.group.add(hydroReflector);

    const hydroCausticsMat = createWaterCausticsMaterial({
      baseColor: 0x0a383a,
      causticColor: 0x6dffcf,
      opacity: 0.36,
      scale: 8.0,
      speed: 1.05,
    });
    const hydroWater = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), hydroCausticsMat);
    hydroWater.rotation.x = -Math.PI / 2;
    hydroWater.position.set(24, 0.032, -33);
    this.group.add(hydroWater);
    this.animatedShaderMats.push(hydroCausticsMat);

    // Projected Dancing Water Caustics shimmering up the lower Hydroponics walls!
    const wallCausticMat = createWaterCausticsMaterial({
      baseColor: 0x000000,
      causticColor: 0x4ef6c8,
      opacity: 0.24,
      scale: 6.5,
      speed: 0.95,
      additive: true,
    });
    const wallCausticN = new THREE.Mesh(new THREE.PlaneGeometry(18, 3.6), wallCausticMat);
    wallCausticN.position.set(24, 1.8, -45.55);
    const wallCausticS = new THREE.Mesh(new THREE.PlaneGeometry(18, 3.6), wallCausticMat);
    wallCausticS.rotation.y = Math.PI;
    wallCausticS.position.set(24, 1.8, -20.45);
    this.group.add(wallCausticN, wallCausticS);
    this.animatedShaderMats.push(wallCausticMat);

    // Multi-Level Catwalks + Mantle Crates + Anti-Grav Jump Pad!
    addBox(22, 1.4, -32.5, 2.4, 2.8, 2.4, hazardMat, true); // Mantle-able stepping crate
    // Jump Pad at (24, 0.1, -33)
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.3, 1.5, 0.25, 16),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    pad.position.set(24, 0.12, -33);
    this.group.add(pad);
    this.jumpPads.push({ position: new THREE.Vector3(24, 0.2, -33), boostY: 14.5 });

    // Elevated Catwalk Deck (y = 3.8) spanning Hydroponics & Cryo Armory!
    addBox(34, 3.8, -33, 11, 0.45, 18, cryoMat, true);
    addBox(24, 3.8, -23.5, 11, 0.45, 4.2, darkMetalMat, true);
    addBox(24, 3.8, -42.5, 11, 0.45, 4.2, darkMetalMat, true);

    // COMEDY VIGNETTE #4: Alien trying to frost a giant glowing alien cactus in Cryo Bay
    const cactus = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.45, 1.4, 6, 12),
      createStylizedMaterial({ color: 0x52ff78, emissive: 0x1e6633, emissiveIntensity: 0.4, rimColor: 0xff5da2 })
    );
    cactus.position.set(37, 5.2, -39);
    addInkOutline(cactus, 1.04);
    this.group.add(cactus);
    this.bubbles.push({
      id: 'bubble_cactus',
      position: new THREE.Vector3(37, 6.8, -39),
      text: '🛸 "I PIPED ICING ON THE VENOM-CACTUS! WHY IS IT HISSING?!"',
      active: true,
    });

    // Weapons & Recipe Pages in Wing 3:
    // Crème Brûlée Torch (lower floor pedestal)
    addBox(20, 0.55, -33, 1.5, 1.1, 1.5, hazardMat, true);
    this.spawnWeaponPickup('torch', new THREE.Vector3(20, 1.6, -33));
    // Flour-Blast Shotgun (Upper Cryo Catwalk!)
    addBox(36, 4.5, -33, 1.6, 1.0, 1.6, hazardMat, true);
    this.spawnWeaponPickup('shotgun', new THREE.Vector3(36, 5.5, -33));

    // Pages #4 (Lower Hydroponics), #5 (North Catwalk), #6 (Upper Cryo Storage)
    this.spawnPagePickup(4, new THREE.Vector3(29, 1.3, -23));
    this.spawnPagePickup(5, new THREE.Vector3(22, 4.9, -42.5));
    this.spawnPagePickup(6, new THREE.Vector3(36, 5.1, -26));
    this.spawnMedkit(new THREE.Vector3(32, 0.7, -33));
    this.spawnMedkit(new THREE.Vector3(34, 4.5, -38));

    // Hydroponics Arches, Cryo Terminal, & Emerald Volumetric Grow-Light Shafts!
    for (const hx of [16, 26, 36]) {
      const hArch = ModelFactory.createSciFiCorridorArch(25.4, 9.2, hx === 36 ? 0x2cf4e6 : 0x7dff5b);
      hArch.rotation.y = Math.PI / 2;
      hArch.position.set(hx, 0, -33);
      this.group.add(hArch);
    }
    const hydroConsole = ModelFactory.createSciFiConsole('CRYO VAULT', '#7dff5b');
    hydroConsole.position.set(34, 4.0, -40.5);
    hydroConsole.rotation.y = Math.PI;
    this.group.add(hydroConsole);
    const padShaft = ModelFactory.createVolumetricShaft(1.1, 1.8, 9.0, 0x2cf4e6, 0.14);
    padShaft.position.set(24, 4.5, -33);
    this.group.add(padShaft);
    if (padShaft.userData.animatedShaderMat) this.animatedShaderMats.push(padShaft.userData.animatedShaderMat);

    addLight(19, 7.6, -33, 0x7dff5b, 4.6, 26, false);
    addLight(34, 7.8, -33, 0x2cf4e6, 4.8, 28, false);
    addLight(28, 7.2, -41, 0xffae2b, 3.6, 22, true);

    // =========================================================================
    // WING 4 (NORTH): THE GRAND GALLEY BRIDGE — BOSS ARENA (x: -17..17, z: -44..-82)
    // =========================================================================
    addBox(0, -0.25, -63, 34, 0.5, 38, floorMat, true);
    addBox(0, 11.2, -63, 34, 0.5, 38, darkMetalMat, true);
    addBox(-17, 5.5, -63, 0.7, 11.4, 38, hullMat, true);
    addBox(17, 5.5, -63, 0.7, 11.4, 38, hullMat, true);

    // Giant Panoramic Front Bridge Viewport looking straight out at the Ringed Gas Giant!
    const bridgeGlass = new THREE.MeshStandardMaterial({
      color: 0x3ec6ff,
      transparent: true,
      opacity: 0.14,
      roughness: 0.08,
    });
    addBox(0, 5.5, -82, 34, 11, 0.4, bridgeGlass, true);

    // Tactical Destiny Cover Pillars & Side Jump Balconies in Boss Arena
    for (const [px, pz] of [
      [-8, -55],
      [8, -55],
      [-8, -69],
      [8, -69],
    ]) {
      const pil = addBox(px, 2.2, pz, 2.2, 4.4, 2.2, darkMetalMat, true);
      addInkOutline(pil, 1.02);
    }

    // Elevated Executive Chef Dais
    addBox(0, 0.45, -74, 10, 0.9, 6, hazardMat, true);

    // Escape Drop-Shuttle Bay at far back-right corner (activates after Boss defeat!)
    const podMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(1.5, 2.2, 8, 16),
      createStylizedMaterial({
        color: 0xfff3d6,
        emissive: 0x2cf4e6,
        emissiveIntensity: 0.35,
        rimColor: 0xffae2b,
      })
    );
    podMesh.position.set(12.5, 2.3, -76);
    addInkOutline(podMesh, 1.03);
    this.group.add(podMesh);

    this.interactables.push({
      id: 'escape_pod',
      label: 'Board Bakery Drop-Shuttle & Return to Earth!',
      position: new THREE.Vector3(12.5, 1.6, -74.2),
      radius: 3.4,
      active: false,
      onInteract: () => this.callbacks.onEscapeShip(),
    });

    this.spawnMedkit(new THREE.Vector3(-12, 0.7, -62));
    this.spawnMedkit(new THREE.Vector3(12, 0.7, -62));

    // Bridge Architectural Arches, Tactical Consoles, & Dramatic Boss Dais Spotlight!
    for (const bz of [-51, -61, -71]) {
      const bArch = ModelFactory.createSciFiCorridorArch(33, 10.8, bz === -71 ? 0xffae2b : 0x2cf4e6);
      bArch.position.set(0, 0, bz);
      this.group.add(bArch);
    }
    const helmL = ModelFactory.createSciFiConsole('GALLEY NAV', '#2cf4e6');
    helmL.position.set(-13, 0, -56);
    helmL.rotation.y = Math.PI * 0.35;
    const helmR = ModelFactory.createSciFiConsole('OVEN CORE', '#ff5da2');
    helmR.position.set(13, 0, -56);
    helmR.rotation.y = -Math.PI * 0.35;
    this.group.add(helmL, helmR);

    const bossShaft = ModelFactory.createVolumetricShaft(2.6, 5.4, 11.0, 0xffae2b, 0.16);
    bossShaft.position.set(0, 5.5, -73);
    this.group.add(bossShaft);
    if (bossShaft.userData.animatedShaderMat) this.animatedShaderMats.push(bossShaft.userData.animatedShaderMat);

    // GRAND GALLEY BRIDGE CENTER RUNWAY: Real-Time Planar Reflection Mirror + Shimmering Cryo-Caustic Sheen!
    // Reflects Overlord Gordon-X9, the golden spotlight, neon arches, and the swirling ringed gas giant live!
    const bridgeReflector = new Reflector(new THREE.PlaneGeometry(8.8, 25.0), {
      clipBias: 0.003,
      textureWidth: 512,
      textureHeight: 512,
      color: 0x525285,
    });
    bridgeReflector.rotation.x = -Math.PI / 2;
    bridgeReflector.position.set(0, 0.012, -58.0);
    this.group.add(bridgeReflector);

    const bridgeCausticMat = createWaterCausticsMaterial({
      baseColor: 0x09162e,
      causticColor: 0x3ef3ff,
      opacity: 0.22,
      scale: 7.5,
      speed: 0.72,
    });
    const bridgeSheen = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 25.0), bridgeCausticMat);
    bridgeSheen.rotation.x = -Math.PI / 2;
    bridgeSheen.position.set(0, 0.024, -58.0);
    this.group.add(bridgeSheen);
    this.animatedShaderMats.push(bridgeCausticMat);

    addLight(0, 9.2, -54, 0x2cf4e6, 5.2, 36, false);
    addLight(0, 9.2, -64, 0xff5da2, 5.2, 36, false);
    addLight(0, 9.2, -74, 0xffae2b, 6.2, 38, false);
    addLight(-12, 6.2, -64, 0x2cf4e6, 4.2, 28, true);
    addLight(12, 6.2, -64, 0x7b4dff, 4.2, 28, false);

    scene.add(this.group);
  }

  private buildSpaceBackdrop(): void {
    // Vivid Spider-Verse Starfield
    const starCount = 900;
    const pos = new Float32Array(starCount * 3);
    const col = new Float32Array(starCount * 3);
    const palette = [new THREE.Color(0xfff6e5), new THREE.Color(0x2cf4e6), new THREE.Color(0xff5da2), new THREE.Color(0xffae2b)];
    for (let i = 0; i < starCount; i++) {
      const r = 130 + Math.random() * 140;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) - 45;
      const c = palette[i % palette.length];
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const stars = new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.5, vertexColors: true }));
    this.group.add(stars);

    // Giant Textured Swirling Ringed Gas Giant outside the Grand Galley Bridge!
    this.planetMesh = new THREE.Group();
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(26, 36, 36),
      createStylizedMaterial({
        map: ProceduralTextures.planetSurface(),
        emissive: 0x451a78,
        emissiveIntensity: 0.72,
        rimColor: 0xffae2b,
        rimStrength: 0.9,
      })
    );
    const rings = new THREE.Mesh(
      new THREE.RingGeometry(32, 48, 64),
      new THREE.MeshBasicMaterial({
        color: 0xffaa44,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.62,
      })
    );
    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(29, 31.5, 48),
      new THREE.MeshBasicMaterial({
        color: 0x2cf4e6,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.45,
      })
    );
    rings.rotation.x = Math.PI * 0.42;
    rings.rotation.y = 0.25;
    innerRing.rotation.copy(rings.rotation);
    this.planetMesh.add(sphere, rings, innerRing);
    this.planetMesh.position.set(-10, 14, -142);
    this.group.add(this.planetMesh);
  }

  private createChaoticStandMixer(): THREE.Group {
    const g = new THREE.Group();
    const redMat = createStylizedMaterial({ color: 0xe63946, rimColor: 0x2cf4e6 });
    const bowlMat = createStylizedMaterial({ color: 0xdbe6f0, metalness: 0.8, roughness: 0.2 });
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.28, 0.34), redMat);
    head.position.y = 0.55;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.36, 14), bowlMat);
    bowl.position.y = 0.2;
    // Swirling flour clouds flying off the mixer!
    for (let i = 0; i < 6; i++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xfff6e5, transparent: true, opacity: 0.72 })
      );
      const a = (i / 6) * Math.PI * 2;
      puff.position.set(Math.cos(a) * 0.65, 0.45 + (i % 2) * 0.28, Math.sin(a) * 0.65);
      g.add(puff);
    }
    g.add(head, bowl);
    return g;
  }

  public spawnWeaponPickup(weaponId: WeaponId, pos: THREE.Vector3): void {
    const g = new THREE.Group();
    const colorMap: Record<WeaponId, number> = {
      knife: 0x2cf4e6,
      frosting: 0xff5da2,
      torch: 0xffae2b,
      shotgun: 0xfff3d6,
    };
    const c = colorMap[weaponId];
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      createStylizedMaterial({ color: c, emissive: c, emissiveIntensity: 0.75, rimColor: 0xffffff })
    );
    addInkOutline(core, 1.06);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.05, 8, 20),
      new THREE.MeshBasicMaterial({ color: c })
    );
    ring.rotation.x = Math.PI / 2;
    g.add(core, ring);
    g.position.copy(pos);
    this.group.add(g);

    this.pickups.push({
      id: `weapon_${weaponId}`,
      kind: 'weapon',
      weaponId,
      mesh: g,
      position: pos.clone(),
      collected: false,
    });
  }

  public spawnPagePickup(pageId: number, pos: THREE.Vector3): void {
    const pageData = RECIPE_PAGES.find((p) => p.id === pageId);
    const accent = pageData ? new THREE.Color(pageData.accentColor).getHex() : 0xffae2b;

    const g = new THREE.Group();
    const sheet = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.62, 0.04),
      createStylizedMaterial({
        color: 0xfff2cf,
        emissive: accent,
        emissiveIntensity: 0.55,
        rimColor: 0xffffff,
      })
    );
    addInkOutline(sheet, 1.06);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.5, 0.04, 8, 18),
      new THREE.MeshBasicMaterial({ color: accent })
    );
    g.add(sheet, halo);
    g.position.copy(pos);
    this.group.add(g);

    this.pickups.push({
      id: `page_${pageId}`,
      kind: 'page',
      pageId,
      mesh: g,
      position: pos.clone(),
      collected: false,
    });
  }

  private spawnMedkit(pos: THREE.Vector3): void {
    const g = new THREE.Group();
    // Stylized Golden Croissant Medkit!
    const box = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.13, 10, 16, Math.PI * 1.45),
      createStylizedMaterial({
        color: 0xffb347,
        emissive: 0x7dff5b,
        emissiveIntensity: 0.45,
        rimColor: 0x7dff5b,
      })
    );
    addInkOutline(box, 1.06);
    g.add(box);
    g.position.copy(pos);
    this.group.add(g);

    this.pickups.push({
      id: `med_${pos.x}_${pos.z}`,
      kind: 'medkit',
      mesh: g,
      position: pos.clone(),
      collected: false,
    });
  }

  public openHoldingCell(silent = false): void {
    if (this.cellBroken) return;
    this.cellBroken = true;
    this.cellBarrierMesh.visible = false;
    this.physics.removeTaggedCollider('cell_barrier');
    const inter = this.interactables.find((i) => i.id === 'cell_override');
    if (inter) inter.active = false;
    if (!silent) {
      this.callbacks.onCellBreakout();
    }
  }

  public unlockBridgeDoor(): void {
    if (this.bridgeDoorOpen) return;
    this.bridgeDoorOpen = true;
    this.bridgeDoorMesh.visible = false;
    this.physics.removeTaggedCollider('bridge_door');
    const inter = this.interactables.find((i) => i.id === 'bridge_console');
    if (inter) inter.active = false;
  }

  public unlockEscapePod(): void {
    this.escapeUnlocked = true;
    const inter = this.interactables.find((i) => i.id === 'escape_pod');
    if (inter) inter.active = true;
  }

  public update(dt: number, playerPos: THREE.Vector3): { jumpPadBoost: number } {
    const now = performance.now() * 0.001;

    // Animate all Voronoi water caustics & FBM volumetric light shafts!
    for (const mat of this.animatedShaderMats) {
      mat.uniforms.uTime.value += dt;
    }

    // Flickering Dead Space / Prey horror corridor lights
    for (const fl of this.flickeringLights) {
      const wave = Math.sin(now * fl.speed + fl.phase) * Math.sin(now * (fl.speed * 0.37));
      fl.light.intensity = wave > -0.35 ? fl.baseIntensity : fl.baseIntensity * 0.12;
    }

    // Spin floating pickups & comedic mixer
    for (const sp of this.spinProps) {
      sp.rotation.y += dt * 4.2;
    }
    if (this.planetMesh) {
      this.planetMesh.rotation.y += dt * 0.04;
    }

    // Check pickups proximity
    for (const p of this.pickups) {
      if (p.collected) continue;
      p.mesh.rotation.y += dt * 2.1;
      p.mesh.position.y = p.position.y + Math.sin(now * 3.0 + p.position.x) * 0.14;

      if (playerPos.distanceTo(p.position) < 2.15) {
        p.collected = true;
        p.mesh.visible = false;
        if (p.kind === 'weapon' && p.weaponId) {
          this.callbacks.onPickupWeapon(p.weaponId);
        } else if (p.kind === 'page' && p.pageId !== undefined) {
          this.callbacks.onPickupPage(p.pageId);
        } else if (p.kind === 'medkit') {
          this.callbacks.onPickupMedkit();
        }
      }
    }

    // Check Hydroponics anti-grav jump pad
    let jumpPadBoost = 0;
    for (const jp of this.jumpPads) {
      const dx = playerPos.x - jp.position.x;
      const dz = playerPos.z - jp.position.z;
      if (Math.hypot(dx, dz) < 1.65 && Math.abs(playerPos.y - jp.position.y) < 1.2) {
        jumpPadBoost = jp.boostY;
      }
    }

    return { jumpPadBoost };
  }
}
