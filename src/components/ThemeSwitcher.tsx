'use client';

import React, { useEffect, useState } from 'react';
import { Sun, Moon, CarFront } from 'lucide-react';

export type AppTheme = 'light' | 'dark' | 'm-auto';

const STORAGE_KEY = 'mautoshare-theme';

export function applyThemeToDocument(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? 'dark' : 'light');
  }
}

export function ThemeSwitcher() {
  const [theme, setTheme] = useState<AppTheme>('light');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as AppTheme | null;
      if (saved === 'light' || saved === 'dark' || saved === 'm-auto') {
        setTheme(saved);
        applyThemeToDocument(saved);
      } else {
        const currentAttr = document.documentElement.getAttribute('data-theme') as AppTheme | null;
        if (currentAttr === 'light' || currentAttr === 'dark' || currentAttr === 'm-auto') {
          setTheme(currentAttr);
        }
      }
    } catch {
      // localStorage blocked
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && (e.newValue === 'light' || e.newValue === 'dark' || e.newValue === 'm-auto')) {
        setTheme(e.newValue);
        applyThemeToDocument(e.newValue);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const selectTheme = (next: AppTheme) => {
    setTheme(next);
    applyThemeToDocument(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div
      role="group"
      aria-label="Theme mode"
      className="theme-switcher inline-flex items-center rounded-lg border border-slate-300 bg-slate-100 p-0.5 text-[11px] font-semibold"
    >
      <button
        type="button"
        aria-pressed={theme === 'light'}
        onClick={() => selectTheme('light')}
        title="Light theme"
        className={`theme-switcher-btn inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors cursor-pointer ${
          theme === 'light'
            ? 'theme-switcher-btn-active bg-white text-slate-900 shadow-2xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <Sun className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Light</span>
      </button>

      <button
        type="button"
        aria-pressed={theme === 'dark'}
        onClick={() => selectTheme('dark')}
        title="Dark theme"
        className={`theme-switcher-btn inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors cursor-pointer ${
          theme === 'dark'
            ? 'theme-switcher-btn-active bg-white text-slate-900 shadow-2xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <Moon className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Dark</span>
      </button>

      <button
        type="button"
        aria-pressed={theme === 'm-auto'}
        onClick={() => selectTheme('m-auto')}
        title="M-ShareAuto Mode (Kaali-Peeli Yellow & Black)"
        className={`theme-switcher-btn theme-btn-mauto inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors cursor-pointer ${
          theme === 'm-auto'
            ? 'theme-switcher-btn-active bg-amber-300 text-slate-950 font-bold shadow-2xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <CarFront className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>M-Auto</span>
      </button>
    </div>
  );
}

