import type { AudioEngine } from '../../audio/engine';
import { createParty } from '../../audio/party';
import { site } from '../../content/site';
import { applySkinCss, getSkin, loadSkinId } from '../../skins';
import { createPadKit, createScratchDeck, mountJogWheel, mountPadPanel } from '../../toys';
import type { PadKit, ScratchDeck } from '../../toys/types';

declare global {
  interface Window {
    __toys?: { deck: ScratchDeck; kit: PadKit; engine: AudioEngine };
  }
}

applySkinCss(document.documentElement, getSkin(loadSkinId()));
const party = createParty();
const sound = document.querySelector<HTMLButtonElement>('#sound')!;
const offset = document.querySelector<HTMLElement>('#offset')!;
const error = document.querySelector<HTMLElement>('#error')!;
mountJogWheel(document.querySelector('#jog')!, () => window.__toys?.deck ?? null);

function showOffset() {
  const value = window.__toys!.deck.offsetBeats.toFixed(3);
  if (offset.textContent !== value) offset.textContent = value;
  requestAnimationFrame(showOffset);
}

sound.onclick = async () => {
  const engine = party.unlock();
  if (!engine) {
    error.textContent = party.error;
    return;
  }
  if (window.__toys) {
    engine.setMuted(!engine.isMuted);
    sound.textContent = engine.isMuted ? 'Unmute' : 'Mute';
    return;
  }
  sound.disabled = true;
  error.textContent = '';
  try {
    engine.setMuted(false);
    engine.drop(0.2, site.sections[0].mix);
    const deck = await createScratchDeck(engine);
    const kit = createPadKit(engine);
    window.__toys = { deck, kit, engine };
    mountPadPanel(document.querySelector('#pads')!, () => kit);
    sound.textContent = 'Mute';
    showOffset();
  } catch (cause) {
    engine.setMuted(true);
    error.textContent = String(cause);
  } finally {
    sound.disabled = false;
  }
};
document.addEventListener('visibilitychange', () => party.onVisibility(!document.hidden));
