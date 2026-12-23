// iPhone: Web Audio follows the ring/silent switch unless the page asks for
// the "playback" audio session (Safari's Audio Session API). The spec does not
// limit it to HTTPS. Other browsers do not have it; this does nothing there.

interface AudioSessionLike {
  type: string;
}

/** Ask for playback. Call before creating or resuming the AudioContext. Returns the session type, or null. */
export function preferPlayback(): string | null {
  const session = (navigator as Navigator & { audioSession?: AudioSessionLike }).audioSession;
  if (!session) return null;
  try {
    session.type = 'playback';
  } catch {
    // Unsupported value: leave the default.
  }
  return session.type;
}
