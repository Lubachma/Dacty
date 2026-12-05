import { create } from 'zustand';
import { DEFAULT_PROFILE, getProfile, updateProfile } from '@/db/profileRepo';
import type { Profile } from '@/db/types';
import { setSoundProfile, setSoundsEnabled } from '@/ui/sounds';

export function applyTheme(theme: 'dark' | 'light'): void {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f6f8fa' : '#0b0f14');
  try {
    localStorage.setItem('dacty:theme', theme);
  } catch {
    // storage unavailable
  }
}

export function applyUiLanguage(lang: 'fr' | 'en'): void {
  document.documentElement.lang = lang;
  try {
    localStorage.setItem('dacty:lang', lang);
  } catch {
    // storage unavailable
  }
}

// Tracks updates applied before initial load() resolves so load() cannot clobber them
let updateEpoch = 0;

interface SettingsStore {
  profile: Profile;
  loaded: boolean;
  load(): Promise<void>;
  update(patch: Partial<Profile>): Promise<void>;
}

export const useSettings = create<SettingsStore>((set, get) => ({
  profile: DEFAULT_PROFILE,
  loaded: false,
  async load() {
    const epochAtStart = updateEpoch;
    let profile = DEFAULT_PROFILE;
    try {
      profile = await getProfile();
    } catch {
      // IndexedDB unavailable: in-memory session with the default profile
    }
    if (updateEpoch !== epochAtStart) {
      // An update() occurred while load() was in flight: keep the newer in-memory profile
      set({ loaded: true });
      return;
    }
    applyTheme(profile.theme);
    applyUiLanguage(profile.uiLanguage);
    setSoundsEnabled(profile.sounds);
    setSoundProfile(profile.soundProfile);
    set({ profile, loaded: true });
  },
  async update(patch) {
    updateEpoch += 1;
    // apply locally right away (instant feedback), persist afterward
    set({ profile: { ...get().profile, ...patch } });
    if (patch.theme) applyTheme(patch.theme);
    if (patch.uiLanguage) applyUiLanguage(patch.uiLanguage);
    if (patch.sounds !== undefined) setSoundsEnabled(patch.sounds);
    if (patch.soundProfile) setSoundProfile(patch.soundProfile);
    try {
      await updateProfile(patch);
    } catch {
      // persistence unavailable: the setting only applies for this session
    }
  },
}));
