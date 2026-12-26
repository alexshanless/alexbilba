import type { Pulse } from '../pulse/pulse';
import type { Skin } from './skin';

// What the party page needs from its 3D world. The club (clubWorld.ts) is the
// one world at launch; the drive lives on the drive-archive tag.

export interface WorldParams {
  /** Seconds for the camera to close most of the gap to its target. 0 is instant. */
  smoothing: number;
}

/** What the page has loaded or set, for the section scenes. */
export interface ShowState {
  /** The loaded disc: its place in the projects list and the label the LED wall spells out. */
  disc: { index: number; label: string } | null;
  /** Stack fader levels, 0 to 1, one per stack group in content order. */
  faders: readonly number[];
  /** The stack group names, for the fader meters' labels. */
  faderNames?: readonly string[];
  /** The project step names, for the waveform's four markers. */
  steps?: readonly string[];
  /**
   * The Projects scene's picture: a small canvas showing the site on the wall. The page lays the
   * sharp site over the wall itself; this lights the room and stands in while it fades.
   */
  screen?: CanvasImageSource | null;
  /** The loaded record's brand color, CSS. The rig's lights move to it. Null: the skin's colors. */
  tint?: string | null;
}

/**
 * The Stack section's four groups, live, in content order. The page writes it every frame;
 * the LED wall's meters and one pair of stage lights per group follow it.
 */
export interface StackLights {
  /** One color per group, CSS hex. */
  colors: readonly string[];
  /** How lit the group's lights and meter are: 0 out (fader at 0), about 0.35 at rest, 1 in focus. */
  light: readonly number[];
  /** 0 to 1: the group is being changed or pointed at. */
  focus: readonly number[];
  /** 0 to 1: the group's own stems, as heard now (still while paused). */
  sound: readonly number[];
}

export interface WorldStats {
  fps: number;
  calls: number;
  triangles: number;
  pixelRatio: number;
  /** Smoothed position along the stops, 0 to stops - 1. */
  position: number;
  speed: number;
  fov: number;
  /** The LED wall's current scene, for the readout. */
  scene: string;
}

/** A screen rectangle in CSS px. */
export interface ScreenRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The way in: the hallway behind the club's back wall, lit by a flashlight,
 * and the walk through the party door to the first section's view, with no cut.
 * The hallway loads with the page; the club loads when openClub() is called.
 */
export interface Entrance {
  /** Resolves once the hallway is drawn in full (the club may still be loading). */
  readonly ready: Promise<void>;
  /** True until the walk ends: the hallway owns the camera. */
  readonly active: boolean;
  /** Starts loading the club behind the party door. Resolves once it is drawn in full. */
  openClub(): Promise<void>;
  /** Flips the light switch: the bulb comes on, flickers once, dies, and the flashlight comes on. `instant`: no flicker. */
  flip(instant?: boolean): void;
  /** Seconds from flip() to the flashlight. */
  readonly flipSeconds: number;
  /** Points the flashlight at a spot on the canvas, in CSS px. */
  aim(x: number, y: number): void;
  /** Where the doors and the light switch are on screen, for the buttons over them. */
  doors(): { party: ScreenRect; simple: ScreenRect; light: ScreenRect };
  /** Opens the party door and walks in. Needs the club: call openClub() first. Resolves at the first section's view. */
  walk(): Promise<void>;
  /**
   * Opens the simple door and walks toward its light. `dark`: the page beyond is in dark mode.
   * Resolves when the light fills the screen.
   */
  leave(dark: boolean): Promise<void>;
  /** 0 to 1 along the walk or the leave. */
  progress(): number;
}

export interface World {
  /** Present when the world was made with the hallway in front of it. */
  readonly entrance?: Entrance;
  /**
   * Phones: the share of the screen height the text may use, from the top.
   * Tall sections scroll inside it so the rest of the scene stays clear. 1 = all of it.
   */
  readonly phoneTextBand?: number;
  setTarget(road: number, jump?: boolean): void;
  setParams(params: WorldParams): void;
  /** Where the room's focus point should sit, as canvas fractions. */
  setCarScreen(x: number, y: number): void;
  setCompact(on: boolean): void;
  /**
   * The part of the canvas no text, wash or bar covers, in CSS px. The 2D
   * fallback fits its picture to it; the 3D world may ignore it.
   */
  setFreeArea?(left: number, top: number, right: number, bottom: number): void;
  /** The LED wall's current era, by index into ERAS. */
  era?(): number;
  /**
   * The LED wall's four corners on screen, CSS px: top left, top right, bottom right, bottom left,
   * as of the last frame. Null when the wall is not drawn or is partly behind the camera.
   */
  screenQuad?(): number[] | null;
  setReducedMotion(on: boolean): void;
  resize(width: number, height: number): void;
  render(pulse: Pulse, dt: number): void;
  stats(): WorldStats;
  /** Recolors the whole world. */
  setSkin(skin: Skin): void;
  /**
   * A drum pad hit: a wave of motion through the scene, 0 to 1. Worlds take at
   * most SHOCK_PER_SECOND waves a second, so mashing pads cannot flash.
   */
  shockwave(strength: number): void;
  /** The loaded disc and the fader levels. Scenes change on the next beat. */
  setShow(show: ShowState): void;
  /** The Stack groups' live state, every frame while the page runs. */
  setStack?(stack: StackLights): void;
  dispose(): void;
  /** For lab measurements only. */
  gl(): WebGLRenderingContext | WebGL2RenderingContext;
  /** For lab measurements only: stop adapting the pixel ratio. */
  setAdaptive(on: boolean): void;
  /** The frame rate the page draws at (60, or 30 to save power), so a deliberate 30 is not taken for slow frames. */
  setFrameBudget?(fps: number): void;
  /**
   * Called once if the lowest quality still runs under 15 frames a second for 3 seconds. A handler
   * that returns false cannot act yet (the walk into the club): the check starts over.
   */
  setTooSlow?(handler: () => boolean | void): void;
}

export type WorldFactory = (canvas: HTMLCanvasElement, stopLabels: string[], params: WorldParams, options?: { entrance?: boolean }) => World;

/** Most shockwaves a world starts per second: keeps pad mashing at 3 flashes a second or fewer. */
export const SHOCK_PER_SECOND = 3;
