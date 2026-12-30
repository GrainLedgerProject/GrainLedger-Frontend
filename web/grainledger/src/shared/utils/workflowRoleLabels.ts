const UUID_PATTERN =
  /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

export function isUuidLike(value?: string | null): boolean {
  return Boolean(value && UUID_PATTERN.test(value.trim()));
}

const MILL_OPERATOR_KINDS = new Set([
  "RECEIPT",
  "TRANSFER",
  "POOL_INGRESS",
  "POOL_WITHDRAW",
  "CLEARANCE",
  "DRYING",
  "MILLING",
  "MERGE",
  "BLENDING",
  "BAGGING",
  "VARIANCE_CONFIRMATION",
  "PHYSICAL_RECONCILIATION",
  "PROCESSING_COMPENSATION",
  "HOLD_RESPONSE",
]);

export function getLedgerEventRoleLabel(
  kind: string | null | undefined,
  locale: "vi" | "en",
): string | null {
  if (!kind) return null;
  const normalized = kind.trim().toUpperCase();
  if (MILL_OPERATOR_KINDS.has(normalized)) {
    return locale === "vi" ? "Nhân viên nhà máy" : "Mill Operator";
  }
  if (normalized === "CONTAINER_LOADING") {
    return locale === "vi" ? "Nhân viên xuất khẩu" : "Export Officer";
  }
  if (normalized === "HOLD") {
    return locale === "vi" ? "Quản lý DN xuất khẩu" : "Export Manager";
  }
  return null;
}

export type WorkflowMilestoneId =
  | "cultivation"
  | "procurement"
  | "receiving"
  | "drying"
  | "milling"
  | "approval"
  | "merge"
  | "blending"
  | "bagging"
  | "container"
  | "snapshot";

export function getMilestoneRoleLabel(
  milestoneId: WorkflowMilestoneId,
  locale: "vi" | "en",
): string | null {
  switch (milestoneId) {
    case "cultivation":
      return locale === "vi" ? "Nông dân" : "Farmer";
    case "procurement":
      return locale === "vi" ? "Nhân viên thu mua" : "Procurement Officer";
    case "receiving":
    case "drying":
    case "milling":
    case "merge":
    case "blending":
    case "bagging":
      return locale === "vi" ? "Nhân viên nhà máy" : "Mill Operator";
    case "approval":
      return locale === "vi" ? "Quản lý DN xuất khẩu" : "Export Manager";
    case "container":
      return locale === "vi" ? "Nhân viên xuất khẩu" : "Export Officer";
    case "snapshot":
      return null;
  }
}
