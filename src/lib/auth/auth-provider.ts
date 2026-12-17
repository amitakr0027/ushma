import type { User, UserRole } from "@/types";

/** Contract for a Cognito-backed implementation. No local or demo implementation authenticates users. */
export interface AuthProvider {
  currentUser(): Promise<User | null>;
  signIn(email: string, password: string): Promise<User>;
  register(input: { name: string; email: string; password: string; role: Exclude<UserRole, "ADMIN"> }): Promise<void>;
  signOut(): Promise<void>;
  getAccessToken(): Promise<string | null>;
}

export class AuthNotConfiguredError extends Error {
  constructor() {
    super("Cognito authentication is not configured for this preview.");
    this.name = "AuthNotConfiguredError";
  }
}
