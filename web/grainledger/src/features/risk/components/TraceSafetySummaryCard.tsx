import { Flask, LockSimple, SprayBottle } from "@phosphor-icons/react";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import type { TraceSafetySummaryState } from "../hooks/useTraceSafetySummary";

export function TraceSafetySummaryCard({
  safety,
}: {
  safety: TraceSafetySummaryState;
}) {
  const text = useWorkflowText();
  const { spray, evidence } = safety;

  const hasMore = spray.hasMore || evidence.hasMore;
  const hasErrors = spray.errorCount > 0 || evidence.errorCount > 0;

  return (
    <section
      aria-label={text("Canh tác & An toàn", "Cultivation & Safety")}
      className="rounded-2xl border border-ink-tertiary/20 bg-surface-base p-4 shadow-xs dark:bg-surface-raised space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-tertiary/15 pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <SprayBottle
            size={17}
            weight="bold"
            className="text-accent-primary"
            aria-hidden="true"
          />
          <h3 className="font-display text-sm font-bold text-ink-primary">
            {text("Canh tác & An toàn", "Cultivation & Safety")}
          </h3>
          {safety.isLoading && (
            <StatusBadge
              status="IN_PROGRESS"
              size="sm"
              label={text("Đang đọc hồ sơ...", "Reading records...")}
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {safety.isLoading && (
            <button
              type="button"
              onClick={safety.stopLoading}
              className="rounded-full border border-ink-tertiary/25 bg-surface-raised px-3 py-1 text-[11px] font-semibold text-ink-primary hover:bg-surface-overlay"
            >
              {text("Dừng", "Stop")}
            </button>
          )}
          {!safety.isLoading && (hasMore || safety.stopped) && (
            <button
              type="button"
              onClick={safety.loadMore}
              className="rounded-full border border-accent-primary/40 bg-accent-primary/10 px-3 py-1 text-[11px] font-semibold text-accent-primary hover:bg-accent-primary/15"
            >
              {text("Tải thêm hồ sơ", "Load more records")}
            </button>
          )}
          {!safety.isLoading && hasErrors && (
            <button
              type="button"
              onClick={safety.retry}
              className="rounded-full border border-functional-rejected-border bg-functional-rejected-bg/40 px-3 py-1 text-[11px] font-semibold text-accent-danger hover:bg-functional-rejected-bg/70"
            >
              {text("Thử lại", "Retry")}
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2 text-xs">
        {/* Declared Spray Summary */}
        <div className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink-primary">
              <SprayBottle size={14} className="text-accent-primary" aria-hidden="true" />
              <span>{text("Khai báo phun thuốc", "Spray declarations")}</span>
            </span>
            {spray.canRead && spray.targetCount > 0 && (
              <span className="font-mono font-semibold text-ink-primary">
                {spray.isComplete
                  ? text(
                      `Tổng số: ${spray.declarationCount}`,
                      `Total: ${spray.declarationCount}`,
                    )
                  : text(
                      `Đã đọc: ${spray.declarationCount} (${spray.processedTargets}/${spray.targetCount} ruộng–vụ)`,
                      `Loaded: ${spray.declarationCount} (${spray.processedTargets}/${spray.targetCount} plot-seasons)`,
                    )}
              </span>
            )}
          </div>

          {!spray.canRead ? (
            <p className="flex items-center gap-1.5 text-ink-secondary">
              <LockSimple size={13} aria-hidden="true" />
              <span>
                {text(
                  "Thiếu quyền đọc khai báo phun thuốc (farms.read).",
                  "Missing permission to read spray declarations (farms.read).",
                )}
              </span>
            </p>
          ) : spray.targetCount === 0 ? (
            <p className="text-ink-secondary">
              {text(
                "Chưa có ruộng–vụ xác định để đọc khai báo phun.",
                "No identified plot-seasons to read spray declarations.",
              )}
            </p>
          ) : (
            <div className="space-y-1.5">
              {(spray.hasMore ||
                spray.forbiddenCount > 0 ||
                spray.errorCount > 0 ||
                safety.stopped) && (
                <p className="text-[11px] text-accent-warning">
                  {[
                    spray.hasMore
                      ? text("Còn phạm vi/trang chưa tải", "More targets/pages remaining")
                      : null,
                    safety.stopped ? text("Đã dừng tải", "Loading stopped") : null,
                    spray.forbiddenCount > 0
                      ? text(
                          `${spray.forbiddenCount} mục bị từ chối quyền (403)`,
                          `${spray.forbiddenCount} permission denied (403)`,
                        )
                      : null,
                    spray.errorCount > 0
                      ? text(
                          `${spray.errorCount} mục lỗi tải`,
                          `${spray.errorCount} failed to load`,
                        )
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}

              {spray.declarationCount === 0 && !safety.isLoading ? (
                <p className="text-ink-secondary">
                  {text(
                    "Chưa có khai báo phun thuốc trong phạm vi đã đọc.",
                    "No spray declarations in the loaded scope.",
                  )}
                </p>
              ) : spray.topSubstances.length > 0 ? (
                <div className="space-y-1">
                  <p className="text-[11px] font-medium text-ink-secondary">
                    {text(
                      "Hoạt chất kê khai từ bản khai đã đọc (độc lập với kết quả đo Lab):",
                      "Declared active substances from read declarations (independent of Lab results):",
                    )}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {spray.topSubstances.slice(0, 6).map((sub) => (
                      <span
                        key={sub.key}
                        className="rounded-full border border-ink-tertiary/20 bg-surface-base px-2.5 py-0.5 text-[11px] font-medium text-ink-primary"
                      >
                        {sub.label} ({sub.count})
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-ink-secondary">
                  {text(
                    `Đã đọc ${spray.substancesLoadedCount} chi tiết khai báo.`,
                    `Read ${spray.substancesLoadedCount} declaration details.`,
                  )}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Samples & Lab/MRL Summary */}
        <div className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink-primary">
              <Flask size={14} className="text-accent-primary" aria-hidden="true" />
              <span>{text("Mẫu & Kiểm nghiệm Lab / MRL", "Samples & Lab / MRL")}</span>
            </span>
            {(evidence.canReadSamples || evidence.canReadLab) &&
              evidence.targetCount > 0 && (
                <span className="font-mono font-semibold text-ink-primary">
                  {evidence.isComplete
                    ? text(
                        `Tổng số: ${evidence.sampleCount} mẫu`,
                        `Total: ${evidence.sampleCount} samples`,
                      )
                    : text(
                        `Đã đọc: ${evidence.sampleCount} mẫu (${evidence.processedTargets}/${evidence.targetCount} nguồn)`,
                        `Loaded: ${evidence.sampleCount} samples (${evidence.processedTargets}/${evidence.targetCount} sources)`,
                      )}
                </span>
              )}
          </div>

          {!evidence.canReadSamples && !evidence.canReadLab ? (
            <p className="flex items-center gap-1.5 text-ink-secondary">
              <LockSimple size={13} aria-hidden="true" />
              <span>
                {text(
                  "Thiếu quyền đọc mẫu và kết quả phòng Lab.",
                  "Missing permission to read samples and lab reports.",
                )}
              </span>
            </p>
          ) : evidence.targetCount === 0 ? (
            <p className="text-ink-secondary">
              {text(
                "Chưa có hồ sơ nguồn (sourceRecordId) để đối chiếu mẫu và Lab.",
                "No source record identifiers to match samples and lab reports.",
              )}
            </p>
          ) : (
            <div className="space-y-1.5">
              {(evidence.hasMore ||
                evidence.forbiddenCount > 0 ||
                evidence.errorCount > 0 ||
                safety.stopped) && (
                <p className="text-[11px] text-accent-warning">
                  {[
                    evidence.hasMore
                      ? text("Còn nguồn/trang chưa tải", "More sources/pages remaining")
                      : null,
                    safety.stopped ? text("Đã dừng tải", "Loading stopped") : null,
                    evidence.forbiddenCount > 0
                      ? text(
                          `${evidence.forbiddenCount} mục bị từ chối quyền (403)`,
                          `${evidence.forbiddenCount} permission denied (403)`,
                        )
                      : null,
                    evidence.errorCount > 0
                      ? text(
                          `${evidence.errorCount} mục lỗi tải`,
                          `${evidence.errorCount} failed to load`,
                        )
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}

              <div className="flex flex-wrap gap-x-3 gap-y-1 text-ink-secondary">
                {evidence.canReadSamples && (
                  <span>
                    {text("Mẫu đã nhận:", "Samples received:")}{" "}
                    <strong className="font-mono text-ink-primary">
                      {evidence.sampleCount}
                    </strong>
                    {evidence.samplesWithHandoverCount > 0
                      ? ` (${evidence.samplesWithHandoverCount} ${text("có bàn giao", "with handover")})`
                      : ""}
                  </span>
                )}
                {evidence.canReadLab && (
                  <span>
                    {text("Kết quả Lab xác nhận:", "Confirmed lab results:")}{" "}
                    <strong className="font-mono text-ink-primary">
                      {evidence.confirmedResultCount > 0
                        ? `${evidence.confirmedResultCount} (${evidence.confirmedReportCount} ${text("phiếu", "reports")})`
                        : text("Chưa có kết quả", "No results yet")}
                    </strong>
                  </span>
                )}
              </div>

              {evidence.canReadLab && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {evidence.mrlScopes.length === 0 ? (
                    <span className="rounded-full border border-ink-tertiary/20 bg-surface-base px-2.5 py-0.5 text-[11px] text-ink-secondary">
                      {text("MRL: Chưa được đánh giá", "MRL: Not evaluated yet")}
                    </span>
                  ) : (
                    evidence.mrlScopes.map((item) => (
                      <span
                        key={item.reportId}
                        className="rounded-full border border-ink-tertiary/20 bg-surface-base px-2.5 py-0.5 text-[11px] text-ink-primary"
                      >
                        {item.reportNumber} ·{" "}
                        {item.assessmentStatus &&
                        item.assessmentStatus.toUpperCase() !== "NOT_ASSESSED"
                          ? `${text("Đánh giá cấp báo cáo", "Report MRL")}: ${item.assessmentStatus}${
                              item.suggestedMarketCode
                                ? ` (${item.suggestedMarketCode})`
                                : ""
                            }`
                          : text("Chưa được đánh giá", "Not evaluated yet")}
                      </span>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
