import { useEffect } from "react";
import { useAuthStore } from "@/app/store/authStore";
import { currentOfflineOwnerKey, selectSessionOwner } from "@/app/store/sessionOwner";
import { useUiStore } from "@/app/store/uiStore";
import { logger } from "@/shared/utils/logger";
import { syncOfflineCache } from "./offlineCache";
import {
  isProcurementSyncing,
  onProcurementQueueChanged,
  syncQueuedProcurements,
} from "./procurementQueue";
import { isFarmerSyncing, onFarmerQueueChanged, syncQueuedFarmers } from "./farmerQueue";
import { getPendingFieldCount } from "./pendingFieldCount";

export function useProcurementSync() {
  const isOnline = useUiStore((state) => state.isOnline);
  const isBackendConnected = useUiStore((state) => state.isBackendConnected);
  const mode = useUiStore((state) => state.procurementSyncMode);
  const ownerKey = useAuthStore(selectSessionOwner);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const canWriteFarms = useAuthStore((state) => Boolean(state.user?.permissions.includes("farms.write")));
  const canPurchase = useAuthStore((state) =>
    state.user?.role === "CUSTOMER_PROCUREMENT_OFFICER" ||
    Boolean(state.user?.permissions.includes("purchases.write")),
  );

  useEffect(() => {
    let active = true;
    let countRequest = 0;
    const canSync = () =>
        active && Boolean(ownerKey) && currentOfflineOwnerKey() === ownerKey &&
        useUiStore.getState().isOnline &&
        useUiStore.getState().isBackendConnected &&
        useUiStore.getState().procurementSyncMode === "auto" &&
        useAuthStore.getState().isAuthenticated;
    const refreshCount = async () => {
      const request = ++countRequest;
      const count = await getPendingFieldCount();
      if (active && request === countRequest && currentOfflineOwnerKey() === ownerKey) {
        useUiStore.getState().setPendingOfflineCount(count);
      }
    };
    const schedule = (
      allowed: boolean,
      isSyncing: () => boolean,
      sync: typeof syncQueuedProcurements,
    ) => {
      let running = false;
      let requested = false;
      const canSend = () => allowed && canSync();
      return async () => {
        if (!canSend()) return;
        requested = true;
        if (running) return;
        running = true;
        try {
          // A capture added during a batch gets a subsequent pass.
          while (requested && canSend()) {
            requested = false;
            if (isSyncing()) await sync();
            if (!canSend()) break;
            await sync(canSend);
          }
        } catch (error) {
          logger.warn("Unable to synchronize queued field records:", error);
        } finally {
          running = false;
          await refreshCount();
        }
      };
    };
    const syncReceipts = schedule(canPurchase, isProcurementSyncing, syncQueuedProcurements);
    const syncFarmers = schedule(canWriteFarms, isFarmerSyncing, syncQueuedFarmers);
    const unsubscribeReceipts = onProcurementQueueChanged((reason) => {
      void refreshCount();
      if (reason === "queued") void syncReceipts();
    });
    const unsubscribeFarmers = onFarmerQueueChanged((reason) => {
      void refreshCount();
      if (reason === "queued") void syncFarmers();
    });
    void refreshCount();
    void syncReceipts();
    void syncFarmers();
    return () => {
      active = false;
      unsubscribeReceipts();
      unsubscribeFarmers();
    };
  }, [isOnline, isBackendConnected, mode, isAuthenticated, ownerKey, canWriteFarms, canPurchase]);

  useEffect(() => {
    const perms = useAuthStore.getState().user?.permissions ?? [];
    const canSyncField =
      perms.includes("purchases.write") ||
      perms.includes("farms.read") ||
      perms.includes("farms.write");
    if (isOnline && isBackendConnected && isAuthenticated && canSyncField) {
      void syncOfflineCache().catch((error) =>
        logger.warn("Unable to refresh offline cache:", error),
      );
    }
  }, [isOnline, isBackendConnected, isAuthenticated, ownerKey]);
}
