# Yum Yum's Bakery — Master Game Bible & Gray-Box Blockout Index

> **High Concept**: *Yum Yum's Bakery* is a stylized comic-PBR first-person shooter blending *Spider-Verse* inked halftone visual punch with *Destiny*-grade vertical FPS traversal and *Prey*-inspired retrofitted culinary weaponry. After finishing morning baking batches in his cozy Earth bakery, a Baker is abducted aboard the alien mothership ***M.V. Epicurean***—fighting back through 4 interconnected wings with jury-rigged kitchen gear to recover all 7 stolen pages of Grandmother's Recipe Book and defeat **Grand Overlord Gordon-X9**.

---

## 1. Locked Visual Style & Non-Duplication Policy

### 1.1 Visual Pillars
- **Stylized Comic-PBR**: *Spider-Verse* inked comic realism paired with crisp PBR roughness/metallic separation and warm-amber vs. cyan/magenta rim lighting (`SpiderVerseShader.ts`, `ProceduralPBR.ts`).
- **90% Unmistakable Earth Kitchen Tool / 10% Subtle Jury-Rigged Alien Tech**: Weapons and hero props read immediately as authentic culinary hardware (riveted walnut handles, canvas pastry bags, cast-iron waffle grids, brushed brass nozzles, cherry-red enamel mixers) retrofitted with small clamped cryo-capacitors, taped violet cells, or hairline plasma filaments—never generic sci-fi guns.
- **Studio Turnaround & Modular Rigging Standards**:
  - Weapon & Hero Prop sheets: **16:9 widescreen**, **pure solid `#FFFFFF` studio background**, same-scale orthographic views (Left Profile, Right Profile, Top-Down, Front/End View, 3/4 Hero Perspective), zero hands, zero clutter, zero garbled text.
  - Character sheets: **pure `#FFFFFF` background**, physically separated modular articulated parts (head/helmet, torso, upper/lower limbs, hands/gauntlets, aprons/armor) ready for skeletal weighting and socket attachment.

### 1.2 Non-Duplication Policy (Existing Approved Baseline)
The **9 existing approved concept and weapon turnaround images** (plus `concept_board.md`, `weapon_turnarounds.md`, and the approved mobile dual-stick HUD reference screenshot) remain in their original canonical directory and are linked directly below **without copying, moving, or overwriting them inside `bible/`**.

