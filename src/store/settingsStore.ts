import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface SettingsStore {
  isMuted: boolean;
  toggleMuted: () => void;
}

/** Réglages du joueur, gardés à part : recommencer une partie ne les efface pas. */
export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set) => ({
      isMuted: false,
      toggleMuted: () => set(({ isMuted }) => ({ isMuted: !isMuted })),
    }),
    { name: 'interet-compose-settings', storage: createJSONStorage(() => localStorage) },
  ),
);
