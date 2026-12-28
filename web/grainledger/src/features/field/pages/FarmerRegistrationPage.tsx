import { confirmAction } from "@/app/store/feedbackStore";
import React, { useEffect, useState, useCallback, useId, useRef } from "react";
import { currentOfflineOwnerKey, selectSessionOwner } from "@/app/store/sessionOwner";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { DuplicateWarning } from "../components/DuplicateWarning";
import {
  clearPendingCapture,
  loadPendingCapture,
  submitPendingCapture,
} from "../offline/pendingCapture";
import {
  browserIsOnline,
  farmerRegistrationWasRejected,
  getQueuedFarmers,
  onFarmerQueueChanged,
  queueFarmer,
  type QueuedFarmer,
} from "../offline/farmerQueue";
import { fieldPaths } from "../paths";
import { useTranslation } from "react-i18next";
import {
  procurementEndpoints,
  type RegisterFarmerRequest,
} from "@/api/procurement";
import { useAuthStore } from "@/app/store/authStore";
import { useUiStore } from "@/app/store/uiStore";
import {
  getCachedFarmers,
  saveCachedFarmers,
} from "@/features/field/offline/offlineCache";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { Modal } from "@/shared/ui/Modal";
import { RecordPagination } from "@/shared/ui/RecordWorkspace";
import { Feedback } from "@/shared/ui/Workflow";
import {
  UserPlus,
  MagnifyingGlass,
  Phone,
  IdentificationCard,
  MapPin,
  ArrowsClockwise,
  PencilSimple,
  Trash,
  CheckCircle,
  WarningCircle,
  X,
  CloudSlash,
  Eye,
} from "@phosphor-icons/react";
import { Link, useInRouterContext } from "react-router-dom";

interface FarmerRecord {
  id: string;
  code: string;
  name: string;
  contact?: string;
  email?: string | null;
  createdAt?: string;
  version?: number;
  totalPlots?: number;
  totalAreaHa?: number;
  canEdit?: boolean;
  canDelete?: boolean;
}

interface FarmerPlotSummary {
  id: string;
  code: string;
  areaHa: number;
}

export function FarmerRegistrationPage() {
  const owner = useAuthStore(selectSessionOwner);
  return <FarmerRegistration key={owner} />;
}

