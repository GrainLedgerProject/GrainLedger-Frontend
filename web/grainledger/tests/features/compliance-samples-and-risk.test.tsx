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
import { catalogsEndpoints } from "@/api/catalogs";
import { sampleEndpoints } from "@/api/compliance";
import { procurementEndpoints } from "@/api/procurement";
import { residueEndpoints } from "@/api/residue";
import { useAuthStore } from "@/app/store/authStore";
import { LabSampleRegistrationPage } from "@/features/compliance/pages/LabSampleRegistrationPage";
import { ResidueRiskPage } from "@/features/compliance/pages/ResidueRiskPage";

function renderPage(ui: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("LabSampleRegistrationPage & ResidueRiskPage", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("vi");
    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: "tok",
      user: {
        id: "cm-1",
        email: "cm@grainledger.test",
        displayName: "Quản lý Chất lượng",
        role: "CUSTOMER_MANAGER",
        organizationId: "org-1",
        isActive: true,
        permissions: [
          "samples.read",
          "samples.write",
          "purchases.read",
          "purchases.write",
          "lab.read",
        ],
      },
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useAuthStore.setState({ isAuthenticated: false, user: null, accessToken: null });
  });

  it("loads LabSampleRegistrationPage, filters samples, creates a new sample, and surfaces API errors", async () => {
    vi.spyOn(sampleEndpoints, "getSamples").mockResolvedValue({
      items: [
        {
          id: "smp-1",
          sourceLotId: "11111111-1111-4111-8111-111111111111",
          code: "SMP-101",
          sealCode: "SEAL-101",
          collectedAt: "2026-12-05T08:00:00Z",
          handoverCount: 1,
          materialDescription: "Lúa ST25",
        },
        {
          id: "smp-2",
          sourceLotId: "22222222-2222-4222-8222-222222222222",
          code: "SMP-102",
          sealCode: "SEAL-102",
          collectedAt: "2026-12-05T09:00:00Z",
          handoverCount: 0,
          materialDescription: "Lúa OM18",
        },
      ],
      page: 1,
      pageSize: 20,
      totalCount: 2,
      hasMore: false,
    });
    vi.spyOn(procurementEndpoints, "getProcurements").mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 30,
      totalCount: 0,
      hasMore: false,
    });
    const createSpy = vi
      .spyOn(sampleEndpoints, "createSample")
      .mockRejectedValueOnce(new Error("Seal code duplicate"))
      .mockResolvedValueOnce({
        id: "smp-3",
        sourceLotId: "33333333-3333-4333-8333-333333333333",
        code: "SMP-103",
        sealCode: "SEAL-NEW-3",
        collectedAt: "2026-12-06T08:00:00Z",
        handoverCount: 0,
      });

    renderPage(<LabSampleRegistrationPage />);

    expect(await screen.findByText("SMP-101")).toBeTruthy();
    expect(screen.getByText("SMP-102")).toBeTruthy();

    fireEvent.change(
      screen.getByLabelText("Lọc theo tình trạng bàn giao"),
      { target: { value: "IN_STORE" } },
    );
    expect(screen.queryByText("SMP-101")).toBeNull();
    expect(screen.getByText("SMP-102")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Đăng Ký Mẫu Mới/i }));
    const dialog = await screen.findByRole("dialog", {
      name: "Lấy Mẫu Niêm Phong Mới",
    });

    fireEvent.change(
      within(dialog).getByLabelText(/UUID lô nguyên liệu nguồn thu mua/i),
      { target: { value: "33333333-3333-4333-8333-333333333333" } },
    );
    fireEvent.change(
      within(dialog).getByLabelText(/Mã niêm chì vật lý/i),
      { target: { value: "SEAL-NEW-3" } },
    );
    fireEvent.submit(dialog.querySelector("form")!);

    expect(await screen.findByText("Seal code duplicate")).toBeTruthy();

    fireEvent.submit(dialog.querySelector("form")!);
    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(2));
  });

  it("loads ResidueRiskPage, renders PACK_ADOPTED cause labels and componentKey badges", async () => {
    const listSpy = vi
      .spyOn(residueEndpoints, "getResidueRiskEvents")
      .mockResolvedValue({
        items: [
          {
            id: "ev-1",
            changeId: "chg-1",
            targetType: "PLAN",
            targetId: "plan-99",
            relationshipBasis: "DIRECT_LOT",
            assessmentStatus: "FAIL",
            evaluatedAt: "2026-12-05T11:00:00Z",
          },
        ],
        page: 1,
        pageSize: 25,
        total: 1,
        hasNext: false,
      });
    vi.spyOn(residueEndpoints, "getResidueChange").mockResolvedValue({
      id: "chg-1",
      companyId: "org-1",
      globalCause: false,
      changeKind: "PACK_ADOPTED",
      subjectId: "ad-1",
      state: "COMPLETED",
      discoveryComplete: true,
      progress: { totalTargets: 1, completedTargets: 1, remainingTargets: 0 },
    });
    vi.spyOn(residueEndpoints, "getResidueChangeTargets").mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 20,
      total: 0,
      hasNext: false,
    });
    vi.spyOn(residueEndpoints, "getResidueRiskEvent").mockResolvedValue({
      id: "ev-1",
      changeId: "chg-1",
      targetType: "PLAN",
      targetId: "plan-99",
      relationshipBasis: "DIRECT_LOT",
      assessmentStatus: "FAIL",
      evaluatedAt: "2026-12-05T11:00:00Z",
      assessment: {
        findings: [
          {
            code: "RESIDUE_LIMIT",
            status: "FAIL",
            substanceId: "sub-1",
            actual: "0.025",
            limit: "0.01",
            unit: "mg/kg",
          },
        ],
        results: [
          {
            substanceId: "sub-1",
            status: "FAIL",
            lower: "0.020",
            upper: "0.025",
            unit: "mg/kg",
            rules: [
              {
                id: "pack-1",
                version: 2,
                kind: "PACK",
                componentKey: "pack",
              },
              {
                id: "ov-1",
                version: 1,
                kind: "SUBSTANCE_FACTOR",
                componentKey: "override:step-1",
              },
            ],
          },
        ],
      },
    });
    vi.spyOn(catalogsEndpoints, "getActiveSubstances").mockResolvedValue({
      items: [{ id: "sub-1", code: "IPT002", name: "Isoprothiolane" }],
      page: 1,
      pageSize: 50,
      totalCount: 1,
      hasMore: false,
    });
    vi.spyOn(catalogsEndpoints, "getQualityAttributes").mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 50,
      totalCount: 0,
      hasMore: false,
    });

    renderPage(<ResidueRiskPage />);

    expect(await screen.findByText("plan-99")).toBeTruthy();

    fireEvent.click(await screen.findByRole("button", { name: /Đợt thay đổi/i }));
    expect(await screen.findByText(/PACK_ADOPTED/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Loại đối tượng"), {
      target: { value: "PLAN" },
    });
    await waitFor(() =>
      expect(listSpy).toHaveBeenCalledWith(
        expect.objectContaining({ targetKind: "PLAN" }),
      ),
    );

    fireEvent.click(await screen.findByRole("button", { name: /Chi tiết/i }));
    const modal = await screen.findByRole("dialog");
    expect(
      (await within(modal).findAllByText(/Isoprothiolane \(IPT002\)/)).length,
    ).toBeGreaterThan(0);
    expect(within(modal).getByText("pack v2")).toBeTruthy();
    expect(within(modal).getByText("override:step-1 v1")).toBeTruthy();
  });
});
