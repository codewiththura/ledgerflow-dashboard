"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import {
  User as FirebaseUser,
  onAuthStateChanged,
  signOut as firebaseSignOut,
} from "firebase/auth";
import {
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  collection,
  getDocs,
  limit,
  query,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { isValidUserRole, type UserRole } from "@/lib/permissions";

export interface UserProfile {
  uid: string;
  email: string;
  role: UserRole;
  approved: boolean;
  createdAt: string;
}

interface AuthContextType {
  user: FirebaseUser | null;
  profile: UserProfile | null;
  loading: boolean;
  profileError: unknown;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const PROFILE_STORAGE_KEY = "ledgerflow_profile";

function isValidProfileObject(
  value: unknown,
  expectedUid?: string
): value is UserProfile {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<UserProfile>;
  if (typeof candidate.uid !== "string" || !candidate.uid) return false;
  if (expectedUid && candidate.uid !== expectedUid) return false;
  if (!isValidUserRole(candidate.role)) return false;
  if (typeof candidate.approved !== "boolean") return false;
  return true;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  loading: true,
  profileError: null,
  logout: async () => {},
  refreshProfile: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<unknown>(null);

  const saveProfile = (newProfile: UserProfile | null) => {
    setProfile(newProfile);
    if (typeof window !== "undefined") {
      try {
        if (newProfile) {
          localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(newProfile));
        } else {
          localStorage.removeItem(PROFILE_STORAGE_KEY);
        }
      } catch (e) {
        console.warn("Error saving profile to localStorage:", e);
      }
    }
  };

  const fetchUserProfile = async (uid: string): Promise<UserProfile | null> => {
    const userDocRef = doc(db, "users", uid);
    const userDoc = await getDoc(userDocRef);
    if (userDoc.exists()) {
      const data = { uid: userDoc.id, ...userDoc.data() };
      return isValidProfileObject(data, uid) ? data : null;
    }
    return null;
  };

  const refreshProfile = async () => {
    if (!user) return;
    setProfileError(null);
    try {
      const updatedProfile = await fetchUserProfile(user.uid);
      if (updatedProfile) {
        saveProfile(updatedProfile);
      } else {
        saveProfile(null);
      }
    } catch (e) {
      console.warn("Error refreshing user profile:", e);
      setProfileError(e);
      throw e;
    }
  };

  useEffect(() => {
    let unsubProfile: (() => void) | null = null;

    const cleanupProfileSub = () => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }
    };

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      cleanupProfileSub();
      setUser(firebaseUser);

      if (!firebaseUser) {
        saveProfile(null);
        setProfileError(null);
        setLoading(false);
        return;
      }

      setProfileError(null);

      // 1. Validate cached profile for fast transition (never grants access without matching uid & valid role)
      let hasValidCache = false;
      if (typeof window !== "undefined") {
        try {
          const cached = localStorage.getItem(PROFILE_STORAGE_KEY);
          if (cached) {
            const parsed: unknown = JSON.parse(cached);
            if (isValidProfileObject(parsed, firebaseUser.uid)) {
              setProfile(parsed);
              hasValidCache = true;
              setLoading(false);
            } else {
              localStorage.removeItem(PROFILE_STORAGE_KEY);
            }
          }
        } catch (e) {
          console.warn("Error reading cached profile:", e);
        }
      }

      // 2. Live Firestore subscription keeps role & approval strictly synchronized.
      //    If an admin demotes, revokes, or deletes a profile, access updates immediately.
      const userDocRef = doc(db, "users", firebaseUser.uid);
      let bootstrapped = false;

      unsubProfile = onSnapshot(
        userDocRef,
        async (snapshot) => {
          if (snapshot.exists()) {
            const raw = { uid: snapshot.id, ...snapshot.data() };
            if (isValidProfileObject(raw, firebaseUser.uid)) {
              saveProfile(raw);
              setProfileError(null);
            } else {
              console.warn("Invalid user profile schema received.");
              saveProfile(null);
              setProfileError(new Error("Invalid user profile configuration."));
            }
            setLoading(false);
            return;
          }

          // Document does not exist in Firestore
          if (!bootstrapped) {
            bootstrapped = true;
            try {
              const q = query(collection(db, "users"), limit(1));
              const querySnapshot = await getDocs(q);
              const isFirstUser = querySnapshot.empty;

              const newProfile: UserProfile = {
                uid: firebaseUser.uid,
                email: firebaseUser.email || "",
                role: isFirstUser ? "admin" : "moderator",
                approved: isFirstUser,
                createdAt: new Date().toISOString(),
              };

              await setDoc(userDocRef, newProfile);
              saveProfile(newProfile);
            } catch (err) {
              // If rules deny reading `users` or creating admin, fall back safely
              // to creating an unapproved moderator profile.
              try {
                const pendingProfile: UserProfile = {
                  uid: firebaseUser.uid,
                  email: firebaseUser.email || "",
                  role: "moderator",
                  approved: false,
                  createdAt: new Date().toISOString(),
                };
                await setDoc(userDocRef, pendingProfile);
                saveProfile(pendingProfile);
              } catch (fallbackErr) {
                console.warn("Failed to bootstrap user profile:", err, fallbackErr);
                if (!hasValidCache) {
                  saveProfile(null);
                  setProfileError(fallbackErr);
                }
              }
            }
          } else {
            // Admin deleted the user's profile document while they were signed in
            saveProfile(null);
          }

          setLoading(false);
        },
        (error) => {
          console.warn("Error subscribing to user profile:", error);
          if (!hasValidCache) {
            setProfileError(error);
          }
          setLoading(false);
        }
      );
    });

    return () => {
      cleanupProfileSub();
      unsubscribeAuth();
    };
  }, []);

  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      typeof window === "undefined" ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }

    let cancelled = false;
    let idleId: number | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let refreshing = false;
    const hadController = Boolean(navigator.serviceWorker.controller);

    const handleControllerChange = () => {
      // Skip reloading on the very first service worker install
      if (!hadController || refreshing) return;
      refreshing = true;
      window.location.reload();
    };

    const registerServiceWorker = () => {
      if (cancelled) return;
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then((reg) => {
          if (reg.waiting && navigator.serviceWorker.controller) {
            reg.waiting.postMessage({ type: "SKIP_WAITING" });
          }

          reg.addEventListener("updatefound", () => {
            const newWorker = reg.installing;
            if (!newWorker) return;
            newWorker.addEventListener("statechange", () => {
              if (
                newWorker.state === "installed" &&
                navigator.serviceWorker.controller
              ) {
                newWorker.postMessage({ type: "SKIP_WAITING" });
              }
            });
          });
        })
        .catch((err) =>
          console.warn("Service Worker registration failed:", err)
        );
    };

    navigator.serviceWorker.addEventListener(
      "controllerchange",
      handleControllerChange
    );

    // Defer registration until idle so cold launch Auth/Firestore requests go first
    if ("requestIdleCallback" in window) {
      idleId = window.requestIdleCallback(registerServiceWorker, {
        timeout: 2500,
      });
    } else {
      timeoutId = setTimeout(registerServiceWorker, 1000);
    }

    return () => {
      cancelled = true;
      if (idleId !== null && "cancelIdleCallback" in window) {
        window.cancelIdleCallback(idleId);
      }
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        handleControllerChange
      );
    };
  }, []);

  const logout = async () => {
    setLoading(true);
    setProfileError(null);
    try {
      await firebaseSignOut(auth);
    } catch (e) {
      console.warn("Error signing out:", e);
    }
    setUser(null);
    saveProfile(null);
    setLoading(false);
  };

  return (
    <AuthContext.Provider
      value={{ user, profile, loading, profileError, logout, refreshProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
};
