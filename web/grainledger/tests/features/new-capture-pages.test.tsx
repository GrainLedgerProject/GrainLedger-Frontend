import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import i18n from "@/app/i18n";
import { useAuthStore } from "@/app/store/authStore";
import { catalogsEndpoints } from "@/api/catalogs";
import {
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
import { procurementEndpoints } from "@/api/procurement";
import { FarmerAcceptInvitePage } from "@/features/farmer/pages/FarmerAcceptInvitePage";
import { FarmerSpraySubmissionsPage } from "@/features/farmer/pages/FarmerSpraySubmissionsPage";
import { FarmerCropCalendarPage } from "@/features/farmer/pages/FarmerCropCalendarPage";
import { FarmerAccessPage } from "@/features/field/pages/FarmerAccessPage";
import { FarmerSprayReviewsPage } from "@/features/field/pages/FarmerSprayReviewsPage";
import { PesticideProductsPage } from "@/features/field/pages/PesticideProductsPage";
import { PreharvestScreeningPage } from "@/features/field/pages/PreharvestScreeningPage";
import { CropCalendarPage } from "@/features/field/pages/CropCalendarPage";
import { ProcurementCostsPanel } from "@/features/field/components/ProcurementCostsPanel";

function wrap(ui: ReactNode, initialEntry = "/") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage("vi");
  useAuthStore.setState({
    isAuthenticated: true,
    accessToken: "mock-token",
    user: {
      id: "u-1",
      email: "user@grainledger.test",
      displayName: "Test User",
      role: "CUSTOMER_PROCUREMENT_OFFICER",
      hasAssignedRole: true,
      isActive: true,
      permissions: [
        "farms.read",
        "farms.write",
        "farmer-access.manage",
        "farmer-submissions.review",
        "farmer.self.read",
        "farmer.submissions.write",
        "procurement-costs.read",
        "procurement-costs.write",
      ],
    },
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("New Farmer Portal & Field Capture Screens", () => {
  it("renders FarmerAcceptInvitePage with invitation hash token", () => {
    const encoded = encodeURIComponent(JSON.stringify({ token: "inv-tok-123" }));
    wrap(<FarmerAcceptInvitePage />, `/farmer/accept-invite#farmer-invite=${encoded}`);
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
  });

  it("renders FarmerSpraySubmissionsPage", async () => {
    vi.spyOn(farmerPortalEndpoints, "getAssignments").mockResolvedValue({
      items: [],
    });
    vi.spyOn(farmerPortalEndpoints, "getSubstances").mockResolvedValue({
      items: [],
    });
    vi.spyOn(farmerPortalEndpoints, "getSubmissions").mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 20,
      hasMore: false,
    });
    vi.spyOn(farmerPortalEndpoints, "getCorrectionRequests").mockResolvedValue({
      items: [],
    });
    wrap(<FarmerSpraySubmissionsPage />);
    expect(await screen.findByRole("heading", { level: 1 })).toBeTruthy();
  });

  it("renders FarmerCropCalendarPage", async () => {
    vi.spyOn(farmerPortalEndpoints, "getAssignments").mockResolvedValue({
      items: [],
    });
    wrap(<FarmerCropCalendarPage />);
    expect(await screen.findByRole("heading", { level: 1 })).toBeTruthy();
  });

  it("renders FarmerAccessPage", async () => {
    vi.spyOn(farmerAccessEndpoints, "getLinks").mockResolvedValue({
      items: [
        {
          id: "link-1",
          companyId: "c-1",
          farmerId: "f-1",
          farmerName: "Nguyễn Văn A",
          farmerCode: "ND-01",
          userId: "u-f1",
          email: "nva@test.local",
          status: "ACTIVE",
          version: 1,
        },
      ],
    });
    vi.spyOn(farmerAccessEndpoints, "getInvitations").mockResolvedValue({
      items: [],
    });
    vi.spyOn(procurementEndpoints, "getFarmers").mockResolvedValue({
      items: [],
      hasMore: false,
    });
    vi.spyOn(procurementEndpoints, "getPlotSeasons").mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 100,
      totalCount: 0,
      hasMore: false,
    });
    wrap(<FarmerAccessPage />);
    expect(await screen.findByText(/Nguyễn Văn A/)).toBeTruthy();
  });

  it("renders FarmerSprayReviewsPage", async () => {
    vi.spyOn(farmerReviewEndpoints, "getReviews").mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 20,
      hasMore: false,
    });
    wrap(<FarmerSprayReviewsPage />);
    expect(await screen.findByRole("heading", { level: 1 })).toBeTruthy();
  });

  it("renders PesticideProductsPage", async () => {
    vi.spyOn(pesticideProductEndpoints, "list").mockResolvedValue({
      items: [
        {
          id: "p-1",
          companyId: "c-1",
          marketId: "m-1",
          name: "Thuốc trừ đạo ôn X",
          category: "FUNGICIDE",
          sourceReference: "Ref-01",
          status: "ACTIVE",
          isArchived: false,
          version: 1,
          ingredients: [],
          uses: [],
        },
      ],
      hasMore: false,
    });
    vi.spyOn(plotSeasonContextEndpoints, "getMarketOptions").mockResolvedValue({
      items: [{ id: "m-1", code: "EU", name: "European Union" }],
    });
    vi.spyOn(catalogsEndpoints, "getActiveSubstances").mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 50,
      totalCount: 0,
      hasMore: false,
    });
    wrap(<PesticideProductsPage />);
    expect(await screen.findByText("Thuốc trừ đạo ôn X")).toBeTruthy();
  });

  it("renders PreharvestScreeningPage", async () => {
    vi.spyOn(preharvestEndpoints, "getPolicy").mockResolvedValue({
      requireReviewForProcurement: true,
      version: 1,
    });
    vi.spyOn(preharvestEndpoints, "getUseRules").mockResolvedValue({
      items: [],
    });
    vi.spyOn(plotSeasonContextEndpoints, "getMarketOptions").mockResolvedValue({
      items: [{ id: "m-1", code: "EU", name: "European Union" }],
    });
    vi.spyOn(procurementEndpoints, "getPlotSeasons").mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 50,
      totalCount: 0,
      hasMore: false,
    });
    vi.spyOn(catalogsEndpoints, "getActiveSubstances").mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 50,
      totalCount: 0,
      hasMore: false,
    });
    wrap(<PreharvestScreeningPage />);
    expect(await screen.findByRole("heading", { level: 1 })).toBeTruthy();
  });

  it("renders CropCalendarPage", async () => {
    vi.spyOn(cropCalendarEndpoints, "getOverview").mockResolvedValue({
      items: [
        {
          plotSeasonId: "ps-1",
          plotCode: "THUA-CAL-01",
          farmerCode: "ND-01",
          farmerName: "Trần Văn B",
          seasonName: "Đông Xuân 2026",
          startsOn: "2026-01-01",
          endsOn: "2026-04-30",
          sprayCount: 2,
          procurementCount: 0,
          status: "ACTIVE",
        },
      ],
      page: 1,
      pageSize: 20,
      totalCount: 1,
      hasMore: false,
      from: "2026-01-01",
      to: "2026-06-30",
    });
    wrap(<CropCalendarPage />);
    expect(await screen.findByText("THUA-CAL-01")).toBeTruthy();
  });

  it("renders ProcurementCostsPanel with summary totals and cost row", async () => {
    vi.spyOn(procurementCostEndpoints, "list").mockResolvedValue({
      procurementId: "proc-1",
      currency: "VND",
      items: [
        {
          id: "cost-1",
          procurementId: "proc-1",
          procurementItemId: "line-1",
          category: "PURCHASE",
          status: "ACTIVE",
          version: 1,
          action: "CREATE",
          currency: "VND",
          quantityBasisKg: "1000",
          unitPricePerKg: "8500",
          amount: "8500000",
          occurredOn: "2026-03-01",
          description: "Thanh toán lúa tươi",
          recordedBy: "u-1",
          recordedAt: "2026-03-01T08:00:00Z",
        },
      ],
      page: 1,
      pageSize: 20,
      totalCount: 1,
      hasMore: false,
      purchaseTotal: "8500000",
      additionalTotal: "0",
      recordedTotal: "8500000",
      purchaseLineCount: 1,
      totalLineCount: 1,
      completeness: "COMPLETE",
    });
    wrap(
      <ProcurementCostsPanel
        procurementId="proc-1"
        items={[
          {
            id: "line-1",
            lineNo: 1,
            plotSeasonId: "ps-1",
            plotId: "plot-1",
            seasonId: "s-1",
            riceVariety: "ST25",
            measuredValue: "1000",
            measuredUnit: "KG",
            netMassKg: "1000",
            moisturePercent: "18",
            sourceLotId: "src-1",
            lotId: "lot-1",
            lotCode: "LOT-001",
            stage: "RAW_PADDY",
          },
        ]}
      />,
    );
    expect(await screen.findByText("Thanh toán lúa tươi")).toBeTruthy();
  });
});
