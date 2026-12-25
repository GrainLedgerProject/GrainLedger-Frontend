import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Flask, Package, Scales } from "@phosphor-icons/react";
import { catalogsEndpoints } from "@/api/catalogs";
import {
  exportEndpoints,
  type StockCandidate,
} from "@/api/exports";
import { ledgerEndpoints, type SetupApiResponse } from "@/api/ledger";
import {
  planningEndpoints,
  type PlanResiduePreviewResponse,
} from "@/api/planning";
import { collectPages } from "@/api/query";
import { useAuthStore } from "@/app/store/authStore";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import {
  assessmentStatusLabel,
  blendCodeLabel,
  productIdentityLabel,
  selectionModeLabel,
} from "../model/blendCodeLabels";
import { massLabel } from "../model/exportPresentation";

export function BlendPlanningDiagnostics({
  containerId,
  planId,
  facilityId,
  scopeRevision,
  candidates,
  suggestedAllocations,
}: {
  containerId: string;
  planId: string;
  facilityId: string;
  scopeRevision?: string;
  candidates: StockCandidate[];
  suggestedAllocations?: Array<{
    lotId: string;
    locationId: string;
    quantityKg: string;
  }>;
}) {
  const user = useAuthStore((s) => s.user);
  const canEvaluateResidue = Boolean(
    user?.permissions.includes("residue.evaluate"),
  );
  const ownerId = user?.organizationId ?? "";

  return (
    <div className="space-y-3">
      <FacilityStockScopePanel
        containerId={containerId}
        facilityId={facilityId}
      />
      {ownerId && (
        <ApplicableYieldRulePanel
          ownerId={ownerId}
          facilityId={facilityId}
        />
      )}
      {canEvaluateResidue && scopeRevision && (
        <PlanResiduePreviewPanel
          planId={planId}
          facilityId={facilityId}
          scopeRevision={scopeRevision}
          candidates={candidates}
          suggestedAllocations={suggestedAllocations}
        />
      )}
    </div>
  );
}

