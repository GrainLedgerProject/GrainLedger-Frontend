import { useState } from "react";
import { CaretDown, ShieldCheck } from "@phosphor-icons/react";
import { Link } from "react-router-dom";
import { useAuthStore } from "@/app/store/authStore";
import { millPaths } from "@/features/mill/paths";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { Decimal } from "@/shared/utils/decimalMass";
import { traceRelationLabel, traceStageLabel } from "../model/traceFlow";
import type { ZeroAllocationSourceItem } from "../model/traceSourceSummary";
import { riskPaths } from "../paths";

const PAGE_SIZE = 15;

export interface AuditLotItem {
  id: string;
  code: string;
  stage?: string;
  producedKg: string;
  remainingKg?: string;
  quantityKg?: string;
  availableKg?: string;
  restrictions?: string[];
  directHold?: boolean;
  effectiveHold?: boolean;
  directHoldIds?: string[];
  effectiveHoldIds?: string[];
  positions?: {
    quantityKg: string;
    availableKg?: string;
    locationName?: string;
    locationId: string;
    facilityId?: string;
    poolRevision?: string;
  }[];
  contributions?:
    | {
        sourceLotCode: string;
        sourceLotId: string;
        quantityKg: string;
        denominatorKg: string;
        percentage: string | null;
      }[]
    | null;
}

export interface AuditEdgeItem {
  inputLotId: string;
  outputLotId: string;
  operationId?: string | null;
  relationType?: string;
  kind?: string;
  inputConsumedKg: string;
  outputProducedKg?: string;
}

export interface AuditOperationItem {
  id: string;
  kind: string;
  facilityId?: string | null;
  occurredAt?: string | null;
}

export interface AuditCustodyItem {
  id: string;
  kind?: string;
  action?: string;
  lotId?: string;
  primaryOutputLotId?: string;
  locationId?: string | null;
  fromLocationId?: string | null;
  toLocationId?: string | null;
  quantityKg?: string;
  revision?: string | number | null;
  occurredAt?: string | null;
}

export interface AuditCorrectionItem {
  id?: string;
  status?: string;
  originalOperationId?: string | null;
  replacementOperationId?: string | null;
  reason?: string | null;
}

