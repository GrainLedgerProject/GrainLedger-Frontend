import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/app/i18n";
import { ProtectedRoute } from "@/app/router/ProtectedRoute";
import { useAuthStore } from "@/app/store/authStore";
import { catalogsEndpoints } from "@/api/catalogs";
import { ApiError } from "@/api/client";
import { labReportEndpoints, sampleEndpoints } from "@/api/compliance";
import {
  containerExecutionEndpoints,
  type ContainerExecution,
} from "@/api/containerExecution";
import { exportEndpoints } from "@/api/exports";
import { ledgerEndpoints } from "@/api/ledger";
import { procurementEndpoints } from "@/api/procurement";
import { sanitizeInternalReturnUrl } from "@/features/auth/utils/returnUrl";
import { ContainerDossierPanel } from "@/features/export/components/ContainerDossierPanel";
import { StockLotDetailModal } from "@/features/mill/components/StockLotDetailModal";
import { TraceSafetySummaryCard } from "@/features/risk/components/TraceSafetySummaryCard";
import { TraceSourceEvidence } from "@/features/risk/components/TraceSourceEvidence";
import { TraceSprayHistoryPanel } from "@/features/risk/components/TraceSprayHistoryPanel";
import { useTraceSafetySummary } from "@/features/risk/hooks/useTraceSafetySummary";
import {
  buildContainerSourceSummary,
  buildLotSourceSummary,
  formatCompactPercent,
} from "@/features/risk/model/traceSourceSummary";
import { ContainerTracePage } from "@/features/risk/pages/ContainerTracePage";
import { TraceabilityPage } from "@/features/risk/pages/TraceabilityPage";
import type { UserRole } from "@/shared/types/roles";

const page = <T,>(items: T[], hasMore = false, pageNum = 1) => ({
  items,
  page: pageNum,
  pageSize: 25,
  totalCount: items.length,
  hasMore,
});

function signIn(role: UserRole, permissions: string[], orgId = "org-1") {
  useAuthStore.setState({
    isAuthenticated: true,
    accessToken: "test-token",
    user: {
      id: `user-${role}`,
      organizationId: orgId,
      displayName: "WF04 Tester",
      email: "wf04@grainledger.test",
      role,
      permissions,
      isActive: true,
    },
  });
}

function mount(content: ReactNode, initialEntry = "/") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>{content}</MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage("vi");
  sessionStorage.clear();
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  useAuthStore.getState().logout();
  vi.restoreAllMocks();
});

