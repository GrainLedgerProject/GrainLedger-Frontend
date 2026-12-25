import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowRight,
  CaretDown,
  CaretRight,
  FlowArrow,
  GitBranch,
  Package,
  Table as TableIcon,
} from "@phosphor-icons/react";
import { Link } from "react-router-dom";
import type { ContainerDossier, LoadingEdge } from "@/api/containerExecution";
import { useAuthStore } from "@/app/store/authStore";
import {
  containerPath,
  exportPaths,
  planReviewPath,
} from "@/features/export/paths";
import { canAccessContainerTrace } from "@/features/export/model/containerTraceLink";
import { receiptPath, sourceLotPath } from "@/features/field/paths";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import {
  getLedgerEventRoleLabel,
  getMilestoneRoleLabel,
  isUuidLike,
  type WorkflowMilestoneId,
} from "@/shared/utils/workflowRoleLabels";
import type { FlowLayout } from "../model/traceFlow";
import { traceRelationLabel, traceStageLabel } from "../model/traceFlow";
import type { UnifiedSourceSummary } from "../model/traceSourceSummary";
import { riskPaths } from "../paths";
import {
  ActualLoading,
  ContainerLotFlow,
  type ActualContainerTargetSummary,
} from "./ActualLoading";
import { TraceFlowchart } from "./TraceFlowchart";

export interface TraceJourneyLot {
  id: string;
  code: string;
  stage?: string;
  producedKg?: string;
}

export interface TraceJourneyEdge {
  inputLotId: string;
  outputLotId: string;
  operationId?: string | null;
  relationType?: string;
  kind?: string;
  inputConsumedKg: string;
  outputProducedKg?: string;
}

export interface TraceJourneyOperation {
  id: string;
  kind: string;
  facilityId?: string | null;
  occurredAt?: string | null;
  recordedAt?: string | null;
  actorId?: string | null;
  actorName?: string | null;
  fromParty?: string | null;
  toParty?: string | null;
}

export interface TraceJourneyCustodyEvent {
  id: string;
  kind?: string;
  action?: string;
  lotId?: string;
  primaryOutputLotId?: string;
  locationId?: string | null;
  fromLocationId?: string | null;
  toLocationId?: string | null;
  quantityKg?: string;
  occurredAt?: string | null;
  recordedAt?: string | null;
  actorId?: string | null;
  actorName?: string | null;
  fromParty?: string | null;
  toParty?: string | null;
}

export interface TraceAffectedPlan {
  proposalId: string;
  planId: string;
  version: number;
  containerId: string;
  containerCode: string;
  status: string;
  activeApproval?: boolean;
}

interface MilestonePresence {
  id: WorkflowMilestoneId;
  label: string;
  hasData: boolean;
  count?: number;
}

