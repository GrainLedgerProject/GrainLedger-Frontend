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
import { containerPreparationEndpoints } from "@/api/containerPreparation";
import { ledgerEndpoints } from "@/api/ledger";
import { FeedbackHost } from "@/app/layout/FeedbackHost";
import { useAuthStore } from "@/app/store/authStore";
import { ContainerPreparationPage } from "@/features/export/pages/ContainerPreparationPage";
import { CorrectionRequestPage } from "@/features/mill/pages/CorrectionRequestPage";

function renderPage(ui: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <FeedbackHost />
        {ui}
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("CorrectionRequestPage & ContainerPreparationPage", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("vi");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useAuthStore.setState({ isAuthenticated: false, user: null, accessToken: null });
  });

  it("loads committed operations and corrections on CorrectionRequestPage, filters, and submits requests", async () => {
    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: "tok",
      user: {
        id: "op-1",
        email: "op@grainledger.test",
        displayName: "Vận hành",
        role: "MILL_OPERATOR",
        organizationId: "org-mill",
        isActive: true,
        permissions: ["conversions.write"],
      },
    });

    vi.spyOn(ledgerEndpoints, "getOperations").mockResolvedValue({
      items: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          kind: "DRYING",
          status: "COMMITTED",
          occurredAt: "2026-12-05T08:00:00Z",
        },
      ],
      page: 1,
      pageSize: 50,
      totalCount: 1,
      hasMore: false,
    });
    vi.spyOn(ledgerEndpoints, "getCorrections").mockResolvedValue({
      items: [
        {
          id: "corr-1111-aaaa",
          operationId: "11111111-1111-4111-8111-111111111111",
          reason: "Lệch cân loadcell 12kg",
          status: "PENDING_RECONCILIATION",
          createdAt: "2026-12-05T09:00:00Z",
        },
      ],
      page: 1,
      pageSize: 20,
      totalCount: 1,
      hasMore: false,
    });
    const createCorrection = vi
      .spyOn(ledgerEndpoints, "createCorrection")
      .mockResolvedValue({ id: "corr-new" });

    renderPage(<CorrectionRequestPage />);

    expect(await screen.findByText("Lệch cân loadcell 12kg")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Tìm yêu cầu sửa"), {
      target: { value: "không khớp" },
    });
    expect(screen.getByText("Không tìm thấy yêu cầu phù hợp.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Xóa bộ lọc tìm kiếm" }));
    expect(screen.getByText("Lệch cân loadcell 12kg")).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Công đoạn đã chốt/i), {
      target: { value: "11111111-1111-4111-8111-111111111111" },
    });
    fireEvent.change(
      screen.getByLabelText(/Lý do sai sót & đề xuất điều chỉnh/i),
      { target: { value: "Sai khối lượng đầu ra cần hiệu chỉnh lại" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Gửi yêu cầu sửa" }));

    await waitFor(() =>
      expect(createCorrection).toHaveBeenCalledWith(
        expect.objectContaining({
          operationId: "11111111-1111-4111-8111-111111111111",
          reason: "Sai khối lượng đầu ra cần hiệu chỉnh lại",
        }),
      ),
    );
  });

  it("checks write permissions on ContainerPreparationPage and opens preparation details & readiness check", async () => {
    vi.spyOn(containerPreparationEndpoints, "list").mockResolvedValue({
      items: [
        {
          id: "prep-1",
          code: "CT-PREP-01",
          status: "LOADING",
          targetKg: "25000",
          facilityId: "fac-1",
          containerNumber: "MSCU1234567",
          sealNumber: "SEAL-77",
          version: 2,
          drafts: [],
        },
      ],
      page: 1,
      pageSize: 25,
      totalCount: 1,
      hasMore: false,
    });
    vi.spyOn(containerPreparationEndpoints, "detail").mockResolvedValue({
      id: "prep-1",
      code: "CT-PREP-01",
      status: "LOADING",
      targetKg: "25000",
      facilityId: "fac-1",
      containerNumber: "MSCU1234567",
      sealNumber: "SEAL-77",
      version: 2,
      drafts: [],
    });
    vi.spyOn(containerPreparationEndpoints, "history").mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 25,
      totalCount: 0,
      hasMore: false,
    });

    // CUSTOMER_MANAGER sees list/detail but cannot create
    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: "tok",
      user: {
        id: "cm-1",
        email: "cm@grainledger.test",
        displayName: "CM",
        role: "CUSTOMER_MANAGER",
        organizationId: "org-1",
        isActive: true,
        permissions: ["export-orders.read"],
      },
    });
    const readOnlyView = renderPage(<ContainerPreparationPage />);
    expect(await screen.findByText("CT-PREP-01")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Tạo bản chuẩn bị" }),
    ).toBeNull();
    readOnlyView.unmount();

    // CUSTOMER_EXPORT_OFFICER with containers.write can inspect & create
    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: "tok",
      user: {
        id: "eo-1",
        email: "eo@grainledger.test",
        displayName: "EO",
        role: "CUSTOMER_EXPORT_OFFICER",
        organizationId: "org-1",
        isActive: true,
        permissions: ["containers.write", "export-orders.read"],
      },
    });
    vi.spyOn(ledgerEndpoints, "getLookups").mockResolvedValue({
      facilities: [{ id: "fac-1", name: "Nhà máy Thốt Nốt", version: "1" }],
      locations: [],
    });

    renderPage(<ContainerPreparationPage />);
    expect(
      await screen.findByRole("button", { name: "Tạo bản chuẩn bị" }),
    ).toBeTruthy();

    fireEvent.click(await screen.findByRole("button", { name: /CT-PREP-01/ }));
    expect(await screen.findByDisplayValue("MSCU1234567")).toBeTruthy();
    expect(within(document.body).getByDisplayValue("SEAL-77")).toBeTruthy();
  });
});
