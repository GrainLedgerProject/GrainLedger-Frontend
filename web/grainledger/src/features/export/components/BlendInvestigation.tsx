import { useMemo, useState } from "react";
import Decimal from "decimal.js";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useAuthStore } from "@/app/store/authStore";
import { MagnifyingGlass, WarningCircle, Sliders } from "@phosphor-icons/react";
import {
  exportEndpoints,
  type CandidatePage,
  type CandidateResiduePreviewResponse,
  type StockCandidate,
} from "@/api/exports";
import { catalogsEndpoints } from "@/api/catalogs";
import { collectPages } from "@/api/query";
import type { BlendPlanAdjustmentItem, BlendPreview } from "@/api/planning";
import { sourceLotPath } from "@/features/field/paths";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import {
  assessmentStatusLabel,
  blendCodeLabel,
  formatCatalogDisplay,
  optimizationMethodLabel,
  optimizationObjectiveLabel,
  productIdentityLabel,
  varietyStatusLabel,
} from "../model/blendCodeLabels";

export function BlendCandidateList({
  data,
  facilityId,
  containerId,
  candidate,
  onCandidate,
  page,
  onPage,
}: {
  data: CandidatePage;
  facilityId: string;
  containerId: string;
  candidate: StockCandidate | null;
  onCandidate: (row: StockCandidate | null) => void;
  page: number;
  onPage: (page: number) => void;
}) {
  const text = useWorkflowText();
  const user = useAuthStore((s) => s.user);
  const userKey = user?.id ?? "anon";
  const [filterText, setFilterText] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "ELIGIBLE" | "EXCLUDED"
  >("ALL");

  const trace = useQuery({
    queryKey: [
      "blend-candidate-lineage",
      userKey,
      containerId,
      facilityId,
      candidate?.lotId,
      candidate?.locationId,
      candidate?.candidateRevision,
    ],
    queryFn: () =>
      exportEndpoints.getCandidateLineage(containerId, candidate!.lotId, {
        facilityId,
        locationId: candidate!.locationId,
        candidateRevision: candidate!.candidateRevision,
      }),
    enabled: Boolean(candidate),
  });

  const filteredItems = useMemo(() => {
    const items = data.items ?? [];
    const q = filterText.trim().toLowerCase();
    return items.filter((row) => {
      const excluded = Boolean(
        !row.inventoryEligible ||
        row.varietyCompatible === false ||
        row.varietyExclusion ||
        row.restrictions?.length ||
        row.reasons?.length,
      );
      if (statusFilter === "ELIGIBLE" && excluded) return false;
      if (statusFilter === "EXCLUDED" && !excluded) return false;
      if (!q) return true;
      return `${row.lotCode} ${row.locationName ?? row.locationId} ${row.productIdentity ?? ""} ${row.productCompatibility ?? ""} ${row.riceVariety ?? ""} ${row.varietyExclusion ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [data.items, filterText, statusFilter]);

  const summary = data.summary;
  const shortfallPositive =
    summary?.inventoryShortfallKg &&
    new Decimal(summary.inventoryShortfallKg || "0").gt(0);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-display text-sm font-bold text-ink-primary">
            {text("Tồn kho ứng viên", "Candidate stock")}
          </h3>
          {data.requiredRiceVarietyName && (
            <span className="rounded-full border border-accent-primary/30 bg-accent-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-accent-primary">
              {text("Giống yêu cầu", "Required variety")}:{" "}
              {data.requiredRiceVarietyName}
            </span>
          )}
        </div>
        {summary && (
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="rounded-full border border-ink-tertiary/20 bg-surface-raised px-2.5 py-0.5 font-mono">
              {text("Đủ điều kiện", "Eligible")}:{" "}
              <strong>{summary.inventoryEligibleCount}</strong> (
              {summary.inventoryEligibleMassKg} kg)
            </span>
            {summary.directProductAvailableMassKg != null && (
              <span className="rounded-full border border-ink-tertiary/20 bg-surface-raised px-2.5 py-0.5 font-mono">
                {text("Đích danh trực tiếp", "Direct match")}:{" "}
                <strong>{summary.directProductAvailableMassKg} kg</strong>
              </span>
            )}
            <span className="rounded-full border border-ink-tertiary/20 bg-surface-raised px-2.5 py-0.5 font-mono">
              {text("Bị loại", "Excluded")}: {summary.excludedCount}
            </span>
          </div>
        )}
      </div>

      {shortfallPositive && summary && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-functional-stale-border bg-functional-stale-bg/50 p-3 text-xs text-ink-primary"
        >
          <WarningCircle
            size={16}
            className="mt-0.5 shrink-0 text-accent-warning"
          />
          <span>
            {text(
              `Thiếu hụt tồn kho khả dụng: cần thêm ${summary.inventoryShortfallKg} kg cho container này.`,
              `Inventory shortfall detected: ${summary.inventoryShortfallKg} kg short for this container.`,
            )}
          </span>
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <div className="relative">
          <MagnifyingGlass
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-tertiary"
          />
          <input
            type="search"
            aria-label={text("Lọc ứng viên trên trang", "Filter candidates")}
            placeholder={text(
              "Lọc nhanh theo mã lô, silo, sản phẩm...",
              "Filter by lot code, location, or product...",
            )}
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            className="min-w-0 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 ps-10 text-xs text-ink-primary dark:bg-surface-raised"
          />
        </div>
        <select
          aria-label={text(
            "Trạng thái ứng viên",
            "Candidate eligibility filter",
          )}
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as "ALL" | "ELIGIBLE" | "EXCLUDED")
          }
          className="min-w-0 w-full sm:w-auto rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 font-semibold text-xs text-ink-primary dark:bg-surface-raised"
        >
          <option value="ALL">
            {text("Tất cả ứng viên", "All candidates")}
          </option>
          <option value="ELIGIBLE">
            {text("Khả dụng hợp lệ", "Eligible only")}
          </option>
          <option value="EXCLUDED">
            {text("Có cảnh báo / bị loại", "With findings / excluded")}
          </option>
        </select>
      </div>

      {filteredItems.length ? (
        <div className="overflow-x-auto rounded-2xl border border-ink-tertiary/20 bg-surface-base shadow-xs dark:bg-surface-raised">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-ink-tertiary/15 bg-surface-raised font-semibold uppercase tracking-wider text-ink-secondary dark:bg-surface-overlay">
              <tr>
                <th scope="col" className="px-4 py-3">
                  {text("Lô", "Lot")}
                </th>
                <th scope="col" className="px-4 py-3">
                  {text("Vị trí", "Location")}
                </th>
                <th scope="col" className="px-4 py-3 text-left">
                  {text("Khả dụng (kg)", "Available (kg)")}
                </th>
                <th scope="col" className="px-4 py-3">
                  {text("Sản phẩm / lý do", "Product / findings")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-tertiary/10">
              {filteredItems.map((row) => {
                const isSelected =
                  candidate?.lotId === row.lotId &&
                  candidate?.locationId === row.locationId;
                const excluded = Boolean(
                  !row.inventoryEligible ||
                  row.varietyCompatible === false ||
                  row.varietyExclusion ||
                  row.restrictions?.length ||
                  row.reasons?.length,
                );
                return (
                  <tr
                    key={`${row.lotId}:${row.locationId}`}
                    className={`transition-colors hover:bg-surface-raised/60 ${isSelected ? "bg-accent-primary/5" : ""}`}
                  >
                    <th scope="row" className="px-4 py-3">
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => onCandidate(row)}
                        className="rounded-md bg-accent-primary/10 px-2 py-0.5 font-mono font-bold text-accent-primary hover:underline aria-pressed:ring-1 aria-pressed:ring-accent-primary"
                      >
                        {row.lotCode}
                      </button>
                    </th>
                    <td className="px-4 py-3 text-ink-primary">
                      {row.locationName || row.locationId}
                    </td>
                    <td className="px-4 py-3 text-left font-mono tabular-nums font-semibold">
                      {row.availableKg}
                    </td>
                    <td className="px-4 py-3 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {excluded && (
                          <StatusBadge
                            status="STALE"
                            label={text("Có lưu ý", "Finding")}
                            size="sm"
                          />
                        )}
                        <span className="text-ink-secondary">
                          {[
                            productIdentityLabel(row.productIdentity, text),
                            row.riceVariety ||
                              (row.varietyStatus
                                ? varietyStatusLabel(row.varietyStatus, text)
                                : null),
                            row.productCompatibility
                              ? blendCodeLabel(row.productCompatibility, text)
                              : null,
                            row.varietyExclusion
                              ? blendCodeLabel(row.varietyExclusion, text)
                              : null,
                            ...(row.restrictions ?? []).map((r) =>
                              blendCodeLabel(r, text),
                            ),
                            ...(row.reasons ?? []).map((r) =>
                              blendCodeLabel(r, text),
                            ),
                          ]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-ink-tertiary/20 py-6 text-center text-xs text-ink-secondary">
          {text(
            "Không có vị trí ứng viên trong bộ lọc này.",
            "No candidate positions match these filters.",
          )}
        </p>
      )}

      <div className="flex items-center justify-between gap-2 text-xs text-ink-secondary">
        <span>
          {text("Trang", "Page")} {page} · {data.totalCount}{" "}
          {text("vị trí", "positions")}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page === 1}
            onClick={() => onPage(page - 1)}
            className="rounded-lg border border-ink-tertiary/20 px-3 py-1.5 font-medium disabled:opacity-40"
          >
            {text("Trang trước", "Previous")}
          </button>
          <button
            type="button"
            disabled={!data.hasMore}
            onClick={() => onPage(page + 1)}
            className="rounded-lg border border-ink-tertiary/20 px-3 py-1.5 font-medium disabled:opacity-40"
          >
            {text("Trang sau", "Next")}
          </button>
        </div>
      </div>

      {candidate && (
        <section className="space-y-3 rounded-2xl border border-accent-primary/30 bg-surface-raised/60 p-4 text-xs shadow-xs">
          <div className="flex items-center justify-between gap-2 border-b border-ink-tertiary/15 pb-2">
            <h4 className="font-display text-sm font-bold text-ink-primary">
              {text("Dòng dõi của lô", "Candidate lineage")} ·{" "}
              <span className="font-mono text-accent-primary">
                {candidate.lotCode}
              </span>
            </h4>
            <button
              type="button"
              onClick={() => onCandidate(null)}
              className="rounded-lg border border-ink-tertiary/20 px-2.5 py-1 text-[11px] font-semibold hover:bg-surface-base"
            >
              {text("Đóng", "Close")}
            </button>
          </div>
          <Feedback error={trace.error} pending={trace.isPending} />
          {trace.data && (
            <div className="space-y-2">
              <p className="font-medium text-ink-secondary">
                {text(
                  "Trạng thái quy nguồn theo vị trí",
                  "Position attribution",
                )}
                :{" "}
                <strong className="text-ink-primary">
                  {blendCodeLabel(trace.data.positionAttributionStatus, text)}
                </strong>
              </p>
              <ul className="list-disc space-y-1 ps-5">
                {trace.data.composition.map((row) => {
                  const node = trace.data?.lineage.nodes.find(
                    (n) => n.lotId === row.ledgerSourceLotId,
                  );
                  const lotLabel =
                    node?.lotCode ?? node?.code ?? row.ledgerSourceLotId;
                  return (
                    <li key={row.ledgerSourceLotId} className="font-mono">
                      {row.captureSourceLotId &&
                      user?.permissions.some((p) =>
                        ["purchases.write", "lots.read.tenant"].includes(p),
                      ) ? (
                        <Link
                          className="text-accent-primary underline"
                          to={sourceLotPath(row.captureSourceLotId)}
                        >
                          {lotLabel}
                        </Link>
                      ) : (
                        lotLabel
                      )}{" "}
                      · {row.lotAttributedKg} kg
                    </li>
                  );
                })}
              </ul>
              {trace.data.lineage.reasons.length > 0 && (
                <p className="text-ink-secondary">
                  {trace.data.lineage.reasons
                    .map((r) => blendCodeLabel(r, text))
                    .join(" · ")}
                </p>
              )}
              <ol className="list-decimal space-y-1 ps-5 font-mono">
                {trace.data.lineage.edges.map((edge, index) => {
                  const name = (id: string) => {
                    const item = trace.data?.lineage.nodes.find(
                      (node) => node.lotId === id,
                    );
                    return item?.lotCode ?? item?.code ?? id;
                  };
                  return (
                    <li key={index}>
                      {name(edge.inputLotId)} → {name(edge.outputLotId)} ·{" "}
                      {edge.inputConsumedKg ?? edge.quantityKg ?? "—"} kg
                    </li>
                  );
                })}
              </ol>
              {trace.data.lineage.operations?.length > 0 && (
                <ul className="list-disc space-y-1 ps-5 text-ink-secondary">
                  {trace.data.lineage.operations.map((op) => (
                    <li key={op.id}>
                      {blendCodeLabel(op.kind, text)} ·{" "}
                      {op.occurredAt
                        ? new Date(op.occurredAt).toLocaleString()
                        : op.id}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {user?.permissions.includes("residue.evaluate") &&
            candidate.inventoryEligible &&
            candidate.lineageComplete && (
              <CandidateResiduePreviewBox
                key={`${candidate.lotId}:${candidate.locationId}:${candidate.candidateRevision}`}
                containerId={containerId}
                facilityId={facilityId}
                candidate={candidate}
              />
            )}
        </section>
      )}
    </section>
  );
}

function CandidateResiduePreviewBox({
  containerId,
  facilityId,
  candidate,
}: {
  containerId: string;
  facilityId: string;
  candidate: StockCandidate;
}) {
  const text = useWorkflowText();
  const [open, setOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[] | null>(null);
  const [result, setResult] = useState<CandidateResiduePreviewResponse | null>(
    null,
  );
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);

  const substances = useQuery({
    queryKey: ["catalog-active-substances"],
    queryFn: () => collectPages(catalogsEndpoints.getActiveSubstances),
    enabled: open,
    retry: false,
    staleTime: 5 * 60_000,
  });

  const activeIds = useMemo(() => {
    if (selectedIds !== null) return selectedIds;
    return (substances.data ?? []).slice(0, 10).map((s) => s.id);
  }, [selectedIds, substances.data]);

  const toggleSubstance = (id: string) => {
    const current = new Set(activeIds);
    if (current.has(id)) current.delete(id);
    else current.add(id);
    setSelectedIds([...current]);
  };

  const runPreview = async () => {
    if (!activeIds.length) return;
    setLoading(true);
    setError(null);
    try {
      const response = await exportEndpoints.getCandidateResiduePreview(
        containerId,
        candidate.lotId,
        {
          facilityId,
          locationId: candidate.locationId,
          candidateRevision: candidate.candidateRevision,
          substanceIds: activeIds.join(","),
        },
      );
      setResult(response);
    } catch (cause) {
      setError(cause);
    } finally {
      setLoading(false);
    }
  };

  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="space-y-3 rounded-xl border border-ink-tertiary/20 bg-surface-base p-3 text-xs dark:bg-surface-raised"
    >
      <summary className="cursor-pointer font-semibold text-ink-primary">
        {text(
          "Xem nhanh khoảng dư lượng lô (F12)",
          "Quick lot residue preview (F12)",
        )}
      </summary>
      {open && (
        <div className="space-y-3 border-t border-ink-tertiary/15 pt-3">
          <p className="text-[11px] text-ink-secondary">
            {text(
              "Chỉ đọc khoảng dư lượng F12 để tham khảo trước khi chạy đánh giá phương án (NOT_ASSESSED).",
              "Read-only F12 residue interval for reference prior to plan assessment (NOT_ASSESSED).",
            )}
          </p>
          <Feedback error={substances.error ?? error} pending={substances.isPending || loading} />
          {substances.data && substances.data.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {substances.data.slice(0, 30).map((sub) => (
                <label
                  key={sub.id}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-ink-tertiary/20 px-2 py-1 text-[11px]"
                >
                  <input
                    type="checkbox"
                    checked={activeIds.includes(sub.id)}
                    onChange={() => toggleSubstance(sub.id)}
                  />
                  <span>{sub.name}</span>
                </label>
              ))}
            </div>
          )}
          <button
            type="button"
            disabled={loading || !activeIds.length}
            onClick={() => void runPreview()}
            className="rounded-lg border border-accent-primary/40 bg-accent-primary/10 px-3 py-1.5 font-semibold text-accent-primary hover:bg-accent-primary/15 disabled:opacity-50"
          >
            {loading
              ? text("Đang kiểm tra...", "Checking...")
              : text("Kiểm tra dư lượng lô", "Check lot residue")}
          </button>
          {result && (
            <div className="space-y-2">
              <p className="text-[11px] text-ink-secondary">
                {text("Trạng thái đánh giá", "Assessment status")}:{" "}
                <strong className="font-semibold text-ink-primary">
                  {assessmentStatusLabel(result.assessmentStatus, text)}
                </strong>
              </p>
              {result.residue?.results?.length ? (
                <ul className="space-y-1">
                  {result.residue.results.map((item, idx) => {
                    const sub = substances.data?.find(
                      (s) => s.id === item.substanceId,
                    );
                    return (
                      <li
                        key={`${item.substanceId}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink-tertiary/15 px-2.5 py-1.5"
                      >
                        <span className="font-medium text-ink-primary">
                          {sub?.name ?? item.substanceId}
                        </span>
                        <span className="font-mono text-[11px] text-ink-secondary">
                          {item.lower ?? "—"} … {item.upper ?? "—"}{" "}
                          {item.unit ?? ""} ·{" "}
                          {assessmentStatusLabel(item.status, text)}
                          {item.profileCode ? ` · ${item.profileCode}` : ""}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-[11px] text-ink-secondary">
                  {text(
                    "Không có kết quả dư lượng trả về.",
                    "No residue results returned.",
                  )}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </details>
  );
}

export function BlendRatioEditor({
  result,
  disabled,
  onDirty,
  onAssess,
}: {
  result: BlendPreview;
  disabled: boolean;
  onDirty: (dirty: boolean) => void;
  onAssess: (firstKg: string) => void;
}) {
  const text = useWorkflowText();
  const [edited, setEdited] = useState<string | null>(null);
  const { selection, ratioRange } = result;
  if (!ratioRange || !selection || selection.allocations.length !== 2)
    return null;
  const [first, second] = selection.allocations;
  const firstKg = edited ?? first.quantityKg;
  const remaining = (() => {
    try {
      return new Decimal(selection.selectedMassKg)
        .minus(firstKg || "0")
        .toFixed();
    } catch {
      return second.quantityKg;
    }
  })();

  const minVal = Number(ratioRange.minimumKg);
  const maxVal = Number(ratioRange.maximumKg);
  const sliderMin = Number.isFinite(minVal) ? Math.ceil(minVal) : 0;
  const sliderMax = Number.isFinite(maxVal) ? Math.floor(maxVal) : 0;
  const hasIntegerRange = sliderMax >= sliderMin;
  const currentNum = Number(firstKg);
  const isWholeKg = (() => {
    const trimmed = firstKg.trim();
    if (!trimmed) return false;
    try {
      const dec = new Decimal(trimmed);
      return (
        dec.isInteger() &&
        dec.gte(ratioRange.minimumKg) &&
        dec.lte(ratioRange.maximumKg)
      );
    } catch {
      return false;
    }
  })();

  function updateValue(next: string) {
    setEdited(next);
    try {
      onDirty(Boolean(next) && !new Decimal(next).eq(first.quantityKg));
    } catch {
      onDirty(true);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!isWholeKg) return;
        onAssess(new Decimal(firstKg.trim()).toFixed(0));
      }}
      className="space-y-3 rounded-2xl border border-ink-tertiary/20 bg-surface-raised/50 p-4 text-xs"
    >
      <div className="flex items-center gap-2 font-semibold text-ink-primary">
        <Sliders size={16} className="text-accent-primary" />
        <h3>{text("Điều chỉnh tỷ lệ phối trộn", "Adjust blend ratio")}</h3>
      </div>

      <div className="space-y-2">
        <input
          type="range"
          aria-label={text(
            "Thanh trượt tỷ lệ lô thứ nhất",
            "First lot mass slider",
          )}
          min={hasIntegerRange ? sliderMin : minVal}
          max={hasIntegerRange ? sliderMax : maxVal}
          step={1}
          value={
            Number.isFinite(currentNum)
              ? Math.round(currentNum)
              : hasIntegerRange
                ? sliderMin
                : minVal
          }
          disabled={disabled || !hasIntegerRange}
          onChange={(e) =>
            updateValue(String(Math.round(Number(e.target.value))))
          }
          className="w-full accent-accent-primary cursor-pointer"
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="font-semibold text-ink-secondary">
              {first.lotCode} (kg) · [
              {hasIntegerRange
                ? `${sliderMin} – ${sliderMax}`
                : `${ratioRange.minimumKg} – ${ratioRange.maximumKg}`}
              ]
            </span>
            <input
              name="firstQuantityKg"
              type="number"
              step={1}
              min={hasIntegerRange ? sliderMin : ratioRange.minimumKg}
              max={hasIntegerRange ? sliderMax : ratioRange.maximumKg}
              inputMode="numeric"
              required
              value={firstKg}
              disabled={disabled}
              onChange={(e) => updateValue(e.target.value)}
              className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 font-mono text-xs text-ink-primary dark:bg-surface-raised"
            />
          </label>
          <div className="rounded-xl border border-ink-tertiary/15 bg-surface-base px-3 py-2 flex flex-col justify-center">
            <span className="text-[11px] text-ink-secondary">
              {second.lotCode} ({text("phần còn lại", "remaining")})
            </span>
            <span className="font-mono text-sm font-bold text-ink-primary">
              {remaining} kg
            </span>
          </div>
        </div>
        {edited !== null && !isWholeKg && (
          <p className="text-[11px] font-medium text-accent-danger">
            {text(
              "Khối lượng điều chỉnh phải là số nguyên kg trong phạm vi cho phép.",
              "Adjustment quantity must be a whole integer (kg) within the allowed range.",
            )}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={
          disabled ||
          !edited ||
          !isWholeKg ||
          (() => {
            try {
              return new Decimal(firstKg).eq(first.quantityKg);
            } catch {
              return true;
            }
          })()
        }
        className="inline-flex items-center gap-1.5 rounded-xl bg-accent-primary px-4 py-2 font-semibold text-white hover:bg-accent-primary/90 disabled:opacity-45"
      >
        {text("Đánh giá lại tỷ lệ", "Reassess ratio")}
      </button>
    </form>
  );
}

export function BlendDiagnostics({ result }: { result: BlendPreview }) {
  const text = useWorkflowText();
  const {
    optimization,
    calculationSteps,
    inputResidueExclusions,
    varietyExclusions,
    residueHeadroom,
  } = result;
  if (
    !optimization &&
    !calculationSteps &&
    !inputResidueExclusions?.length &&
    !varietyExclusions?.length &&
    !residueHeadroom
  )
    return null;

  return (
    <details className="space-y-3 rounded-2xl border border-ink-tertiary/20 bg-surface-raised/30 p-4 text-xs">
      <summary className="cursor-pointer font-semibold text-ink-primary">
        {text(
          "Chẩn đoán tính toán và tối ưu",
          "Calculation and optimization diagnostics",
        )}
      </summary>
      {optimization && (
        <dl className="grid gap-3 pt-2 sm:grid-cols-3">
          <div className="rounded-lg bg-surface-base p-2.5 border border-ink-tertiary/10">
            <dt className="text-[11px] text-ink-secondary">
              {text("Phương pháp", "Method")}
            </dt>
            <dd className="font-semibold mt-0.5">
              {optimizationMethodLabel(optimization.method, text)}
              {optimization.objective
                ? ` · ${optimizationObjectiveLabel(optimization.objective, text)}`
                : ""}
            </dd>
          </div>
          <div className="rounded-lg bg-surface-base p-2.5 border border-ink-tertiary/10">
            <dt className="text-[11px] text-ink-secondary">
              {text("Số vị trí / số lô", "Positions / lots")}
            </dt>
            <dd className="font-mono font-semibold mt-0.5">
              {optimization.positionsUsed ?? "—"} /{" "}
              {optimization.lotsUsed ?? "—"}
            </dd>
          </div>
          <div className="rounded-lg bg-surface-base p-2.5 border border-ink-tertiary/10">
            <dt className="text-[11px] text-ink-secondary">
              {text("Sản lượng dự kiến", "Predicted output")}
            </dt>
            <dd className="font-mono font-semibold mt-0.5">
              {result.predictedOutputKg ?? "—"} kg
            </dd>
          </div>
          <div className="rounded-lg bg-surface-base p-2.5 border border-ink-tertiary/10">
            <dt className="text-[11px] text-ink-secondary">
              {text("Số lần lặp", "Iterations")}
            </dt>
            <dd className="font-mono font-semibold mt-0.5">
              {result.iterations ?? "—"}
            </dd>
          </div>
          <div className="rounded-lg bg-surface-base p-2.5 border border-ink-tertiary/10">
            <dt className="text-[11px] text-ink-secondary">
              {text("Gạo nguyên sử dụng", "Head rice used")}
            </dt>
            <dd className="font-mono font-semibold mt-0.5">
              {optimization.headRiceUsedKg ?? "—"} kg
            </dd>
          </div>
          <div className="rounded-lg bg-surface-base p-2.5 border border-ink-tertiary/10">
            <dt className="text-[11px] text-ink-secondary">
              {text("Độ ẩm theo khối lượng", "Weighted moisture")}
            </dt>
            <dd className="font-mono font-semibold mt-0.5">
              {optimization.weightedMoisture ?? "—"}
            </dd>
          </div>
          <div className="rounded-lg bg-surface-base p-2.5 border border-ink-tertiary/10">
            <dt className="text-[11px] text-ink-secondary">
              {text("Đạt tối ưu", "Proved optimal")}
            </dt>
            <dd className="font-semibold mt-0.5">
              {optimization.optimal
                ? text("Có", "Yes")
                : text("Chưa xác nhận", "Unconfirmed")}
            </dd>
          </div>
        </dl>
      )}
      {residueHeadroom && (
        <p className="rounded-lg bg-surface-base p-2.5 border border-ink-tertiary/10 font-mono">
          {text("Biên dư lượng", "Residue headroom")} ·{" "}
          {result.substanceNames?.[residueHeadroom.substanceId] ??
            residueHeadroom.substanceId}{" "}
          · {residueHeadroom.ratio}
        </p>
      )}
      {!!inputResidueExclusions?.length && (
        <div className="space-y-1">
          <h4 className="font-semibold">
            {text("Đầu vào bị loại theo dư lượng", "Residue-screened inputs")}
          </h4>
          <ul className="list-disc ps-5 space-y-0.5">
            {inputResidueExclusions.map((row, index) => (
              <li key={index}>
                <span className="font-mono">{row.lotCode}</span> ·{" "}
                {formatCatalogDisplay(
                  result.substanceNames?.[row.substanceId],
                  null,
                  row.substanceId,
                )}{" "}
                · {blendCodeLabel(row.code, text)} ·{" "}
                <span className="font-mono">
                  {row.upper ?? "—"} / {row.mrl ?? "—"} {row.unit}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!!varietyExclusions?.length && (
        <div className="space-y-1">
          <h4 className="font-semibold">
            {text("Lô bị loại theo giống lúa", "Variety-excluded lots")}
          </h4>
          <ul className="list-disc ps-5 space-y-0.5">
            {varietyExclusions.map((row, index) => (
              <li key={`${row.lotId}:${index}`}>
                <span className="font-mono">{row.lotCode}</span> ·{" "}
                {row.riceVariety ?? varietyStatusLabel(row.varietyStatus, text)}{" "}
                · {blendCodeLabel(row.code, text)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {calculationSteps && (
        <div className="space-y-1">
          <h4 className="font-semibold">
            {text("Các lần chạy bộ giải", "Solver attempts")} ·{" "}
            {optimizationMethodLabel(calculationSteps.method, text)}
          </h4>
          <ol className="list-decimal ps-5 space-y-0.5 font-mono">
            {calculationSteps.attempts.map((attempt, index) => (
              <li key={index}>
                {blendCodeLabel(attempt.mode, text)} · {attempt.candidateCount}{" "}
                {text("ứng viên", "candidates")} · {attempt.inputKg} kg ·{" "}
                {attempt.status} · {attempt.elapsedMs} ms · {attempt.variables}{" "}
                {text("biến", "variables")} · {attempt.constraints}{" "}
                {text("ràng buộc", "constraints")}
                {attempt.objective !== null
                  ? ` · ${text("Mục tiêu", "Objective")} ${attempt.objective}`
                  : ""}
                {attempt.bestBound !== null
                  ? ` · ${text("Cận", "Bound")} ${attempt.bestBound}`
                  : ""}
                {attempt.assessmentStatus
                  ? ` · ${assessmentStatusLabel(attempt.assessmentStatus, text)}`
                  : ""}
              </li>
            ))}
          </ol>
        </div>
      )}
    </details>
  );
}

export function BlendPlanAdjustmentEditor({
  result,
  candidates,
  disabled,
  onDirty,
  onAssess,
}: {
  result: BlendPreview;
  candidates: StockCandidate[];
  disabled: boolean;
  onDirty: (dirty: boolean) => void;
  onAssess: (allocations: BlendPlanAdjustmentItem[]) => void;
}) {
  const text = useWorkflowText();
  const selection = result.selection;
  const stepKg = result.quantityStepKg ?? "1";
  const initialRows = useMemo(
    () =>
      (selection?.allocations ?? []).map((a) => ({
        lotId: a.lotId,
        lotCode: a.lotCode,
        locationId: a.locationId,
        quantityKg: a.quantityKg,
      })),
    [selection],
  );
  const [rows, setRows] = useState(initialRows);
  const [addPositionKey, setAddPositionKey] = useState("");

  if (!selection || !selection.allocations.length) return null;

  const selectedKeys = new Set(rows.map((r) => `${r.lotId}:${r.locationId}`));
  const addableCandidates = candidates.filter(
    (c) => !selectedKeys.has(`${c.lotId}:${c.locationId}`),
  );

  const isDirty = (() => {
    if (rows.length !== initialRows.length) return true;
    return rows.some((row, idx) => {
      const base = initialRows[idx];
      if (!base) return true;
      if (row.lotId !== base.lotId || row.locationId !== base.locationId)
        return true;
      try {
        return !new Decimal(row.quantityKg || "0").eq(base.quantityKg);
      } catch {
        return true;
      }
    });
  })();

  function commitRows(next: typeof rows) {
    setRows(next);
    const changed =
      next.length !== initialRows.length ||
      next.some((row, idx) => {
        const base = initialRows[idx];
        if (
          !base ||
          row.lotId !== base.lotId ||
          row.locationId !== base.locationId
        )
          return true;
        try {
          return !new Decimal(row.quantityKg || "0").eq(base.quantityKg);
        } catch {
          return true;
        }
      });
    onDirty(changed);
  }

  const parsedTotal = (() => {
    try {
      return rows.reduce(
        (acc, r) => acc.plus(new Decimal(r.quantityKg.trim() || "0")),
        new Decimal(0),
      );
    } catch {
      return null;
    }
  })();

  const allPositiveWholeKg = rows.every((r) => {
    const trimmed = r.quantityKg.trim();
    if (!trimmed) return false;
    try {
      const d = new Decimal(trimmed);
      return d.isInteger() && d.gte(stepKg);
    } catch {
      return false;
    }
  });

  const targetTotal = new Decimal(selection.selectedMassKg);
  const totalMatches = Boolean(parsedTotal && parsedTotal.eq(targetTotal));
  const canSubmit =
    !disabled &&
    isDirty &&
    rows.length >= 1 &&
    rows.length <= 100 &&
    allPositiveWholeKg &&
    totalMatches;

  return (
    <details className="space-y-3 rounded-2xl border border-ink-tertiary/20 bg-surface-raised/40 p-4 text-xs">
      <summary className="cursor-pointer font-semibold text-ink-primary flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2">
          <Sliders size={15} className="text-accent-primary" />
          <span>
            {text(
              `Chỉnh tay phân bổ nhiều lô (bước ${stepKg} kg)`,
              `Manual multi-lot adjustment (${stepKg} kg step)`,
            )}
          </span>
        </span>
        <span className="font-mono text-[11px] text-ink-secondary">
          {text("Tổng mục tiêu", "Target total")}: {selection.selectedMassKg} kg
        </span>
      </summary>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!canSubmit) return;
          onAssess(
            rows.map((r) => ({
              lotId: r.lotId,
              locationId: r.locationId,
              quantityKg: new Decimal(r.quantityKg.trim()).toFixed(0),
            })),
          );
        }}
        className="space-y-3 pt-2"
      >
        <div className="space-y-2">
          {rows.map((row, index) => (
            <div
              key={`${row.lotId}:${row.locationId}`}
              className="grid gap-2 rounded-xl border border-ink-tertiary/15 bg-surface-base p-2.5 sm:grid-cols-[1fr_10rem_auto] sm:items-center"
            >
              <div className="min-w-0">
                <div className="font-mono font-semibold text-ink-primary truncate">
                  {row.lotCode}
                </div>
                <div className="text-[11px] text-ink-secondary truncate">
                  {candidates.find(
                    (c) =>
                      c.lotId === row.lotId && c.locationId === row.locationId,
                  )?.locationName ?? row.locationId}
                </div>
              </div>
              <input
                type="number"
                step={Number(stepKg) || 1}
                min={Number(stepKg) || 1}
                inputMode="numeric"
                aria-label={text(
                  `Khối lượng chỉnh tay ${row.lotCode}`,
                  `Manual quantity for ${row.lotCode}`,
                )}
                value={row.quantityKg}
                disabled={disabled}
                onChange={(e) =>
                  commitRows(
                    rows.map((item, i) =>
                      i === index
                        ? { ...item, quantityKg: e.target.value }
                        : item,
                    ),
                  )
                }
                className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 font-mono text-xs text-ink-primary dark:bg-surface-raised"
              />
              {rows.length > 1 && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => commitRows(rows.filter((_, i) => i !== index))}
                  className="rounded-lg border border-ink-tertiary/20 px-2.5 py-1.5 text-[11px] font-semibold text-accent-danger hover:bg-functional-rejected-bg disabled:opacity-45"
                >
                  {text("Xóa", "Remove")}
                </button>
              )}
            </div>
          ))}
        </div>

        {addableCandidates.length > 0 && rows.length < 100 && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={text(
                "Thêm vị trí lô ứng viên",
                "Add candidate position",
              )}
              value={addPositionKey}
              disabled={disabled}
              onChange={(e) => setAddPositionKey(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 font-mono text-xs text-ink-primary dark:bg-surface-raised"
            >
              <option value="">
                {text("— Chọn thêm vị trí lô —", "— Add candidate position —")}
              </option>
              {addableCandidates.map((c) => (
                <option
                  key={`${c.lotId}:${c.locationId}`}
                  value={`${c.lotId}:${c.locationId}`}
                >
                  {c.lotCode} · {c.locationName} ({c.availableKg} kg)
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={disabled || !addPositionKey}
              onClick={() => {
                const picked = addableCandidates.find(
                  (c) => `${c.lotId}:${c.locationId}` === addPositionKey,
                );
                if (!picked) return;
                commitRows([
                  ...rows,
                  {
                    lotId: picked.lotId,
                    lotCode: picked.lotCode,
                    locationId: picked.locationId,
                    quantityKg: stepKg,
                  },
                ]);
                setAddPositionKey("");
              }}
              className="rounded-lg border border-ink-tertiary/20 bg-surface-base px-3 py-1.5 text-xs font-semibold text-accent-primary hover:bg-surface-raised disabled:opacity-45"
            >
              {text("Thêm lô", "Add position")}
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span
            className={`font-mono text-[11px] ${
              totalMatches && allPositiveWholeKg
                ? "text-accent-primary"
                : "text-accent-danger"
            }`}
          >
            {text("Tổng hiện tại", "Current total")}:{" "}
            {parsedTotal ? parsedTotal.toFixed() : "—"} /{" "}
            {selection.selectedMassKg} kg
            {!allPositiveWholeKg
              ? ` · ${text(`Mỗi lô phải là bội số nguyên dương ≥ ${stepKg} kg`, `Each row must be a positive whole-kg ≥ ${stepKg} kg`)}`
              : ""}
          </span>
          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent-primary px-4 py-2 font-semibold text-white hover:bg-accent-primary/90 disabled:opacity-45"
          >
            {text("Đánh giá lại phân bổ", "Reassess manual plan")}
          </button>
        </div>
      </form>
    </details>
  );
}
