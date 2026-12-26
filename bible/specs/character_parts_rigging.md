# Character Parts, Skeletal Rigging & Socket Specification

This specification documents the modular separated character kits, skeletal bone hierarchies, joint rotation limits, equipment/weapon attachment sockets, animation pose keyframe mapping, and exact TypeScript runtime bindings for *Yum Yum's Bakery*.

---

## 1. Visual Assets & Pose Reference Sheets

### 1.1 Separated Riggable Character Sheets
All character sheets use a pure `#FFFFFF` studio background with zero text and physically separated modular meshes so each bone group can be weighted, swapped, or dismembered cleanly in Blender / Three.js:

| Character | Sheet Path | Runtime Model Source |
| :--- | :--- | :--- |
| **Mothership Gastronome Trooper** | [alien_trooper_rig_sheet.png](../assets/characters/alien_trooper_rig_sheet.png) | `ModelFactory.createTrooperModel()` (`src/game/ModelFactory.ts`) |
| **Mess Hall Scavenger / Baker** | [alien_scavenger_rig_sheet.png](../assets/characters/alien_scavenger_rig_sheet.png) | Scavenger Baker variant (uses Trooper rig skeleton + Scavenger modular kit) |
| **Grand Overlord Gordon-X9** | [gordon_x9_rig_sheet.png](../assets/characters/gordon_x9_rig_sheet.png) | `ModelFactory.createBossGordonX9Model()` (`src/game/ModelFactory.ts`) |
| **Human Chef Protagonist (Full Body)** | [chef_protagonist_body_rig_sheet.png](../assets/characters/chef_protagonist_body_rig_sheet.png) | `PlayerController` capsule & third-person shadow/cutscene avatar (`src/game/PlayerController.ts`) |
| **Human Chef Protagonist (FP Arms & Hands)** | [chef_protagonist_fp_arms_rig_sheet.png](../assets/characters/chef_protagonist_fp_arms_rig_sheet.png) | `createArticulatedChefHand()` / `ChefHandRig` (`src/game/WeaponModels.ts`) |

### 1.2 Action & Comedy Keyframe Strips
- **Human Chef Keyframes**: [poses_chef_keyframes.png](../assets/poses/poses_chef_keyframes.png) — 6 poses (Left -> Right): `Idle Ready`, `Sprint Forward`, `Destiny Crouch-Slide`, `ADS Precision Aim`, `Weapon Fire / Knife Slash`, `Reload / Equip`.
- **Alien Crew Comedy & Combat Keyframes**: [poses_aliens_comedy_keyframes.png](../assets/poses/poses_aliens_comedy_keyframes.png) — 6 poses (Left -> Right): `Trooper Patrol / Aim`, `Blaster Recoil`, `Frosted / Brûléed Flinch`, `Rolling-Pin Binoculars Inspection`, `Panicking at Speed-10 Stand Mixer`, `Oven-Mitt Stalk Admiration`.

---

## 2. Modular Part Inventories

### 2.1 Mothership Gastronome Trooper (`alien_trooper_rig_sheet.png`)
1. `trooper_head_helmet`: Elongated teal-chitin cranium (`#2f8f77`), crest ridge, triple glowing cyan-amber visor lenses, detachable chin breathing hose. Hitbox tag: `part = 'head'` (`1.95x` Destiny crit multiplier).
2. `trooper_torso_armor`: Tapered dark slate-navy (`#2b254f`) & teal chitin chestplate with central cyan reactor core (`#2cf4e6`). Hitbox tag: `part = 'body'`.
3. `trooper_pauldron_L` / `trooper_pauldron_R`: Detached spiked carapace shoulder guards.
4. `trooper_upperarm_L/R` & `trooper_forearm_L/R`: Exposed teal chitin upper arm & slate forearm bracer.
5. `trooper_mitt_L` / `trooper_mitt_R`: Puffy quilted yellow oven-mitt gauntlets (`#ffcf33`) with articulated thumb pocket (stolen Earth bakery gear!).
6. `trooper_pelvis`: Waist belt & chitin codpiece.
7. `trooper_thigh_L/R`, `trooper_shin_L/R`, `trooper_boot_L/R`: Armored thighs, brushed steel knee pads (`#d4e2f0`), 3-clawed tactical boots.
8. `trooper_cryo_pack`: Twin-cylinder dorsal cryo oxygen backpack (`z = -0.34 m`) with cyan hose socket.

