import React, { useContext, useEffect, useState, useRef, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Link, UNSAFE_DataRouterContext, useBlocker, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { receiptPath } from "../paths";
import { toDecimal } from "@/shared/utils/decimalMass";
import {
  procurementEndpoints,
  type RegisterProcurementRequest,
  type ProcurementReceivingOption,
} from "@/api/procurement";
import { preharvestEndpoints } from "@/api/captureExtended";
import { ApiError } from "@/api/client";
import { collectPages, pageItems } from "@/api/query";
import { selectSessionOwner, selectSessionScope } from "@/app/store/sessionOwner";
import { ConfirmPopover } from "@/shared/ui/ConfirmPopover";
import { useAuthStore } from "@/app/store/authStore";
import {
  getQueuedProcurements,
  onProcurementQueueChanged,
  queueProcurement,
} from "@/features/field/offline/procurementQueue";
import { getPendingFieldCount } from "../offline/pendingFieldCount";
import {
  getCachedFarmers,
  getCachedRefData,
  onOfflineCacheUpdated,
  saveCachedFarmers,
  saveCachedRefData,
  type CachedFarmer,
  type CachedReferenceData,
  type CachedPlotSeason,
  type CachedPlot,
} from "@/features/field/offline/offlineCache";
import { useUiStore } from "@/app/store/uiStore";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { Modal } from "@/shared/ui/Modal";
import { RecordPagination } from "@/shared/ui/RecordWorkspace";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { ProcurementLineScreening } from "../components/ProcurementLineScreening";
import { useProcurementHarvestDates } from "../hooks/useProcurementHarvestDates";
import {
  isProcurementHarvestRejection,
  procurementHarvestIssue,
  procurementReceiptDate,
  procurementScreeningRetryMessage,
} from "../model/procurementHarvest";
import {
  Receipt,
  Plus,
  ArrowsClockwise,
  MagnifyingGlass,
  CheckCircle,
  WarningCircle,
  X,
  Drop,
  User,
  Calendar,
  Warehouse,
  CloudSlash,
  Plant,
  Trash,
} from "@phosphor-icons/react";

function collectReceiptLookup<T>(load: (paging: { page: number; pageSize: number }) => Promise<unknown>) {
  return collectPages<T>(async (paging) => {
    const response = await load(paging);
    return {
      items: pageItems<T>(response),
      hasMore: Boolean(response && typeof response === "object" && "hasMore" in response && response.hasMore),
    };
  });
}

const DEFAULT_MASS_UNITS = [
  { code: "KG", name: "Kilogram", kgFactor: "1" },
  { code: "G", name: "Gram", kgFactor: "0.001" },
  { code: "T", name: "Tấn", kgFactor: "1000" },
];

function toLocalDateTimeInput(date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

interface ReceiptLineDraft {
  key: string;
  plotSeasonId: string;
  measuredValue: string;
  measuredUnit: string;
  moisturePercent: string;
  harvestedOn: string;
  harvestConfirmation: string;
  preharvestReviewId: string;
}

interface ProcurementReceiptItem {
  id: string;
  code?: string;
  farmerId: string;
  farmerName?: string;
  commodityName?: string;
  receivedAt: string;
  itemCount?: number;
  totalQuantityKg?: number;
  totalNetMassKg?: string;
  remainingStockKg?: string;
  availableStockKg?: string;
  status?: string;
  isOfflinePending?: boolean;
  items?: Array<{
    lineNo: number;
    measuredValue: string | null;
    measuredUnit: string | null;
    moisturePercent: string | null;
    lotId: string;
  }>;
}

function toLocalCalendarDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function matchesPendingFilters(
  item: ProcurementReceiptItem,
  filters: {
    farmerFilter: string;
    fromDate: string;
    toDate: string;
    searchQuery: string;
  },
): boolean {
  if (filters.farmerFilter && item.farmerId !== filters.farmerFilter) {
    return false;
  }
  if (filters.fromDate || filters.toDate) {
    const day = toLocalCalendarDate(item.receivedAt);
    if (!day) return false;
    if (filters.fromDate && day < filters.fromDate) return false;
    if (filters.toDate && day > filters.toDate) return false;
  }
  if (filters.searchQuery.trim()) {
    const q = filters.searchQuery.trim().toLowerCase();
    const hit =
      item.code?.toLowerCase().includes(q) ||
      item.farmerName?.toLowerCase().includes(q) ||
      item.status?.toLowerCase().includes(q) ||
      item.id.toLowerCase().includes(q);
    if (!hit) return false;
  }
  return true;
}

function buildPendingReceiptItems(
  queued: Awaited<ReturnType<typeof getQueuedProcurements>>,
  cachedFarmers: CachedFarmer[] | null | undefined,
  massUnits: ReadonlyArray<{ code: string; kgFactor: string }> | undefined,
  fallbackFarmerLabel: string,
): ProcurementReceiptItem[] {
  const units = massUnits?.length ? massUnits : DEFAULT_MASS_UNITS;
  return queued.map((q) => {
    const rawItems = q.request.payload?.items ?? [];
    const mappedItems = rawItems.map((item, idx) => ({
      lineNo: Number(item.lineNo ?? idx + 1),
      measuredValue: item.measuredValue,
      measuredUnit: item.measuredUnit,
      moisturePercent: item.moisturePercent,
      lotId: item.lotId,
    }));
    let computedWeight = toDecimal(0);
    let canComputeWeight = mappedItems.length > 0;
    for (const item of mappedItems) {
      const unitCode = (item.measuredUnit || "KG").toUpperCase();
      const unitMeta = units.find((u) => u.code.toUpperCase() === unitCode);
      const valStr = item.measuredValue?.trim();
      if (!unitMeta || !valStr || isNaN(Number(valStr))) {
        canComputeWeight = false;
        break;
      }
      computedWeight = computedWeight.plus(
        toDecimal(valStr).mul(toDecimal(unitMeta.kgFactor)),
      );
    }
    const matchedFarmer = (cachedFarmers || []).find(
      (f) => f.id === q.request.payload?.farmerId,
    );
    return {
      id: q.id,
      code: `OFFLINE-${q.request.clientOperationId.slice(0, 8).toUpperCase()}`,
      farmerId: q.request.payload?.farmerId || "",
      farmerName: matchedFarmer?.name || fallbackFarmerLabel,
      receivedAt: q.request.payload?.receivedAt || q.capturedAt,
      itemCount: mappedItems.length,
      totalNetMassKg: canComputeWeight ? computedWeight.toString() : undefined,
      isOfflinePending: true,
      status: "PENDING",
      items: mappedItems,
    };
  });
}

function DiscardReceiptDialog({ open, unconfirmed, onDiscard, onKeep }: {
  open: boolean;
  unconfirmed: boolean;
  onDiscard: () => void;
  onKeep: () => void;
}) {
  return (
    <ConfirmPopover
      isOpen={open}
      title="Bỏ bản nháp phiếu thu mua?"
      description={unconfirmed
        ? "Máy chủ có thể đã nhận phiếu. Kiểm tra danh sách phiếu trước khi lập phiếu mới."
        : "Thông tin đã nhập trong phiếu này sẽ bị mất."}
      confirmLabel="Bỏ bản nháp"
      cancelLabel="Tiếp tục nhập"
      onConfirm={onDiscard}
      onCancel={onKeep}
    />
  );
}

function ReceiptNavigationGuard({ dirty, submitting, unconfirmed }: {
  dirty: boolean;
  submitting: boolean;
  unconfirmed: boolean;
}) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    (dirty || submitting) && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (submitting && blocker.state === "blocked") blocker.reset();
  }, [blocker, submitting]);
  return (
    <DiscardReceiptDialog
      open={!submitting && blocker.state === "blocked"}
      unconfirmed={unconfirmed}
      onDiscard={() => { if (blocker.state === "blocked") blocker.proceed(); }}
      onKeep={() => { if (blocker.state === "blocked") blocker.reset(); }}
    />
  );
}

