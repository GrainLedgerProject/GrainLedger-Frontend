import type { SessionUserDto } from "@/api/auth";
import { normalizeUserRole, parseUserRole } from "@/shared/types/roles";
import type { UserProfile } from "@/shared/types/session";

export function isPendingUserAccess(
  user: UserProfile | null | undefined,
): boolean {
  return Boolean(user && (user.isActive === false || user.hasAssignedRole === false));
}

export function toUserProfile(user: SessionUserDto): UserProfile {
  const parsedRole = parseUserRole(user.role);
  return {
    ...user,
    role: parsedRole ?? normalizeUserRole(user.role),
    hasAssignedRole: Boolean(parsedRole),
    phoneNumber: user.phoneNumber || undefined,
    organizationId: user.organizationId || undefined,
    organizationName: user.organizationName || undefined,
    permissions: user.permissions || [],
  };
}
