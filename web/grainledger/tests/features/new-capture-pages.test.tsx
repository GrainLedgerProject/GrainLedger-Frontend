import {coordination} from "@/api/coordination";
import {PickupSchedule} from "@/features/field/components/PickupSchedule";
import {ReportPage,WorkPage} from "@/features/field/pages/CoordinationPage";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation } from "react-router-dom";
import i18n from "@/app/i18n";
import { useAuthStore } from "@/app/store/authStore";
import { ApiError } from "@/api/client";
import { catalogsEndpoints } from "@/api/catalogs";
import {
  farmerAccessEndpoints,
  farmerPortalEndpoints,
  farmerReviewEndpoints,
  type FarmerSprayItemInput,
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
import { SeasonMonthCalendar } from "@/features/field/components/SeasonMonthCalendar";
import * as calendarDates from "@/features/field/model/cropCalendarDates";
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

async function reloadPageData() {
  const button = screen.getByRole<HTMLButtonElement>("button", { name: "Tải lại dữ liệu", exact: true });
  await waitFor(() => expect(button.disabled).toBe(false));
  fireEvent.click(button);
}

beforeEach(async () => {
  await i18n.changeLanguage("vi");
  vi.spyOn(coordination,"actions").mockResolvedValue({items:[]});
  vi.spyOn(coordination,"schedule").mockResolvedValue({status:"NONE",revision:0,date:null,history:[],canPropose:true,canCounter:false,canConfirm:false,canCancel:false});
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

  it("shows plot and season in Farmer spray history after the assignment expires", async () => {
    const submission = {
      id: "expired-submission",
      companyId: "company-1",
      assignmentId: "expired-assignment",
      farmerUserId: "farmer-1",
      plotCode: "THUA-HET-HAN",
      seasonName: "Hè Thu 2025",
      companyName: "Công ty thu mua",
      status: "RECORDED",
      payload: JSON.stringify({ appliedOn: "2025-06-10", items: [], noSpraysConfirmed: true }),
      revisionNo: 1,
      version: 1,
      createdAt: "2025-06-10T08:00:00Z",
      updatedAt: "2025-06-10T08:00:00Z",
    };
    vi.spyOn(farmerPortalEndpoints, "getAssignments").mockResolvedValue({
      items: [],
    });
    vi.spyOn(farmerPortalEndpoints, "getSubstances").mockResolvedValue({
      items: [],
    });
    vi.spyOn(farmerPortalEndpoints, "getSubmissions").mockResolvedValue({
      items: [submission],
      page: 1,
      pageSize: 20,
      hasMore: false,
    });
    vi.spyOn(farmerPortalEndpoints, "getSubmission").mockResolvedValue({
      submission,
      reviews: [],
      revisions: [],
    });
    vi.spyOn(farmerPortalEndpoints, "getCorrectionRequests").mockResolvedValue({
      items: [],
    });
    wrap(<FarmerSpraySubmissionsPage />);
    const row = await screen.findByRole("row", { name: /THUA-HET-HAN.*Hè Thu 2025/ });
    fireEvent.click(within(row).getByRole("button", { name: "Chi tiết" }));
    expect(await screen.findByRole("heading", {
      name: "Chi tiết khai báo · THUA-HET-HAN · Hè Thu 2025",
    })).toBeTruthy();
  });

  it.each(["single", "mixed", "choose", "stale", "already"] as const)(
    "only fills missing amounts in recorded Farmer declarations (%s)",
    async (scenario) => {
      const first = { productName: "Thuốc Đã Ghi", appliedAmount: "1", appliedUnit: "KG" };
      const missing = {
        productName: "Thuốc Thiếu Lượng", appliedAmount: null, appliedUnit: null,
        ingredients: [{ substanceId: "sub-1", labelConcentration: "200", labelConcentrationUnit: "G/KG" }],
      };
      const items: FarmerSprayItemInput[] = scenario === "single" ? [missing]
        : scenario === "choose" ? [first, { ...missing, productName: "Thuốc Thiếu Khác" }, missing]
        : [first, missing];
      const index = items.length - 1;
      const base = {
        id: "sub-recorded", companyId: "c-1", assignmentId: "asg-1", farmerUserId: "u-1",
        plotCode: "PLOT-1", status: "RECORDED", revisionNo: 1, version: 3, officialDeclarationId: "decl-1",
        createdAt: "2026-12-01T08:00:00Z", updatedAt: "2026-12-01T08:00:00Z",
      };
      const submission = (currentItems: FarmerSprayItemInput[], noSpraysConfirmed = false) => ({
        ...base,
        payload: JSON.stringify({ assignmentId: "asg-1", appliedOn: "2026-12-01",
          treatedAreaHa: "1.5", items: currentItems, noSpraysConfirmed }),
      });
      const rows = (currentItems: FarmerSprayItemInput[]) => ({
        items: [
          submission(currentItems),
          { ...submission([first]), id: "sub-complete", plotCode: "PLOT-COMPLETE" },
          { ...submission([], true), id: "sub-no-spray", plotCode: "PLOT-NONE" },
          { ...submission([missing]), id: "sub-draft", plotCode: "PLOT-DRAFT", status: "DRAFT" },
        ],
        page: 1, pageSize: 20, hasMore: false,
      });
      vi.spyOn(farmerPortalEndpoints, "getAssignments").mockResolvedValue({ items: [] });
      vi.spyOn(farmerPortalEndpoints, "getSubstances").mockResolvedValue({ items: [] });
      vi.spyOn(farmerPortalEndpoints, "getCorrectionRequests").mockResolvedValue({ items: [] });
      const history = vi.spyOn(farmerPortalEndpoints, "getSubmissions").mockResolvedValue(rows(items));
      const corrected = items.map((item, i) => i === index ? { ...item, appliedAmount: "0.5", appliedUnit: "L" } : item);
      const write = vi.spyOn(farmerPortalEndpoints, "correctSprayAmount").mockImplementation(async () => {
        history.mockResolvedValue(rows(corrected));
        if (scenario === "stale") throw new ApiError(412, "Stale", { code: "FARMER_RECORD_STALE" });
        if (scenario === "already") throw new ApiError(409, "Already recorded", { code: "SPRAY_AMOUNT_ALREADY_RECORDED" });
        return { ...submission(corrected), version: 4 };
      });
      const invalidate = vi.spyOn(QueryClient.prototype, "invalidateQueries");
      wrap(<FarmerSpraySubmissionsPage />);
      const action = await screen.findByRole("button", { name: "Bổ sung lượng phun" }) as HTMLButtonElement;
      await waitFor(() => expect(action.disabled).toBe(false));
      fireEvent.click(action);
      const dialog = within(await screen.findByRole("dialog", { name: "Bổ sung lượng phun" }));
      if (scenario === "choose") {
        const products = dialog.getByLabelText("Sản phẩm cần bổ sung");
        expect(within(products).getAllByRole("option")).toHaveLength(2);
        expect(within(products).queryByRole("option", { name: /Thuốc Đã Ghi/ })).toBeNull();
        fireEvent.change(products, { target: { value: index.toString() } });
      } else {
        expect(dialog.queryByLabelText("Sản phẩm cần bổ sung")).toBeNull();
        expect(dialog.getByText("Thuốc Thiếu Lượng")).toBeTruthy();
      }
      const amount = dialog.getByLabelText("Lượng sản phẩm đã phun");
      const save = dialog.getByRole("button", { name: "Lưu lượng phun" });
      fireEvent.change(dialog.getByLabelText("Đơn vị"), { target: { value: "L" } });
      fireEvent.change(amount, { target: { value: "0" } });
      fireEvent.click(save);
      expect(write).not.toHaveBeenCalled();
      fireEvent.change(amount, { target: { value: "0,5" } });
      fireEvent.click(save);
      await screen.findByText(/Thuốc Thiếu Lượng \(0\.5 L\)/);
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "Bổ sung lượng phun" })).toBeNull());
      expect(write).toHaveBeenCalledTimes(1);
      expect(write).toHaveBeenCalledWith("sub-recorded", expect.objectContaining({
        deviceId: "web-portal", clientOperationId: expect.any(String), capturedAt: expect.any(String),
        expectedVersion: 3, payload: { itemIndex: index, appliedAmount: "0.5", appliedUnit: "L" },
      }));
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ["crop-calendar-detail", "u-1"] });
      expect(screen.getAllByRole("row", { name: /PLOT-1/ })).toHaveLength(1);
      expect(screen.queryAllByRole("button", { name: "Bổ sung lượng phun" })).toHaveLength(scenario === "choose" ? 1 : 0);
      if (scenario === "stale") expect(screen.getByText(/Khai báo đã thay đổi/)).toBeTruthy();
      if (scenario === "already") expect(screen.getByText(/Lượng phun đã được bổ sung/)).toBeTruthy();
    },
  );

  it("renders FarmerCropCalendarPage", async () => {
    vi.spyOn(farmerPortalEndpoints, "getAssignments").mockResolvedValue({
      items: [],
    });
    wrap(<FarmerCropCalendarPage />);
    expect(await screen.findByRole("heading", { level: 1 })).toBeTruthy();
  });

  it("renders FarmerAccessPage", async () => {
    const links = vi.spyOn(farmerAccessEndpoints, "getLinks").mockResolvedValue({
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
    const invitations = vi.spyOn(farmerAccessEndpoints, "getInvitations").mockResolvedValue({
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
    await reloadPageData();
    await waitFor(() => {
      expect(links).toHaveBeenCalledTimes(2);
      expect(invitations).toHaveBeenCalledTimes(2);
    });
  });

  it("renders FarmerSprayReviewsPage", async () => {
    const reviews = vi.spyOn(farmerReviewEndpoints, "getReviews").mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 20,
      hasMore: false,
    });
    vi.spyOn(catalogsEndpoints, "getActiveSubstances").mockResolvedValue({
      items: [], page: 1, pageSize: 50, totalCount: 0, hasMore: false,
    });
    vi.spyOn(farmerAccessEndpoints, "getLinks").mockResolvedValue({ items: [] });
    vi.spyOn(procurementEndpoints, "getPlotSeasons").mockResolvedValue({
      items: [], page: 1, pageSize: 50, totalCount: 0, hasMore: false,
    });
    const detail = vi.spyOn(farmerReviewEndpoints, "getReviewDetail");
    wrap(<FarmerSprayReviewsPage />);
    expect(await screen.findByRole("heading", { level: 1 })).toBeTruthy();
    await reloadPageData();
    await waitFor(() => expect(reviews).toHaveBeenCalledTimes(2));
    expect(detail).not.toHaveBeenCalled();
  });

  it("renders FarmerSprayReviewsPage with readable context, ingredients, candidates, and localized decisions", async () => {
    const subPayload = JSON.stringify({
      assignmentId: "asg-1",
      appliedOn: "2027-01-12",
      treatedAreaHa: "1.5",
      evidenceRef: "Sổ tay canh tác #12",
      noSpraysConfirmed: false,
      items: [
        {
          productName: "Beam 75WP",
          appliedAmount: "0.5",
          appliedUnit: "KG",
          ingredients: [
            {
              substanceId: "sub-tcz",
              labelConcentration: "75",
              labelConcentrationUnit: "%",
            },
          ],
        },
      ],
    });
    const noSprayPayload = JSON.stringify({
      assignmentId: "asg-1",
      appliedOn: "2027-01-15",
      noSpraysConfirmed: true,
      items: [],
    });

    vi.spyOn(catalogsEndpoints, "getActiveSubstances").mockResolvedValue({
      items: [{ id: "sub-tcz", code: "TCZ", name: "Tricyclazole" }],
      page: 1,
      pageSize: 50,
      totalCount: 1,
      hasMore: false,
    });
    vi.spyOn(farmerAccessEndpoints, "getLinks").mockResolvedValue({
      items: [
        {
          id: "link-1",
          companyId: "c-1",
          farmerId: "f-1",
          farmerName: "Nguyễn Văn A",
          farmerCode: "FRM-001",
          userId: "farmer-u-1",
          email: "nva@example.com",
          status: "ACTIVE",
          version: 1,
        },
      ],
    });
    vi.spyOn(farmerAccessEndpoints, "getLinkAssignments").mockResolvedValue({
      items: [
        {
          id: "asg-1",
          companyId: "c-1",
          plotSeasonId: "ps-1",
          code: "THUA-01",
          name: "Đông Xuân 2027",
          riceVariety: "ST25",
          targetMarketId: "m-eu",
          targetMarketName: "European Union",
          startsOn: "2026-12-01",
          endsOn: "2027-04-01",
          version: 1,
        },
      ],
    });
    vi.spyOn(procurementEndpoints, "getPlotSeasons").mockResolvedValue({
      items: [
        {
          id: "ps-1",
          plotId: "p-1",
          seasonId: "s-1",
          plotCode: "THUA-01",
          seasonName: "Đông Xuân 2027",
          riceVariety: "ST25",
          targetMarketId: "m-eu",
          targetMarketCode: "EU",
          targetMarketName: "European Union",
          canEdit: true,
          canDelete: false,
        },
      ],
      page: 1,
      pageSize: 50,
      totalCount: 1,
      hasMore: false,
    });
    vi.spyOn(farmerReviewEndpoints, "getReviews").mockResolvedValue({
      items: [
        {
          id: "rev-11112222",
          companyId: "c-1",
          assignmentId: "asg-1",
          farmerUserId: "farmer-u-1",
          status: "SUBMITTED",
          payload: subPayload,
          revisionNo: 2,
          version: 3,
          createdAt: "2027-01-12T08:00:00Z",
          updatedAt: "2027-01-13T09:00:00Z",
        },
        {
          id: "rev-33334444",
          companyId: "c-1",
          assignmentId: "asg-1",
          farmerUserId: "farmer-u-1",
          status: "ACCEPTED",
          payload: noSprayPayload,
          revisionNo: 1,
          version: 2,
          createdAt: "2027-01-15T08:00:00Z",
          updatedAt: "2027-01-16T09:00:00Z",
        },
      ],
      page: 1,
      pageSize: 20,
      hasMore: false,
    });
    vi.spyOn(farmerReviewEndpoints, "getReviewDetail").mockImplementation(
      async (id) => ({
        submission: {
          id,
          companyId: "c-1",
          assignmentId: "asg-1",
          farmerUserId: "farmer-u-1",
          status: id === "rev-11112222" ? "SUBMITTED" : "ACCEPTED",
          payload: id === "rev-11112222" ? subPayload : noSprayPayload,
          revisionNo: id === "rev-11112222" ? 2 : 1,
          version: id === "rev-11112222" ? 3 : 2,
          createdAt: "2027-01-12T08:00:00Z",
          updatedAt: "2027-01-13T09:00:00Z",
        },
        candidates:
          id === "rev-11112222"
            ? [
                {
                  id: "decl-99998888",
                  appliedOn: "2027-01-12",
                  evidenceRef: "Biên bản phun #4",
                },
              ]
            : [],
        reviews: [
          {
            id: "ev-1",
            submissionId: id,
            revisionNo: 1,
            action: "SUBMITTED",
            actorId: "farmer-u-1",
            recordedAt: "2027-01-12T08:05:00Z",
          },
        ],
        corrections:
          id === "rev-11112222"
            ? [
                {
                  id: "cor-1",
                  companyId: "c-1",
                  farmerUserId: "farmer-u-1",
                  submissionId: id,
                  officialDeclarationId: "decl-99998888",
                  reason: "Bổ sung chính xác liều lượng 0.5 KG",
                  recordedAt: "2027-01-13T08:00:00Z",
                },
              ]
            : [],
      }),
    );
    const decideSpy = vi
      .spyOn(farmerReviewEndpoints, "decideReview")
      .mockResolvedValue({
        id: "rev-11112222",
        companyId: "c-1",
        assignmentId: "asg-1",
        farmerUserId: "farmer-u-1",
        status: "ACCEPTED",
        payload: subPayload,
        revisionNo: 2,
        version: 4,
        createdAt: "2027-01-12T08:00:00Z",
        updatedAt: "2027-01-13T10:00:00Z",
      });

    const { container } = wrap(<FarmerSprayReviewsPage />);

    const submissionSelect = (await screen.findByLabelText(
      /Chọn tờ khai/,
    )) as HTMLSelectElement;
    await waitFor(() => {
      expect(submissionSelect.value).toBe("rev-11112222");
    });
    expect(
      within(submissionSelect).getByRole("option", {
        name: /Beam 75WP \(0.5 KG\)/,
      }),
    ).toBeTruthy();
    expect(
      within(submissionSelect).getByRole("option", {
        name: /Xác nhận không phun thuốc/,
      }),
    ).toBeTruthy();
    expect((await screen.findAllByText(/Nguyễn Văn A/)).length).toBeGreaterThan(0);
    await waitFor(() => {
      expect(container.querySelector("svg[data-market-flag='EU']")).not.toBeNull();
    });

    // First pending submission is auto-selected and its full details render immediately
    expect(await screen.findByText("Tricyclazole (TCZ)")).toBeTruthy();
    expect(screen.getByText("75 %")).toBeTruthy();
    expect(screen.getByText("1.5 ha")).toBeTruthy();
    expect(screen.getByText(/Biên bản phun #4/)).toBeTruthy();
    expect(screen.getByText("Bổ sung chính xác liều lượng 0.5 KG")).toBeTruthy();
    expect(screen.getByText("Nông hộ gửi duyệt")).toBeTruthy();

    // Decision dropdown uses readable Vietnamese labels
    expect(
      screen.getByRole("option", { name: "Chấp nhận & tạo khai báo mới" }),
    ).toBeTruthy();
    expect(screen.queryByRole("option", { name: "ACCEPT_NEW" })).toBeNull();

    // Submit decision with required reason (due to matching candidate)
    fireEvent.change(screen.getByLabelText(/Lý do \/ ghi chú/), {
      target: { value: "Đã xác minh với kỹ thuật viên" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lưu quyết định" }));
    await waitFor(() => {
      expect(decideSpy).toHaveBeenCalledWith(
        "rev-11112222",
        expect.objectContaining({
          expectedVersion: 3,
          payload: expect.objectContaining({
            action: "ACCEPT_NEW",
            reason: "Đã xác minh với kỹ thuật viên",
          }),
        }),
      );
    });

    // Switch to the no-spray submission via the single selector
    fireEvent.change(submissionSelect, { target: { value: "rev-33334444" } });
    expect(
      await screen.findByText(
        "Nông hộ xác nhận KHÔNG phun thuốc BVTV trong vụ mùa này.",
      ),
    ).toBeTruthy();

    // Status filter tabs narrow the selector options
    fireEvent.click(screen.getByRole("tab", { name: /Đã duyệt/ }));
    expect(
      within(submissionSelect).getByRole("option", {
        name: /Xác nhận không phun thuốc/,
      }),
    ).toBeTruthy();
    expect(
      within(submissionSelect).queryByRole("option", {
        name: /Beam 75WP \(0.5 KG\)/,
      }),
    ).toBeNull();
  });

  it("renders PesticideProductsPage", async () => {
    const products = vi.spyOn(pesticideProductEndpoints, "list").mockResolvedValue({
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
    const search = screen.getByRole<HTMLInputElement>("searchbox", { name: "Tìm tên sản phẩm" });
    fireEvent.change(search, { target: { value: "đạo ôn" } });
    await waitFor(() => expect(products).toHaveBeenCalledTimes(2));
    await reloadPageData();
    await waitFor(() => expect(products).toHaveBeenCalledTimes(3));
    expect(products).toHaveBeenLastCalledWith(expect.objectContaining({ q: "đạo ôn" }));
    expect(search.value).toBe("đạo ôn");
  });

  it("opens create/update modals and paginates PesticideProductsPage", async () => {
    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: "tok",
      user: {
        id: "cm-1",
        email: "cm@grainledger.test",
        displayName: "CM",
        role: "CUSTOMER_MANAGER",
        organizationId: "org-1",
        organizationName: "Mekong Export",
        isActive: true,
        permissions: ["farms.read", "pesticides.manage"],
      },
    });
    const listItems = Array.from({ length: 12 }, (_, idx) => ({
      id: `p-${idx + 1}`,
      companyId: "org-1",
      marketId: "m-1",
      name: `Sản phẩm BVTV ${String(idx + 1).padStart(2, "0")}`,
      category: "FUNGICIDE",
      sourceReference: `Ref-${idx + 1}`,
      status: "DEMO_REFERENCE",
      isArchived: false,
      version: 1,
      ingredients: [
        {
          substanceId: "sub-1",
          substanceName: "Azoxystrobin",
          concentration: 250,
          concentrationUnit: "G/L",
        },
      ],
      uses: [
        {
          targetPest: "Đạo ôn",
          maxAmountPerHa: 1,
          productUnit: "L",
          phiDays: 14,
          phiSimulated: false,
        },
      ],
    }));
    vi.spyOn(pesticideProductEndpoints, "list").mockResolvedValue({
      items: listItems,
      hasMore: false,
    });
    vi.spyOn(plotSeasonContextEndpoints, "getMarketOptions").mockResolvedValue({
      items: [{ id: "m-1", code: "EU", name: "European Union" }],
    });
    vi.spyOn(catalogsEndpoints, "getActiveSubstances").mockResolvedValue({
      items: [
        { id: "sub-1", code: "AZO", name: "Azoxystrobin", isActive: true },
      ],
      page: 1,
      pageSize: 50,
      totalCount: 1,
      hasMore: false,
    });
    const createSpy = vi
      .spyOn(pesticideProductEndpoints, "create")
      .mockResolvedValue({ id: "p-new", version: 1 });
    const updateSpy = vi
      .spyOn(pesticideProductEndpoints, "update")
      .mockResolvedValue({ id: "p-1", version: 2 });

    wrap(<PesticideProductsPage />);

    // Page 1 shows 10 items (01..10), not 11..12
    expect(await screen.findByText("Sản phẩm BVTV 01")).toBeTruthy();
    expect(screen.getByText("Sản phẩm BVTV 10")).toBeTruthy();
    expect(screen.queryByText("Sản phẩm BVTV 11")).toBeNull();
    expect(screen.getByText("Hiển thị 1–10 / 12 sản phẩm")).toBeTruthy();

    // Form is NOT rendered inline before opening modal
    expect(screen.queryByRole("dialog")).toBeNull();

    // Navigate to page 2 -> shows 11..12
    fireEvent.click(screen.getByRole("button", { name: "Trang sau" }));
    expect(await screen.findByText("Sản phẩm BVTV 11")).toBeTruthy();
    expect(screen.getByText("Sản phẩm BVTV 12")).toBeTruthy();
    expect(screen.queryByText("Sản phẩm BVTV 01")).toBeNull();

    // Changing search resets back to page 1
    fireEvent.change(screen.getByLabelText("Tìm tên sản phẩm"), {
      target: { value: "01" },
    });
    expect(await screen.findByText("Sản phẩm BVTV 01")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Tìm tên sản phẩm"), {
      target: { value: "" },
    });

    // Open Create modal and submit
    fireEvent.click(
      screen.getByRole("button", { name: "Thêm sản phẩm thuốc BVTV" }),
    );
    const createDialog = await screen.findByRole("dialog", {
      name: "Thêm sản phẩm thuốc BVTV",
    });
    fireEvent.change(within(createDialog).getByLabelText("Thị trường"), {
      target: { value: "m-1" },
    });
    fireEvent.change(within(createDialog).getByLabelText("Tên sản phẩm"), {
      target: { value: "Sản phẩm mới" },
    });
    fireEvent.change(within(createDialog).getByLabelText("Nguồn tham chiếu"), {
      target: { value: "Ref-New" },
    });
    fireEvent.change(within(createDialog).getByLabelText("Hoạt chất"), {
      target: { value: "sub-1" },
    });
    fireEvent.change(
      within(createDialog).getByLabelText("Đối tượng phòng trừ"),
      { target: { value: "Rầy nâu" } },
    );
    fireEvent.click(
      within(createDialog).getByRole("button", { name: "Thêm sản phẩm" }),
    );
    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    // Open Edit modal for item 01 and submit update
    const card01 = (await screen.findByText("Sản phẩm BVTV 01")).closest(
      "article",
    )!;
    fireEvent.click(within(card01).getByRole("button", { name: "Chỉnh sửa" }));
    const editDialog = await screen.findByRole("dialog", {
      name: "Cập nhật sản phẩm thuốc BVTV",
    });
    const nameInput = within(editDialog).getByLabelText(
      "Tên sản phẩm",
    ) as HTMLInputElement;
    expect(nameInput.value).toBe("Sản phẩm BVTV 01");
    fireEvent.change(nameInput, { target: { value: "Sản phẩm BVTV 01 sửa" } });
    fireEvent.click(
      within(editDialog).getByRole("button", { name: "Lưu cập nhật" }),
    );
    await waitFor(() =>
      expect(updateSpy).toHaveBeenCalledWith(
        "p-1",
        expect.objectContaining({
          name: "Sản phẩm BVTV 01 sửa",
          expectedVersion: 1,
        }),
      ),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("renders PreharvestScreeningPage", async () => {
    const policy = vi.spyOn(preharvestEndpoints, "getPolicy").mockResolvedValue({
      requireReviewForProcurement: true,
      version: 1,
    });
    const rules = vi.spyOn(preharvestEndpoints, "getUseRules").mockResolvedValue({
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
    await reloadPageData();
    await waitFor(() => expect(policy).toHaveBeenCalledTimes(2));
    expect(rules).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Quy tắc/ }));
    await waitFor(() => expect(rules).toHaveBeenCalledTimes(1));
    await reloadPageData();
    await waitFor(() => expect(rules).toHaveBeenCalledTimes(2));
  });

  it("groups plot schedules by season and can reach all plots without a monthly filter", async () => {
    const spring = { id: "spring", name: "Đông Xuân 2026", startsOn: "2026-01-01", endsOn: "2026-04-30" };
    const summer = { id: "summer", name: "Hè Thu 2026", startsOn: "2026-05-01", endsOn: "2026-08-31" };
    vi.spyOn(procurementEndpoints, "getCropSeasons").mockResolvedValue({
      items: [summer, spring].map((season) => ({
        ...season, companyId: "c-1", createdBy: null, version: 1, canEdit: false, canDelete: false,
      })),
      page: 1, pageSize: 100, totalCount: 2, hasMore: false,
    });
    const springPlot = {
      plotSeasonId: "ps-1",
      plotCode: "THUA-CAL-01",
      farmerCode: "ND-01",
      farmerName: "Trần Văn B",
      seasonId: spring.id,
      seasonName: spring.name,
      startsOn: spring.startsOn,
      endsOn: spring.endsOn,
      plannedHarvestOn: "2026-04-24",
      reportedHarvestOn: "2026-04-26",
      sprayCount: 2,
      procurementCount: 0,
      status: "HARVESTED_REPORTED",
    };
    const summerPlot = {
      ...springPlot, plotSeasonId: "ps-2", plotCode: "THUA-CAL-02",
      seasonId: summer.id, seasonName: summer.name, startsOn: summer.startsOn, endsOn: summer.endsOn,
      plannedHarvestOn: null, reportedHarvestOn: null, sprayCount: 0, status: "GROWING",
    };
    const laterPlot = { ...springPlot, plotSeasonId: "ps-3", plotCode: "THUA-CAL-03" };
    const overview = vi.spyOn(cropCalendarEndpoints, "getOverview").mockImplementation(async (query) => ({
      items: query?.seasonId === spring.id
        ? [springPlot, laterPlot]
        : query?.page === 2 ? [laterPlot] : [summerPlot, springPlot],
      page: query?.page ?? 1,
      pageSize: 20,
      totalCount: query?.seasonId ? 2 : 3,
      hasMore: !query?.seasonId && query?.page === 1,
      from: null,
      to: null,
    }));
    wrap(<CropCalendarPage />);
    expect(await screen.findByText("THUA-CAL-01")).toBeTruthy();
    expect(screen.getByRole("heading", { name: summer.name })).toBeTruthy();
    expect(screen.getByRole("heading", { name: spring.name })).toBeTruthy();
    const harvest = within(screen.getByRole("row", { name: /THUA-CAL-01/ }));
    expect(harvest.getByText("2026-04-24")).toBeTruthy();
    expect(harvest.getByText("2026-04-26")).toBeTruthy();
    expect(overview).toHaveBeenCalledWith(expect.objectContaining({ bySeason: true, from: undefined, to: undefined }));

    fireEvent.click(screen.getByRole("button", { name: "Trang sau" }));
    expect(await screen.findByText("THUA-CAL-03")).toBeTruthy();
    const season = await screen.findByRole("combobox", { name: "Vụ mùa" });
    await within(season).findByRole("option", { name: /Đông Xuân 2026/ });
    fireEvent.change(season, { target: { value: spring.id } });
    expect(await screen.findByText("THUA-CAL-01")).toBeTruthy();
    expect(screen.queryByText("THUA-CAL-02")).toBeNull();
    expect(overview).toHaveBeenLastCalledWith(expect.objectContaining({ seasonId: spring.id, page: 1 }));
    await reloadPageData();
    await waitFor(() => expect(overview).toHaveBeenCalledTimes(4));
  });

  it("renders readable, filterable, and actionable status labels on CropCalendarPage", async () => {
    vi.spyOn(procurementEndpoints, "getCropSeasons").mockResolvedValue({
      items: [], page: 1, pageSize: 100, totalCount: 0, hasMore: false,
    });
    vi.spyOn(cropCalendarEndpoints, "getOverview").mockResolvedValue({
      items: [
        {
          plotSeasonId: "ps-screen",
          plotCode: "THUA-01",
          farmerCode: "ND-01",
          farmerName: "Nguyễn Văn A",
          seasonName: "Đông Xuân 2027",
          startsOn: "2026-12-01",
          endsOn: "2027-04-30",
          plannedHarvestOn: "2027-03-20",
          sprayCount: 1,
          procurementCount: 0,
          status: "HARVEST_PLANNED",
          attention: "SCREENING_NOT_RECORDED",
        },
        {
          plotSeasonId: "ps-appt",
          plotCode: "THUA-02",
          farmerCode: "ND-02",
          farmerName: "Trần Thị B",
          seasonName: "Đông Xuân 2027",
          startsOn: "2026-12-01",
          endsOn: "2027-04-30",
          reportedHarvestOn: "2027-03-25",
          plannedProcurementOn: "2027-03-20",
          sprayCount: 0,
          procurementCount: 0,
          status: "HARVESTED_REPORTED",
          attention: "APPOINTMENT_BEFORE_HARVEST",
        },
        {
          plotSeasonId: "ps-ok",
          plotCode: "THUA-03",
          farmerCode: "ND-03",
          farmerName: "Lê Văn C",
          seasonName: "Đông Xuân 2027",
          startsOn: "2026-12-01",
          endsOn: "2027-04-30",
          reportedHarvestOn: "2027-03-10",
          purchasedOn: "2027-03-12",
          sprayCount: 1,
          procurementCount: 2,
          recordedReviewStatus: "ELIGIBLE_FOR_SAMPLING",
          status: "PURCHASED",
          attention: null,
        },
        {
          plotSeasonId: "ps-missing",
          plotCode: "THUA-04",
          farmerCode: "ND-04",
          farmerName: "Phạm Văn D",
          seasonName: "Đông Xuân 2027",
          startsOn: "2026-12-01",
          endsOn: "2027-04-30",
          sprayCount: 0,
          procurementCount: 0,
          status: "GROWING",
          attention: "HARVEST_DATE_MISSING",
        },
      ],
      page: 1,
      pageSize: 20,
      totalCount: 4,
      hasMore: false,
      from: "2026-12-01",
      to: "2027-04-30",
    });
    vi.spyOn(cropCalendarEndpoints, "getPlotSeasonCalendar").mockResolvedValue({
      plotSeasonId: "ps-appt",
      plotCode: "THUA-02",
      seasonName: "Đông Xuân 2027",
      farmerCode: "ND-02",
      companyId: "c-1",
      status: "HARVESTED_REPORTED",
      canRecordFarmerDates: false,
      canPlanProcurement: true,
      milestones: [{kind:"HARVEST_REPORTED",date:"2027-03-25",revision:1,recordedAt:"2027-03-25",recordedBy:"farmer"}],
      events: [],
      warnings: [],
    });

    wrap(<CropCalendarPage />);

    // Localized statuses and attention labels appear, never raw enum codes
    expect(await screen.findByText("Đã có lịch thu hoạch")).toBeTruthy();
    expect(screen.getAllByText("Đã báo thu hoạch").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Đã thu mua").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Đang canh tác").length).toBeGreaterThan(0);
    expect(screen.getByText("Chưa sàng lọc trước thu mua")).toBeTruthy();
    expect(screen.getByText("Hẹn thu mua trước thu hoạch")).toBeTruthy();
    expect(screen.getByText("Chưa có ngày thu hoạch")).toBeTruthy();
    expect(screen.getByText("Đủ điều kiện thu mua / lấy mẫu")).toBeTruthy();
    expect(screen.getByText("2 phiếu PRC")).toBeTruthy();

    expect(screen.queryByText("SCREENING_NOT_RECORDED")).toBeNull();
    expect(screen.queryByText("APPOINTMENT_BEFORE_HARVEST")).toBeNull();
    expect(screen.queryByText("HARVEST_DATE_MISSING")).toBeNull();
    expect(screen.queryByText("HARVESTED_REPORTED")).toBeNull();
    expect(screen.queryByText("PURCHASED")).toBeNull();

    // Direct preharvest link
    expect(
      screen.getByRole("link", { name: "Sàng lọc ngay" }).getAttribute("href"),
    ).toBe("/field/preharvest?plotSeasonId=ps-screen");

    // Quick status tab filtering
    fireEvent.click(screen.getByRole("tab", { name: /Cần chú ý/ }));
    expect(screen.queryByText("THUA-03")).toBeNull();
    expect(screen.getByText("THUA-01")).toBeTruthy();
    expect(screen.getByText("THUA-02")).toBeTruthy();
    expect(screen.getByText("THUA-04")).toBeTruthy();

    // Opening a plot or adjusting its appointment uses the same dialog.
    fireEvent.click(screen.getByRole("button", { name: "THUA-02" }));
    const calendarDialog = within(await screen.findByRole("dialog", { name: "Lịch tháng của thửa" }));
    expect(await calendarDialog.findByRole("heading", { name: "THUA-02 · Đông Xuân 2027" })).toBeTruthy();
    expect(calendarDialog.getAllByRole("button", { name: /^Ngày \d{4}-\d{2}-\d{2}$/ }).length).toBeGreaterThan(0);
    fireEvent.click(calendarDialog.getByRole("button", { name: "Đóng" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Đổi lịch hẹn" }));
    const appointmentDialog = within(await screen.findByRole("dialog", { name: "Ghi nhận mốc canh tác" }));
    expect(await appointmentDialog.findByDisplayValue("2027-03-25")).toBeTruthy();
    expect(appointmentDialog.getByLabelText<HTMLSelectElement>("Loại mốc").value).toBe("PLANNED_PROCUREMENT");
    expect(appointmentDialog.getAllByRole("option")).toHaveLength(1);
    expect(appointmentDialog.getByRole("heading", { name: "Lịch đến nhận và cân lúa · THUA-02" })).toBeTruthy();
    expect(screen.queryByText(/THUA-02 · Đông Xuân 2027 · HARVESTED_REPORTED/)).toBeNull();
  });

  it("shows daily overflow and all plots across months in the season timeline", async () => {
    const overview = vi.spyOn(cropCalendarEndpoints, "getSeasonMonth").mockImplementation(async (_season, _month, _signal, wholeSeason) => ({
      seasonId: "spring", seasonName: "Đông Xuân", monthStart: "2026-03-01", canPlanProcurement: false,
      plots: Array.from({ length: 4 }, (_, index) => ({
        plotSeasonId: `ps-${index}`, plotCode: `THUA-${index}`, farmerCode: "ND-01", farmerName: "Trần Văn B",
      })),
      events: [
        ...Array.from({ length: 4 }, (_, index) => ({
          plotSeasonId: `ps-${index}`, kind: "SOWN", date: "2026-03-04", sourceId: `sow-${index}`,
        })),
        ...(wholeSeason ? [{ plotSeasonId: "ps-3", kind: "PHI_END", date: "2026-04-02",
          sourceId: "spray-item", productName: "Thuốc A" }] : []),
      ],
    }));
    wrap(<SeasonMonthCalendar seasonId="spring" seasonName="Đông Xuân" initialMonth="2026-03" userKey="staff" />);
    expect(await screen.findByRole("button", { name: "Gieo sạ · THUA-0" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Gieo sạ · THUA-3" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "+ 1 mốc" }));
    const day = within(await screen.findByRole("dialog", { name: "Ngày 2026-03-04" }));
    expect(day.getByRole("button", { name: "Gieo sạ · THUA-3" })).toBeTruthy();
    expect(day.getByRole<HTMLButtonElement>("button", { name: "Ghi nhận mốc canh tác" }).disabled).toBe(true);
    expect(overview).toHaveBeenCalledWith("spring", "2026-03-01", expect.anything());
    fireEvent.click(day.getByRole("button", { name: "Đóng" }));
    fireEvent.click(screen.getByRole("button", { name: "Dòng thời gian" }));
    const timeline = within(await screen.findByRole("region", { name: "Dòng thời gian cả vụ" }));
    expect(timeline.getByRole("button", { name: "Gieo sạ · THUA-3" })).toBeTruthy();
    expect(timeline.getByRole("button", { name: "2026-04-02" })).toBeTruthy();
    expect(timeline.getByRole("button", { name: "Hết PHI tham khảo · THUA-3 · Thuốc A" })).toBeTruthy();
    expect(overview).toHaveBeenLastCalledWith("spring", "2026-03-01", expect.anything(), true);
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

  it("records multi-ingredient spray directly without draft/submit controls on FarmerSpraySubmissionsPage", async () => {
    vi.spyOn(farmerPortalEndpoints, "getAssignments").mockResolvedValue({
      items: [
        {
          id: "asg-1",
          companyId: "c-1",
          companyName: "Mekong Export",
          plotSeasonId: "ps-1",
          code: "PLT-01",
          name: "Đông Xuân 2027",
          riceVariety: "ST25",
          targetMarketId: "m-1",
          targetMarketName: "EU",
          startsOn: "2026-01-01",
          endsOn: "2027-06-30",
          version: 1,
        },
      ],
    });
    vi.spyOn(farmerPortalEndpoints, "getSubstances").mockResolvedValue({
      items: [
        { id: "sub-1", code: "AZO", name: "Azoxystrobin" },
        { id: "sub-2", code: "DIF", name: "Difenoconazole" },
      ],
    });
    vi.spyOn(pesticideProductEndpoints, "list").mockResolvedValue({
      items: [{
        id: "product-template",
        companyId: "c-1",
        marketId: "m-1",
        name: "Combo mẫu",
        category: "Fungicide",
        sourceReference: "Test",
        status: "DEMO_REFERENCE",
        isArchived: false,
        version: 1,
        ingredients: [
          { substanceId: "sub-1", concentration: 200, concentrationUnit: "G/KG" },
          { substanceId: "sub-2", concentration: 125, concentrationUnit: "MG/KG" },
        ],
        uses: [{ targetPest: "Test", maxAmountPerHa: 1, productUnit: "KG", phiSimulated: true }],
      }],
      hasMore: false,
    });
    vi.spyOn(farmerPortalEndpoints, "getSubmissions").mockResolvedValue({
      items: [
        {
          id: "subm-1",
          companyId: "c-1",
          assignmentId: "asg-1",
          farmerUserId: "u-1",
          status: "RECORDED",
          revisionNo: 1,
          version: 1,
          officialDeclarationId: "decl-1",
          createdAt: "2026-02-01T08:00:00Z",
          updatedAt: "2026-02-01T08:00:00Z",
          payload: JSON.stringify({
            assignmentId: "asg-1",
            appliedOn: "2026-02-01",
            treatedAreaHa: "1.5",
            items: [
              {
                productName: "Amistar Top",
                appliedAmount: "0.75",
                appliedUnit: "L",
              },
            ],
          }),
        },
      ],
      page: 1,
      pageSize: 20,
      hasMore: false,
    });
    vi.spyOn(farmerPortalEndpoints, "getCorrectionRequests").mockResolvedValue({
      items: [],
    });
    const recordSpy = vi
      .spyOn(farmerPortalEndpoints, "recordSpray")
      .mockResolvedValue({
        id: "subm-2",
        companyId: "c-1",
        assignmentId: "asg-1",
        farmerUserId: "u-1",
        status: "RECORDED",
        revisionNo: 1,
        version: 1,
        createdAt: "2026-02-02T08:00:00Z",
        updatedAt: "2026-02-02T08:00:00Z",
        payload: "{}",
      });

    wrap(<FarmerSpraySubmissionsPage />);

    expect(await screen.findByText(/Amistar Top \(0\.75 L\)/)).toBeTruthy();
    expect(screen.getByText("Đã ghi nhận")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Lưu bản nháp" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Nộp duyệt" })).toBeNull();

    fireEvent.change(screen.getByLabelText(/Thửa - vụ được phân công/), {
      target: { value: "asg-1" },
    });
    const referenceProduct = await screen.findByLabelText("Chọn nhanh từ danh mục sản phẩm");
    fireEvent.change(referenceProduct, { target: { value: "product-template" } });
    expect((referenceProduct as HTMLSelectElement).value).toBe("product-template");
    expect((screen.getByLabelText("Đơn vị lượng") as HTMLSelectElement).value).toBe("KG");
    expect(screen.getAllByLabelText<HTMLSelectElement>("Hoạt chất").map((field) => field.value))
      .toEqual(["sub-1", "sub-2"]);
    expect(screen.getAllByLabelText<HTMLSelectElement>("Đơn vị nồng độ").map((field) => field.value))
      .toEqual(["G/KG", "MG/KG"]);
    for (const field of [
      screen.getByLabelText("Tên sản phẩm"),
      screen.getByLabelText("Đơn vị lượng"),
      ...screen.getAllByLabelText("Hoạt chất"),
      ...screen.getAllByLabelText("Nồng độ trên nhãn"),
      ...screen.getAllByLabelText("Đơn vị nồng độ"),
      screen.getByRole("button", { name: "Xóa hoạt chất 2" }),
      screen.getByRole("button", { name: "+ Thêm hoạt chất" }),
    ]) {
      expect(field.hasAttribute("disabled")).toBe(true);
    }
    expect(screen.getByLabelText("Lượng sản phẩm đã phun").hasAttribute("disabled")).toBe(false);

    fireEvent.change(referenceProduct, { target: { value: "" } });
    expect(screen.getByLabelText("Tên sản phẩm").hasAttribute("disabled")).toBe(false);
    expect(screen.getByLabelText("Đơn vị lượng").hasAttribute("disabled")).toBe(false);
    expect(screen.getByLabelText("Hoạt chất").hasAttribute("disabled")).toBe(false);
    expect(screen.getByLabelText("Đơn vị nồng độ").hasAttribute("disabled")).toBe(false);
    fireEvent.change(screen.getByLabelText("Diện tích đã phun (ha)"), {
      target: { value: "1.2" },
    });
    fireEvent.change(screen.getByLabelText("Tên sản phẩm"), {
      target: { value: "Combo Duo" },
    });
    fireEvent.change(screen.getByLabelText("Lượng sản phẩm đã phun"), {
      target: { value: "0.6" },
    });
    fireEvent.click(screen.getByRole("button", { name: "+ Thêm hoạt chất" }));
    const subSelects = screen.getAllByLabelText("Hoạt chất");
    const concInputs = screen.getAllByLabelText("Nồng độ trên nhãn");
    fireEvent.change(subSelects[0], { target: { value: "sub-1" } });
    fireEvent.change(concInputs[0], { target: { value: "200" } });
    fireEvent.change(subSelects[1], { target: { value: "sub-2" } });
    fireEvent.change(concInputs[1], { target: { value: "125" } });

    fireEvent.click(screen.getByRole("button", { name: "Ghi nhận khai báo" }));
    await waitFor(() => expect(recordSpy).toHaveBeenCalledTimes(1));
    expect(recordSpy.mock.calls[0][0].payload).toMatchObject({
      assignmentId: "asg-1",
      treatedAreaHa: "1.2",
      items: [
        {
          productName: "Combo Duo",
          appliedAmount: "0.6",
          appliedUnit: "L",
          substanceId: null,
          ingredients: [
            { substanceId: "sub-1", labelConcentration: "200", labelConcentrationUnit: "G/L" },
            { substanceId: "sub-2", labelConcentration: "125", labelConcentrationUnit: "G/L" },
          ],
        },
      ],
    });
    const correction=vi.spyOn(farmerPortalEndpoints,"correctRecordedSpray").mockResolvedValue({} as never);
    fireEvent.click(await screen.findByRole("button",{name:"Sửa khai báo"}));
    fireEvent.change(screen.getByLabelText("Tên sản phẩm"),{target:{value:"Amistar updated"}});
    fireEvent.click(screen.getByRole("button",{name:"Lưu thay đổi"}));
    await waitFor(()=>expect(correction).toHaveBeenCalledTimes(1));
    expect(correction.mock.calls[0]).toMatchObject(["subm-1",{expectedVersion:1,payload:{assignmentId:"asg-1",noSpraysConfirmed:false,treatedAreaHa:"1.5",items:[{productName:"Amistar updated",appliedAmount:"0.75",appliedUnit:"L"}]}}]);
  });

  it("renders monthly calendar grid with PHI end and spray product details on FarmerCropCalendarPage", async () => {
    vi.spyOn(calendarDates, "vietnamToday").mockReturnValue("2027-02-20");
    const assignmentsSpy = vi.spyOn(farmerPortalEndpoints, "getAssignments").mockResolvedValue({
      items: [
        {
          id: "asg-1",
          companyId: "c-1",
          companyName: "Mekong Export",
          plotSeasonId: "ps-1",
          code: "PLT-01",
          name: "Đông Xuân 2027",
          riceVariety: "ST25",
          startsOn: "2027-01-01",
          endsOn: "2027-04-30",
          version: 1,
        },
      ],
    });
    const plotCalendarSpy = vi.spyOn(cropCalendarEndpoints, "getPlotSeasonCalendar").mockResolvedValue({
      plotSeasonId: "ps-1",
      plotCode: "PLT-01",
      seasonName: "Đông Xuân 2027",
      farmerCode: "FRM-01",
      companyId: "c-1",
      status: "ACTIVE",
      canRecordFarmerDates: true,
      canPlanProcurement: false,
      milestones: [],
      warnings: [],
      events: [
        {
          kind: "SPRAY",
          date: "2027-02-05",
          label: "Phun thuốc",
          source: "Farmer",
          treatedAreaHa: 1.5,
          sprayProducts: [
            {
              name: "Amistar Top",
              appliedAmount: 0.75,
              appliedUnit: "L",
              activeSubstances: ["Azoxystrobin", "Difenoconazole"],
              phiDays: 14,
              phiSimulated: true,
              earliestHarvestOn: "2027-02-19",
              phiNote: "Tham khảo nhãn demo.",
            },
          ],
        },
        {
          kind: "PHI_END",
          date: "2027-02-19",
          label: "Hết PHI",
          source: "Rule",
        },
      ],
    });

    wrap(<FarmerCropCalendarPage />);

    expect(await screen.findByRole("grid")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Hết PHI" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Phun thuốc" }));
    expect(await screen.findByText(/Amistar Top/)).toBeTruthy();
    expect(screen.getByText(/0\.75 L/)).toBeTruthy();
    expect(screen.getByText(/1\.5 ha/)).toBeTruthy();
    const save = vi.spyOn(cropCalendarEndpoints, "recordMilestone").mockResolvedValue({
      kind: "SOWN", date: "2027-02-20", revision: 1, recordedBy: "farmer", recordedAt: "2027-02-20T00:00:00Z",
    });
    fireEvent.click(screen.getByRole("button", { name: "Ngày 2027-02-24" }));
    const day = within(await screen.findByRole("dialog", { name: "Ngày 2027-02-24" }));
    fireEvent.click(day.getByRole("button", { name: "Ghi nhận mốc canh tác" }));
    const form = within(await screen.findByRole("dialog", { name: "Ghi nhận mốc canh tác" }));
    expect(form.getByText("PLT-01", { exact: true })).toBeTruthy();
    const date = form.getByLabelText<HTMLInputElement>("Ngày", { exact: true });
    expect(date.value).toBe("2027-02-24");
    const kind = form.getByLabelText<HTMLSelectElement>("Loại mốc");
    expect(kind.value).toBe("PLANNED_HARVEST");
    expect(form.getByRole<HTMLOptionElement>("option", { name: "Gieo sạ" }).disabled).toBe(false);
    fireEvent.change(kind, { target: { value: "SOWN" } });
    expect(kind.value).toBe("SOWN");
    const submit = form.getByRole<HTMLButtonElement>("button", { name: "Lưu mốc" });
    expect(submit.disabled).toBe(true);
    expect(form.getByRole("alert").textContent).toContain("Mốc thực tế cần ngày hôm nay hoặc trước đó.");
    fireEvent.change(date, { target: { value: "2027-02-20" } });
    await waitFor(() => expect(submit.disabled).toBe(false));
    fireEvent.click(submit);
    await waitFor(() => expect(save).toHaveBeenCalledWith("ps-1", {
      kind: "SOWN", date: "2027-02-20", expectedRevision: 0, evidenceRef: null,
    }));

    const prevAssignmentsCalls = assignmentsSpy.mock.calls.length;
    const prevCalendarCalls = plotCalendarSpy.mock.calls.length;
    await reloadPageData();
    await waitFor(() => {
      expect(assignmentsSpy.mock.calls.length).toBe(prevAssignmentsCalls + 1);
      expect(plotCalendarSpy.mock.calls.length).toBe(prevCalendarCalls + 1);
    });
  });

  it("scopes FarmerAccessPage directly when opened with ?farmerId=", async () => {
    const getFarmerSpy = vi
      .spyOn(procurementEndpoints, "getFarmer")
      .mockResolvedValue({
        id: "f-9",
        code: "FRM-0009",
        name: "Trần Văn C",
        email: "tvc@example.com",
      });
    const getLinksSpy = vi
      .spyOn(farmerAccessEndpoints, "getLinks")
      .mockResolvedValue({ items: [] });
    const getInvitesSpy = vi
      .spyOn(farmerAccessEndpoints, "getInvitations")
      .mockResolvedValue({ items: [] });
    vi.spyOn(procurementEndpoints, "getPlots").mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 100,
      totalCount: 0,
      hasMore: false,
    });
    vi.spyOn(procurementEndpoints, "getPlotSeasons").mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 100,
      totalCount: 0,
      hasMore: false,
    });

    wrap(<FarmerAccessPage />, "/field/farmer-access?farmerId=f-9");

    expect(
      await screen.findByRole("heading", { level: 1, name: /FRM-0009 · Trần Văn C/ }),
    ).toBeTruthy();
    expect(getFarmerSpy).toHaveBeenCalledWith("f-9");
    expect(getLinksSpy).toHaveBeenCalledWith({ farmerId: "f-9" });
    expect(getInvitesSpy).toHaveBeenCalledWith({ farmerId: "f-9" });
    expect(screen.queryByRole("combobox", { name: "Nông hộ" })).toBeNull();
    expect(
      (screen.getByLabelText("Email nhận lời mời") as HTMLInputElement).value,
    ).toBe("tvc@example.com");
  });

  it("clears previous purchase eligibility check panel when switching plot-season on PreharvestScreeningPage", async () => {
    vi.spyOn(preharvestEndpoints, "getPolicy").mockResolvedValue({
      requireReviewForProcurement: true,
      version: 1,
    });
    vi.spyOn(preharvestEndpoints, "getReviews").mockResolvedValue({
      items: [],
    });
    vi.spyOn(plotSeasonContextEndpoints, "getMarketOptions").mockResolvedValue({
      items: [{ id: "m-1", code: "EU", name: "European Union" }],
    });
    vi.spyOn(procurementEndpoints, "getPlotSeasons").mockResolvedValue({
      items: [
        {
          id: "ps-1",
          plotId: "plot-1",
          seasonId: "s-1",
          plotCode: "PLT-01",
          seasonName: "Đông Xuân 2027",
          riceVariety: "ST25",
          targetMarketId: "m-1",
          createdBy: "u-1",
          version: 1,
          canEdit: true,
          canDelete: false,
        },
        {
          id: "ps-2",
          plotId: "plot-2",
          seasonId: "s-1",
          plotCode: "PLT-02",
          seasonName: "Đông Xuân 2027",
          riceVariety: "OM18",
          targetMarketId: "m-1",
          createdBy: "u-1",
          version: 1,
          canEdit: true,
          canDelete: false,
        },
      ],
      page: 1,
      pageSize: 100,
      totalCount: 2,
      hasMore: false,
    });
    vi.spyOn(
      cropCalendarEndpoints,
      "getPlotSeasonCalendar",
    ).mockResolvedValue({
      plotSeasonId: "ps-1",
      plotCode: "PLT-01",
      seasonName: "Đông Xuân 2027",
      farmerCode: "FRM-01",
      companyId: "c-1",
      status: "ACTIVE",
      canRecordFarmerDates: false,
      canPlanProcurement: true,
      milestones: [],
      events: [],
      warnings: [],
    });
    vi.spyOn(preharvestEndpoints, "quickCheck").mockResolvedValue({
      id: "rev-1",
      plotSeasonId: "ps-1",
      marketId: "m-1",
      harvestOn: "2027-02-20",
      status: "ELIGIBLE_FOR_SAMPLING",
      recordedStatus: "ELIGIBLE_FOR_SAMPLING",
      sprayCount: 1,
      pendingFarmerSubmissionCount: 0,
      incompleteSprayItemCount: 0,
      noSpraysConfirmed: false,
      evidenceRef: "AUTO",
      reason: "Thửa PLT-01 đạt điều kiện thu mua.",
      reviewedAt: "2027-02-01T08:00:00Z",
      reviewedBy: "u-1",
      findings: ["PHI đạt 18 ngày."],
      harvestDateSource: "HARVEST_REPORTED",
    });

    wrap(<PreharvestScreeningPage />);

    const selector = await screen.findByLabelText("Chọn thửa - vụ");
    await screen.findByRole("option", { name: /PLT-01/ });
    fireEvent.change(selector, { target: { value: "ps-1" } });
    fireEvent.click(
      screen.getByRole("button", { name: "Kiểm tra điều kiện thu mua" }),
    );
    expect(
      await screen.findByText("Thửa PLT-01 đạt điều kiện thu mua."),
    ).toBeTruthy();

    fireEvent.change(selector, { target: { value: "ps-2" } });
    expect(
      screen.queryByText("Thửa PLT-01 đạt điều kiện thu mua."),
    ).toBeNull();
    expect(screen.queryByText("PHI đạt 18 ngày.")).toBeNull();
  });
});

it("uses the current schedule revision and reloads on conflict",async()=>{
 const schedule={status:"PROPOSED",date:"2030-03-10",revision:4,canPropose:false,canCounter:true,canConfirm:true,canCancel:true,history:[]};
 vi.mocked(coordination.schedule).mockResolvedValueOnce(schedule).mockResolvedValue({...schedule,status:"CANCELLED",revision:5,canConfirm:false,canCancel:false,canCounter:false});
 const change=vi.spyOn(coordination,"change").mockRejectedValue(new ApiError(412,"Conflict"));
 wrap(<PickupSchedule userKey="farmer" calendar={{plotSeasonId:"ps",plotCode:"P1",seasonName:"S",farmerCode:"F",companyId:"c",status:"GROWING",canPlanProcurement:false,canRecordFarmerDates:true,events:[],warnings:[],milestones:[{kind:"PLANNED_HARVEST",date:"2030-03-09",revision:1,recordedBy:"F",recordedAt:"2026-01-01"}]}}/>);
 fireEvent.click(await screen.findByText("Xác nhận ngày này"));
 expect(await screen.findByText(/Đã hủy/)).toBeTruthy();
 expect(change).toHaveBeenCalledWith("ps",4,{action:"CONFIRM"});
 expect(screen.queryByText("Xác nhận ngày này")).toBeNull();
});
it("opens collection tasks, season progress plots and harvest updates in place", async () => {
  vi.spyOn(procurementEndpoints, "getCropSeasons").mockResolvedValue({
    items: [{ id: "s", name: "Spring" }], hasMore: false,
  } as never);
  vi.spyOn(cropCalendarEndpoints, "getOverview").mockResolvedValue({
    items: [
      { plotSeasonId: "ps-progress", plotCode: "PROGRESS-01", farmerName: "Nông hộ A" },
    ],
    totalCount: 1,
    hasMore: false,
  } as never);
  const plotCodes: Record<string, string> = {
    "ps-pickup": "PICKUP-01",
    "ps-progress": "PROGRESS-01",
    "ps-update": "UPDATE-01",
  };
  const calendar = vi.spyOn(cropCalendarEndpoints, "getPlotSeasonCalendar").mockImplementation(async (id) => ({
    plotSeasonId: id,
    plotCode: plotCodes[id],
    seasonName: "Spring",
    milestones: [],
  }) as never);
  vi.spyOn(coordination, "harvestUpdates").mockResolvedValue({
    items: [{
      id: "update-1",
      plotSeasonId: "ps-update",
      plotCode: "UPDATE-01",
      farmerName: "Nông hộ B",
      kind: "HARVEST_REPORTED",
      date: "2026-12-22",
      recordedAt: "2026-12-22T03:00:00Z",
    }],
  });
  vi.spyOn(coordination, "work").mockResolvedValue({
    items: [
      { kind: "SCREENING_RECHECK", farmerCode: "F", plotSeasonId: "ps-screen" },
      { kind: "APPOINTMENT_DUE", farmerCode: "F", plotSeasonId: "ps-pickup" },
      { kind: "PURCHASE_PRICE_MISSING", farmerCode: "F", procurementId: "pr" },
    ],
    page: 1, pageSize: 30, totalCount: 3, hasMore: false,
  });
  function CurrentUrl() {
    const { pathname, search } = useLocation();
    return <span data-testid="current-url">{pathname}{search}</span>;
  }
  wrap(<><WorkPage /><CurrentUrl /></>, "/field/coordination");
  expect((await screen.findAllByRole("link")).map((link) => link.getAttribute("href"))).toEqual([
    "/field/preharvest?plotSeasonId=ps-screen",
    "/field/receipts/pr",
  ]);

  const task = screen.getByRole("button", { name: /Đến hạn nhận lúa/ });
  fireEvent.click(task);
  const dialog = await screen.findByRole("dialog", { name: "Lịch hẹn thu mua" });
  expect(await within(dialog).findByRole("heading", { name: /PICKUP-01/ })).toBeTruthy();
  expect(calendar).toHaveBeenCalledWith("ps-pickup", expect.anything());
  expect(screen.getByTestId("current-url").textContent).toBe("/field/coordination");

  fireEvent.click(within(dialog).getByRole("button", { name: "Đóng" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("button", { name: /Đến hạn nhận lúa/ })).toBe(task);

  const plot = within(screen.getByRole("table")).getByRole("button", { name: /PROGRESS-01/ });
  fireEvent.click(plot);
  const progressDialog = await screen.findByRole("dialog", { name: "Lịch hẹn thu mua" });
  expect(await within(progressDialog).findByRole("heading", { name: /PROGRESS-01/ })).toBeTruthy();
  expect(calendar).toHaveBeenLastCalledWith("ps-progress", expect.anything());
  expect(screen.getByTestId("current-url").textContent).toBe("/field/coordination");

  fireEvent.click(within(progressDialog).getByRole("button", { name: "Đóng" }));
  fireEvent.click(screen.getByText("Nông hộ cập nhật thu hoạch trong 14 ngày qua"));
  const update = await screen.findByRole("button", { name: /UPDATE-01/ });
  fireEvent.click(update);
  const updateDialog = await screen.findByRole("dialog", { name: "Lịch hẹn thu mua" });
  expect(await within(updateDialog).findByRole("heading", { name: /UPDATE-01/ })).toBeTruthy();
  expect(calendar).toHaveBeenLastCalledWith("ps-update", expect.anything());
  expect(screen.getByTestId("current-url").textContent).toBe("/field/coordination");

  fireEvent.click(within(updateDialog).getByRole("button", { name: "Đóng" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("button", { name: /UPDATE-01/ })).toBe(update);
});
it("uses report totals and requires paired date filters",async()=>{
 vi.spyOn(procurementEndpoints,"getCropSeasons").mockResolvedValue({items:[{id:"s",name:"Spring"}],hasMore:false} as never);
 vi.spyOn(procurementEndpoints,"getFarmers").mockResolvedValue({items:[{id:"f",name:"Test",code:"F"}],hasMore:false});
 const report=vi.spyOn(coordination,"report").mockResolvedValue({items:[],totalCount:0,page:1,pageSize:25,hasMore:false,registeredMassKg:"100",lineCount:2,pricedLineCount:1,purchaseVnd:"123456",transportVnd:"5",handlingVnd:"0",otherVnd:"0",recordedTotalVnd:"123461",recordedCostPerKgVnd:null});
 wrap(<ReportPage/>);
 await screen.findByText("Test · F");
 fireEvent.change(screen.getByLabelText(/Nông hộ/),{target:{value:"f"}});
 expect(await screen.findByText("123.461 VND")).toBeTruthy();
 fireEvent.change(screen.getByLabelText("Từ ngày"),{target:{value:"2026-01-01"}});
 expect(report).toHaveBeenCalledTimes(1);
 expect(screen.queryByText("Tải CSV")).toBeNull();
});