### 2.2 Mess Hall Scavenger / Baker (`alien_scavenger_rig_sheet.png`)
1. `scavenger_chef_hat`: Crooked pleated white baker's toque mounted atop `hat_socket` (optional/knock-off prop).
2. `scavenger_head`: Lanky olive-gray alien cranium with 3 wide panicked bulbous eyes and hinged jaw. Hitbox tag: `part = 'head'`.
3. `scavenger_torso`: Lean ribbed torso without heavy armor plating. Hitbox tag: `part = 'body'`.
4. `scavenger_apron`: Torn, flour-stained white kitchen apron with separate left/right waist tie straps mounted via `apron_socket` (cloth-sim ready).
5. `scavenger_arm_L/R`: Slender upper/lower arm segments.
6. `scavenger_hand_L/R` / `scavenger_mitt_L/R`: Swappable 3-fingered bare alien hands or flour-dusted quilted mitts.
7. `scavenger_pelvis`, `scavenger_thigh_L/R`, `scavenger_shin_L/R`: Lean alien legs terminating in 3-toed splayed feet.
8. `scavenger_prop_whisk` / `scavenger_prop_ladle`: Comedic stolen bakery props attached to `weapon_r_socket`.

### 2.3 Grand Overlord Gordon-X9 (`gordon_x9_rig_sheet.png`)
Boss rig features a dual-layer armor assembly (outer Executive Chef Coat over inner Cyber-Chitin Exoskeleton):
1. `boss_holo_toque`: Towering 12-pleat translucent cyan-amber holographic Chef's Toque (`#e6fbff` / `#2cf4e6`) with orbiting fondue halo. Critical weakspot extension of `head`.
2. `boss_head`: Snarling horned magenta-chitin critic head (`#ff5da2`) with hinged armored jaw, glowing cyan monocle visor, and twin gold side horns. Hitbox tag: `part = 'head'`.
3. `boss_coat_torso`: Executive double-breasted plum-slate armored chef coat (`#2e1a47`) with 8 gold buttons, crimson collar lapel (`#e62e4d`), and central 3-ring chest plasma reactor (`#ff2e55` / `#ffae2b`). Hitbox tag: `part = 'body'`.
4. `boss_inner_chest`: Cybernetic dark-alloy under-chassis with glowing cyan/magenta conduits (revealed or swapped across boss phases).
5. `boss_pauldron_L/R`: Layered ornate gold spiked shoulder pauldrons + crimson epaulettes.
6. `boss_waist_apron`: Segmented dark-plated waist apron with golden belt buckle and detachable `cleaver_scabbard` socket on left hip.
7. `boss_arm_L/R` & `boss_gauntlet_L/R`: Heavy hydraulic upper arms, elbow pistons, gold-trimmed armored gauntlets.
8. `boss_leg_L/R` & `boss_boot_L/R`: Armored thighs, knee greaves, gold-trimmed heavy combat boots.
9. `boss_weapon_cleaver` / `boss_weapon_mixer_flail`: Notched glowing cyan-magenta Plasma Butcher's Cleaver (`weapon_l_socket`) and Industrial Stand-Mixer Planetary Whisk Flail (`weapon_r_socket`).

### 2.4 Human Chef Protagonist — Full Body (`chef_protagonist_body_rig_sheet.png`)
1. `chef_toque`: Tall pleated white baker's toque (`hat_socket`).
2. `chef_head`: Expressive comic-PBR human baker head with light flour dust across cheek.
3. `chef_jacket_torso`: White double-breasted cotton-twill chef coat (`#f4f1ea`) with crimson collar piping (`#c92c3e`) and twin button columns.
4. `chef_apron`: Separate flour-dusted canvas waist apron (`apron_socket`) with rear tie tails.
5. `chef_sleeve_L/R`, `chef_forearm_L/R`, `chef_hand_L/R`: Short-sleeve shoulder bells, rolled-cuff forearms, bare flour-dusted articulated hands.
6. `chef_trousers_L/R`: Dark houndstooth-checkered baker trousers split into thigh and shin segments for clean knee bending / crouch-slide deformation.
7. `chef_clog_L/R`: Black non-slip leather kitchen clogs.

