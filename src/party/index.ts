import { mountPlayer } from '../player';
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
import { STACK_COLORS } from '../stack/colors';
import { mountStackGlow } from '../stack/glow';
import { mountClub } from './mount';
import type { World } from '../world/types';

/** How hard each pad shakes the scene: kick, snare, clap, hat, tom, zap, horn, cowbell. */
const PAD_SHOCK = [1, 0.7, 0.7, 0.45, 0.85, 0.8, 0.9, 0.55];

// The party with sound: the audio clock drives the visuals once sound runs,
// and the mix follows the scroll. The player carries the sections, volume,
// the sound button and the loaded record; its Deck holds the jog wheel, pads and skins.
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

  let stop = 0;
  const bar = mountPlayer(document.body, {
    sections: site.sections.map((section) => section.track),
    mixes,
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
      setAccent();
    },
    onEject: () => {
      shelf?.eject();
      setDisc(null);
    },
    // The open Deck keeps off the current section's text and covers as little of the wall as it can.
    avoid: () => ({
      text: document.getElementById(site.sections[stop].id)?.querySelector('.copy')?.getBoundingClientRect() ?? null,
      wall: lab?.world?.screenQuad?.() ?? null,
    }),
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
    const project = disc === null ? null : projects[disc];
    bar.setDisc(project && { name: project.name, sleeve: project.brand.sleeve, ink: project.brand.ink });
    setAccent();
  }
  /** The room's color: the skin's accent, or the loaded client's light. */
  function setAccent() {
    bar.setAccent(disc === null ? getSkin(skin).css.accent : projects[disc].brand.light);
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
  bar.attachPads(mountPadPanel(bar.slots.pads, () => kit));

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
    // Sound on, off or paused: the room starts moving again, or eases to rest.
    lab?.wake();
    bar.setSound(party.soundState());
    bar.setVolume(party.volume);
    // Discs and faders set before sound started take effect when it does.
    if (party.engine && !soundApplied) {
      soundApplied = true;
      applySound();
    }
    void buildToys();
  });

  let lastFrame = 0;
  let lastStack = 0;
  let stackFrame: ((state: { road: number; reduced: boolean }) => void) | null = null;
  lab = mountClub({
    existing,
    driver: party.driver,
    pulse,
    bar: {
      element: bar.element,
      setStop(next) {
        stop = next;
        bar.setStop(next);
        // The mix changes with the stop: record the loop again once it has settled.
        rerecordSoon(900);
      },
    },
    scratch: () => deck?.offsetBeats ?? 0,
    // The Stack glow easing or sweeping, a scratch in progress: keep drawing.
    busy: () => (glow?.busy() ?? false) || (deck?.offsetBeats ?? 0) !== 0,
    onFrame: (state) => {
      road = state.road;
      stackFrame?.(state);
      const now = performance.now();
      const dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0;
      lastFrame = now;
      // The site on the wall: fully there at Projects, gone half a stop away.
      const level = Math.max(0, Math.min(1, 1 - (Math.abs(state.road - projectsStop) - 0.15) / 0.45));
      // Paused, the sites on the wall slow to a stop with the rest of the room.
      wall?.frame(lab?.world?.screenQuad?.() ?? null, level, dt * (1 - pulse.rest), state.reduced);
      party.engine?.setRoad(state.road, state.params.soundDepth, mixes);
      bar.setRoad(state.road);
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
  // The turning wall can be paused (it moves on its own for more than five seconds).
  const wallPause = document.createElement('button');
  wallPause.type = 'button';
  wallPause.className = 'wall-pause';
  let wallPaused = false;
  wallPause.textContent = 'Pause the wall';
  wallPause.addEventListener('click', () => {
    const paused = (wallPaused = !wallPaused);
    wallPause.textContent = paused ? 'Play the wall' : 'Pause the wall';
    wallPause.classList.toggle('is-paused', paused);
    wall?.setPaused(paused);
  });
  const shelf = discHost ? mountDiscShelf(discHost, { projects, slot: bar.slots.disc, crateFooter: wall ? wallPause : undefined, onChange: setDisc }) : null;
  const faderHost = document.querySelector<HTMLElement>('#stack .fader-host');
  const groupNodes = [...document.querySelectorAll<HTMLElement>('#stack .stack-group')];
  const bank = faderHost ? mountFaderBank(faderHost, {
    groups,
    values: faders,
    colors: STACK_COLORS,
    places: groupNodes.map((node) => node.querySelector<HTMLElement>('.fader-place')),
    onChange(index, value) {
      faders[index] = value;
      party.engine?.setTrim(groups[index].stems, value);
      applyShow();
      rerecordSoon();
    },
  }) : null;
  // The groups light with their faders (and the faders, meters and lights with the groups).
  const stackStop = site.sections.findIndex((section) => section.id === 'stack');
  const stackMix = site.sections[stackStop]?.mix;
  const glow = bank && stackMix && groupNodes.length === groups.length ? mountStackGlow({
    groups: groupNodes,
    strips: bank.strips,
    inputs: bank.inputs,
    stems: groups.map((group) => group.stems),
    mix: stackMix,
    colors: STACK_COLORS,
    levels: faders,
  }) : null;
  stackFrame = (state) => {
    if (!glow) return;
    const now = performance.now();
    const dt = lastStack ? Math.min(0.1, (now - lastStack) / 1000) : 0;
    lastStack = now;
    lab?.world?.setStack?.(glow.frame(pulse, dt, { here: Math.abs(state.road - stackStop) < 0.35, reduced: state.reduced }));
  };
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
