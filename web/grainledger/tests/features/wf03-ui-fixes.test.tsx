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
import { MemoryRouter, Route, Routes } from "react-router-dom";
import i18n from "@/app/i18n";
import { useAuthStore } from "@/app/store/authStore";
import { ApiError } from "@/api/client";
import { catalogsEndpoints } from "@/api/catalogs";
import { containerExecutionEndpoints } from "@/api/containerExecution";
import { exportEndpoints } from "@/api/exports";
import { planningEndpoints } from "@/api/planning";
import { ExportWorkspacePage } from "@/features/export/pages/ExportWorkspacePage";
import { AllocateContainerModal } from "@/features/export/components/AllocateContainerModal";
import { ExportOrderForm } from "@/features/export/components/ExportOrderForm";
import { ContainerWorkflowContent } from "@/features/export/pages/ContainerWorkflowPage";
import { ContainerCommandFeedback } from "@/features/export/components/ContainerCommandFeedback";
import { executionFixture } from "../fixtures/containerExecutionData";

const page = <T,>(items: T[], totalCount = items.length, hasMore = false) => ({
  items,
  page: 1,
  pageSize: 20,
  totalCount,
  hasMore,
});

function wrap(ui: React.ReactNode, initialPath = "/") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialPath]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("WF03 UI fixes regressions", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("vi");
    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: "tok",
      user: {
        id: "export-u1",
        email: "export@grainledger.test",
        displayName: "Export Officer",
        role: "CUSTOMER_EXPORT_OFFICER",
        organizationId: "org-1",
        isActive: true,
        permissions: [
          "export-orders.read",
          "export-orders.write",
          "containers.write",
          "blend.propose",
          "residue.evaluate",
        ],
      },
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useAuthStore.setState({
      isAuthenticated: false,
      user: null,
      accessToken: null,
    });
  });

  it("keeps order filters mounted and provides Clear filters when search returns 0 rows", async () => {
    vi.spyOn(catalogsEndpoints, "getMarkets").mockResolvedValue(page([]));
    vi.spyOn(catalogsEndpoints, "getCommodities").mockResolvedValue(page([]));
    vi.spyOn(exportEndpoints, "getOrders").mockImplementation(async (q) => {
      if (q?.q === "NO-MATCH") {
        return page([], 0, false);
      }
      return page(
        [
          {
            id: "ord-1",
            code: "EXP-2026-001",
            marketId: "m1",
            commodityId: "c1",
            requiredMassKg: "50000",
            shippingFrom: "2026-12-01",
            shippingTo: "2026-12-10",
            createdAt: "2026-11-01T00:00:00Z",
            version: 1,
          },
        ],
        25,
        true,
      );
    });

    wrap(<ExportWorkspacePage view="orders" />, "/export/orders");

    // KPI shows totalCount (25) and page label
    expect(await screen.findByText("25")).toBeTruthy();
    expect(screen.getByText("Tổng khối lượng hợp đồng (trang)")).toBeTruthy();

    const searchInput = screen.getByLabelText("Tìm mã đơn hàng");
    fireEvent.change(searchInput, { target: { value: "NO-MATCH" } });

    expect(
      await screen.findByText("Không tìm thấy đơn hàng phù hợp."),
    ).toBeTruthy();
    // Filter input remains mounted!
    expect(screen.getByLabelText("Tìm mã đơn hàng")).toBeTruthy();
    const clearButtons = screen.getAllByRole("button", { name: "Xóa bộ lọc" });
    expect(clearButtons.length).toBeGreaterThanOrEqual(1);

    fireEvent.click(clearButtons[0]);
    expect(await screen.findByText("EXP-2026-001")).toBeTruthy();
  });

  it("blocks allocation form in AllocateContainerModal when order.canEdit is false", async () => {
    vi.spyOn(exportEndpoints, "getOrderResource").mockResolvedValue({
      data: {
        id: "ord-locked",
        code: "EXP-LOCKED",
        marketId: "m1",
        commodityId: "c1",
        requiredMassKg: "50000",
        allocatedMassKg: "20000",
        remainingMassKg: "30000",
        shippingFrom: "2026-12-01",
        shippingTo: "2026-12-10",
        createdAt: "2026-11-01T00:00:00Z",
        version: 2,
        specificationVersion: 1,
        limits: [],
        canEdit: false,
      },
      etag: '"2"',
    });

    wrap(
      <AllocateContainerModal
        orderId="ord-locked"
        isOpen
        onClose={() => {}}
      />,
    );

    expect(
      await screen.findByText(
        "Đơn hàng hiện không cho phép phân bổ thêm container.",
      ),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Xác nhận phân bổ" }),
    ).toBeNull();
  });

  it("blocks duplicate quality attributes and min > max in ExportOrderForm", async () => {
    vi.spyOn(catalogsEndpoints, "getMarkets").mockResolvedValue(
      page([{ id: "m1", code: "EU", name: "Europe" }]),
    );
    vi.spyOn(catalogsEndpoints, "getCommodities").mockResolvedValue(
      page([
        {
          id: "c1",
          code: "BRAN",
          name: "Rice Bran",
          isArchived: false,
          createdBy: null,
          version: 1,
          canEdit: false,
          canDelete: false,
        },
      ]),
    );
    vi.spyOn(catalogsEndpoints, "getQualityAttributes").mockResolvedValue(
      page([
        { id: "attr-moisture", code: "MOIST", name: "Độ ẩm", unit: "%" },
        { id: "attr-broken", code: "BROKEN", name: "Tỷ lệ tấm", unit: "%" },
      ]),
    );
    vi.spyOn(catalogsEndpoints, "getMeasurementUnits").mockResolvedValue(
      page([
        {
          id: "u-kg",
          code: "KG",
          name: "Kilogram",
          quantityKind: "MASS",
          isDeleted: false,
          createdBy: null,
          version: 1,
          canEdit: false,
          canDelete: false,
        },
      ]),
    );
    vi.spyOn(catalogsEndpoints, "getRiceVarieties").mockResolvedValue(page([]));
    const createSpy = vi.spyOn(exportEndpoints, "createOrder");

    wrap(<ExportOrderForm saved={() => {}} />);

    await screen.findByLabelText("Thị trường");
    fireEvent.change(screen.getByLabelText("Thị trường"), {
      target: { value: "m1" },
    });
    fireEvent.change(screen.getByLabelText("Hàng hóa"), {
      target: { value: "c1" },
    });
    fireEvent.change(screen.getByLabelText("Khối lượng hợp đồng"), {
      target: { value: "1000" },
    });
    fireEvent.change(screen.getByLabelText("Giao hàng từ ngày"), {
      target: { value: "2026-12-01" },
    });
    fireEvent.change(screen.getByLabelText("Giao hàng đến ngày"), {
      target: { value: "2026-12-05" },
    });
    fireEvent.change(
      screen.getByLabelText("Khối lượng mục tiêu của container đầu tiên"),
      { target: { value: "1000" } },
    );

    const form = screen.getByRole("form", { name: "Tạo đơn xuất khẩu" });
    const attrSelects = () =>
      within(form).getAllByLabelText("Thuộc tính") as HTMLSelectElement[];
    const minInputs = () =>
      within(form).getAllByLabelText("Giới hạn dưới") as HTMLInputElement[];
    const maxInputs = () =>
      within(form).getAllByLabelText("Giới hạn trên") as HTMLInputElement[];

    // Check localized placeholders (not hardcoded English)
    expect(minInputs()[0].placeholder).toBe("Giá trị tối thiểu");
    expect(maxInputs()[0].placeholder).toBe("Giá trị tối đa");

    // Test min > max validation
    fireEvent.change(attrSelects()[0], { target: { value: "attr-moisture" } });
    fireEvent.change(minInputs()[0], { target: { value: "15" } });
    fireEvent.change(maxInputs()[0], { target: { value: "12" } });
    fireEvent.submit(form);
    expect(createSpy).not.toHaveBeenCalled();
    expect(maxInputs()[0].validationMessage).toContain("lớn hơn hoặc bằng");

    // Fix range and add second limit row; verify duplicate attribute is disabled
    fireEvent.change(maxInputs()[0], { target: { value: "14" } });
    fireEvent.click(within(form).getByRole("button", { name: "Thêm chỉ tiêu" }));
    const secondAttrOptions = Array.from(attrSelects()[1].options);
    const takenOption = secondAttrOptions.find(
      (o) => o.value === "attr-moisture",
    );
    expect(takenOption?.disabled).toBe(true);
  });

  it("renders localized status, order code, and formatted masses in ContainerWorkflowContent", async () => {
    const orderUuid = "11111111-2222-3333-4444-555555555555";
    const locUuid = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    vi.spyOn(containerExecutionEndpoints, "getDetail").mockResolvedValue({
      container: {
        ...executionFixture.container,
        id: "ctn-1",
        orderId: orderUuid,
        code: "CT-FMT-01",
        status: "LOADING",
        targetKg: "25000.000000",
        loadedKg: "10000.000000",
        remainingKg: "15000.000000",
        approval: {
          ...executionFixture.container.approval!,
          allocations: [
            {
              lotId: "lot-1",
              lotCode: "RICE-001",
              locationId: locUuid,
              reservedKg: "25000.000000",
              remainingKg: "15000.000000",
              restricted: false,
              loadingPositionReady: true,
            },
          ],
        },
      },
      readiness: executionFixture.readiness,
    });
    vi.spyOn(containerExecutionEndpoints, "getHistory").mockResolvedValue(
      page([]),
    );
    vi.spyOn(planningEndpoints, "getBlendPlans").mockResolvedValue(page([]));
    vi.spyOn(exportEndpoints, "getOrder").mockResolvedValue({
      id: orderUuid,
      code: "EXP-FMT-2026",
      marketId: "m1",
      commodityId: "c1",
      requiredMassKg: "25000",
      shippingFrom: "2026-12-01",
      shippingTo: "2026-12-10",
      createdAt: "2026-11-01T00:00:00Z",
      version: 1,
      specificationVersion: 1,
      limits: [],
      allocatedMassKg: "25000",
      remainingMassKg: "0",
      canEdit: true,
    });

    wrap(
      <Routes>
        <Route
          path="/:id"
          element={<ContainerWorkflowContent id="ctn-1" step="loading" />}
        />
      </Routes>,
      "/ctn-1",
    );

    expect(await screen.findByText("CT-FMT-01")).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByText("EXP-FMT-2026")).toBeTruthy(),
    );
    expect(screen.queryByText(orderUuid)).toBeNull();
    expect(screen.queryByText(locUuid)).toBeNull();
    expect(screen.getByText(/Vị trí bảo lưu/)).toBeTruthy();
    expect(screen.getByText("25.000 kg")).toBeTruthy();
    expect(screen.getByText("10.000 kg")).toBeTruthy();
    // Status KPI tile shows localized label, not raw LOADING
    expect(screen.queryByText("LOADING")).toBeNull();
    expect(screen.getAllByText("Đang xếp hàng").length).toBeGreaterThanOrEqual(
      2,
    );
  });

  it("localizes 409 readiness findings codes in ContainerCommandFeedback", () => {
    const err = new ApiError(409, "Blocked", {
      code: "CONTAINER_BLOCKED",
      readiness: {
        findings: ["ACTIVE_APPROVAL_REQUIRED", "SEAL_METADATA_MISSING"],
      },
    });
    wrap(
      <ContainerCommandFeedback
        error={err}
        uncertain={false}
        retry={() => {}}
      />,
    );

    expect(
      screen.getByText("Cần phương án được duyệt còn hiệu lực."),
    ).toBeTruthy();
    expect(
      screen.getByText("Cần số container và số seal trước khi đóng niêm."),
    ).toBeTruthy();
    expect(screen.queryByText("ACTIVE_APPROVAL_REQUIRED")).toBeNull();
    expect(screen.queryByText("SEAL_METADATA_MISSING")).toBeNull();
  });
});