function computeMilestones({
  text,
  summary,
  sprayDeclarationCount,
  lots,
  edges,
  operations,
  loadingEdges,
  actualContainers,
  affectedPlans,
  dossier,
}: {
  text: (vi: string, en: string) => string;
  summary: UnifiedSourceSummary;
  sprayDeclarationCount: number;
  lots: TraceJourneyLot[];
  edges: TraceJourneyEdge[];
  operations: TraceJourneyOperation[];
  loadingEdges: LoadingEdge[];
  actualContainers: ActualContainerTargetSummary[];
  affectedPlans?: TraceAffectedPlan[];
  dossier?: ContainerDossier | null;
}): MilestonePresence[] {
  const opKinds = new Set(
    [
      ...operations.map((o) => o.kind.toUpperCase()),
      ...edges.map((e) => (e.relationType ?? e.kind ?? "").toUpperCase()),
    ].filter(Boolean),
  );
  const stages = new Set(lots.map((l) => (l.stage ?? "").toUpperCase()));

  const hasProcurement =
    summary.groups.length > 0 ||
    summary.unquantifiedSources.length > 0 ||
    summary.missingProvenanceSources.length > 0 ||
    stages.has("RAW_PADDY");

  const dryingOps = operations.filter((o) => o.kind.toUpperCase() === "DRYING");
  const hasDrying =
    opKinds.has("DRYING") || stages.has("DRIED_PADDY") || dryingOps.length > 0;

  const millingOps = operations.filter((o) => o.kind.toUpperCase() === "MILLING");
  const hasMilling =
    opKinds.has("MILLING") ||
    stages.has("HEAD_RICE") ||
    stages.has("BROKEN_RICE") ||
    stages.has("BRAN") ||
    stages.has("HUSK") ||
    millingOps.length > 0;

  const blendingOps = operations.filter((o) =>
    ["BLENDING", "MERGE", "BAGGING"].includes(o.kind.toUpperCase()),
  );
  const hasBlending =
    opKinds.has("BLENDING") ||
    opKinds.has("MERGE") ||
    opKinds.has("BAGGING") ||
    stages.has("BLENDED_RICE") ||
    stages.has("BAGGED_RICE") ||
    blendingOps.length > 0;

  const totalLoadLines = loadingEdges.reduce((n, e) => n + e.lines.length, 0);
  const hasContainerLoading =
    totalLoadLines > 0 ||
    actualContainers.some((c) => Number(c.linkedLoadedKg || "0") > 0);
  const hasExplicitApproval = Boolean(
    affectedPlans?.some(
      (p) => Boolean(p.activeApproval) || p.status?.toUpperCase() === "APPROVED",
    ),
  );

  return [
    {
      id: "cultivation",
      label: text("Canh tác & Phun thuốc", "Cultivation & Spray"),
      hasData: sprayDeclarationCount > 0 || summary.uniquePlotSeasonIds.length > 0,
      count: sprayDeclarationCount > 0 ? sprayDeclarationCount : undefined,
    },
    {
      id: "procurement",
      label: text("Thu mua", "Procurement"),
      hasData: hasProcurement,
      count: summary.positiveSourceLotCount || undefined,
    },
    {
      id: "drying",
      label: text("Sấy", "Drying"),
      hasData: hasDrying,
    },
    {
      id: "milling",
      label: text("Xay xát", "Milling"),
      hasData: hasMilling,
    },
    ...(hasExplicitApproval
      ? [
          {
            id: "approval" as const,
            label: text("Duyệt phương án", "Plan approved"),
            hasData: true,
          },
        ]
      : []),
    {
      id: "blending",
      label: text("Phối trộn", "Blending"),
      hasData: hasBlending,
    },
    {
      id: "container",
      label: text("Thực xếp Container", "Container Loading"),
      hasData: hasContainerLoading,
      count: totalLoadLines || undefined,
    },
    ...(dossier
      ? [
          {
            id: "snapshot" as const,
            label: text("Đã đóng hồ sơ", "Dossier closed"),
            hasData: true,
          },
        ]
      : []),
  ];
}

