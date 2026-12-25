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
import { catalogsEndpoints } from "@/api/catalogs";
import { exportEndpoints } from "@/api/exports";
import { ledgerEndpoints } from "@/api/ledger";
import { planningEndpoints } from "@/api/planning";
import { useAuthStore } from "@/app/store/authStore";
import { ExportOrderSpecificationHistory } from "@/features/export/components/ExportOrderMaintenance";
import { BlendPlanHistory } from "@/features/export/components/BlendPlanHistory";
import { BlendCandidateList } from "@/features/export/components/BlendInvestigation";
import { BlendPlanningDiagnostics } from "@/features/export/components/BlendPlanningDiagnostics";

function wrap(ui: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("FE API gap integrations", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("vi");
    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: "tok",
      user: {
        id: "user-1",
        email: "export@grainledger.test",
        displayName: "Export Officer",
        role: "CUSTOMER_EXPORT_OFFICER",
        organizationId: "org-1",
        organizationName: "Mekong Export",
        isActive: true,
        permissions: ["export-orders.read", "blend.propose", "residue.evaluate"],
      },
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useAuthStore.setState({ isAuthenticated: false, user: null, accessToken: null });
  });

  it("lazy-loads export order specification history", async () => {
    const spy = vi.spyOn(exportEndpoints, "getSpecifications").mockResolvedValue({
      items: [
        {
          versionNo: 2,
          recordedAt: "2026-11-20T08:00:00Z",
          requiredRiceVarietyName: "ST25",
          limits: [
            {
              attributeId: "attr-1",
              attributeName: "Độ ẩm",
              minValue: null,
              maxValue: "14",
              unit: "%",
            },
          ],
        },
      ],
      page: 1,
      pageSize: 10,
      totalCount: 1,
      hasMore: false,
    });

    wrap(<ExportOrderSpecificationHistory orderId="ord-1" />);
    expect(spy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("Lịch sử phiên bản chỉ tiêu"));
    expect(await screen.findByText("v2")).toBeTruthy();
    expect(screen.getByText("ST25")).toBeTruthy();
    expect(screen.getByText("Độ ẩm")).toBeTruthy();
    expect(spy).toHaveBeenCalledWith("ord-1", { page: 1, pageSize: 10 });
  });

  it("lazy-loads blend plan history", async () => {
    const spy = vi.spyOn(planningEndpoints, "getHistory").mockResolvedValue({
      items: [
        {
          action: "DRAFT_CREATED",
          actorName: "Export Officer",
          recordedAt: "2026-11-20T08:00:00Z",
          snapshot: "{}",
        },
      ],
      page: 1,
      pageSize: 20,
      totalCount: 1,
      hasMore: false,
    });

    wrap(<BlendPlanHistory planId="plan-1" />);
    expect(spy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("Lịch sử phương án phối trộn"));
    expect(await screen.findByText("Tạo bản nháp phương án")).toBeTruthy();
    expect(spy).toHaveBeenCalledWith("plan-1", { page: 1, pageSize: 20 });
  });

  it("loads candidate residue preview on demand in BlendCandidateList", async () => {
    vi.spyOn(exportEndpoints, "getCandidateLineage").mockResolvedValue({
      positionAttributionStatus: "COMPLETE",
      composition: [],
      lineage: { complete: true, nodes: [], edges: [], operations: [], reasons: [] },
    });
    vi.spyOn(catalogsEndpoints, "getActiveSubstances").mockResolvedValue({
      items: [{ id: "sub-1", code: "AZO", name: "Azoxystrobin", isActive: true }],
      page: 1,
      pageSize: 100,
      totalCount: 1,
      hasMore: false,
    });
    const residueSpy = vi
      .spyOn(exportEndpoints, "getCandidateResiduePreview")
      .mockResolvedValue({
        id: "ctn-1",
        lotId: "lot-1",
        locationId: "loc-1",
        candidateRevision: "rev-1",
        assessmentStatus: "NOT_ASSESSED",
        residue: {
          results: [
            {
              substanceId: "sub-1",
              status: "COMPLETE",
              lower: "0.001",
              upper: "0.005",
              unit: "mg/kg",
              profileCode: "P1",
            },
          ],
        },
      });

    const candidate = {
      lotId: "lot-1",
      lotCode: "LOT-001",
      locationId: "loc-1",
      locationName: "Silo A",
      availableKg: "5000",
      stockKind: "LOT",
      lineageComplete: true,
      productIdentity: "HEAD_RICE",
      inventoryEligible: true,
      candidateRevision: "rev-1",
      restrictions: [],
      reasons: [],
    };

    wrap(
      <BlendCandidateList
        data={{
          items: [candidate],
          page: 1,
          pageSize: 25,
          totalCount: 1,
          hasMore: false,
          scopeRevision: "scope-1",
        }}
        facilityId="fac-1"
        containerId="ctn-1"
        candidate={candidate}
        onCandidate={() => {}}
        page={1}
        onPage={() => {}}
      />,
    );

    fireEvent.click(screen.getByText("Xem nhanh khoảng dư lượng lô (F12)"));
    await screen.findByText("Azoxystrobin");
    fireEvent.click(screen.getByRole("button", { name: "Kiểm tra dư lượng lô" }));

    await waitFor(() =>
      expect(residueSpy).toHaveBeenCalledWith("ctn-1", "lot-1", {
        facilityId: "fac-1",
        locationId: "loc-1",
        candidateRevision: "rev-1",
        substanceIds: "sub-1",
      }),
    );
    expect(await screen.findByText(/0\.001 … 0\.005 mg\/kg/)).toBeTruthy();
  });

  it("loads facility scope, stock preview, applicable yield rule, and plan residue preview lazily", async () => {
    const scopeSpy = vi.spyOn(exportEndpoints, "getInventoryScope").mockResolvedValue({
      containerId: "ctn-1",
      facilityId: "fac-1",
      totalLots: 4,
      availableMassKg: "12000",
      restrictedLots: 1,
      revisioned: false,
      complianceQualified: false,
    });
    const stockSpy = vi.spyOn(exportEndpoints, "getStockPreview").mockResolvedValue({
      containerId: "ctn-1",
      facilityId: "fac-1",
      items: [
        {
          lotId: "lot-1",
          lotCode: "LOT-001",
          stage: "HEAD_RICE",
          productIdentity: "HEAD_RICE",
          ledgerCommodityId: "com-1",
          restrictions: [],
          positions: [
            {
              locationId: "loc-1",
              facilityId: "fac-1",
              onHandKg: "5000",
              availableKg: "4000",
            },
          ],
        },
      ],
      page: 1,
      pageSize: 10,
      totalCount: 1,
      hasMore: false,
    });
    vi.spyOn(ledgerEndpoints, "getSetup").mockResolvedValue({
      facilities: [],
      locations: [],
      commodities: [],
      owners: [],
      compatibilities: [
        {
          id: "compat-1",
          facilityId: "fac-1",
          inputProducts: ["HEAD_RICE"],
          outputCommodityId: "com-1",
          effectiveFrom: "2026-10-01T00:00:00Z",
          evidenceId: "ev-1",
        },
      ],
    });
    const yieldSpy = vi
      .spyOn(planningEndpoints, "getApplicableYieldRules")
      .mockResolvedValue({
        id: "yield-1",
        facilityId: "fac-1",
        compatibilityPolicyId: "compat-1",
        versionNo: 3,
        outputFraction: "0.95",
        effectiveFrom: "2026-10-01T00:00:00Z",
        evidenceId: "ev-1",
        publishedAt: "2026-10-01T00:00:00Z",
      });
    vi.spyOn(catalogsEndpoints, "getActiveSubstances").mockResolvedValue({
      items: [{ id: "sub-1", code: "AZO", name: "Azoxystrobin", isActive: true }],
      page: 1,
      pageSize: 100,
      totalCount: 1,
      hasMore: false,
    });
    const planResidueSpy = vi
      .spyOn(planningEndpoints, "previewResidue")
      .mockResolvedValue({
        status: "VALID",
        findings: [],
        evidenceStatus: "INPUT_BOUNDS_AVAILABLE",
        hypotheticalBlendStatus: "BOUNDS_AVAILABLE",
        assessmentStatus: "PASS",
        predictedOutputKg: "950",
        hypotheticalBlend: {
          results: [
            {
              substanceId: "sub-1",
              status: "COMPLETE",
              lower: "0.001",
              upper: "0.002",
              unit: "mg/kg",
            },
          ],
        },
      });

    wrap(
      <BlendPlanningDiagnostics
        containerId="ctn-1"
        planId="plan-1"
        facilityId="fac-1"
        scopeRevision="scope-1"
        candidates={[
          {
            lotId: "lot-1",
            lotCode: "LOT-001",
            locationId: "loc-1",
            locationName: "Silo A",
            availableKg: "4000",
            stockKind: "LOT",
            productIdentity: "HEAD_RICE",
            inventoryEligible: true,
            candidateRevision: "rev-1",
            restrictions: [],
            reasons: [],
          },
        ]}
        suggestedAllocations={[
          { lotId: "lot-1", locationId: "loc-1", quantityKg: "1000" },
        ]}
      />,
    );

    expect(scopeSpy).not.toHaveBeenCalled();
    expect(stockSpy).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByText("Phạm vi tồn kho & xem trước tồn theo cơ sở"),
    );
    expect(await screen.findByText("12.000 kg")).toBeTruthy();
    expect(screen.getByText("LOT-001")).toBeTruthy();

    fireEvent.click(screen.getByText("Tra cứu quy tắc hiệu suất thu hồi hiệu lực"));
    const compatSelect = await screen.findByRole("combobox");
    await waitFor(() =>
      expect(compatSelect.textContent).toContain("compat-1".slice(0, 8)),
    );
    fireEvent.change(compatSelect, { target: { value: "compat-1" } });
    fireEvent.click(
      screen.getByRole("button", { name: "Tra cứu quy tắc hiệu suất" }),
    );
    expect(await screen.findByText("0.95")).toBeTruthy();
    expect(yieldSpy).toHaveBeenCalledWith({
      ownerId: "org-1",
      facilityId: "fac-1",
      compatibilityPolicyId: "compat-1",
    });

    fireEvent.click(screen.getByText("Xem trước dư lượng tập lô đã chọn (F12)"));
    await screen.findByText("Azoxystrobin");
    fireEvent.click(
      screen.getByRole("button", { name: "Xem trước dư lượng tập lô" }),
    );
    await waitFor(() =>
      expect(planResidueSpy).toHaveBeenCalledWith("plan-1", {
        facilityId: "fac-1",
        scopeRevision: "scope-1",
        mode: "DIRECT_STOCK",
        compatibilityPolicyId: null,
        selected: [
          {
            lotId: "lot-1",
            locationId: "loc-1",
            quantityKg: "1000",
            candidateRevision: "rev-1",
          },
        ],
        substanceIds: ["sub-1"],
      }),
    );
    expect(await screen.findByText("Đủ cận đầu vào")).toBeTruthy();
  });
});
