import { UshmaError } from "../errors.ts";
import type { AuthenticationContext, UserRepository } from "../services/repositories";
import { USER_ROLES, type UserRole } from "../../types/domain.ts";

type UserProfile = Awaited<ReturnType<UserRepository["findById"]>>;

/**
 * Build identity only from API Gateway's verified JWT authorizer claims and the
 * authoritative user profile. Never pass request body, query, or browser state here.
 */
export async function resolveAuthenticationContext(
  verifiedAuthorizerClaims: unknown,
  requestId: string,
  users: Pick<UserRepository, "findById">,
): Promise<AuthenticationContext> {
  if (!isRecord(verifiedAuthorizerClaims) || verifiedAuthorizerClaims.token_use !== "access") {
    throw new UshmaError("AUTHENTICATION_REQUIRED", "A valid access token is required.", requestId);
  }
  const sub = verifiedAuthorizerClaims.sub;
  if (typeof sub !== "string" || sub.length < 1 || sub.length > 128) {
    throw new UshmaError("AUTHENTICATION_REQUIRED", "A valid access token is required.", requestId);
  }

  const profile: UserProfile = await users.findById(sub);
  if (!profile || profile.id !== sub || !isRole(profile.role)) {
    throw new UshmaError("PERMISSION_DENIED", "An active Ushma profile is required.", requestId);
  }
  if (profile.accountStatus !== "ACTIVE") {
    throw new UshmaError("PERMISSION_DENIED", "This Ushma account is not active.", requestId);
  }

  const groups = verifiedAuthorizerClaims["cognito:groups"];
  return {
    userId: profile.id,
    role: profile.role,
    accountStatus: profile.accountStatus,
    organizationApprovalStatus: profile.organizationApprovalStatus,
    requestId,
    cognitoGroups: Array.isArray(groups) ? groups.filter((group): group is string => typeof group === "string") : [],
  };
}

export function requireRoles(actor: AuthenticationContext, allowedRoles: readonly UserRole[]): void {
  if (!allowedRoles.includes(actor.role)) {
    throw new UshmaError("PERMISSION_DENIED", "This account cannot perform the requested operation.", actor.requestId);
  }
  if (actor.role === "ADMIN" && !actor.cognitoGroups?.includes("ADMINS")) {
    throw new UshmaError("PERMISSION_DENIED", "Administrator access is not authorized.", actor.requestId);
  }
}

/**
 * Shelter/volunteer approval remains an explicit policy input. Callers must
 * configure both roles before using this helper; no policy is silently assumed.
 */
export function requireOrganizationApproval(
  actor: AuthenticationContext,
  policy: Partial<Record<"SHELTER" | "VOLUNTEER", boolean>>,
): void {
  if (actor.role !== "SHELTER" && actor.role !== "VOLUNTEER") return;
  const requiresApproval = policy[actor.role];
  if (typeof requiresApproval !== "boolean") {
    throw new UshmaError("INTERNAL_ERROR", `Approval policy for ${actor.role} has not been approved.`, actor.requestId);
  }
  if (requiresApproval && actor.organizationApprovalStatus !== "APPROVED") {
    throw new UshmaError("PERMISSION_DENIED", "This organization is not approved for the requested operation.", actor.requestId);
  }
}

export function requireResourceOwner(actor: AuthenticationContext, ownerId: string): void {
  if (ownerId !== actor.userId) {
    throw new UshmaError("PERMISSION_DENIED", "This account does not own the requested resource.", actor.requestId);
  }
}

function isRole(value: unknown): value is UserRole {
  return typeof value === "string" && (USER_ROLES as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
