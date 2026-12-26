import type { Section, SiteContent } from '../content/types';
import { STACK_COLORS } from '../stack/colors';

// Plain DOM rendering of the content for the lab. The real party UI comes later.

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function body(section: Section, content: SiteContent): Node[] {
  switch (section.id) {
    case 'intro':
      return [
        el('p', { className: 'lede' }, section.lede),
        el('p', { className: 'why' }, section.why),
        el('div', { className: 'actions' }, ...section.jumps.map((jump, i) => {
          const button = el('button', { type: 'button', className: i ? 'btn alt' : 'btn' }, jump.label);
          button.dataset.to = jump.to;
          return button;
        })),
      ];
    case 'buildcore':
      return [
        el('p', { className: 'lede' }, section.lede),
        el('div', { className: 'actions' }, ...section.links.map((link, i) =>
          el('a', { className: i ? 'btn alt' : 'btn', href: link.href }, link.label))),
      ];
    case 'projects':
      // The project records mount here (src/discs): sleeves, then the picked one's details.
      return [el('div', { className: 'disc-host' })];
    case 'stack':
      return [
        // Each group in its color (the heading's line, its fader, meter and lights); its skills stay white
        // and glow together, never one by one. On phones its fader moves into the group's own slot.
        el('div', { className: 'grid stack-groups' }, ...section.groups.map((group, i) => {
          const node = el('div', { className: 'stack-group' },
            el('h3', {}, group.name),
            el('ul', { className: 'tools' }, ...group.tools.map((tool) => el('li', {}, tool))),
            el('div', { className: 'fader-place' }));
          node.dataset.group = String(i);
          node.style.setProperty('--g', STACK_COLORS[i] ?? '#ffffff');
          return node;
        })),
        // The mixer faders mount here (src/faders).
        el('div', { className: 'fader-host' }),
      ];
    case 'approach':
      return [el('ol', { className: 'grid' }, ...section.steps.map((step) =>
        el('li', {}, el('h3', {}, step.name), el('p', {}, step.summary))))];
    case 'contact':
      return [
        el('a', { className: 'mail', href: `mailto:${section.email}` }, section.email),
        el('p', { className: 'lede' }, section.lede),
        // LinkedIn and Upwork, from the person's profiles (the same as the site's metadata).
        el('div', { className: 'actions' }, ...content.person.social.map((link) => {
          const a = el('a', { className: 'btn alt', href: link.href, target: '_blank', rel: 'noopener' }, link.label);
          a.setAttribute('aria-label', `${link.label} (opens in a new tab)`);
          return a;
        })),
      ];
  }
}

export function renderSections(root: HTMLElement, content: SiteContent) {
  const sections = content.sections.map((section, i) => {
    const node = el('section', { id: section.id },
      el('div', { className: 'copy' },
        el('p', { className: 'kicker' }, `${i + 1} / ${section.track}`),
        el('h2', {}, section.title),
        ...body(section, content)));
    node.setAttribute('aria-label', section.track);
    return node;
  });
  root.append(...sections);
  return sections;
}
