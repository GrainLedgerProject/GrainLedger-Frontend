import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RegisterProcurementRequest } from "@/api/procurement";
import { procurementEndpoints } from "@/api/procurement";
import { cropCalendarEndpoints, preharvestEndpoints } from "@/api/captureExtended";
import { ApiError } from "@/api/client";
import { STORES, withStore } from "@/pwa/db";
import { useAuthStore, type UserProfile } from "@/app/store/authStore";
import {
  completeQueuedProcurementScreening,
  getQueuedProcurementCount,
  getQueuedProcurements,
  queueProcurement,
  syncQueuedProcurements,
} from "@/features/field/offline/procurementQueue";

vi.mock("@/api/procurement", () => ({
  procurementEndpoints: { registerProcurement: vi.fn() },
}));

function request(id: string): RegisterProcurementRequest {
  return {
    deviceId: "web-test",
    clientOperationId: id,
    capturedAt: "2026-11-09T08:00:00.000Z",
    payloadSchemaVersion: 2,
    payload: {
      entityId: `entity-${id}`,
      farmerId: "farmer-1",
      collectionSiteId: "site-1",
      receivingLocationId: "location-1",
      commodityId: "commodity-1",
      receivedAt: "2026-11-09T08:00:00.000Z",
      items: [{ itemId: `item-${id}`, lineNo: 1, plotSeasonId: "season-1", measuredValue: "100.000", measuredUnit: "kg", moisturePercent: "20", lotId: "lot-1", sourceLotId: "source-1" }],
    },
  };
}

beforeEach(async () => {
  vi.restoreAllMocks();
  useAuthStore.setState({
    user: { id: "user-a", email: "a@example.com", displayName: "A", role: "CUSTOMER_PROCUREMENT_OFFICER", organizationId: "org-a", isActive: true, permissions: [] },
    isAuthenticated: true,
  });
  await withStore(STORES.PROCUREMENT_QUEUE, "readwrite", (store) => store.clear());
  Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
  vi.mocked(procurementEndpoints.registerProcurement).mockReset().mockResolvedValue({ id: "confirmed-receipt" } as never);
});

function mockScreening(required: boolean, reportedDate?: string) {
  const policy = vi.spyOn(preharvestEndpoints, "getPolicy").mockResolvedValue({
    requireReviewForProcurement: required, version: 1,
  });
  const calendar = vi.spyOn(cropCalendarEndpoints, "getPlotSeasonCalendar").mockResolvedValue({
    plotSeasonId: "season-1", plotCode: "PLOT-1", seasonName: "Vụ 1",
    farmerCode: "FARMER-1", companyId: "org-a", status: "ACTIVE",
    canRecordFarmerDates: false, canPlanProcurement: true, events: [], warnings: [],
    milestones: reportedDate ? [{
      kind: "HARVEST_REPORTED", date: reportedDate, revision: 1,
      recordedAt: "2026-11-09T01:00:00Z", recordedBy: "farmer",
    }] : [],
  });
  return { policy, calendar };
}

