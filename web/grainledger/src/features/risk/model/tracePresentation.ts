export function traceContainerStatus(
  status: string | null | undefined,
  text: (vi: string, en: string) => string,
): { badge: "COMPLIANT" | "IN_PROGRESS" | "HOLD" | "PENDING"; label: string } {
  switch (status) {
    case "CLOSED":
      return {
        badge: "COMPLIANT",
        label: text("Đã đóng niêm", "Closed"),
      };
    case "LOADING":
      return {
        badge: "IN_PROGRESS",
        label: text("Đang xếp hàng", "Loading"),
      };
    case "PLANNED":
      return {
        badge: "PENDING",
        label: text("Đã lên kế hoạch", "Planned"),
      };
    case "HOLD":
      return { badge: "HOLD", label: text("Đang HOLD", "On HOLD") };
    default:
      return {
        badge: "PENDING",
        label: text("Chưa rõ trạng thái", "Unknown status"),
      };
  }
}

export function tracePlanStatus(status: string, text: (vi: string, en: string) => string) {
  switch (status) {
    case "APPROVED":
      return { status: "COMPLIANT", label: text("Đã duyệt", "Approved") } as const;
    case "REJECTED":
      return { status: "HOLD", label: text("Đã từ chối", "Rejected") } as const;
    case "REVOKED":
      return { status: "HOLD", label: text("Đã thu hồi", "Revoked") } as const;
    case "HOLD":
      return { status: "HOLD", label: text("Đang HOLD", "On HOLD") } as const;
    case "PENDING":
      return { status: "PENDING", label: text("Chờ duyệt", "Pending approval") } as const;
    default:
      return { status: "PENDING", label: text("Chưa rõ trạng thái", "Unknown status") } as const;
  }
}
