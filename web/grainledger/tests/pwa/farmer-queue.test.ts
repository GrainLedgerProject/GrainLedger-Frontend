import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/client";
import { procurementEndpoints, type RegisterFarmerRequest } from "@/api/procurement";
import { useAuthStore } from "@/app/store/authStore";
import {
  getQueuedFarmers,
  queueFarmer,
  removeQueuedFarmer,
  syncQueuedFarmers,
} from "@/features/field/offline/farmerQueue";
import { STORES, withStore } from "@/pwa/db";

const request: RegisterFarmerRequest = {
  deviceId: "test",
  clientOperationId: "farmer-operation",
  capturedAt: "2026-12-28T10:00:00Z",
  payloadSchemaVersion: 2,
  payload: { entityId: "farmer-id", code: null, name: "Offline farmer", contact: null },
};

function signIn(organizationId = "org-a", id = "user-a") {
  useAuthStore.setState({
    isAuthenticated: true,
    user: {
      id, organizationId, isActive: true,
      email: "farms@example.test", displayName: "Purchaser",
      role: "CUSTOMER_PROCUREMENT_OFFICER", permissions: ["farms.write"],
    },
  });
}

beforeEach(async () => {
  signIn();
  await withStore(STORES.FARMER_QUEUE, "readwrite", (store) => store.clear());
});

afterEach(() => {
  vi.restoreAllMocks();
  useAuthStore.setState({ user: null, isAuthenticated: false });
});

describe("offline farmer queue", () => {
  it("deduplicates the original command and isolates the account and organization", async () => {
    await Promise.all([queueFarmer(request), queueFarmer(request)]);
    const [record] = await getQueuedFarmers();
    expect(await getQueuedFarmers()).toEqual([expect.objectContaining({ request })]);
    signIn("org-b");
    expect(await getQueuedFarmers()).toEqual([]);
    signIn("org-a", "another-user");
    expect(await getQueuedFarmers()).toEqual([]);
    await removeQueuedFarmer(record.id);
    signIn();
    expect(await getQueuedFarmers()).toEqual([record]);
  });

  it("keeps the command offline and uses the same payload in a single reconnect batch", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const send = vi.spyOn(procurementEndpoints, "createFarmer")
      .mockResolvedValue({ id: "farmer-id", code: "FRM-01", name: "Offline farmer", contact: null, createdAt: request.capturedAt });
    await queueFarmer(request);
    expect(await syncQueuedFarmers()).toEqual({ synced: 0, failed: 0 });
    expect(send).not.toHaveBeenCalled();
    online.mockReturnValue(true);
    const sync = syncQueuedFarmers();
    expect(syncQueuedFarmers()).toBe(sync);
    expect(await sync).toEqual({ synced: 1, failed: 0 });
    expect(send).toHaveBeenCalledExactlyOnceWith(request);
    expect(await getQueuedFarmers()).toEqual([]);
  });

  it("keeps a rejected registration and exposes the server error for manual resolution", async () => {
    vi.spyOn(procurementEndpoints, "createFarmer").mockRejectedValue(new ApiError(409, "Farmer already registered"));
    await queueFarmer(request);
    expect(await syncQueuedFarmers()).toEqual({ synced: 0, failed: 1 });
    const [record] = await getQueuedFarmers();
    expect(record).toMatchObject({ request, attempts: 1, lastError: "Farmer already registered" });
    await removeQueuedFarmer(record.id);
    expect(await getQueuedFarmers()).toEqual([]);
  });
});
