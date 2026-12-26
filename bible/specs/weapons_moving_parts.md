# Yum Yum's Bakery — Weapons Moving Parts, Rigging & Choreography Spec

This specification defines the **90% Earth kitchen tool / 10% subtle jury-rigged alien tech** mechanical design, pivot axes, fire/idle/reload animation choreography, and diegetic gauges for all **6 new weapon turnarounds** generated in Milestone M1, plus a cross-reference summary of the **5 existing approved weapons**.

---

## Shared First-Person Rig & Animation Architecture

Grounded in `src/game/WeaponModels.ts` and `src/game/WeaponSystem.ts`:

- **Coordinate Convention (Weapon-Rig Local Space)**:
  - `-Z`: Forward toward muzzle / blade tip (aim direction)
  - `+Z`: Rear toward player / handle pommel
  - `+Y`: Upward
  - `+X`: Rightward
- **Global Viewmodel Dynamics (`WeaponSystem.ts`)**:
  - 2nd-order damped spring physics (`recoilPosZ`, `recoilPitch`, `airDropPos`) scaled by per-weapon `weight`.
  - Smooth `adsBlend` interpolation between `hipPos`/`hipRot` and `adsPos`/`adsRot`.
  - Idle breathing (`1.9 rad/s` sine modulation on `Y`, `pitch`, and finger curl), sprint cant, and crouch-slide roll (`slideCantZ = 0.46 rad`).
  - Articulated `ChefHandRig` (`forearmPivot`, independent `wristPivot`, opposable `thumb`, and 4 `fingers` driven via `applyHandPose`).
- **Diegetic Gauge (`WeaponRig.gauge`)**:
  - Every weapon exposes an integrated visual indicator (`gauge` mesh + physical depletion/charge parts such as frosting volume or flour mound height) so players read ammo/heat/charge directly on the tool.

---

## Part 1 — New Weapon Turnarounds (M1)

### 1. Chef's Knife *(Slot 1 — Cryo-Edge Melee & Heavy Lunge)*

