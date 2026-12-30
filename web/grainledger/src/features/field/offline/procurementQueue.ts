import { procurementEndpoints, type RegisterProcurementRequest } from "@/api/procurement";
import { useAuthStore } from "@/app/store/authStore";
import { STORES, withStore } from "@/pwa/db";
import { currentOfflineOwnerKey } from "@/app/store/sessionOwner";
import { preharvestEndpoints } from "@/api/captureExtended";
import { ApiError } from "@/api/client";
import { isProcurementHarvestRejection, loadReportedHarvestDates, procurementHarvestIssue, procurementScreeningRetryMessage } from "../model/procurementHarvest";

const STORE_NAME = STORES.PROCUREMENT_QUEUE;
const QUEUE_CHANGED = "grainledger:procurement-queue-changed";
const SYNC_CHANGED = "grainledger:procurement-sync-changed";
type QueueChangeReason = "queued" | "synced" | "removed";
let syncPromise: Promise<{ synced: number; failed: number }> | null = null;

export const isProcurementSyncing = () => syncPromise !== null;

export function onProcurementSyncStateChanged(listener: () => void) {
  window.addEventListener(SYNC_CHANGED, listener);
  return () => window.removeEventListener(SYNC_CHANGED, listener);
}

export interface QueuedProcurement {
  id: string;
  ownerKey: string;
  request: RegisterProcurementRequest;
  capturedAt: string;
  attempts: number;
  lastError?: string;
  lastErrorCode?: string;
  screeningState?: "unchecked" | "needs-completion";
}

function notifyQueueChanged(reason: QueueChangeReason) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(QUEUE_CHANGED, { detail: reason }));
  }
}

export function onProcurementQueueChanged(listener: (reason: QueueChangeReason) => void) {
  if (typeof window === "undefined") return () => {};
  const handleChange = (event: Event) => listener((event as CustomEvent<QueueChangeReason>).detail);
  window.addEventListener(QUEUE_CHANGED, handleChange);
  return () => window.removeEventListener(QUEUE_CHANGED, handleChange);
}

export async function getQueuedProcurements(): Promise<QueuedProcurement[]> {
  const ownerKey = currentOfflineOwnerKey();
  if (!ownerKey) return [];
  try {
    const records = await withStore<QueuedProcurement[]>(STORE_NAME, "readonly", (store) => store.getAll());
    if (currentOfflineOwnerKey() !== ownerKey) return [];
    return (records || []).filter((record) => record.ownerKey === ownerKey)
      .sort((a, b) => a.capturedAt.localeCompare(b.capturedAt));
  } catch {
    return [];
  }
}

export async function getQueuedProcurementCount(): Promise<number> {
  return (await getQueuedProcurements()).length;
}

export async function getUnassignedProcurementCount(): Promise<number> {
  try {
    const records = await withStore<QueuedProcurement[]>(STORE_NAME, "readonly", (store) => store.getAll());
    return (records || []).filter((record) => !record.ownerKey).length;
  } catch { return 0; }
}

export async function queueProcurement(request: RegisterProcurementRequest, needsScreeningCheck = false): Promise<QueuedProcurement> {
  const ownerKey = currentOfflineOwnerKey();
  if (!ownerKey || !useAuthStore.getState().isAuthenticated) {
    throw new Error("Cần đăng nhập trước khi lưu phiếu ngoại tuyến.");
  }
  const record: QueuedProcurement = {
    id: `${ownerKey}:${request.clientOperationId}`,
    ownerKey,
    request,
    capturedAt: request.capturedAt,
    attempts: 0,
    ...(needsScreeningCheck && { screeningState: "unchecked" }),
  };
  await withStore(STORE_NAME, "readwrite", (store) => store.put(record));
  notifyQueueChanged("queued");
  return record;
}

async function updateRecord(record: QueuedProcurement, replacement: QueuedProcurement | null) {
  let updated = false;
  await withStore(STORE_NAME, "readwrite", (store) => {
    const read = store.get(record.id);
    read.addEventListener("success", () => {
      const current: QueuedProcurement | undefined = read.result;
      if (!current || current.ownerKey !== record.ownerKey ||
          current.request.clientOperationId !== record.request.clientOperationId) return;
      if (replacement && (current.screeningState !== record.screeningState || current.attempts !== record.attempts)) return;
      if (replacement) store.put(replacement);
      else store.delete(record.id);
      updated = true;
    });
    return read;
  });
  return updated;
}

