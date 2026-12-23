import type { Pulse } from '../pulse/pulse';
import type { DriveParams } from './drive';
import type { Skin } from './skin';

// What a page needs from a 3D world: the drive (road plus club at stop 6) and
// the club-only world both provide it, so the scroll, text and sound code is shared.

export interface WorldStats {
  fps: number;
  calls: number;
  triangles: number;
  pixelRatio: number;
  /** Smoothed position along the stops, 0 to stops - 1. */
  position: number;
  speed: number;
  fov: number;
  /** 0 to 1: how much the music is heard through the club wall. */
  muffle: number;
}

export interface World {
  /**
   * Phones: the share of the screen height the text may use, from the top.
   * Tall sections scroll inside it so the rest of the scene stays clear. 1 = all of it.
   */
  readonly phoneTextBand?: number;
  setTarget(road: number, jump?: boolean): void;
  setParams(params: DriveParams): void;
  /** Where the subject (car, or the room's focus) should sit, as canvas fractions. */
  setCarScreen(x: number, y: number): void;
  setCompact(on: boolean): void;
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
  dispose(): void;
  /** For lab measurements only. */
  gl(): WebGLRenderingContext | WebGL2RenderingContext;
  /** For lab measurements only: stop adapting the pixel ratio. */
  setAdaptive(on: boolean): void;
}

export type WorldFactory = (canvas: HTMLCanvasElement, stopLabels: string[], params: DriveParams) => World;

/** Most shockwaves a world starts per second: keeps pad mashing at 3 flashes a second or fewer. */
export const SHOCK_PER_SECOND = 3;
