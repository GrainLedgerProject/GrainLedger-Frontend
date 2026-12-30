import { Fragment, useEffect, useState } from "react";
import {
  CaretDown,
  CaretRight,
  Flask,
  LockSimple,
  Plant,
  SprayBottle,
  WarningCircle,
} from "@phosphor-icons/react";
import { Link } from "react-router-dom";
import { useAuthStore } from "@/app/store/authStore";
import { receiptPath, sourceLotPath } from "@/features/field/paths";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import type {
  PlotSeasonSourceGroup,
  SourceLotContributionItem,
  UnifiedSourceSummary,
} from "../model/traceSourceSummary";
import { TraceSourceEvidence } from "./TraceSourceEvidence";
import { TraceSprayHistoryPanel } from "./TraceSprayHistoryPanel";

type ExpandedMode = "evidence" | "spray";

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 767px)").matches
      : false,
  );
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(max-width: 767px)");
    const onChange = (event: MediaQueryListEvent) => setIsMobile(event.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  return isMobile;
}

export function TraceSourceTable({
  summary,
  complete,
  positivePathCoverage,
  onTraceFromLab,
}: {
  summary: UnifiedSourceSummary;
  complete: boolean;
  positivePathCoverage?: string;
  onTraceFromLab?: (reportId: string, resultId: string) => void;
}) {
  const text = useWorkflowText();
  const locale: "vi" | "en" = text("vi", "en") === "en" ? "en" : "vi";
  const user = useAuthStore((s) => s.user);
  const canOpenReceipt = user?.role === "CUSTOMER_MANAGER";
  const canReadSourceEvidence = Boolean(
    user?.permissions.some((p) =>
      ["purchases.write", "farms.read", "lab.read", "lab.write"].includes(p),
    ),
  );
  const canReadSpray = Boolean(
    user?.permissions.some((p) => p === "farms.read" || p === "farms.write"),
  );

  const [expandedRow, setExpandedRow] = useState<{
    key: string;
    mode: ExpandedMode;
  } | null>(null);
  const [showAllGroups, setShowAllGroups] = useState(false);
  const [expandedMissingSourceId, setExpandedMissingSourceId] = useState<
    string | null
  >(null);
  const isMobile = useIsMobileViewport();

  const openOrToggleRow = (key: string, mode: ExpandedMode) => {
    setExpandedRow((cur) => {
      if (cur?.key === key && cur.mode === mode) return null;
      return { key, mode };
    });
  };

  if (summary.isEmptyLoading) {
    return (
      <div
        role="status"
        className="rounded-xl border border-dashed border-ink-tertiary/25 bg-surface-raised/40 px-4 py-5 text-xs text-ink-secondary"
      >
        <p className="font-semibold text-ink-primary">
          {text(
            "Chưa có hàng thực xếp để truy nguồn",
            "No actual loaded goods yet to trace sources",
          )}
        </p>
        <p className="mt-1">
          {text(
            "Bảng nguồn sẽ tự động hiển thị khi container có dữ liệu thực xếp dương (> 0 kg).",
            "The source breakdown will appear once positive actual loading (> 0 kg) is recorded.",
          )}
        </p>
      </div>
    );
  }

  if (summary.contributionsRestricted) {
    return (
      <div
        role="status"
        className="flex items-start gap-2 rounded-xl border border-ink-tertiary/20 bg-surface-raised/40 px-4 py-4 text-xs text-ink-secondary"
      >
        <LockSimple size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold text-ink-primary">
            {text("Thông tin nguồn bị giới hạn", "Source details restricted")}
          </p>
          <p className="mt-0.5">
            {text(
              "Vai trò hiện tại không có quyền xem chi tiết nông hộ và thửa ruộng nguồn.",
              "Your current role does not include permission to inspect source farmers and plots.",
            )}
          </p>
        </div>
      </div>
    );
  }

  const hasGroups = summary.groups.length > 0;
  const hasMissing = summary.missingProvenanceSources.length > 0;
  const hasUnquantified = summary.unquantifiedSources.length > 0;
  const hasHiddenGroups = summary.groups.length > 3;
  const visibleGroups =
    showAllGroups || !hasHiddenGroups
      ? summary.groups
      : summary.groups.slice(0, 3);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <h3 className="font-display text-sm font-bold text-ink-primary">
            {text("Bảng nguồn đóng góp", "Source contributions")}
          </h3>
          {summary.identifiedFarmerCount > 0 && (
            <span className="rounded-full border border-ink-tertiary/20 bg-surface-raised px-2.5 py-0.5 font-medium text-ink-secondary">
              {summary.identifiedFarmerCount} {text("nông hộ", "farmers")}
            </span>
          )}
          {summary.identifiedPlotSeasonCount > 0 && (
            <span className="rounded-full border border-ink-tertiary/20 bg-surface-raised px-2.5 py-0.5 font-medium text-ink-secondary">
              {summary.identifiedPlotSeasonCount}{" "}
              {text("ruộng–vụ", "plot-seasons")}
            </span>
          )}
          {(hasMissing || summary.unallocated) && (
            <span className="text-[11px] font-semibold text-accent-warning">
              {hasMissing && text("Thiếu thông tin nguồn", "Missing source provenance")}
              {hasMissing && summary.unallocated && " · "}
              {summary.unallocated && text("Còn khối lượng chưa phân bổ", "Unallocated mass remains")}
            </span>
          )}
          {(!complete || positivePathCoverage === "PARTIAL_LEGACY") && (
            <span className="inline-flex items-center gap-1 rounded-full border border-accent-warning/40 bg-functional-stale-bg px-2.5 py-0.5 font-semibold text-accent-warning">
              <WarningCircle size={13} weight="fill" aria-hidden="true" />
              <span>{text("Truy xuất một phần", "Partial trace")}</span>
            </span>
          )}
        </div>
      </div>

      {hasGroups ? (
        <div className="space-y-2.5">
          {!isMobile ? (
            /* Desktop Table */
            <div className="overflow-x-auto rounded-xl border border-ink-tertiary/20 bg-surface-base shadow-xs dark:bg-surface-raised">
            <table className="w-full border-collapse text-left text-xs">
              <caption className="sr-only">
                {text(
                  "Bảng tổng hợp nguồn đóng góp theo nông hộ và ruộng–vụ",
                  "Unified source contributions by farmer and plot-season",
                )}
              </caption>
              <thead className="border-b border-ink-tertiary/15 bg-surface-raised text-[11px] font-semibold uppercase tracking-wider text-ink-secondary dark:bg-surface-overlay">
                <tr>
                  <th scope="col" className="px-3.5 py-2.5">
                    {text("Nông hộ", "Farmer")}
                  </th>
                  <th scope="col" className="px-3.5 py-2.5">
                    {text("Ruộng / Vụ", "Plot / Season")}
                  </th>
                  <th scope="col" className="px-3.5 py-2.5">
                    {text("Khối lượng đóng góp", "Contributed mass")}
                  </th>
                  <th scope="col" className="px-3.5 py-2.5 min-w-[9rem]">
                    {text("Tỷ lệ", "Share")}
                  </th>
                  <th scope="col" className="px-3.5 py-2.5 text-end">
                    {text("Thao tác", "Actions")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-tertiary/10">
                {visibleGroups.map((group) => {
                  const isExpanded = expandedRow?.key === group.groupKey;
                  const activeMode = isExpanded ? expandedRow.mode : null;
                  return (
                    <Fragment key={group.groupKey}>
                      <tr className="transition-colors hover:bg-surface-raised/60 dark:hover:bg-surface-overlay/40">
                        <th
                          scope="row"
                          className="px-3.5 py-3 font-semibold text-ink-primary"
                        >
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() =>
                              openOrToggleRow(group.groupKey, "evidence")
                            }
                            className="inline-flex items-center gap-1.5 text-left hover:text-accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary rounded"
                          >
                            {isExpanded ? (
                              <CaretDown
                                size={13}
                                className="shrink-0 text-accent-primary"
                                aria-hidden="true"
                              />
                            ) : (
                              <CaretRight
                                size={13}
                                className="shrink-0 text-ink-tertiary"
                                aria-hidden="true"
                              />
                            )}
                            <span>{group.farmerLabel}</span>
                          </button>
                        </th>
                        <td className="px-3.5 py-3">
                          <div className="font-mono font-semibold text-ink-primary">
                            {group.plotLabel}
                          </div>
                          {group.seasonLabel && (
                            <div className="text-[11px] text-ink-secondary">
                              {group.seasonLabel}
                              {group.lotCount > 1
                                ? ` · ${group.lotCount} ${text("lô nguồn", "source lots")}`
                                : ""}
                            </div>
                          )}
                        </td>
                        <td className="px-3.5 py-3 font-mono font-semibold tabular-nums text-ink-primary whitespace-nowrap">
                          {group.mass.compactKg} kg
                        </td>
                        <td className="px-3.5 py-3">
                          <div className="flex items-center gap-2">
                            <div
                              className="h-2 flex-1 min-w-[3.5rem] overflow-hidden rounded-full bg-surface-raised border border-ink-tertiary/15 dark:bg-surface-overlay"
                              aria-hidden="true"
                            >
                              <div
                                className="h-full rounded-full bg-accent-primary transition-all"
                                style={{
                                  width: `${group.mass.barWidthPercent}%`,
                                }}
                              />
                            </div>
                            <span className="font-mono font-semibold tabular-nums text-accent-primary whitespace-nowrap">
                              {group.mass.compactPercent}
                            </span>
                          </div>
                        </td>
                        <td className="px-3.5 py-3 text-end whitespace-nowrap">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {canReadSpray && (
                              <button
                                type="button"
                                aria-expanded={isExpanded && activeMode === "spray"}
                                onClick={() => openOrToggleRow(group.groupKey, "spray")}
                                className="inline-flex items-center gap-1 rounded-full border border-ink-tertiary/20 bg-surface-raised px-2.5 py-1 text-[11px] font-semibold text-ink-primary hover:text-accent-primary"
                              >
                                <SprayBottle size={12} aria-hidden="true" />
                                <span>{text("Lịch sử phun", "Spray history")}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              aria-expanded={isExpanded && activeMode === "evidence"}
                              onClick={() => openOrToggleRow(group.groupKey, "evidence")}
                              className="inline-flex items-center gap-1 rounded-full border border-ink-tertiary/20 bg-surface-base px-2.5 py-1 text-[11px] font-semibold text-accent-primary"
                            >
                              <Flask size={12} aria-hidden="true" />
                              <span>{text("Hồ sơ & chứng cứ", "Records & evidence")}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                      {isExpanded && activeMode && (
                        <tr className="bg-surface-raised/25 dark:bg-surface-overlay/15">
                          <td colSpan={5} className="px-4 py-3.5">
                            <ExpandedGroupContent
                              group={group}
                              mode={activeMode}
                              locale={locale}
                              canOpenReceipt={canOpenReceipt}
                              canReadSourceEvidence={canReadSourceEvidence}
                              onSwitchMode={(mode) =>
                                setExpandedRow({ key: group.groupKey, mode })
                              }
                              onClose={() => setExpandedRow(null)}
                              onTraceFromLab={onTraceFromLab}
                            />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
            </div>
          ) : (
            /* Mobile Card List (no horizontal scrolling at 390px) */
            <ul className="space-y-2.5">
            {visibleGroups.map((group) => {
              const isExpanded = expandedRow?.key === group.groupKey;
              const activeMode = isExpanded ? expandedRow.mode : null;
              return (
                <li
                  key={group.groupKey}
                  className="rounded-xl border border-ink-tertiary/20 bg-surface-base p-3 shadow-xs dark:bg-surface-raised space-y-2.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 [overflow-wrap:anywhere]">
                      <p className="font-semibold text-ink-primary">
                        {group.farmerLabel}
                      </p>
                      <p className="font-mono text-[11px] font-semibold text-ink-secondary">
                        {group.plotLabel}
                        {group.seasonLabel ? ` · ${group.seasonLabel}` : ""}
                      </p>
                    </div>
                    <div className="shrink-0 text-right font-mono font-semibold tabular-nums">
                      <p className="text-ink-primary">
                        {group.mass.compactKg} kg
                      </p>
                      <p className="text-accent-primary">
                        {group.mass.compactPercent}
                      </p>
                    </div>
                  </div>
                  <div
                    className="h-1.5 w-full overflow-hidden rounded-full bg-surface-raised border border-ink-tertiary/15 dark:bg-surface-overlay"
                    aria-hidden="true"
                  >
                    <div
                      className="h-full rounded-full bg-accent-primary"
                      style={{ width: `${group.mass.barWidthPercent}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {canReadSpray && (
                      <button
                        type="button"
                        aria-expanded={isExpanded && activeMode === "spray"}
                        onClick={() => openOrToggleRow(group.groupKey, "spray")}
                        className="inline-flex items-center gap-1 rounded-full border border-ink-tertiary/20 bg-surface-raised px-2.5 py-1 text-[11px] font-semibold text-ink-primary"
                      >
                        <SprayBottle size={12} aria-hidden="true" />
                        <span>{text("Lịch sử phun", "Spray history")}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      aria-expanded={isExpanded && activeMode === "evidence"}
                      onClick={() => openOrToggleRow(group.groupKey, "evidence")}
                      className="inline-flex items-center gap-1 rounded-full border border-ink-tertiary/20 bg-surface-base px-2.5 py-1 text-[11px] font-semibold text-accent-primary"
                    >
                      <Flask size={12} aria-hidden="true" />
                      <span>{text("Mẫu & Lab", "Samples & Lab")}</span>
                    </button>
                  </div>
                  {isExpanded && activeMode && (
                    <div className="border-t border-ink-tertiary/15 pt-2.5">
                      <ExpandedGroupContent
                        group={group}
                        mode={activeMode}
                        locale={locale}
                        canOpenReceipt={canOpenReceipt}
                        canReadSourceEvidence={canReadSourceEvidence}
                        onSwitchMode={(mode) =>
                          setExpandedRow({ key: group.groupKey, mode })
                        }
                        onClose={() => setExpandedRow(null)}
                        onTraceFromLab={onTraceFromLab}
                      />
                    </div>
                  )}
                </li>
              );
            })}
            </ul>
          )}

          {hasHiddenGroups && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setShowAllGroups((cur) => !cur)}
                className="rounded-full border border-accent-primary/35 bg-surface-base px-4 py-1.5 text-xs font-semibold text-accent-primary hover:bg-surface-raised"
              >
                {showAllGroups
                  ? text("Thu gọn", "Collapse")
                  : text(
                      `Xem tất cả ${summary.groups.length} nhóm nguồn`,
                      `Show all ${summary.groups.length} source groups`,
                    )}
              </button>
            </div>
          )}
        </div>
      ) : !hasMissing && !hasUnquantified ? (
        <p className="rounded-xl border border-dashed border-ink-tertiary/25 bg-surface-raised/30 px-4 py-4 text-xs text-ink-secondary">
          {text(
            "Chưa xác định được nguồn đóng góp cho đối tượng này.",
            "No source contributions identified for this record.",
          )}
        </p>
      ) : null}

      {hasUnquantified && (
        <div className="space-y-2 rounded-xl border border-ink-tertiary/20 bg-surface-raised/40 p-3.5 text-xs">
          <p className="font-semibold text-ink-primary">
            {text(
              "Nguồn ghi nhận trong chuỗi (chưa có phân bổ khối lượng trên lô đích)",
              "Recorded upstream sources (no quantitative allocation on target lot)",
            )}
          </p>
          <ul className="space-y-2">
            {summary.unquantifiedSources.map((src) => {
              const rowKey = `unq:${src.sourceLotId}`;
              const isExpanded = expandedRow?.key === rowKey;
              return (
                <li
                  key={src.sourceLotId}
                  className="rounded-lg border border-ink-tertiary/15 bg-surface-base p-2.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <span className="font-semibold text-ink-primary">
                        {src.farmerLabel}
                      </span>{" "}
                      · <span className="font-mono">{src.plotLabel}</span>
                      {src.seasonLabel ? ` · ${src.seasonLabel}` : ""}
                      <span className="ml-2 font-mono text-ink-secondary">
                        ({src.sourceLotCode})
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => openOrToggleRow(rowKey, "spray")}
                        className="inline-flex items-center gap-1 rounded-full border border-ink-tertiary/20 bg-surface-raised px-2.5 py-1 text-[11px] font-semibold text-ink-primary hover:text-accent-primary"
                      >
                        <SprayBottle size={12} aria-hidden="true" />
                        <span>{text("Lịch sử phun", "Spray history")}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openOrToggleRow(rowKey, "evidence")}
                        className="inline-flex items-center gap-1 rounded-full border border-ink-tertiary/20 bg-surface-base px-2.5 py-1 text-[11px] font-semibold text-accent-primary"
                      >
                        <Flask size={12} aria-hidden="true" />
                        <span>
                          {text("Hồ sơ & chứng cứ", "Records & evidence")}
                        </span>
                      </button>
                    </div>
                  </div>
                  {isExpanded && expandedRow && (
                    <ExpandedSingleSource
                      item={src}
                      mode={expandedRow.mode}
                      canOpenReceipt={canOpenReceipt}
                      canReadSourceEvidence={canReadSourceEvidence}
                      onTraceFromLab={onTraceFromLab}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {hasMissing && (
        <div className="space-y-2 rounded-xl border border-functional-stale-border/60 bg-functional-stale-bg/40 p-3.5 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-ink-primary">
            <Plant
              size={15}
              className="text-accent-warning"
              aria-hidden="true"
            />
            <span>
              {text(
                "Nguồn lịch sử thiếu hồ sơ",
                "Legacy sources missing provenance",
              )}
            </span>
          </div>
          <ul className="space-y-1.5">
            {summary.missingProvenanceSources.map((item) => {
              const evOpen =
                Boolean(item.sourceRecordId) &&
                expandedMissingSourceId === item.sourceRecordId;
              return (
                <li
                  key={item.sourceLotId}
                  className="rounded-lg border border-ink-tertiary/15 bg-surface-base px-3 py-2 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-ink-primary">
                        {item.sourceLotCode}
                      </span>
                      <span className="text-ink-secondary">
                        {text(
                          "Nguồn chưa xác định hồ sơ nông hộ/ruộng",
                          "Unidentified farmer/plot provenance",
                        )}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono font-semibold text-ink-primary">
                        {item.mass.compactKg} kg ({item.mass.compactPercent})
                      </span>
                      {item.sourceRecordId && canReadSourceEvidence && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedMissingSourceId(
                              evOpen ? null : item.sourceRecordId,
                            )
                          }
                          className="text-[11px] font-semibold text-accent-primary hover:underline"
                        >
                          {evOpen
                            ? text("Ẩn chứng cứ", "Hide evidence")
                            : text("Hồ sơ & chứng cứ", "Records & evidence")}
                        </button>
                      )}
                    </div>
                  </div>
                  {evOpen && item.sourceRecordId && (
                    <TraceSourceEvidence
                      sourceLotId={item.sourceRecordId}
                      sourceLotCode={item.sourceLotCode}
                      onTraceFromLab={onTraceFromLab}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {summary.unallocated && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent-warning/40 bg-functional-stale-bg/50 px-4 py-3 text-xs"
        >
          <div>
            <p className="font-semibold text-ink-primary">
              {text("Khối lượng chưa phân bổ", "Unallocated mass")}
            </p>
            <p className="text-[11px] text-ink-secondary">
              {text(
                "Phần chênh lệch giữa tổng khối lượng đích và các dòng phân bổ nguồn đã ghi nhận.",
                "Difference between target denominator mass and recorded source allocations.",
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 font-mono font-semibold">
            <span className="text-ink-primary">
              {summary.unallocated.mass.compactKg} kg
            </span>
            <span className="text-accent-warning">
              ({summary.unallocated.mass.compactPercent})
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

function ExpandedGroupContent({
  group,
  mode,
  canOpenReceipt,
  canReadSourceEvidence,
  onSwitchMode,
  onClose,
  onTraceFromLab,
}: {
  group: PlotSeasonSourceGroup;
  mode: ExpandedMode;
  locale: "vi" | "en";
  canOpenReceipt: boolean;
  canReadSourceEvidence: boolean;
  onSwitchMode: (mode: ExpandedMode) => void;
  onClose: () => void;
  onTraceFromLab?: (reportId: string, resultId: string) => void;
}) {
  const text = useWorkflowText();
  const uniqueSourceRecords = Array.from(
    new Map(
      group.lots
        .filter((l) => Boolean(l.sourceRecordId))
        .map((l) => [l.sourceRecordId!, l]),
    ).values(),
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-ink-primary">
          {text("Lô nguồn đóng góp", "Contributing source lots")} (
          {group.lots.length})
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-ink-tertiary/20 bg-surface-base p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => onSwitchMode("evidence")}
              className={`rounded-full px-3 py-1 font-semibold transition-colors ${
                mode === "evidence"
                  ? "bg-accent-primary text-white"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              {text("Hồ sơ & chứng cứ", "Records & evidence")}
            </button>
            <button
              type="button"
              onClick={() => onSwitchMode("spray")}
              className={`rounded-full px-3 py-1 font-semibold transition-colors ${
                mode === "spray"
                  ? "bg-accent-primary text-white"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              {text("Lịch sử phun", "Spray history")}
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-ink-tertiary/25 bg-surface-base px-2.5 py-1 text-[11px] font-semibold text-ink-secondary hover:text-ink-primary"
          >
            {text("Đóng", "Close")}
          </button>
        </div>
      </div>

      <ul className="divide-y divide-ink-tertiary/15 rounded-xl border border-ink-tertiary/15 bg-surface-base">
        {group.lots.map((lot) => (
          <li
            key={lot.sourceLotId}
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-bold text-ink-primary">
                  {lot.sourceLotCode}
                </span>
                {lot.riceVariety && (
                  <span className="rounded-md border border-ink-tertiary/20 bg-surface-raised px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                    {lot.riceVariety}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-secondary">
                {lot.procurementCode && (
                  <span>
                    {text("Phiếu thu mua:", "Procurement:")}{" "}
                    {canOpenReceipt && lot.procurementId ? (
                      <Link
                        className="font-mono font-semibold text-accent-primary underline"
                        to={receiptPath(lot.procurementId)}
                      >
                        {lot.procurementCode}
                      </Link>
                    ) : (
                      <span className="font-mono font-semibold text-ink-primary">
                        {lot.procurementCode}
                      </span>
                    )}
                  </span>
                )}
                {lot.compactExpectedKg && (
                  <span>
                    {text(
                      "Khối lượng thu mua kỳ vọng:",
                      "Expected procurement mass:",
                    )}{" "}
                    <span className="font-mono">
                      {lot.compactExpectedKg} kg
                    </span>
                  </span>
                )}
                {canOpenReceipt && lot.sourceRecordId && (
                  <Link
                    className="font-semibold text-accent-primary hover:underline"
                    to={sourceLotPath(lot.sourceRecordId)}
                  >
                    {text(
                      "Mở lô nguồn và mẫu →",
                      "Open source lot & samples →",
                    )}
                  </Link>
                )}
              </div>
            </div>
            <div className="text-right font-mono font-semibold tabular-nums">
              <span className="text-ink-primary">{lot.mass.compactKg} kg</span>{" "}
              <span className="text-accent-primary">
                ({lot.mass.compactPercent})
              </span>
            </div>
          </li>
        ))}
      </ul>

      {mode === "spray" && (
        <TraceSprayHistoryPanel
          plotSeasonId={group.plotSeasonId}
          plotLabel={group.plotLabel}
          seasonLabel={group.seasonLabel}
        />
      )}

      {mode === "evidence" && (
        <div className="space-y-2">
          {!canReadSourceEvidence ? (
            <p className="rounded-lg border border-ink-tertiary/20 bg-surface-base px-3 py-2 text-xs text-ink-secondary">
              {text(
                "Tài khoản không có quyền xem chứng cứ mẫu và phiếu kiểm nghiệm.",
                "Account lacks permission to inspect sample and lab evidence.",
              )}
            </p>
          ) : uniqueSourceRecords.length === 0 ? (
            <p className="rounded-lg border border-ink-tertiary/20 bg-surface-base px-3 py-2 text-xs text-ink-secondary">
              {text(
                "Chưa có mã hồ sơ nguồn (sourceRecordId) để tra cứu mẫu và Lab.",
                "No source record identifier available for sample and lab lookup.",
              )}
            </p>
          ) : (
            uniqueSourceRecords.map((lot) => (
              <TraceSourceEvidence
                key={lot.sourceRecordId!}
                sourceLotId={lot.sourceRecordId!}
                sourceLotCode={lot.sourceLotCode}
                onTraceFromLab={onTraceFromLab}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}

function ExpandedSingleSource({
  item,
  mode,
  canOpenReceipt,
  canReadSourceEvidence,
  onTraceFromLab,
}: {
  item: SourceLotContributionItem;
  mode: ExpandedMode;
  canOpenReceipt: boolean;
  canReadSourceEvidence: boolean;
  onTraceFromLab?: (reportId: string, resultId: string) => void;
}) {
  const text = useWorkflowText();
  return (
    <div className="space-y-2 border-t border-ink-tertiary/10 pt-2">
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-secondary">
        {item.procurementCode && (
          <span>
            {text("Phiếu thu mua:", "Procurement:")}{" "}
            {canOpenReceipt && item.procurementId ? (
              <Link
                className="font-mono font-semibold text-accent-primary underline"
                to={receiptPath(item.procurementId)}
              >
                {item.procurementCode}
              </Link>
            ) : (
              <span className="font-mono">{item.procurementCode}</span>
            )}
          </span>
        )}
        {item.compactExpectedKg && (
          <span>
            {text("Khối lượng thu mua kỳ vọng:", "Expected procurement mass:")}{" "}
            {item.compactExpectedKg} kg
          </span>
        )}
      </div>
      {mode === "spray" ? (
        <TraceSprayHistoryPanel
          plotSeasonId={item.plotSeasonId}
          plotLabel={item.plotLabel}
          seasonLabel={item.seasonLabel}
        />
      ) : canReadSourceEvidence && item.sourceRecordId ? (
        <TraceSourceEvidence
          sourceLotId={item.sourceRecordId}
          sourceLotCode={item.sourceLotCode}
          onTraceFromLab={onTraceFromLab}
        />
      ) : null}
    </div>
  );
}
