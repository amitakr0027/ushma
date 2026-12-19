import type { User } from "@/types";

/** Contract for a Cognito-backed implementation. No local or demo implementation authenticates users. */
export interface AuthProvider {
  currentUser(): Promise<User | null>;
  signIn(): void;
  register(): void;
  signOut(): Promise<void>;
}

/** Browser adapter for same-origin BFF routes; Cognito tokens never enter JavaScript. */
export const bffAuthProvider: AuthProvider = {
  async currentUser() {
    const response = await fetch("/api/backend/users/me", { credentials: "same-origin", cache: "no-store" });
    if (response.status === 401 || response.status === 403) return null;
    if (!response.ok) throw new Error("The current user could not be loaded.");
    return await response.json() as User;
  },
  signIn() {
    window.location.assign(new URL("/api/auth/sign-in", window.location.origin));
  },
  register() {
    window.location.assign(new URL("/api/auth/sign-in", window.location.origin));
  },
  async signOut() {
    const csrf = document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith("ushma_csrf="))?.slice("ushma_csrf=".length);
    const response = await fetch("/api/auth/sign-out", {
      method: "POST",
      credentials: "same-origin",
      headers: csrf ? { "X-CSRF-Token": decodeURIComponent(csrf) } : {},
    });
    if (!response.ok) throw new Error("Sign-out could not be completed.");
    const payload = await response.json() as { logoutUrl?: unknown };
    if (typeof payload.logoutUrl !== "string") throw new Error("Sign-out could not be completed.");
    window.location.assign(payload.logoutUrl);
  },
};

export class AuthNotConfiguredError extends Error {
  constructor() {
    super("Cognito authentication is not configured for this preview.");
    this.name = "AuthNotConfiguredError";
  }
}
