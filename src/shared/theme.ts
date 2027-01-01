export type Theme = 'system' | 'light' | 'dark';

/** A cookie, so the server renders the right colours and the page never flashes. */
export const THEME_COOKIE = 'samjho_theme';

export function parseTheme(value: string | undefined): Theme {
  return value === 'light' || value === 'dark' ? value : 'system';
}