| Category | Asset | Canonical Path |
| :--- | :--- | :--- |
| **Style Guide** | Scene Concepts & Visual Pillars | [concept_board.md](C:/Users/e4ric/.gemini/antigravity/brain/382d544e-fe81-4bf6-bbeb-492fe8d38ec0/concept_board.md) |
| **Style Guide** | Original 5 Weapon Turnaround Specs | [weapon_turnarounds.md](C:/Users/e4ric/.gemini/antigravity/brain/382d544e-fe81-4bf6-bbeb-492fe8d38ec0/weapon_turnarounds.md) |
| **Mobile UI Baseline** | Approved Dual-Stick Mobile HUD Screenshot | [media_1798250650310_7fc45514.jpg](C:/Users/e4ric/.gemini/antigravity/brain/382d544e-fe81-4bf6-bbeb-492fe8d38ec0/.user_uploaded/media_1798250650310_7fc45514.jpg) |
| **Concept #1** | Act 1 — Yum Yum's Bakery Concept | [yum_yums_bakery_act1_concept_v2_1798249676659.jpg](C:/Users/e4ric/.gemini/antigravity/brain/382d544e-fe81-4bf6-bbeb-492fe8d38ec0/yum_yums_bakery_act1_concept_v2_1798249676659.jpg) |
| **Concept #2** | Act 2 — Detention Corridor + Piping Bag | [yum_yums_bakery_act2_corridor_1798249654362.jpg](C:/Users/e4ric/.gemini/antigravity/brain/382d544e-fe81-4bf6-bbeb-492fe8d38ec0/yum_yums_bakery_act2_corridor_1798249654362.jpg) |
| **Concept #3** | Act 3 — Mess Hall + Blowtorch | [yum_yums_bakery_act3_mess_hall_v2_1798249675238.jpg](C:/Users/e4ric/.gemini/antigravity/brain/382d544e-fe81-4bf6-bbeb-492fe8d38ec0/yum_yums_bakery_act3_mess_hall_v2_1798249675238.jpg) |
| **Concept #4** | Act 4 — Grand Galley Bridge Boss + Chef's Knife | [yum_yums_bakery_act4_galley_bridge_boss_1798249655963.jpg](C:/Users/e4ric/.gemini/antigravity/brain/382d544e-fe81-4bf6-bbeb-492fe8d38ec0/yum_yums_bakery_act4_galley_bridge_boss_1798249655963.jpg) |
| **Approved Weapon #1** | Flour Sifter Scattergun Turnaround | [flour_sifter_scattergun_turnaround_v2_1798250316857.jpg](C:/Users/e4ric/.gemini/antigravity/brain/382d544e-fe81-4bf6-bbeb-492fe8d38ec0/flour_sifter_scattergun_turnaround_v2_1798250316857.jpg) |
| **Approved Weapon #2** | Retro Electric Hand Mixer Turnaround | [retro_hand_mixer_turnaround_v3_1798250340872.jpg](C:/Users/e4ric/.gemini/antigravity/brain/382d544e-fe81-4bf6-bbeb-492fe8d38ec0/retro_hand_mixer_turnaround_v3_1798250340872.jpg) |
| **Approved Weapon #3** | Cookie Press / Spritz Gun Turnaround | [cookie_press_spritz_gun_turnaround_1798250377753.jpg](C:/Users/e4ric/.gemini/antigravity/brain/382d544e-fe81-4bf6-bbeb-492fe8d38ec0/cookie_press_spritz_gun_turnaround_1798250377753.jpg) |
| **Approved Weapon #4** | Café Whipped Cream Siphon Turnaround | [whipped_cream_siphon_turnaround_final_1798250335014.jpg](C:/Users/e4ric/.gemini/antigravity/brain/382d544e-fe81-4bf6-bbeb-492fe8d38ec0/whipped_cream_siphon_turnaround_final_1798250335014.jpg) |
| **Approved Weapon #5** | Heavy Wooden Rolling Pin Turnaround | [heavy_wooden_rolling_pin_turnaround_v2_1798250317737.jpg](C:/Users/e4ric/.gemini/antigravity/brain/382d544e-fe81-4bf6-bbeb-492fe8d38ec0/heavy_wooden_rolling_pin_turnaround_v2_1798250317737.jpg) |

---

## 2. Weapon Turnarounds & Moving-Parts Spec

- **Technical Specification**: [weapons_moving_parts.md](specs/weapons_moving_parts.md) — covers pivot axes, fire/idle/reload choreography, `ChefHandRig` articulation, and diegetic gauges for all 6 new weapons plus cross-references to the 5 approved weapons above.

| Weapon | Role | 90% Earth Base + 10% Alien Mod | Turnaround Sheet |
| :--- | :--- | :--- | :--- |
| **Chef's Knife** | Slot 1 Melee + Lunge | 8-inch stainless blade, walnut handle + spine cyan plasma filament & bolster capacitor | [chef_knife_turnaround.png](assets/weapons/chef_knife_turnaround.png) |
| **Frosting Piping Bag** | Slot 2 Cryo-Bolter | Canvas pastry bag, pink buttercream, `#1M` star tip + clamped cyan micro-pressure collar | [frosting_piping_bag_turnaround.png](assets/weapons/frosting_piping_bag_turnaround.png) |
| **Kitchen Blowtorch** | Slot 3 Thermal Lance | Brass/steel brûlée nozzle, cream/red butane tank + taped violet cell & pilot ring | [kitchen_blowtorch_turnaround.png](assets/weapons/kitchen_blowtorch_turnaround.png) |
| **Cast-Iron Waffle Iron Shield** | Defensive Parrying Gear | Seasoned hinged clamshell cast-iron waffle grid + subtle cyan deflector rim coil | [waffle_iron_shield_turnaround.png](assets/weapons/waffle_iron_shield_turnaround.png) |
| **Espresso Steam Wand** | Cryo-Steam Disruptor | Articulated chrome steam wand, portafilter, brass valve + clamped cryo-condenser vial | [espresso_steam_wand_turnaround.png](assets/weapons/espresso_steam_wand_turnaround.png) |
| **Pie Server Boomerang** | Thrown Precision Returner | Serrated triangular stainless pie server, rosewood handle + violet-cyan gyro-return ring | [pie_server_boomerang_turnaround.png](assets/weapons/pie_server_boomerang_turnaround.png) |

