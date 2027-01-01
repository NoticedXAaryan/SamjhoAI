'use client';

import { Moon, Sun } from 'lucide-react';
import { setTheme, useIsDark, useTheme } from '@/client/theme';
import { Button } from './Button';
import { Choice } from './Choice';

/** For page headers. */
export function ThemeToggle() {
  const dark = useIsDark();
  return (
    <Button
      variant="quiet"
      className="px-3"
      role="switch"
      aria-checked={dark}
      aria-label="Dark mode"
      title="Dark mode"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
    >
      <Sun aria-hidden className="dark:hidden" />
      <Moon aria-hidden className="hidden dark:block" />
    </Button>
  );
}

/** For settings, where following the device is also a choice. */
export function ThemeChoice() {
  return (
    <Choice
      label="Appearance"
      value={useTheme()}
      options={[['system', 'Match my device'], ['light', 'Light'], ['dark', 'Dark']]}
      onChange={setTheme}
    />
  );
}
