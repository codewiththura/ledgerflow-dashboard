export type UserRole = "admin" | "moderator";

export interface UserProfile {
  uid: string;
  email: string;
  role: UserRole;
  approved: boolean;
  createdAt: string;
}
