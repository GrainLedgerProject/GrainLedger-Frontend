import {coordination} from "@/api/coordination";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createFarmerCommand,
  farmerAccessEndpoints,
  farmerPortalEndpoints,
  farmerReviewEndpoints,
} from "@/api/farmerAccess";
import {
  cropCalendarEndpoints,
  pesticideProductEndpoints,
  plotSeasonContextEndpoints,
  preharvestEndpoints,
  procurementCostEndpoints,
} from "@/api/captureExtended";
import { useAuthStore } from "@/app/store/authStore";

const fetchMock = vi.fn<typeof fetch>();

function expectCall(
  index: number,
  expectedMethod: string,
  expectedPathAndQuery: string,
  expectedBody?: unknown,
) {
  const [url, init] = fetchMock.mock.calls[index];
  const parsed = new URL(String(url), "http://localhost");
  expect(`${parsed.pathname}${parsed.search}`).toBe(expectedPathAndQuery);
  expect(init?.method ?? "GET").toBe(expectedMethod);
  if (expectedBody !== undefined) {
    expect(JSON.parse(String(init?.body))).toEqual(expectedBody);
  }
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => Response.json({ items: [] }));
  vi.stubGlobal("fetch", fetchMock);
  useAuthStore.setState({
    isAuthenticated: true,
    accessToken: "test-token",
    user: {
      id: "user-1",
      email: "user@test.local",
      displayName: "Test User",
      role: "CUSTOMER_PROCUREMENT_OFFICER",
      isActive: true,
      permissions: ["farms.read", "farms.write"],
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  useAuthStore.setState({
    user: null,
    isAuthenticated: false,
    accessToken: null,
  });
});

describe("new Capture API wrappers (46 endpoints)", () => {
  it("calls all 9 farmerAccessEndpoints with expected methods, paths, and payloads", async () => {
    const inviteCmd = createFarmerCommand(
      { farmerId: "f-1", email: "f@test.local" },
      0,
      "op-1",
    );
    const acceptCmd = createFarmerCommand({ token: "tok-1" }, 0, "op-2");
    const reasonCmd = createFarmerCommand({ reason: "No longer needed" }, 2, "op-3");
    const assignCmd = createFarmerCommand(
      { plotSeasonId: "ps-1", startsOn: "2026-01-01", endsOn: "2026-05-01" },
      0,
      "op-4",
    );

    await farmerAccessEndpoints.getLinks({ farmerId: "f-1" });
    await farmerAccessEndpoints.getInvitations({ farmerId: "f-1" });
    await farmerAccessEndpoints.getLinkAssignments("link/1");
    await farmerAccessEndpoints.inviteFarmer(inviteCmd);
    await farmerAccessEndpoints.acceptInvitation(acceptCmd);
    await farmerAccessEndpoints.revokeInvitation("inv-1", reasonCmd);
    await farmerAccessEndpoints.assignPlotSeason("link-1", assignCmd);
    await farmerAccessEndpoints.revokeLink("link-1", reasonCmd);
    await farmerAccessEndpoints.revokeAssignment("asgn-1", reasonCmd);

    expect(fetchMock).toHaveBeenCalledTimes(9);
    expectCall(0, "GET", "/api/farmer-access/links?farmerId=f-1");
    expectCall(1, "GET", "/api/farmer-access/invitations?farmerId=f-1");
    expectCall(2, "GET", "/api/farmer-access/links/link%2F1/assignments");
    expectCall(3, "POST", "/api/farmer-access/invitations", inviteCmd);
    expectCall(4, "POST", "/api/farmer-access/invitations/accept", acceptCmd);
    expectCall(5, "POST", "/api/farmer-access/invitations/inv-1/revoke", reasonCmd);
    expectCall(6, "POST", "/api/farmer-access/links/link-1/assignments", assignCmd);
    expectCall(7, "POST", "/api/farmer-access/links/link-1/revoke", reasonCmd);
    expectCall(8, "POST", "/api/farmer-access/assignments/asgn-1/revoke", reasonCmd);
  });

  it("calls all 15 farmerPortalEndpoints with expected methods, paths, and payloads", async () => {
    const sprayCmd = createFarmerCommand(
      {
        assignmentId: "a-1",
        appliedOn: "2026-03-01",
        items: [{ productName: "Drug A", substanceId: "s-1" }],
      },
      1,
      "op-10",
    );
    const emptyCmd = createFarmerCommand({}, 1, "op-11");
    const corrCmd = createFarmerCommand(
      { submissionId: "sub-1", reason: "Typo in date" },
      0,
      "op-12",
    );

    await farmerPortalEndpoints.getAssignments();
    await farmerPortalEndpoints.getOverview({ page: 2, pageSize: 10 });
    await farmerPortalEndpoints.getSubstances();
    await farmerPortalEndpoints.getPlotSeason("ps-1");
    await farmerPortalEndpoints.getSubmissions({ page: 1, pageSize: 20 });
    await farmerPortalEndpoints.getSubmission("sub-1");
    await farmerPortalEndpoints.recordSpray(sprayCmd);
    await farmerPortalEndpoints.recordExistingSubmission("sub-1", emptyCmd);
    await farmerPortalEndpoints.createSubmission(sprayCmd);
    await farmerPortalEndpoints.updateSubmission("sub-1", sprayCmd);
    await farmerPortalEndpoints.submitSubmission("sub-1", emptyCmd);
    await farmerPortalEndpoints.withdrawSubmission("sub-1", emptyCmd);
    await farmerPortalEndpoints.getCorrectionRequests();
    await farmerPortalEndpoints.createCorrectionRequest(corrCmd);
    const amountCmd = createFarmerCommand({ itemIndex: 1, appliedAmount: "0.5", appliedUnit: "L" as const }, 3, "op-13");
    await farmerPortalEndpoints.correctSprayAmount("sub-1", amountCmd);

    expect(fetchMock).toHaveBeenCalledTimes(15);
    expectCall(0, "GET", "/api/farmer/me/assignments");
    expectCall(1, "GET", "/api/farmer/me/overview?page=2&pageSize=10");
    expectCall(2, "GET", "/api/farmer/me/substances");
    expectCall(3, "GET", "/api/farmer/me/plot-seasons/ps-1");
    expectCall(4, "GET", "/api/farmer/me/spray-submissions?page=1&pageSize=20");
    expectCall(5, "GET", "/api/farmer/me/spray-submissions/sub-1");
    expectCall(6, "POST", "/api/farmer/me/spray-records", sprayCmd);
    expectCall(7, "POST", "/api/farmer/me/spray-submissions/sub-1/record", emptyCmd);
    expectCall(8, "POST", "/api/farmer/me/spray-submissions", sprayCmd);
    expectCall(9, "PUT", "/api/farmer/me/spray-submissions/sub-1", sprayCmd);
    expectCall(10, "POST", "/api/farmer/me/spray-submissions/sub-1/submit", emptyCmd);
    expectCall(11, "POST", "/api/farmer/me/spray-submissions/sub-1/withdraw", emptyCmd);
    expectCall(12, "GET", "/api/farmer/me/spray-correction-requests");
    expectCall(13, "POST", "/api/farmer/me/spray-correction-requests", corrCmd);
    expectCall(14, "POST", "/api/farmer/me/spray-records/sub-1/amount-correction", amountCmd);
  });

  it("calls all 3 farmerReviewEndpoints", async () => {
    const decision = createFarmerCommand(
      { action: "ACCEPT_NEW" as const, reason: "Verified" },
      1,
      "op-20",
    );
    await farmerReviewEndpoints.getReviews({ page: 1, pageSize: 15, farmerId: "f-1" });
    await farmerReviewEndpoints.getReviewDetail("rev-1");
    await farmerReviewEndpoints.decideReview("rev-1", decision);

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expectCall(0, "GET", "/api/farmer-spray-reviews?page=1&pageSize=15&farmerId=f-1");
    expectCall(1, "GET", "/api/farmer-spray-reviews/rev-1");
    expectCall(2, "POST", "/api/farmer-spray-reviews/rev-1/decisions", decision);
  });

  it("calls all 3 pesticideProductEndpoints", async () => {
    const product = {
      marketId: "m-1",
      name: "Beam 75WP",
      category: "FUNGICIDE",
      sourceReference: "Label 2026",
      ingredients: [
        { substanceId: "s-1", concentration: 750, concentrationUnit: "G/KG" as const },
      ],
      uses: [
        {
          targetPest: "Blast",
          maxAmountPerHa: 0.3,
          productUnit: "KG" as const,
          phiDays: 21,
          phiSimulated: false,
        },
      ],
    };
    await pesticideProductEndpoints.list({ marketId: "m-1", q: "beam", includeArchived: true });
    await pesticideProductEndpoints.create(product);
    await pesticideProductEndpoints.update("prod-1", { ...product, expectedVersion: 2 });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expectCall(0, "GET", "/api/pesticide-products?marketId=m-1&q=beam&includeArchived=true");
    expectCall(1, "POST", "/api/pesticide-products", product);
    expectCall(2, "PUT", "/api/pesticide-products/prod-1", { ...product, expectedVersion: 2 });
  });

  it("calls all 7 preharvestEndpoints", async () => {
    const policy = { requireReviewForProcurement: true, expectedVersion: 1 };
    const review = { plotSeasonId: "ps-1", marketId: "m-1", harvestOn: "2026-04-01" };
    const rule = {
      marketId: "m-1",
      substanceId: "s-1",
      productName: "Product X",
      productUnit: "L" as const,
      maxAmountPerHa: 1.5,
      minimumDaysBeforeHarvest: 14,
      decision: "ALLOWED" as const,
      sourceReference: "EU 2026",
      effectiveFrom: "2026-01-01",
      effectiveTo: "2026-12-31",
    };

    await preharvestEndpoints.getPolicy();
    await preharvestEndpoints.updatePolicy(policy);
    await preharvestEndpoints.getReviews("ps-1");
    await preharvestEndpoints.createReview(review);
    const quickCheck = { plotSeasonId: "ps-1", harvestOn: "2026-04-02", reason: "Actual harvest confirmed" };
    await preharvestEndpoints.quickCheck(quickCheck);
    await preharvestEndpoints.getUseRules({ marketId: "m-1" });
    await preharvestEndpoints.addUseRule(rule);

    expect(fetchMock).toHaveBeenCalledTimes(7);
    expectCall(0, "GET", "/api/preharvest/policy");
    expectCall(1, "PUT", "/api/preharvest/policy", policy);
    expectCall(2, "GET", "/api/preharvest/reviews?plotSeasonId=ps-1");
    expectCall(3, "POST", "/api/preharvest/reviews", review);
    expectCall(4, "POST", "/api/preharvest/quick-check", quickCheck);
    expectCall(5, "GET", "/api/preharvest/use-rules?marketId=m-1");
    expectCall(6, "POST", "/api/preharvest/use-rules", rule);
  });

  it("calls all 5 procurementCostEndpoints", async () => {
    const createBody = {
      deviceId: "grainledger-web",
      clientOperationId: "op-30",
      capturedAt: "2026-03-01T00:00:00Z",
      payloadSchemaVersion: 1 as const,
      payload: {
        entityId: "cost-1",
        category: "PURCHASE" as const,
        procurementItemId: "line-1",
        currency: "VND" as const,
        unitPricePerKg: "8500",
        amount: null,
        occurredOn: "2026-03-01",
      },
    };
    const reviseBody = {
      deviceId: "grainledger-web",
      clientOperationId: "op-31",
      capturedAt: "2026-03-02T00:00:00Z",
      payloadSchemaVersion: 1 as const,
      payload: {
        expectedVersion: 1,
        currency: "VND" as const,
        unitPricePerKg: "8700",
        amount: null,
        occurredOn: "2026-03-01",
        reason: "Price adjustment",
      },
    };
    const voidBody = {
      deviceId: "grainledger-web",
      clientOperationId: "op-32",
      capturedAt: "2026-03-03T00:00:00Z",
      payloadSchemaVersion: 1 as const,
      payload: { expectedVersion: 2, reason: "Duplicate entry" },
    };

    await procurementCostEndpoints.list("proc-1", { page: 1, pageSize: 20 });
    await procurementCostEndpoints.getHistory("proc-1", "cost-1", { page: 1, pageSize: 10 });
    await procurementCostEndpoints.create("proc-1", createBody);
    await procurementCostEndpoints.revise("proc-1", "cost-1", reviseBody);
    await procurementCostEndpoints.voidCost("proc-1", "cost-1", voidBody);

    expect(fetchMock).toHaveBeenCalledTimes(5);
    expectCall(0, "GET", "/api/procurements/proc-1/costs?page=1&pageSize=20");
    expectCall(1, "GET", "/api/procurements/proc-1/costs/cost-1/history?page=1&pageSize=10");
    expectCall(2, "POST", "/api/procurements/proc-1/costs", createBody);
    expectCall(3, "POST", "/api/procurements/proc-1/costs/cost-1/revisions", reviseBody);
    expectCall(4, "POST", "/api/procurements/proc-1/costs/cost-1/void", voidBody);
  });

  it("calls all 3 cropCalendarEndpoints and 2 plotSeasonContextEndpoints", async () => {
    const milestone = {
      kind: "SOWN" as const,
      date: "2026-01-10",
      expectedRevision: 0,
      evidenceRef: "photo-1",
    };

    await cropCalendarEndpoints.getOverview({ from: "2026-01-01", to: "2026-06-30", page: 1, pageSize: 20 });
    await cropCalendarEndpoints.getPlotSeasonCalendar("ps-1");
    await cropCalendarEndpoints.recordMilestone("ps-1", milestone);
    await plotSeasonContextEndpoints.getMarketOptions();
    await plotSeasonContextEndpoints.previewSprayAdvisory("ps-1", { substanceIds: ["s-1"] });

    expect(fetchMock).toHaveBeenCalledTimes(5);
    expectCall(0, "GET", "/api/crop-calendar/overview?from=2026-01-01&to=2026-06-30&page=1&pageSize=20");
    expectCall(1, "GET", "/api/crop-calendar/plot-seasons/ps-1");
    expectCall(2, "POST", "/api/crop-calendar/plot-seasons/ps-1/milestones", milestone);
    expectCall(3, "GET", "/api/plot-seasons/market-options");
    expectCall(4, "POST", "/api/plot-seasons/ps-1/spray-advisory-preview", { substanceIds: ["s-1"] });
  });
});

it("posts schedule revisions, reads notifications and downloads filtered CSV", async()=>{
  const path="/api/crop-calendar/plot-seasons/ps/procurement-schedule";
  await coordination.change("ps",0,{action:"PROPOSE",date:"2027-01-01"});
  await coordination.change("ps",1,{action:"COUNTER",date:"2027-01-02"});
  await coordination.change("ps",2,{action:"CONFIRM"});
  await coordination.change("ps",3,{action:"CANCEL"});
  await coordination.readNotification("n");
  await coordination.csv({seasonId:"s",farmerId:"f",from:"",to:""});
  expectCall(0,"POST",path,{action:"PROPOSE",date:"2027-01-01",expectedRevision:0});
  expectCall(1,"POST",path,{action:"COUNTER",date:"2027-01-02",expectedRevision:1});
  expectCall(2,"POST",path,{action:"CONFIRM",expectedRevision:2});
  expectCall(3,"POST",path,{action:"CANCEL",expectedRevision:3});
  expectCall(4,"POST","/api/capture/notifications/n/read");
  expectCall(5,"GET","/api/procurement-costs/report.csv?seasonId=s&farmerId=f");
});