---

## 3. Hero Prop Same-Scale Turnarounds

| Hero Prop | Scene Placement | Turnaround Sheet |
| :--- | :--- | :--- |
| **Cherry-Red Stand Mixer** | Bakery Counter (`[-5.8, 1.06, -5.6]`) & Mess Hall Speed-10 Vignette (`[-31, 1.12, -33]`) | [prop_stand_mixer_turnaround.png](assets/props/prop_stand_mixer_turnaround.png) |
| **Brick Hearth Oven** | Bakery North Back Wall (`[0.0, 1.30, -6.0]`) | [prop_brick_oven_turnaround.png](assets/props/prop_brick_oven_turnaround.png) |
| **Recipe Book Page & Pedestal** | Bakery Counter (`[+4.5, 1.15, -5.6]`) & 7 Stolen Pages aboard *M.V. Epicurean* | [prop_recipe_pedestal_turnaround.png](assets/props/prop_recipe_pedestal_turnaround.png) |
| **Holding Cell Laser Lock** | Detention Cell Force-Field Override Panel (`[2.2, 1.35, -2.1]`) | [prop_laser_lock_turnaround.png](assets/props/prop_laser_lock_turnaround.png) |

---

## 4. Separated Riggable Character Sheets & Action/Pose Keyframes

- **Rigging & Socket Specification**: [character_parts_rigging.md](specs/character_parts_rigging.md) — modular part inventories, skeletal hierarchies, joint limits, weapon/apron/hat sockets, and `ModelFactory.ts` / `WeaponModels.ts` bindings.

### 4.1 Separated Modular Character Sheets
| Character | Modular Breakdown | Sheet |
| :--- | :--- | :--- |
| **Mothership Gastronome Trooper** | Helmet/head, chest armor, pauldrons, arms, quilted oven-mitt gauntlets, legs/boots, cryo tank | [alien_trooper_rig_sheet.png](assets/characters/alien_trooper_rig_sheet.png) |
| **Mess Hall Scavenger / Baker** | Crooked toque, 3-eyed head, torso, separate stained apron, arms, 3-fingered hands, whisk/ladle | [alien_scavenger_rig_sheet.png](assets/characters/alien_scavenger_rig_sheet.png) |
| **Grand Overlord Gordon-X9** | Holographic toque, critic head/monocle, executive coat, inner cyber-chassis, waist apron, cleaver/whisk | [gordon_x9_rig_sheet.png](assets/characters/gordon_x9_rig_sheet.png) |
| **Human Chef Protagonist (Body)** | Pleated toque, head, double-breasted jacket, flour-dusted apron, arms/hands, checkered trousers, clogs | [chef_protagonist_body_rig_sheet.png](assets/characters/chef_protagonist_body_rig_sheet.png) |
| **Human Chef Protagonist (FP Arms)** | Rolled-cuff sleeves, wrist joints, anatomical palms, articulated thumbs & 4×3 phalanges (`ChefHandRig`) | [chef_protagonist_fp_arms_rig_sheet.png](assets/characters/chef_protagonist_fp_arms_rig_sheet.png) |

### 4.2 Character Action & Comedy Keyframe Sheets
| Sheet | Keyframe Strip (6 Poses Left → Right) | Asset |
| :--- | :--- | :--- |
| **Human Chef Action Keyframes** | Idle Ready, Sprint Forward, Destiny Crouch-Slide, ADS Precision Aim, Weapon Fire/Slash, Reload/Equip | [poses_chef_keyframes.png](assets/poses/poses_chef_keyframes.png) |
| **Alien Crew Comedy & Combat Keyframes** | Trooper Patrol/Aim, Blaster Recoil, Frosted/Brûléed Flinch, Rolling-Pin Binoculars, Speed-10 Mixer Panic, Oven-Mitt Admiration | [poses_aliens_comedy_keyframes.png](assets/poses/poses_aliens_comedy_keyframes.png) |

