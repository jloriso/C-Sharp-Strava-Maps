export interface ActivityPaletteColor {
  name: string;
  color: string;
}

const basePalette: ActivityPaletteColor[] = [
  { name: 'Strava Orange', color: '#fc4c02' },
  { name: 'Sky Blue', color: '#00b0ff' },
  { name: 'Gray', color: '#8a8a8a' },
  { name: 'Crimson', color: '#e6194b' },
  { name: 'Green', color: '#3cb44b' },
  { name: 'Yellow', color: '#ffe119' },
  { name: 'Blue', color: '#4363d8' },
  { name: 'Orange', color: '#f58231' },
  { name: 'Purple', color: '#911eb4' },
  { name: 'Cyan', color: '#46f0f0' },
  { name: 'Magenta', color: '#f032e6' },
  { name: 'Lime', color: '#bcf60c' },
  { name: 'Pink', color: '#fabebe' },
  { name: 'Teal', color: '#008080' },
  { name: 'Lavender', color: '#e6beff' },
  { name: 'Brown', color: '#9a6324' },
  { name: 'Maroon', color: '#800000' },
  { name: 'Mint', color: '#aaffc3' },
  { name: 'Olive', color: '#808000' },
  { name: 'Peach', color: '#ffd8b1' },
  { name: 'Navy', color: '#000075' },
  { name: 'Medium Gray', color: '#808080' },
  { name: 'White', color: '#ffffff' },
  { name: 'Black', color: '#000000' },
];

const generatedPalette: ActivityPaletteColor[] = [];
const knownColors = new Set(basePalette.map(option => option.color));
for (const lightness of [42, 55, 68]) {
  for (let hue = 0; hue < 360; hue += 7.5) {
    const color = hslToHex(hue, 68, lightness);
    if (knownColors.has(color)) continue;
    knownColors.add(color);
    generatedPalette.push({ name: `Spectrum ${generatedPalette.length + 1}`, color });
  }
}

export const activityColorPalette = [...basePalette, ...generatedPalette];

export function findUnusedActivityColor(usedColors: Iterable<string>): string {
  const used = new Set([...usedColors].map(color => color.toLowerCase()));
  const available = activityColorPalette.find(option => !used.has(option.color));
  if (available) return available.color;
  throw new Error('Could not generate an unused activity color.');
}

function hslToHex(hue: number, saturation: number, lightness: number): string {
  const s = saturation / 100;
  const l = lightness / 100;
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const x = chroma * (1 - Math.abs((hue / 60) % 2 - 1));
  const m = l - chroma / 2;
  const [r, g, b] = hue < 60 ? [chroma, x, 0]
    : hue < 120 ? [x, chroma, 0]
      : hue < 180 ? [0, chroma, x]
        : hue < 240 ? [0, x, chroma]
          : hue < 300 ? [x, 0, chroma]
            : [chroma, 0, x];
  return `#${[r, g, b].map(value =>
    Math.round((value + m) * 255).toString(16).padStart(2, '0')).join('')}`;
}
