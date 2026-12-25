import type { MrlVersionDto } from "@/api/catalogs";
import type {
  AnalyticalMethod,
  ResidueMassDefaultVersion,
  ResidueMethodPolicyVersion,
  ResiduePackAdoptionDetail,
  ResiduePackDetail,
  ResidueSubstanceFactorVersion,
} from "@/api/residue";

export const auditVersion: MrlVersionDto = {
  id: "mrl-1",
  marketId: "market-1",
  commodityId: "rice-1",
  versionNo: 3,
  status: "DRAFT",
  effectiveFrom: "2026-11-18T00:00:00Z",
  effectiveTo: null,
  publishedBy: null,
  publishedAt: null,
  sourceRef: "Regulation 2026 · Verified source",
};

export const auditMethod: AnalyticalMethod = {
  id: "method-1",
  code: "LC-MS/MS",
  displayName: "Liquid Chromatography-Tandem Mass Spectrometry",
  isActive: true,
  createdAt: "2026-11-01T00:00:00Z",
};

export const auditMethodPolicy: ResidueMethodPolicyVersion = {
  id: "mp-1",
  methodId: "method-1",
  methodCode: "LC-MS/MS",
  versionNo: 1,
  supersedesId: null,
  numericInterpretationKind: "NUMERIC_ABSOLUTE_UNCERTAINTY",
  relativeUncertaintyPercent: null,
  relativeUncertaintyAtZero: false,
  belowLimit: true,
  ndThresholdKind: "LOQ",
  effectiveFrom: "2026-11-01T00:00:00Z",
  effectiveTo: null,
  evidenceRef: "LAB/METHOD/2026/001",
};

export const auditMassDefault: ResidueMassDefaultVersion = {
  id: "mass-1",
  commodityId: "rice-1",
  versionNo: 1,
  supersedesId: null,
  steps: [
    {
      id: "step-blend-1",
      process: "BLENDING",
      inputStage: "HEAD_RICE",
      outputStage: "BLENDED_RICE",
      outputFraction: "BLENDED_RICE",
      conditions: "UNCONDITIONAL",
      factorLower: "1",
      factorUpper: "1",
      factorSemantics: "STEP_CONCENTRATION",
      anchorStage: null,
      homogeneousMixing: true,
    },
  ],
  effectiveFrom: "2026-11-01T00:00:00Z",
  effectiveTo: null,
  evidenceRef: "MASS/DEFAULT/2026/001",
};

export const auditSystemFactor: ResidueSubstanceFactorVersion = {
  id: "factor-sys-1",
  companyId: null,
  commodityId: "rice-1",
  substanceId: "sub-1",
  versionNo: 1,
  supersedesId: null,
  residueDefinition: "Reviewed rice residue definition",
  unit: "mg/kg",
  decimalPlaces: 6,
  steps: [
    {
      id: "step-dry-1",
      process: "DRYING",
      inputStage: "RAW_PADDY",
      outputStage: "DRIED_PADDY",
      outputFraction: "DRIED_PADDY",
      conditions: "UNCONDITIONAL",
      factorLower: "0.95",
      factorUpper: "1.05",
      factorSemantics: "STEP_CONCENTRATION",
      anchorStage: null,
      homogeneousMixing: false,
    },
    {
      id: "step-mill-head-1",
      process: "MILLING",
      inputStage: "DRIED_PADDY",
      outputStage: "HEAD_RICE",
      outputFraction: "HEAD_RICE",
      conditions: "UNCONDITIONAL",
      factorLower: "0.40",
      factorUpper: "0.40",
      factorSemantics: "STEP_CONCENTRATION",
      anchorStage: null,
      homogeneousMixing: false,
    },
  ],
  massOverrides: [],
  asReceivedConfirmed: true,
  effectiveFrom: "2026-11-01T00:00:00Z",
  effectiveTo: null,
  evidenceRef: "FACTOR/REVIEW/2026/001",
};

export const auditPack: ResiduePackDetail = {
  id: "pack-1",
  code: "RICE-FLOW-01",
  commodityId: "rice-1",
  versionNo: 2,
  supersedesId: null,
  massDefaultVersionId: "mass-1",
  methodPolicyVersionIds: ["mp-1"],
  factorVersionIds: ["factor-sys-1"],
  asReceivedConfirmed: true,
  effectiveFrom: "2026-11-01T00:00:00Z",
  effectiveTo: null,
  evidenceRef: "LAB/REVIEW/2026/001",
  applicabilityStatement: "Rice from reviewed sources",
  reviewedBy: "Scientific reviewer",
  reviewAuthority: "Accredited laboratory",
  reviewedAt: "2026-11-01T00:00:00Z",
  massDefault: auditMassDefault,
  methodPolicies: [auditMethodPolicy],
  factors: [auditSystemFactor],
};

export const auditAdoption: ResiduePackAdoptionDetail = {
  id: "adoption-1",
  companyId: "company",
  packCode: "RICE-FLOW-01",
  packVersionId: "pack-1",
  versionNo: 1,
  supersedesId: null,
  overrideFactorVersionIds: [],
  effectiveFrom: "2026-11-10T00:00:00Z",
  effectiveTo: null,
  evidenceRef: "QA/2026/001",
  applicabilityStatement: "Gạo nguyên liệu từ nguồn đã kiểm định",
  reviewedBy: "Nguyễn Minh An",
  reviewAuthority: "Quản lý chất lượng",
  reviewedAt: "2026-11-01T00:00:00Z",
  pack: auditPack,
  overrides: [],
};

export function auditPage<T>(items: T[]) {
  return {
    items,
    page: 1,
    pageSize: 100,
    hasMore: false,
    totalCount: items.length,
  };
}
