import { useMemo, useRef, useState } from "react";
import {
  ArrowsClockwise,
  CaretDown,
  CaretUp,
  Eye,
  Flask,
  MagnifyingGlass,
  Play,
  ShieldWarning,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import type { LoadingEdge } from "@/api/containerExecution";
import { labReportEndpoints } from "@/api/compliance";
import { ledgerEndpoints, type SetupApiResponse } from "@/api/ledger";
import { useAuthStore } from "@/app/store/authStore";
import { labResultPath } from "@/features/compliance/paths";
import { canAccessContainerTrace } from "@/features/export/model/containerTraceLink";
import {
  containerPath,
  exportPaths,
  planReviewPath,
} from "@/features/export/paths";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { MarketFlag } from "@/shared/ui/MarketFlag";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import {
  PlaceHoldModal,
  type HoldSelectableLot,
} from "../components/PlaceHoldModal";
import { ResidueBounds } from "../components/ResidueBounds";
import { TraceAuditDetails } from "../components/TraceAuditDetails";
import {
  TraceJourneySection,
  TraceMilestoneStrip,
  type TraceJourneyCustodyEvent,
  type TraceJourneyOperation,
} from "../components/TraceJourneySection";
import { TraceLabStart } from "../components/TraceLabStart";
import { TraceSafetySummaryCard } from "../components/TraceSafetySummaryCard";
import { TraceSourceTable } from "../components/TraceSourceTable";
import { useTraceExportMarket } from "../hooks/useTraceExportMarket";
import { useTraceSafetySummary } from "../hooks/useTraceSafetySummary";
import {
  buildTraceFlowGraph,
  traceLotOrder,
  traceStageLabel,
} from "../model/traceFlow";
import {
  nonHoldRestrictionLabel,
  summarizeLotTraceHoldState,
} from "../model/traceHoldState";
import {
  buildLotSourceSummary,
  formatCompactKg,
} from "../model/traceSourceSummary";
import { riskPaths } from "../paths";
import { traceContainerStatus, tracePlanStatus } from "../model/tracePresentation";

const pageSize = 25;
const uuidRegex = /^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$/;
const fieldStyle =
  "rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised";
const filterField = `w-full ${fieldStyle}`;
const tableClass =
  "overflow-x-auto rounded-2xl border border-ink-tertiary/20 bg-surface-base shadow-xs dark:bg-surface-raised";
const tableHeader =
  "border-b border-ink-tertiary/15 bg-surface-raised font-semibold uppercase tracking-wider text-ink-secondary dark:bg-surface-overlay";
const tableCell = "px-4 py-3";
const tableRow =
  "transition-colors hover:bg-surface-raised/60 dark:hover:bg-surface-overlay/40";
const paginationButton =
  "rounded-lg border border-ink-tertiary/20 px-3 py-2 disabled:opacity-40";

interface TraceStart {
  id: string;
  code: string;
  stage: string;
}

interface TraceResult {
  traceId: string;
  schemaVersion?: number;
  complete: boolean;
  asOf: string;
  sourceContributionsVisible?: boolean;
  positivePathCoverage?: string;
  containerCoverage?: string;
  findings?: string[];
  root?: { id: string };
  labOrigin?: { reportId: string; resultId: string; lotId: string };
  loadingEdges?: LoadingEdge[];
  actualContainers?: {
    containerId: string;
    code: string;
    linkedLoadedKg: string;
    sourceLoadedKg?: string | null;
    status: string;
    version?: number;
    basis?: string;
    held: boolean;
    restricted?: boolean;
  }[];
  affectedPlans?: {
    proposalId: string;
    planId: string;
    version: number;
    containerId: string;
    containerCode: string;
    containerVersion?: number;
    status: string;
    activeApproval?: boolean;
    basis?: string;
  }[];
  corrections?: {
    id: string;
    status: string;
    originalOperationId: string;
    replacementOperationId: string | null;
  }[];
  operations?: TraceJourneyOperation[];
  custodyEvents?: TraceJourneyCustodyEvent[];
  lots: {
    id: string;
    code: string;
    stage: string;
    ownerId?: string;
    riceVariety?: string | null;
    riceVarietyId?: string | null;
    varietyStatus?: string | null;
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
  }[];
  edges: {
    inputLotId: string;
    outputLotId: string;
    operationId?: string | null;
    relationType?: string;
    kind?: string;
    inputConsumedKg: string;
    outputProducedKg?: string;
  }[];
  sources: {
    lotId: string;
    lotCode?: string;
    provenance: {
      sourceRecordId?: string;
      procurementId?: string;
      procurementItemId?: string;
      procurementCode: string;
      plotId: string;
      farmerId: string;
      seasonId?: string;
      plotSeasonId?: string;
      expectedKg?: string;
      originalValue?: string;
      originalUnit?: string;
      riceVariety: string;
      currentReferenceLabels?: {
        farmerCode?: string;
        farmerName?: string;
        plotCode?: string;
        seasonName?: string;
      };
    } | null;
  }[];
}

function buildSelectedLabSummary(
  report: string | null,
  labResult: string | null,
  reportData:
    | {
        reportNumber: string;
        laboratoryName: string;
        resultSets?: {
          statedSampleCode?: string | null;
          laboratorySampleReference?: string | null;
          results?: {
            id: string;
            testLabel: string;
            numericValue?: string | null;
            unit?: string | null;
            originalResultText: string;
          }[];
        }[];
      }
    | undefined,
) {
  if (!report || !labResult || !reportData) return null;
  for (const rs of reportData.resultSets ?? []) {
    const matched = rs.results?.find((item) => item.id === labResult);
    if (matched) {
      return {
        reportNumber: reportData.reportNumber,
        laboratoryName: reportData.laboratoryName,
        sampleCode: rs.statedSampleCode ?? rs.laboratorySampleReference,
        testLabel: matched.testLabel,
        value: matched.numericValue
          ? `${matched.numericValue} ${matched.unit ?? ""}`.trim()
          : matched.originalResultText,
      };
    }
  }
  return {
    reportNumber: reportData.reportNumber,
    laboratoryName: reportData.laboratoryName,
    sampleCode: null,
    testLabel: null,
    value: null,
  };
}

export function TraceabilityPage() {
  const text = useWorkflowText();
  const locale: "vi" | "en" = text("vi", "en") === "en" ? "en" : "vi";
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const canReadLab = user?.permissions.some(
    (p) => p === "lab.read" || p === "lab.write",
  );
  const canSources =
    user?.role === "CUSTOMER_MANAGER" ||
    Boolean(user?.permissions.includes("trace.read.all"));
  const canIssueHold =
    user?.role === "CUSTOMER_MANAGER" &&
    Boolean(user?.permissions.includes("holds.manage"));
  const canOpenContainerTrace = canAccessContainerTrace(user);
  const canOpenPlan = user?.role !== "CUSTOMER_EXPORT_OFFICER" &&
    Boolean(user?.permissions.includes("export-orders.read"));
  const canEvaluateResidue = Boolean(
    user?.permissions.includes("residue.evaluate"),
  );
  const canReadSpray = Boolean(
    user?.permissions.some((p) => p === "farms.read" || p === "farms.write"),
  );
  const canReadSamples = Boolean(
    user?.permissions.some((p) =>
      ["purchases.write", "farms.read", "lab.read", "lab.write"].includes(p),
    ),
  );
  const canReadExportOrders = Boolean(
    user?.permissions.includes("export-orders.read"),
  );

  const containerLink = (containerId: string, status?: string) =>
    canOpenContainerTrace
      ? `${riskPaths.containerTrace}?container=${encodeURIComponent(containerId)}`
      : containerPath(
          status === "CLOSED" ? exportPaths.dossier : exportPaths.loading,
          containerId,
        );

  const [choosingLab, setChoosingLab] = useState(false);
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState("all");
  const [facilityId, setFacilityId] = useState("");
  const [locationId, setLocationId] = useState("");
  const [manualLotId, setManualLotId] = useState("");
  const [page, setPage] = useState(1);
  const [runLabKey, setRunLabKey] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [secondaryControlsOpen, setSecondaryControlsOpen] = useState(false);
  const [journeyOpen, setJourneyOpen] = useState(false);
  const [holdModalOpen, setHoldModalOpen] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const pendingLotIdRef = useRef<string | null>(null);

  const resultRegion = useRef<HTMLDivElement>(null);
  const rawLotParam = params.get("lotId") ?? "";
  const invalidLotParam = Boolean(rawLotParam && !uuidRegex.test(rawLotParam));
  const lot = invalidLotParam ? "" : rawLotParam;
  const report = params.get("reportId");
  const labResult = params.get("resultId");
  const incompleteLab = Boolean(report) !== Boolean(labResult);
  const labSelectionKey = report && labResult ? `${report}:${labResult}` : null;

  const direction =
    !canSources || (report && labResult)
      ? "forward"
      : params.get("direction") === "backward"
        ? "backward"
        : "forward";
  const view = params.get("view") === "history" ? "history" : "current";
  const traceScopeKey = `${user?.id ?? "anon"}:${user?.organizationId ?? "none"}:${lot}:${labSelectionKey ?? ""}:${direction}:${view}`;

  const [residueSelection, setResidueSelection] = useState<{
    traceKey: string;
    lotId: string;
  }>({ traceKey: "", lotId: "" });
  const selectedResidueLotId =
    residueSelection.traceKey === traceScopeKey ? residueSelection.lotId : "";
  const setSelectedResidueLotId = (lotId: string) =>
    setResidueSelection({ traceKey: traceScopeKey, lotId });

  const setup = useQuery({
    queryKey: ["trace-lookups", user?.id, user?.organizationId],
    queryFn: () => ledgerEndpoints.getLookups() as Promise<SetupApiResponse>,
  });

  const labReportDetail = useQuery({
    queryKey: ["trace-selected-lab-report", user?.id, report],
    queryFn: () => labReportEndpoints.getLabReport(report!),
    enabled: Boolean(canReadLab && report && labResult),
    retry: false,
  });

  const selectedLabSummary = buildSelectedLabSummary(
    report,
    labResult,
    labReportDetail.data,
  );

  const list = useQuery({
    queryKey: [
      "trace-starts",
      user?.id,
      user?.organizationId,
      search,
      mode,
      facilityId,
      locationId,
      page,
    ],
    queryFn: async () =>
      (await ledgerEndpoints.getTraceStarts({
        Mode: mode,
        Search: search,
        FacilityId: facilityId || undefined,
        LocationId: locationId || undefined,
        Page: page,
        PageSize: pageSize,
      })) as { items: TraceStart[]; totalCount: number },
  });

  const labReadyToTrace = Boolean(
    labSelectionKey && runLabKey === labSelectionKey,
  );

  const trace = useQuery({
    queryKey: [
      "ledger-trace",
      user?.id,
      user?.organizationId,
      lot,
      report,
      labResult,
      direction,
      view,
      runLabKey,
    ],
    enabled: !incompleteLab && Boolean(lot || labReadyToTrace),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: Infinity,
    queryFn: async () => {
      const next = (
        report && labResult
          ? await ledgerEndpoints.traceLotFromLab({
              reportId: report,
              resultId: labResult,
              view,
            })
          : await ledgerEndpoints.traceLot({
              lotId: lot,
              direction,
              view,
            })
      ) as TraceResult;
      if (next.schemaVersion != null && next.schemaVersion !== 2) {
        throw new Error(
          text(
            `Phiên bản lược đồ truy vết không được hỗ trợ (v${next.schemaVersion}).`,
            `Unsupported trace schema version (v${next.schemaVersion}).`,
          ),
        );
      }
      return next;
    },
  });

  const r = useMemo(() => {
    if (trace.error || !trace.data) return undefined;
    if (canSources && trace.data.sourceContributionsVisible !== false) return trace.data;
    return {
      ...trace.data,
      sourceContributionsVisible: false,
      actualContainers: trace.data.actualContainers?.map((container) => ({
        ...container,
        sourceLoadedKg: undefined,
      })),
      loadingEdges: trace.data.loadingEdges?.map((edge) => ({
        ...edge,
        lines: edge.lines.map((line) => ({ ...line, sourceContributions: undefined })),
      })),
    };
  }, [canSources, trace.data, trace.error]);
  const focusRootLotId = r?.root?.id || lot;
  const orderedLots = useMemo(
    () =>
      r?.lots
        ? traceLotOrder(r.lots, r.edges ?? [], focusRootLotId || undefined)
        : [],
    [r, focusRootLotId],
  );
  const focusLot = useMemo(
    () =>
      r?.lots.find((item) => item.id === focusRootLotId) ??
      orderedLots[0] ??
      null,
    [r?.lots, focusRootLotId, orderedLots],
  );
  const edgesList = useMemo(() => r?.edges ?? [], [r?.edges]);
  const operationsList = useMemo(() => r?.operations ?? [], [r?.operations]);
  const custodyList = useMemo(() => r?.custodyEvents ?? [], [r?.custodyEvents]);

  const names = useMemo(
    () => new Map((r?.lots ?? []).map((l) => [l.id, l.code])),
    [r?.lots],
  );
  const facilityNames = useMemo(
    () => new Map((setup.data?.facilities ?? []).map((f) => [f.id, f.name])),
    [setup.data?.facilities],
  );
  const locationNames = useMemo(
    () => new Map((setup.data?.locations ?? []).map((l) => [l.id, l.name])),
    [setup.data?.locations],
  );

  const availableLocations = useMemo(() => {
    const all = setup.data?.locations ?? [];
    return facilityId ? all.filter((l) => l.facilityId === facilityId) : all;
  }, [setup.data?.locations, facilityId]);

  const effectiveResidueLotId = useMemo(() => {
    const lotsList = r?.lots ?? [];
    if (!lotsList.length) return "";
    if (
      selectedResidueLotId &&
      lotsList.some((item) => item.id === selectedResidueLotId)
    ) {
      return selectedResidueLotId;
    }
    if (r?.root?.id && lotsList.some((item) => item.id === r.root!.id)) {
      return r.root.id;
    }
    if (lot && lotsList.some((item) => item.id === lot)) {
      return lot;
    }
    return lotsList[0].id;
  }, [selectedResidueLotId, r, lot]);

  const selectedResidueLot = useMemo(
    () => r?.lots.find((item) => item.id === effectiveResidueLotId) ?? null,
    [r?.lots, effectiveResidueLotId],
  );

  const sourceSummary = useMemo(
    () =>
      buildLotSourceSummary({
        lots: r?.lots ?? [],
        sources: r?.sources ?? [],
        focusLotId: focusRootLotId || undefined,
        sourceContributionsVisible: r?.sourceContributionsVisible,
        locale,
      }),
    [
      r?.lots,
      r?.sources,
      r?.sourceContributionsVisible,
      focusRootLotId,
      locale,
    ],
  );

  const actualContainerIds = useMemo(
    () => (r?.actualContainers ?? []).map((c) => c.containerId),
    [r?.actualContainers],
  );
  const plannedContainerIds = useMemo(
    () => (r?.affectedPlans ?? []).map((p) => p.containerId),
    [r?.affectedPlans],
  );

  const exportMarket = useTraceExportMarket({
    mode: "lot",
    enabled: Boolean(r),
    direction,
    userId: user?.id,
    organizationId: user?.organizationId,
    canReadOrders: canReadExportOrders,
    actualContainerIds,
    plannedContainerIds,
    refreshNonce,
  });

  const safetySummary = useTraceSafetySummary({
    scopeKey: `${traceScopeKey}:${r?.traceId ?? ""}`,
    userId: user?.id,
    organizationId: user?.organizationId,
    plotSeasonIds: sourceSummary.uniquePlotSeasonIds,
    sourceRecordIds: sourceSummary.uniqueSourceRecordIds,
    canReadSpray,
    canReadSamples,
    canReadLab: Boolean(canReadLab),
    enabled: Boolean(r),
    refreshNonce,
  });

  const flowLayout = useMemo(() => {
    if (!r) return null;
    return buildTraceFlowGraph({
      lots: r.lots,
      edges: r.edges,
      operations: r.operations ?? [],
      custodyEvents: r.custodyEvents ?? [],
      loadingEdges: r.loadingEdges ?? [],
      actualContainers: r.actualContainers ?? [],
      rootLotId: r.root?.id || lot,
      facilityNames,
      locationNames,
      locale,
    });
  }, [r, lot, facilityNames, locationNames, locale]);

  const holdSelectableLots = useMemo<HoldSelectableLot[]>(() => {
    if (!r) return [];
    return r.lots.map((item) => ({
      id: item.id,
      code: item.code,
      ownerId: item.ownerId,
      facilityId: item.positions?.[0]?.facilityId ?? null,
      stage: item.stage,
    }));
  }, [r]);

  const holdSummary = useMemo(
    () => summarizeLotTraceHoldState(focusLot, orderedLots),
    [focusLot, orderedLots],
  );

  const refreshing =
    list.isFetching ||
    trace.isFetching ||
    safetySummary.isLoading ||
    exportMarket.status === "loading";
  const refreshLabel = text("Làm mới dữ liệu", "Refresh data");
  const updateSearch = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  const handleRefresh = () => {
    const uid = user?.id ?? "anon";
    const oid = user?.organizationId ?? "none";
    const userKey = `${uid}:${oid}`;
    for (const psId of sourceSummary.uniquePlotSeasonIds) {
      void queryClient.invalidateQueries({
        queryKey: ["trace-spray-list", uid, oid, psId],
      });
    }
    void queryClient.invalidateQueries({
      queryKey: ["trace-spray-detail", uid, oid],
    });
    for (const srcId of sourceSummary.uniqueSourceRecordIds) {
      void queryClient.invalidateQueries({
        queryKey: ["trace-source-samples", uid, oid, srcId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["trace-source-samples-inf", uid, oid, srcId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["trace-source-lab-reports", uid, oid, srcId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["trace-source-lab-reports-inf", uid, oid, srcId],
      });
    }
    void queryClient.invalidateQueries({
      queryKey: ["trace-sample-handovers", uid, oid],
    });
    for (const cid of [...actualContainerIds, ...plannedContainerIds]) {
      void queryClient.invalidateQueries({
        queryKey: ["trace-export-container", userKey, cid],
      });
    }
    for (const dest of exportMarket.destinations) {
      void queryClient.invalidateQueries({
        queryKey: ["trace-export-order", userKey, dest.orderId],
      });
    }
    setRefreshNonce((n) => n + 1);
    void list.refetch();
    if (trace.isEnabled) void trace.refetch();
  };

  const selectLot = (id: string) => {
    setRunLabKey(null);
    setPickerOpen(false);
    setJourneyOpen(false);
    setSelectedResidueLotId(id);
    pendingLotIdRef.current = id;
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("reportId");
        next.delete("resultId");
        next.set("lotId", id);
        if (!next.get("direction")) next.set("direction", direction);
        if (!next.get("view")) next.set("view", view);
        return next;
      },
      { preventScrollReset: true },
    );
    if (window.matchMedia("(max-width: 1023px)").matches) {
      resultRegion.current?.focus({ preventScroll: true });
      resultRegion.current?.scrollIntoView?.({ block: "start" });
    }
  };

  const updateFilter = (key: "direction" | "view", value: string) => {
    const safeValue = key === "direction" && !canSources ? "forward" : value;
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (pendingLotIdRef.current && !next.get("reportId")) {
          next.set("lotId", pendingLotIdRef.current);
        }
        next.set(key, safeValue);
        return next;
      },
      { preventScrollReset: true },
    );
  };

  const itemsCount = list.data?.items.length ?? 0;
  const totalCount = list.data?.totalCount ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const from = itemsCount ? (page - 1) * pageSize + 1 : 0;
  const to = (page - 1) * pageSize + itemsCount;

  const showFullPicker = !r || pickerOpen;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-tertiary/15 pb-3">
        <div>
          <h1 className="font-display text-xl font-bold text-ink-primary sm:text-2xl">
            {text("Truy xuất nguồn gốc", "Lot traceability")}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canOpenContainerTrace && (
            <Link
              to={riskPaths.containerTrace}
              className="rounded-xl border border-ink-tertiary/20 bg-surface-base px-3.5 py-2 text-xs font-semibold text-accent-primary hover:bg-surface-raised"
            >
              {text("Truy xuất container", "Trace container")}
            </Link>
          )}
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            title={refreshLabel}
            aria-label={refreshLabel}
            className="rounded-full border border-ink-tertiary/20 bg-surface-base p-2 text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink-primary"
          >
            <ArrowsClockwise
              size={16}
              aria-hidden="true"
              className={refreshing ? "motion-safe:animate-spin" : undefined}
            />
          </button>
        </div>
      </header>

      {incompleteLab && (
        <Feedback
          error={
            new Error(
              text(
                "Liên kết truy vết phòng lab cần cả mã báo cáo và mã kết quả đã xác nhận.",
                "A lab trace link requires both a confirmed report ID and result ID.",
              ),
            )
          }
        />
      )}

      {invalidLotParam && (
        <Feedback
          error={
            new Error(
              text(
                "Tham số ?lotId trên URL không đúng định dạng UUID hợp lệ.",
                "The ?lotId URL parameter is not a valid UUID.",
              ),
            )
          }
        />
      )}

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-ink-tertiary/20 bg-surface-base px-3 py-2 text-xs shadow-xs dark:bg-surface-raised">
        {r && (
          <button
            type="button"
            aria-expanded={pickerOpen}
            onClick={() => setPickerOpen((open) => !open)}
            className="inline-flex items-center gap-1.5 rounded-full border border-accent-primary/30 bg-accent-primary/10 px-3 py-1.5 font-semibold text-accent-primary hover:bg-accent-primary/15"
          >
            {pickerOpen ? (
              <CaretUp size={13} aria-hidden="true" />
            ) : (
              <CaretDown size={13} aria-hidden="true" />
            )}
            <span>
              {pickerOpen
                ? text("Thu gọn chọn lô", "Hide lot selector")
                : text("Đổi lô", "Change lot")}
            </span>
          </button>
        )}

        <select
          aria-label={text("Hướng truy vết", "Trace direction")}
          className={`${fieldStyle} max-w-full py-1.5`}
          disabled={Boolean(report && labResult)}
          value={direction}
          onChange={(e) => updateFilter("direction", e.target.value)}
        >
          <option value="forward">{text("Xuôi dòng", "Forward")}</option>
          {canSources && (
            <option value="backward">{text("Ngược dòng", "Backward")}</option>
          )}
        </select>

        {r && (
          <button
            type="button"
            aria-expanded={secondaryControlsOpen}
            aria-controls="trace-secondary-controls"
            onClick={() => setSecondaryControlsOpen((open) => !open)}
            className="inline-flex items-center gap-1 rounded-full border border-ink-tertiary/25 bg-surface-raised px-3 py-1.5 font-semibold text-ink-primary sm:hidden"
          >
            <CaretDown size={13} aria-hidden="true" />
            {text("Tùy chọn", "Options")}
          </button>
        )}
        <div
          id="trace-secondary-controls"
          className={`${r && !secondaryControlsOpen ? "hidden sm:flex" : "flex"} w-full flex-wrap items-center gap-2 sm:w-auto`}
        >
          <select
            aria-label={text("Phạm vi thời gian", "View")}
            className={`${fieldStyle} max-w-full py-1.5`}
            value={view}
            onChange={(e) => updateFilter("view", e.target.value)}
          >
            <option value="current">{text("Hiện tại", "Current")}</option>
            <option value="history">{text("Lịch sử", "History")}</option>
          </select>

          {canReadLab && (
            <button
              type="button"
              onClick={() => setChoosingLab((open) => !open)}
              className="inline-flex items-center gap-1.5 rounded-full border border-ink-tertiary/25 bg-surface-raised px-3 py-1.5 font-semibold text-ink-primary hover:bg-surface-overlay"
            >
              <Flask size={13} className="text-accent-primary" aria-hidden="true" />
              <span>
                {choosingLab
                  ? text("Ẩn chọn kết quả lab", "Hide lab selector")
                  : text("Chọn kết quả xét nghiệm", "Choose lab result")}
              </span>
            </button>
          )}
          {canIssueHold && r && orderedLots.length > 0 && (
            <button
              type="button"
              onClick={() => setHoldModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-accent-danger px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-accent-danger/90"
            >
              <ShieldWarning size={14} weight="fill" aria-hidden="true" />
              <span>{text("Đặt HOLD kèm chứng cứ", "Place HOLD with evidence")}</span>
            </button>
          )}
        </div>
      </div>

      {canReadLab && choosingLab && (
        <TraceLabStart
          onSelect={(reportId, resultId) => {
            setRunLabKey(null);
            setPickerOpen(false);
            setParams(
              { reportId, resultId, view },
              { preventScrollReset: true },
            );
            setChoosingLab(false);
          }}
        />
      )}

      {report && labResult && (
        <div className="rounded-xl border border-accent-primary/25 bg-accent-primary/5 p-3.5 text-xs space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <p className="flex items-center gap-1.5 font-semibold text-accent-primary">
                <Flask size={15} aria-hidden="true" />
                <span>
                  {text(
                    "Điểm bắt đầu từ kết quả kiểm nghiệm lab đã chọn",
                    "Selected laboratory result start point",
                  )}
                </span>
              </p>
              {selectedLabSummary ? (
                <p className="text-ink-primary">
                  <strong>{selectedLabSummary.reportNumber}</strong> ·{" "}
                  {selectedLabSummary.laboratoryName}
                  {selectedLabSummary.sampleCode
                    ? ` · ${selectedLabSummary.sampleCode}`
                    : ""}
                  {selectedLabSummary.testLabel
                    ? ` · ${selectedLabSummary.testLabel}: ${selectedLabSummary.value}`
                    : ""}
                </p>
              ) : (
                <p className="text-ink-secondary">
                  {labReportDetail.isError
                    ? text("Không thể tải thông tin kết quả Lab", "Unable to load lab result information")
                    : text("Đang tải thông tin kết quả Lab…", "Loading lab result information…")}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={trace.isFetching}
              onClick={() => {
                setRunLabKey(labSelectionKey);
                if (labReadyToTrace) void trace.refetch();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-accent-primary/90 disabled:opacity-50"
            >
              <Play size={14} weight="fill" aria-hidden="true" />
              <span>
                {trace.isFetching
                  ? text("Đang truy vết...", "Running trace...")
                  : text("Chạy truy vết", "Run trace")}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Lot Selector Panel (expanded when no result yet or when user clicks "Đổi lô") */}
      {showFullPicker && (
        <section
          aria-labelledby="trace-lots-heading"
          className="space-y-3 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-4 shadow-xs dark:bg-surface-raised"
        >
          <Feedback error={list.error} />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="trace-lots-heading"
              className="font-display text-base font-semibold text-ink-primary"
            >
              {text("Danh sách lô", "Lot list")}
            </h2>
            {list.data && (
              <p className="text-xs text-ink-secondary">
                {text(
                  `Trang hiện tại: ${list.data.items.length} lô · Tổng cộng ${list.data.totalCount} lô`,
                  `This page: ${list.data.items.length} lots · ${list.data.totalCount} total`,
                )}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <MagnifyingGlass
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-tertiary"
              />
              <input
                type="text"
                maxLength={200}
                aria-label={text("Tìm mã lô", "Search lot code")}
                placeholder={text("Tìm theo mã lô...", "Search by lot code...")}
                value={search}
                onChange={(e) => updateSearch(e.target.value)}
                className={`pe-9 ps-10 placeholder:text-ink-tertiary ${filterField}`}
              />
              {search && (
                <button
                  type="button"
                  aria-label={text("Xóa tìm kiếm", "Clear search")}
                  onClick={() => updateSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-ink-tertiary hover:text-ink-primary"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>

            <select
              aria-label={text("Loại lô", "Lot scope")}
              className={filterField}
              value={mode}
              onChange={(e) => {
                setMode(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">{text("Tất cả lô", "All lots")}</option>
              <option value="pools">
                {text("Tồn kho hiện tại", "Current pools")}
              </option>
              <option value="sources">
                {text("Lô thu mua", "Procurement sources")}
              </option>
            </select>

            <select
              aria-label={text("Cơ sở", "Facility")}
              className={filterField}
              value={facilityId}
              onChange={(e) => {
                setFacilityId(e.target.value);
                setLocationId("");
                setPage(1);
              }}
            >
              <option value="">{text("Tất cả cơ sở", "All facilities")}</option>
              {(setup.data?.facilities ?? []).map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>

            <select
              aria-label={text("Silo / Vị trí kho", "Silo / Location")}
              className={filterField}
              value={locationId}
              onChange={(e) => {
                setLocationId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">
                {text("Tất cả vị trí / silo", "All silos / locations")}
              </option>
              {availableLocations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </div>

          {list.isPending ? (
            <div className="flex justify-center py-8">
              <GrainLoader
                label={text("Đang tải danh sách lô...", "Loading lots...")}
              />
            </div>
          ) : (
            list.data &&
            (list.data.items.length ? (
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="trace-lots-heading"
                className={`${tableClass} max-h-72 overflow-y-auto`}
              >
                <table className="w-full border-collapse text-left text-xs">
                  <caption className="sr-only">
                    {text("Danh sách lô để truy vết", "Lots available for tracing")}
                  </caption>
                  <thead className={`${tableHeader} sticky top-0 z-10`}>
                    <tr>
                      <th scope="col" className={tableCell}>
                        {text("Mã lô", "Lot code")}
                      </th>
                      <th scope="col" className={tableCell}>
                        {text("Công đoạn", "Stage")}
                      </th>
                      <th scope="col" className={`${tableCell} text-left`}>
                        {text("Thao tác", "Action")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-tertiary/10">
                    {list.data.items.map((item) => {
                      const selected = lot === item.id && !(report && labResult);
                      return (
                        <tr
                          key={item.id}
                          className={`${tableRow} ${selected ? "bg-accent-primary/5" : ""}`}
                        >
                          <th scope="row" className={tableCell}>
                            <span className="inline-block break-all rounded-md bg-accent-primary/10 px-2 py-0.5 font-mono font-bold text-accent-primary">
                              {item.code}
                            </span>
                          </th>
                          <td className={tableCell}>
                            <span className="inline-block rounded-full border border-ink-tertiary/20 bg-surface-raised px-2 py-0.5 font-semibold text-ink-secondary dark:bg-surface-overlay">
                              {traceStageLabel(item.stage, locale)}
                            </span>
                          </td>
                          <td className={`${tableCell} text-left`}>
                            <button
                              type="button"
                              aria-pressed={selected}
                              aria-label={text(
                                `Truy vết ${item.code}`,
                                `Trace ${item.code}`,
                              )}
                              onClick={() => selectLot(item.id)}
                              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-ink-tertiary/20 bg-surface-base px-2.5 py-1 font-semibold shadow-xs transition-colors hover:bg-surface-raised aria-pressed:border-accent-primary/40 aria-pressed:text-accent-primary"
                            >
                              <Eye size={14} aria-hidden="true" />
                              {text("Truy vết", "Trace")}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-ink-tertiary/20 bg-surface-raised/30 py-8 text-center">
                <p className="text-xs font-semibold text-ink-primary">
                  {text("Không có lô phù hợp", "No matching lots")}
                </p>
                <p className="mt-1 text-xs text-ink-secondary">
                  {text(
                    "Thử thay đổi từ khóa hoặc bộ lọc lô.",
                    "Try another search or lot scope.",
                  )}
                </p>
              </div>
            ))
          )}

          {totalCount > 0 && (
            <nav
              aria-label={text("Phân trang", "Pagination")}
              className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary"
            >
              <span>
                {text(
                  `Hiển thị ${from}–${to} trong số ${totalCount}`,
                  `Showing ${from}–${to} of ${totalCount}`,
                )}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page === 1 || list.isFetching}
                  onClick={() => setPage(page - 1)}
                  className={paginationButton}
                >
                  {text("Trước", "Previous")}
                </button>
                <span className="font-mono">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages || list.isFetching}
                  onClick={() => setPage(page + 1)}
                  className={paginationButton}
                >
                  {text("Sau", "Next")}
                </button>
              </div>
            </nav>
          )}

          <details className="border-t border-ink-tertiary/10 pt-2 text-xs">
            <summary className="cursor-pointer font-semibold text-ink-secondary hover:text-ink-primary">
              {text("Nhập nâng cao (UUID lô)", "Advanced input (Lot UUID)")}
            </summary>
            <form
              className="mt-2 flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = manualLotId.trim();
                if (uuidRegex.test(cleaned)) {
                  selectLot(cleaned);
                }
              }}
            >
              <input
                type="text"
                aria-label={text("Nhập UUID lô thủ công", "Manual lot UUID")}
                placeholder={text(
                  "Dán UUID lô trực tiếp...",
                  "Paste a lot UUID directly...",
                )}
                value={manualLotId}
                onChange={(e) => setManualLotId(e.target.value)}
                className={`flex-1 font-mono ${filterField}`}
              />
              <button
                type="submit"
                disabled={!uuidRegex.test(manualLotId.trim())}
                className="rounded-lg border border-ink-tertiary/20 bg-surface-raised px-3 py-1.5 text-xs font-semibold text-ink-primary hover:bg-surface-overlay disabled:opacity-40"
              >
                {text("Truy vết UUID", "Trace UUID")}
              </button>
            </form>
          </details>
        </section>
      )}

      {/* Trace Result Region */}
      <div
        ref={resultRegion}
        tabIndex={-1}
        aria-live="polite"
        className="min-w-0 space-y-4 focus:outline-none"
      >
        {trace.isEnabled ? (
          <>
            {trace.error && <Feedback error={trace.error} />}
            {trace.isFetching && !r && (
              <div className="flex justify-center py-12">
                <GrainLoader
                  size="md"
                  label={text(
                    "Đang truy vết dòng di chuyển hai chiều...",
                    "Tracing bidirectional lineage...",
                  )}
                />
              </div>
            )}

            {r && (
              <div className="space-y-4">
                {!r.complete && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-accent-warning/40 bg-functional-stale-bg p-3 text-xs text-accent-warning"
                  >
                    <WarningCircle
                      size={16}
                      weight="fill"
                      className="mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                    <p>
                      {text(
                        "Truy xuất một phần — dữ liệu hiện có vẫn được hiển thị bên dưới.",
                        "Partial trace — available lots, sources, and milestones are still displayed below.",
                      )}
                    </p>
                  </div>
                )}

                {r.positivePathCoverage === "PARTIAL_LEGACY" && (
                  <p
                    role="status"
                    className="rounded-xl border border-functional-stale-border/40 bg-functional-stale-bg p-3 text-xs text-ink-primary"
                  >
                    {text(
                      "Một số liên kết lịch sử chưa có phân bổ nguồn đầy đủ.",
                      "Some historical relationships have incomplete source allocations.",
                    )}
                  </p>
                )}

                {/* Quick Trace Summary (Overview + Milestone Strip) */}
                <section
                  aria-label={text(
                    "Tóm tắt Truy xuất nhanh",
                    "Quick Trace Summary",
                  )}
                  className="space-y-2.5 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-3 shadow-xs dark:bg-surface-raised sm:p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-mono text-lg font-bold text-ink-primary">
                          {focusLot?.code ?? lot}
                        </h2>
                        {focusLot?.stage && (
                          <span className="rounded-full border border-ink-tertiary/20 bg-surface-raised px-2.5 py-0.5 text-xs font-semibold text-ink-secondary">
                            {traceStageLabel(focusLot.stage, locale)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {holdSummary.direct && (
                        <StatusBadge
                          status="HOLD"
                          size="sm"
                          label={text("HOLD trực tiếp", "Direct HOLD")}
                        />
                      )}
                      {holdSummary.inherited && (
                        <StatusBadge
                          status="STALE"
                          size="sm"
                          label={text("HOLD kế thừa", "Inherited HOLD")}
                        />
                      )}
                      {!holdSummary.direct &&
                        !holdSummary.inherited &&
                        holdSummary.effectiveOnly && (
                          <StatusBadge
                            status="STALE"
                            size="sm"
                            label={text("HOLD có hiệu lực", "Effective HOLD")}
                          />
                        )}
                      {!holdSummary.direct &&
                        !holdSummary.inherited &&
                        !holdSummary.effectiveOnly &&
                        holdSummary.anyLineageHold && (
                          <StatusBadge
                            status="STALE"
                            size="sm"
                            label={text(
                              "Có lô liên quan bị HOLD",
                              "Related lineage HOLD",
                            )}
                          />
                        )}
                      {!holdSummary.anyLineageHold && (
                        <span className="rounded-full border border-ink-tertiary/20 bg-surface-raised px-2.5 py-0.5 text-xs font-medium text-ink-secondary">
                          {text("Không ghi nhận HOLD", "No HOLD recorded")}
                        </span>
                      )}
                      {holdSummary.lineageNonHoldRestrictions.map((code) => (
                        <StatusBadge
                          key={code}
                          status="PENDING"
                          size="sm"
                          label={nonHoldRestrictionLabel(code, locale)}
                        />
                      ))}
                    </div>
                  </div>

                  {r.labOrigin && (
                    <p className="text-xs">
                      <Link
                        className="font-semibold text-accent-primary underline"
                        to={labResultPath(r.labOrigin.reportId)}
                      >
                        {text("Kết quả lab khởi đầu", "Starting lab report")}
                      </Link>
                        {(selectedLabSummary?.sampleCode || selectedLabSummary?.testLabel) && (
                          <span className="text-ink-secondary">
                            {" · "}{selectedLabSummary.sampleCode || selectedLabSummary.testLabel}
                          </span>
                        )}
                    </p>
                  )}

                  {direction === "forward" && (
                    <div className="grid gap-2">
                      {!!r.actualContainers?.length && (
                        <section className="space-y-2 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-4 shadow-xs dark:bg-surface-raised">
                          <h3 className="text-xs font-semibold text-ink-primary">
                            {text(
                              "Container đã thực xếp bị ảnh hưởng",
                              "Affected actual containers",
                            )}
                          </h3>
                          <ul className="space-y-1.5 text-xs">
                            {r.actualContainers.map((container) => {
                              const state = traceContainerStatus(container.status, text);
                              return (
                                <li
                                  key={container.containerId}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink-tertiary/15 bg-surface-raised/40 px-3 py-2"
                                >
                                  <div className="flex flex-wrap items-center gap-2">
                                    <Link
                                      className="font-mono font-bold text-accent-primary underline"
                                      to={containerLink(
                                        container.containerId,
                                        container.status,
                                      )}
                                    >
                                      {container.code}
                                    </Link>
                                    <StatusBadge
                                      status={container.held ? "HOLD" : state.badge}
                                      label={state.label}
                                      size="sm"
                                    />
                                    {container.held && (
                                      <StatusBadge
                                        status="HOLD"
                                        label={text("Container bị HOLD", "Container on HOLD")}
                                        size="sm"
                                      />
                                    )}
                                    {container.restricted && (
                                      <StatusBadge
                                        status="STALE"
                                        label={text(
                                          "Lô đã nạp hạn chế",
                                          "Loaded lot restricted",
                                        )}
                                        size="sm"
                                      />
                                    )}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-3 font-mono text-ink-secondary">
                                    <span>
                                      {text("Khối lượng thực xếp liên quan", "Linked loaded mass")}:{" "}
                                      <strong className="text-ink-primary">
                                        {formatCompactKg(container.linkedLoadedKg, locale)} kg
                                      </strong>
                                    </span>
                                    {container.sourceLoadedKg != null && (
                                      <span className="font-semibold text-accent-primary">
                                        {text(
                                          "Từ nguồn đang truy",
                                          "Attributed from traced source",
                                        )}
                                        : <strong>{formatCompactKg(container.sourceLoadedKg, locale)} kg</strong>
                                      </span>
                                    )}
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        </section>
                      )}

                      {!r.actualContainers?.length && (
                        <p className="text-xs text-ink-secondary">
                          {r.complete && r.containerCoverage !== "NOT_INSTALLED" && r.actualContainers
                            ? text("Chưa có thực xếp được xác nhận", "No confirmed container loading")
                            : text("Chưa đủ dữ liệu thực xếp", "Actual loading coverage incomplete")}
                        </p>
                      )}

                      {!!r.affectedPlans?.length && (
                        <details className="rounded-xl border border-ink-tertiary/20 bg-surface-raised/30 p-3" open={!r.actualContainers?.length}>
                          <summary className="cursor-pointer text-xs font-semibold text-ink-primary">
                              {text(
                                "Phương án dự kiến liên quan",
                                "Related planned allocations",
                              )}
                            {" · "}{r.affectedPlans.length}
                          </summary>
                          <ul className="mt-2 space-y-1.5 text-xs">
                            {r.affectedPlans.map((plan) => (
                              <li
                                key={`${plan.proposalId}:${plan.planId}`}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink-tertiary/15 bg-surface-raised/40 px-3 py-2"
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <Link
                                    className="font-mono font-bold text-accent-primary underline"
                                    to={containerLink(plan.containerId, r.actualContainers?.find((item) => item.containerId === plan.containerId)?.status)}
                                  >
                                    {plan.containerCode}
                                  </Link>
                                  <span className="font-mono text-ink-secondary">
                                    v{plan.version}
                                  </span>
                                  <StatusBadge {...tracePlanStatus(plan.status, text)} size="sm" />
                                  {r.actualContainers?.some((item) => item.containerId === plan.containerId) && (
                                    <span className="text-ink-secondary">
                                      {text("Container đã có thực xếp", "Container has actual loading")}
                                    </span>
                                  )}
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
                        </details>
                      )}
                    </div>
                  )}

                  <TraceSourceTable
                    key={traceScopeKey}
                    summary={sourceSummary}
                    complete={r.complete}
                    positivePathCoverage={r.positivePathCoverage}
                    onTraceFromLab={(rId, resId) => {
                      setRunLabKey(null);
                      pendingLotIdRef.current = null;
                      setParams(
                        { reportId: rId, resultId: resId, view },
                        { preventScrollReset: true },
                      );
                    }}
                  />

                  <TraceSafetySummaryCard safety={safetySummary} />

                  <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                    <div className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 px-3 py-2">
                      <dt className="text-[11px] text-ink-secondary">
                        {text("Khối lượng tạo lô", "Produced mass")}
                      </dt>
                      <dd className="mt-0.5 font-mono text-sm font-bold text-ink-primary">
                        {focusLot
                          ? `${formatCompactKg(focusLot.producedKg, locale)} kg`
                          : "—"}
                      </dd>
                    </div>

                    <div className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 px-3 py-2">
                      <dt className="text-[11px] text-ink-secondary">
                        {sourceSummary.varieties.fromSources
                          ? text("Giống ghi nhận tại nguồn", "Source-recorded variety")
                          : text("Giống lúa", "Rice variety")}
                      </dt>
                      <dd className="mt-0.5 font-semibold text-ink-primary">
                        {sourceSummary.varieties.labels.length > 0
                          ? sourceSummary.varieties.labels.join(", ")
                          : sourceSummary.varieties.isMixed
                            ? text("Hỗn hợp nhiều giống", "Mixed varieties")
                            : "—"}
                      </dd>
                    </div>

                    <div className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 px-3 py-2 sm:col-span-2">
                      <dt className="text-[11px] text-ink-secondary">
                        {text("Thị trường xuất khẩu", "Export market")}
                      </dt>
                      <dd className="mt-0.5 space-y-1 font-semibold text-ink-primary">
                        {exportMarket.status === "resolved" ? (
                          <>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              {exportMarket.destinations.map((d) => {
                                const kindLabel =
                                  d.kind === "planned"
                                    ? text("Dự kiến", "Planned")
                                    : text("Thực xếp", "Actual");
                                return (
                                  <span
                                    key={`${d.orderId}-${d.kind}`}
                                    className="inline-flex items-center gap-1.5"
                                  >
                                    <MarketFlag
                                      code={d.marketCode}
                                      name={d.marketLabel}
                                      size="xs"
                                    />
                                    <span>
                                      {d.marketLabel} ({d.orderCode} · {kindLabel})
                                    </span>
                                  </span>
                                );
                              })}
                            </div>
                            {(exportMarket.hasMore ||
                              exportMarket.failedContainers > 0) && (
                              <div className="flex flex-wrap items-center gap-2 text-[11px] font-normal text-ink-secondary">
                                <span>
                                  {text(
                                    `Đã đọc ${exportMarket.loadedContainers}/${exportMarket.totalContainers} container`,
                                    `Loaded ${exportMarket.loadedContainers}/${exportMarket.totalContainers} containers`,
                                  )}
                                  {exportMarket.failedContainers > 0
                                    ? ` · ${text(`${exportMarket.failedContainers} lỗi tải`, `${exportMarket.failedContainers} failed`)}`
                                    : ""}
                                </span>
                                {exportMarket.hasMore && (
                                  <button
                                    type="button"
                                    onClick={exportMarket.loadMore}
                                    className="rounded-full border border-accent-primary/35 px-2.5 py-0.5 font-semibold text-accent-primary hover:bg-surface-raised"
                                  >
                                    {text("Tải thêm", "Load more")}
                                  </button>
                                )}
                              </div>
                            )}
                          </>
                        ) : exportMarket.status === "unknown_in_scope" ? (
                          <span className="text-ink-secondary">
                            {text(
                              "Chưa xác định trong lần truy xuất này",
                              "Not determined in this trace",
                            )}
                          </span>
                        ) : exportMarket.status === "forbidden" ? (
                          <span className="text-ink-secondary">
                            {text(
                              "Không có quyền xem đơn xuất khẩu",
                              "No permission to view export orders",
                            )}
                          </span>
                        ) : exportMarket.status === "loading" ? (
                          <span className="text-ink-secondary">
                            {text("Đang đọc đơn xuất khẩu...", "Loading export order...")}
                          </span>
                        ) : exportMarket.status === "unavailable" ? (
                          <span className="text-ink-secondary">
                            {text(
                              "Không thể tải thông tin đơn xuất khẩu",
                              "Unable to load export order info",
                            )}
                          </span>
                        ) : (
                          <span className="text-ink-secondary">
                            {text(
                              "Chưa gắn với đơn xuất khẩu",
                              "Not linked to an export order",
                            )}
                          </span>
                        )}
                      </dd>
                    </div>
                  </dl>

                  <TraceMilestoneStrip
                    summary={sourceSummary}
                    sprayDeclarationCount={safetySummary.spray.declarationCount}
                    edges={edgesList}
                    operations={operationsList}
                    loadingEdges={r.loadingEdges ?? []}
                    actualContainers={r.actualContainers ?? []}
                    affectedPlans={r.affectedPlans}
                    onOpenJourney={() => {
                      setJourneyOpen(true);
                      document
                        .getElementById("lot-trace-journey")
                        ?.scrollIntoView?.({ behavior: "smooth", block: "start" });
                    }}
                  />
                </section>

                <TraceJourneySection
                  sectionId="lot-trace-journey"
                  open={journeyOpen}
                  onToggleOpen={setJourneyOpen}
                  summary={sourceSummary}
                  sprayDeclarationCount={safetySummary.spray.declarationCount}
                  lots={orderedLots}
                  edges={edgesList}
                  operations={operationsList}
                  custodyEvents={custodyList}
                  loadingEdges={r.loadingEdges ?? []}
                  actualContainers={r.actualContainers ?? []}
                  affectedPlans={r.affectedPlans}
                  flowLayout={flowLayout}
                  selectedResidueLotId={effectiveResidueLotId}
                  onSelectLot={(id) => setSelectedResidueLotId(id)}
                  facilityNames={facilityNames}
                  locationNames={locationNames}
                  names={names}
                  focusLotId={focusRootLotId}
                />

                {/* Residue bounds evaluation */}
                {canEvaluateResidue && effectiveResidueLotId && (
                  <div className="space-y-2">
                    {orderedLots.length > 1 && (
                      <label className="block space-y-1 text-xs">
                        <span className="font-semibold text-ink-secondary">
                          {text(
                            "Chọn lô trong chuỗi để xem/lưu đánh giá dư lượng",
                            "Select lot in trace to view/save residue bounds",
                          )}
                        </span>
                        <select
                          value={effectiveResidueLotId}
                          onChange={(e) =>
                            setSelectedResidueLotId(e.target.value)
                          }
                          className={`${filterField} pl-3 font-mono`}
                        >
                          {orderedLots.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.code} ({traceStageLabel(item.stage, locale)})
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <ResidueBounds
                      key={r.traceId || traceScopeKey}
                      lotId={effectiveResidueLotId}
                      lotLabel={
                        selectedResidueLot
                          ? `${selectedResidueLot.code} (${traceStageLabel(selectedResidueLot.stage, locale)})`
                          : undefined
                      }
                    />
                  </div>
                )}

                {/* Technical Audit Details */}
                <TraceAuditDetails
                  scopeKey={traceScopeKey}
                  traceId={r.traceId}
                  subjectLabel={text("UUID lô đích", "Target lot UUID")}
                  subjectUuid={focusRootLotId || lot}
                  additionalFields={[
                    ...(r.labOrigin ? [
                      { label: text("UUID phiếu Lab", "Lab report UUID"), value: r.labOrigin.reportId },
                      { label: text("UUID kết quả Lab", "Lab result UUID"), value: r.labOrigin.resultId },
                    ] : []),
                    ...(r.actualContainers ?? []).map((item) => ({
                      label: item.code,
                      value: [
                        item.status,
                        `${item.linkedLoadedKg} kg`,
                        ...(item.sourceLoadedKg != null
                          ? [`${item.sourceLoadedKg} kg`]
                          : []),
                      ].join(" · "),
                    })),
                    ...(r.affectedPlans ?? []).map((plan) => ({
                      label: `${plan.containerCode} · v${plan.version}`,
                      value: plan.status,
                    })),
                  ]}
                  exactTargetMassKg={focusLot?.producedKg}
                  asOf={r.asOf}
                  schemaVersion={r.schemaVersion}
                  positivePathCoverage={r.positivePathCoverage}
                  findings={r.findings}
                  lots={orderedLots}
                  edges={edgesList}
                  operations={operationsList}
                  custodyEvents={custodyList}
                  corrections={r.corrections}
                  zeroAllocations={sourceSummary.zeroAllocations}
                  sourceContributionsVisible={r.sourceContributionsVisible}
                  names={names}
                  facilityNames={facilityNames}
                  locationNames={locationNames}
                  focusLotId={focusRootLotId}
                  selectedLotId={effectiveResidueLotId}
                  onSelectLot={(id) => setSelectedResidueLotId(id)}
                />

                <PlaceHoldModal
                  isOpen={holdModalOpen}
                  onClose={() => setHoldModalOpen(false)}
                  onSuccess={async () => {
                    await trace.refetch();
                  }}
                  traceId={r.traceId}
                  selectableLots={holdSelectableLots}
                  selectableContainers={Array.from(
                    new Map<string, { containerId: string; code: string }>([
                      ...(r.affectedPlans ?? []).map(
                        (
                          plan,
                        ): [string, { containerId: string; code: string }] => [
                          plan.containerId,
                          {
                            containerId: plan.containerId,
                            code: `${plan.containerCode} (${plan.status})`,
                          },
                        ],
                      ),
                      ...(r.actualContainers ?? []).map(
                        (
                          c,
                        ): [string, { containerId: string; code: string }] => [
                          c.containerId,
                          {
                            containerId: c.containerId,
                            code: c.code,
                          },
                        ],
                      ),
                    ]).values(),
                  )}
                  initialLot={
                    holdSelectableLots.find(
                      (item) => item.id === effectiveResidueLotId,
                    ) ??
                    holdSelectableLots[0] ??
                    null
                  }
                />
              </div>
            )}
          </>
        ) : (
          <div className="rounded-xl border border-dashed border-ink-tertiary/20 bg-surface-raised px-4 py-10 text-center dark:bg-surface-overlay">
            <Eye
              size={28}
              aria-hidden="true"
              className="mx-auto mb-3 text-ink-tertiary"
            />
            <p className="text-sm font-semibold text-ink-primary">
              {text("Chưa có kết quả truy vết", "No trace result yet")}
            </p>
            <p className="mt-1 text-xs text-ink-secondary">
              {report && labResult
                ? text(
                    "Nhấn nút Chạy truy vết ở trên để xem dòng di chuyển từ kết quả kiểm nghiệm.",
                    "Click Run trace above to trace forward from the selected laboratory result.",
                  )
                : text(
                    "Chọn một lô từ danh sách ở trên để bắt đầu truy vết.",
                    "Select a lot from the list above to begin tracing.",
                  )}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
