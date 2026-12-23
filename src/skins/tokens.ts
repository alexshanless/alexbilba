import { COBALT } from '../world/skin';
import type { SkinId, SkinTokens } from './types';

// Skin values. Starting points from SPEC 6; tune by eye, keep the contrast
// rules in types.ts. Cobalt's world colors are the ones the club uses now.

export const SKINS: Record<SkinId, SkinTokens> = {
  cobalt: {
    id: 'cobalt',
    name: 'Cobalt',
    visualizer: 'radial',
    world: COBALT,
    css: {
      bg: '#1222d6',
      surface: '#07106e',
      text: '#ffffff',
      textSoft: '#d6f4ff',
      peak: '#d6f4ff',
      accent: '#ff5a3c',
      line: '#7f9bff',
      focus: '#d6f4ff',
    },
  },
  tangerine: {
    id: 'tangerine',
    name: 'Tangerine',
    visualizer: 'ribbon',
    world: { name: 'Tangerine', background: '#bd310d', lit: '#ffb08a', peak: '#fff0dc', accent: '#ffe14d', deep: '#8f2006', ink: '#3a0c02', dim: '#a8300f' },
    css: { bg: '#bd310d', surface: '#6e1a05', text: '#ffffff', textSoft: '#fff0dc', peak: '#fff0dc', accent: '#ffe14d', line: '#ffb08a', focus: '#fff0dc' },
  },
  jade: {
    id: 'jade',
    name: 'Jade',
    visualizer: 'rings',
    world: { name: 'Jade', background: '#00604f', lit: '#5fd6b0', peak: '#e6fff3', accent: '#ff8ec4', deep: '#00403a', ink: '#001f1a', dim: '#0a5a4a' },
    css: { bg: '#00604f', surface: '#00302a', text: '#ffffff', textSoft: '#e6fff3', peak: '#e6fff3', accent: '#ff8ec4', line: '#5fd6b0', focus: '#e6fff3' },
  },
  blackout: {
    id: 'blackout',
    name: 'Blackout',
    visualizer: 'spectrum',
    world: { name: 'Blackout', background: '#16161b', lit: '#8d92a6', peak: '#ffffff', accent: '#ff3d2e', deep: '#0e0e12', ink: '#050507', dim: '#24242c' },
    css: { bg: '#16161b', surface: '#0b0b0e', text: '#ffffff', textSoft: '#d4d6de', peak: '#ffffff', accent: '#ff3d2e', line: '#8d92a6', focus: '#ffffff' },
  },
};
