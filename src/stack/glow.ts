import type { Stem, StemMix } from '../content/types';
import stemEnvelopes from '../player/stems.json';
import type { Pulse } from '../pulse/pulse';
import type { StackLights } from '../world/types';
import './stack.css';

// The Stack groups light up with their faders. At rest the skills are white and only each
// group's heading line and fader carry its color. While a fader is held, dragged or has
// keyboard focus (or the group is pointed at or tapped), that group's skills glow in its
// color, its meter and lights come up, and the others dim a little; 1.5 s after release
// all is back at rest. The glow follows the fader and pulses softly with the group's own
// stems, read from the loop's measured envelopes (src/player/stems.json), so drums pulse
// Workflow and the bass pulses Backend. At 0 the group goes quiet: grey skills, empty meter,
// lights out. The whole group always changes together: skills never light one by one.
// On the first arrival of a visit the four groups light once each, left to right, a beat
// apiece. Paused: colors follow the faders, nothing pulses. Reduced motion: colors only.

/** How long a group stays lit after its fader is let go, seconds. */
const HOLD = 1.5;
/** After a pointer leaves a group or its strip. */
const HOVER_HOLD = 0.5;
/** Each stem's share of its group's pulse: the kick and clap carry the drums, the hat ticks lightly. */
const STEM_WEIGHT: Record<Stem, number> = { kick: 1, clap: 0.8, hat: 0.4, lead: 1, arp: 0.8, bass: 1, pad: 1 };
const SWEEP_KEY = 'stack-sweep';
const BINS_PER_BEAT = 4;

export interface StackGlowOptions {
  /** The group blocks (heading and skills), in content order. */
  groups: readonly HTMLElement[];
  /** The fader strips and their inputs, in the same order. */
  strips: readonly HTMLElement[];
  inputs: readonly HTMLInputElement[];
  /** Each group's stems, and the Stack section's mix. */
  stems: readonly (readonly Stem[])[];
  mix: StemMix;
  colors: readonly string[];
  /** The live fader levels, 0 to 1 (read every frame). */
  levels: readonly number[];
}