---

## 5. Surface Texture Swatch Grids & Additional Wing Concept

### 5.1 Extracted Seamless Surface Texture Swatch Grids (3×2 Comic-PBR)
| Environment | 6 Seamless Swatches | Asset |
| :--- | :--- | :--- |
| **Act 1: Yum Yum's Bakery** | Checkerboard Quarry Tile, Aged Red Brick, Butcher-Block Oak, Striped Cream/Terracotta Wallpaper, Hammered Copper & Cast Iron, Flour-Dusted Dough & Red Velvet | [textures_bakery_swatches.png](assets/textures/textures_bakery_swatches.png) |
| **Acts 2–4: *M.V. Epicurean*** | Ribbed Slate-Navy Hull, Grated Metal Decking, Wet Cryo Caustic Floor, Yellow-Black Hazard Striping, Bioluminescent Hydroponics Bark/Spore, Iridescent Chitin | [textures_epicurean_swatches.png](assets/textures/textures_epicurean_swatches.png) |

### 5.2 Additional *M.V. Epicurean* Wing Environment Concept
- **Act 2/3 Holding Cell & Cryo-Hydroponics Wing**: [concept_holding_cell_cryo_wing.png](assets/concepts/concept_holding_cell_cryo_wing.png) — 16:9 stylized comic-PBR render bridging the sparking Holding Cell laser lock & Chef's Knife evidence cart into the multi-level Cryo-Hydroponics spice vats, caustic reflection basin, and anti-grav jump pad catwalks.

---

## 6. 2D Architectural Level Blueprints & Spatial Metrics

- **Layout Metrics Specification**: [level_layout_metrics.md](specs/level_layout_metrics.md) — full 6-Zone Halo/Destiny Strike architecture (`168m × 264m`, 4 vertical tiers from `-2.0m` to `+8.4m`, 16 jump pads, 38+ live Strike enemies + Gordon-X9, zero-backtrack return loops, secret vents, and `POI-01`..`POI-20` index).

| Drawing | View & Scale | SVG Source | 2560×1440 PNG Render |
| :--- | :--- | :--- | :--- |
| **Bakery Top-Down** | `16m × 14m` Arena Flow (`1m = 48px`) | [bakery_topdown_blueprint.svg](blueprints/bakery_topdown_blueprint.svg) | [bakery_topdown_blueprint.png](blueprints/bakery_topdown_blueprint.png) |
| **Bakery Side Cut-Through** | `Z-Y` Longitudinal + `X-Y` Inset (`1m = 62px`) | [bakery_side_cutaway_blueprint.svg](blueprints/bakery_side_cutaway_blueprint.svg) | [bakery_side_cutaway_blueprint.png](blueprints/bakery_side_cutaway_blueprint.png) |
| ***M.V. Epicurean* 6-Zone Strike Top-Down** | `168m × 264m` 6-Zone Strike Plan (`1m = 4.72px`) | [epicurean_topdown_blueprint.svg](blueprints/epicurean_topdown_blueprint.svg) | [epicurean_topdown_blueprint.png](blueprints/epicurean_topdown_blueprint.png) |
| ***M.V. Epicurean* 6-Zone Strike Cut-Through** | Spine `A-A` (`264m`) + E-W Cross-Section `B-B` (`168m`) | [epicurean_side_cutaway_blueprint.svg](blueprints/epicurean_side_cutaway_blueprint.svg) | [epicurean_side_cutaway_blueprint.png](blueprints/epicurean_side_cutaway_blueprint.png) |

---

## 7. Playable Three.js + Rapier3D Gray-Box Blockout & 18 POI Gallery

