import type { Section, SiteContent } from '../content/types';

// Plain DOM rendering of the content for the lab. The real party UI comes later.

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function body(section: Section): Node[] {
  switch (section.id) {
    case 'intro':
      return [
        el('p', { className: 'lede' }, section.lede),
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
      return [
        el('ul', { className: 'projects' }, ...section.projects.map((project) =>
        el('li', {}, el('a', { href: project.href },
          el('span', { className: 'year' }, String(project.year)),
          el('b', {}, project.name),
          el('span', { className: 'summary' }, project.summary))))),
        // The project discs mount here (src/discs). The list above stays readable without them.
        el('div', { className: 'disc-host' }),
      ];
    case 'stack':
      return [
        el('div', { className: 'grid' }, ...section.groups.map((group) =>
          el('div', {}, el('h3', {}, group.name), el('p', {}, group.tools.join(', '))))),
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
      ];
  }
}

export function renderSections(root: HTMLElement, content: SiteContent) {
  const sections = content.sections.map((section, i) => {
    const node = el('section', { id: section.id },
      el('div', { className: 'copy' },
        el('p', { className: 'kicker' }, `${i + 1} / ${section.track}`),
        el('h2', {}, section.title),
        ...body(section)));
    node.setAttribute('aria-label', section.track);
    return node;
  });
  root.append(...sections);
  return sections;
}
