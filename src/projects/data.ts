import { SELECTED_PROJECTS, WORK_ARCHIVE } from '../redesign/workData.js';
import type { TrackVariant } from '../content/types';
import lustreLogo from '../assets/lustre-logo.png';

// The four records in the club's Projects section. Facts (names, years, industry,
// write-ups, tools, links) come from /work's data in src/redesign/workData.js and
// nowhere else; this file only adds how each record looks and sounds.
// Muscle Bees stays on /work and /clean only. Lustre is in /work's archive, which
// has no year, write-up or tools for it: those stay empty until confirmed.

export interface Brand {
  /** The printed sleeve. */
  sleeve: string;
  /** Text and marks printed on the sleeve. */
  ink: string;
  /** The color the room's lights move to while this record plays. */
  light: string;
  /** Behind the site on the LED wall. */
  stage: string;
}

export interface ClubProject {
  id: 'jna' | 'csmedia' | 'embr' | 'lustre';
  name: string;
  year: number | null;
  industry: string;
  body: string | null;
  tools: string[];
  link: string;
  logo: string;
  brand: Brand;
  /** Full-page captures, cut to their first screens: desktop at 1024 px wide, phone at 390. */
  shots: { desk: string; phone: string };
  /** The key and arp change its disc plays until its song arrives. */
  sound: TrackVariant;
  /** Its own audio slot: the song's file once it exists. Null plays the live track with `sound`. */
  song: string | null;
}

const selected = (id: string) => {
  const project = SELECTED_PROJECTS.find((p) => p.id === id);
  if (!project) throw new Error(`workData.js has no ${id}`);
  return project;
};
const archived = (name: string) => {
  const project = WORK_ARCHIVE.find((p) => p.name === name);
  if (!project?.link) throw new Error(`workData.js has no ${name} link`);
  return project;
};
const shots = (id: string) => ({ desk: `/projects/${id}-desk.webp`, phone: `/projects/${id}-phone.webp` });

function fromWork(id: ClubProject['id'], workId: string, brand: Brand, sound: TrackVariant): ClubProject {
  const p = selected(workId);
  return {
    id, name: p.name, year: Number(p.year), industry: p.industry, body: p.body, tools: p.technologies,
    link: p.link, logo: p.logo, brand, shots: shots(id), sound, song: null,
  };
}

const lustre = archived('Lustre');
// "infrared sauna studio · wellness site" → "Infrared sauna studio · Wellness site"
const scope = lustre.scope.split(' · ').map((part) => part[0].toUpperCase() + part.slice(1)).join(' · ');

/** Brand colors sampled from each live site (December 2026 captures). */
export const CLUB_PROJECTS: ClubProject[] = [
  fromWork('jna', 'project-jna', { sleeve: '#98c0d0', ink: '#181818', light: '#8fc8e0', stage: '#0d1a20' }, { transpose: 0, arp: [0, 1, 2, 3] }),
  fromWork('csmedia', 'project-csmedia', { sleeve: '#383830', ink: '#f8f0ea', light: '#d9c48a', stage: '#16160f' }, { transpose: 2, arp: [3, 2, 1, 0] }),
  fromWork('embr', 'project-embr', { sleeve: '#0d0b24', ink: '#ffffff', light: '#f28c38', stage: '#07061a' }, { transpose: -3, arp: [0, 2, 3, 2, 1, 2] }),
  {
    id: 'lustre', name: lustre.name, year: null, industry: scope, body: null, tools: [], link: lustre.link!,
    logo: lustreLogo, brand: { sleeve: '#f6f4f0', ink: '#3a3a3a', light: '#ef5a3a', stage: '#1a1210' }, shots: shots('lustre'),
    sound: { transpose: 5, arp: [0, 0, 3, 1, 2, 1, 3, 2] }, song: null,
  },
];
