import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowsClockwise,
  CaretLeft,
  CaretRight,
  Cube,
  Flask,
  FlowArrow,
  GitBranch,
  LockSimple,
  MagnifyingGlass,
  MapPin,
  Package,
  Scales,
  ShieldWarning,
  Table as TableIcon,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import {
  containerExecutionEndpoints,
  type ContainerTrace,
} from "@/api/containerExecution";
import { exportEndpoints } from "@/api/exports";
import { ledgerEndpoints, type SetupApiResponse } from "@/api/ledger";
import { useAuthStore } from "@/app/store/authStore";
import { ExportTable } from "@/features/export/components/ExportWorkspaceUI";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { Decimal } from "@/shared/utils/decimalMass";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { riskPaths } from "../paths";
import {
  buildTraceFlowGraph,
  traceLotOrder,
  traceRelationLabel,
  traceStageLabel,
} from "../model/traceFlow";
import { ActualLoading, ContainerLotFlow } from "../components/ActualLoading";
import {
  PlaceHoldModal,
  type HoldSelectableLot,
} from "../components/PlaceHoldModal";
import { ResidueBounds } from "../components/ResidueBounds";
import { TraceFlowchart } from "../components/TraceFlowchart";
import { TraceSourceEvidence } from "../components/TraceSourceEvidence";
import { createPortal } from "react-dom";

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
      {/* Search inside dropdown */}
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

      {/* Options */}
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
      {/* Select trigger */}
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
        className="flex w-full items-center justify-between gap-2 rounded-full border border-ink-tertiary/25 bg-surface-base px-3 py-2.5 text-left text-xs text-ink-primary transition-colors hover:border-accent-primary/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary disabled:cursor-not-allowed disabled:opacity-50 dark:bg-surface-raised"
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

      {/* Render outside parent overflow/stacking contexts */}
      {open && typeof document !== "undefined"
        ? createPortal(dropdown, document.body)
        : null}
    </div>
  );
};

const uuidPattern = "[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}";
const containerIdPattern = new RegExp(`^${uuidPattern}$`);
const ancestryPageSize = 10;

