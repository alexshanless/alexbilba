import { mountStereoBar } from '../../bar';
import type { SoundState } from '../../bar/types';
import { FakeClock } from '../../pulse/fakeClock';
import { createBandNormalizer, createPulse } from '../../pulse/pulse';
import { applySkinCss, getSkin, loadSkinId, saveSkinId, SKIN_IDS } from '../../skins';
import { checkContrast } from './contrast';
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
