import { useEffect, useSyncExternalStore } from 'react';

const STORAGE_KEY = 'alex_theme';
const THEME_EVENT = 'portfolio-theme-change';
const LIGHT_QUERY = '(prefers-color-scheme: light)';
let memoryTheme;

function getTheme() {
  if (memoryTheme) return memoryTheme;

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
  } catch {
    // Fall back to the OS preference when browser storage is unavailable.
  }

  return window.matchMedia(LIGHT_QUERY).matches ? 'light' : 'dark';
}

function subscribe(onChange) {
  const preference = window.matchMedia(LIGHT_QUERY);
  window.addEventListener('storage', onChange);
  window.addEventListener(THEME_EVENT, onChange);
  preference.addEventListener('change', onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(THEME_EVENT, onChange);
    preference.removeEventListener('change', onChange);
  };
}

function getServerTheme() {
  return 'dark';
}

function toggleTheme() {
  const next = getTheme() === 'dark' ? 'light' : 'dark';
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
    memoryTheme = undefined;
  } catch {
    memoryTheme = next;
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getTheme, getServerTheme);
  useEffect(() => {
    if (theme === getTheme()) delete document.documentElement.dataset.initialTheme;
  }, [theme]);

  return { theme, toggleTheme };
}
