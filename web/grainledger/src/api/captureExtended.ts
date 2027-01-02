import { apiFetch } from "./client";
import { withApiQuery, type PageQuery } from "./query";

// --- Pesticide Products (3 endpoints) ---
export interface PesticideIngredientInput {
  substanceId: string;
  concentration: number;
  concentrationUnit: "G/L" | "G/KG" | "MG/L" | "MG/KG" | "%";
}

export interface PesticideUseInput {
  targetPest: string;
  maxAmountPerHa: number;
  productUnit: "L" | "KG";
  phiDays?: number | null;
  phiSimulated: boolean;
}

export interface PesticideProductInput {
  marketId: string;
  name: string;
  category: string;
  sourceReference: string;
  ingredients: PesticideIngredientInput[];
  uses: PesticideUseInput[];
  isArchived?: boolean;
  expectedVersion?: number | null;
}

export interface PesticideProductDto {
  id: string;
  companyId: string;
  marketId: string;
  name: string;
  category: string;
  sourceReference: string;
  status: string;
  isArchived: boolean;
  version: number;
  ingredients: Array<{
    substanceId: string;
    substanceName?: string | null;
    concentration: number;
    concentrationUnit: string;
  }>;
  uses: Array<{
    targetPest: string;
    maxAmountPerHa: number;
    productUnit: string;
    phiDays?: number | null;
    phiSimulated: boolean;
  }>;
}