describe("WF04 Source Calculations & Grouping", () => {
  it("merges two 5 kg lots of the same plot-season into one 10 kg (100%) row expanding to two 5 kg (50%) lots", () => {
    const summary = buildContainerSourceSummary({
      loadedKg: "10.000000",
      findings: [],
      graphLots: [
        { id: "src-1", code: "RAW-01", riceVariety: "ST25" },
        { id: "src-2", code: "RAW-02", riceVariety: "ST25" },
      ],
      sourceContributions: [
        {
          sourceLotId: "src-1",
          quantityKg: "5.000000",
          percentage: "50.00",
          provenance: {
            sourceRecordId: "rec-1",
            procurementCode: "PO-01",
            farmerId: "farmer-1",
            plotId: "plot-1",
            seasonId: "season-1",
            plotSeasonId: "ps-1",
            expectedKg: "100",
            riceVariety: "ST25",
            currentReferenceLabels: {
              farmerName: "Nguyễn Văn A",
              plotCode: "THUA-01",
              seasonName: "Đông Xuân 2026",
            },
          },
        },
        {
          sourceLotId: "src-2",
          quantityKg: "5.000000",
          percentage: "50.00",
          provenance: {
            sourceRecordId: "rec-2",
            procurementCode: "PO-02",
            farmerId: "farmer-1",
            plotId: "plot-1",
            seasonId: "season-1",
            plotSeasonId: "ps-1",
            expectedKg: "150",
            riceVariety: "ST25",
            currentReferenceLabels: {
              farmerName: "Nguyễn Văn A",
              plotCode: "THUA-01",
              seasonName: "Đông Xuân 2026",
            },
          },
        },
      ],
    });

    expect(summary.groups).toHaveLength(1);
    expect(summary.identifiedFarmerCount).toBe(1);
    expect(summary.identifiedPlotSeasonCount).toBe(1);
    expect(summary.groups[0].mass.compactKg).toBe("10");
    expect(summary.groups[0].mass.compactPercent).toBe("100%");
    expect(summary.groups[0].lots).toHaveLength(2);
    expect(summary.groups[0].lots[0].mass.compactKg).toBe("5");
    expect(summary.groups[0].lots[0].mass.compactPercent).toBe("50%");
    expect(summary.groups[0].lots[0].compactExpectedKg).toBe("100");
    // Expected procurement mass never contaminates contributed total
    expect(summary.totalAllocatedKg).toBe("10");
  });

  it("handles multi-farmer, same-plot across two seasons, missing provenance, unallocated mass, zero allocations, and tiny positive shares", () => {
    const summary = buildLotSourceSummary({
      focusLotId: "lot-blend",
      lots: [
        {
          id: "lot-blend",
          code: "BLD-01",
          producedKg: "100",
          contributions: [
            {
              sourceLotId: "s-1",
              sourceLotCode: "RAW-1",
              quantityKg: "40",
              denominatorKg: "100",
              percentage: "40",
            },
            {
              sourceLotId: "s-2",
              sourceLotCode: "RAW-2",
              quantityKg: "30",
              denominatorKg: "100",
              percentage: "30",
            },
            {
              sourceLotId: "s-3",
              sourceLotCode: "RAW-3",
              quantityKg: "10",
              denominatorKg: "100",
              percentage: "10",
            },
            {
              sourceLotId: "s-missing",
              sourceLotCode: "RAW-LEGACY",
              quantityKg: "5",
              denominatorKg: "100",
              percentage: "5",
            },
            {
              sourceLotId: "s-zero",
              sourceLotCode: "RAW-ZERO",
              quantityKg: "0",
              denominatorKg: "100",
              percentage: "0",
            },
          ],
        },
      ],
      sources: [
        {
          lotId: "s-1",
          provenance: {
            farmerId: "f-1",
            plotId: "p-1",
            seasonId: "sea-1",
            plotSeasonId: "ps-1",
            riceVariety: "ST25",
            currentReferenceLabels: {
              farmerName: "Nông hộ 1",
              plotCode: "P01",
              seasonName: "Vụ 1",
            },
          },
        },
        {
          lotId: "s-2",
          provenance: {
            farmerId: "f-1",
            plotId: "p-1",
            seasonId: "sea-2",
            plotSeasonId: "ps-2",
            riceVariety: "ST25",
            currentReferenceLabels: {
              farmerName: "Nông hộ 1",
              plotCode: "P01",
              seasonName: "Vụ 2",
            },
          },
        },
        {
          lotId: "s-3",
          provenance: {
            farmerId: "f-2",
            plotId: "p-2",
            seasonId: "sea-1",
            plotSeasonId: "ps-3",
            riceVariety: "OM18",
            currentReferenceLabels: {
              farmerName: "Nông hộ 2",
              plotCode: "P02",
              seasonName: "Vụ 1",
            },
          },
        },
        {
          lotId: "s-missing",
          provenance: null,
        },
        {
          lotId: "s-zero",
          provenance: {
            farmerId: "f-zero",
            plotId: "p-zero",
            seasonId: "sea-1",
            plotSeasonId: "ps-zero",
            riceVariety: "ST24",
            currentReferenceLabels: {
              farmerName: "Nông hộ 0",
              plotCode: "P00",
              seasonName: "Vụ 1",
            },
          },
        },
      ],
    });

    // Same plot across 2 seasons stays 2 separate rows + 2nd farmer = 3 rows
    expect(summary.groups).toHaveLength(3);
    expect(summary.identifiedFarmerCount).toBe(2); // zero allocation excluded
    expect(summary.identifiedPlotSeasonCount).toBe(3);
    expect(summary.missingProvenanceSources).toHaveLength(1);
    expect(summary.missingProvenanceSources[0].sourceLotCode).toBe("RAW-LEGACY");
    expect(summary.zeroAllocations).toHaveLength(1);
    expect(summary.zeroAllocations[0].sourceLotCode).toBe("RAW-ZERO");
    // Unallocated = 100 - (40 + 30 + 10 + 5) = 15 kg (15%)
    expect(summary.unallocated?.mass.compactKg).toBe("15");
    expect(summary.unallocated?.mass.compactPercent).toBe("15%");
    // Small positive percentage stays distinguishable from 0%
    expect(formatCompactPercent("0.0004", "vi")).toBe("0,0004%");
    expect(formatCompactPercent("0.00001", "vi")).toBe("< 0,0001%");
  });
});

