/**
 * @screen SC-15
 * @feature F08, F09 (Custody Ledger)
 * @roles MILL_OPERATOR, MILL_MANAGER (View)
 * @description Record drying, milling, physical blending or merge, bagging, or transfer of an unchanged lot between locations.
 * Validates mass balance conservation and double-spending prevention.
 */
import { ApiError } from "@/api/client";
import {
  ledgerEndpoints,
  type CorrectionOperation,
  type PolicyDto,
} from "@/api/ledger";
import { collectPages, pageItems, type ApiPage } from "@/api/query";
import { useAuthStore } from "@/app/store/authStore";
import { useDraftStore } from "@/app/store/draftStore";
import { HoldBanner } from "@/features/risk/components/HoldBanner";
import { LedgerRejectionCard } from "@/features/mill/components/LedgerRejectionCard";
import { MassValue } from "@/shared/ui/MassValue";
import { checkMassBalance, toDecimal } from "@/shared/utils/decimalMass";
import {
  ArrowRight,
  ArrowsClockwise,
  Buildings,
  CheckCircle,
  FloppyDisk,
  LockSimple,
  Scales,
  Stack,
  Trash,
  Warning,
} from "@phosphor-icons/react";
import { logger } from "@/shared/utils/logger";
import { QueryClientContext } from "@tanstack/react-query";
import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { millPaths } from "../paths";

export interface LotPositionOption {
  locationId: string;
  locationName?: string;
  facilityId?: string;
  quantityKg?: string;
  availableKg: string;
  poolRevision?: string | number;
}

export interface LotOption {
  id: string;
  code: string;
  stage?: string;
  commodityName?: string;
  commodityId?: string;
  productIdentity?: string;
  riceVarietyId?: string | null;
  riceVariety?: string | null;
  varietyStatus?: string;
  poolRevision?: string | number;
  locationId?: string;
  locationName?: string;
  quantityKg: string;
  availableKg: string;
  positions?: LotPositionOption[];
  isHold: boolean;
  holdReason?: string;
  restrictions?: string[];
  ownerId?: string;
  facilityId?: string;
}

interface RawPosition {
  facilityId?: string;
  locationId?: string;
  quantityKg?: string | number;
  availableKg?: string | number;
  poolRevision?: string | number;
}

interface RawLot {
  id?: string;
  code?: string;
  stage?: string;
  stageCode?: string;
  commodityId?: string;
  commodityName?: string;
  productIdentity?: string;
  riceVarietyId?: string | null;
  riceVariety?: string | null;
  varietyStatus?: string;
  quantityKg?: string | number;
  currentMassKg?: string | number;
  availableKg?: string | number;
  locationId?: string;
  locationName?: string;
  positions?: RawPosition[];
  restrictions?: string[];
  status?: string;
  holdReason?: string;
  ownerId?: string;
  facilityId?: string;
}

interface LookupItem {
  id: string;
  name?: string;
  code?: string;
  facilityId?: string;
  kind?: string;
  mixedBulk?: boolean;
  cleared?: boolean;
  ownerId?: string | null;
}

interface LookupData {
  locations?: LookupItem[];
  commodities?: LookupItem[];
  equipment?: LookupItem[];
  policies?: PolicyDto[];
  compatibilities?: {
    facilityId: string;
    inputProducts: string[];
    outputCommodityId: string;
    effectiveFrom: string;
  }[];
}

interface CreateOperationResponse {
  id?: string;
  operationId?: string;
  version?: string;
}

interface CommitOperationResponse {
  id?: string;
  code?: string;
}

type OutputSlotKey = "PRIMARY" | "BROKEN_RICE" | "BRAN" | "HUSK";

interface DraftData {
  processType: "DRYING" | "MILLING" | "BLENDING" | "BAGGING";
  selectedInputLot: string;
  selectedPositionLocId?: string;
  inputMassKg: string;
  headRiceKg: string;
  brokenRiceKg: string;
  branKg: string;
  huskKg: string;
  equipmentId?: string;
  outputLocationId?: string;
  stageLocationIds?: Partial<Record<OutputSlotKey, string>>;
  blendCommodityId?: string;
  declaredLossKg: string;
  lossReason: string;
}

const DRAFT_KEY = "SC15_OPERATION_ENTRY";

