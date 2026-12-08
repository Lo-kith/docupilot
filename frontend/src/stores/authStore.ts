"use client";

import { create } from "zustand";
import type { UserProfile } from "@/types/api";

const TOKEN_STORAGE_KEY = "docupilot_access_token";
const USER_STORAGE_KEY = "docupilot_user_profile";

interface AuthState {
  token: string | null;
  user: UserProfile | null;
  isHydrated: boolean;
  setAuth: (token: string, user: UserProfile) => void;
  setUser: (user: UserProfile) => void;
  clearAuth: () => void;
  hydrate: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: null,
  user: null,
  isHydrated: false,

  setAuth: (token, user) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
      window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    }
    set({ token, user, isHydrated: true });
  },

  setUser: (user) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    }
    set({ user });
  },

  clearAuth: () => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.localStorage.removeItem(USER_STORAGE_KEY);
    }
    set({ token: null, user: null, isHydrated: true });
  },

  hydrate: () => {
    if (typeof window === "undefined") return;
    const savedToken = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    const savedUserRaw = window.localStorage.getItem(USER_STORAGE_KEY);
    let parsedUser: UserProfile | null = null;
    if (savedUserRaw) {
      try {
        parsedUser = JSON.parse(savedUserRaw) as UserProfile;
      } catch {
        parsedUser = null;
      }
    }
    set({ token: savedToken, user: parsedUser, isHydrated: true });
  },
}));