export function ContainerTracePage() {
  const text = useWorkflowText();
  const locale: "vi" | "en" = text("vi", "en") === "en" ? "en" : "vi";
  const [params, setParams] = useSearchParams();
  const containerId = params.get("container") ?? "";
  const user = useAuthStore((state) => state.user);
  const allowed = user?.permissions.some(
    (p) => p === "trace.read.tenant" || p === "trace.read.all",
  );
  const canPlaceHold = Boolean(
    user?.role === "CUSTOMER_MANAGER" &&
    user.permissions.includes("holds.manage"),
  );
  const canBrowseOrders = Boolean(
    user?.permissions.includes("export-orders.read"),
  );
  const canReadSourceEvidence = Boolean(
    user?.permissions.some((p) =>
      ["purchases.write", "farms.read", "lab.read", "lab.write"].includes(p),
    ),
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
    queryKey: ["container-trace-order-containers", pickerOrderId],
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
  if (containerId !== prevContainerId) {
    setPrevContainerId(containerId);
    setInput(containerId);
  }
  const [viewMode, setViewMode] = useState<"table" | "flowchart">("table");
  const [ancestryLotsPage, setAncestryLotsPage] = useState(1);
  const [ancestryEdgesPage, setAncestryEdgesPage] = useState(1);
  const [selectedResidueLotId, setSelectedResidueLotId] = useState<string>("");
  const [expandedSourceLotId, setExpandedSourceLotId] = useState<string | null>(
    null,
  );
  const [holdModalOpen, setHoldModalOpen] = useState(false);

  const setup = useQuery({
    queryKey: ["trace-container-lookups"],
    queryFn: () => ledgerEndpoints.getLookups() as Promise<SetupApiResponse>,
    enabled: Boolean(allowed),
  });

  const trace = useQuery({
    queryKey: ["actual-container-trace", user?.id, containerId],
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
  });

  const record = trace.data;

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

  const heldLineageLots = useMemo(
    () =>
      orderedAncestryLots.filter(
        (lot) =>
          Boolean(lot.restrictions?.length) ||
          Boolean(lot.directHold) ||
          Boolean(lot.effectiveHold) ||
          Boolean(lot.directHoldIds?.length) ||
          Boolean(lot.effectiveHoldIds?.length),
      ),
    [orderedAncestryLots],
  );
  const heldLotCount = heldLineageLots.length;

  const sourceLotIdSet = useMemo(
    () => new Set(record?.sourceContributions.map((s) => s.sourceLotId) ?? []),
    [record?.sourceContributions],
  );
  const heldSourceLotCount = useMemo(
    () => heldLineageLots.filter((lot) => sourceLotIdSet.has(lot.id)).length,
    [heldLineageLots, sourceLotIdSet],
  );
  const inheritedHeldLotCount = useMemo(
    () =>
      heldLineageLots.filter(
        (lot) =>
          !lot.directHold &&
          !lot.directHoldIds?.length &&
          (Boolean(lot.effectiveHold) || Boolean(lot.effectiveHoldIds?.length)),
      ).length,
    [heldLineageLots],
  );

  /** Number of HOLD orders placed directly on the container (not on ancestor lots). */
  const containerHoldCount = record?.holds?.length ?? 0;
  /** Unique HOLD order count when hold IDs are present on both container & lineage lots. */
  const uniqueHoldSummary = useMemo(() => {
    const ids = new Set<string>();
    for (const h of record?.holds ?? []) {
      if (h.id) ids.add(h.id);
    }
    let allHeldLotsHaveIds = true;
    for (const lot of heldLineageLots) {
      const lotHoldIds = [
        ...(lot.directHoldIds ?? []),
        ...(lot.effectiveHoldIds ?? []),
      ];
      if (lotHoldIds.length === 0) {
        allHeldLotsHaveIds = false;
      } else {
        for (const id of lotHoldIds) ids.add(id);
      }
    }
    const exactOrderCountAvailable = allHeldLotsHaveIds;
    return {
      uniqueOrderCount: ids.size,
      exactOrderCountAvailable,
      hasAnyHold: containerHoldCount > 0 || heldLineageLots.length > 0,
    };
  }, [record?.holds, heldLineageLots, containerHoldCount]);
  /** Combined fallback scope when held lots omit individual hold IDs. */
  const totalHoldScope = heldLotCount + containerHoldCount;

  const plotTotals = useMemo(() => {
    if (!record) return [];
    const totalLoaded = new Decimal(record.loadedKg || "0");
    const groups = new Map<
      string,
      {
        plotKey: string;
        plotLabel: string;
        procurementCodes: Set<string>;
        varieties: Set<string>;
        farmerNames: Set<string>;
        sourceLotIds: string[];
        mass: Decimal;
      }
    >();

    for (const src of record.sourceContributions) {
      const prov = src.provenance;
      const plotCode = prov?.currentReferenceLabels?.plotCode;
      const plotKey = prov?.plotId ?? plotCode ?? "__UNSPECIFIED__";
      const plotLabel =
        plotCode && prov?.plotId
          ? `${plotCode} (${prov.plotId.slice(0, 8)})`
          : (plotCode ??
            prov?.plotId ??
            text(
              "Chưa gán thửa ruộng (thiếu dữ liệu nguồn)",
              "Unassigned plot (provenance unavailable)",
            ));
      const entry = groups.get(plotKey) ?? {
        plotKey,
        plotLabel,
        procurementCodes: new Set<string>(),
        varieties: new Set<string>(),
        farmerNames: new Set<string>(),
        sourceLotIds: [],
        mass: new Decimal(0),
      };
      if (prov?.procurementCode)
        entry.procurementCodes.add(prov.procurementCode);
      if (prov?.riceVariety) entry.varieties.add(prov.riceVariety);
      if (prov?.currentReferenceLabels?.farmerName) {
        entry.farmerNames.add(prov.currentReferenceLabels.farmerName);
      }
      entry.sourceLotIds.push(src.sourceLotId);
      entry.mass = entry.mass.plus(src.quantityKg || "0");
      groups.set(plotKey, entry);
    }

    return Array.from(groups.values())
      .map((item) => ({
        ...item,
        totalKg: item.mass.toDecimalPlaces(6).toFixed(),
        percentage: totalLoaded.gt(0)
          ? item.mass.div(totalLoaded).times(100).toDecimalPlaces(2).toFixed()
          : "0.00",
      }))
      .sort((a, b) => new Decimal(b.totalKg).cmp(a.totalKg));
  }, [record, text]);

  const identifiedPlotCount = useMemo(() => {
    if (!record) return 0;
    if (Array.isArray(record.plotContributions)) {
      return record.plotContributions.length;
    }
    return plotTotals.filter((p) => p.plotKey !== "__UNSPECIFIED__").length;
  }, [record, plotTotals]);

  const unassignedPlotMassKg = useMemo(
    () =>
      plotTotals.find((p) => p.plotKey === "__UNSPECIFIED__")?.totalKg ?? null,
    [plotTotals],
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

  const ancestryLotsTotalPages = Math.max(
    1,
    Math.ceil(orderedAncestryLots.length / ancestryPageSize),
  );
  const currentLotsPage = Math.min(ancestryLotsPage, ancestryLotsTotalPages);
  const visibleAncestryLots = orderedAncestryLots.slice(
    (currentLotsPage - 1) * ancestryPageSize,
    currentLotsPage * ancestryPageSize,
  );

  const ancestryEdges = record?.graph?.edges ?? [];
  const ancestryEdgesTotalPages = Math.max(
    1,
    Math.ceil(ancestryEdges.length / ancestryPageSize),
  );
  const currentEdgesPage = Math.min(ancestryEdgesPage, ancestryEdgesTotalPages);
  const visibleAncestryEdges = ancestryEdges.slice(
    (currentEdgesPage - 1) * ancestryPageSize,
    currentEdgesPage * ancestryPageSize,
  );

  const isValidParam = Boolean(
    containerId && containerIdPattern.test(containerId),
  );
  const refreshing = trace.isFetching || setup.isFetching;

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col gap-4 border-b border-ink-tertiary/15 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <span
            data-ui-detail="secondary"
            className="text-xs font-semibold uppercase tracking-wider text-accent-primary"
          >
            {text(
              "TRUY VẾT PHẢ HỆ & ĐÓNG GÓP NGUỒN",
              "PROVENANCE & CONTRIBUTION TRACE",
            )}
          </span>
          <h1 className="mt-1 font-display text-2xl font-bold text-ink-primary">
            {text("Truy xuất nguồn container", "Container source trace")}
          </h1>
          <p
            data-ui-detail="secondary"
            className="mt-0.5 text-xs text-ink-secondary"
          >
            {text(
              "Truy ngược khối lượng thực xếp của container về các lô nguồn, thửa ruộng thu mua, chứng từ lab và ngưỡng dư lượng.",
              "Trace a container's actual loaded mass back to source lots, procurement plots, lab evidence, and residue bounds.",
            )}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link
            to={riskPaths.traceback}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-ink-tertiary/20 bg-surface-base px-3.5 py-2 text-xs font-semibold text-accent-primary transition-colors hover:bg-surface-raised dark:bg-surface-raised dark:hover:bg-surface-overlay"
          >
            <GitBranch size={15} aria-hidden="true" />
            <span>{text("Truy xuất lô hàng", "Trace lots")}</span>
          </Link>
          {user?.role !== "MILL_ADMIN" && (
            <Link
              to={riskPaths.holds}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-ink-tertiary/20 bg-surface-base px-3.5 py-2 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink-primary dark:bg-surface-raised dark:hover:bg-surface-overlay"
            >
              <ShieldWarning size={15} aria-hidden="true" />
              <span>{text("Quản lý HOLD", "HOLD management")}</span>
            </Link>
          )}
          {allowed && isValidParam && (
            <button
              type="button"
              onClick={() => {
                void setup.refetch();
                void trace.refetch();
              }}
              disabled={refreshing}
              aria-label={text(
                "Tải lại truy vết container",
                "Reload container trace",
              )}
              title={text(
                "Tải lại truy vết container",
                "Reload container trace",
              )}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-ink-tertiary/20 bg-surface-base text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink-primary disabled:opacity-50 dark:bg-surface-raised dark:hover:bg-surface-overlay"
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
                      "Nhập UUID container cần kiểm tra phả hệ nguồn gốc và chứng cứ thực xếp.",
                      "Enter a container UUID to inspect source lineage and actual loading evidence.",
                    )}
                  </p>
                </div>
              </div>
              <StatusBadge
                status={
                  record
                    ? "COMPLIANT"
                    : trace.isFetching
                      ? "IN_PROGRESS"
                      : "STALE"
                }
                size="sm"
                label={
                  record
                    ? text("Đã truy vết", "Traced")
                    : trace.isFetching
                      ? text("Đang truy vết", "Tracing")
                      : text("Chờ tra cứu", "Ready to trace")
                }
              />
            </div>

            <div className="p-4 sm:p-5 space-y-3">
              {canBrowseOrders &&
                (pickerOrders.length > 0 || Boolean(trimmedOrderSearch)) && (
                  <div className="space-y-3 rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-3 dark:bg-surface-overlay/20">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-ink-secondary">
                          <label htmlFor="trace-order-picker">
                            {text(
                              "Chọn nhanh theo đơn xuất khẩu",
                              "Quick pick by export order",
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

                      <div className="space-y-2">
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
                            setAncestryLotsPage(1);
                            setAncestryEdgesPage(1);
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

              <form
                className="record-form grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"
                onSubmit={(event) => {
                  event.preventDefault();
                  setAncestryLotsPage(1);
                  setAncestryEdgesPage(1);
                  if (input.trim() === containerId) void trace.refetch();
                  else setParams({ container: input.trim() });
                }}
              >
                <label>
                  <span>
                    {text("Định danh container (UUID)", "Container ID (UUID)")}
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
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-ink-tertiary hover:bg-surface-overlay hover:text-ink-primary"
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={trace.isFetching}
                  className="record-button record-primary min-h-12 rounded-full px-6"
                >
                  <MagnifyingGlass size={16} weight="bold" aria-hidden="true" />
                  <span>
                    {trace.isFetching
                      ? text("Đang truy xuất...", "Tracing...")
                      : text("Truy xuất", "Trace")}
                  </span>
                </button>
              </form>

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
              <div className="text-sm min-w-0 flex-1 [&>div]:bg-transparent [&>div]:p-0">
                <Feedback error={trace.error} />
              </div>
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

          {record && (
            <div className="space-y-6">
              {!record.complete && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-accent-warning/40 bg-functional-stale-bg p-3.5 text-xs text-accent-warning"
                >
                  <WarningCircle
                    size={18}
                    weight="fill"
                    className="mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <p className="font-semibold">
                      {text(
                        "Truy vết container chưa đầy đủ (dữ liệu hiện có vẫn được hiển thị bên dưới).",
                        "Container trace is incomplete (available partial data is still shown below).",
                      )}
                    </p>
                    {record.findings && record.findings.length > 0 && (
                      <p className="font-mono text-[11px]">
                        {record.findings.join(" · ")}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Summary KPI cards */}
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="space-y-1 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-4 shadow-xs dark:bg-surface-raised">
                  <div className="flex items-center justify-between text-ink-secondary">
                    <span className="text-xs font-medium">
                      {text("Khối lượng thực xếp", "Actual loaded mass")}
                    </span>
                    <Scales
                      size={16}
                      className="text-accent-primary"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="font-display text-2xl font-bold text-ink-primary">
                    <span className="font-mono">{record.loadedKg}</span>{" "}
                    <span className="text-sm font-semibold text-ink-secondary">
                      kg
                    </span>
                  </div>
                  <p className="text-[11px] text-ink-tertiary">
                    {record.targetKg
                      ? text(
                          `Mục tiêu: ${record.targetKg} kg · Còn lại: ${record.remainingKg ?? "0"} kg`,
                          `Target: ${record.targetKg} kg · Remaining: ${record.remainingKg ?? "0"} kg`,
                        )
                      : text(
                          "Tổng khối lượng thực xếp ghi nhận",
                          "Recorded actual loaded weight",
                        )}
                  </p>
                </div>

                <div className="space-y-1 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-4 shadow-xs dark:bg-surface-raised">
                  <div className="flex items-center justify-between text-ink-secondary">
                    <span className="text-xs font-medium">
                      {text("Thửa ruộng nguồn", "Source plots")}
                    </span>
                    <MapPin
                      size={16}
                      className="text-accent-primary"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="font-display text-2xl font-bold text-ink-primary">
                    {identifiedPlotCount}
                  </div>
                  <p className="text-[11px] text-ink-tertiary">
                    {text(
                      `${record.sourceContributions.length} lô nguồn đóng góp`,
                      `${record.sourceContributions.length} contributing source lots`,
                    )}
                    {unassignedPlotMassKg &&
                      ` · ${text(
                        `${unassignedPlotMassKg} kg chưa gán thửa`,
                        `${unassignedPlotMassKg} kg unassigned plot`,
                      )}`}
                  </p>
                </div>

                <div className="space-y-1 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-4 shadow-xs dark:bg-surface-raised">
                  <div className="flex items-center justify-between text-ink-secondary">
                    <span className="text-xs font-medium">
                      {text("Lô trong phả hệ", "Ancestry lots")}
                    </span>
                    <GitBranch
                      size={16}
                      className="text-accent-primary"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="font-display text-2xl font-bold text-ink-primary">
                    {orderedAncestryLots.length}
                  </div>
                  <p className="text-[11px] text-ink-tertiary">
                    {text(
                      `${ancestryEdges.length} liên kết chuyển hóa`,
                      `${ancestryEdges.length} material edges`,
                    )}
                  </p>
                </div>

                <div className="space-y-1 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-4 shadow-xs dark:bg-surface-raised">
                  <div className="flex items-center justify-between text-ink-secondary">
                    <span className="text-xs font-medium">
                      {uniqueHoldSummary.exactOrderCountAvailable
                        ? text("Lệnh HOLD liên quan", "Related HOLD orders")
                        : text("Phạm vi HOLD liên quan", "Related HOLD scope")}
                    </span>
                    <ShieldWarning
                      size={16}
                      className={
                        uniqueHoldSummary.hasAnyHold
                          ? "text-accent-danger"
                          : "text-accent-primary"
                      }
                      aria-hidden="true"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="font-display text-2xl font-bold text-ink-primary">
                      {uniqueHoldSummary.exactOrderCountAvailable
                        ? uniqueHoldSummary.uniqueOrderCount
                        : totalHoldScope}
                    </span>
                    <StatusBadge
                      status={
                        uniqueHoldSummary.hasAnyHold ? "HOLD" : "COMPLIANT"
                      }
                      size="sm"
                      label={
                        uniqueHoldSummary.hasAnyHold
                          ? text("Có HOLD", "Has HOLD")
                          : text("An toàn", "Clear")
                      }
                    />
                  </div>
                  <p className="text-[11px] text-ink-tertiary">
                    {uniqueHoldSummary.hasAnyHold ? (
                      <>
                        {containerHoldCount > 0 && (
                          <span className="block font-semibold text-accent-danger">
                            {text(
                              `${containerHoldCount} lệnh HOLD trên container`,
                              `${containerHoldCount} container HOLD order${containerHoldCount > 1 ? "s" : ""}`,
                            )}
                          </span>
                        )}
                        {heldLotCount > 0 && (
                          <span className="block">
                            {text(
                              `${heldLotCount} lô trong phả hệ bị HOLD (${heldSourceLotCount} lô nguồn đóng góp${inheritedHeldLotCount > 0 ? `, ${inheritedHeldLotCount} lô kế thừa` : ""})`,
                              `${heldLotCount} lineage lot${heldLotCount > 1 ? "s" : ""} held (${heldSourceLotCount} contributing source${inheritedHeldLotCount > 0 ? `, ${inheritedHeldLotCount} inherited` : ""})`,
                            )}
                          </span>
                        )}
                      </>
                    ) : (
                      text(
                        "Không phát hiện HOLD trực tiếp hay lô bị HOLD",
                        "No direct or lineage HOLDs detected",
                      )
                    )}
                  </p>
                </div>
              </div>

              {!!record.holds?.length && (
                <section
                  aria-label={text(
                    "Chi tiết lệnh HOLD trên container",
                    "Container HOLD details",
                  )}
                  className="rounded-2xl border border-functional-hold-border bg-functional-hold-bg/40 p-4 space-y-2.5"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-accent-danger uppercase tracking-wider">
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

              {/* Main Trace Overview & Action Toolbar Card */}
              <section className="record-card">
                <div className="record-card-header">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="record-icon-tile" aria-hidden="true">
                      <Package size={20} weight="bold" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="font-display text-base font-bold text-ink-primary">
                        {text(
                          "Nguồn từ khối lượng thực xếp",
                          "Sources from actual loading",
                        )}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
                        {focusContainerCode && (
                          <span className="rounded-full border border-accent-primary/25 bg-functional-balanced-bg px-2.5 py-0.5 font-mono text-[11px] font-bold text-accent-primary">
                            {focusContainerCode}
                          </span>
                        )}
                        {focusContainerStatus && (
                          <StatusBadge
                            status={
                              containerHoldCount > 0
                                ? "HOLD"
                                : focusContainerStatus === "CLOSED"
                                  ? "COMPLIANT"
                                  : "PENDING"
                            }
                            size="sm"
                            label={focusContainerStatus}
                          />
                        )}
                        {record.traceId && (
                          <span className="rounded-full border border-ink-tertiary/20 bg-surface-raised px-2.5 py-0.5 font-mono text-[11px] font-semibold text-ink-primary dark:bg-surface-overlay">
                            Trace ID: {record.traceId}
                          </span>
                        )}
                        {effectiveAsOf && (
                          <span>
                            {text("Tại thời điểm:", "As of:")}{" "}
                            {new Date(effectiveAsOf).toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {flowLayout && (
                      <div
                        role="tablist"
                        aria-label={text(
                          "Chế độ hiển thị truy vết",
                          "Trace display mode",
                        )}
                        className="inline-flex rounded-full border border-ink-tertiary/20 bg-surface-raised p-1 dark:bg-surface-overlay"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={viewMode === "table"}
                          onClick={() => setViewMode("table")}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                            viewMode === "table"
                              ? "bg-accent-primary text-white shadow-xs"
                              : "text-ink-secondary hover:text-ink-primary"
                          }`}
                        >
                          <TableIcon size={14} aria-hidden="true" />
                          <span>{text("Dạng bảng", "Table")}</span>
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={viewMode === "flowchart"}
                          onClick={() => setViewMode("flowchart")}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                            viewMode === "flowchart"
                              ? "bg-accent-primary text-white shadow-xs"
                              : "text-ink-secondary hover:text-ink-primary"
                          }`}
                        >
                          <FlowArrow size={14} aria-hidden="true" />
                          <span>{text("Sơ đồ dòng", "Flowchart")}</span>
                        </button>
                      </div>
                    )}

                    {canPlaceHold && (
                      <button
                        type="button"
                        onClick={() => setHoldModalOpen(true)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-accent-danger px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-accent-danger/90"
                      >
                        <ShieldWarning
                          size={15}
                          weight="fill"
                          aria-hidden="true"
                        />
                        <span>
                          {text(
                            "Đặt HOLD kèm chứng cứ",
                            "Place HOLD with evidence",
                          )}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-5 p-4 sm:p-5">
                  {viewMode === "flowchart" && flowLayout && (
                    <TraceFlowchart
                      layout={flowLayout}
                      selectedLotId={selectedResidueLotId || undefined}
                      onSelectLot={(lotId) => setSelectedResidueLotId(lotId)}
                      onSwitchToTable={() => setViewMode("table")}
                    />
                  )}

                  {viewMode === "table" && (
                    <>
                      {/* Plot-level totals summary */}
                      {plotTotals.length > 0 && (
                        <div className="space-y-2">
                          <ExportTable
                            caption={text(
                              "Tổng hợp đóng góp theo thửa ruộng",
                              "Plot-level contributions",
                            )}
                            columns={[
                              text("Thửa ruộng", "Plot"),
                              text(
                                "Nông hộ / Phiếu thu mua / Giống",
                                "Farmer / Receipt / Variety",
                              ),
                              text("Số lô nguồn", "Source lots"),
                              text("Tổng khối lượng (kg)", "Total mass (kg)"),
                              text("Tỷ lệ (%)", "Share (%)"),
                            ]}
                          >
                            {plotTotals.map((plot) => (
                              <tr key={plot.plotKey}>
                                <th
                                  scope="row"
                                  className="font-mono text-xs font-semibold text-ink-primary"
                                >
                                  {plot.plotLabel}
                                </th>
                                <td className="text-xs text-ink-secondary">
                                  {[
                                    ...plot.farmerNames,
                                    ...plot.procurementCodes,
                                    ...plot.varieties,
                                  ].join(" · ") || "—"}
                                </td>
                                <td className="font-mono text-xs">
                                  {plot.sourceLotIds.length}
                                </td>
                                <td className="font-mono text-xs font-semibold text-ink-primary">
                                  {plot.totalKg}
                                </td>
                                <td className="font-mono text-xs font-semibold text-accent-primary">
                                  {plot.percentage}%
                                </td>
                              </tr>
                            ))}
                          </ExportTable>
                        </div>
                      )}

                      {/* Per source lot contributions */}
                      <div className="space-y-3">
                        <ExportTable
                          caption={text(
                            "Đóng góp theo từng lô nguồn vào container",
                            "Container source lot contributions",
                          )}
                          columns={[
                            text("Lô nguồn", "Source lot"),
                            text("Thực xếp (kg)", "Loaded mass (kg)"),
                            text("Tỷ lệ (%)", "Share (%)"),
                            text(
                              "Phiếu thu mua / Thửa ruộng",
                              "Receipt / Plot",
                            ),
                            text("Chứng cứ nguồn", "Source evidence"),
                          ]}
                        >
                          {record.sourceContributions.length === 0 ? (
                            <tr>
                              <td
                                colSpan={5}
                                className="py-6 text-center text-xs text-ink-secondary"
                              >
                                {record.findings?.includes("NO_ACTUAL_LOADING")
                                  ? text(
                                      "Container chưa có dữ liệu thực xếp nên chưa phát sinh đóng góp từ lô nguồn.",
                                      "No actual loading has been recorded for this container yet.",
                                    )
                                  : orderedAncestryLots.length > 0
                                    ? text(
                                        `Thông tin đóng góp lô nguồn bị giới hạn hoặc chưa ghi nhận. Hiện có ${orderedAncestryLots.length} lô phả hệ chi tiết ở bảng bên dưới.`,
                                        `Source lot contributions are restricted or unavailable. ${orderedAncestryLots.length} lineage lots are listed in the ancestry tables below.`,
                                      )
                                    : text(
                                        "Không có đóng góp lô nguồn được ghi nhận.",
                                        "No source lot contributions recorded.",
                                      )}
                              </td>
                            </tr>
                          ) : (
                            record.sourceContributions.map((source) => {
                              const sourceRecordId =
                                source.provenance?.sourceRecordId;
                              const isOpen =
                                Boolean(sourceRecordId) &&
                                expandedSourceLotId === sourceRecordId;
                              return (
                                <tr key={source.sourceLotId}>
                                  <td className="font-mono text-xs font-semibold text-ink-primary">
                                    {lots.get(source.sourceLotId) ||
                                      source.sourceLotId}
                                  </td>
                                  <td className="font-mono text-xs">
                                    {source.quantityKg}
                                  </td>
                                  <td className="font-mono text-xs font-semibold text-accent-primary">
                                    {source.percentage
                                      ? `${source.percentage}%`
                                      : "—"}
                                  </td>
                                  <td className="text-xs text-ink-secondary">
                                    {[
                                      source.provenance?.procurementCode,
                                      source.provenance?.currentReferenceLabels
                                        ?.plotCode ?? source.provenance?.plotId,
                                      source.provenance?.riceVariety,
                                    ]
                                      .filter(Boolean)
                                      .join(" · ") ||
                                      source.status ||
                                      "—"}
                                  </td>
                                  <td>
                                    {sourceRecordId && canReadSourceEvidence ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedSourceLotId(
                                            isOpen ? null : sourceRecordId,
                                          )
                                        }
                                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                                          isOpen
                                            ? "border-accent-primary bg-accent-primary text-white"
                                            : "border-ink-tertiary/20 bg-surface-raised text-accent-primary hover:border-accent-primary/40 hover:bg-surface-overlay"
                                        }`}
                                      >
                                        <Flask size={13} aria-hidden="true" />
                                        <span>
                                          {isOpen
                                            ? text(
                                                "Ẩn chứng cứ",
                                                "Hide evidence",
                                              )
                                            : text(
                                                "Mẫu & kết quả lab",
                                                "Samples & lab",
                                              )}
                                        </span>
                                      </button>
                                    ) : (
                                      <span className="text-xs text-ink-tertiary">
                                        —
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </ExportTable>

                        {expandedSourceLotId &&
                          (() => {
                            const activeSource =
                              record.sourceContributions.find(
                                (s) =>
                                  s.provenance?.sourceRecordId ===
                                  expandedSourceLotId,
                              );
                            return (
                              <TraceSourceEvidence
                                sourceLotId={expandedSourceLotId}
                                sourceLotCode={
                                  (activeSource &&
                                    lots.get(activeSource.sourceLotId)) ??
                                  activeSource?.provenance?.procurementCode ??
                                  undefined
                                }
                              />
                            );
                          })()}
                      </div>

                      {Boolean(record.graph?.custodyEvents?.length) && (
                        <div className="space-y-2">
                          <ExportTable
                            caption={text(
                              "Sự kiện lưu ký và điều chuyển kho",
                              "Custody and location transfer events",
                            )}
                            columns={[
                              text("Lô hàng", "Lot"),
                              text("Nghiệp vụ", "Action"),
                              text("Vị trí", "Locations"),
                              text("Khối lượng (kg)", "Mass (kg)"),
                              text("Thời gian", "Occurred at"),
                            ]}
                          >
                            {record.graph!.custodyEvents!.map((evt) => {
                              const evtLotId =
                                evt.lotId ?? evt.primaryOutputLotId ?? "";
                              const fromLoc = evt.fromLocationId
                                ? (locationNames.get(evt.fromLocationId) ??
                                  evt.fromLocationId)
                                : null;
                              const toLocId =
                                evt.toLocationId ?? evt.locationId;
                              const toLoc = toLocId
                                ? (locationNames.get(toLocId) ?? toLocId)
                                : null;
                              return (
                                <tr key={evt.id}>
                                  <th
                                    scope="row"
                                    className="font-mono text-xs font-semibold text-ink-primary"
                                  >
                                    {evtLotId
                                      ? (lots.get(evtLotId) ?? evtLotId)
                                      : "—"}
                                  </th>
                                  <td className="text-xs">
                                    {traceRelationLabel(
                                      evt.kind ?? evt.action,
                                      locale,
                                    )}
                                  </td>
                                  <td className="text-xs text-ink-secondary">
                                    {fromLoc && toLoc
                                      ? `${fromLoc} → ${toLoc}`
                                      : (toLoc ?? fromLoc ?? "—")}
                                  </td>
                                  <td className="font-mono text-xs">
                                    {evt.quantityKg ?? "—"}
                                  </td>
                                  <td className="font-mono text-xs text-ink-secondary">
                                    {evt.occurredAt
                                      ? new Date(
                                          evt.occurredAt,
                                        ).toLocaleString()
                                      : "—"}
                                  </td>
                                </tr>
                              );
                            })}
                          </ExportTable>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </section>

              {!!record.graph?.lots.length && (
                <ContainerLotFlow
                  key={`flow:${containerId}`}
                  names={lots}
                  edges={record.graph.edges}
                  loading={record.graph.loadingEdges ?? []}
                />
              )}

              {viewMode === "table" && !!record.graph?.loadingEdges?.length && (
                <ActualLoading
                  edges={record.graph.loadingEdges}
                  names={lots}
                  locations={locationNames}
                  containers={actualContainerSummaries}
                />
              )}

              {allResidueLotIds.length > 0 && (
                <LoadedLotResidue
                  key={`residue:${containerId}`}
                  lots={lots}
                  lotIds={allResidueLotIds}
                  selectedId={selectedResidueLotId}
                  onSelect={setSelectedResidueLotId}
                />
              )}

              {/* Paginated Historical Ancestry Lots */}
              {viewMode === "table" && orderedAncestryLots.length > 0 && (
                <section className="record-card">
                  <div className="record-card-header">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="record-icon-tile" aria-hidden="true">
                        <GitBranch size={20} weight="bold" />
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-base font-bold text-ink-primary">
                          {text(
                            "Danh sách lô tổ tiên lịch sử",
                            "Historical ancestry lots",
                          )}
                        </h3>
                        <StatusBadge
                          status="ACTIVE"
                          size="sm"
                          label={`${orderedAncestryLots.length}`}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-ink-secondary">
                      <button
                        type="button"
                        aria-label={text(
                          "Trang trước lô tổ tiên",
                          "Previous ancestry lots page",
                        )}
                        disabled={currentLotsPage <= 1}
                        onClick={() => setAncestryLotsPage(currentLotsPage - 1)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-full border border-ink-tertiary/20 bg-surface-base px-3 py-1 font-semibold text-ink-primary transition-colors hover:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-40 dark:bg-surface-overlay"
                      >
                        <CaretLeft size={13} aria-hidden="true" />
                        <span>{text("Trước", "Prev")}</span>
                      </button>
                      <span className="font-mono font-semibold text-ink-primary">
                        {currentLotsPage} / {ancestryLotsTotalPages}
                      </span>
                      <button
                        type="button"
                        aria-label={text(
                          "Trang sau lô tổ tiên",
                          "Next ancestry lots page",
                        )}
                        disabled={currentLotsPage >= ancestryLotsTotalPages}
                        onClick={() => setAncestryLotsPage(currentLotsPage + 1)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-full border border-ink-tertiary/20 bg-surface-base px-3 py-1 font-semibold text-ink-primary transition-colors hover:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-40 dark:bg-surface-overlay"
                      >
                        <span>{text("Sau", "Next")}</span>
                        <CaretRight size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="p-4 sm:p-5">
                    <ExportTable
                      caption={text(
                        "Các lô trong phả hệ container",
                        "Container ancestry lots",
                      )}
                      columns={[
                        text("Mã lô", "Lot code"),
                        text("Công đoạn", "Stage"),
                        text("Sản lượng (kg)", "Produced (kg)"),
                        text(
                          "Tồn / Khả dụng (kg)",
                          "Physical / Available (kg)",
                        ),
                        text("Trạng thái HOLD", "HOLD status"),
                      ]}
                    >
                      {visibleAncestryLots.map((lot) => {
                        const held =
                          Boolean(lot.restrictions?.length) ||
                          Boolean(lot.directHold) ||
                          Boolean(lot.effectiveHold) ||
                          Boolean(lot.directHoldIds?.length) ||
                          Boolean(lot.effectiveHoldIds?.length);
                        const physicalKg =
                          lot.quantityKg ??
                          (lot.positions?.length
                            ? lot.positions
                                .reduce(
                                  (sum, p) =>
                                    sum.plus(new Decimal(p.quantityKg || "0")),
                                  new Decimal(0),
                                )
                                .toString()
                            : undefined);
                        const availKg =
                          lot.availableKg ??
                          (lot.positions?.some((p) => p.availableKg != null)
                            ? lot.positions
                                .reduce(
                                  (sum, p) =>
                                    sum.plus(new Decimal(p.availableKg || "0")),
                                  new Decimal(0),
                                )
                                .toString()
                            : undefined);
                        return (
                          <tr key={lot.id}>
                            <th
                              scope="row"
                              className="font-mono text-xs font-semibold"
                            >
                              <button
                                type="button"
                                onClick={() => setSelectedResidueLotId(lot.id)}
                                className="text-accent-primary hover:underline"
                              >
                                {lot.code}
                              </button>
                            </th>
                            <td className="text-xs">
                              {lot.stage
                                ? traceStageLabel(lot.stage, locale)
                                : "—"}
                            </td>
                            <td className="font-mono text-xs">
                              {lot.producedKg}
                            </td>
                            <td className="font-mono text-xs">
                              {physicalKg ?? "—"} / {availKg ?? "—"}
                            </td>
                            <td>
                              {held ? (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <StatusBadge
                                    status="HOLD"
                                    label={
                                      lot.restrictions?.join(", ") ||
                                      (lot.directHoldIds?.length
                                        ? text("HOLD trực tiếp", "Direct HOLD")
                                        : text(
                                            "HOLD kế thừa",
                                            "Inherited HOLD",
                                          ))
                                    }
                                    size="sm"
                                  />
                                  <Link
                                    to={`${riskPaths.traceback}?lotId=${encodeURIComponent(lot.id)}&direction=forward`}
                                    className="text-[11px] font-semibold text-accent-primary hover:underline"
                                  >
                                    {text("Mở lô →", "Open lot →")}
                                  </Link>
                                </div>
                              ) : (
                                <span className="text-xs text-ink-tertiary">
                                  —
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </ExportTable>
                  </div>
                </section>
              )}

              {/* Paginated Historical Material Relationships */}
              {viewMode === "table" && ancestryEdges.length > 0 && (
                <section className="record-card">
                  <div className="record-card-header">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="record-icon-tile" aria-hidden="true">
                        <FlowArrow size={20} weight="bold" />
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-base font-bold text-ink-primary">
                          {text(
                            "Liên kết vật tư lịch sử giữa các lô",
                            "Historical material relationships",
                          )}
                        </h3>
                        <StatusBadge
                          status="ACTIVE"
                          size="sm"
                          label={`${ancestryEdges.length}`}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-ink-secondary">
                      <button
                        type="button"
                        aria-label={text(
                          "Trang trước liên kết vật tư",
                          "Previous material edges page",
                        )}
                        disabled={currentEdgesPage <= 1}
                        onClick={() =>
                          setAncestryEdgesPage(currentEdgesPage - 1)
                        }
                        className="inline-flex min-h-9 items-center gap-1 rounded-full border border-ink-tertiary/20 bg-surface-base px-3 py-1 font-semibold text-ink-primary transition-colors hover:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-40 dark:bg-surface-overlay"
                      >
                        <CaretLeft size={13} aria-hidden="true" />
                        <span>{text("Trước", "Prev")}</span>
                      </button>
                      <span className="font-mono font-semibold text-ink-primary">
                        {currentEdgesPage} / {ancestryEdgesTotalPages}
                      </span>
                      <button
                        type="button"
                        aria-label={text(
                          "Trang sau liên kết vật tư",
                          "Next material edges page",
                        )}
                        disabled={currentEdgesPage >= ancestryEdgesTotalPages}
                        onClick={() =>
                          setAncestryEdgesPage(currentEdgesPage + 1)
                        }
                        className="inline-flex min-h-9 items-center gap-1 rounded-full border border-ink-tertiary/20 bg-surface-base px-3 py-1 font-semibold text-ink-primary transition-colors hover:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-40 dark:bg-surface-overlay"
                      >
                        <span>{text("Sau", "Next")}</span>
                        <CaretRight size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="p-4 sm:p-5">
                    <ExportTable
                      caption={text(
                        "Quan hệ nguồn gốc",
                        "Ancestry relationships",
                      )}
                      columns={[
                        text("Lô đầu vào", "Input lot"),
                        text("Loại nghiệp vụ", "Relation"),
                        text("Lô đầu ra", "Output lot"),
                        text("Đầu vào (kg)", "Input (kg)"),
                        text("Đầu ra (kg)", "Output (kg)"),
                      ]}
                    >
                      {visibleAncestryEdges.map((edge, index) => (
                        <tr
                          key={`${edge.inputLotId}:${edge.outputLotId}:${index}`}
                        >
                          <td className="font-mono text-xs font-semibold text-ink-primary">
                            {lots.get(edge.inputLotId) || edge.inputLotId}
                          </td>
                          <td className="text-xs">
                            <span className="inline-flex items-center rounded-md border border-ink-tertiary/20 bg-surface-raised px-2 py-0.5 text-[11px] font-semibold text-ink-secondary dark:bg-surface-overlay">
                              {traceRelationLabel(
                                edge.relationType ?? edge.kind,
                                locale,
                              )}
                            </span>
                          </td>
                          <td className="font-mono text-xs font-semibold text-accent-primary">
                            {lots.get(edge.outputLotId) || edge.outputLotId}
                          </td>
                          <td className="font-mono text-xs">
                            {edge.inputConsumedKg}
                          </td>
                          <td className="font-mono text-xs">
                            {edge.outputProducedKg || "—"}
                          </td>
                        </tr>
                      ))}
                    </ExportTable>
                  </div>
                </section>
              )}

              <PlaceHoldModal
                isOpen={holdModalOpen}
                onClose={() => setHoldModalOpen(false)}
                onSuccess={async () => {
                  await trace.refetch();
                }}
                traceId={record.traceId}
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
                  containerCode:
                    actualContainerSummaries.find(
                      (c) => c.containerId === containerId,
                    )?.code ||
                    input ||
                    containerId,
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