### 2.5 Human Chef Protagonist — First-Person Arms & Hands (`chef_protagonist_fp_arms_rig_sheet.png`)
Exact 1:1 modular match to `createArticulatedChefHand(side)` in `src/game/WeaponModels.ts`:
1. `fp_sleeve_L/R` (`forearmPivot`): Rolled white cotton-twill forearm sleeve (`z = +0.078..+0.180 m`) + folded French cuff (`z = +0.033..+0.083 m`) with crimson lip piping (`z = +0.035 m`) and two convex buttons on the outer (`+s * X`) edge. Bounded `<= 0.22 m` behind wrist to prevent camera near-plane clipping.
2. `fp_wrist_L/R` (`wristPivot` + `wristMesh`): Exposed bare wrist (`z = 0.000..+0.044 m`) & wrist joint pivot separating sleeve rotation from hand flexion.
3. `fp_palm_L/R` (`palm`): Sculpted dorsal-arched anatomical palm (`z = -0.038 m`) with flour dusting, thenar eminence thumb pad, hypothenar heel pad, and 4 dorsal MCP knuckle prominences.
4. `fp_thumb_L/R` (`ThumbRig`): Static `thumb.base` mount at `(-s * 0.028, -0.008, -0.018)` holding a ~48° opposition plane, followed by 3 articulated segments (`cmc` `0.034 m`, `mcp` `0.027 m`, `ip` `0.023 m` + fingernail).
5. `fp_fingers_L/R` (`FingerRig[4]`): Index (`0.075 m`), Middle (`0.083 m`), Ring (`0.077 m`), Pinky (`0.062 m`), each split into 3 phalanges (`proximal = 48%`, `middle = 30%`, `distal = 22%` + trimmed fingernail).

---

## 3. Unified Skeletal Hierarchy & Joint Limits

### 3.1 Humanoid / Biped Character Skeleton (`Chef`, `Trooper`, `Scavenger`, `Gordon-X9`)
```text
root (ground origin y = 0)
└── pelvis (hip center)
    ├── spine_01 (lumbar)
    │   └── spine_02 (chest / torso)
    │       ├── neck
    │       │   └── head (crit hitbox root)
    │       │       ├── jaw (hinge for Gordon-X9 / Scavenger)
    │       │       └── hat_socket (Toque / Holo-Toque)
    │       ├── backpack_socket (Trooper Cryo Pack)
    │       ├── clavicle_L -> upperArm_L -> forearm_L -> hand_L -> weapon_l_socket / shield_l_socket
    │       └── clavicle_R -> upperArm_R -> forearm_R -> hand_R -> weapon_r_socket
    ├── apron_socket (Chef / Scavenger / Gordon-X9 waist apron)
    ├── cleaver_scabbard_socket (Gordon-X9 left hip)
    ├── thigh_L -> shin_L -> foot_L -> toe_L
    └── thigh_R -> shin_R -> foot_R -> toe_R
```

### 3.2 Joint Rotation Limits (Euler XYZ / Local Bone Axes)
| Joint | Pitch (X) | Yaw (Y) | Roll (Z) | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `pelvis` (root tilt) | `-35°..+45°` | `-180°..+180°` | `-20°..+20°` | Reclines backward `-30°` during Destiny Crouch-Slide |
| `spine_01` / `spine_02` | `-25°..+35°` | `-35°..+35°` | `-20°..+20°` | Shared across 2 spine bones for smooth twist |
| `neck` / `head` | `-40°..+35°` | `-65°..+65°` | `-25°..+25°` | `jaw` hinge: `0°..+42°` X-axis |
| `upperArm_L/R` | `-165°..+55°` | `-60°..+85°` | `-45°..+120°` | Clamped by shoulder pauldron clearance on Trooper/Boss |
| `forearm_L/R` (elbow) | `-145°..0°` | `0°` (hinge) | `-80°..+80°` (twist) | Pronation/supination distributed to forearm twist |
| `hand_L/R` (`wristPivot`) | `-65°..+65°` | `-25°..+35°` | `0°` | Independent of `forearmPivot` in `ChefHandRig` |
| `finger.mcp` | `0°..+90°` (`-mcpCurl`) | `±15°` (`-s * splay`) | `0°` | Negative X curls inward toward palm |
| `finger.pip` / `finger.dip` | `0°..+105°` / `0°..+75°` | `0°` | `0°` | Driven by `FingerJointAngles` |
| `thumb.cmc` / `mcp` / `ip` | `0°..+50°` / `0°..+65°` / `0°..+80°` | `0°..+55°` (`cmcOppose`) | `0°` | `thumb.base` static 48° mount never overwritten |
| `thigh_L/R` | `-120°..+35°` | `-35°..+40°` | `-40°..+20°` | Deep flexion for Crouch-Slide & Baker's Lift jump |
| `shin_L/R` (knee) | `0°..+140°` | `0°` | `0°` | Single-axis hinge |
| `foot_L/R` (ankle) | `-45°..+50°` | `±15°` | `±15°` | Clawed/webbed toes flex `±25°` on Alien rigs |