### 7.1 Running & Playtesting the Gray-Box Blockout
1. Start the dev server from `C:\Users\e4ric\.gemini\antigravity\scratch\yum-yums-bakery`:
   ```powershell
   npm.cmd run dev
   ```
2. Launch directly via URL or Title Screen:
   - **Title Screen**: Click **`GRAY-BOX BLOCKOUT`** inside `.menu-actions`.
   - **Bakery Gray-Box**: `http://localhost:5173/?mode=graybox&wing=bakery`
   - ***M.V. Epicurean* Gray-Box**: `http://localhost:5173/?mode=graybox&wing=ship`
   - **Mobile Landscape Dual-Stick HUD Check**: `http://localhost:5173/?mode=graybox&wing=bakery&touch=1`
3. **Controls & Inspection API**:
   - Press **`G`** (or click the desktop-only wing-switch pill) to toggle between `BAKERY GRAY-BOX` and `M.V. EPICUREAN GRAY-BOX`.
   - Full `PlayerController` + Rapier3D physics (`WASD`, `Shift` sprint, `C` / `Ctrl` crouch-slide, `Space` jump / double-jump / glide, auto-mantle, and jump pads: `boostY = 14.5` in Hydroponics, `boostY = 16.2` in Wing 4 Bridge).
   - Programmatic inspection hook on `window.__YYB_GRAYBOX__`: `loadWing(wing)`, `setCameraPose(pos, lookAt)`, `teleportPlayer(pos, yaw)`, `getPlayerState()`, and `getHudState()`.

### 7.2 Mobile Dual-Stick HUD Preservation Check
- **Verification Capture (`844×390`, `?mode=graybox&wing=bakery&touch=1`)**: [mobile_hud_graybox_check.png](screenshots/graybox/mobile_hud_graybox_check.png) — confirms `#hud-root.touch-layout` and `#touch-controls` preserve the approved dual-stick layout ([reference screenshot](C:/Users/e4ric/.gemini/antigravity/brain/382d544e-fe81-4bf6-bbeb-492fe8d38ec0/.user_uploaded/media_1798250650310_7fc45514.jpg)) with zero overlap.

### 7.3 20 Canonical POI Gray-Box Screenshots

#### Act 1: Yum Yum's Bakery (`POI-01` .. `POI-05`)
| POI | Location & Framing | Screenshot |
| :--- | :--- | :--- |
| `POI-01` | Player spawn `(0, 0.2, 4.2)` looking North toward prep island & Brick Oven | [poi_01_bakery_spawn_overview.png](screenshots/graybox/poi_01_bakery_spawn_overview.png) |
| `POI-02` | Central Butcher-Block Prep Island (Cookie / Cake / Brûlée) + Mixer & Book counters | [poi_02_bakery_prep_island.png](screenshots/graybox/poi_02_bakery_prep_island.png) |
| `POI-03` | Brick Hearth Oven `(0, 1.3, -6.0)` & north back-wall lane sightline | [poi_03_bakery_brick_oven_backwall.png](screenshots/graybox/poi_03_bakery_brick_oven_backwall.png) |
| `POI-04` | Looking South toward Pastry Display Case `(-4.2, 3.6)` & Storefront Window (`Z = +7`) | [poi_04_bakery_storefront_window.png](screenshots/graybox/poi_04_bakery_storefront_window.png) |
| `POI-05` | Upward diagonal view of `4.8m × 4.0m` Skylight Cutout & saucer abduction shaft | [poi_05_bakery_skylight_vertical.png](screenshots/graybox/poi_05_bakery_skylight_vertical.png) |