function FacilityStockScopePanel({
  containerId,
  facilityId,
}: {
  containerId: string;
  facilityId: string;
}) {
  const text = useWorkflowText();
  const locale = text("vi", "en");
  const userKey = useAuthStore((s) => s.user?.id ?? "anon");
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);

  const scope = useQuery({
    queryKey: ["blend-inventory-scope", userKey, containerId, facilityId],
    queryFn: () =>
      exportEndpoints.getInventoryScope(containerId, { facilityId }),
    enabled: open && Boolean(facilityId),
  });

  const stock = useQuery({
    queryKey: ["blend-stock-preview", userKey, containerId, facilityId, page],
    queryFn: () =>
      exportEndpoints.getStockPreview(containerId, {
        facilityId,
        page,
        pageSize: 10,
      }),
    enabled: open && Boolean(facilityId),
  });

  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="space-y-3 rounded-xl border border-ink-tertiary/20 bg-surface-raised/30 p-4 text-xs dark:bg-surface-overlay/20"
    >
      <summary className="flex cursor-pointer items-center gap-2 font-semibold text-ink-primary">
        <Package size={16} className="text-accent-primary" aria-hidden="true" />
        <span>
          {text(
            "Phạm vi tồn kho & xem trước tồn theo cơ sở",
            "Facility inventory scope & stock preview",
          )}
        </span>
      </summary>
      {open && (
        <div className="space-y-3 border-t border-ink-tertiary/15 pt-3">
          <Feedback
            error={scope.error ?? stock.error}
            pending={scope.isPending || stock.isPending}
          />
          {scope.data && (
            <div className="flex flex-wrap gap-2 text-[11px]">
              <span className="rounded-full border border-ink-tertiary/20 bg-surface-base px-2.5 py-0.5 font-mono dark:bg-surface-raised">
                {text("Tổng số lô", "Total lots")}:{" "}
                <strong>{scope.data.totalLots}</strong>
              </span>
              <span className="rounded-full border border-ink-tertiary/20 bg-surface-base px-2.5 py-0.5 font-mono dark:bg-surface-raised">
                {text("Khối lượng khả dụng", "Available mass")}:{" "}
                <strong>{massLabel(scope.data.availableMassKg, locale)} kg</strong>
              </span>
              <span className="rounded-full border border-ink-tertiary/20 bg-surface-base px-2.5 py-0.5 font-mono dark:bg-surface-raised">
                {text("Lô bị hạn chế", "Restricted lots")}:{" "}
                <strong>{scope.data.restrictedLots}</strong>
              </span>
            </div>
          )}
          {stock.data && (
            <>
              {stock.data.items.length > 0 ? (
                <div className="overflow-x-auto rounded-xl border border-ink-tertiary/15 bg-surface-base dark:bg-surface-raised">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="border-b border-ink-tertiary/15 bg-surface-raised text-[11px] uppercase text-ink-secondary dark:bg-surface-overlay">
                      <tr>
                        <th scope="col" className="px-3 py-2">
                          {text("Mã lô", "Lot code")}
                        </th>
                        <th scope="col" className="px-3 py-2">
                          {text("Công đoạn", "Stage")}
                        </th>
                        <th scope="col" className="px-3 py-2">
                          {text("Tồn / Khả dụng (kg)", "On-hand / Available (kg)")}
                        </th>
                        <th scope="col" className="px-3 py-2">
                          {text("Hạn chế", "Restrictions")}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink-tertiary/10">
                      {stock.data.items.map((lot) => (
                        <tr key={lot.lotId}>
                          <th scope="row" className="px-3 py-2 font-mono font-semibold">
                            {lot.lotCode}
                          </th>
                          <td className="px-3 py-2 text-ink-secondary">
                            {productIdentityLabel(
                              lot.productIdentity || lot.stage,
                              text,
                            )}
                          </td>
                          <td className="px-3 py-2 font-mono">
                            {lot.positions
                              .map(
                                (p) =>
                                  `${massLabel(p.onHandKg, locale)} / ${massLabel(p.availableKg, locale)}`,
                              )
                              .join(" · ") || "—"}
                          </td>
                          <td className="px-3 py-2 text-ink-secondary">
                            {lot.restrictions
                              .map((r) => blendCodeLabel(r, text))
                              .join(", ") || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-ink-secondary">
                  {text("Không có lô nào trong phạm vi này.", "No lots in this scope.")}
                </p>
              )}
              {(page > 1 || stock.data.hasMore) && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page === 1 || stock.isFetching}
                    onClick={() => setPage(page - 1)}
                    className="rounded-lg border border-ink-tertiary/25 px-3 py-1 font-medium disabled:opacity-40"
                  >
                    {text("Trang trước", "Previous")}
                  </button>
                  <button
                    type="button"
                    disabled={!stock.data.hasMore || stock.isFetching}
                    onClick={() => setPage(page + 1)}
                    className="rounded-lg border border-ink-tertiary/25 px-3 py-1 font-medium disabled:opacity-40"
                  >
                    {text("Trang sau", "Next")}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </details>
  );
}

function ApplicableYieldRulePanel({
  ownerId,
  facilityId,
}: {
  ownerId: string;
  facilityId: string;
}) {
  const text = useWorkflowText();
  const userKey = useAuthStore((s) => s.user?.id ?? "anon");
  const [open, setOpen] = useState(false);
  const [compatibilityPolicyId, setCompatibilityPolicyId] = useState("");
  const [lookupKey, setLookupKey] = useState<string | null>(null);

  const setup = useQuery({
    queryKey: ["blend-yield-lookup-setup", userKey],
    queryFn: async () => (await ledgerEndpoints.getSetup()) as SetupApiResponse,
    enabled: open,
    retry: false,
  });

  const compatibilities = useMemo(
    () =>
      (setup.data?.compatibilities ?? []).filter(
        (c) => c.facilityId === facilityId,
      ),
    [setup.data?.compatibilities, facilityId],
  );

  const rule = useQuery({
    queryKey: ["applicable-yield-rule", userKey, ownerId, facilityId, lookupKey],
    queryFn: () =>
      planningEndpoints.getApplicableYieldRules({
        ownerId,
        facilityId,
        compatibilityPolicyId: lookupKey!,
      }),
    enabled: open && Boolean(lookupKey),
    retry: false,
  });

  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="space-y-3 rounded-xl border border-ink-tertiary/20 bg-surface-raised/30 p-4 text-xs dark:bg-surface-overlay/20"
    >
      <summary className="flex cursor-pointer items-center gap-2 font-semibold text-ink-primary">
        <Scales size={16} className="text-accent-primary" aria-hidden="true" />
        <span>
          {text(
            "Tra cứu quy tắc hiệu suất thu hồi hiệu lực",
            "Look up applicable yield rule",
          )}
        </span>
      </summary>
      {open && (
        <div className="space-y-3 border-t border-ink-tertiary/15 pt-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-[14rem] flex-1 space-y-1">
              <span className="block font-semibold text-ink-secondary">
                {text("Quy tắc tương thích phối trộn", "Compatibility policy")}
              </span>
              {compatibilities.length > 0 ? (
                <select
                  value={compatibilityPolicyId}
                  onChange={(e) => setCompatibilityPolicyId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 text-xs dark:bg-surface-raised"
                >
                  <option value="">
                    {text("— Chọn quy tắc phối trộn —", "— Select compatibility policy —")}
                  </option>
                  {compatibilities.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.id.slice(0, 8)} · {(item.inputProducts ?? []).join(", ")}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={compatibilityPolicyId}
                  onChange={(e) => setCompatibilityPolicyId(e.target.value)}
                  placeholder={text(
                    "Nhập ID quy tắc tương thích (UUID)",
                    "Enter compatibility policy UUID",
                  )}
                  className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 font-mono text-xs dark:bg-surface-raised"
                />
              )}
            </label>
            <button
              type="button"
              disabled={!compatibilityPolicyId.trim() || rule.isFetching}
              onClick={() => setLookupKey(compatibilityPolicyId.trim())}
              className="h-9 rounded-lg border border-accent-primary/40 bg-accent-primary/10 px-3 font-semibold text-accent-primary hover:bg-accent-primary/15 disabled:opacity-50"
            >
              {text("Tra cứu quy tắc hiệu suất", "Look up yield rule")}
            </button>
          </div>
          <Feedback error={rule.error} pending={rule.isPending && Boolean(lookupKey)} />
          {rule.data && (
            <dl className="grid gap-2 rounded-lg border border-ink-tertiary/15 bg-surface-base p-3 sm:grid-cols-3 dark:bg-surface-raised">
              <div>
                <dt className="text-[11px] text-ink-secondary">
                  {text("Hệ số đầu ra", "Output fraction")}
                </dt>
                <dd className="font-mono font-bold text-accent-primary">
                  {rule.data.outputFraction}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-ink-secondary">
                  {text("Phiên bản", "Version")}
                </dt>
                <dd className="font-mono font-semibold">v{rule.data.versionNo}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-ink-secondary">
                  {text("Hiệu lực từ", "Effective from")}
                </dt>
                <dd>{new Date(rule.data.effectiveFrom).toLocaleString()}</dd>
              </div>
            </dl>
          )}
        </div>
      )}
    </details>
  );
}

function PlanResiduePreviewPanel({
  planId,
  facilityId,
  scopeRevision,
  candidates,
  suggestedAllocations,
}: {
  planId: string;
  facilityId: string;
  scopeRevision: string;
  candidates: StockCandidate[];
  suggestedAllocations?: Array<{
    lotId: string;
    locationId: string;
    quantityKg: string;
  }>;
}) {
  const text = useWorkflowText();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"DIRECT_STOCK" | "BLEND_INPUT_STOCK">(
    "DIRECT_STOCK",
  );
  const [compatibilityPolicyId, setCompatibilityPolicyId] = useState("");
  const [selectedSubstances, setSelectedSubstances] = useState<string[] | null>(
    null,
  );
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [result, setResult] = useState<PlanResiduePreviewResponse | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);

  const substances = useQuery({
    queryKey: ["catalog-active-substances"],
    queryFn: () => collectPages(catalogsEndpoints.getActiveSubstances),
    enabled: open,
    retry: false,
    staleTime: 5 * 60_000,
  });

  const activeSubstances = useMemo(() => {
    if (selectedSubstances !== null) return selectedSubstances;
    return (substances.data ?? []).slice(0, 10).map((s) => s.id);
  }, [selectedSubstances, substances.data]);

  const effectiveQuantities = useMemo(() => {
    if (Object.keys(quantities).length > 0) return quantities;
    const initial: Record<string, string> = {};
    for (const row of suggestedAllocations ?? []) {
      initial[`${row.lotId}:${row.locationId}`] = row.quantityKg;
    }
    return initial;
  }, [quantities, suggestedAllocations]);

  const selectedPositions = useMemo(() => {
    const rows: Array<{
      lotId: string;
      locationId: string;
      quantityKg: string;
      candidateRevision: string;
    }> = [];
    for (const c of candidates) {
      const qty = effectiveQuantities[`${c.lotId}:${c.locationId}`]?.trim();
      if (qty && Number(qty) > 0) {
        rows.push({
          lotId: c.lotId,
          locationId: c.locationId,
          quantityKg: qty,
          candidateRevision: c.candidateRevision,
        });
      }
    }
    return rows;
  }, [candidates, effectiveQuantities]);

  const runPreview = async () => {
    if (!selectedPositions.length || !activeSubstances.length) return;
    setLoading(true);
    setError(null);
    try {
      const response = await planningEndpoints.previewResidue(planId, {
        facilityId,
        scopeRevision,
        mode,
        compatibilityPolicyId:
          mode === "BLEND_INPUT_STOCK" && compatibilityPolicyId.trim()
            ? compatibilityPolicyId.trim()
            : null,
        selected: selectedPositions,
        substanceIds: activeSubstances,
      });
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
      className="space-y-3 rounded-xl border border-ink-tertiary/20 bg-surface-raised/30 p-4 text-xs dark:bg-surface-overlay/20"
    >
      <summary className="flex cursor-pointer items-center gap-2 font-semibold text-ink-primary">
        <Flask size={16} className="text-accent-primary" aria-hidden="true" />
        <span>
          {text(
            "Xem trước dư lượng tập lô đã chọn (F12)",
            "Preview residue for selected lots (F12)",
          )}
        </span>
      </summary>
      {open && (
        <div className="space-y-3 border-t border-ink-tertiary/15 pt-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="block font-semibold text-ink-secondary">
                {text("Chế độ phối trộn", "Mode")}
              </span>
              <select
                value={mode}
                onChange={(e) =>
                  setMode(
                    e.target.value as "DIRECT_STOCK" | "BLEND_INPUT_STOCK",
                  )
                }
                className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 text-xs dark:bg-surface-raised"
              >
                <option value="DIRECT_STOCK">
                  {selectionModeLabel("DIRECT_STOCK", text)}
                </option>
                <option value="BLEND_INPUT_STOCK">
                  {selectionModeLabel("BLEND_INPUT_STOCK", text)}
                </option>
              </select>
            </label>
            {mode === "BLEND_INPUT_STOCK" && (
              <label className="space-y-1">
                <span className="block font-semibold text-ink-secondary">
                  {text("ID quy tắc tương thích", "Compatibility policy ID")}
                </span>
                <input
                  type="text"
                  value={compatibilityPolicyId}
                  onChange={(e) => setCompatibilityPolicyId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 font-mono text-xs dark:bg-surface-raised"
                />
              </label>
            )}
          </div>
          <Feedback
            error={substances.error ?? error}
            pending={substances.isPending || loading}
          />
          {substances.data && substances.data.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {substances.data.slice(0, 20).map((sub) => (
                <label
                  key={sub.id}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-ink-tertiary/20 bg-surface-base px-2 py-1 text-[11px] dark:bg-surface-raised"
                >
                  <input
                    type="checkbox"
                    checked={activeSubstances.includes(sub.id)}
                    onChange={() => {
                      const next = new Set(activeSubstances);
                      if (next.has(sub.id)) next.delete(sub.id);
                      else next.add(sub.id);
                      setSelectedSubstances([...next]);
                    }}
                  />
                  <span>{sub.name}</span>
                </label>
              ))}
            </div>
          )}
          <div className="space-y-1.5">
            <p className="font-semibold text-ink-secondary">
              {text(
                "Chọn vị trí và khối lượng (kg)",
                "Select positions and quantities (kg)",
              )}
            </p>
            <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-ink-tertiary/15 bg-surface-base p-2 dark:bg-surface-raised">
              {candidates.map((c) => {
                const key = `${c.lotId}:${c.locationId}`;
                return (
                  <div
                    key={key}
                    className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-tertiary/10 pb-1 last:border-b-0 last:pb-0"
                  >
                    <span className="font-mono text-[11px]">
                      {c.lotCode} · {c.locationName || c.locationId} ({c.availableKg} kg)
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={`${c.lotCode} kg`}
                      placeholder="0"
                      value={effectiveQuantities[key] ?? ""}
                      onChange={(e) =>
                        setQuantities((prev) => ({
                          ...effectiveQuantities,
                          ...prev,
                          [key]: e.target.value,
                        }))
                      }
                      className="h-7 w-28 rounded border border-ink-tertiary/25 bg-surface-base px-2 font-mono text-[11px] dark:bg-surface-overlay"
                    />
                  </div>
                );
              })}
            </div>
          </div>
          <button
            type="button"
            disabled={
              loading || !selectedPositions.length || !activeSubstances.length
            }
            onClick={() => void runPreview()}
            className="rounded-lg border border-accent-primary/40 bg-accent-primary/10 px-3 py-1.5 font-semibold text-accent-primary hover:bg-accent-primary/15 disabled:opacity-50"
          >
            {loading
              ? text("Đang tính...", "Calculating...")
              : text(
                  "Xem trước dư lượng tập lô",
                  "Preview selected lots residue",
                )}
          </button>
          {result && (
            <div className="space-y-2 rounded-lg border border-ink-tertiary/15 bg-surface-base p-3 dark:bg-surface-raised">
              <div className="flex flex-wrap gap-3 text-[11px]">
                <span>
                  {text("Bằng chứng", "Evidence")}:{" "}
                  <strong className="font-semibold">
                    {assessmentStatusLabel(result.evidenceStatus, text)}
                  </strong>
                </span>
                <span>
                  {text("Hỗn hợp giả định", "Hypothetical blend")}:{" "}
                  <strong className="font-semibold">
                    {assessmentStatusLabel(result.hypotheticalBlendStatus, text)}
                  </strong>
                </span>
                <span>
                  {text("Đánh giá", "Assessment")}:{" "}
                  <strong className="font-semibold">
                    {assessmentStatusLabel(result.assessmentStatus, text)}
                  </strong>
                </span>
                {result.predictedOutputKg && (
                  <span>
                    {text("Đầu ra dự kiến", "Predicted output")}:{" "}
                    <strong className="font-mono">
                      {massLabel(result.predictedOutputKg, text("vi", "en"))} kg
                    </strong>
                  </span>
                )}
              </div>
              {result.outputYieldPolicy && (
                <p className="text-[11px] text-ink-secondary">
                  {text("Hiệu suất áp dụng", "Yield policy")}: v
                  {result.outputYieldPolicy.versionNo} ·{" "}
                  <span className="font-mono">
                    {result.outputYieldPolicy.outputFraction}
                  </span>
                </p>
              )}
              {result.hypotheticalBlend?.results?.length ? (
                <ul className="space-y-1">
                  {result.hypotheticalBlend.results.map((item, idx) => {
                    const subName =
                      substances.data?.find((s) => s.id === item.substanceId)
                        ?.name ?? item.substanceId;
                    return (
                      <li
                        key={`${item.substanceId}-${idx}`}
                        className="flex flex-wrap justify-between gap-2 border-t border-ink-tertiary/10 pt-1 text-[11px]"
                      >
                        <span>{subName}</span>
                        <span className="font-mono text-ink-secondary">
                          {item.lower ?? "—"} … {item.upper ?? "—"}{" "}
                          {item.unit ?? ""} ·{" "}
                          {assessmentStatusLabel(item.status, text)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          )}
        </div>
      )}
    </details>
  );
}
