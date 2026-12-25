import { apiFetch } from "./client";
import { withApiQuery } from "./query";

/**
 * Endpoints for the 4-layer composable residue policy packs (Schema 3),
 * controlled analytical methods, evidence selection, and F12 residue risk reads.
 */
export const residueEndpoints = {
  // Layer 2a: Controlled Analytical Methods
  getAnalyticalMethods: (query?: { activeOnly?: boolean }) =>
    apiFetch<{ items: AnalyticalMethod[] }>(
      withApiQuery("/api/analytical-methods", query),
    ),
  createAnalyticalMethod: (body: CreateAnalyticalMethodRequest) =>
    apiFetch<AnalyticalMethod>("/api/analytical-methods", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  setAnalyticalMethodStatus: (
    id: string,
    body: SetAnalyticalMethodStatusRequest,
  ) =>
    apiFetch<AnalyticalMethod>(
      `/api/analytical-methods/${encodeURIComponent(id)}/status`,
      {
        method: "PATCH",
        body: JSON.stringify(body),
      },
    ),

  // Layer 2b: Analytical Method Interpretation Policies
  getMethodPolicies: (query?: { companyId?: string; methodId?: string }) =>
    apiFetch<{ items: ResidueMethodPolicyVersion[] }>(
      withApiQuery("/api/residue-method-policies", query),
    ),
  getMethodPolicy: (id: string) =>
    apiFetch<ResidueMethodPolicyVersion>(
      `/api/residue-method-policies/${encodeURIComponent(id)}`,
    ),
  createMethodPolicy: (body: ResidueMethodPolicyVersion) =>
    apiFetch<ResidueMethodPolicyVersion>("/api/residue-method-policies", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  // Layer 1: Mass-Conservation Defaults
  getMassDefaults: (query?: { companyId?: string; commodityId?: string }) =>
    apiFetch<{ items: ResidueMassDefaultVersion[] }>(
      withApiQuery("/api/residue-mass-defaults", query),
    ),
  getMassDefault: (id: string) =>
    apiFetch<ResidueMassDefaultVersion>(
      `/api/residue-mass-defaults/${encodeURIComponent(id)}`,
    ),
  createMassDefault: (body: ResidueMassDefaultVersion) =>
    apiFetch<ResidueMassDefaultVersion>("/api/residue-mass-defaults", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  // Layer 3: Substance Processing Factors (System & Company Override)
  getSubstanceFactors: (query?: {
    companyId?: string;
    commodityId?: string;
    substanceId?: string;
  }) =>
    apiFetch<{ items: ResidueSubstanceFactorVersion[] }>(
      withApiQuery("/api/residue-substance-factors", query),
    ),
  getSubstanceFactor: (id: string) =>
    apiFetch<ResidueSubstanceFactorVersion>(
      `/api/residue-substance-factors/${encodeURIComponent(id)}`,
    ),
  createSubstanceFactor: (body: ResidueSubstanceFactorVersion) =>
    apiFetch<ResidueSubstanceFactorVersion>("/api/residue-substance-factors", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  // Layer 4a: Commodity Policy Packs
  getPacks: (query?: {
    companyId?: string;
    commodityId?: string;
    code?: string;
  }) =>
    apiFetch<{ items: ResiduePackDetail[] }>(
      withApiQuery("/api/residue-packs", query),
    ),
  getPack: (id: string) =>
    apiFetch<ResiduePackDetail>(
      `/api/residue-packs/${encodeURIComponent(id)}`,
    ),
  createPack: (body: ResiduePackVersion) =>
    apiFetch<ResiduePackDetail>("/api/residue-packs", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  // Layer 4b: Company Pack Adoptions
  getPackAdoptions: (query?: { companyId?: string }) =>
    apiFetch<{ items: ResiduePackAdoptionDetail[] }>(
      withApiQuery("/api/residue-pack-adoptions", query),
    ),
  getPackAdoption: (id: string) =>
    apiFetch<ResiduePackAdoptionDetail>(
      `/api/residue-pack-adoptions/${encodeURIComponent(id)}`,
    ),
  adoptPack: (body: ResiduePackAdoptionVersion) =>
    apiFetch<ResiduePackAdoptionDetail>("/api/residue-pack-adoptions", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  // Schema-3 Evidence: Source Groups & Report Selections
  getSourceGroups: () =>
    apiFetch<{ items: ResidueSourceGroupVersion[] }>(
      "/api/residue-source-groups",
    ),
  createSourceGroup: (body: ResidueSourceGroupVersion) =>
    apiFetch<ResidueSourceGroupVersion>("/api/residue-source-groups", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  getSourceGroup: (id: string) =>
    apiFetch<ResidueSourceGroupVersion>(
      `/api/residue-source-groups/${encodeURIComponent(id)}`,
    ),
  getReportSelections: () =>
    apiFetch<{ items: ResidueReportSelectionRecord[] }>(
      "/api/residue-report-selections",
    ),
  createReportSelection: (request: ResidueReportSelection) =>
    apiFetch<ResidueReportSelectionRecord>("/api/residue-report-selections", {
      method: "POST",
      body: JSON.stringify(request),
    }),
  getReportSelection: (id: string) =>
    apiFetch<ResidueReportSelectionRecord>(
      `/api/residue-report-selections/${encodeURIComponent(id)}`,
    ),
  previewReportSelection: (request: ResidueReportSelection) =>
    apiFetch<{
      lower: string | null;
      upper: string | null;
      unit: string | null;
      reasons: string[];
    }>("/api/residue-report-selections/preview", {
      method: "POST",
      body: JSON.stringify(request),
    }),
  previewLabReportReview: (
    reportId: string,
    request: ResidueReportReviewRequest,
  ) =>
    apiFetch<ResidueReportReview>(
      `/api/lab-reports/${encodeURIComponent(reportId)}/residue-review/preview`,
      { method: "POST", body: JSON.stringify(request) },
    ),
  confirmLabReportReview: (
    reportId: string,
    request: ResidueReportReviewRequest,
  ) =>
    apiFetch<ResidueReportReview>(
      `/api/lab-reports/${encodeURIComponent(reportId)}/residue-review/confirm`,
      { method: "POST", body: JSON.stringify(request) },
    ),

  // F12 Residue Change & Risk History
  getResidueChange: (changeId: string) =>
    apiFetch<ResidueChangeDetail>(
      `/api/residue-changes/${encodeURIComponent(changeId)}`,
    ),
  getResidueChangeTargets: (
    changeId: string,
    query?: ResidueChangeTargetQuery,
  ) =>
    apiFetch<ResidueRiskPage<ResidueChangeTarget>>(
      withApiQuery(
        `/api/residue-changes/${encodeURIComponent(changeId)}/targets`,
        query,
      ),
    ),
  getResidueRiskEvents: (query?: ResidueRiskQuery) =>
    apiFetch<ResidueRiskPage<ResidueRiskEvent>>(
      withApiQuery("/api/residue-risk-events", query),
    ),
  getResidueRiskEvent: (eventId: string) =>
    apiFetch<ResidueRiskEvent>(
      `/api/residue-risk-events/${encodeURIComponent(eventId)}`,
    ),
};

export type ResidueProcessKind =
  | "DRYING"
  | "MILLING"
  | "BLENDING"
  | "BAGGING"
  | "MERGE"
  | "CUSTODY_INGRESS"
  | "CUSTODY_WITHDRAW";

export type ResidueFactorSemantics =
  | "STEP_CONCENTRATION"
  | "CUMULATIVE_CONCENTRATION";

export type ResidueNumericInterpretationKind =
  | "NUMERIC_ABSOLUTE_UNCERTAINTY"
  | "NUMERIC_RELATIVE_UNCERTAINTY";

export type ResidueNdThresholdKind = "REPORTING_THRESHOLD" | "LOD" | "LOQ";

export interface ResidueProcessStep {
  id: string;
  process: ResidueProcessKind;
  inputStage: string;
  outputStage: string;
  outputFraction: string;
  conditions: string;
  factorLower: string;
  factorUpper: string;
  factorSemantics: ResidueFactorSemantics;
  anchorStage: string | null;
  homogeneousMixing: boolean;
}

export interface AnalyticalMethod {
  id: string;
  code: string;
  displayName: string;
  isActive: boolean;
  createdBy?: string | null;
  createdAt: string;
}

export interface CreateAnalyticalMethodRequest {
  id: string;
  code: string;
  displayName: string;
}

export interface SetAnalyticalMethodStatusRequest {
  isActive: boolean;
}

export interface ResidueMethodPolicyVersion {
  id: string;
  methodId: string;
  methodCode: string;
  versionNo: number;
  supersedesId: string | null;
  numericInterpretationKind: ResidueNumericInterpretationKind | null;
  relativeUncertaintyPercent: string | null;
  relativeUncertaintyAtZero: boolean;
  belowLimit: boolean;
  ndThresholdKind: ResidueNdThresholdKind | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  evidenceRef?: string | null;
  note?: string | null;
  publishedBy?: string | null;
  publishedAt?: string | null;
}

export interface ResidueMassDefaultVersion {
  id: string;
  commodityId: string;
  versionNo: number;
  supersedesId: string | null;
  steps: ResidueProcessStep[];
  effectiveFrom: string;
  effectiveTo: string | null;
  evidenceRef?: string | null;
  note?: string | null;
  publishedBy?: string | null;
  publishedAt?: string | null;
}

export interface ResidueSubstanceFactorVersion {
  id: string;
  companyId: string | null;
  commodityId: string;
  substanceId: string;
  versionNo: number;
  supersedesId: string | null;
  residueDefinition: string;
  unit: "mg/kg";
  decimalPlaces: number;
  steps: ResidueProcessStep[];
  massOverrides: ResidueProcessStep[];
  asReceivedConfirmed: boolean;
  effectiveFrom: string;
  effectiveTo: string | null;
  evidenceRef?: string | null;
  note?: string | null;
  applicabilityStatement?: string | null;
  reviewedBy?: string | null;
  reviewAuthority?: string | null;
  reviewedAt?: string | null;
  publishedBy?: string | null;
  publishedAt?: string | null;
}

export interface ResiduePackVersion {
  id: string;
  code: string;
  commodityId: string;
  versionNo: number;
  supersedesId: string | null;
  massDefaultVersionId: string;
  methodPolicyVersionIds: string[];
  factorVersionIds: string[];
  asReceivedConfirmed: boolean;
  effectiveFrom: string;
  effectiveTo: string | null;
  evidenceRef: string;
  applicabilityStatement: string;
  reviewedBy: string;
  reviewAuthority: string;
  reviewedAt: string;
  publishedBy?: string | null;
  publishedAt?: string | null;
}

export interface ResiduePackDetail extends ResiduePackVersion {
  massDefault: ResidueMassDefaultVersion | null;
  methodPolicies: ResidueMethodPolicyVersion[];
  factors: ResidueSubstanceFactorVersion[];
}

export interface ResiduePackAdoptionVersion {
  id: string;
  companyId: string;
  packCode: string;
  packVersionId: string;
  versionNo: number;
  supersedesId: string | null;
  overrideFactorVersionIds: string[];
  effectiveFrom: string;
  effectiveTo: string | null;
  evidenceRef: string;
  applicabilityStatement: string;
  reviewedBy: string;
  reviewAuthority: string;
  reviewedAt: string;
  publishedBy?: string | null;
  publishedAt?: string | null;
}

export interface ResiduePackAdoptionDetail extends ResiduePackAdoptionVersion {
  pack: ResiduePackDetail | null;
  overrides: ResidueSubstanceFactorVersion[];
}

export interface ResiduePackBinding {
  sourceId: string;
  packVersionId: string;
  packAdoptionId: string;
  factorVersionId: string;
}

export interface ResidueReportReviewRequest {
  companyId: string;
  effectiveFrom: null | string;
  rows: Array<ResidueReportReviewRow>;
  asReceivedConfirmed: boolean;
}

export interface ResidueReportReviewRow {
  id: string;
  resultId: string;
  sourceId: string;
  absoluteUncertainty?: null | string;
  reportingThreshold?: null | string;
  supersededResultIds?: null | Array<string>;
  supersedesId?: null | string;
  note?: null | string;
  previewFingerprint?: null | string;
}

export interface ResidueReportReviewPackSummary {
  id: string;
  code: string;
  versionNo: number;
  residueDefinition: string;
  evidenceRef: string;
  applicabilityStatement: string;
  reviewedBy: string;
  reviewAuthority: string;
  reviewedAt: string;
}

export interface ResidueReportReviewAdoptionSummary {
  id: string;
  versionNo: number;
  hasOverride: boolean;
  evidenceRef: string;
  reviewedBy: string;
  reviewAuthority: string;
  reviewedAt: string;
}

export interface ResidueReportResultChoice {
  resultId: string;
  label: string;
  selectionId?: string | null;
}

export interface ResidueReportReview {
  reportId: string;
  effectiveFrom: string;
  rows: {
    input: ResidueReportReviewRow;
    label: string;
    rawUncertainty: string | null;
    pack: ResidueReportReviewPackSummary | null;
    adoption: ResidueReportReviewAdoptionSummary | null;
    assessment: {
      lower: string | null;
      upper: string | null;
      unit: string;
    } | null;
    reasons: string[];
    conflictingResults: ResidueReportResultChoice[];
    existingSelections: ResidueReportResultChoice[];
    published: boolean;
  }[];
}

export interface ResidueReportSelection {
  id: string;
  companyId: string;
  sourceId: string;
  substanceId: string;
  selectedResultId: string;
  supersededResultIds: string[];
  residueDefinition: string;
  absoluteUncertainty: string | null;
  reportingThreshold: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  supersedesId: string | null;
  evidenceRef: string;
  applicabilityStatement: string;
  reviewedBy: string;
  reviewAuthority: string;
  reviewedAt: string;
  publishedBy?: string | null;
  publishedAt?: string | null;
  bindingReportId?: string | null;
  packCode?: string | null;
  packVersionId?: string | null;
  packAdoptionId?: string | null;
  methodPolicyVersionId?: string | null;
  factorVersionId?: string | null;
  bindingRequest?: string | null;
  bindingFingerprint?: string | null;
  bindingNote?: string | null;
  schemaVersion: 3;
  asReceivedConfirmed: boolean;
  profileCode?: string | null;
  laboratoryMethod?: string | null;
}

export interface ResidueReportSelectionRecord extends ResidueReportSelection {
  selectedResult?: {
    substanceName: string | null;
    testLabel: string;
    resultKind: string;
    originalResultText: string;
    numericValue: string | null;
    unit: string | null;
  } | null;
}

export interface ResidueSourceGroupVersion {
  id: string;
  companyId: string;
  code: string;
  versionNo: number;
  substanceId: string;
  sourceIds: string[];
  productStage: "RAW_PADDY";
  productIdentity: "RAW_PADDY";
  residueDefinition: string;
  lower: string;
  upper: string;
  unit: "mg/kg";
  precedence: "DIRECT_FIRST" | "GROUP_FIRST" | "UNTESTED_ONLY";
  supportingResultIds: string[];
  effectiveFrom: string;
  effectiveTo: string | null;
  supersedesId: string | null;
  evidenceRef: string;
  applicabilityStatement: string;
  reviewedBy: string;
  reviewAuthority: string;
  reviewedAt: string;
  publishedBy?: string | null;
  publishedAt?: string | null;
  decimalPlaces: number;
  schemaVersion: 3;
  asReceivedConfirmed: boolean;
  packCode: string;
  profileCode?: string | null;
  packBindings?: ResiduePackBinding[] | null;
}

export interface ResidueRuleReference {
  id: string;
  version: number;
  kind: string;
  evidenceReference?: string | null;
  policyOrigin?: string | null;
  policySettingId?: string | null;
  policySettingVersion?: number | null;
  ruleCode?: string | null;
  componentKey?: string | null;
}

export type ResidueRiskTargetKind = "LOT" | "PLAN" | "CONTAINER";
export type ResidueRiskAssessmentStatus =
  | "COMPLETE"
  | "UNRESOLVED"
  | "PASS"
  | "FAIL"
  | "INCOMPLETE";
export type ResidueChangeTargetState =
  | "PENDING"
  | "PROCESSING"
  | "COMPLETED"
  | "FAILED_RETRYABLE";

export interface ResidueRiskPage<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  hasNext: boolean;
}

export interface ResidueChangeTargetQuery {
  page?: number;
  pageSize?: number;
  targetKind?: ResidueRiskTargetKind;
  targetId?: string;
  state?: ResidueChangeTargetState;
}

export interface ResidueRiskQuery {
  page?: number;
  pageSize?: number;
  targetKind?: ResidueRiskTargetKind;
  targetId?: string;
  assessmentStatus?: ResidueRiskAssessmentStatus;
  from?: string;
  to?: string;
}

export interface ResidueChangeDetail {
  id: string;
  companyId: string;
  globalCause: boolean;
  changeKind: string;
  subjectId: string;
  subjectVersion?: string | number | null;
  phase?: string | null;
  knownAt?: string | null;
  dueAt?: string | null;
  state: string;
  discoveryComplete: boolean;
  progress: {
    totalTargets: number;
    completedTargets: number;
    remainingTargets: number;
  };
  errorCode?: string | null;
  originReferences?: Record<string, string | null | undefined>;
}

export interface ResidueChangeTarget {
  id: string;
  changeId: string;
  targetType: ResidueRiskTargetKind | string;
  targetId: string;
  targetCode?: string | null;
  targetName?: string | null;
  relationshipBasis: string;
  state: ResidueChangeTargetState | string;
  evaluationId?: string | null;
  dependencyRevision?: string | number | null;
  substanceIds?: string[];
  discoveredAt?: string | null;
  updatedAt?: string | null;
  errorCode?: string | null;
  latestRiskEventId?: string | null;
}

export interface ResidueRiskEvent {
  id: string;
  changeId: string;
  targetType: ResidueRiskTargetKind | string;
  targetId: string;
  targetCode?: string | null;
  targetName?: string | null;
  relationshipBasis: string;
  assessmentStatus: ResidueRiskAssessmentStatus | string;
  snapshotAt?: string | null;
  evaluatedAt?: string | null;
  evaluationId?: string | null;
  dependencyRevision?: string | number | null;
  assessment?: {
    engineVersion?: string | null;
    marketId?: string | null;
    commodityId?: string | null;
    materialBasis?: string | null;
    mrlVersionId?: string | null;
    marginPolicyId?: string | null;
    historicalDecisionId?: string | null;
    historicalDossierId?: string | null;
    findings?: Array<{
      code?: string | null;
      status?: string | null;
      actual?: string | number | null;
      limit?: string | number | null;
      unit?: string | null;
      substanceId?: string | null;
      attributeId?: string | null;
    }>;
    results?: Array<{
      substanceId?: string | null;
      status?: string | null;
      lower?: string | number | null;
      upper?: string | number | null;
      unit?: string | null;
      profileCode?: string | null;
      commodityId?: string | null;
      productStage?: string | null;
      productIdentity?: string | null;
      reasons?: string[];
      rules?: ResidueRuleReference[];
    }>;
  } | null;
}
