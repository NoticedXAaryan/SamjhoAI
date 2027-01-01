import { useSyncExternalStore } from 'react';
import { parseTheme, THEME_COOKIE, type Theme } from '@/shared/theme';

const CHANGED = 'samjho:theme';
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;
const deviceIsDark = () => window.matchMedia('(prefers-color-scheme: dark)');

const readTheme = () => parseTheme(document.documentElement.dataset.theme);

export function setTheme(theme: Theme) {
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax`;
  if (theme === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(onChange: () => void) {
  const device = deviceIsDark();
  window.addEventListener(CHANGED, onChange);
  device.addEventListener('change', onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    device.removeEventListener('change', onChange);
  };
}

/** The chosen theme. */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, readTheme, () => 'system');
}

/** Whether the page is dark right now, whoever decided that. */
export function useIsDark() {
  return useSyncExternalStore(subscribe, () => {
    const theme = readTheme();
    return theme === 'dark' || (theme === 'system' && deviceIsDark().matches);
  }, () => false);
}
