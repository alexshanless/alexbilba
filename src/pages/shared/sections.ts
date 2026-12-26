import { site } from '../../content/site';
import type { Link, Section } from '../../content/types';
import { escapeHtml as e } from './document';

function links(items: Link[]): string {
  return `<div class="links">${items.map(({ href, label }) =>
    `<a href="${e(href)}">${e(label)}</a>`).join(' ')}</div>`;
}

export function sectionBody(section: Section): string {
  switch (section.id) {
    case 'intro':
      return `<p>${e(section.lede)}</p>` + links(section.jumps.map(j => ({ label: j.label, href: '#' + j.to })));
    case 'buildcore':
      return `<p>${e(section.lede)}</p>` + links(section.links);
    case 'projects':
      return `<ul class="projects">${section.projects.map(p =>
        `<li><a href="${e(p.href)}"><time>${p.year}</time> <b>${e(p.name)}</b> <span>${e(p.summary)}</span></a></li>`).join('')}</ul>`
        + links([{ label: 'View all projects', href: '/work' }]);
    case 'stack': {
      const services = site.services.join(', ').replace(/^./, letter => letter.toUpperCase());
      return `<div class="groups">${section.groups.map(g =>
        `<div><h3>${e(g.name)}</h3><p>${e(g.tools.join(', '))}</p></div>`).join('')}</div>`
        + `<h3>Services</h3><p>${e(services)}</p>`;
    }
    case 'approach':
      return `<ol class="steps">${section.steps.map(s =>
        `<li><h3>${e(s.name)}</h3><p>${e(s.summary)}</p></li>`).join('')}</ol>`;
    case 'contact':
      return `<a class="mail" href="mailto:${e(section.email)}">${e(section.email)}</a><p>${e(section.lede)}</p>` + links(site.person.social);
  }
}
