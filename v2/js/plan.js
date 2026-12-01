// House layout, read off the 1993 floor plan (millimetres).
// x = east, y = south (down the drawing), z = up. Interior faces are approximate (±50 mm):
// measure on site and adjust here — everything else is built from these numbers.

export const CEIL = 2600;

const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// kind: window | pass (open hole) | door | opening | glassfixed     sill/head in mm above floor
export const WALLS = [
  // ---------- exterior
  { a: [100, 1750], b: [100, 10230], t: 200 },                                   // west: kitchen + dining
  { a: [100, 1800], b: [2050, 1800], t: 100, openings: [                          // kitchen window wall
    { from: 250, to: 1900, sill: 950, head: 2200, kind: 'window', trim: 'grey', panels: 3,
      alcove: { from: 200, to: 1950, top: 800, depth: 260, side: -1 } }] },          // bucket recess under the window
  { a: [2050, 300], b: [2050, 3000], t: 100, openings: [                          // toilet door off the kitchen recess
    { from: 2150, to: 2850, sill: 0, head: 2100, kind: 'door', leaf: 'trifold', foldTo: 'right' }] },
  { a: [2000, 300], b: [11650, 300], t: 200, openings: [                          // north facade
    { from: 2350, to: 3250, sill: 1500, head: 2100, kind: 'louvre' },
    { from: 3950, to: 4950, sill: 1500, head: 2100, kind: 'window' },
    { from: 5700, to: 7800, sill: 900, head: 2100, kind: 'window' },
    { from: 8900, to: 11000, sill: 900, head: 2100, kind: 'window' }] },
  { a: [11550, 300], b: [11550, 13300], t: 200, openings: [                       // east facade
    { from: 2600, to: 5300, sill: 900, head: 2100, kind: 'window' },
    { from: 6300, to: 8450, sill: 900, head: 2100, kind: 'window' },
    { from: 9600, to: 12400, sill: 900, head: 2100, kind: 'window' }] },
  { a: [3530, 13300], b: [11650, 13300], t: 200, openings: [                      // south facade
    { from: 4300, to: 7900, sill: 900, head: 2100, kind: 'window' },
    { from: 9000, to: 11000, sill: 900, head: 2100, kind: 'window' }] },
  // ---------- balcony parapets
  { a: [1750, 13300], b: [3630, 13300], t: 200, h: 1050 },
  { a: [100, 11650], b: [1750, 13300], t: 200, h: 1050 },
  { a: [100, 10230], b: [100, 11650], t: 200, h: 1050 },
  // ---------- interior
  { a: [100, 6900], b: [3630, 6900], t: 100, openings: [                          // kitchen | dining
    { from: 900, to: 1500, sill: 1150, head: 1800, kind: 'pass' },
    { from: 2680, to: 3480, sill: 0, head: 2100, kind: 'door', leaf: false }] },
  { a: [3630, 2900], b: [3630, 6900], t: 100 },                                   // kitchen east (solid)
  { a: [3630, 6900], b: [3630, 13300], t: 100, openings: [                        // dining + balcony east
    { from: 7860, to: 9365, sill: 0, head: 2400, kind: 'opening', slider: 3 },   // 3-panel telescopic glass slider, stacks behind the wall to the north
    { from: 10500, to: 11700, sill: 0, head: 2200, kind: 'glassfixed' },
    { from: 11700, to: 12900, sill: 0, head: 2200, kind: 'opening' }] },
  { a: [100, 10180], b: [3630, 10180], t: 100, openings: [                       // dining | balcony
    { from: 700, to: 2800, sill: 950, head: 2250, kind: 'window', panels: 1 }] },   // big single-pane cut-out onto the balcony
  { a: [2000, 2950], b: [3630, 2950], t: 100 },                                   // bathroom | kitchen
  { a: [3630, 300], b: [3630, 2950], t: 150 },
  { a: [3630, 3725], b: [5130, 3725], t: 1850 },                                  // old store, now solid
  { a: [3630, 2850], b: [5350, 2850], t: 100 },
  { a: [5350, 300], b: [5350, 2850], t: 100, openings: [
    { from: 1300, to: 2100, sill: 0, head: 2100, kind: 'door' }] },
  { a: [5130, 2800], b: [5130, 6000], t: 100 },
  { a: [5080, 6000], b: [8350, 6000], t: 100, openings: [
    { from: 5180, to: 6000, sill: 0, head: 2100, kind: 'door' }] },
  { a: [8350, 300], b: [8350, 6000], t: 150 },
  { a: [8350, 6000], b: [11550, 6000], t: 100, openings: [
    { from: 8450, to: 9300, sill: 0, head: 2100, kind: 'door' }] },
  { a: [8300, 8750], b: [11550, 8750], t: 100, openings: [
    { from: 8450, to: 9300, sill: 0, head: 2100, kind: 'door' }] },
  { a: [8300, 8750], b: [8300, 13300], t: 150 },
];

