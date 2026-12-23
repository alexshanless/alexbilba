import { mountStereoBar } from '../../bar';
import { site } from '../../content/site';
import type { Party } from '../../audio/party';
import { createPulse } from '../../pulse/pulse';
import { applySkinCss, getSkin, loadSkinId, saveSkinId, SKIN_IDS, type SkinId } from '../../skins';
import { createPadKit, createScratchDeck, mountJogWheel, mountPadPanel } from '../../toys';
import type { PadKit, ScratchDeck } from '../../toys/types';
import { createClubWorld } from '../../world/clubWorld';
import { mountDrive } from './mount';

export type PartyMode = 'drive' | 'club';

/** How hard each pad shakes the scene: kick, snare, clap, hat, tom, zap, horn, cowbell. */
const PAD_SHOCK = [1, 0.7, 0.7, 0.45, 0.85, 0.8, 0.9, 0.55];

// The drive with sound: the audio clock drives the visuals once sound runs,
// and the mix follows the road. The stereo bar carries the stops, volume,
// sound button and skins; the jog wheel and pads join it once sound is on.
// Shared by /lab/drive, /lab/club and the hallway hand-over.

export function mountPartyDrive(party: Party, mode: PartyMode = 'drive') {
  const mixes = site.sections.map((section) => section.mix);
  const root = document.documentElement;
  const pulse = createPulse(118);
  let road = 0;
  let skin: SkinId = loadSkinId();
  applySkinCss(root, getSkin(skin));

  let deck: ScratchDeck | null = null;
  let kit: PadKit | null = null;
  let lab: ReturnType<typeof mountDrive> | null = null;

  const bar = mountStereoBar(document.body, {
    stops: site.sections.map((section) => section.track),
    pulse,
    skins: SKIN_IDS.map(getSkin),
    skin,
    volume: party.volume,
    sound: party.soundState(),
    onStop: (stop) => lab?.goTo(Math.max(0, Math.min(mixes.length - 1, stop))),
    onVolume: (volume) => party.setVolume(volume),
    onSoundButton: () => party.pressSound(() => mixes[Math.round(road)]),
    onSkin: (id) => {
      skin = id;
      saveSkinId(id);
      applySkinCss(root, getSkin(id));
      bar.setSkin(id);
      lab?.world?.setSkin(getSkin(id).world);
    },
  });
  mountJogWheel(bar.slots.jog, () => deck);
  mountPadPanel(bar.slots.pads, () => kit);

  // The toys need a running engine: build them the first time sound comes on.
  let building = false;
  async function buildToys() {
    const engine = party.engine;
    if (!engine || building) return;
    building = true;
    kit = createPadKit(engine);
    kit.onHit((index, strength) => lab?.world?.shockwave(strength * PAD_SHOCK[index]));
    try {
      deck = await createScratchDeck(engine);
    } catch (error) {
      console.error('Scratch deck unavailable', error);
    }
  }
  party.onChange(() => {
    bar.setSound(party.soundState());
    bar.setVolume(party.volume);
    void buildToys();
  });

  lab = mountDrive({
    world: mode === 'club' ? createClubWorld : undefined,
    driver: party.driver,
    pulse,
    bar,
    scratch: () => deck?.offsetBeats ?? 0,
    onFrame: (state) => {
      road = state.road;
      // Depth 0 turns every road effect off, the club wall included.
      party.engine?.setRoad(state.road, state.params.soundDepth, mixes, state.params.soundDepth > 0 ? state.muffle : 0);
      bar.frame();
    },
    onVisibility: (visible) => party.onVisibility(visible),
    hudExtra: () => party.status(),
  });
  lab.world?.setSkin(getSkin(skin).world);
  void buildToys();
  Object.assign((window as unknown as { __lab: object }).__lab, { party, bar, toys: () => ({ deck, kit }) });
  return lab;
}
