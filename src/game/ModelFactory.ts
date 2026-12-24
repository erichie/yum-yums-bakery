import * as THREE from 'three';
import { createStylizedMaterial, addInkOutline, ProceduralTextures } from '../engine/SpiderVerseShader';

/**
 * High-Craft Sculpted 3D Asset & Character Factory
 * Uses ExtrudeGeometry, LatheGeometry, TubeGeometry, and multi-part articulated
 * assemblies so every weapon, alien, boss, bakery pastry, and sci-fi corridor prop
 * looks rich, silhouetted, and AAA Spider-Verse stylized.
 */
export const ModelFactory = {
  // =========================================================================
  // SCULPTED FIRST-PERSON CHEF GLOVED HAND + CUFF
  // =========================================================================
  createChefHand(side: 'left' | 'right' = 'right'): THREE.Group {
    const g = new THREE.Group();
    const sleeveMat = createStylizedMaterial({ color: 0xf7f2e8, roughness: 0.65, rimColor: 0x2cf4e6 });
    const trimMat = createStylizedMaterial({ color: 0xd93848, roughness: 0.4 });
    const skinMat = createStylizedMaterial({ color: 0xe3a884, roughness: 0.55, rimColor: 0xffae2b });

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.24, 12), sleeveMat);
    forearm.rotation.x = Math.PI / 2;
    forearm.position.set(0, -0.02, 0.16);
    addInkOutline(forearm, 1.05);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.04, 12), trimMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, -0.02, 0.04);

    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.068, 0.095), skinMat);
    palm.position.set(0, -0.015, -0.02);
    addInkOutline(palm, 1.06);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.042, 4, 8), skinMat);
    thumb.position.set(side === 'right' ? -0.045 : 0.045, 0.015, -0.03);
    thumb.rotation.z = side === 'right' ? 0.55 : -0.55;

    g.add(forearm, cuff, palm, thumb);
    return g;
  },

  // =========================================================================
  // SCULPTED RETROFITTED WEAPONS (WITH 3D DIEGETIC GAUGES)
  // =========================================================================
  createChefKnifeSword(): { group: THREE.Group; gauge: THREE.Mesh } {
    const g = new THREE.Group();
    const damascusMat = createStylizedMaterial({
      map: ProceduralTextures.damascusSteel(),
      metalness: 0.85,
      roughness: 0.18,
      rimColor: 0x2cf4e6,
      rimStrength: 0.7,
    });
    const walnutMat = createStylizedMaterial({ color: 0x3b221a, roughness: 0.55, rimColor: 0xffae2b });
    const brassMat = createStylizedMaterial({ color: 0xf0b53e, metalness: 0.8, roughness: 0.24 });
    const coilMat = createStylizedMaterial({ color: 0x242847, metalness: 0.6, roughness: 0.35, rimColor: 0x2cf4e6 });

    // Contoured Chef Knife Handle + 3 Brass Rivets
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.17, 0.058), walnutMat);
    handle.position.set(0, -0.1, 0.07);
    addInkOutline(handle, 1.05);
    g.add(handle);

    for (let i = 0; i < 3; i++) {
      const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.048, 8), brassMat);
      rivet.rotation.z = Math.PI / 2;
      rivet.position.set(0, -0.14 + i * 0.045, 0.07);
      g.add(rivet);
    }

    // Alien Plasma-Capacitor Guard Collar
    const bolster = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.055, 10), coilMat);
    bolster.position.set(0, -0.005, 0.045);
    addInkOutline(bolster, 1.05);
    g.add(bolster);

    const guardRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.058, 0.011, 8, 16),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    guardRing.rotation.x = Math.PI / 2;
    guardRing.position.set(0, 0.01, 0.045);
    g.add(guardRing);

    // Sculpted Curved Gyuto Chef Blade using ExtrudeGeometry!
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0);
    bladeShape.lineTo(0.115, 0); // wide heel
    bladeShape.quadraticCurveTo(0.11, 0.34, 0.02, 0.56); // curved razor belly
    bladeShape.lineTo(0.0, 0.58); // needle tip
    bladeShape.lineTo(0.0, 0); // straight spine

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    });
    bladeGeo.center();
    const blade = new THREE.Mesh(bladeGeo, damascusMat);
    blade.rotation.y = Math.PI / 2;
    blade.position.set(0, 0.29, 0.01);
    blade.rotation.z = 0.06;
    addInkOutline(blade, 1.03);
    g.add(blade);

    // Curved Plasma Conduit Cable along spine (TubeGeometry)
    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.018, 0.01, 0.05),
      new THREE.Vector3(0.032, 0.14, 0.08),
      new THREE.Vector3(0.018, 0.34, 0.065),
      new THREE.Vector3(0.005, 0.5, 0.04),
    ]);
    const cable = new THREE.Mesh(
      new THREE.TubeGeometry(cableCurve, 14, 0.009, 8, false),
      new THREE.MeshBasicMaterial({ color: 0xff5da2 })
    );
    g.add(cable);

    // Diegetic Plasma Edge Charge Strip
    const gauge = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, 0.48, 0.014),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    gauge.position.set(0, 0.28, -0.056);
    g.add(gauge);

    const hand = this.createChefHand('right');
    hand.position.set(0.01, -0.1, 0.12);
    g.add(hand);

    return { group: g, gauge };
  },

  createFrostingCannon(): { group: THREE.Group; gauge: THREE.Mesh } {
    const g = new THREE.Group();
    const chassisMat = createStylizedMaterial({ color: 0x293052, metalness: 0.62, roughness: 0.3, rimColor: 0x2cf4e6 });
    const whiteMat = createStylizedMaterial({ color: 0xf4f0e8, roughness: 0.32, rimColor: 0xff5da2 });
    const brassMat = createStylizedMaterial({ color: 0xffb83c, metalness: 0.82, roughness: 0.22 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xdff8ff,
      transparent: true,
      opacity: 0.28,
      roughness: 0.08,
      metalness: 0.15,
    });

    // Sculpted Rifle Receiver + Foregrip
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.42), chassisMat);
    receiver.position.set(0, -0.01, -0.1);
    addInkOutline(receiver, 1.035);
    g.add(receiver);

    const cheekPlate = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.05, 0.28), whiteMat);
    cheekPlate.position.set(0, 0.02, -0.06);
    addInkOutline(cheekPlate, 1.04);
    g.add(cheekPlate);

    // Clear Glass Pressurized Piping Chamber
    const glassTube = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.36, 18), glassMat);
    glassTube.rotation.x = Math.PI / 2;
    glassTube.position.set(0, 0.1, -0.12);
    g.add(glassTube);

    // End Caps on Chamber
    for (const zc of [-0.3, 0.06]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.032, 16), brassMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(0, 0.1, zc);
      addInkOutline(cap, 1.05);
      g.add(cap);
    }

    // DIEGETIC LIVE PINK ICING AMMO COLUMN
    const gauge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, 0.33, 16),
      new THREE.MeshStandardMaterial({
        color: 0xff5da2,
        emissive: 0xff3b94,
        emissiveIntensity: 0.95,
        roughness: 0.22,
      })
    );
    gauge.rotation.x = Math.PI / 2;
    gauge.position.set(0, 0.1, -0.12);
    g.add(gauge);

    // LatheGeometry Fluted Brass Star-Tip Piping Nozzle!
    const nozzlePts = [
      new THREE.Vector2(0.062, 0),
      new THREE.Vector2(0.058, 0.05),
      new THREE.Vector2(0.032, 0.16),
      new THREE.Vector2(0.022, 0.24),
      new THREE.Vector2(0.034, 0.26), // flared star tip!
    ];
    const nozzle = new THREE.Mesh(new THREE.LatheGeometry(nozzlePts, 10), brassMat);
    nozzle.rotation.x = -Math.PI / 2;
    nozzle.position.set(0, 0.075, -0.31);
    addInkOutline(nozzle, 1.04);
    g.add(nozzle);

    // Alien Cryo Stabilizer Rings + Side Hose
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.072, 0.011, 8, 18),
        new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
      );
      ring.position.set(0, 0.1, -0.24 + i * 0.12);
      g.add(ring);
    }
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.06, 0.02, 0.02),
      new THREE.Vector3(-0.11, 0.06, -0.1),
      new THREE.Vector3(-0.065, 0.1, -0.22),
    ]);
    const hose = new THREE.Mesh(
      new THREE.TubeGeometry(hoseCurve, 12, 0.014, 8, false),
      createStylizedMaterial({ color: 0xff5da2, emissive: 0x8c194d, emissiveIntensity: 0.5 })
    );
    g.add(hose);

    // Holographic Pastry Sight Frame on Rear Top
    const sightFrame = new THREE.Mesh(
      new THREE.TorusGeometry(0.032, 0.005, 6, 12),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    sightFrame.position.set(0, 0.185, 0.04);
    g.add(sightFrame);

    const hand = this.createChefHand('right');
    hand.position.set(0.01, -0.11, 0.09);
    g.add(hand);

    return { group: g, gauge };
  },

  createCremeBruleeTorch(): { group: THREE.Group; gauge: THREE.Mesh; flame: THREE.Group } {
    const g = new THREE.Group();
    const copperMat = createStylizedMaterial({ color: 0xd9743b, metalness: 0.82, roughness: 0.22, rimColor: 0xffae2b });
    const darkMat = createStylizedMaterial({ color: 0x1e223b, metalness: 0.6, roughness: 0.38, rimColor: 0x2cf4e6 });
    const brassMat = createStylizedMaterial({ color: 0xf4be47, metalness: 0.82, roughness: 0.24 });

    // LatheGeometry Sculpted Copper Culinary Gas Bottle
    const bottlePts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.062, 0.0),
      new THREE.Vector2(0.065, 0.22),
      new THREE.Vector2(0.042, 0.29),
      new THREE.Vector2(0.028, 0.34),
    ];
    const bottle = new THREE.Mesh(new THREE.LatheGeometry(bottlePts, 16), copperMat);
    bottle.position.set(0, -0.22, 0.03);
    addInkOutline(bottle, 1.04);
    g.add(bottle);

    // Plasma Focusing Shroud & Heat Vents
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.056, 0.48, 14), darkMat);
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(0, 0.065, -0.18);
    addInkOutline(shroud, 1.04);
    g.add(shroud);

    // 3 Glowing Orange Ceramic Heating Rings
    for (let i = 0; i < 3; i++) {
      const coil = new THREE.Mesh(
        new THREE.TorusGeometry(0.052, 0.009, 8, 16),
        new THREE.MeshBasicMaterial({ color: 0xff8c1a })
      );
      coil.position.set(0, 0.065, -0.36 + i * 0.085);
      g.add(coil);
    }

    // Brass Regulator Valve Wheel on Side
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 6, 12), brassMat);
    wheel.rotation.y = Math.PI / 2;
    wheel.position.set(-0.062, 0.04, 0.02);
    g.add(wheel);

    // Diegetic Top Fuel Bar
    const gauge = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.022, 0.34),
      new THREE.MeshBasicMaterial({ color: 0xffae2b })
    );
    gauge.position.set(0, 0.125, -0.14);
    g.add(gauge);

    // Dual-Layer Blue-Core + Gold-Outer Pilot Flame
    const flame = new THREE.Group();
    const outerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.042, 0.22, 10),
      new THREE.MeshBasicMaterial({ color: 0xff9f29, transparent: true, opacity: 0.72 })
    );
    outerFlame.rotation.x = -Math.PI / 2;
    const innerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.024, 0.15, 10),
      new THREE.MeshBasicMaterial({ color: 0x3ef3ff, transparent: true, opacity: 0.92 })
    );
    innerFlame.rotation.x = -Math.PI / 2;
    innerFlame.position.z = 0.02;
    flame.add(outerFlame, innerFlame);
    flame.position.set(0, 0.065, -0.5);
    g.add(flame);

    const hand = this.createChefHand('right');
    hand.position.set(0.01, -0.12, 0.11);
    g.add(hand);

    return { group: g, gauge, flame };
  },

  createFlourShotgun(): { group: THREE.Group; gauge: THREE.Mesh } {
    const g = new THREE.Group();
    const steelMat = createStylizedMaterial({
      map: ProceduralTextures.damascusSteel(),
      metalness: 0.82,
      roughness: 0.24,
      rimColor: 0xfff3d6,
    });
    const oakMat = createStylizedMaterial({ color: 0xa66134, roughness: 0.52, rimColor: 0xffae2b });
    const redMat = createStylizedMaterial({ color: 0xd93848, metalness: 0.3, roughness: 0.35, rimColor: 0x2cf4e6 });
    const brassMat = createStylizedMaterial({ color: 0xf4be47, metalness: 0.82, roughness: 0.24 });

    // Twin Heavy Stainless Barrels + Flared Muzzle Brakes
    for (const sx of [-0.04, 0.04]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.58, 14), steelMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(sx, 0.04, -0.24);
      addInkOutline(barrel, 1.04);
      const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.07, 10), brassMat);
      brake.rotation.x = Math.PI / 2;
      brake.position.set(sx, 0.04, -0.54);
      g.add(barrel, brake);
    }

    // LatheGeometry Stainless Flour-Sifter Hopper on Top!
    const hopPts = [
      new THREE.Vector2(0.045, 0),
      new THREE.Vector2(0.078, 0.12),
      new THREE.Vector2(0.088, 0.15),
    ];
    const hopper = new THREE.Mesh(new THREE.LatheGeometry(hopPts, 16), steelMat);
    hopper.position.set(0, 0.08, -0.1);
    addInkOutline(hopper, 1.04);
    g.add(hopper);

    // Side Flour-Sifter Crank Handle
    const crank = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.018, 0.018), redMat);
    crank.position.set(0.095, 0.14, -0.1);
    g.add(crank);

    // LatheGeometry Turned-Oak Rolling-Pin Pump Foregrip!
    const pinPts = [
      new THREE.Vector2(0.022, 0),
      new THREE.Vector2(0.022, 0.04),
      new THREE.Vector2(0.046, 0.06),
      new THREE.Vector2(0.046, 0.2),
      new THREE.Vector2(0.022, 0.22),
      new THREE.Vector2(0.022, 0.26),
    ];
    const pump = new THREE.Mesh(new THREE.LatheGeometry(pinPts, 14), oakMat);
    pump.rotation.x = Math.PI / 2;
    pump.position.set(0, -0.028, -0.37);
    addInkOutline(pump, 1.04);
    g.add(pump);

    // Red Retro Enamel Receiver + Side Shell Saddle
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.12, 0.24), redMat);
    rec.position.set(0, 0.01, 0.04);
    addInkOutline(rec, 1.04);
    g.add(rec);

    for (let i = 0; i < 4; i++) {
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.055, 8), brassMat);
      shell.position.set(-0.075, 0.01, -0.02 + i * 0.036);
      g.add(shell);
    }

    // Diegetic Rear Pressure/Shell Bar
    const gauge = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.026, 0.024),
      new THREE.MeshBasicMaterial({ color: 0xfff3d6 })
    );
    gauge.position.set(0, 0.095, 0.11);
    g.add(gauge);

    const hand = this.createChefHand('right');
    hand.position.set(0.01, -0.11, 0.14);
    g.add(hand);

    return { group: g, gauge };
  },

  // =========================================================================
  // SCULPTED ARTICULATED ALIEN ENEMIES & GRAND OVERLORD GORDON-X9
  // =========================================================================
  createSkitterModel(): { group: THREE.Group; body: THREE.Mesh; head: THREE.Mesh; limbs: THREE.Object3D[] } {
    const g = new THREE.Group();
    const chitin = createStylizedMaterial({ color: 0x4b2e85, roughness: 0.35, metalness: 0.25, rimColor: 0x7dff5b, rimStrength: 0.75 });
    const accent = createStylizedMaterial({ color: 0x7dff5b, emissive: 0x3ec43b, emissiveIntensity: 0.65 });

    // Segmented Bug Abdomen + Thorax
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), chitin);
    body.scale.set(1.05, 0.72, 1.38);
    body.position.set(0, 0.55, -0.1);
    addInkOutline(body, 1.05);
    g.add(body);

    const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), chitin);
    abdomen.position.set(0, 0.62, -0.62);
    addInkOutline(abdomen, 1.05);
    g.add(abdomen);

    // 3-Eyed Glowing Head + Mandibles + Stolen Fluted Pink Cupcake Liner Hat!
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), accent);
    head.position.set(0, 0.66, 0.44);
    addInkOutline(head, 1.06);
    g.add(head);

    for (const ex of [-0.11, 0, 0.11]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffae2b }));
      eye.position.set(ex, 0.06, 0.22);
      head.add(eye);
    }

    const liner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.15, 0.18, 12),
      createStylizedMaterial({ color: 0xff5da2, rimColor: 0xffffff })
    );
    liner.position.set(0.03, 0.26, -0.02);
    liner.rotation.z = -0.22;
    addInkOutline(liner, 1.06);
    head.add(liner);

    // 6 Articulated Spider-Legs!
    const limbs: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const legPivot = new THREE.Group();
        legPivot.position.set(side * 0.34, 0.52, 0.2 - i * 0.32);
        const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.36, 4, 8), chitin);
        upper.rotation.z = side * -1.1;
        upper.position.set(side * 0.18, 0.08, 0);
        const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.46, 4, 8), chitin);
        lower.rotation.z = side * -0.2;
        lower.position.set(side * 0.38, -0.22, 0);
        legPivot.add(upper, lower);
        g.add(legPivot);
        limbs.push(legPivot);
      }
    }

    return { group: g, body, head, limbs };
  },

  createTrooperModel(): { group: THREE.Group; body: THREE.Mesh; head: THREE.Mesh; limbs: THREE.Object3D[] } {
    const g = new THREE.Group();
    const skin = createStylizedMaterial({ color: 0x2f8f77, roughness: 0.4, rimColor: 0x2cf4e6, rimStrength: 0.65 });
    const suit = createStylizedMaterial({ color: 0x2b254f, metalness: 0.45, roughness: 0.38, rimColor: 0xff5da2, rimStrength: 0.55 });
    const mittMat = createStylizedMaterial({ color: 0xffcf33, roughness: 0.72, rimColor: 0xff5da2 });

    // Sculpted Armored Torso + Ribbed Chestplate
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.26, 0.92, 10), suit);
    body.position.set(0, 1.25, 0);
    addInkOutline(body, 1.045);
    g.add(body);

    const chestGlow = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    chestGlow.position.set(0, 1.35, 0.34);
    g.add(chestGlow);

    // Elongated Alien Cranium + Glowing Triple-Eye Visor
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), skin);
    head.scale.set(0.88, 1.18, 1.15);
    head.position.set(0, 1.98, 0.08);
    addInkOutline(head, 1.05);
    g.add(head);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.14, 0.2),
      new THREE.MeshBasicMaterial({ color: 0xffae2b })
    );
    visor.position.set(0, 0.04, 0.24);
    head.add(visor);

    // Antennae
    for (const sx of [-0.14, 0.14]) {
      const ant = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.28, 4, 6), skin);
      ant.position.set(sx, 0.38, -0.05);
      ant.rotation.z = sx * -1.4;
      head.add(ant);
    }

    // Articulated Legs + Arms wearing QUILTED YELLOW OVEN MITTS + Stolen Whisk Blaster!
    const limbs: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.2, 0.8, 0);
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.42, 4, 8), suit);
      thigh.position.y = -0.22;
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.42, 4, 8), skin);
      shin.position.set(0, -0.58, 0.06);
      leg.add(thigh, shin);
      g.add(leg);
      limbs.push(leg);

      const arm = new THREE.Group();
      arm.position.set(side * 0.46, 1.56, 0.05);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.42, 4, 8), skin);
      upper.position.set(0, -0.22, 0.14);
      upper.rotation.x = -0.65;
      // Comedic Big Yellow Oven Mitt!
      const mitt = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.22, 6, 10), mittMat);
      mitt.position.set(0, -0.4, 0.36);
      mitt.rotation.x = -Math.PI / 2;
      addInkOutline(mitt, 1.05);
      arm.add(upper, mitt);

      if (side === 1) {
        // Stolen Wire Whisk turned into Alien Plasma Wand!
        const whiskHandle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.04, 0.55, 8),
          createStylizedMaterial({ color: 0xe63946 })
        );
        whiskHandle.rotation.x = Math.PI / 2;
        whiskHandle.position.set(0, -0.4, 0.65);
        const whiskWire = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0x7dff5b, wireframe: true })
        );
        whiskWire.position.set(0, -0.4, 0.98);
        arm.add(whiskHandle, whiskWire);
      }
      g.add(arm);
      limbs.push(arm);
    }

    return { group: g, body, head, limbs };
  },

  createBruteModel(): {
    group: THREE.Group;
    body: THREE.Mesh;
    head: THREE.Mesh;
    shield: THREE.Mesh;
    limbs: THREE.Object3D[];
  } {
    const g = new THREE.Group();
    const armor = createStylizedMaterial({ color: 0x4a265c, metalness: 0.5, roughness: 0.35, rimColor: 0xff5da2, rimStrength: 0.72 });
    const pauldronMat = createStylizedMaterial({ color: 0x2a2d54, metalness: 0.65, roughness: 0.28, rimColor: 0x2cf4e6 });

    // Hulking Broad Shouldered Torso
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.52, 1.38, 10), armor);
    body.position.set(0, 1.35, 0);
    addInkOutline(body, 1.04);
    g.add(body);

    // Horned Shoulder Pauldrons
    for (const side of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), pauldronMat);
      sh.position.set(side * 0.78, 1.82, 0);
      addInkOutline(sh, 1.05);
      g.add(sh);
    }

    // Glowing Head Crest
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 12, 12),
      createStylizedMaterial({ color: 0xff5da2, emissive: 0xaa1f5f, emissiveIntensity: 0.65, rimColor: 0xffae2b })
    );
    head.position.set(0, 2.25, 0.16);
    addInkOutline(head, 1.06);
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.12, 0.18),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    visor.position.set(0, 0.05, 0.28);
    head.add(visor);
    g.add(head);

    // Gleaming Beveled Stolen Nordic-Ware Baking Sheet Riot Shield (with cookie marks!)
    const shield = new THREE.Mesh(
      new THREE.BoxGeometry(1.38, 1.56, 0.1),
      createStylizedMaterial({
        map: ProceduralTextures.damascusSteel(),
        metalness: 0.88,
        roughness: 0.18,
        rimColor: 0x2cf4e6,
        rimStrength: 0.85,
      })
    );
    shield.position.set(0.18, 1.28, 0.85);
    addInkOutline(shield, 1.035);
    // Rim frame on baking sheet
    const rimBar = new THREE.Mesh(
      new THREE.BoxGeometry(1.44, 0.12, 0.14),
      createStylizedMaterial({ color: 0x8d9cb0, metalness: 0.8, roughness: 0.25 })
    );
    rimBar.position.y = 0.74;
    shield.add(rimBar);
    g.add(shield);

    const limbs: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.65, 6, 10), pauldronMat);
      leg.position.set(side * 0.36, 0.46, 0);
      addInkOutline(leg, 1.05);
      g.add(leg);
      limbs.push(leg);
    }

    return { group: g, body, head, shield, limbs };
  },

  createStalkerModel(): { group: THREE.Group; body: THREE.Mesh; head: THREE.Mesh; limbs: THREE.Object3D[] } {
    const g = new THREE.Group();
    const ghostMat = createStylizedMaterial({
      color: 0x4c298a,
      emissive: 0x7b4dff,
      emissiveIntensity: 0.62,
      transparent: true,
      opacity: 0.62,
      rimColor: 0x2cf4e6,
      rimStrength: 1.0,
    });

    const body = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.65, 10), ghostMat);
    body.rotation.x = Math.PI;
    body.position.set(0, 1.25, 0);
    g.add(body);

    const head = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 1),
      createStylizedMaterial({ color: 0x2cf4e6, emissive: 0x2cf4e6, emissiveIntensity: 0.95 })
    );
    head.scale.set(0.85, 1.3, 1.0);
    head.position.set(0, 2.2, 0.12);
    g.add(head);

    // Mantis Scythe Arms
    const limbs: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(side * 0.42, 1.72, 0.08);
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.05, 6), ghostMat);
      blade.rotation.x = -Math.PI * 0.65;
      blade.position.set(side * 0.08, -0.25, 0.42);
      arm.add(blade);
      g.add(arm);
      limbs.push(arm);
    }

    return { group: g, body, head, limbs };
  },

  createBossGordonX9Model(): { group: THREE.Group; body: THREE.Mesh; head: THREE.Mesh; limbs: THREE.Object3D[] } {
    const g = new THREE.Group();
    const armorMat = createStylizedMaterial({
      color: 0x321c4a,
      metalness: 0.65,
      roughness: 0.25,
      rimColor: 0xffae2b,
      rimStrength: 0.92,
    });
    const goldMat = createStylizedMaterial({
      color: 0xffb83c,
      metalness: 0.85,
      roughness: 0.2,
      rimColor: 0x2cf4e6,
    });
    const crimsonMat = createStylizedMaterial({
      color: 0xe62e4d,
      emissive: 0x801028,
      emissiveIntensity: 0.55,
      rimColor: 0xffae2b,
    });

    // Sculpted Tapered Biomechanical Executive Chef Torso (Double-Breasted Armor!)
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 0.72, 2.2, 12), armorMat);
    body.position.set(0, 2.05, 0);
    addInkOutline(body, 1.03);
    g.add(body);

    // Double-Breasted Golden Chef Jacket Buttons + Glowing Plasma Core!
    for (let row = 0; row < 3; row++) {
      for (const bx of [-0.34, 0.34]) {
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), goldMat);
        btn.position.set(bx, 2.55 - row * 0.45, 0.92);
        g.add(btn);
      }
    }
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.46, 0),
      new THREE.MeshBasicMaterial({ color: 0xff2e55 })
    );
    core.position.set(0, 2.25, 1.05);
    g.add(core);

    // Ornate Armored Pauldrons
    for (const side of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 12), goldMat);
      sh.scale.set(1.15, 0.85, 1.0);
      sh.position.set(side * 1.35, 2.85, 0);
      addInkOutline(sh, 1.04);
      g.add(sh);
    }

    // Furious Alien Critic Head + Glowing Eyes + Giant Fluted Holographic Chef's Toque (CRIT WEAKSPOT!)
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.66, 16, 14),
      createStylizedMaterial({ color: 0xff5da2, emissive: 0x991b54, emissiveIntensity: 0.55, rimColor: 0x2cf4e6 })
    );
    head.position.set(0, 3.62, 0.14);
    addInkOutline(head, 1.04);
    g.add(head);

    // Furious angled neon eyebrows + eyes
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffef5c }));
      eye.position.set(side * 0.24, 0.06, 0.56);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.12), new THREE.MeshBasicMaterial({ color: 0x0a0914 }));
      brow.position.set(side * 0.24, 0.22, 0.6);
      brow.rotation.z = side * 0.32;
      head.add(eye, brow);
    }

    // Sculpted Fluted Holographic Chef's Toque Hat!
    const toqueBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.66, 0.58, 0.78, 16),
      createStylizedMaterial({
        color: 0xe6fbff,
        emissive: 0x2cf4e6,
        emissiveIntensity: 0.75,
        transparent: true,
        opacity: 0.82,
      })
    );
    toqueBand.position.y = 0.75;
    head.add(toqueBand);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 12, 10),
        createStylizedMaterial({
          color: 0xfff8eb,
          emissive: 0xffae2b,
          emissiveIntensity: 0.55,
          transparent: true,
          opacity: 0.85,
        })
      );
      puff.position.set(Math.cos(a) * 0.42, 1.28, Math.sin(a) * 0.42);
      head.add(puff);
    }
    const topPuff = new THREE.Mesh(
      new THREE.SphereGeometry(0.58, 14, 12),
      createStylizedMaterial({ color: 0xfff8eb, emissive: 0xffae2b, emissiveIntensity: 0.65, transparent: true, opacity: 0.85 })
    );
    topPuff.position.y = 1.48;
    head.add(topPuff);

    // Articulated Heavy Legs & 2 Massive Armed Weapon Limbs (Giant Stand-Mixer Flail + Plasma Cleaver!)
    const limbs: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.95, 6, 10), armorMat);
      leg.position.set(side * 0.56, 0.68, 0);
      addInkOutline(leg, 1.04);
      g.add(leg);

      const arm = new THREE.Group();
      arm.position.set(side * 1.42, 2.55, 0.15);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.9, 6, 10), armorMat);
      upper.position.set(0, -0.4, 0.35);
      upper.rotation.x = -0.65;
      arm.add(upper);

      if (side === 1) {
        // Giant Stolen Industrial Stand-Mixer Flail!
        const mixerHead = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.46, 1.05), crimsonMat);
        mixerHead.position.set(0, -0.78, 1.05);
        addInkOutline(mixerHead, 1.04);
        const beater = new THREE.Mesh(
          new THREE.TorusGeometry(0.32, 0.06, 8, 16),
          new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
        );
        beater.position.set(0, -0.78, 1.72);
        arm.add(mixerHead, beater);
      } else {
        // Giant Glowing Plasma Cleaver!
        const cleaver = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.68, 1.25),
          createStylizedMaterial({ color: 0x2cf4e6, emissive: 0x2cf4e6, emissiveIntensity: 0.85 })
        );
        cleaver.position.set(0, -0.75, 1.15);
        addInkOutline(cleaver, 1.04);
        arm.add(cleaver);
      }
      g.add(arm);
      limbs.push(arm);
    }

    return { group: g, body, head, limbs };
  },

  // =========================================================================
  // BAKERY & SCI-FI ENVIRONMENT HERO PROPS
  // =========================================================================
  createPastryAssortment(): THREE.Group {
    const g = new THREE.Group();
    const goldCrust = createStylizedMaterial({ color: 0xd98a36, roughness: 0.45, rimColor: 0xffd27d });
    const pinkGlaze = createStylizedMaterial({ color: 0xff5da2, roughness: 0.22, rimColor: 0xffffff });
    const cyanGlaze = createStylizedMaterial({ color: 0x2cf4e6, roughness: 0.22, rimColor: 0xffffff });
    const chocGlaze = createStylizedMaterial({ color: 0x452218, roughness: 0.28, rimColor: 0xffae2b });

    // Croissants
    for (let i = 0; i < 3; i++) {
      const cr = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.065, 10, 16, Math.PI * 1.35), goldCrust);
      cr.rotation.x = Math.PI / 2;
      cr.position.set(-1.1 + i * 0.42, 0.06, -0.18);
      addInkOutline(cr, 1.05);
      g.add(cr);
    }
    // Glazed Donuts
    const glazes = [pinkGlaze, cyanGlaze, chocGlaze];
    for (let i = 0; i < 3; i++) {
      const donut = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.052, 10, 16), glazes[i]);
      donut.rotation.x = Math.PI / 2;
      donut.position.set(0.35 + i * 0.34, 0.05, 0.16);
      addInkOutline(donut, 1.05);
      g.add(donut);
    }
    // Macaron Tower
    for (let i = 0; i < 4; i++) {
      const mac = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.045, 12), glazes[i % 3]);
      mac.position.set(-0.35, 0.03 + i * 0.05, 0.18);
      addInkOutline(mac, 1.06);
      g.add(mac);
    }
    return g;
  },

  createCopperPanRack(): THREE.Group {
    const g = new THREE.Group();
    const iron = createStylizedMaterial({ color: 0x22202e, metalness: 0.7, roughness: 0.4 });
    const copper = createStylizedMaterial({ color: 0xd9743b, metalness: 0.85, roughness: 0.2, rimColor: 0xffd27d });

    const bar = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.08, 0.9), iron);
    g.add(bar);
    for (const sx of [-1.4, 1.4]) {
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 6), iron);
      chain.position.set(sx, 0.6, 0);
      g.add(chain);
    }
    for (let i = 0; i < 4; i++) {
      const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.22 + (i % 2) * 0.06, 0.2, 0.06, 16), copper);
      pan.rotation.x = Math.PI / 2;
      pan.position.set(-1.15 + i * 0.78, -0.38, 0);
      addInkOutline(pan, 1.04);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.35, 6), iron);
      stem.position.set(-1.15 + i * 0.78, -0.15, 0);
      g.add(pan, stem);
    }
    return g;
  },

  createSciFiCorridorArch(width: number, height: number, accentColor = 0x2cf4e6): THREE.Group {
    const g = new THREE.Group();
    const ribMat = createStylizedMaterial({
      color: 0x2c3259,
      metalness: 0.6,
      roughness: 0.32,
      rimColor: accentColor,
      rimStrength: 0.55,
    });
    const glowMat = new THREE.MeshBasicMaterial({ color: accentColor });

    // Beveled angled structural pillars + top lintel arch
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.55, height, 0.72), ribMat);
      post.position.set(side * (width * 0.5 - 0.28), height * 0.5, 0);
      addInkOutline(post, 1.02);
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.6, 0.64), ribMat);
      brace.position.set(side * (width * 0.5 - 0.85), height - 0.7, 0);
      brace.rotation.z = side * 0.65;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.1, height * 0.78, 0.14), glowMat);
      strip.position.set(side * (width * 0.5 - 0.58), height * 0.48, 0);
      g.add(post, brace, strip);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(width - 0.8, 0.55, 0.75), ribMat);
    header.position.set(0, height - 0.25, 0);
    addInkOutline(header, 1.02);
    const topStrip = new THREE.Mesh(new THREE.BoxGeometry(width * 0.65, 0.1, 0.16), glowMat);
    topStrip.position.set(0, height - 0.56, 0);
    g.add(header, topStrip);

    return g;
  },

  createSciFiConsole(label: string, accentHex: string): THREE.Group {
    const g = new THREE.Group();
    const bodyMat = createStylizedMaterial({ color: 0x252a4a, metalness: 0.55, roughness: 0.35, rimColor: accentHex });
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.05, 0.85), bodyMat);
    base.position.y = 0.52;
    addInkOutline(base, 1.03);
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 0.95), bodyMat);
    desk.position.set(0, 1.08, 0.08);
    desk.rotation.x = 0.24;
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.22, 0.72),
      new THREE.MeshBasicMaterial({ map: ProceduralTextures.alienConsoleScreen(label, accentHex) })
    );
    screen.position.set(0, 1.56, -0.16);
    screen.rotation.x = -0.18;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.84, 0.1), bodyMat);
    frame.position.set(0, 1.56, -0.22);
    frame.rotation.x = -0.18;
    addInkOutline(frame, 1.03);
    g.add(base, desk, frame, screen);
    return g;
  },

  createVolumetricShaft(topR: number, bottomR: number, height: number, color: number, opacity = 0.11): THREE.Mesh {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(topR, bottomR, height, 18, 1, true), mat);
    mesh.raycast = () => {};
    return mesh;
  },

  createAmbientParticles(
    count: number,
    boundsMin: THREE.Vector3,
    boundsMax: THREE.Vector3,
    colors: number[],
    size = 0.055
  ): THREE.Points {
    // Soft radial circular bokeh/dust sprite so particles never render as hard squares
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.4)');
    grad.addColorStop(1, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const sprite = new THREE.CanvasTexture(c);

    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const cObjs = colors.map((h) => new THREE.Color(h));
    for (let i = 0; i < count; i++) {
      pos[i * 3] = THREE.MathUtils.lerp(boundsMin.x, boundsMax.x, Math.random());
      pos[i * 3 + 1] = THREE.MathUtils.lerp(boundsMin.y, boundsMax.y, Math.random());
      pos[i * 3 + 2] = THREE.MathUtils.lerp(boundsMin.z, boundsMax.z, Math.random());
      const colObj = cObjs[i % cObjs.length];
      col[i * 3] = colObj.r;
      col[i * 3 + 1] = colObj.g;
      col[i * 3 + 2] = colObj.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: size * 0.72,
        map: sprite,
        alphaTest: 0.02,
        vertexColors: true,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
  },
};
