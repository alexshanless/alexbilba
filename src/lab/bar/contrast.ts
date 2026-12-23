import type { SkinCss, SkinTokens } from '../../skins/types';

const rules: readonly [keyof SkinCss, keyof SkinCss, number][] = [
  ['text', 'bg', 4.5], ['text', 'surface', 4.5],
  ['textSoft', 'bg', 4.5], ['textSoft', 'surface', 4.5],
  ['peak', 'bg', 4.5], ['focus', 'bg', 3], ['focus', 'surface', 3],
];

function luminance(hex: string) {
  const linear = (start: number) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
}

export function checkContrast(skin: SkinTokens) {
  return rules.map(([foreground, background, minimum]) => {
    const a = luminance(skin.css[foreground]);
    const b = luminance(skin.css[background]);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    return { foreground, background, minimum, ratio, pass: ratio >= minimum };
  });
}