describe("Hàng đợi thu mua ngoại tuyến", () => {
  it("holds an offline receipt for screening and sends the completed command with the same measured data", async () => {
    mockScreening(true, "2026-11-08");
    const original = request("offline-screening");
    await queueProcurement(original, true);
    expect(await syncQueuedProcurements()).toEqual({ synced: 0, failed: 1 });
    expect(procurementEndpoints.registerProcurement).not.toHaveBeenCalled();
    const [draft] = await getQueuedProcurements();
    expect(draft.screeningState).toBe("needs-completion");
    expect(await syncQueuedProcurements()).toEqual({ synced: 0, failed: 0 });
    expect(procurementEndpoints.registerProcurement).not.toHaveBeenCalled();
    await completeQueuedProcurementScreening(draft, [{
      itemId: "item-offline-screening", harvestedOn: "2026-11-08", preharvestReviewId: "review-1",
    }]);
    const [completed] = await getQueuedProcurements();
    expect(completed.request.clientOperationId).not.toBe(original.clientOperationId);
    expect(completed.capturedAt).toBe(original.capturedAt);
    expect(completed.request.capturedAt > original.capturedAt).toBe(true);
    expect(completed.request.payload).toEqual({
      ...original.payload,
      items: [{
        ...original.payload?.items?.[0], harvestedOn: "2026-11-08", preharvestReviewId: "review-1",
      }],
    });
    vi.mocked(procurementEndpoints.registerProcurement).mockResolvedValueOnce({ id: "confirmed-receipt" } as never);
    expect(await syncQueuedProcurements()).toEqual({ synced: 1, failed: 0 });
    expect(procurementEndpoints.registerProcurement).toHaveBeenCalledWith(completed.request);
  });

  it("sends the different harvest date with its saved review and returns a stale response to completion", async () => {
    mockScreening(false, "2026-11-08");
    const original = request("offline-confirmed");
    const line = original.payload!.items![0];
    line.harvestedOn = "2026-11-09";
    await queueProcurement(original, true);
    expect(await syncQueuedProcurements()).toEqual({ synced: 0, failed: 1 });
    expect(procurementEndpoints.registerProcurement).not.toHaveBeenCalled();

    const [draft] = await getQueuedProcurements();
    await completeQueuedProcurementScreening(draft, [{
      itemId: line.itemId, harvestedOn: "2026-11-09", preharvestReviewId: "review-actual",
    }]);
    const [completed] = await getQueuedProcurements();
    vi.mocked(procurementEndpoints.registerProcurement).mockRejectedValueOnce(
      new ApiError(409, "Spray history changed", { code: "PREHARVEST_REVIEW_STALE" }),
    );
    expect(await syncQueuedProcurements()).toEqual({ synced: 0, failed: 1 });
    expect(procurementEndpoints.registerProcurement).toHaveBeenCalledWith(completed.request);
    expect((await getQueuedProcurements())[0]).toMatchObject({
      screeningState: "needs-completion",
      lastError: expect.stringContaining("Kết quả sàng lọc đã hết hiệu lực"),
    });
  });

  it("replays the same request after a lost response without running preflight again", async () => {
    const { policy, calendar } = mockScreening(false);
    const original = request("lost-after-screening");
    await queueProcurement(original, true);
    vi.mocked(procurementEndpoints.registerProcurement).mockRejectedValueOnce(new ApiError(0, "Response lost"));
    expect(await syncQueuedProcurements()).toEqual({ synced: 0, failed: 1 });
    const [pending] = await getQueuedProcurements();
    await expect(completeQueuedProcurementScreening(pending, [])).rejects.toThrow(/không còn chờ bổ sung/);
    vi.mocked(procurementEndpoints.registerProcurement).mockResolvedValueOnce({} as never);
    expect(await syncQueuedProcurements()).toEqual({ synced: 0, failed: 1 });
    vi.mocked(procurementEndpoints.registerProcurement).mockResolvedValueOnce({ id: "confirmed-receipt" } as never);
    expect(await syncQueuedProcurements()).toEqual({ synced: 1, failed: 0 });
    expect(policy).toHaveBeenCalledTimes(1);
    expect(calendar).toHaveBeenCalledTimes(1);
    expect(procurementEndpoints.registerProcurement).toHaveBeenNthCalledWith(1, original);
    expect(procurementEndpoints.registerProcurement).toHaveBeenNthCalledWith(2, original);
    expect(procurementEndpoints.registerProcurement).toHaveBeenNthCalledWith(3, original);
  });

  it("marks a legacy receipt for completion after a definitive backend harvest rejection", async () => {
    await queueProcurement(request("legacy-screening"));
    vi.mocked(procurementEndpoints.registerProcurement).mockRejectedValueOnce(
      new ApiError(409, "Harvest mismatch", { code: "FARMER_HARVEST_DATE_DIFFERS" }),
    );
    expect(await syncQueuedProcurements()).toEqual({ synced: 0, failed: 1 });
    expect((await getQueuedProcurements())[0]).toMatchObject({
      screeningState: "needs-completion", lastError: expect.stringContaining("Harvest mismatch"),
    });
    expect(await syncQueuedProcurements()).toEqual({ synced: 0, failed: 0 });
    expect(procurementEndpoints.registerProcurement).toHaveBeenCalledTimes(1);
  });
  it("replays a previously persisted receipt only for its original organization", async () => {
    const originalUser = useAuthStore.getState().user!;
    const ownerKey = (originalUser.organizationId ?? "none") + ":" + originalUser.id;
    const payload = request("before-upgrade");
    const record = { id: ownerKey + ":" + payload.clientOperationId, ownerKey,
      request: payload, capturedAt: payload.capturedAt, attempts: 1 };
    await withStore(STORES.PROCUREMENT_QUEUE, "readwrite", store => store.put(record));
    useAuthStore.setState({ user: { ...originalUser, organizationId: "another-company" } });
    expect(await getQueuedProcurements()).toEqual([]);
    expect(await syncQueuedProcurements()).toEqual({ synced: 0, failed: 0 });
    useAuthStore.setState({ user: originalUser });
    expect(await getQueuedProcurements()).toEqual([record]);
    await syncQueuedProcurements();
    expect(procurementEndpoints.registerProcurement).toHaveBeenCalledWith(payload);
  });

  it("shares concurrent manual and automatic sync calls", async () => {
    await queueProcurement(request("concurrent"));
    let release!: () => void;
    vi.mocked(procurementEndpoints.registerProcurement).mockImplementationOnce(
      () => new Promise((resolve) => { release = () => resolve({ id: "confirmed-receipt" } as never); }),
    );
    const first = syncQueuedProcurements();
    const second = syncQueuedProcurements();
    expect(first).toBe(second);
    await vi.waitFor(() => expect(procurementEndpoints.registerProcurement).toHaveBeenCalledTimes(1));
    release();
    expect(await first).toEqual({ synced: 1, failed: 0 });
    expect(await getQueuedProcurementCount()).toBe(0);
  });

  it("finishes the current receipt and stops when automatic sync is disabled", async () => {
    await queueProcurement(request("pause-1"));
    await queueProcurement(request("pause-2"));
    let enabled = true;
    vi.mocked(procurementEndpoints.registerProcurement).mockImplementationOnce(async () => {
      enabled = false;
      return { id: "confirmed-receipt" } as never;
    });
    expect(await syncQueuedProcurements(() => enabled)).toEqual({ synced: 1, failed: 0 });
    expect(procurementEndpoints.registerProcurement).toHaveBeenCalledTimes(1);
    expect(await getQueuedProcurementCount()).toBe(1);
  });

  it("stops sending the remaining receipts after losing the network", async () => {
    await queueProcurement(request("disconnect-1"));
    await queueProcurement(request("disconnect-2"));
    vi.mocked(procurementEndpoints.registerProcurement).mockImplementationOnce(async () => {
      Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
      return { id: "confirmed-receipt" } as never;
    });
    expect(await syncQueuedProcurements()).toEqual({ synced: 1, failed: 0 });
    expect(await getQueuedProcurementCount()).toBe(1);
  });
  it("lưu phiếu bằng clientOperationId và không tạo bản sao khi lưu lại", async () => {
    await queueProcurement(request("op-1"));
    await queueProcurement(request("op-1"));
    expect(await getQueuedProcurementCount()).toBe(1);
    expect((await getQueuedProcurements())[0].request.clientOperationId).toBe("op-1");
  });

  it("không gửi phiếu khi offline và giữ nguyên hàng đợi", async () => {
    await queueProcurement(request("op-2"));
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    expect(await syncQueuedProcurements()).toEqual({ synced: 0, failed: 0 });
    expect(procurementEndpoints.registerProcurement).not.toHaveBeenCalled();
    expect(await getQueuedProcurementCount()).toBe(1);
  });

  it("đồng bộ thành công và xóa phiếu đã gửi", async () => {
    const queued = request("op-3");
    await queueProcurement(queued);
    vi.mocked(procurementEndpoints.registerProcurement).mockResolvedValueOnce({ id: "confirmed-receipt" } as never);
    expect(await syncQueuedProcurements()).toEqual({ synced: 1, failed: 0 });
    expect(procurementEndpoints.registerProcurement).toHaveBeenCalledWith(queued);
    expect(await getQueuedProcurementCount()).toBe(0);
  });

  it("giữ phiếu lỗi để thử lại với cùng mã thao tác", async () => {
    const queued = request("op-4");
    await queueProcurement(queued);
    vi.mocked(procurementEndpoints.registerProcurement).mockRejectedValueOnce(new Error("Mất kết nối"));
    expect(await syncQueuedProcurements()).toEqual({ synced: 0, failed: 1 });
    expect((await getQueuedProcurements())[0]).toMatchObject({ request: { clientOperationId: "op-4" }, attempts: 1, lastError: "Mất kết nối" });
    vi.mocked(procurementEndpoints.registerProcurement).mockResolvedValueOnce({ id: "confirmed-receipt" } as never);
    expect(await syncQueuedProcurements()).toEqual({ synced: 1, failed: 0 });
    expect(procurementEndpoints.registerProcurement).toHaveBeenLastCalledWith(queued);
    expect(await getQueuedProcurementCount()).toBe(0);
  });

  it("tiếp tục đồng bộ phiếu tiếp theo khi một phiếu lỗi nhưng vẫn còn mạng", async () => {
    await queueProcurement(request("op-5"));
    await queueProcurement(request("op-6"));
    vi.mocked(procurementEndpoints.registerProcurement)
      .mockRejectedValueOnce(new Error("API từ chối phiếu"))
      .mockResolvedValueOnce({ id: "confirmed-receipt" } as never);
    expect(await syncQueuedProcurements()).toEqual({ synced: 1, failed: 1 });
    expect((await getQueuedProcurements()).map((item) => item.request.clientOperationId)).toEqual(["op-5"]);
  });

  it("keeps receipts isolated when another account signs in on the same device", async () => {
    await queueProcurement(request("shared-device"));
    const otherUser: UserProfile = { id: "user-b", email: "b@example.com", displayName: "B", role: "CUSTOMER_PROCUREMENT_OFFICER", organizationId: "org-b", isActive: true, permissions: [] };
    useAuthStore.setState({ user: otherUser, isAuthenticated: true });
    expect(await getQueuedProcurements()).toEqual([]);
    expect(await syncQueuedProcurements()).toEqual({ synced: 0, failed: 0 });
    expect(procurementEndpoints.registerProcurement).not.toHaveBeenCalled();
    await queueProcurement(request("shared-device"));
    expect(await getQueuedProcurementCount()).toBe(1);
  });
});
