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
  const receiptDate = procurementReceiptDate(receivedAt);
  if (line.harvestedOn && receiptDate && line.harvestedOn > receiptDate) {
    return "Ngày thu hoạch không thể sau ngày cân thu mua.";
  }

  const needsReview = requiresReview || Boolean(reportedDate && line.harvestedOn !== reportedDate);
  if ((needsReview && !line.preharvestReviewId) || ((needsReview || line.preharvestReviewId) && !line.harvestedOn)) {
    return "Cần kết quả sàng lọc đạt điều kiện và ngày thu hoạch thực tế.";
  }
}

export function procurementReceiptDate(receivedAt: string): string | undefined {
  const date = new Date(receivedAt);
  if (!Number.isNaN(date.getTime())) {
    return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(date);
  }
}

export function procurementScreeningRetryMessage(error: unknown): string | undefined {
  if (!(error instanceof ApiError) || error.status !== 409) return;
  switch (error.problem?.code) {
    case "PREHARVEST_REVIEW_STALE":
      return "Kết quả sàng lọc đã hết hiệu lực vì dữ liệu nguồn hoặc quy tắc đã thay đổi. Hãy kiểm tra lại điều kiện thu mua.";
    case "FARMER_HARVEST_DATE_DIFFERS":
    case "PREHARVEST_REVIEW_REQUIRED":
      return "Cần kết quả sàng lọc phù hợp với ngày thu hoạch thực tế. Hãy kiểm tra lại điều kiện thu mua.";
  }
}

export function isProcurementHarvestRejection(error: unknown): error is ApiError {
  if (!(error instanceof ApiError)) return false;
  if (procurementScreeningRetryMessage(error)) return true;
  return error.status === 400 && Object.keys(error.problem?.errors ?? {}).some((field) =>
    /^payload\.items(?:\[\d+\])?\.(?:harvestedOn|preharvestReviewId)$/.test(field),
  );
}
