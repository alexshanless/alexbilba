// A device whose GPU cannot keep the 3D room above 15 frames a second even at the lowest
// quality. Once found, the rest of the visit uses the 2D versions (the hallway's stills, the
// LED wall's flat scenes), so a reload or the walk into the club does not try the 3D again.

const KEY = 'slow-gpu';

export function isSlowDevice(): boolean {
  try {
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function markSlowDevice() {
  try {
    sessionStorage.setItem(KEY, '1');
  } catch {
    // Storage off: the 3D is tried again on the next page load, and falls back again.
  }
}