// floor: key into FLOOR_SLOTS.  spawn: [x, y, facing°] (0 = north, 90 = east)
export const ROOMS = [
  { id: 'kitchen', name: 'Kitchen', floor: 'kitchen', spawn: [3080, 6350, 0],
    poly: [[200, 1850], [2000, 1850], [2000, 3000], [3580, 3000], [3580, 6850], [200, 6850]] },
  { id: 'dining', name: 'Dining', floor: 'living', spawn: [3350, 8650, 270], poly: rect(200, 6950, 3580, 10130) },
  { id: 'living', name: 'Living', floor: 'living', spawn: [6200, 10000, 0], lights: [[6000, 7400], [6000, 11000]],
    poly: [[3680, 4650], [5080, 4650], [5080, 6050], [11450, 6050], [11450, 8700], [8250, 8700], [8250, 13200], [3680, 13200]] },
  { id: 'master', name: 'Main bedroom', floor: 'bedroom', spawn: [5600, 5200, 0], lights: [[6800, 3200]],
    poly: [[5400, 400], [8275, 400], [8275, 5950], [5180, 5950], [5180, 2900], [5400, 2900]] },
  { id: 'bed2', name: 'Bedroom 2', floor: 'bedroom', spawn: [8875, 5300, 0], lights: [[9900, 3200]], poly: rect(8425, 400, 11450, 5950) },
  { id: 'bed3', name: 'Bedroom 3', floor: 'bedroom', spawn: [8875, 9400, 180], lights: [[9900, 11000]], poly: rect(8375, 8800, 11450, 13200) },
  { id: 'bath2', name: 'Main bath', floor: 'bath', spawn: [4900, 1700, 270], lights: [[4500, 1600]], poly: rect(3705, 400, 5300, 2800) },
  { id: 'bath1', name: 'Toilet', floor: 'bath', spawn: [2350, 2500, 90], poly: rect(2100, 400, 3555, 2900) },
  { id: 'balcony', name: 'Balcony', floor: 'outdoor', spawn: [3200, 12300, 270],
    poly: [[200, 10230], [3580, 10230], [3580, 13200], [1750, 13200], [200, 11650]] },
];

// outer edge of the flat (floor slab + ceiling); outside the kitchen window is open air
export const OUTLINE = [[0, 1750], [2000, 1750], [2000, 200], [11650, 200], [11650, 13400], [1750, 13400], [0, 11650]];

// clothes-pole holders outside the kitchen window: [x, y, z] of the tube root (mm)
export const POLE_HOLDERS = [450, 700, 950, 1200, 1450, 1700].map((x) => [x, 1390, 760]);   // six tubes on the recess's outer face, each with a pole

export const START = { x: 3080, y: 7350, facing: 0 };   // in the dining room, at the kitchen doorway