- **Turnaround Sheet**: ![Chef's Knife Turnaround](../assets/weapons/chef_knife_turnaround.png)
- **Combat Role**: Fast 3-hit directional melee combo (`fireRate: 0.34 s`, `damage: 58`, `range: 3.4 m`) + Right-Click Heavy Forward Lunge (`1.45×` cooldown, forward velocity impulse `+11.2 m/s`).
- **Earth Base (90%)**: Forged 8-inch French/Gyuto brushed stainless-steel triangular blade with curved belly, heel choil, subtle flour dusting near the heel, forged tapered bolster, full-tang steel spine, and triple brass-riveted dark walnut wood handle.
- **Alien Mod (10%)**: Hairline glowing cyan plasma filament (`#2cf4e6`) recessed cleanly along the upper flat spine, wired to a miniature hose-clamped dark-alloy micro-capacitor cylinder tucked at the blade bolster.
- **Moving Mechanical Parts & Pivot Axes**:
  - `bladePivot` (`[0, -0.08, 0.05]`, centered in right-hand grip): Whole knife assembly pivots here for melee slash arcs and reload twirl.
    - **Z-axis / Y-axis**: 3-step combo swing (`comboStep 0`: slash left-up `rotZ +1.15, rotY +0.72`; `comboStep 1`: backhand slash `rotZ -1.05, rotY -0.65`; `comboStep 2`: overhead chop `rotX -1.25`).
    - **Y-axis (`0..2π`)**: Full `360°` inspection/flourish flip during `p ∈ [0.45, 0.85]` of reload.
  - `spinCore` (`[0, 0.092, 0.018]` at bolster): Bolster micro-capacitor ring continuously orbits on `Y` (`3.5 rad/s` idle, `12.0 rad/s` during Overdrive) and `X` (`1.8 rad/s`).
- **Fire / Idle / Reload Choreography**:
  - **Idle**: Right hand wraps full-tang handle (`rot: [0.06, -0.16, -1.48]`); left hand hidden off-screen. Bolster micro-capacitor hums and spins gently.
  - **Fire (LMB / RMB)**: Instant finger clench (`mcpCurl +0.14*s`, `pipCurl +0.16*s`), wrist flexion (`-0.16*s`), and glowing cyan (or amber on heavy RMB lunge) slash arc spawned along the blade plane.
  - **Reload / Flourish (`0.70 s`)**:
    - `0.00–0.48`: Knife cants diagonally (`reloadTiltZ = 0.34`); left hand enters from `-X` and wipes clean along the blade flat (`Y: 0.025 → 0.18`).
    - `0.45–0.85`: Right fingers relax (`-38%` curl) while `bladePivot` executes a clean `360°` Y-axis twirl with slight `0.035 m` toss lift.
    - `0.85–1.00`: Right hand smoothly re-clamps handle and settles to hip pose.
- **Diegetic Gauge**: `gauge` spine plasma filament (`0.195 m` along blade spine) shines cyan (`#2cf4e6`) during normal combat and shifts to radiant amber-gold (`#ffae2b`) during 450°F Overdrive.

---

### 2. Frosting Piping Bag *(Slot 2 — Automatic Buttercream Bolt Projector)*

- **Turnaround Sheet**: ![Frosting Piping Bag Turnaround](../assets/weapons/frosting_piping_bag_turnaround.png)
- **Combat Role**: Rapid automatic projectile/ray-bolter (`magSize: 24`, `fireRate: 0.145 s`, `damage: 22`, `range: 55 m`).
- **Earth Base (90%)**: 16-inch translucent pleated cream-white canvas/silicone conical pastry bag filled visibly with strawberry-pink buttercream swirl, twisted gathered fabric tail tied with a red elastic band, white polymer coupler, and 12-point fluted stainless `#1M` star piping nozzle tip with a piped rosette swirl.
- **Alien Mod (10%)**: Slim dark-slate anodized micro-pressure regulator collar (`bolt`) clamped cleanly around the front coupler neck (`z = -0.31`) with a glowing cyan pressure indicator bead and micro feed tube.
- **Moving Mechanical Parts & Pivot Axes**:
  - `magazine` / `bagBody` (`[0, 0, 0]`): Soft-body conical pastry bag deforms dynamically as shots are squeezed out; twists off and drops away on reload.
    - **XY radial scale (`plump = 0.74 + ratio * 0.26`)**: Bag physically deflates as ammo drops from `24 → 0`, plus transient inward squeeze (`squish = boltKick * 0.16`) on every shot.
  - `bolt` (`[-0.045, 0.018, -0.31]`): Clamped cryo-pressure regulator clip kicks backward `+Z` (`+0.028 m`) per pulse and snaps laterally/rearward when locked onto a fresh bag.
- **Fire / Idle / Reload Choreography**:
  - **Idle / ADS**: Two-handed pastry-decorator grip — right hand pinches the twisted rear tail (`z = +0.106`), left hand cradles the front cone behind the coupler (`z = -0.142`). ADS braces both hands inward (`-0.016 m Z` on left, tighter finger curl).
  - **Fire**: Both hands squeeze inward (`right.pos.x -0.008`, `left.pos.x +0.009`, `fingers +0.16..0.18 rad`), visibly compressing `bagBody` while `bolt` reciprocates along `Z`.
  - **Reload (`1.35 s`)**:
    - `0.00–0.38`: Left hand stabilizes front coupler while right hand twists (`rotZ: 0 → -1.1π`) and pulls the deflated `magazine` down-right.
    - `0.38–0.76`: Right hand seats a fresh plump bag onto the coupler (`bagBody` & `gauge` smoothly restore to `1.0`).
    - `0.76–0.90`: Left hand reaches forward to snap the cyan `bolt` regulator collar shut (`z = -0.242`).
    - `0.90–1.00`: Smooth non-snapping blend back to hip grip.
- **Diegetic Gauge**: Inner strawberry-pink buttercream cone (`gauge`, anchored at front coupler `z = -0.295`) scales down in radius and length (`Z: 1.0 → 0.15`) alongside the outer bag's radial deflation, giving instant visual ammo readout through the translucent bag.

---

### 3. Kitchen Blowtorch *(Slot 3 — High-RPM Plasma-Pilot Brûlée Lance)*

- **Turnaround Sheet**: ![Kitchen Blowtorch Turnaround](../assets/weapons/kitchen_blowtorch_turnaround.png)
- **Combat Role**: High-RPM continuous thermal stream (`magSize: 36`, `fireRate: 0.095 s`, `damage: 18`, `range: 32 m`).
- **Earth Base (90%)**: Cream-and-cherry-red enameled cylindrical butane canister with black base stand, contoured matte-black cast-alloy torch head shroud, red piezo ignition trigger paddle, red thumb safety lock, knurled side flame-adjust wheel, perforated stainless steel burner tube, and stepped brushed-brass culinary nozzle.
- **Alien Mod (10%)**: Tiny glowing violet alien power-cell vial strapped neatly to the side of the butane canister with crisscrossed black electrical tape, wired via thin brass lead into a micro cyan-violet plasma-pilot ring (`spinCore`) seated inside the brass nozzle.
- **Moving Mechanical Parts & Pivot Axes**:
  - `trigger` (`[0, 0.032, -0.048]`): Red piezo paddle pivots around local `X` (`-0.34 rad` pull on fire).
  - `safetyLatch` (`[0.042, 0.04, -0.028]`): Thumb safety tab pivots on `X` (`-0.26 rad`) when aiming or firing.
  - `wheel` (`[-0.039, 0.058, 0.0]`): Knurled side flame-adjust dial spins on local `X` (`0 → 4π`) during post-reload pressure calibration.
  - `magazine` (`[0, -0.12, 0]`): Detachable butane canister + taped violet cell assembly unscrews around `Y` (`1.6π`) and drops `-0.24 m` along `Y`.
  - `spinCore` (`[0, 0.073, -0.308]`): Nozzle pilot ring rotates continuously around `Z` (`2.5 rad/s` idle, up to `18.5 rad/s` while firing/calibrating).
  - `flame` (`[0, 0.073, -0.32]`): Dual-cone cyan/amber flame pulses at `45 Hz` and surges `2.9×` in length (`jetLen`) on trigger pull.
- **Fire / Idle / Reload Choreography**:
  - **Idle / ADS**: Right hand grips the upper matte-black collar (`z = +0.048`) with index finger poised beside the red piezo paddle; in ADS, left hand rises cleanly to cup the upper-mid butane canister.
  - **Fire**: Right index finger curls onto `trigger` (`mcpCurl +0.28`, `pipCurl +0.36`), depressing the piezo paddle while `flame` surges forward and `spinCore` accelerates.
  - **Reload (`1.45 s`)**:
    - `0.00–0.34`: Left hand grips and unscrews spent butane canister downward (`rotY +1.6π`, `posY -0.24 m`).
    - `0.34–0.68`: Left hand screws fresh canister + taped violet vial up into the brass manifold.
    - `0.68–0.88`: Torch tilts toward camera-left (`reloadTiltY = -0.24`); left hand rises to `[-0.066, 0.054, 0.072]` and twists the knurled `wheel` (`4π` spin) while pilot flame flares.
    - `0.88–1.00`: Left hand drops cleanly below frame as torch levels.
- **Diegetic Gauge**: Compact top-shroud LED bar (`gauge`, `[0, 0.095, -0.006]`) scales along `Z` proportionally to remaining fuel (`1.0 → 0.04`) and shifts from warm amber (`#ffae2b`) to critical crimson (`#ff2e55`) below `25%` capacity.

---

### 4. Cast-Iron Waffle Iron Shield *(Slot 5 — Defensive Bastion & Slam Bash)*

- **Turnaround Sheet**: ![Cast-Iron Waffle Iron Shield Turnaround](../assets/weapons/waffle_iron_shield_turnaround.png)
- **Combat Role**: Off-hand / toggleable directional ballistic & melee parry shield that blocks alien plasma bolts, reflects projectiles on timed parry, and delivers a heavy heated clamshell bash.
- **Earth Base (90%)**: Heavy round seasoned matte-black cast-iron hinged stovetop waffle maker featuring deep square waffle-grid pockets on the inner/outer faces, rugged iron hinge barrel with brass hinge pin, twin turned walnut wood and brass wire loop handles, and rear forearm-brace strap bar.
- **Alien Mod (10%)**: Slim dark-alloy electromagnetic deflector rim coil clamped neatly around the outer cast-iron perimeter with four compact glowing cyan emitter nodes (`#2cf4e6`) that project a brief micro-arc field during active block/parry.
- **Moving Mechanical Parts & Pivot Axes**:
  - `clamshellPivot` (top hinge barrel, local `[0, +0.18, 0]`, **X-axis**): Upper and lower cast-iron waffle plates articulate `0° → 28°` open when venting built-up kinetic/thermal charge after a parry or heavy slam.
  - `shieldRoot` (forearm brace center, `[0, 0, 0]`):
    - **Y-axis / Z-axis**: Swings from resting left-hip carry (`rotY +0.85`) to centered eye-level guard (`rotY 0.0`, `pos [0, -0.06, -0.38]`) when holding Block/ADS.
    - **Z-axis forward punch**: Lunges `-0.24 m` forward with `rotY -0.28` during Waffle Bash.
  - `deflectorNodes` (4 radial rim emitters at `±45° / ±135°`): Micro-pistons extend `+0.008 m` radially outward along the rim plane as deflector shield energy charges or parries.
  - `lowerHandle` (bottom brass hinge pin, `[0, -0.18, 0]`, **X-axis**): Free-swinging wooden loop handle swings slightly (`±0.12 rad`) under 2nd-order inertia on bash impacts.
- **Fire / Idle / Reload Choreography**:
  - **Idle**: Carried diagonally across the left forearm by the upper walnut handle & rear brace, keeping the center reticle clear.
  - **Block / Parry (RMB)**: Raised cleanly in front of the left-center viewport; cyan rim nodes brighten and generate subtle radial arc shimmer around the cast-iron perimeter. Timed parry (`0.22 s` window) flashes bright cyan and vents steam from the cracked hinge.
  - **Bash (LMB)**: Pulls back `+0.08 m Z`, slams forward `-0.24 m Z` with crisp cast-iron clang and heat-sear knockback wave.
  - **Reload / Vent (`1.10 s`)**: Hinged clamshell cracks open `25°` along `clamshellPivot.rotation.x`, releasing shimmering heat & cyan plasma sparks while resetting deflector capacitor charge to `100%`.
- **Diegetic Gauge**: The 4 cyan perimeter emitter nodes (`#2cf4e6`) and faint waffle-seam thermal glow act as a 4-pip diegetic shield health/charge ring—dimming sequentially as shield integrity absorbs damage and shifting amber-red when near overheat/vent.

---

### 5. Espresso Steam Wand *(Slot 6 — Cryo-Steam Lance & Pressure Blast)*

- **Turnaround Sheet**: ![Espresso Steam Wand Turnaround](../assets/weapons/espresso_steam_wand_turnaround.png)
- **Combat Role**: Mid-range continuous high-pressure cryo-steam beam (slows & chills alien troopers) with an alt-fire pressurized scalding steam burst (`Right-Click` purge).
- **Earth Base (90%)**: Commercial café articulated polished-chrome stainless-steel gooseneck steam wand with swivel ball-joint knuckle, black heat-insulated rubber grip sleeve, 4-hole stainless frothing tip, heavy machined brass steam-valve manifold, black knurled rotary steam knob, and angled walnut-and-chrome portafilter handle grip.
- **Alien Mod (10%)**: Compact glowing teal-cyan cryo-steam condenser vial clamped beside the brass valve manifold via twin braided copper tubes and a small analog dial pressure gauge.
- **Moving Mechanical Parts & Pivot Axes**:
  - `valveKnob` (side brass manifold boss, **X-axis**): Black knurled rotary steam knob rotates smoothly (`0 → -1.8 rad`) as the chef cracks open steam pressure during continuous fire.
  - `wandBallJoint` (top gooseneck knuckle, **X/Z gimbal**): Polished chrome steam tube oscillates subtly (`±0.03 rad` high-frequency vibration) under high-pressure steam thrust and aims slightly inward on ADS.
  - `condenserVial` (side brass clamp, **Y-axis** slide/twist): Teal cryo-condenser cylinder unlatches and drops `-0.16 m` along `Y` on reload while braided copper clips release.
  - `gaugeNeedle` (analog dial face, **Z-axis**): Analog needle sweeps across the dial face (`-2.1 rad` to `+2.1 rad`) reflecting live boiler pressure, quivering near redline during sustained fire.
- **Fire / Idle / Reload Choreography**:
  - **Idle / ADS**: Right hand grips the walnut portafilter handle beneath the brass manifold; left hand cradles the black rubber insulation sleeve on the chrome wand arm.
  - **Fire (LMB Continuous / RMB Burst)**: Left thumb/index nudges `valveKnob` open (`-1.2 rad`); `gaugeNeedle` climbs clockwise while crisp white-cyan cryo-steam plumes jet from the 4-hole tip. RMB purge snaps the valve wide open (`-1.8 rad`) for a concussive pressure wave.
  - **Reload / Purge (`1.25 s`)**: Left hand twists `valveKnob` shut, unclips the depleted teal `condenserVial` from the side manifold, slams in a fresh frosted vial, and flicks the analog dial as pressure stabilizes.
- **Diegetic Gauge**: Dual diegetic feedback—the **analog dial needle** (`gaugeNeedle`) tracks live boiler pressure, while the **glowing teal fluid column** inside the side condenser vial drains vertically (`scale.y: 1.0 → 0.08`) as cryo-steam charges are spent.

---

### 6. Pie Server Boomerang *(Slot 7 — Gyro-Return Throwing Blade)*

- **Turnaround Sheet**: ![Pie Server Boomerang Turnaround](../assets/weapons/pie_server_boomerang_turnaround.png)
- **Combat Role**: Skill-shot kinetic throwing weapon that slices through multiple enemies in a curved arc and gyro-returns to the chef's hand (with instant-catch cooldown reset!).
- **Earth Base (90%)**: Wide polished stainless-steel triangular wedge pie server blade with fine serrated cutting teeth along one edge, offset cranked steel tang neck, and triple brass-riveted rosewood ergonomic handle.
- **Alien Mod (10%)**: Compact dark-alloy gyro-return stabilizer ring mounted cleanly around the offset steel tang joint between blade and handle, ringed with a faint violet-cyan orbital energy arc.
- **Moving Mechanical Parts & Pivot Axes**:
  - `serverRoot` (center of mass near tang collar, **Y-axis** & **Z-axis**):
    - In-hand idle: Gentle wrist-roll poise (`rotZ = 0.25 rad`).
    - In-flight projectile: Rapid horizontal gyro-spin around local **Y-axis** (`32 rad/s`) tilted `18°` on `X` for curved boomerang return trajectory.
  - `gyroRing` (mounted around offset tang neck, **Z-axis** along handle axis): Dark-alloy stabilizer ring counter-spins (`-14 rad/s` idle, `-45 rad/s` while charging throw or returning) with bright violet-cyan arc trail.
  - `bladeFlex` (tang neck micro-spring, **X-axis**): Subtle `0.06 rad` whip flex upon catch impact in the chef's right palm.
- **Fire / Idle / Reload Choreography**:
  - **Idle / Charge (Hold LMB)**: Right hand holds the rosewood handle in a sidearm frisbee/slice cocked stance (`pos [0.30, -0.18, -0.45]`, `rot [0.15, -0.65, -0.85]`). Holding LMB winds the wrist back (`rotY -0.45`) as `gyroRing` spins up to whine pitch.
  - **Throw (Release LMB)**: Right arm whips forward across screen (`rotY +1.15`), releasing the Pie Server as a physical spinning world projectile; right hand remains briefly empty in a poised catch-ready open-palm stance (`fingers` splayed `0.25 rad`).
  - **Catch / Recall (`R` or Automatic Return)**: If recalled early (`R`) or upon boomerang arc completion, the spinning server snaps cleanly back into the open right palm (`bladeFlex` whip + metallic ring chime).
- **Diegetic Gauge**: The **gyro-return ring** (`gyroRing`) around the tang acts as the sole diegetic indicator: steady violet-cyan (`#7b4dff` / `#2cf4e6`) when ready to throw, spinning bright magenta-white during windup, and pulsing empty/dim on the chef's glove silhouette while the blade is airborne in flight.

---

## Part 2 — Cross-Reference Summary of the 5 Existing Approved Weapons

> **Non-Duplication Note**: All 5 existing approved turnaround images remain untouched in their original source directory (`C:/Users/e4ric/.gemini/antigravity/brain/382d544e-fe81-4bf6-bbeb-492fe8d38ec0/`) and are linked directly below per `SPEC.md`.

| # | Weapon | Combat Role | Earth Base (90%) | Alien Mod (10%) | Moving Mechanical Parts & Diegetic Gauge | Approved Turnaround Link |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Flour Sifter Scattergun** | Close-Range Shotgun (`magSize: 6`, 8 pellets, `WeaponModels.createFlourShotgun`) | Brushed stainless 3-cup squeeze-handle flour sifter with fine bottom wire mesh, 3-blade agitator, D-handle, and left rotary crank with red beechwood knob | Clamped kinetic-burst muzzle/lower grav-resonator collar (`spinCore`) + side pressure gauge & rear LED bar | Articulated squeeze `trigger` (`-0.28 rad X`), spinning 3-blade `agitator` (`Y`), rotating side `crank` (`X`, `4π` on reload), animated `flourMound` height (`Y: 0.065 → 0.005`), and reload flour sack + pour cone (`flourPour`). Gauge: Rear LED bar + live flour mound height inside cup. | [flour_sifter_scattergun_turnaround_v2](C:/Users/e4ric/.gemini/antigravity/brain/382d544e-fe81-4bf6-bbeb-492fe8d38ec0/flour_sifter_scattergun_turnaround_v2_1798250316857.jpg) |
| 2 | **Retro Electric Hand Mixer** | Dual-Beater Plasma Shredder / SMG | Vintage cream-and-cherry-red enamel countertop hand mixer with twin chrome wire beaters, cooling louvers, top 5-speed thumb switch, and beater-eject button | Hose-clamped glowing cyan alien battery cell jammed into the rear power-cord port, arcing plasma between spinning beaters | Counter-rotating twin chrome beaters (`±Y` axis, RPM scales with speed switch), tactile top speed-selector thumb slider (`Z` slide), and rear ejectable alien battery clip (`Z` pull/slam reload). Gauge: Cyan charge glow inside rear battery vial + top speed slider notch. | [retro_hand_mixer_turnaround_v3](C:/Users/e4ric/.gemini/antigravity/brain/382d544e-fe81-4bf6-bbeb-492fe8d38ec0/retro_hand_mixer_turnaround_v3_1798250340872.jpg) |
| 3 | **Cookie Press / Spritz Gun** | Precision Marksman / Burst Railgun | Brushed aluminum & clear acrylic tubular cookie press loaded with visible stacked cookie dough discs, pistol ratchet handle, notched steel plunger rod, and knurled star-cut die cap | Slim top-mounted magnetic rail-stabilizer bar with twin glowing magenta/cyan targeting coils over the front star muzzle | Ratcheting squeeze trigger (`X`), exposed ratchet pinion gear, advancing notched rear plunger rod (`Z` step per burst), twist-off front die cap + drop-in dough stack reload. Gauge: Visible remaining cookie dough discs inside clear acrylic barrel + plunger rod extension. | [cookie_press_spritz_gun_turnaround](C:/Users/e4ric/.gemini/antigravity/brain/382d544e-fe81-4bf6-bbeb-492fe8d38ec0/cookie_press_spritz_gun_turnaround_1798250377753.jpg) |
| 4 | **Café Whipped Cream Siphon** | Cryo-Foam Grenade Launcher | Anodized brushed cherry-red aluminum café whipped cream dispenser with knurled chrome screw head, curved trigger lever, and fluted stainless tulip nozzle | Glowing frosted-teal alien cryogenic energy cartridge screwed into the side N2O charger port + side micro-pressure gauge | Pivoting curved squeeze lever (`X`), unscrewable side alien cryo-cartridge holder (`Z`/`X` twist-out & slam-in canister reload with cryo hiss), venting pressure dial needle. Gauge: Side micro-pressure dial + frosted cryo cartridge glow. | [whipped_cream_siphon_turnaround_final](C:/Users/e4ric/.gemini/antigravity/brain/382d544e-fe81-4bf6-bbeb-492fe8d38ec0/whipped_cream_siphon_turnaround_final_1798250335014.jpg) |
| 5 | **Heavy Wooden Rolling Pin** | Gravity-Slam Kinetic Maul | Turned maple hardwood baker's rolling pin dusted with flour, tarnished knurled brass bearings, and worn cherry-red painted rotating end handles on a steel axle | Bolted center dark-alloy gravity-accelerator collar with recessed violet energy vents and hinged flare-out shockwave micro-fins | Independently spinning wooden barrel on central steel axle (`X` spin-up during slam charge), hinged collar micro-fins that pop radially outward (`18°`) at peak heavy charge. Gauge: Recessed violet collar vents brightening across 3 charge stages. | [heavy_wooden_rolling_pin_turnaround_v2](C:/Users/e4ric/.gemini/antigravity/brain/382d544e-fe81-4bf6-bbeb-492fe8d38ec0/heavy_wooden_rolling_pin_turnaround_v2_1798250317737.jpg) |

---

## Part 3 — Hero Prop Turnarounds Cross-Reference (M1)

All 4 hero props generated in M1 use the same 16:9 pure `#FFFFFF` multi-angle turnaround standard and stylized comic-PBR material language:

| Prop | Asset File | Key Interactive / Moving Components |
| :--- | :--- | :--- |
| **Cherry-Red Stand Mixer** | [prop_stand_mixer_turnaround.png](../assets/props/prop_stand_mixer_turnaround.png) | Tilt-head hinge (`X`), planetary wire whisk (`Y` + orbital offset), speed lever (`1–10` notches, triggered to Speed-10 chaos in *M.V. Epicurean* Mess Hall). |
| **Brick Hearth Oven** | [prop_brick_oven_turnaround.png](../assets/props/prop_brick_oven_turnaround.png) | Hinged cast-iron hearth door (`Y`), animated wood-fire ember glow, baker's peel prop & copper chimney flue. |
| **Recipe Book Page & Baking Pedestal** | [prop_recipe_pedestal_turnaround.png](../assets/props/prop_recipe_pedestal_turnaround.png) | Hovering golden parchment page (`Y` bob + gentle `Y` spin), cyan containment pins on dark-alloy/brass display pedestal (`#ffae2b` interact highlight). |
| **Holding Cell Laser Lock & Override Panel** | [prop_laser_lock_turnaround.png](../assets/props/prop_laser_lock_turnaround.png) | Hinged fractured glass safety cover (`X`), depressible red emergency override button (`Z`), dual cyan/red sparking plasma conduit & geometric status bars. |
