# Level Layout Metrics — Yum Yum's Bakery & M.V. Epicurean (6-Zone Halo/Destiny Strike)

This specification defines exact 1:1 world coordinates shared between the 2D CAD blueprints (`bible/blueprints/`), the playable Three.js + Rapier3D Strike Gray-Box (`src/game/GrayboxWorld.ts`), and the Strike encounter roster (`src/game/EnemySystem.ts`).

- **Coordinate System:** Right-handed meters (`+X` East, `-X` West, `+Y` Up, `-Z` North / forward progression, `+Z` South).
- **Player Metrics:** Capsule height `1.80m`, eye height `1.62m`, crouch/slide clearance `1.35m` (slide vents built at `1.45m` height), Destiny double-jump apex `~3.2m`, anti-grav jump pad vertical impulse `14.5–17.2 m/s` (`4.4–5.8m` apex).

---

## Act 1 — Yum Yum's Bakery (`16m × 14m × 4.6m`)
- **Bounds:** `X: -8..+8`, `Z: -7..+7`, `Y: 0..4.6`
- **Spawn:** `(0, 0.2, 4.2)` facing North (`-Z`)
- **Center Prep Island:** `(0, 0..1.06, -0.5)` (`6.5m × 2.0m`) — Cookie Dough, Velvet Cake, Crème Brûlée stations
- **Brick Hearth Oven:** `(0, 0..2.6, -6.0)` (`3.2m × 1.7m`)
- **Skylight Abduction Cutout:** `X: -2.4..+2.4`, `Z: -2..+2` open at `Y = 4.6m`
- **POIs:** `POI-01`..`POI-05`

---

## Acts 2–4 — M.V. Epicurean 6-Zone Halo/Destiny Strike (`168m E-W × 264m N-S × 18.5m Vertical`)

Total playable footprint: `X: -84 .. +84`, `Z: +16 .. -248`, `Y: -2.0 .. +15.0`.

### Zone 1 — Detention Block & Security Concourse (`Z: +16 .. -26`, `X: -14 .. +14`)
- **Holding Cell #4 (Spawn):** `X: -5..+5, Z: +6..+16, Y: 0..4.5` — Player spawns at `(0, 0.2, 12.0)`.
  - Laser Force-Field Barrier at `Z = +6.0`; interactive override lock at `(2.4, 1.35, 6.6)`.
  - **Secret Vent Bypass:** Slide/crouch duct on West Cell Wall (`X = -5, Z = +11, H = 1.45m`) looping into the West flank corridor (`X: -13..-5, Z: +6..+13`).
- **2-Tier Cellblock Arena:** `X: -14..+14, Z: +6..-16, H = 8.0m`.
  - Evidence Cart (Chef Knife marker) at `(-3.5, 0.5, 1.5)`; **Recipe Page #1** in East side cell at `(10.5, 1.2, -3.5)`.
  - **Upper Security Catwalk (`Y = 3.8m`):** North overlook (`Z = -12..-16, X = -14..+14`) + West/East wing decks (`X = ±11.5, Z = +2..-12`). Reached via West ramp (`X = -11.5, Z = +2..-6`) or East Jump Pad `(10.5, 0.12, -1.5, boostY = 14.8)`.
- **Exit Airlock Chokepoint:** `X: -5..+5, Z: -16..-26, H = 4.6m`.
- **Encounter 1 (4 Enemies):** 2 Skitters (cellblock pit), 1 Trooper (north pit barricade), 1 Trooper (upper security catwalk `Y = 4.0m`).

### Zone 2 — Cryo-Cargo Conveyor Trench (`Z: -26 .. -82`, `X: -18 .. +18`)
- **Dimensions:** `36m × 56m × 11.0m` — 3 distinct horizontal push lanes (West Flank `X = -13`, Center Conveyor `X = 0`, East Flank `X = +13`).
- **Center Conveyor Spine:** `X: -2.4..+2.4, Z: -32..-74, Y = 0.85m` with staggered shipping container cover blocks (`(±8.5, -38)`, `(±8.5, -50)`, `(±8.5, -62)`, `(0, -70)`).
- **Elevated Crane Gantries (`Y = 4.4m`):**
  - West Gantry (`X: -18..-12.5, Z: -32..-76`), East Gantry (`X: +12.5..+18, Z: -32..-76`), and **Mid-Trench Cross-Bridge** (`X: -12.5..+12.5, Z: -51.5..-56.5`).
  - Accessed via West entry stair ramp (`X = -15.2, Z = -27..-34`) and East anti-grav jump pad `(15.0, 0.12, -33, boostY = 15.6)`.
- **Exploration Pickup:** **Recipe Page #2** on West Gantry Cargo Manifest Alcove `(-15.5, 5.4, -72)`.
- **Encounter 2 (6 Enemies):** 2 Skitters (center trench rush), 2 Troopers (mid-trench cross-bridge `Y = 4.6m`), 1 Stalker (East flank lane), 1 Brute (North trench barricade `Z = -70`).

