# Yum Yum's Bakery

A stylized *Into the Spider-Verse* cel-shaded sci-fi horror First-Person Shooter built on a custom **Three.js + Rapier3D** engine.

## Premise
Start your morning baking Galaxy Chocolate Chip Cookies, piping frosting onto a Triple-Tier Velvet Cake, and torching Crème Brûlée in your cozy artisan bakery — until an alien saucer rips through the skylight because word spread across the galaxy that you're the greatest baker in the universe.

Wake up in a holding cell aboard the *M.V. Epicurean*, break out, reclaim your stolen kitchen gear retrofitted into absurdly deadly weapons, witness aliens hopelessly confused by your Stand Mixer and Rolling Pin, recover all **7 stolen pages of Grandmother's Recipe Book**, and face **Grand Overlord Gordon-X9** on the Grand Galley Bridge!

## Key Features
- **Custom Three.js + Rapier3D FPS Engine**: Fixed-timestep kinematic character controller, dynamic physics grenades, and precise world/hitbox raycasting.
- **Spider-Verse Stylized AAA Lighting & Custom Shaders**: Cel-banded PBR lighting with screen-space angled Ben-Day halftone shadow dots, chromatic Fresnel rim lighting, inverted-hull outlines, Sobel comic ink edge post-processing, selective bloom, speedlines, and comic onomatopoeia impact popups.
- **Destiny-Style Movement**: Crisp sprint, crouch-slide with momentum & Dutch tilt, double-jump / hold-to-glide thrust, and auto ledge-mantling.
- **4 Retrofitted Kitchen Weapons with Dead Space-Style 3D Diegetic Gauges**:
  1. **Chef Knife Sword** (`1`) — Plasma-edge melee combo & right-click lunge slash.
  2. **Frosting Cannon MK-IV** (`2`) — Clear glass icing chamber ammo gauge; coats & slows aliens.
  3. **Crème Brûlée Torch** (`3`) — Superheated caramelizer; triggers **BRÛLÉED SHATTER!!** elemental combos on frosted aliens.
  4. **Flour-Blast Sifter 12** (`4`) — Twin-barrel pressurized flour shotgun.
- **Chef Abilities**: **Sourdough Starter Bomb (`Q`)** physics grenade & **450°F Oven-Timer Super (`F`)**.
- **Full Procedural Web Audio Engine**: Adaptive music (French bakery waltz -> abduction -> *Prey*/*Dead Space* corridor horror -> boss synth), punchy weapon SFX, Destiny hitmarkers & crit chimes, and comedic alien gibberish barks.
- **Landscape Mobile Touch Controls**: Auto-detected on touch devices (and toggleable anytime in menus) with virtual joystick, touch-drag FPS look, and ergonomic Fire/ADS/Jump-Glide/Slide/Interact/Grenade/Super buttons.

## Local Development
```bash
npm install
npm run dev
```