export function TraceMilestoneStrip({
  summary,
  sprayDeclarationCount,
  lots,
  edges,
  operations,
  loadingEdges,
  actualContainers,
  affectedPlans,
  dossier,
  onOpenJourney,
}: {
  summary: UnifiedSourceSummary;
  sprayDeclarationCount: number;
  lots: TraceJourneyLot[];
  edges: TraceJourneyEdge[];
  operations: TraceJourneyOperation[];
  loadingEdges: LoadingEdge[];
  actualContainers: ActualContainerTargetSummary[];
  affectedPlans?: TraceAffectedPlan[];
  dossier?: ContainerDossier | null;
  onOpenJourney: () => void;
}) {
  const text = useWorkflowText();
  const locale: "vi" | "en" = text("vi", "en") === "en" ? "en" : "vi";
  const milestones = useMemo(
    () =>
      computeMilestones({
        text,
        summary,
        sprayDeclarationCount,
        lots,
        edges,
        operations,
        loadingEdges,
        actualContainers,
        affectedPlans,
        dossier,
      }),
    [
      text,
      summary,
      sprayDeclarationCount,
      lots,
      edges,
      operations,
      loadingEdges,
      actualContainers,
      affectedPlans,
      dossier,
    ],
  );

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-tertiary/15 pt-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-semibold text-ink-secondary mr-1">
          {text("Hành trình:", "Journey:")}
        </span>
        {milestones.map((m, idx) => {
          const roleLabel = m.hasData ? getMilestoneRoleLabel(m.id, locale) : null;
          return (
            <span key={m.id} className="inline-flex items-center gap-1">
              {idx > 0 && (
                <ArrowRight
                  size={11}
                  className="text-ink-tertiary"
                  aria-hidden="true"
                />
              )}
              <span
                className={`inline-flex flex-col items-start rounded-xl border px-2.5 py-0.5 text-[11px] font-medium leading-tight ${
                  m.hasData
                    ? "border-functional-balanced-border bg-functional-balanced-bg/60 text-accent-primary"
                    : "border-ink-tertiary/20 bg-surface-raised text-ink-tertiary"
                }`}
              >
                <span className="inline-flex items-center gap-1">
                  <span>{m.label}</span>
                  {m.count != null && (
                    <span className="font-mono">({m.count})</span>
                  )}
                </span>
                {roleLabel && (
                  <span className="text-[10px] font-normal text-ink-secondary">
                    {roleLabel}
                  </span>
                )}
              </span>
            </span>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onOpenJourney}
        className="inline-flex items-center gap-1 rounded-full border border-accent-primary/30 bg-surface-base px-3 py-1 text-[11px] font-semibold text-accent-primary hover:bg-surface-raised"
      >
        <GitBranch size={13} aria-hidden="true" />
        <span>{text("Mở Hành trình lô", "Open Lot Journey")}</span>
      </button>
    </div>
  );
}

export function TraceJourneySection({
  sectionId = "trace-journey-section",
  open,
  onToggleOpen,
  summary,
  sprayDeclarationCount,
  lots,
  edges,
  operations,
  custodyEvents,
  loadingEdges,
  actualContainers,
  affectedPlans,
  containerMetadata,
  dossier,
  flowLayout,
  selectedResidueLotId,
  onSelectLot,
  facilityNames,
  locationNames,
  names,
  focusLotId,
  showContainerLotFlow = false,
  containerFlowKey,
}: {
  sectionId?: string;
  open: boolean;
  onToggleOpen: (next: boolean) => void;
  summary: UnifiedSourceSummary;
  sprayDeclarationCount: number;
  lots: TraceJourneyLot[];
  edges: TraceJourneyEdge[];
  operations: TraceJourneyOperation[];
  custodyEvents: TraceJourneyCustodyEvent[];
  loadingEdges: LoadingEdge[];
  actualContainers: ActualContainerTargetSummary[];
  affectedPlans?: TraceAffectedPlan[];
  containerMetadata?: {
    containerNumber?: string | null;
    sealNumber?: string | null;
  };
  dossier?: ContainerDossier | null;
  flowLayout: FlowLayout | null;
  selectedResidueLotId?: string;
  onSelectLot?: (lotId: string) => void;
  facilityNames: Map<string, string>;
  locationNames: Map<string, string>;
  names: Map<string, string>;
  focusLotId?: string;
  showContainerLotFlow?: boolean;
  containerFlowKey?: string;
}) {
  const text = useWorkflowText();
  const locale: "vi" | "en" = text("vi", "en") === "en" ? "en" : "vi";
  const user = useAuthStore((s) => s.user);
  const canOpenReceipt = user?.role === "CUSTOMER_MANAGER";
  const canOpenPlan = Boolean(user?.permissions.includes("export-orders.read"));
  const canOpenContainerTrace = canAccessContainerTrace(user);
  const [journeyMode, setJourneyMode] = useState<"timeline" | "flowchart">(
    "timeline",
  );

  const containerLink = (containerId: string, status?: string) =>
    canOpenContainerTrace
      ? `${riskPaths.containerTrace}?container=${encodeURIComponent(containerId)}`
      : containerPath(
          status === "CLOSED" ? exportPaths.dossier : exportPaths.loading,
          containerId,
        );

  const renderActorOrHandover = (item: {
    fromParty?: string | null;
    toParty?: string | null;
    actorName?: string | null;
    actorId?: string | null;
  }): ReactNode => {
    if (item.fromParty?.trim() && item.toParty?.trim()) {
      return (
        <span>
          {text("Bên giao → Bên nhận:", "From → To:")}{" "}
          <strong className="text-ink-primary">
            {item.fromParty} → {item.toParty}
          </strong>
        </span>
      );
    }
    const actor = item.actorName?.trim();
    if (actor && !isUuidLike(actor)) {
      return (
        <span>
          {text("Người thực hiện:", "Actor:")}{" "}
          <strong className="text-ink-primary">{actor}</strong>
        </span>
      );
    }
    return null;
  };

  const opByKind = (kinds: string[]) => {
    const set = new Set(kinds);
    return operations.filter((o) => set.has(o.kind.toUpperCase()));
  };
  const edgesByKind = (kinds: string[]) => {
    const set = new Set(kinds);
    return edges.filter((e) => {
      const opKind = e.operationId
        ? operations.find((o) => o.id === e.operationId)?.kind
        : undefined;
      const k = (opKind ?? e.relationType ?? e.kind ?? "").toUpperCase();
      return set.has(k);
    });
  };

  const renderOperationStage = (
    title: string,
    kinds: string[],
    stageFallbacks: string[],
  ) => {
    const stageOps = opByKind(kinds);
    const stageEdges = edgesByKind(kinds);
    const stageLots = lots.filter((l) =>
      stageFallbacks.includes((l.stage ?? "").toUpperCase()),
    );
    const hasData =
      stageOps.length > 0 || stageEdges.length > 0 || stageLots.length > 0;

    return (
      <div className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/35 p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-semibold text-ink-primary">{title}</h4>
          <span className="text-[11px] font-mono text-ink-secondary">
            {hasData
              ? `${stageEdges.length || stageOps.length || stageLots.length} ${text("mục", "items")}`
              : text("Trống", "Empty")}
          </span>
        </div>

        {!hasData ? (
          <p className="text-ink-tertiary">
            {text("Chưa có dữ liệu bước này", "No data for this step")}
          </p>
        ) : (
          <ul className="space-y-1.5">
            {stageEdges.length > 0
              ? stageEdges.map((edge, idx) => {
                  const op = edge.operationId
                    ? operations.find((o) => o.id === edge.operationId)
                    : undefined;
                  return (
                    <li
                      key={`${edge.inputLotId}:${edge.outputLotId}:${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink-tertiary/15 bg-surface-base px-2.5 py-2"
                    >
                      <div className="space-y-0.5">
                        <div className="font-mono font-semibold text-ink-primary">
                          {names.get(edge.inputLotId) ?? edge.inputLotId} →{" "}
                          {names.get(edge.outputLotId) ?? edge.outputLotId}
                        </div>
                        <div className="flex flex-wrap gap-2 text-[11px] text-ink-secondary">
                          <span>
                            {traceRelationLabel(
                              op?.kind ?? edge.relationType ?? edge.kind,
                              locale,
                            )}
                          </span>
                          {getLedgerEventRoleLabel(
                            op?.kind ?? edge.relationType ?? edge.kind,
                            locale,
                          ) && (
                            <span className="rounded-full border border-ink-tertiary/20 bg-surface-raised px-2 py-0 text-[10px] font-medium text-ink-secondary">
                              {text("Vai trò phụ trách:", "Responsible:")}{" "}
                              {getLedgerEventRoleLabel(
                                op?.kind ?? edge.relationType ?? edge.kind,
                                locale,
                              )}
                            </span>
                          )}
                          {op?.facilityId && (
                            <span>
                              · {facilityNames.get(op.facilityId) ?? op.facilityId}
                            </span>
                          )}
                          {op && renderActorOrHandover(op)}
                        </div>
                      </div>
                      <div className="text-right font-mono text-[11px] text-ink-secondary">
                        <div>
                          {edge.inputConsumedKg} → {edge.outputProducedKg ?? "—"} kg
                        </div>
                        {op?.occurredAt && (
                          <time dateTime={op.occurredAt}>
                            {new Date(op.occurredAt).toLocaleString()}
                          </time>
                        )}
                      </div>
                    </li>
                  );
                })
              : stageOps.length > 0
                ? stageOps.map((op) => (
                    <li
                      key={op.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink-tertiary/15 bg-surface-base px-2.5 py-2"
                    >
                      <div className="space-y-0.5">
                        <span className="font-semibold text-ink-primary">
                          {traceRelationLabel(op.kind, locale)}
                        </span>
                        <div className="flex flex-wrap gap-2 text-[11px] text-ink-secondary">
                          {getLedgerEventRoleLabel(op.kind, locale) && (
                            <span className="rounded-full border border-ink-tertiary/20 bg-surface-raised px-2 py-0 text-[10px] font-medium text-ink-secondary">
                              {text("Vai trò phụ trách:", "Responsible:")}{" "}
                              {getLedgerEventRoleLabel(op.kind, locale)}
                            </span>
                          )}
                          {op.facilityId && (
                            <span>
                              {facilityNames.get(op.facilityId) ?? op.facilityId}
                            </span>
                          )}
                          {renderActorOrHandover(op)}
                        </div>
                      </div>
                      {op.occurredAt && (
                        <time
                          dateTime={op.occurredAt}
                          className="font-mono text-[11px] text-ink-secondary"
                        >
                          {new Date(op.occurredAt).toLocaleString()}
                        </time>
                      )}
                    </li>
                  ))
                : stageLots.map((lot) => (
                    <li
                      key={lot.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink-tertiary/15 bg-surface-base px-2.5 py-2"
                    >
                      <span className="font-mono font-semibold text-ink-primary">
                        {lot.code}
                      </span>
                      <span className="text-[11px] text-ink-secondary">
                        {traceStageLabel(lot.stage, locale)} ·{" "}
                        {lot.producedKg ?? "0"} kg
                      </span>
                    </li>
                  ))}
          </ul>
        )}
      </div>
    );
  };

  const hasLoadingSection =
    loadingEdges.length > 0 ||
    actualContainers.length > 0 ||
    Boolean(affectedPlans?.length) ||
    Boolean(containerMetadata?.containerNumber || containerMetadata?.sealNumber);

  return (
    <section
      id={sectionId}
      aria-label={text("Hành trình lô", "Lot Journey")}
      className="rounded-2xl border border-ink-tertiary/20 bg-surface-base shadow-xs dark:bg-surface-raised"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => onToggleOpen(!open)}
          className="flex items-center gap-2 text-left font-display text-sm font-bold text-ink-primary hover:text-accent-primary"
        >
          {open ? (
            <CaretDown size={16} aria-hidden="true" />
          ) : (
            <CaretRight size={16} aria-hidden="true" />
          )}
          <GitBranch size={17} className="text-accent-primary" aria-hidden="true" />
          <span>{text("Hành trình lô", "Lot Journey")}</span>
        </button>

        {open && flowLayout && (
          <div
            role="tablist"
            aria-label={text(
              "Chế độ hiển thị Hành trình lô",
              "Lot journey view mode",
            )}
            className="inline-flex rounded-full border border-ink-tertiary/20 bg-surface-raised p-0.5 dark:bg-surface-overlay"
          >
            <button
              type="button"
              role="tab"
              aria-selected={journeyMode === "timeline"}
              onClick={() => setJourneyMode("timeline")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                journeyMode === "timeline"
                  ? "bg-accent-primary text-white"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              <TableIcon size={13} aria-hidden="true" />
              <span>{text("Dạng bảng / dòng thời gian", "Table / Timeline")}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={journeyMode === "flowchart"}
              onClick={() => setJourneyMode("flowchart")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                journeyMode === "flowchart"
                  ? "bg-accent-primary text-white"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              <FlowArrow size={13} aria-hidden="true" />
              <span>{text("Sơ đồ dòng", "Flowchart")}</span>
            </button>
          </div>
        )}
      </div>

      {open && (
        <div className="space-y-4 border-t border-ink-tertiary/15 p-4 sm:p-5 text-xs">
          {journeyMode === "flowchart" && flowLayout ? (
            <TraceFlowchart
              layout={flowLayout}
              selectedLotId={selectedResidueLotId}
              onSelectLot={onSelectLot}
              onSwitchToTable={() => setJourneyMode("timeline")}
            />
          ) : (
            <div className="space-y-3">
              {/* 1. Cultivation & Spray */}
              <div className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/35 p-3 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-semibold text-ink-primary">
                    {text("Canh tác & Phun thuốc", "Cultivation & Spray")}
                  </h4>
                  <span className="rounded-full border border-ink-tertiary/20 bg-surface-base px-2 py-0.5 text-[10px] font-medium text-ink-secondary">
                    {getMilestoneRoleLabel("cultivation", locale)}
                  </span>
                </div>
                {summary.groups.length === 0 &&
                summary.unquantifiedSources.length === 0 ? (
                  <p className="text-ink-tertiary">
                    {text("Chưa có dữ liệu bước này", "No data for this step")}
                  </p>
                ) : (
                  <ul className="space-y-1 text-ink-secondary">
                    {summary.groups.map((g) => (
                      <li key={g.groupKey}>
                        <strong className="text-ink-primary">
                          {g.farmerLabel}
                        </strong>{" "}
                        · <span className="font-mono">{g.plotLabel}</span>
                        {g.seasonLabel ? ` (${g.seasonLabel})` : ""}
                        {sprayDeclarationCount > 0
                          ? ` · ${text("Xem khai báo phun ở bảng nguồn", "See spray history in source table")}`
                          : ""}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* 2. Procurement */}
              <div className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/35 p-3 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-semibold text-ink-primary">
                    {text("Thu mua", "Procurement")}
                  </h4>
                  <span className="rounded-full border border-ink-tertiary/20 bg-surface-base px-2 py-0.5 text-[10px] font-medium text-ink-secondary">
                    {getMilestoneRoleLabel("procurement", locale)}
                  </span>
                </div>
                {summary.groups.length === 0 &&
                summary.unquantifiedSources.length === 0 &&
                summary.missingProvenanceSources.length === 0 ? (
                  <p className="text-ink-tertiary">
                    {text("Chưa có dữ liệu bước này", "No data for this step")}
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {summary.groups.flatMap((g) => g.lots).map((lot) => (
                      <li
                        key={lot.sourceLotId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink-tertiary/15 bg-surface-base px-2.5 py-2"
                      >
                        <div className="space-y-0.5">
                          <span className="font-mono font-semibold text-ink-primary">
                            {lot.sourceLotCode}
                          </span>
                          <div className="flex flex-wrap gap-2 text-[11px] text-ink-secondary">
                            <span>{lot.farmerLabel}</span>
                            {lot.procurementCode && (
                              <span>
                                ·{" "}
                                {canOpenReceipt && lot.procurementId ? (
                                  <Link
                                    className="text-accent-primary underline"
                                    to={receiptPath(lot.procurementId)}
                                  >
                                    {lot.procurementCode}
                                  </Link>
                                ) : (
                                  lot.procurementCode
                                )}
                              </span>
                            )}
                            {canOpenReceipt && lot.sourceRecordId && (
                              <Link
                                className="text-accent-primary hover:underline"
                                to={sourceLotPath(lot.sourceRecordId)}
                              >
                                {text("Hồ sơ nguồn →", "Source record →")}
                              </Link>
                            )}
                          </div>
                        </div>
                        <span className="font-mono font-semibold text-ink-primary">
                          {lot.mass.compactKg} kg ({lot.mass.compactPercent})
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* 3. Drying, 4. Milling, 5. Blending/Bagging */}
              {renderOperationStage(
                text("Sấy lúa", "Drying"),
                ["DRYING"],
                ["DRIED_PADDY"],
              )}
              {renderOperationStage(
                text("Xay xát", "Milling"),
                ["MILLING"],
                ["HEAD_RICE", "BROKEN_RICE", "BRAN", "HUSK"],
              )}
              {renderOperationStage(
                text("Phối trộn & Đóng bao", "Blending & Bagging"),
                ["BLENDING", "MERGE", "BAGGING"],
                ["BLENDED_RICE", "BAGGED_RICE"],
              )}

              {/* Custody / Handover timeline if present */}
              {custodyEvents.length > 0 && (
                <div className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/35 p-3 space-y-2">
                  <h4 className="font-semibold text-ink-primary">
                    {text(
                      "Lưu ký, bàn giao & điều chuyển",
                      "Custody, handovers & transfers",
                    )}
                  </h4>
                  <ul className="space-y-1.5">
                    {custodyEvents.map((evt) => {
                      const evtLotId =
                        evt.lotId ?? evt.primaryOutputLotId ?? "";
                      const fromLoc = evt.fromLocationId
                        ? (locationNames.get(evt.fromLocationId) ??
                          evt.fromLocationId)
                        : null;
                      const toLocId = evt.toLocationId ?? evt.locationId;
                      const toLoc = toLocId
                        ? (locationNames.get(toLocId) ?? toLocId)
                        : null;
                      return (
                        <li
                          key={evt.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink-tertiary/15 bg-surface-base px-2.5 py-2"
                        >
                          <div className="space-y-0.5">
                            <div className="font-semibold text-ink-primary">
                              {traceRelationLabel(
                                evt.kind ?? evt.action,
                                locale,
                              )}
                              {evtLotId
                                ? ` · ${names.get(evtLotId) ?? evtLotId}`
                                : ""}
                            </div>
                            <div className="flex flex-wrap gap-2 text-[11px] text-ink-secondary">
                              <span>
                                {fromLoc && toLoc
                                  ? `${fromLoc} → ${toLoc}`
                                  : (toLoc ?? fromLoc ?? "—")}
                              </span>
                              {renderActorOrHandover(evt)}
                            </div>
                          </div>
                          <div className="text-right font-mono text-[11px] text-ink-secondary">
                            {evt.quantityKg && (
                              <div className="font-semibold text-ink-primary">
                                {evt.quantityKg} kg
                              </div>
                            )}
                            {evt.occurredAt && (
                              <time dateTime={evt.occurredAt}>
                                {new Date(evt.occurredAt).toLocaleString()}
                              </time>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {/* 6. Container Loading & Closure Snapshot (kept distinct) */}
              <div className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/35 p-3 space-y-2">
                <h4 className="font-semibold text-ink-primary">
                  {text("Thực xếp Container", "Actual Container Loading")}
                </h4>
                {loadingEdges.length === 0 && actualContainers.length === 0 ? (
                  <p className="text-ink-tertiary">
                    {text("Chưa có dữ liệu bước này", "No data for this step")}
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {actualContainers.map((c) => (
                      <li
                        key={c.containerId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink-tertiary/15 bg-surface-base px-2.5 py-2"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            className="font-mono font-bold text-accent-primary underline"
                            to={containerLink(c.containerId, c.status)}
                          >
                            {c.code}
                          </Link>
                          {c.status && (
                            <StatusBadge
                              status={
                                c.held
                                  ? "HOLD"
                                  : c.status === "CLOSED"
                                    ? "COMPLIANT"
                                    : "PENDING"
                              }
                              label={c.status}
                              size="sm"
                            />
                          )}
                        </div>
                        <span className="font-mono font-semibold text-ink-primary">
                          {c.linkedLoadedKg ?? "0"} kg
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                {dossier && (
                  <div className="mt-2 rounded-lg border border-functional-balanced-border bg-functional-balanced-bg/40 p-2.5 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-ink-primary">
                        {text("Snapshot lúc đóng hồ sơ", "Closure dossier snapshot")}
                      </span>
                      <time
                        dateTime={dossier.closedAt}
                        className="font-mono text-[11px] text-ink-secondary"
                      >
                        {new Date(dossier.closedAt).toLocaleString()}
                      </time>
                    </div>
                    <div className="flex flex-wrap gap-3 text-[11px] text-ink-secondary">
                      <span>
                        {text("Số container:", "Container no:")}{" "}
                        <strong className="font-mono text-ink-primary">
                          {dossier.containerNumber}
                        </strong>
                      </span>
                      <span>
                        {text("Seal:", "Seal:")}{" "}
                        <strong className="font-mono text-ink-primary">
                          {dossier.sealNumber}
                        </strong>
                      </span>
                      {dossier.closedBy && (
                        <span>
                          {text("Người thực hiện:", "Actor:")}{" "}
                          <strong className="text-ink-primary">
                            {dossier.closedBy}
                          </strong>
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Loading Details subsection */}
          {hasLoadingSection && (
            <div className="space-y-3 border-t border-ink-tertiary/15 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-1.5 font-display text-sm font-bold text-ink-primary">
                  <Package
                    size={16}
                    className="text-accent-primary"
                    aria-hidden="true"
                  />
                  <span>{text("Chi tiết xếp hàng", "Loading details")}</span>
                </h4>
                {(containerMetadata?.containerNumber ||
                  containerMetadata?.sealNumber) && (
                  <div className="flex flex-wrap gap-3 text-[11px] text-ink-secondary">
                    {containerMetadata.containerNumber && (
                      <span>
                        {text("Số container:", "Container no:")}{" "}
                        <strong className="font-mono text-ink-primary">
                          {containerMetadata.containerNumber}
                        </strong>
                      </span>
                    )}
                    {containerMetadata.sealNumber && (
                      <span>
                        {text("Số seal:", "Seal:")}{" "}
                        <strong className="font-mono text-ink-primary">
                          {containerMetadata.sealNumber}
                        </strong>
                      </span>
                    )}
                  </div>
                )}
              </div>

              {Boolean(affectedPlans?.length) && (
                <div className="space-y-2 rounded-xl border border-ink-tertiary/20 bg-surface-raised/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink-primary">
                      {text(
                        "Phương án phối trộn / dự kiến xếp",
                        "Blend plans / proposals",
                      )}
                    </span>
                    <StatusBadge
                      status="PENDING"
                      size="sm"
                      label={`${affectedPlans!.length}`}
                    />
                  </div>
                  <ul className="space-y-1.5">
                    {affectedPlans!.map((plan) => (
                      <li
                        key={`${plan.proposalId}:${plan.planId}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink-tertiary/15 bg-surface-base px-3 py-2"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            className="font-mono font-bold text-accent-primary underline"
                            to={containerLink(plan.containerId)}
                          >
                            {plan.containerCode}
                          </Link>
                          <span className="font-mono text-ink-secondary">
                            v{plan.version}
                          </span>
                          <StatusBadge
                            status={
                              plan.activeApproval
                                ? "COMPLIANT"
                                : plan.status === "REJECTED" ||
                                    plan.status === "REVOKED" ||
                                    plan.status === "HOLD"
                                  ? "HOLD"
                                  : "PENDING"
                            }
                            label={
                              plan.activeApproval
                                ? `${plan.status} · ${text("Đang bảo lưu", "Reserved")}`
                                : plan.status
                            }
                            size="sm"
                          />
                        </div>
                        {canOpenPlan && (
                          <Link
                            to={planReviewPath(plan.planId)}
                            className="text-[11px] font-semibold text-accent-primary hover:underline"
                          >
                            {text("Mở phương án →", "Open plan →")}
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {loadingEdges.length > 0 && (
                <ActualLoading
                  names={names}
                  edges={loadingEdges}
                  containers={actualContainers}
                  locations={locationNames}
                  tracedLotId={focusLotId}
                />
              )}

              {showContainerLotFlow && lots.length > 0 && (
                <ContainerLotFlow
                  key={containerFlowKey}
                  names={names}
                  edges={edges}
                  loading={loadingEdges}
                />
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
