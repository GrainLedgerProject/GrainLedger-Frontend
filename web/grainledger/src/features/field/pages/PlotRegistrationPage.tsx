import { confirmAction } from "@/app/store/feedbackStore";
import React, { useState } from "react";
import { Link, useInRouterContext } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { collectPages, pageItems } from "@/api/query";
import { useTranslation } from "react-i18next";
import {
  procurementEndpoints,
  type PlotGeometry,
  type RegisterPlotRequest,
} from "@/api/procurement";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { Modal } from "@/shared/ui/Modal";
import { RecordPagination } from "@/shared/ui/RecordWorkspace";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { Feedback } from "@/shared/ui/Workflow";
import { useAuthStore } from "@/app/store/authStore";
import { selectSessionOwner } from "@/app/store/sessionOwner";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { DuplicateWarning } from "../components/DuplicateWarning";
import {
  captureWasRejected,
  loadPendingCapture,
  submitPendingCapture,
} from "../offline/pendingCapture";
import { fieldPaths } from "../paths";
import { MapLocationPicker } from "@/features/field/components/MapLocationPicker";
import {
  MapPin,
  MagnifyingGlass,
  Plus,
  ArrowsClockwise,
  PencilSimple,
  Trash,
  CheckCircle,
  WarningCircle,
  X,
  Polygon,
  User,
  Eye,
} from "@phosphor-icons/react";

interface PlotRecord {
  id: string;
  code: string;
  farmerId: string;
  farmerName?: string;
  areaHa: number;
  geometry?: PlotGeometry;
  version?: number;
  canEdit?: boolean;
  variety?: string;
}

interface FarmerOption {
  id: string;
  name: string;
  code: string;
}

/**
 * Format coordinates for user display (Latitude, Longitude)
 */
