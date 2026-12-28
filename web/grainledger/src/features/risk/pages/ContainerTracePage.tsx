import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowsClockwise,
  CaretDown,
  CaretUp,
  Cube,
  Flask,
  GitBranch,
  LockSimple,
  MagnifyingGlass,
  ShieldWarning,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { ApiError } from "@/api/client";
import {
  containerExecutionEndpoints,
  type ContainerTrace,
} from "@/api/containerExecution";
import { exportEndpoints } from "@/api/exports";
import { ledgerEndpoints, type SetupApiResponse } from "@/api/ledger";
import { useAuthStore } from "@/app/store/authStore";
import { canAccessContainerTrace } from "@/features/export/model/containerTraceLink";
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
} from "../components/TraceJourneySection";
import { TraceSafetySummaryCard } from "../components/TraceSafetySummaryCard";
import { TraceSourceTable } from "../components/TraceSourceTable";
import { useTraceExportMarket } from "../hooks/useTraceExportMarket";
import { useTraceSafetySummary } from "../hooks/useTraceSafetySummary";
import { buildTraceFlowGraph, traceLotOrder } from "../model/traceFlow";
import {
  nonHoldRestrictionLabel,
  summarizeContainerTraceHoldState,
} from "../model/traceHoldState";
import {
  buildContainerSourceSummary,
  formatCompactKg,
} from "../model/traceSourceSummary";
import { riskPaths } from "../paths";

interface SearchableOption {
  value: string;
  label: string;
}

interface SearchableSelectProps {
  id: string;
  value: string;
  options: SearchableOption[];
  placeholder: string;
  searchPlaceholder: string;
  disabled?: boolean;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  onChange: (value: string) => void;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  id,
  value,
  options,
  placeholder,
  searchPlaceholder,
  disabled = false,
  searchValue,
  onSearchChange,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState("");
  const [dropdownPosition, setDropdownPosition] = useState({
    top: 0,
    left: 0,
    width: 0,
    maxHeight: 320,
    optionsMaxHeight: 210,
  });

  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const search = searchValue ?? localSearch;

  const updateSearch = (next: string) => {
    if (onSearchChange) {
      onSearchChange(next);
    } else {
      setLocalSearch(next);
    }
  };

