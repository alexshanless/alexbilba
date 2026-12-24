import { SKINS } from './tokens';
import { DEFAULT_SKIN, SKIN_CSS_VARS, SKIN_IDS, type SkinCss, type SkinId, type SkinTokens } from './types';

// INTERFACE (signatures). The skin choice lives in localStorage and every
// page works without it.

export * from './types';
export { SKINS };

const STORE = 'skin';

export function isSkinId(value: unknown): value is SkinId {
  return typeof value === 'string' && (SKIN_IDS as readonly string[]).includes(value);
}

export function loadSkinId(): SkinId {
  try {
    const saved = localStorage.getItem(STORE);
    return isSkinId(saved) ? saved : DEFAULT_SKIN;
  } catch {
    return DEFAULT_SKIN;
  }
}

export function saveSkinId(id: SkinId) {
  try {
    localStorage.setItem(STORE, id);
  } catch {
    // Storage blocked: the choice lasts for this visit.
  }
}

export function getSkin(id: SkinId): SkinTokens {
  return SKINS[id];
}

/** Sets the --skin-* custom properties on an element (usually <html>). */
export function applySkinCss(element: HTMLElement, tokens: SkinTokens) {
  for (const key of Object.keys(SKIN_CSS_VARS) as (keyof SkinCss)[]) {
    element.style.setProperty(SKIN_CSS_VARS[key], tokens.css[key]);
  }
  element.dataset.skin = tokens.id;
}
