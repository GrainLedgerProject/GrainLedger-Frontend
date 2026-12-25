import type { ApiPage, PageQuery } from "./query";
import { apiFetch, apiFetchResource } from "./client";
import { withApiQuery } from "./query";

export interface ExportOrderQuery extends PageQuery {
  q?: string;
  marketId?: string;
  commodityId?: string;
  from?: string;
  to?: string;
  sortBy?: "createdAt" | "code" | "shippingFrom";
  sortDirection?: "asc" | "desc";
}

export const exportEndpoints = {
  getAvailability: () => apiFetch<unknown>("/api/export-availability"),
  getOrders: (query?: ExportOrderQuery) =>
    apiFetch<ApiPage<ExportOrderSummary>>(
      withApiQuery("/api/export-orders", query),
    ),
  createOrder: (body: CreateExportOrderRequest) =>
    apiFetch<ExportOrderDetail>("/api/export-orders", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  getOrderResource: (id: string) => apiFetchResource<ExportOrderDetail>(`/api/export-orders/${encodeURIComponent(id)}`),
  getOrder: (id: string) =>
    apiFetch<ExportOrderDetail>(`/api/export-orders/${encodeURIComponent(id)}`),
  updateOrder: (id: string, body: UpdateExportOrderRequest, etag: string) =>
    apiFetch<ExportOrderDetail>(`/api/export-orders/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "If-Match": etag },
      body: JSON.stringify(body),
    }),
  getSpecifications: (id: string, query?: PageQuery) =>
    apiFetch<ApiPage<ExportSpecificationDto>>(
      withApiQuery(
        `/api/export-orders/${encodeURIComponent(id)}/specifications`,
        query,
      ),
    ),
  addSpecifications: (id: string, body: AddExportSpecificationRequest, etag: string) =>
    apiFetch<ExportOrderDetail>(
      `/api/export-orders/${encodeURIComponent(id)}/specifications`,
      { method: "POST", headers: { "If-Match": etag }, body: JSON.stringify(body) },
    ),
  getContainers: (id: string, query?: PageQuery) =>
    apiFetch<ApiPage<ExportContainerDto>>(
      withApiQuery(
        `/api/export-orders/${encodeURIComponent(id)}/containers`,
        query,
      ),
    ),
  addContainers: (id: string, body: AddExportContainersRequest, etag: string) =>
    apiFetch<unknown>(
      `/api/export-orders/${encodeURIComponent(id)}/containers`,
      { method: "POST", headers: { "If-Match": etag }, body: JSON.stringify(body) },
    ),
  getOrderHistory: (id: string, query?: PageQuery) =>
    apiFetch<ApiPage<ExportOrderEvent>>(withApiQuery(`/api/export-orders/${encodeURIComponent(id)}/history`, query)),
  getContainer: (id: string) =>
    apiFetch<ExportContainerDto>(`/api/export-containers/${encodeURIComponent(id)}`),
  getContainerResource: (id: string) => apiFetchResource<ExportContainerDto>(`/api/export-containers/${encodeURIComponent(id)}`),
  updateContainer: (id: string, body: UpdateExportContainerRequest, etag: string) =>
    apiFetch<ExportContainerDto>(`/api/export-containers/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "If-Match": etag },
      body: JSON.stringify(body),
    }),
  getPlanningContext: (id: string) =>
    apiFetch<BlendPlanningContext>(
      `/api/export-containers/${encodeURIComponent(id)}/planning-context`,
    ),
  getStockPreview: (id: string, query: ExportStockPreviewQuery) =>
    apiFetch<ExportStockPreviewDto>(
      withApiQuery(
        `/api/export-containers/${encodeURIComponent(id)}/stock-preview`,
        query,
      ),
    ),
  getInventoryScope: (id: string, query: ExportInventoryScopeQuery) =>
    apiFetch<ExportInventoryScopeDto>(
      withApiQuery(
        `/api/export-containers/${encodeURIComponent(id)}/inventory-scope`,
        query,
      ),
    ),
  getCandidates: (id: string, query: CandidateQuery) =>
    apiFetch<CandidatePage>(
      withApiQuery(
        `/api/export-containers/${encodeURIComponent(id)}/candidates`,
        query,
      ),
    ),
  getCandidateLineage: (
    id: string,
    lotId: string,
    query: CandidateLineageQuery,
  ) =>
    apiFetch<CandidateLineage>(
      withApiQuery(
        `/api/export-containers/${encodeURIComponent(id)}/candidates/${encodeURIComponent(lotId)}/lineage`,
        query,
      ),
    ),
  getCandidateResiduePreview: (
    id: string,
    lotId: string,
    query: CandidateResidueQuery,
  ) =>
    apiFetch<CandidateResiduePreviewResponse>(
      withApiQuery(
        `/api/export-containers/${encodeURIComponent(id)}/candidates/${encodeURIComponent(lotId)}/residue-preview`,
        query,
      ),
    ),
};