#### Acts 2–4: *M.V. Epicurean* 6-Zone Strike (`POI-06` .. `POI-20`)
| POI | Strike Zone & Framing | Screenshot |
| :--- | :--- | :--- |
| `POI-06` | Zone 1 Detention — Holding Cell #4 `(0, 12)` & West Secret Vent Bypass | [poi_06_ship_holding_cell_vent.png](screenshots/graybox/poi_06_ship_holding_cell_vent.png) |
| `POI-07` | Zone 1 Detention — 2-Tier Cellblock Pit & Upper Security Catwalk (`Y = 3.8m`) | [poi_07_ship_detention_cellblock.png](screenshots/graybox/poi_07_ship_detention_cellblock.png) |
| `POI-08` | Zone 2 Cargo Trench — South Entry 3-Lane Conveyor Push & Shipping Crates | [poi_08_ship_cargo_trench_entry.png](screenshots/graybox/poi_08_ship_cargo_trench_entry.png) |
| `POI-09` | Zone 2 Cargo Trench — Elevated Crane Gantries & Mid-Trench Cross-Bridge (`Y = 4.4m`) | [poi_09_ship_cargo_crossbridge.png](screenshots/graybox/poi_09_ship_cargo_crossbridge.png) |
| `POI-10` | Zone 3 Atrium Hub — 3-Tier Central Culinary Atrium & Holo-Donut Reactor Core | [poi_10_ship_atrium_3tier_hub.png](screenshots/graybox/poi_10_ship_atrium_3tier_hub.png) |
| `POI-11` | Zone 3 Atrium Hub — Tier 3 Upper Reactor Gantry (`Y = 8.4m`) & Recipe Page #3 | [poi_11_ship_atrium_tier3_gantry.png](screenshots/graybox/poi_11_ship_atrium_tier3_gantry.png) |
| `POI-12` | Zone 4A West — Cafeteria Overlook Balcony (`Y = 3.8m`) surveying Test Kitchen | [poi_12_ship_messhall_overlook.png](screenshots/graybox/poi_12_ship_messhall_overlook.png) |
| `POI-13` | Zone 4A West — Speed-10 Stand Mixer Comedy Arena & Secret Pantry Vent | [poi_13_ship_messhall_mixer_vent.png](screenshots/graybox/poi_13_ship_messhall_mixer_vent.png) |
| `POI-14` | Zone 4A West — Sub-Zero Walk-In Freezer, Frost Racks & West Power Coupling | [poi_14_ship_subzero_freezer.png](screenshots/graybox/poi_14_ship_subzero_freezer.png) |
| `POI-15` | Zone 4B East — Hydroponics Sunken Bio-Dome Basin (`Y = -2.0m`) & Spice Vats | [poi_15_ship_hydroponics_sunken_basin.png](screenshots/graybox/poi_15_ship_hydroponics_sunken_basin.png) |
| `POI-16` | Zone 4B East — Upper Irrigation Control Deck (`Y = 6.0m`) & East Power Coupling | [poi_16_ship_hydroponics_control_deck.png](screenshots/graybox/poi_16_ship_hydroponics_control_deck.png) |
| `POI-17` | Zone 5 Promenade — Stepped Ascending Orbital Viewing Gauntlet (`0 → 1.5 → 3.0m`) | [poi_17_ship_orbital_promenade.png](screenshots/graybox/poi_17_ship_orbital_promenade.png) |
| `POI-18` | Zone 6 Grand Bridge — Entrance Runway, 6 Cover Pillars & Ringed Gas Giant | [poi_18_ship_bridge_entrance_runway.png](screenshots/graybox/poi_18_ship_bridge_entrance_runway.png) |
| `POI-19` | Zone 6 Grand Bridge — Wraparound Upper U-Catwalk Overlook (`Y = 7.4m`) | [poi_19_ship_bridge_upper_catwalk.png](screenshots/graybox/poi_19_ship_bridge_upper_catwalk.png) |
| `POI-20` | Zone 6 Grand Bridge — Boss Dais (Gordon-X9) & NE Escape Shuttle Hangar Bay | [poi_20_ship_bridge_boss_shuttle.png](screenshots/graybox/poi_20_ship_bridge_boss_shuttle.png) |

---

## 8. Gate 1 Verification Suite

All Master Game Bible and Playable Gray-Box Blockout checks are automated in `scripts/`:
- **Blueprint SVG → PNG Render**: `node scripts/render-blueprints.mjs`
- **Gray-Box Playtest, Mobile UI & 18 POI Capture**: `node scripts/verify-graybox.mjs`
- **Bible Integrity & Non-Duplication Audit**: `node scripts/verify-bible.mjs`
