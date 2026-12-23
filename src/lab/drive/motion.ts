import { nearestBoundary, roadToScroll, scrollToRoad, type RoadLayout } from './road';

// Moves the page for the user in two cases only:
// - settle: scrolling went idle near a stop, so glide the last bit into it;
// - jump: a stop 1 to 6 control was pressed.
// Any wheel, touch, pointer or key input cancels either one at once, and so
// does any scroll this class did not make (a scrollbar drag, find in page).

const IDLE_MS = 160;

const smooth = (t: number) => t * t * (3 - 2 * t);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export interface MotionOptions {
  layout(): RoadLayout;
  settleDistancePx(): number;
  settleTime(): number;
  reduced(): boolean;
}

export class ScrollMotion {
  mode: 'idle' | 'settle' | 'jump' = 'idle';
  /** The stop a jump is heading to, so the stops it passes can keep their text hidden. */
  jumpTarget: number | null = null;
  /** The stop a jump left from, so its text can fade out normally. */
  jumpFrom: number | null = null;

  private start = 0;
  private duration = 0;
  private from = 0;
  private to = 0;
  private lastSetY = Number.NaN;
  private lastScrollAt = 0;
  private touching = false;
  private checkedY = Number.NaN;
  private readonly options: MotionOptions;

  constructor(options: MotionOptions) {
    this.options = options;
    const cancel = () => this.cancel();
    addEventListener('wheel', cancel, { passive: true });
    addEventListener('pointerdown', cancel, { passive: true });
    addEventListener('keydown', cancel);
    addEventListener('touchstart', () => { this.touching = true; this.cancel(); }, { passive: true });
    const release = () => { this.touching = false; this.lastScrollAt = performance.now(); };
    addEventListener('touchend', release, { passive: true });
    addEventListener('touchcancel', release, { passive: true });
    addEventListener('scroll', () => {
      if (this.mode === 'idle') this.lastScrollAt = performance.now();
    }, { passive: true });
  }

  cancel() {
    this.mode = 'idle';
    this.jumpTarget = null;
    this.jumpFrom = null;
    this.lastScrollAt = performance.now();
  }

  /** Drive to a stop, passing through the ones between. */
  goTo(stop: number) {
    const layout = this.options.layout();
    const target = layout.starts[stop];
    if (this.options.reduced()) {
      this.set(target);
      this.cancel();
      this.checkedY = scrollY;
      return;
    }
    const from = scrollToRoad(layout, scrollY);
    const distance = Math.abs(stop - from);
    if (distance < 1e-3 && Math.abs(scrollY - target) < 1) return;
    this.mode = 'jump';
    this.jumpTarget = stop;
    this.jumpFrom = Math.round(from);
    this.from = from;
    this.to = stop;
    this.start = performance.now();
    this.duration = Math.min(2600, 600 + 400 * distance);
    this.lastSetY = scrollY;
  }

  /** Call once per frame before reading scroll position. */
  update(now: number) {
    const y = scrollY;
    if (this.mode !== 'idle' && Math.abs(y - this.lastSetY) > 2) this.cancel();

    if (this.mode === 'jump') {
      const t = Math.min(1, (now - this.start) / this.duration);
      const road = this.from + (this.to - this.from) * easeInOut(t);
      this.set(roadToScroll(this.options.layout(), road));
      if (t >= 1) this.finish();
      return;
    }

    if (this.mode === 'settle') {
      const t = Math.min(1, (now - this.start) / this.duration);
      this.set(this.from + (this.to - this.from) * smooth(t));
      if (t >= 1) this.finish();
      return;
    }

    if (this.touching || now - this.lastScrollAt < IDLE_MS || y === this.checkedY) return;
    this.checkedY = y;
    const near = nearestBoundary(this.options.layout(), y);
    const limit = this.options.settleDistancePx();
    if (!near || near.distance < 0.5 || near.distance > limit) return;
    if (this.options.reduced()) {
      this.set(near.y);
      this.checkedY = scrollY;
      return;
    }
    this.mode = 'settle';
    this.from = y;
    this.to = near.y;
    this.start = now;
    this.duration = 1000 * this.options.settleTime() * (0.5 + 0.5 * Math.sqrt(near.distance / Math.max(1, limit)));
    this.lastSetY = y;
  }

  private finish() {
    this.mode = 'idle';
    this.jumpTarget = null;
    this.jumpFrom = null;
    this.checkedY = scrollY;
    this.lastScrollAt = 0;
  }

  private set(y: number) {
    window.scrollTo(0, y);
    this.lastSetY = scrollY;
  }
}