export async function completeQueuedProcurementScreening(
  record: QueuedProcurement,
  corrections: ReadonlyArray<{ itemId: string; harvestedOn: string; preharvestReviewId: string }>,
): Promise<void> {
  const { payload } = record.request;
  if (record.ownerKey !== currentOfflineOwnerKey() || !useAuthStore.getState().isAuthenticated ||
      record.screeningState !== "needs-completion" || !payload?.items?.length) {
    throw new Error("Phiếu này không còn chờ bổ sung thông tin.");
  }
  const byItem = new Map(corrections.map((entry) => [entry.itemId, entry]));
  if (byItem.size !== payload.items.length || payload.items.some((line) => !byItem.has(line.itemId))) {
    throw new Error("Cần giữ nguyên tất cả các dòng cân của phiếu.");
  }
  const items = payload.items.map((line) => {
    const correction = byItem.get(line.itemId)!;
    return {
      ...line,
      harvestedOn: correction.harvestedOn || null,
      preharvestReviewId: correction.preharvestReviewId || null,
    };
  });
  const replacement: QueuedProcurement = {
    ...record,
    request: {
      ...record.request,
      // A corrected, unsubmitted or definitively rejected receipt is a new command.
      clientOperationId: crypto.randomUUID(),
      capturedAt: new Date().toISOString(),
      payload: { ...payload, items },
    },
    attempts: 0,
    lastError: undefined,
    lastErrorCode: undefined,
    screeningState: "unchecked",
  };
  if (!await updateRecord(record, replacement)) {
    throw new Error("Phiếu đã thay đổi. Hãy mở lại để bổ sung.");
  }
  notifyQueueChanged("queued");
}

export async function removeQueuedProcurement(id: string): Promise<void> {
  await withStore(STORE_NAME, "readwrite", (store) => store.delete(id));
  notifyQueueChanged("removed");
}

// Manual and automatic triggers share one batch and preserve clientOperationId.
export function syncQueuedProcurements(
  shouldContinue: () => boolean = () => true,
): Promise<{ synced: number; failed: number }> {
  if (syncPromise) return syncPromise;
  syncPromise = runSync(shouldContinue).finally(() => {
    syncPromise = null;
    window.dispatchEvent(new Event(SYNC_CHANGED));
  });
  window.dispatchEvent(new Event(SYNC_CHANGED));
  return syncPromise;
}

async function runSync(shouldContinue: () => boolean): Promise<{ synced: number; failed: number }> {
  const ownerKey = currentOfflineOwnerKey();
  if (!ownerKey || !useAuthStore.getState().isAuthenticated) return { synced: 0, failed: 0 };
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { synced: 0, failed: 0 };
  }

  const records = await getQueuedProcurements();
  let synced = 0;
  let failed = 0;
  let policy: ReturnType<typeof preharvestEndpoints.getPolicy> | undefined;

  const canContinue = () => shouldContinue() && currentOfflineOwnerKey() === ownerKey &&
    useAuthStore.getState().isAuthenticated &&
    (typeof navigator === "undefined" || navigator.onLine);

  for (let record of records) {
    if (!canContinue()) break;
    if (record.screeningState === "needs-completion") continue;
    let sent = false;
    try {
      const payload = record.request.payload;
      if (record.screeningState === "unchecked" && payload?.items?.length) {
        const [rules, dates] = await Promise.all([
          policy ??= preharvestEndpoints.getPolicy(),
          loadReportedHarvestDates([...new Set(payload.items.map((line) => line.plotSeasonId))]),
        ]);
        if (!canContinue()) break;
        const issue = payload.items
          .map((line) => procurementHarvestIssue(line, dates[line.plotSeasonId], rules.requireReviewForProcurement, payload.receivedAt))
          .find(Boolean);
        if (issue) {
          await updateRecord(record, { ...record, screeningState: "needs-completion", lastError: issue });
          failed += 1;
          continue;
        }
        // Persist eligibility before dispatch, so a lost response can be replayed unchanged.
        const ready = { ...record, screeningState: undefined, lastError: undefined, lastErrorCode: undefined };
        if (!await updateRecord(record, ready)) continue;
        record = ready;
        if (!canContinue()) break;
      }
      // clientOperationId is retained from capture to make retries idempotent server-side.
      sent = true;
      const accepted = await procurementEndpoints.registerProcurement(record.request);
      if (!accepted?.id) throw new ApiError(502, "Chưa nhận được xác nhận ghi phiếu từ máy chủ.");
      await updateRecord(record, null);
      synced += 1;
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Không thể đồng bộ bản ghi.";
      const retryMessage = procurementScreeningRetryMessage(error);
      await updateRecord(record, {
        ...record,
        attempts: record.attempts + 1,
        lastErrorCode: error instanceof ApiError ? error.problem?.code : undefined,
        lastError: retryMessage ? `${retryMessage} ${detail}` : detail,
        screeningState: sent && isProcurementHarvestRejection(error) ? "needs-completion" : record.screeningState,
      });
      failed += 1;
      // Stop early if connection drops during sync
      if (typeof navigator !== "undefined" && !navigator.onLine) break;
    }
  }

  notifyQueueChanged("synced");
  return { synced, failed };
}
