import type { BrowserContext, Page, Route } from "@playwright/test";

export type MockRole =
  | "MILL_ADMIN"
  | "MILL_MANAGER"
  | "MILL_OPERATOR"
  | "CUSTOMER_PROCUREMENT_OFFICER"
  | "CUSTOMER_MANAGER"
  | "CUSTOMER_EXPORT_OFFICER"
  | "AUTHORIZED_STOCK_VIEWER";

interface MockUserConfig {
  id: string;
  email: string;
  displayName: string;
  role: MockRole;
  organizationId: string;
  organizationName: string;
  permissions: string[];
}

export const MOCK_USERS: Record<MockRole, MockUserConfig> = {
  MILL_ADMIN: {
    id: "u-admin",
    email: "admin@grainledger.test",
    displayName: "Quản trị Nhà máy",
    role: "MILL_ADMIN",
    organizationId: "org-mill",
    organizationName: "Nhà máy Thốt Nốt",
    permissions: [
      "platform.configure",
      "identity.manage",
      "mrl.manage",
      "mrl.read",
      "history.read",
    ],
  },
  MILL_MANAGER: {
    id: "u-mm",
    email: "mm@grainledger.test",
    displayName: "Quản lý Nhà máy",
    role: "MILL_MANAGER",
    organizationId: "org-mill",
    organizationName: "Nhà máy Thốt Nốt",
    permissions: [
      "stock.read",
      "lots.read.tenant",
      "lots.receive",
      "receiving.reconcile",
      "conversions.confirm",
      "corrections.reconcile",
      "holds.process",
      "trace.read.tenant",
    ],
  },
  MILL_OPERATOR: {
    id: "u-mo",
    email: "mo@grainledger.test",
    displayName: "Nhân viên Vận hành",
    role: "MILL_OPERATOR",
    organizationId: "org-mill",
    organizationName: "Nhà máy Thốt Nốt",
    permissions: [
      "stock.read",
      "lots.read.tenant",
      "lots.receive",
      "conversions.write",
      "holds.process",
      "blend.quality-evidence.manage",
    ],
  },
  CUSTOMER_PROCUREMENT_OFFICER: {
    id: "u-po",
    email: "po@grainledger.test",
    displayName: "Cán bộ Thu mua",
    role: "CUSTOMER_PROCUREMENT_OFFICER",
    organizationId: "org-cust",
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
    email: "cm@grainledger.test",
    displayName: "Quản lý Chất lượng",
    role: "CUSTOMER_MANAGER",
    organizationId: "org-cust",
    organizationName: "Công ty Lúa Gạo Mekong",
    permissions: [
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
    ],
  },
  CUSTOMER_EXPORT_OFFICER: {
    id: "u-eo",
    email: "eo@grainledger.test",
    displayName: "Nhân viên Xuất khẩu",
    role: "CUSTOMER_EXPORT_OFFICER",
    organizationId: "org-cust",
    organizationName: "Công ty Lúa Gạo Mekong",
    permissions: [
      "export-orders.read",
      "export-orders.write",
      "blend.propose",
      "containers.write",
      "stock.read",
    ],
  },
  AUTHORIZED_STOCK_VIEWER: {
    id: "u-sv",
    email: "viewer@grainledger.test",
    displayName: "Người xem Tồn kho",
    role: "AUTHORIZED_STOCK_VIEWER",
    organizationId: "org-cust",
    organizationName: "Công ty Lúa Gạo Mekong",
    permissions: ["stock.read", "lots.read.tenant"],
  },
};

function encodeBase64Url(obj: object): string {
  const bytes = Buffer.from(JSON.stringify(obj), "utf8");
  return bytes
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function createMockJwt(user: MockUserConfig): string {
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
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  });
}

function paged<T>(items: T[], page = 1, pageSize = 50) {
  return {
    items,
    page,
    pageSize,
    totalCount: items.length,
    hasMore: false,
  };
}

