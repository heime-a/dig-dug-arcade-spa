// Authentic 1982 Namco Dig Dug (JP/EU Arcade) color palettes
// Clean flat Namco earth strata with subtle sparse tile pebbles and bold 3-color sprite tones.

export const SKY_BLUE = '#0000de';
export const TUNNEL_BLACK = '#000000';
export const HUD_RED = '#ff0000';
export const HUD_WHITE = '#ffffff';
export const HUD_YELLOW = '#ffe800';
export const HUD_CYAN = '#00e8f8';

// 3 rotating underground earth themes (cycle every 4 rounds)
export const EARTH_PALETTES = [
  // Theme 0: Rounds 1-4, 13-16... (Authentic Namco Golden Yellow -> Orange -> Brick Red -> Dark Brown)
  {
    name: 'Classic Earth',
    crustTop: '#ffe820',
    crustShade: '#e8a800',
    strata: [
      { base: '#ffb800', dark: '#d88800', light: '#ffe040' }, // Layer 1 (200/400)
      { base: '#e06800', dark: '#b44400', light: '#ff9020' }, // Layer 2 (300/600)
      { base: '#c03000', dark: '#8c1800', light: '#e85018' }, // Layer 3 (400/800)
      { base: '#8c1800', dark: '#600800', light: '#b43010' }, // Layer 4 (500/1000)
    ],
  },
  // Theme 1: Rounds 5-8, 17-20... (Golden Ochre -> Olive -> Warm Umber -> Deep Brown)
  {
    name: 'Olive Earth',
    crustTop: '#f8e848',
    crustShade: '#c4b018',
    strata: [
      { base: '#d8c420', dark: '#a8940c', light: '#f4e450' },
      { base: '#a4901c', dark: '#78680c', light: '#c8b438' },
      { base: '#786018', dark: '#544008', light: '#9c842c' },
      { base: '#4c3814', dark: '#302006', light: '#6c5424' },
    ],
  },
  // Theme 2: Rounds 9-12, 21-24... (Tan -> Terracotta -> Crimson -> Deep Maroon)
  {
    name: 'Terracotta Earth',
    crustTop: '#ffd088',
    crustShade: '#c88440',
    strata: [
      { base: '#e4a058', dark: '#b87430', light: '#ffc884' },
      { base: '#cc4c30', dark: '#9c2c18', light: '#f07050' },
      { base: '#9c1c30', dark: '#700818', light: '#c83c50' },
      { base: '#680c24', dark: '#440412', light: '#8c203c' },
    ],
  },
];

// Bold Namco 1982 arcade sprite colors (crisp high-contrast primaries, minimal shading)
export const SPRITE_COLORS = {
  '.': null,        // transparent
  'W': '#ffffff',   // pure white (Taizo suit, eyes, rock highlight)
  'B': '#0048ff',   // Namco royal blue (Taizo helmet/trim/boots)
  'C': '#00d8ff',   // bright cyan (pump hose stripe)
  'R': '#ff0000',   // pure arcade red (Pooka body, Taizo visor/stripe, Fygar belly, tomato)
  'D': '#c80000',   // deep red accent
  'Y': '#ffe800',   // pure arcade yellow (Pooka goggles/feet, Fygar wings, flame core, pineapple)
  'O': '#ff8800',   // arcade orange (carrot, flame edge)
  'G': '#00c800',   // pure arcade emerald green (Fygar body, leaves, pepper, cucumber)
  'g': '#007800',   // deep green accent
  'P': '#ffb888',   // warm cream (mushroom stem, garlic)
  'K': '#000000',   // pure black pupils/cracks
  'X': '#000000',   // black mark
  'S': '#ffffff',   // crisp white boulder top shine
  'M': '#c89868',   // authentic Namco tan boulder body
  'm': '#683818',   // dark brown boulder shadow & cracks
  'V': '#9820d8',   // purple (eggplant)
  'v': '#5c0c90',   // dark purple
  'L': '#ff68b0',   // pink (turnip)
  'T': '#d8a868',   // tan (mushroom cap)
};