### Zone 3 — 3-Tier Central Culinary Atrium & Reactor Core (`Z: -82 .. -126`, `X: -22 .. +22`)
- **Dimensions:** `44m × 44m × 14.0m` — Branching Strike hub with 3 vertical combat decks!
- **Tier 1 Ground Floor (`Y = 0`):** Central Reactor Core Plinth (`X: -4..+4, Z: -100..-108`) with Holo-Donut monument + 4 tactical cover barricades at `(±11, -94)` and `(±11, -114)`.
- **Tier 2 Perimeter Mezzanine (`Y = 4.2m`):** Full wraparound `4.5m`-wide balcony ring along all 4 walls (`X = ±19.75`, `Z = -84.25` & `-123.75`), reached via 4 corner jump pads (`(±15.5, 0.12, -88)` and `(±15.5, 0.12, -120)`, `boostY = 15.2`).
- **Tier 3 Upper Reactor Gantry (`Y = 8.4m`):** Cross-bridge spanning `X: -18..+18, Z: -102..-106`, reached via Tier-2 jump pads at `(±18.5, 4.32, -104, boostY = 15.2)`.
  - **Exploration Pickup:** **Recipe Page #3** floating over the Reactor Core at `(0, 9.4, -104)`.
- **North Blast Door Lockout (`Z = -126, X: -6..+6`):** Powered by **West Freezer Coupling** + **East Hydroponics Coupling** (interactive override console at `(7.5, 1.4, -124.2)`).
- **Encounter 3 (6 Enemies):** 2 Skitters (ground floor), 1 Brute (core plinth), 2 Troopers (Tier 2 mezzanine `Y = 4.4m`), 1 Stalker (North blast door flank).

### Zone 4A (West Branch) — Alien Mess Hall, Test Kitchen & Sub-Zero Freezer (`X: -22 .. -84`, `Z: -76 .. -134`)
- **4A-1 Cafeteria Overlook & Entry (`X: -22..-38, Z: -86..-112`):** Splits into lower Test Kitchen entry (`Z = -104`) OR upper ramp (`X = -26..-35, Z = -91`) onto **Cafeteria Overlook Balcony (`Y = 3.8m, X: -36..-48, Z: -86..-93`)**.
- **4A-2 Test Kitchen Comedy Arena (`X: -38..-68, Z: -86..-124, H = 8.5m`):** 4 stainless islands, Speed-10 Stand Mixer table `(-54, 0.55, -104)`, Rolling Pin table `(-48, 0.55, -96)`, Microwave table `(-60, 0.55, -112)`.
  - **Secret Pantry Vent:** Slide-under duct (`X = -56, Z = -86, H = 1.45m`) opening into hidden **Dry Goods Vault (`X: -64..-48, Z: -76..-86`)** containing **Recipe Page #4** `(-56, 1.2, -80)`.
- **4A-3 Sub-Zero Walk-In Freezer (`X: -68..-84, Z: -94..-134, H = 7.0m`):** Tall hanging frost-rack cover fins, **Recipe Page #5** at `(-80, 1.2, -98)`, and **West Power Coupling Console** at `(-78, 1.3, -126)`.
- **Zero-Backtrack Return Loop:** North-West **Cryo Service Bypass** (`X: -68..-22, Z: -124..-134`) returns straight back to Atrium North-West!
- **Encounter 4A (8 Enemies):** 2 Comedy Troopers (Mixer & Rolling Pin), 2 Skitters, 1 Brute (Test Kitchen), 2 Cryo Stalkers + 1 Brute (Sub-Zero Freezer ambush).

### Zone 4B (East Branch) — Hydroponics Bio-Dome & Spice Irrigation Chasm (`X: +22 .. +84`, `Z: -86 .. -134`)
- **4B-1 Entry Overlook (`X: +22..+38, Z: -98..-110, Y = 0`):** Wide stepped ramps descend into the sunken Bio-Dome basin.
- **4B-2 Sunken Bio-Dome Basin (`X: +38..+70, Z: -86..-124, Y = -2.0m, H = 14.5m`):** 6 bioluminescent spice vats, sunken water-caustics floor, **Recipe Page #6** on northern water island `(56, -0.7, -120)`.
- **Mid-Tier Suspended Bridges (`Y = 2.2m`):** Cross-shaped chasm catwalks (`X: 42..68, Z: -104` and `X: 55, Z: -90..-118`) reached via basin jump pads `(44, -1.88, -104)` and `(64, -1.88, -104, boostY = 15.5)`.
- **4B-3 Upper Irrigation Control Deck (`X: +68..+84, Z: -90..-124, Y = 6.0m`):** Reached via mid-bridge jump pads `(62, 2.32, -96)` and `(62, 2.32, -112, boostY = 15.2)`. Holds **East Power Coupling Console** at `(78, 7.3, -114)`.
- **Zero-Backtrack Return Loop:** Elevated **North-East Irrigation Walkway (`X: +22..+70, Z: -124..-134, Y = 4.2m`)** connects down from Control Deck straight onto the **Atrium Tier 2 Mezzanine**!
- **Encounter 4B (7 Enemies):** 2 Stalkers (sunken basin `Y = -2.0m`), 2 Troopers (mid bridges `Y = 2.4m`), 2 Skitters + 1 Brute (Upper Control Deck `Y = 6.2m`).