export interface MockState {
  currentUser: MockUserConfig | null;
  organizations: Array<{
    id: string;
    name: string;
    kind: "Mill" | "Customer";
    version: number;
    canEdit: boolean;
    canDelete: boolean;
  }>;
  farmers: Array<{
    id: string;
    code: string;
    name: string;
    contact?: string;
    phoneNumber?: string;
    address?: string;
    version: number;
    canEdit: boolean;
    canDelete: boolean;
  }>;
  procurements: Array<Record<string, unknown>>;
  receivingTasks: Array<Record<string, unknown>>;
  holds: Array<Record<string, unknown>>;
  blendDecisionStatus: "NONE" | "APPROVED";
}

export async function installMockApi(
  context: BrowserContext,
  initialRole?: MockRole,
): Promise<MockState> {
  const state: MockState = {
    currentUser: initialRole ? MOCK_USERS[initialRole] : null,
    organizations: [
      {
        id: "org-mill",
        name: "Nhà máy Thốt Nốt",
        kind: "Mill",
        version: 1,
        canEdit: true,
        canDelete: false,
      },
      {
        id: "org-cust",
        name: "Công ty Lúa Gạo Mekong",
        kind: "Customer",
        version: 1,
        canEdit: true,
        canDelete: false,
      },
    ],
    farmers: [
      {
        id: "farmer-1",
        code: "FRM-001",
        name: "Nguyễn Văn An",
        contact: "0901234567",
        phoneNumber: "0901234567",
        address: "Thốt Nốt, Cần Thơ",
        version: 1,
        canEdit: true,
        canDelete: false,
      },
    ],
    procurements: [
      {
        id: "rec-1",
        code: "PRC-2026-001",
        farmerId: "farmer-1",
        farmerName: "Nguyễn Văn An",
        receivedAt: "2026-12-05T08:00:00Z",
        totalQuantityKg: 5000,
        totalNetMassKg: "5000",
        status: "COMMITTED",
      },
    ],
    receivingTasks: [
      {
        id: "task-1",
        code: "PRC-2026-001",
        ownerCompanyId: "org-cust",
        ownerCompanyName: "Công ty Lúa Gạo Mekong",
        facilityId: "fac-1",
        facilityName: "Nhà máy Thốt Nốt",
        receivingLocationName: "Trạm tiếp nhận 1",
        status: "PENDING_ARRIVAL",
        receivedAt: "2026-12-05T08:00:00Z",
        expectedTotalKg: "5000",
        actualTotalKg: null,
        usableStockKg: "0",
        receivingVersion: 1,
        latestMeasurementSetId: null,
        effectiveThreshold: { percentage: "1.0", source: "SYSTEM_DEFAULT" },
        items: [
          {
            id: "line-1",
            lineNo: 1,
            lotCode: "RAW-ST25-01",
            riceVarietyId: "var-st25",
            riceVariety: "ST25",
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
    ],
    holds: [
      {
        id: "hold-1",
        lotId: "lot-st25",
        lotCode: "DRY-ST25-01",
        reason: "Kiểm tra lại dư lượng IPT002 trước đóng container",
        status: "OPEN",
        ownerId: "org-cust",
        ownerName: "Công ty Lúa Gạo Mekong",
        response: null,
        createdAt: "2026-12-05T10:00:00Z",
        evidenceId: null,
      },
    ],
    blendDecisionStatus: "NONE",
  };

  const lotsFixture = [
    {
      id: "lot-st25",
      code: "DRY-ST25-01",
      stage: "DRIED_PADDY",
      productIdentity: "DRIED_PADDY",
      riceVarietyId: "var-st25",
      riceVariety: "ST25",
      varietyStatus: "SINGLE",
      ownerId: "org-cust",
      ownerName: "Công ty Lúa Gạo Mekong",
      commodityId: "com-paddy",
      commodityName: "Lúa khô",
      positions: [
        {
          facilityId: "fac-1",
          locationId: "loc-1",
          quantityKg: "5000",
          availableKg: "5000",
          poolRevision: 1,
        },
      ],
      restrictions: [],
      sourceComposition: [],
      history: paged([]),
    },
    {
      id: "lot-om18",
      code: "DRY-OM18-01",
      stage: "DRIED_PADDY",
      productIdentity: "DRIED_PADDY",
      riceVarietyId: "var-om18",
      riceVariety: "OM18",
      varietyStatus: "SINGLE",
      ownerId: "org-cust",
      ownerName: "Công ty Lúa Gạo Mekong",
      commodityId: "com-paddy",
      commodityName: "Lúa khô",
      positions: [
        {
          facilityId: "fac-1",
          locationId: "loc-1",
          quantityKg: "3000",
          availableKg: "3000",
          poolRevision: 1,
        },
      ],
      restrictions: [],
      sourceComposition: [],
      history: paged([]),
    },
    {
      id: "lot-mixed",
      code: "BLD-MIX-01",
      stage: "BLENDED_RICE",
      productIdentity: "BLENDED_RICE",
      riceVarietyId: null,
      riceVariety: null,
      varietyStatus: "MIXED",
      ownerId: "org-cust",
      ownerName: "Công ty Lúa Gạo Mekong",
      commodityId: "com-rice",
      commodityName: "Gạo nguyên",
      positions: [
        {
          facilityId: "fac-1",
          locationId: "loc-2",
          quantityKg: "2000",
          availableKg: "2000",
          poolRevision: 1,
        },
      ],
      restrictions: [],
      sourceComposition: [],
      history: paged([]),
    },
  ];

  const setupFixture = {
    facilities: [{ id: "fac-1", name: "Nhà máy Thốt Nốt", version: "1" }],
    locations: [
      {
        id: "loc-1",
        facilityId: "fac-1",
        name: "Silo S1",
        kind: "STORE",
        cleared: true,
        mixedBulk: false,
        ownerId: "org-cust",
        version: "1",
      },
      {
        id: "loc-2",
        facilityId: "fac-1",
        name: "Kho Gạo 1",
        kind: "STORE",
        cleared: true,
        mixedBulk: true,
        ownerId: "org-cust",
        version: "1",
      },
    ],
    equipment: [
      { id: "eq-1", facilityId: "fac-1", name: "Dây chuyền Xay 01", version: "1" },
    ],
    policies: [
      {
        id: "pol-mill",
        facilityId: "fac-1",
        kind: "MILLING",
        tolerancePercent: "0.5",
        effectiveFrom: "2026-01-01T00:00:00Z",
        evidenceId: "ev-pol",
      },
      {
        id: "pol-dry",
        facilityId: "fac-1",
        kind: "DRYING",
        tolerancePercent: "0.5",
        effectiveFrom: "2026-01-01T00:00:00Z",
        evidenceId: "ev-pol",
      },
    ],
    commodities: [
      { id: "com-paddy", name: "Lúa khô" },
      { id: "com-rice", name: "Gạo nguyên" },
    ],
    owners: [{ id: "org-cust", name: "Công ty Lúa Gạo Mekong" }],
    assignments: [],
    compatibilities: [],
    mixedBulkPolicies: [],
  };

  await context.route("**/health", (route) => fulfillJson(route, { ok: true }));

  await context.route(
    (url) => url.pathname.startsWith("/api/"),
    async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const method = req.method().toUpperCase();

    if (path === "/api/auth/login" && method === "POST") {
      const body = req.postDataJSON() as { email?: string; password?: string };
      const found = Object.values(MOCK_USERS).find(
        (u) => u.email.toLowerCase() === (body?.email || "").toLowerCase(),
      );
      if (!found || body?.password === "WrongPass123!") {
        return fulfillJson(route, { message: "Invalid email or password" }, 401);
      }
      state.currentUser = found;
      const accessToken = createMockJwt(found);
      return fulfillJson(route, {
        accessToken,
        refreshToken: "refresh-e2e-token",
        tokenType: "Bearer",
        expiresIn: 86400,
        user: { ...found, hasAssignedRole: true, isActive: true },
      });
    }

    if (path === "/api/auth/session" && method === "GET") {
      if (!state.currentUser) {
        return fulfillJson(route, { message: "Unauthorized" }, 401);
      }
      return fulfillJson(route, {
        ...state.currentUser,
        hasAssignedRole: true,
        isActive: true,
      });
    }

    if (path === "/api/auth/logout" && method === "POST") {
      state.currentUser = null;
      return route.fulfill({ status: 204, body: "" });
    }

    // Catalogs & references
    if (path === "/api/markets") {
      return fulfillJson(route, paged([{ id: "mkt-eu", code: "EU", name: "Châu Âu (EU)", isActive: true }]));
    }
    if (path === "/api/commodities") {
      return fulfillJson(
        route,
        paged([
          { id: "com-paddy", code: "PADDY", name: "Lúa", isActive: true },
          { id: "com-rice", code: "RICE", name: "Gạo", isActive: true },
        ]),
      );
    }
    if (path === "/api/rice-varieties") {
      return fulfillJson(
        route,
        paged([
          { id: "var-st25", code: "ST25", name: "ST25", isActive: true },
          { id: "var-om18", code: "OM18", name: "OM18", isActive: true },
        ]),
      );
    }
    if (path === "/api/active-substances") {
      return fulfillJson(
        route,
        paged([{ id: "sub-ipt", code: "IPT002", name: "Isoprothiolane", isActive: true }]),
      );
    }
    if (path === "/api/quality-attributes") {
      return fulfillJson(
        route,
        paged([{ id: "attr-moisture", code: "MOISTURE", name: "Độ ẩm", unit: "%", isActive: true }]),
      );
    }
    if (path === "/api/units") {
      return fulfillJson(route, paged([{ id: "u-kg", code: "KG", name: "Kilogram", kgFactor: "1" }]));
    }

    // Admin
    if (path === "/api/admin/organizations") {
      if (method === "GET") {
        return fulfillJson(route, state.organizations);
      }
      if (method === "POST") {
        const body = req.postDataJSON() as { name: string; kind: "Mill" | "Customer" };
        const created = {
          id: `org-${state.organizations.length + 1}`,
          name: body.name,
          kind: body.kind,
          version: 1,
          canEdit: true,
          canDelete: false,
        };
        state.organizations.push(created);
        return fulfillJson(route, created, 201);
      }
    }

    // Field & Procurement
    if (path === "/api/farmers") {
      if (method === "GET") return fulfillJson(route, paged(state.farmers));
      if (method === "POST") {
        const body = req.postDataJSON() as { payload?: { name?: string; contact?: string } };
        const created = {
          id: `farmer-${state.farmers.length + 1}`,
          code: `FRM-00${state.farmers.length + 1}`,
          name: body.payload?.name || "Nông hộ mới",
          contact: body.payload?.contact || "",
          phoneNumber: body.payload?.contact || "",
          address: "Cần Thơ",
          version: 1,
          canEdit: true,
          canDelete: false,
        };
        state.farmers.unshift(created);
        return fulfillJson(route, created, 201);
      }
    }
    if (path === "/api/plots") {
      return fulfillJson(
        route,
        paged([{ id: "plot-1", farmerId: "farmer-1", code: "PLOT-01", areaHa: 1.5, areaM2: 15000 }]),
      );
    }
    if (path === "/api/plot-seasons" || path === "/api/crop-seasons") {
      return fulfillJson(
        route,
        paged([
          {
            id: "ps-1",
            plotId: "plot-1",
            plotCode: "PLOT-01",
            seasonName: "Đông Xuân 2026",
            riceVariety: "ST25",
            riceVarietyId: "var-st25",
          },
        ]),
      );
    }
    if (path === "/api/procurement-reference-data") {
      return fulfillJson(route, {
        commodity: { id: "com-paddy", code: "RAW_PADDY", name: "Lúa tươi" },
        massUnits: [{ code: "KG", name: "Kilogram", kgFactor: "1" }],
        receivingOptions: [
          {
            collectionSiteId: "site-1",
            collectionSiteCode: "BEN-01",
            collectionSiteName: "Bến Thốt Nốt",
            receivingLocationId: "loc-1",
            receivingLocationCode: "REC-01",
          },
        ],
      });
    }
    if (path === "/api/procurements") {
      if (method === "GET") return fulfillJson(route, paged(state.procurements));
      if (method === "POST") {
        const body = req.postDataJSON() as {
          payload?: {
            farmerId?: string;
            receivedAt?: string;
            items?: Array<{ measuredValue?: string }>;
          };
        };
        const farmer = state.farmers.find((f) => f.id === body.payload?.farmerId);
        const kg = Number(body.payload?.items?.[0]?.measuredValue || 1000);
        const rec = {
          id: `rec-${state.procurements.length + 1}`,
          code: `PRC-2026-00${state.procurements.length + 1}`,
          farmerId: body.payload?.farmerId || "farmer-1",
          farmerName: farmer?.name || "Nông hộ",
          receivedAt: body.payload?.receivedAt || new Date().toISOString(),
          totalQuantityKg: kg,
          totalNetMassKg: String(kg),
          status: "COMMITTED",
        };
        state.procurements.unshift(rec);
        return fulfillJson(route, rec, 201);
      }
    }

    // Ledger stock, receiving, operations, holds, notifications
    if (path === "/api/ledger/setup" || path === "/api/ledger/lookups") {
      return fulfillJson(route, setupFixture);
    }
    if (path === "/api/ledger/lots") {
      const stageFilter = url.searchParams.get("stage");
      const searchFilter = (url.searchParams.get("search") || "").toLowerCase();
      const filtered = lotsFixture.filter(
        (l) =>
          (!stageFilter || l.stage === stageFilter) &&
          (!searchFilter || l.code.toLowerCase().includes(searchFilter)),
      );
      return fulfillJson(route, paged(filtered));
    }
    if (path.startsWith("/api/ledger/lots/")) {
      const lotId = path.split("/").pop() || "";
      const lot = lotsFixture.find((l) => l.id === lotId) || lotsFixture[0];
      return fulfillJson(route, lot);
    }
    if (path === "/api/ledger/receiving-tasks") {
      return fulfillJson(route, paged(state.receivingTasks));
    }
    if (path === "/api/ledger/receiving/task-1/measurements" && method === "POST") {
      const body = req.postDataJSON() as {
        items?: Array<{ measuredValue?: string }>;
      };
      const measured = body.items?.[0]?.measuredValue || "5000";
      state.receivingTasks[0] = {
        ...state.receivingTasks[0],
        status: "RECEIVED_MATCHED",
        actualTotalKg: measured,
        usableStockKg: measured,
        receivingVersion: 2,
      };
      return fulfillJson(route, state.receivingTasks[0]);
    }
    if (path === "/api/ledger/operations" && method === "GET") {
      return fulfillJson(route, paged([]));
    }
    if (path === "/api/ledger/operations" && method === "POST") {
      const body = req.postDataJSON() as { id?: string };
      return fulfillJson(route, { id: body.id || "op-1", status: "DRAFT" }, 201);
    }
    if (path.startsWith("/api/ledger/operations/") && path.endsWith("/commit")) {
      return fulfillJson(route, { id: "op-1", code: "OP-2026-01", status: "COMMITTED" });
    }
    if (path === "/api/ledger/holds") {
      if (method === "GET") return fulfillJson(route, paged(state.holds));
      if (method === "POST") {
        const body = req.postDataJSON() as { lotId?: string; reason?: string };
        const lot = lotsFixture.find((l) => l.id === body.lotId) || lotsFixture[0];
        const newHold = {
          id: `hold-${state.holds.length + 1}`,
          lotId: lot.id,
          lotCode: lot.code,
          reason: body.reason || "Tạm giữ kiểm tra",
          status: "OPEN",
          ownerId: "org-cust",
          ownerName: "Công ty Lúa Gạo Mekong",
          response: null,
          createdAt: new Date().toISOString(),
          evidenceId: null,
        };
        state.holds.unshift(newHold);
        return fulfillJson(route, newHold, 201);
      }
    }
    if (path === "/api/ledger/notifications" || path === "/api/notifications") {
      return fulfillJson(route, paged([]));
    }

    // Export Orders & Blend Plans
    if (path === "/api/export-orders") {
      return fulfillJson(
        route,
        paged([
          {
            id: "order-1",
            code: "EXP-2026-001",
            marketId: "mkt-eu",
            commodityId: "com-rice",
            requiredMassKg: "25000",
            shippingFrom: "2026-12-10",
            shippingTo: "2026-12-20",
            createdAt: "2026-12-01T08:00:00Z",
            version: 2,
          },
        ]),
      );
    }
    if (path === "/api/export-orders/order-1") {
      return fulfillJson(
        route,
        {
          id: "order-1",
          code: "EXP-2026-001",
          marketId: "mkt-eu",
          commodityId: "com-rice",
          requiredMassKg: "25000",
          allocatedMassKg: "25000",
          remainingMassKg: "0",
          shippingFrom: "2026-12-10",
          shippingTo: "2026-12-20",
          createdAt: "2026-12-01T08:00:00Z",
          version: 2,
          specificationVersion: 1,
          canEdit: true,
          limits: [
            {
              attributeId: "attr-moisture",
              attributeName: "Độ ẩm",
              minValue: null,
              maxValue: "14",
              unit: "%",
            },
          ],
        },
        200,
        { etag: '"v2"' },
      );
    }
    if (path === "/api/export-orders/order-1/containers") {
      return fulfillJson(
        route,
        paged([
          {
            id: "cont-1",
            orderId: "order-1",
            internalCode: "CT-EXP-01",
            targetMassKg: "25000",
            originalMass: "25000",
            originalUnit: "KG",
            status: "PLANNED",
            version: 1,
          },
        ]),
      );
    }
    if (path === "/api/export-orders/order-1/history") {
      return fulfillJson(
        route,
        paged([
          {
            action: "BLEND_PLAN_PROPOSED",
            actorName: "Nhân viên Xuất khẩu",
            recordedAt: "2026-12-05T10:00:00Z",
            snapshot: JSON.stringify({ planId: "plan-1", versionNo: 1 }),
          },
          {
            action: "BLEND_PLAN_DRAFT_CREATED",
            actorName: "Unknown user",
            recordedAt: "2026-12-05T09:30:00Z",
            snapshot: JSON.stringify({ planId: "plan-1", versionNo: 1 }),
          },
          {
            action: "ORDER_CREATED",
            actorName: "Quản lý Chất lượng",
            recordedAt: "2026-12-01T08:00:00Z",
            snapshot: JSON.stringify({}),
          },
        ]),
      );
    }
    if (path === "/api/export-containers/cont-1") {
      return fulfillJson(
        route,
        {
          id: "cont-1",
          orderId: "order-1",
          internalCode: "CT-EXP-01",
          targetMassKg: "25000",
          originalMass: "25000",
          originalUnit: "KG",
          status: "PLANNED",
          version: 1,
        },
        200,
        { etag: '"v1"' },
      );
    }
    if (path === "/api/export-containers/cont-1/blend-plans") {
      return fulfillJson(
        route,
        paged([
          {
            id: "plan-1",
            orderId: "order-1",
            containerId: "cont-1",
            specificationId: "spec-1",
            versionNo: 1,
            version: 2,
            status: "DRAFT",
            targetMassKg: "25000",
            targetProductIdentity: "HEAD_RICE",
            demandSnapshot: "snap",
            createdAt: "2026-12-05T09:30:00Z",
            cancelledAt: null,
            demandCurrent: true,
            canCancel: false,
            hasProposal: true,
          },
        ]),
      );
    }
    if (path === "/api/blend-plans/plan-1") {
      return fulfillJson(route, {
        id: "plan-1",
        orderId: "order-1",
        containerId: "cont-1",
        specificationId: "spec-1",
        versionNo: 1,
        version: 2,
        status: "DRAFT",
        targetMassKg: "25000",
        targetProductIdentity: "HEAD_RICE",
        demandSnapshot: "snap",
        createdAt: "2026-12-05T09:30:00Z",
        cancelledAt: null,
        demandCurrent: true,
        canCancel: false,
        hasProposal: true,
      });
    }
    if (path === "/api/blend-plans/plan-1/proposal") {
      return fulfillJson(
        route,
        {
          id: "prop-1",
          planId: "plan-1",
          previewId: "prev-1",
          proposedAt: "2026-12-05T10:00:00Z",
          proposedBy: "u-eo",
          freshness: "CURRENT",
          freshnessReasons: [],
          demandCurrent: true,
          stockAndEvidenceCurrent: true,
          assessment: {
            planId: "plan-1",
            assessmentStatus: "PASS",
            outcome: "PASS",
            predictedOutputKg: "25000",
            reasons: [],
            selection: {
              mode: "DIRECT_STOCK",
              outcome: "MASS_COVERED",
              canPropose: false,
              allocations: [
                {
                  lotId: "lot-st25",
                  lotCode: "HDR-ST25-001",
                  locationId: "loc-2",
                  locationName: "Kho Gạo 1",
                  quantityKg: "25000",
                },
              ],
            },
            assessmentFindings: [
              {
                code: "OUTPUT_MASS",
                status: "PASS",
                actual: "25000",
                limit: "25000",
                unit: "kg",
              },
              {
                code: "RESIDUE_LIMIT",
                status: "PASS",
                reference: "sub-ipt",
                substanceName: "Isoprothiolane",
                substanceCode: "IPT002",
                actual: "0.08",
                limit: "0.45",
                unit: "mg/kg",
              },
            ],
            evidence: {
              residueBounds: [
                {
                  substanceId: "sub-ipt",
                  status: "COMPLETE",
                  lower: null,
                  upper: "0.08",
                  unit: "mg/kg",
                  profileCode: "GL-ST25-EU",
                  productIdentity: "HEAD_RICE",
                },
              ],
            },
          },
        },
        200,
        { etag: '"v1"' },
      );
    }
    if (path === "/api/blend-plans/plan-1/decision") {
      if (state.blendDecisionStatus === "NONE") {
        return fulfillJson(
          route,
          {
            id: "dec-1",
            proposalId: "prop-1",
            planId: "plan-1",
            status: "PENDING",
            decisionVersion: 1,
            assessmentVersion: 1,
            decidedAt: null,
            decidedBy: null,
            reason: null,
            reservation: {
              status: "NOT_RESERVED",
              lines: [],
            },
          },
          200,
          { etag: '"v1"' },
        );
      }
      return fulfillJson(
        route,
        {
          id: "dec-1",
          proposalId: "prop-1",
          planId: "plan-1",
          status: "APPROVED",
          decisionVersion: 2,
          assessmentVersion: 1,
          decidedAt: "2026-12-05T10:30:00Z",
          decidedBy: "u-cm",
          reason: null,
          reservation: {
            status: "HELD",
            lines: [
              {
                lotId: "lot-st25",
                locationId: "loc-2",
                quantityKg: "25000",
                consumedKg: "0",
              },
            ],
          },
        },
        200,
        { etag: '"v2"' },
      );
    }
    if (path === "/api/blend-plans/plan-1/approve" && method === "POST") {
      state.blendDecisionStatus = "APPROVED";
      return fulfillJson(route, {
        id: "dec-1",
        proposalId: "prop-1",
        planId: "plan-1",
        status: "APPROVED",
        decisionVersion: 2,
        assessmentVersion: 1,
        decidedAt: new Date().toISOString(),
        decidedBy: "u-cm",
        reason: null,
        reservation: {
          status: "HELD",
          lines: [
            {
              lotId: "lot-st25",
              locationId: "loc-2",
              quantityKg: "25000",
              consumedKg: "0",
            },
          ],
        },
      });
    }

    return fulfillJson(route, paged([]));
  });

  return state;
}

export async function seedAuthenticatedPage(page: Page, role: MockRole) {
  const user = MOCK_USERS[role];
  const jwt = createMockJwt(user);
  await page.addInitScript(
    ({ token, userJson }) => {
      document.cookie = `grainledger_access_token=${encodeURIComponent(token)}; path=/; SameSite=Lax`;
      document.cookie = `grainledger_refresh_token=refresh-e2e-token; path=/; SameSite=Lax`;
      document.cookie = `grainledger_user=${encodeURIComponent(userJson)}; path=/; SameSite=Lax`;
      localStorage.setItem("grainledger_lang", "vi");
    },
    { token: jwt, userJson: JSON.stringify({ ...user, isActive: true, hasAssignedRole: true }) },
  );
}
