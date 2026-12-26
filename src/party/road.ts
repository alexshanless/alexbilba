// Scroll position <-> road position, plus the settle and stop-jump motions.
//
// The page alternates between stops and open road:
//   [stop 0: read range] [road gap] [stop 1: read range] [road gap] ... [stop 5]
// In a read range the car is parked and tall text scrolls 1:1 with the page.
// In a road gap there is no text and scrolling drives the car, eased so it
// pulls away and brakes. Road position is a number: 2 is parked at stop 3,
// 2.5 is halfway to stop 4.

export interface RoadLayout {
  /** Scroll y where each stop's read range begins (arrived, text at its top). */
  starts: number[];
  /** Scroll y where each read range ends (text at its bottom, about to leave). */
  ends: number[];
  /** Pixels of scroll for one stretch of road between stops. */
  gap: number;
  /** Text overflow of each section, px. 0 when it fits on screen. */
  overflow: number[];
}

/** Share of a road gap over which a stop's text drifts away after it, and in before it.
 * Half: the text hands over at halfway (see handoff), so the drift never stops mid-road. */
export const FADE = 0.5;

/** Browsers round scroll positions to device pixels, so a stop is "reached" within this many px. */
const EPS = 1.5;

// Smootherstep: zero speed and zero acceleration at both ends, so there are no sudden starts.
export const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

function invEase(v: number) {
  let lo = 0;
  let hi = 1;
  for (let k = 0; k < 24; k++) {
    const mid = (lo + hi) / 2;
    if (ease(mid) < v) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function buildLayout(overflow: number[], gap: number): RoadLayout {
  const starts: number[] = [];
  const ends: number[] = [];
  let y = 0;
  overflow.forEach((extra, i) => {
    starts.push(y);
    y += extra;
    ends.push(y);
    if (i < overflow.length - 1) y += gap;
  });
  return { starts, ends, gap, overflow };
}

export function scrollToRoad(layout: RoadLayout, y: number) {
  const { starts, ends, gap } = layout;
  const last = starts.length - 1;
  for (let i = 0; i < last; i++) {
    if (y <= ends[i] + EPS) return i;
    if (y < starts[i + 1] - EPS) return i + ease(clamp01((y - ends[i]) / gap));
    if (y < starts[i + 1]) return i + 1;
  }
  return last;
}

/** Inverse of scrollToRoad. A whole number lands on that stop's arrival point. */
export function roadToScroll(layout: RoadLayout, road: number) {
  const last = layout.starts.length - 1;
  const r = Math.min(last, Math.max(0, road));
  const i = Math.floor(r);
  const f = r - i;
  if (i >= last || f < 1e-6) return layout.starts[i];
  return layout.ends[i] + layout.gap * invEase(f);
}

export interface SectionView {
  /** 0..1 */
  opacity: number;
  /** -1 leaving upward, 0 in place, 1 arriving from below. Scaled by the caller. */
  drift: number;
  /** Px the text has scrolled within its own read range. */
  inner: number;
  /** Fully shown: the only state where its links can be used. */
  active: boolean;
}

export function sectionView(layout: RoadLayout, i: number, y: number): SectionView {
  const { starts, ends, gap, overflow } = layout;
  if (y >= starts[i] - EPS && y <= ends[i] + EPS) {
    return { opacity: 1, drift: 0, inner: Math.min(overflow[i], Math.max(0, y - starts[i])), active: true };
  }
  if (y > ends[i]) {
    const t = clamp01((y - ends[i]) / (gap * FADE));
    return { opacity: 1 - t, drift: -t, inner: overflow[i], active: false };
  }
  const t = clamp01((starts[i] - y) / (gap * FADE));
  return { opacity: 1 - t, drift: t, inner: 0, active: false };
}

/** Whose text the road shows: the stop behind until halfway, then the one ahead. A small band
 * around halfway keeps the current owner, so a page resting there does not flicker. */
export function handoff(road: number, current: number, band = 0.04): number {
  const near = Math.round(road);
  if (Math.abs(road - current) <= 0.5 + band) return current;
  return near;
}

/** The nearest stop boundary in the road gap around y, or null inside a read range. */
export function nearestBoundary(layout: RoadLayout, y: number): { y: number; distance: number } | null {
  const { starts, ends } = layout;
  for (let i = 0; i < starts.length - 1; i++) {
    if (y >= ends[i] && y <= starts[i + 1]) {
      const back = y - ends[i];
      const ahead = starts[i + 1] - y;
      const near = back <= ahead ? { y: ends[i], distance: back } : { y: starts[i + 1], distance: ahead };
      return near.distance <= EPS ? { ...near, distance: 0 } : near;
    }
  }
  return null;
}
