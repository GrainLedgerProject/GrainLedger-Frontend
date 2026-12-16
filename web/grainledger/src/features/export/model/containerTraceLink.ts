import { riskPaths } from "@/features/risk/paths";
import type { UserRole } from "@/shared/types/roles";

export function canAccessContainerTrace(
  user:
    | {
        role: UserRole;
        permissions: string[];
      }
    | null
    | undefined,
): boolean {
  if (!user) return false;
  return (
    (user.role === "CUSTOMER_MANAGER" || user.role === "MILL_ADMIN") &&
    user.permissions.some(
      (p) => p === "trace.read.tenant" || p === "trace.read.all",
    )
  );
}

export function buildContainerTraceRoute(containerId: string): string {
  return `${riskPaths.containerTrace}?container=${encodeURIComponent(containerId)}`;
}

export function buildContainerTraceUrl(
  containerId: string,
  origin?: string,
): string {
  const base =
    origin ?? (typeof window !== "undefined" ? window.location.origin : "");
  return `${base}${buildContainerTraceRoute(containerId)}`;
}
