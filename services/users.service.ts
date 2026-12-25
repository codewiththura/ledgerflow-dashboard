import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { UserProfile, UserRole } from "@/types/auth";

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const userDoc = await getDoc(doc(db, "users", uid));
  if (userDoc.exists()) {
    return userDoc.data() as UserProfile;
  }
  return null;
}

export async function bootstrapUserProfile(
  uid: string,
  email: string
): Promise<UserProfile> {
  const q = query(collection(db, "users"), limit(1));
  const querySnapshot = await getDocs(q);
  const isFirstUser = querySnapshot.empty;

  const newProfile: UserProfile = {
    uid,
    email,
    role: isFirstUser ? "admin" : "moderator",
    approved: isFirstUser,
    createdAt: new Date().toISOString(),
  };

  await setDoc(doc(db, "users", uid), newProfile);
  return newProfile;
}

export async function updateUserApproval(
  uid: string,
  approved: boolean
): Promise<void> {
  await updateDoc(doc(db, "users", uid), { approved });
}

export async function updateUserRole(
  uid: string,
  role: UserRole
): Promise<void> {
  await updateDoc(doc(db, "users", uid), { role });
}

export async function deleteUserProfile(uid: string): Promise<void> {
  await deleteDoc(doc(db, "users", uid));
}
