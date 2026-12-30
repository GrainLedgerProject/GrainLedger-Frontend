import { expect, test, type BrowserContext, type Page } from "@playwright/test";

function encodeBase64Url(obj: object): string {
  return Buffer.from(JSON.stringify(obj), "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function createMockJwt(user: {
  id: string;
  email: string;
  displayName: string;
  role: string;
  organizationId: string;
  organizationName: string;
  permissions: string[];
}): string {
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

const IDS = {
  orgCust: "10000000-0000-4000-8000-000000000002",
  mktEu: "30000000-0000-4000-8000-000000000001",
  subAzo: "33000000-0000-4000-8000-000000000001",
  subDif: "33000000-0000-4000-8000-000000000002",
  varOm: "32000000-0000-4000-8000-000000000002",
  comPaddy: "31000000-0000-4000-8000-000000000001",
  site1: "36000000-0000-4000-8000-000000000001",
  loc1: "21000000-0000-4000-8000-000000000001",
  farmer1: "40000000-0000-4000-8000-000000000001",
  plot1: "41000000-0000-4000-8000-000000000001",
  season1: "42000000-0000-4000-8000-000000000001",
  plotSeason1: "43000000-0000-4000-8000-000000000001",
  assignment1: "46000000-0000-4000-8000-000000000001",
  review1: "48000000-0000-4000-8000-000000000001",
};

const FARMER_USER = {
  id: "u-farmer-1",
  email: "farmer1@grainledger.local",
  displayName: "Hà Văn Khải",
  role: "FARMER" as const,
  organizationId: IDS.orgCust,
  organizationName: "Công ty Lúa Gạo Mekong",
  permissions: ["farmer.self.read", "farmer.submissions.write"],
};

const PO_USER = {
  id: "u-po-1",
  email: "purchasing@grainledger.local",
  displayName: "Cán bộ Thu mua",
  role: "CUSTOMER_PROCUREMENT_OFFICER" as const,
  organizationId: IDS.orgCust,
  organizationName: "Công ty Lúa Gạo Mekong",
  permissions: [
    "farms.read",
    "farms.write",
    "purchases.read",
    "purchases.write",
    "farmer-access.manage",
    "farmer-submissions.review",
    "samples.read",
  ],
};

type UserObj = typeof FARMER_USER | typeof PO_USER;

async function seedUser(page: Page, user: UserObj) {
  const token = createMockJwt(user as unknown as Parameters<typeof createMockJwt>[0]);
  await page.addInitScript(
    ({ jwt, userJson }) => {
      document.cookie = `grainledger_access_token=${encodeURIComponent(jwt)}; path=/; SameSite=Lax`;
      document.cookie = `grainledger_refresh_token=refresh-e2e-token; path=/; SameSite=Lax`;
      document.cookie = `grainledger_user=${encodeURIComponent(userJson)}; path=/; SameSite=Lax`;
      localStorage.setItem("grainledger_lang", "vi");
    },
    { jwt: token, userJson: JSON.stringify({ ...user, isActive: true, hasAssignedRole: true }) },
  );
}

interface SharedState {
  currentUser: UserObj;
  submissions: Array<Record<string, unknown>>;
  reviews: Array<Record<string, unknown>>;
  procurements: Array<Record<string, unknown>>;
  lastProcurementPayload: Record<string, unknown> | null;
  lastSprayPayload: Record<string, unknown> | null;
  quickCheckCount: number;
  lastQuickCheck?: Record<string, unknown>;
  lastAmountCorrection?: Record<string, unknown>;
}

async function installApi(context: BrowserContext, state: SharedState) {
  let scheduledOn = "2026-12-22";
  let scheduleRevision = 2;
  let farmerPlannedHarvest: string | null = null;
  let reportedHarvest = "2026-12-20";
  let harvestRevision = 1;
  await context.route("**/health", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ status: "ok" }),
    }),
  );

  await context.route(
    (url) => url.pathname.startsWith("/api/"),
    async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const path = url.pathname;
      const method = req.method().toUpperCase();
      const json = (body: unknown, status = 200) =>
        route.fulfill({
          status,
          contentType: "application/json; charset=utf-8",
          body: JSON.stringify(body),
        });
      const bodyJson = () => {
        try {
          return req.postDataJSON() as Record<string, unknown>;
        } catch {
          return {};
        }
      };

      if (path === "/api/auth/csrf") return json({ token: "csrf-token" });
      if (path === "/api/auth/session") {
        return json({ ...state.currentUser, hasAssignedRole: true, isActive: true });
      }

      // Assignments & farmer portal
      if (path === "/api/farmer/me/assignments") {
        return json({
          items: [
            {
              id: IDS.assignment1,
              companyId: IDS.orgCust,
              companyName: "Công ty Lúa Gạo Mekong",
              plotSeasonId: IDS.plotSeason1,
              code: "PLT-0007-01",
              name: "Đông Xuân 2026-2027",
              riceVariety: "OM5451",
              targetMarketId: IDS.mktEu,
              targetMarketName: "European Union",
              startsOn: "2026-11-01",
              endsOn: "2027-03-31",
              version: 1,
            },
          ],
        });
      }
      if (path === "/api/farmer/me/substances") {
        return json({
          items: [
            { id: IDS.subAzo, code: "AZO", name: "Azoxystrobin" },
            { id: IDS.subDif, code: "DIF", name: "Difenoconazole" },
          ],
        });
      }
      if (path === "/api/farmer/me/spray-submissions" && method === "GET") {
        return json({
          items: state.submissions,
          page: 1,
          pageSize: 20,
          hasMore: false,
        });
      }
      if (path === "/api/farmer/me/spray-records" && method === "POST") {
        const body = bodyJson();
        const payload = (body.payload || {}) as Record<string, unknown>;
        state.lastSprayPayload = payload;
        const created = {
          id: "subm-new-001",
          companyId: IDS.orgCust,
          assignmentId: IDS.assignment1,
          farmerUserId: FARMER_USER.id,
          status: "RECORDED",
          revisionNo: 1,
          version: 1,
          officialDeclarationId: "decl-001",
          payload: JSON.stringify(payload),
          createdAt: "2026-12-01T08:00:00Z",
          updatedAt: "2026-12-01T08:00:00Z",
        };
        state.submissions.unshift(created);
        return json(created, 201);
      }
      if (path === "/api/farmer/me/spray-records/subm-new-001/amount-correction" && method === "POST") {
        const body = bodyJson();
        state.lastAmountCorrection = body;
        const current = state.submissions[0];
        const payload = JSON.parse(String(current.payload));
        const change = body.payload as { itemIndex: number; appliedAmount: string; appliedUnit: string };
        if (current.version !== body.expectedVersion) return json({ code: "FARMER_RECORD_STALE" }, 412);
        payload.items[change.itemIndex] = {
          ...payload.items[change.itemIndex],
          appliedAmount: change.appliedAmount,
          appliedUnit: change.appliedUnit,
        };
        const updated = { ...current, payload: JSON.stringify(payload), version: Number(current.version) + 1 };
        state.submissions[0] = updated;
        return json(updated);
      }
      if (path === "/api/farmer/me/spray-correction-requests") {
        return json({ items: [] });
      }
      if (path === "/api/farmer/me/overview") {
        const reqPage = Number(url.searchParams.get("page") || 1);
        const pageSize = Number(url.searchParams.get("pageSize") || 10);
        const allReceipts = [
          ...state.procurements.map((p, idx) => ({
            id: String(p.id),
            companyId: IDS.orgCust,
            companyName: "Công ty Lúa Gạo Mekong",
            code: String(p.code),
            receivedAt: String(p.receivedAt),
            status: "RECEIVED_MATCHED",
            lines: [
              {
                id: `line-ov-${idx}`,
                lineNo: 1,
                plotSeasonId: IDS.plotSeason1,
                plotCode: "PLT-0007-01",
                seasonName: "Đông Xuân 2026-2027",
                riceVariety: "OM5451",
                netMassKg: String(p.totalNetMassKg || "5000"),
                moisturePercent: "22",
                unitPricePerKg: "8500",
                purchaseValueVnd: String(Number(p.totalNetMassKg || 5000) * 8500),
              },
            ],
          })),
        ];
        const start = (reqPage - 1) * pageSize;
        return json({
          plots: [
            {
              id: IDS.plot1,
              companyId: IDS.orgCust,
              companyName: "Công ty Lúa Gạo Mekong",
              code: "PLT-0007-01",
              areaHa: 2.5,
            },
          ],
          procurements: allReceipts.slice(start, start + pageSize),
          page: reqPage,
          pageSize,
          totalCount: allReceipts.length,
          hasMore: start + pageSize < allReceipts.length,
          purchaseSummary: {
            currency: "VND",
            recordedValue: String(
              allReceipts.reduce(
                (acc, r) => acc + Number(r.lines[0].purchaseValueVnd),
                0,
              ),
            ),
            pricedLines: allReceipts.length,
            totalLines: allReceipts.length,
            completeness: "COMPLETE",
          },
        });
      }

      // Reference catalogs
      if (path === "/api/pesticide-products") {
        return json({ items: [], hasMore: false });
      }
      if (path === "/api/farmers" && method === "GET") {
        return json({
          items: [
            {
              id: IDS.farmer1,
              code: "FRM-0007",
              name: "Hà Văn Khải",
              contact: "0902938121",
              email: "farmer1@grainledger.local",
              totalPlots: 1,
              version: 1,
              canEdit: true,
              canDelete: false,
            },
          ],
          page: 1,
          pageSize: 20,
          totalCount: 1,
          hasMore: false,
        });
      }
      if (path === `/api/farmers/${IDS.farmer1}`) {
        return json({
          id: IDS.farmer1,
          code: "FRM-0007",
          name: "Hà Văn Khải",
          contact: "0902938121",
          email: "farmer1@grainledger.local",
          createdAt: "2026-11-01T08:00:00Z",
          version: 1,
        });
      }
      if (path === "/api/plots") {
        return json({
          items: [
            {
              id: IDS.plot1,
              farmerId: IDS.farmer1,
              code: "PLT-0007-01",
              areaHa: 2.5,
              version: 1,
              canEdit: true,
              canDelete: false,
            },
          ],
          page: 1,
          pageSize: 100,
          totalCount: 1,
          hasMore: false,
        });
      }
      if (path === "/api/crop-seasons") {
        return json({
          items: [
            {
              id: IDS.season1,
              companyId: IDS.orgCust,
              name: "Đông Xuân 2026-2027",
              startsOn: "2026-11-01",
              endsOn: "2027-03-31",
              version: 1,
              canEdit: false,
              canDelete: false,
            },
          ],
          page: 1,
          pageSize: 15,
          totalCount: 1,
          hasMore: false,
        });
      }
      if (path === `/api/crop-seasons/${IDS.season1}`) {
        return json({
          id: IDS.season1,
          companyId: IDS.orgCust,
          name: "Đông Xuân 2026-2027",
          startsOn: "2026-11-01",
          endsOn: "2027-03-31",
          version: 1,
          canEdit: false,
          canDelete: false,
        });
      }
      if (path === "/api/plot-seasons") {
        return json({
          items: [
            {
              id: IDS.plotSeason1,
              plotId: IDS.plot1,
              seasonId: IDS.season1,
              plotCode: "PLT-0007-01",
              seasonName: "Đông Xuân 2026-2027",
              riceVarietyId: IDS.varOm,
              riceVariety: "OM5451",
              targetMarketId: IDS.mktEu,
              targetMarketName: "European Union",
              version: 1,
              canEdit: true,
              canDelete: false,
            },
          ],
          page: 1,
          pageSize: 15,
          totalCount: 1,
          hasMore: false,
        });
      }

      // Preharvest screening
      if (path === "/api/preharvest/policy") {
        return json({ requireReviewForProcurement: true, version: 1 });
      }
      if (path === "/api/preharvest/reviews") {
        return json({ items: state.reviews });
      }
      if (path === "/api/preharvest/quick-check" && method === "POST") {
        state.quickCheckCount++;
        state.lastQuickCheck = bodyJson();
        const review = {
          id: IDS.review1,
          plotSeasonId: IDS.plotSeason1,
          marketId: IDS.mktEu,
          harvestOn: state.lastQuickCheck.harvestOn ?? "2026-12-20",
          status: "ELIGIBLE_FOR_SAMPLING",
          recordedStatus: "ELIGIBLE_FOR_SAMPLING",
          sprayCount: 1,
          pendingFarmerSubmissionCount: 0,
          incompleteSprayItemCount: 0,
          noSpraysConfirmed: false,
          evidenceRef: "AUTO",
          reason: "Đủ điều kiện thu mua và lấy mẫu theo quy tắc thị trường EU.",
          reviewedAt: "2026-12-18T08:00:00Z",
          reviewedBy: PO_USER.id,
          findings: ["Thời gian cách ly PHI đạt (19 ngày ≥ 14 ngày)."],
          harvestDateSource: "HARVEST_REPORTED",
        };
        state.reviews = [review];
        return json(review);
      }

      // Calendar
      if (path === "/api/crop-calendar/overview") {
        return json({
          items: [
            {
              plotSeasonId: IDS.plotSeason1,
              seasonId: IDS.season1,
              plotCode: "PLT-0007-01",
              farmerCode: "FRM-0007",
              farmerName: "Hà Văn Khải",
              seasonName: "Đông Xuân 2026-2027",
              startsOn: "2026-11-01",
              endsOn: "2027-03-31",
              sownOn: "2026-11-05",
              plannedHarvestOn: "2026-12-20",
              reportedHarvestOn: "2026-12-20",
              plannedProcurementOn: "2026-12-21",
              lastSprayOn: "2026-12-01",
              sprayCount: 1,
              procurementCount: state.procurements.length,
              status: "ACTIVE",
            },
          ],
          page: 1,
          pageSize: 20,
          totalCount: 1,
          hasMore: false,
          from: "2026-12-01",
          to: "2026-12-31",
        });
      }
      if (path === "/api/crop-calendar/farmer/seasons") {
        return json({ items: [{ id: IDS.season1, name: "Đông Xuân 2026-2027", companyName: "Mekong Rice",
          startsOn: "2026-11-01", endsOn: "2027-03-31" }] });
      }
      if (path === `/api/crop-calendar/seasons/${IDS.season1}/month`) {
        const monthStart = url.searchParams.get("monthStart")!;
        const wholeSeason = url.searchParams.get("wholeSeason") === "true";
        const otherPlot = "plot-season-second";
        return json({
          seasonId: IDS.season1, seasonName: "Đông Xuân 2026-2027", monthStart,
          startsOn: "2026-11-01", endsOn: "2027-03-31",
          canPlanProcurement: state.currentUser.role !== "FARMER", canRecordFarmerDates: state.currentUser.role === "FARMER",
          canRecordCropDates: true,
          plots: [
            { plotSeasonId: IDS.plotSeason1, plotCode: "PLT-0007-01", farmerCode: "FRM-0007", farmerName: "Hà Văn Khải" },
            { plotSeasonId: otherPlot, plotCode: "PLT-0007-02", farmerCode: "FRM-0007", farmerName: "Hà Văn Khải" },
          ],
          events: [
            { kind: "SOWN", date: "2026-12-01", plotSeasonId: otherPlot, sourceId: "sown-second" },
            { kind: "SPRAY", date: "2026-12-03", plotSeasonId: IDS.plotSeason1, sourceId: "spray-1" },
            { kind: "PHI_END", date: "2026-12-17", plotSeasonId: IDS.plotSeason1, sourceId: "phi-1", productName: "Amistar Top Duo" },
            { kind: "PLANNED_HARVEST", date: "2027-01-02", plotSeasonId: otherPlot, sourceId: "planned-second" },
            { kind: "HARVEST_REPORTED", date: reportedHarvest, plotSeasonId: IDS.plotSeason1, sourceId: "harvest-1" },
            { kind: "PROCUREMENT", date: "2026-12-21", plotSeasonId: IDS.plotSeason1, sourceId: "receipt-1" },
            { kind: "PLANNED_PROCUREMENT", date: scheduledOn, plotSeasonId: IDS.plotSeason1, sourceId: "appointment-1" },
            ...(farmerPlannedHarvest ? [
              { kind: "PLANNED_HARVEST", date: farmerPlannedHarvest, plotSeasonId: IDS.plotSeason1, sourceId: "farmer-plan" },
            ] : []),
          ].filter((event) => wholeSeason || event.date.slice(0, 7) === monthStart.slice(0, 7)),
        });
      }
      if (path === `/api/crop-calendar/plot-seasons/${IDS.plotSeason1}/milestones` && method === "POST") {
        const input = bodyJson();
        if (input.kind === "PLANNED_HARVEST") {
          farmerPlannedHarvest = String(input.date);
          return json({ kind: input.kind, date: farmerPlannedHarvest, revision: 1 });
        }
        if (input.kind === "HARVEST_REPORTED") {
          reportedHarvest = String(input.date);
          harvestRevision++;
          return json({ kind: input.kind, date: reportedHarvest, revision: harvestRevision });
        }
        scheduledOn = String(input.date);
        scheduleRevision++;
        return json({ kind: "PLANNED_PROCUREMENT", date: scheduledOn, revision: scheduleRevision });
      }
      if (path === `/api/crop-calendar/plot-seasons/${IDS.plotSeason1}`) {
        const recorded = state.submissions[0];
        const appliedItem = recorded && JSON.parse(String(recorded.payload)).items[0];
        return json({
          plotSeasonId: IDS.plotSeason1,
          plotCode: "PLT-0007-01",
          seasonName: "Đông Xuân 2026-2027",
          farmerCode: "FRM-0007",
          companyId: IDS.orgCust,
          status: "ACTIVE",
          canRecordFarmerDates: state.currentUser.role === "FARMER",
          canRecordCropDates: true,
          canPlanProcurement: state.currentUser.role !== "FARMER",
          warnings: [],
          milestones: [
            {
              kind: "PLANNED_PROCUREMENT", date: scheduledOn, revision: scheduleRevision,
              recordedBy: PO_USER.id, recordedAt: "2026-12-18T06:00:00Z",
            },
            {
              kind: "HARVEST_REPORTED",
              date: reportedHarvest,
              revision: harvestRevision,
              evidenceRef: "Sổ đồng ruộng",
              recordedBy: FARMER_USER.id,
              recordedAt: "2026-12-20T06:00:00Z",
            },
          ],
          events: [
            {
              kind: "SOWN",
              date: "2026-12-01",
              label: "Gieo sạ",
              source: "Farmer",
            },
            {
              kind: "SPRAY",
              date: "2026-12-03",
              sourceId: "spray-1",
              label: "Phun thuốc BVTV",
              source: "Farmer",
              treatedAreaHa: 1.5,
              sprayProducts: [
                {
                  name: "Amistar Top Duo",
                  appliedAmount: appliedItem?.appliedAmount ? Number(appliedItem.appliedAmount) : null,
                  appliedUnit: appliedItem?.appliedUnit ?? null,
                  activeSubstances: ["Azoxystrobin", "Difenoconazole"],
                  phiDays: 14,
                  phiSimulated: false,
                  earliestHarvestOn: "2026-12-17",
                  phiNote: "Theo nhãn EU.",
                },
              ],
            },
            {
              kind: "PHI_END",
              date: "2026-12-17",
              sourceId: "phi-1",
              label: "Hết PHI",
              source: "Rule",
            },
            {
              kind: "HARVEST_REPORTED",
              date: reportedHarvest,
              sourceId: "harvest-1",
              label: "Thu hoạch thực tế",
              source: "Farmer",
            },
            {
              kind: "PLANNED_PROCUREMENT",
              date: scheduledOn,
              label: "Hẹn thu mua",
              source: "Purchasing",
            },
          ],
        });
      }

      // Procurement
      if (path === "/api/procurement-reference-data") {
        return json({
          commodity: { id: IDS.comPaddy, code: "RAW_PADDY", name: "Lúa tươi" },
          massUnits: [{ code: "KG", name: "Kilogram", kgFactor: "1" }],
          receivingOptions: [
            {
              collectionSiteId: IDS.site1,
              collectionSiteCode: "BEN-01",
              collectionSiteName: "Bến Thốt Nốt",
              receivingLocationId: IDS.loc1,
              receivingLocationCode: "REC-01",
            },
          ],
          maxLinesPerReceipt: 20,
        });
      }
      if (path === "/api/procurements" && method === "GET") {
        return json({
          items: state.procurements,
          page: 1,
          pageSize: 20,
          totalCount: state.procurements.length,
          hasMore: false,
        });
      }
      if (path === "/api/procurements" && method === "POST") {
        const body = bodyJson();
        const payload = body.payload as { items?: Array<{ harvestedOn?: string; preharvestReviewId?: string }> } | undefined;
        if (payload?.items?.some((line) => !state.reviews.some((review) =>
          review.id === line.preharvestReviewId && review.harvestOn === line.harvestedOn))) {
          return json({ code: "PREHARVEST_REVIEW_REQUIRED", title: "Review the actual harvest date." }, 409);
        }
        state.lastProcurementPayload = (body.payload || {}) as Record<string, unknown>;
        const rec = {
          id: "prc-new-001",
          code: "PRC-20261221-0099",
          farmerId: IDS.farmer1,
          farmerName: "Hà Văn Khải",
          receivedAt: "2026-12-21T08:00:00Z",
          status: "PENDING_ARRIVAL",
          itemCount: 1,
          totalNetMassKg: "3000",
          remainingStockKg: "0",
          availableStockKg: "0",
        };
        state.procurements.unshift(rec);
        return json(rec, 201);
      }

      // Farmer access
      if (path === "/api/farmer-access/links") {
        return json({
          items: [
            {
              id: "link-1",
              companyId: IDS.orgCust,
              farmerId: IDS.farmer1,
              farmerName: "Hà Văn Khải",
              farmerCode: "FRM-0007",
              userId: FARMER_USER.id,
              email: "farmer1@grainledger.local",
              status: "ACTIVE",
              version: 1,
            },
          ],
        });
      }
      if (path === "/api/farmer-access/invitations") {
        return json({ items: [] });
      }
      if (path === "/api/farmer-access/links/link-1/assignments") {
        return json({
          items: [
            {
              id: IDS.assignment1,
              plotSeasonId: IDS.plotSeason1,
              code: "PLT-0007-01",
              startsOn: "2026-11-01",
              endsOn: "2027-03-31",
              status: "ACTIVE",
              version: 1,
            },
          ],
        });
      }

      return json({ items: [], page: 1, pageSize: 20, totalCount: 0, hasMore: false });
    },
  );
}