// ---------- finishes
export const FLOOR_OPTIONS = {
  coolStone:  { name: 'Cool light grey stone, matt', note: 'Porcelain · R11 anti-slip · 600 × 600 · mid-grey grout', base: '#b4b6b5', grout: '#7b7e80', size: [0.6, 0.6], rough: 0.85, speck: 0.07, cloud: 0.05 },
  stoneR11:   { name: 'Light warm grey stone, matt (V1)', note: 'Porcelain · R11 anti-slip · 600 × 600', base: '#b1aba2', grout: '#948e85', size: [0.6, 0.6], rough: 0.85, speck: 0.08, cloud: 0.05 },
  charcoalR10:{ name: 'Charcoal concrete, matt', note: 'Porcelain · R10 anti-slip · 600 × 600', base: '#5c5a57', grout: '#464441', size: [0.6, 0.6], rough: 0.86, speck: 0.05, cloud: 0.1 },
  terrazzoR10:{ name: 'Greige terrazzo, honed', note: 'Porcelain · R10 anti-slip · 600 × 600', base: '#a29a8f', grout: '#878075', size: [0.6, 0.6], rough: 0.72, chips: true },
  slateR11:   { name: 'Dark slate, textured', note: 'Porcelain · R11 anti-slip · 300 × 600', base: '#45494c', grout: '#2e3134', size: [0.6, 0.3], rough: 0.92, speck: 0.08, cloud: 0.12 },
  marble:     { name: 'Polished white marble-look', note: 'As in the render · glossy, slippery when wet', base: '#ebeae7', grout: '#d6d4cf', size: [0.6, 0.6], rough: 0.12, veins: true },
  ceramic:    { name: 'White ceramic (current)', note: 'The existing dining & living tiles', base: '#e8e6e1', grout: '#c4c0b9', size: [0.6, 0.6], rough: 0.32, cloud: 0.03 },
};

export const FLOOR_SLOTS = {
  kitchen: { label: 'Kitchen floor', default: 'coolStone', options: ['coolStone', 'stoneR11', 'charcoalR10', 'terrazzoR10', 'slateR11', 'marble'] },
  living: { label: 'Dining & living floor', default: 'ceramic', options: ['ceramic', 'stoneR11', 'charcoalR10', 'terrazzoR10', 'marble'] },
};

// base = colour of everything below the worktop (two-tone); defaults to color
export const CABINET_OPTIONS = {
  twoTone: { name: 'Two-tone: light grey base, white top', note: 'Same laminate price tier · hides scuffs low down', color: '#eeeeeb', base: '#b4b7b9' },
  white: { name: 'Neutral white, matt', note: 'Clean white, no cream cast', color: '#eeeeeb' },
  grey: { name: 'Light grey, matt', color: '#c3c6c8' },
  warm: { name: 'Warm white, matt (V1)', color: '#e6e1d6' },
  oak: { name: 'Light oak', color: '#ffffff', map: 'textures/oak.jpg' },
};