  const filteredOptions = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase();
    if (!keyword) return options;
    return options.filter((option) =>
      option.label.toLocaleLowerCase().includes(keyword),
    );
  }, [options, search]);

  const selectedOption = options.find((option) => option.value === value);

  const updateDropdownPosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const viewportPadding = 8;
    const gap = 4;
    const estimatedDropdownHeight = 320;
    const spaceBelow = window.innerHeight - rect.bottom - viewportPadding - gap;
    const spaceAbove = rect.top - viewportPadding - gap;
    const openAbove =
      spaceBelow < Math.min(estimatedDropdownHeight, 220) &&
      spaceAbove > spaceBelow;

    const availableHeight = Math.max(
      120,
      Math.min(estimatedDropdownHeight, openAbove ? spaceAbove : spaceBelow),
    );

    setDropdownPosition({
      top: openAbove
        ? Math.max(viewportPadding, rect.top - availableHeight - gap)
        : rect.bottom + gap,
      left: Math.max(
        viewportPadding,
        Math.min(rect.left, window.innerWidth - rect.width - viewportPadding),
      ),
      width: Math.min(rect.width, window.innerWidth - viewportPadding * 2),
      maxHeight: availableHeight,
      optionsMaxHeight: Math.max(60, availableHeight - 112),
    });
  }, []);

  useEffect(() => {
    if (!open) return;

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        wrapperRef.current?.contains(target) ||
        dropdownRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    const handleViewportChange = () => updateDropdownPosition();

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);

    updateDropdownPosition();

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [open, updateDropdownPosition]);

  const dropdown = open ? (
    <div
      ref={dropdownRef}
      className="fixed z-[9999] flex flex-col overflow-hidden rounded-xl border border-ink-tertiary/20 bg-surface-base shadow-xl dark:bg-surface-raised"
      style={{
        top: dropdownPosition.top,
        left: dropdownPosition.left,
        width: dropdownPosition.width,
        maxHeight: dropdownPosition.maxHeight,
      }}
    >
      <div className="shrink-0 border-b border-ink-tertiary/15 bg-surface-base p-2 dark:bg-surface-raised">
        <div className="relative">
          <svg
            viewBox="0 0 20 20"
            fill="none"
            className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-tertiary"
            aria-hidden="true"
          >
            <circle
              cx="8.5"
              cy="8.5"
              r="5.5"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <path
              d="m13 13 4 4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>

          <input
            type="search"
            autoFocus
            value={search}
            onChange={(event) => updateSearch(event.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="w-full rounded-lg border border-ink-tertiary/20 bg-surface-raised py-2 pl-9 pr-3 text-xs text-ink-primary outline-none placeholder:text-ink-tertiary focus:border-accent-primary dark:bg-surface-base"
          />
        </div>
      </div>

      <div
        role="listbox"
        aria-label={placeholder}
        className="min-h-0 overflow-y-auto overscroll-contain p-1.5"
        style={{ maxHeight: dropdownPosition.optionsMaxHeight }}
      >
        {filteredOptions.length > 0 ? (
          filteredOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              role="option"
              aria-selected={value === option.value}
              onClick={() => {
                onChange(option.value);
                setOpen(false);
                updateSearch("");
              }}
              className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-xs transition-colors ${
                value === option.value
                  ? "bg-accent-primary/10 text-accent-primary font-semibold"
                  : "text-ink-secondary hover:bg-black/[0.04] hover:text-ink-primary dark:hover:bg-white/[0.06] dark:hover:text-white"
              }`}
            >
              <span className="min-w-0 break-words">{option.label}</span>
              {value === option.value && (
                <span className="shrink-0 text-accent-primary">✓</span>
              )}
            </button>
          ))
        ) : (
          <div className="px-3 py-6 text-center text-xs text-ink-tertiary">
            Không tìm thấy kết quả
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-ink-tertiary/15 px-3 py-2 text-[10px] text-ink-tertiary">
        {filteredOptions.length} / {options.length} kết quả
      </div>
    </div>
  ) : null;

  return (
    <div ref={wrapperRef} id={id} className="relative w-full">
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (!open) updateDropdownPosition();
          setOpen((current) => !current);
        }}
        className="flex w-full items-center justify-between gap-2 rounded-full border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-left text-xs text-ink-primary transition-colors hover:border-accent-primary/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary disabled:cursor-not-allowed disabled:opacity-50 dark:bg-surface-raised"
      >
        <span
          className={`min-w-0 flex-1 truncate ${
            selectedOption ? "text-ink-primary" : "text-ink-tertiary"
          }`}
        >
          {selectedOption?.label ?? placeholder}
        </span>

        <svg
          viewBox="0 0 20 20"
          fill="none"
          className={`h-4 w-4 shrink-0 text-ink-tertiary transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        >
          <path
            d="m5 7.5 5 5 5-5"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && typeof document !== "undefined"
        ? createPortal(dropdown, document.body)
        : null}
    </div>
  );
};

const uuidPattern = "[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}";
const containerIdPattern = new RegExp(`^${uuidPattern}$`);

function mapContainerStatusLabel(
  status: string | undefined,
  text: (vi: string, en: string) => string,
): { badge: "COMPLIANT" | "IN_PROGRESS" | "PENDING"; label: string } {
  switch (status) {
    case "CLOSED":
      return {
        badge: "COMPLIANT",
        label: text("Đã đóng niêm", "Closed"),
      };
    case "LOADING":
      return {
        badge: "IN_PROGRESS",
        label: text("Đang xếp hàng", "Loading"),
      };
    case "PLANNED":
      return {
        badge: "PENDING",
        label: text("Đã lên kế hoạch", "Planned"),
      };
    default:
      return {
        badge: "PENDING",
        label: status || text("Chưa rõ", "Unknown"),
      };
  }
}

export function ContainerTracePage() {
  const text = useWorkflowText();
  const locale: "vi" | "en" = text("vi", "en") === "en" ? "en" : "vi";
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const containerId = params.get("container") ?? "";
  const user = useAuthStore((state) => state.user);
  const allowed = canAccessContainerTrace(user);
  const canPlaceHold = Boolean(
    user?.role === "CUSTOMER_MANAGER" &&
      user.permissions.includes("holds.manage"),
  );
  const canBrowseOrders = Boolean(
    user?.permissions.includes("export-orders.read"),
  );
  const canReadSpray = Boolean(
    user?.permissions.some((p) => p === "farms.read" || p === "farms.write"),
  );
  const canReadSamples = Boolean(
    user?.permissions.some((p) =>
      ["purchases.write", "farms.read", "lab.read", "lab.write"].includes(p),
    ),
  );
  const canReadLab = Boolean(
    user?.permissions.some((p) => p === "lab.read" || p === "lab.write"),
  );

  const [pickerOrderId, setPickerOrderId] = useState("");
  const [orderSearch, setOrderSearch] = useState("");
  const trimmedOrderSearch = orderSearch.trim();

  const orderPicker = useInfiniteQuery({
    queryKey: [
      "container-trace-orders",
      user?.id,
      user?.organizationId,
      trimmedOrderSearch,
    ],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      exportEndpoints.getOrders({
        page: pageParam,
        pageSize: 30,
        ...(trimmedOrderSearch ? { q: trimmedOrderSearch } : {}),
      }),
    getNextPageParam: (lastPage) =>
      lastPage?.hasMore ? (lastPage.page ?? 1) + 1 : undefined,
    enabled: Boolean(allowed && canBrowseOrders),
  });
  const pickerOrders = useMemo(() => {
    const pages = orderPicker.data?.pages ?? [];
    const seen = new Set<string>();
    const merged: (typeof pages)[number]["items"] = [];
    for (const p of pages) {
      for (const item of p.items ?? []) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          merged.push(item);
        }
      }
    }
    return merged;
  }, [orderPicker.data?.pages]);
  const totalPickerOrders = orderPicker.data?.pages.at(-1)?.totalCount;

  const containerPicker = useInfiniteQuery({
    queryKey: [
      "container-trace-order-containers",
      user?.id,
      user?.organizationId,
      pickerOrderId,
    ],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      exportEndpoints.getContainers(pickerOrderId, {
        page: pageParam,
        pageSize: 50,
      }),
    getNextPageParam: (lastPage) =>
      lastPage?.hasMore ? (lastPage.page ?? 1) + 1 : undefined,
    enabled: Boolean(allowed && canBrowseOrders && pickerOrderId),
  });
  const pickerContainers = useMemo(() => {
    const pages = containerPicker.data?.pages ?? [];
    const seen = new Set<string>();
    const merged: (typeof pages)[number]["items"] = [];
    for (const p of pages) {
      for (const item of p.items ?? []) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          merged.push(item);
        }
      }
    }
    return merged;
  }, [containerPicker.data?.pages]);
  const totalPickerContainers = containerPicker.data?.pages.at(-1)?.totalCount;

  const [input, setInput] = useState(containerId);
  const [prevContainerId, setPrevContainerId] = useState(containerId);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [journeyOpen, setJourneyOpen] = useState(false);
  const [selectedResidueLotId, setSelectedResidueLotId] = useState<string>("");
  const [holdModalOpen, setHoldModalOpen] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);

  if (containerId !== prevContainerId) {
    setPrevContainerId(containerId);
    setInput(containerId);
    setPickerOpen(false);
    setJourneyOpen(false);
    setSelectedResidueLotId("");
  }

  const setup = useQuery({
    queryKey: ["trace-container-lookups", user?.id, user?.organizationId],
    queryFn: () => ledgerEndpoints.getLookups() as Promise<SetupApiResponse>,
    enabled: Boolean(allowed),
  });

  const trace = useQuery({
    queryKey: [
      "actual-container-trace",
      user?.id,
      user?.organizationId,
      containerId,
    ],
    queryFn: async () => {
      const next: ContainerTrace =
        await containerExecutionEndpoints.trace(containerId);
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
    enabled: Boolean(allowed && containerIdPattern.test(containerId)),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: Infinity,
  });

  const record = trace.error ? undefined : trace.data;
  const scopeKey = `${user?.id ?? "anon"}:${user?.organizationId ?? "none"}:${containerId}:${record?.traceId ?? ""}`;

  const facilityNames = useMemo(
    () => new Map((setup.data?.facilities ?? []).map((f) => [f.id, f.name])),
    [setup.data?.facilities],
  );
  const locationNames = useMemo(
    () => new Map((setup.data?.locations ?? []).map((l) => [l.id, l.name])),
    [setup.data?.locations],
  );

  const lots = useMemo(
    () => new Map(record?.graph?.lots.map((lot) => [lot.id, lot.code])),
    [record?.graph?.lots],
  );

  const orderedAncestryLots = useMemo(
    () =>
      record?.graph?.lots
        ? traceLotOrder(record.graph.lots, record.graph.edges ?? [])
        : [],
    [record],
  );

  const containerHoldSummary = useMemo(
    () =>
      summarizeContainerTraceHoldState(record?.holds, orderedAncestryLots),
    [record?.holds, orderedAncestryLots],
  );
  const { containerHoldCount, heldLineageLots, hasAnyHold } =
    containerHoldSummary;

  const sourceSummary = useMemo(
    () =>
      record
        ? buildContainerSourceSummary({
            loadedKg: record.loadedKg,
            findings: record.findings,
            sourceContributions: record.sourceContributions ?? [],
            graphLots: record.graph?.lots,
            locale,
          })
        : null,
    [record, locale],
  );

  const actualContainerSummaries = useMemo(() => {
    if (!record) return [];
    if (record.graph?.actualContainers?.length) {
      return record.graph.actualContainers.map((c) => ({
        ...c,
        code:
          c.code ||
          (c.containerId === containerId
            ? record.code || input || containerId
            : c.containerId),
        status:
          c.status ||
          (c.containerId === containerId ? record.status : undefined),
        held: Boolean(
          c.held || (c.containerId === containerId && containerHoldCount > 0),
        ),
      }));
    }
    return [
      {
        containerId,
        code: record.code || input || containerId,
        status: record.status,
        linkedLoadedKg: record.loadedKg,
        held: containerHoldCount > 0,
      },
    ];
  }, [record, containerId, input, containerHoldCount]);

  const focusContainerSummary = actualContainerSummaries.find(
    (c) => c.containerId === containerId,
  );
  const focusContainerCode =
    focusContainerSummary?.code || record?.code || input || containerId;
  const focusContainerStatus = focusContainerSummary?.status || record?.status;
  const effectiveAsOf = record?.asOf ?? record?.graph?.asOf;

  const exportMarket = useTraceExportMarket({
    mode: "container",
    enabled: Boolean(allowed && record),
    userId: user?.id,
    organizationId: user?.organizationId,
    canReadOrders: canBrowseOrders,
    containerId,
    knownOrderId: record?.orderId ?? null,
    refreshNonce,
  });

  const safetySummary = useTraceSafetySummary({
    scopeKey,
    userId: user?.id,
    organizationId: user?.organizationId,
    plotSeasonIds: sourceSummary?.uniquePlotSeasonIds ?? [],
    sourceRecordIds: sourceSummary?.uniqueSourceRecordIds ?? [],
    canReadSpray,
    canReadSamples,
    canReadLab,
    enabled: Boolean(allowed && record && sourceSummary),
    refreshNonce,
  });

  const closedDossierQuery = useQuery({
    queryKey: [
      "trace-container-dossier",
      user?.id,
      user?.organizationId,
      containerId,
    ],
    queryFn: async () => {
      try {
        return await containerExecutionEndpoints.getDossier(containerId);
      } catch {
        return null;
      }
    },
    enabled: Boolean(
      allowed &&
        canBrowseOrders &&
        record &&
        focusContainerStatus === "CLOSED" &&
        containerId,
    ),
    retry: false,
    refetchOnWindowFocus: false,
  });

  const flowLayout = useMemo(() => {
    if (!record?.graph) return null;
    return buildTraceFlowGraph({
      lots: record.graph.lots,
      edges: record.graph.edges ?? [],
      operations: record.graph.operations ?? [],
      custodyEvents: record.graph.custodyEvents ?? [],
      loadingEdges: record.graph.loadingEdges ?? [],
      actualContainers: actualContainerSummaries,
      focusContainerId: containerId,
      containerLabel: focusContainerCode,
      facilityNames,
      locationNames,
      locale,
    });
  }, [
    record,
    actualContainerSummaries,
    containerId,
    focusContainerCode,
    facilityNames,
    locationNames,
    locale,
  ]);

  const holdSelectableLots = useMemo<HoldSelectableLot[]>(() => {
    if (!record) return [];
    const seen = new Set<string>();
    const items: HoldSelectableLot[] = [];
    for (const lot of orderedAncestryLots) {
      if (!seen.has(lot.id)) {
        seen.add(lot.id);
        items.push({
          id: lot.id,
          code: lot.code,
          ownerId: lot.ownerId,
          stage: lot.stage,
        });
      }
    }
    for (const src of record.sourceContributions) {
      if (!seen.has(src.sourceLotId)) {
        seen.add(src.sourceLotId);
        items.push({
          id: src.sourceLotId,
          code: lots.get(src.sourceLotId) ?? src.sourceLotId,
        });
      }
    }
    return items;
  }, [record, orderedAncestryLots, lots]);

  const allResidueLotIds = useMemo(() => {
    const ids = new Set<string>();
    if (selectedResidueLotId) ids.add(selectedResidueLotId);
    for (const edge of record?.graph?.loadingEdges ?? []) ids.add(edge.lotId);
    for (const lot of orderedAncestryLots) ids.add(lot.id);
    for (const src of record?.sourceContributions ?? [])
      ids.add(src.sourceLotId);
    return Array.from(ids);
  }, [selectedResidueLotId, record, orderedAncestryLots]);

  const isValidParam = Boolean(
    containerId && containerIdPattern.test(containerId),
  );
  const refreshing =
    trace.isFetching ||
    setup.isFetching ||
    safetySummary.isLoading ||
    exportMarket.status === "loading";
  const showFullSelector = !record || pickerOpen;
  const statusMeta = mapContainerStatusLabel(focusContainerStatus, text);
  const traceForbidden =
    trace.error instanceof ApiError && trace.error.status === 403;

  const handleRefresh = () => {
    const uid = user?.id ?? "anon";
    const oid = user?.organizationId ?? "none";
    const userKey = `${uid}:${oid}`;
    for (const psId of sourceSummary?.uniquePlotSeasonIds ?? []) {
      void queryClient.invalidateQueries({
        queryKey: ["trace-spray-list", uid, oid, psId],
      });
    }
    void queryClient.invalidateQueries({
      queryKey: ["trace-spray-detail", uid, oid],
    });
    for (const srcId of sourceSummary?.uniqueSourceRecordIds ?? []) {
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
    void queryClient.invalidateQueries({
      queryKey: ["trace-export-container", userKey, containerId],
    });
    for (const dest of exportMarket.destinations) {
      void queryClient.invalidateQueries({
        queryKey: ["trace-export-order", userKey, dest.orderId],
      });
    }
    void queryClient.invalidateQueries({
      queryKey: ["trace-container-dossier", user?.id, user?.organizationId, containerId],
    });
    setRefreshNonce((n) => n + 1);
    void setup.refetch();
    void trace.refetch();
  };

  return (
    <div className="space-y-4 pb-8">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-tertiary/15 pb-3">
        <div className="min-w-0">
          <h1 className="font-display text-xl font-bold text-ink-primary sm:text-2xl">
            {text("Truy xuất nguồn container", "Container source trace")}
          </h1>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link
            to={riskPaths.traceback}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-ink-tertiary/20 bg-surface-base px-3.5 py-1.5 text-xs font-semibold text-accent-primary transition-colors hover:bg-surface-raised dark:bg-surface-raised dark:hover:bg-surface-overlay"
          >
            <GitBranch size={15} aria-hidden="true" />
            <span>{text("Truy xuất lô hàng", "Trace lots")}</span>
          </Link>
          {user?.role !== "MILL_ADMIN" && (
            <Link
              to={riskPaths.holds}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-ink-tertiary/20 bg-surface-base px-3.5 py-1.5 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink-primary dark:bg-surface-raised dark:hover:bg-surface-overlay"
            >
              <ShieldWarning size={15} aria-hidden="true" />
              <span>{text("Quản lý HOLD", "HOLD management")}</span>
            </Link>
          )}
          {allowed && isValidParam && (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              aria-label={text(
                "Tải lại truy vết container",
                "Reload container trace",
              )}
              title={text(
                "Tải lại truy vết container",
                "Reload container trace",
              )}
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-ink-tertiary/20 bg-surface-base text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink-primary disabled:opacity-50 dark:bg-surface-raised dark:hover:bg-surface-overlay"
            >
              <ArrowsClockwise
                size={16}
                aria-hidden="true"
                className={
                  refreshing
                    ? "motion-safe:animate-spin text-accent-primary"
                    : undefined
                }
              />
            </button>
          )}
        </div>
      </header>

      {!allowed ? (
        <section className="record-card p-6">
          <div className="flex items-start gap-3">
            <span className="record-icon-tile" aria-hidden="true">
              <LockSimple size={20} weight="bold" />
            </span>
            <div className="space-y-1">
              <h2 className="font-display text-base font-bold text-ink-primary">
                {text("Giới hạn quyền truy xuất", "Trace access restricted")}
              </h2>
              <p role="status" className="text-sm text-ink-secondary">
                {text(
                  "Tài khoản cần quyền truy xuất theo phạm vi dữ liệu.",
                  "Trace access is required for this data scope.",
                )}
              </p>
            </div>
          </div>
        </section>
      ) : (
        <>
          {/* Compact toolbar when a container result is loaded */}
          {record && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-ink-tertiary/20 bg-surface-base px-4 py-2.5 shadow-xs dark:bg-surface-raised">
              <div className="flex flex-wrap items-center gap-2 text-xs">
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
                      ? text("Thu gọn chọn container", "Hide container selector")
                      : text("Đổi container", "Change container")}
                  </span>
                </button>
                <span className="font-mono font-semibold text-ink-primary">
                  {focusContainerCode}
                </span>
              </div>

              {canPlaceHold && (
                <button
                  type="button"
                  onClick={() => setHoldModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-accent-danger px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-accent-danger/90"
                >
                  <ShieldWarning
                    size={14}
                    weight="fill"
                    aria-hidden="true"
                  />
                  <span>
                    {text("Đặt HOLD kèm chứng cứ", "Place HOLD with evidence")}
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Container Selector Panel */}
          {showFullSelector && (
            <section className="record-card">
              <div className="record-card-header">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="record-icon-tile" aria-hidden="true">
                    <Cube size={20} weight="bold" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-bold text-ink-primary">
                      {text("Chọn container", "Select a container")}
                    </h2>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      {text(
                        "Chọn nhanh theo đơn xuất khẩu và mã container.",
                        "Quickly pick by export order and container code.",
                      )}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-3 p-4 sm:p-5">
                {canBrowseOrders &&
                  (pickerOrders.length > 0 || Boolean(trimmedOrderSearch)) && (
                    <div className="space-y-3 rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-3 dark:bg-surface-overlay/20">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-ink-secondary">
                            <label htmlFor="trace-order-picker">
                              {text(
                                "Chọn theo đơn xuất khẩu",
                                "Pick by export order",
                              )}
                            </label>
                            <span className="font-mono text-[11px] font-normal text-ink-tertiary">
                              {pickerOrders.length}
                              {totalPickerOrders != null
                                ? ` / ${totalPickerOrders}`
                                : orderPicker.hasNextPage
                                  ? "+"
                                  : ""}
                            </span>
                          </div>

                          <SearchableSelect
                            id="trace-order-picker"
                            value={pickerOrderId}
                            searchValue={orderSearch}
                            onSearchChange={setOrderSearch}
                            placeholder={text(
                              "-- Chọn đơn xuất khẩu --",
                              "-- Select export order --",
                            )}
                            searchPlaceholder={text(
                              "Tìm mã đơn xuất khẩu...",
                              "Search export order...",
                            )}
                            options={pickerOrders.map((ord) => ({
                              value: ord.id,
                              label: `${ord.code} · ${ord.requiredMassKg} kg (${ord.shippingFrom} → ${ord.shippingTo})`,
                            }))}
                            onChange={setPickerOrderId}
                          />

                          {orderPicker.hasNextPage && (
                            <button
                              type="button"
                              disabled={orderPicker.isFetchingNextPage}
                              onClick={() => void orderPicker.fetchNextPage()}
                              className="text-[11px] font-semibold text-accent-primary hover:underline disabled:opacity-50"
                            >
                              {orderPicker.isFetchingNextPage
                                ? text(
                                    "Đang tải thêm đơn…",
                                    "Loading more orders…",
                                  )
                                : text("Tải thêm đơn hàng", "Load more orders")}
                            </button>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-ink-secondary">
                            <label htmlFor="trace-container-picker">
                              {text(
                                "Chọn container theo mã",
                                "Pick container by code",
                              )}
                            </label>
                            {pickerOrderId && (
                              <span className="font-mono text-[11px] font-normal text-ink-tertiary">
                                {pickerContainers.length}
                                {totalPickerContainers != null
                                  ? ` / ${totalPickerContainers}`
                                  : containerPicker.hasNextPage
                                    ? "+"
                                    : ""}
                              </span>
                            )}
                          </div>

                          <SearchableSelect
                            id="trace-container-picker"
                            disabled={!pickerOrderId || containerPicker.isPending}
                            value={
                              pickerContainers.some((c) => c.id === input)
                                ? input
                                : ""
                            }
                            placeholder={
                              !pickerOrderId
                                ? text(
                                    "-- Chọn đơn trước --",
                                    "-- Select order first --",
                                  )
                                : containerPicker.isPending
                                  ? text(
                                      "Đang tải container…",
                                      "Loading containers…",
                                    )
                                  : text(
                                      "-- Chọn container để truy vết --",
                                      "-- Select container to trace --",
                                    )
                            }
                            searchPlaceholder={text(
                              "Tìm mã container...",
                              "Search container code...",
                            )}
                            options={pickerContainers.map((c) => ({
                              value: c.id,
                              label: `${c.internalCode} · ${c.status} · ${c.targetMassKg} kg`,
                            }))}
                            onChange={(selectedId) => {
                              if (!selectedId) return;
                              setInput(selectedId);
                              setPickerOpen(false);
                              setParams({ container: selectedId });
                            }}
                          />

                          {containerPicker.hasNextPage && (
                            <button
                              type="button"
                              disabled={containerPicker.isFetchingNextPage}
                              onClick={() => void containerPicker.fetchNextPage()}
                              className="text-[11px] font-semibold text-accent-primary hover:underline disabled:opacity-50"
                            >
                              {containerPicker.isFetchingNextPage
                                ? text(
                                    "Đang tải thêm container…",
                                    "Loading more containers…",
                                  )
                                : text(
                                    "Tải thêm container",
                                    "Load more containers",
                                  )}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                <details className="border-t border-ink-tertiary/10 pt-2 text-xs">
                  <summary className="cursor-pointer font-semibold text-ink-secondary hover:text-ink-primary">
                    {text(
                      "Nhập nâng cao (UUID container)",
                      "Advanced input (Container UUID)",
                    )}
                  </summary>
                  <form
                    className="record-form mt-2 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const cleaned = input.trim();
                      setPickerOpen(false);
                      if (cleaned === containerId) void trace.refetch();
                      else setParams({ container: cleaned });
                    }}
                  >
                    <label>
                      <span>
                        {text(
                          "Định danh container (UUID)",
                          "Container ID (UUID)",
                        )}
                      </span>
                      <div className="relative">
                        <MagnifyingGlass
                          size={16}
                          aria-hidden="true"
                          className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-tertiary"
                        />
                        <input
                          required
                          pattern={uuidPattern}
                          value={input}
                          placeholder="11111111-1111-4111-8111-111111111111"
                          onChange={(event) => setInput(event.target.value)}
                          className="min-w-0 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 pe-9 ps-10 font-mono text-xs text-ink-primary placeholder:text-ink-tertiary dark:bg-surface-raised"
                        />
                        {input && (
                          <button
                            type="button"
                            aria-label={text(
                              "Xóa mã container",
                              "Clear container ID",
                            )}
                            onClick={() => setInput("")}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-ink-tertiary hover:bg-surface-overlay hover:text-ink-primary"
                          >
                            <X size={14} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </label>

                    <button
                      type="submit"
                      disabled={trace.isFetching}
                      className="record-button record-primary min-h-11 rounded-full px-5"
                    >
                      <MagnifyingGlass
                        size={15}
                        weight="bold"
                        aria-hidden="true"
                      />
                      <span>
                        {trace.isFetching
                          ? text("Đang truy xuất...", "Tracing...")
                          : text("Truy xuất", "Trace")}
                      </span>
                    </button>
                  </form>
                </details>

                {containerId && !containerIdPattern.test(containerId) && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 rounded-xl border border-functional-rejected-border bg-functional-rejected-bg px-3.5 py-2.5 text-xs text-accent-danger"
                  >
                    <WarningCircle
                      size={16}
                      weight="fill"
                      className="shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {text(
                        "Định danh container không hợp lệ.",
                        "The container ID is invalid.",
                      )}
                    </span>
                  </div>
                )}
              </div>
            </section>
          )}

          {trace.error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-functional-rejected-border bg-functional-rejected-bg p-3.5 text-xs text-accent-danger"
            >
              <WarningCircle
                size={18}
                weight="fill"
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              {traceForbidden ? (
                <div className="space-y-0.5 text-xs">
                  <p className="font-semibold">
                    {text(
                      "Không có quyền truy xuất container này (403).",
                      "Access denied for this container trace (403).",
                    )}
                  </p>
                  <p>
                    {text(
                      "Container thuộc doanh nghiệp khác hoặc tài khoản thiếu quyền đọc dữ liệu nguồn.",
                      "This container belongs to another company or your account lacks source trace access.",
                    )}
                  </p>
                </div>
              ) : (
                <div className="min-w-0 flex-1 text-sm [&>div]:bg-transparent [&>div]:p-0">
                  <Feedback error={trace.error} />
                </div>
              )}
            </div>
          )}

          {trace.isFetching && !record && (
            <div className="flex justify-center py-14">
              <GrainLoader
                label={text(
                  "Đang truy vết phả hệ và đóng góp nguồn container...",
                  "Tracing container lineage and source contributions...",
                )}
              />
            </div>
          )}

          {record && sourceSummary && (
            <div className="space-y-4">
              {!record.complete && (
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
                  <div className="space-y-0.5">
                    <p className="font-semibold">
                      {text(
                        "Truy vết container chưa đầy đủ (dữ liệu hiện có vẫn được hiển thị bên dưới).",
                        "Container trace is incomplete (available partial data is still shown below).",
                      )}
                    </p>
                  </div>
                </div>
              )}

              {!!record.holds?.length && (
                <section
                  aria-label={text(
                    "Chi tiết lệnh HOLD trên container",
                    "Container HOLD details",
                  )}
                  className="space-y-2 rounded-2xl border border-functional-hold-border bg-functional-hold-bg/40 p-3.5"
                >
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-accent-danger">
                    <ShieldWarning size={16} aria-hidden="true" />
                    <span>
                      {text(
                        `Lệnh HOLD trực tiếp trên container (${record.holds.length})`,
                        `Direct container HOLD orders (${record.holds.length})`,
                      )}
                    </span>
                  </div>
                  <ul className="space-y-1.5 text-xs">
                    {record.holds.map((hold) => (
                      <li
                        key={hold.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-functional-hold-border/50 bg-surface-base px-3 py-2 dark:bg-surface-raised"
                      >
                        <span className="font-medium text-ink-primary">
                          {hold.reason}
                        </span>
                        <span className="font-mono text-[11px] text-ink-secondary">
                          {new Date(hold.recordedAt).toLocaleString(
                            text("vi-VN", "en-GB"),
                          )}
                          {hold.evidenceId
                            ? ` · evidence ${hold.evidenceId}`
                            : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Quick Trace Summary + Unified Source Table */}
              <section
                aria-label={text(
                  "Tóm tắt Truy xuất nhanh",
                  "Quick Trace Summary",
                )}
                className="space-y-3 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-4 shadow-xs dark:bg-surface-raised"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                      {text("Tóm tắt Truy xuất nhanh", "Quick Trace Summary")}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-mono text-lg font-bold text-ink-primary">
                        {focusContainerCode}
                      </h2>
                      {record.containerNumber && (
                        <span className="rounded-md border border-ink-tertiary/20 bg-surface-raised px-2 py-0.5 font-mono text-xs font-semibold text-ink-secondary">
                          {record.containerNumber}
                        </span>
                      )}
                      {focusContainerStatus && (
                        <StatusBadge
                          status={statusMeta.badge}
                          size="sm"
                          label={statusMeta.label}
                        />
                      )}
                    </div>
                  </div>

                  {/* Independent HOLD status badges */}
                  <div className="flex flex-wrap items-center gap-2">
                    {containerHoldCount > 0 && (
                      <StatusBadge
                        status="HOLD"
                        size="sm"
                        label={text(
                          `HOLD trực tiếp (${containerHoldCount})`,
                          `Direct HOLD (${containerHoldCount})`,
                        )}
                      />
                    )}
                    {heldLineageLots.length > 0 && (
                      <StatusBadge
                        status="STALE"
                        size="sm"
                        label={text(
                          `HOLD liên quan đến lô (${heldLineageLots.length})`,
                          `Related lot HOLD (${heldLineageLots.length})`,
                        )}
                      />
                    )}
                    {!hasAnyHold && (
                      <span className="rounded-full border border-ink-tertiary/20 bg-surface-raised px-2.5 py-0.5 text-xs font-medium text-ink-secondary">
                        {text("Không ghi nhận HOLD", "No HOLD recorded")}
                      </span>
                    )}
                    {containerHoldSummary.lineageNonHoldRestrictions.map((code) => (
                      <StatusBadge
                        key={code}
                        status="PENDING"
                        size="sm"
                        label={nonHoldRestrictionLabel(code, locale)}
                      />
                    ))}
                  </div>
                </div>

                <dl className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 px-3 py-2">
                    <dt className="text-[11px] text-ink-secondary">
                      {text("Thực xếp / Mục tiêu", "Actual loaded / Target")}
                    </dt>
                    <dd className="mt-0.5 font-mono text-sm font-bold text-ink-primary">
                      {formatCompactKg(record.loadedKg, locale)}
                      {record.targetKg
                        ? ` / ${formatCompactKg(record.targetKg, locale)}`
                        : ""}{" "}
                      kg
                    </dd>
                  </div>

                  <div className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 px-3 py-2">
                    <dt className="text-[11px] text-ink-secondary">
                      {sourceSummary.varieties.fromSources
                        ? text(
                            "Giống ghi nhận tại nguồn",
                            "Source-recorded variety",
                          )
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
                    <dd className="mt-0.5 font-semibold text-ink-primary">
                      {exportMarket.status === "resolved" ? (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          {exportMarket.destinations.map((d) => (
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
                                {d.marketLabel} ({d.orderCode})
                              </span>
                            </span>
                          ))}
                        </div>
                      ) : exportMarket.status === "forbidden" ? (
                        <span className="text-ink-secondary">
                          {text(
                            "Không có quyền xem đơn xuất khẩu",
                            "No permission to view export orders",
                          )}
                        </span>
                      ) : exportMarket.status === "loading" ? (
                        <span className="text-ink-secondary">
                          {text(
                            "Đang đọc đơn xuất khẩu...",
                            "Loading export order...",
                          )}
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
                          {text("Chưa xác định", "Not determined")}
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>

                {/* Cultivation & Safety Summary directly below identification */}
                <TraceSafetySummaryCard safety={safetySummary} />

                {/* Unified Source Table (always visible above the fold) */}
                <TraceSourceTable
                  key={scopeKey}
                  summary={sourceSummary}
                  complete={record.complete}
                />

                <TraceMilestoneStrip
                  summary={sourceSummary}
                  sprayDeclarationCount={safetySummary.spray.declarationCount}
                  lots={record.graph?.lots ?? []}
                  edges={record.graph?.edges ?? []}
                  operations={record.graph?.operations ?? []}
                  loadingEdges={record.graph?.loadingEdges ?? []}
                  actualContainers={actualContainerSummaries}
                  dossier={closedDossierQuery.data}
                  onOpenJourney={() => {
                    setJourneyOpen(true);
                    document
                      .getElementById("container-trace-journey")
                      ?.scrollIntoView?.({ behavior: "smooth", block: "start" });
                  }}
                />
              </section>

              {/* Lot Journey (Table / Flowchart + Loading Details + Closure Snapshot) */}
              <TraceJourneySection
                sectionId="container-trace-journey"
                open={journeyOpen}
                onToggleOpen={setJourneyOpen}
                summary={sourceSummary}
                sprayDeclarationCount={safetySummary.spray.declarationCount}
                lots={orderedAncestryLots}
                edges={record.graph?.edges ?? []}
                operations={record.graph?.operations ?? []}
                custodyEvents={record.graph?.custodyEvents ?? []}
                loadingEdges={record.graph?.loadingEdges ?? []}
                actualContainers={actualContainerSummaries}
                containerMetadata={{
                  containerNumber: record.containerNumber,
                  sealNumber: record.sealNumber,
                }}
                dossier={closedDossierQuery.data}
                flowLayout={flowLayout}
                selectedResidueLotId={selectedResidueLotId || undefined}
                onSelectLot={(lotId) => setSelectedResidueLotId(lotId)}
                facilityNames={facilityNames}
                locationNames={locationNames}
                names={lots}
                showContainerLotFlow
                containerFlowKey={`flow:${containerId}`}
              />

              {/* Residue Bounds Evaluation */}
              {allResidueLotIds.length > 0 && (
                <LoadedLotResidue
                  key={`residue:${containerId}`}
                  lots={lots}
                  lotIds={allResidueLotIds}
                  selectedId={selectedResidueLotId}
                  onSelect={setSelectedResidueLotId}
                />
              )}

              {/* Technical Audit Details */}
              <TraceAuditDetails
                scopeKey={scopeKey}
                traceId={record.traceId}
                subjectLabel={text("UUID container", "Container UUID")}
                subjectUuid={containerId}
                exactTargetMassKg={record.loadedKg}
                asOf={effectiveAsOf}
                schemaVersion={record.schemaVersion}
                findings={record.findings}
                lots={orderedAncestryLots}
                edges={record.graph?.edges ?? []}
                operations={record.graph?.operations ?? []}
                custodyEvents={record.graph?.custodyEvents ?? []}
                corrections={record.graph?.corrections}
                zeroAllocations={sourceSummary.zeroAllocations}
                names={lots}
                facilityNames={facilityNames}
                locationNames={locationNames}
                selectedLotId={selectedResidueLotId}
                onSelectLot={(lotId) => setSelectedResidueLotId(lotId)}
              />

              <PlaceHoldModal
                isOpen={holdModalOpen}
                onClose={() => setHoldModalOpen(false)}
                onSuccess={async () => {
                  await trace.refetch();
                }}
                traceId={record.traceId ?? ""}
                selectableLots={holdSelectableLots}
                initialLot={
                  holdSelectableLots.find(
                    (l) => l.id === selectedResidueLotId,
                  ) ??
                  holdSelectableLots[0] ??
                  null
                }
                containerContext={{
                  containerId,
                  containerCode: focusContainerCode,
                }}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}

function LoadedLotResidue({
  lots,
  lotIds,
  selectedId,
  onSelect,
}: {
  lots: Map<string, string>;
  lotIds: string[];
  selectedId: string;
  onSelect: (lotId: string) => void;
}) {
  const text = useWorkflowText();
  const allowed = useAuthStore((s) =>
    s.user?.permissions.includes("residue.evaluate"),
  );
  const effectiveId =
    selectedId && lotIds.includes(selectedId) ? selectedId : lotIds[0];
  if (!allowed || !effectiveId) return null;
  return (
    <section className="record-card">
      <div className="record-card-header">
        <div className="flex min-w-0 items-center gap-3">
          <span className="record-icon-tile" aria-hidden="true">
            <Flask size={20} weight="bold" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-ink-primary">
              {text(
                "Đánh giá dư lượng của lô trong container",
                "Evaluate residue bounds for a container lot",
              )}
            </h3>
            <p className="mt-0.5 text-xs text-ink-secondary">
              {text(
                "Chọn lô cụ thể trong phả hệ để xem tính toán cận dư lượng MRL.",
                "Select a lineage lot to inspect MRL residue bound calculations.",
              )}
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        <label className="block space-y-1.5 text-xs sm:max-w-md">
          <span className="font-semibold text-ink-secondary">
            {text("Lô đang đánh giá", "Lot under evaluation")}
          </span>
          <select
            value={effectiveId}
            aria-label={text(
              "Đánh giá dư lượng của lô trong container",
              "Evaluate residue bounds for a container lot",
            )}
            onChange={(e) => onSelect(e.target.value)}
            className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 font-mono text-xs text-ink-primary dark:bg-surface-raised"
          >
            {lotIds.map((lotId) => (
              <option key={lotId} value={lotId}>
                {lots.get(lotId) ?? lotId}
              </option>
            ))}
          </select>
        </label>
        <ResidueBounds
          lotId={effectiveId}
          lotLabel={lots.get(effectiveId) ?? effectiveId}
        />
      </div>
    </section>
  );
}
