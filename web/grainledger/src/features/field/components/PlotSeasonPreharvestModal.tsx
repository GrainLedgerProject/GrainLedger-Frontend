import { useId, useState } from "react";
import { ShieldCheck } from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useInRouterContext } from "react-router-dom";
import {
  preharvestEndpoints,
  type PreharvestReviewDto,
} from "@/api/captureExtended";
import type { PlotSeasonReference } from "@/api/procurement";
import {
  RecordDialog,
  RecordEmpty,
  RecordFeedback,
} from "@/shared/ui/RecordWorkspace";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { MarketFlag } from "@/shared/ui/MarketFlag";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import {
  preharvestStatusBadge,
  preharvestStatusLabel,
} from "../model/preharvestStatus";
import { fieldPaths } from "../paths";

export function PlotSeasonPreharvestModal({
  link,
  seasonName,
  canCheck,
  onClose,
}: {
  link: PlotSeasonReference;
  seasonName?: string;
  canCheck: boolean;
  onClose: () => void;
}) {
  const text = useWorkflowText();
  const inRouter = useInRouterContext();
  const titleId = useId();
  const cache = useQueryClient();
  const [latestResult, setLatestResult] = useState<
    PreharvestReviewDto | { status: string; findings: string[] } | null
  >(null);

  const reviews = useQuery({
    queryKey: ["preharvest-reviews-modal", link.id],
    queryFn: () => preharvestEndpoints.getReviews(link.id),
  });

  const checkMutation = useMutation({
    mutationFn: () => preharvestEndpoints.quickCheck({ plotSeasonId: link.id }),
    onSuccess: async (res) => {
      setLatestResult(res);
      await Promise.all([
        cache.invalidateQueries({
          queryKey: ["preharvest-reviews-modal", link.id],
        }),
        cache.invalidateQueries({ queryKey: ["preharvest-reviews"] }),
      ]);
    },
  });

  const marketLabel =
    link.targetMarketName ||
    link.targetMarketCode ||
    text("Chưa gán thị trường mục tiêu", "No target market assigned");
  const fullScreenHref = `${fieldPaths.preharvest}?plotSeasonId=${encodeURIComponent(link.id)}`;

  const latestReview =
    latestResult && "id" in latestResult ? latestResult : null;

  return (
    <RecordDialog
      title={text("Kiểm tra điều kiện thu mua", "Check purchase eligibility")}
      titleId={titleId}
      subtitle={[link.plotCode, seasonName ?? link.seasonName, link.riceVariety]
        .filter(Boolean)
        .join(" · ")}
      icon={<ShieldCheck size={22} />}
      onClose={onClose}
      wide
      dismissOnBackdrop
    >
      <div className="space-y-4 text-xs">
        <dl className="record-details grid-cols-1 sm:grid-cols-3">
          <div>
            <dt>{text("Thửa ruộng", "Plot")}</dt>
            <dd className="font-mono font-bold text-ink-primary">
              {link.plotCode}
            </dd>
          </div>
          <div>
            <dt>{text("Thị trường dự kiến", "Target market")}</dt>
            <dd>
              {link.targetMarketName || link.targetMarketCode ? (
                <span className="inline-flex items-center gap-1.5">
                  <MarketFlag
                    code={link.targetMarketCode}
                    name={link.targetMarketName}
                    size="sm"
                  />
                  <span>{marketLabel}</span>
                </span>
              ) : (
                marketLabel
              )}
            </dd>
          </div>
          <div>
            <dt>{text("Giống lúa", "Rice variety")}</dt>
            <dd>{link.riceVariety || "—"}</dd>
          </div>
        </dl>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent-primary/25 bg-accent-primary/5 p-3.5">
          <p className="min-w-0 flex-1 text-ink-secondary">
            {text(
              "Hệ thống tự động dùng dữ liệu đã lưu về thị trường dự kiến, lịch mùa vụ, khai báo phun thuốc và quy tắc sử dụng. Không cần nhập lại; kết quả này không thay thế kiểm nghiệm lab/MRL.",
              "Uses saved target market, crop calendar, recorded spray declarations and use rules automatically. No re-entry required; this does not replace lab/MRL testing.",
            )}
          </p>
          {canCheck && (
            <button
              type="button"
              disabled={checkMutation.isPending}
              onClick={() => checkMutation.mutate()}
              className="record-button record-primary shrink-0 rounded-full"
            >
              <ShieldCheck size={16} weight="bold" aria-hidden="true" />
              <span>
                {checkMutation.isPending
                  ? text("Đang kiểm tra…", "Checking…")
                  : text(
                      "Kiểm tra điều kiện thu mua",
                      "Check purchase eligibility",
                    )}
              </span>
            </button>
          )}
        </div>

        <Feedback
          error={checkMutation.error}
          pending={checkMutation.isPending}
        />

        {latestResult && (
          <section
            role="status"
            className="space-y-2 rounded-xl border border-ink-tertiary/20 bg-surface-base p-4 dark:bg-surface-raised"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <StatusBadge
                  status={preharvestStatusBadge(latestResult.status)}
                  label={preharvestStatusLabel(latestResult.status, text)}
                  size="sm"
                />
                {/* <span className="font-mono text-[11px] text-ink-tertiary">
                  {latestResult.status}
                </span> */}
              </div>
              {latestReview && (
                <span className="font-mono text-[11px] text-ink-secondary">
                  {text("Thu hoạch:", "Harvest:")} {latestReview.harvestOn}
                </span>
              )}
            </div>
            {latestReview?.reason && (
              <p className="font-medium text-ink-primary">
                {latestReview.reason}
              </p>
            )}
            {latestReview?.harvestDateSource && (
              <p className="text-[11px] text-ink-secondary">
                {text("Nguồn ngày thu hoạch:", "Harvest date source:")}{" "}
                {latestReview.harvestDateSource}
              </p>
            )}
            {latestResult.findings.length > 0 && (
              <ul className="list-disc space-y-1 pl-4 text-ink-secondary">
                {latestResult.findings.map((finding, idx) => (
                  <li key={idx}>{finding}</li>
                ))}
              </ul>
            )}
          </section>
        )}

        <section className="space-y-2">
          <h3 className="font-display text-sm font-bold text-ink-primary">
            {text("Lịch sử sàng lọc thửa–vụ", "Screening history")}
          </h3>
          <RecordFeedback
            error={reviews.error}
            pending={reviews.isPending}
            label={text(
              "Đang tải lịch sử sàng lọc…",
              "Loading screening history…",
            )}
          />
          {reviews.data &&
            (reviews.data.items.length === 0 ? (
              <RecordEmpty icon={<ShieldCheck size={32} />}>
                {text(
                  "Chưa có kết quả sàng lọc nào cho thửa–vụ này.",
                  "No screening reviews recorded yet for this plot-season.",
                )}
              </RecordEmpty>
            ) : (
              <ul className="space-y-2">
                {reviews.data.items.map((review) => (
                  <li
                    key={review.id}
                    className="space-y-1 rounded-xl border border-ink-tertiary/15 bg-surface-base p-3 dark:bg-surface-overlay/20"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StatusBadge
                        status={preharvestStatusBadge(review.status)}
                        label={preharvestStatusLabel(review.status, text)}
                        size="sm"
                      />
                      <span className="font-mono text-[11px] text-ink-secondary">
                        {review.harvestOn} ·{" "}
                        {new Date(review.reviewedAt).toLocaleString()}
                      </span>
                    </div>
                    {review.reason && (
                      <p className="text-ink-primary">{review.reason}</p>
                    )}
                    {review.findings.length > 0 && (
                      <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-ink-secondary">
                        {review.findings.map((finding, idx) => (
                          <li key={idx}>{finding}</li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            ))}
        </section>
      </div>

      <footer className="record-form-footer justify-between">
        {inRouter ? (
          <Link className="record-button rounded-full" to={fullScreenHref}>
            {text("Mở màn hình sàng lọc & quy tắc", "Open screening & rules")}
          </Link>
        ) : (
          <a className="record-button rounded-full" href={fullScreenHref}>
            {text("Mở màn hình sàng lọc & quy tắc", "Open screening & rules")}
          </a>
        )}
        <button type="button" className="record-button" onClick={onClose}>
          {text("Đóng", "Close")}
        </button>
      </footer>
    </RecordDialog>
  );
}
