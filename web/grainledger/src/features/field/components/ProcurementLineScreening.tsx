import { useEffect, useRef, useState } from "react";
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
  confirmation,
  maxHarvestDate,
  allowSavedReview = true,
  required = false,
  disabled = false,
  onSelectReview,
  onChangeHarvestedOn,
  onChangeConfirmation,
}: {
  plotSeasonId: string;
  harvestedOn: string;
  reportedHarvest?: string;
  selectedReviewId: string;
  confirmation: string;
  maxHarvestDate?: string;
  allowSavedReview?: boolean;
  required?: boolean;
  disabled?: boolean;
  onSelectReview: (review: PreharvestReviewDto | null) => void;
  onChangeHarvestedOn: (date: string) => void;
  onChangeConfirmation: (value: string) => void;
}) {
  const text = useWorkflowText();
  const [saved, setSaved] = useState<PreharvestReviewDto | null>(null);
  const [result, setResult] = useState<Awaited<ReturnType<typeof preharvestEndpoints.quickCheck>> | null>(null);
  const [mayReuseSaved, setMayReuseSaved] = useState(true);
  const [loading, setLoading] = useState(allowSavedReview);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const initializedDate = useRef(false);
  const request = useRef<AbortController | null>(null);
  const differs = Boolean(reportedHarvest && harvestedOn && harvestedOn !== reportedHarvest);
  const dateAfterReceipt = Boolean(maxHarvestDate && harvestedOn > maxHarvestDate);
  const latest: {
    status: string;
    findings: string[];
    id?: string;
    harvestOn?: string;
  } | null = result ?? (allowSavedReview && mayReuseSaved ? saved : null);
  const linkedReviewId = !dateAfterReceipt && latest?.status === "ELIGIBLE_FOR_SAMPLING" &&
    latest.id === selectedReviewId && latest.harvestOn === harvestedOn ? selectedReviewId : "";
  const promptForScreening = required || differs || !mayReuseSaved;
  const dateRequired = required || Boolean(reportedHarvest || selectedReviewId);
  const calendarHref = `${fieldPaths.cropCalendar}?plotSeasonId=${encodeURIComponent(plotSeasonId)}`;
  const canCheck = Boolean(
    plotSeasonId && harvestedOn && !dateAfterReceipt && (!differs || confirmation.trim()),
  );

  useEffect(() => {
    if (!allowSavedReview) return;
    let active = true;
    preharvestEndpoints.getReviews(plotSeasonId)
      .then((response) => {
        if (active) setSaved(response?.items?.[0] ?? null);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Không thể tải kết quả sàng lọc.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [allowSavedReview, plotSeasonId]);

  useEffect(() => {
    if (initializedDate.current || reportedHarvest === undefined) return;
    initializedDate.current = true;
    if (reportedHarvest && !harvestedOn) onChangeHarvestedOn(reportedHarvest);
  }, [reportedHarvest, harvestedOn, onChangeHarvestedOn]);

  useEffect(() => {
    if (!allowSavedReview || !mayReuseSaved || reportedHarvest === undefined || differs ||
        dateAfterReceipt || !saved?.id || saved.status !== "ELIGIBLE_FOR_SAMPLING" ||
        saved.harvestOn !== harvestedOn || saved.id === selectedReviewId) return;
    onSelectReview(saved);
  }, [allowSavedReview, mayReuseSaved, reportedHarvest, differs, dateAfterReceipt, saved, harvestedOn, selectedReviewId, onSelectReview]);

  useEffect(() => () => request.current?.abort(), [plotSeasonId, harvestedOn, confirmation, reportedHarvest]);

  function invalidateReview() {
    initializedDate.current = true;
    request.current?.abort();
    setMayReuseSaved(false);
    setResult(null);
    setError("");
    onSelectReview(null);
  }

  async function runQuickCheck() {
    if (!canCheck || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setChecking(true);
    setMayReuseSaved(false);
    setResult(null);
    onSelectReview(null);
    setError("");
    try {
      const response = await preharvestEndpoints.quickCheck({
        plotSeasonId,
        harvestOn: harvestedOn,
        ...(differs ? { reason: confirmation.trim() } : {}),
      }, controller.signal);
      if (controller.signal.aborted) return;
      setResult(response);
      if ("id" in response && response.id && response.status === "ELIGIBLE_FOR_SAMPLING" &&
          response.harvestOn === harvestedOn) {
        onSelectReview(response);
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(cause instanceof Error ? cause.message : text(
          "Không thể kiểm tra điều kiện thu mua.", "Could not check purchase eligibility.",
        ));
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setChecking(false);
      }
    }
  }

  if (!plotSeasonId) return null;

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
            disabled={disabled || checking || !canCheck}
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

      {!loading && !checking && !latest && (
        <p
          className={
            promptForScreening
              ? "rounded-md border border-functional-stale-border bg-functional-stale-bg/60 px-2.5 py-1.5 text-[11px] text-accent-warning"
              : "text-[11px] text-ink-secondary"
          }
        >
          {promptForScreening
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

      {latest && (
        <div className="space-y-1 text-[11px]">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              status={preharvestStatusBadge(latest.status)}
              label={preharvestStatusLabel(latest.status, text)}
              size="sm"
            />
            {latest.harvestOn && (
              <span className="font-mono text-ink-secondary">
                {text("Ngày đã sàng lọc", "Screened harvest")} {latest.harvestOn}
              </span>
            )}
            {linkedReviewId && <span className="font-mono text-accent-primary">#{linkedReviewId.slice(0, 8)}</span>}
          </div>
          {linkedReviewId ? (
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
          {latest.findings?.length > 0 && (
              <ul className="list-disc space-y-0.5 pl-4 text-ink-secondary">
                {latest.findings.map((finding, idx) => (
                  <li key={idx}>{finding}</li>
                ))}
              </ul>
            )}
        </div>
      )}

      {reportedHarvest && (
        <p className="text-[11px] text-ink-secondary">
          {text("Ngày thu hoạch nông hộ đã khai", "Farmer-reported harvest date")} · {reportedHarvest}
        </p>
      )}

      <label className="block space-y-1">
        <span className="block font-semibold text-ink-secondary">
          {text("Ngày thu hoạch thực tế", "Actual harvest date")}
          {dateRequired ? " *" : ""}
        </span>
        <input
          type="date"
          required={dateRequired}
          max={maxHarvestDate}
          disabled={disabled || checking}
          value={harvestedOn}
          onChange={(e) => {
            invalidateReview();
            onChangeHarvestedOn(e.target.value);
          }}
          className="h-9 w-full max-w-xs rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 text-xs text-ink-primary dark:bg-surface-overlay"
        />
      </label>
      {dateAfterReceipt && (
        <p role="alert" className="text-accent-danger">
          {text("Ngày thu hoạch không thể sau ngày cân thu mua.", "Harvest cannot be after the receipt date.")}
        </p>
      )}
      {differs && (
        <label className="block space-y-1">
          <span className="block font-semibold text-ink-secondary">
            {text("Xác nhận ngày thu hoạch thực tế khác ngày Farmer khai", "Confirm the actual harvest date differs from the farmer's report")} *
          </span>
          <textarea
            required
            disabled={disabled || checking}
            rows={2}
            value={confirmation}
            onChange={(event) => {
              invalidateReview();
              onChangeConfirmation(event.target.value);
            }}
            className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base p-2 dark:bg-surface-overlay"
          />
        </label>
      )}
    </div>
  );
}
