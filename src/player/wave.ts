import type { StemMix } from '../content/types';

// The player's waveform: one shape per section, measured from the music that
// section plays. Each section's mix is rendered offline (one loop, low sample
// rate, no user gesture needed) and its loudness taken in even slices.

/** Slices per section. */
export const BINS = 64;

export async function measureSections(mixes: readonly StemMix[]): Promise<Float32Array[]> {
  const [{ AudioEngine }, { SynthSource }] = await Promise.all([import('../audio/engine'), import('../audio/synthSource')]);
  const shapes: Float32Array[] = [];
  for (const mix of mixes) {
    // One at a time, yielding between them, so the page never stalls.
    await new Promise((resolve) => setTimeout(resolve, 0));
    const samples = await AudioEngine.renderSection(new SynthSource(), mix);
    const shape = new Float32Array(BINS);
    const per = Math.floor(samples.length / BINS);
    for (let b = 0; b < BINS; b++) {
      let sum = 0;
      for (let i = b * per; i < (b + 1) * per; i++) sum += samples[i] * samples[i];
      shape[b] = Math.sqrt(sum / per);
    }
    shapes.push(shape);
  }
  // One scale for all six, so a quiet section looks quieter; a square root so soft parts still show.
  const peak = Math.max(1e-6, ...shapes.map((s) => Math.max(...s)));
  for (const shape of shapes) for (let b = 0; b < BINS; b++) shape[b] = Math.sqrt(shape[b] / peak);
  return shapes;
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
      const at = shape ? shape[Math.min(BINS - 1, Math.floor((k / count) * BINS))] : 0.3;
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