test("Capture & Farmer portal end-to-end flow: multi-ingredient spray -> one-click preharvest check -> PRC with harvest date & reviewId -> monthly calendars -> farmer /home receipts -> scoped access", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const state: SharedState = {
    currentUser: FARMER_USER,
    submissions: [],
    reviews: [],
    procurements: [],
    lastProcurementPayload: null,
    lastSprayPayload: null,
    quickCheckCount: 0,
  };

  // 1. Farmer records direct multi-ingredient spray declaration
  const farmerCtx = await browser.newContext();
  await installApi(farmerCtx, state);
  const farmerPage = await farmerCtx.newPage();
  await farmerPage.clock.setFixedTime(new Date("2026-12-28T04:00:00Z"));
  await seedUser(farmerPage, FARMER_USER);

  await farmerPage.goto("/farmer/spray-submissions");
  await expect(farmerPage.getByRole("button", { name: "Lưu bản nháp" })).toHaveCount(0);
  await farmerPage.getByLabel(/Thửa - vụ được phân công/).selectOption(IDS.assignment1);
  await farmerPage.getByLabel("Diện tích đã phun (ha)").fill("1.5");
  await farmerPage.getByLabel("Tên sản phẩm").fill("Amistar Top Duo");
  await farmerPage.getByRole("button", { name: "+ Thêm hoạt chất" }).click();
  const subSelects = farmerPage.getByLabel("Hoạt chất");
  const concInputs = farmerPage.getByLabel("Nồng độ trên nhãn");
  await subSelects.nth(0).selectOption(IDS.subAzo);
  await concInputs.nth(0).fill("200");
  await subSelects.nth(1).selectOption(IDS.subDif);
  await concInputs.nth(1).fill("125");
  await farmerPage.getByRole("button", { name: "Ghi nhận khai báo" }).click();

  await expect(farmerPage.getByText(/Amistar Top Duo \(chưa ghi lượng\)/)).toBeVisible();
  await expect(farmerPage.getByText("Đã ghi nhận", { exact: true })).toBeVisible();
  expect(state.lastSprayPayload).toMatchObject({
    treatedAreaHa: "1.5",
    items: [
      {
        productName: "Amistar Top Duo",
        appliedAmount: null,
        appliedUnit: null,
        ingredients: [
          { substanceId: IDS.subAzo, labelConcentration: "200" },
          { substanceId: IDS.subDif, labelConcentration: "125" },
        ],
      },
    ],
  });

  await farmerPage.getByRole("button", { name: "Bổ sung lượng phun" }).click();
  const amountDialog = farmerPage.getByRole("dialog", { name: "Bổ sung lượng phun" });
  await amountDialog.getByLabel("Lượng sản phẩm đã phun").fill("0.75");
  await amountDialog.getByLabel("Đơn vị").selectOption("L");
  await amountDialog.getByRole("button", { name: "Lưu lượng phun" }).click();
  await expect(amountDialog).toBeHidden();
  await expect(farmerPage.getByText(/Amistar Top Duo \(0\.75 L\)/)).toBeVisible();
  await expect(farmerPage.getByRole("button", { name: "Bổ sung lượng phun" })).toHaveCount(0);
  expect(state.lastAmountCorrection).toMatchObject({
    expectedVersion: 1, deviceId: "web-portal",
    payload: { itemIndex: 0, appliedAmount: "0.75", appliedUnit: "L" },
  });

  // Check Farmer monthly calendar with PHI_END and clickable spray event
  await farmerPage.goto("/farmer/calendar");
  await expect(farmerPage.getByRole("grid")).toBeVisible();
  await expect(farmerPage.getByRole("button", { name: "Hết PHI" })).toBeVisible();
  await farmerPage.getByRole("button", { name: "Phun thuốc BVTV" }).click();
  await expect(farmerPage.getByText("Amistar Top Duo")).toBeVisible();
  await expect(farmerPage.getByText(/0\.75 L/)).toBeVisible();
  await farmerPage.getByRole("button", { name: "Lịch tháng tổng hợp" }).click();
  const farmerMonth = farmerPage.getByRole("region", { name: "Lịch tháng tổng hợp" });
  await expect(farmerMonth.getByRole("table", { name: "Lịch tháng 12/2026" })).toBeVisible();
  await expect(farmerMonth.getByRole("button", { name: "Gieo sạ · PLT-0007-02" })).toBeVisible();
  await farmerMonth.getByRole("button", { name: "Ngày 2026-12-24" }).click();
  await farmerPage.getByRole("button", { name: "Ghi nhận mốc canh tác" }).click();
  const farmerMilestone = farmerPage.getByRole("dialog", { name: "Ghi nhận mốc canh tác" });
  await farmerMilestone.getByLabel("Thửa ruộng").selectOption(IDS.plotSeason1);
  const milestoneKind = farmerMilestone.getByLabel("Loại mốc");
  await expect(milestoneKind.getByRole("option", { name: "Hẹn thu mua" })).toHaveCount(0);
  await milestoneKind.selectOption("PLANNED_HARVEST");
  const saveFarmerMilestone = farmerPage.waitForRequest((request) =>
    request.method() === "POST" && new URL(request.url()).pathname.endsWith("/milestones"));
  await farmerMilestone.getByRole("button", { name: "Lưu mốc" }).click();
  expect((await saveFarmerMilestone).postDataJSON()).toMatchObject({
    kind: "PLANNED_HARVEST", date: "2026-12-24", expectedRevision: 0,
  });
  await expect(farmerMonth.getByRole("button", { name: "Dự kiến thu hoạch · PLT-0007-01" })).toBeVisible();
  await farmerCtx.close();

  // 2. Purchasing Officer: one-click preharvest check -> create PRC -> monthly calendar -> scoped farmer access
  state.currentUser = PO_USER;
  const poCtx = await browser.newContext();
  await installApi(poCtx, state);
  const poPage = await poCtx.newPage();
  await poPage.clock.setFixedTime(new Date("2026-12-28T04:00:00Z"));
  await seedUser(poPage, PO_USER);

  await poPage.goto("/field/crop-seasons");
  const season = poPage.getByRole("region", { name: "Đông Xuân 2026-2027" });
  await season.getByRole("button", { name: "Kiểm tra điều kiện thu mua" }).click();
  const checkDialog = poPage.getByRole("dialog", {
    name: "Kiểm tra điều kiện thu mua",
  });
  await expect(
    checkDialog.getByText("Đủ điều kiện thu mua / lấy mẫu").first(),
  ).toBeVisible();
  await expect(
    checkDialog.getByText(/PHI đạt/).first(),
  ).toBeVisible();
  expect(state.quickCheckCount).toBe(1);
  await checkDialog.getByRole("button", { name: "Đóng", exact: true }).last().click();

  // Confirm a different actual harvest in the PRC and screen it before saving.
  await poPage.goto("/field/receipts/new");
  await poPage.getByRole("button", { name: "Lập Phiếu Thu Mua mới" }).click();
  const prcDialog = poPage.getByRole("dialog", {
    name: "Lập Phiếu Thu Mua Lúa Tươi Mới",
  });
  const selects = prcDialog.locator("select");
  await selects.nth(0).selectOption(IDS.farmer1);
  await selects.nth(1).selectOption(`${IDS.site1}|${IDS.loc1}`);
  await selects.nth(2).selectOption(IDS.plotSeason1);
  await expect(
    prcDialog.getByText(/Ngày thu hoạch nông hộ đã khai.*2026-12-20/),
  ).toBeVisible();
  const harvestDate = prcDialog.getByLabel(/Ngày thu hoạch thực tế/);
  await expect(harvestDate).toHaveValue("2026-12-20");
  await expect(harvestDate).toBeEditable();
  await prcDialog.getByLabel(/Thời điểm cân/).fill("2026-12-21T15:00");
  await harvestDate.fill("2026-12-21");
  const receiptCheck = prcDialog.getByRole("button", { name: "Kiểm tra điều kiện thu mua" });
  await expect(receiptCheck).toBeDisabled();
  const reason = "Nông hộ xác nhận ngày thu hoạch thực tế khi giao lúa.";
  await prcDialog.getByLabel(/Xác nhận ngày thu hoạch thực tế khác ngày Farmer khai/).fill(reason);
  await receiptCheck.click();
  await expect(prcDialog.getByText(/Đã tự động gắn mã sàng lọc/)).toBeVisible();
  expect(state.lastQuickCheck).toEqual({ plotSeasonId: IDS.plotSeason1, harvestOn: "2026-12-21", reason });
  await prcDialog.getByPlaceholder("VD: 5000").fill("3000");
  await selects.nth(3).selectOption("KG");
  await prcDialog.getByPlaceholder("VD: 24.5").fill("22");
  await prcDialog
    .getByRole("button", { name: "Lập Phiếu & Tạo Lô Nguồn" })
    .click();
  await expect(
    poPage.getByRole("link", { name: "PRC-20261221-0099" }),
  ).toBeVisible();
  expect(
    (state.lastProcurementPayload?.items as Array<Record<string, unknown>>)?.[0],
  ).toMatchObject({
    harvestedOn: "2026-12-21",
    preharvestReviewId: IDS.review1,
  });

  // Check the season overview and open one plot's monthly calendar.
  await poPage.goto("/field/crop-calendar");
  await expect(poPage.getByRole("heading", { name: "Đông Xuân 2026-2027" })).toBeVisible();
  const seasonFilter = poPage.getByRole("combobox", { name: "Vụ mùa" });
  const filterRequest = poPage.waitForRequest((request) => {
    const url = new URL(request.url());
    return url.pathname === "/api/crop-calendar/overview" &&
      url.searchParams.get("seasonId") === IDS.season1 &&
      url.searchParams.get("bySeason") === "true" && !url.searchParams.has("from");
  });
  await seasonFilter.selectOption(IDS.season1);
  await filterRequest;
  const plotCalendarButton = poPage.getByRole("button", { name: "PLT-0007-01" });
  await plotCalendarButton.click();
  const plotCalendar = poPage.getByRole("dialog", { name: "Lịch tháng của thửa" });
  await expect(plotCalendar.getByRole("grid")).toBeVisible();
  await expect(plotCalendar.getByRole("button", { name: "Hết PHI" })).toBeVisible();
  await plotCalendar.getByRole("button", { name: "Phun thuốc BVTV" }).click();
  await expect(plotCalendar.getByText("Amistar Top Duo")).toBeVisible();
  await plotCalendar.getByRole("button", { name: "Ngày 2026-12-24" }).click();
  await poPage.getByRole("dialog", { name: "Ngày 2026-12-24" })
    .getByRole("button", { name: "Ghi nhận mốc canh tác" }).click();
  const plotMilestone = poPage.getByRole("dialog", { name: "Ghi nhận mốc canh tác" });
  await expect(plotMilestone.getByText("PLT-0007-01", { exact: true })).toBeVisible();
  await expect(plotMilestone.getByLabel("Ngày", { exact: true })).toHaveValue("2026-12-24");
  await expect(plotMilestone.getByLabel("Loại mốc")).toHaveValue("PLANNED_PROCUREMENT");
  for (const name of ["Gieo sạ", "Dự kiến thu hoạch", "Đã báo thu hoạch"]) {
    await expect(plotMilestone.getByRole("option", { name, exact: true })).toHaveCount(1);
  }
  await plotMilestone.getByRole("button", { name: "Đóng", exact: true }).click();
  await plotCalendar.getByRole("button", { name: "Thu hoạch thực tế" }).click();
  await plotCalendar.getByRole("button", { name: "Chỉnh sửa mốc" }).click();
  const plotEdit = poPage.getByRole("dialog", { name: "Chỉnh sửa mốc canh tác" });
  await expect(plotEdit.getByLabel("Loại mốc")).toHaveValue("HARVEST_REPORTED");
  await expect(plotEdit.getByLabel("Ngày", { exact: true })).toHaveValue("2026-12-20");
  await plotEdit.getByRole("button", { name: "Đóng", exact: true }).click();
  await poPage.keyboard.press("Escape");
  await expect(plotCalendar).toHaveCount(0);
  await expect(plotCalendarButton).toBeFocused();

  await seasonFilter.selectOption("");
  await poPage.getByRole("button", { name: "Lịch tháng tổng hợp" }).click();
  await expect(seasonFilter).toHaveValue(IDS.season1);
  const monthCalendar = poPage.getByRole("region", { name: "Lịch tháng tổng hợp" });
  await expect(monthCalendar.getByRole("table", { name: "Lịch tháng 12/2026" })).toBeVisible();
  await expect(monthCalendar.getByRole("button", { name: "Gieo sạ · PLT-0007-02" })).toBeVisible();
  await monthCalendar.getByRole("button", { name: "Hết PHI tham khảo · PLT-0007-01 · Amistar Top Duo" }).click();
  const phiDialog = poPage.getByRole("dialog", { name: "Chi tiết thửa–vụ" });
  await expect(phiDialog.getByRole("region", { name: "Chi tiết sự kiện đã chọn" })).toContainText("Hết PHI");
  await phiDialog.getByRole("button", { name: "Đóng", exact: true }).click();
  await poPage.getByRole("button", { name: "Dòng thời gian" }).click();
  await expect(poPage.getByRole("region", { name: "Dòng thời gian cả vụ" })
    .getByRole("button", { name: "Dự kiến thu hoạch · PLT-0007-02" })).toBeVisible();
  await poPage.getByRole("button", { name: "Lịch tháng", exact: true }).click();
  await expect(monthCalendar.getByRole("button", { name: "Đã báo thu hoạch · PLT-0007-01" })).toBeVisible();
  await monthCalendar.getByRole("button", { name: "Đã báo thu hoạch · PLT-0007-01" }).click();
  const harvestDialog = poPage.getByRole("dialog", { name: "Chi tiết thửa–vụ" });
  await harvestDialog.getByRole("button", { name: "Chỉnh sửa mốc" }).click();
  const editHarvest = poPage.getByRole("dialog", { name: "Chỉnh sửa mốc canh tác" });
  await expect(editHarvest.getByLabel("Ghi chú")).toHaveValue("Sổ đồng ruộng");
  await editHarvest.getByLabel("Ngày", { exact: true }).fill("2026-12-19");
  const saveHarvest = poPage.waitForRequest((request) =>
    request.method() === "POST" && new URL(request.url()).pathname.endsWith("/milestones"));
  await editHarvest.getByRole("button", { name: "Lưu mốc" }).click();
  expect((await saveHarvest).postDataJSON()).toMatchObject({
    kind: "HARVEST_REPORTED", date: "2026-12-19", expectedRevision: 1, evidenceRef: "Sổ đồng ruộng",
  });
  await expect(editHarvest).toHaveCount(0);
  await harvestDialog.getByRole("button", { name: "Đóng", exact: true }).click();
  await expect(monthCalendar.getByRole("cell", { name: /19.*Đã báo thu hoạch · PLT-0007-01/ })).toBeVisible();
  await expect(monthCalendar.getByRole("button", { name: "Đã thu mua · PLT-0007-01" })).toBeVisible();
  await monthCalendar.getByRole("button", { name: "Phun thuốc · PLT-0007-01" }).click();
  const eventDialog = poPage.getByRole("dialog", { name: "Chi tiết thửa–vụ" });
  await expect(eventDialog.getByText("Amistar Top Duo")).toBeVisible();
  await eventDialog.getByRole("button", { name: "Đóng", exact: true }).click();

  await monthCalendar.getByRole("button", { name: "Ngày 2026-12-24" }).click();
  await poPage.getByRole("button", { name: "Ghi nhận mốc canh tác" }).click();
  const recordDialog = poPage.getByRole("dialog", { name: "Ghi nhận mốc canh tác" });
  await recordDialog.getByLabel("Thửa ruộng").selectOption(IDS.plotSeason1);
  await expect(recordDialog.getByLabel("Ngày", { exact: true })).toHaveValue("2026-12-24");
  const saveAppointment = poPage.waitForRequest((request) =>
    request.method() === "POST" && new URL(request.url()).pathname.endsWith("/milestones"));
  await recordDialog.getByRole("button", { name: "Lưu mốc" }).click();
  expect((await saveAppointment).postDataJSON()).toMatchObject({
    kind: "PLANNED_PROCUREMENT", date: "2026-12-24", expectedRevision: 2,
  });
  await expect(monthCalendar.getByRole("cell", { name: /24.*Hẹn thu mua · PLT-0007-01/ })).toBeVisible();

  // Direct farmer detail -> scoped farmer access (no re-selecting farmer)
  await poPage.goto("/field/farmers/new");
  await poPage.getByRole("button", { name: "Hà Văn Khải" }).click();
  const farmerModal = poPage.getByRole("dialog", { name: "Hồ sơ chi tiết nông hộ" });
  await farmerModal.getByRole("link", { name: "Quản lý quyền truy cập" }).click();
  await expect(poPage).toHaveURL(new RegExp(`/field/farmer-access\\?farmerId=${IDS.farmer1}`));
  await expect(poPage.getByText("Đang xem đúng nông hộ")).toBeVisible();
  await expect(poPage.getByLabel("Nông hộ")).toHaveCount(0);
  await poCtx.close();

  // 3. Farmer /home shows paginated full PRC receipts table
  state.currentUser = FARMER_USER;
  const farmerHomeCtx = await browser.newContext();
  await installApi(farmerHomeCtx, state);
  const farmerHomePage = await farmerHomeCtx.newPage();
  await seedUser(farmerHomePage, FARMER_USER);

  await farmerHomePage.goto("/home");
  const receiptsRegion = farmerHomePage.getByRole("region", {
    name: /Tất cả phiếu thu mua \(PRC\)/,
  });
  await expect(receiptsRegion.getByText("PRC-20261221-0099")).toBeVisible();
  await expect(receiptsRegion.getByText(/8\.500 VND/)).toBeVisible();
  await expect(receiptsRegion.getByText(/Đông Xuân 2026-2027/)).toBeVisible();
  await expect(receiptsRegion.getByText("Đã nhận đúng khối lượng")).toBeVisible();
  await farmerHomeCtx.close();
});
