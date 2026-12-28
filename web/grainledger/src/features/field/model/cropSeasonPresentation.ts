import type { PlotSeasonReference } from "@/api/procurement";
import type { StatusType } from "@/shared/ui/StatusBadge";

type TextFn = (vi: string, en: string) => string;

export type CropSeasonPhase = "ONGOING" | "UPCOMING" | "ENDED";

export type CropSeasonPhaseFilter = "ALL" | CropSeasonPhase;

export interface SeasonTimeline {
  phase: CropSeasonPhase;
  totalDays: number | null;
  elapsedDays: number | null;
  remainingDays: number | null;
  daysUntilStart: number | null;
  progressPercent: number;
}

const MS_PER_DAY = 86_400_000;

export function getTodayIsoInVietnam(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function parseIsoDateUtcMs(iso: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [year, month, day] = iso.split("-").map(Number);
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return ms;
}

export function computeSeasonTimeline(
  startsOn: string,
  endsOn: string,
  todayIso = getTodayIsoInVietnam(),
): SeasonTimeline {
  const startMs = parseIsoDateUtcMs(startsOn);
  const endMs = parseIsoDateUtcMs(endsOn);
  const todayMs = parseIsoDateUtcMs(todayIso);

  let phase: CropSeasonPhase;
  if (todayIso < startsOn) {
    phase = "UPCOMING";
  } else if (todayIso > endsOn) {
    phase = "ENDED";
  } else {
    phase = "ONGOING";
  }

  const totalDays =
    startMs !== null && endMs !== null && endMs >= startMs
      ? Math.round((endMs - startMs) / MS_PER_DAY) + 1
      : null;

  if (phase === "ONGOING") {
    if (totalDays !== null && startMs !== null && todayMs !== null) {
      const elapsedDays = Math.min(
        totalDays,
        Math.max(1, Math.round((todayMs - startMs) / MS_PER_DAY) + 1),
      );
      const remainingDays = Math.max(0, totalDays - elapsedDays);
      const progressPercent = Math.round((elapsedDays / totalDays) * 100);
      return {
        phase,
        totalDays,
        elapsedDays,
        remainingDays,
        daysUntilStart: null,
        progressPercent,
      };
    }
    return {
      phase,
      totalDays,
      elapsedDays: null,
      remainingDays: null,
      daysUntilStart: null,
      progressPercent: 0,
    };
  }

  if (phase === "UPCOMING") {
    const daysUntilStart =
      startMs !== null && todayMs !== null
        ? Math.max(1, Math.round((startMs - todayMs) / MS_PER_DAY))
        : null;
    return {
      phase,
      totalDays,
      elapsedDays: 0,
      remainingDays: totalDays,
      daysUntilStart,
      progressPercent: 0,
    };
  }

  return {
    phase,
    totalDays,
    elapsedDays: totalDays,
    remainingDays: 0,
    daysUntilStart: null,
    progressPercent: 100,
  };
}

export function cropSeasonPhaseMeta(
  phase: CropSeasonPhase,
  text: TextFn,
): { badge: StatusType; label: string } {
  switch (phase) {
    case "ONGOING":
      return {
        badge: "ACTIVE",
        label: text("Đang diễn ra", "Ongoing"),
      };
    case "UPCOMING":
      return {
        badge: "IN_PROGRESS",
        label: text("Sắp tới", "Upcoming"),
      };
    case "ENDED":
      return {
        badge: "CLOSED",
        label: text("Đã kết thúc", "Ended"),
      };
  }
}

export function formatSeasonTimingHint(
  timeline: SeasonTimeline,
  text: TextFn,
): string | null {
  switch (timeline.phase) {
    case "ONGOING":
      if (timeline.remainingDays === 0) {
        return text("Ngày cuối vụ", "Final day");
      }
      if (timeline.remainingDays !== null) {
        return text(
          `Còn ${timeline.remainingDays} ngày`,
          `${timeline.remainingDays} days left`,
        );
      }
      return null;
    case "UPCOMING":
      if (timeline.daysUntilStart !== null) {
        return text(
          `Bắt đầu sau ${timeline.daysUntilStart} ngày`,
          `Starts in ${timeline.daysUntilStart} days`,
        );
      }
      return null;
    case "ENDED":
      return text("Đã kết thúc", "Ended");
  }
}

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/gi, "d")
    .trim()
    .toLowerCase();
}

export function matchesPlotLinkQuery(
  link: Pick<
    PlotSeasonReference,
    | "plotCode"
    | "riceVariety"
    | "targetMarketName"
    | "targetMarketCode"
    | "commitmentNote"
  >,
  query: string,
): boolean {
  const term = normalizeSearchText(query);
  if (!term) return true;
  const fields = [
    link.plotCode,
    link.riceVariety,
    link.targetMarketName,
    link.targetMarketCode,
    link.commitmentNote,
  ];
  return fields.some(
    (field) =>
      typeof field === "string" && normalizeSearchText(field).includes(term),
  );
}