export const ProcurementReceiptPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canCapture = useAuthStore((state) =>
    state.user?.permissions.includes("purchases.write"),
  );
  const isOnline = useUiStore((state) => state.isOnline);
  const procurementSyncMode = useUiStore((state) => state.procurementSyncMode);
  const setPendingOfflineCount = useUiStore(
    (state) => state.setPendingOfflineCount,
  );
  const queryClient = useQueryClient();
  const scope = useAuthStore(selectSessionScope);
  const owner = useAuthStore(selectSessionOwner);
  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [farmerFilter, setFarmerFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sortBy, setSortBy] = useState<"receivedAt" | "code" | "status">(
    "receivedAt",
  );
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchQuery.trim() !== debouncedSearch) {
        setDebouncedSearch(searchQuery.trim());
        setPage(1);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, debouncedSearch]);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState<{
    farmerId: string;
    collectionSiteId: string;
    receivingLocationId: string;
    commodityId: string;
    receivedAt: string;
    items: ReceiptLineDraft[];
  }>({
    farmerId: "",
    collectionSiteId: "",
    receivingLocationId: "",
    commodityId: "",
    receivedAt: "",
    items: [],
  });
  const [submitting, setSubmitting] = useState(false);
  const [screeningReset, setScreeningReset] = useState(0);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [validation, setValidation] = useState<{ field: string; message: string } | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [initialDraft, setInitialDraft] = useState("");
  const pendingRequest = useRef<RegisterProcurementRequest | null>(null);
  const submittingRef = useRef(false);
  const inDataRouter = Boolean(useContext(UNSAFE_DataRouterContext));
  const dirty = isModalOpen && JSON.stringify(formData) !== initialDraft;

  useEffect(() => {
    if (!dirty && !submitting) return;
    const preventUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", preventUnload);
    return () => window.removeEventListener("beforeunload", preventUnload);
  }, [dirty, submitting]);

  useEffect(() => {
    const id = validation ? `receipt-${validation.field}` : formError ? "receipt-form-error" : null;
    if (id) document.getElementById(id)?.focus();
  }, [formError, validation]);

  const validationAttrs = (field: string) => ({
    id: `receipt-${field}`,
    "aria-invalid": validation?.field === field || undefined,
    "aria-describedby": validation?.field === field ? `receipt-${field}-error` : undefined,
  });
  const fieldError = (field: string) => validation?.field === field && (
    <p id={`receipt-${field}-error`} role="alert" className="mt-1 text-accent-danger">{validation.message}</p>
  );

  // Helper to extract receiving options
  const getReceivingOptions = useCallback(
    (ref: CachedReferenceData | null): ProcurementReceivingOption[] => {
      if (ref?.receivingOptions && ref.receivingOptions.length > 0) {
        return ref.receivingOptions;
      }
      if (ref?.collectionSites && ref.collectionSites.length > 0) {
        return ref.collectionSites.map((site, idx) => ({
          collectionSiteId: site.id,
          collectionSiteCode: site.code || `SITE-${idx + 1}`,
          collectionSiteName: site.name || `Trạm cân ${idx + 1}`,
          receivingLocationId:
            ref.receivingLocations?.[idx]?.id ||
            ref.receivingLocations?.[0]?.id ||
            site.id,
          receivingLocationCode:
            ref.receivingLocations?.[idx]?.code || "LOC-MAIN",
        }));
      }
      return [];
    },
    [],
  );

  const params: Record<string, string | number> = { page, pageSize: 20, sortBy, sortDirection };
  if (debouncedSearch) params.search = debouncedSearch;
  if (farmerFilter) params.farmerId = farmerFilter;
  if (fromDate) params.from = fromDate;
  if (toDate) params.to = toDate;

  const receiptQuery = useQuery({
    queryKey: ["procurement-receipts", scope, params],
    queryFn: ({ signal }) => procurementEndpoints.getProcurements(params, signal),
    enabled: isOnline,
    staleTime: 0,
    placeholderData: (previous, query) => query?.queryKey[1] === scope ? previous : undefined,
  });
  const localQuery = useQuery({
    queryKey: ["procurement-local", scope],
    networkMode: "always",
    staleTime: 0,
    queryFn: async () => {
      const [farmers, reference, queued] = await Promise.all([
        getCachedFarmers(),
        getCachedRefData(),
        getQueuedProcurements(),
      ]);
      return { farmers, reference, queued };
    },
  });
  useEffect(() => {
    const reloadLocal = () => {
      void queryClient.invalidateQueries({ queryKey: ["procurement-local", scope] });
    };
    const unsubscribeCache = onOfflineCacheUpdated(reloadLocal);
    const unsubscribeQueue = onProcurementQueueChanged((reason) => {
      reloadLocal();
      if (reason === "synced") {
        void queryClient.invalidateQueries({ queryKey: ["procurement-receipts", scope] });
          for (const key of ["capture-work", "capture-report", "crop-calendar-overview", "crop-calendar-detail", "crop-calendar-season-month"]) {
            void queryClient.invalidateQueries({ queryKey: [key] });
          }
      }
    });
    return () => {
      unsubscribeCache();
      unsubscribeQueue();
    };
  }, [queryClient, scope]);

  const farmerQuery = useQuery({
    queryKey: ["procurement-farmers", scope],
    enabled: isOnline,
    staleTime: 5 * 60_000,
    queryFn: async ({ signal }) => {
      const farmers = await collectReceiptLookup<CachedFarmer>((paging) =>
        procurementEndpoints.getFarmers(paging, signal),
      );
      signal.throwIfAborted();
      await saveCachedFarmers(farmers, false, owner);
      return farmers;
    },
  });
  const referenceQuery = useQuery({
    queryKey: ["procurement-reference", scope],
    enabled: isOnline && isModalOpen && Boolean(canCapture),
    staleTime: 5 * 60_000,
    queryFn: async ({ signal }) => {
      const [reference, plotSeasons, plots] = await Promise.all([
        procurementEndpoints.getReferenceData(undefined, signal),
        collectReceiptLookup<CachedPlotSeason>((paging) => procurementEndpoints.getPlotSeasons(paging, signal)),
        collectReceiptLookup<CachedPlot>((paging) => procurementEndpoints.getPlots(paging, signal)),
      ]);
      const data = { ...reference, plotSeasons, plots };
      signal.throwIfAborted();
      await saveCachedRefData(data, false, owner);
      return data;
    },
  });
  const policyQuery = useQuery({
    queryKey: ["procurement-preharvest-policy", scope],
    enabled: isOnline && isModalOpen && Boolean(canCapture),
    queryFn: ({ signal }) => preharvestEndpoints.getPolicy(signal),
    retry: false,
  });
  const harvestDates = useProcurementHarvestDates(
    formData.items.map((line) => line.plotSeasonId),
    isOnline && isModalOpen && Boolean(canCapture),
  );
  const checkingHarvest = formData.items.some((line) => line.plotSeasonId) &&
    (harvestDates.isPending || harvestDates.isFetching);

  const farmers = farmerQuery.data ?? localQuery.data?.farmers ?? [];
  const refData: CachedReferenceData | null = referenceQuery.data ?? localQuery.data?.reference ?? null;
  const allPlotSeasons = refData?.plotSeasons;
  const allPlots = refData?.plots;
  const maxHarvestDate = procurementReceiptDate(formData.receivedAt);
  const preharvestRequired = policyQuery.data?.requireReviewForProcurement ?? false;

  const list = isOnline ? receiptQuery.data : undefined;
  const serverReceipts = pageItems<ProcurementReceiptItem>(list);
  const totalCount = Array.isArray(list) ? list.length : (list?.totalCount ?? serverReceipts.length);
  const hasMore = !Array.isArray(list) && Boolean(list?.hasMore);
  const pendingItems = buildPendingReceiptItems(
    localQuery.data?.queued ?? [], farmers, refData?.massUnits,
    t("field.receipt.offlineFarmer", "Nông hộ (Chờ đồng bộ)"),
  );
  const receipts = [...(!isOnline || page === 1 ? pendingItems : []), ...serverReceipts];
  const loading = isOnline ? receiptQuery.isFetching : localQuery.isFetching;
  const listError = isOnline ? receiptQuery.error : localQuery.error;

  function reloadReceipts() {
    void (isOnline ? receiptQuery.refetch() : localQuery.refetch());
  }

  // Filter plot-seasons for the currently selected farmer in formData
  const getAvailablePlotSeasons = useCallback(
    (selectedFarmerId: string): CachedPlotSeason[] => {
      if (!selectedFarmerId || !allPlots || !allPlotSeasons) return [];
      const farmerPlots = allPlots.filter(
        (p) => p.farmerId === selectedFarmerId,
      );
      if (farmerPlots.length === 0) return [];
      const plotIds = new Set(farmerPlots.map((p) => p.id));
      return allPlotSeasons.filter((ps) => plotIds.has(ps.plotId));
    },
    [allPlots, allPlotSeasons],
  );

  const unitOptions =
    refData?.massUnits && refData.massUnits.length > 0
      ? refData.massUnits
      : DEFAULT_MASS_UNITS;
  const maxLines = Math.max(1, refData?.maxLinesPerReceipt ?? 20);

  const handleOpenCreate = () => {
    if (!canCapture) return;
    const defaultCommId =
      refData?.commodity?.id || refData?.commodities?.[0]?.id || "";

    const draft = {
      farmerId: "",
      collectionSiteId: "",
      receivingLocationId: "",
      commodityId: defaultCommId,
      receivedAt: toLocalDateTimeInput(new Date()),
      items: [
        {
          key: crypto.randomUUID(),
          plotSeasonId: "",
          measuredValue: "",
          measuredUnit: "",
          moisturePercent: "",
          harvestedOn: "",
          harvestConfirmation: "",
          preharvestReviewId: "",
        },
      ],
    };
    setInitialDraft(JSON.stringify(draft));
    setScreeningReset(0);
    pendingRequest.current = null;
    setUnconfirmed(false);
    setFormError(null);
    setValidation(null);
    setFormData(draft);
    setIsModalOpen(true);
  };

  const handleFarmerChange = (farmerId: string) => {
    const availablePlotSeasons = getAvailablePlotSeasons(farmerId);
    const allowedIds = new Set(availablePlotSeasons.map((ps) => ps.id));
    setFormData((prev) => ({
      ...prev,
      farmerId,
      items: prev.items.map((line) => ({
        ...line,
        plotSeasonId: allowedIds.has(line.plotSeasonId)
          ? line.plotSeasonId
          : "",
        harvestedOn: allowedIds.has(line.plotSeasonId) ? line.harvestedOn : "",
        harvestConfirmation: allowedIds.has(line.plotSeasonId) ? line.harvestConfirmation : "",
        preharvestReviewId: allowedIds.has(line.plotSeasonId)
          ? line.preharvestReviewId
          : "",
      })),
    }));
  };

  const handleAddLine = () => {
    if (formData.items.length >= maxLines) return;
    setFormData((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          key: crypto.randomUUID(),
          plotSeasonId: "",
          measuredValue: "",
          measuredUnit: "",
          moisturePercent: "",
          harvestedOn: "",
          harvestConfirmation: "",
          preharvestReviewId: "",
        },
      ],
    }));
  };

  const handleUpdateLine = (key: string, patch: Partial<ReceiptLineDraft>) => {
    setFormData((prev) => ({
      ...prev,
      items: prev.items.map((line) =>
        line.key === key ? { ...line, ...patch } : line,
      ),
    }));
  };

  const handleRemoveLine = (key: string) => {
    setFormData((prev) =>
      prev.items.length <= 1
        ? prev
        : { ...prev, items: prev.items.filter((line) => line.key !== key) },
    );
  };

  function handleCloseModal() {
    if (submittingRef.current) return;
    if (dirty || unconfirmed) setDiscardOpen(true);
    else setIsModalOpen(false);
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submittingRef.current) return;
    setFormError(null);
    setValidation(null);

    function rejectField(field: string, message: string) {
      setValidation({ field, message });
    }

    const selectedCommodityId = formData.commodityId || refData?.commodity?.id || refData?.commodities?.[0]?.id;
    const parsedReceivedAt = new Date(formData.receivedAt);
    const normalizedLines = formData.items.map((line) => ({
      key: line.key,
      plotSeasonId: line.plotSeasonId,
      measuredValue: line.measuredValue.trim().replace(",", "."),
      measuredUnit: line.measuredUnit,
      moisturePercent: line.moisturePercent.trim().replace(",", "."),
      harvestedOn: line.harvestedOn.trim(),
      preharvestReviewId: line.preharvestReviewId.trim(),
    }));
    const existingRequest = pendingRequest.current;
    if (!existingRequest) {
      if (!formData.farmerId) {
        return rejectField("farmer", t("field.receipt.errorSelectFarmer", "Vui lòng chọn nông hộ thu mua."));
      }
      if (Number.isNaN(parsedReceivedAt.getTime())) {
        return rejectField("received-at", "Vui lòng nhập thời điểm cân hợp lệ.");
      }
      if (!formData.collectionSiteId || !formData.receivingLocationId) {
        return rejectField("receiving", "Vui lòng chọn điểm cân và trạm tiếp nhận.");
      }
      if (!selectedCommodityId || !normalizedLines.length) {
        setFormError("Cần có mặt hàng và ít nhất một dòng cân trước khi lưu phiếu.");
        return;
      }
      if (isOnline && (policyQuery.isError || harvestDates.isError)) {
        setFormError("Chưa xác minh được lịch mùa vụ hoặc chính sách sàng lọc. Hãy tải lại dữ liệu trước khi gửi phiếu.");
        return;
      }
      for (const line of normalizedLines) {
        if (!line.plotSeasonId) return rejectField(`${line.key}-plot`, "Vui lòng chọn thửa ruộng và vụ mùa.");
        if (!/^[0-9]+(?:\.[0-9]+)?$/.test(line.measuredValue) || !Number.isFinite(Number(line.measuredValue)) || Number(line.measuredValue) <= 0) {
          return rejectField(`${line.key}-weight`, "Vui lòng nhập khối lượng lớn hơn 0.");
        }
        if (!line.measuredUnit) return rejectField(`${line.key}-unit`, "Vui lòng chọn đơn vị khối lượng.");
        if (!/^[0-9]+(?:\.[0-9]+)?$/.test(line.moisturePercent) || Number(line.moisturePercent) > 100) {
          return rejectField(`${line.key}-moisture`, "Vui lòng nhập độ ẩm từ 0 đến 100%.");
        }
        if (isOnline && (!policyQuery.data || !harvestDates.data)) {
          setFormError("Đang xác minh lịch mùa vụ và chính sách sàng lọc. Vui lòng chờ.");
          return;
        }
        const issue = procurementHarvestIssue(
          line, isOnline ? harvestDates.data?.[line.plotSeasonId] : undefined,
          isOnline && preharvestRequired, parsedReceivedAt.toISOString(),
        );
        if (issue) return rejectField(`${line.key}-screening`, issue);
      }
    }

    const request: RegisterProcurementRequest = existingRequest ?? {
      deviceId: "grainledger-web",
      clientOperationId: crypto.randomUUID(),
      capturedAt: new Date().toISOString(),
      payloadSchemaVersion: 2,
      payload: {
        entityId: crypto.randomUUID(),
        farmerId: formData.farmerId,
        collectionSiteId: formData.collectionSiteId,
        receivingLocationId: formData.receivingLocationId,
        commodityId: selectedCommodityId!,
        receivedAt: parsedReceivedAt.toISOString(),
        items: normalizedLines.map(({ plotSeasonId, measuredValue, measuredUnit, moisturePercent, harvestedOn, preharvestReviewId }, index) => ({
          itemId: crypto.randomUUID(),
          lineNo: index + 1,
          plotSeasonId,
          measuredValue,
          measuredUnit,
          moisturePercent,
          lotId: crypto.randomUUID(),
          sourceLotId: crypto.randomUUID(),
          ...(harvestedOn ? { harvestedOn } : {}),
          ...(preharvestReviewId ? { preharvestReviewId } : {}),
        })),
      },
    };

    submittingRef.current = true;
    setSubmitting(true);
    setSuccessMsg(null);

    async function saveToQueue(needsScreeningCheck: boolean) {
      if (selectSessionScope(useAuthStore.getState()) !== scope) throw new ApiError(401, "Phiên đăng nhập đã thay đổi.");
      await queueProcurement(request, needsScreeningCheck);
      if (selectSessionScope(useAuthStore.getState()) !== scope) return;
      setPendingOfflineCount(await getPendingFieldCount());
      setSuccessMsg(needsScreeningCheck
        ? "Đã lưu phiếu trên thiết bị. Khi có mạng, hàng đợi sẽ kiểm tra lịch mùa vụ và sàng lọc trước khi gửi."
        : t(
        procurementSyncMode === "auto" ? "field.receipt.savedOfflineAuto" : "field.receipt.savedOfflineManual",
        procurementSyncMode === "auto"
          ? "Đã lưu phiếu trên thiết bị. Phiếu sẽ tự đồng bộ khi kết nối máy chủ trở lại."
          : "Đã lưu phiếu trên thiết bị. Vào Hàng đợi đồng bộ và bấm Đồng bộ để gửi phiếu.",
      ));
    }

    let uncertain = Boolean(existingRequest);
    try {
      if (!isOnline) await saveToQueue(!existingRequest);
      else {
        try {
          const response = await procurementEndpoints.registerProcurement(request);
          if (!response?.id) throw new ApiError(502, "Chưa nhận được xác nhận ghi phiếu từ máy chủ.");
          if (selectSessionScope(useAuthStore.getState()) !== scope) return;
          const summaryMass = normalizedLines.map((line) => `${line.measuredValue} ${line.measuredUnit}`).join(" + ");
          setSuccessMsg(t("field.receipt.successCreated", "Đã lập thành công Phiếu thu mua {{code}} ({{weight}})", {
            code: response?.code || "mới",
            weight: summaryMass,
          }));
          void queryClient.invalidateQueries({ queryKey: ["procurement-receipts", scope] });
          for (const key of ["capture-work", "capture-report", "crop-calendar-overview", "crop-calendar-detail", "crop-calendar-season-month"]) {
            void queryClient.invalidateQueries({ queryKey: [key] });
          }
        } catch (error) {
          uncertain = error instanceof ApiError && (error.status === 0 || error.status >= 500);
          if (!(error instanceof ApiError) || ![0, 502, 503, 504].includes(error.status)) throw error;
          await saveToQueue(false);
        }
      }
      pendingRequest.current = null;
      setUnconfirmed(false);
      setIsModalOpen(false);
    } catch (error) {
      if (selectSessionScope(useAuthStore.getState()) !== scope) return;
      pendingRequest.current = uncertain ? request : null;
      setUnconfirmed(uncertain);
      if (isProcurementHarvestRejection(error)) {
        void harvestDates.refetch();
        void policyQuery.refetch();
        const retryMessage = procurementScreeningRetryMessage(error);
        if (retryMessage) {
          setFormData((current) => ({
            ...current,
            items: current.items.map((line) => ({ ...line, preharvestReviewId: "" })),
          }));
          setScreeningReset((revision) => revision + 1);
          setFormError(`${retryMessage} ${error.message}`);
          return;
        }
      }
      if (!uncertain && error instanceof ApiError && error.problem?.errors) {
        const receiptFields: Record<string, string> = {
          "payload.farmerId": "farmer",
          "payload.receivedAt": "received-at",
          "payload.collectionSiteId": "receiving",
          "payload.receivingLocationId": "receiving",
          "payload.commodityId": "commodity",
          "payload.items": "lines",
          "payload.items.harvestedOn": "lines",
        };
        const lineFields: Record<string, string> = {
          plotSeasonId: "plot",
          measuredValue: "weight",
          measuredUnit: "unit",
          moisturePercent: "moisture",
          harvestedOn: "screening",
          preharvestReviewId: "screening",
        };
        for (const [path, messages] of Object.entries(error.problem.errors)) {
          const item = /^payload\.items\[(\d+)\]\.(\w+)$/.exec(path);
          const line = item ? normalizedLines[Number(item[1])] : undefined;
          const lineField = item && lineFields[item[2]];
          const field = line && lineField ? `${line.key}-${lineField}` : receiptFields[path];
          if (field && messages[0]) return rejectField(field, messages[0]);
        }
      }
      const message = error instanceof Error
        ? error.message
        : t("field.receipt.errorCreate", "Không thể lập phiếu thu mua.");
      setFormError(uncertain
        ? `Không xác nhận được phiếu đã ghi nhận. Hãy thử gửi lại cùng phiếu. ${message}`
        : message);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const filteredReceipts = receipts.filter((r) => {
    if (isOnline && !r.isOfflinePending) return true;
    return matchesPendingFilters(r, {
      farmerFilter,
      fromDate,
      toDate,
      searchQuery,
    });
  });
  const effectiveTotalCount = isOnline ? totalCount : filteredReceipts.length;
  const effectiveHasMore = isOnline ? hasMore : false;

  const receivingOptions = getReceivingOptions(refData);
  const currentPlotSeasons = getAvailablePlotSeasons(formData.farmerId);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-tertiary/15 pb-4">
        <div>
          <span
            data-ui-detail="secondary"
            className="text-xs font-semibold uppercase tracking-wider text-accent-primary"
          >
            {t("field.receipt.tag", "LẬP PHIẾU THU MUA & TẠO LÔ NGUỒN")}
          </span>
          <h2 className="text-2xl font-display font-bold text-ink-primary">
            {t("field.receipt.title", "Phiếu Thu Mua Lúa Tươi Tại Bờ Ruộng")}
          </h2>
          <p
            data-ui-detail="secondary"
            className="text-xs text-ink-secondary mt-0.5"
          >
            {t(
              "field.receipt.subtitle",
              "Ghi nhận khối lượng cân thực tế, tỷ lệ độ ẩm và sinh Lô Nguồn (Source Lot) bất biến trên sổ cái.",
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={reloadReceipts}
            aria-label={t("common.reload", "Tải lại dữ liệu")}
            className="p-2.5 rounded-full border border-ink-tertiary/20 bg-surface-base hover:bg-surface-raised text-ink-secondary hover:text-ink-primary transition-colors"
            title={t("common.reload", "Tải lại dữ liệu")}
          >
            <ArrowsClockwise
              size={16}
              className={loading ? "motion-safe:animate-spin" : undefined}
            />
          </button>
          {canCapture && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-accent-primary text-white font-semibold text-xs hover:bg-accent-primary-dim transition-all shadow-xs"
            >
              <Plus size={16} weight="bold" />
              <span>
                {t("field.receipt.createBtn", "Lập Phiếu Thu Mua mới")}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Offline Status Notice */}
      {!isOnline && (
        <div className="p-3.5 rounded-xl bg-functional-stale-bg border border-functional-stale-border/60 text-accent-warning text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2.5">
            <CloudSlash size={20} weight="fill" className="shrink-0" />
            <div>
              <p className="font-bold text-ink-primary">
                {t(
                  "field.receipt.offlineTitle",
                  "Chế độ hiện trường ngoại tuyến (Offline)",
                )}
              </p>
              <p className="text-ink-secondary text-xs mt-0.5">
                {t(
                  procurementSyncMode === "auto"
                    ? "field.receipt.offlineDescAuto"
                    : "field.receipt.offlineDescManual",
                  procurementSyncMode === "auto"
                    ? "Đang dùng dữ liệu nông hộ trên thiết bị. Phiếu mới được lưu vào hàng đợi và tự đồng bộ khi kết nối máy chủ trở lại."
                    : "Đang dùng dữ liệu nông hộ trên thiết bị. Phiếu mới được lưu vào hàng đợi; bạn cần bấm Đồng bộ để gửi.",
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate("/field/sync")}
            className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-surface-base border border-ink-tertiary/20 text-ink-primary font-semibold text-xs hover:bg-surface-raised transition-colors shrink-0"
          >
            {t("field.receipt.viewQueue", "Xem hàng đợi đồng bộ")}
          </button>
        </div>
      )}

      {/* Alerts */}
      {listError && (
        <div role="alert" className="p-3.5 rounded-lg bg-functional-rejected-bg border border-functional-rejected-border text-accent-danger text-xs flex items-center gap-2">
          <WarningCircle size={18} weight="fill" className="shrink-0" />
          <span>{listError.message}</span>
          <button type="button" onClick={reloadReceipts} className="font-semibold underline">
            {t("common.retry", "Thử lại")}
          </button>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-lg bg-functional-balanced-bg border border-functional-balanced-border/40 text-accent-primary text-xs flex items-center gap-2">
          <CheckCircle size={18} weight="fill" className="shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Filter bar */}
      <div className="p-4 rounded-2xl bg-surface-base dark:bg-surface-raised border border-ink-tertiary/20 shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
          <div className="relative lg:col-span-2">
            <MagnifyingGlass
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-tertiary"
            />
            <input
              type="text"
              placeholder={t(
                "field.receipt.searchPlaceholder",
                "Tìm theo mã phiếu hoặc nông hộ...",
              )}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
              }}
              className="min-w-0 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 ps-10 text-xs text-ink-primary dark:bg-surface-raised"
            />
          </div>

          <select
            aria-label={t("field.receipt.farmer", "Nông hộ")}
            value={farmerFilter}
            onChange={(e) => {
              setFarmerFilter(e.target.value);
              setPage(1);
            }}
            className="min-w-0 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
          >
            <option value="">Tất cả nông hộ</option>
            {farmers.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({f.code})
              </option>
            ))}
          </select>

          <input
            type="date"
            aria-label="Từ ngày"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
            className="min-w-0 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
          />

          <input
            type="date"
            aria-label="Đến ngày"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
            className="min-w-0 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
          />

          <div className="flex items-center gap-2">
            <select
              aria-label="Sắp xếp theo"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as typeof sortBy);
                setPage(1);
              }}
              className="min-w-0 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
            >
              <option value="receivedAt">Ngày cân</option>
              <option value="code">Mã phiếu</option>
              <option value="status">Trạng thái</option>
            </select>
            <select
              aria-label="Chiều sắp xếp"
              value={sortDirection}
              onChange={(e) => {
                setSortDirection(e.target.value as "asc" | "desc");
                setPage(1);
              }}
              className="min-w-0 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
            >
              <option value="desc">Giảm</option>
              <option value="asc">Tăng</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-ink-secondary">
          <div className="flex items-center gap-4">
            <div>
              {isOnline
                ? t("field.receipt.totalReceipts", "Tổng số phiếu thu mua:")
                : t(
                    "field.receipt.totalPendingOffline",
                    "Phiếu chờ đồng bộ ngoại tuyến (khớp bộ lọc):",
                  )}{" "}
              <strong className="font-mono text-ink-primary font-bold">
                {effectiveTotalCount}
              </strong>
            </div>
            {farmers.length > 0 && (
              <div className="text-ink-tertiary">
                ({farmers.length}{" "}
                {t("field.receipt.farmersCached", "nông hộ sẵn sàng")})
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              if (searchQuery.trim() === debouncedSearch) reloadReceipts();
              else {
                setPage(1);
                setDebouncedSearch(searchQuery.trim());
              }
            }}
            className="inline-flex items-center gap-1 font-semibold text-accent-primary hover:underline"
          >
            <ArrowsClockwise size={13} />
            <span>Áp dụng lọc</span>
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-ink-tertiary/20 bg-surface-base dark:bg-surface-raised overflow-hidden shadow-xs">
        {loading && receipts.length > 0 && (
          <p role="status" className="px-4 py-2 text-xs text-ink-secondary">
            {t("field.receipt.refreshing", "Đang cập nhật danh sách phiếu…")}
          </p>
        )}
        {loading && receipts.length === 0 ? (
          <div className="py-16 flex justify-center">
            <GrainLoader
              label={t(
                "field.receipt.loading",
                "Đang tải danh sách phiếu thu mua...",
              )}
            />
          </div>
        ) : filteredReceipts.length === 0 ? (
          <div className="py-16 text-center space-y-2 px-4">
            <Receipt
              size={40}
              className="mx-auto text-ink-tertiary opacity-60"
            />
            {!isOnline ? (
              <>
                <p className="text-sm font-semibold text-ink-primary">
                  {t(
                    "field.receipt.offlineEmptyTitle",
                    "Đang ngoại tuyến — danh sách phiếu trực tuyến chưa được lưu trên thiết bị",
                  )}
                </p>
                <p className="text-xs text-ink-secondary max-w-md mx-auto">
                  {farmerFilter || fromDate || toDate || searchQuery.trim()
                    ? t(
                        "field.receipt.offlineFilteredEmptyDesc",
                        "Không có phiếu chờ đồng bộ nào khớp bộ lọc hiện tại. Dữ liệu đã đồng bộ trước đó trên máy chủ sẽ hiển thị lại khi có mạng.",
                      )
                    : t(
                        "field.receipt.offlineEmptyDesc",
                        "Hiện chưa có phiếu mới tạo ngoại tuyến trong hàng đợi. Khi kết nối lại, toàn bộ phiếu thu mua trên máy chủ sẽ hiển thị bình thường.",
                      )}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-semibold text-ink-primary">
                  {t("field.receipt.emptyTitle", "Chưa có phiếu thu mua nào")}
                </p>
                <p className="text-xs text-ink-secondary max-w-sm mx-auto">
                  {t(
                    "field.receipt.emptyDesc",
                    'Nhấn "Lập Phiếu Thu Mua mới" để ghi nhận mẻ lúa tươi vừa thu hoạch tại điểm cân.',
                  )}
                </p>
              </>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-raised dark:bg-surface-overlay border-b border-ink-tertiary/20 text-ink-secondary font-semibold uppercase tracking-wider text-xs">
                <tr>
                  <th className="py-3 px-4">
                    {t("field.receipt.receiptCode", "Mã phiếu")}
                  </th>
                  <th className="py-3 px-4">
                    {t("field.receipt.weighedAt", "Thời điểm cân")}
                  </th>
                  <th className="py-3 px-4">
                    {t("field.receipt.farmer", "Nông hộ")}
                  </th>
                  <th className="py-3 px-4 text-left">
                    {t("field.receipt.lineCount", "Số dòng")}
                  </th>
                  <th className="py-3 px-4">
                    {t("field.receipt.weightKg", "Khối lượng cân (kg)")}
                  </th>
                  <th className="py-3 px-4">
                    {t("field.receipt.remainingStockKg", "Tồn còn lại (kg)")}
                  </th>
                  <th className="py-3 px-4">
                    {t("field.receipt.availableStockKg", "Tồn khả dụng (kg)")}
                  </th>
                  <th className="py-3 px-4">
                    {t("field.receipt.moisture", "Độ ẩm (%)")}
                  </th>
                  <th className="py-3 px-4">
                    {t("field.receipt.ledgerStatus", "Trạng thái sổ cái")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-tertiary/10">
                {filteredReceipts.map((r) => {
                  const firstItem = r.items?.[0];
                  const lineCount = r.itemCount ?? r.items?.length;
                  const displayWeight = r.totalNetMassKg ?? r.totalQuantityKg;
                  const displayMoisture =
                    r.items?.length === 1
                      ? firstItem?.moisturePercent != null
                        ? `${firstItem.moisturePercent}%`
                        : null
                      : r.items && r.items.length > 1
                        ? r.items
                            .map((item) =>
                              item.moisturePercent != null
                                ? `${item.moisturePercent}%`
                                : "—",
                            )
                            .join(" / ")
                        : null;

                  return (
                    <tr
                      key={r.id}
                      className="hover:bg-surface-raised/60 dark:hover:bg-surface-overlay/40 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-bold text-accent-primary">
                        {r.isOfflinePending ? (
                          r.code || r.id
                        ) : (
                          <Link
                            className="underline underline-offset-2"
                            to={receiptPath(r.id)}
                          >
                            {r.code || r.id}
                          </Link>
                        )}
                      </td>
                      <td className="py-3 px-4 text-ink-secondary">
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Calendar size={13} />
                          <span>
                            {new Date(r.receivedAt).toLocaleDateString("vi-VN")}
                          </span>
                        </span>
                      </td>
                      <td className="py-3 px-4 font-semibold text-ink-primary">
                        <span className="inline-flex items-center gap-1.5">
                          <User size={13} className="text-ink-tertiary" />
                          <span>
                            {r.farmerName ||
                              t(
                                "field.receipt.defaultFarmer",
                                "Nông hộ liên kết",
                              )}
                          </span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-left font-mono text-ink-secondary">
                        {lineCount == null ? "—" : lineCount}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-ink-primary">
                        <div>
                          {displayWeight == null ? "—" : `${displayWeight} kg`}
                        </div>
                        {r.isOfflinePending &&
                          r.items &&
                          r.items.length > 1 && (
                            <div className="mt-0.5 text-[11px] font-normal text-ink-secondary">
                              {r.items
                                .map(
                                  (item) =>
                                    `${item.measuredValue || "0"} ${item.measuredUnit || "KG"} (${item.moisturePercent || "0"}%)`,
                                )
                                .join(" + ")}
                            </div>
                          )}
                      </td>
                      <td className="py-3 px-4 font-mono text-ink-secondary">
                        {r.remainingStockKg == null
                          ? "—"
                          : `${r.remainingStockKg} kg`}
                      </td>
                      <td className="py-3 px-4 font-mono text-ink-secondary">
                        {r.availableStockKg == null
                          ? "—"
                          : `${r.availableStockKg} kg`}
                      </td>
                      <td className="py-3 px-4 font-mono">
                        <span className="inline-flex items-center gap-1 text-accent-info font-semibold">
                          <Drop size={13} />
                          <span>{displayMoisture ?? "—"}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {r.isOfflinePending ? (
                          <StatusBadge
                            status="PENDING"
                            label={t(
                              "field.receipt.pendingOfflineSync",
                              "Chờ đồng bộ",
                            )}
                          />
                        ) : r.status === "RECEIVED_MATCHED" ? (
                          <StatusBadge
                            status="BALANCED"
                            label={t("field.receipt.matched", "Đã khớp kho")}
                          />
                        ) : r.status === "PENDING_ARRIVAL" ? (
                          <StatusBadge
                            status="IN_PROGRESS"
                            label={t(
                              "field.receipt.pendingArrival",
                              "Chờ về nhà máy",
                            )}
                          />
                        ) : (
                          <StatusBadge
                            status={
                              r.status?.startsWith("RECEIVED_")
                                ? "BALANCED"
                                : "PENDING"
                            }
                            label={r.status || "—"}
                          />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-ink-tertiary/15 px-4">
          <RecordPagination
            page={isOnline ? page : 1}
            hasMore={effectiveHasMore}
            count={effectiveTotalCount}
            onPage={(nextPage) => setPage(nextPage)}
            label={t("field.receipt.title", "Phiếu Thu Mua")}
          />
        </div>
      </div>

      {/* Create Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        closeOnBackdrop={!submitting}
        closedBy={submitting ? "none" : "closerequest"}
        ariaLabel={t(
          "field.receipt.modalTitle",
          "Lập Phiếu Thu Mua Lúa Tươi Mới",
        )}
      >
        <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-surface-base dark:bg-surface-raised border border-ink-tertiary/20 rounded-2xl shadow-xl animate-ledger-in">
          <div className="p-5 border-b border-ink-tertiary/15 flex items-center justify-between">
            <h3 className="font-display font-bold text-base text-ink-primary">
              {t("field.receipt.modalTitle", "Lập Phiếu Thu Mua Lúa Tươi Mới")}
            </h3>
            <button
              type="button"
              onClick={handleCloseModal}
              disabled={submitting}
              aria-label={t("field.receipt.closeForm", "Đóng phiếu thu mua")}
              className="p-1 rounded-md text-ink-tertiary hover:text-ink-primary"
            >
              <X size={18} />
            </button>
          </div>

          <form
            noValidate
            onSubmit={handleSubmit}
            onChange={(event) => {
              if ((event.target as HTMLElement).id === `receipt-${validation?.field}`) setValidation(null);
            }}
            className="p-5 space-y-4 text-xs"
          >
            {formError && (
              <div
                id="receipt-form-error"
                tabIndex={-1}
                role="alert"
                className="p-3 rounded-xl bg-functional-rejected-bg border border-functional-rejected-border text-accent-danger font-medium flex items-start gap-2"
              >
                <WarningCircle
                  size={16}
                  weight="fill"
                  className="shrink-0 mt-0.5"
                />
                <span>{formError}</span>
              </div>
            )}
            {isOnline && (farmerQuery.isFetching || referenceQuery.isFetching || policyQuery.isFetching || checkingHarvest) && (
              <GrainLoader
                size="sm"
                label="Đang tải dữ liệu lập phiếu…"
                className="py-3 text-ink-secondary"
              />
            )}
            {isOnline && (farmerQuery.isError || referenceQuery.isError || policyQuery.isError || harvestDates.isError) && (
              <div role="alert" className="text-accent-warning">
                Một phần dữ liệu lập phiếu chưa tải được.{" "}
                <button type="button" className="underline" onClick={() => {
                  if (farmerQuery.isError) void farmerQuery.refetch();
                  if (referenceQuery.isError) void referenceQuery.refetch();
                  if (policyQuery.isError) void policyQuery.refetch();
                  if (harvestDates.isError) void harvestDates.refetch();
                }}>Thử tải lại</button>
              </div>
            )}
            <fieldset disabled={submitting || unconfirmed} className="min-w-0 space-y-4">
              {/* 1. Farmer Selection & Received At */}
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="receipt-farmer" className="block font-semibold text-ink-secondary mb-1">
                    {t("field.receipt.farmerLabel", "Chọn Nông hộ bán lúa *")}
                  </label>
                  <select
                    {...validationAttrs("farmer")}
                    required
                    value={formData.farmerId}
                    onChange={(e) => handleFarmerChange(e.target.value)}
                    className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
                  >
                    <option value="">
                      {t(
                        "field.receipt.selectFarmerPlaceholder",
                        "-- Chọn Nông hộ --",
                      )}
                    </option>
                    {farmers.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} ({f.code})
                      </option>
                    ))}
                  </select>
                  {fieldError("farmer")}
                </div>

                <div>
                  <label htmlFor="receipt-received-at" className="block font-semibold text-ink-secondary mb-1">
                    {t("field.receipt.weighedAt", "Thời điểm cân")} *
                  </label>
                  <input
                    {...validationAttrs("received-at")}
                    type="datetime-local"
                    required
                    value={formData.receivedAt}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        receivedAt: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
                  />
                  {fieldError("received-at")}
                </div>
              </div>

              {/* 2. Collection Site & Receiving Location Selection */}
              <div>
                <label htmlFor="receipt-receiving" className="block font-semibold text-ink-secondary mb-1">
                  {t(
                    "field.receipt.receivingOptionLabel",
                    "Điểm cân bờ ruộng & Trạm tiếp nhận *",
                  )}
                </label>
                <select
                  {...validationAttrs("receiving")}
                  required
                  value={
                    formData.collectionSiteId && formData.receivingLocationId
                      ? `${formData.collectionSiteId}|${formData.receivingLocationId}`
                      : ""
                  }
                  onChange={(e) => {
                    const [siteId = "", locId = ""] = e.target.value
                      ? e.target.value.split("|")
                      : ["", ""];
                    setFormData((prev) => ({
                      ...prev,
                      collectionSiteId: siteId,
                      receivingLocationId: locId,
                    }));
                  }}
                  className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
                >
                  <option value="">
                    {t(
                      "field.receipt.selectReceivingOptionPlaceholder",
                      "-- Chọn điểm cân & trạm tiếp nhận --",
                    )}
                  </option>
                  {receivingOptions.map((opt) => (
                    <option
                      key={`${opt.collectionSiteId}|${opt.receivingLocationId}`}
                      value={`${opt.collectionSiteId}|${opt.receivingLocationId}`}
                    >
                      {opt.collectionSiteName || opt.collectionSiteCode} →{" "}
                      {opt.receivingLocationCode}
                    </option>
                  ))}
                </select>
                {fieldError("receiving")}
              </div>

              {/* 3. Commodity Info */}
              <div {...validationAttrs("commodity")} tabIndex={-1}>
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-surface-raised dark:bg-surface-overlay border border-ink-tertiary/15 text-xs">
                  <span className="text-ink-secondary flex items-center gap-1.5 font-medium">
                    <Plant size={14} className="text-accent-primary" />
                    Danh mục hàng hóa:
                  </span>
                  <span className="font-semibold text-ink-primary">
                    {refData?.commodity?.name || refData?.commodities?.[0]?.name || "Lúa tươi"}
                  </span>
                </div>
                {fieldError("commodity")}
              </div>

              {/* 4. Weighing Lines */}
              <div {...validationAttrs("lines")} tabIndex={-1} className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-ink-secondary">
                    {t(
                      "field.receipt.linesTitle",
                      "Danh sách dòng cân & thửa-vụ",
                    )}{" "}
                    ({formData.items.length}/{maxLines})
                  </span>
                  <button
                    type="button"
                    disabled={formData.items.length >= maxLines}
                    onClick={handleAddLine}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-accent-primary/30 bg-accent-primary/10 text-accent-primary font-semibold hover:bg-accent-primary/20 disabled:opacity-50"
                  >
                    <Plus size={13} weight="bold" />
                    <span>{t("field.receipt.addLine", "Thêm dòng")}</span>
                  </button>
                </div>
                {fieldError("lines")}

                <div className="space-y-3">
                  {formData.items.map((line, index) => (
                    <div
                      key={line.key}
                      className="p-3 rounded-xl border border-ink-tertiary/20 bg-surface-raised/60 dark:bg-surface-overlay/40 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-ink-primary">
                          Dòng #{index + 1}
                        </span>
                        {formData.items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveLine(line.key)}
                            className="inline-flex items-center gap-1 text-accent-danger hover:underline"
                          >
                            <Trash size={13} />
                            <span>Xóa dòng</span>
                          </button>
                        )}
                      </div>

                      <div>
                        <label htmlFor={`receipt-${line.key}-plot`} className="block font-semibold text-ink-secondary mb-1">
                          {t(
                            "field.receipt.plotSeasonLabel",
                            "Thửa ruộng / Lô mùa vụ *",
                          )}
                        </label>
                        <select
                          {...validationAttrs(`${line.key}-plot`)}
                          required
                          value={line.plotSeasonId}
                          onChange={(e) =>
                            handleUpdateLine(line.key, {
                              plotSeasonId: e.target.value,
                              harvestedOn: "",
                              harvestConfirmation: "",
                              preharvestReviewId: "",
                            })
                          }
                          className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
                        >
                          <option value="">-- Chọn thửa ruộng / vụ mùa --</option>
                          {currentPlotSeasons.map((ps) => (
                            <option key={ps.id} value={ps.id}>
                              {ps.plotCode || "Thửa"} ·{" "}
                              {ps.seasonName || "Vụ mùa"} (
                              {ps.riceVariety || "Lúa tươi"})
                            </option>
                          ))}
                        </select>
                        {fieldError(`${line.key}-plot`)}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label htmlFor={`receipt-${line.key}-weight`} className="block font-semibold text-ink-secondary mb-1">
                            {t("field.receipt.weightLabel", "Khối lượng cân *")}
                          </label>
                          <input
                            {...validationAttrs(`${line.key}-weight`)}
                            type="text"
                            inputMode="decimal"
                            required
                            placeholder="VD: 5000"
                            value={line.measuredValue}
                            onChange={(e) =>
                              handleUpdateLine(line.key, {
                                measuredValue: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 font-mono font-bold text-xs text-ink-primary dark:bg-surface-raised"
                          />
                          {fieldError(`${line.key}-weight`)}
                        </div>

                        <div>
                          <label htmlFor={`receipt-${line.key}-unit`} className="block font-semibold text-ink-secondary mb-1">
                            {t("field.receipt.unitLabel", "Đơn vị *")}
                          </label>
                          <select
                            {...validationAttrs(`${line.key}-unit`)}
                            required
                            value={line.measuredUnit}
                            onChange={(e) =>
                              handleUpdateLine(line.key, {
                                measuredUnit: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 font-mono font-semibold text-xs text-ink-primary dark:bg-surface-raised"
                          >
                            <option value="">
                              {t(
                                "field.receipt.selectUnitPlaceholder",
                                "-- Chọn đơn vị --",
                              )}
                            </option>
                            {unitOptions.map((u) => (
                              <option key={u.code} value={u.code}>
                                {u.code} ({u.name})
                              </option>
                            ))}
                          </select>
                          {fieldError(`${line.key}-unit`)}
                        </div>

                        <div>
                          <label htmlFor={`receipt-${line.key}-moisture`} className="block font-semibold text-ink-secondary mb-1">
                            {t("field.receipt.moistureLabel", "Độ ẩm (%) *")}
                          </label>
                          <div className="relative">
                            <input
                              {...validationAttrs(`${line.key}-moisture`)}
                              type="number"
                              step="any"
                              min="0"
                              max="100"
                              required
                              placeholder="VD: 24.5"
                              value={line.moisturePercent}
                              onChange={(e) =>
                                handleUpdateLine(line.key, {
                                  moisturePercent: e.target.value,
                                })
                              }
                              className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 pe-8 font-mono font-bold text-xs text-accent-info dark:bg-surface-raised"
                            />
                            <span className="absolute right-3 top-2 text-ink-tertiary font-bold">
                              %
                            </span>
                          </div>
                          {fieldError(`${line.key}-moisture`)}
                        </div>
                      </div>

                      {isOnline && line.plotSeasonId && (
                        <div {...validationAttrs(`${line.key}-screening`)} tabIndex={-1}>
                          <ProcurementLineScreening
                            key={`${line.plotSeasonId}:${screeningReset}`}
                            plotSeasonId={line.plotSeasonId}
                            harvestedOn={line.harvestedOn}
                            reportedHarvest={harvestDates.data?.[line.plotSeasonId]}
                            selectedReviewId={line.preharvestReviewId}
                            confirmation={line.harvestConfirmation}
                            maxHarvestDate={maxHarvestDate}
                            allowSavedReview={screeningReset === 0}
                            required={preharvestRequired}
                            disabled={submitting || unconfirmed || checkingHarvest || harvestDates.isError}
                            onChangeConfirmation={(value) =>
                              handleUpdateLine(line.key, { harvestConfirmation: value, preharvestReviewId: "" })
                            }
                            onSelectReview={(review) =>
                              handleUpdateLine(line.key, {
                                preharvestReviewId: review?.id ?? "",
                              })
                            }
                            onChangeHarvestedOn={(date) =>
                              handleUpdateLine(line.key, { harvestedOn: date, harvestConfirmation: "", preharvestReviewId: "" })
                            }
                          />
                          {fieldError(`${line.key}-screening`)}
                        </div>
                      )}
                      {!isOnline && line.plotSeasonId && (
                        <div {...validationAttrs(`${line.key}-screening`)} tabIndex={-1}>
                          <label className="block space-y-1 text-xs">
                            <span className="font-semibold text-ink-secondary">Ngày thu hoạch thực tế (nếu đã biết)</span>
                            <input
                              type="date"
                              max={maxHarvestDate}
                              value={line.harvestedOn}
                              onChange={(e) => handleUpdateLine(line.key, {
                                harvestedOn: e.target.value, harvestConfirmation: "", preharvestReviewId: "",
                              })}
                              className="block h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5"
                            />
                          </label>
                          {fieldError(`${line.key}-screening`)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Policy notice */}
              <div className="p-3 rounded-lg bg-surface-raised dark:bg-surface-overlay border border-ink-tertiary/15 space-y-1.5 text-xs text-ink-secondary">
                <div className="flex items-center gap-1.5 font-semibold text-accent-primary">
                  <Warehouse size={14} />
                  <span>
                    {t(
                      "field.receipt.policyTitle",
                      "Quy trình bảo toàn dòng chảy khối lượng",
                    )}
                  </span>
                </div>
                <p>
                  {t(
                    "field.receipt.policyDesc",
                    "Khối lượng lúa tươi ghi nhận tại đây sẽ tạo Source Lot bất biến làm căn cứ đối soát khi xe tải chở lúa cập bến nhà máy sấy.",
                  )}
                </p>
              </div>


            </fieldset>
            <div className="pt-3 border-t border-ink-tertiary/15 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleCloseModal}
                disabled={submitting || (isOnline && !unconfirmed &&
                  (policyQuery.isPending || checkingHarvest))}
                className="px-4 py-2 rounded-lg border border-ink-tertiary/20 hover:bg-surface-raised font-semibold text-ink-secondary"
              >
                {t("common.cancel", "Huỷ")}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-lg bg-accent-primary text-white font-semibold hover:bg-accent-primary-dim transition-colors disabled:opacity-60"
              >
                {submitting
                  ? t("field.receipt.submitting", "Đang ghi nhận...")
                  : unconfirmed ? "Thử gửi lại phiếu" : t("field.receipt.submitBtn", "Lập Phiếu & Tạo Lô Nguồn")}
              </button>
            </div>
          </form>
        </div>
      </Modal>
      <DiscardReceiptDialog
        open={discardOpen}
        unconfirmed={unconfirmed}
        onDiscard={() => {
          setDiscardOpen(false);
          setIsModalOpen(false);
        }}
        onKeep={() => setDiscardOpen(false)}
      />
      {inDataRouter && (
        <ReceiptNavigationGuard dirty={dirty || (isModalOpen && unconfirmed)} submitting={submitting} unconfirmed={unconfirmed} />
      )}
    </div>
  );
};
