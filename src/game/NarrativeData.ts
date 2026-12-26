export interface RecipePageData {
  id: number;
  title: string;
  wing: string;
  subtitle: string;
  ingredients: string[];
  chefNote: string;
  alienLog: string;
  accentColor: string;
}

export const RECIPE_PAGES: RecipePageData[] = [
  {
    id: 1,
    title: 'Page 1: Galaxy Chocolate Chip Cookies',
    wing: 'Zone 1: Detention Block',
    subtitle: 'Crisp edges, molten stardust centers',
    ingredients: [
      '2¼ cups unbleached cosmic flour',
      '1 cup browned butter (do NOT rush the browning!)',
      '1½ cups dark chocolate chunks + pinch of flaky sea salt',
      '2 eggs, room temp, whisked with pure vanilla',
    ],
    chefNote:
      '"Remember: chill the dough 30 minutes before baking or they spread flatter than a saucer. Speaking of saucers..."',
    alienLog:
      '[XENO-CULINARY REPORT #14]: Subject Klorp attempted to "brown the butter" using a Class-4 Plasma Cutter. Galley Deck C is now evacuated. Butter remained delicious.',
    accentColor: '#ffae2b',
  },
  {
    id: 2,
    title: 'Page 2: Triple-Tier Velvet Nebula Cake',
    wing: 'Zone 2: Cryo-Cargo Trench',
    subtitle: 'Whipped mascarpone buttercream with berry swirl',
    ingredients: [
      '3 cups cake flour, sifted TWICE',
      '1 cup buttermilk + 2 tbsp Dutch cocoa',
      'Swiss meringue buttercream (pipe with Star Tip #1M)',
      'Edible nebula shimmer dust',
    ],
    chefNote:
      '"Hold the piping bag at a 45° angle and squeeze evenly. Also works GREAT for blinding tentacled space pirates."',
    alienLog:
      '[XENO-CULINARY REPORT #29]: Crewman Zyx tried wearing the "Oven Mitts" on his sensory stalks for 4 hours. He now claims he is Emperor of Soft Hands.',
    accentColor: '#ff5da2',
  },
  {
    id: 3,
    title: 'Page 3: Midnight Espresso Croissants',
    wing: 'Zone 3: 3-Tier Atrium Gantry',
    subtitle: '27 laminated layers of pure butter joy',
    ingredients: [
      '500g bread flour + cold European butter block',
      '60g espresso-infused sugar',
      '10g instant yeast + cold whole milk',
      'Patience (fold, chill, repeat 3 times)',
    ],
    chefNote:
      '"If the butter melts through the dough, start over. And if an alien steals your rolling pin, BONK them."',
    alienLog:
      '[XENO-CULINARY REPORT #42]: Spec-Ops Drone tried using the wooden Rolling Pin as binoculars. Concluded the device is broken because "everything looks like oak."',
    accentColor: '#2cf4e6',
  },
  {
    id: 4,
    title: 'Page 4: Torch-Kissed Crème Brûlée',
    wing: 'Zone 4A: Dry Goods Pantry Vault',
    subtitle: 'Silky vanilla bean custard under shattered amber glass',
    ingredients: [
      '2 cups heavy cream + 1 split Madagascar vanilla pod',
      '5 egg yolks + ½ cup superfine sugar',
      'Extra turbinado sugar for the caramelized crust',
      'Culinary butane torch (or retrofitted alien plasma lens)',
    ],
    chefNote:
      '"Sweep the torch evenly until the sugar bubbles golden. Pro tip: frosted aliens shatter like crème brûlée if you torch them!"',
    alienLog:
      '[XENO-CULINARY REPORT #58]: Tried caramelizing a live hydroponic spore-pod. The spore-pod bit back. Requesting hazard pay.',
    accentColor: '#ff7b29',
  },
  {
    id: 5,
    title: 'Page 5: Cloud-9 Cinnamon Brioche',
    wing: 'Zone 4A: Sub-Zero Walk-In Freezer',
    subtitle: 'Pillowy braided loaf glazed in brown-butter icing',
    ingredients: [
      '4 cups strong bread flour + 6 rich yolks',
      '1 stick softened butter, added one cube at a time',
      'Ceylon cinnamon + dark brown sugar swirl',
      'A heavy-duty Stand Mixer (which they STOLE from me!)',
    ],
    chefNote:
      '"Never crank the stand mixer straight to Speed 10 with dry flour in the bowl unless you want a blizzard."',
    alienLog:
      '[XENO-CULINARY REPORT #73]: We cranked the Earthling Stand Mixer straight to Speed 10. Visibility in Mess Hall is zero. Two Troopers are now lightly breaded.',
    accentColor: '#c77dff',
  },
  {
    id: 6,
    title: 'Page 6: Spicy Ginger-Molasses Snaps',
    wing: 'Zone 4B: Hydroponics Sunken Basin',
    subtitle: 'Crackly tops with a fiery ginger kick',
    ingredients: [
      '¾ cup dark molasses + freshly grated ginger root',
      '2 tsp ground cinnamon, 1 tsp cloves, pinch of cayenne',
      'Baking sheet lined with parchment paper',
      'Bake at 350°F until the kitchen smells like heaven',
    ],
    chefNote:
      '"Those heavy armored aliens are carrying my Nordic Ware half-sheet pans as riot shields. Do they know how long it took to season those?!"',
    alienLog:
      '[XENO-CULINARY REPORT #88]: The Earthling metal "Cookie Sheet" deflects standard blaster bolts AND conducts heat evenly. Our armorers are weeping with jealousy.',
    accentColor: '#7dff5b',
  },
  {
    id: 7,
    title: 'Page 7: Yum Yum’s Immortal Sourdough Starter',
    wing: 'Zone 6: Grand Galley Bridge',
    subtitle: 'The 80-year-old heirloom culture worth invading Earth for',
    ingredients: [
      '100g active mother starter ("Bready Mercury", est. 1946)',
      '100g stone-ground rye & white flour',
      '100g warm spring water',
      'Love, rhythm, and zero alien interference',
    ],
    chefNote:
      '"My grandmother passed this starter to me. Keep it fed, keep it warm, and NEVER shake it inside a sealed jar... unless you need a grenade."',
    alienLog:
      '[OVERLORD GORDON-X9 PERSONAL LOG]: The Earthling baker has ruined my banquet, frosted my elite guard, and insulted my soufflé. I SHALL FLAMBÉ THEM MYSELF!',
    accentColor: '#ff2e55',
  },
];

