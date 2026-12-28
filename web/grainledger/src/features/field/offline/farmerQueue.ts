import { ApiError } from "@/api/client";
import { procurementEndpoints, type RegisterFarmerRequest } from "@/api/procurement";
import { useAuthStore } from "@/app/store/authStore";
import { currentOfflineOwnerKey } from "@/app/store/sessionOwner";
import { STORES, withStore } from "@/pwa/db";

const QUEUE_CHANGED = "grainledger:farmer-queue-changed";
const SYNC_CHANGED = "grainledger:farmer-sync-changed";
type QueueChange = "queued" | "changed" | "synced";
type SyncResult = { synced: number; failed: number };
let syncPromise: Promise<SyncResult> | null = null;

export interface QueuedFarmer {
  id: string;
  ownerKey: string;
  request: RegisterFarmerRequest;
  capturedAt: string;
  attempts: number;
  lastError?: string;
}

export const isFarmerSyncing = () => syncPromise !== null;

export function onFarmerSyncStateChanged(listener: () => void) {
  window.addEventListener(SYNC_CHANGED, listener);
  return () => window.removeEventListener(SYNC_CHANGED, listener);
}

export function onFarmerQueueChanged(listener: (reason: QueueChange) => void) {
  const handleChange = (event: Event) => listener((event as CustomEvent<QueueChange>).detail);
  window.addEventListener(QUEUE_CHANGED, handleChange);
  return () => window.removeEventListener(QUEUE_CHANGED, handleChange);
}

function notifyQueueChanged(reason: QueueChange) {
  window.dispatchEvent(new CustomEvent(QUEUE_CHANGED, { detail: reason }));
}

function canWriteFarmers() {
  const { isAuthenticated, user } = useAuthStore.getState();
  return isAuthenticated && Boolean(user?.permissions.includes("farms.write"));
}

export function browserIsOnline() {
  return typeof navigator === "undefined" || navigator.onLine;
}

export function farmerRegistrationWasRejected(error: unknown) {
  return error instanceof ApiError && error.status >= 400 && error.status < 500 &&
    ![408, 425, 429].includes(error.status);
}

export async function getQueuedFarmers(): Promise<QueuedFarmer[]> {
  const ownerKey = currentOfflineOwnerKey();
  if (!ownerKey || !useAuthStore.getState().isAuthenticated) return [];
  try {
    const records = await withStore<QueuedFarmer[]>(STORES.FARMER_QUEUE, "readonly", (store) => store.getAll());
    if (currentOfflineOwnerKey() !== ownerKey || !useAuthStore.getState().isAuthenticated) return [];
    return records.filter((record) => record.ownerKey === ownerKey)
      .sort((a, b) => a.capturedAt.localeCompare(b.capturedAt));
  } catch {
    return [];
  }
}

export async function getQueuedFarmerCount() {
  return (await getQueuedFarmers()).length;
}

export async function queueFarmer(request: RegisterFarmerRequest, ownerKey = currentOfflineOwnerKey()) {
  if (!ownerKey || currentOfflineOwnerKey() !== ownerKey || !canWriteFarmers()) {
    throw new Error("Cần đăng nhập bằng tài khoản có quyền đăng ký nông hộ.");
  }
  const record: QueuedFarmer = {
    id: `${ownerKey}:${request.clientOperationId}`,
    ownerKey,
    request,
    capturedAt: request.capturedAt,
    attempts: 0,
  };
  await withStore(STORES.FARMER_QUEUE, "readwrite", (store) => {
    const existing = store.get(record.id);
    existing.addEventListener("success", () => {
      if (!existing.result) store.add(record);
    });
    return existing;
  });
  notifyQueueChanged("queued");
}

async function changeRecord(id: string, ownerKey: string, replacement?: QueuedFarmer) {
  await withStore(STORES.FARMER_QUEUE, "readwrite", (store) => {
    const existing = store.get(id);
    existing.addEventListener("success", () => {
      if (existing.result?.ownerKey !== ownerKey) return;
      if (replacement) store.put(replacement);
      else store.delete(id);
    });
    return existing;
  });
}

export async function removeQueuedFarmer(id: string) {
  const ownerKey = currentOfflineOwnerKey();
  if (!ownerKey || !canWriteFarmers() || isFarmerSyncing()) return;
  await changeRecord(id, ownerKey);
  notifyQueueChanged("changed");
}

export function syncQueuedFarmers(shouldContinue: () => boolean = () => true, recordId?: string): Promise<SyncResult> {
  if (syncPromise) return syncPromise;
  syncPromise = runSync(shouldContinue, recordId).finally(() => {
    syncPromise = null;
    window.dispatchEvent(new Event(SYNC_CHANGED));
  });
  window.dispatchEvent(new Event(SYNC_CHANGED));
  return syncPromise;
}

async function runSync(shouldContinue: () => boolean, recordId?: string): Promise<SyncResult> {
  const ownerKey = currentOfflineOwnerKey();
  let synced = 0;
  let failed = 0;
  if (!ownerKey || !canWriteFarmers() || !browserIsOnline()) return { synced, failed };
  for (const record of await getQueuedFarmers()) {
    if (recordId && record.id !== recordId) continue;
    if (!shouldContinue() || !browserIsOnline() || !canWriteFarmers() ||
        currentOfflineOwnerKey() !== ownerKey) break;
    try {
      const farmer = await procurementEndpoints.createFarmer(record.request);
      if (!farmer?.id) throw new ApiError(502, "Máy chủ chưa xác nhận đăng ký nông hộ.");
      await changeRecord(record.id, ownerKey);
      synced++;
    } catch (error) {
      await changeRecord(record.id, ownerKey, {
        ...record,
        attempts: record.attempts + 1,
        lastError: error instanceof Error ? error.message : "Không thể đồng bộ nông hộ.",
      });
      failed++;
      // A failed connection should not consume an attempt for every record.
      if (!farmerRegistrationWasRejected(error)) break;
    }
  }
  if (synced || failed) notifyQueueChanged(synced ? "synced" : "changed");
  return { synced, failed };
}
