import { Flask, LockSimple, SprayBottle } from "@phosphor-icons/react";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { MarketFlag } from "@/shared/ui/MarketFlag";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import type { DeclaredSubstanceStat, TraceSafetySummaryState } from "../hooks/useTraceSafetySummary";

export function TraceSafetySummaryCard({
  safety,
}: {
  safety: TraceSafetySummaryState;
}) {
  const text = useWorkflowText();
  const { spray, evidence } = safety;

  const renderSubstance = ({ key, label, count }: DeclaredSubstanceStat) => (
    <span key={key} className="break-words rounded-full border border-ink-tertiary/20 bg-surface-base px-2.5 py-0.5 text-[11px] font-medium text-ink-primary">
      {label || text("Chưa xác định tên hoạt chất", "Active substance name unavailable")} ({count})
    </span>
  );
  const hasMore = spray.hasMore || evidence.hasMore;
  const hasErrors =
    spray.errorCount > 0 ||
    spray.detailErrorCount > 0 ||
    spray.catalogError ||
    evidence.errorCount > 0;
  const sprayDetailsIncomplete =
    spray.declarationCount > 0 &&
    !safety.isSprayLoading &&
    (spray.detailErrorCount > 0 ||
      spray.substancesLoadedCount < spray.declarationCount);
  const labCanConcludeEmpty =
    evidence.canReadLab &&
    !safety.isEvidenceLoading &&
    !safety.stopped &&
    evidence.labErrorCount === 0 &&
    evidence.labForbiddenCount === 0 &&
    !evidence.labHasMore &&
    evidence.labProcessed >= evidence.targetCount;
  const sprayCanConcludeEmpty =
    spray.canRead &&
    !safety.isSprayLoading &&
    !safety.stopped &&
    spray.errorCount === 0 &&
    spray.forbiddenCount === 0 &&
    !spray.hasMore &&
    spray.processedTargets >= spray.targetCount;

  const recordedOutcomes = evidence.mrlScopes.flatMap((item) =>
    item.assessmentStatus ? [item.assessmentStatus.toUpperCase()] : [],
  );
  const adverseCount = recordedOutcomes.filter((status) =>
    ["NON_COMPLIANT", "FAIL", "REJECTED", "EXCEEDS_LIMIT"].includes(status),
  ).length;
  const compliantCount = recordedOutcomes.filter((status) =>
    ["COMPLIANT", "PASS", "CONFORMING", "WITHIN_ASSESSED_LIMITS"].includes(status),
  ).length;
  const evaluatedCount = adverseCount + compliantCount;
  const otherOutcomeCount = recordedOutcomes.length - evaluatedCount;
  const unassessedCount = evidence.mrlScopes.length - recordedOutcomes.length;

  return (
    <section
      aria-label={text("Canh tác & An toàn", "Cultivation & Safety")}
      className="rounded-2xl border border-ink-tertiary/20 bg-surface-base p-3 shadow-xs dark:bg-surface-raised space-y-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-tertiary/15 pb-1.5">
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

      <div className="grid gap-2 md:grid-cols-2 text-xs">
        {/* Declared Spray Summary */}
        <div className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink-primary">
              <SprayBottle
                size={14}
                className="text-accent-primary"
                aria-hidden="true"
              />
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
                {text("Không có quyền xem", "No permission to view")}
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
              {safety.isSprayLoading && (
                <p className="text-[11px] text-ink-secondary">
                  {text(
                    `Đang tải khai báo phun (${spray.processedTargets}/${spray.targetCount} ruộng–vụ)...`,
                    `Loading spray declarations (${spray.processedTargets}/${spray.targetCount} plot-seasons)...`,
                  )}
                </p>
              )}

              {spray.errorCount > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-accent-danger">
                  <span>
                    {text(
                      `Không thể tải (${spray.errorCount} ruộng–vụ lỗi)`,
                      `Unable to load (${spray.errorCount} failed)`,
                    )}
                  </span>
                  {!safety.isSprayLoading && (
                    <button
                      type="button"
                      onClick={safety.retrySpray}
                      className="rounded border border-functional-rejected-border bg-surface-base px-2 py-0.5 font-semibold hover:bg-surface-raised"
                    >
                      {text("Thử lại", "Retry")}
                    </button>
                  )}
                </div>
              )}

              {spray.forbiddenCount > 0 && (
                <p className="flex items-center gap-1 text-[11px] text-accent-warning">
                  <LockSimple size={12} aria-hidden="true" />
                  <span>
                    {text(
                      `Không có quyền xem (${spray.forbiddenCount} ruộng–vụ)`,
                      `No permission to view (${spray.forbiddenCount} plot-seasons)`,
                    )}
                  </span>
                </p>
              )}

              {(spray.hasMore || safety.stopped) && (
                <p className="text-[11px] text-accent-warning">
                  {[
                    spray.hasMore
                      ? text(
                          `Còn ruộng–vụ/trang chưa tải (${spray.processedTargets}/${spray.targetCount})`,
                          `More plot-seasons/pages remaining (${spray.processedTargets}/${spray.targetCount})`,
                        )
                      : null,
                    safety.stopped
                      ? text("Đã dừng tải", "Loading stopped")
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}

              {spray.declarationCount === 0 && sprayCanConcludeEmpty ? (
                <p className="text-ink-secondary">
                  {text(
                    "Chưa có khai báo phun thuốc trong phạm vi đã đọc.",
                    "No spray declarations in the loaded scope.",
                  )}
                </p>
              ) : spray.declarationCount > 0 ? (
                <div className="space-y-1">
                  {spray.declaredSubstances.length > 0 && (
                    <>
                      <p className="text-[11px] font-medium text-ink-secondary">
                        {text(
                          "Hoạt chất kê khai từ bản khai đã đọc (khác với dư lượng đo tại Lab):",
                          "Declared active substances from read declarations (distinct from Lab residue results):",
                        )}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {spray.declaredSubstances.slice(0, 6).map(renderSubstance)}
                      </div>
                      {spray.declaredSubstances.length > 6 && (
                        <details>
                          <summary className="cursor-pointer font-semibold text-accent-primary">
                            {text("Xem thêm hoạt chất", "See more active substances")}
                          </summary>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {spray.declaredSubstances.slice(6).map(renderSubstance)}
                          </div>
                        </details>
                      )}
                    </>
                  )}
                  {sprayDetailsIncomplete && (
                    <p className="text-[11px] text-accent-warning">
                      {text(
                        `Hoạt chất chưa tải đủ (${spray.substancesLoadedCount}/${spray.declarationCount} bản khai).`,
                        `Declared substances not fully loaded (${spray.substancesLoadedCount}/${spray.declarationCount} declarations).`,
                      )}
                    </p>
                  )}
                  {spray.productOnlyItemCount > 0 && (
                    <p className="text-ink-secondary">
                      {text(
                        `Chưa khai báo hoạt chất (${spray.productOnlyItemCount} mục sản phẩm)`,
                        `No active substance declared (${spray.productOnlyItemCount} product items)`,
                      )}
                    </p>
                  )}
                  {spray.catalogError && (
                    <p role="alert" className="text-accent-danger">
                      {text("Không thể tải danh mục hoạt chất", "Unable to load the active substance catalog")}
                    </p>
                  )}
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* Samples & Lab/MRL Summary */}
        <div className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink-primary">
              <Flask
                size={14}
                className="text-accent-primary"
                aria-hidden="true"
              />
              <span>
                {text("Mẫu & Kiểm nghiệm Lab / MRL", "Samples & Lab / MRL")}
              </span>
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
                {text("Không có quyền xem", "No permission to view")}
              </span>
            </p>
          ) : evidence.targetCount === 0 ? (
            <p className="text-ink-secondary">
              {text(
                "Chưa có nguồn xác định để đối chiếu mẫu và Lab.",
                "No identified sources to match samples and lab reports.",
              )}
            </p>
          ) : (
            <div className="space-y-1.5">
              {safety.isEvidenceLoading && (
                <p className="text-[11px] text-ink-secondary">
                  {text(
                    `Đang tải mẫu và kết quả Lab (${evidence.processedTargets}/${evidence.targetCount} nguồn)...`,
                    `Loading samples and Lab results (${evidence.processedTargets}/${evidence.targetCount} sources)...`,
                  )}
                </p>
              )}

              {(evidence.hasMore || safety.stopped) && (
                <p className="text-[11px] text-accent-warning">
                  {[
                    evidence.hasMore
                      ? text(
                          `Còn nguồn/trang chưa tải (${evidence.processedTargets}/${evidence.targetCount})`,
                          `More sources/pages remaining (${evidence.processedTargets}/${evidence.targetCount})`,
                        )
                      : null,
                    safety.stopped
                      ? text("Đã dừng tải", "Loading stopped")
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
                    {evidence.samplesErrorCount > 0 &&
                    evidence.sampleCount === 0 ? (
                      <strong className="text-accent-danger">
                        {text("Không thể tải", "Unable to load")}
                      </strong>
                    ) : evidence.samplesForbiddenCount > 0 &&
                      evidence.sampleCount === 0 ? (
                      <strong className="text-ink-secondary">
                        {text("Không có quyền xem", "No permission to view")}
                      </strong>
                    ) : (
                      <>
                        <strong className="font-mono text-ink-primary">
                          {evidence.sampleCount}
                        </strong>
                        {evidence.samplesWithHandoverCount > 0
                          ? ` (${evidence.samplesWithHandoverCount} ${text("có bàn giao", "with handover")})`
                          : ""}
                      </>
                    )}
                  </span>
                )}

                {evidence.canReadLab && (
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    <span>
                      {text("Kết quả Lab xác nhận:", "Confirmed lab results:")}{" "}
                      {evidence.labErrorCount > 0 ? (
                        <strong className="text-accent-danger">
                          {text("Không thể tải", "Unable to load")}
                        </strong>
                      ) : evidence.labForbiddenCount > 0 &&
                        evidence.confirmedReportCount === 0 ? (
                        <strong className="text-ink-secondary">
                          {text("Không có quyền xem", "No permission to view")}
                        </strong>
                      ) : evidence.confirmedResultCount > 0 ? (
                        <strong className="font-mono text-ink-primary">
                          {`${evidence.confirmedResultCount} (${evidence.confirmedReportCount} ${text("phiếu", "reports")})`}
                        </strong>
                      ) : labCanConcludeEmpty ? (
                        <strong className="font-mono text-ink-primary">
                          {text("Chưa có kết quả", "No results yet")}
                        </strong>
                      ) : (
                        <strong className="text-ink-secondary">
                          {text("Chưa tải đủ", "Incomplete")}
                        </strong>
                      )}
                    </span>
                    {evidence.labErrorCount > 0 && !safety.isEvidenceLoading && (
                      <button
                        type="button"
                        onClick={safety.retryLab}
                        className="rounded border border-functional-rejected-border bg-surface-base px-2 py-0.5 text-[11px] font-semibold text-accent-danger hover:bg-surface-raised"
                      >
                        {text("Thử lại Lab", "Retry Lab")}
                      </button>
                    )}
                  </span>
                )}
              </div>

              {evidence.samplesErrorCount > 0 && evidence.sampleCount > 0 && (
                <p className="text-accent-danger">{text("Một số nguồn bị lỗi tải mẫu", "Some sources failed to load samples")}</p>
              )}
              {evidence.samplesForbiddenCount > 0 && evidence.sampleCount > 0 && (
                <p className="text-accent-warning">{text("Một số mẫu bị giới hạn quyền xem", "Access to some samples is restricted")}</p>
              )}
              {evidence.labForbiddenCount > 0 && evidence.confirmedReportCount > 0 && (
                <p className="text-accent-warning">{text("Một số kết quả Lab bị giới hạn quyền xem", "Access to some lab results is restricted")}</p>
              )}
              {evidence.canReadLab && (
                <div className="space-y-1">
                  {adverseCount > 0 && (
                    <p role="alert" className="font-semibold text-accent-danger">
                      {text(`MRL: ${adverseCount} phiếu không đạt`, `MRL: ${adverseCount} reports outside limits`)}
                    </p>
                  )}
                  {otherOutcomeCount > 0 && (
                    <p className="font-semibold text-accent-warning">
                      {text(`MRL: ${otherOutcomeCount} phiếu cần xem đánh giá`, `MRL: ${otherOutcomeCount} reports need assessment review`)}
                    </p>
                  )}
                  {evaluatedCount === 0 && otherOutcomeCount === 0 && labCanConcludeEmpty && (
                    <p className="text-ink-secondary">{text("MRL: Chưa được đánh giá", "MRL: Not evaluated yet")}</p>
                  )}
                  {evaluatedCount > 0 && (
                    <p className="text-ink-secondary">
                      {text(
                        `MRL cấp phiếu: đã đánh giá ${evaluatedCount}/${evidence.mrlScopes.length}`,
                        `Report-level MRL: ${evaluatedCount}/${evidence.mrlScopes.length} evaluated`,
                      )}
                    </p>
                  )}
                  {evaluatedCount === 0 && unassessedCount > 0 && !labCanConcludeEmpty && (
                    <p className="text-ink-secondary">
                      {text("MRL: Các phiếu đã đọc chưa được đánh giá", "MRL: Loaded reports have not been evaluated")}
                    </p>
                  )}
                  {evidence.mrlScopes.length > 0 && (
                    <details>
                      <summary className="cursor-pointer font-semibold text-accent-primary">
                        {text("Chi tiết phiếu Lab và MRL", "Lab reports and MRL details")}
                      </summary>
                      <ul className="mt-1 space-y-1">
                        {evidence.mrlScopes.map((item) => (
                          <li key={item.reportId} className="flex flex-wrap items-center gap-x-1.5 break-all text-ink-primary">
                            {item.suggestedMarketCode && <MarketFlag code={item.suggestedMarketCode} size="xs" />}
                            <span>
                              {item.reportNumber} · {item.assessmentStatus
                                ? `${text("Đánh giá cấp báo cáo", "Report-level MRL")}: ${item.assessmentStatus}`
                                : text("Chưa được đánh giá", "Not evaluated yet")}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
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
