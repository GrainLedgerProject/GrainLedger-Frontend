import type { StatusType } from "@/shared/ui/StatusBadge";

type TextFn = (vi: string, en: string) => string;

export type CropCalendarStatusFilter =
  | "ALL"
  | "NEEDS_ATTENTION"
  | "GROWING"
  | "HARVEST"
  | "PURCHASED";

export function cropCalendarStatusMeta(
  status: string,
  text: TextFn,
): { badge: StatusType; label: string } {
  switch (status.toUpperCase()) {
    case "PURCHASED":
      return {
        badge: "BALANCED",
        label: text("Đã thu mua", "Purchased"),
      };
    case "HARVESTED_REPORTED":
      return {
        badge: "COMPLIANT",
        label: text("Đã báo thu hoạch", "Harvest reported"),
      };
    case "HARVEST_PLANNED":
      return {
        badge: "ACTIVE",
        label: text("Đã có lịch thu hoạch", "Harvest planned"),
      };
    case "GROWING":
      return {
        badge: "IN_PROGRESS",
        label: text("Đang canh tác", "Growing"),
      };
    case "ACTIVE":
      return {
        badge: "IN_PROGRESS",
        label: text("Đang hoạt động", "Active"),
      };
    case "NOT_STARTED":
      return {
        badge: "PENDING",
        label: text("Chưa gieo sạ", "Not started"),
      };
    default:
      return {
        badge: "PENDING",
        label: status,
      };
  }
}

export function cropCalendarAttentionMeta(
  attention: string,
  text: TextFn,
): { tone: "danger" | "warning"; label: string; hint: string | null } {
  switch (attention.toUpperCase()) {
    case "APPOINTMENT_BEFORE_HARVEST":
      return {
        tone: "danger",
        label: text(
          "Hẹn thu mua trước thu hoạch",
          "Appointment before harvest",
        ),
        hint: text(
          "Ngày hẹn thu mua đang sớm hơn ngày nông hộ báo thu hoạch.",
          "Planned procurement date is earlier than farmer-reported harvest.",
        ),
      };
    case "HARVEST_DATE_MISSING":
      return {
        tone: "warning",
        label: text("Chưa có ngày thu hoạch", "Harvest date missing"),
        hint: text(
          "Chưa ghi nhận ngày dự kiến hoặc ngày đã thu hoạch.",
          "No planned or reported harvest date recorded yet.",
        ),
      };
    case "SCREENING_NOT_RECORDED":
      return {
        tone: "warning",
        label: text(
          "Chưa sàng lọc trước thu mua",
          "Screening not recorded",
        ),
        hint: text(
          "Cần chạy kiểm tra điều kiện thu mua trước khi nhận lúa.",
          "Run purchase eligibility screening before receiving.",
        ),
      };
    default:
      return {
        tone: "warning",
        label: attention,
        hint: null,
      };
  }
}

export function matchesCropCalendarFilter(
  item: { status: string; attention?: string | null },
  filter: CropCalendarStatusFilter,
): boolean {
  const upper = item.status.toUpperCase();
  switch (filter) {
    case "ALL":
      return true;
    case "NEEDS_ATTENTION":
      return Boolean(item.attention);
    case "GROWING":
      return (
        upper === "GROWING" || upper === "NOT_STARTED" || upper === "ACTIVE"
      );
    case "HARVEST":
      return upper === "HARVEST_PLANNED" || upper === "HARVESTED_REPORTED";
    case "PURCHASED":
      return upper === "PURCHASED";
    default:
      return true;
  }
}
