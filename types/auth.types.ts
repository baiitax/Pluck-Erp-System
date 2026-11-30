import type { AssuranceLevel } from "@/lib/auth/jwt";
import type { Employee, Profile } from "@/types/database.types";
import type { EffectivePermissions, RoleAssignment } from "@/types/permission.types";

export type SessionUser = {
  id: string;
  email: string;
  emailConfirmedAt: string | null;
  lastSignInAt: string | null;
};

export type AuthenticatedUser = {
  user: SessionUser;
  profile: Profile;
  employee: Employee | null;
  roles: RoleAssignment[];
  permissions: EffectivePermissions;
  /** Verified authenticator assurance level (aal1 or aal2). */
  aal: AssuranceLevel;
  /** True if any active role requires mandatory MFA per AD-03. */
  requiresMfa: boolean;
  /** True when MFA is not required OR session holds aal2. */
  mfaVerified: boolean;
  /** Verified JWT `iat` timestamp (DEF-003). */
  tokenIssuedAt: string | null;
};

export type AuthFailureReason =
  | "no_session"
  | "no_profile"
  | "inactive_profile"
  | "pending_account"
  | "sessions_revoked"
  | "inactive_employee"
  | "mfa_required"
  | "configuration_error";

export type AuthResolution =
  | { status: "authenticated"; principal: AuthenticatedUser }
  | {
      status: "unauthenticated";
      reason: AuthFailureReason;
      message: string;
      /** Present when reason === "mfa_required"; true if TOTP enrollment is needed. */
      mfaSetupRequired?: boolean;
    };