export interface AddExportContainersRequest {
  operationId: string;
  containers: null | Array<ExportContainerInput>;
}

export interface AddExportSpecificationRequest {
  operationId: string;
  limits: null | Array<ExportLimitInput>;
  requiredRiceVarietyId?: null | string;
}

export interface CreateExportOrderRequest {
  operationId: string;
  marketId: string;
  commodityId: string;
  requiredMass: null | string;
  unit: null | string;
  shippingFrom: string;
  shippingTo: string;
  limits: null | Array<ExportLimitInput>;
  containers: null | Array<ExportContainerInput>;
  requiredRiceVarietyId?: null | string;
}

export interface ExportContainerInput {
  targetMass: null | string;
  unit: null | string;
}

export interface ExportLimitInput {
  attributeId: string;
  minValue: null | string;
  maxValue: null | string;
}

export interface UpdateExportContainerRequest {
  operationId: string;
  targetMass: null | string;
  unit: null | string;
}

export interface UpdateExportOrderRequest {
  operationId: string;
  marketId: string;
  commodityId: string;
  requiredMass: null | string;
  unit: null | string;
  shippingFrom: string;
  shippingTo: string;
}

export interface ExportOrderSummary {
  id: string;
  code: string;
  marketId: string;
  commodityId: string;
  requiredMassKg: string;
  shippingFrom: string;
  shippingTo: string;
  createdAt: string;
  version: number;
}

export interface ExportContainerDto {
  id: string;
  orderId: string;
  internalCode: string;
  targetMassKg: string;
  originalMass: string;
  originalUnit: string;
  status: string;
  version: number;
}

export interface CandidateQuery extends PageQuery {
  facilityId: string;
  includeExcluded?: boolean;
  productMatchOnly?: boolean;
  scopeRevision?: string;
  planId?: string;
}

export interface CandidateLineageQuery {
  facilityId: string;
  locationId: string;
  candidateRevision?: string;
}

export interface CandidateResidueQuery extends CandidateLineageQuery {
  candidateRevision: string;
  substanceIds: string;
}

export interface ExportStockPreviewQuery extends PageQuery {
  facilityId: string;
}

export interface ExportInventoryScopeQuery {
  facilityId: string;
}

export interface ExportStockPositionDto {
  locationId: string;
  facilityId: string;
  onHandKg: string;
  availableKg: string;
}

export interface ExportStockLotDto {
  lotId: string;
  lotCode: string;
  stage: string;
  productIdentity: string;
  ledgerCommodityId: string;
  restrictions: string[];
  positions: ExportStockPositionDto[];
}

export interface ExportStockPreviewDto extends ApiPage<ExportStockLotDto> {
  containerId: string;
  facilityId: string;
}

export interface ExportInventoryScopeDto {
  containerId: string;
  facilityId: string;
  totalLots: number;
  availableMassKg: string;
  restrictedLots: number;
  revisioned: boolean;
  complianceQualified: boolean;
}