export interface FrameState {
  /** The Stack section is the one in view. */
  here: boolean;
  reduced: boolean;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ease = (current: number, goal: number, dt: number, up: number, down: number) =>
  current + (goal - current) * (1 - Math.exp(-dt / (goal > current ? up : down)));

export function mountStackGlow(options: StackGlowOptions) {
  const n = options.groups.length;
  const env = stemEnvelopes as Record<Stem, number[]>;
  const bins = env.kick.length;
  // Each group's pulse over one loop: its stems in the section's mix, scaled to its own peak.
  const shapes = options.stems.map((stems) => {
    const shape = new Float32Array(bins);
    for (const stem of stems) for (let b = 0; b < bins; b++) shape[b] += (options.mix[stem] ?? 0) * STEM_WEIGHT[stem] * env[stem][b];
    const peak = Math.max(1e-6, ...shape);
    return shape.map((v) => v / peak);
  });

  const pressed = new Array<boolean>(n).fill(false);
  const keyed = new Array<boolean>(n).fill(false);
  const hovered = new Array<boolean>(n).fill(false);
  /** Until when (seconds) a released group stays lit. */
  const until = new Array<number>(n).fill(-Infinity);
  const focus = new Array<number>(n).fill(0);
  const sound = new Array<number>(n).fill(0.6);
  const light = new Array<number>(n).fill(0.35);
  const lights: StackLights = { colors: options.colors, light, focus, sound };
  const now = () => performance.now() / 1000;
  const listeners = new AbortController();
  const on = <K extends keyof HTMLElementEventMap>(target: HTMLElement | Window, type: K, fn: (e: HTMLElementEventMap[K]) => void) =>
    target.addEventListener(type, fn as EventListener, { signal: listeners.signal });

  options.inputs.forEach((input, i) => {
    on(input, 'pointerdown', () => {
      pressed[i] = true;
    });
    on(input, 'input', () => {
      until[i] = Math.max(until[i], now() + HOLD);
    });
    // Keyboard focus lights the group; the focus a click leaves behind does not (it would never let go).
    on(input, 'focus', () => {
      keyed[i] = input.matches(':focus-visible');
    });
    on(input, 'blur', () => {
      if (keyed[i]) until[i] = now() + HOLD;
      keyed[i] = false;
    });
  });
  on(window, 'pointerup', () => release());
  on(window, 'pointercancel', () => release());
  function release() {
    pressed.forEach((held, i) => {
      if (held) until[i] = now() + HOLD;
      pressed[i] = false;
    });
  }
  // Pointing at a group (or its strip) lights it and its fader and meter; a tap holds it a moment.
  [options.groups, options.strips].forEach((list) => list.forEach((node, i) => {
    on(node, 'pointerenter', (e) => {
      if (e.pointerType === 'mouse') hovered[i] = true;
    });
    on(node, 'pointerleave', (e) => {
      if (e.pointerType !== 'mouse') return;
      hovered[i] = false;
      until[i] = Math.max(until[i], now() + HOVER_HOLD);
    });
  }));
  options.groups.forEach((node, i) => on(node, 'click', () => {
    until[i] = Math.max(until[i], now() + HOLD);
  }));

  // The once-a-visit sweep.
  let swept = false;
  try {
    swept = sessionStorage.getItem(SWEEP_KEY) === '1';
  } catch {
    // Storage can be off: the sweep then plays once per page load.
  }
  let arrivedAt = -1;
  let sweepBeat = NaN;
  let sweepTime = NaN;

  function sweeping(i: number, pulse: Pulse, playing: boolean, t: number) {
    if (Number.isNaN(sweepBeat) && Number.isNaN(sweepTime)) return false;
    const step = playing && !Number.isNaN(sweepBeat) ? pulse.beat - sweepBeat : (t - sweepTime) / 0.5;
    if (step >= n) {
      sweepBeat = NaN;
      sweepTime = NaN;
      return false;
    }
    return step >= 0 && Math.floor(step) === i;
  }

  return {
    /** True while something here still changes on its own: a glow easing, a hold running out, the sweep. */
    busy() {
      const t = now();
      if (!Number.isNaN(sweepBeat) || !Number.isNaN(sweepTime) || (arrivedAt >= 0 && !swept)) return true;
      for (let i = 0; i < n; i++) if (t < until[i] || (focus[i] > 0.002 && focus[i] < 0.998)) return true;
      return false;
    },
    /** Per frame: updates the page's colors and returns the state for the meters and lights. */
    frame(pulse: Pulse, dt: number, state: FrameState): StackLights {
      const t = now();
      const playing = pulse.running && pulse.rest < 0.01;
      // Arriving at Stack the first time this visit: once the text has settled, one beat per group.
      if (state.here && !swept && !state.reduced) {
        if (arrivedAt < 0) arrivedAt = t;
        else if (t - arrivedAt > 0.9) {
          swept = true;
          try {
            sessionStorage.setItem(SWEEP_KEY, '1');
          } catch {
            // See above.
          }
          if (playing) sweepBeat = Math.ceil(pulse.beat);
          else sweepTime = t;
        }
      } else if (!state.here) arrivedAt = -1;

      // Where the loop is now, in envelope bins.
      const beatInLoop = (((pulse.beat % 16) + 16) % 16) * BINS_PER_BEAT;
      const b0 = Math.floor(beatInLoop) % bins;
      const frac = beatInLoop - Math.floor(beatInLoop);
      let anyFocus = 0;
      for (let i = 0; i < n; i++) {
        const want = pressed[i] || keyed[i] || hovered[i] || t < until[i] || sweeping(i, pulse, playing, t) ? 1 : 0;
        focus[i] = state.reduced ? want : ease(focus[i], want, Math.max(0, dt), 0.08, 0.35);
        // The group's sound: soft attack and release, so even the hats stay well under 3 changes a second.
        // Paused or with reduced motion it holds still.
        const goal = playing && !state.reduced ? shapes[i][b0] * (1 - frac) + shapes[i][(b0 + 1) % bins] * frac : 0.6;
        sound[i] = state.reduced || !playing ? goal : ease(sound[i], goal, Math.max(0, dt), 0.05, 0.28);
        anyFocus = Math.max(anyFocus, focus[i]);
      }
      for (let i = 0; i < n; i++) {
        const level = clamp01(options.levels[i] ?? 1);
        // Others dim while one group is in focus.
        const others = Math.max(0, anyFocus - focus[i]);
        const pulseK = 0.78 + 0.22 * sound[i];
        light[i] = level * (0.35 + 0.65 * focus[i] * pulseK) * (1 - 0.3 * others);
        // Follows the fader, but a group held low still shows which one it is.
        const glow = focus[i] * (0.3 + 0.7 * level) * pulseK * (level > 0 ? 1 : 0);
        // Quiet near 0: grey skills and a grey heading line.
        const quiet = 1 - clamp01(level / 0.12);
        const style = (node: HTMLElement) => {
          node.style.setProperty('--glow', glow.toFixed(3));
          node.style.setProperty('--fade', Math.max(quiet, 0.65 * others).toFixed(3));
          node.style.setProperty('--quiet', quiet.toFixed(3));
          node.style.setProperty('--focus', focus[i].toFixed(3));
        };
        style(options.groups[i]);
        if (options.strips[i]) style(options.strips[i]);
      }
      return lights;
    },
    destroy() {
      listeners.abort();
    },
  };
}
