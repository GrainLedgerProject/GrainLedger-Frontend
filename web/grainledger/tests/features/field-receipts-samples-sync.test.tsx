import "fake-indexeddb/auto";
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
import { MemoryRouter } from "react-router-dom";
import i18n from "@/app/i18n";
import { sampleEndpoints } from "@/api/compliance";
import { cropCalendarEndpoints, preharvestEndpoints } from "@/api/captureExtended";
import { ApiError, ApiTimeoutError } from "@/api/client";
import { procurementEndpoints } from "@/api/procurement";
import { useAuthStore } from "@/app/store/authStore";
import { useUiStore } from "@/app/store/uiStore";
import { getQueuedFarmers, queueFarmer, removeQueuedFarmer } from "@/features/field/offline/farmerQueue";
import {
  getQueuedProcurements,
  queueProcurement,
  removeQueuedProcurement,
  syncQueuedProcurements,
} from "@/features/field/offline/procurementQueue";
import { FieldSampleRegistrationPage } from "@/features/field/pages/FieldSampleRegistrationPage";
import { OfflineSyncQueuePage } from "@/features/field/pages/OfflineSyncQueuePage";
import { ProcurementReceiptPage } from "@/features/field/pages/ProcurementReceiptPage";

function renderPage(ui: React.ReactNode, initialEntry = "/") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("ProcurementReceiptPage, FieldSampleRegistrationPage & OfflineSyncQueuePage", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("vi");
    useUiStore.setState({
      isOnline: true,
      procurementSyncMode: "manual",
      pendingOfflineCount: 0,
    });
    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: "tok",
      user: {
        id: "po-1",
        email: "po@grainledger.test",
        displayName: "Cán bộ Thu mua",
        role: "CUSTOMER_PROCUREMENT_OFFICER",
        organizationId: "org-cust",
        isActive: true,
        permissions: ["purchases.read", "purchases.write", "farms.read"],
      },
    });
  });

  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    const queued = await getQueuedProcurements();
    for (const item of queued) {
      await removeQueuedProcurement(item.id);
    }
    for (const item of await getQueuedFarmers()) {
      await removeQueuedFarmer(item.id);
    }
    useAuthStore.setState({ isAuthenticated: false, user: null, accessToken: null });
  });

  it("loads receipts, retains fields after rejection and queues the original write after a timeout", async () => {
    vi.spyOn(preharvestEndpoints, "getPolicy").mockResolvedValue({ requireReviewForProcurement: false, version: 1 });
    vi.spyOn(preharvestEndpoints, "getReviews").mockResolvedValue({ items: [], page: 1, pageSize: 20, totalCount: 0, hasMore: false });
    const calendar = vi.spyOn(cropCalendarEndpoints, "getPlotSeasonCalendar").mockResolvedValue({
      plotSeasonId: "ps-1", plotCode: "PLOT-01", seasonName: "Đông Xuân 2026",
      farmerCode: "FARM-01", companyId: "org-cust", status: "ACTIVE",
      canRecordFarmerDates: false, canPlanProcurement: true, milestones: [], events: [], warnings: [],
    });
    vi.spyOn(procurementEndpoints, "getProcurements").mockResolvedValue({
      items: [
        {
          id: "rec-1",
          code: "PRC-001",
          farmerId: "f-1",
          farmerName: "Nguyễn Văn A",
          receivedAt: "2026-12-05T08:00:00Z",
          totalQuantityKg: 5000,
          status: "COMMITTED",
        },
      ],
      page: 1,
      pageSize: 25,
      totalCount: 1,
      hasMore: false,
    });
    vi.spyOn(procurementEndpoints, "getFarmers").mockResolvedValue({
      items: [
        { id: "f-1", code: "FARM-01", name: "Nguyễn Văn A", phoneNumber: "0901", address: "Cần Thơ" },
      ],
      page: 1,
      pageSize: 100,
      totalCount: 1,
      hasMore: false,
    });
    vi.spyOn(procurementEndpoints, "getPlots").mockResolvedValue({
      items: [{ id: "p-1", farmerId: "f-1", code: "PLOT-01", areaM2: 1000 }],
      page: 1,
      pageSize: 100,
      totalCount: 1,
      hasMore: false,
    });
    vi.spyOn(procurementEndpoints, "getPlotSeasons").mockResolvedValue({
      items: [
        {
          id: "ps-1",
          plotId: "p-1",
          plotCode: "PLOT-01",
          seasonName: "Đông Xuân 2026",
          riceVariety: "ST25",
          riceVarietyId: "var-st25",
        },
      ],
      page: 1,
      pageSize: 100,
      totalCount: 1,
      hasMore: false,
    });
    vi.spyOn(procurementEndpoints, "getReferenceData").mockResolvedValue({
      commodity: { id: "com-1", code: "RAW_PADDY", name: "Lúa tươi" },
      massUnits: [{ code: "KG", name: "Kilogram", kgFactor: "1" }],
      receivingOptions: [
        {
          collectionSiteId: "site-1",
          collectionSiteCode: "SITE-1",
          collectionSiteName: "Bến Thốt Nốt",
          receivingLocationId: "loc-1",
          receivingLocationCode: "REC-01",
        },
      ],
    });
    const regSpy = vi
      .spyOn(procurementEndpoints, "registerProcurement")
      .mockResolvedValue({
        id: "rec-2",
        code: "PRC-002",
        totalNetMassKg: "1500",
        status: "COMMITTED",
      });

    renderPage(<ProcurementReceiptPage />);

    expect(await screen.findByText("PRC-001")).toBeTruthy();

    async function fillReceipt() {
      fireEvent.click(screen.getByRole("button", { name: /Lập Phiếu Thu Mua mới/i }));
      const dialog = await screen.findByRole("dialog", { name: /Lập Phiếu Thu Mua Lúa Tươi Mới/i });
      await within(dialog).findByRole("option", { name: /Nguyễn Văn A/ });
      await within(dialog).findByRole("option", { name: /Bến Thốt Nốt/ });
      const selects = within(dialog).getAllByRole("combobox");
      fireEvent.change(selects[0], { target: { value: "f-1" } });
      fireEvent.change(selects[1], { target: { value: "site-1|loc-1" } });
      await within(dialog).findByRole("option", { name: /PLOT-01/ });
      fireEvent.change(selects[2], { target: { value: "ps-1" } });
      fireEvent.change(within(dialog).getByPlaceholderText("VD: 5000"), { target: { value: "1500" } });
      fireEvent.change(within(dialog).getByPlaceholderText("VD: 24.5"), { target: { value: "21.5" } });
      fireEvent.change(selects[3], { target: { value: "KG" } });
      await waitFor(() => expect(calendar).toHaveBeenCalledWith("ps-1", expect.anything()));
      await waitFor(() => expect((within(dialog).getByRole("button", { name: /Lập Phiếu & Tạo Lô Nguồn/ }) as HTMLButtonElement).disabled).toBe(false));
      return dialog;
    }

    const firstReceipt = await fillReceipt();
    fireEvent.submit(firstReceipt.querySelector("form")!);
    await waitFor(() => expect(firstReceipt.isConnected, within(firstReceipt).queryAllByRole("alert").map((alert) => alert.textContent).join(" | ")).toBe(false));
    await waitFor(() => expect(regSpy).toHaveBeenCalledTimes(1));

    const rejectedReceipt = await fillReceipt();
    const weight = within(rejectedReceipt).getByPlaceholderText("VD: 5000");
    regSpy.mockRejectedValueOnce(new ApiError(400, "Invalid weight", {
      errors: { "payload.items[0].measuredValue": ["Khối lượng vượt giới hạn."] },
    }));
    fireEvent.submit(rejectedReceipt.querySelector("form")!);
    expect(await within(rejectedReceipt).findByText("Khối lượng vượt giới hạn.")).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(weight));
    expect((weight as HTMLInputElement).value).toBe("1500");

    regSpy.mockRejectedValueOnce(new ApiTimeoutError());
    fireEvent.submit(rejectedReceipt.querySelector("form")!);
    await waitFor(() => expect(rejectedReceipt.isConnected).toBe(false));
    expect(regSpy).toHaveBeenCalledTimes(3);
    const [queued] = await getQueuedProcurements();
    expect(queued.request).toEqual(regSpy.mock.calls[2][0]);

    useUiStore.setState({ isOnline: false });
    expect(
      await screen.findByText(/Chế độ hiện trường ngoại tuyến/i),
    ).toBeTruthy();
  });

  it.each(["reported", "different"] as const)("screens the selected PRC harvest date (%s)", async (scenario) => {
    const captureExt = await import("@/api/captureExtended");
    vi.spyOn(captureExt.preharvestEndpoints, "getPolicy").mockResolvedValue({
      requireReviewForProcurement: true,
      version: 1,
    });
    const reviews = vi.spyOn(captureExt.preharvestEndpoints, "getReviews").mockResolvedValue({
      items: [
        {
          id: "rev-eligible-1",
          plotSeasonId: "ps-1",
          marketId: "m-eu",
          harvestOn: "2026-12-04",
          status: "ELIGIBLE_FOR_SAMPLING",
          recordedStatus: "ELIGIBLE_FOR_SAMPLING",
          sprayCount: 1,
          pendingFarmerSubmissionCount: 0,
          incompleteSprayItemCount: 0,
          noSpraysConfirmed: false,
          evidenceRef: "AUTO",
          reason: "Đạt yêu cầu PHI",
          reviewedAt: "2026-12-01T08:00:00Z",
          reviewedBy: "po-1",
          findings: [],
        },
      ],
    });
    const calendar = vi.spyOn(
      captureExt.cropCalendarEndpoints,
      "getPlotSeasonCalendar",
    ).mockResolvedValue({
      plotSeasonId: "ps-1",
      plotCode: "PLOT-01",
      seasonName: "Đông Xuân 2026",
      farmerCode: "FARM-01",
      companyId: "org-cust",
      status: "ACTIVE",
      canRecordFarmerDates: false,
      canPlanProcurement: true,
      warnings: [],
      events: [],
      milestones: [
        {
          kind: "HARVEST_REPORTED",
          date: "2026-12-04",
          revision: 1,
          recordedBy: "farmer-1",
          recordedAt: "2026-12-04T06:00:00Z",
        },
      ],
    });
    vi.spyOn(procurementEndpoints, "getProcurements").mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 20,
      totalCount: 0,
      hasMore: false,
    });
    vi.spyOn(procurementEndpoints, "getFarmers").mockResolvedValue({
      items: [{ id: "f-1", code: "FARM-01", name: "Nguyễn Văn A" }],
      page: 1,
      pageSize: 100,
      totalCount: 1,
      hasMore: false,
    });
    vi.spyOn(procurementEndpoints, "getPlots").mockResolvedValue({
      items: [{ id: "p-1", farmerId: "f-1", code: "PLOT-01" }],
      page: 1,
      pageSize: 100,
      totalCount: 1,
      hasMore: false,
    });
    vi.spyOn(procurementEndpoints, "getPlotSeasons").mockResolvedValue({
      items: [
        {
          id: "ps-1",
          plotId: "p-1",
          plotCode: "PLOT-01",
          seasonName: "Đông Xuân 2026",
          riceVariety: "ST25",
          riceVarietyId: "var-st25",
        },
      ],
      page: 1,
      pageSize: 100,
      totalCount: 1,
      hasMore: false,
    });
    vi.spyOn(procurementEndpoints, "getReferenceData").mockResolvedValue({
      commodity: { id: "com-1", code: "RAW_PADDY", name: "Lúa tươi" },
      massUnits: [{ code: "KG", name: "Kilogram", kgFactor: "1" }],
      receivingOptions: [
        {
          collectionSiteId: "site-1",
          collectionSiteCode: "SITE-1",
          collectionSiteName: "Bến Thốt Nốt",
          receivingLocationId: "loc-1",
          receivingLocationCode: "REC-01",
        },
      ],
    });
    const regSpy = vi
      .spyOn(procurementEndpoints, "registerProcurement")
      .mockResolvedValue({
        id: "rec-9",
        code: "PRC-009",
        farmerId: "f-1",
        collectionSiteId: "site-1",
        receivingLocationId: "loc-1",
        commodityId: "com-1",
        status: "PENDING_ARRIVAL",
        receivedBy: "po-1",
        receivedAt: "2026-12-05T08:00:00Z",
        capturedAt: "2026-12-05T08:00:00Z",
        recordedAt: "2026-12-05T08:00:00Z",
        eventId: "ev-9",
        totalNetMassKg: "1500",
        items: [],
      });

    const savedReview = (await reviews("ps-1")).items[0];
    const quickCheck = vi.spyOn(preharvestEndpoints, "quickCheck");
    renderPage(<ProcurementReceiptPage />);
    fireEvent.click(
      await screen.findByRole("button", { name: /Lập Phiếu Thu Mua mới/i }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: /Lập Phiếu Thu Mua Lúa Tươi Mới/i,
    });
    await within(dialog).findByRole("option", { name: /Nguyễn Văn A/ });
    const selects = within(dialog).getAllByRole("combobox");
    fireEvent.change(selects[0], { target: { value: "f-1" } });
    await within(dialog).findByRole("option", { name: /PLOT-01/ });
    fireEvent.change(selects[1], { target: { value: "site-1|loc-1" } });
    fireEvent.change(selects[2], { target: { value: "ps-1" } });

    expect(await within(dialog).findByText(/Ngày thu hoạch nông hộ đã khai.*2026-12-04/)).toBeTruthy();
    const harvestDate = within(dialog).getByLabelText(/Ngày thu hoạch thực tế/) as HTMLInputElement;
    const button = () => within(dialog).getByRole("button", { name: "Kiểm tra điều kiện thu mua" }) as HTMLButtonElement;
    const submit = () => fireEvent.submit(dialog.querySelector("form")!);
    expect(harvestDate.value).toBe("2026-12-04");
    expect(harvestDate.readOnly).toBe(false);
    await within(dialog).findByText(/Đã tự động gắn mã/);
    fireEvent.change(within(dialog).getByLabelText(/Thời điểm cân/), {
      target: { value: "2026-12-06T12:00" },
    });

    fireEvent.change(within(dialog).getByPlaceholderText("VD: 5000"), {
      target: { value: "1500" },
    });
    fireEvent.change(within(dialog).getByPlaceholderText("VD: 24.5"), {
      target: { value: "21.5" },
    });
    fireEvent.change(selects[3], { target: { value: "KG" } });

    if (scenario === "reported") {
      quickCheck.mockResolvedValueOnce(savedReview);
      fireEvent.click(button());
      await within(dialog).findByText(/Đã tự động gắn mã/);
      expect(quickCheck).toHaveBeenCalledWith({
        plotSeasonId: "ps-1", harvestOn: "2026-12-04",
      }, expect.any(AbortSignal));
      submit();
      await waitFor(() => expect(regSpy).toHaveBeenCalledTimes(1));
      expect(regSpy.mock.calls[0][0].payload?.items?.[0]).toMatchObject({
        plotSeasonId: "ps-1", harvestedOn: "2026-12-04", preharvestReviewId: "rev-eligible-1",
      });
      return;
    }

    fireEvent.change(harvestDate, { target: { value: "2026-12-08" } });
    expect(button().disabled).toBe(true);
    submit();
    expect(await within(dialog).findAllByText(/Ngày thu hoạch không thể sau ngày cân thu mua/)).toBeTruthy();
    expect(regSpy).not.toHaveBeenCalled();

    fireEvent.change(harvestDate, { target: { value: "2026-12-05" } });
    const confirmation = () => within(dialog).getByLabelText(/Xác nhận ngày thu hoạch thực tế khác ngày Farmer khai/);
    expect(button().disabled).toBe(true);
    const reason = "Farmer xác nhận thu hoạch ngày 05/12 khi giao lúa";
    fireEvent.change(confirmation(), { target: { value: reason } });
    const corrected = { ...savedReview, id: "rev-actual", harvestOn: "2026-12-05" };
    quickCheck.mockResolvedValueOnce({ status: "REVIEW_REQUIRED", findings: ["Thiếu quy tắc"] })
      .mockResolvedValueOnce({ ...corrected, status: "INELIGIBLE", findings: ["PHI chưa đạt"] })
      .mockResolvedValueOnce(savedReview)
      .mockResolvedValueOnce(corrected);
    for (const finding of ["Thiếu quy tắc", "PHI chưa đạt", null]) {
      fireEvent.click(button());
      await waitFor(() => expect(button().disabled).toBe(false));
      if (finding) expect(await within(dialog).findByText(finding)).toBeTruthy();
      expect(within(dialog).queryByText(/Đã tự động gắn mã/)).toBeNull();
      submit();
      expect(regSpy).not.toHaveBeenCalled();
    }
    fireEvent.click(button());
    await within(dialog).findByText(/Đã tự động gắn mã/);
    expect(quickCheck).toHaveBeenLastCalledWith({
      plotSeasonId: "ps-1", harvestOn: "2026-12-05", reason,
    }, expect.any(AbortSignal));

    fireEvent.change(harvestDate, { target: { value: "2026-12-04" } });
    expect(within(dialog).queryByText(/Đã tự động gắn mã/)).toBeNull();
    submit();
    expect(regSpy).not.toHaveBeenCalled();
    fireEvent.change(harvestDate, { target: { value: "2026-12-05" } });
    fireEvent.change(confirmation(), { target: { value: reason } });
    quickCheck.mockResolvedValueOnce(corrected);
    fireEvent.click(button());
    await within(dialog).findByText(/Đã tự động gắn mã/);

    const farmerCalendar = await calendar("ps-1");
    calendar.mockResolvedValue({
      ...farmerCalendar,
      milestones: [{ ...farmerCalendar.milestones[0], date: "2026-12-03", revision: 2 }],
    });
    regSpy.mockRejectedValueOnce(new ApiError(409, "Farmer harvest changed", { code: "PREHARVEST_REVIEW_STALE" }));
    submit();
    await within(dialog).findByText(/Kết quả sàng lọc đã hết hiệu lực/);
    await within(dialog).findByText(/Ngày thu hoạch nông hộ đã khai.*2026-12-03/);
    expect(within(dialog).queryByText(/Đã tự động gắn mã/)).toBeNull();
    submit();
    expect(regSpy).toHaveBeenCalledTimes(1);

    quickCheck.mockResolvedValueOnce({ ...corrected, id: "rev-current" });
    fireEvent.click(button());
    await within(dialog).findByText(/Đã tự động gắn mã/);
    submit();
    await waitFor(() => expect(regSpy).toHaveBeenCalledTimes(2));
    expect(regSpy.mock.calls[1][0].payload?.items?.[0]).toMatchObject({
      plotSeasonId: "ps-1", harvestedOn: "2026-12-05", preharvestReviewId: "rev-current",
    });
  });

  it("hides sample creation without purchases.write and records sample collection when permitted", async () => {
    vi.spyOn(sampleEndpoints, "getSamples").mockResolvedValue({
      items: [
        {
          id: "smp-1",
          sourceLotId: "src-1",
          code: "SMP-001",
          sealCode: "SEAL-001",
          collectedAt: "2026-12-05T10:00:00Z",
          handoverCount: 0,
          materialDescription: "Lúa ST25",
        },
      ],
      page: 1,
      pageSize: 20,
      totalCount: 1,
      hasMore: false,
    });

    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: "tok",
      user: {
        id: "viewer-1",
        email: "viewer@grainledger.test",
        displayName: "Viewer",
        role: "AUTHORIZED_STOCK_VIEWER",
        organizationId: "org-cust",
        isActive: true,
        permissions: ["samples.read"],
      },
    });
    const readOnly = renderPage(<FieldSampleRegistrationPage />);
    expect(await screen.findByText("SMP-001")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Lấy mẫu" })).toBeNull();
    readOnly.unmount();

    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: "tok",
      user: {
        id: "po-1",
        email: "po@grainledger.test",
        displayName: "PO",
        role: "CUSTOMER_PROCUREMENT_OFFICER",
        organizationId: "org-cust",
        isActive: true,
        permissions: ["purchases.write", "purchases.read"],
      },
    });
    vi.spyOn(procurementEndpoints, "getProcurements").mockResolvedValue({
      items: [
        {
          id: "rec-1",
          code: "PRC-001",
          farmerId: "f-1",
          farmerName: "Nguyễn Văn A",
          receivedAt: "2026-12-05T08:00:00Z",
          totalQuantityKg: 5000,
        },
      ],
      page: 1,
      pageSize: 50,
      totalCount: 1,
      hasMore: false,
    });
    vi.spyOn(procurementEndpoints, "getProcurement").mockResolvedValue({
      id: "rec-1",
      code: "PRC-001",
      farmerId: "f-1",
      farmerName: "Nguyễn Văn A",
      receivedAt: "2026-12-05T08:00:00Z",
      items: [
        {
          id: "item-1",
          sourceLotId: "src-1",
          lotCode: "SRC-01",
          riceVariety: "ST25",
          measuredValue: "5000",
          measuredUnit: "KG",
          moisturePercent: "20",
        },
      ],
    });
    vi.spyOn(sampleEndpoints, "getSample").mockResolvedValue({
      id: "smp-2",
      sourceLotId: "src-1",
      code: "SMP-002",
      sealCode: "SEAL-999",
      collectedAt: "2026-12-06T08:00:00Z",
      handoverCount: 0,
      handovers: [],
    });
    vi.spyOn(procurementEndpoints, "getSourceLot").mockResolvedValue({
      id: "src-1",
      lotCode: "SRC-01",
      riceVariety: "ST25",
    } as never);
    const createSpy = vi
      .spyOn(sampleEndpoints, "createSample")
      .mockResolvedValue({
        id: "smp-2",
        sourceLotId: "src-1",
        code: "SMP-002",
        sealCode: "SEAL-999",
        collectedAt: "2026-12-06T08:00:00Z",
        handoverCount: 0,
      });

    renderPage(<FieldSampleRegistrationPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Lấy mẫu" }));
    const dialog = await screen.findByRole("dialog", { name: "Ghi nhận lấy mẫu" });

    fireEvent.change(await within(dialog).findByLabelText("Phiếu thu mua"), {
      target: { value: "rec-1" },
    });
    fireEvent.change(await within(dialog).findByLabelText(/Lô nguồn/i), {
      target: { value: "src-1" },
    });
    await within(dialog).findByRole("option", { name: /SRC-01/ });
    fireEvent.change(within(dialog).getByLabelText(/Lô nguồn/i), {
      target: { value: "src-1" },
    });
    fireEvent.change(within(dialog).getByLabelText(/Mã niêm phong/i), {
      target: { value: "SEAL-999" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu mẫu" }));

    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));
  });

  it("displays queued farmers and receipts and sends both from the manual sync screen", async () => {
    const user = useAuthStore.getState().user!;
    useAuthStore.setState({ user: { ...user, permissions: [...user.permissions, "farms.write"] } });
    const farmerRequest = {
      deviceId: "dev-1",
      clientOperationId: "farmer-sync-1",
      capturedAt: "2026-12-06T09:00:00Z",
      payloadSchemaVersion: 2,
      payload: { entityId: "farmer-1", code: null, name: "Nông hộ chờ gửi", contact: null },
    };
    await queueFarmer(farmerRequest);
    await queueProcurement({
      deviceId: "dev-1",
      clientOperationId: "op-sync-1",
      capturedAt: "2026-12-06T09:00:00Z",
      payloadSchemaVersion: 2,
      payload: {
        entityId: "ent-1",
        farmerId: "f-1",
        receivedAt: "2026-12-06T08:30:00Z",
        collectionSiteId: "site-1",
        receivingLocationId: "loc-1",
        commodityId: "com-1",
        items: [
          {
            plotSeasonId: "ps-1",
            measuredValue: "1200",
            measuredUnit: "KG",
            moisturePercent: "22",
          },
        ],
      },
      meta: {
        farmerName: "Nông hộ Offline",
        plotLabel: "PLOT-01",
      },
    });

    vi.spyOn(procurementEndpoints, "registerProcurement").mockResolvedValue({
      id: "rec-synced",
      code: "PRC-SYNC",
    });
    const createFarmer = vi.spyOn(procurementEndpoints, "createFarmer").mockResolvedValue({
      id: "farmer-1",
      code: "FRM-01",
      name: "Nông hộ chờ gửi",
      contact: null,
      createdAt: farmerRequest.capturedAt,
    });

    useUiStore.setState({ isOnline: false, isBackendConnected: false });
    renderPage(<OfflineSyncQueuePage />);

    expect(await screen.findByText(/1200\s*KG.*Độ ẩm\s*22%/)).toBeTruthy();
    expect(screen.getByText("Nông hộ chờ gửi")).toBeTruthy();
    const syncButton = screen.getByRole("button", {
      name: /Đồng bộ \(2\)/,
    }) as HTMLButtonElement;
    expect(syncButton.disabled).toBe(true);

    useUiStore.setState({ isOnline: true, isBackendConnected: true });
    await waitFor(() => expect(syncButton.disabled).toBe(false));
    fireEvent.click(syncButton);

    await waitFor(async () => {
      const remaining = await getQueuedProcurements();
      expect(remaining).toHaveLength(0);
    });
    expect(await getQueuedFarmers()).toHaveLength(0);
    expect(createFarmer).toHaveBeenCalledWith(farmerRequest);
    // Ensure sync helper export remains healthy
    expect(typeof syncQueuedProcurements).toBe("function");
  });
});