export const OperationEntryPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const isEnglish = i18n.language.startsWith("en");
  const queryClient = useContext(QueryClientContext);
  const { setHasUnsavedDrafts, user } = useAuthStore();
  const canWrite =
    user?.role === "MILL_OPERATOR" &&
    user.permissions.includes("conversions.write");
  const { saveDraft, getDraft, clearDraft } = useDraftStore();

  const initialDraft = useMemo(() => {
    return getDraft<DraftData>(DRAFT_KEY);
  }, [getDraft]);

  // API Lots state
  const [lots, setLots] = useState<LotOption[]>([]);
  const [loadingLots, setLoadingLots] = useState<boolean>(true);
  const [fetchLotsError, setFetchLotsError] = useState<string | null>(null);

  // Process type options initialized from draft or defaults
  const [processType, setProcessType] = useState<
    "DRYING" | "MILLING" | "BLENDING" | "BAGGING"
  >(() => initialDraft?.processType || "MILLING");
  const [selectedInputLot, setSelectedInputLot] = useState<string>(
    () => initialDraft?.selectedInputLot || "",
  );
  const [inputMassKg, setInputMassKg] = useState<string>(
    () => initialDraft?.inputMassKg || "",
  );

  // Outputs (for milling: head rice, broken, bran, husk, and declared loss)
  const [headRiceKg, setHeadRiceKg] = useState<string>(
    () => initialDraft?.headRiceKg || "",
  );
  const [brokenRiceKg, setBrokenRiceKg] = useState<string>(
    () => initialDraft?.brokenRiceKg || "",
  );
  const [branKg, setBranKg] = useState<string>(
    () => initialDraft?.branKg || "",
  );
  const [huskKg, setHuskKg] = useState<string>(
    () => initialDraft?.huskKg || "",
  );
  const [declaredLossKg, setDeclaredLossKg] = useState<string>(
    () => initialDraft?.declaredLossKg || "",
  );
  const [lossReason, setLossReason] = useState<string>(
    () => initialDraft?.lossReason || "",
  );

  const [submissionStatus, setSubmissionStatus] = useState<
    "IDLE" | "AWAITING_CONFIRMATION" | "BALANCED_COMMITTED" | "REJECTED"
  >("IDLE");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [committedTransactionCode, setCommittedTransactionCode] =
    useState<string>("");
  const [apiErrorMessage, setApiErrorMessage] = useState<string | null>(null);
  const [reference, setReference] = useState<LookupData>({});
  const [referenceTime, setReferenceTime] = useState(0);
  const [equipmentId, setEquipmentId] = useState<string>(
    () => initialDraft?.equipmentId || "",
  );
  const [outputLocationId, setOutputLocationId] = useState<string>(
    () => initialDraft?.outputLocationId || "",
  );
  const [stageLocationIds, setStageLocationIds] = useState<
    Partial<Record<OutputSlotKey, string>>
  >(() => initialDraft?.stageLocationIds || {});
  const [blendCommodityId, setBlendCommodityId] = useState<string>(
    () => initialDraft?.blendCommodityId || "",
  );
  const attempt = useRef<{
    fingerprint: string;
    body: object;
    id: string;
    draftSaved: boolean;
    version?: string;
  } | null>(null);

  const [selectedPositionLocId, setSelectedPositionLocId] = useState<string>(
    () => initialDraft?.selectedPositionLocId || "",
  );
  const [riceTypeFilter, setRiceTypeFilter] = useState<string>("ALL");
  const [draftRestoreWarnings, setDraftRestoreWarnings] = useState<string[]>(
    [],
  );
  const pendingRestoredLotRef = useRef<string>(
    initialDraft?.selectedInputLot || "",
  );
  const pendingRestoredEquipmentRef = useRef<string>(
    initialDraft?.equipmentId || "",
  );

  const matchesProcessStage = useCallback(
    (
      lot: LotOption,
      stageType: "DRYING" | "MILLING" | "BLENDING" | "BAGGING",
    ): boolean => {
      const code = (lot.code || "").trim().toUpperCase();
      if (stageType === "DRYING") return code.startsWith("RAW");
      if (stageType === "MILLING") return code.startsWith("DRY");
      return true;
    },
    [],
  );

  const getLotRiceType = useCallback(
    (lot: LotOption): { key: string; label: string } => {
      if (lot.riceVariety) {
        return {
          key: `variety:${lot.riceVarietyId || lot.riceVariety}`,
          label: lot.riceVariety,
        };
      }
      if (lot.varietyStatus === "MIXED") {
        return {
          key: "variety:__MIXED__",
          label: isEnglish ? "Mixed variety" : "Hỗn hợp giống",
        };
      }
      if (lot.commodityName) {
        return {
          key: `commodity:${lot.commodityId || lot.commodityName}`,
          label: lot.commodityName,
        };
      }
      return {
        key: "other:__UNKNOWN__",
        label: isEnglish ? "Other" : "Khác",
      };
    },
    [isEnglish],
  );

  const stageEligibleLots = useMemo(
    () => lots.filter((lot) => matchesProcessStage(lot, processType)),
    [lots, processType, matchesProcessStage],
  );

  const riceTypeOptions = useMemo(() => {
    const map = new Map<
      string,
      { key: string; label: string; count: number }
    >();
    for (const lot of stageEligibleLots) {
      const info = getLotRiceType(lot);
      const existing = map.get(info.key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(info.key, { ...info, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label, isEnglish ? "en" : "vi"),
    );
  }, [stageEligibleLots, getLotRiceType, isEnglish]);

  const effectiveRiceTypeFilter =
    riceTypeFilter === "ALL" ||
    riceTypeOptions.some((opt) => opt.key === riceTypeFilter)
      ? riceTypeFilter
      : "ALL";

  const filteredLots = useMemo(() => {
    if (effectiveRiceTypeFilter === "ALL") return stageEligibleLots;
    return stageEligibleLots.filter(
      (lot) => getLotRiceType(lot).key === effectiveRiceTypeFilter,
    );
  }, [stageEligibleLots, effectiveRiceTypeFilter, getLotRiceType]);

  // Active chosen lot from fetched lots
  const rawActiveLot = useMemo(() => {
    if (!selectedInputLot) return undefined;
    return stageEligibleLots.find(
      (l) => l.id === selectedInputLot || l.code === selectedInputLot,
    );
  }, [stageEligibleLots, selectedInputLot]);
  const activePosition = useMemo(() => {
    if (!rawActiveLot?.positions?.length) return null;
    return (
      rawActiveLot.positions.find(
        (pos) => pos.locationId === selectedPositionLocId,
      ) ?? rawActiveLot.positions[0]
    );
  }, [rawActiveLot, selectedPositionLocId]);
  const activeLot = useMemo(() => {
    if (!rawActiveLot) return undefined;
    if (!activePosition) return rawActiveLot;
    return {
      ...rawActiveLot,
      locationId: activePosition.locationId,
      locationName: activePosition.locationName ?? rawActiveLot.locationName,
      facilityId: activePosition.facilityId ?? rawActiveLot.facilityId,
      availableKg: activePosition.availableKg,
      poolRevision: activePosition.poolRevision,
    };
  }, [rawActiveLot, activePosition]);
  const equipment =
    reference.equipment?.filter(
      (item) => item.facilityId === activeLot?.facilityId,
    ) ?? [];
  const outputLocations =
    reference.locations?.filter(
      (item) =>
        item.facilityId === activeLot?.facilityId &&
        item.kind !== "ISOLATION" &&
        (item.kind !== "COMPARTMENT" ||
          item.ownerId === activeLot?.ownerId ||
          (!item.ownerId && item.cleared)) &&
        (!item.ownerId || item.ownerId === activeLot?.ownerId),
    ) ?? [];
  const compatibleCommodities = new Set(
    reference.compatibilities
      ?.filter(
        (item) =>
          item.facilityId === activeLot?.facilityId &&
          Date.parse(item.effectiveFrom) <= referenceTime &&
          activeLot?.commodityId &&
          activeLot?.productIdentity &&
          item.inputProducts.includes(
            `${activeLot.commodityId}:${activeLot.productIdentity}`,
          ),
      )
      .map((item) => item.outputCommodityId),
  );
  const blendCommodities =
    reference.commodities?.filter((item) =>
      compatibleCommodities.has(item.id),
    ) ?? [];
  const policy = reference.policies
    ?.filter(
      (item) =>
        item.facilityId === activeLot?.facilityId &&
        item.kind === processType &&
        Date.parse(item.effectiveFrom) <= referenceTime,
    )
    .sort(
      (a, b) => Date.parse(b.effectiveFrom) - Date.parse(a.effectiveFrom),
    )[0];
  const tolerancePercent = Number(policy?.tolerancePercent ?? 0);
  const missingPolicy =
    referenceTime > 0 && Boolean(activeLot?.facilityId) && !policy;
  const FRESH_PADDY_STAGES = new Set([
    "FRESH_PADDY",
    "RAW_PADDY",
    "PADDY_FRESH",
  ]);
  const isFreshPaddyLot = (lot?: LotOption) =>
    Boolean(
      lot &&
      FRESH_PADDY_STAGES.has(
        (lot.productIdentity || lot.stage || "").toUpperCase(),
      ),
    );
  const isFreshPaddyForMilling =
    processType === "MILLING" && isFreshPaddyLot(activeLot);

  // Check if chosen lot is under HOLD
  const isInputLotOnHold = Boolean(activeLot?.isHold);

  // Calculate live mass balance using the exact same positive output rows that will be submitted
  const stageEntries: Array<[string, string, OutputSlotKey]> =
    processType === "MILLING"
      ? [
          ["HEAD_RICE", headRiceKg, "PRIMARY"],
          ["BROKEN_RICE", brokenRiceKg, "BROKEN_RICE"],
          ["BRAN", branKg, "BRAN"],
          ["HUSK", huskKg, "HUSK"],
        ]
      : [
          [
            processType === "DRYING"
              ? "DRIED_PADDY"
              : processType === "BLENDING"
                ? "BLENDED_RICE"
                : "BAGGED_RICE",
            headRiceKg,
            "PRIMARY",
          ],
        ];

  const validOutputLocationMap = new Map(
    outputLocations.map((loc) => [loc.id, loc] as const),
  );
  const effectiveDefaultLocationId = validOutputLocationMap.has(
    outputLocationId,
  )
    ? outputLocationId
    : "";
  const resolveStageLocationId = (slotKey: OutputSlotKey): string => {
    const own = stageLocationIds[slotKey];
    if (own && validOutputLocationMap.has(own)) return own;
    return effectiveDefaultLocationId;
  };
  const formatOutputLocationOption = (loc: LookupItem): string => {
    const baseName = loc.name || loc.code || loc.id;
    const parts: string[] = [];
    if (loc.kind) parts.push(loc.kind);
    if (loc.mixedBulk === true) {
      parts.push("Mixed-bulk");
    } else if (loc.kind === "SILO" || loc.kind === "COMPARTMENT") {
      parts.push(i18n.language === "en" ? "Separate" : "Tách lô");
    }
    return parts.length > 0 ? `${baseName} · ${parts.join(" · ")}` : baseName;
  };

  const hasNegativeOutput = stageEntries.some(([, quantityKg]) =>
    toDecimal(quantityKg).lessThan(0),
  );
  const hasNegativeInput = toDecimal(inputMassKg).lessThan(0);
  const hasNegativeLoss = toDecimal(declaredLossKg).lessThan(0);
  const hasNegativeMass =
    hasNegativeOutput || hasNegativeInput || hasNegativeLoss;

  const positiveStages = stageEntries.filter(([, quantityKg]) =>
    toDecimal(quantityKg).greaterThan(0),
  );
  const separateBulkCounts = new Map<string, number>();
  for (const [, , slotKey] of positiveStages) {
    const locId = resolveStageLocationId(slotKey);
    const loc = locId ? validOutputLocationMap.get(locId) : undefined;
    if (
      loc &&
      (loc.kind === "SILO" || loc.kind === "COMPARTMENT") &&
      !loc.mixedBulk
    ) {
      separateBulkCounts.set(locId, (separateBulkCounts.get(locId) ?? 0) + 1);
    }
  }
  const duplicateSeparateBulkIds = new Set(
    Array.from(separateBulkCounts.entries())
      .filter(([, count]) => count > 1)
      .map(([locId]) => locId),
  );
  const duplicateSeparateBulkNames = Array.from(duplicateSeparateBulkIds).map(
    (locId) => validOutputLocationMap.get(locId)?.name || locId,
  );
  const totalOut = positiveStages.reduce(
    (sum, [, quantityKg]) => sum.plus(toDecimal(quantityKg)),
    toDecimal(0),
  );
  const effectiveLoss = hasNegativeLoss
    ? toDecimal(0)
    : toDecimal(declaredLossKg);

  const balanceResult = checkMassBalance(
    toDecimal(inputMassKg),
    totalOut,
    effectiveLoss,
    tolerancePercent,
  );
  const isBalanceValid = !hasNegativeMass && balanceResult.isBalanced;

  // Fetch lots from API
  const fetchLots = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setLoadingLots(true);
        setFetchLotsError(null);
      }
      try {
        const [items, lookupsRes] = await Promise.all([
          collectPages<RawLot>(
            (paging) =>
              ledgerEndpoints.getLots({
                ...paging,
                availableOnly: "true",
              }) as Promise<ApiPage<RawLot>>,
          ),
          ledgerEndpoints.getSetup(),
        ]);
        setReference(lookupsRes as LookupData);
        setReferenceTime(Date.now());

        if (items && items.length > 0) {
          const lookupsData = lookupsRes as LookupData | null;
          const locationsMap = new Map<string, string>();
          if (lookupsData?.locations && Array.isArray(lookupsData.locations)) {
            for (const loc of lookupsData.locations) {
              locationsMap.set(loc.id, loc.name || loc.code || loc.id);
            }
          }

          const commoditiesMap = new Map<string, string>();
          if (
            lookupsData?.commodities &&
            Array.isArray(lookupsData.commodities)
          ) {
            for (const com of lookupsData.commodities) {
              commoditiesMap.set(com.id, com.name || com.id);
            }
          }

          const mappedLots: LotOption[] = items.map((lot: RawLot) => {
            const allPositions = Array.isArray(lot.positions)
              ? lot.positions
              : [];
            const positivePositions = allPositions.filter((p) =>
              toDecimal(p.availableKg ?? p.quantityKg ?? "0").gt(0),
            );
            const effectivePositions =
              positivePositions.length > 0 ? positivePositions : allPositions;
            const firstPos = effectivePositions[0] ?? null;
            const locId = firstPos?.locationId || lot.locationId || "";
            const locName =
              locationsMap.get(locId) ||
              lot.locationName ||
              (locId ? `Vị trí Silo ${locId.slice(0, 8)}` : "Silo chính");
            const mappedPositions: LotPositionOption[] = effectivePositions
              .filter((p): p is RawPosition & { locationId: string } =>
                Boolean(p.locationId),
              )
              .map((p) => ({
                locationId: p.locationId,
                locationName:
                  locationsMap.get(p.locationId) ||
                  `Vị trí ${p.locationId.slice(0, 8)}`,
                facilityId: p.facilityId ?? lot.facilityId,
                quantityKg:
                  p.quantityKg !== undefined ? String(p.quantityKg) : undefined,
                availableKg: String(p.availableKg ?? p.quantityKg ?? "0"),
                poolRevision: p.poolRevision,
              }));

            let totalKg: string;
            let availableKg: string;
            if (allPositions.length > 0) {
              totalKg = allPositions
                .reduce(
                  (sum, p: RawPosition) =>
                    sum.plus(toDecimal(p.quantityKg ?? "0")),
                  toDecimal(0),
                )
                .toFixed();
              availableKg = String(
                firstPos?.availableKg ?? firstPos?.quantityKg ?? "0",
              );
            } else {
              totalKg = String(lot.quantityKg || lot.currentMassKg || "0");
              availableKg = String(lot.availableKg || lot.quantityKg || "0");
            }

            const restrictions = Array.isArray(lot.restrictions)
              ? lot.restrictions
              : [];
            const isHold =
              lot.status === "HOLD" ||
              restrictions.length > 0 ||
              restrictions.some(
                (r: string) =>
                  typeof r === "string" && r.toUpperCase().includes("HOLD"),
              ) ||
              String(lot.code || "")
                .toUpperCase()
                .includes("HOLD");

            const holdReason =
              lot.holdReason ||
              restrictions.find(
                (r: string) =>
                  typeof r === "string" && r.toUpperCase().includes("HOLD"),
              ) ||
              restrictions[0] ||
              (isHold
                ? "Lô đang trong lệnh phong toả / kiểm dịch tạm thời"
                : undefined);

            return {
              id: String(lot.id || lot.code),
              code: String(lot.code || lot.id),
              stage: lot.stage || lot.productIdentity || "RAW_PADDY",
              commodityName:
                commoditiesMap.get(lot.commodityId || "") ||
                lot.commodityName ||
                lot.productIdentity ||
                "Lúa tươi",
              commodityId: lot.commodityId,
              productIdentity: lot.productIdentity,
              riceVarietyId: lot.riceVarietyId ?? null,
              riceVariety: lot.riceVariety ?? null,
              varietyStatus: lot.varietyStatus,
              poolRevision: firstPos?.poolRevision,
              locationId: locId,
              locationName: locName,
              quantityKg: totalKg,
              availableKg: availableKg,
              positions: mappedPositions,
              isHold,
              holdReason,
              restrictions,
              ownerId: lot.ownerId,
              facilityId: firstPos?.facilityId || lot.facilityId,
            };
          });

          setLots(mappedLots);

          const eligibleLots = mappedLots.filter((lot) =>
            matchesProcessStage(lot, processType),
          );

          const restoredLotId = pendingRestoredLotRef.current;
          pendingRestoredLotRef.current = "";
          const restoredLotMissing = Boolean(
            restoredLotId &&
            !eligibleLots.some(
              (l) => l.id === restoredLotId || l.code === restoredLotId,
            ),
          );

          // Keep selection valid if existing is found; warn and require re-selection if restored draft lot disappeared
          setSelectedInputLot((prev) => {
            const matched = eligibleLots.find(
              (l) => l.id === prev || l.code === prev,
            );
            if (matched) {
              return matched.id;
            }
            if (restoredLotMissing && prev === restoredLotId) {
              return "";
            }
            return eligibleLots[0]?.id || "";
          });
          if (restoredLotMissing) {
            setDraftRestoreWarnings((prev) => [
              ...prev.filter((w) => !w.includes("lô đầu vào")),
              isEnglish
                ? "The previously saved input lot in your draft is no longer available. Please select a valid lot."
                : "Lô đầu vào trong bản nháp đã lưu không còn khả dụng. Vui lòng chọn lại lô đầu vào.",
            ]);
            const existingDraft = getDraft<DraftData>(DRAFT_KEY);
            if (existingDraft) {
              saveDraft(DRAFT_KEY, {
                ...existingDraft,
                selectedInputLot: "",
                selectedPositionLocId: "",
              });
            }
          }
        } else {
          setLots([]);
          setSelectedInputLot("");
          if (pendingRestoredLotRef.current) {
            pendingRestoredLotRef.current = "";
            setDraftRestoreWarnings((prev) => [
              ...prev.filter((w) => !w.includes("lô đầu vào")),
              isEnglish
                ? "The previously saved input lot in your draft is no longer available. Please select a valid lot."
                : "Lô đầu vào trong bản nháp đã lưu không còn khả dụng. Vui lòng chọn lại lô đầu vào.",
            ]);
          }
        }
      } catch (err) {
        logger.warn("Could not fetch lots from API:", err);
        setFetchLotsError("Không thể tải danh sách lô từ máy chủ.");
        setLots([]);
        setSelectedInputLot("");
      } finally {
        setLoadingLots(false);
      }
    },
    [getDraft, isEnglish, matchesProcessStage, processType, saveDraft],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchLots(false);
  }, [fetchLots]);

  useEffect(() => {
    if (
      loadingLots ||
      referenceTime === 0 ||
      !pendingRestoredEquipmentRef.current
    ) {
      return;
    }
    const restoredEq = pendingRestoredEquipmentRef.current;
    pendingRestoredEquipmentRef.current = "";
    const facilityId = activeLot?.facilityId;
    const validEquipment =
      reference.equipment?.filter((item) => item.facilityId === facilityId) ??
      [];
    if (!validEquipment.some((item) => item.id === restoredEq)) {
      setEquipmentId("");
      setDraftRestoreWarnings((prev) => [
        ...prev,
        isEnglish
          ? "The previously saved equipment in your draft is no longer valid for this lot/facility. Please select equipment again."
          : "Thiết bị trong bản nháp đã lưu không còn hợp lệ với lô/cơ sở hiện tại. Vui lòng chọn lại thiết bị.",
      ]);
      const existingDraft = getDraft<DraftData>(DRAFT_KEY);
      if (existingDraft) {
        saveDraft(DRAFT_KEY, { ...existingDraft, equipmentId: "" });
      }
    }
  }, [
    activeLot?.facilityId,
    getDraft,
    isEnglish,
    loadingLots,
    reference.equipment,
    referenceTime,
    saveDraft,
  ]);

  const handleFieldChange = (overrides?: Partial<DraftData>) => {
    setHasUnsavedDrafts(true);
    saveDraft(DRAFT_KEY, {
      processType,
      selectedInputLot,
      selectedPositionLocId,
      inputMassKg,
      headRiceKg,
      brokenRiceKg,
      branKg,
      huskKg,
      equipmentId,
      outputLocationId,
      stageLocationIds,
      blendCommodityId,
      declaredLossKg,
      lossReason,
      ...overrides,
    });
  };

  const cleanupOrphanDraft = (orphanId: string, knownVersion?: string) => {
    void (async () => {
      try {
        let version = knownVersion;
        if (!version) {
          const detail = (await ledgerEndpoints.getOperation(orphanId)) as {
            version?: string;
          } | null;
          version = detail?.version;
        }
        if (version) {
          await ledgerEndpoints.deleteOperation(orphanId, { version });
        }
      } catch {
        // Best-effort orphan draft cleanup
      }
    })();
  };

  const handleClearDraft = () => {
    if (attempt.current?.draftSaved) {
      cleanupOrphanDraft(attempt.current.id, attempt.current.version);
    }
    attempt.current = null;
    clearDraft(DRAFT_KEY);
    setHasUnsavedDrafts(false);
    setEquipmentId("");
    setSelectedPositionLocId("");
    setRiceTypeFilter("ALL");
    setBlendCommodityId("");
    setDraftRestoreWarnings([]);
    pendingRestoredLotRef.current = "";
    pendingRestoredEquipmentRef.current = "";
    setInputMassKg("");
    setHeadRiceKg("");
    setBrokenRiceKg("");
    setBranKg("");
    setHuskKg("");
    setStageLocationIds({});
    setDeclaredLossKg("");
    setLossReason("");
    setSubmissionStatus("IDLE");
    setApiErrorMessage(null);
  };

  const handleCommitOperation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite || isSubmitting) return;

    if (
      !activeLot?.id ||
      activeLot.id !== selectedInputLot ||
      !activeLot.locationId ||
      !activeLot.facilityId ||
      !activeLot.ownerId
    ) {
      setApiErrorMessage(
        "Cần chọn lô và vị trí hợp lệ từ máy chủ trước khi ghi sổ.",
      );
      return;
    }
    if (isFreshPaddyForMilling) {
      setApiErrorMessage(
        isEnglish
          ? "Fresh paddy cannot enter MILLING directly. Run DRYING first or select a dried paddy lot."
          : "Không thể đưa lúa tươi trực tiếp vào công đoạn Xay xát. Vui lòng sấy khô (DRYING) trước hoặc chọn lô lúa đã sấy.",
      );
      return;
    }
    if (!policy) {
      setApiErrorMessage(
        isEnglish
          ? "No active tolerance policy exists for this facility and process stage. Contact Mill Admin to configure one."
          : "Chưa có chính sách dung sai đang hiệu lực cho công đoạn và cơ sở này. Vui lòng liên hệ Quản trị nhà máy cấu hình trước khi ghi sổ.",
      );
      return;
    }
    const outputCommodity =
      processType === "BLENDING" ? blendCommodityId : activeLot.commodityId;
    const resolvedOutputs = positiveStages.map(
      ([stage, quantityKg, slotKey]) => ({
        stage,
        quantityKg,
        locationId: resolveStageLocationId(slotKey),
      }),
    );
    const allOutputLocationsValid =
      resolvedOutputs.length > 0 &&
      resolvedOutputs.every(
        (item) =>
          item.locationId && validOutputLocationMap.has(item.locationId),
      );
    if (
      !equipment.some((item) => item.id === equipmentId) ||
      !allOutputLocationsValid ||
      !outputCommodity ||
      (processType === "BLENDING" &&
        !compatibleCommodities.has(outputCommodity)) ||
      (processType === "BAGGING" && !activeLot.productIdentity)
    ) {
      setApiErrorMessage(
        t(
          "mill.operations.selectExecutionDetails",
          "Chọn thiết bị, vị trí và loại đầu ra hợp lệ.",
        ),
      );
      return;
    }
    if (duplicateSeparateBulkNames.length > 0) {
      setApiErrorMessage(
        t("mill.operations.duplicateSeparateLocationError", {
          locations: duplicateSeparateBulkNames.join(", "),
        }),
      );
      return;
    }
    if (hasNegativeMass) {
      setApiErrorMessage(
        t(
          "mill.operations.negativeMassError",
          "Khối lượng đầu vào, từng đầu ra và hao hụt khai báo không được nhỏ hơn 0.",
        ),
      );
      return;
    }
    if (
      toDecimal(inputMassKg).lessThanOrEqualTo(0) ||
      toDecimal(inputMassKg).greaterThan(toDecimal(activeLot.availableKg)) ||
      totalOut.lessThanOrEqualTo(0)
    ) {
      setApiErrorMessage(
        "Khối lượng đầu vào phải lớn hơn 0, không vượt tồn khả dụng và cần có đầu ra.",
      );
      return;
    }

    if (isInputLotOnHold) {
      setSubmissionStatus("REJECTED");
      return;
    }

    if (policy && !isBalanceValid) {
      setSubmissionStatus("REJECTED");
      return;
    }

    setIsSubmitting(true);
    setApiErrorMessage(null);

    try {
      const outputProducts = resolvedOutputs.map(
        ({ stage, quantityKg, locationId }) => ({
          stage,
          productIdentity:
            processType === "BAGGING" ? activeLot.productIdentity : stage,
          commodityId: outputCommodity,
          locationId,
          quantityKg,
        }),
      );
      if (!outputProducts.length)
        throw new Error(
          t(
            "mill.operations.selectExecutionDetails",
            "Chọn thiết bị, vị trí và loại đầu ra hợp lệ.",
          ),
        );
      const fields = {
        facilityId: activeLot.facilityId,
        ownerId: activeLot.ownerId,
        kind: processType,
        equipmentId,
        inputs: [
          {
            lotId: activeLot.id,
            locationId: activeLot.locationId,
            quantityKg: inputMassKg,
            ...(activeLot.poolRevision != null && {
              poolRevision: activeLot.poolRevision,
            }),
          },
        ],
        outputs: outputProducts,
        declaredLossKg: declaredLossKg || "0",
        declaredLossReason: lossReason,
      };
      const fingerprint = JSON.stringify(fields);
      if (attempt.current?.fingerprint === fingerprint) {
        if (!attempt.current.draftSaved) {
          const found = await ledgerEndpoints.getOperations({
            ids: attempt.current.id,
            pageSize: 1,
          });
          const existing = pageItems<
            CorrectionOperation & { version?: string }
          >(found).find((item) => item.id === attempt.current?.id);
          attempt.current.draftSaved = Boolean(existing);
          if (existing?.version) attempt.current.version = existing.version;
        }
      } else {
        const id = crypto.randomUUID();
        attempt.current = {
          fingerprint,
          id,
          draftSaved: false,
          body: {
            ...fields,
            id,
            occurredAt: new Date().toISOString(),
            outputs: outputProducts.map((output) => ({
              ...output,
              id: crypto.randomUUID(),
            })),
          },
        };
      }
      const current = attempt.current;
      if (!current.draftSaved) {
        const result = (await ledgerEndpoints.recordOperation(
          current.body,
        )) as CreateOperationResponse | null;
        if ((result?.id ?? result?.operationId) !== current.id)
          throw new Error("Máy chủ không trả về đúng ID bút toán vừa tạo.");
        current.draftSaved = true;
        if (result?.version) current.version = result.version;
      }
      if (!balanceResult.varianceKg.isZero()) {
        setSubmissionStatus("AWAITING_CONFIRMATION");
        clearDraft(DRAFT_KEY);
        setHasUnsavedDrafts(false);
        return;
      }
      const commitRes = (await ledgerEndpoints.commitOperation(
        current.id,
        {},
      )) as CommitOperationResponse | null;
      const committedCode = commitRes?.code || commitRes?.id || current.id;
      attempt.current = null;

      setCommittedTransactionCode(committedCode);
      setSubmissionStatus("BALANCED_COMMITTED");
      clearDraft(DRAFT_KEY);
      setHasUnsavedDrafts(false);

      // Re-fetch lots to synchronize available mass & invalidate downstream finished-lot caches
      void fetchLots(true);
      void queryClient?.invalidateQueries({ queryKey: ["export-assessment"] });
    } catch (err: unknown) {
      if (
        attempt.current?.draftSaved &&
        err instanceof ApiError &&
        err.status >= 400 &&
        err.status < 500 &&
        err.status !== 408
      ) {
        const orphanId = attempt.current.id;
        const orphanVersion = attempt.current.version;
        attempt.current = null;
        cleanupOrphanDraft(orphanId, orphanVersion);
      }
      const msg =
        err instanceof Error
          ? err.message
          : "Không thể ghi nhận bút toán vào sổ cái.";
      const isBalanceError =
        !balanceResult.isBalanced ||
        /Mass variance exceeds|exceeds confirmed tolerance|cân bằng khối lượng/i.test(
          msg,
        );
      setApiErrorMessage(msg);
      setSubmissionStatus(
        isBalanceError || isInputLotOnHold ? "REJECTED" : "IDLE",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header - Synchronized with CustomerOrganizationsPage */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-tertiary/15 pb-4">
        <div>
          <span
            data-ui-detail="secondary"
            className="text-xs font-semibold uppercase tracking-wider text-accent-primary"
          >
            {t("mill.operations.tag", "HẠCH TOÁN SỔ CÁI BẢO TOÀN KHỐI LƯỢNG")}
          </span>
          <h2 className="text-2xl font-display font-bold text-ink-primary">
            {t("mill.operations.pageTitle", "Ghi nhận bước chế biến vật lý")}
          </h2>
          <p
            data-ui-detail="secondary"
            className="text-xs text-ink-secondary mt-0.5"
          >
            {t(
              "mill.operations.pageSubtitle",
              "Mọi mẻ chế biến được đối chiếu bảo toàn khối lượng và ghi nhận vào sổ cái chỉ-ghi-thêm.",
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canWrite && (
            <Link
              to={millPaths.operationDrafts}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-accent-primary/30 bg-accent-primary/5 hover:bg-accent-primary/10 text-accent-primary text-xs font-semibold transition-colors shadow-xs"
            >
              <Stack size={15} weight="bold" aria-hidden="true" />
              <span>
                {isEnglish
                  ? "Multi-lot operations and drafts"
                  : "Công đoạn nhiều lô và bản nháp"}
              </span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => void fetchLots(true)}
            disabled={loadingLots}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-ink-tertiary/20 bg-surface-base hover:bg-surface-raised text-ink-secondary hover:text-ink-primary text-xs font-semibold transition-colors shadow-xs disabled:opacity-50"
            title={t(
              "mill.operations.refreshLots",
              "Tải lại danh sách lô từ API",
            )}
          >
            <ArrowsClockwise
              size={15}
              className={loadingLots ? "animate-spin text-accent-primary" : ""}
            />
            <span>
              {loadingLots
                ? t("common.loading", "Đang tải...")
                : t("common.refresh", "Làm mới lô")}
            </span>
          </button>

          <button
            type="button"
            onClick={handleClearDraft}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-ink-tertiary/20 bg-surface-base hover:bg-surface-raised text-ink-secondary hover:text-ink-primary text-xs font-semibold transition-colors shadow-xs"
          >
            <Trash size={15} />
            <span>{t("mill.operations.clearDraft", "Xoá nháp")}</span>
          </button>
        </div>
      </div>

      {/* HOLD Alert if chosen lot is under HOLD */}
      {isInputLotOnHold && activeLot && (
        <HoldBanner
          targetType="Lô hàng"
          targetId={activeLot.code}
          reason={
            activeLot.holdReason ||
            t(
              "mill.operations.holdNotice",
              "Lô đang bị giữ theo lệnh phong toả kiểm dịch. Nghi ngờ nhiễm Tricyclazole vượt ngưỡng MRL EU.",
            )
          }
        />
      )}

      {/* Restored draft warnings if saved lot/equipment is no longer valid */}
      {draftRestoreWarnings.length > 0 && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-functional-stale-bg border border-functional-stale-border/40 text-accent-warning text-xs space-y-1"
        >
          {draftRestoreWarnings.map((warning) => (
            <div key={warning} className="flex items-center gap-2">
              <Warning size={16} weight="bold" className="shrink-0" />
              <span>{warning}</span>
            </div>
          ))}
        </div>
      )}

      {/* API Notice / Error if encountered */}
      {apiErrorMessage && (
        <div className="p-4 rounded-xl bg-accent-danger/10 border border-accent-danger/30 text-accent-danger text-xs flex items-center gap-2 font-mono">
          <Warning size={18} weight="bold" className="shrink-0" />
          <span>{apiErrorMessage}</span>
        </div>
      )}

      {/* Rejection Card if unbalanced */}
      {submissionStatus === "REJECTED" && !isInputLotOnHold && (
        <LedgerRejectionCard
          msgCode="MSG01"
          varianceKg={balanceResult.varianceKg}
          allowedKg={balanceResult.allowedKg}
          inputMassKg={inputMassKg}
          outputMassKg={totalOut}
          lossKg={effectiveLoss}
          suggestedFix={t(
            "mill.operations.rejectionSuggestedFix",
            "Kiểm tra lại số cân bàn cân phân đoạn hoặc đối soát lại khối lượng trấu và tấm trước khi nộp lại.",
          )}
          onRetry={() => setSubmissionStatus("IDLE")}
        />
      )}

      {submissionStatus === "AWAITING_CONFIRMATION" && (
        <div
          role="status"
          className="space-y-2 rounded-xl bg-functional-stale-bg p-4"
        >
          <p>{t("workflows.variance.submitted")}</p>
          <Link
            to={millPaths.varianceReview}
            className="font-semibold text-accent-primary underline"
          >
            {t("workflows.variance.title")}
          </Link>
        </div>
      )}

      {/* Success Committed State */}
      {submissionStatus === "BALANCED_COMMITTED" && (
        <div className="p-5 rounded-2xl bg-functional-balanced-bg border border-functional-balanced-border/40 text-accent-primary space-y-3 shadow-xs animate-ledger-in">
          <div className="flex items-center gap-2.5 font-display font-bold text-base">
            <CheckCircle
              size={24}
              weight="fill"
              className="text-accent-primary shrink-0"
            />
            <span>
              {t(
                "mill.operations.successTitle",
                "Giao dịch chế biến đã được ghi vào sổ cái thành công!",
              )}
            </span>
          </div>
          <p className="text-xs text-ink-secondary leading-relaxed">
            {t("mill.operations.immutableCode", "Mã bút toán bất biến: ")}
            <code className="font-mono font-bold text-accent-primary bg-accent-primary/10 px-2 py-0.5 rounded">
              {committedTransactionCode}
            </code>
            . {t("mill.operations.inputDeductionPrefix", "Số dư lô đầu vào ")}
            <span className="font-mono font-bold text-ink-primary">
              {activeLot?.code || selectedInputLot}
            </span>{" "}
            {t("mill.operations.inputDeducted", "đã khấu trừ ")}
            <MassValue value={inputMassKg} decimals={3} />{" "}
            {t(
              "mill.operations.outputInherited",
              "và các lô phân đoạn mới đã được sinh với đầy đủ hệ số kế thừa nguồn gốc.",
            )}
          </p>
          <button
            type="button"
            onClick={() => {
              setSubmissionStatus("IDLE");
              handleClearDraft();
              void fetchLots(true);
            }}
            className="px-4 py-2 rounded-lg bg-accent-primary text-white text-xs font-semibold hover:bg-accent-primary-dim transition-all shadow-xs"
          >
            {t("mill.operations.recordNextBatch", "Ghi nhận mẻ tiếp theo")}
          </button>
        </div>
      )}

      {/* Conversion Form */}
      <form onSubmit={handleCommitOperation} className="space-y-6">
        <div className="bg-surface-base dark:bg-surface-raised border border-ink-tertiary/20 rounded-2xl p-6 sm:p-7 space-y-6 shadow-xs">
          {/* Process Type Selector */}
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-2">
              {t(
                "mill.operations.selectProcessType",
                "Chọn công đoạn chế biến:",
              )}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                {
                  type: "MILLING",
                  label: t(
                    "mill.operations.typeMilling",
                    "Xay xát gạo (Milling)",
                  ),
                },
                {
                  type: "DRYING",
                  label: t("mill.operations.typeDrying", "Sấy khô lúa tươi"),
                },
                {
                  type: "BLENDING",
                  label: t("mill.operations.typeBlending", "Phối trộn cơ học"),
                },
                {
                  type: "BAGGING",
                  label: t(
                    "mill.operations.typeBagging",
                    "Đóng bao & Xuất kho",
                  ),
                },
              ].map((p) => (
                <button
                  key={p.type}
                  type="button"
                  onClick={() => {
                    const nextType = p.type as
                      | "DRYING"
                      | "MILLING"
                      | "BLENDING"
                      | "BAGGING";
                    setProcessType(nextType);

                    const nextEligible = lots.filter((lot) =>
                      matchesProcessStage(lot, nextType),
                    );
                    const stillEligible = nextEligible.some(
                      (l) =>
                        l.id === selectedInputLot ||
                        l.code === selectedInputLot,
                    );

                    if (!stillEligible) {
                      const fallbackLot = nextEligible[0];
                      const nextId = fallbackLot?.id || "";
                      const nextMass =
                        fallbackLot?.availableKg &&
                        toDecimal(fallbackLot.availableKg).gt(0)
                          ? fallbackLot.availableKg
                          : "";
                      setRiceTypeFilter("ALL");
                      setSelectedInputLot(nextId);
                      setSelectedPositionLocId("");
                      setInputMassKg(nextMass);
                      handleFieldChange({
                        processType: nextType,
                        selectedInputLot: nextId,
                        selectedPositionLocId: "",
                        inputMassKg: nextMass,
                      });
                    } else {
                      handleFieldChange({ processType: nextType });
                    }
                  }}
                  className={`p-3.5 rounded-xl text-left border transition-all ${
                    processType === p.type
                      ? "bg-surface-base dark:bg-surface-raised border-accent-primary text-accent-primary font-bold shadow-xs ring-1 ring-accent-primary"
                      : "bg-surface-raised/60 dark:bg-surface-overlay/50 border-ink-tertiary/20 text-ink-secondary hover:text-ink-primary hover:border-ink-tertiary/40"
                  }`}
                >
                  <span className="block text-xs font-display">{p.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Section 1: Input Lot (Loaded dynamically via API) */}
          <div className="p-5 rounded-2xl bg-surface-raised/60 dark:bg-surface-overlay/50 border border-ink-tertiary/15 space-y-4">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-accent-primary flex items-center justify-between">
              <span className="flex items-center gap-2">
                <span>
                  {t(
                    "mill.operations.inputSectionTitle",
                    "1. Lô nguyên liệu đầu vào (Input Lot)",
                  )}
                </span>
                {loadingLots && (
                  <span className="inline-flex items-center gap-1 text-xs font-sans font-normal text-ink-secondary">
                    <ArrowsClockwise
                      size={12}
                      className="animate-spin text-accent-primary"
                    />
                    <span>Đang tải lô từ API...</span>
                  </span>
                )}
              </span>
              <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-accent-primary/10 text-accent-primary">
                {t("mill.operations.appliedTolerance", "Dung sai áp dụng:")}{" "}
                {policy ? `${policy.tolerancePercent}%` : "—"}
              </span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              {/* Filter loại gạo */}
              <div className="sm:col-span-4">
                <label
                  htmlFor="lot-rice-type-filter"
                  className="block text-xs font-semibold text-ink-secondary mb-1"
                >
                  {t("mill.operations.filterRiceType", "Lọc theo loại gạo")}
                </label>
                <select
                  id="lot-rice-type-filter"
                  value={effectiveRiceTypeFilter}
                  disabled={loadingLots || stageEligibleLots.length === 0}
                  onChange={(e) => {
                    const nextFilter = e.target.value;
                    setRiceTypeFilter(nextFilter);

                    const nextFiltered =
                      nextFilter === "ALL"
                        ? stageEligibleLots
                        : stageEligibleLots.filter(
                            (lot) => getLotRiceType(lot).key === nextFilter,
                          );

                    const stillVisible = nextFiltered.some(
                      (l) =>
                        l.id === selectedInputLot ||
                        l.code === selectedInputLot,
                    );
                    if (!stillVisible) {
                      const fallbackLot = nextFiltered[0];
                      const nextId = fallbackLot?.id || "";
                      const nextMass =
                        fallbackLot?.availableKg &&
                        toDecimal(fallbackLot.availableKg).gt(0)
                          ? fallbackLot.availableKg
                          : "";
                      setSelectedInputLot(nextId);
                      setSelectedPositionLocId("");
                      setInputMassKg(nextMass);
                      handleFieldChange({
                        selectedInputLot: nextId,
                        selectedPositionLocId: "",
                        inputMassKg: nextMass,
                      });
                    }
                  }}
                  className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary disabled:opacity-60 dark:bg-surface-raised"
                >
                  <option value="ALL">
                    {t("mill.operations.allRiceTypes", "Tất cả loại gạo")} (
                    {stageEligibleLots.length})
                  </option>
                  {riceTypeOptions.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label} ({opt.count})
                    </option>
                  ))}
                </select>
              </div>

              {/* Chọn Lô trong Silo */}
              <div className="sm:col-span-5">
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="lot-silo-select"
                    className="block text-xs font-semibold text-ink-secondary"
                  >
                    {t("mill.operations.selectInputLot", "Chọn Lô trong Silo")}
                  </label>
                  {fetchLotsError && (
                    <span
                      className="text-xs text-accent-warning font-sans"
                      title={fetchLotsError}
                    >
                      (Không tải được lô)
                    </span>
                  )}
                </div>

                <select
                  id="lot-silo-select"
                  value={selectedInputLot}
                  disabled={loadingLots}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    pendingRestoredLotRef.current = "";
                    setDraftRestoreWarnings((prev) =>
                      prev.filter((w) => !w.includes("lô đầu vào")),
                    );
                    setSelectedInputLot(nextId);
                    setSelectedPositionLocId("");
                    const found = stageEligibleLots.find(
                      (l) => l.id === nextId || l.code === nextId,
                    );
                    const nextMass =
                      found &&
                      found.availableKg &&
                      toDecimal(found.availableKg).gt(0)
                        ? found.availableKg
                        : inputMassKg;
                    if (nextMass !== inputMassKg) {
                      setInputMassKg(nextMass);
                    }
                    handleFieldChange({
                      selectedInputLot: nextId,
                      selectedPositionLocId: "",
                      inputMassKg: nextMass,
                    });
                  }}
                  className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 font-mono text-xs text-ink-primary disabled:opacity-60 dark:bg-surface-raised"
                >
                  {filteredLots.length === 0 ? (
                    <option value="">
                      {stageEligibleLots.length === 0
                        ? "Không có lô phù hợp cho công đoạn này"
                        : t(
                            "mill.operations.noLotsForRiceType",
                            "Không có lô thuộc loại gạo này",
                          )}
                    </option>
                  ) : !selectedInputLot ? (
                    <option value="">
                      {isEnglish
                        ? "— Select input lot —"
                        : "— Chọn lô đầu vào —"}
                    </option>
                  ) : null}
                  {filteredLots.map((lot) => (
                    <option key={lot.id} value={lot.id}>
                      {lot.code} — {lot.locationName || "Silo"} —{" "}
                      {lot.commodityName || lot.stage}
                      {lot.riceVariety
                        ? ` (${lot.riceVariety})`
                        : lot.varietyStatus === "MIXED"
                          ? " (Hỗn hợp giống)"
                          : ""}{" "}
                      — Khả dụng:{" "}
                      {toDecimal(lot.availableKg || "0")
                        .toNumber()
                        .toLocaleString("vi-VN")}{" "}
                      kg {lot.isHold ? "⚠️ [PHONG TOẢ HOLD]" : ""}
                      {processType === "MILLING" && isFreshPaddyLot(lot)
                        ? ` (${isEnglish ? "Fresh paddy - dry first" : "Lúa tươi - cần sấy trước"})`
                        : ""}
                    </option>
                  ))}
                </select>
              </div>

              {/* Khối lượng đưa vào chế biến */}
              <div className="sm:col-span-3">
                <label
                  htmlFor="input-mass-field"
                  className="block text-xs font-semibold text-ink-secondary mb-1"
                >
                  {t(
                    "mill.operations.inputMassLabel",
                    "Khối lượng đưa vào chế biến *",
                  )}
                </label>
                <div className="relative">
                  <input
                    id="input-mass-field"
                    type="number"
                    min="0"
                    step="any"
                    value={inputMassKg}
                    onChange={(e) => {
                      const nextMass = e.target.value;
                      setInputMassKg(nextMass);
                      handleFieldChange({ inputMassKg: nextMass });
                    }}
                    className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 pr-8 font-mono font-bold text-left text-xs text-ink-primary dark:bg-surface-raised"
                  />
                  <span className="absolute right-3 top-2 text-xs text-ink-tertiary pointer-events-none font-mono">
                    kg
                  </span>
                </div>
              </div>
            </div>

            {/* Detailed Metadata Card for Selected Lot */}
            {activeLot && (
              <div className="mt-3 p-3.5 rounded-xl bg-surface-base dark:bg-surface-raised border border-ink-tertiary/15 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="block text-xs font-semibold text-ink-tertiary uppercase tracking-wider">
                    {t(
                      "mill.operations.lotSiloLocation",
                      "Vị trí / Silo lưu trữ",
                    )}
                  </span>
                  <span className="text-sm font-mono font-bold text-ink-primary flex items-center gap-1 mt-0.5">
                    <Buildings
                      size={14}
                      className="text-accent-primary shrink-0"
                    />
                    <span className="truncate">
                      {activeLot.locationName || "Silo chính"}
                    </span>
                  </span>
                  {(activeLot.positions?.length ?? 0) > 1 && (
                    <select
                      aria-label={t(
                        "mill.operations.selectPosition",
                        "Chọn vị trí xuất của lô",
                      )}
                      value={activeLot.locationId || ""}
                      onChange={(e) => {
                        const locId = e.target.value;
                        setSelectedPositionLocId(locId);
                        const chosen = activeLot.positions?.find(
                          (p) => p.locationId === locId,
                        );
                        const nextMass =
                          chosen && toDecimal(chosen.availableKg).gt(0)
                            ? chosen.availableKg
                            : inputMassKg;
                        if (nextMass !== inputMassKg) {
                          setInputMassKg(nextMass);
                        }
                        handleFieldChange({
                          selectedPositionLocId: locId,
                          inputMassKg: nextMass,
                        });
                      }}
                      className="mt-1 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 font-mono text-xs text-ink-primary dark:bg-surface-raised"
                    >
                      {activeLot.positions!.map((pos) => (
                        <option key={pos.locationId} value={pos.locationId}>
                          {pos.locationName || pos.locationId} (
                          {pos.availableKg} kg)
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <span className="block text-xs font-semibold text-ink-tertiary uppercase tracking-wider">
                    {t(
                      "mill.operations.lotCommodityStage",
                      "Chủng loại & Phân đoạn",
                    )}
                  </span>
                  <span className="text-sm font-semibold text-ink-primary block mt-0.5 truncate">
                    {activeLot.commodityName || activeLot.stage}
                    {activeLot.riceVariety
                      ? ` · ${activeLot.riceVariety}`
                      : activeLot.varietyStatus === "MIXED"
                        ? " · Hỗn hợp giống"
                        : ""}
                  </span>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-ink-tertiary uppercase tracking-wider">
                    {t("mill.operations.lotAvailableBalance", "Số dư khả dụng")}
                  </span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-sm font-mono font-bold text-accent-primary">
                      <MassValue
                        value={activeLot.availableKg}
                        decimals={3}
                      />{" "}
                    </span>
                    {activeLot.availableKg !== inputMassKg &&
                      !activeLot.isHold && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextMass = activeLot.availableKg;
                            setInputMassKg(nextMass);
                            handleFieldChange({ inputMassKg: nextMass });
                          }}
                          className="text-xs font-sans px-1.5 py-0.5 rounded bg-accent-primary/10 hover:bg-accent-primary/20 text-accent-primary font-medium transition-colors"
                          title={t(
                            "mill.operations.useFullBalance",
                            "Sử dụng toàn bộ số dư khả dụng",
                          )}
                        >
                          {t("mill.operations.fillAll", "Dùng hết")}
                        </button>
                      )}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-ink-tertiary uppercase tracking-wider">
                    {t("common.status", "Trạng thái")}
                  </span>
                  <div className="mt-0.5">
                    {activeLot.isHold ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-sm font-bold bg-accent-danger/10 text-accent-danger border border-accent-danger/20 font-mono">
                        <LockSimple size={16} weight="bold" />
                        <span>PHONG TOẢ (HOLD)</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-sm font-bold bg-accent-primary/10 text-accent-primary border border-accent-primary/20 font-mono">
                        <CheckCircle size={16} weight="bold" />
                        <span>KHẢ DỤNG</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1 text-xs font-semibold">
              {t("mill.operations.equipmentLabel", "Thiết bị chế biến")}
              <select
                required
                className="min-w-0 rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
                value={equipmentId}
                onChange={(event) => {
                  const nextEq = event.target.value;
                  pendingRestoredEquipmentRef.current = "";
                  setDraftRestoreWarnings((prev) =>
                    prev.filter((w) => !w.includes("Thiết bị")),
                  );
                  setEquipmentId(nextEq);
                  handleFieldChange({ equipmentId: nextEq });
                }}
              >
                <option value="">
                  {t("mill.operations.selectEquipment", "Chọn thiết bị")}
                </option>
                {equipment.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-xs font-semibold">
              {t("mill.operations.outputLocationLabel", "Vị trí lưu đầu ra")}
              <select
                className="min-w-0 rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
                value={effectiveDefaultLocationId}
                onChange={(event) => {
                  const nextLoc = event.target.value;
                  setOutputLocationId(nextLoc);
                  handleFieldChange({ outputLocationId: nextLoc });
                }}
              >
                <option value="">
                  {t(
                    "mill.operations.selectOutputLocation",
                    "Chọn vị trí đầu ra",
                  )}
                </option>
                {outputLocations.map((item) => (
                  <option key={item.id} value={item.id}>
                    {formatOutputLocationOption(item)}
                  </option>
                ))}
              </select>
            </label>
            {processType === "BLENDING" && (
              <label className="grid gap-1 text-xs font-semibold">
                {t("mill.operations.outputCommodityLabel", "Loại hàng đầu ra")}
                <select
                  required
                  className="min-w-0 rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
                  value={blendCommodityId}
                  onChange={(event) => {
                    const nextCommodity = event.target.value;
                    setBlendCommodityId(nextCommodity);
                    handleFieldChange({ blendCommodityId: nextCommodity });
                  }}
                >
                  <option value="">
                    {t(
                      "mill.operations.selectOutputCommodity",
                      "Chọn loại hàng đầu ra",
                    )}
                  </option>
                  {blendCommodities.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {/* Section 2: Output Fractions */}
          <div className="p-5 rounded-2xl bg-surface-raised/60 dark:bg-surface-overlay/50 border border-ink-tertiary/15 space-y-4">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-accent-primary">
              {t(
                "mill.operations.outputSectionTitle",
                "2. Các phân đoạn đầu ra & Hao hụt (Output Fractions & Loss)",
              )}
            </h3>

            {(() => {
              const primaryLabel =
                processType === "MILLING"
                  ? t("mill.operations.headRice", "Gạo nguyên")
                  : processType === "DRYING"
                    ? t("mill.operations.driedPaddyOutput", "Thóc khô sau sấy")
                    : processType === "BLENDING"
                      ? t("mill.operations.blendedRiceOutput", "Gạo phối trộn")
                      : t("mill.operations.baggedRiceOutput", "Gạo đóng bao");

              const fractionCards: Array<{
                slotKey: OutputSlotKey;
                fieldId: string;
                locationIdAttr: string;
                label: string;
                value: string;
                onValueChange: (val: string) => void;
              }> = [
                {
                  slotKey: "PRIMARY",
                  fieldId: "head-rice-field",
                  locationIdAttr: "head-rice-location",
                  label: primaryLabel,
                  value: headRiceKg,
                  onValueChange: (val) => {
                    setHeadRiceKg(val);
                    handleFieldChange({ headRiceKg: val });
                  },
                },
                ...(processType === "MILLING"
                  ? [
                      {
                        slotKey: "BROKEN_RICE" as const,
                        fieldId: "broken-rice-field",
                        locationIdAttr: "broken-rice-location",
                        label: t("mill.operations.brokenRice", "Gạo tấm"),
                        value: brokenRiceKg,
                        onValueChange: (val: string) => {
                          setBrokenRiceKg(val);
                          handleFieldChange({ brokenRiceKg: val });
                        },
                      },
                      {
                        slotKey: "BRAN" as const,
                        fieldId: "bran-field",
                        locationIdAttr: "bran-location",
                        label: t("mill.operations.bran", "Cám gạo"),
                        value: branKg,
                        onValueChange: (val: string) => {
                          setBranKg(val);
                          handleFieldChange({ branKg: val });
                        },
                      },
                      {
                        slotKey: "HUSK" as const,
                        fieldId: "husk-field",
                        locationIdAttr: "husk-location",
                        label: t("mill.operations.husk", "Vỏ trấu"),
                        value: huskKg,
                        onValueChange: (val: string) => {
                          setHuskKg(val);
                          handleFieldChange({ huskKg: val });
                        },
                      },
                    ]
                  : []),
              ];

              const defaultLocationName = effectiveDefaultLocationId
                ? validOutputLocationMap.get(effectiveDefaultLocationId)
                    ?.name || effectiveDefaultLocationId
                : "";

              return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {fractionCards.map((card) => {
                    const ownLocId = stageLocationIds[card.slotKey] || "";
                    const validOwnLocId = validOutputLocationMap.has(ownLocId)
                      ? ownLocId
                      : "";
                    const resolvedLocId = resolveStageLocationId(card.slotKey);
                    const resolvedLoc = resolvedLocId
                      ? validOutputLocationMap.get(resolvedLocId)
                      : undefined;
                    const isPositive = toDecimal(card.value).greaterThan(0);
                    const isConflicting =
                      isPositive &&
                      Boolean(resolvedLocId) &&
                      duplicateSeparateBulkIds.has(resolvedLocId);
                    const hintId = `${card.locationIdAttr}-hint`;

                    return (
                      <div
                        key={card.slotKey}
                        className={`rounded-xl border p-3.5 space-y-2.5 bg-surface-base/70 dark:bg-surface-raised/60 transition-colors ${
                          isConflicting
                            ? "border-accent-danger/60"
                            : "border-ink-tertiary/15"
                        }`}
                      >
                        <div>
                          <label
                            htmlFor={card.fieldId}
                            className="block text-xs font-semibold text-ink-secondary mb-1"
                          >
                            {card.label}
                          </label>
                          <div className="relative">
                            <input
                              id={card.fieldId}
                              type="number"
                              min="0"
                              step="any"
                              value={card.value}
                              onChange={(e) =>
                                card.onValueChange(e.target.value)
                              }
                              className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 pr-8 font-mono text-left text-xs text-ink-primary dark:bg-surface-raised"
                            />
                            <span className="absolute right-3 top-2 text-xs text-ink-tertiary pointer-events-none font-mono">
                              kg
                            </span>
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor={card.locationIdAttr}
                            className="block text-[11px] font-semibold text-ink-tertiary mb-1"
                          >
                            {t(
                              "mill.operations.fractionLocationLabel",
                              "Vị trí lưu kho",
                            )}
                            <span className="sr-only"> {card.label}</span>
                          </label>
                          <select
                            id={card.locationIdAttr}
                            value={validOwnLocId}
                            aria-invalid={isConflicting ? "true" : "false"}
                            aria-describedby={
                              resolvedLoc && isPositive ? hintId : undefined
                            }
                            onChange={(e) => {
                              const nextStageLocations = {
                                ...stageLocationIds,
                                [card.slotKey]: e.target.value,
                              };
                              setStageLocationIds(nextStageLocations);
                              handleFieldChange({
                                stageLocationIds: nextStageLocations,
                              });
                            }}
                            className={`w-full min-h-10 rounded-lg border px-2.5 py-1.5 text-xs text-ink-primary bg-surface-base dark:bg-surface-raised ${
                              isConflicting
                                ? "border-accent-danger"
                                : "border-ink-tertiary/25"
                            }`}
                          >
                            <option value="">
                              {defaultLocationName
                                ? t("mill.operations.useDefaultLocation", {
                                    name: defaultLocationName,
                                  })
                                : t(
                                    "mill.operations.selectFractionLocation",
                                    "Chọn vị trí lưu kho",
                                  )}
                            </option>
                            {outputLocations.map((loc) => (
                              <option key={loc.id} value={loc.id}>
                                {formatOutputLocationOption(loc)}
                              </option>
                            ))}
                          </select>
                          {resolvedLoc && isPositive && (
                            <p
                              id={hintId}
                              className={`mt-1 text-[11px] ${
                                isConflicting
                                  ? "text-accent-danger font-medium"
                                  : "text-ink-tertiary"
                              }`}
                            >
                              {resolvedLoc.mixedBulk === true
                                ? t("mill.operations.mixedBulkHint")
                                : resolvedLoc.kind === "SILO" ||
                                    resolvedLoc.kind === "COMPARTMENT"
                                  ? t("mill.operations.separateBulkHint")
                                  : null}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            {duplicateSeparateBulkNames.length > 0 && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-functional-rejected-border bg-functional-rejected-bg p-3 text-xs text-accent-danger"
              >
                <Warning
                  size={16}
                  weight="fill"
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {t("mill.operations.duplicateSeparateLocationError", {
                    locations: duplicateSeparateBulkNames.join(", "),
                  })}
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-ink-tertiary/15">
              <div>
                <label
                  htmlFor="declared-loss-field"
                  className="block text-xs font-semibold text-ink-secondary mb-1"
                >
                  {t("mill.operations.declaredLoss", "Hao hụt khai báo *")}
                </label>
                <div className="relative">
                  <input
                    id="declared-loss-field"
                    type="number"
                    min="0"
                    step="any"
                    value={declaredLossKg}
                    onChange={(e) => {
                      setDeclaredLossKg(e.target.value);
                      handleFieldChange({ declaredLossKg: e.target.value });
                    }}
                    className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 pr-8 font-mono text-left text-xs text-ink-primary dark:bg-surface-raised"
                  />
                  <span className="absolute right-3 top-2 text-xs text-ink-tertiary pointer-events-none font-mono">
                    kg
                  </span>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="loss-reason-field"
                  className="block text-xs font-semibold text-ink-secondary mb-1"
                >
                  {t("mill.operations.lossReason", "Lý do hao hụt vật lý")}
                </label>
                <input
                  id="loss-reason-field"
                  type="text"
                  value={lossReason}
                  onChange={(e) => {
                    setLossReason(e.target.value);
                    handleFieldChange({ lossReason: e.target.value });
                  }}
                  className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
                />
                <p className="mt-1 text-[11px] text-ink-tertiary">
                  {t("mill.operations.lossNoLocationNote")}
                </p>
              </div>
            </div>
          </div>

          {/* Section 3: Live Conservation Check Widget */}
          <div
            className={`p-5 rounded-2xl border flex items-center justify-between flex-wrap gap-4 shadow-xs transition-colors ${
              isBalanceValid
                ? "bg-functional-balanced-bg border-functional-balanced-border/40 text-accent-primary"
                : "bg-functional-rejected-bg border-functional-rejected-border text-accent-danger"
            }`}
          >
            <div className="flex items-center gap-3.5">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isBalanceValid
                    ? "bg-accent-primary/10 text-accent-primary"
                    : "bg-accent-danger/10 text-accent-danger"
                }`}
              >
                <Scales size={22} weight="bold" />
              </div>
              <div>
                <h4 className="font-display font-bold text-sm">
                  {hasNegativeMass
                    ? t(
                        "mill.operations.negativeMassError",
                        "Khối lượng đầu vào, từng đầu ra và hao hụt khai báo không được nhỏ hơn 0.",
                      )
                    : balanceResult.isBalanced
                      ? t(
                          "mill.operations.balancePassed",
                          "Đạt điều kiện cân bằng khối lượng",
                        )
                      : t(
                          "mill.operations.balanceFailed",
                          "Không đạt cân bằng — Bút toán sẽ bị từ chối",
                        )}
                </h4>
                <div className="flex items-center gap-2.5 text-xs mt-0.5 opacity-90 font-mono">
                  <span>
                    {t("mill.operations.inMass", "Vào:")}{" "}
                    <MassValue value={inputMassKg} decimals={3} />
                  </span>
                  <span>=</span>
                  <span>
                    {t("mill.operations.outPlusLoss", "Ra + Hao:")}{" "}
                    <MassValue
                      value={totalOut.plus(effectiveLoss)}
                      decimals={3}
                    />
                  </span>
                  <span>
                    ({t("mill.operations.variance", "Lệch:")}{" "}
                    <MassValue value={balanceResult.varianceKg} decimals={3} />)
                  </span>
                </div>
              </div>
            </div>

            <div className="text-left text-xs">
              <span className="block text-ink-tertiary font-sans text-xs">
                {t(
                  "mill.operations.allowedToleranceLabel",
                  "Dung sai cho phép:",
                )}
              </span>
              {policy ? (
                <MassValue
                  value={balanceResult.allowedKg}
                  decimals={3}
                  className="font-bold text-ink-primary font-mono text-sm"
                />
              ) : (
                "—"
              )}
            </div>
          </div>

          {/* Validation & Permission Notices (UI-06) */}
          {(!canWrite || missingPolicy || isFreshPaddyForMilling) && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-functional-stale-bg border border-functional-stale-border/40 text-accent-warning text-xs space-y-1.5"
            >
              {!canWrite && (
                <p>
                  {isEnglish
                    ? "Read-only mode: recording operations requires MILL_OPERATOR role with ledger write permission (conversions.write). Contact an administrator if you need write access."
                    : "Chế độ chỉ xem: thao tác ghi sổ công đoạn chỉ dành cho vai trò Vận hành nhà máy (MILL_OPERATOR) có quyền ghi sổ cái (conversions.write)."}
                </p>
              )}
              {isFreshPaddyForMilling && (
                <p>
                  {isEnglish
                    ? "Selected input lot is fresh paddy. Switch stage to DRYING first or select a dried paddy lot for MILLING."
                    : "Lô đầu vào đang chọn là lúa tươi. Hãy chuyển sang công đoạn Sấy khô hoặc chọn lô đã sấy trước khi Xay xát."}
                </p>
              )}
              {missingPolicy && (
                <p>
                  {isEnglish
                    ? "No active mass-balance policy is configured for this facility and stage. Ask Mill Admin to add a policy before submitting."
                    : "Chưa có chính sách dung sai cho công đoạn và cơ sở này. Hãy liên hệ Quản trị nhà máy thiết lập chính sách trước khi ghi sổ."}
                </p>
              )}
            </div>
          )}

          {/* Submit Actions */}
          <div className="flex items-center justify-between gap-3 pt-2">
            <span className="text-xs text-ink-tertiary flex items-center gap-1.5">
              <FloppyDisk size={15} />
              {t(
                "mill.operations.autosaveNote",
                "Bản nháp tự động lưu trên trình duyệt",
              )}
            </span>

            <button
              type="submit"
              disabled={
                !canWrite ||
                isSubmitting ||
                loadingLots ||
                stageEligibleLots.length === 0 ||
                missingPolicy ||
                isFreshPaddyForMilling
              }
              title={
                !canWrite
                  ? isEnglish
                    ? "Requires MILL_OPERATOR write permission"
                    : "Cần quyền ghi sổ cái của MILL_OPERATOR"
                  : isFreshPaddyForMilling
                    ? isEnglish
                      ? "Fresh paddy cannot enter milling"
                      : "Không thể xay trực tiếp lúa tươi"
                    : missingPolicy
                      ? isEnglish
                        ? "Missing active policy for this stage"
                        : "Thiếu chính sách dung sai cho công đoạn này"
                      : undefined
              }
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-accent-primary text-white font-semibold text-xs hover:bg-accent-primary-dim transition-all shadow-xs disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <ArrowsClockwise size={15} className="animate-spin" />
                  <span>
                    {t("mill.operations.submitting", "Đang ghi vào sổ cái...")}
                  </span>
                </>
              ) : (
                <>
                  <span>
                    {t(
                      "mill.operations.submitButton",
                      "Kiểm tra & Ghi vào sổ cái",
                    )}
                  </span>
                  <ArrowRight size={15} weight="bold" />
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
