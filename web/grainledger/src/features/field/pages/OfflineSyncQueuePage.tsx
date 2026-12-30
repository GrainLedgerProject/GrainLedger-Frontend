import { useAuthStore } from "@/app/store/authStore";
import { confirmAction } from "@/app/store/feedbackStore";
import { currentOfflineOwnerKey, selectSessionOwner } from "@/app/store/sessionOwner";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import {
  getQueuedFarmers,
  isFarmerSyncing,
  onFarmerQueueChanged,
  onFarmerSyncStateChanged,
  removeQueuedFarmer,
  syncQueuedFarmers,
  type QueuedFarmer,
} from "../offline/farmerQueue";
import { useUiStore } from "@/app/store/uiStore";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { QueuedProcurementScreeningDialog } from "../components/QueuedProcurementScreeningDialog";
import {
  getQueuedProcurements,
  getUnassignedProcurementCount,
  isProcurementSyncing,
  onProcurementQueueChanged,
  onProcurementSyncStateChanged,
  removeQueuedProcurement,
  syncQueuedProcurements,
  type QueuedProcurement,
} from "@/features/field/offline/procurementQueue";
import {
  ArrowsClockwise,
  CheckCircle,
  CloudCheck,
  CloudSlash,
  MapPin,
  Trash,
  UserPlus,
  WarningCircle,
} from "@phosphor-icons/react";
import React, {
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";

export function OfflineSyncQueuePage() {
  const owner = useAuthStore(selectSessionOwner);
  return <OfflineSyncQueue key={owner} />;
}

const OfflineSyncQueue: React.FC = () => {
  const text = useWorkflowText();
  const owner = useAuthStore(selectSessionOwner);
  const canWriteFarms = useAuthStore((state) => Boolean(state.user?.permissions.includes("farms.write")));
  const canPurchase = useAuthStore((state) => Boolean(state.user?.permissions.includes("purchases.write")));
  const {
    isOnline,
    procurementSyncMode,
    setProcurementSyncMode,
  } = useUiStore();
  const [records, setRecords] = useState<QueuedProcurement[]>([]);
  const [farmers, setFarmers] = useState<QueuedFarmer[]>([]);
  const [manualSync, setManualSync] = useState(false);
  const [unassignedCount, setUnassignedCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const receiptsSyncing = useSyncExternalStore(
    onProcurementSyncStateChanged,
    isProcurementSyncing,
  );
  const farmersSyncing = useSyncExternalStore(onFarmerSyncStateChanged, isFarmerSyncing);
  const isSyncing = manualSync || receiptsSyncing || farmersSyncing;
  const [summary, setSummary] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [hasFailures, setHasFailures] = useState(false);
  const [editing, setEditing] = useState<QueuedProcurement | null>(null);
  const sendableReceipts = canPurchase
    ? records.filter((record) => record.screeningState !== "needs-completion").length : 0;
  const sendable = sendableReceipts + (canWriteFarms ? farmers.length : 0);

  useEffect(() => {
    let active = true;
    let sequence = 0;
    async function refresh() {
      const request = ++sequence;
      const [queued, unassigned, queuedFarmers] = await Promise.all([
        getQueuedProcurements(),
        getUnassignedProcurementCount(),
        getQueuedFarmers(),
      ]);
      if (!active || request !== sequence) return;
      setRecords(queued);
      setUnassignedCount(unassigned);
      setFarmers(queuedFarmers);
      setIsLoading(false);
    }
    void refresh();
    const unsubscribeReceipts = onProcurementQueueChanged(() => void refresh());
    const unsubscribeFarmers = onFarmerQueueChanged(() => void refresh());
    return () => {
      active = false;
      unsubscribeReceipts();
      unsubscribeFarmers();
    };
  }, []);

  const synchronize = async (farmerId?: string) => {
    if (!isOnline || isSyncing || sendable === 0) return;
    setManualSync(true);
    setSummary(null);
    setSyncError(null);
    setHasFailures(false);
    try {
      const canSync = (permission: string) => {
        const session = useAuthStore.getState();
        const connection = useUiStore.getState();
        return connection.isOnline && connection.isBackendConnected &&
          currentOfflineOwnerKey() === owner && session.isAuthenticated &&
          Boolean(session.user?.permissions.includes(permission));
      };
      const farmerResult = canWriteFarms && farmers.length
        ? await syncQueuedFarmers(() => canSync("farms.write"), farmerId)
        : { synced: 0, failed: 0 };
      const receiptResult = !farmerId && sendableReceipts && canSync("purchases.write")
        ? await syncQueuedProcurements(() => canSync("purchases.write"))
        : { synced: 0, failed: 0 };
      const [remainingReceipts, remainingFarmers] = await Promise.all([
        getQueuedProcurements(), getQueuedFarmers(),
      ]);
      const remaining = remainingReceipts.length + remainingFarmers.length;
      setHasFailures(remaining > 0);
      setSummary(text(
        `Đã đồng bộ ${farmerResult.synced} nông hộ và ${receiptResult.synced} phiếu thu mua. Còn ${remaining} bản ghi trong hàng đợi.`,
        `Synced ${farmerResult.synced} farmer registrations and ${receiptResult.synced} purchase receipts. ${remaining} records remain in the queue.`,
      ));
    } catch (error) {
      setSyncError(error instanceof Error ? error.message : text(
        "Không thể đồng bộ. Dữ liệu vẫn được giữ lại để thử lại.",
        "Sync failed. The records are still available to retry.",
      ));
    } finally {
      setManualSync(false);
    }
  };

  const removeFarmer = async (record: QueuedFarmer) => {
    const confirmed = await confirmAction({
      title: text("Xóa hồ sơ khỏi hàng đợi?", "Remove registration from the queue?"),
      description: record.request.payload?.name ?? "",
      confirmLabel: text("Xóa hồ sơ", "Remove registration"),
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      await removeQueuedFarmer(record.id);
    } catch (error) {
      setSyncError(error instanceof Error ? error.message : text("Không thể xóa hồ sơ.", "Could not remove the registration."));
    }
  };

  return (
    <div className="mx-auto space-y-6 w-full max-w-7xl">
      <header className="border-b border-ink-tertiary/15 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p
            data-ui-detail="secondary"
            className="text-xs font-mono font-bold text-accent-primary uppercase tracking-wider"
          >
            Hiện trường · Offline Capable
          </p>
          <h1 className="text-2xl font-display font-bold tracking-tight text-ink-primary">
            {text("Hàng đợi đồng bộ", "Offline sync queue")}
          </h1>
          <p
            data-ui-detail="secondary"
            className="text-xs text-ink-secondary mt-1"
          >
            Các lần gửi lại cùng nội dung giữ nguyên mã thao tác. Phiếu cần xác minh
            ngày thu hoạch hoặc sàng lọc sẽ được giữ lại để bổ sung thông tin.
          </p>
        </div>
        <button
          type="button"
          disabled={!isOnline || isSyncing || sendable === 0}
          onClick={() => void synchronize()}
          aria-busy={isSyncing}
          className="inline-flex h-10 min-w-[156px] shrink-0 items-center justify-center gap-2 px-4 rounded-xl bg-accent-primary text-white font-semibold text-xs shadow-sm active:scale-[.98] transition-transform disabled:opacity-50"
        >
          <ArrowsClockwise
            size={16}
            aria-hidden="true"
            className={`shrink-0 ${isSyncing ? "animate-spin motion-reduce:animate-none" : ""}`}
          />
          <span aria-live="polite">
            {isSyncing
              ? "Đang đồng bộ"
              : `Đồng bộ${sendable ? ` (${sendable})` : ""}`}
          </span>
        </button>
      </header>
      <section className="p-4 sm:p-5 rounded-2xl border border-ink-tertiary/20 bg-surface-base shadow-xs flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p
            id="procurement-sync-mode-label"
            className="font-semibold text-sm text-ink-primary"
          >
            {text("Tự động đồng bộ", "Automatic sync")}
          </p>
          <p
            id="procurement-sync-mode-description"
            className="mt-1 text-xs text-ink-secondary"
          >
            Bật để tự gửi khi có kết nối; tắt để đồng bộ thủ công.
          </p>
        </div>
        <button
          type="button"
          id="procurement-sync-mode"
          role="switch"
          aria-checked={procurementSyncMode === "auto"}
          aria-labelledby="procurement-sync-mode-label"
          aria-describedby="procurement-sync-mode-description"
          onClick={() =>
            setProcurementSyncMode(
              procurementSyncMode === "auto" ? "manual" : "auto",
            )
          }
          className="group inline-flex h-11 w-14 shrink-0 items-center justify-center rounded-full"
        >
          <span
            aria-hidden="true"
            className={`relative h-7 w-12 rounded-full border transition-colors duration-150 group-hover:brightness-95 ${procurementSyncMode === "auto" ? "bg-accent-primary border-accent-primary" : "bg-ink-tertiary border-ink-tertiary"}`}
          >
            <span
              className={`absolute left-[3px] top-[3px] h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-150 ${procurementSyncMode === "auto" ? "translate-x-5" : "translate-x-0"}`}
            />
          </span>
        </button>
      </section>
      {syncError && (
        <p
          role="alert"
          className="p-3.5 rounded-xl bg-functional-rejected-bg text-accent-danger text-xs"
        >
          {syncError}
        </p>
      )}
      {unassignedCount > 0 && (
        <p
          role="status"
          className="p-3.5 rounded-xl bg-functional-stale-bg text-accent-warning text-xs"
        >
          Có {unassignedCount} phiếu được lưu bằng phiên bản cũ chưa xác định
          tài khoản. Các phiếu này được giữ trên thiết bị nhưng sẽ không tự gửi
          để tránh ghi sai tài khoản. Hãy liên hệ quản trị viên để đối chiếu
          trước khi nhập lại.
        </p>
      )}
      <section
        className={`p-4 rounded-2xl border flex items-center gap-3 ${isOnline ? "bg-functional-balanced-bg border-accent-primary/25" : "bg-functional-stale-bg border-functional-stale-border/40"}`}
        role="status"
      >
        {isOnline ? (
          <CloudCheck size={24} className="text-accent-primary" />
        ) : (
          <CloudSlash size={24} className="text-accent-warning" />
        )}
        <div className="text-xs">
          <p className="font-bold text-ink-primary">
            {isOnline
              ? "Đã có kết nối — sẵn sàng đồng bộ"
              : "Đang ở chế độ hiện trường ngoại tuyến"}
          </p>
          <p className="text-ink-secondary mt-0.5">
            {isOnline
              ? "Bạn có thể gửi bản ghi đang chờ hoặc bổ sung thông tin cho phiếu được đánh dấu."
              : "Hồ sơ nông hộ và phiếu mới được lưu trên thiết bị này."}
          </p>
        </div>
      </section>
      {summary && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${hasFailures ? "bg-functional-stale-bg border-functional-stale-border text-accent-warning" : "bg-functional-balanced-bg border-functional-balanced-border text-accent-primary"}`}
        >
          {hasFailures ? (
            <WarningCircle size={18} weight="fill" />
          ) : (
            <CheckCircle size={18} weight="fill" />
          )}
          <span className="font-semibold">{summary}</span>
        </div>
      )}
      {(canWriteFarms || farmers.length > 0) && (
        <section className="rounded-2xl overflow-hidden border border-ink-tertiary/20 bg-surface-base shadow-xs">
          <h2 className="bg-surface-raised px-5 py-3.5 font-semibold text-sm text-ink-primary">
            {text("Nông hộ chờ đồng bộ", "Pending farmer registrations")} ({farmers.length})
          </h2>
          {!isLoading && farmers.length === 0 && (
            <p className="px-5 py-4 text-xs text-ink-secondary">{text("Không có hồ sơ chờ gửi.", "No registrations waiting to sync.")}</p>
          )}
          <div className="divide-y divide-ink-tertiary/10">
            {farmers.map((record) => (
              <article key={record.id} className="p-4 sm:p-5 flex flex-wrap items-start gap-3">
                <UserPlus size={18} aria-hidden="true" className="text-accent-primary" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-sm text-ink-primary">{record.request.payload?.name}</p>
                  <p className="text-xs text-ink-secondary">
                    {[record.request.payload?.contact, record.request.payload?.email].filter(Boolean).join(" · ")}
                  </p>
                  <StatusBadge status="PENDING" label={text("Chờ đồng bộ", "Pending sync")} />
                  {record.lastError && <p className="mt-2 text-xs text-accent-warning">{record.lastError}</p>}
                </div>
                {canWriteFarms && (
                  <div className="flex gap-2">
                    <button type="button" className="record-button" disabled={!isOnline || isSyncing}
                      onClick={() => void synchronize(record.id)}>
                      {text("Gửi hồ sơ", "Send registration")}
                    </button>
                    <button type="button" className="record-button" disabled={isSyncing}
                      onClick={() => void removeFarmer(record)}
                      aria-label={text("Xóa hồ sơ khỏi hàng đợi", "Remove registration from the queue")}>
                      <Trash size={14} />
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      )}
      <section className="rounded-2xl overflow-hidden border dark:border-surface-overlay border-ink-tertiary/20 bg-surface-base shadow-xs">
        <div className="dark:bg-surface-overlay bg-surface-raised px-5 py-3.5 border-b dark:border-surface-overlay border-ink-tertiary/15 flex justify-between items-center">
          <h2 className="font-semibold text-sm text-ink-primary">
            Phiếu chờ đồng bộ
          </h2>
          <span className="font-mono text-xs text-ink-tertiary">
            {records.length} phiếu
          </span>
        </div>
        {isLoading ? (
          <div className="py-16 flex justify-center">
            <GrainLoader label="Đang mở hàng đợi trên thiết bị…" />
          </div>
        ) : records.length === 0 ? (
          <div className="dark:bg-surface-raised py-16 text-center">
            <CheckCircle
              size={36}
              weight="fill"
              className="mx-auto text-accent-primary mb-3"
            />
            <p className="font-semibold text-ink-primary">
              Không còn phiếu chờ
            </p>
            <p className="text-xs text-ink-secondary mt-1">
              Mọi dữ liệu thu mua trên thiết bị đã được ghi sổ.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-ink-tertiary/10">
            {records.map((record) => {
              const items = record.request.payload?.items ?? [];
              return (
                <article key={record.id} className="p-4 sm:p-5 flex gap-3">
                  <div className="p-2 h-fit rounded-xl bg-accent-primary/10 text-accent-primary">
                    <MapPin size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex gap-2 justify-between items-start">
                      <p className="font-semibold text-sm text-ink-primary">
                        Phiếu thu mua lúa tươi
                        {items.length > 1 ? ` (${items.length} dòng)` : ""}
                      </p>
                      <div className="shrink-0 flex items-center gap-2">
                        <span className="px-2 py-1 rounded-full bg-accent-warning/10 text-accent-warning text-xs font-bold">
                          {record.screeningState === "needs-completion"
                            ? "CẦN BỔ SUNG"
                            : record.screeningState === "unchecked" ? "CHỜ KIỂM TRA" : "CHỜ GỬI"}
                        </span>
                        <button
                          type="button"
                          disabled={isSyncing || !canPurchase}
                          onClick={() =>
                            void removeQueuedProcurement(record.id)
                          }
                          aria-label="Xóa phiếu khỏi hàng đợi"
                          title="Xóa phiếu khỏi hàng đợi"
                          className="p-1.5 rounded-lg border border-ink-tertiary/20 text-ink-tertiary hover:text-accent-danger hover:border-functional-rejected-border disabled:opacity-40"
                        >
                          <Trash size={14} />
                        </button>
                      </div>
                    </div>
                    {items.length > 0 ? (
                      <ul className="mt-1 space-y-0.5 font-mono text-xs text-ink-secondary">
                        {items.map((line, index) => (
                          <li key={line.itemId || `${record.id}-${index}`}>
                            {items.length > 1
                              ? `Dòng ${line.lineNo ?? index + 1}: `
                              : ""}
                            {line.measuredValue || "0"}{" "}
                            {line.measuredUnit || "KG"} · Độ ẩm{" "}
                            {line.moisturePercent || "0"}%
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="font-mono text-xs text-ink-secondary mt-1">
                        0 KG · Độ ẩm 0%
                      </p>
                    )}
                    <p className="text-xs text-ink-tertiary mt-1">
                      Ghi nhận{" "}
                      {new Date(record.capturedAt).toLocaleString("vi-VN")}
                    </p>
                    {record.lastError && (
                      <p className="text-xs mt-2 text-accent-warning flex gap-1.5">
                        <WarningCircle size={14} className="shrink-0" />
                        {record.lastErrorCode === "OPERATION_CONFLICT" ||
                        (!record.lastErrorCode && record.lastError === "The operation ID was used with different content.")
                          ? text(
                              "Mã thao tác đã được dùng cho phiếu có nội dung khác. Hãy kiểm tra phiếu gốc trước khi gửi lại.",
                              "This operation ID was already used for a receipt with different content. Check the original receipt before retrying.",
                            )
                          : record.lastError}
                      </p>
                    )}
                    {record.screeningState === "needs-completion" && (
                      <button
                        type="button"
                        disabled={!isOnline || isSyncing || !canPurchase}
                        onClick={() => setEditing(record)}
                        className="record-button mt-3"
                      >
                        Bổ sung thông tin
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
      {editing && (
        <QueuedProcurementScreeningDialog
          key={editing.id}
          record={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setHasFailures(false);
            setSummary("Đã lưu thông tin bổ sung. Phiếu sẽ được kiểm tra trong lần đồng bộ tiếp theo.");
          }}
        />
      )}
    </div>
  );
};
