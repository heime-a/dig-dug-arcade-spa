// Authentic 1982 Namco Dig Dug (JP/EU Arcade) color palettes

export const SKY_BLUE = '#0008de';
export const TUNNEL_BLACK = '#000000';
export const HUD_RED = '#ff1818';
export const HUD_WHITE = '#ffffff';
export const HUD_YELLOW = '#ffe800';
export const HUD_CYAN = '#00e8f8';

// 3 rotating underground earth themes (cycle every 4 rounds)
export const EARTH_PALETTES = [
  // Theme 0: Rounds 1-4, 13-16... (Classic Namco Golden -> Orange -> Rust -> Deep Brown)
  {
    name: 'Classic Earth',
    crustTop: '#ffe848',
    crustShade: '#e8a800',
    strata: [
      { base: '#f4b400', dark: '#cc8800', light: '#ffdc44', rim: '#703c00' }, // Layer 1 (200/400)
      { base: '#dc6400', dark: '#ac4000', light: '#ff8c28', rim: '#581e00' }, // Layer 2 (300/600)
      { base: '#b83400', dark: '#881c00', light: '#e05420', rim: '#440c00' }, // Layer 3 (400/800)
      { base: '#8c1c00', dark: '#640c00', light: '#b43418', rim: '#300600' }, // Layer 4 (500/1000)
    ],
  },
  // Theme 1: Rounds 5-8, 17-20... (Golden-Olive -> Khaki-Ochre -> Umber -> Deep Earth)
  {
    name: 'Olive Earth',
    crustTop: '#f4e864',
    crustShade: '#c0b020',
    strata: [
      { base: '#d8c828', dark: '#a89814', light: '#f4e864', rim: '#584c04' },
      { base: '#a49420', dark: '#786c10', light: '#c8b840', rim: '#443c06' },
      { base: '#78681c', dark: '#54480c', light: '#9c8c34', rim: '#302804' },
      { base: '#4c3e18', dark: '#302408', light: '#6c5c2c', rim: '#1c1404' },
    ],
  },
  // Theme 2: Rounds 9-12, 21-24... (Sandy Tan -> Terracotta -> Crimson -> Deep Maroon)
  {
    name: 'Terracotta Earth',
    crustTop: '#ffd098',
    crustShade: '#c88848',
    strata: [
      { base: '#e4a464', dark: '#bc7838', light: '#ffce96', rim: '#643814' },
      { base: '#cc5034', dark: '#9c301c', light: '#f07458', rim: '#50140a' },
      { base: '#9c2034', dark: '#700c1c', light: '#c84054', rim: '#38060e' },
      { base: '#681028', dark: '#440614', light: '#8c2440', rim: '#20020a' },
    ],
  },
];

// Character & object color legend used by pixel-art matrices in sprites.js
export const SPRITE_COLORS = {
  '.': null,        // transparent
  'W': '#ffffff',   // crisp white (Taizo suit, eyes, highlights)
  'B': '#0048ff',   // Namco bright royal blue (Taizo helmet/trim/boots)
  'C': '#00d8ff',   // cyan highlight (drill tip, hose)
  'R': '#ff1818',   // vibrant red (Pooka body, Taizo visor, Fygar belly, tomato)
  'D': '#b80000',   // dark red (shading)
  'Y': '#ffe800',   // bright yellow (Pooka goggles, Fygar wings, flame core, pineapple)
  'O': '#ff8800',   // orange (carrot, flame mid, feet, gold)
  'G': '#00c828',   // emerald green (Fygar body, leaves, pepper, cucumber)
  'g': '#007818',   // dark green (shading)
  'P': '#ffb888',   // peach/skin (Taizo face, mushroom stem, garlic)
  'K': '#141414',   // near-black outline/pupils
  'X': '#141414',   // dark eye mark
  'S': '#f4ece0',   // warm stone highlight (arcade boulder highlight)
  'M': '#bc946c',   // warm earth-tone stone body (authentic Namco boulder)
  'm': '#5e3a1e',   // dark umber boulder cracks & bevel shadow
  'V': '#9828d8',   // purple (eggplant)
  'v': '#601090',   // dark purple (eggplant shade)
  'L': '#ff78b8',   // pink/magenta (turnip accent)
  'T': '#d8b078',   // tan (mushroom cap)
};