export interface ExportSpecificationDto {
  versionNo: number;
  recordedAt: string;
  limits: (ExportLimitInput & { attributeName?: string; attributeCode?: string; unit?: string })[];
  requiredRiceVarietyId?: string | null;
  requiredRiceVarietyName?: string | null;
}

export interface ExportOrderDetail extends Omit<ExportOrderSummary, "createdAt"> {
  originalMass?: string;
  originalUnit?: string;
  limits: (ExportLimitInput & { attributeName?: string; attributeCode?: string; unit?: string })[];
  allocatedMassKg: string;
  remainingMassKg: string;
  completedMassKg?: string;
  fulfillmentStatus?: "COMPLETE" | "IN_PROGRESS" | string;
  specificationVersion: number;
  canEdit: boolean;
  requiredRiceVarietyId?: string | null;
  requiredRiceVarietyName?: string | null;
}

export interface ExportOrderEvent {
  action: string;
  actorName: string;
  recordedAt: string;
  snapshot: string;
}
export interface BlendPlanningContext {
  containerId?: string;
  orderVersion: number;
  containerVersion: number;
  storageReady?: boolean;
  canCreateDraft: boolean;
  candidateReadReady?: boolean;
  compatibilityReadReady?: boolean;
  canPropose?: boolean;
  allowedTargetProducts: string[];
  missingDependencies: { code: string; description: string }[];
  quantityStepKg?: string;
}
export interface StockCandidate {
  lotId: string;
  lotCode: string;
  locationId: string;
  locationName: string;
  ledgerCommodityId?: string;
  catalogCommodityId?: string;
  catalogCommodityCode?: string | null;
  stage?: string;
  onHandKg?: string;
  availableKg: string;
  stockKind: string;
  isCurrentPool?: boolean;
  custodyDerived?: boolean;
  poolRevision?: string | null;
  sourceCount?: number;
  lineageComplete?: boolean;
  productIdentity: string;
  productCompatibility?: string;
  riceVarietyId?: string | null;
  riceVariety?: string | null;
  varietyStatus?: string;
  varietyCompatible?: boolean;
  varietyExclusion?: string | null;
  inventoryEligible: boolean;
  candidateRevision: string;
  restrictions: string[];
  reasons: string[];
  complianceStatus?: string;
}

export interface CandidateLineage {
  positionAttributionStatus: string;
  composition: { ledgerSourceLotId: string; captureSourceLotId: string | null; lotAttributedKg: string }[];
  lineage: {
    complete: boolean;
    nodes: { lotId: string; lotCode?: string; code?: string; stage?: string }[];
    edges: { inputLotId: string; outputLotId: string; inputConsumedKg?: string; quantityKg?: string }[];
    operations: { id: string; kind: string; occurredAt: string }[];
    reasons: string[];
  };
}

export interface CandidateResiduePreviewResult {
  substanceId: string;
  status: string;
  lower?: string | null;
  upper?: string | null;
  unit?: string | null;
  profileCode?: string | null;
  productStage?: string | null;
  productIdentity?: string | null;
  reasons?: string[];
}

export interface CandidateResiduePreviewResponse {
  id: string;
  lotId: string;
  locationId: string;
  candidateRevision: string;
  assessmentStatus: string;
  residue?: {
    lotId?: string;
    snapshotAt?: string;
    results?: CandidateResiduePreviewResult[];
  } | null;
}

export interface CandidatePageSummary {
  inventoryEligibleCount: number;
  inventoryEligibleMassKg: string;
  directProductAvailableMassKg: string | null;
  excludedCount: number;
  inventoryShortfallKg: string;
}

export interface CandidatePage extends ApiPage<StockCandidate> {
  scopeRevision: string;
  summary?: CandidatePageSummary;
  requiredRiceVarietyId?: string | null;
  requiredRiceVarietyName?: string | null;
}