export const pesticideProductEndpoints = {
  list: (query?: {
    companyId?: string;
    marketId?: string;
    q?: string;
    includeArchived?: boolean;
  }) =>
    apiFetch<{ items: PesticideProductDto[]; hasMore: boolean }>(
      withApiQuery("/api/pesticide-products", query),
    ),
  create: (body: PesticideProductInput) =>
    apiFetch<{ id: string; version: number }>("/api/pesticide-products", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  update: (id: string, body: PesticideProductInput) =>
    apiFetch<{ id: string; version: number }>(
      `/api/pesticide-products/${encodeURIComponent(id)}`,
      {
        method: "PUT",
        body: JSON.stringify(body),
      },
    ),
};

// --- Preharvest Screening (7 endpoints) ---
export interface PreharvestPolicyDto {
  requireReviewForProcurement: boolean;
  version: number;
  updatedAt?: string | null;
}

export interface PreharvestPolicyRequest {
  requireReviewForProcurement: boolean;
  expectedVersion: number;
}

export interface PreharvestReviewRequest {
  plotSeasonId: string;
  marketId: string;
  harvestOn: string;
  evidenceRef?: string | null;
  reason?: string | null;
  harvestDateSource?: string | null;
}

export interface PreharvestQuickCheckRequest {
  plotSeasonId: string;
  harvestOn?: string;
  reason?: string;
  evidenceRef?: string;
}

export interface PreharvestReviewDto {
  id: string;
  plotSeasonId: string;
  marketId: string;
  harvestOn: string;
  status: string;
  recordedStatus: string;
  sprayCount: number;
  pendingFarmerSubmissionCount: number;
  evidenceRef: string;
  reason: string;
  reviewedAt: string;
  reviewedBy: string;
  incompleteSprayItemCount: number;
  noSpraysConfirmed: boolean;
  findings: string[];
  harvestDateSource?: string | null;
}

export interface PreharvestUseRuleRequest {
  marketId: string;
  substanceId: string;
  productName: string;
  productUnit: "L" | "ML" | "KG" | "G";
  maxAmountPerHa: number;
  minimumDaysBeforeHarvest: number;
  decision: "ALLOWED" | "PROHIBITED";
  sourceReference: string;
  effectiveFrom: string;
  effectiveTo: string;
}

export interface PreharvestUseRuleDto extends PreharvestUseRuleRequest {
  id: string;
  companyId: string;
  reviewedBy: string;
  reviewedAt: string;
}

export const preharvestEndpoints = {
  getPolicy: (signal?: AbortSignal) => apiFetch<PreharvestPolicyDto>("/api/preharvest/policy", signal && { signal }),
  updatePolicy: (body: PreharvestPolicyRequest) =>
    apiFetch<PreharvestPolicyDto>("/api/preharvest/policy", {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  getReviews: (plotSeasonId: string) =>
    apiFetch<{ items: PreharvestReviewDto[] }>(
      withApiQuery("/api/preharvest/reviews", { plotSeasonId }),
    ),
  createReview: (body: PreharvestReviewRequest) =>
    apiFetch<PreharvestReviewDto>("/api/preharvest/reviews", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  quickCheck: (body: PreharvestQuickCheckRequest, signal?: AbortSignal) =>
    apiFetch<PreharvestReviewDto | { status: string; findings: string[] }>(
      "/api/preharvest/quick-check",
      {
        signal,
        method: "POST",
        body: JSON.stringify(body),
      },
    ),
  getUseRules: (query?: { marketId?: string }) =>
    apiFetch<{ items: PreharvestUseRuleDto[] }>(
      withApiQuery("/api/preharvest/use-rules", query),
    ),
  addUseRule: (body: PreharvestUseRuleRequest) =>
    apiFetch<PreharvestUseRuleDto>("/api/preharvest/use-rules", {
      method: "POST",
      body: JSON.stringify(body),
    }),
};

// --- Procurement Costs (5 endpoints) ---
export type ProcurementCostCategory =
  | "PURCHASE"
  | "TRANSPORT"
  | "HANDLING"
  | "OTHER";

export interface ProcurementCostInput {
  entityId: string;
  category: ProcurementCostCategory;
  procurementItemId?: string | null;
  currency: "VND";
  unitPricePerKg?: string | null;
  amount?: string | null;
  occurredOn: string;
  description?: string | null;
  evidenceRef?: string | null;
}

export interface ProcurementCostRevisionInput {
  expectedVersion: number;
  currency: "VND";
  unitPricePerKg?: string | null;
  amount?: string | null;
  occurredOn: string;
  description?: string | null;
  evidenceRef?: string | null;
  reason: string;
}

export interface ProcurementCostVoidInput {
  expectedVersion: number;
  reason: string;
}

export interface CreateProcurementCostRequest {
  deviceId: string;
  clientOperationId: string;
  capturedAt: string;
  payloadSchemaVersion: 1;
  payload: ProcurementCostInput;
}

export interface ReviseProcurementCostRequest {
  deviceId: string;
  clientOperationId: string;
  capturedAt: string;
  payloadSchemaVersion: 1;
  payload: ProcurementCostRevisionInput;
}

export interface VoidProcurementCostRequest {
  deviceId: string;
  clientOperationId: string;
  capturedAt: string;
  payloadSchemaVersion: 1;
  payload: ProcurementCostVoidInput;
}

export interface ProcurementCostDto {
  id: string;
  procurementId: string;
  procurementItemId?: string | null;
  category: ProcurementCostCategory | string;
  status: "ACTIVE" | "VOID" | string;
  version: number;
  action: string;
  currency: string;
  quantityBasisKg?: string | null;
  unitPricePerKg?: string | null;
  amount: string;
  occurredOn: string;
  description?: string | null;
  evidenceRef?: string | null;
  reason?: string | null;
  recordedBy: string;
  recordedAt: string;
}

export interface ProcurementCostsResponse {
  procurementId: string;
  currency: string;
  items: ProcurementCostDto[];
  page: number;
  pageSize: number;
  totalCount: number;
  hasMore: boolean;
  purchaseTotal: string;
  additionalTotal: string;
  recordedTotal: string;
  purchaseLineCount: number;
  totalLineCount: number;
  completeness: "NOT_RECORDED" | "COMPLETE" | "PARTIAL" | string;
}

export interface ProcurementCostHistoryResponse {
  id: string;
  items: ProcurementCostDto[];
  page: number;
  pageSize: number;
  totalCount: number;
  hasMore: boolean;
}

export const procurementCostEndpoints = {
  list: (procurementId: string, query?: PageQuery) =>
    apiFetch<ProcurementCostsResponse>(
      withApiQuery(
        `/api/procurements/${encodeURIComponent(procurementId)}/costs`,
        query,
      ),
    ),
  getHistory: (procurementId: string, costId: string, query?: PageQuery) =>
    apiFetch<ProcurementCostHistoryResponse>(
      withApiQuery(
        `/api/procurements/${encodeURIComponent(procurementId)}/costs/${encodeURIComponent(costId)}/history`,
        query,
      ),
    ),
  create: (procurementId: string, body: CreateProcurementCostRequest) =>
    apiFetch<ProcurementCostDto>(
      `/api/procurements/${encodeURIComponent(procurementId)}/costs`,
      {
        method: "POST",
        body: JSON.stringify(body),
      },
    ),
  revise: (
    procurementId: string,
    costId: string,
    body: ReviseProcurementCostRequest,
  ) =>
    apiFetch<ProcurementCostDto>(
      `/api/procurements/${encodeURIComponent(procurementId)}/costs/${encodeURIComponent(costId)}/revisions`,
      {
        method: "POST",
        body: JSON.stringify(body),
      },
    ),
  voidCost: (
    procurementId: string,
    costId: string,
    body: VoidProcurementCostRequest,
  ) =>
    apiFetch<ProcurementCostDto>(
      `/api/procurements/${encodeURIComponent(procurementId)}/costs/${encodeURIComponent(costId)}/void`,
      {
        method: "POST",
        body: JSON.stringify(body),
      },
    ),
};

// --- Crop Calendar (3 endpoints) ---
export interface CropCalendarOverviewItem {
  scheduleDate?: string | null;
  scheduleStatus?: string;
  plotSeasonId: string;
  seasonId?: string;
  plotCode: string;
  farmerCode: string;
  farmerName: string;
  seasonName: string;
  startsOn: string;
  endsOn: string;
  sownOn?: string | null;
  plannedHarvestOn?: string | null;
  reportedHarvestOn?: string | null;
  plannedProcurementOn?: string | null;
  lastSprayOn?: string | null;
  sprayCount: number;
  purchasedOn?: string | null;
  procurementCount: number;
  recordedReviewStatus?: string | null;
  status: string;
  attention?: string | null;
}

export interface CropCalendarOverviewResponse {
  items: CropCalendarOverviewItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  hasMore: boolean;
  from: string | null;
  to: string | null;
}

export interface CropMilestoneInput {
  kind: "SOWN" | "PLANNED_HARVEST" | "HARVEST_REPORTED" | "PLANNED_PROCUREMENT";
  date: string;
  expectedRevision: number;
  evidenceRef?: string | null;
}

export interface CropMilestoneView {
  kind: string;
  date: string;
  revision: number;
  evidenceRef?: string | null;
  recordedBy: string;
  recordedAt: string;
}

export interface CalendarSprayProduct {
  name: string;
  appliedAmount?: number | null;
  appliedUnit?: string | null;
  activeSubstances: string[];
  phiDays?: number | null;
  phiSimulated?: boolean;
  earliestHarvestOn?: string | null;
  phiNote?: string | null;
}

export interface CropCalendarEvent {
  kind: string;
  date: string;
  label: string;
  source: string;
  reference?: string | null;
  treatedAreaHa?: number | null;
  sprayProducts?: CalendarSprayProduct[] | null;
  sourceId?: string | null;
}

export interface SeasonCalendarEvent {
  plotSeasonId: string;
  kind: string;
  date: string;
  sourceId: string;
  productName?: string | null;
}

export interface SeasonCalendarMonthDto {
  seasonId: string;
  seasonName: string;
  monthStart: string;
  startsOn?: string;
  endsOn?: string;
  canRecordFarmerDates?: boolean;
  canRecordCropDates?: boolean;
  canPlanProcurement: boolean;
  plots: Array<{
    plotSeasonId: string;
    plotCode: string;
    farmerCode: string;
    farmerName: string;
  }>;
  events: SeasonCalendarEvent[];
}

export interface FarmerCalendarSeasonDto {
  id: string;
  name: string;
  startsOn: string;
  endsOn: string;
  companyName: string;
}

export interface PlotSeasonCalendarDto {
  plotSeasonId: string;
  plotCode: string;
  seasonName: string;
  farmerCode: string;
  companyId: string;
  status: string;
  canRecordFarmerDates: boolean;
  canRecordCropDates?: boolean;
  canPlanProcurement: boolean;
  startsOn?: string;
  endsOn?: string;
  milestones: CropMilestoneView[];
  events: CropCalendarEvent[];
  warnings: string[];
}

export const cropCalendarEndpoints = {
  getFarmerSeasons: (signal?: AbortSignal) =>
    apiFetch<{ items: FarmerCalendarSeasonDto[] }>(
      "/api/crop-calendar/farmer/seasons",
      signal && { signal },
    ),
  getSeasonMonth: (seasonId: string, monthStart: string, signal?: AbortSignal, wholeSeason = false) =>
    apiFetch<SeasonCalendarMonthDto>(
      withApiQuery(`/api/crop-calendar/seasons/${encodeURIComponent(seasonId)}/month`, {
        monthStart,
        wholeSeason: wholeSeason || undefined,
      }),
      signal && { signal },
    ),
  getOverview: (query?: {
    from?: string;
    to?: string;
    q?: string;
    bySeason?: boolean;
    excludePurchased?: boolean;
    seasonId?: string;
    page?: number;
    pageSize?: number;
  }) =>
    apiFetch<CropCalendarOverviewResponse>(
      withApiQuery("/api/crop-calendar/overview", query),
    ),
  getPlotSeasonCalendar: (plotSeasonId: string, signal?: AbortSignal) =>
    apiFetch<PlotSeasonCalendarDto>(
      `/api/crop-calendar/plot-seasons/${encodeURIComponent(plotSeasonId)}`,
      signal && { signal },
    ),
  recordMilestone: (plotSeasonId: string, body: CropMilestoneInput) =>
    apiFetch<CropMilestoneView>(
      `/api/crop-calendar/plot-seasons/${encodeURIComponent(plotSeasonId)}/milestones`,
      {
        method: "POST",
        body: JSON.stringify(body),
      },
    ),
};

// --- Plot Season Context & Spray Advisory (2 endpoints) ---
export interface CaptureMarketReference {
  id: string;
  code: string;
  name: string;
}

export interface SprayAdvisoryResponse {
  plotSeasonId: string;
  targetMarket?: CaptureMarketReference | null;
  commitmentNote?: string | null;
  advisoryKind: string;
  evaluatedAt: string;
  commodity?: CaptureMarketReference | null;
  status: string;
  mrlVersion?: {
    id: string;
    versionNo: number;
    effectiveFrom?: string | null;
    effectiveTo?: string | null;
    sourceRef?: string | null;
  } | null;
  items: Array<{
    substanceId: string;
    limitValue?: string | null;
    unit?: string | null;
    status: string;
  }>;
}

export const plotSeasonContextEndpoints = {
  getMarketOptions: () =>
    apiFetch<{ items: CaptureMarketReference[] }>(
      "/api/plot-seasons/market-options",
    ),
  previewSprayAdvisory: (
    plotSeasonId: string,
    body: { substanceIds: string[] },
  ) =>
    apiFetch<SprayAdvisoryResponse>(
      `/api/plot-seasons/${encodeURIComponent(plotSeasonId)}/spray-advisory-preview`,
      {
        method: "POST",
        body: JSON.stringify(body),
      },
    ),
};
