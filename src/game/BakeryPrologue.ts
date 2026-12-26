import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { createStylizedMaterial, addInkOutline, ProceduralTextures } from '../engine/SpiderVerseShader';
import { ProceduralPBR } from '../engine/ProceduralPBR';
import { PhysicsWorld } from '../engine/PhysicsWorld';
import { ModelFactory } from './ModelFactory';
import { createStandMixer, createBrickHearthOven, createRecipePedestal } from './HeroProps';

export interface Interactable {
  id: string;
  label: string;
  position: THREE.Vector3;
  radius: number;
  active: boolean;
  mesh?: THREE.Object3D;
  onInteract: () => void;
}

export interface BakeryStageCallbacks {
  onSubtitle: (speaker: string, text: string, duration?: number) => void;
  onObjective: (title: string, waypoint?: THREE.Vector3, waypointLabel?: string) => void;
  onToast: (msg: string) => void;
  onUnlockTool: (tool: 'frosting' | 'torch') => void;
  onBakingSuccess: () => void;
  onAbductionStart: () => void;
  onAbductionComplete: () => void;
}

/**
 * ACT 1: YUM YUM'S BAKERY (PROLOGUE + ABDUCTION SEQUENCE)
 * Warm Spider-Verse artisan bakery where the player completes 3 quick interactive baking batches
 * (Cookies in Oven -> Pipe Frosting onto Velvet Cake -> Torch Crème Brûlée),
 * triggering a dramatic alien invasion & tractor-beam abduction!
 */
export class BakeryPrologue {
  public group = new THREE.Group();
  public interactables: Interactable[] = [];
  public stage: 'cookies_mix' | 'cookies_oven' | 'cake_frost' | 'brulee_torch' | 'abduction' | 'done' = 'cookies_mix';

  public cakeMesh!: THREE.Group;
  public cakeDollops = 0;
  public bruleeMeshes: THREE.Mesh[] = [];
  public bruleeTorched = [false, false, false];

  private ovenLight!: THREE.PointLight;
  private warmLights: THREE.PointLight[] = [];
  private lights: THREE.Light[] = [];
  private bakeryMirror: Reflector | null = null;
  private tractorBeams: THREE.Mesh[] = [];
  private floatingProps: THREE.Object3D[] = [];
  private alienSilhouettes: THREE.Group[] = [];
  private saucerGroup!: THREE.Group;
  private cookieTrayOnCounter!: THREE.Group;
  private cookieTrayInOven!: THREE.Group;
  private animatedShaderMats: THREE.ShaderMaterial[] = [];

  // Articulated Hero Props
  private standMixerProp: ReturnType<typeof createStandMixer> | null = null;
  private brickOvenProp: ReturnType<typeof createBrickHearthOven> | null = null;
  private recipePedestalProp: ReturnType<typeof createRecipePedestal> | null = null;
  private ovenDoorTargetAngle = 1.32;

  // Third-Person Human Chef Avatar (shadows + mirror reflection)
  private chefAvatar: ReturnType<typeof ModelFactory.createChefBodyModel> | null = null;
  private prevPlayerPos = new THREE.Vector3();
  private hasPrevPlayerPos = false;
  private chefStridePhase = 0;

  private abductionTimer = 0;
  private abductionTriggered = false;
  private animTime = 0;

  private callbacks: BakeryStageCallbacks;

  constructor(callbacks: BakeryStageCallbacks) {
    this.callbacks = callbacks;
  }

