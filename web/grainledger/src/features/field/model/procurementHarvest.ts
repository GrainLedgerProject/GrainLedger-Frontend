import { ApiError } from "@/api/client";
import { cropCalendarEndpoints } from "@/api/captureExtended";

interface HarvestLine {
  plotSeasonId: string;
  harvestedOn?: string | null;
  preharvestReviewId?: string | null;
}

export async function loadReportedHarvestDates(plotSeasonIds: readonly string[], signal?: AbortSignal) {
  const dates = await Promise.all(plotSeasonIds.map(async (id) => {
    const calendar = await cropCalendarEndpoints.getPlotSeasonCalendar(id, signal);
    const reported = calendar.milestones
      ?.filter((milestone) => milestone.kind === "HARVEST_REPORTED")
      .reduce<typeof calendar.milestones[number] | undefined>(
        (latest, milestone) => !latest || milestone.revision > latest.revision ? milestone : latest,
        undefined,
      );
    return [id, reported?.date ?? ""] as const;
  }));
  return Object.fromEntries(dates);
}

export function procurementHarvestIssue(
  line: HarvestLine,
  reportedDate: string | undefined,
  requiresReview: boolean,
  receivedAt: string,
) {
  if (reportedDate && line.harvestedOn !== reportedDate) {
    return `Ngày thu hoạch phải khớp ngày nông hộ đã khai (${reportedDate}). Nếu ngày thực tế khác, hãy yêu cầu nông hộ cập nhật lịch mùa vụ.`;
  }
  if ((requiresReview && !line.preharvestReviewId) || ((requiresReview || line.preharvestReviewId) && !line.harvestedOn)) {
    return "Cần kết quả sàng lọc đạt điều kiện và ngày thu hoạch thực tế.";
  }
  if (line.harvestedOn) {
    const dateOfReceipt = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(receivedAt));
    if (line.harvestedOn > dateOfReceipt) return "Ngày thu hoạch không thể sau ngày cân thu mua.";
  }
}

export function isProcurementHarvestRejection(error: unknown): error is ApiError {
  if (!(error instanceof ApiError)) return false;
  if (error.status === 409) {
    return ["FARMER_HARVEST_DATE_DIFFERS", "PREHARVEST_REVIEW_REQUIRED", "PREHARVEST_REVIEW_STALE"]
      .includes(error.problem?.code ?? "");
  }
  return error.status === 400 && Object.keys(error.problem?.errors ?? {}).some((field) =>
    /^payload\.items(?:\[\d+\])?\.(?:harvestedOn|preharvestReviewId)$/.test(field),
  );
}