### Zone 5 — Orbital Viewing Promenade (Pre-Boss Gauntlet) (`Z: -126 .. -184`, `X: -16 .. +16`)
- **Stepped Ascending Architecture (`32m × 58m`, panoramic space viewports on East & West walls):**
  - South Entry Plaza (`Z: -126..-142, Y = 0.0m`) → Ramp 1 (`Z: -142..-150`) → Mid-Promenade (`Z: -150..-164, Y = 1.5m`) → Ramp 2 (`Z: -164..-172`) → Bridge Airlock Terrace (`Z: -172..-184, Y = 3.0m`).
  - Elevated **Flank Sniper Alcoves** (`X = ±13.5, Y = 4.5m, Z: -152..-166`) + Pre-Boss Armory/Croissant Alcove (`(-11, 3.0, -178)`).
- **Encounter 5 — Honor Guard Gauntlet (6 Enemies):** 2 Skitters, 2 Elevated Troopers (`Y = 4.7m`), 1 Stalker, 2 Heavy Brute Honor Guards at the Airlock Terrace (`Y = 3.1m`).

### Zone 6 — Grand Galley Bridge Sanctum & Escape Hangar (`Z: -184 .. -248`, `X: -24 .. +24`)
- **Boss Arena Floor (`48m × 52m`, `Y = 3.0m`, `Z: -184..-236`, Ceiling `Y = 15.0m`):**
  - 6 tactical cover pillars (`(±10, 5.2, -196/-210/-224)`), 2 sheltered side galley alcoves (`X = ±20, Z = -208`).
  - Panoramic Space Viewport (`Z = -236`) facing the giant ringed gas giant at `(-14, 24, -310)`.
- **Wraparound Upper U-Catwalks (`Y = 7.4m`):** West (`X = -19.5, Z = -192..-226`), East (`X = +19.5, Z = -192..-226`), South Overlook Balcony (`Z = -192, X = -19.5..+19.5`). Accessed via **4 Anti-Grav Jump Pads** (`(±19.5, 3.12, -188)` and `(±19.5, 3.12, -230)`, `boostY = 16.5`).
- **Executive Boss Dais (`0, 3.45, -230`, `12m × 7m`):** **Grand Overlord Gordon-X9** spawns at `(0, 4.0, -230)` and drops **Recipe Page #7**.
- **Escape Shuttle Hangar Bay (`X: +12..+24, Z: -234..-248, Y = 3.0m`):** Clear of the East catwalk (`Z = -226`); houses the Escape Drop-Shuttle at `(18, 5.3, -242)`.

---

## Canonical 20 Point-of-Interest (POI) Directory
- `POI-01`..`POI-05`: Act 1 Bakery (Spawn, Prep Island, Brick Oven, Storefront Window, Skylight)
- `POI-06`: Zone 1 — Holding Cell #4 & Secret Vent Bypass
- `POI-07`: Zone 1 — 2-Tier Cellblock Pit & Security Catwalk
- `POI-08`: Zone 2 — Cryo-Cargo Conveyor Trench (South Entry 3-Lane View)
- `POI-09`: Zone 2 — Mid-Trench Overhead Cross-Bridge & Gantry Sightline
- `POI-10`: Zone 3 — 3-Tier Central Culinary Atrium & Holo-Donut Core
- `POI-11`: Zone 3 — Tier 3 Upper Reactor Gantry & Recipe Page #3
- `POI-12`: Zone 4A — Mess Hall Cafeteria Overlook & Test Kitchen
- `POI-13`: Zone 4A — Speed-10 Stand Mixer Comedy Arena & Secret Pantry Vent
- `POI-14`: Zone 4A — Sub-Zero Walk-In Freezer & West Power Coupling
- `POI-15`: Zone 4B — Hydroponics Sunken Bio-Dome Basin & Spice Vats
- `POI-16`: Zone 4B — Hydroponics Mid Bridges & Upper Control Deck (East Coupling)
- `POI-17`: Zone 5 — Orbital Viewing Promenade Ascending Gauntlet
- `POI-18`: Zone 6 — Grand Galley Bridge Entrance & Mirror Runway
- `POI-19`: Zone 6 — Grand Galley Bridge Upper U-Catwalk Overlook
- `POI-20`: Zone 6 — Boss Dais (Gordon-X9) & Escape Shuttle Hangar Bay