describe("WF04 Spray History, Safety Summary, and Page Integration", () => {
  it("handles spray history empty copy, missing plotSeasonId, 403, error retry, pagination, and lazy detail load", async () => {
    // 1. Missing plotSeasonId
    signIn("CUSTOMER_MANAGER", ["farms.read"]);
    const missingMount = mount(
      <TraceSprayHistoryPanel plotSeasonId={null} plotLabel="P-1" />,
    );
    expect(screen.getByText(/Thiếu mã ruộng–vụ/)).toBeTruthy();
    missingMount.unmount();

    // 2. Missing farms.read permission
    signIn("CUSTOMER_EXPORT_OFFICER", ["trace.read.tenant"]);
    const noPermMount = mount(
      <TraceSprayHistoryPanel plotSeasonId="ps-1" plotLabel="P-1" />,
    );
    expect(screen.getByText(/Không có quyền xem khai báo phun thuốc/i)).toBeTruthy();
    noPermMount.unmount();

    // 3. Valid empty response exact copy
    signIn("CUSTOMER_MANAGER", ["farms.read"]);
    const getList = vi
      .spyOn(procurementEndpoints, "getSprayDeclarations")
      .mockResolvedValue({ items: [], page: 1, pageSize: 10, hasMore: false });
    const emptyMount = mount(<TraceSprayHistoryPanel plotSeasonId="ps-empty" />);
    expect(
      await screen.findByText(
        "Chưa có khai báo phun thuốc, không đồng nghĩa với không sử dụng thuốc",
      ),
    ).toBeTruthy();
    expect(getList).toHaveBeenCalledWith({
      plotSeasonId: "ps-empty",
      page: 1,
      pageSize: 10,
    });
    emptyMount.unmount();

    // 4. Error -> Retry -> Multi-page pagination -> Lazy detail preserving page
    vi.restoreAllMocks();
    signIn("CUSTOMER_MANAGER", ["farms.read"]);
    const getSprayList = vi
      .spyOn(procurementEndpoints, "getSprayDeclarations")
      .mockRejectedValueOnce(new ApiError(500, "Temporary failure"))
      .mockResolvedValueOnce({
        items: [
          {
            id: "decl-1",
            plotSeasonId: "ps-page",
            plotCode: "P1",
            seasonName: "DX26",
            appliedOn: "2026-10-01",
            recordedAt: "2026-10-01T10:00:00Z",
            itemCount: 1,
          },
        ],
        page: 1,
        pageSize: 10,
        hasMore: true,
      })
      .mockResolvedValueOnce({
        items: [
          {
            id: "decl-2",
            plotSeasonId: "ps-page",
            plotCode: "P1",
            seasonName: "DX26",
            appliedOn: "2026-10-15",
            recordedAt: "2026-10-15T10:00:00Z",
            itemCount: 2,
          },
        ],
        page: 2,
        pageSize: 10,
        hasMore: false,
      });
    const getDetail = vi
      .spyOn(procurementEndpoints, "getSprayDeclaration")
      .mockResolvedValue({
        id: "decl-2",
        plotSeasonId: "ps-page",
        appliedOn: "2026-10-15",
        informationSource: "Sổ nhật ký đồng ruộng",
        evidenceRef: "EV-SPRAY-02",
        capturedAt: "2026-10-15T09:00:00Z",
        recordedAt: "2026-10-15T10:00:00Z",
        items: [{ id: "it-1", productName: "Beam 75WP", substanceId: "sub-1" }],
      });
    vi.spyOn(catalogsEndpoints, "getActiveSubstances").mockResolvedValue(
      page([{ id: "sub-1", code: "TRICYCLAZOLE", name: "Tricyclazole" }]),
    );

    const pagedMount = mount(<TraceSprayHistoryPanel plotSeasonId="ps-page" />);
    await screen.findByText("Temporary failure");
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));

    await screen.findByText("Trang 1");
    expect(getDetail).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Sau" }));
    await screen.findByText("Trang 2");
    expect(getSprayList).toHaveBeenLastCalledWith({
      plotSeasonId: "ps-page",
      page: 2,
      pageSize: 10,
    });

    fireEvent.click(screen.getByRole("button", { name: "Chi tiết" }));
    expect(await screen.findByText("Sổ nhật ký đồng ruộng")).toBeTruthy();
    expect(screen.getByText("Beam 75WP")).toBeTruthy();
    expect(await screen.findByText("Tricyclazole")).toBeTruthy();
    expect(screen.getByText("EV-SPRAY-02")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Quay lại danh sách" }));
    expect(await screen.findByText("Trang 2")).toBeTruthy();
    pagedMount.unmount();

    // 5. 403 permission denial from API
    vi.spyOn(procurementEndpoints, "getSprayDeclarations").mockRejectedValueOnce(
      new ApiError(403, "Forbidden"),
    );
    mount(<TraceSprayHistoryPanel plotSeasonId="ps-403" />);
    expect(
      await screen.findByText(/Không có quyền xem khai báo phun thuốc/i),
    ).toBeTruthy();
  });

  it("renders ContainerTracePage with single 10 kg plot-season row expanding to two 5 kg lots, 1 trace call, partial vs complete safety summary, and 0 kg + HOLD handling", async () => {
    signIn("CUSTOMER_MANAGER", [
      "trace.read.all",
      "farms.read",
      "lab.read",
      "export-orders.read",
    ]);
    const cid = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const cidEmpty = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

    vi.spyOn(ledgerEndpoints, "getLookups").mockResolvedValue({
      facilities: [{ id: "fac-1", name: "Nhà máy Cần Thơ" }],
      locations: [{ id: "loc-1", facilityId: "fac-1", name: "Cảng xuất", kind: "STORE" }],
    });
    vi.spyOn(exportEndpoints, "getOrders").mockResolvedValue(page([]));
    vi.spyOn(exportEndpoints, "getContainer").mockResolvedValue({
      id: cid,
      orderId: "ord-eu-1",
      internalCode: "CT-10KG",
      targetMassKg: "10",
      originalMass: "10",
      originalUnit: "KG",
      status: "LOADING",
      version: 1,
    });
    vi.spyOn(exportEndpoints, "getOrder").mockResolvedValue({
      id: "ord-eu-1",
      code: "EXP-2026-01",
      marketId: "mkt-eu",
      commodityId: "com-1",
      requiredMassKg: "10",
      allocatedMassKg: "10",
      remainingMassKg: "0",
      shippingFrom: "2026-12-01",
      shippingTo: "2026-12-20",
      specificationVersion: 1,
      limits: [],
      canEdit: false,
    });
    vi.spyOn(catalogsEndpoints, "getMarkets").mockResolvedValue(
      page([{ id: "mkt-eu", code: "EU", name: "Liên minh Châu Âu (EU)" }]),
    );
    vi.spyOn(catalogsEndpoints, "getActiveSubstances").mockResolvedValue(
      page([{ id: "sub-1", code: "AZOXY", name: "Azoxystrobin" }]),
    );

    const traceSpy = vi
      .spyOn(containerExecutionEndpoints, "trace")
      .mockImplementation(async (targetId) => {
        if (targetId === cidEmpty) {
          return {
            traceId: "trace-empty",
            schemaVersion: 2,
            code: "CT-EMPTY",
            status: "PLANNED",
            targetKg: "20",
            loadedKg: "0",
            complete: true,
            findings: ["NO_ACTUAL_LOADING"],
            holds: [
              {
                id: "hold-direct-1",
                reason: "Chờ kiểm tra seal container",
                recordedAt: "2026-12-10T00:00:00Z",
              },
            ],
            sourceContributions: [],
            graph: { lots: [], edges: [] },
          };
        }
        return {
          traceId: "trace-10kg",
          schemaVersion: 2,
          code: "CT-10KG",
          status: "LOADING",
          targetKg: "10",
          loadedKg: "10.000000",
          complete: true,
          findings: [],
          sourceContributions: [
            {
              sourceLotId: "lot-src-1",
              quantityKg: "5.000000",
              percentage: "50",
              provenance: {
                sourceRecordId: "sr-1",
                procurementCode: "PO-001",
                farmerId: "f-1",
                plotId: "p-1",
                seasonId: "s-1",
                plotSeasonId: "ps-10",
                riceVariety: "ST25",
                currentReferenceLabels: {
                  farmerName: "Lê Văn B",
                  plotCode: "THUA-10",
                  seasonName: "Hè Thu 2026",
                },
              },
            },
            {
              sourceLotId: "lot-src-2",
              quantityKg: "5.000000",
              percentage: "50",
              provenance: {
                sourceRecordId: "sr-2",
                procurementCode: "PO-002",
                farmerId: "f-1",
                plotId: "p-1",
                seasonId: "s-1",
                plotSeasonId: "ps-10",
                riceVariety: "ST25",
                currentReferenceLabels: {
                  farmerName: "Lê Văn B",
                  plotCode: "THUA-10",
                  seasonName: "Hè Thu 2026",
                },
              },
            },
          ],
          graph: {
            lots: [
              { id: "lot-src-1", code: "RAW-5A", stage: "RAW_PADDY", producedKg: "5" },
              { id: "lot-src-2", code: "RAW-5B", stage: "RAW_PADDY", producedKg: "5" },
              { id: "lot-out", code: "BLD-10", stage: "BLENDED_RICE", producedKg: "10" },
            ],
            edges: [
              {
                inputLotId: "lot-src-1",
                outputLotId: "lot-out",
                operationId: "op-blend",
                relationType: "BLENDING",
                inputConsumedKg: "5",
                outputProducedKg: "10",
              },
              {
                inputLotId: "lot-src-2",
                outputLotId: "lot-out",
                operationId: "op-blend",
                relationType: "BLENDING",
                inputConsumedKg: "5",
                outputProducedKg: "10",
              },
            ],
            operations: [
              {
                id: "op-blend",
                kind: "BLENDING",
                facilityId: "fac-1",
                occurredAt: "2026-12-05T08:00:00Z",
                actorName: "Trần Vận Hành",
              },
            ],
            loadingEdges: [
              {
                lotId: "lot-out",
                containerId: cid,
                quantityKg: "10",
                lines: [
                  {
                    lineId: "l-1",
                    loadId: "ld-1",
                    locationId: "loc-1",
                    proposalId: "prop-1",
                    loadedAt: "2026-12-06T08:00:00Z",
                    quantityKg: "6",
                  },
                  {
                    lineId: "l-2",
                    loadId: "ld-2",
                    locationId: "loc-1",
                    proposalId: "prop-1",
                    loadedAt: "2026-12-06T09:00:00Z",
                    quantityKg: "4",
                  },
                ],
              },
            ],
          },
        };
      });

    vi.spyOn(procurementEndpoints, "getSprayDeclarations").mockResolvedValue({
      items: [
        {
          id: "spray-shared-1",
          plotSeasonId: "ps-10",
          plotCode: "THUA-10",
          seasonName: "Hè Thu 2026",
          appliedOn: "2026-08-15",
          recordedAt: "2026-08-15T12:00:00Z",
          itemCount: 1,
        },
      ],
      page: 1,
      pageSize: 10,
      hasMore: false,
    });
    vi.spyOn(procurementEndpoints, "getSprayDeclaration").mockResolvedValue({
      id: "spray-shared-1",
      plotSeasonId: "ps-10",
      appliedOn: "2026-08-15",
      informationSource: "Nông dân khai báo",
      evidenceRef: null,
      capturedAt: "2026-08-15T12:00:00Z",
      recordedAt: "2026-08-15T12:00:00Z",
      items: [{ id: "si-1", productName: "Amistar", substanceId: "sub-1" }],
    });
    vi.spyOn(sampleEndpoints, "getSamples").mockResolvedValue(page([]));
    vi.spyOn(labReportEndpoints, "getLabReports").mockResolvedValue(page([]));

    const firstMount = mount(<ContainerTracePage />, `/risk/container-trace?container=${cid}`);

    expect(await screen.findByRole("region", { name: "Tóm tắt Truy xuất nhanh" })).toBeTruthy();
    expect(screen.getByText("Lê Văn B")).toBeTruthy();
    expect(screen.getByText("THUA-10")).toBeTruthy();
    expect(screen.getAllByText("10 kg").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("100%")).toBeTruthy();
    expect(await screen.findByText(/Liên minh Châu Âu \(EU\)/)).toBeTruthy();
    expect(screen.getByText("Không ghi nhận HOLD")).toBeTruthy();
    // Complete safety summary shows "Tổng số: 1" (counted once across both 5 kg lots)
    expect(await screen.findByText("Tổng số: 1")).toBeTruthy();
    expect(await screen.findByText(/Azoxystrobin \(1\)/)).toBeTruthy();
    expect(
      vi.mocked(procurementEndpoints.getSprayDeclarations).mock.calls[0]?.[1],
    ).toEqual({ signal: expect.any(AbortSignal) });

    // Verify table header count (5) matches group data row cells (5)
    const table = screen.getByRole("table", {
      name: /Bảng tổng hợp nguồn đóng góp/,
    });
    expect(table.querySelectorAll("thead th").length).toBe(5);
    expect(table.querySelectorAll("tbody tr:first-child > *").length).toBe(5);

    // One-click Spray History expands the row (showing two 5 kg / 50% lots) AND loads spray history
    fireEvent.click(screen.getByRole("button", { name: /Lịch sử phun/ }));
    expect(screen.getAllByText("RAW-5A").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("RAW-5B").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/5 kg/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/50%/).length).toBeGreaterThanOrEqual(2);

    // Open Journey, check actor label and absence of unsupported processing & switch to flowchart without hiding source table
    fireEvent.click(screen.getByRole("button", { name: /Mở Hành trình lô/ }));
    expect(screen.getAllByText(/Trần Vận Hành/).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("Gộp lô")).toBeNull();
    expect(screen.queryByText("Đóng bao")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /Sơ đồ dòng/ }));
    await screen.findByRole("img", { name: /Sơ đồ dòng truy vết/ });
    expect(screen.getByText("Lê Văn B")).toBeTruthy();

    // Expand Audit Details — still ONLY 1 audited trace API call!
    fireEvent.click(screen.getByText("Chi tiết kiểm toán"));
    expect(screen.getByText("trace-10kg")).toBeTruthy();
    expect(traceSpy).toHaveBeenCalledTimes(1);
    firstMount.unmount();

    // Empty 0 kg container still shows direct HOLD banner & 0 kg message
    mount(<ContainerTracePage />, `/risk/container-trace?container=${cidEmpty}`);
    expect(await screen.findByText("Chưa có hàng thực xếp để truy nguồn")).toBeTruthy();
    expect(screen.getByText("Chờ kiểm tra seal container")).toBeTruthy();
    expect(screen.getByText(/HOLD trực tiếp \(1\)/)).toBeTruthy();
  });

  it("ignores late-arriving spray/evidence responses after switching lots and keeps StockLotDetailModal links near lot code", async () => {
    signIn("CUSTOMER_MANAGER", ["trace.read.all", "farms.read"]);
    const lotA = "11111111-1111-4111-8111-111111111111";
    const lotB = "22222222-2222-4222-8222-222222222222";

    vi.spyOn(ledgerEndpoints, "getLookups").mockResolvedValue({
      facilities: [],
      locations: [],
      commodities: [{ id: "com-1", name: "Lúa ST25" }],
      owners: [{ id: "org-1", name: "Công ty A" }],
    });
    vi.spyOn(ledgerEndpoints, "getLot").mockResolvedValue({
      id: lotA,
      code: "LOT-STOCK-01",
      stage: "DRIED_PADDY",
      productIdentity: "DRIED_PADDY",
      ownerId: "org-1",
      commodityId: "com-1",
      positions: [],
      restrictions: [],
    });

    const modalMount = mount(
      <StockLotDetailModal lotId={lotA} onClose={vi.fn()} />,
    );
    const traceLink = await screen.findByRole("link", {
      name: /Truy xuất nguồn gốc/,
    });
    expect(traceLink.getAttribute("href")).toBe(
      `/risk/traceback?lotId=${lotA}&direction=backward`,
    );
    modalMount.unmount();

    // Verify Export Officer gets forward direction
    signIn("CUSTOMER_EXPORT_OFFICER", ["trace.read.tenant"]);
    const eoModal = mount(
      <StockLotDetailModal lotId={lotA} onClose={vi.fn()} />,
    );
    const eoLink = await screen.findByRole("link", {
      name: /Truy xuất nguồn gốc/,
    });
    expect(eoLink.getAttribute("href")).toBe(
      `/risk/traceback?lotId=${lotA}&direction=forward`,
    );
    eoModal.unmount();

    // Late spray response on lot switch
    signIn("CUSTOMER_MANAGER", ["trace.read.all", "farms.read"]);
    vi.spyOn(catalogsEndpoints, "getActiveSubstances").mockResolvedValue(page([]));
    vi.spyOn(procurementEndpoints, "getSprayDeclaration").mockResolvedValue({
      id: "decl-b-1",
      plotSeasonId: "ps-fast-b",
      appliedOn: "2026-10-02",
      informationSource: "Farmer",
      evidenceRef: null,
      capturedAt: "2026-10-02T00:00:00Z",
      recordedAt: "2026-10-02T00:00:00Z",
      items: [],
    });
    vi.spyOn(ledgerEndpoints, "getTraceStarts").mockResolvedValue(
      page([
        { id: lotA, code: "LOT-A", stage: "HEAD_RICE" },
        { id: lotB, code: "LOT-B", stage: "HEAD_RICE" },
      ]),
    );
    vi.spyOn(ledgerEndpoints, "traceLot").mockImplementation(async ({ lotId }) => {
      if (lotId === lotA) {
        return {
          traceId: "tr-a",
          schemaVersion: 2,
          complete: true,
          asOf: "2026-12-01T00:00:00Z",
          lots: [
            {
              id: lotA,
              code: "LOT-A",
              stage: "HEAD_RICE",
              producedKg: "100",
              contributions: [
                {
                  sourceLotId: "src-a",
                  sourceLotCode: "SRC-A",
                  quantityKg: "100",
                  denominatorKg: "100",
                  percentage: "100",
                },
              ],
            },
          ],
          edges: [],
          sources: [
            {
              lotId: "src-a",
              provenance: {
                procurementCode: "PO-A",
                farmerId: "fa",
                plotId: "pa",
                plotSeasonId: "ps-slow-a",
                riceVariety: "ST25",
                currentReferenceLabels: { farmerName: "Nông hộ A", plotCode: "PA" },
              },
            },
          ],
        };
      }
      return {
        traceId: "tr-b",
        schemaVersion: 2,
        complete: true,
        asOf: "2026-12-02T00:00:00Z",
        lots: [
          {
            id: lotB,
            code: "LOT-B",
            stage: "HEAD_RICE",
            producedKg: "50",
            contributions: [
              {
                sourceLotId: "src-b",
                sourceLotCode: "SRC-B",
                quantityKg: "50",
                denominatorKg: "50",
                percentage: "100",
              },
            ],
          },
        ],
        edges: [],
        sources: [
          {
            lotId: "src-b",
            provenance: {
              procurementCode: "PO-B",
              farmerId: "fb",
              plotId: "pb",
              plotSeasonId: "ps-fast-b",
              riceVariety: "OM18",
              currentReferenceLabels: { farmerName: "Nông hộ B", plotCode: "PB" },
            },
          },
        ],
      };
    });

    let resolveSlowA!: (val: unknown) => void;
    vi.spyOn(procurementEndpoints, "getSprayDeclarations").mockImplementation(
      (query) => {
        if (query?.plotSeasonId === "ps-slow-a") {
          return new Promise((resolve) => {
            resolveSlowA = resolve;
          }) as ReturnType<typeof procurementEndpoints.getSprayDeclarations>;
        }
        return Promise.resolve({
          items: [
            {
              id: "decl-b-1",
              plotSeasonId: "ps-fast-b",
              plotCode: "PB",
              seasonName: "DX26",
              appliedOn: "2026-10-02",
              recordedAt: "2026-10-02T00:00:00Z",
              itemCount: 0,
            },
            {
              id: "decl-b-2",
              plotSeasonId: "ps-fast-b",
              plotCode: "PB",
              seasonName: "DX26",
              appliedOn: "2026-10-05",
              recordedAt: "2026-10-05T00:00:00Z",
              itemCount: 0,
            },
          ],
          page: 1,
          pageSize: 10,
          hasMore: true, // partial! must NOT display "Tổng số"
        });
      },
    );

    mount(<TraceabilityPage />, `/risk/traceback?lotId=${lotA}&direction=backward`);
    expect(await screen.findByText("Nông hộ A")).toBeTruthy();

    // Switch to lot B before slow response for lot A settles
    fireEvent.click(screen.getByRole("button", { name: /Đổi lô/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Truy vết LOT-B/ }));

    expect(await screen.findByText("Nông hộ B")).toBeTruthy();
    expect(screen.queryByText("Nông hộ A")).toBeNull();

    // Resolve slow A response late — must NOT overwrite lot B's safety summary!
    resolveSlowA({
      items: [
        {
          id: "late-a",
          plotSeasonId: "ps-slow-a",
          plotCode: "PA",
          seasonName: "DX26",
          appliedOn: "2026-09-01",
          recordedAt: "2026-09-01T00:00:00Z",
          itemCount: 0,
        },
      ],
      page: 1,
      pageSize: 10,
      hasMore: false,
    });

    await waitFor(() =>
      expect(screen.getByText(/Đã đọc: 2 \(1\/1 ruộng–vụ\)/)).toBeTruthy(),
    );
    expect(screen.queryByText(/Tổng số:/)).toBeNull();
  });

  it("renders Container Dossier QR card with matching trace URL, hides for unauthorized roles, and preserves deep link across sign-in redirect", async () => {
    const cid = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const container: ContainerExecution = {
      id: cid,
      orderId: "ord-qr",
      code: "CT-QR-01",
      companyId: "org-1",
      targetKg: "20000",
      loadedKg: "20000",
      remainingKg: "0",
      status: "CLOSED",
      version: 3,
      facilityId: "fac-1",
      containerNumber: "MSCU7654321",
      sealNumber: "SEAL-77",
      dossierAvailable: false,
      holds: [],
      loads: [],
      approval: null,
    };

    vi.spyOn(containerExecutionEndpoints, "getWorkflow").mockResolvedValue({
      containerId: cid,
      version: 3,
      status: "CLOSED",
      documents: [],
      supplements: [],
      reviews: [],
      handoffs: [],
    });

    // Authorized CUSTOMER_MANAGER sees QR card with matching URL
    signIn("CUSTOMER_MANAGER", ["trace.read.tenant"]);
    const cmDossier = mount(
      <ContainerDossierPanel
        container={container}
        canWrite={false}
        saved={vi.fn(async () => {})}
      />,
    );
    const openLink = await screen.findByRole("link", { name: /Mở truy xuất/ });
    const expectedRoute = `/risk/container-trace?container=${cid}`;
    expect(openLink.getAttribute("href")).toBe(expectedRoute);
    const qrSvg = screen.getByRole("img", {
      name: /Mã QR truy xuất container CT-QR-01/,
    });
    expect(qrSvg.getAttribute("data-qr-value")).toContain(expectedRoute);
    expect(screen.getByRole("button", { name: /Sao chép link/ })).toBeTruthy();
    cmDossier.unmount();

    // Export Officer without container trace access does not see QR card
    signIn("CUSTOMER_EXPORT_OFFICER", ["containers.write"]);
    const eoDossier = mount(
      <ContainerDossierPanel
        container={container}
        canWrite={true}
        saved={vi.fn(async () => {})}
      />,
    );
    await screen.findByText("Hồ sơ đã phát hành");
    expect(screen.queryByRole("link", { name: /Mở truy xuất/ })).toBeNull();
    eoDossier.unmount();

    // Logged-out visit to scanned QR URL redirects to /sign-in with returnUrl, and sanitizeInternalReturnUrl rejects external targets
    useAuthStore.getState().logout();
    function EchoRoute() {
      const loc = useLocation();
      return <div data-testid="echo">{loc.pathname + loc.search}</div>;
    }
    const redirectMount = render(
      <MemoryRouter initialEntries={[expectedRoute]}>
        <Routes>
          <Route
            path="/risk/container-trace"
            element={
              <ProtectedRoute
                allowedRoles={["CUSTOMER_MANAGER", "MILL_ADMIN"]}
                requiredAnyPermissions={["trace.read.tenant", "trace.read.all"]}
              >
                <div>Trace Screen</div>
              </ProtectedRoute>
            }
          />
          <Route path="/sign-in" element={<EchoRoute />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("echo").textContent).toBe(
      `/sign-in?returnUrl=${encodeURIComponent(expectedRoute)}`,
    );
    redirectMount.unmount();

    expect(sanitizeInternalReturnUrl(expectedRoute)).toBe(expectedRoute);
    expect(sanitizeInternalReturnUrl("https://evil.com/phish")).toBe("");
    expect(sanitizeInternalReturnUrl("//evil.com/phish")).toBe("");
    expect(sanitizeInternalReturnUrl("/\\evil.com")).toBe("");

    // Cross-company 403 on ContainerTracePage shows clean scoped denial
    signIn("CUSTOMER_MANAGER", ["trace.read.tenant"], "org-other");
    vi.spyOn(ledgerEndpoints, "getLookups").mockResolvedValue({
      facilities: [],
      locations: [],
    });
    vi.spyOn(containerExecutionEndpoints, "trace").mockRejectedValueOnce(
      new ApiError(403, "Cross-company access denied"),
    );
    mount(<ContainerTracePage />, expectedRoute);
    expect(
      await screen.findByText(/Không có quyền truy xuất container này \(403\)/),
    ).toBeTruthy();
  });

  it("enforces strict lab result matching, treats NOT_ASSESSED as not evaluated, deduplicates multi-source lab counts, and guards MILL_ADMIN dossier/HOLD calls", async () => {
    signIn("CUSTOMER_MANAGER", [
      "trace.read.all",
      "lab.read",
      "export-orders.read",
    ]);

    vi.spyOn(sampleEndpoints, "getSamples").mockImplementation(async (params) => {
      const src = String(params?.sourceLotId ?? "");
      if (src === "sr-1") {
        return page([
          {
            id: "smp-1",
            sourceLotId: "sr-1",
            code: "SMP-1",
            sealCode: "SEAL-1",
            collectedAt: "2026-12-01T00:00:00Z",
            materialDescription: null,
            handoverCount: 0,
          },
        ]);
      }
      return page([
        {
          id: "smp-2",
          sourceLotId: "sr-2",
          code: "SMP-2",
          sealCode: "SEAL-2",
          collectedAt: "2026-12-01T00:00:00Z",
          materialDescription: null,
          handoverCount: 0,
        },
      ]);
    });

    const sharedReport = {
      id: "rep-shared",
      companyId: "org-1",
      laboratoryName: "SGS",
      reportNumber: "LAB-SHARED",
      issuedOn: "2026-12-02",
      receivedAt: "2026-12-02T00:00:00Z",
      reportKind: "FINAL",
      relatedReportId: null,
      relationshipReason: null,
      laboratoryConclusion: null,
      statedStandard: null,
      fileName: "shared.pdf",
      contentType: "application/pdf",
      fileSize: 100,
      sha256: "abc",
      recordedBy: "u1",
      capturedAt: "2026-12-02T00:00:00Z",
      recordedAt: "2026-12-02T00:00:00Z",
      status: "CONFIRMED",
      confirmedBy: "u1",
      confirmedAt: "2026-12-02T01:00:00Z",
      relatedReports: [],
      assessmentStatus: "NOT_ASSESSED",
      suggestedMarketCode: "",
      assessmentReasons: [],
      resultSets: [
        {
          id: "rs-matched-sr1",
          sampleId: "smp-1",
          confirmedSampleId: "smp-1",
          sourceLotId: "sr-1",
          laboratorySampleReference: "L1",
          statedSampleCode: "SMP-1",
          statedSealCode: "SEAL-1",
          sectionReference: null,
          identityStatus: "MATCHED",
          results: [
            {
              id: "res-matched",
              testLabel: "Matched Substance",
              substanceId: null,
              originalResultText: "0.01 mg/kg",
              resultKind: "NUMERIC",
              numericValue: "0.01",
              unit: "mg/kg",
              lod: null,
              loq: null,
              method: null,
              uncertainty: null,
              reference: null,
            },
          ],
        },
        {
          id: "rs-unmatched",
          sampleId: null,
          confirmedSampleId: null,
          sourceLotId: null,
          laboratorySampleReference: "L-OTHER",
          statedSampleCode: "SMP-OTHER",
          statedSealCode: null,
          sectionReference: null,
          identityStatus: "UNMATCHED",
          results: [
            {
              id: "res-unmatched",
              testLabel: "Unrelated Other Lot Result",
              substanceId: null,
              originalResultText: "0.09 mg/kg",
              resultKind: "NUMERIC",
              numericValue: "0.09",
              unit: "mg/kg",
              lod: null,
              loq: null,
              method: null,
              uncertainty: null,
              reference: null,
            },
          ],
        },
      ],
    };

    vi.spyOn(labReportEndpoints, "getLabReports").mockResolvedValue(
      page([sharedReport]),
    );

    const evidenceMount = mount(
      <TraceSourceEvidence sourceLotId="sr-1" sourceLotCode="SRC-1" />,
    );
    expect(await screen.findByText("Matched Substance")).toBeTruthy();
    expect(screen.queryByText("Unrelated Other Lot Result")).toBeNull();
    expect(screen.getByText("Chưa được đánh giá")).toBeTruthy();
    evidenceMount.unmount();

    // Multi-source safety summary deduplicates confirmed results and passes AbortSignal
    function SafetyHarness() {
      const safety = useTraceSafetySummary({
        scopeKey: "dedup-test",
        userId: "user-CUSTOMER_MANAGER",
        organizationId: "org-1",
        plotSeasonIds: [],
        sourceRecordIds: ["sr-1", "sr-2"],
        canReadSpray: false,
        canReadSamples: true,
        canReadLab: true,
        enabled: true,
      });
      return <TraceSafetySummaryCard safety={safety} />;
    }
    const safetyMount = mount(<SafetyHarness />);
    await waitFor(() =>
      expect(screen.getByText(/1 \(1 phiếu\)/)).toBeTruthy(),
    );
    expect(screen.getAllByText(/Chưa được đánh giá/).length).toBeGreaterThan(0);
    expect(
      vi
        .mocked(sampleEndpoints.getSamples)
        .mock.calls.some((call) => call[1]?.signal instanceof AbortSignal),
    ).toBe(true);
    expect(
      vi
        .mocked(labReportEndpoints.getLabReports)
        .mock.calls.some((call) => call[1]?.signal instanceof AbortSignal),
    ).toBe(true);
    safetyMount.unmount();

    // MILL_ADMIN viewing a CLOSED container must not fire getDossier (no export-orders.read) or render HOLD management link
    signIn("MILL_ADMIN", ["trace.read.all"]);
    const closedCid = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    vi.spyOn(ledgerEndpoints, "getLookups").mockResolvedValue({
      facilities: [],
      locations: [],
    });
    const dossierSpy = vi.spyOn(containerExecutionEndpoints, "getDossier");
    vi.spyOn(containerExecutionEndpoints, "trace").mockResolvedValue({
      traceId: "trace-closed-ma",
      schemaVersion: 2,
      code: "CT-CLOSED-MA",
      status: "CLOSED",
      targetKg: "100",
      loadedKg: "100",
      complete: true,
      findings: [],
      sourceContributions: [],
      graph: { lots: [], edges: [] },
    });
    mount(<ContainerTracePage />, `/risk/container-trace?container=${closedCid}`);
    expect(await screen.findByRole("region", { name: "Tóm tắt Truy xuất nhanh" })).toBeTruthy();
    expect(dossierSpy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Chi tiết kiểm toán"));
    expect(screen.queryByText(/Quản lý HOLD →/)).toBeNull();
  });
});
