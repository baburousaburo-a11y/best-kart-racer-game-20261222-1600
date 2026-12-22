// The two Emberwheel circuits. Each track is a closed loop of control points
// that track-geometry.js smooths into a centreline; everything else (item
// rows, boost pads, the shortcut) is placed by lap fraction + lateral offset
// so it lands on the road wherever the spline bends.
//
// World units are pixels at 1x. A kart is about 34x22, the road 236 wide.

export const ROAD_HALF_WIDTH = 118;

export const TRACKS = [
  {
    id: 'lantern',
    name: 'Lantern Circuit',
    tagline: 'Dusk over the ember fields — lanterns, kerbs and one brave shortcut.',
    laps: 3,
    world: { width: 3600, height: 2600 },
    // A flowing loop: long start straight, hairpin top-right, esses down the
    // left, a fast sweeper home. The shortcut cuts the hairpin's infield.
    points: [
      [900, 2150], [1700, 2220], [2450, 2180], [3050, 1980],
      [3220, 1550], [3000, 1080], [3080, 640], [2680, 400],
      [2150, 520], [1750, 380], [1250, 480], [880, 760],
      [1050, 1150], [720, 1450], [640, 1850],
    ],
    palette: {
      sky: '#2b2340', ground: '#3d5a3a', groundAlt: '#35502f',
      infield: '#46663f', road: '#4a4a58', roadEdge: '#f4ead8',
      kerbA: '#e2543e', kerbB: '#f7f3e8', centre: '#ffd98a',
      decor: 'lantern', tree: '#2c4a2e', treeTop: '#3f6b3a',
      water: '#2e5f7a', sand: '#c9a86a',
    },
    itemRows: [0.16, 0.42, 0.66, 0.88],
    boostPads: [
      { at: 0.30, lateral: -0.45 }, { at: 0.30, lateral: 0.45 },
      { at: 0.58, lateral: 0 }, { at: 0.79, lateral: -0.5 },
      { at: 0.79, lateral: 0.5 },
    ],
    // Dirt cut across the hairpin infield: shorter, slower, rutted.
    shortcut: { from: 0.205, to: 0.295, width: 92 },
    pond: { x: 1850, y: 1300, rx: 430, ry: 300 },
  },
  {
    id: 'frostbite',
    name: 'Frostbite Falls',
    tagline: 'A frozen lake circuit — slick ice, snowbanks and brave braking.',
    laps: 3,
    world: { width: 3600, height: 2600 },
    points: [
      [850, 2100], [1600, 2050], [2250, 2250], [2900, 2050],
      [3150, 1600], [2800, 1200], [2950, 750], [2500, 430],
      [1950, 620], [1500, 420], [1000, 560], [700, 950],
      [950, 1300], [650, 1650],
    ],
    palette: {
      sky: '#1d2b45', ground: '#cfe3ee', groundAlt: '#bdd6e6',
      infield: '#dcecf5', road: '#7d93a8', roadEdge: '#ffffff',
      kerbA: '#3e7cb1', kerbB: '#ffffff', centre: '#eaf6ff',
      decor: 'pine', tree: '#274b3a', treeTop: '#35684e',
      water: '#9fd4e8', sand: '#e8f2f8',
    },
    itemRows: [0.14, 0.40, 0.63, 0.86],
    boostPads: [
      { at: 0.26, lateral: 0 }, { at: 0.52, lateral: -0.45 },
      { at: 0.52, lateral: 0.45 }, { at: 0.74, lateral: 0 },
    ],
    shortcut: { from: 0.47, to: 0.545, width: 88 },
    pond: { x: 1800, y: 1280, rx: 520, ry: 340 },
  },
];

// The eight racers. You are Ember; the other seven are the Lantern League.
export const RACERS = [
  { name: 'You', driver: 'Ember', body: '#e2543e', trim: '#ffd98a', helmet: '#f7f3e8' },
  { name: 'Pippa', driver: 'Pippa', body: '#3e7cb1', trim: '#bfe3ff', helmet: '#ffd98a' },
  { name: 'Moss', driver: 'Moss', body: '#4d9e57', trim: '#d8f3c8', helmet: '#f7f3e8' },
  { name: 'Vex', driver: 'Vex', body: '#7a4fa3', trim: '#e3c8ff', helmet: '#2b2340' },
  { name: 'Suki', driver: 'Suki', body: '#e88bb0', trim: '#ffe3ef', helmet: '#ffffff' },
  { name: 'Bruno', driver: 'Bruno', body: '#8a5a33', trim: '#f0d0a8', helmet: '#e2543e' },
  { name: 'Noor', driver: 'Noor', body: '#2aa198', trim: '#c8fff5', helmet: '#ffd98a' },
  { name: 'Cas', driver: 'Cas', body: '#e8b93e', trim: '#fff3c8', helmet: '#3e7cb1' },
];

export const DIFFICULTIES = [
  { id: 'rookie', name: 'Rookie', aiSpeed: 0.90, aiSkill: 0.72 },
  { id: 'pro', name: 'Pro', aiSpeed: 0.985, aiSkill: 0.88 },
  { id: 'legend', name: 'Legend', aiSpeed: 1.045, aiSkill: 1.0 },
];