function formatDisplayCoord(geometry?: PlotGeometry): string {
  if (geometry?.type !== "Point") return "";
  const [longitude, latitude] = geometry.coordinates;
  return `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
}

/**
 * Parse input string into RFC 7946 GeoJSON Point [longitude, latitude]
 */
function parseToGeoJsonPoint(coordStr: string): {
  type: "Point";
  coordinates: [number, number];
} {
  if (!coordStr.trim()) throw new Error("Cần chọn tọa độ thửa ruộng.");

  const parts = coordStr.split(",").map((p) => parseFloat(p.trim()));
  if (parts.length >= 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
    const [p0, p1] = parts;
    // If user input is "lat, lng" (e.g. 10.3541, 106.0125)
    if (p0 >= -90 && p0 <= 90 && p1 >= -180 && p1 <= 180) {
      return { type: "Point", coordinates: [p1, p0] }; // RFC 7946 requires [longitude, latitude]
    }
    // If user input was already [lng, lat]
    if (p0 >= -180 && p0 <= 180 && p1 >= -90 && p1 <= 90) {
      return { type: "Point", coordinates: [p0, p1] };
    }
  }
  throw new Error("Tọa độ thửa ruộng không hợp lệ.");
}

function nearbyPlotRequest(coordinates: string, id?: string) {
  try {
    return {
      geometry: parseToGeoJsonPoint(coordinates),
      excludeId: id ?? null,
    };
  } catch {
    return null;
  }
}

export const PlotRegistrationPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const text = useWorkflowText();
  const canWrite = useAuthStore(
    (s) => s.user?.permissions.includes("farms.write") ?? false,
  );
  const owner = useAuthStore(selectSessionOwner);
  const storageKey = owner ? `grainledger:plot:${owner}` : "";
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFarmerId, setSelectedFarmerId] = useState(
    () => new URLSearchParams(window.location.search).get("farmerId") ?? "",
  );
  const [page, setPage] = useState(1);
  const [actionError, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Modal State for Create/Edit
  const [isModalOpen, setIsModalOpen] = useState(
    () =>
      canWrite &&
      new URLSearchParams(window.location.search).get("create") === "1",
  );
  const [editingPlot, setEditingPlot] = useState<PlotRecord | null>(null);
  const [formData, setFormData] = useState({
    farmerId: new URLSearchParams(window.location.search).get("farmerId") ?? "",
    areaHa: 1.5,
    coordinates: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<Error | null>(null);
  const [registration, setRegistration] = useState<RegisterPlotRequest | null>(
    null,
  );
  const retrying = !editingPlot && Boolean(registration);

  const [viewingMapPlot, setViewingMapPlot] = useState<PlotRecord | null>(null);
  const [requestedPlotId] = useState(
    () => new URLSearchParams(window.location.search).get("plotId") ?? "",
  );
  const [dismissedRequestedPlot, setDismissedRequestedPlot] = useState(false);

  const requestedPlotQuery = useQuery({
    queryKey: ["field-plot-detail-param", requestedPlotId],
    queryFn: () => procurementEndpoints.getPlot(requestedPlotId),
    enabled: Boolean(requestedPlotId),
  });

  const plotsQuery = useQuery({
    queryKey: [
      "field-plots",
      searchQuery,
      selectedFarmerId,
      page,
      i18n.language,
    ],
    queryFn: async () => {
      const plotParams: Record<string, string | number> = {
        page,
        pageSize: 20,
      };
      if (searchQuery) plotParams.search = searchQuery;
      if (selectedFarmerId) plotParams.farmerId = selectedFarmerId;

      const [plotsRes, farmerItems] = await Promise.all([
        procurementEndpoints.getPlots(plotParams),
        collectPages<FarmerOption>(
          (paging) =>
            procurementEndpoints.getFarmers(paging) as Promise<
              import("@/api/query").ApiPage<FarmerOption>
            >,
        ),
      ]);

      const plotItems = pageItems<PlotRecord>(plotsRes);
      const totalCount = Array.isArray(plotsRes)
        ? plotItems.length
        : (plotsRes.totalCount ?? plotItems.length);
      const hasMore = !Array.isArray(plotsRes) && Boolean(plotsRes.hasMore);

      // Map farmer names to plots
      const farmerMap = new Map(farmerItems.map((f) => [f.id, f.name]));
      const enrichedPlots = plotItems.map((p) => ({
        ...p,
        farmerName:
          farmerMap.get(p.farmerId) ||
          t("field.plot.unknownFarmer", "Nông hộ chưa rõ"),
      }));
      return {
        plots: enrichedPlots,
        farmers: farmerItems,
        totalCount,
        hasMore,
      };
    },
  });
  const {
    plots = [],
    farmers = [],
    totalCount = 0,
    hasMore = false,
  } = plotsQuery.data ?? {};
  const activeViewingPlot: PlotRecord | null =
    viewingMapPlot ??
    (!dismissedRequestedPlot && requestedPlotQuery.data
      ? {
          ...requestedPlotQuery.data,
          farmerName:
            plots.find((p) => p.id === requestedPlotQuery.data.id)
              ?.farmerName ||
            farmers.find((f) => f.id === requestedPlotQuery.data.farmerId)
              ?.name ||
            requestedPlotQuery.data.farmerId,
        }
      : null);
  const loading = plotsQuery.isFetching;
  const error = actionError ?? plotsQuery.error?.message;
  const loadData = () => {
    setError(null);
    return plotsQuery.refetch();
  };
  const plotDetail = useMutation({
    mutationFn: async (plot: PlotRecord) => ({
      ...plot,
      ...(await procurementEndpoints.getPlot(plot.id)),
    }),
    onError: (cause) => setError(cause.message),
  });

  const handleOpenCreate = () => {
    setEditingPlot(null);
    setFormError(null);
    const pending = storageKey
      ? (loadPendingCapture<RegisterPlotRequest>(storageKey) ?? registration)
      : registration;
    setRegistration(pending);
    setFormData({
      farmerId:
        pending?.payload?.farmerId ??
        (selectedFarmerId || farmers[0]?.id || ""),
      areaHa: Number(pending?.payload?.areaHa ?? 0),
      coordinates: pending?.payload?.geometry
        ? formatDisplayCoord(pending.payload.geometry as PlotGeometry)
        : "",
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (plot: PlotRecord) => {
    setEditingPlot(plot);
    setFormError(null);
    setFormData({
      farmerId: plot.farmerId || "",
      areaHa: plot.areaHa || 1.0,
      coordinates: formatDisplayCoord(plot.geometry),
    });
    setIsModalOpen(true);
  };

  const openDetail = (plot: PlotRecord, edit: boolean) => {
    setError(null);
    setDismissedRequestedPlot(true);
    plotDetail.mutate(plot, {
      onSuccess: (detail) => {
        if (edit && detail.canEdit !== false) handleOpenEdit(detail);
        else setViewingMapPlot(detail);
      },
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!formData.farmerId) {
      setFormError(
        new Error(
          t(
            "field.plot.errSelectFarmer",
            "Vui lòng chọn Nông hộ sở hữu thửa ruộng.",
          ),
        ),
      );
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setSuccessMsg(null);

    try {
      const savedGeometry = editingPlot?.geometry;
      const geometryObj =
        savedGeometry &&
        formData.coordinates === formatDisplayCoord(savedGeometry)
          ? savedGeometry
          : parseToGeoJsonPoint(formData.coordinates);

      if (editingPlot) {
        if (!editingPlot.version)
          throw new Error(
            t(
              "field.plot.reloadBeforeEditing",
              "Mở lại chi tiết thửa ruộng trước khi lưu.",
            ),
          );
        await procurementEndpoints.updatePlot(editingPlot.id, {
          farmerId: editingPlot.farmerId,
          code: null,
          areaHa: Number(formData.areaHa),
          geometry: geometryObj,
          expectedVersion: editingPlot.version,
        });
        setSuccessMsg(
          t("field.plot.updatedSuccess", "Đã cập nhật thửa ruộng {{code}}", {
            code: editingPlot.code,
          }),
        );
      } else {
        const payload = {
          farmerId: formData.farmerId,
          code: null,
          areaHa: formData.areaHa,
          geometry: geometryObj,
        };
        const request = registration ?? {
          deviceId: "grainledger-web",
          clientOperationId: crypto.randomUUID(),
          capturedAt: new Date().toISOString(),
          payloadSchemaVersion: 2,
          payload: { entityId: crypto.randomUUID(), ...payload },
        };
        setRegistration(request);
        const result = await (storageKey
          ? submitPendingCapture(
              storageKey,
              request,
              procurementEndpoints.createPlot,
            )
          : procurementEndpoints.createPlot(request));
        setRegistration(null);
        setSuccessMsg(
          t(
            "field.plot.createdSuccess",
            "Đã đăng ký thành công thửa ruộng {{code}}",
            {
              code: result.code,
            },
          ),
        );
      }

      setIsModalOpen(false);
      await loadData();
    } catch (err: unknown) {
      if (!editingPlot && captureWasRejected(err)) setRegistration(null);
      setFormError(
        err instanceof Error
          ? err
          : new Error(t("field.plot.errAction", "Thao tác không thành công.")),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (plot: PlotRecord) => {
    const confirmed = await confirmAction({
      title: t("field.plot.confirmDeleteTitle", "Xác nhận xóa thửa ruộng"),
      description: t(
        "field.plot.confirmDelete",
        'Bạn có chắc muốn xoá thửa ruộng "{{code}}"?',
        {
          code: plot.code,
        },
      ),
      confirmLabel: t("common.delete", "Xóa"),
      variant: "danger",
    });
    if (!confirmed) return;

    try {
      await procurementEndpoints.deletePlot(plot.id, {
        version: plot.version || 1,
      });
      setSuccessMsg(
        t("field.plot.deletedSuccess", "Đã xoá thửa ruộng {{code}}", {
          code: plot.code,
        }),
      );
      await loadData();
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(t("field.plot.errDelete", "Không thể xoá thửa ruộng."));
      }
    }
  };

  const totalHectares = plots.reduce(
    (acc, p) => acc + (Number(p.areaHa) || 0),
    0,
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-tertiary/15 pb-4">
        <div>
          <span
            data-ui-detail="secondary"
            className="text-xs font-semibold uppercase tracking-wider text-accent-primary"
          >
            {t("field.plot.badge", "ĐĂNG KÝ THỬA RUỘNG & BẢN ĐỒ GIS")}
          </span>
          <h2 className="text-2xl font-display font-bold text-ink-primary">
            {t("field.plot.pageTitle", "Quản lý Thửa đất & Vùng trồng Lúa")}
          </h2>
          <p
            data-ui-detail="secondary"
            className="text-xs text-ink-secondary mt-0.5"
          >
            {t(
              "field.plot.pageSubtitle",
              "Định vị toạ độ thửa đất nông hộ trên bản đồ tương tác phục vụ truy xuất nguồn gốc ISO 22095.",
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            className="p-2.5 rounded-full border border-ink-tertiary/20 bg-surface-base hover:bg-surface-raised text-ink-secondary hover:text-ink-primary transition-colors cursor-pointer"
            title={t("common.refresh", "Tải lại dữ liệu")}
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
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-accent-primary text-white font-semibold text-xs hover:bg-accent-primary-dim transition-all shadow-xs cursor-pointer"
            >
              <Plus size={16} weight="bold" />
              <span>{t("field.plot.btnAddPlot", "Thêm Thửa ruộng mới")}</span>
            </button>
          )}
        </div>
      </div>

      {/* Alerts */}
      {error && (
        <div className="p-3.5 rounded-lg bg-functional-rejected-bg border border-functional-rejected-border text-accent-danger text-xs flex items-center gap-2">
          <WarningCircle size={18} weight="fill" className="shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-lg bg-functional-balanced-bg border border-functional-balanced-border/40 text-accent-primary text-xs flex items-center gap-2">
          <CheckCircle size={18} weight="fill" className="shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Controls & Filter Bar */}
      <div className="p-4 rounded-2xl bg-surface-base dark:bg-surface-raised border border-ink-tertiary/20 shadow-xs space-y-3">
        <div className="flex items-center gap-3 w-full sm:w-auto flex-wrap">
          <div className="relative w-full sm:w-64">
            <MagnifyingGlass
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-tertiary"
            />
            <input
              type="text"
              placeholder={t(
                "field.plot.searchPlaceholder",
                "Tìm theo mã thửa đất...",
              )}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              className="min-w-0 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 ps-10 text-xs text-ink-primary dark:bg-surface-raised"
            />
          </div>
          <div className="min-w-0 flex-1 basis-40 sm:flex-none">
            <select
              value={selectedFarmerId}
              onChange={(e) => {
                setSelectedFarmerId(e.target.value);
                setPage(1);
              }}
              className="min-w-0 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 font-semibold text-xs text-ink-primary dark:bg-surface-raised"
            >
              <option value="">
                {t("field.plot.allFarmers", "Tất cả Nông hộ")}
              </option>
              {farmers.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.code})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs text-ink-secondary">
          <div>
            {t("field.plot.totalPlots", "Số thửa ruộng:")}{" "}
            <strong className="font-mono text-ink-primary font-bold">
              {totalCount || plots.length}
            </strong>
          </div>
          <div>
            {t("field.plot.totalArea", "Tổng diện tích:")}{" "}
            <strong className="font-mono text-accent-primary font-bold">
              {totalHectares.toFixed(2)} ha
            </strong>
          </div>
        </div>
      </div>

      {/* Plots Table */}
      <div className="rounded-xl border border-ink-tertiary/20 bg-surface-base dark:bg-surface-raised overflow-hidden shadow-xs">
        {loading ? (
          <div className="py-16 flex justify-center">
            <GrainLoader
              label={t("field.plot.loading", "Đang tải danh sách thửa đất...")}
            />
          </div>
        ) : plots.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <Polygon
              size={40}
              className="mx-auto text-ink-tertiary opacity-60"
            />
            <p className="text-sm font-semibold text-ink-primary">
              {t("field.plot.emptyTitle", "Chưa có thửa ruộng nào")}
            </p>
            <p className="text-xs text-ink-secondary max-w-sm mx-auto">
              {t(
                "field.plot.emptyDesc",
                'Nhấn "Thêm Thửa ruộng mới" để định danh toạ độ thửa đất của nông hộ.',
              )}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-raised dark:bg-surface-overlay border-b border-ink-tertiary/20 text-ink-secondary font-semibold uppercase tracking-wider text-xs">
                <tr>
                  <th className="py-3 px-4">
                    {t("field.plot.thCode", "Mã thửa")}
                  </th>
                  <th className="py-3 px-4">
                    {t("field.plot.thFarmer", "Nông hộ chủ quản")}
                  </th>
                  <th className="py-3 px-4">
                    {t("field.plot.thArea", "Diện tích (ha)")}
                  </th>
                  <th className="py-3 px-4">
                    {t("field.plot.thGps", "Toạ độ GPS / Bản đồ")}
                  </th>
                  <th className="py-3 px-4">
                    {t("field.plot.thStatus", "Trạng thái hồ sơ")}
                  </th>
                  <th className="py-3 px-4 text-right">
                    {t("field.plot.thActions", "Thao tác")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-tertiary/10">
                {plots.map((plot) => (
                  <tr
                    key={plot.id}
                    className="hover:bg-surface-raised/60 dark:hover:bg-surface-overlay/40 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-bold text-accent-primary">
                      {plot.code || "PLOT-N/A"}
                    </td>
                    <td className="py-3 px-4 font-medium text-ink-primary">
                      <span className="inline-flex items-center gap-1.5">
                        <User size={13} className="text-ink-tertiary" />
                        <span>{plot.farmerName}</span>
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-ink-primary">
                      {Number(plot.areaHa).toFixed(2)} ha
                    </td>
                    <td className="py-3 px-4 font-mono text-xs">
                      <button
                        type="button"
                        onClick={() => openDetail(plot, false)}
                        disabled={plotDetail.isPending}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-raised hover:bg-surface-overlay text-ink-primary hover:text-accent-primary border border-ink-tertiary/20 transition-all group cursor-pointer"
                        title={t(
                          "field.plot.clickToViewMap",
                          "Xem vị trí trên bản đồ",
                        )}
                      >
                        <MapPin
                          size={13}
                          className="text-accent-primary shrink-0 group-hover:scale-110 transition-transform"
                          weight="fill"
                        />
                        <span className="font-mono text-xs truncate max-w-[150px]">
                          {t("field.plot.viewMap", "Xem trên bản đồ")}
                        </span>
                        <Eye
                          size={13}
                          className="text-ink-tertiary group-hover:text-accent-primary shrink-0 ml-0.5"
                        />
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge
                        status="BALANCED"
                        label={t("field.plot.statusValidGps", "Toạ độ hợp lệ")}
                      />
                    </td>
                    <td className="py-3 px-4 text-right space-x-1">
                      <button
                        type="button"
                        onClick={() => openDetail(plot, false)}
                        disabled={plotDetail.isPending}
                        className="p-1.5 rounded hover:bg-surface-overlay text-ink-secondary hover:text-accent-primary transition-colors cursor-pointer"
                        title={t("field.plot.viewMap", "Xem trên bản đồ")}
                      >
                        <Eye size={15} />
                      </button>
                      {canWrite && (
                        <>
                          <button
                            type="button"
                            onClick={() => openDetail(plot, true)}
                            disabled={
                              plotDetail.isPending || plot.canEdit === false
                            }
                            className="p-1.5 rounded hover:bg-surface-overlay text-ink-secondary hover:text-ink-primary transition-colors cursor-pointer"
                            title={t(
                              "field.plot.editPlot",
                              "Chỉnh sửa thửa ruộng",
                            )}
                          >
                            <PencilSimple size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(plot)}
                            className="p-1.5 rounded hover:bg-accent-danger/10 text-accent-danger transition-colors cursor-pointer"
                            title={t("field.plot.deletePlot", "Xoá thửa ruộng")}
                          >
                            <Trash size={15} />
                          </button>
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
            label={t("field.plot.title", "Thửa ruộng")}
          />
        </div>
      </div>

      {/* Create / Edit Plot Modal with Interactive Map Picker */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        ariaLabel={
          editingPlot
            ? t("field.plot.modalEdit", "Cập nhật thửa ruộng")
            : t("field.plot.modalNew", "Đăng ký thửa ruộng")
        }
      >
        <div className="w-full max-w-xl bg-surface-base dark:bg-surface-raised border border-ink-tertiary/20 rounded-2xl shadow-xl overflow-hidden animate-ledger-in">
          <div className="p-4 border-b border-ink-tertiary/15 flex items-center justify-between">
            <div>
              <h3 className="font-display font-bold text-base text-ink-primary">
                {editingPlot
                  ? t(
                      "field.plot.modalEditTitle",
                      "Cập nhật Thửa ruộng & Toạ độ",
                    )
                  : t(
                      "field.plot.modalAddTitle",
                      "Đăng ký Thửa ruộng & Chọn Vị trí",
                    )}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="p-1 rounded-md text-ink-tertiary hover:text-ink-primary cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <p className="mb-1 font-semibold text-ink-secondary">
                  {t("field.plot.plotCodeLabel", "Mã thửa ruộng")}
                </p>
                <p>
                  {editingPlot?.code ??
                    t(
                      "field.plot.codeAssigned",
                      "Hệ thống cấp mã sau khi đăng ký.",
                    )}
                </p>
              </div>

              <div>
                <label className="block font-semibold text-ink-secondary mb-1">
                  {t("field.plot.farmerOwnerLabel", "Nông hộ chủ sở hữu *")}
                </label>
                <select
                  required
                  disabled={Boolean(editingPlot) || retrying || submitting}
                  value={formData.farmerId}
                  onChange={(e) =>
                    setFormData({ ...formData, farmerId: e.target.value })
                  }
                  className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
                >
                  <option value="">
                    {t("field.plot.selectFarmerOption", "-- Chọn Nông hộ --")}
                  </option>
                  {editingPlot &&
                    !farmers.some(
                      (farmer) => farmer.id === editingPlot.farmerId,
                    ) && (
                      <option value={editingPlot.farmerId}>
                        {editingPlot.farmerName || editingPlot.farmerId}
                      </option>
                    )}
                  {farmers.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-ink-secondary mb-1">
                {t("field.plot.areaLabel", "Diện tích canh tác (Hecta) *")}
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={formData.areaHa}
                  disabled={retrying || submitting}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      areaHa: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 font-mono text-xs text-ink-primary dark:bg-surface-raised"
                />
                <span className="absolute right-3 top-2 text-ink-tertiary">
                  ha
                </span>
              </div>
            </div>

            {/* Interactive Map Picker Section */}
            <div className="pt-1">
              <div className="flex items-center justify-between mb-1.5">
                <label className="block font-semibold text-ink-secondary">
                  {t(
                    "field.plot.gpsMapLabel",
                    "Chọn Vị trí Thửa đất trên Bản đồ *",
                  )}
                </label>
                <span className="text-xs text-ink-tertiary">
                  Nhấp hoặc kéo ghim để định vị
                </span>
              </div>

              <MapLocationPicker
                value={formData.coordinates}
                polygon={
                  editingPlot?.geometry?.type === "Polygon"
                    ? editingPlot.geometry.coordinates
                    : undefined
                }
                disabled={
                  editingPlot?.geometry?.type === "Polygon" ||
                  retrying ||
                  submitting
                }
                onChange={(point) =>
                  setFormData((prev) => ({
                    ...prev,
                    coordinates: point.formatted,
                  }))
                }
                height={260}
              />

              <span className="text-xs text-ink-tertiary mt-1 block">
                {t(
                  "field.plot.gpsHelper",
                  "Toạ độ được chuẩn hoá tự động theo chuẩn OpenGIS / GeoJSON RFC 7946 khi lưu trữ.",
                )}
              </span>
            </div>

            <DuplicateWarning
              request={
                isModalOpen && !retrying && !submitting
                  ? nearbyPlotRequest(formData.coordinates, editingPlot?.id)
                  : null
              }
            />
            {retrying && !submitting && (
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
                className="px-4 py-2 rounded-lg border border-ink-tertiary/20 hover:bg-surface-raised font-semibold text-ink-secondary cursor-pointer"
              >
                {t("common.cancel", "Huỷ")}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-lg bg-accent-primary text-white font-semibold hover:bg-accent-primary-dim transition-colors disabled:opacity-60 cursor-pointer"
              >
                {submitting
                  ? t("common.saving", "Đang lưu...")
                  : editingPlot
                    ? t("common.saveChanges", "Lưu thay đổi")
                    : t("field.plot.btnRegisterPlot", "Đăng ký thửa")}
              </button>
            </div>
          </form>
        </div>
      </Modal>

      {/* Map Preview Modal */}
      <Modal
        isOpen={Boolean(activeViewingPlot)}
        onClose={() => {
          setViewingMapPlot(null);
          setDismissedRequestedPlot(true);
        }}
        ariaLabel={t("field.plot.previewTitle", "Xem vị trí thửa ruộng")}
      >
        {activeViewingPlot && (
          <div className="w-full max-w-xl bg-surface-base dark:bg-surface-raised border border-ink-tertiary/20 rounded-2xl shadow-xl overflow-hidden animate-ledger-in">
            <div className="p-4 border-b border-ink-tertiary/15 flex items-center justify-between">
              <div>
                <span className="text-xs font-mono text-accent-primary font-bold uppercase tracking-wider block">
                  {t("field.plot.previewBadge", "ĐỊNH VỊ GIS")}
                </span>
                <h3 className="font-display font-bold text-base text-ink-primary">
                  {activeViewingPlot.code} - {activeViewingPlot.farmerName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setViewingMapPlot(null);
                  setDismissedRequestedPlot(true);
                }}
                className="p-1 rounded-md text-ink-tertiary hover:text-ink-primary cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <MapLocationPicker
                value={formatDisplayCoord(activeViewingPlot.geometry)}
                polygon={
                  activeViewingPlot.geometry?.type === "Polygon"
                    ? activeViewingPlot.geometry.coordinates
                    : undefined
                }
                onChange={() => {}}
                disabled={true}
                height={320}
              />
              <PlotRelatedRecords plotId={activeViewingPlot.id} />

              <div className="grid grid-cols-2 gap-3 text-xs bg-surface-raised dark:bg-surface-overlay p-3 rounded-lg border border-ink-tertiary/15">
                <div>
                  <span className="text-ink-tertiary block text-xs font-medium">
                    Diện tích canh tác:
                  </span>
                  <span className="font-mono font-bold text-ink-primary text-sm">
                    {Number(activeViewingPlot.areaHa).toFixed(2)} ha
                  </span>
                </div>
                <div>
                  <span className="text-ink-tertiary block text-xs font-medium">
                    Toạ độ GPS (Vĩ độ, Kinh độ):
                  </span>
                  <span className="font-mono font-bold text-accent-primary text-sm">
                    {activeViewingPlot.geometry?.type === "Polygon"
                      ? t("field.plot.polygonBoundary", "Ranh giới đa giác")
                      : formatDisplayCoord(activeViewingPlot.geometry)}
                  </span>
                </div>
              </div>

              {canWrite && (
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    disabled={activeViewingPlot.canEdit === false}
                    onClick={() => {
                      const plotToEdit = activeViewingPlot;
                      setViewingMapPlot(null);
                      setDismissedRequestedPlot(true);
                      handleOpenEdit(plotToEdit);
                    }}
                    className="px-4 py-2 rounded-lg bg-accent-primary text-white font-semibold text-xs hover:bg-accent-primary-dim transition-colors cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <PencilSimple size={14} />
                    <span>
                      {t("field.plot.editPlot", "Chỉnh sửa thửa này")}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

function PlotRelatedRecords({ plotId }: { plotId: string }) {
  const text = useWorkflowText();
  const inRouter = useInRouterContext();
  const allowed = useAuthStore((state) =>
    state.user?.permissions.some(
      (p) => p === "farms.read" || p === "farms.write",
    ),
  );
  const links = useQuery({
    queryKey: ["field-plot-related-seasons", plotId],
    queryFn: () =>
      collectPages((paging) =>
        procurementEndpoints.getPlotSeasons({ ...paging, plotId }),
      ),
    enabled: Boolean(allowed),
  });
  if (!allowed) return null;
  return (
    <section className="space-y-2">
      <h4 className="font-semibold">
        {text(
          "Mùa vụ và khai báo phun thuốc",
          "Plot seasons and spray declarations",
        )}
      </h4>
      <Feedback error={links.error} pending={links.isPending} />
      {links.data?.length === 0 && (
        <p>{text("Chưa có liên kết mùa vụ.", "No plot seasons recorded.")}</p>
      )}
      <ul className="space-y-1">
        {links.data?.map((row) => (
          <li key={row.id}>
            {inRouter ? (
              <Link
                className="text-accent-primary underline"
                to={`${fieldPaths.seasons}?seasonId=${encodeURIComponent(row.seasonId)}`}
              >
                {row.seasonName}
              </Link>
            ) : (
              <a
                className="text-accent-primary underline"
                href={`${fieldPaths.seasons}?seasonId=${encodeURIComponent(row.seasonId)}`}
              >
                {row.seasonName}
              </a>
            )}
            {" · "}
            {row.riceVariety}
            {" · "}
            {inRouter ? (
              <Link
                className="text-accent-primary underline"
                to={`${fieldPaths.declarations}?plotSeasonId=${encodeURIComponent(row.id)}`}
              >
                {text("Lịch sử phun", "Spray history")}
              </Link>
            ) : (
              <a
                className="text-accent-primary underline"
                href={`${fieldPaths.declarations}?plotSeasonId=${encodeURIComponent(row.id)}`}
              >
                {text("Lịch sử phun", "Spray history")}
              </a>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
export default PlotRegistrationPage;
