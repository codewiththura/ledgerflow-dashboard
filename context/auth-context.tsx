"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  type User as FirebaseUser,
  onAuthStateChanged,
  signOut as firebaseSignOut,
} from "firebase/auth";
import { auth } from "@/lib/firebase";
import {
  bootstrapUserProfile,
  fetchUserProfile,
} from "@/services/users.service";
import type { UserProfile } from "@/types/auth";

export type { UserProfile };

const PROFILE_CACHE_KEY = "ledgerflow_profile";

interface AuthContextType {
  user: FirebaseUser | null;
  profile: UserProfile | null;
  loading: boolean;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  loading: true,
  logout: async () => {},
  refreshProfile: async () => {},
});

export const useAuth = () => useContext(AuthContext);

function isValidUserProfile(value: unknown): value is UserProfile {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.uid === "string" &&
    candidate.uid.length > 0 &&
    typeof candidate.email === "string" &&
    (candidate.role === "admin" || candidate.role === "moderator") &&
    typeof candidate.approved === "boolean" &&
    typeof candidate.createdAt === "string"
  );
}

function readCachedProfile(expectedUid?: string): UserProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(PROFILE_CACHE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isValidUserProfile(parsed)) {
      localStorage.removeItem(PROFILE_CACHE_KEY);
      return null;
    }
    if (expectedUid && parsed.uid !== expectedUid) {
      return null;
    }
    return parsed;
  } catch (e) {
    console.error("Failed to read cached profile:", e);
    return null;
  }
}

function writeCachedProfile(profile: UserProfile | null): void {
  if (typeof window === "undefined") return;
  try {
    if (profile) {
      localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(profile));
    } else {
      localStorage.removeItem(PROFILE_CACHE_KEY);
    }
  } catch (e) {
    console.error("Error saving profile to localStorage:", e);
  }
}

function clearServiceWorkerCache(): void {
  if (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    navigator.serviceWorker.controller
  ) {
    navigator.serviceWorker.controller.postMessage({ type: "CLEAR_CACHE" });
  }
}

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const saveProfile = useCallback((newProfile: UserProfile | null) => {
    setProfile(newProfile);
    writeCachedProfile(newProfile);
  }, []);

  // Load cached profile after mount to avoid SSR hydration mismatch
  useEffect(() => {
    const cached = readCachedProfile();
    if (cached) {
      Promise.resolve().then(() => {
        setProfile((prev) => prev ?? cached);
      });
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    try {
      const updatedProfile = await fetchUserProfile(user.uid);
      if (updatedProfile && isValidUserProfile(updatedProfile)) {
        saveProfile(updatedProfile);
      }
    } catch (e) {
      console.error("Error refreshing user profile:", e);
    }
  }, [user, saveProfile]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        saveProfile(null);
        setLoading(false);
        return;
      }

      // 1. Load cached profile matching this UID for instant transition
      const cachedProfile = readCachedProfile(firebaseUser.uid);
      if (cachedProfile) {
        setProfile(cachedProfile);
        setLoading(false);
      }

      // 2. Always fetch authoritative profile from Firestore
      try {
        const userProfile = await fetchUserProfile(firebaseUser.uid);
        if (userProfile) {
          saveProfile(userProfile);
        } else if (!cachedProfile) {
          const bootstrapped = await bootstrapUserProfile(
            firebaseUser.uid,
            firebaseUser.email || ""
          );
          saveProfile(bootstrapped);
        }
      } catch (error) {
        console.error("Error fetching user profile from database:", error);
        // Preserve cached profile if offline or experiencing transient network failure
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [saveProfile]);

  const logout = useCallback(async () => {
    setLoading(true);
    try {
      await firebaseSignOut(auth);
    } catch (e) {
      console.error("Error signing out:", e);
    }
    clearServiceWorkerCache();
    setUser(null);
    saveProfile(null);
    setLoading(false);
  }, [saveProfile]);

  const contextValue = useMemo<AuthContextType>(
    () => ({ user, profile, loading, logout, refreshProfile }),
    [user, profile, loading, logout, refreshProfile]
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};
