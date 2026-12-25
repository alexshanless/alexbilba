import { STEMS, type StemMix } from '../content/types';
import stems from './stems.json';

// The player's waveform: one shape per section, from the music that section plays.
// Each stem's loudness over one loop was measured from the real synth
// (art/waveforms/measure.cjs, into stems.json); a section's shape is its own mix of
// those. The kick, the same in nearly every section, is left out so what sets each
// section apart (the lead's phrases, the arp's runs, the pad's swells) shows.

/** Slices per section. */
export const BINS = 64;

/** How much each stem counts toward the shape. */
const WEIGHT: Record<(typeof STEMS)[number], number> = { kick: 0, bass: 0.5, hat: 0.45, clap: 0.7, pad: 0.7, arp: 0.9, lead: 1.1 };

export function sectionShapes(mixes: readonly StemMix[]): Float32Array[] {
  const env = stems as Record<string, number[]>;
  const raw = mixes.map((mix) => {
    const shape = new Float32Array(BINS);
    for (const stem of STEMS) {
      const e = env[stem];
      if (!e) continue;
      for (let b = 0; b < BINS; b++) shape[b] += mix[stem] * WEIGHT[stem] * (e[b] ?? 0);
    }
    return shape;
  });
  // One scale for all six, so a sparse section reads lower than a full one; a curve so peaks stand out.
  const peak = Math.max(1e-6, ...raw.map((s) => Math.max(...s)));
  for (const shape of raw) for (let b = 0; b < BINS; b++) shape[b] = 0.1 + 0.9 * (shape[b] / peak) ** 1.6;
  return raw;
}

export interface WaveState {
  shapes: Float32Array[] | null;
  /** 0 to sections - 1, continuous. */
  road: number;
  current: number;
  accent: string;
  /** Seconds, for the gentle movement; frozen while paused. */
  time: number;
  /** 0 to 1: how much the bars move (music level while playing, 0 when paused). */
  motion: number;
}

/** Where each section's segment sits, CSS px, for the canvas and the buttons over it. */
export function segments(width: number, count: number, gap: number) {
  const w = (width - gap * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) => ({ x: i * (w + gap), w }));
}

/** The playhead's x, CSS px: at a stop, the middle of its segment; between stops, along the way. */
export function playheadX(road: number, segs: { x: number; w: number }[]) {
  const u = Math.min(segs.length - 0.001, Math.max(0, road + 0.5));
  const i = Math.floor(u);
  return segs[i].x + (u - i) * segs[i].w;
}

export function drawWave(g: CanvasRenderingContext2D, width: number, height: number, top: number, segs: { x: number; w: number }[], s: WaveState) {
  g.clearRect(0, 0, width, top + height + 4);
  const head = playheadX(s.road, segs);
  const BAR = 3;
  const STEP = 5;
  segs.forEach((seg, i) => {
    const shape = s.shapes?.[i];
    const count = Math.max(1, Math.floor(seg.w / STEP));
    for (let k = 0; k < count; k++) {
      const x = seg.x + k * STEP + (seg.w - count * STEP) / 2;
      // The loudest slice this bar covers, so no peak falls between bars.
      let at = 0.3;
      if (shape) {
        const from = Math.floor((k / count) * BINS);
        const to = Math.max(from + 1, Math.floor(((k + 1) / count) * BINS));
        at = 0;
        for (let j = from; j < to && j < BINS; j++) at = Math.max(at, shape[j]);
      }
      // Gentle movement while playing: a slow ripple, stronger with the music.
      const ripple = 1 + s.motion * 0.16 * Math.sin(s.time * 2.4 + k * 0.45 + i * 1.3);
      const h = Math.max(2, height * Math.min(1, at * ripple));
      const played = x + BAR / 2 < head;
      g.fillStyle = played ? s.accent : i === s.current ? 'rgba(255,255,255,.5)' : 'rgba(255,255,255,.26)';
      g.globalAlpha = played && i !== s.current ? 0.78 : 1;
      g.beginPath();
      g.roundRect(x, top + (height - h) / 2, BAR, h, 1.5);
      g.fill();
    }
  });
  g.globalAlpha = 1;
}