const FarmerRegistration: React.FC = () => {
  const { t } = useTranslation();
  const inRouter = useInRouterContext();
  const { user } = useAuthStore();
  const canWrite = user?.permissions.includes("farms.write") ?? false;
  const canManageAccess =
    user?.role === "CUSTOMER_PROCUREMENT_OFFICER" &&
    Boolean(user?.permissions.includes("farmer-access.manage"));
  const text = useWorkflowText();
  const owner = selectSessionOwner({ user });
  const storageKey = owner ? `grainledger:farmer:${owner}` : "";
  const isOnline = useUiStore((state) => state.isOnline);
  const [farmers, setFarmers] = useState<FarmerRecord[]>([]);
  const [queuedFarmers, setQueuedFarmers] = useState<QueuedFarmer[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Farmer detail modal state
  const [initialFarmerId] = useState(
    () => new URLSearchParams(window.location.search).get("farmerId") ?? "",
  );
  const [viewingFarmer, setViewingFarmer] = useState<FarmerRecord | null>(() =>
    initialFarmerId ? { id: initialFarmerId, code: "", name: "" } : null,
  );
  const [farmerPlots, setFarmerPlots] = useState<FarmerPlotSummary[]>([]);
  const [farmerPlotsPage, setFarmerPlotsPage] = useState(1);
  const [farmerPlotsHasMore, setFarmerPlotsHasMore] = useState(false);
  const [farmerPlotsTotal, setFarmerPlotsTotal] = useState(0);
  const [loadingDetail, setLoadingDetail] = useState(() =>
    Boolean(initialFarmerId),
  );

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFarmer, setEditingFarmer] = useState<FarmerRecord | null>(null);
  const formId = useId();
  const [formData, setFormData] = useState({
    name: "",
    contact: "",
    email: "",
  });
  const [formError, setFormError] = useState<Error | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pendingRegistration, setPendingRegistration] =
    useState<RegisterFarmerRequest | null>(null);

  const listRequest = useRef({ sequence: 0, loadedKey: "" });
  const loadFarmers = useCallback(async () => {
    const request = listRequest.current;
    const sequence = ++request.sequence;
    const current = () => request.sequence === sequence && currentOfflineOwnerKey() === owner;
    const listKey = JSON.stringify([page, searchQuery]);
    try {
      const cached = await getCachedFarmers();
      if (!current()) return;
      setLoading(true);
      setError(null);
      if (request.loadedKey !== listKey || (!browserIsOnline() && cached.length > 0)) {
        const query = searchQuery.trim().toLocaleLowerCase();
        const matches = cached.filter(({ name, code }) =>
          [name, code].some((value) => value.toLocaleLowerCase().includes(query)),
        );
        setFarmers(matches.slice((page - 1) * 20, page * 20));
        setTotalCount(matches.length);
        setHasMore(matches.length > page * 20);
      }

      if (!browserIsOnline()) return;
      const params: Record<string, string | number> = { page, pageSize: 20 };
      if (searchQuery) params.search = searchQuery;
      const res = await procurementEndpoints.getFarmers(params);
      if (!current()) return;
      const result = res as { items?: FarmerRecord[]; totalCount?: number; hasMore?: boolean } | null;
      const items: FarmerRecord[] = Array.isArray(res) ? res : result?.items ?? [];
      const more = !Array.isArray(res) && Boolean(result?.hasMore);
      request.loadedKey = listKey;
      setFarmers(items);
      setTotalCount(Array.isArray(res) ? items.length : result?.totalCount ?? items.length);
      setHasMore(more);
      if (!searchQuery && page === 1 && !more && items.length > 0) {
        void saveCachedFarmers(items, false, owner);
      }
    } catch (err: unknown) {
      if (!current()) return;
      setError(err instanceof Error
        ? err.message
        : t("field.farmer.errLoad", "Không thể tải danh sách nông hộ từ máy chủ."));
    } finally {
      if (current()) setLoading(false);
    }
  }, [owner, page, searchQuery, t]);

  useEffect(() => {
    const request = listRequest.current;
    let active = true;
    const refresh = () => {
      if (active) void loadFarmers();
    };
    queueMicrotask(refresh);
    window.addEventListener("online", refresh);
    return () => {
      active = false;
      request.sequence++;
      window.removeEventListener("online", refresh);
    };
  }, [isOnline, loadFarmers]);

  useEffect(() => {
    let active = true;
    let sequence = 0;
    async function refreshQueue() {
      const request = ++sequence;
      const records = await getQueuedFarmers();
      if (active && sequence === request) setQueuedFarmers(records);
    }
    void refreshQueue();
    const unsubscribe = onFarmerQueueChanged((reason) => {
      void refreshQueue();
      if (reason === "synced") void loadFarmers();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [loadFarmers]);

  const queuedRows = page === 1 ? queuedFarmers.filter(({ request }) =>
    request.payload?.name?.toLocaleLowerCase().includes(searchQuery.trim().toLocaleLowerCase()) &&
    !farmers.some((farmer) => farmer.id === request.payload?.entityId),
  ) : [];

  const loadFarmerDetail = useCallback(
    async (farmer: FarmerRecord, targetPage = 1) => {
      try {
        const [detailRes, plotsRes] = await Promise.all([
          procurementEndpoints.getFarmer(farmer.id).catch(() => null),
          procurementEndpoints
            .getPlots({ farmerId: farmer.id, page: targetPage, pageSize: 10 })
            .catch(() => null),
        ]);
        if (detailRes && typeof detailRes === "object") {
          setViewingFarmer((prev) => ({
            ...(prev ?? farmer),
            ...(detailRes as Partial<FarmerRecord>),
          }));
        }
        const plotItems = Array.isArray(plotsRes)
          ? plotsRes
          : ((plotsRes as { items?: FarmerPlotSummary[] } | null)?.items ?? []);
        setFarmerPlots(plotItems as FarmerPlotSummary[]);
        setFarmerPlotsTotal(
          Array.isArray(plotsRes)
            ? plotItems.length
            : ((plotsRes as { totalCount?: number } | null)?.totalCount ??
                plotItems.length),
        );
        setFarmerPlotsHasMore(
          Array.isArray(plotsRes)
            ? false
            : Boolean((plotsRes as { hasMore?: boolean } | null)?.hasMore),
        );
      } finally {
        setLoadingDetail(false);
      }
    },
    [],
  );

  const openFarmerDetail = useCallback(
    async (farmer: FarmerRecord, targetPage = 1) => {
      setViewingFarmer(farmer);
      setFarmerPlotsPage(targetPage);
      setLoadingDetail(true);
      await loadFarmerDetail(farmer, targetPage);
    },
    [loadFarmerDetail],
  );

  const initialFarmerHandledRef = useRef(false);
  useEffect(() => {
    if (initialFarmerHandledRef.current || !initialFarmerId) return;
    initialFarmerHandledRef.current = true;
    void loadFarmerDetail({ id: initialFarmerId, code: "", name: "" }, 1);
  }, [initialFarmerId, loadFarmerDetail]);

  const handleOpenCreate = () => {
    setEditingFarmer(null);
    setFormError(null);
    const pending = storageKey
      ? (loadPendingCapture<RegisterFarmerRequest>(storageKey) ??
        pendingRegistration)
      : pendingRegistration;
    setPendingRegistration(pending);
    setFormData({
      name: pending?.payload?.name ?? "",
      contact: pending?.payload?.contact ?? "",
      email: pending?.payload?.email ?? "",
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (farmer: FarmerRecord) => {
    setEditingFarmer(farmer);
    setFormError(null);
    setFormData({
      name: farmer.name || "",
      contact: farmer.contact || "",
      email: farmer.email || "",
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const name = formData.name.trim();
    const contact = formData.contact.trim() || null;
    const email = formData.email.trim();
    if (!name) {
      setFormError(
        new Error(
          t("field.farmer.nameRequired", "Vui lòng nhập họ và tên nông dân."),
        ),
      );
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setSuccessMsg(null);

    try {
      if (editingFarmer) {
        const version = editingFarmer.version;
        if (version === undefined || version < 1) {
          throw new Error(
            t(
              "field.farmer.reloadBeforeEditing",
              "Tải lại danh sách nông hộ trước khi chỉnh sửa.",
            ),
          );
        }
        await procurementEndpoints.updateFarmer(editingFarmer.id, {
          code: null,
          name,
          contact,
          expectedVersion: version,
          ...(email
            ? { email }
            : editingFarmer.email
              ? { email: null }
              : {}),
        });
        setSuccessMsg(
          t(
            "field.farmer.updatedSuccess",
            "Đã cập nhật thông tin nông hộ {{name}}",
            {
              name,
            },
          ),
        );
      } else {
        const request = pendingRegistration ?? {
          deviceId: "grainledger-web",
          clientOperationId: crypto.randomUUID(),
          capturedAt: new Date().toISOString(),
          payloadSchemaVersion: 2,
          payload: {
            entityId: crypto.randomUUID(),
            code: null,
            name,
            contact,
            ...(email ? { email } : {}),
          },
        };
        setPendingRegistration(request);
        const saveOffline = async () => {
          await queueFarmer(request, owner);
          if (storageKey) clearPendingCapture(storageKey);
          setPendingRegistration(null);
          setSuccessMsg(text(
            "Đã lưu nông hộ trên thiết bị. Hồ sơ đang chờ đồng bộ.",
            "Farmer saved on this device and waiting to sync.",
          ));
          setIsModalOpen(false);
        };

        if (!isOnline || !browserIsOnline()) {
          await saveOffline();
          return;
        }

        const send = async (command: RegisterFarmerRequest) => {
          const farmer = await procurementEndpoints.createFarmer(command);
          if (!farmer?.id) throw new Error(text(
            "Máy chủ chưa xác nhận đăng ký nông hộ.",
            "The server has not confirmed the registration.",
          ));
          return farmer;
        };
        let farmer;
        try {
          farmer = await (storageKey ? submitPendingCapture(storageKey, request, send) : send(request));
        } catch (error) {
          if (farmerRegistrationWasRejected(error)) throw error;
          await saveOffline();
          return;
        }
        setPendingRegistration(null);
        setSuccessMsg(
          t(
            "field.farmer.registeredSuccess",
            "Đã đăng ký nông hộ {{name}} (mã {{code}})",
            {
              name: farmer.name,
              code: farmer.code,
            },
          ),
        );
      }

      setIsModalOpen(false);
      await loadFarmers();
    } catch (err: unknown) {
      if (!editingFarmer && farmerRegistrationWasRejected(err)) {
        if (storageKey) clearPendingCapture(storageKey);
        setPendingRegistration(null);
      }
      setFormError(
        err instanceof Error
          ? err
          : new Error(
              t("field.farmer.errAction", "Thao tác không thành công."),
            ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (farmer: FarmerRecord) => {
    const confirmed = await confirmAction({
      title: t("field.farmer.confirmDeleteTitle", "Xác nhận xóa nông hộ"),
      description: t(
        "field.farmer.confirmDelete",
        'Bạn có chắc muốn xoá hồ sơ nông hộ "{{name}}"?',
        {
          name: farmer.name,
        },
      ),
      confirmLabel: t("common.delete", "Xóa"),
      variant: "danger",
    });
    if (!confirmed) return;

    try {
      await procurementEndpoints.deleteFarmer(farmer.id, {
        version: farmer.version || 1,
      });
      setSuccessMsg(
        t("field.farmer.deletedSuccess", "Đã xoá hồ sơ nông hộ {{name}}", {
          name: farmer.name,
        }),
      );
      await loadFarmers();
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(t("field.farmer.errDelete", "Không thể xoá nông hộ."));
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-tertiary/15 pb-4">
        <div>
          <span
            data-ui-detail="secondary"
            className="text-xs font-semibold uppercase tracking-wider text-accent-primary"
          >
            {t("field.farmer.badge", "QUẢN LÝ NGUỒN CUNG ỨNG NÔNG HỘ")}
          </span>
          <h2 className="text-2xl font-display font-bold text-ink-primary">
            {t("field.farmer.pageTitle", "Đăng ký Nông hộ & Hồ sơ Canh tác")}
          </h2>
          <p
            data-ui-detail="secondary"
            className="text-xs text-ink-secondary mt-0.5"
          >
            {t(
              "field.farmer.pageSubtitle",
              "Quản lý định danh các nông hộ nhỏ liên kết chuỗi cung ứng lúa gạo tại Đồng bằng sông Cửu Long.",
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadFarmers}
            className="p-2.5 rounded-full border border-ink-tertiary/20 bg-surface-base hover:bg-surface-raised text-ink-secondary hover:text-ink-primary transition-colors"
            title={t("common.refresh", "Tải lại danh sách")}
          >
            <ArrowsClockwise
              size={16}
              className={loading ? "motion-safe:animate-spin" : undefined}
            />
          </button>
          {canWrite && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-accent-primary text-white font-semibold text-xs hover:bg-accent-primary-dim transition-all shadow-xs"
            >
              <UserPlus size={16} weight="bold" />
              <span>{t("field.farmer.btnAddFarmer", "Thêm Nông hộ mới")}</span>
            </button>
          )}
        </div>
      </div>

      {/* Offline Notice */}
      {!isOnline && (
        <div className="p-3.5 rounded-xl bg-functional-stale-bg border border-functional-stale-border/60 text-accent-warning text-xs flex items-center gap-2.5 shadow-xs">
          <CloudSlash size={20} weight="fill" className="shrink-0" />
          <div>
            <p className="font-bold text-ink-primary">
              {t("field.farmer.offlineTitle", "Chế độ hiện trường ngoại tuyến")}
            </p>
            <p className="text-ink-secondary text-xs mt-0.5">
              {t(
                "field.farmer.offlineDesc",
                "Hiển thị danh sách nông hộ đã lưu trên thiết bị để hỗ trợ lập phiếu thu mua ngoại tuyến.",
              )}
            </p>
          </div>
        </div>
      )}

      {/* Alert Notices */}
      {error && (
        <div className="p-3.5 rounded-lg bg-functional-rejected-bg border border-functional-rejected-border text-accent-danger text-xs flex items-center gap-2">
          <WarningCircle size={18} weight="fill" className="shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div role="status" className="p-3.5 rounded-lg bg-functional-balanced-bg border border-functional-balanced-border/40 text-accent-primary text-xs flex items-center gap-2">
          <CheckCircle size={18} weight="fill" className="shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Search & Statistics Filter Bar */}
      <div className="p-4 rounded-2xl bg-surface-base dark:bg-surface-raised border border-ink-tertiary/20 shadow-xs space-y-3">
        <div className="relative w-full sm:w-80">
          <MagnifyingGlass
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-tertiary"
          />
          <input
            type="text"
            placeholder={t(
              "field.farmer.searchPlaceholder",
              "Tìm theo tên nông hộ hoặc mã số...",
            )}
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            className="min-w-0 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 ps-10 font-body text-xs text-ink-primary dark:bg-surface-raised"
          />
        </div>

        <div className="flex items-center gap-4 text-xs text-ink-secondary">
          <div>
            {t("field.farmer.totalFarmers", "Tổng số nông hộ:")}{" "}
            <strong className="font-mono text-ink-primary font-bold">
              {totalCount + queuedRows.length}
            </strong>
          </div>
          <div className="hidden md:block">
            {t("field.farmer.orgInCharge", "Doanh nghiệp phụ trách:")}{" "}
            <span className="font-semibold text-accent-primary">
              {user?.organizationName ||
                t("field.farmer.allFarmers", "Tất cả nông hộ")}
            </span>
          </div>
        </div>
      </div>

      {/* Farmers Data Table */}
      <div className="border dark:border-surface-overlay rounded-xl border-ink-tertiary/20 bg-surface-base dark:bg-surface-raised overflow-hidden shadow-xs">
        {loading && farmers.length === 0 && queuedRows.length === 0 ? (
          <div className="py-16 flex justify-center">
            <GrainLoader
              label={t("field.farmer.loading", "Đang tải danh sách nông hộ...")}
            />
          </div>
        ) : farmers.length === 0 && queuedRows.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <IdentificationCard
              size={40}
              className="mx-auto text-ink-tertiary opacity-60"
            />
            <p className="text-sm font-semibold text-ink-primary">
              {t("field.farmer.emptyTitle", "Chưa có nông hộ nào")}
            </p>
            <p className="text-xs text-ink-secondary max-w-sm mx-auto">
              {t(
                "field.farmer.emptyDesc",
                'Nhấn "Thêm Nông hộ mới" để đăng ký hồ sơ nông dân liên kết chuỗi thu mua lúa gạo.',
              )}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="dark:border-surface-overlay border bg-surface-raised dark:bg-surface-overlay border-ink-tertiary/20 text-ink-secondary font-semibold uppercase tracking-wider text-xs shadow-xs">
                <tr>
                  <th className="py-3 px-4">
                    {t("field.farmer.thCode", "Mã số")}
                  </th>
                  <th className="py-3 px-4">
                    {t("field.farmer.thName", "Họ và Tên nông dân")}
                  </th>
                  <th className="py-3 px-4">
                    {t("field.farmer.thContact", "Số điện thoại / Liên hệ")}
                  </th>
                  <th className="py-3 px-4">
                    {t("field.farmer.thPlots", "Thửa ruộng liên kết")}
                  </th>
                  <th className="py-3 px-4">
                    {t("field.farmer.thStatus", "Trạng thái")}
                  </th>
                  <th className="py-3 px-4 text-left">
                    {t("field.farmer.thActions", "Thao tác")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-tertiary/10">
                {queuedRows.map(({ id, request, lastError }) => (
                  <tr key={id}>
                    <td className="py-3 px-4">—</td>
                    <td className="py-3 px-4 font-semibold text-ink-primary">{request.payload?.name}</td>
                    <td className="py-3 px-4">{request.payload?.contact || "—"}</td>
                    <td className="py-3 px-4">—</td>
                    <td className="py-3 px-4" colSpan={2}>
                      <StatusBadge status="PENDING" label={text("Chờ đồng bộ", "Pending sync")} />
                      {lastError && <p className="mt-1 text-accent-warning">{lastError}</p>}
                    </td>
                  </tr>
                ))}
                {farmers.map((farmer) => (
                  <tr
                    key={farmer.id}
                    className="hover:bg-surface-raised/60 dark:hover:bg-surface-overlay/40 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-bold text-accent-primary">
                      {farmer.code || "N/A"}
                    </td>
                    <td className="py-3 px-4 font-semibold text-ink-primary">
                      <button
                        type="button"
                        onClick={() => void openFarmerDetail(farmer, 1)}
                        className="text-left hover:text-accent-primary hover:underline cursor-pointer"
                      >
                        {farmer.name}
                      </button>
                    </td>
                    <td className="py-3 px-4 font-mono text-ink-secondary">
                      {farmer.contact ? (
                        <span className="inline-flex items-center gap-1">
                          <Phone size={13} className="text-ink-tertiary" />
                          <span>{farmer.contact}</span>
                        </span>
                      ) : (
                        <span className="text-ink-tertiary italic">
                          {t("field.farmer.notRecorded", "Chưa ghi nhận")}
                        </span>
                      )}
                      {farmer.email && (
                        <span className="mt-0.5 block text-xs text-ink-tertiary">
                          {farmer.email}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1 font-mono text-xs">
                        <MapPin size={13} className="text-accent-primary" />
                        {inRouter ? (
                          <Link
                            className="underline underline-offset-2"
                            to={`${fieldPaths.plots}?farmerId=${encodeURIComponent(farmer.id)}`}
                          >
                            {farmer.totalPlots == null
                              ? text("Xem thửa ruộng", "View plots")
                              : t("field.farmer.plotsUnit", "{{count}} thửa", {
                                  count: farmer.totalPlots,
                                })}
                          </Link>
                        ) : (
                          <a
                            className="underline underline-offset-2"
                            href={`${fieldPaths.plots}?farmerId=${encodeURIComponent(farmer.id)}`}
                          >
                            {farmer.totalPlots == null
                              ? text("Xem thửa ruộng", "View plots")
                              : t("field.farmer.plotsUnit", "{{count}} thửa", {
                                  count: farmer.totalPlots,
                                })}
                          </a>
                        )}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge
                        status="BALANCED"
                        label={t("field.farmer.statusVerified", "Đã xác thực")}
                      />
                    </td>
                    <td className="py-3 px-4 text-left space-x-1">
                      <button
                        type="button"
                        onClick={() => void openFarmerDetail(farmer, 1)}
                        className="p-1.5 rounded hover:bg-surface-overlay text-ink-secondary hover:text-accent-primary transition-colors"
                        title={text("Xem hồ sơ nông hộ", "View farmer profile")}
                      >
                        <Eye size={15} />
                      </button>
                      {canWrite && (
                        <>
                          {farmer.canEdit !== false && (
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(farmer)}
                              className="p-1.5 rounded hover:bg-surface-overlay text-ink-secondary hover:text-ink-primary transition-colors"
                              title={t(
                                "field.farmer.editFarmer",
                                "Chỉnh sửa nông hộ",
                              )}
                            >
                              <PencilSimple size={15} />
                            </button>
                          )}
                          {farmer.canDelete !== false && (
                            <button
                              type="button"
                              onClick={() => handleDelete(farmer)}
                              className="p-1.5 rounded hover:bg-accent-danger/10 text-accent-danger transition-colors"
                              title={t(
                                "field.farmer.deleteFarmer",
                                "Xoá nông hộ",
                              )}
                            >
                              <Trash size={15} />
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-ink-tertiary/15 px-4">
          <RecordPagination
            page={page}
            hasMore={hasMore}
            count={totalCount}
            onPage={setPage}
            label={t("field.farmer.title", "Nông hộ")}
          />
        </div>
      </div>

      {/* Farmer Profile & Linked Plots Detail Modal */}
      <Modal
        isOpen={Boolean(viewingFarmer)}
        onClose={() => setViewingFarmer(null)}
        ariaLabel={text("Hồ sơ chi tiết nông hộ", "Farmer profile details")}
      >
        {viewingFarmer && (
          <div className="w-[calc(100vw-2rem)] max-w-2xl bg-surface-base dark:bg-surface-raised border border-ink-tertiary/20 rounded-2xl shadow-xl overflow-hidden animate-ledger-in">
            <header className="p-5 border-b border-ink-tertiary/15 flex items-center justify-between bg-surface-raised">
              <div>
                <span className="font-mono text-xs font-bold text-accent-primary">
                  {viewingFarmer.code}
                </span>
                <h3 className="font-display text-lg font-bold text-ink-primary">
                  {viewingFarmer.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingFarmer(null)}
                aria-label={t("common.close", "Đóng")}
                className="p-1 rounded-md text-ink-tertiary hover:text-ink-primary"
              >
                <X size={18} />
              </button>
            </header>

            <div className="p-5 space-y-4 text-xs">
              <dl className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-surface-raised/60 dark:bg-surface-overlay/40 border border-ink-tertiary/15">
                <div>
                  <dt className="text-ink-tertiary">
                    {text("Mã nông hộ", "Farmer code")}
                  </dt>
                  <dd className="font-mono font-bold text-ink-primary mt-0.5">
                    {viewingFarmer.code}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-tertiary">
                    {text("Liên hệ", "Contact")}
                  </dt>
                  <dd className="text-ink-primary mt-0.5">
                    {viewingFarmer.contact || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-tertiary">
                    {text("Email", "Email")}
                  </dt>
                  <dd className="text-ink-primary mt-0.5 [overflow-wrap:anywhere]">
                    {viewingFarmer.email || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-tertiary">
                    {text("Ngày đăng ký", "Registered at")}
                  </dt>
                  <dd className="font-mono text-ink-primary mt-0.5">
                    {viewingFarmer.createdAt
                      ? new Date(viewingFarmer.createdAt).toLocaleString(
                          "vi-VN",
                        )
                      : "—"}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-bold text-sm text-ink-primary">
                  {text("Thửa ruộng liên kết", "Linked plots")} (
                  {farmerPlotsTotal})
                </h4>
                <div className="flex flex-wrap items-center gap-2">
                  {canManageAccess &&
                    (inRouter ? (
                      <Link
                        to={`${fieldPaths.farmerAccess}?farmerId=${encodeURIComponent(viewingFarmer.id)}`}
                        onClick={() => setViewingFarmer(null)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-accent-primary/35 bg-accent-primary/10 px-3 py-1.5 font-semibold text-accent-primary hover:bg-accent-primary/15"
                      >
                        <IdentificationCard size={14} weight="bold" />
                        <span>
                          {text("Quản lý quyền truy cập", "Manage access")}
                        </span>
                      </Link>
                    ) : (
                      <a
                        href={`${fieldPaths.farmerAccess}?farmerId=${encodeURIComponent(viewingFarmer.id)}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-accent-primary/35 bg-accent-primary/10 px-3 py-1.5 font-semibold text-accent-primary hover:bg-accent-primary/15"
                      >
                        <IdentificationCard size={14} weight="bold" />
                        <span>
                          {text("Quản lý quyền truy cập", "Manage access")}
                        </span>
                      </a>
                    ))}
                  {canWrite &&
                    (inRouter ? (
                      <Link
                        to={`${fieldPaths.plots}?farmerId=${encodeURIComponent(viewingFarmer.id)}&create=1`}
                        onClick={() => setViewingFarmer(null)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-accent-primary px-3 py-1.5 font-semibold text-white hover:bg-accent-primary-dim"
                      >
                        <MapPin size={14} weight="bold" />
                        <span>
                          {text("Thêm thửa cho nông hộ", "Add plot for farmer")}
                        </span>
                      </Link>
                    ) : (
                      <a
                        href={`${fieldPaths.plots}?farmerId=${encodeURIComponent(viewingFarmer.id)}&create=1`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-accent-primary px-3 py-1.5 font-semibold text-white hover:bg-accent-primary-dim"
                      >
                        <MapPin size={14} weight="bold" />
                        <span>
                          {text("Thêm thửa cho nông hộ", "Add plot for farmer")}
                        </span>
                      </a>
                    ))}
                </div>
              </div>

              {loadingDetail ? (
                <div className="py-6 flex justify-center">
                  <GrainLoader
                    label={text(
                      "Đang tải thửa ruộng liên kết...",
                      "Loading linked plots...",
                    )}
                  />
                </div>
              ) : farmerPlots.length === 0 ? (
                <p className="py-6 text-center text-ink-secondary border border-dashed border-ink-tertiary/20 rounded-xl">
                  {text(
                    "Nông hộ chưa có thửa ruộng nào được đăng ký.",
                    "No plots registered for this farmer yet.",
                  )}
                </p>
              ) : (
                <ul className="divide-y divide-ink-tertiary/15 rounded-xl border border-ink-tertiary/15 bg-surface-raised/30">
                  {farmerPlots.map((p) => (
                    <li
                      key={p.id}
                      className="flex items-center justify-between px-3.5 py-2.5"
                    >
                      {inRouter ? (
                        <Link
                          to={`${fieldPaths.plots}?farmerId=${encodeURIComponent(viewingFarmer.id)}&plotId=${encodeURIComponent(p.id)}`}
                          onClick={() => setViewingFarmer(null)}
                          className="font-mono font-bold text-accent-primary hover:underline"
                        >
                          {p.code}
                        </Link>
                      ) : (
                        <a
                          href={`${fieldPaths.plots}?farmerId=${encodeURIComponent(viewingFarmer.id)}&plotId=${encodeURIComponent(p.id)}`}
                          className="font-mono font-bold text-accent-primary hover:underline"
                        >
                          {p.code}
                        </a>
                      )}
                      <span className="font-mono text-ink-primary">
                        {Number(p.areaHa).toFixed(2)} ha
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <RecordPagination
                page={farmerPlotsPage}
                hasMore={farmerPlotsHasMore}
                count={farmerPlotsTotal}
                onPage={(nextPage) =>
                  void openFarmerDetail(viewingFarmer, nextPage)
                }
                label={text("Thửa ruộng liên kết", "Linked plots")}
              />
            </div>
          </div>
        )}
      </Modal>

      {/* Create / Edit Farmer Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        className="w-96"
        ariaLabel={
          editingFarmer
            ? t("field.farmer.modalEdit", "Cập nhật nông hộ")
            : t("field.farmer.modalNew", "Đăng ký nông hộ")
        }
      >
        <div className="w-full bg-surface-base dark:bg-surface-raised border border-ink-tertiary/20 rounded-2xl shadow-xl overflow-hidden animate-ledger-in focus:rounded-lg">
          <div className="p-5 border-b border-ink-tertiary/15 flex items-center justify-between">
            <h3 className="font-display font-bold text-base text-ink-primary">
              {editingFarmer
                ? t("field.farmer.modalEditTitle", "Cập nhật thông tin Nông hộ")
                : t("field.farmer.modalAddTitle", "Đăng ký Nông hộ mới")}
            </h3>
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="p-1 rounded-md text-ink-tertiary hover:text-ink-primary"
            >
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
            <div>
              <p className="mb-1 font-semibold text-ink-secondary">
                {t("field.farmer.farmerCodeLabel", "Mã nông hộ")}
              </p>
              {editingFarmer ? (
                <p className="font-mono text-ink-primary">
                  {editingFarmer.code}
                </p>
              ) : (
                <p className="text-ink-secondary">
                  {t(
                    "field.farmer.farmerCodeAssigned",
                    "Hệ thống sẽ cấp mã sau khi đăng ký.",
                  )}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor={`${formId}-name`}
                className="block font-semibold text-ink-secondary mb-1"
              >
                {t("field.farmer.farmerNameLabel", "Họ và tên Nông dân *")}
              </label>
              <input
                id={`${formId}-name`}
                type="text"
                required
                value={formData.name}
                disabled={
                  submitting || (!editingFarmer && Boolean(pendingRegistration))
                }
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                placeholder="VD: Nguyễn Văn An"
                className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
              />
            </div>

            <div>
              <label
                htmlFor={`${formId}-contact`}
                className="block font-semibold text-ink-secondary mb-1"
              >
                {t(
                  "field.farmer.farmerContactLabel",
                  "Số điện thoại / Thông tin liên hệ",
                )}
              </label>
              <input
                id={`${formId}-contact`}
                type="text"
                value={formData.contact}
                disabled={
                  submitting || (!editingFarmer && Boolean(pendingRegistration))
                }
                onChange={(e) =>
                  setFormData({ ...formData, contact: e.target.value })
                }
                placeholder="VD: 0912 345 678 · Huyện Cái Bè, Tiền Giang"
                className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
              />
            </div>

            <div>
              <label
                htmlFor={`${formId}-email`}
                className="block font-semibold text-ink-secondary mb-1"
              >
                {text("Email (tùy chọn)", "Email (optional)")}
              </label>
              <input
                id={`${formId}-email`}
                type="email"
                value={formData.email}
                disabled={
                  submitting || (!editingFarmer && Boolean(pendingRegistration))
                }
                onChange={(e) =>
                  setFormData({ ...formData, email: e.target.value })
                }
                placeholder="nongho@example.com"
                className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
              />
            </div>

            <DuplicateWarning
              request={
                isModalOpen &&
                isOnline &&
                !submitting &&
                (editingFarmer || !pendingRegistration) &&
                formData.name.trim().length >= 2
                  ? {
                      name: formData.name.trim(),
                      contact: formData.contact.trim() || null,
                      excludeId: editingFarmer?.id ?? null,
                    }
                  : null
              }
            />
            {!editingFarmer && pendingRegistration && !submitting && (
              <p role="status">
                {text(
                  "Lưu lại để gửi đúng yêu cầu đang chờ.",
                  "Save again to retry the pending request.",
                )}
              </p>
            )}
            <Feedback error={formError} />
            <div className="pt-3 border-t border-ink-tertiary/15 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-ink-tertiary/20 hover:bg-surface-raised font-semibold text-ink-secondary"
              >
                {t("common.cancel", "Huỷ")}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-lg bg-accent-primary text-white font-semibold hover:bg-accent-primary-dim transition-colors disabled:opacity-60"
              >
                {submitting
                  ? t("common.saving", "Đang lưu...")
                  : editingFarmer
                    ? t("common.saveChanges", "Lưu thay đổi")
                    : t("common.register", "Đăng ký")}
              </button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
};