export const COMEDY_ALIEN_BARKS = [
  'Why does the Earthling "Whisk" have no laser trigger?!',
  'I put the dough in the airlock! Why isn’t it rising?!',
  'Commander! The Stand Mixer bit my third tentacle!',
  'What does "fold in the cheese" MEAN?! IT KEEPS BREAKING!',
  'These cloth hand-tubes ("Oven Mitts") grant ZERO plasma defense!',
  'Wait—is the Earthling supposed to be out of the cell?!',
  'Careful! The baker has a pressurized icing cannon!',
  'My carapace is glazed! I smell like... vanilla?!',
  'Abort! Abort! That rolling pin is NOT a telescope!',
];

export const BOSS_BARKS = [
  'GORDON-X9: "AT LAST! THE LEGENDARY BAKER OF SECTOR-7!"',
  'GORDON-X9: "YOU CALL THAT A FROSTING SWIRL?! MY GRANDMOTHER PIPES BETTER IN ZERO-G!"',
  'GORDON-X9: "IT’S RAW!! THIS QUASAR SOUFFLÉ IS COMPLETELY RAW!!"',
  'GORDON-X9: "PHASE TWO! CRANK THE GALLEY OVENS TO SUPERNOVA!"',
  'GORDON-X9: "MY HOLO-TOQUE! NOBODY TOUCHES THE EXECUTIVE CHEF’S HAT!!"',
];
