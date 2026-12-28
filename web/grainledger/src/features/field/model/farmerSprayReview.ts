import type { StatusType } from "@/shared/ui/StatusBadge";

export interface ParsedSprayIngredient {
  substanceId: string;
  labelConcentration: string | null;
  labelConcentrationUnit: string | null;
}

export interface ParsedSprayItem {
  productName: string | null;
  appliedAmount: string | null;
  appliedUnit: string | null;
  ingredients: ParsedSprayIngredient[];
}

export interface ParsedFarmerSprayPayload {
  assignmentId: string | null;
  appliedOn: string | null;
  treatedAreaHa: string | null;
  evidenceRef: string | null;
  noSpraysConfirmed: boolean;
  items: ParsedSprayItem[];
}

type TextFn = (vi: string, en: string) => string;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function readString(
  record: Record<string, unknown>,
  ...keys: string[]
): string | null {
  for (const key of keys) {
    const val = record[key];
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (trimmed) return trimmed;
    } else if (typeof val === "number" && Number.isFinite(val)) {
      return String(val);
    }
  }
  return null;
}

function readBoolean(
  record: Record<string, unknown>,
  ...keys: string[]
): boolean {
  for (const key of keys) {
    const val = record[key];
    if (typeof val === "boolean") return val;
  }
  return false;
}

function parseIngredient(raw: unknown): ParsedSprayIngredient | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const substanceId = readString(rec, "substanceId", "SubstanceId");
  if (!substanceId) return null;
  return {
    substanceId,
    labelConcentration: readString(
      rec,
      "labelConcentration",
      "LabelConcentration",
    ),
    labelConcentrationUnit: readString(
      rec,
      "labelConcentrationUnit",
      "LabelConcentrationUnit",
    ),
  };
}

function parseItem(raw: unknown): ParsedSprayItem | null {
  const rec = asRecord(raw);
  if (!rec) return null;

  const rawIngredients = rec.ingredients ?? rec.Ingredients;
  const parsedIngredients = Array.isArray(rawIngredients)
    ? rawIngredients
        .map(parseIngredient)
        .filter((ing): ing is ParsedSprayIngredient => ing !== null)
    : [];

  if (parsedIngredients.length === 0) {
    const legacySubstanceId = readString(rec, "substanceId", "SubstanceId");
    if (legacySubstanceId) {
      parsedIngredients.push({
        substanceId: legacySubstanceId,
        labelConcentration: readString(
          rec,
          "labelConcentration",
          "LabelConcentration",
        ),
        labelConcentrationUnit: readString(
          rec,
          "labelConcentrationUnit",
          "LabelConcentrationUnit",
        ),
      });
    }
  }

  return {
    productName: readString(rec, "productName", "ProductName"),
    appliedAmount: readString(rec, "appliedAmount", "AppliedAmount"),
    appliedUnit: readString(rec, "appliedUnit", "AppliedUnit"),
    ingredients: parsedIngredients,
  };
}

export function parseFarmerSprayPayload(
  raw: string,
): ParsedFarmerSprayPayload | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    const rec = asRecord(parsed);
    if (!rec) return null;

    const rawItems = rec.items ?? rec.Items;
    const items = Array.isArray(rawItems)
      ? rawItems
          .map(parseItem)
          .filter((item): item is ParsedSprayItem => item !== null)
      : [];

    return {
      assignmentId: readString(rec, "assignmentId", "AssignmentId"),
      appliedOn: readString(rec, "appliedOn", "AppliedOn"),
      treatedAreaHa: readString(rec, "treatedAreaHa", "TreatedAreaHa"),
      evidenceRef: readString(rec, "evidenceRef", "EvidenceRef"),
      noSpraysConfirmed: readBoolean(
        rec,
        "noSpraysConfirmed",
        "NoSpraysConfirmed",
      ),
      items,
    };
  } catch {
    return null;
  }
}

export function prettyPrintJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export function reviewStatusMeta(
  status: string,
  text: TextFn,
): { badge: StatusType; label: string } {
  switch (status.toUpperCase()) {
    case "SUBMITTED":
      return {
        badge: "IN_PROGRESS",
        label: text("Chờ duyệt", "Pending review"),
      };
    case "ACCEPTED":
      return {
        badge: "BALANCED",
        label: text("Đã chấp nhận", "Accepted"),
      };
    case "RECORDED":
      return {
        badge: "BALANCED",
        label: text("Đã ghi nhận", "Recorded"),
      };
    case "NEEDS_INFORMATION":
      return {
        badge: "STALE",
        label: text("Cần bổ sung", "Needs information"),
      };
    case "REJECTED":
      return {
        badge: "REJECTED",
        label: text("Đã từ chối", "Rejected"),
      };
    case "WITHDRAWN":
      return {
        badge: "REJECTED",
        label: text("Nông hộ đã rút", "Withdrawn"),
      };
    case "DRAFT":
      return {
        badge: "PENDING",
        label: text("Bản nháp", "Draft"),
      };
    default:
      return {
        badge: "PENDING",
        label: status,
      };
  }
}

export function reviewActionLabel(action: string, text: TextFn): string {
  switch (action.toUpperCase()) {
    case "ACCEPT_NEW":
      return text(
        "Chấp nhận & tạo khai báo mới",
        "Accept & create official declaration",
      );
    case "LINK_EXISTING":
      return text(
        "Liên kết với khai báo đã có",
        "Link to existing declaration",
      );
    case "NEEDS_INFORMATION":
      return text(
        "Yêu cầu bổ sung thông tin",
        "Request more information",
      );
    case "REJECTED":
      return text("Từ chối tờ khai", "Reject submission");
    case "SUBMITTED":
      return text("Nông hộ gửi duyệt", "Farmer submitted");
    case "RECORDED":
      return text("Nông hộ ghi nhận trực tiếp", "Farmer recorded directly");
    case "WITHDRAWN":
      return text("Nông hộ rút tờ khai", "Farmer withdrew");
    default:
      return action;
  }
}

export function formatSprayDate(
  dateStr?: string | null,
  locale = "vi-VN",
): string {
  if (!dateStr) return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (match) {
    const [, year, month, day] = match;
    if (locale.startsWith("vi")) {
      return `${day}/${month}/${year}`;
    }
    const d = new Date(Number(year), Number(month) - 1, Number(day));
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString(locale, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    }
  }
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString(locale);
}

export function formatDateTime(
  isoStr?: string | null,
  locale = "vi-VN",
): string {
  if (!isoStr) return "—";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return d.toLocaleString(locale, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function summarizeSprayPayload(
  payload: ParsedFarmerSprayPayload | null,
  text: TextFn,
): string {
  if (!payload) {
    return text("Không đọc được nội dung tờ khai", "Unreadable declaration payload");
  }
  if (payload.noSpraysConfirmed) {
    return text("Xác nhận không phun thuốc", "No spraying declared");
  }
  if (payload.items.length === 0) {
    return text("Chưa ghi sản phẩm", "No products listed");
  }
  return payload.items
    .map((item) => {
      const name =
        item.productName || text("Sản phẩm chưa rõ tên", "Unnamed product");
      const amount = item.appliedAmount
        ? `${item.appliedAmount} ${item.appliedUnit ?? ""}`.trim()
        : text("chưa ghi lượng", "no amount");
      return `${name} (${amount})`;
    })
    .join(", ");
}