// V2: material swaps on the existing kitchen, by the material's name in the GLB.
// keep = the modelled material as built (texture and all); otherwise a plain colour.
export const MATERIAL_SLOTS = {
  worktop: { label: 'Worktop', mat: 'Sintered stone', default: 'sintered', options: {
    sintered: { name: 'White sintered stone, soft veins (V1)', color: '#e6e3de', keep: true },
    quartz: { name: 'Plain white quartz', note: 'No veining, easy to keep looking clean', color: '#eeeeeb', rough: 0.25 },
    greyQuartz: { name: 'Light grey quartz', color: '#c5c7c7', rough: 0.3 },
    concrete: { name: 'Concrete-look sintered stone', note: 'Matt, hides crumbs and water marks', color: '#9c9e9e', rough: 0.55 },
    charcoal: { name: 'Charcoal, matt', color: '#4a4d4f', rough: 0.45 },
  } },
  splash: { label: 'Backsplash (hob & sink wall)', mat: 'Crystal glass', default: 'crystal', options: {
    crystal: { name: 'Grey crystal glass (V1)', color: '#cdd2d6', keep: true },
    white: { name: 'White back-painted glass', color: '#f3f3f1' },
    lightGrey: { name: 'Light grey back-painted glass', color: '#b8bcbe' },
    dark: { name: 'Dark grey glass', color: '#45484b' },
  } },
  laminate: { label: 'Niche lining & cabinet insides', mat: 'Cabinet interior', default: 'sample', options: {
    sample: { name: 'Grey textured laminate (your sample, V1)', color: '#7d756d', keep: true },
    lightGrey: { name: 'Light grey laminate', color: '#c6c8c8', rough: 0.7 },
    white: { name: 'White laminate', color: '#ecece9', rough: 0.7 },
    charcoal: { name: 'Charcoal laminate', color: '#56595b', rough: 0.7 },
  } },
  plinth: { label: 'Plinth (kick plate under the cabinets)', mat: 'Aluminium plinth', default: 'alu', options: {
    alu: { name: 'Brushed aluminium', note: 'Water-proof, takes wet mopping', color: '#a3a6a9', keep: true },
    grey: { name: 'Light grey, matches the base cabinets', color: '#b4b7b9', rough: 0.6, metal: 0 },
    white: { name: 'White', color: '#eeeeeb', rough: 0.6, metal: 0 },
    charcoal: { name: 'Charcoal', color: '#3f4244', rough: 0.6, metal: 0 },
  } },
};

// V2: the open hatch between kitchen and dining (the 'pass' opening in the kitchen | dining wall)
export const HATCH_SLOTS = {
  glass: { label: 'Hatch to dining: glass', default: 'fluted', options: {
    open: { name: 'Open, no glass (V1)', color: '#d9d6d0' },
    clear: { name: 'Fixed clear tempered glass', note: 'Keeps the view and light, stops smoke and oil', color: '#dfe9ec' },
    fluted: { name: 'Fixed fluted (reeded) glass', note: 'Lets light through, blurs kitchen mess', color: '#c9d6da' },
    frosted: { name: 'Fixed frosted glass', note: 'Most privacy, plain look', color: '#eef2f3' },
  } },
  opens: { label: 'Hatch to dining: does the glass open?', default: 'sliding', options: {
    sliding: { name: 'Sliding pair, half opens', note: 'Click the glass to slide it · aluminium double track', color: '#8d9195' },
    fixed: { name: 'Fixed, does not open', note: 'Simplest and cheapest', color: '#c9d6da' },
  } },
  frame: { label: 'Hatch to dining: frame', default: 'white', options: {
    paint: { name: 'Painted plaster edges (V1)', color: '#e9e6e0' },
    white: { name: 'White laminate lining', note: 'Wipeable, crisp edges that do not chip', color: '#eeeeeb' },
    grey: { name: 'Light grey laminate lining', color: '#b4b7b9' },
    alu: { name: 'Slim grey aluminium trim', color: '#8d9195' },
  } },
  ledge: { label: 'Hatch to dining: ledge', default: 'stone', options: {
    none: { name: 'No ledge (V1)', color: '#e9e6e0' },
    stone: { name: 'Ledge in the worktop stone', note: 'Offcut from the worktop slab, 180 mm deep on the dining side', color: '#e6e3de' },
  } },
};

// kitchen wall paint (walls facing into the kitchen only)
export const PAINT_OPTIONS = {
  coolGrey: { name: 'Cool light grey', note: 'Washable / scrubbable kitchen paint', color: '#d9dcdc' },
  white: { name: 'Soft white', note: 'Washable / scrubbable kitchen paint', color: '#eeeeec' },
  offWhite: { name: 'Warm off-white (V1)', note: 'Same as the rest of the flat', color: '#e9e6e0' },
};
