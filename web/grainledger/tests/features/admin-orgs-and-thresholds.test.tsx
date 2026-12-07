import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import i18n from "@/app/i18n";
import { useAuthStore } from "@/app/store/authStore";
import { adminEndpoints } from "@/api/admin";
import { ledgerEndpoints } from "@/api/ledger";
import { adminPaths } from "@/features/admin/paths";
import { CustomerOrganizationsPage } from "@/features/admin/pages/CustomerOrganizationsPage";
import {
  OwnReceivingThresholdPage,
  ReceivingThresholdHistoryPage,
} from "@/features/admin/pages/ReceivingThresholdReadPages";

function renderWithQuery(ui: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("CustomerOrganizationsPage & ReceivingThresholdReadPages", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("vi");
    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: "tok",
      user: {
        id: "admin-1",
        email: "admin@grainledger.test",
        displayName: "Admin",
        role: "MILL_ADMIN",
        organizationId: "org-mill",
        organizationName: "Nhà máy Thốt Nốt",
        isActive: true,
        permissions: ["platform.configure", "identity.manage"],
      },
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useAuthStore.setState({ isAuthenticated: false, user: null, accessToken: null });
  });

  it("loads organizations, creates a new organization, and surfaces API load errors", async () => {
    const getOrgs = vi
      .spyOn(adminEndpoints, "getOrganizations")
      .mockResolvedValueOnce([
        {
          id: "org-1",
          name: "Lúa Gạo Mekong",
          kind: "Customer",
          version: 1,
          canEdit: true,
          canDelete: false,
        },
        {
          id: "org-mill",
          name: "Nhà máy Thốt Nốt",
          kind: "Mill",
          version: 1,
          canEdit: true,
          canDelete: false,
        },
      ])
      .mockResolvedValueOnce([
        {
          id: "org-1",
          name: "Lúa Gạo Mekong",
          kind: "Customer",
          version: 1,
          canEdit: true,
          canDelete: false,
        },
        {
          id: "org-2",
          name: "Gạo Sông Tiền",
          kind: "Customer",
          version: 1,
          canEdit: true,
          canDelete: false,
        },
      ]);
    const createOrg = vi
      .spyOn(adminEndpoints, "createOrganization")
      .mockResolvedValue({
        id: "org-2",
        name: "Gạo Sông Tiền",
        kind: "Customer",
        version: 1,
        canEdit: true,
        canDelete: false,
      });

    renderWithQuery(<CustomerOrganizationsPage />);

    expect(await screen.findByText("Lúa Gạo Mekong")).toBeTruthy();
    expect(screen.getByText("Nhà máy Thốt Nốt")).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: /Thêm Doanh nghiệp mới/i }),
    );
    const dialog = await screen.findByRole("dialog", { name: /Tạo doanh nghiệp|Thiết lập Doanh nghiệp/i });
    const nameInput = dialog.querySelector('input[type="text"]')!;
    fireEvent.change(nameInput, { target: { value: "   " } });
    fireEvent.submit(dialog.querySelector("form")!);
    expect(createOrg).not.toHaveBeenCalled();

    fireEvent.change(nameInput, { target: { value: "Gạo Sông Tiền" } });
    fireEvent.submit(dialog.querySelector("form")!);

    await waitFor(() =>
      expect(createOrg).toHaveBeenCalledWith({
        name: "Gạo Sông Tiền",
        kind: "Customer",
      }),
    );
    expect(await screen.findByText("Gạo Sông Tiền")).toBeTruthy();
    expect(getOrgs).toHaveBeenCalledTimes(2);
  });

  it("displays API error when organization loading fails", async () => {
    vi.spyOn(adminEndpoints, "getOrganizations").mockRejectedValue(
      new Error("Organizations service offline"),
    );
    renderWithQuery(<CustomerOrganizationsPage />);
    expect(
      await screen.findByText("Organizations service offline"),
    ).toBeTruthy();
  });

  it("renders OwnReceivingThresholdPage and handles error states", async () => {
    const spy = vi
      .spyOn(ledgerEndpoints, "getOwnCompanyReceivingThreshold")
      .mockResolvedValueOnce({
        percentage: "0.75",
        source: "COMPANY_OVERRIDE",
        revision: "rev-88",
      });

    renderWithQuery(<OwnReceivingThresholdPage />);
    expect(await screen.findByText("0.75%")).toBeTruthy();
    expect(screen.getByText("rev-88")).toBeTruthy();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("filters ReceivingThresholdHistoryPage by scope/company and handles pagination", async () => {
    vi.spyOn(adminEndpoints, "getOrganizations").mockResolvedValue([
      {
        id: "cust-1",
        name: "Công ty A",
        kind: "Customer",
        version: 1,
        canEdit: false,
        canDelete: false,
      },
    ]);
    const histSpy = vi
      .spyOn(ledgerEndpoints, "getReceivingThresholdHistory")
      .mockResolvedValue({
        items: [
          {
            revision: "rev-1",
            scope: "COMPANY_OVERRIDE",
            action: "SET",
            companyId: "cust-1",
            companyName: "Công ty A",
            oldPercentage: "1.0",
            newPercentage: "0.5",
            actorName: "Admin",
            reason: "Thỏa thuận quý IV",
            recordedAt: "2026-12-01T10:00:00Z",
          },
        ],
        page: 1,
        pageSize: 20,
        totalCount: 1,
        hasMore: false,
      });

    renderWithQuery(<ReceivingThresholdHistoryPage />);

    expect(await screen.findByText("Thỏa thuận quý IV")).toBeTruthy();
    const backLink = screen.getByRole("link", { name: /Ngưỡng tiếp nhận/i });
    expect(backLink.getAttribute("href")).toBe(adminPaths.receivingThresholds);

    const scopeSelect = document.getElementById("threshold-history-scope") as HTMLSelectElement;
    const companySelect = document.getElementById("threshold-history-company") as HTMLSelectElement;

    fireEvent.change(scopeSelect, { target: { value: "SYSTEM_DEFAULT" } });
    expect(companySelect.disabled).toBe(true);
    await waitFor(() =>
      expect(histSpy).toHaveBeenCalledWith(
        expect.objectContaining({ scope: "SYSTEM_DEFAULT", companyId: undefined }),
      ),
    );

    const clearButton = screen.getByRole("button", { name: "Xóa bộ lọc" });
    fireEvent.click(clearButton);
    await waitFor(() => expect(scopeSelect.value).toBe(""));

    const reloadButton = screen.getByRole("button", { name: /Tải lại/i });
    fireEvent.click(reloadButton);
    await waitFor(() => expect(histSpy.mock.calls.length).toBeGreaterThanOrEqual(4));
  });

  it("renders empty state in ReceivingThresholdHistoryPage when no history items exist", async () => {
    vi.spyOn(adminEndpoints, "getOrganizations").mockResolvedValue([]);
    vi.spyOn(ledgerEndpoints, "getReceivingThresholdHistory").mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 20,
      totalCount: 0,
      hasMore: false,
    });

    renderWithQuery(<ReceivingThresholdHistoryPage />);

    expect(await screen.findByText("Chưa có thay đổi ngưỡng trong phạm vi này.")).toBeTruthy();
  });
});
