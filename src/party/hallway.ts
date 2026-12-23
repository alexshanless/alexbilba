import './hallway.css';
import { createParty } from '../audio/party';
import { site } from '../content/site';
import { createPulse } from '../pulse/pulse';

// The hallway at / and /party (SPEC 3): flip the switch (sound starts,
// muffled), sweep the flashlight, and the bass gets louder and clearer near
// the party door. The party door drops the full mix on a beat and opens the
// club in the same page, so the music never stops; the address becomes
// /party. The simple door fades the sound and opens /clean.
// ?debug shows the audio readout.

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const hall = $('hall');
const scene = $('scene');
const dark = $('dark');
const leak = $('leak');
const hint = $('hint');
const paint = $('paint');
const readout = $('readout');
const switchButton = $<HTMLButtonElement>('switch');
const partyDoor = $<HTMLButtonElement>('dParty');
const simpleDoor = $<HTMLButtonElement>('dSimple');
const bars = [...partyDoor.querySelectorAll<HTMLElement>('.port i')];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const party = createParty();
const pulse = createPulse(118);
const firstMix = site.sections[0].mix;
let near = 0;
let armed = false;
let leaving = false;
let touch = false;
const debug = new URLSearchParams(location.search).has('debug');
readout.hidden = !debug;
// The club and its 3D code load when the switch is flipped, not before.
let clubModule: Promise<typeof import('./index')> | null = null;
const loadClub = () => (clubModule ??= import('./index'));
/** /party#stack and the like: the section to open on. */
const startSection = Math.max(0, site.sections.findIndex((section) => `#${section.id}` === location.hash));

function torch(x: number, y: number) {
  dark.style.setProperty('--x', `${x}px`);
  dark.style.setProperty('--y', `${y}px`);
  const r = partyDoor.getBoundingClientRect();
  const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
  near = clamp(1 - d / (innerWidth * 0.4), 0, 1);
  if (hall.classList.contains('lit')) {
    const p = paint.getBoundingClientRect();
    const dp = Math.hypot(Math.max(p.left - x, 0, x - p.right), Math.max(p.top - y, 0, y - p.bottom));
    paint.style.setProperty('--glow', String(0.62 + 0.38 * clamp(1 - dp / 200, 0, 1)));
  }
  if (!leaving) party.engine?.setHallway(near);
}

function fitLeak() {
  const r = partyDoor.getBoundingClientRect();
  Object.assign(leak.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
}

function lights() {
  if (hall.classList.contains('lit')) return;
  party.unlock();
  void loadClub();
  const box = switchButton.getBoundingClientRect();
  hall.classList.add('flick');
  setTimeout(() => {
    hall.classList.remove('flick');
    hall.classList.add('lit');
    torch(box.left + 23, box.top + 80);
    hint.textContent = 'Bulb’s dead. Take the flashlight and pick a door.';
    if (document.activeElement === switchButton || document.activeElement === document.body) simpleDoor.focus({ preventScroll: true });
  }, 420);
}

switchButton.addEventListener('click', lights);
hall.addEventListener('pointerdown', (e) => {
  touch = e.pointerType === 'touch';
}, true);
hall.addEventListener('pointermove', (e) => torch(e.clientX, e.clientY));
hall.addEventListener('pointerdown', (e) => {
  if (hall.classList.contains('lit')) torch(e.clientX, e.clientY);
});
// Keyboard: the flashlight follows focus.
for (const door of [simpleDoor, partyDoor]) {
  door.addEventListener('focus', () => {
    if (touch || !door.matches(':focus-visible')) return;
    const r = door.getBoundingClientRect();
    torch(r.left + r.width / 2, r.top + r.height * 0.4);
  });
}
partyDoor.addEventListener('click', () => {
  if (!hall.classList.contains('lit')) return lights();
  // Touch has no hover: the first tap brings the light (and the sound) to the door.
  if (touch && !armed) {
    armed = true;
    const r = partyDoor.getBoundingClientRect();
    torch(r.left + r.width / 2, r.top + r.height * 0.4);
    hint.textContent = 'Hear that? Tap again to go in.';
    return;
  }
  enter('party');
});
simpleDoor.addEventListener('click', () => enter('simple'));

function enter(mode: 'party' | 'simple') {
  if (leaving) return;
  leaving = true;
  const door = mode === 'party' ? partyDoor : simpleDoor;
  if (mode === 'party') {
    // Sound may not be on yet if the door was reached by keyboard before the switch.
    const engine = party.engine ?? party.unlock();
    engine?.drop(0.95, site.sections[startSection]?.mix ?? firstMix);
    void loadClub();
  } else {
    party.engine?.hush();
  }
  if (calm.matches) return void show(mode);
  const r = door.getBoundingClientRect();
  scene.style.transformOrigin = `${r.left + r.width / 2}px ${r.top + r.height * 0.5}px`;
  door.classList.add('open');
  hall.classList.add('go');
  setTimeout(() => void show(mode), 960);
}

async function show(mode: 'party' | 'simple') {
  if (mode === 'simple') {
    // Let the fade finish, then open the clean version.
    setTimeout(() => location.assign(`/clean${location.hash}`), calm.matches ? 0 : 300);
    return;
  }
  const { mountParty } = await loadClub();
  hall.remove();
  stopped = true;
  if (location.pathname !== '/party') history.pushState(null, '', `/party${location.hash}`);
  const lab = mountParty(party);
  if (startSection > 0) lab.jumpTo(startSection);
  const stage = document.getElementById('stage');
  if (stage) {
    stage.tabIndex = -1;
    stage.focus({ preventScroll: true });
  }
}

document.addEventListener('visibilitychange', () => {
  if (!stopped) party.onVisibility(!document.hidden);
});

// ---- the door pulses with the kick it is leaking ----
let stopped = false;
let readoutAt = 0;
function frame(now: number) {
  if (stopped) return;
  requestAnimationFrame(frame);
  party.driver.frozenBeat = calm.matches ? 17.4 : null;
  party.driver.update(pulse, now / 1000);
  const on = party.driver.live;
  const k = on ? pulse.kick : 0;
  if (!leaving) {
    const p = k * (0.25 + near * 0.75);
    partyDoor.style.transform = `scale(${1 + p * 0.022})`;
    leak.style.opacity = String(0.35 + p * 0.65);
    bars.forEach((bar, i) => {
      bar.style.transform = `scaleY(${0.18 + (on ? k * (0.4 + ((i * 7) % 5) / 8) : 0.1 * i)})`;
    });
  } else {
    partyDoor.style.transform = 'none';
  }
  if (debug && now - readoutAt > 250) {
    readoutAt = now;
    readout.textContent = `${party.status()}\nnear ${near.toFixed(2)} · beat ${pulse.beat.toFixed(1)}`;
  }
}

// Back from /party to /: the hallway again, from the start.
addEventListener('popstate', () => {
  if (stopped) location.reload();
});

addEventListener('resize', fitLeak);
fitLeak();
requestAnimationFrame(frame);

// Hooks for automated checks: in dev, or with ?debug.
if (import.meta.env.DEV || debug) Object.assign(window, { __lab: { party, pulse, near: () => near, torch, lights, enter } });