export function TraceAuditDetails({
  scopeKey,
  traceId,
  subjectLabel,
  subjectUuid,
  exactTargetMassKg,
  additionalFields,
  asOf,
  schemaVersion,
  positivePathCoverage,
  findings,
  lots,
  edges,
  operations,
  custodyEvents,
  corrections,
  zeroAllocations,
  sourceContributionsVisible,
  names,
  facilityNames,
  locationNames,
  focusLotId,
  selectedLotId,
  onSelectLot,
}: {
  scopeKey: string;
  traceId?: string;
  subjectLabel: string;
  subjectUuid: string;
  exactTargetMassKg?: string;
  additionalFields?: { label: string; value: string }[];
  asOf?: string;
  schemaVersion?: number;
  positivePathCoverage?: string;
  findings?: string[];
  lots: AuditLotItem[];
  edges: AuditEdgeItem[];
  operations: AuditOperationItem[];
  custodyEvents: AuditCustodyItem[];
  corrections?: AuditCorrectionItem[];
  zeroAllocations?: ZeroAllocationSourceItem[];
  sourceContributionsVisible?: boolean;
  names: Map<string, string>;
  facilityNames: Map<string, string>;
  locationNames: Map<string, string>;
  focusLotId?: string;
  selectedLotId?: string;
  onSelectLot?: (lotId: string) => void;
}) {
  const text = useWorkflowText();
  const locale: "vi" | "en" = text("vi", "en") === "en" ? "en" : "vi";
  const user = useAuthStore((s) => s.user);
  const canOpenStock = Boolean(
    user?.permissions.some((p) =>
      ["lots.read.all", "lots.read.facility", "lots.read.tenant"].includes(p),
    ),
  );
  const canIsolateHold =
    user?.role === "MILL_MANAGER" &&
    Boolean(user.permissions.includes("holds.process"));
  const canOpenHolds = Boolean(
    user &&
      ["MILL_MANAGER", "CUSTOMER_MANAGER", "CUSTOMER_EXPORT_OFFICER"].includes(
        user.role,
      ),
  );

  const [paging, setPaging] = useState({
    key: "",
    lotsPage: 1,
    edgesPage: 1,
  });

  const lotsTotalPages = Math.max(1, Math.ceil(lots.length / PAGE_SIZE));
  const lotsPage =
    paging.key === scopeKey ? Math.min(paging.lotsPage, lotsTotalPages) : 1;
  const visibleLots = lots.slice(
    (lotsPage - 1) * PAGE_SIZE,
    lotsPage * PAGE_SIZE,
  );

  const edgesTotalPages = Math.max(1, Math.ceil(edges.length / PAGE_SIZE));
  const edgesPage =
    paging.key === scopeKey ? Math.min(paging.edgesPage, edgesTotalPages) : 1;
  const visibleEdges = edges.slice(
    (edgesPage - 1) * PAGE_SIZE,
    edgesPage * PAGE_SIZE,
  );

  const opsById = new Map(operations.map((o) => [o.id, o]));
  const lotsWithContributions = lots.filter((l) => Boolean(l.contributions?.length));

  return (
    <details className="group rounded-2xl border border-ink-tertiary/20 bg-surface-base shadow-xs dark:bg-surface-raised overflow-hidden">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-surface-raised/60 dark:hover:bg-surface-overlay/40 sm:px-5">
        <div className="flex items-center gap-2.5">
          <ShieldCheck
            size={18}
            weight="bold"
            className="text-accent-primary"
            aria-hidden="true"
          />
          <div>
            <span className="font-display text-sm font-bold text-ink-primary">
              {text("Chi tiết kiểm toán", "Audit details")}
            </span>
            <span className="ml-2 font-mono text-[11px] text-ink-secondary">
              {lots.length} {text("lô", "lots")} · {edges.length}{" "}
              {text("cạnh", "edges")}
              {custodyEvents.length > 0
                ? ` · ${custodyEvents.length} ${text("lưu ký", "custody")}`
                : ""}
            </span>
          </div>
        </div>
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-ink-tertiary/20 bg-surface-base text-ink-secondary transition-transform duration-200 group-open:rotate-180 dark:bg-surface-overlay">
          <CaretDown size={14} weight="bold" aria-hidden="true" />
        </span>
      </summary>

      <div className="space-y-4 border-t border-ink-tertiary/15 p-4 sm:p-5 text-xs">
        {/* Technical identifiers */}
        <dl className="grid gap-3 rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-[11px] text-ink-secondary">{subjectLabel}</dt>
            <dd className="font-mono text-[11px] font-semibold text-ink-primary break-all">
              {subjectUuid || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-ink-secondary">Trace ID</dt>
            <dd className="font-mono text-[11px] font-semibold text-ink-primary break-all">
              {traceId || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-ink-secondary">
              {text("Thời điểm truy vấn", "As of")}
            </dt>
            <dd className="font-mono text-[11px] text-ink-primary">
              {asOf ? new Date(asOf).toLocaleString() : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-ink-secondary">
              {text("Lược đồ / Phạm vi", "Schema / Coverage")}
            </dt>
            <dd className="font-mono text-[11px] text-ink-primary">
              {schemaVersion != null ? `v${schemaVersion}` : "—"}
              {positivePathCoverage ? ` · ${positivePathCoverage}` : ""}
            </dd>
          </div>
          {exactTargetMassKg != null && (
            <div>
              <dt className="text-[11px] text-ink-secondary">
                {text("Khối lượng đích (chính xác)", "Target mass (exact)")}
              </dt>
              <dd className="font-mono text-[11px] font-semibold text-ink-primary">
                {exactTargetMassKg} kg
              </dd>
            </div>
          )}
          {additionalFields?.map(({ label, value }, index) => (
            <div key={`${label}:${index}`}>
              <dt className="text-[11px] text-ink-secondary">{label}</dt>
              <dd className="break-all font-mono text-[11px] text-ink-primary">{value}</dd>
            </div>
          ))}
        </dl>

        {Boolean(findings?.length) && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-ink-secondary">
              {text("Phát hiện kỹ thuật:", "Findings:")}
            </span>
            {findings!.map((f) => (
              <span
                key={f}
                className="rounded-md border border-functional-stale-border/60 bg-functional-stale-bg px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-warning"
              >
                {f}
              </span>
            ))}
          </div>
        )}

        {/* Full lots table (full precision kg) */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-semibold text-ink-primary">
              {text("Các lô trung gian & phả hệ (độ chính xác đầy đủ)", "All lineage & intermediate lots (full precision)")}
            </h4>
            {lotsTotalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={lotsPage <= 1}
                  onClick={() =>
                    setPaging({ key: scopeKey, lotsPage: lotsPage - 1, edgesPage })
                  }
                  className="rounded-lg border border-ink-tertiary/20 bg-surface-raised px-2.5 py-1 font-semibold disabled:opacity-40"
                >
                  {text("Trước", "Prev")}
                </button>
                <span className="font-mono">
                  {lotsPage} / {lotsTotalPages}
                </span>
                <button
                  type="button"
                  disabled={lotsPage >= lotsTotalPages}
                  onClick={() =>
                    setPaging({ key: scopeKey, lotsPage: lotsPage + 1, edgesPage })
                  }
                  className="rounded-lg border border-ink-tertiary/20 bg-surface-raised px-2.5 py-1 font-semibold disabled:opacity-40"
                >
                  {text("Sau", "Next")}
                </button>
              </div>
            )}
          </div>

          <div className="overflow-x-auto rounded-xl border border-ink-tertiary/20 bg-surface-base">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-ink-tertiary/15 bg-surface-raised text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                <tr>
                  <th scope="col" className="px-3 py-2.5">
                    {text("Mã lô / UUID", "Lot code / UUID")}
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    {text("Công đoạn", "Stage")}
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    {text("Sản lượng / Vật lý / Khả dụng (kg)", "Produced / Physical / Avail (kg)")}
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    {text("Hạn chế & Vị trí", "Restrictions & Positions")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-tertiary/10">
                {visibleLots.map((item) => {
                  const isFocus = Boolean(focusLotId) && item.id === focusLotId;
                  const isSelected = Boolean(selectedLotId) && item.id === selectedLotId;
                  const physicalSum =
                    item.quantityKg ??
                    (item.positions?.length
                      ? item.positions
                          .reduce(
                            (acc, pos) => acc.plus(pos.quantityKg || "0"),
                            new Decimal(0),
                          )
                          .toFixed()
                      : item.remainingKg);
                  const availableSum =
                    item.availableKg ??
                    (item.positions?.some((p) => p.availableKg != null)
                      ? item.positions
                          .reduce(
                            (acc, pos) => acc.plus(pos.availableKg || "0"),
                            new Decimal(0),
                          )
                          .toFixed()
                      : undefined);
                  const directHold =
                    Boolean(item.directHold) || Boolean(item.directHoldIds?.length);
                  const inheritedHold =
                    (Boolean(item.effectiveHold) ||
                      Boolean(item.effectiveHoldIds?.length)) &&
                    !directHold;

                  return (
                    <tr
                      key={item.id}
                      className={isSelected ? "bg-accent-primary/5" : undefined}
                    >
                      <th scope="row" className="px-3 py-2.5 font-mono font-semibold">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {onSelectLot ? (
                            <button
                              type="button"
                              onClick={() => onSelectLot(item.id)}
                              className="text-left text-accent-primary hover:underline"
                            >
                              {item.code}
                            </button>
                          ) : (
                            <span>{item.code}</span>
                          )}
                          {isFocus && (
                            <span className="rounded-full border border-accent-primary/30 bg-functional-balanced-bg px-2 py-0.5 font-sans text-[10px] font-bold text-accent-primary">
                              {text("Điểm gốc", "Focus")}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-normal text-ink-tertiary break-all">
                          {item.id}
                        </div>
                      </th>
                      <td className="px-3 py-2.5">
                        {traceStageLabel(item.stage, locale)}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">
                        <div>{item.producedKg ?? "0"} kg</div>
                        {(physicalSum || availableSum) && (
                          <div className="text-[11px] text-ink-secondary">
                            {physicalSum ?? "—"} / {availableSum ?? "—"} kg
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {directHold && (
                              <StatusBadge
                                status="HOLD"
                                label={text("HOLD trực tiếp", "Direct HOLD")}
                                size="sm"
                              />
                            )}
                            {inheritedHold && (
                              <>
                                <StatusBadge
                                  status="STALE"
                                  label={text("HOLD kế thừa", "Inherited HOLD")}
                                  size="sm"
                                />
                                {canIsolateHold && (
                                  <Link
                                    to={`${millPaths.stockTransfer}?lotId=${encodeURIComponent(item.id)}&isolation=1${
                                      item.effectiveHoldIds?.[0]
                                        ? `&holdId=${encodeURIComponent(item.effectiveHoldIds[0])}`
                                        : ""
                                    }`}
                                    className="font-semibold text-accent-danger hover:underline"
                                  >
                                    {text("Mở cách ly lô →", "Isolate lot →")}
                                  </Link>
                                )}
                                {canOpenStock && (
                                  <Link
                                    to={millPaths.lot.replace(
                                      ":lotId",
                                      encodeURIComponent(item.id),
                                    )}
                                    className="font-semibold text-accent-primary hover:underline"
                                  >
                                    {text("Mở lô bị ảnh hưởng →", "Open affected lot →")}
                                  </Link>
                                )}
                              </>
                            )}
                            {item.restrictions?.length ? (
                              <span>{item.restrictions.join(", ")}</span>
                            ) : !directHold && !inheritedHold ? (
                              <span className="text-ink-tertiary">—</span>
                            ) : null}
                          </div>
                          {!!item.positions?.length && (
                            <ul className="space-y-0.5 text-[11px] text-ink-secondary">
                              {item.positions.map((pos, idx) => (
                                <li key={`${pos.locationId}:${idx}`}>
                                  {pos.locationName ??
                                    locationNames.get(pos.locationId) ??
                                    pos.locationId}
                                  : {pos.quantityKg} kg
                                  {pos.availableKg != null
                                    ? ` (${text("khả dụng", "avail")}: ${pos.availableKg} kg)`
                                    : ""}
                                  {pos.poolRevision
                                    ? ` · rev ${pos.poolRevision}`
                                    : ""}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {lots.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-3 py-4 text-center text-ink-secondary">
                      {text("Không có lô trong kết quả.", "No lots in trace result.")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Material edges */}
        {edges.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-semibold text-ink-primary">
                {text("Cạnh quan hệ & công đoạn", "Material edges & operations")}
              </h4>
              {edgesTotalPages > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={edgesPage <= 1}
                    onClick={() =>
                      setPaging({ key: scopeKey, lotsPage, edgesPage: edgesPage - 1 })
                    }
                    className="rounded-lg border border-ink-tertiary/20 bg-surface-raised px-2.5 py-1 font-semibold disabled:opacity-40"
                  >
                    {text("Trước", "Prev")}
                  </button>
                  <span className="font-mono">
                    {edgesPage} / {edgesTotalPages}
                  </span>
                  <button
                    type="button"
                    disabled={edgesPage >= edgesTotalPages}
                    onClick={() =>
                      setPaging({ key: scopeKey, lotsPage, edgesPage: edgesPage + 1 })
                    }
                    className="rounded-lg border border-ink-tertiary/20 bg-surface-raised px-2.5 py-1 font-semibold disabled:opacity-40"
                  >
                    {text("Sau", "Next")}
                  </button>
                </div>
              )}
            </div>

            <div className="overflow-x-auto rounded-xl border border-ink-tertiary/20 bg-surface-base">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-ink-tertiary/15 bg-surface-raised text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                  <tr>
                    <th scope="col" className="px-3 py-2">
                      {text("Lô đầu vào", "Input lot")}
                    </th>
                    <th scope="col" className="px-3 py-2">
                      {text("Công đoạn", "Operation")}
                    </th>
                    <th scope="col" className="px-3 py-2">
                      {text("Lô đầu ra", "Output lot")}
                    </th>
                    <th scope="col" className="px-3 py-2">
                      {text("Đầu vào / Đầu ra (kg)", "Input / Output (kg)")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-tertiary/10">
                  {visibleEdges.map((edge, idx) => {
                    const op = edge.operationId
                      ? opsById.get(edge.operationId)
                      : undefined;
                    return (
                      <tr key={`${edge.inputLotId}:${edge.outputLotId}:${idx}`}>
                        <td className="px-3 py-2 font-mono font-semibold">
                          {names.get(edge.inputLotId) ?? edge.inputLotId}
                        </td>
                        <td className="px-3 py-2">
                          <div>
                            {traceRelationLabel(
                              op?.kind ?? edge.relationType ?? edge.kind,
                              locale,
                            )}
                          </div>
                          {(op?.facilityId || op?.occurredAt) && (
                            <div className="text-[11px] text-ink-secondary">
                              {[
                                op.facilityId
                                  ? facilityNames.get(op.facilityId) ?? op.facilityId
                                  : null,
                                op.occurredAt
                                  ? new Date(op.occurredAt).toLocaleString()
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono font-semibold text-accent-primary">
                          {names.get(edge.outputLotId) ?? edge.outputLotId}
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums">
                          {edge.inputConsumedKg} / {edge.outputProducedKg ?? "—"} kg
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Custody revisions */}
        {custodyEvents.length > 0 && (
          <div className="space-y-2">
            <h4 className="font-semibold text-ink-primary">
              {text("Custody revisions & điều chuyển kho", "Custody revisions & transfers")}
            </h4>
            <div className="overflow-x-auto rounded-xl border border-ink-tertiary/20 bg-surface-base">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-ink-tertiary/15 bg-surface-raised text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                  <tr>
                    <th scope="col" className="px-3 py-2">
                      {text("Lô hàng", "Lot")}
                    </th>
                    <th scope="col" className="px-3 py-2">
                      {text("Nghiệp vụ", "Action")}
                    </th>
                    <th scope="col" className="px-3 py-2">
                      {text("Vị trí", "Locations")}
                    </th>
                    <th scope="col" className="px-3 py-2">
                      {text("Khối lượng / Revision", "Mass / Revision")}
                    </th>
                    <th scope="col" className="px-3 py-2">
                      {text("Thời gian", "Occurred at")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-tertiary/10">
                  {custodyEvents.map((evt) => {
                    const evtLotId = evt.lotId ?? evt.primaryOutputLotId ?? "";
                    const fromLoc = evt.fromLocationId
                      ? locationNames.get(evt.fromLocationId) ?? evt.fromLocationId
                      : null;
                    const toLocId = evt.toLocationId ?? evt.locationId;
                    const toLoc = toLocId
                      ? locationNames.get(toLocId) ?? toLocId
                      : null;
                    return (
                      <tr key={evt.id}>
                        <td className="px-3 py-2 font-mono font-semibold">
                          {evtLotId ? names.get(evtLotId) ?? evtLotId : "—"}
                        </td>
                        <td className="px-3 py-2">
                          {traceRelationLabel(evt.kind ?? evt.action, locale)}
                        </td>
                        <td className="px-3 py-2 text-ink-secondary">
                          {fromLoc && toLoc
                            ? `${fromLoc} → ${toLoc}`
                            : toLoc ?? fromLoc ?? "—"}
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums">
                          {evt.quantityKg ?? "—"} kg
                          {evt.revision != null ? ` · rev ${evt.revision}` : ""}
                        </td>
                        <td className="px-3 py-2 font-mono text-ink-secondary">
                          {evt.occurredAt
                            ? new Date(evt.occurredAt).toLocaleString()
                            : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Per-lot full-precision allocations (including 0 kg) */}
        {sourceContributionsVisible !== false && lotsWithContributions.length > 0 && (
          <div className="space-y-2">
            <h4 className="font-semibold text-ink-primary">
              {text(
                "Phân bổ kỹ thuật theo từng lô (độ chính xác đầy đủ)",
                "Technical per-lot source allocations (full precision)",
              )}
            </h4>
            <div className="space-y-2">
              {lotsWithContributions.map((lot) => (
                <details
                  key={lot.id}
                  className="rounded-xl border border-ink-tertiary/20 bg-surface-raised/40 p-3"
                >
                  <summary className="cursor-pointer font-mono font-semibold text-ink-primary">
                    {lot.code} ({lot.contributions!.length})
                  </summary>
                  <div className="mt-2 overflow-x-auto rounded-lg border border-ink-tertiary/15 bg-surface-base">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="border-b border-ink-tertiary/15 bg-surface-raised text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                        <tr>
                          <th scope="col" className="px-3 py-2">
                            {text("Lô nguồn", "Source lot")}
                          </th>
                          <th scope="col" className="px-3 py-2">kg</th>
                          <th scope="col" className="px-3 py-2">
                            {text("Mẫu số (kg)", "Denominator (kg)")}
                          </th>
                          <th scope="col" className="px-3 py-2">%</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-ink-tertiary/10 font-mono">
                        {lot.contributions!.map((c) => (
                          <tr key={c.sourceLotId}>
                            <td className="px-3 py-2 font-semibold">
                              {names.get(c.sourceLotId) ?? c.sourceLotCode}
                            </td>
                            <td className="px-3 py-2 tabular-nums">{c.quantityKg}</td>
                            <td className="px-3 py-2 tabular-nums">{c.denominatorKg}</td>
                            <td className="px-3 py-2 tabular-nums">
                              {c.percentage ?? "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              ))}
            </div>
          </div>
        )}

        {/* Zero-kg allocations */}
        {Boolean(zeroAllocations?.length) && (
          <div className="space-y-1.5 rounded-xl border border-ink-tertiary/20 bg-surface-raised/40 p-3">
            <h4 className="font-semibold text-ink-primary">
              {text(
                "Phân bổ nguồn 0 kg (loại khỏi bảng tổng quan dương)",
                "Zero-kg source allocations (excluded from positive summary)",
              )}
            </h4>
            <ul className="space-y-1 font-mono text-[11px] text-ink-secondary">
              {zeroAllocations!.map((z) => (
                <li key={z.sourceLotId}>
                  {z.sourceLotCode} · {z.quantityKg} kg
                  {[z.farmerLabel, z.plotLabel, z.seasonLabel]
                    .filter(Boolean)
                    .join(" · ")
                    ? ` (${[z.farmerLabel, z.plotLabel, z.seasonLabel]
                        .filter(Boolean)
                        .join(" · ")})`
                    : ""}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Ledger corrections */}
        {Boolean(corrections?.length) && (
          <div className="space-y-1.5 rounded-xl border border-ink-tertiary/20 bg-surface-raised/40 p-3">
            <h4 className="font-semibold text-ink-primary">
              {text(
                "Tham chiếu điều chỉnh sổ cái",
                "Ledger correction references",
              )}
            </h4>
            <ul className="space-y-1 font-mono text-[11px] text-ink-secondary">
              {corrections!.map((row, idx) => (
                <li key={row.id ?? idx} className="break-all">
                  {row.status ?? "CORRECTION"} · {row.originalOperationId ?? "—"} →{" "}
                  {row.replacementOperationId ?? "—"}
                  {row.reason ? ` (${row.reason})` : ""}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Quick cross-links */}
        {canOpenHolds && (
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              to={riskPaths.holds}
              className="font-semibold text-accent-primary hover:underline"
            >
              {text("Quản lý HOLD →", "HOLD management →")}
            </Link>
          </div>
        )}
      </div>
    </details>
  );
}
