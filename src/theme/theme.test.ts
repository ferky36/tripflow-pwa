import { describe, expect, it } from 'vitest';
import { resolveTheme, THEME_META_COLORS } from './theme';

describe('theme resolver', () => {
  it('returns explicit light or dark mode regardless of system theme', () => {
    expect(resolveTheme('light', 'dark')).toBe('light');
    expect(resolveTheme('dark', 'light')).toBe('dark');
  });

  it('follows system theme when mode is system', () => {
    expect(resolveTheme('system', 'dark')).toBe('dark');
    expect(resolveTheme('system', 'light')).toBe('light');
  });

  it('defines distinct theme-color meta values for light and dark', () => {
    expect(THEME_META_COLORS.light).toBe('#0D9488');
    expect(THEME_META_COLORS.dark).toBe('#0B1220');
  });
});
