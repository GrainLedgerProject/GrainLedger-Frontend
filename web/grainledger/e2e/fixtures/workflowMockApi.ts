import type { BrowserContext, Page, Route } from "@playwright/test";

export type MockRole =
  | "MILL_ADMIN"
  | "MILL_MANAGER"
  | "MILL_OPERATOR"
  | "CUSTOMER_PROCUREMENT_OFFICER"
  | "CUSTOMER_MANAGER"
  | "CUSTOMER_EXPORT_OFFICER"
  | "AUTHORIZED_STOCK_VIEWER";

function encodeBase64Url(obj: object): string {
  return Buffer.from(JSON.stringify(obj), "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function createMockJwt(user: WorkflowUserConfig): string {
  const exp = Math.floor(Date.now() / 1000) + 86_400;
  return `${encodeBase64Url({ alg: "HS256", typ: "JWT" })}.${encodeBase64Url({
    sub: user.id,
    email: user.email,
    name: user.displayName,
    role: user.role,
    organizationId: user.organizationId,
    organizationName: user.organizationName,
    permissions: user.permissions,
    exp,
  })}.e2e-sig`;
}

export const WF_IDS = {
  orgMill: "10000000-0000-4000-8000-000000000001",
  orgCust: "10000000-0000-4000-8000-000000000002",
  fac1: "20000000-0000-4000-8000-000000000001",
  locReceiving: "21000000-0000-4000-8000-000000000001",
  locSilo1: "21000000-0000-4000-8000-000000000002",
  locStore1: "21000000-0000-4000-8000-000000000003",
  locStore2: "21000000-0000-4000-8000-000000000004",
  eq1: "22000000-0000-4000-8000-000000000001",
  mktEu: "30000000-0000-4000-8000-000000000001",
  comPaddy: "31000000-0000-4000-8000-000000000001",
  comRice: "31000000-0000-4000-8000-000000000002",
  varSt25: "32000000-0000-4000-8000-000000000001",
  varOm5451: "32000000-0000-4000-8000-000000000002",
  subTri: "33000000-0000-4000-8000-000000000001",
  attrMoisture: "34000000-0000-4000-8000-000000000001",
  unitKg: "35000000-0000-4000-8000-000000000001",
  site1: "36000000-0000-4000-8000-000000000001",
  farmer1: "40000000-0000-4000-8000-000000000001",
  plot1: "41000000-0000-4000-8000-000000000001",
  season1: "42000000-0000-4000-8000-000000000001",
  plotSeason1: "43000000-0000-4000-8000-000000000001",
  receipt1: "44000000-0000-4000-8000-000000000001",
  receiptItem1: "44100000-0000-4000-8000-000000000001",
  sourceLot1: "45000000-0000-4000-8000-000000000001",
  lotRaw1: "50000000-0000-4000-8000-000000000001",
  lotDry1: "50000000-0000-4000-8000-000000000002",
  lotHead1: "50000000-0000-4000-8000-000000000003",
  lotBroken1: "50000000-0000-4000-8000-000000000004",
  lotBlend1: "50000000-0000-4000-8000-000000000005",
  sample1: "60000000-0000-4000-8000-000000000001",
  labReport1: "61000000-0000-4000-8000-000000000001",
  labResultSet1: "61100000-0000-4000-8000-000000000001",
  labResult1: "61200000-0000-4000-8000-000000000001",
  taskMatched: "70000000-0000-4000-8000-000000000001",
  taskShortage: "70000000-0000-4000-8000-000000000002",
  taskLine1: "71000000-0000-4000-8000-000000000001",
  taskLine2: "71000000-0000-4000-8000-000000000002",
  order1: "80000000-0000-4000-8000-000000000001",
  cont1: "81000000-0000-4000-8000-000000000001",
  plan1: "82000000-0000-4000-8000-000000000001",
  proposal1: "83000000-0000-4000-8000-000000000001",
  opBlend1: "84000000-0000-4000-8000-000000000001",
  docPacking1: "85000000-0000-4000-8000-000000000001",
  trace1: "90000000-0000-4000-8000-000000000001",
  evidenceSeed: "91000000-0000-4000-8000-000000000001",
} as const;

export interface WorkflowUserConfig {
  id: string;
  email: string;
  displayName: string;
  role: MockRole;
  organizationId: string;
  organizationName: string;
  permissions: string[];
}

export const WORKFLOW_USERS: Record<MockRole, WorkflowUserConfig> = {
  MILL_ADMIN: {
    id: "u-admin",
    email: "admin@grainledger.local",
    displayName: "Quản trị Hệ thống",
    role: "MILL_ADMIN",
    organizationId: WF_IDS.orgMill,
    organizationName: "Nhà máy Thốt Nốt",
    permissions: [
      "platform.configure",
      "identity.manage",
      "mrl.manage",
      "mrl.read",
      "history.read",
      "trace.read.all",
      "trace.read.tenant",
    ],
  },
  MILL_MANAGER: {
    id: "u-mm",
    email: "mill.manager@grainledger.local",
    displayName: "Quản lý Nhà máy",
    role: "MILL_MANAGER",
    organizationId: WF_IDS.orgMill,
    organizationName: "Nhà máy Thốt Nốt",
    permissions: [
      "stock.read",
      "lots.read.tenant",
      "lots.read.facility",
      "lots.receive",
      "receiving.reconcile",
      "conversions.read",
      "conversions.confirm",
      "corrections.reconcile",
      "holds.process",
      "trace.read.tenant",
    ],
  },
  MILL_OPERATOR: {
    id: "u-mo",
    email: "mill.operator@grainledger.local",
    displayName: "Nhân viên Vận hành",
    role: "MILL_OPERATOR",
    organizationId: WF_IDS.orgMill,
    organizationName: "Nhà máy Thốt Nốt",
    permissions: [
      "stock.read",
      "lots.read.tenant",
      "lots.read.facility",
      "lots.receive",
      "conversions.read",
      "conversions.write",
      "containers.operate",
      "holds.process",
      "blend.quality-evidence.manage",
    ],
  },
  CUSTOMER_PROCUREMENT_OFFICER: {
    id: "u-po",
    email: "purchasing@grainledger.local",
    displayName: "Cán bộ Thu mua",
    role: "CUSTOMER_PROCUREMENT_OFFICER",
    organizationId: WF_IDS.orgCust,
    organizationName: "Công ty Lúa Gạo Mekong",
    permissions: [
      "farms.read",
      "farms.write",
      "purchases.read",
      "purchases.write",
      "samples.read",
    ],
  },
  CUSTOMER_MANAGER: {
    id: "u-cm",
    email: "customer.manager@grainledger.local",
    displayName: "Quản lý Chất lượng",
    role: "CUSTOMER_MANAGER",
    organizationId: WF_IDS.orgCust,
    organizationName: "Công ty Lúa Gạo Mekong",
    permissions: [
      "farms.read",
      "export-orders.read",
      "export-orders.write",
      "blend.propose",
      "blend.approve",
      "blend.assessment-policy.manage",
      "holds.manage",
      "trace.read.tenant",
      "trace.read.all",
      "lab.read",
      "lab.write",
      "samples.read",
      "lots.read.tenant",
      "residue.evaluate",
    ],
  },
  CUSTOMER_EXPORT_OFFICER: {
    id: "u-eo",
    email: "export@grainledger.local",
    displayName: "Nhân viên Xuất khẩu",
    role: "CUSTOMER_EXPORT_OFFICER",
    organizationId: WF_IDS.orgCust,
    organizationName: "Công ty Lúa Gạo Mekong",
    permissions: [
      "export-orders.read",
      "export-orders.write",
      "blend.propose",
      "containers.write",
      "residue.evaluate",
      "stock.read",
      "lots.read.tenant",
      "trace.read.tenant",
    ],
  },
  AUTHORIZED_STOCK_VIEWER: {
    id: "u-sv",
    email: "viewer@grainledger.local",
    displayName: "Người xem Tồn kho",
    role: "AUTHORIZED_STOCK_VIEWER",
    organizationId: WF_IDS.orgCust,
    organizationName: "Công ty Lúa Gạo Mekong",
    permissions: ["stock.read", "lots.read.tenant"],
  },
};

function fulfillJson(
  route: Route,
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
) {
  return route.fulfill({
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-expose-headers": "ETag",
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  });
}

function paged<T>(items: T[], page = 1, pageSize = 100) {
  return {
    items,
    page,
    pageSize,
    totalCount: items.length,
    hasMore: false,
  };
}

function nextUuid(prefix: string, seq: number) {
  return `${prefix}-0000-4000-8000-${String(seq).padStart(12, "0")}`;
}

export interface WorkflowMockOptions {
  seedExportOrder?: boolean;
}

export interface WorkflowMockState {
  currentUser: WorkflowUserConfig | null;
  farmers: Array<Record<string, unknown>>;
  plots: Array<Record<string, unknown>>;
  cropSeasons: Array<Record<string, unknown>>;
  plotSeasons: Array<Record<string, unknown>>;
  sprayDeclarations: Array<Record<string, unknown>>;
  procurements: Array<Record<string, unknown>>;
  samples: Array<Record<string, unknown>>;
  handovers: Array<Record<string, unknown>>;
  receivingTasks: Array<Record<string, unknown>>;
  operations: Array<Record<string, unknown>>;
  lots: Array<Record<string, unknown>>;
  evidenceIds: string[];
  exportOrders: Array<Record<string, unknown>>;
  containers: Array<Record<string, unknown>>;
  blendPlans: Array<Record<string, unknown>>;
  proposals: Map<string, Record<string, unknown>>;
  decisions: Map<string, Record<string, unknown>>;
  production: Record<string, unknown>;
  qualityObservations: Array<Record<string, unknown>>;
  documents: Array<Record<string, unknown>>;
  traceRequests: Array<{ path: string; body: unknown }>;
  holdsCreated: Array<unknown>;
  seq: number;
}

export function createWorkflowState(
  initialRole?: MockRole,
  options: WorkflowMockOptions = {},
): WorkflowMockState {
  const seedExport = options.seedExportOrder ?? false;
  const nowIso = "2026-12-03T08:00:00Z";
  const futureExpiry = new Date(Date.now() + 10 * 60_000).toISOString();

  const farmers: Array<Record<string, unknown>> = [
    {
      id: WF_IDS.farmer1,
      code: "FRM-0007",
      name: "Hà Văn Khải",
      contact: "0902938121",
      phoneNumber: "0902938121",
      createdAt: nowIso,
      version: 1,
      totalPlots: 1,
      totalAreaHa: 2.5,
      canEdit: true,
      canDelete: false,
    },
  ];

  const plots: Array<Record<string, unknown>> = [
    {
      id: WF_IDS.plot1,
      farmerId: WF_IDS.farmer1,
      code: "PLT-0007-01",
      areaHa: 2.5,
      geometry: { type: "Point", coordinates: [105.5474, 10.2782] },
      version: 1,
      canEdit: true,
      canDelete: false,
      createdBy: "u-po",
    },
  ];

  const cropSeasons: Array<Record<string, unknown>> = [
    {
      id: WF_IDS.season1,
      companyId: WF_IDS.orgCust,
      name: "Đông Xuân 2026-2027",
      startsOn: "2026-11-01",
      endsOn: "2027-03-31",
      createdBy: "u-admin",
      version: 1,
      canEdit: false,
      canDelete: false,
    },
  ];

  const plotSeasons: Array<Record<string, unknown>> = [
    {
      id: WF_IDS.plotSeason1,
      plotId: WF_IDS.plot1,
      seasonId: WF_IDS.season1,
      plotCode: "PLT-0007-01",
      seasonName: "Đông Xuân 2026-2027",
      riceVarietyId: WF_IDS.varOm5451,
      riceVariety: "OM5451",
      canAssignRiceVariety: true,
      createdBy: "u-po",
      version: 1,
      canEdit: true,
      canDelete: false,
    },
  ];

  const procurements: Array<Record<string, unknown>> = [
    {
      id: WF_IDS.receipt1,
      code: "PRC-20261203-0011",
      farmerId: WF_IDS.farmer1,
      farmerName: "Hà Văn Khải",
      farmerCode: "FRM-0007",
      collectionSiteId: WF_IDS.site1,
      receivingLocationId: WF_IDS.locReceiving,
      commodityId: WF_IDS.comPaddy,
      status: "PENDING_ARRIVAL",
      receivedBy: "u-po",
      receivedAt: nowIso,
      capturedAt: nowIso,
      recordedAt: nowIso,
      eventId: "ev-rec-1",
      itemCount: 1,
      totalNetMassKg: "5000",
      remainingStockKg: "0",
      availableStockKg: "0",
      items: [
        {
          id: WF_IDS.receiptItem1,
          lineNo: 1,
          plotSeasonId: WF_IDS.plotSeason1,
          plotId: WF_IDS.plot1,
          seasonId: WF_IDS.season1,
          plotCode: "PLT-0007-01",
          seasonName: "Đông Xuân 2026-2027",
          riceVarietyId: WF_IDS.varOm5451,
          riceVariety: "OM5451",
          measuredValue: "5000",
          measuredUnit: "KG",
          netMassKg: "5000",
          moisturePercent: "24",
          sourceLotId: WF_IDS.sourceLot1,
          lotId: WF_IDS.lotRaw1,
          lotCode: "RAW-20261203-000063",
          stage: "RAW_PADDY",
        },
      ],
    },
  ];

  const samples: Array<Record<string, unknown>> = [
    {
      id: WF_IDS.sample1,
      sourceLotId: WF_IDS.sourceLot1,
      code: "SMP-20261203-0011",
      sealCode: "SEAL-2026-0011",
      collectedAt: nowIso,
      materialDescription: "Mẫu lúa tươi đại diện",
      handoverCount: 1,
    },
  ];

  const handovers: Array<Record<string, unknown>> = [
    {
      id: "60100000-0000-4000-8000-000000000001",
      sampleId: WF_IDS.sample1,
      handoverKind: "LAB_ACKNOWLEDGEMENT",
      fromParty: "Cán bộ thu mua",
      toParty: "Trung tâm Kiểm nghiệm",
      handedOverAt: "2026-12-03T10:00:00Z",
      sealCondition: "Nguyên vẹn",
      evidenceRef: "BB-LAB-001",
      laboratoryName: "Lab SGS Cần Thơ",
      laboratoryReference: "LAB-REF-001",
      laboratorySampleReference: "LAB-SMP-001",
    },
  ];

  const receivingTasks: Array<Record<string, unknown>> = [
    {
      id: WF_IDS.taskMatched,
      code: "PRC-20261203-0011",
      ownerCompanyId: WF_IDS.orgCust,
      ownerCompanyName: "Công ty Lúa Gạo Mekong",
      facilityId: WF_IDS.fac1,
      facilityName: "Nhà máy Thốt Nốt",
      receivingLocationName: "Trạm tiếp nhận 1",
      status: "PENDING_ARRIVAL",
      receivedAt: nowIso,
      expectedTotalKg: "5000",
      actualTotalKg: null,
      usableStockKg: "0",
      receivingVersion: 1,
      latestMeasurementSetId: null,
      effectiveThreshold: {
        percentage: "2.000000",
        revision: "1",
        source: "SYSTEM_DEFAULT",
      },
      items: [
        {
          id: WF_IDS.taskLine1,
          lineNo: 1,
          lotCode: "RAW-20261203-000063",
          riceVarietyId: WF_IDS.varOm5451,
          riceVariety: "OM5451",
          expectedValue: "5000",
          expectedUnit: "KG",
          expectedKg: "5000",
          actualValue: null,
          actualUnit: null,
          actualKg: null,
        },
      ],
      measurementSets: [],
      reviews: [],
    },
    {
      id: WF_IDS.taskShortage,
      code: "PRC-20261203-0012",
      ownerCompanyId: WF_IDS.orgCust,
      ownerCompanyName: "Công ty Lúa Gạo Mekong",
      facilityId: WF_IDS.fac1,
      facilityName: "Nhà máy Thốt Nốt",
      receivingLocationName: "Trạm tiếp nhận 1",
      status: "PENDING_ARRIVAL",
      receivedAt: "2026-12-03T09:00:00Z",
      expectedTotalKg: "5000",
      actualTotalKg: null,
      usableStockKg: "0",
      receivingVersion: 1,
      latestMeasurementSetId: null,
      effectiveThreshold: {
        percentage: "2.000000",
        revision: "1",
        source: "SYSTEM_DEFAULT",
      },
      items: [
        {
          id: WF_IDS.taskLine2,
          lineNo: 1,
          lotCode: "RAW-20261203-000064",
          riceVarietyId: WF_IDS.varOm5451,
          riceVariety: "OM5451",
          expectedValue: "5000",
          expectedUnit: "KG",
          expectedKg: "5000",
          actualValue: null,
          actualUnit: null,
          actualKg: null,
        },
      ],
      measurementSets: [],
      reviews: [],
    },
  ];

  const lots: Array<Record<string, unknown>> = [
    {
      id: WF_IDS.lotRaw1,
      code: "RAW-20261203-000063",
      stage: "RAW_PADDY",
      productIdentity: "RAW_PADDY",
      riceVarietyId: WF_IDS.varOm5451,
      riceVariety: "OM5451",
      varietyStatus: "SINGLE",
      ownerId: WF_IDS.orgCust,
      ownerName: "Công ty Lúa Gạo Mekong",
      commodityId: WF_IDS.comPaddy,
      commodityName: "Lúa tươi",
      positions: [
        {
          facilityId: WF_IDS.fac1,
          locationId: WF_IDS.locSilo1,
          quantityKg: "5000",
          availableKg: "5000",
          poolRevision: 1,
        },
      ],
      restrictions: [],
      sourceComposition: [
        {
          sourceLotId: WF_IDS.sourceLot1,
          sourceLotCode: "RAW-20261203-000063",
          quantityKg: "5000",
        },
      ],
      history: paged([]),
    },
    {
      id: WF_IDS.lotDry1,
      code: "DRY-20261203-000063",
      stage: "DRIED_PADDY",
      productIdentity: "DRIED_PADDY",
      riceVarietyId: WF_IDS.varOm5451,
      riceVariety: "OM5451",
      varietyStatus: "SINGLE",
      ownerId: WF_IDS.orgCust,
      ownerName: "Công ty Lúa Gạo Mekong",
      commodityId: WF_IDS.comPaddy,
      commodityName: "Lúa khô",
      positions: [
        {
          facilityId: WF_IDS.fac1,
          locationId: WF_IDS.locSilo1,
          quantityKg: "4000",
          availableKg: "4000",
          poolRevision: 1,
        },
      ],
      restrictions: [],
      sourceComposition: [
        {
          sourceLotId: WF_IDS.sourceLot1,
          sourceLotCode: "RAW-20261203-000063",
          quantityKg: "4000",
        },
      ],
      history: paged([]),
    },
    {
      id: WF_IDS.lotHead1,
      code: "HDR-20261203-000063",
      stage: "HEAD_RICE",
      productIdentity: "HEAD_RICE",
      riceVarietyId: WF_IDS.varOm5451,
      riceVariety: "OM5451",
      varietyStatus: "SINGLE",
      ownerId: WF_IDS.orgCust,
      ownerName: "Công ty Lúa Gạo Mekong",
      commodityId: WF_IDS.comRice,
      commodityName: "Gạo nguyên",
      positions: [
        {
          facilityId: WF_IDS.fac1,
          locationId: WF_IDS.locStore1,
          quantityKg: "3000",
          availableKg: "3000",
          poolRevision: 1,
        },
      ],
      restrictions: [],
      sourceComposition: [
        {
          sourceLotId: WF_IDS.sourceLot1,
          sourceLotCode: "RAW-20261203-000063",
          quantityKg: "3000",
        },
      ],
      history: paged([]),
    },
    {
      id: WF_IDS.lotBroken1,
      code: "BRK-20261203-000063",
      stage: "BROKEN_RICE",
      productIdentity: "BROKEN_RICE",
      riceVarietyId: WF_IDS.varOm5451,
      riceVariety: "OM5451",
      varietyStatus: "SINGLE",
      ownerId: WF_IDS.orgCust,
      ownerName: "Công ty Lúa Gạo Mekong",
      commodityId: WF_IDS.comRice,
      commodityName: "Gạo tấm",
      positions: [
        {
          facilityId: WF_IDS.fac1,
          locationId: WF_IDS.locStore2,
          quantityKg: "1000",
          availableKg: "1000",
          poolRevision: 1,
        },
      ],
      restrictions: [],
      sourceComposition: [
        {
          sourceLotId: WF_IDS.sourceLot1,
          sourceLotCode: "RAW-20261203-000063",
          quantityKg: "1000",
        },
      ],
      history: paged([]),
    },
  ];

  const exportOrders: Array<Record<string, unknown>> = seedExport
    ? [
        {
          id: WF_IDS.order1,
          code: "EXP-20261203-0001",
          marketId: WF_IDS.mktEu,
          marketName: "European Union",
          commodityId: WF_IDS.comRice,
          requiredRiceVarietyId: WF_IDS.varOm5451,
          requiredRiceVarietyName: "OM5451",
          requiredMassKg: "2000",
          originalMass: "2000",
          originalUnit: "KG",
          allocatedMassKg: "2000",
          remainingMassKg: "0",
          shippingFrom: "2026-12-10",
          shippingTo: "2026-12-20",
          createdAt: nowIso,
          version: 1,
          specificationVersion: 1,
          canEdit: true,
          limits: [
            {
              attributeId: WF_IDS.attrMoisture,
              attributeName: "Độ ẩm",
              attributeCode: "MOISTURE",
              minValue: null,
              maxValue: "13.8",
              unit: "%",
            },
          ],
        },
      ]
    : [];

  const containers: Array<Record<string, unknown>> = seedExport
    ? [
        {
          id: WF_IDS.cont1,
          orderId: WF_IDS.order1,
          internalCode: "CTN-20261203-000006",
          targetMassKg: "2000",
          originalMass: "2000",
          originalUnit: "KG",
          loadedKg: "2000",
          remainingKg: "0",
          status: "CLOSED",
          containerNumber: "MSCU1234567",
          sealNumber: "SEAL9988",
          version: 4,
          dossierAvailable: true,
        },
      ]
    : [];

  const state: WorkflowMockState = {
    currentUser: initialRole ? WORKFLOW_USERS[initialRole] : null,
    farmers,
    plots,
    cropSeasons,
    plotSeasons,
    sprayDeclarations: [],
    procurements,
    samples,
    handovers,
    receivingTasks,
    operations: [],
    lots,
    evidenceIds: [],
    exportOrders,
    containers,
    blendPlans: [],
    proposals: new Map(),
    decisions: new Map(),
    production: {
      containerId: WF_IDS.cont1,
      state: "NOT_REQUESTED",
      version: 1,
      proposalId: null,
      facilityId: WF_IDS.fac1,
      ownerId: WF_IDS.orgCust,
      outputCommodityId: WF_IDS.comRice,
      operationId: null,
      outputId: null,
      outputCode: null,
      targetKg: "2000",
      plannedKg: "2000",
      remainingProductionKg: "2000",
      operation: null,
      inputs: [],
    },
    qualityObservations: [],
    documents: [],
    traceRequests: [],
    holdsCreated: [],
    seq: 20,
  };

  // Expose helper expiry value on closure for preview response
  void futureExpiry;
  return state;
}

export function buildSourceProvenance() {
  return {
    sourceRecordId: WF_IDS.sourceLot1,
    procurementId: WF_IDS.receipt1,
    procurementItemId: WF_IDS.receiptItem1,
    procurementCode: "PRC-20261203-0011",
    plotId: WF_IDS.plot1,
    farmerId: WF_IDS.farmer1,
    seasonId: WF_IDS.season1,
    plotSeasonId: WF_IDS.plotSeason1,
    expectedKg: "5000",
    originalValue: "5000",
    originalUnit: "KG",
    riceVariety: "OM5451",
    currentReferenceLabels: {
      farmerCode: "FRM-0007",
      farmerName: "Hà Văn Khải",
      plotCode: "PLT-0007-01",
      seasonName: "Đông Xuân 2026-2027",
    },
  };
}

export function buildTraceResult(
  direction: "forward" | "backward",
  focusLotId: string,
  labOrigin?: { reportId: string; resultId: string; lotId: string },
) {
  const srcProv = buildSourceProvenance();
  const baseLots = [
    {
      id: WF_IDS.lotRaw1,
      code: "RAW-20261203-000063",
      stage: "RAW_PADDY",
      ownerId: WF_IDS.orgCust,
      riceVariety: "OM5451",
      riceVarietyId: WF_IDS.varOm5451,
      varietyStatus: "SINGLE",
      producedKg: "5000",
      remainingKg: "1000",
      availableKg: "1000",
      restrictions: [],
      directHold: false,
      effectiveHold: false,
      positions: [
        {
          facilityId: WF_IDS.fac1,
          locationId: WF_IDS.locSilo1,
          locationName: "Silo S1",
          quantityKg: "1000",
          availableKg: "1000",
          poolRevision: 1,
        },
      ],
      contributions: [
        {
          sourceLotId: WF_IDS.lotRaw1,
          sourceLotCode: "RAW-20261203-000063",
          quantityKg: "5000",
          denominatorKg: "5000",
          percentage: "100",
        },
      ],
    },
    {
      id: WF_IDS.lotHead1,
      code: "HDR-20261203-000063",
      stage: "HEAD_RICE",
      ownerId: WF_IDS.orgCust,
      riceVariety: "OM5451",
      riceVarietyId: WF_IDS.varOm5451,
      varietyStatus: "SINGLE",
      producedKg: "2000",
      remainingKg: "0",
      availableKg: "0",
      restrictions: [],
      directHold: false,
      effectiveHold: false,
      positions: [
        {
          facilityId: WF_IDS.fac1,
          locationId: WF_IDS.locStore1,
          locationName: "Kho Gạo 1",
          quantityKg: "0",
          availableKg: "0",
          poolRevision: 2,
        },
      ],
      contributions: [
        {
          sourceLotId: WF_IDS.lotRaw1,
          sourceLotCode: "RAW-20261203-000063",
          quantityKg: "2000",
          denominatorKg: "2000",
          percentage: "100",
        },
      ],
    },
  ];

  const isForward = direction === "forward";
  return {
    traceId: WF_IDS.trace1,
    schemaVersion: 2,
    complete: true,
    asOf: "2026-12-03T12:00:00Z",
    sourceContributionsVisible: true,
    findings: [],
    root: { id: focusLotId },
    ...(labOrigin ? { labOrigin } : {}),
    lots: isForward ? baseLots : [...baseLots].reverse(),
    edges: [
      {
        inputLotId: WF_IDS.lotRaw1,
        outputLotId: WF_IDS.lotHead1,
        operationId: "84000000-0000-4000-8000-000000000099",
        kind: "MILLING",
        inputConsumedKg: "4000",
        outputProducedKg: "2000",
      },
    ],
    operations: [
      {
        id: "84000000-0000-4000-8000-000000000099",
        kind: "MILLING",
        facilityId: WF_IDS.fac1,
        occurredAt: "2026-12-03T09:30:00Z",
        recordedAt: "2026-12-03T09:35:00Z",
        actorName: "Nhân viên Vận hành",
      },
    ],
    custodyEvents: [],
    corrections: [],
    actualContainers: [
      {
        containerId: WF_IDS.cont1,
        code: "CTN-20261203-000006",
        linkedLoadedKg: "2000",
        sourceLoadedKg: "2000",
        status: "CLOSED",
        version: 4,
        basis: "ACTUAL_LOADING",
        held: false,
        restricted: false,
      },
    ],
    affectedPlans: [],
    loadingEdges: [
      {
        lotId: WF_IDS.lotHead1,
        containerId: WF_IDS.cont1,
        quantityKg: "2000",
        lines: [
          {
            lineId: "86000000-0000-4000-8000-000000000001",
            loadId: "86100000-0000-4000-8000-000000000001",
            locationId: WF_IDS.locStore1,
            proposalId: WF_IDS.proposal1,
            loadedAt: "2026-12-03T11:30:00Z",
            quantityKg: "2000",
            sourceContributions: [
              { sourceLotId: WF_IDS.lotRaw1, quantityKg: "2000" },
            ],
          },
        ],
      },
    ],
    sources: [
      {
        lotId: WF_IDS.lotRaw1,
        lotCode: "RAW-20261203-000063",
        provenance: srcProv,
      },
    ],
  };
}

export async function installWorkflowMockApi(
  context: BrowserContext,
  state: WorkflowMockState,
) {
  // Block external OpenStreetMap / Nominatim requests in offline E2E runs
  await context.route(/tile\.openstreetmap\.org|nominatim\.openstreetmap\.org/, (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: Buffer.alloc(0) }),
  );
  await context.route("**/health", (route) => fulfillJson(route, { status: "ok" }));

  const labReport = {
    id: WF_IDS.labReport1,
    companyId: WF_IDS.orgCust,
    laboratoryName: "Lab SGS Cần Thơ",
    reportNumber: "LAB-2026-0011",
    issuedOn: "2026-12-03",
    receivedAt: "2026-12-03T10:30:00Z",
    reportKind: "RESIDUE",
    status: "CONFIRMED",
    confirmedAt: "2026-12-03T11:00:00Z",
    fileName: "lab-report-0011.pdf",
    contentType: "application/pdf",
    assessmentStatus: "PASS",
    suggestedMarketCode: "EU",
    resultSets: [
      {
        id: WF_IDS.labResultSet1,
        sampleId: WF_IDS.sample1,
        confirmedSampleId: WF_IDS.sample1,
        sourceLotId: WF_IDS.sourceLot1,
        laboratorySampleReference: "LAB-SMP-001",
        statedSampleCode: "SMP-20261203-0011",
        statedSealCode: "SEAL-2026-0011",
        identityStatus: "MATCHED",
        results: [
          {
            id: WF_IDS.labResult1,
            testLabel: "Tricyclazole",
            substanceId: WF_IDS.subTri,
            originalResultText: "0.008 mg/kg",
            resultKind: "QUANTIFIED",
            numericValue: "0.008",
            unit: "mg/kg",
          },
        ],
      },
    ],
  };

  const setupFixture = {
    facilities: [{ id: WF_IDS.fac1, name: "Nhà máy Thốt Nốt", version: "1" }],
    locations: [
      {
        id: WF_IDS.locReceiving,
        facilityId: WF_IDS.fac1,
        name: "Trạm tiếp nhận 1",
        kind: "STORE",
        cleared: true,
        mixedBulk: true,
        ownerId: WF_IDS.orgCust,
        version: "1",
      },
      {
        id: WF_IDS.locSilo1,
        facilityId: WF_IDS.fac1,
        name: "Silo S1",
        kind: "SILO",
        cleared: true,
        mixedBulk: false,
        ownerId: WF_IDS.orgCust,
        version: "1",
      },
      {
        id: WF_IDS.locStore1,
        facilityId: WF_IDS.fac1,
        name: "Kho Gạo 1",
        kind: "STORE",
        cleared: true,
        mixedBulk: true,
        ownerId: WF_IDS.orgCust,
        version: "1",
      },
      {
        id: WF_IDS.locStore2,
        facilityId: WF_IDS.fac1,
        name: "Kho Gạo 2",
        kind: "STORE",
        cleared: true,
        mixedBulk: false,
        ownerId: WF_IDS.orgCust,
        version: "1",
      },
    ],
    equipment: [
      { id: WF_IDS.eq1, facilityId: WF_IDS.fac1, name: "Dây chuyền Xay 01", version: "1" },
    ],
    policies: [
      {
        id: "pol-mill",
        facilityId: WF_IDS.fac1,
        kind: "MILLING",
        tolerancePercent: "2.0",
        effectiveFrom: "2026-01-01T00:00:00Z",
        evidenceId: WF_IDS.evidenceSeed,
      },
      {
        id: "pol-dry",
        facilityId: WF_IDS.fac1,
        kind: "DRYING",
        tolerancePercent: "2.0",
        effectiveFrom: "2026-01-01T00:00:00Z",
        evidenceId: WF_IDS.evidenceSeed,
      },
      {
        id: "pol-blend",
        facilityId: WF_IDS.fac1,
        kind: "BLENDING",
        tolerancePercent: "2.0",
        effectiveFrom: "2026-01-01T00:00:00Z",
        evidenceId: WF_IDS.evidenceSeed,
      },
    ],
    commodities: [
      { id: WF_IDS.comPaddy, name: "Lúa" },
      { id: WF_IDS.comRice, name: "Gạo" },
    ],
    owners: [{ id: WF_IDS.orgCust, name: "Công ty Lúa Gạo Mekong" }],
    assignments: [],
    compatibilities: [],
    mixedBulkPolicies: [],
  };

  await context.route(
    (url) => url.pathname.startsWith("/api/"),
    async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const path = url.pathname;
      const method = req.method().toUpperCase();
      const safeJson = () => {
        try {
          return req.postDataJSON() as Record<string, unknown>;
        } catch {
          return {};
        }
      };

      // Auth
      if (path === "/api/auth/csrf") return fulfillJson(route, { token: "csrf-e2e-token" });
      if (path === "/api/auth/session") {
        if (!state.currentUser) return fulfillJson(route, { message: "Unauthorized" }, 401);
        return fulfillJson(route, {
          ...state.currentUser,
          hasAssignedRole: true,
          isActive: true,
        });
      }
      if (path === "/api/auth/logout") {
        state.currentUser = null;
        return route.fulfill({ status: 204, body: "" });
      }

      // Catalogs
      if (path === "/api/preharvest/policy" && method === "GET") {
        return fulfillJson(route, { requireReviewForProcurement: false, version: 0 });
      }
      if (path.startsWith("/api/crop-calendar/plot-seasons/") && method === "GET") {
        return fulfillJson(route, { milestones: [], events: [], warnings: [] });
      }
      if (path === "/api/markets") {
        return fulfillJson(
          route,
          paged([{ id: WF_IDS.mktEu, code: "EU", name: "European Union", isActive: true }]),
        );
      }
      if (path === "/api/commodities") {
        return fulfillJson(
          route,
          paged([
            { id: WF_IDS.comPaddy, code: "PADDY", name: "Lúa", isArchived: false, version: 1, canEdit: true, canDelete: false },
            { id: WF_IDS.comRice, code: "RICE", name: "Gạo", isArchived: false, version: 1, canEdit: true, canDelete: false },
          ]),
        );
      }
      if (path === "/api/rice-varieties") {
        return fulfillJson(
          route,
          paged([
            { id: WF_IDS.varOm5451, code: "OM5451", name: "OM5451", isActive: true },
            { id: WF_IDS.varSt25, code: "ST25", name: "ST25", isActive: true },
          ]),
        );
      }
      if (path === "/api/active-substances") {
        return fulfillJson(
          route,
          paged([{ id: WF_IDS.subTri, code: "TRI001", name: "Tricyclazole", isActive: true }]),
        );
      }
      if (path === "/api/quality-attributes") {
        return fulfillJson(
          route,
          paged([{ id: WF_IDS.attrMoisture, code: "MOISTURE", name: "Độ ẩm", unit: "%", isActive: true }]),
        );
      }
      if (path === "/api/measurement-units" || path === "/api/units") {
        return fulfillJson(
          route,
          paged([
            { id: WF_IDS.unitKg, code: "KG", name: "Kilogram", kgFactor: "1", quantityKind: "MASS", isDeleted: false, version: 1, canEdit: true, canDelete: false },
          ]),
        );
      }

      // Field Capture (WF1)
      if (path === "/api/farmers/duplicate-check") return fulfillJson(route, { items: [], hasMore: false });
      if (path === "/api/farmers" && method === "GET") return fulfillJson(route, paged(state.farmers));
      if (path === "/api/farmers" && method === "POST") {
        const body = safeJson();
        const payload = (body.payload || {}) as Record<string, unknown>;
        const id = nextUuid("40000000", ++state.seq);
        const created = {
          id,
          code: `FRM-00${state.seq}`,
          name: String(payload.name || "Nông hộ mới"),
          contact: (payload.contact as string | null) ?? "",
          createdAt: new Date().toISOString(),
          version: 1,
          totalPlots: 0,
          totalAreaHa: 0,
          canEdit: true,
          canDelete: true,
        };
        state.farmers.unshift(created);
        return fulfillJson(route, created, 201);
      }
      if (path.startsWith("/api/farmers/") && method === "GET") {
        const id = path.split("/").pop();
        return fulfillJson(route, state.farmers.find((f) => f.id === id) || state.farmers[0]);
      }

      if (path === "/api/plots/duplicate-check") return fulfillJson(route, { items: [], hasMore: false });
      if (path === "/api/plots" && method === "GET") {
        const fid = url.searchParams.get("farmerId");
        const items = fid ? state.plots.filter((p) => p.farmerId === fid) : state.plots;
        return fulfillJson(route, paged(items));
      }
      if (path === "/api/plots" && method === "POST") {
        const body = safeJson();
        const payload = (body.payload || {}) as Record<string, unknown>;
        const id = nextUuid("41000000", ++state.seq);
        const created = {
          id,
          farmerId: payload.farmerId || WF_IDS.farmer1,
          code: `PLT-0007-${String(state.seq).padStart(2, "0")}`,
          areaHa: Number(payload.areaHa || 1.5),
          geometry: payload.geometry || { type: "Point", coordinates: [105.55, 10.28] },
          version: 1,
          canEdit: true,
          canDelete: true,
          createdBy: "u-po",
        };
        state.plots.unshift(created);
        return fulfillJson(route, created, 201);
      }
      if (path.startsWith("/api/plots/") && method === "GET") {
        const id = path.split("/").pop();
        return fulfillJson(route, state.plots.find((p) => p.id === id) || state.plots[0]);
      }

      if (path === "/api/crop-seasons" && method === "GET") return fulfillJson(route, paged(state.cropSeasons));
      if (path.startsWith("/api/crop-seasons/") && method === "GET") {
        const id = path.split("/").pop();
        return fulfillJson(route, state.cropSeasons.find((s) => s.id === id) || state.cropSeasons[0]);
      }

      if (path === "/api/plot-seasons" && method === "GET") {
        const sid = url.searchParams.get("seasonId");
        const pid = url.searchParams.get("plotId");
        const items = state.plotSeasons.filter(
          (ps) => (!sid || ps.seasonId === sid) && (!pid || ps.plotId === pid),
        );
        return fulfillJson(route, paged(items));
      }
      if (path === "/api/plot-seasons" && method === "POST") {
        const body = safeJson();
        const payload = (body.payload || {}) as Record<string, unknown>;
        const plot = state.plots.find((p) => p.id === payload.plotId) || state.plots[0];
        const season = state.cropSeasons.find((s) => s.id === payload.seasonId) || state.cropSeasons[0];
        const id = nextUuid("43000000", ++state.seq);
        const varietyName = payload.riceVarietyId === WF_IDS.varSt25 ? "ST25" : "OM5451";
        const created = {
          id,
          plotId: plot.id,
          seasonId: season.id,
          plotCode: plot.code,
          seasonName: season.name,
          riceVarietyId: payload.riceVarietyId,
          riceVariety: varietyName,
          canAssignRiceVariety: true,
          createdBy: "u-po",
          version: 1,
          canEdit: true,
          canDelete: true,
        };
        state.plotSeasons.unshift(created);
        return fulfillJson(route, created, 201);
      }

      if (path === "/api/spray-declarations" && method === "GET") {
        const plotSeasonId = url.searchParams.get("plotSeasonId");
        const page = Number(url.searchParams.get("page") || 1);
        const pageSize = Number(url.searchParams.get("pageSize") || 100);
        const declarations = state.sprayDeclarations.filter((row) =>
          !plotSeasonId || row.plotSeasonId === plotSeasonId,
        );
        return fulfillJson(route, {
          items: declarations.slice((page - 1) * pageSize, page * pageSize),
          page,
          pageSize,
          totalCount: declarations.length,
          hasMore: declarations.length > page * pageSize,
        });
      }
      if (path === "/api/spray-declarations" && method === "POST") {
        const body = safeJson();
        const payload = (body.payload || {}) as Record<string, unknown>;
        const ps = state.plotSeasons.find((x) => x.id === payload.plotSeasonId) || state.plotSeasons[0];
        const items = ((payload.items || []) as Array<Record<string, unknown>>).map((it, idx) => ({
          id: `spray-item-${idx}`,
          productName: it.productName || null,
          substanceId: it.substanceId || null,
          ingredients: it.ingredients ?? [],
        }));
        const id = nextUuid("47000000", ++state.seq);
        const created = {
          id,
          plotSeasonId: ps.id,
          plotCode: ps.plotCode,
          seasonName: ps.seasonName,
          appliedOn: payload.appliedOn,
          informationSource: payload.informationSource,
          evidenceRef: payload.evidenceRef || null,
          capturedAt: body.capturedAt || new Date().toISOString(),
          recordedAt: new Date().toISOString(),
          itemCount: items.length,
          items,
        };
        state.sprayDeclarations.unshift(created);
        return fulfillJson(route, created, 201);
      }
      if (path.startsWith("/api/spray-declarations/") && method === "GET") {
        const id = path.split("/").pop();
        return fulfillJson(
          route,
          state.sprayDeclarations.find((s) => s.id === id) || state.sprayDeclarations[0],
        );
      }

      if (path === "/api/procurement-reference-data") {
        return fulfillJson(route, {
          commodity: { id: WF_IDS.comPaddy, code: "RAW_PADDY", name: "Lúa tươi" },
          massUnits: [{ code: "KG", name: "Kilogram", kgFactor: "1" }],
          receivingOptions: [
            {
              collectionSiteId: WF_IDS.site1,
              collectionSiteCode: "BEN-01",
              collectionSiteName: "Bến Thốt Nốt",
              receivingLocationId: WF_IDS.locReceiving,
              receivingLocationCode: "REC-01",
            },
          ],
          maxLinesPerReceipt: 20,
        });
      }
      if (path === "/api/procurements" && method === "GET") {
        return fulfillJson(route, paged(state.procurements));
      }
      if (path === "/api/procurements" && method === "POST") {
        const body = safeJson();
        const payload = (body.payload || {}) as Record<string, unknown>;
        const rawItems = (payload.items || []) as Array<Record<string, unknown>>;
        const farmer = state.farmers.find((f) => f.id === payload.farmerId) || state.farmers[0];
        const seq = ++state.seq;
        const id = nextUuid("44000000", seq);
        const total = rawItems.reduce((acc, it) => acc + Number(it.measuredValue || 0), 0);
        const rec = {
          id,
          code: `PRC-20261203-${String(seq).padStart(4, "0")}`,
          farmerId: farmer.id,
          farmerName: farmer.name,
          farmerCode: farmer.code,
          collectionSiteId: payload.collectionSiteId || WF_IDS.site1,
          receivingLocationId: payload.receivingLocationId || WF_IDS.locReceiving,
          commodityId: payload.commodityId || WF_IDS.comPaddy,
          status: "PENDING_ARRIVAL",
          receivedBy: "u-po",
          receivedAt: payload.receivedAt || new Date().toISOString(),
          capturedAt: body.capturedAt || new Date().toISOString(),
          recordedAt: new Date().toISOString(),
          eventId: `ev-rec-${seq}`,
          itemCount: rawItems.length,
          totalNetMassKg: String(total),
          remainingStockKg: "0",
          availableStockKg: "0",
          items: rawItems.map((it, idx) => ({
            id: nextUuid("44100000", seq * 10 + idx),
            lineNo: idx + 1,
            plotSeasonId: it.plotSeasonId || WF_IDS.plotSeason1,
            plotId: WF_IDS.plot1,
            seasonId: WF_IDS.season1,
            plotCode: "PLT-0007-01",
            seasonName: "Đông Xuân 2026-2027",
            riceVarietyId: WF_IDS.varOm5451,
            riceVariety: "OM5451",
            measuredValue: String(it.measuredValue || "0"),
            measuredUnit: String(it.measuredUnit || "KG"),
            netMassKg: String(it.measuredValue || "0"),
            moisturePercent: String(it.moisturePercent || "24"),
            sourceLotId: it.sourceLotId || nextUuid("45000000", seq * 10 + idx),
            lotId: it.lotId || nextUuid("50000000", seq * 10 + idx),
            lotCode: `RAW-20261203-${String(seq).padStart(6, "0")}`,
            stage: "RAW_PADDY",
          })),
        };
        state.procurements.unshift(rec);
        return fulfillJson(route, rec, 201);
      }
      if (path.startsWith("/api/procurements/") && method === "GET") {
        const id = path.split("/").pop();
        return fulfillJson(
          route,
          state.procurements.find((p) => p.id === id) || state.procurements[0],
        );
      }

      if (path.startsWith("/api/source-lots/") && method === "GET") {
        return fulfillJson(route, {
          id: WF_IDS.sourceLot1,
          lotId: WF_IDS.lotRaw1,
          lotCode: "RAW-20261203-000063",
          stage: "RAW_PADDY",
          procurementId: WF_IDS.receipt1,
          procurementCode: "PRC-20261203-0011",
          farmerId: WF_IDS.farmer1,
          farmerName: "Hà Văn Khải",
          plotId: WF_IDS.plot1,
          plotCode: "PLT-0007-01",
          seasonId: WF_IDS.season1,
          seasonName: "Đông Xuân 2026-2027",
          plotSeasonId: WF_IDS.plotSeason1,
          riceVariety: "OM5451",
          initialNetMassKg: "5000",
          moisturePercent: "24",
          receivingStatus: "PENDING_ARRIVAL",
          usableStockKg: "0",
          currentStock: [],
          lineage: [],
          sampleIds: [WF_IDS.sample1],
          confirmedLabReportIds: [WF_IDS.labReport1],
        });
      }

      if (path === "/api/samples" && method === "GET") {
        const src = url.searchParams.get("sourceLotId");
        const items = src ? state.samples.filter((s) => s.sourceLotId === src) : state.samples;
        return fulfillJson(route, paged(items));
      }
      if (path === "/api/samples" && method === "POST") {
        const body = safeJson();
        const payload = (body.payload || {}) as Record<string, unknown>;
        const seq = ++state.seq;
        const id = nextUuid("60000000", seq);
        const created = {
          id,
          sourceLotId: payload.sourceLotId || WF_IDS.sourceLot1,
          code: `SMP-20261203-${String(seq).padStart(4, "0")}`,
          sealCode: String(payload.sealCode || `SEAL-${seq}`),
          collectedAt: String(payload.collectedAt || new Date().toISOString()),
          materialDescription: (payload.materialDescription as string | null) ?? null,
          handoverCount: 0,
        };
        state.samples.unshift(created);
        return fulfillJson(route, created, 201);
      }
      const handoverMatch = path.match(/^\/api\/samples\/([^/]+)\/handovers$/);
      if (handoverMatch) {
        const sampleId = handoverMatch[1];
        if (method === "GET") {
          return fulfillJson(
            route,
            paged(state.handovers.filter((h) => h.sampleId === sampleId)),
          );
        }
        if (method === "POST") {
          const body = safeJson();
          const payload = (body.payload || {}) as Record<string, unknown>;
          const created = {
            id: nextUuid("60100000", ++state.seq),
            sampleId,
            handoverKind: payload.handoverKind || "HANDOVER",
            fromParty: payload.fromParty,
            toParty: payload.toParty,
            handedOverAt: payload.handedOverAt,
            sealCondition: payload.sealCondition,
            evidenceRef: payload.evidenceRef || null,
            laboratoryName: payload.laboratoryName || null,
            laboratoryReference: payload.laboratoryReference || null,
            laboratorySampleReference: payload.laboratorySampleReference || null,
          };
          state.handovers.push(created);
          const smp = state.samples.find((s) => s.id === sampleId);
          if (smp) smp.handoverCount = Number(smp.handoverCount || 0) + 1;
          return fulfillJson(route, created, 201);
        }
      }
      if (path.startsWith("/api/samples/") && method === "GET") {
        const id = path.split("/").pop();
        return fulfillJson(route, state.samples.find((s) => s.id === id) || state.samples[0]);
      }

      // Ledger Lookups & Setup & Evidence
      if (path === "/api/ledger/setup" || path === "/api/ledger/lookups") {
        return fulfillJson(route, setupFixture);
      }
      if (path === "/api/ledger/evidence" && method === "POST") {
        const body = safeJson();
        if (typeof body.id === "string") state.evidenceIds.push(body.id);
        return fulfillJson(route, { id: body.id }, 201);
      }
      if (path.startsWith("/api/ledger/evidence/") && method === "GET") {
        return route.fulfill({
          status: 200,
          contentType: "text/plain",
          body: "immutable-evidence",
        });
      }

      // Receiving (WF2)
      if (path === "/api/ledger/receiving-tasks" && method === "GET") {
        return fulfillJson(route, paged(state.receivingTasks));
      }
      const receivingDetailMatch = path.match(/^\/api\/ledger\/receiving\/([^/]+)$/);
      if (receivingDetailMatch && method === "GET") {
        const id = receivingDetailMatch[1];
        return fulfillJson(
          route,
          state.receivingTasks.find((t) => t.id === id) || state.receivingTasks[0],
        );
      }
      const receivingMeasureMatch = path.match(/^\/api\/ledger\/receiving\/([^/]+)\/measurements$/);
      if (receivingMeasureMatch && method === "POST") {
        const id = receivingMeasureMatch[1];
        const body = safeJson();
        const task = state.receivingTasks.find((t) => t.id === id);
        if (!task) return fulfillJson(route, { message: "Not found" }, 404);
        const itemsReq = (body.items || []) as Array<Record<string, unknown>>;
        const measuredVal = String(itemsReq[0]?.measuredValue || "5000");
        const expected = Number(task.expectedTotalKg);
        const actual = Number(measuredVal);
        const diffPct = expected > 0 ? Math.abs(expected - actual) / expected * 100 : 0;
        const outsideThreshold = diffPct > 2;
        const msId = nextUuid("72000000", ++state.seq);
        const taskItems = task.items as Array<Record<string, unknown>>;
        taskItems[0] = {
          ...taskItems[0],
          actualValue: measuredVal,
          actualUnit: String(itemsReq[0]?.measuredUnit || "KG"),
          actualKg: measuredVal,
        };
        const msList = task.measurementSets as Array<Record<string, unknown>>;
        msList.push({
          id: msId,
          recordedAt: new Date().toISOString(),
          capturedAt: body.capturedAt || new Date().toISOString(),
          observations: body.observations || "",
          threshold: task.effectiveThreshold,
          items: [
            {
              procurementItemId: itemsReq[0]?.procurementItemId,
              measuredValue: measuredVal,
              measuredUnit: String(itemsReq[0]?.measuredUnit || "KG"),
              actualKg: measuredVal,
            },
          ],
        });
        task.actualTotalKg = measuredVal;
        task.latestMeasurementSetId = msId;
        task.receivingVersion = Number(task.receivingVersion || 1) + 1;
        task.status = outsideThreshold ? "AWAITING_MANAGER_REVIEW" : "RECEIVED_MATCHED";
        task.usableStockKg = outsideThreshold ? "0" : measuredVal;
        return fulfillJson(route, task);
      }
      const receivingReviewMatch = path.match(/^\/api\/ledger\/receiving\/([^/]+)\/reviews$/);
      if (receivingReviewMatch && method === "POST") {
        const id = receivingReviewMatch[1];
        const body = safeJson();
        const task = state.receivingTasks.find((t) => t.id === id);
        if (!task) return fulfillJson(route, { message: "Not found" }, 404);
        const action = String(body.action);
        const reviews = task.reviews as Array<Record<string, unknown>>;
        reviews.push({
          id: nextUuid("73000000", ++state.seq),
          measurementSetId: body.measurementSetId,
          action,
          reason: body.reason,
          evidenceId: body.evidenceId,
          recordedAt: new Date().toISOString(),
        });
        task.receivingVersion = Number(task.receivingVersion || 1) + 1;
        if (action === "APPROVE_SHORTAGE") {
          task.status = "RECEIVED_SHORTAGE_APPROVED";
          task.usableStockKg = task.actualTotalKg;
        } else if (action === "REQUEST_REMEASUREMENT") {
          task.status = "REMEASUREMENT_REQUESTED";
        } else {
          task.status = "BLOCKED_UNRESOLVED";
        }
        return fulfillJson(route, task);
      }

      // Operations & Stock (WF2)
      if (path === "/api/ledger/lots" && method === "GET") {
        const stage = url.searchParams.get("stage");
        const search = (url.searchParams.get("search") || "").toLowerCase();
        const filtered = state.lots.filter(
          (l) =>
            (!stage || l.stage === stage) &&
            (!search || String(l.code).toLowerCase().includes(search)),
        );
        return fulfillJson(route, paged(filtered));
      }
      if (path.startsWith("/api/ledger/lots/") && method === "GET") {
        const id = path.split("/").pop();
        return fulfillJson(route, state.lots.find((l) => l.id === id) || state.lots[0]);
      }
      if (path === "/api/ledger/operations" && method === "GET") {
        return fulfillJson(route, paged(state.operations));
      }
      if (path === "/api/ledger/operations" && method === "POST") {
        const body = safeJson();
        const opId = String(body.id || nextUuid("84000000", ++state.seq));
        const op = {
          ...body,
          id: opId,
          version: "1",
          status: "DRAFT",
          varianceKg: "0",
          allowedVarianceKg: "80",
          confirmedVersion: null,
          boundCorrectionId: null,
        };
        state.operations.unshift(op);
        return fulfillJson(route, op, 201);
      }
      const opCommitMatch = path.match(/^\/api\/ledger\/operations\/([^/]+)\/commit$/);
      if (opCommitMatch && method === "POST") {
        const opId = opCommitMatch[1];
        const op = state.operations.find((o) => o.id === opId);
        if (op) op.status = "COMMITTED";
        return fulfillJson(route, { id: opId, code: "OP-20261203-01", status: "COMMITTED" });
      }
      if (path === "/api/ledger/notifications" || path === "/api/notifications") {
        return fulfillJson(route, paged([]));
      }

      // Export Orders & Blend Plans (WF3)
      if (path === "/api/export-orders" && method === "GET") {
        const q = (url.searchParams.get("q") || "").toLowerCase();
        const items = state.exportOrders.filter(
          (o) => !q || String(o.code).toLowerCase().includes(q),
        );
        return fulfillJson(route, paged(items));
      }
      if (path === "/api/export-orders" && method === "POST") {
        const body = safeJson();
        const orderId = WF_IDS.order1;
        const contId = WF_IDS.cont1;
        const contReq = ((body.containers || []) as Array<Record<string, unknown>>)[0] || {
          targetMass: "2000",
          unit: "KG",
        };
        const order = {
          id: orderId,
          code: "EXP-20261203-0001",
          marketId: body.marketId || WF_IDS.mktEu,
          commodityId: body.commodityId || WF_IDS.comRice,
          requiredRiceVarietyId: body.requiredRiceVarietyId || WF_IDS.varOm5451,
          requiredRiceVarietyName: "OM5451",
          requiredMassKg: String(body.requiredMass || "2000"),
          originalMass: String(body.requiredMass || "2000"),
          originalUnit: String(body.unit || "KG"),
          allocatedMassKg: String(contReq.targetMass || "2000"),
          remainingMassKg: "0",
          shippingFrom: body.shippingFrom || "2026-12-10",
          shippingTo: body.shippingTo || "2026-12-20",
          createdAt: new Date().toISOString(),
          version: 1,
          specificationVersion: 1,
          canEdit: true,
          limits: ((body.limits || []) as Array<Record<string, unknown>>).map((lim) => ({
            attributeId: lim.attributeId,
            attributeName: "Độ ẩm",
            attributeCode: "MOISTURE",
            minValue: lim.minValue ?? null,
            maxValue: lim.maxValue ?? null,
            unit: "%",
          })),
        };
        state.exportOrders.splice(0, state.exportOrders.length, order);
        state.containers.splice(0, state.containers.length, {
          id: contId,
          orderId,
          internalCode: "CTN-20261203-000006",
          targetMassKg: String(contReq.targetMass || "2000"),
          originalMass: String(contReq.targetMass || "2000"),
          originalUnit: String(contReq.unit || "KG"),
          loadedKg: "0",
          remainingKg: String(contReq.targetMass || "2000"),
          status: "PLANNED",
          containerNumber: "",
          sealNumber: "",
          version: 1,
          dossierAvailable: false,
        });
        return fulfillJson(route, order, 201, { etag: '"1"' });
      }
      const orderDetailMatch = path.match(/^\/api\/export-orders\/([^/]+)$/);
      if (orderDetailMatch && method === "GET") {
        const ord =
          state.exportOrders.find((o) => o.id === orderDetailMatch[1]) || state.exportOrders[0];
        if (!ord) return fulfillJson(route, { message: "Not found" }, 404);
        return fulfillJson(route, ord, 200, { etag: `"${String(ord.version || 1)}"` });
      }
      const orderContsMatch = path.match(/^\/api\/export-orders\/([^/]+)\/containers$/);
      if (orderContsMatch && method === "GET") {
        return fulfillJson(
          route,
          paged(state.containers.filter((c) => c.orderId === orderContsMatch[1])),
        );
      }
      const orderHistMatch = path.match(/^\/api\/export-orders\/([^/]+)\/history$/);
      if (orderHistMatch && method === "GET") {
        return fulfillJson(route, paged([]));
      }

      // Container planning & blend plans
      const contDetailMatch = path.match(/^\/api\/export-containers\/([^/]+)$/);
      if (contDetailMatch && method === "GET") {
        const c = state.containers.find((x) => x.id === contDetailMatch[1]) || state.containers[0];
        if (!c) return fulfillJson(route, { message: "Not found" }, 404);
        return fulfillJson(route, c, 200, { etag: `"${String(c.version || 1)}"` });
      }
      if (path.endsWith("/planning-context") && method === "GET") {
        const c = state.containers[0];
        return fulfillJson(route, {
          containerId: c?.id || WF_IDS.cont1,
          orderVersion: 1,
          containerVersion: Number(c?.version || 1),
          canCreateDraft: true,
          allowedTargetProducts: ["BLENDED_RICE"],
          missingDependencies: [],
          quantityStepKg: "1",
        });
      }
      if (path.endsWith("/blend-plans/drafts") && method === "POST") {
        const body = safeJson();
        const plan = {
          id: WF_IDS.plan1,
          orderId: WF_IDS.order1,
          containerId: WF_IDS.cont1,
          specificationId: "spec-1",
          versionNo: 1,
          version: 1,
          status: "DRAFT",
          targetMassKg: "2000",
          targetProductIdentity: String(body.targetProductIdentity || "BLENDED_RICE"),
          demandSnapshot: "snap-1",
          createdAt: new Date().toISOString(),
          cancelledAt: null,
          demandCurrent: true,
          demandChanged: false,
          canCancel: true,
          hasProposal: false,
        };
        state.blendPlans.splice(0, state.blendPlans.length, plan);
        return fulfillJson(route, plan, 201);
      }
      if (path.endsWith("/blend-plans") && method === "GET") {
        return fulfillJson(route, paged(state.blendPlans));
      }
      if (path.includes("/candidates") && method === "GET") {
        return fulfillJson(route, {
          ...paged([
            {
              lotId: WF_IDS.lotHead1,
              lotCode: "HDR-20261203-000063",
              locationId: WF_IDS.locStore1,
              locationName: "Kho Gạo 1",
              availableKg: "3000",
              stockKind: "BLEND_INPUT",
              productIdentity: "HEAD_RICE",
              inventoryEligible: true,
              candidateRevision: "rev-1",
              restrictions: [],
              reasons: [],
              riceVariety: "OM5451",
              varietyStatus: "SINGLE",
              varietyCompatible: true,
            },
          ]),
          scopeRevision: "scope-rev-1",
          summary: {
            inventoryEligibleCount: 1,
            inventoryEligibleMassKg: "3000",
            directProductAvailableMassKg: "0",
            excludedCount: 0,
            inventoryShortfallKg: "0",
          },
          requiredRiceVarietyId: WF_IDS.varOm5451,
          requiredRiceVarietyName: "OM5451",
        });
      }
      if (path === `/api/blend-plans/${WF_IDS.plan1}` && method === "GET") {
        return fulfillJson(route, state.blendPlans[0] || { id: WF_IDS.plan1 });
      }
      if (path === `/api/blend-plans/${WF_IDS.plan1}/preview` && method === "POST") {
        const preview = {
          outcome: "MASS_COVERED",
          reasons: [],
          assessmentStatus: "PASS",
          previewReference: "prev-ref-1",
          expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
          canPropose: true,
          quantityStepKg: "1",
          requiredRiceVarietyId: WF_IDS.varOm5451,
          requiredRiceVarietyName: "OM5451",
          predictedOutputKg: "2000",
          selection: {
            mode: "BLEND_INPUT_STOCK",
            compatibilityPolicyId: "compat-1",
            selectedMassKg: "2000",
            allocations: [
              {
                lotId: WF_IDS.lotHead1,
                lotCode: "HDR-20261203-000063",
                locationId: WF_IDS.locStore1,
                locationName: "Kho Gạo 1",
                quantityKg: "2000",
              },
            ],
          },
          assessmentFindings: [
            {
              code: "OUTPUT_MASS",
              status: "PASS",
              actual: "2000",
              limit: "2000",
              unit: "kg",
            },
            {
              code: "RESIDUE_LIMIT",
              status: "PASS",
              reference: WF_IDS.subTri,
              substanceName: "Tricyclazole",
              substanceCode: "TRI001",
              actual: "0.008",
              limit: "0.01",
              unit: "mg/kg",
            },
          ],
        };
        return fulfillJson(route, preview);
      }
      if (path === `/api/blend-plans/${WF_IDS.plan1}/propose` && method === "POST") {
        const plan = state.blendPlans[0];
        if (plan) {
          plan.hasProposal = true;
          plan.status = "PROPOSED";
          plan.canCancel = false;
        }
        state.proposals.set(WF_IDS.plan1, {
          id: WF_IDS.proposal1,
          planId: WF_IDS.plan1,
          previewId: "prev-ref-1",
          proposedAt: new Date().toISOString(),
          freshness: "CURRENT",
          freshnessReasons: [],
          demandCurrent: true,
          stockAndEvidenceCurrent: true,
          stockReserved: false,
          assessment: {
            assessmentStatus: "PASS",
            outcome: "MASS_COVERED",
            predictedOutputKg: "2000",
            selection: {
              mode: "BLEND_INPUT_STOCK",
              selectedMassKg: "2000",
              allocations: [
                {
                  lotId: WF_IDS.lotHead1,
                  lotCode: "HDR-20261203-000063",
                  locationId: WF_IDS.locStore1,
                  locationName: "Kho Gạo 1",
                  quantityKg: "2000",
                },
              ],
            },
            assessmentFindings: [
              {
                code: "OUTPUT_MASS",
                status: "PASS",
                actual: "2000",
                limit: "2000",
                unit: "kg",
              },
              {
                code: "RESIDUE_LIMIT",
                status: "PASS",
                reference: WF_IDS.subTri,
                substanceName: "Tricyclazole",
                substanceCode: "TRI001",
                actual: "0.008",
                limit: "0.01",
                unit: "mg/kg",
              },
            ],
          },
        });
        state.decisions.set(WF_IDS.plan1, {
          planId: WF_IDS.plan1,
          proposalId: WF_IDS.proposal1,
          status: "PENDING",
          decisionVersion: 1,
          actorId: null,
          recordedAt: null,
          reason: null,
          activeApproval: false,
          reservation: {
            status: "NOT_RESERVED",
            reservedKg: "0",
            releasedKg: "0",
            consumedKg: "0",
            remainingKg: "0",
            lines: [],
          },
        });
        return fulfillJson(route, { id: WF_IDS.proposal1, planId: WF_IDS.plan1 }, 201);
      }
      if (path === `/api/blend-plans/${WF_IDS.plan1}/proposal` && method === "GET") {
        return fulfillJson(route, state.proposals.get(WF_IDS.plan1) || {}, 200, { etag: '"1"' });
      }
      if (path === `/api/blend-plans/${WF_IDS.plan1}/decision` && method === "GET") {
        return fulfillJson(route, state.decisions.get(WF_IDS.plan1) || {}, 200, { etag: '"1"' });
      }
      if (path === `/api/blend-plans/${WF_IDS.plan1}/approve` && method === "POST") {
        const decision = {
          planId: WF_IDS.plan1,
          proposalId: WF_IDS.proposal1,
          status: "APPROVED",
          decisionVersion: 2,
          actorId: "u-cm",
          recordedAt: new Date().toISOString(),
          reason: null,
          activeApproval: true,
          reservation: {
            status: "HELD",
            reservedKg: "2000",
            releasedKg: "0",
            consumedKg: "0",
            remainingKg: "2000",
            lines: [
              {
                lotId: WF_IDS.lotHead1,
                locationId: WF_IDS.locStore1,
                locationName: "Kho Gạo 1",
                reservedKg: "2000",
                releasedKg: "0",
                consumedKg: "0",
                remainingKg: "2000",
              },
            ],
          },
        };
        state.decisions.set(WF_IDS.plan1, decision);
        const prop = state.proposals.get(WF_IDS.plan1);
        if (prop) prop.stockReserved = true;
        return fulfillJson(route, decision);
      }

      // Container Execution, Production, QC, Closure & Dossier (WF3)
      const buildExecution = () => {
        const c = state.containers[0] || {
          id: WF_IDS.cont1,
          orderId: WF_IDS.order1,
          internalCode: "CTN-20261203-000006",
          targetMassKg: "2000",
          loadedKg: "0",
          remainingKg: "2000",
          status: "PLANNED",
          version: 1,
          containerNumber: "",
          sealNumber: "",
          dossierAvailable: false,
        };
        const decision = state.decisions.get(WF_IDS.plan1);
        const prodState = String(state.production.state || "NOT_REQUESTED");
        const remaining = Number(c.remainingKg ?? c.targetMassKg ?? 0);
        const outputId = state.production.outputId as string | null;
        const allocations =
          prodState === "APPROVED" && outputId
            ? [
                {
                  lotId: outputId,
                  lotCode: String(state.production.outputCode || "BLD-20261203-000062"),
                  locationId: WF_IDS.locStore2,
                  reservedKg: "2000",
                  remainingKg: String(remaining),
                  restricted: false,
                  loadingPositionReady: true,
                },
              ]
            : [
                {
                  lotId: WF_IDS.lotHead1,
                  lotCode: "HDR-20261203-000063",
                  locationId: WF_IDS.locStore1,
                  reservedKg: "2000",
                  remainingKg: "2000",
                  restricted: false,
                  loadingPositionReady: false,
                },
              ];
        const phase = remaining === 0 && c.status !== "PLANNED" ? "CLOSE" : "LOADING";
        return {
          container: {
            id: c.id,
            orderId: c.orderId,
            code: c.internalCode,
            companyId: WF_IDS.orgCust,
            targetKg: String(c.targetMassKg),
            loadedKg: String(c.loadedKg || "0"),
            remainingKg: String(remaining),
            status: String(c.status),
            version: Number(c.version || 1),
            facilityId: WF_IDS.fac1,
            containerNumber: String(c.containerNumber || ""),
            sealNumber: String(c.sealNumber || ""),
            dossierAvailable: Boolean(c.dossierAvailable),
            holds: [],
            loads: Number(c.loadedKg || 0) > 0
              ? [
                  {
                    id: "load-1",
                    loadedAt: "2026-12-03T11:30:00Z",
                    quantityKg: String(c.loadedKg),
                    lines: [
                      {
                        lotId: outputId || WF_IDS.lotBlend1,
                        locationId: WF_IDS.locStore2,
                        quantityKg: String(c.loadedKg),
                      },
                    ],
                  },
                ]
              : [],
            approval: decision?.status === "APPROVED"
              ? {
                  proposalId: WF_IDS.proposal1,
                  planId: WF_IDS.plan1,
                  decisionVersion: Number(decision.decisionVersion || 2),
                  mode: "BLEND_INPUT_STOCK",
                  productionState: prodState,
                  allocations,
                }
              : null,
          },
          readiness: {
            phase,
            checkedAt: new Date().toISOString(),
            assessmentStatus:
              phase === "CLOSE" || prodState === "APPROVED" ? "PASS" : "FAIL",
            findings: [],
          },
        };
      };

      if (path.endsWith("/execution") && method === "GET") {
        return fulfillJson(route, buildExecution());
      }
      if (path.endsWith("/execution/history") && method === "GET") {
        return fulfillJson(route, paged([]));
      }
      if (path.endsWith("/execution/loads") && method === "POST") {
        const body = safeJson();
        const lines = (body.lines || []) as Array<Record<string, unknown>>;
        const loaded = lines.reduce((sum, l) => sum + Number(l.quantityKg || 0), 0);
        const c = state.containers[0];
        if (c) {
          c.loadedKg = String(loaded);
          c.remainingKg = String(Math.max(0, Number(c.targetMassKg) - loaded));
          c.status = "LOADING";
          c.version = Number(c.version || 1) + 1;
        }
        return fulfillJson(route, buildExecution().container);
      }
      if (path.endsWith("/execution/metadata") && method === "POST") {
        const body = safeJson();
        const c = state.containers[0];
        if (c) {
          c.containerNumber = String(body.containerNumber || "");
          c.sealNumber = String(body.sealNumber || "");
          c.version = Number(c.version || 1) + 1;
        }
        return fulfillJson(route, buildExecution().container);
      }
      if (path.endsWith("/execution/close") && method === "POST") {
        const c = state.containers[0];
        if (c) {
          c.status = "CLOSED";
          c.dossierAvailable = true;
          c.remainingKg = "0";
          c.version = Number(c.version || 1) + 1;
        }
        return fulfillJson(route, buildExecution().container);
      }
      if (path.endsWith("/execution/dossier") && method === "GET") {
        const c = state.containers[0];
        return fulfillJson(route, {
          schemaVersion: 2,
          containerId: c?.id || WF_IDS.cont1,
          orderId: WF_IDS.order1,
          containerNumber: String(c?.containerNumber || "MSCU1234567"),
          sealNumber: String(c?.sealNumber || "SEAL9988"),
          targetKg: String(c?.targetMassKg || "2000"),
          closedAt: "2026-12-03T12:00:00Z",
          closedBy: "u-eo",
          redacted: false,
          assessment: {
            assessmentStatus: "PASS",
            checkedAt: "2026-12-03T12:00:00Z",
            findings: [],
          },
          lines: [
            {
              id: "dline-1",
              lot_id: WF_IDS.lotBlend1,
              location_id: WF_IDS.locStore2,
              quantity_kg: "2000",
            },
          ],
          loads: [],
          sourceContributions: [
            {
              sourceLotId: WF_IDS.sourceLot1,
              quantityKg: "2000",
              percentage: "100",
            },
          ],
        });
      }

      if (path === "/api/container-work-items") {
        return fulfillJson(route, {
          items: [
            {
              containerId: WF_IDS.cont1,
              code: "CTN-20261203-000006",
              facilityId: WF_IDS.fac1,
              state: String(state.production.state || "REQUESTED"),
              proposalId: WF_IDS.proposal1,
              mode: "BLEND_INPUT_STOCK",
            },
          ],
        });
      }
      if (path === "/api/container-production") {
        return fulfillJson(route, {
          items: [
            {
              containerId: WF_IDS.cont1,
              code: "CTN-20261203-000006",
              facilityId: WF_IDS.fac1,
              state: String(state.production.state || "REQUESTED"),
              version: Number(state.production.version || 1),
            },
          ],
        });
      }
      if (path.endsWith("/workflow") && method === "GET") {
        const c = state.containers[0];
        return fulfillJson(route, {
          containerId: c?.id || WF_IDS.cont1,
          version: Number(c?.version || 1),
          ownerId: WF_IDS.orgCust,
          status: String(c?.status || "PLANNED"),
          documents: state.documents,
          supplements: [],
          holdResponses: [],
          reviews: [],
          proposals: [
            {
              id: WF_IDS.proposal1,
              planId: WF_IDS.plan1,
              version: 1,
              context: {
                facilityId: WF_IDS.fac1,
                mode: "BLEND_INPUT_STOCK",
                remainingProductionKg: "2000",
                outputs: [],
              },
            },
          ],
          handoffs: [],
          holds: [],
        });
      }
      if (path.endsWith("/workflow/documents/packing-list") && method === "POST") {
        const doc = {
          id: WF_IDS.docPacking1,
          documentType: "PACKING_LIST",
          version: 1,
          filename: "CTN-20261203-000006-packing-list.pdf",
          contentType: "application/pdf",
          sha256: "abc123",
          reason: "Sinh tự động từ hồ sơ niêm phong",
          recordedAt: new Date().toISOString(),
          origin: "GENERATED",
        };
        state.documents.splice(0, state.documents.length, doc);
        return fulfillJson(route, {
          containerId: WF_IDS.cont1,
          version: Number(state.containers[0]?.version || 1) + 1,
          documents: state.documents,
          supplements: [],
          reviews: [],
          handoffs: [],
        });
      }
      if (path.endsWith("/production") && method === "GET") {
        return fulfillJson(route, state.production);
      }
      if (path.endsWith("/production/request") && method === "POST") {
        state.production = {
          ...state.production,
          state: "REQUESTED",
          version: Number(state.production.version || 1) + 1,
          proposalId: WF_IDS.proposal1,
          inputs: [
            {
              lotId: WF_IDS.lotHead1,
              lotCode: "HDR-20261203-000063",
              locationId: WF_IDS.locStore1,
              quantityKg: "2000",
              approvedKg: "2000",
              poolRevision: 1,
            },
          ],
        };
        return fulfillJson(route, state.production);
      }
      if (path.endsWith("/production/draft") && method === "POST") {
        const body = safeJson();
        state.production = {
          ...state.production,
          state: "DRAFT",
          version: Number(state.production.version || 1) + 1,
          operation: body.draft || null,
        };
        return fulfillJson(route, state.production);
      }
      if (path.endsWith("/production/commit") && method === "POST") {
        state.production = {
          ...state.production,
          state: "PRODUCED",
          version: Number(state.production.version || 1) + 1,
          operationId: WF_IDS.opBlend1,
          outputId: WF_IDS.lotBlend1,
          outputCode: "BLD-20261203-000062",
        };
        if (!state.lots.some((l) => l.id === WF_IDS.lotBlend1)) {
          state.lots.unshift({
            id: WF_IDS.lotBlend1,
            code: "BLD-20261203-000062",
            stage: "BLENDED_RICE",
            productIdentity: "BLENDED_RICE",
            riceVarietyId: WF_IDS.varOm5451,
            riceVariety: "OM5451",
            varietyStatus: "SINGLE",
            ownerId: WF_IDS.orgCust,
            ownerName: "Công ty Lúa Gạo Mekong",
            commodityId: WF_IDS.comRice,
            commodityName: "Gạo phối trộn",
            positions: [
              {
                facilityId: WF_IDS.fac1,
                locationId: WF_IDS.locStore2,
                quantityKg: "2000",
                availableKg: "2000",
                poolRevision: 1,
              },
            ],
            restrictions: [],
            sourceComposition: [],
            history: paged([]),
          });
        }
        return fulfillJson(route, state.production);
      }
      if (path.endsWith("/production/approve") && method === "POST") {
        state.production = {
          ...state.production,
          state: "APPROVED",
          version: Number(state.production.version || 1) + 1,
        };
        return fulfillJson(route, state.production);
      }

      // Output QC Observations (WF3)
      if (path === "/api/ledger/planning-quality-observations") {
        if (method === "GET") return fulfillJson(route, state.qualityObservations);
        if (method === "POST") {
          const body = safeJson();
          state.qualityObservations.unshift(body);
          return fulfillJson(route, body, 201);
        }
      }

      // Traceability & Lab (WF4)
      if (path === "/api/ledger/trace/starts" && method === "GET") {
        const mode = url.searchParams.get("Mode") || "all";
        const search = (url.searchParams.get("Search") || "").toLowerCase();
        const allStarts = [
          { id: WF_IDS.lotRaw1, code: "RAW-20261203-000063", stage: "RAW_PADDY" },
          { id: WF_IDS.lotHead1, code: "HDR-20261203-000063", stage: "HEAD_RICE" },
          { id: WF_IDS.lotBroken1, code: "BRK-20261203-000063", stage: "BROKEN_RICE" },
        ];
        const filtered = allStarts.filter((it) => {
          if (mode === "sources" && it.stage !== "RAW_PADDY") return false;
          if (mode === "pools" && it.stage === "RAW_PADDY") return false;
          if (search && !it.code.toLowerCase().includes(search)) return false;
          return true;
        });
        return fulfillJson(route, { items: filtered, totalCount: filtered.length });
      }
      if (path === "/api/ledger/trace" && method === "POST") {
        const body = safeJson();
        state.traceRequests.push({ path, body });
        const dir = body.direction === "backward" ? "backward" : "forward";
        const lotId = String(body.lotId || WF_IDS.lotRaw1);
        return fulfillJson(route, buildTraceResult(dir, lotId));
      }
      if (path === "/api/ledger/trace/from-lab" && method === "POST") {
        const body = safeJson();
        state.traceRequests.push({ path, body });
        return fulfillJson(
          route,
          buildTraceResult("forward", WF_IDS.lotRaw1, {
            reportId: String(body.reportId || WF_IDS.labReport1),
            resultId: String(body.resultId || WF_IDS.labResult1),
            lotId: WF_IDS.lotRaw1,
          }),
        );
      }
      if (path.endsWith("/execution/trace") && method === "POST") {
        state.traceRequests.push({ path, body: safeJson() });
        const c = state.containers[0];
        return fulfillJson(route, {
          id: c?.id || WF_IDS.cont1,
          orderId: WF_IDS.order1,
          code: String(c?.internalCode || "CTN-20261203-000006"),
          status: String(c?.status || "CLOSED"),
          targetKg: "2000",
          loadedKg: "2000",
          remainingKg: "0",
          containerNumber: String(c?.containerNumber || "MSCU1234567"),
          sealNumber: String(c?.sealNumber || "SEAL9988"),
          traceId: WF_IDS.trace1,
          asOf: "2026-12-03T12:00:00Z",
          schemaVersion: 2,
          complete: true,
          findings: [],
          holds: [],
          sourceContributions: [
            {
              sourceLotId: WF_IDS.sourceLot1,
              quantityKg: "2000",
              percentage: "100",
              status: "MATCHED",
              provenance: buildSourceProvenance(),
            },
          ],
          graph: {
            asOf: "2026-12-03T12:00:00Z",
            lots: buildTraceResult("backward", WF_IDS.lotHead1).lots,
            edges: buildTraceResult("backward", WF_IDS.lotHead1).edges,
            operations: buildTraceResult("backward", WF_IDS.lotHead1).operations,
            custodyEvents: [],
            actualContainers: buildTraceResult("backward", WF_IDS.lotHead1).actualContainers,
            corrections: [],
            loadingEdges: buildTraceResult("backward", WF_IDS.lotHead1).loadingEdges,
          },
        });
      }
      if (path === "/api/lab-reports" && method === "GET") {
        return fulfillJson(route, paged([labReport]));
      }
      if (path.endsWith(`/lab-reports/${WF_IDS.labReport1}/file`) && method === "GET") {
        return route.fulfill({
          status: 200,
          headers: { "content-type": "application/pdf" },
          body: Buffer.from("%PDF-1.4\n%e2e-lab-report\n"),
        });
      }
      if (path.startsWith("/api/lab-reports/") && method === "GET") {
        return fulfillJson(route, labReport);
      }
      if (path === "/api/ledger/holds" && method === "POST") {
        state.holdsCreated.push(safeJson());
        return fulfillJson(route, { id: "hold-new" }, 201);
      }

      return fulfillJson(route, paged([]));
    },
  );
}

export async function seedWorkflowPage(page: Page, role: MockRole, language: "vi" | "en" = "vi") {
  const user = WORKFLOW_USERS[role];
  const jwt = createMockJwt(user);
  await page.addInitScript(
    ({ token, userJson, language }) => {
      document.cookie = `grainledger_access_token=${encodeURIComponent(token)}; path=/; SameSite=Lax`;
      document.cookie = `grainledger_refresh_token=refresh-e2e-token; path=/; SameSite=Lax`;
      document.cookie = `grainledger_user=${encodeURIComponent(userJson)}; path=/; SameSite=Lax`;
      localStorage.setItem("grainledger_lang", language);
    },
    {
      token: jwt,
      language,
      userJson: JSON.stringify({ ...user, isActive: true, hasAssignedRole: true }),
    },
  );
}