---

## 4. Attachment Sockets & Codebase Mapping

### 4.1 Enemy & Boss Runtime Mapping (`ModelFactory.ts` & `EnemySystem.ts`)
| Asset / Character | `ModelFactory` Return Contract | `EnemySystem` Hitbox & Procedural Animation |
| :--- | :--- | :--- |
| **Gastronome Trooper** | `{ group, body, head, limbs: [legL, armL, legR, armR] }` | `body` (`1.0x`), `head` (`1.95x` crit). `limbs[i].rotation.x` swings `±0.42 rad` (`EnemySystem.ts:508`). |
| **Gordon-X9 (Boss)** | `{ group, body, head, limbs: [legL, armL, legR, armR] }` | `body` (`1.0x`), `head` + Holo-Toque (`1.95x` crit). `limbs[i].rotation.x` swings `±0.36 rad`; spawns phase shockwaves at `<65%` & `<32%` HP. |
| **Pantry Skitter** *(sibling)* | `{ group, body, head, limbs: 6 legPivots }` | 6-legged arachnid with cupcake-liner hat; `limbs` oscillate at `2.2 * animPhase`. |
| **Sheet-Pan Brute** *(sibling)* | `{ group, body, head, shield, limbs: [legL, legR] }` | `shield` (`part = 'shield'`) reduces non-torch/grenade damage to `0.2x` (`CLANG!`). |
| **Vent Stalker** *(sibling)* | `{ group, body, head, limbs: [scytheL, scytheR] }` | Translucent pulsing ribcage phantom (`opacity: 0.22..0.74`). |

### 4.2 First-Person Weapon & Hand Rig Mapping (`WeaponModels.ts`)
- **Hand Rig Factory**: `createArticulatedChefHand(side: 'left' | 'right'): ChefHandRig` (`WeaponModels.ts:449`).
- **Pose Application**: `applyHandPose(handRig, pose, blend)` (`WeaponModels.ts:726`) smoothly interpolates `root.position`, `root.quaternion`, `wristPivot.rotation`, `fingers[0..3]`, and `thumb.{cmc, mcp, ip}` without touching `forearmPivot` or `thumb.base`.
- **Authored Weapon Sockets (`WeaponRigParts.defaultPoses`)**:
  - **Chef's Knife (`createChefKnifeSword`)**: `rightHand` wraps full-tang walnut handle at `pos: [0.026, -0.08, 0.104]`; `leftHand` hidden in idle, sweeps forward on slash/equip.
  - **Frosting Piping Bag (`createFrostingCannon`)**: Dual-hand pastry decorator hold — `rightHand` pinches twisted tail cuff at `[0.048, -0.012, 0.106]`, `leftHand` cradles front coupler cone at `[-0.067, -0.024, -0.142]`.
  - **Kitchen Blowtorch (`createCremeBruleeTorch`)**: `rightHand` grips upper alloy collar at `[0.066, -0.004, 0.048]` with index poised on piezo `trigger` (`z = -0.048`) and thumb near `safetyLatch`.
  - **Flour Sifter Scattergun (`createFlourShotgun`)**: `rightHand` grips contoured D-handle & squeeze `trigger` at `[0.052, -0.082, 0.082]`; `leftHand` animates in during reload to tilt the `ALL-PURPOSE FLOUR` sack (`magazine`).
- **Player Physics Capsule (`PlayerController.ts` & `PhysicsWorld.ts`)**:
  - Capsule `halfHeight = 0.55 m`, `radius = 0.36 m`, `eyeHeight = 1.62 m` (standing), `autostep = 0.45 m`, `maxSlope = 52°`.
  - Speed states mapped to [poses_chef_keyframes.png](../assets/poses/poses_chef_keyframes.png): Walk `7.0 m/s`, Sprint `10.6 m/s`, Crouch `3.8 m/s`, Destiny Crouch-Slide `15.8 m/s` burst, Baker's Lift jump `vy = 8.9 m/s` + featherable glide.
