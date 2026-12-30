import { type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import i18n from "@/app/i18n";
import { ApiError } from "@/api/client";
import { catalogsEndpoints } from "@/api/catalogs";
import { labReportEndpoints, sampleEndpoints } from "@/api/compliance";
import { containerExecutionEndpoints } from "@/api/containerExecution";
import { exportEndpoints } from "@/api/exports";
import { ledgerEndpoints } from "@/api/ledger";
import { procurementEndpoints } from "@/api/procurement";
import { useAuthStore } from "@/app/store/authStore";
import { StockLotDetailModal } from "@/features/mill/components/StockLotDetailModal";
import { TraceJourneySection, TraceMilestoneStrip } from "@/features/risk/components/TraceJourneySection";
import { TraceSprayHistoryPanel } from "@/features/risk/components/TraceSprayHistoryPanel";
import { TraceSourceTable } from "@/features/risk/components/TraceSourceTable";
import {
  classifyLotRestrictions,
  summarizeContainerTraceHoldState,
  summarizeLotTraceHoldState,
} from "@/features/risk/model/traceHoldState";
import {
  buildContainerSourceSummary,
} from "@/features/risk/model/traceSourceSummary";
import { ContainerTracePage } from "@/features/risk/pages/ContainerTracePage";
import { TraceabilityPage } from "@/features/risk/pages/TraceabilityPage";
import type { UserRole } from "@/shared/types/roles";
import { getLedgerEventRoleLabel } from "@/shared/utils/workflowRoleLabels";

function page<T>(items: T[], extra: Record<string, unknown> = {}) {
  return {
    items,
    page: 1,
    pageSize: 25,
    totalCount: items.length,
    hasMore: false,
    ...extra,
  };
}

function signIn(role: UserRole, permissions: string[]) {
  useAuthStore.setState({
    isAuthenticated: true,
    accessToken: "mock-token",
    user: {
      id: "wf04-user",
      email: "wf04@grainledger.test",
      displayName: "WF04 User",
      role,
      organizationId: "org-1",
      organizationName: "Doanh nghiệp An Hòa",
      isActive: true,
      permissions,
    },
  });
}

function mount(ui: ReactNode, initialEntry = "/") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

const LOT_HDR = "11111111-1111-4111-8111-111111111111";
const LOT_RAW = "22222222-2222-4222-8222-222222222222";
const CONTAINER_ID = "33333333-3333-4333-8333-333333333333";

function buildBaseTraceResponse(overrides: Record<string, unknown> = {}) {
  return {
    traceId: "tr-wf04-1",
    schemaVersion: 2,
    complete: true,
    asOf: "2026-12-25T08:00:00Z",
    root: { id: LOT_HDR, code: "HDR-001" },
    lots: [
      {
        id: LOT_HDR,
        code: "HDR-001",
        stage: "HEAD_RICE",
        producedKg: "100",
        restrictions: [],
        sourceContributions: [
          { sourceLotId: LOT_RAW, quantityKg: "100" },
        ],
      },
      {
        id: LOT_RAW,
        code: "RAW-001",
        stage: "RAW_PADDY",
        producedKg: "100",
        restrictions: [],
      },
    ],
    edges: [
      {
        inputLotId: LOT_RAW,
        outputLotId: LOT_HDR,
        operationId: "op-mill-1",
        relationType: "MILLING",
        inputConsumedKg: "100",
        outputProducedKg: "100",
      },
    ],
    operations: [
      {
        id: "op-mill-1",
        kind: "MILLING",
        facilityId: "fac-1",
        actorId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
        occurredAt: "2026-12-20T08:00:00Z",
      },
    ],
    custodyEvents: [],
    loadingEdges: [],
    actualContainers: [],
    affectedPlans: [],
    sources: [
      {
        lotId: LOT_RAW,
        provenance: {
          sourceRecordId: LOT_RAW,
          plotSeasonId: "ps-1",
          riceVariety: "ST25",
          procurementCode: "PO-01",
          currentReferenceLabels: {
            farmerName: "Nguyễn Văn A",
            plotCode: "PLT-01",
            seasonName: "Đông Xuân 2026",
          },
        },
      },
    ],
    sourceContributionsVisible: true,
    ...overrides,
  };
}

beforeEach(async () => {
  await i18n.changeLanguage("vi");
  vi.spyOn(ledgerEndpoints, "getLookups").mockResolvedValue({
    facilities: [{ id: "fac-1", name: "Nhà máy Thốt Nốt" }],
    locations: [],
  });
  vi.spyOn(ledgerEndpoints, "getTraceStarts").mockResolvedValue(
    page([{ id: LOT_HDR, code: "HDR-001", stage: "HEAD_RICE" }]),
  );
  vi.spyOn(catalogsEndpoints, "getActiveSubstances").mockResolvedValue(page([]));
  vi.spyOn(catalogsEndpoints, "getMarkets").mockResolvedValue(
    page([{ id: "m-eu", code: "EU", name: "Liên minh Châu Âu" }]),
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAuthStore.setState({ user: null, isAuthenticated: false, accessToken: null });
});

describe("WF04 Traceability Plan Regression Suite", () => {
  it("P0.1: distinguishes HOLD from CORRECTION, RECEIVING_DISCREPANCY, and SUPERSEDED", () => {
    for (const code of ["CORRECTION", "RECEIVING_DISCREPANCY", "SUPERSEDED"]) {
      const classified = classifyLotRestrictions({ id: "lot-x", restrictions: [code] });
      expect(classified.hasHold).toBe(false);
      expect(classified.directHold).toBe(false);
      expect(classified.inheritedHold).toBe(false);
      expect(classified.nonHoldRestrictions).toEqual([code]);
    }

    const summary = summarizeLotTraceHoldState(
      { id: "lot-1", restrictions: ["CORRECTION", "RECEIVING_DISCREPANCY"] },
      [{ id: "lot-1", restrictions: ["CORRECTION", "RECEIVING_DISCREPANCY"] }],
    );
    expect(summary.anyLineageHold).toBe(false);
    expect(summary.lineageNonHoldRestrictions).toEqual([
      "CORRECTION",
      "RECEIVING_DISCREPANCY",
    ]);

    const combined = summarizeContainerTraceHoldState(
      [{ id: "hold-1", reason: "Lab fail", recordedAt: "2026-12-20T00:00:00Z" }],
      [{ id: "lot-1", restrictions: ["RECEIVING_DISCREPANCY"] }],
    );
    expect(combined.containerHoldCount).toBe(1);
    expect(combined.heldLineageLots).toHaveLength(0);
    expect(combined.lineageNonHoldRestrictions).toEqual(["RECEIVING_DISCREPANCY"]);
  });

  it("P0.1 & P0.3: TraceabilityPage hides HOLD for CORRECTION-only, shows unknown market on backward trace, and uses plain partial copy", async () => {
    signIn("CUSTOMER_MANAGER", [
      "trace.read.tenant",
      "farms.read",
      "lab.read",
      "export-orders.read",
    ]);
    vi.spyOn(ledgerEndpoints, "traceLot").mockResolvedValue(
      buildBaseTraceResponse({
        complete: false,
        lots: [
          {
            id: LOT_HDR,
            code: "HDR-001",
            stage: "HEAD_RICE",
            producedKg: "100",
            restrictions: ["CORRECTION"],
            sourceContributions: [{ sourceLotId: LOT_RAW, quantityKg: "100" }],
          },
          { id: LOT_RAW, code: "RAW-001", stage: "RAW_PADDY", producedKg: "100" },
        ],
      }),
    );
    vi.spyOn(procurementEndpoints, "getSprayDeclarations").mockResolvedValue(page([]));
    vi.spyOn(sampleEndpoints, "getSamples").mockResolvedValue(page([]));
    vi.spyOn(labReportEndpoints, "getLabReports").mockResolvedValue(page([]));

    mount(<TraceabilityPage />, `/?lotId=${LOT_HDR}&direction=backward&view=current`);

    expect(await screen.findByText("Không ghi nhận HOLD")).toBeTruthy();
    expect(screen.getByText("Đang điều chỉnh")).toBeTruthy();
    expect(screen.getByText("Chưa xác định trong lần truy xuất này")).toBeTruthy();
    expect(screen.getAllByText(/Truy xuất một phần/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/complete=false/)).toBeNull();
  });

  it("P0.2: shows Lab 503 error instead of 'Chưa có kết quả' or 'MRL: Chưa được đánh giá' and retries Lab without extra POST trace", async () => {
    signIn("CUSTOMER_MANAGER", [
      "trace.read.tenant",
      "farms.read",
      "lab.read",
    ]);
    const traceSpy = vi
      .spyOn(ledgerEndpoints, "traceLot")
      .mockResolvedValue(buildBaseTraceResponse());

    let sprayCalls = 0;
    vi.spyOn(procurementEndpoints, "getSprayDeclarations").mockImplementation(async () => {
      sprayCalls += 1;
      if (sprayCalls === 1) return page([]);
      return page([
        {
          id: "decl-1",
          plotSeasonId: "ps-1",
          appliedOn: "2026-12-01",
          recordedAt: "2026-12-01T08:00:00Z",
          itemCount: 1,
        },
      ]);
    });
    vi.spyOn(procurementEndpoints, "getSprayDeclaration").mockRejectedValue(
      new ApiError("Detail unavailable", 503),
    );
    vi.spyOn(sampleEndpoints, "getSamples").mockResolvedValue(page([]));

    let labCalls = 0;
    vi.spyOn(labReportEndpoints, "getLabReports").mockImplementation(async () => {
      labCalls += 1;
      if (labCalls === 1) throw new ApiError("Lab offline", 503);
      return page([]);
    });

    mount(<TraceabilityPage />, `/?lotId=${LOT_HDR}&direction=backward&view=current`);

    expect(await screen.findByText("Không thể tải")).toBeTruthy();
    expect(screen.queryByText("Chưa có kết quả")).toBeNull();
    expect(screen.queryByText("MRL: Chưa được đánh giá")).toBeNull();

    // Retry only Lab — must NOT send another POST trace
    fireEvent.click(screen.getByRole("button", { name: "Thử lại Lab" }));
    expect(await screen.findByText("Chưa có kết quả")).toBeTruthy();
    expect(screen.getByText("MRL: Chưa được đánh giá")).toBeTruthy();
    expect(traceSpy).toHaveBeenCalledTimes(1);

    // Full refresh updates 0 -> 1 spray declaration with exactly 1 additional POST trace
    fireEvent.click(screen.getByRole("button", { name: "Làm mới dữ liệu" }));
    expect(await screen.findByText("Tổng số: 1")).toBeTruthy();
    expect(await screen.findByText(/Hoạt chất chưa tải đủ/)).toBeTruthy();
    expect(traceSpy).toHaveBeenCalledTimes(2);
  });

  it.each([false, true])("WF04-01 distinguishes declared ingredients, legacy items and catalog errors (catalog error: %s)", async (catalogError) => {
    signIn("CUSTOMER_MANAGER", ["trace.read.tenant", "farms.read"]);
    const traceSpy = vi.spyOn(ledgerEndpoints, "traceLot").mockResolvedValue(buildBaseTraceResponse());
    const header = {
      id: "decl-1", plotSeasonId: "ps-1", appliedOn: "2026-12-01",
      recordedAt: "2026-12-01T08:00:00Z", capturedAt: "2026-12-01T08:00:00Z",
      informationSource: "FARMER_SELF_REPORTED", itemCount: 3,
    };
    vi.spyOn(procurementEndpoints, "getSprayDeclarations").mockResolvedValue(page([header]));
    vi.spyOn(procurementEndpoints, "getSprayDeclaration").mockResolvedValue({
      ...header,
      items: [
        { id: "new", productName: "TestProduct", substanceId: null,
          ingredients: [{ substanceId: "alpha" }, { substanceId: "beta" }, { substanceId: "alpha" }] },
        { id: "legacy", productName: "Legacy Product", substanceId: "alpha", ingredients: [] },
        { id: "name-only", productName: "Product Only", substanceId: null },
      ],
    } as Awaited<ReturnType<typeof procurementEndpoints.getSprayDeclaration>>);
    if (catalogError) {
      vi.mocked(catalogsEndpoints.getActiveSubstances).mockRejectedValue(new ApiError("Catalog offline", 503));
    } else {
      vi.mocked(catalogsEndpoints.getActiveSubstances).mockResolvedValue(page([
        { id: "alpha", code: "A", name: "Substance Alpha", isActive: true },
        { id: "beta", code: "B", name: "Substance Beta", isActive: true },
      ]));
    }

    mount(<TraceabilityPage />, `/?lotId=${LOT_HDR}&direction=backward`);
    const summary = await screen.findByRole("region", { name: "Canh tác & An toàn" });
    const spray = within(summary);
    expect(await spray.findByText("Chưa khai báo hoạt chất (1 mục sản phẩm)")).toBeTruthy();
    expect(spray.getByText("Tổng số: 1")).toBeTruthy();
    expect(spray.queryByText(/TestProduct|Legacy Product|Product Only/)).toBeNull();
    if (catalogError) {
      expect(spray.getByText("Không thể tải danh mục hoạt chất")).toBeTruthy();
      expect(spray.getAllByText("Chưa xác định tên hoạt chất (1)")).toHaveLength(2);
    } else {
      expect(spray.getByText("Substance Alpha (1)")).toBeTruthy();
      expect(spray.getByText("Substance Beta (1)")).toBeTruthy();
    }
    cleanup();

    mount(<TraceSprayHistoryPanel plotSeasonId="ps-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Chi tiết" }));
    expect(await screen.findByText("Nông dân tự khai báo")).toBeTruthy();
    const multi = (await screen.findByText("TestProduct")).closest("li")!;
    const legacy = screen.getByText("Legacy Product").closest("li")!;
    const product = screen.getByText("Product Only").closest("li")!;
    if (catalogError) {
      expect(await within(multi).findAllByText("Chưa xác định tên hoạt chất")).toHaveLength(2);
      expect(screen.getByRole("alert").textContent).toContain("Không thể tải danh mục hoạt chất");
    } else {
      expect(await within(multi).findAllByText("Substance Alpha")).toHaveLength(1);
      expect(within(multi).getByText("Substance Beta")).toBeTruthy();
      expect(within(legacy).getByText("Substance Alpha")).toBeTruthy();
    }
    expect(within(product).getByText("Chưa khai báo hoạt chất")).toBeTruthy();
    expect(traceSpy).toHaveBeenCalledTimes(1);
  });

  it("WF04-02 leaves adverse MRL visible and collapses individual long report numbers", async () => {
    signIn("CUSTOMER_MANAGER", ["trace.read.tenant", "farms.read", "lab.read"]);
    const trace = vi.spyOn(ledgerEndpoints, "traceLot").mockResolvedValue(buildBaseTraceResponse());
    vi.spyOn(procurementEndpoints, "getSprayDeclarations").mockResolvedValue(page([]));
    vi.spyOn(sampleEndpoints, "getSamples").mockResolvedValue(page([]));
    const reportNumber = `LAB-${"2026".repeat(24)}`;
    vi.spyOn(labReportEndpoints, "getLabReports").mockResolvedValue(page([{
      id: "long-report", reportNumber, status: "CONFIRMED", assessmentStatus: "NON_COMPLIANT",
      resultSets: [{ id: "set-1", sourceLotId: LOT_RAW, results: [{ id: "result-1", testLabel: "Test" }] }],
    }, {
      id: "incomplete-report", reportNumber: "LAB-INCOMPLETE", status: "CONFIRMED",
      assessmentStatus: "INCOMPLETE", resultSets: [{ id: "set-2", sourceLotId: LOT_RAW, results: [{ id: "result-2", testLabel: "Test" }] }],
    }]) as Awaited<ReturnType<typeof labReportEndpoints.getLabReports>>);
    mount(<TraceabilityPage />, `/?lotId=${LOT_HDR}&direction=backward`);
    expect(await screen.findByText("MRL: 1 phiếu không đạt")).toBeTruthy();
    expect(screen.getByText("MRL: 1 phiếu cần xem đánh giá")).toBeTruthy();
    expect(screen.getByText("MRL cấp phiếu: đã đánh giá 1/2")).toBeTruthy();
    const reports = screen.getByText("Chi tiết phiếu Lab và MRL");
    const disclosure = reports.closest("details")!;
    expect(disclosure.open).toBe(false);
    expect(disclosure.textContent).toContain(reportNumber);
    fireEvent.click(reports);
    expect(trace).toHaveBeenCalledTimes(1);
  });

  it.each(["BAGGING", "MERGE", null])("WF04-06 only displays verified operations (%s)", (kind) => {
    const summary = buildContainerSourceSummary({
      loadedKg: "10", findings: [], graphLots: [],
      sourceContributions: [{
        sourceLotId: LOT_RAW, quantityKg: "10",
        provenance: { sourceRecordId: LOT_RAW, plotSeasonId: "ps-1" },
      }],
      locale: "vi",
    });
    const operations = kind ? [{ id: "op-1", kind }] : [];
    const shared = { summary, sprayDeclarationCount: 0, edges: [], operations, loadingEdges: [], actualContainers: [] };
    mount(<>
      <TraceMilestoneStrip {...shared} onOpenJourney={vi.fn()} />
      <TraceJourneySection
        {...shared} open onToggleOpen={vi.fn()} lots={[]} custodyEvents={[]} flowLayout={null}
        facilityNames={new Map()} locationNames={new Map()} names={new Map()}
      />
    </>);
    expect(screen.getByRole("heading", { name: "Canh tác" })).toBeTruthy();
    expect(screen.queryByText("Canh tác & Phun thuốc")).toBeNull();
    expect(screen.queryByText("Phối trộn")).toBeNull();
    expect(screen.queryByText("Duyệt phương án")).toBeNull();
    if (kind) {
      expect(screen.getByRole("heading", { name: kind === "BAGGING" ? "Đóng bao" : "Gộp lô" })).toBeTruthy();
      expect(screen.getAllByText("Nhân viên nhà máy").length).toBeGreaterThan(0);
    } else {
      expect(screen.queryByText("Đóng bao")).toBeNull();
      expect(screen.queryByText("Gộp lô")).toBeNull();
    }
  });

  it.each(["planned", "loaded", "both", "partial"] as const)("WF04-04 presents planned and actual loading independently (%s)", async (mode) => {
    signIn("CUSTOMER_MANAGER", ["trace.read.tenant", "export-orders.read"]);
    const traceSpy = vi.spyOn(ledgerEndpoints, "traceLot").mockResolvedValue(buildBaseTraceResponse({
      complete: mode !== "partial",
      actualContainers: mode === "loaded" || mode === "both" ? [{
        containerId: CONTAINER_ID, code: "CTN-001", status: "CLOSED",
        linkedLoadedKg: "10.000000", sourceLoadedKg: mode === "both" ? "5.000000" : null,
      }] : [],
      affectedPlans: mode === "planned" || mode === "both" ? [{
        proposalId: "proposal-1", planId: "plan-1", version: 2,
        containerId: CONTAINER_ID, containerCode: "CTN-001", status: "APPROVED", activeApproval: true,
      }] : [],
    }));
    mount(<TraceabilityPage />, `/?lotId=${LOT_HDR}&direction=forward`);
    const region = await screen.findByRole("region", { name: "Tóm tắt Truy xuất nhanh" });
    const result = within(region);
    const heading = result.queryByRole("heading", { name: "Container đã thực xếp bị ảnh hưởng" });
    if (mode === "loaded" || mode === "both") {
      expect(heading).toBeTruthy();
      expect(result.getByText("Đã đóng niêm")).toBeTruthy();
      expect(result.getByText("10 kg")).toBeTruthy();
      expect(result.queryByText("10.000000 kg")).toBeNull();
      expect(result.queryByText("5 kg") != null).toBe(mode === "both");
      const sourceHeading = result.getByRole("heading", { name: "Bảng nguồn đóng góp" });
      expect(heading!.compareDocumentPosition(sourceHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    } else {
      expect(heading).toBeNull();
      expect(result.getByText(mode === "partial" ? "Chưa đủ dữ liệu thực xếp" : "Chưa có thực xếp được xác nhận")).toBeTruthy();
    }
    if (mode === "planned" || mode === "both") {
      expect(result.getByText("Đã duyệt")).toBeTruthy();
      expect(result.queryByText(/Đang bảo lưu/)).toBeNull();
      expect(result.queryByText("Container đã có thực xếp") != null).toBe(mode === "both");
    }
    expect(traceSpy).toHaveBeenCalledTimes(1);
  });

  it("P0.3: paginates >10 containers and avoids raw market UUID", async () => {
    signIn("CUSTOMER_MANAGER", ["trace.read.tenant", "export-orders.read"]);
    const containers = Array.from({ length: 12 }, (_, i) => ({
      containerId: `ctn-${i + 1}`,
      code: `CTN-${i + 1}`,
      linkedLoadedKg: "10",
    }));
    vi.spyOn(ledgerEndpoints, "traceLot").mockResolvedValue(
      buildBaseTraceResponse({ actualContainers: containers }),
    );
    const getContainerSpy = vi
      .spyOn(exportEndpoints, "getContainer")
      .mockImplementation(async (cid) => ({
      id: cid,
      orderId: "ord-1",
      code: cid,
      companyId: "org-1",
      targetKg: "100",
      loadedKg: "10",
      remainingKg: "90",
      status: "LOADING",
      version: 1,
      facilityId: "fac-1",
      containerNumber: null,
      sealNumber: null,
      dossierAvailable: false,
      holds: [],
      loads: [],
      approval: null,
    }));
    vi.spyOn(exportEndpoints, "getOrder").mockResolvedValue({
      id: "ord-1",
      code: "EXP-2026-01",
      marketId: "99999999-9999-4999-8999-999999999999",
      commodityId: "c-1",
      requiredMassKg: "100",
      shippingFrom: "2026-12-01",
      shippingTo: "2026-12-30",
      status: "ACTIVE",
      version: 1,
    } as never);

    mount(<TraceabilityPage />, `/?lotId=${LOT_HDR}&direction=forward&view=current`);

    expect(await screen.findByText(/Đã đọc 10\/12 container/)).toBeTruthy();
    expect(screen.queryByText("99999999-9999-4999-8999-999999999999")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tải thêm" }));
    await waitFor(() => {
      expect(getContainerSpy).toHaveBeenCalledTimes(12);
    });
    expect(screen.queryByRole("button", { name: "Tải thêm" })).toBeNull();
  });

  it("P0.4: blocks CUSTOMER_EXPORT_OFFICER from ContainerTracePage without calling trace API", async () => {
    signIn("CUSTOMER_EXPORT_OFFICER", ["trace.read.tenant", "export-orders.read"]);
    const traceSpy = vi.spyOn(containerExecutionEndpoints, "trace");

    mount(<ContainerTracePage />, `/risk/container-trace?container=${CONTAINER_ID}`);

    expect(await screen.findByText("Giới hạn quyền truy xuất")).toBeTruthy();
    expect(traceSpy).not.toHaveBeenCalled();
  });

  it("P0.5: preserves lotId when switching direction immediately after selecting a lot", async () => {
    signIn("CUSTOMER_MANAGER", ["trace.read.tenant"]);
    const traceSpy = vi
      .spyOn(ledgerEndpoints, "traceLot")
      .mockResolvedValue(buildBaseTraceResponse());

    mount(<TraceabilityPage />, "/");

    const lotButton = await screen.findByRole("button", { name: /Truy vết HDR-001/ });
    const directionSelect = screen.getByLabelText("Hướng truy vết");
    fireEvent.click(lotButton);
    fireEvent.change(directionSelect, { target: { value: "backward" } });

    await waitFor(() => {
      expect(
        traceSpy.mock.calls.some(
          ([req]) => req.lotId === LOT_HDR && req.direction === "backward",
        ),
      ).toBe(true);
    });
  });

  it("P1 & P1.1: collapses >3 source groups and displays responsible role labels without leaking actor UUID", async () => {
    signIn("CUSTOMER_MANAGER", ["trace.read.tenant", "farms.read"]);
    const lots = [
      { id: "raw-1", code: "RAW-1", producedKg: "40", stage: "RAW_PADDY" },
      { id: "raw-2", code: "RAW-2", producedKg: "30", stage: "RAW_PADDY" },
      { id: "raw-3", code: "RAW-3", producedKg: "20", stage: "RAW_PADDY" },
      { id: "raw-4", code: "RAW-4", producedKg: "10", stage: "RAW_PADDY" },
    ];
    const summary = buildContainerSourceSummary({
      loadedKg: "100",
      findings: [],
      graphLots: lots,
      sourceContributions: lots.map((l, i) => ({
        sourceLotId: l.id,
        quantityKg: l.producedKg,
        provenance: {
          sourceRecordId: l.id,
          plotSeasonId: `ps-${i + 1}`,
          currentReferenceLabels: {
            farmerName: `Nông hộ ${i + 1}`,
            plotCode: `PLT-0${i + 1}`,
            seasonName: "Đông Xuân 2026",
          },
        },
      })),
      locale: "vi",
    });

    mount(<TraceSourceTable summary={summary} complete />);
    expect(screen.getByText("Nông hộ 1")).toBeTruthy();
    expect(screen.queryByText("Nông hộ 4")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Xem tất cả 4 nhóm nguồn" }));
    expect(screen.getByText("Nông hộ 4")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Thu gọn" }));
    expect(screen.queryByText("Nông hộ 4")).toBeNull();
    cleanup();

    // P1.1 role label in TraceJourneySection without leaking UUID actorId
    mount(
      <TraceJourneySection
        open
        onToggleOpen={vi.fn()}
        summary={summary}
        sprayDeclarationCount={0}
        lots={[{ id: "hdr", code: "HDR", stage: "HEAD_RICE", producedKg: "100" }]}
        edges={[
          {
            inputLotId: "raw-1",
            outputLotId: "hdr",
            operationId: "op-m",
            relationType: "MILLING",
            inputConsumedKg: "100",
            outputProducedKg: "100",
          },
        ]}
        operations={[
          {
            id: "op-m",
            kind: "MILLING",
            actorId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
            occurredAt: "2026-12-20T08:00:00Z",
          },
        ]}
        custodyEvents={[]}
        loadingEdges={[]}
        actualContainers={[]}
        dossier={{ id: "dos-1" } as never}
        flowLayout={null}
        facilityNames={new Map()}
        locationNames={new Map()}
        names={new Map([["raw-1", "RAW-1"], ["hdr", "HDR"]])}
      />,
    );
    expect(screen.getAllByText(/Nhân viên nhà máy/).length).toBeGreaterThan(0);
    expect(screen.queryByText("aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee")).toBeNull();
    expect(getLedgerEventRoleLabel("MILLING", "vi")).toBe("Nhân viên nhà máy");
    cleanup();

    // P1.1 role label in WF02 StockLotDetailModal LotHistorySection
    vi.spyOn(ledgerEndpoints, "getLookups").mockResolvedValue({
      facilities: [],
      locations: [],
      owners: [],
      commodities: [],
    });
    vi.spyOn(ledgerEndpoints, "getLot").mockResolvedValue({
      id: "lot-wf02",
      code: "HDR-WF02",
      stage: "HEAD_RICE",
      productIdentity: "HEAD_RICE",
      ownerId: "org-1",
      commodityId: "c-1",
      positions: [],
      restrictions: [],
      history: {
        items: [
          {
            id: "ev-1",
            postingId: "pos-1",
            kind: "MILLING",
            occurredAt: "2026-12-20T08:00:00Z",
            actorId: "actor-uuid",
            operationId: "op-1",
            lotId: "lot-wf02",
            locationId: null,
            ownerId: "org-1",
            ownerName: "Owner",
            quantityKg: "100",
            reversesPostingId: null,
            details: {},
          },
        ],
        page: 1,
        pageSize: 10,
        totalCount: 1,
        hasMore: false,
      },
    });
    mount(<StockLotDetailModal lotId="lot-wf02" onClose={vi.fn()} />);
    expect(await screen.findByText("Nhân viên nhà máy")).toBeTruthy();
  });
});
