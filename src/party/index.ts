import { mountStereoBar } from '../bar';
import { site } from '../content/site';
import type { Party } from '../audio/party';
import { createPulse } from '../pulse/pulse';
import { applySkinCss, getSkin, loadSkinId, saveSkinId, SKIN_IDS, type SkinId } from '../skins';
import { createPadKit, createScratchDeck, mountJogWheel, mountPadPanel } from '../toys';
import type { PadKit, ScratchDeck } from '../toys/types';
import { mountDiscShelf } from '../discs';
import { CLUB_PROJECTS } from '../projects/data';
import { mountWallScreen } from '../projects/screen';
import { mountFaderBank } from '../faders';
import { mountClub } from './mount';
import type { World } from '../world/types';

/** How hard each pad shakes the scene: kick, snare, clap, hat, tom, zap, horn, cowbell. */
const PAD_SHOCK = [1, 0.7, 0.7, 0.45, 0.85, 0.8, 0.9, 0.55];

// The party with sound: the audio clock drives the visuals once sound runs,
// and the mix follows the scroll. The stereo bar carries the stops, volume,
// sound button and skins; the jog wheel and pads join it once sound is on.
// Used by /party, after the hallway.

export function mountParty(party: Party, existing?: { world: World; canvas: HTMLCanvasElement }) {
  const mixes = site.sections.map((section) => section.mix);
  const root = document.documentElement;
  const pulse = createPulse(118);
  let road = 0;
  let skin: SkinId = loadSkinId();
  applySkinCss(root, getSkin(skin));

  let deck: ScratchDeck | null = null;
  let kit: PadKit | null = null;
  let lab: ReturnType<typeof mountClub> | null = null;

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
  // ---- project discs and Stack faders: the sound, the LED wall and the display ----
  const projects = CLUB_PROJECTS;
  const projectsStop = site.sections.findIndex((section) => section.id === 'projects');
  let wall: ReturnType<typeof mountWallScreen> | null = null;
  const groups = site.sections.flatMap((section) => (section.id === 'stack' ? section.groups : []));
  const faderNames = groups.map((group) => group.name);
  const steps = site.sections.flatMap((section) => (section.id === 'approach' ? section.steps.map((step) => step.name) : []));
  let disc: number | null = null;
  const faders = groups.map(() => 1);
  /** Re-record the scratch loop once things settle: never mid-scratch (the deck waits for release). */
  let rerecordTimer: ReturnType<typeof setTimeout> | undefined;
  function rerecordSoon(delay = 600) {
    clearTimeout(rerecordTimer);
    rerecordTimer = setTimeout(() => deck?.rerecord(), delay);
  }
  function applySound() {
    const engine = party.engine;
    if (!engine) return;
    engine.setVariant(disc === null ? null : projects[disc].sound);
    groups.forEach((group, i) => engine.setTrim(group.stems, faders[i]));
  }
  function applyShow() {
    lab?.world?.setShow({
      disc: disc === null ? null : { index: disc, label: projects[disc].name },
      faders,
      faderNames,
      steps,
      screen: wall?.canvas ?? null,
      tint: disc === null ? null : projects[disc].brand.light,
    });
    bar.setDisc(disc === null ? null : projects[disc].name);
  }
  function setDisc(id: string | null) {
    const index = id === null ? -1 : projects.findIndex((project) => project.id === id);
    disc = index < 0 ? null : index;
    wall?.setLoaded(disc);
    applySound();
    applyShow();
    rerecordSoon();
  }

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
  let soundApplied = false;
  party.onChange(() => {
    bar.setSound(party.soundState());
    bar.setVolume(party.volume);
    // Discs and faders set before sound started take effect when it does.
    if (party.engine && !soundApplied) {
      soundApplied = true;
      applySound();
    }
    void buildToys();
  });

  let shownEra = -1;
  let lastFrame = 0;
  lab = mountClub({
    existing,
    driver: party.driver,
    pulse,
    bar: {
      element: bar.element,
      setStop(stop) {
        bar.setStop(stop);
        // The mix changes with the stop: record the loop again once it has settled.
        rerecordSoon(900);
      },
    },
    scratch: () => deck?.offsetBeats ?? 0,
    onFrame: (state) => {
      road = state.road;
      const now = performance.now();
      const dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0;
      lastFrame = now;
      // The site on the wall: fully there at Projects, gone half a stop away.
      const level = Math.max(0, Math.min(1, 1 - (Math.abs(state.road - projectsStop) - 0.15) / 0.45));
      wall?.frame(lab?.world?.screenQuad?.() ?? null, level, dt, state.reduced);
      party.engine?.setRoad(state.road, state.params.soundDepth, mixes);
      // The bar's mini display follows the wall's era.
      const era = lab?.world?.era?.() ?? 0;
      if (era !== shownEra) {
        shownEra = era;
        bar.setEra(era);
      }
      bar.frame();
    },
    onVisibility: (visible) => party.onVisibility(visible),
    hudExtra: () => party.status(),
  });
  lab.world?.setSkin(getSkin(skin).world);
  // The site screen sits just above the scene's canvas and its scrim, under the text.
  const under = document.getElementById('scrim') ?? document.getElementById('world');
  if (under && lab.world) wall = mountWallScreen(under, projects);
  const discHost = document.querySelector<HTMLElement>('#projects .disc-host');
  const shelf = discHost ? mountDiscShelf(discHost, { projects, slot: bar.slots.disc, onChange: setDisc }) : null;
  const faderHost = document.querySelector<HTMLElement>('#stack .fader-host');
  const bank = faderHost ? mountFaderBank(faderHost, {
    groups,
    values: faders,
    onChange(index, value) {
      faders[index] = value;
      party.engine?.setTrim(groups[index].stems, value);
      applyShow();
      rerecordSoon();
    },
  }) : null;
  applyShow();
  if (party.engine) {
    soundApplied = true;
    applySound();
  }
  void buildToys();
  const hooks = (window as unknown as { __lab?: object }).__lab;
  if (hooks) Object.assign(hooks, { party, bar, shelf, faders: bank, toys: () => ({ deck, kit }) });
  return lab;
}