  public dispose(): void {
    if (this.bakeryMirror) {
      this.bakeryMirror.dispose();
      this.bakeryMirror = null;
    }

    for (const l of this.lights) {
      const dir = l as THREE.DirectionalLight;
      if (dir.shadow?.map) {
        dir.shadow.map.dispose();
        dir.shadow.map = null;
      }
      l.dispose();
    }
    this.lights = [];

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
        disposedGeos.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m && !disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      }
    });

    if (this.group.parent) {
      this.group.parent.remove(this.group);
    }
    this.group.clear();

    this.interactables = [];
    this.warmLights = [];
    this.tractorBeams = [];
    this.floatingProps = [];
    this.alienSilhouettes = [];
    this.bruleeMeshes = [];
    this.animatedShaderMats = [];
    this.standMixerProp = null;
    this.brickOvenProp = null;
    this.recipePedestalProp = null;
    this.chefAvatar = null;
    this.hasPrevPlayerPos = false;
  }

  public build(scene: THREE.Scene, physics: PhysicsWorld): void {
    this.dispose();

    this.bruleeTorched = [false, false, false];
    this.cakeDollops = 0;
    this.stage = 'cookies_mix';
    this.abductionTimer = 0;
    this.abductionTriggered = false;
    this.ovenDoorTargetAngle = 1.32;
    this.animTime = 0;
    this.chefStridePhase = 0;

    const addBox = (
      x: number,
      y: number,
      z: number,
      sx: number,
      sy: number,
      sz: number,
      mat: THREE.Material,
      solid = true,
      outline = false
    ): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      if (outline) addInkOutline(m, 1.025);
      this.group.add(m);
      if (solid) physics.addStaticBox(x, y, z, sx, sy, sz);
      return m;
    };

    // Room Shell (16m wide x 14m deep x 4.6m tall) — Procedural PBR + Normal + Roughness + Crevice AO
    const tilePbr = ProceduralPBR.bakeryTile(7, 6);
    const floorMat = createStylizedMaterial({
      map: tilePbr.map,
      normalMap: tilePbr.normalMap,
      normalScale: 1.15,
      roughnessMap: tilePbr.roughnessMap,
      rimColor: 0xffc77d,
      rimStrength: 0.12,
    });
    addBox(0, -0.25, 0, 16, 0.5, 14, floorMat, true);

    const wallPbr = ProceduralPBR.bakeryWallpaper(5, 2);
    const wallMat = createStylizedMaterial({
      map: wallPbr.map,
      normalMap: wallPbr.normalMap,
      normalScale: 0.75,
      roughnessMap: wallPbr.roughnessMap,
      rimColor: 0xffb36b,
      rimStrength: 0.14,
    });
    const brickPbr = ProceduralPBR.brickWall(4, 2);
    const brickMat = createStylizedMaterial({
      map: brickPbr.map,
      normalMap: brickPbr.normalMap,
      normalScale: 1.35,
      roughnessMap: brickPbr.roughnessMap,
      rimColor: 0xff8c42,
      rimStrength: 0.24,
    });
    const ceilingMat = createStylizedMaterial({
      color: 0x3b2621,
      roughness: 0.8,
      rimColor: 0xffb36b,
    });

    // Back brick wall (z = -7), left & right walls, front window wall (z = +7)
    addBox(0, 2.3, -7, 16, 4.6, 0.5, brickMat, true);
    addBox(-8, 2.3, 0, 0.5, 4.6, 14, wallMat, true);
    addBox(8, 2.3, 0, 0.5, 4.6, 14, wallMat, true);
    // Front wall lower wainscoting + glass storefront
    addBox(0, 0.65, 7, 16, 1.3, 0.5, wallMat, true);
    addBox(0, 4.0, 7, 16, 1.2, 0.5, wallMat, true);
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x99d6ff,
      transparent: true,
      opacity: 0.24,
      roughness: 0.1,
    });
    addBox(0, 2.4, 7, 15, 2.3, 0.12, glassMat, true);

    // Ceiling with skylight cutout framing
    addBox(-5.2, 4.6, 0, 5.6, 0.4, 14, ceilingMat, true);
    addBox(5.2, 4.6, 0, 5.6, 0.4, 14, ceilingMat, true);
    addBox(0, 4.6, -4.5, 4.8, 0.4, 5, ceilingMat, true);
    addBox(0, 4.6, 4.5, 4.8, 0.4, 5, ceilingMat, true);

    // Warm Wooden Prep Counters (Procedural wood grain Normal + Roughness Map!)
    const woodPbr = ProceduralPBR.woodCounter(3, 1);
    const woodMat = createStylizedMaterial({
      map: woodPbr.map,
      normalMap: woodPbr.normalMap,
      normalScale: 0.95,
      roughnessMap: woodPbr.roughnessMap,
      rimColor: 0xffcf77,
    });
    const baseCabinetMat = createStylizedMaterial({
      color: 0x4b747a,
      roughness: 0.5,
      rimColor: 0xffe4a8,
    });

    // Center Butcher-Block Prep Island (Cookies & Cake & Brûlée stations!)
    addBox(0, 0.48, -0.5, 6.2, 0.96, 1.8, baseCabinetMat, true);
    addBox(0, 1.0, -0.5, 6.5, 0.12, 2.0, woodMat, true, true);

    // Pastry Display Counter near front window — stocked with 3D croissants, donuts, macarons!
    addBox(-4.2, 0.52, 3.6, 4.2, 1.04, 1.2, baseCabinetMat, true);
    addBox(-4.2, 1.35, 3.6, 4.1, 0.65, 1.05, glassMat, false);
    const pastries = ModelFactory.createPastryAssortment();
    pastries.position.set(-4.2, 1.06, 3.6);
    this.group.add(pastries);

    // Hanging Copper Pots & Pans Rack over the central island!
    const panRack = ModelFactory.createCopperPanRack();
    panRack.position.set(0, 3.45, -0.5);
    this.group.add(panRack);

    // Volumetric Warm Skylight Shaft (animated FBM procedural mist!) & Floating Flour Motes
    const shaft = ModelFactory.createVolumetricShaft(1.5, 3.3, 4.6, 0xffe4ad, 0.11);
    shaft.position.set(0, 2.3, -0.5);
    this.group.add(shaft);
    if (shaft.userData.animatedShaderMat) {
      this.animatedShaderMats.push(shaft.userData.animatedShaderMat);
    }

    // Real-Time Planar Reflection on Polished Marble Bakery Showroom Floor Strip
    // Wrap onBeforeRender so the Chef's headGroup is visible in mirror reflections without blocking FP camera!
    const bakeryMirror = new Reflector(new THREE.PlaneGeometry(7.2, 3.2), {
      clipBias: 0.003,
      textureWidth: 256,
      textureHeight: 256,
      color: 0x5c4a3e,
    });
    bakeryMirror.rotation.x = -Math.PI / 2;
    bakeryMirror.position.set(0, 0.006, 2.6);
    const origMirrorBeforeRender = bakeryMirror.onBeforeRender;
    bakeryMirror.onBeforeRender = (renderer, scn, cam, geometry, material, group) => {
      if (this.chefAvatar) {
        this.chefAvatar.headGroup.visible = true;
      }
      try {
        origMirrorBeforeRender.call(bakeryMirror, renderer, scn, cam, geometry, material, group);
      } finally {
        if (this.chefAvatar) {
          this.chefAvatar.headGroup.visible = false;
        }
      }
    };
    this.bakeryMirror = bakeryMirror;

    const mirrorTint = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 3.2),
      new THREE.MeshStandardMaterial({
        map: tilePbr.map,
        normalMap: tilePbr.normalMap,
        roughness: 0.18,
        transparent: true,
        opacity: 0.72,
      })
    );
    mirrorTint.rotation.x = -Math.PI / 2;
    mirrorTint.position.set(0, 0.011, 2.6);
    mirrorTint.receiveShadow = true;
    this.group.add(bakeryMirror, mirrorTint);

    const flourDust = ModelFactory.createAmbientParticles(
      140,
      new THREE.Vector3(-7, 0.5, -6),
      new THREE.Vector3(7, 4.2, 6),
      [0xfff6e5, 0xffd27d, 0xff9ec7],
      0.075
    );
    this.group.add(flourDust);

    // Stylized Twilight Streetscape Outside Storefront Window!
    const buildingMat = createStylizedMaterial({ color: 0x262044, rimColor: 0xff5da2, rimStrength: 0.45 });
    for (const [bx, bh, bz] of [
      [-8, 9, 16],
      [-2, 13, 18],
      [5, 10, 17],
      [11, 12, 16],
    ]) {
      const bld = new THREE.Mesh(new THREE.BoxGeometry(4.8, bh, 4.5), buildingMat);
      bld.position.set(bx, bh * 0.5 - 0.5, bz);
      addInkOutline(bld, 1.02);
      this.group.add(bld);
    }

    // Chalkboard Menu on Left Wall
    const chalk = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 2.5),
      new THREE.MeshBasicMaterial({ map: ProceduralTextures.bakeryChalkboard() })
    );
    chalk.position.set(-7.7, 2.4, -1.2);
    chalk.rotation.y = Math.PI / 2;
    this.group.add(chalk);

    // =========================================================================
    // HERO PROP #1: ARTICULATED BRICK HEARTH OVEN (0, 0, -6.0)
    // =========================================================================
    this.brickOvenProp = createBrickHearthOven();
    this.brickOvenProp.group.position.set(0, 0, -6.0);
    this.brickOvenProp.group.traverse((child) => {
      const m = child as THREE.Mesh;
      if (m.isMesh && m.material !== this.brickOvenProp!.emberLightMat) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    this.group.add(this.brickOvenProp.group);
    physics.addStaticBox(0, 1.3, -6.0, 3.2, 2.6, 1.7);
    physics.addStaticBox(0, 3.3, -5.42, 0.7, 1.6, 0.7);

    this.ovenLight = new THREE.PointLight(0xff7d29, 6.2, 13, 1.55);
    this.ovenLight.position.set(0, 1.45, -4.5);
    this.group.add(this.ovenLight);
    this.lights.push(this.ovenLight);

    // Station 1: Galaxy Cookie Dough Prep (Left side of center island: x = -2.1, z = -0.5)
    this.cookieTrayOnCounter = this.createCookieTray(false);
    this.cookieTrayOnCounter.position.set(-2.1, 1.1, -0.5);
    this.group.add(this.cookieTrayOnCounter);
    this.floatingProps.push(this.cookieTrayOnCounter);

    this.cookieTrayInOven = this.createCookieTray(true);
    this.cookieTrayInOven.position.set(0, 1.25, -5.2);
    this.cookieTrayInOven.visible = false;
    this.group.add(this.cookieTrayInOven);

    // Station 2: Triple-Tier Velvet Cake Turntable (Center of island: x = 0, z = -0.5)
    this.cakeMesh = this.createVelvetCake();
    this.cakeMesh.position.set(0, 1.08, -0.5);
    this.group.add(this.cakeMesh);
    this.floatingProps.push(this.cakeMesh);

    // Station 3: Crème Brûlée Ramekins (Right side of island: x = 2.1, z = -0.5)
    for (let i = 0; i < 3; i++) {
      const ram = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.16, 0.14, 14),
        createStylizedMaterial({ color: 0xfff3d4, rimColor: 0xffae2b })
      );
      ram.position.set(1.75 + i * 0.42, 1.13, -0.5 + (i % 2) * 0.22);
      addInkOutline(ram, 1.05);
      const custard = new THREE.Mesh(
        new THREE.CylinderGeometry(0.155, 0.155, 0.03, 14),
        createStylizedMaterial({ color: 0xffe8a3, roughness: 0.4, rimColor: 0xffc857 })
      );
      custard.position.y = 0.07;
      custard.userData.bruleeIdx = i;
      ram.add(custard);
      this.group.add(ram);
      this.bruleeMeshes.push(custard);
      this.floatingProps.push(ram);
    }

    // =========================================================================
    // HERO PROP #2: CHERRY-RED STAND MIXER (-5.8, 1.06, -5.6)
    // =========================================================================
    addBox(-5.8, 0.5, -5.6, 2.2, 1.0, 1.2, woodMat, true);
    this.standMixerProp = createStandMixer(false);
    this.standMixerProp.group.position.set(-5.8, 1.06, -5.6);
    this.standMixerProp.group.rotation.y = 0.35;
    this.group.add(this.standMixerProp.group);
    this.floatingProps.push(this.standMixerProp.group);

    // =========================================================================
    // HERO PROP #3: RECIPE BOOK & PEDESTAL (4.5, 1.0, -5.6)
    // =========================================================================
    addBox(4.5, 0.5, -5.6, 2.0, 1.0, 1.2, woodMat, true);
    this.recipePedestalProp = createRecipePedestal(0, 0x2cf4e6);
    this.recipePedestalProp.group.position.set(4.5, 1.0, -5.6);
    this.recipePedestalProp.group.rotation.y = -0.3;
    this.group.add(this.recipePedestalProp.group);
    this.floatingProps.push(this.recipePedestalProp.group);

    // =========================================================================
    // THIRD-PERSON HUMAN CHEF AVATAR (Shadows + Mirror Reflection)
    // =========================================================================
    this.chefAvatar = ModelFactory.createChefBodyModel();
    this.chefAvatar.headGroup.visible = false;
    this.chefAvatar.group.visible = false;
    this.group.add(this.chefAvatar.group);

    // Cozy Hanging Pendant Lamps (grounded natural café light pools)
    const bulbPositions = [
      [-3.5, 3.8, -1.2],
      [3.5, 3.8, -1.2],
      [0, 3.8, 3.2],
    ];
    for (const [lx, ly, lz] of bulbPositions) {
      const lamp = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.25, 12),
        createStylizedMaterial({ color: 0xbf7d2c, emissive: 0xffa63a, emissiveIntensity: 0.45 })
      );
      lamp.position.set(lx, ly, lz);
      this.group.add(lamp);
      const pt = new THREE.PointLight(0xffd7a1, 4.4, 14, 1.55);
      pt.position.set(lx, ly - 0.38, lz);
      this.group.add(pt);
      this.warmLights.push(pt);
      this.lights.push(pt);
    }

    // Grounded Warm Café Hemisphere + Soft Shadow-Casting Key Directional Sunlight (PCFSoftShadowMap 2048x2048!)
    const hemi = new THREE.HemisphereLight(0xf2d9b6, 0x45271e, 0.52);
    this.group.add(hemi);
    this.lights.push(hemi);

    const sun = new THREE.DirectionalLight(0xffcfa0, 1.05);
    sun.position.set(4.5, 8.5, 6.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1.0;
    sun.shadow.camera.far = 26.0;
    sun.shadow.camera.left = -10;
    sun.shadow.camera.right = 10;
    sun.shadow.camera.top = 10;
    sun.shadow.camera.bottom = -10;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 3.5;
    this.group.add(sun);
    this.lights.push(sun);

    // Hidden Abduction Saucer & Tractor Beams (activated after Batch 3!)
    this.buildAbductionAssets();

    // Register Interactive Baking Stations
    this.interactables.push(
      {
        id: 'bake_cookies_prep',
        label: 'Scoop Galaxy Chocolate Chip Cookies',
        position: new THREE.Vector3(-2.1, 1.15, -0.5),
        radius: 2.5,
        active: true,
        onInteract: () => this.handleCookieMix(),
      },
      {
        id: 'bake_cookies_oven',
        label: 'Slide Cookies into Brick Oven',
        position: new THREE.Vector3(0, 1.25, -4.8),
        radius: 2.8,
        active: false,
        onInteract: () => this.handleCookieOven(),
      },
      {
        id: 'bake_cake_start',
        label: 'Grab Piping Bag & Frost Velvet Cake',
        position: new THREE.Vector3(0, 1.35, -0.5),
        radius: 2.6,
        active: false,
        onInteract: () => this.handleCakeStart(),
      },
      {
        id: 'bake_brulee_start',
        label: 'Grab Crème Brûlée Torch & Caramelize',
        position: new THREE.Vector3(2.1, 1.2, -0.5),
        radius: 2.6,
        active: false,
        onInteract: () => this.handleBruleeStart(),
      }
    );

    scene.add(this.group);

    this.callbacks.onSubtitle(
      'CHEF',
      'Morning rush at Yum Yum’s! Let’s knock out three quick batches before opening the doors.',
      5.5
    );
    this.callbacks.onObjective(
      'Batch 1/3: Scoop Galaxy Cookies at the prep island [E]',
      new THREE.Vector3(-2.1, 1.5, -0.5),
      'COOKIE DOUGH'
    );
  }

  private createCookieTray(baked: boolean): THREE.Group {
    const g = new THREE.Group();
    const tray = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.04, 0.65),
      createStylizedMaterial({ color: 0xbac4d4, metalness: 0.7, roughness: 0.3 })
    );
    addInkOutline(tray, 1.04);
    g.add(tray);

    const doughMat = createStylizedMaterial({
      color: baked ? 0xc77d38 : 0xe5c694,
      emissive: baked ? 0x6b2f08 : 0x000000,
      emissiveIntensity: baked ? 0.35 : 0,
      rimColor: 0xffd27d,
    });
    const chipMat = createStylizedMaterial({ color: 0x2b1612 });

    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        const cookie = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.04, 12), doughMat);
        cookie.position.set(-0.26 + c * 0.26, 0.04, -0.14 + r * 0.28);
        const chip = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), chipMat);
        chip.position.set(0.03, 0.02, 0.02);
        cookie.add(chip);
        g.add(cookie);
      }
    }
    return g;
  }

  private createVelvetCake(): THREE.Group {
    const g = new THREE.Group();
    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.25, 0.12, 16),
      createStylizedMaterial({ color: 0xf4f0e8, roughness: 0.3 })
    );
    g.add(stand);

    const spongeMat = createStylizedMaterial({
      color: 0x99263c,
      roughness: 0.6,
      rimColor: 0xff7db4,
      sssColor: 0xff5a7a,
      sssStrength: 0.34,
    });
    const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 18), spongeMat);
    tier1.position.y = 0.18;
    addInkOutline(tier1, 1.03);
    const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.18, 18), spongeMat);
    tier2.position.y = 0.38;
    addInkOutline(tier2, 1.03);
    g.add(tier1, tier2);
    g.userData.isBakeryCake = true;
    return g;
  }

  private buildAbductionAssets(): void {
    // Giant alien tractor beam shafts crashing down through the skylight
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x3ef3ff,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
    });
    const centerBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 3.6, 10, 18, 1, true), beamMat);
    centerBeam.position.set(0, 4.2, -0.5);
    centerBeam.visible = false;
    this.group.add(centerBeam);
    this.tractorBeams.push(centerBeam);

    // Alien Saucer hovering above skylight
    this.saucerGroup = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 6.2, 1.3, 24),
      createStylizedMaterial({ color: 0x26294a, emissive: 0x7b4dff, emissiveIntensity: 0.6, rimColor: 0x2cf4e6 })
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(4.8, 0.22, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x7dff5b })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.4;
    this.saucerGroup.add(disc, ring);
    this.saucerGroup.position.set(0, 9.5, -0.5);
    this.saucerGroup.visible = false;
    this.group.add(this.saucerGroup);

    // Creepy-funny alien silhouettes pressing faces against the front window
    for (const sx of [-2.4, 2.2]) {
      const ag = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.32, 0.85, 6, 12),
        createStylizedMaterial({ color: 0x1e3832, emissive: 0x2cf4e6, emissiveIntensity: 0.25 })
      );
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), new THREE.MeshBasicMaterial({ color: 0x7dff5b }));
      eyeL.position.set(-0.11, 0.42, -0.28);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.11;
      ag.add(body, eyeL, eyeR);
      ag.position.set(sx, 1.9, 7.65);
      ag.visible = false;
      this.group.add(ag);
      this.alienSilhouettes.push(ag);
    }
  }

  private handleCookieMix(): void {
    this.stage = 'cookies_oven';
    this.ovenDoorTargetAngle = 1.62;
    this.setInteractable('bake_cookies_prep', false);
    this.setInteractable('bake_cookies_oven', true);
    this.cookieTrayOnCounter.visible = false;
    this.callbacks.onBakingSuccess();
    this.callbacks.onToast('DOUGH SCOOPED! TO THE BRICK OVEN!');
    this.callbacks.onObjective(
      'Batch 1/3: Slide cookies into the Brick Oven [E]',
      new THREE.Vector3(0, 1.5, -5.2),
      'BRICK OVEN'
    );
  }

  private handleCookieOven(): void {
    this.stage = 'cake_frost';
    this.ovenDoorTargetAngle = 0.18;
    this.setInteractable('bake_cookies_oven', false);
    this.setInteractable('bake_cake_start', true);
    this.cookieTrayInOven.visible = true;
    this.callbacks.onBakingSuccess();
    this.callbacks.onToast('DING! GALAXY COOKIES PERFECTED!');
    this.callbacks.onSubtitle(
      'CHEF',
      'Smells like pure heaven! Next up: grab the Piping Bag and frost the Triple-Tier Velvet Cake.',
      5
    );
    this.callbacks.onObjective(
      'Batch 2/3: Grab Piping Bag at the Velvet Cake [E]',
      new THREE.Vector3(0, 1.6, -0.5),
      'VELVET CAKE'
    );
  }

  private handleCakeStart(): void {
    this.setInteractable('bake_cake_start', false);
    this.callbacks.onUnlockTool('frosting');
    this.callbacks.onToast('PIPING BAG EQUIPPED! SHOOT FROSTING ONTO THE CAKE!');
    this.callbacks.onSubtitle(
      'CHEF',
      'Aim at the Velvet Cake and fire 4 frosting swirls onto it! (Left-Click / FIRE)',
      5.5
    );
    this.callbacks.onObjective(
      'Batch 2/3: Pipe 4 Frosting Swirls onto the Velvet Cake (0/4)',
      new THREE.Vector3(0, 1.65, -0.5),
      'FROST CAKE'
    );
  }

  public onCakeHit(hitPoint: THREE.Vector3): void {
    if (this.stage !== 'cake_frost') return;
    const dollop = new THREE.Mesh(
      new THREE.ConeGeometry(0.085, 0.14, 10),
      createStylizedMaterial({
        color: this.cakeDollops % 2 === 0 ? 0xff5da2 : 0x57f2e5,
        emissive: 0x3b0b22,
        emissiveIntensity: 0.25,
        rimColor: 0xffffff,
      })
    );
    addInkOutline(dollop, 1.05);
    const localPos = this.cakeMesh.worldToLocal(hitPoint.clone());
    dollop.position.copy(localPos);
    this.cakeMesh.add(dollop);

    this.cakeDollops++;
    this.callbacks.onBakingSuccess();
    this.callbacks.onObjective(
      `Batch 2/3: Pipe Frosting Swirls onto the Velvet Cake (${Math.min(4, this.cakeDollops)}/4)`,
      new THREE.Vector3(0, 1.65, -0.5),
      'FROST CAKE'
    );

    if (this.cakeDollops >= 4) {
      this.stage = 'brulee_torch';
      this.setInteractable('bake_brulee_start', true);
      this.callbacks.onToast('VELVET CAKE DECORATED! GORGEOUS!');
      this.callbacks.onSubtitle(
        'CHEF',
        'Flawless swirls! One last batch — grab the Crème Brûlée Torch on the right side of the island.',
        5
      );
      this.callbacks.onObjective(
        'Batch 3/3: Grab Crème Brûlée Torch [E]',
        new THREE.Vector3(2.1, 1.5, -0.5),
        'CRÈME BRÛLÉE'
      );
    }
  }

  private handleBruleeStart(): void {
    this.setInteractable('bake_brulee_start', false);
    this.callbacks.onUnlockTool('torch');
    this.callbacks.onToast('CRÈME BRÛLÉE TORCH EQUIPPED! TORCH THE 3 RAMEKINS!');
    this.callbacks.onSubtitle(
      'CHEF',
      'Fire the torch at the 3 Crème Brûlée ramekins until they caramelize golden-amber!',
      5.5
    );
    this.callbacks.onObjective(
      'Batch 3/3: Caramelize the 3 Crème Brûlée Ramekins (0/3)',
      new THREE.Vector3(2.1, 1.4, -0.5),
      'TORCH BRÛLÉE'
    );
  }

  public onBruleeHit(idx: number): void {
    if (this.stage !== 'brulee_torch' || this.bruleeTorched[idx]) return;
    this.bruleeTorched[idx] = true;
    const custard = this.bruleeMeshes[idx];
    if (custard) {
      const mat = custard.material as THREE.MeshStandardMaterial;
      mat.color.setHex(0xb85814);
      mat.emissive.setHex(0xff7b1c);
      mat.emissiveIntensity = 0.5;
    }
    const doneCount = this.bruleeTorched.filter(Boolean).length;
    this.callbacks.onBakingSuccess();
    this.callbacks.onObjective(
      `Batch 3/3: Caramelize Crème Brûlée Ramekins (${doneCount}/3)`,
      new THREE.Vector3(2.1, 1.4, -0.5),
      'TORCH BRÛLÉE'
    );

    if (doneCount >= 3) {
      this.triggerAbduction();
    }
  }

  private triggerAbduction(): void {
    if (this.abductionTriggered) return;
    this.abductionTriggered = true;
    this.stage = 'abduction';
    this.abductionTimer = 0;

    for (const b of this.tractorBeams) b.visible = true;
    this.saucerGroup.visible = true;
    for (const a of this.alienSilhouettes) a.visible = true;

    this.callbacks.onAbductionStart();
    this.callbacks.onToast('WAIT... WHAT IS THAT NOISE?!');
    this.callbacks.onObjective('DEFEND YUM YUM’S BAKERY?!');
    this.callbacks.onSubtitle(
      'ALIEN TRANSMISSION',
      '<< SCANNERS LOCKED! THIS EARTHLING IS THE GREATEST BAKER IN THE GALAXY! SEIZE THE RECIPE BOOK AND STAND MIXER! >>',
      5.5
    );
  }

  private setInteractable(id: string, active: boolean): void {
    const found = this.interactables.find((i) => i.id === id);
    if (found) found.active = active;
  }

  public update(dt: number, playerPos?: THREE.Vector3, playerYaw?: number): { liftFactor: number; flashWhite: number } {
    this.animTime += dt;

    // Animate volumetric skylight FBM fog wisps
    for (const mat of this.animatedShaderMats) {
      mat.uniforms.uTime.value += dt;
    }

    // Flicker cozy brick oven fire & swing cast-iron hearth door smoothly
    const firePulse = Math.sin(this.animTime * 9.5) * 0.5 + Math.sin(this.animTime * 17.3) * 0.4;
    if (this.ovenLight) {
      this.ovenLight.intensity = 5.8 + firePulse;
    }
    if (this.brickOvenProp) {
      this.brickOvenProp.doorPivot.rotation.y = THREE.MathUtils.lerp(
        this.brickOvenProp.doorPivot.rotation.y,
        this.ovenDoorTargetAngle,
        Math.min(1, dt * 6.5)
      );
      const emberStrength = 0.85 + firePulse * 0.15;
      this.brickOvenProp.emberLightMat.color.setRGB(
        1.0 * emberStrength,
        0.48 * emberStrength,
        0.11 * emberStrength
      );
    }

    // Spin Stand Mixer planetary whisk gently (and tilt head slightly during abduction)
    if (this.standMixerProp) {
      this.standMixerProp.whiskPivot.rotation.y += dt * (this.stage === 'abduction' ? 14.0 : 4.2);
      if (this.stage === 'abduction') {
        this.standMixerProp.headPivot.rotation.z = THREE.MathUtils.lerp(
          this.standMixerProp.headPivot.rotation.z,
          0.32,
          Math.min(1, dt * 4)
        );
      }
    }

    // Hover & spin Recipe Pedestal glowing page + containment ring
    if (this.recipePedestalProp) {
      this.recipePedestalProp.pageMesh.rotation.y += dt * 0.85;
      this.recipePedestalProp.pageMesh.position.y = 1.05 + Math.sin(this.animTime * 2.4) * 0.05;
      this.recipePedestalProp.ringMesh.rotation.z += dt * 1.4;
    }

    // Gently spin velvet cake turntable
    if (this.cakeMesh && this.stage !== 'abduction') {
      this.cakeMesh.rotation.y += dt * 0.55;
    }

    // Position & animate Third-Person Human Chef Avatar (shadows + mirror reflection)
    if (this.chefAvatar) {
      if (playerPos) {
        const yaw = playerYaw ?? 0;
        this.chefAvatar.group.visible = true;
        this.chefAvatar.group.position.set(
          playerPos.x + Math.sin(yaw) * 0.26,
          playerPos.y,
          playerPos.z + Math.cos(yaw) * 0.26
        );
        this.chefAvatar.group.rotation.y = yaw + Math.PI;

        let horizSpeed = 0;
        if (this.hasPrevPlayerPos && dt > 0.0001) {
          horizSpeed = Math.hypot(playerPos.x - this.prevPlayerPos.x, playerPos.z - this.prevPlayerPos.z) / dt;
        }
        this.prevPlayerPos.copy(playerPos);
        this.hasPrevPlayerPos = true;

        const [legL, armL, legR, armR] = this.chefAvatar.limbs;
        if (horizSpeed > 0.45 && this.stage !== 'abduction') {
          this.chefStridePhase += dt * Math.min(14, horizSpeed * 1.9);
          const swing = Math.sin(this.chefStridePhase) * Math.min(0.55, horizSpeed * 0.075);
          if (legL) legL.rotation.x = swing;
          if (legR) legR.rotation.x = -swing;
          if (armL) armL.rotation.x = -swing * 0.65;
          if (armR) armR.rotation.x = swing * 0.65;
        } else {
          for (const limb of [legL, armL, legR, armR]) {
            if (limb) limb.rotation.x = THREE.MathUtils.lerp(limb.rotation.x, 0, Math.min(1, dt * 10));
          }
        }
      } else {
        this.chefAvatar.group.visible = false;
      }
    }

    if (this.stage === 'abduction') {
      this.abductionTimer += dt;
      // Flicker bakery lights to spooky violet-green!
      const flicker = Math.sin(this.abductionTimer * 32) > 0 ? 1 : 0.15;
      for (const l of this.warmLights) {
        l.color.setHex(this.abductionTimer > 1.2 ? 0x7b4dff : 0xff4040);
        l.intensity = 3.2 * flicker;
      }

      // Spin saucer & beams
      this.saucerGroup.rotation.y += dt * 1.8;
      this.saucerGroup.position.y = Math.max(5.6, 9.5 - this.abductionTimer * 1.1);
      for (const b of this.tractorBeams) {
        b.rotation.y -= dt * 2.5;
      }

      // Float all your bakery gear & recipe book toward the skylight!
      for (const prop of this.floatingProps) {
        prop.position.y += dt * 0.95;
        prop.rotation.x += dt * 0.7;
        prop.rotation.z += dt * 0.5;
      }

      if (this.abductionTimer > 2.6 && this.abductionTimer < 3.0) {
        this.callbacks.onSubtitle(
          'CHEF',
          'HEY!! PUT DOWN MY GRANDMOTHER’S RECIPE BOOK!! AND THAT MIXER WAS $600!!',
          3.2
        );
      }

      if (this.abductionTimer >= 5.2) {
        this.stage = 'done';
        this.callbacks.onAbductionComplete();
        return { liftFactor: 0, flashWhite: 0 };
      }

      return {
        liftFactor: Math.max(0, (this.abductionTimer - 1.6) / 3.6),
        flashWhite: Math.max(0, (this.abductionTimer - 4.1) / 1.1),
      };
    }

    return { liftFactor: 0, flashWhite: 0 };
  }
}
