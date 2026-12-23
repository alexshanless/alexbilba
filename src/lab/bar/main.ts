import { mountStereoBar } from '../../bar';
import type { SoundState } from '../../bar/types';
import { FakeClock } from '../../pulse/fakeClock';
import { createBandNormalizer, createPulse } from '../../pulse/pulse';
import { applySkinCss, getSkin, loadSkinId, saveSkinId, SKIN_IDS } from '../../skins';
import { checkContrast } from './contrast';
import { mountPadPanel } from '../../toys/panel';
import '../../toys/toys.css';
import './lab.css';

const root = document.documentElement;
const skins = SKIN_IDS.map(getSkin);
const skin = loadSkinId();
applySkinCss(root, getSkin(skin));

const header = document.querySelector('thead tr')!;
const body = document.querySelector('tbody')!;
const results = skins.map(checkContrast);
for (const skin of skins) {
  const th = document.createElement('th');
  th.scope = 'col';
  th.textContent = skin.name;
  header.append(th);
}
results[0].forEach((rule, i) => {
  const row = body.insertRow();
  const label = document.createElement('th');
  label.scope = 'row';
  label.textContent = rule.foreground + ' / ' + rule.background;
  row.append(label);
  row.insertCell().textContent = rule.minimum + ':1';
  for (const skin of results) {
    const { ratio, pass } = skin[i];
    row.insertCell().textContent = ratio.toFixed(2) + ' ' + (pass ? 'Pass' : 'Fail');
  }
});

const events = document.querySelector('#events')!;
function log(message: string) {
  const entry = document.createElement('li');
  entry.textContent = message;
  events.prepend(entry);
}

const pulse = createPulse();
const clock = new FakeClock();
const normalize = createBandNormalizer();
let sound: SoundState = 'locked';
const bar = mountStereoBar(document.body, {
  stops: ['Intro', 'BuildCore', 'Client projects', 'Stack', 'Approach', 'Contact'],
  pulse, skins, skin, sound, volume: 0.5,
  onVolume(value) {
    bar.setVolume(value);
    log('onVolume(' + value + ')');
  },
  onStop(index) {
    bar.setStop(index);
    log('onStop(' + index + ')');
  },
  onSkin(id) {
    applySkinCss(root, getSkin(id));
    saveSkinId(id);
    bar.setSkin(id);
    log('onSkin(' + id + ')');
  },
  onSoundButton() {
    sound = sound === 'on' ? 'muted' : 'on';
    bar.setSound(sound);
    log('onSoundButton() → ' + sound);
  },
});

const wheel = document.createElement('div');
wheel.className = 'toy-wheel';
const platter = document.createElement('button');
platter.type = 'button';
platter.className = 'toy-platter';
platter.textContent = 'Jog';
platter.onclick = () => log('Jog');
wheel.append(platter);
bar.slots.jog.append(wheel);
mountPadPanel(bar.slots.pads, () => null);

const toggle = document.querySelector<HTMLButtonElement>('#disc-toggle')!;
const eject = document.createElement('button');
eject.type = 'button';
eject.textContent = 'Eject';
eject.className = 'lab-eject';
const discIcon = document.createElement('span');
discIcon.className = 'lab-disc-icon';
discIcon.setAttribute('aria-hidden', 'true');

function setLoaded(loaded: boolean) {
  if (loaded) bar.slots.disc.append(eject, discIcon);
  else bar.slots.disc.replaceChildren();
  bar.setDisc(loaded ? 'JNA Group' : null);
  toggle.setAttribute('aria-pressed', String(loaded));
}
toggle.onclick = () => setLoaded(!eject.isConnected);
eject.onclick = () => {
  setLoaded(false);
  bar.element.querySelector<HTMLButtonElement>('.stereo-sound')?.focus({ preventScroll: true });
};
Object.assign(window, { __lab: { bar } });

const motion = matchMedia('(prefers-reduced-motion: reduce)');
let last = 0;
let frameId = 0;
function frame(ms: number) {
  if (document.hidden) return;
  clock.frozenBeat = motion.matches ? 1.25 : null;
  clock.update(pulse, ms / 1000);
  normalize(pulse, motion.matches || !last ? 0 : (ms - last) / 1000);
  bar.frame();
  last = ms;
  frameId = requestAnimationFrame(frame);
}
function sync() {
  cancelAnimationFrame(frameId);
  last = 0;
  if (!document.hidden) frameId = requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', sync);
sync();
