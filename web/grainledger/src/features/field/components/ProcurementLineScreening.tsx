import { useEffect, useState } from "react";
import { ShieldCheck } from "@phosphor-icons/react";
import { Link } from "react-router-dom";
import {
  preharvestEndpoints,
  type PreharvestReviewDto,
} from "@/api/captureExtended";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { fieldPaths } from "../paths";
import {
  preharvestStatusBadge,
  preharvestStatusLabel,
} from "../model/preharvestStatus";

export function ProcurementLineScreening({
  plotSeasonId,
  harvestedOn,
  reportedHarvest,
  selectedReviewId,
  required = false,
  disabled = false,
  onSelectReview,
  onChangeHarvestedOn,
}: {
  plotSeasonId: string;
  harvestedOn: string;
  reportedHarvest?: string;
  selectedReviewId: string;
  required?: boolean;
  disabled?: boolean;
  onSelectReview: (review: PreharvestReviewDto | null) => void;
  onChangeHarvestedOn: (date: string) => void;
}) {
  const text = useWorkflowText();
  const [latest, setLatest] = useState<PreharvestReviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    preharvestEndpoints.getReviews(plotSeasonId)
      .then((response) => {
        if (active) setLatest(response?.items?.[0] ?? null);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Không thể tải kết quả sàng lọc.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [plotSeasonId]);

  useEffect(() => {
    if (loading || checking || !plotSeasonId) return;
    const eligible =
      latest?.status === "ELIGIBLE_FOR_SAMPLING" ? latest : null;
    if ((eligible?.id ?? "") !== selectedReviewId) {
      onSelectReview(eligible);
    }
  }, [latest, loading, checking, plotSeasonId, selectedReviewId, onSelectReview]);

  useEffect(() => {
    if (!reportedHarvest || harvestedOn || !plotSeasonId) return;
    onChangeHarvestedOn(reportedHarvest);
  }, [reportedHarvest, harvestedOn, plotSeasonId, onChangeHarvestedOn]);

  async function runQuickCheck() {
    if (!plotSeasonId || checking) return;
    setChecking(true);
    setLatest(null);
    onSelectReview(null);
    setError("");
    try {
      const result = await preharvestEndpoints.quickCheck({ plotSeasonId });
      if ("id" in result) {
        setLatest(result);
        onSelectReview(
          result.status === "ELIGIBLE_FOR_SAMPLING" ? result : null,
        );
      } else {
        setLatest(null);
        onSelectReview(null);
        setError(
          [result.status, ...(result.findings ?? [])]
            .filter(Boolean)
            .join(" · "),
        );
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : text(
              "Không thể kiểm tra điều kiện thu mua.",
              "Could not check purchase eligibility.",
            ),
      );
    } finally {
      setChecking(false);
    }
  }

  if (!plotSeasonId) return null;

  const calendarHref = `${fieldPaths.cropCalendar}?plotSeasonId=${encodeURIComponent(plotSeasonId)}`;
  const dateRequired = required || Boolean(selectedReviewId);

  return (
    <div className="space-y-2.5 rounded-lg border border-ink-tertiary/20 bg-surface-base p-3 text-xs dark:bg-surface-raised">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-ink-primary">
          <ShieldCheck
            size={15}
            weight="bold"
            className="text-accent-primary"
            aria-hidden="true"
          />
          {text("Sàng lọc trước thu mua & Ngày thu hoạch", "Preharvest screening & harvest date")}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={disabled || checking}
            onClick={() => void runQuickCheck()}
            className="rounded-full border border-accent-primary/35 bg-accent-primary/10 px-2.5 py-1 text-[11px] font-semibold text-accent-primary hover:bg-accent-primary/15 disabled:opacity-50"
          >
            {checking
              ? text("Đang kiểm tra…", "Checking…")
              : text("Kiểm tra điều kiện thu mua", "Check purchase eligibility")}
          </button>
          <Link
            to={calendarHref}
            className="text-[11px] font-semibold text-ink-secondary underline-offset-2 hover:underline"
          >
            {text("Mở lịch mùa vụ", "Open crop calendar")}
          </Link>
        </div>
      </div>

      {loading && (
        <GrainLoader
          size="sm"
          label={text("Đang tải kết quả sàng lọc gần nhất…", "Loading latest screening…")}
          className="py-2 text-ink-secondary"
        />
      )}
      {error && (
        <p role="alert" className="text-[11px] text-accent-danger">
          {error}
        </p>
      )}

      {!loading && !latest && (
        <p
          className={
            required
              ? "rounded-md border border-functional-stale-border bg-functional-stale-bg/60 px-2.5 py-1.5 text-[11px] text-accent-warning"
              : "text-[11px] text-ink-secondary"
          }
        >
          {required
            ? text(
                "Chưa có kết quả sàng lọc đạt điều kiện. Hãy bấm “Kiểm tra điều kiện thu mua” trước khi lập phiếu PRC.",
                "No screening result yet. Run “Check purchase eligibility” before registering this receipt.",
              )
            : text(
                "Chưa có kết quả sàng lọc nào được ghi nhận cho thửa–vụ này.",
                "No screening result has been recorded for this plot-season.",
              )}
        </p>
      )}

      {!loading && latest && (
        <div className="space-y-1 text-[11px]">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              status={preharvestStatusBadge(latest.status)}
              label={preharvestStatusLabel(latest.status, text)}
              size="sm"
            />
            <span className="font-mono text-ink-secondary">
              {text("Ngày đã sàng lọc:", "Screened harvest:")} {latest.harvestOn}
            </span>
            {latest.status === "ELIGIBLE_FOR_SAMPLING" && (
              <span className="font-mono text-accent-primary">
                #{latest.id.slice(0, 8)}
              </span>
            )}
          </div>
          {latest.status === "ELIGIBLE_FOR_SAMPLING" ? (
            <p className="text-ink-secondary">
              {text(
                "Đã tự động gắn mã sàng lọc vào dòng phiếu PRC. Khi lưu, máy chủ sẽ kiểm tra lại theo ngày thu hoạch thực tế và quy tắc hiện hành.",
                "Linked automatically to this PRC line. The server will reassess the actual harvest date and current rules on save.",
              )}
            </p>
          ) : (
            <p className="text-accent-warning">
              {text(
                "Thửa–vụ cần kiểm tra lại điều kiện thu mua trước khi thu mua.",
                "This plot-season needs a new eligibility check before procurement.",
              )}
            </p>
          )}
          {latest.findings?.length > 0 &&
            latest.status !== "ELIGIBLE_FOR_SAMPLING" && (
              <ul className="list-disc space-y-0.5 pl-4 text-ink-secondary">
                {latest.findings.map((finding, idx) => (
                  <li key={idx}>{finding}</li>
                ))}
              </ul>
            )}
          {harvestedOn && harvestedOn !== latest.harvestOn && (
            <p className="text-accent-warning">
              {text(
                `Ngày thu hoạch thực tế (${harvestedOn}) khác ngày đã sàng lọc (${latest.harvestOn}); máy chủ sẽ đánh giá lại khi lưu.`,
                `Actual harvest date (${harvestedOn}) differs from screened date (${latest.harvestOn}); the server will reassess on save.`,
              )}
            </p>
          )}
        </div>
      )}

      {reportedHarvest && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-ink-tertiary/15 bg-surface-raised/60 px-2.5 py-1.5 text-[11px] text-ink-secondary">
          <span>
            {text(
              `Nông hộ đã khai ngày thu hoạch: ${reportedHarvest}. Phiếu phải dùng ngày này. Nếu ngày thực tế khác, hãy yêu cầu nông hộ cập nhật lịch mùa vụ.`,
              `Farmer reported harvest on ${reportedHarvest}. The receipt must use this date. Ask the farmer to update the crop calendar if the actual date differs.`,
            )}
          </span>
          {harvestedOn !== reportedHarvest && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChangeHarvestedOn(reportedHarvest)}
              className="font-semibold text-accent-primary hover:underline"
            >
              {text("Dùng ngày nông hộ đã khai", "Use reported date")}
            </button>
          )}
        </div>
      )}

      <label className="block space-y-1">
        <span className="block font-semibold text-ink-secondary">
          {text("Ngày thu hoạch thực tế", "Actual harvest date")}
          {dateRequired ? " *" : ""}
        </span>
        <input
          type="date"
          required={dateRequired}
          readOnly={Boolean(reportedHarvest)}
          disabled={disabled}
          value={harvestedOn}
          onChange={(e) => onChangeHarvestedOn(e.target.value)}
          className="h-9 w-full max-w-xs rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 text-xs text-ink-primary dark:bg-surface-overlay"
        />
        <span className="block text-[11px] text-ink-tertiary">
          {text(
            "Ghi nhận riêng ngày thu hoạch thực tế khi giao lúa để đối chiếu PHI.",
            "Record the actual harvest date separately from the screened planned date.",
          )}
        </span>
      </label>
    </div>
  );
}
