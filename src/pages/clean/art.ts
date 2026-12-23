import { createPulse, setClock } from '../../pulse/pulse';
import { COLS, LedScreen, ROWS, SCENES, SHOW, type LedScene, type ShowMode } from '../../world/club/led';

/** A frozen frame of one of the club wall's scenes, or of one display in the Contact show. */
export function still(scene: LedScene | ShowMode): string {
  const pulse = createPulse(120);
  const section = (SCENES as readonly string[]).indexOf(scene);
  // The show changes display every 4 bars (16 beats).
  const beat = section >= 0 ? 17.6 : SHOW.indexOf(scene as ShowMode) * 16 + 1.6;
  setClock(pulse, beat * 60 / pulse.bpm);
  for (let i = 0; i < pulse.levels.length; i++) {
    pulse.bands[i] = .15 + .8 * Math.cos(i * .21) ** 2 * Math.abs(Math.sin(i + .9));
  }
  pulse.levels.set(pulse.bands);
  const screen = new LedScreen();
  screen.setSection(section >= 0 ? section : SCENES.indexOf('show'));
  screen.update(pulse, 0, true);

  // One stroked path per brightness keeps the frozen round LEDs compact.
  const paths = ['', '', ''];
  for (let i = 0; i < COLS * ROWS; i++) {
    const intensity = screen.data[i * 2];
    if (!intensity) continue;
    const shade = screen.data[i * 2 + 1] ? 2 : Number(intensity > 100);
    paths[shade] += `M${i % COLS} ${Math.floor(i / COLS)}h0`;
  }
  const colors = ['line', 'text-soft', 'peak'];
  return `<svg class="art" aria-hidden="true" viewBox="-1 -1 ${COLS + 1} ${ROWS + 1}" stroke-linecap="round" stroke-width=".74">${paths.map((path, i) =>
    `<path stroke="var(--skin-${colors[i]})" d="${path}"/>`).join('')}</svg>`;
}
