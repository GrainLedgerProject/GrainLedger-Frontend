import type { StatusType } from "@/shared/ui/StatusBadge";

export function preharvestStatusBadge(status: string): StatusType {
  switch (status.toUpperCase()) {
    case "ELIGIBLE_FOR_SAMPLING":
      return "BALANCED";
    case "REVIEW_REQUIRED":
      return "STALE";
    case "INELIGIBLE":
      return "REJECTED";
    default:
      return "PENDING";
  }
}

export function preharvestStatusLabel(
  status: string,
  text: (vi: string, en: string) => string,
): string {
  switch (status.toUpperCase()) {
    case "ELIGIBLE_FOR_SAMPLING":
      return text("Đủ điều kiện thu mua / lấy mẫu", "Eligible for sampling");
    case "REVIEW_REQUIRED":
      return text("Cần rà soát thêm", "Review required");
    case "INELIGIBLE":
      return text("Không đủ điều kiện", "Ineligible");
    default:
      return status;
  }
}
