import type { WebGLRenderer } from 'three';

// When frames run slow, the pixel ratio is the first thing to give: it drops a
// step at a time (to 1 at the lowest) and climbs back once frames are fast.

const STEPS = [2, 1.75, 1.5, 1.25, 1];

export function createAdaptiveDpr(renderer: WebGLRenderer, onChange: () => void) {
  const max = Math.min(window.devicePixelRatio || 1, 2);
  const steps = STEPS.filter((s) => s <= max);
  if (steps[0] !== max) steps.unshift(max);
  let index = 0;
  let slow = 0;
  let fast = 0;
  let avg = 1 / 60;
  let enabled = true;

  function frame(dt: number) {
    if (!enabled || dt <= 0 || dt > 0.25) return;
    avg += (dt - avg) * 0.1;
    if (avg > 1 / 48) {
      slow += dt;
      fast = 0;
    } else if (avg < 1 / 57) {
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
    /** Lab checks render frames back to back: switch adapting off for them. */
    setEnabled(on: boolean) {
      enabled = on;
    },
  };
}
