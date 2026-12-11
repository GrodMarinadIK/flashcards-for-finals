import { loadSettings, normalizeSettings, saveSettings, type Settings } from './storage';

export const app = $state({ settings: loadSettings() });

export function applyAppearance() {
  const root = document.documentElement;
  const { theme, fontSize } = app.settings;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
  root.style.fontSize = `${fontSize}%`;
}

export function updateSettings(change: Partial<Settings>) {
  app.settings = normalizeSettings({ ...app.settings, ...change });
  saveSettings(app.settings);
  applyAppearance();
}

export const reloadSettings = () => {
  app.settings = loadSettings();
  applyAppearance();
};
