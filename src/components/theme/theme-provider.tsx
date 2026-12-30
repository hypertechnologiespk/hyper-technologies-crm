'use client';

import * as React from 'react';

export type ThemeMode = 'light' | 'dark' | 'dark-green';

export const THEME_STORAGE_KEY = 'ht-crm-theme';

export const THEME_OPTIONS: ReadonlyArray<{
  id: ThemeMode;
  label: string;
  shortLabel: string;
  description: string;
  swatches: { bg: string; surface: string; accent: string; text: string };
}> = [
  {
    id: 'light',
    label: 'Corporate Light',
    shortLabel: 'Light',
    description: 'Clean white surfaces, Deep Navy navigation, Electric Blue accents.',
    swatches: { bg: '#F7F8FA', surface: '#FFFFFF', accent: '#2563EB', text: '#172033' },
  },
  {
    id: 'dark',
    label: 'Midnight Dark',
    shortLabel: 'Dark',
    description: 'Obsidian slate surfaces with crisp typography and Electric Blue highlights.',
    swatches: { bg: '#0B101B', surface: '#111827', accent: '#3B82F6', text: '#F1F5F9' },
  },
  {
    id: 'dark-green',
    label: 'Dark Emerald',
    shortLabel: 'Emerald',
    description: 'Carbon pine dark surfaces paired with luminous Emerald Green accents.',
    swatches: { bg: '#070F0C', surface: '#0C1813', accent: '#10B981', text: '#ECFDF5' },
  },
];

export interface ChartPalette {
  grid: string;
  axis: string;
  axisText: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
  primary: string;
  secondary: string;
  tertiary: string;
  funnel: string[];
}

export const THEME_CHART_PALETTES: Record<ThemeMode, ChartPalette> = {
  light: {
    grid: '#E5E7EB',
    axis: '#E5E7EB',
    axisText: '#64748B',
    tooltipBg: '#FFFFFF',
    tooltipBorder: '#E5E7EB',
    tooltipText: '#172033',
    primary: '#2563EB',
    secondary: '#101827',
    tertiary: '#059669',
    funnel: ['#64748B', '#3B82F6', '#2563EB', '#7C3AED', '#D97706', '#059669', '#DC2626'],
  },
  dark: {
    grid: '#222E46',
    axis: '#222E46',
    axisText: '#94A3B8',
    tooltipBg: '#111827',
    tooltipBorder: '#2D3E5E',
    tooltipText: '#F1F5F9',
    primary: '#3B82F6',
    secondary: '#94A3B8',
    tertiary: '#10B981',
    funnel: ['#94A3B8', '#60A5FA', '#3B82F6', '#A78BFA', '#FBBF24', '#34D399', '#F87171'],
  },
  'dark-green': {
    grid: '#1A342A',
    axis: '#1A342A',
    axisText: '#86AC9D',
    tooltipBg: '#0C1813',
    tooltipBorder: '#1F4537',
    tooltipText: '#ECFDF5',
    primary: '#10B981',
    secondary: '#6EE7B7',
    tertiary: '#14B8A6',
    funnel: ['#6EE7B7', '#34D399', '#10B981', '#14B8A6', '#FBBF24', '#22C55E', '#F87171'],
  },
};

export const THEME_INIT_SCRIPT = `(function(){try{var k='${THEME_STORAGE_KEY}';var t=localStorage.getItem(k);if(t!=='light'&&t!=='dark'&&t!=='dark-green'){t='light';}var r=document.documentElement;r.setAttribute('data-theme',t);if(t==='dark'||t==='dark-green'){r.classList.add('dark');}else{r.classList.remove('dark');}}catch(e){}})();`;

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  cycleTheme: () => void;
  isDark: boolean;
  chartPalette: ChartPalette;
}

const ThemeContext = React.createContext<ThemeContextValue>({
  theme: 'light',
  setTheme: () => {},
  cycleTheme: () => {},
  isDark: false,
  chartPalette: THEME_CHART_PALETTES.light,
});

function applyDomTheme(mode: ThemeMode) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', mode);
  if (mode === 'dark' || mode === 'dark-green') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = React.useState<ThemeMode>('light');

  React.useEffect(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY) as ThemeMode | null;
      if (saved === 'light' || saved === 'dark' || saved === 'dark-green') {
        setThemeState(saved);
        applyDomTheme(saved);
      } else {
        applyDomTheme('light');
      }
    } catch {
      applyDomTheme('light');
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY) {
        const val = e.newValue as ThemeMode | null;
        if (val === 'light' || val === 'dark' || val === 'dark-green') {
          setThemeState(val);
          applyDomTheme(val);
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setTheme = React.useCallback((next: ThemeMode) => {
    setThemeState(next);
    applyDomTheme(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const cycleTheme = React.useCallback(() => {
    setThemeState((prev) => {
      const order: ThemeMode[] = ['light', 'dark', 'dark-green'];
      const next = order[(order.indexOf(prev) + 1) % order.length];
      applyDomTheme(next);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const value = React.useMemo<ThemeContextValue>(
    () => ({
      theme,
      setTheme,
      cycleTheme,
      isDark: theme !== 'light',
      chartPalette: THEME_CHART_PALETTES[theme],
    }),
    [theme, setTheme, cycleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return React.useContext(ThemeContext);
}
