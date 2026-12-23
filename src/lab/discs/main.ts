import { mountStereoBar } from '../../bar';
import { site } from '../../content/site';
import { mountDiscShelf } from '../../discs';
import { mountFaderBank } from '../../faders';
import { createPulse } from '../../pulse/pulse';
import { applySkinCss, getSkin, loadSkinId, saveSkinId, SKINS } from '../../skins';
import './lab.css';

const projects = site.sections.find(section => section.id === 'projects')!;
const stack = site.sections.find(section => section.id === 'stack')!;
const sections = [projects, stack];
const projectList = document.querySelector('#project-list')!;
for (const project of projects.projects) {
  const item = document.createElement('li');
  const link = document.createElement('a');
  link.href = project.href;
  link.textContent = project.name;
  item.append(project.year + ' · ', link, ' — ' + project.summary);
  projectList.append(item);
}
const toolList = document.querySelector('#tool-list')!;
for (const group of stack.groups) {
  const item = document.createElement('li');
  const name = document.createElement('strong');
  name.textContent = group.name;
  item.append(name, ' · ' + group.tools.join(', '));
  toolList.append(item);
}

const skin = loadSkinId();
applySkinCss(document.documentElement, getSkin(skin));
const bar = mountStereoBar(document.querySelector('#stereo')!, {
  pulse: createPulse(), stops: sections.map(section => section.track),
  skins: Object.values(SKINS), skin, volume: 1, sound: 'failed',
  onStop(index) {
    bar.setStop(index);
    document.getElementById(sections[index].id)?.scrollIntoView();
  },
  onVolume(value) { bar.setVolume(value); },
  onSoundButton() { /* The lab has no audio engine. */ },
  onSkin(id) {
    applySkinCss(document.documentElement, getSkin(id));
    bar.setSkin(id);
    bar.frame();
    saveSkinId(id);
  },
});
bar.frame();

const changes = document.querySelector('#changes')!;
function log(message: string) {
  const entry = document.createElement('li');
  entry.textContent = message;
  changes.append(entry);
}

const shelf = mountDiscShelf(document.querySelector('#shelf')!, {
  projects: projects.projects, slot: bar.slots.disc,
  onChange(id) {
    const name = projects.projects.find(project => project.id === id)?.name ?? null;
    bar.setDisc(name);
    log(name ? 'Loaded ' + name : 'Ejected disc');
  },
});
const faders = mountFaderBank(document.querySelector('#faders')!, {
  groups: stack.groups, values: stack.groups.map(() => 1),
  onChange(index, level) {
    log(stack.groups[index].name + ' · ' + Math.round(level * 100) + '%');
  },
});

Object.assign(window, { __lab: { shelf, faders, bar } });
