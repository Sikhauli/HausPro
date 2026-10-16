import { create } from 'zustand';

export type UserRole = 'CLIENT' | 'PRO' | 'ADMIN';

type AppState = {
  role: UserRole | null;
  themeOverride: 'system' | 'light' | 'dark';
  unreadNotifications: number;
  setRole: (role: UserRole | null) => void;
  setThemeOverride: (value: AppState['themeOverride']) => void;
  setUnreadNotifications: (value: number) => void;
};

export const useAppStore = create<AppState>((set) => ({
  role: null,
  themeOverride: 'system',
  unreadNotifications: 0,
  setRole: (role) => set({ role }),
  setThemeOverride: (themeOverride) => set({ themeOverride }),
  setUnreadNotifications: (unreadNotifications) => set({ unreadNotifications }),
}));
