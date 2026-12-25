import type { WebGLRenderer } from 'three';
import { isPhoneDevice } from './club/assets';

// When frames run slow, the pixel ratio is the first thing to give: it drops a
// step at a time (to 1 at the lowest) and climbs back once frames are fast.
// Desktop starts (and tops out) at 1.5: the text is HTML and stays sharp, and the
// room's soft light looks the same at 1.5 as at 2 for about half the pixels.
// Phones keep 2 (they skip the composer and its glow).

const STEPS = [2, 1.75, 1.5, 1.25, 1];

export function createAdaptiveDpr(renderer: WebGLRenderer, onChange: () => void, top?: number) {
  const max = Math.min(window.devicePixelRatio || 1, top ?? (isPhoneDevice() ? 2 : 1.5));
  const steps = STEPS.filter((s) => s <= max);
  if (steps[0] !== max) steps.unshift(max);
  let index = 0;
  let slow = 0;
  let fast = 0;
  let avg = 1 / 60;
  let enabled = true;
  /** Frames a second the page is asking for (60, or 30 to save power): slow means slower than that. */
  let budget = 60;

  function frame(dt: number) {
    if (!enabled || dt <= 0 || dt > 0.25) return;
    avg += (dt - avg) * 0.1;
    const k = 60 / budget;
    if (avg > k / 48) {
      slow += dt;
      fast = 0;
    } else if (avg < k / 57) {
      fast += dt;
      slow = 0;
    } else {
      slow = 0;
      fast = 0;
    }
    if (slow > 1.5 && index < steps.length - 1) {
      index++;
      slow = 0;
      apply();
    } else if (fast > 6 && index > 0) {
      index--;
      fast = 0;
      apply();
    }
  }

  function apply() {
    renderer.setPixelRatio(steps[index]);
    onChange();
  }

  return {
    frame,
    get ratio() {
      return steps[index];
    },
    /** The frame rate the page is drawing at: a deliberate 30 is not a slow 60. */
    setBudget(fps: number) {
      if (fps === budget) return;
      budget = fps;
      avg = 1 / fps;
      slow = 0;
      fast = 0;
    },
    /** Lab checks render frames back to back: switch adapting off for them. */
    setEnabled(on: boolean) {
      enabled = on;
    },
  };
}
