import { ERAS, type EraId } from '../../world/eras';

function matrix(): string {
  const bars = [2, 4, 6, 5, 3, 2, 4, 7, 6, 4, 3, 5, 4, 2];
  const dots = bars.map((height, column) => {
    const x = 9 + column * 9;
    const levels = Array.from({ length: height }, (_, row) => 79 - row * 8);
    return [...levels, 71 - height * 8].map(y => `M${x} ${y}h0`).join('');
  });
  return `<path d="${dots.join('')}" stroke="currentColor" stroke-linecap="round" stroke-width="6"/>`;
}

function pixel(): string {
  // Fill the silhouette through a tiled screen so even long beams have pixel gaps.
  return `<defs><pattern id="pixels" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="3.4" height="3.4"/></pattern></defs>
<g fill="url(#pixels)"><path d="M8 80h124v4H8zM92 16h4v64h-4zM104 16h4v64h-4zM24 16h100v4H24zM112 20h12v8h-12zM96 8h8v8h-8zM52 20h4v20h-4zM44 40h20v8H44z"/>
<path opacity=".65" d="M16 76h60v4H16zM16 64h60v4H16zM16 52h32v4H16zM16 56h4v20h-4zM40 56h4v20h-4zM68 60h4v16h-4z"/>
<path d="M96 24h8v4h-8zM96 36h8v4h-8zM96 48h8v4h-8zM96 60h8v4h-8zM96 72h8v4h-8z"/></g>`;
}

function player(): string {
  const bars = Array.from({ length: 36 }, (_, i) => {
    const length = 5 + Math.round(8 * Math.cos(i * .7) ** 2);
    return `<path transform="rotate(${i * 10})" d="M0 -29v-${length}"/>`;
  });
  return `<g transform="translate(70 47)" fill="none" stroke="currentColor">
<g stroke-width="3">${bars.join('')}</g><circle r="24"/><circle r="16" stroke-width="12" opacity=".24"/>
<path d="M-19 -8a21 21 0 0 1 11 -11M10 17a20 20 0 0 0 8 -9" stroke-width="3"/><circle r="5"/></g>`;
}

function glass(): string {
  return [31, 45, 24, 36].map((level, i) => {
    const x = 17 + i * 28;
    return `<g><rect x="${x}" y="12" width="21" height="56" rx="8" fill="none" stroke="currentColor"/>
<rect x="${x + 3}" y="${65 - level}" width="15" height="${level}" rx="5" opacity=".68"/>
<path d="M${x + 5} 35V21q0 -5 4 -5" fill="none" stroke="currentColor" stroke-width="2"/>
<rect x="${x + 2}" y="71" width="17" height="${Math.round(level / 3)}" rx="5" opacity=".18"/></g>`;
  }).join('');
}

function flat(): string {
  const markers = [16, 52, 88, 124].map((x, i) =>
    `<path d="M${x} 62v5" stroke="currentColor"/><text x="${x}" y="79" text-anchor="middle" font-size="10">${i + 1}</text>`);
  return `<path d="M3 47h9l4 -9 5 19 5 -13 6 3 6 -22 6 39 6 -26 6 9h6l5 -11 5 20 6 -14 5 5 6 -29 6 42 5 -20 5 7h5l5 -10 5 17 5 -7h12" fill="none" stroke="currentColor" stroke-width="2"/>
<path d="M86 11h8l-4 6zM89 16h2v46h-2z"/>${markers.join('')}`;
}

function flow(): string {
  const particles = Array.from({ length: 21 }, (_, i) => {
    const x = 4 + i * 6.6;
    const y = Math.round(46 + 19 * Math.sin(i * .34) + 12 * Math.cos(i * 2.1));
    return `<circle cx="${Math.round(x)}" cy="${y}" r="${i % 3 === 0 ? 1.6 : .9}"/>`;
  });
  return `<path d="M0 46C45 94 72 0 140 36C76 13 45 96 0 51Z"/>
<path opacity=".5" d="M0 36C49 87 75 1 140 49C76 15 54 87 0 38Z"/>
<path d="M0 60C42 92 82 0 140 26" fill="none" stroke="currentColor"/>${particles.join('')}`;
}

const frames: Record<EraId, () => string> = { matrix, pixel, player, glass, flat, flow };

export function still(index: number): string {
  const { id, year, name } = ERAS[index];
  return `<figure class="art"><svg aria-hidden="true" viewBox="0 0 140 94" fill="currentColor">${frames[id]()}</svg>
<figcaption>${year}${year === name ? '' : ' · ' + name}</figcaption></figure>`;
}
