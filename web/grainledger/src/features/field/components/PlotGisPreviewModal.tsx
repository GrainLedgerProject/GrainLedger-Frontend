import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useInRouterContext } from "react-router-dom";
import {
  ArrowSquareOut,
  CalendarDots,
  Check,
  Copy,
  MapPin,
  PencilSimple,
  Plus,
  ShieldCheck,
  SprayBottle,
  User,
  X,
} from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import {
  procurementEndpoints,
  type CropSeasonReference,
  type PlotGeometry,
} from "@/api/procurement";
import { collectPages } from "@/api/query";
import { useAuthStore } from "@/app/store/authStore";
import { toast } from "@/app/store/feedbackStore";
import { MapLocationPicker } from "@/features/field/components/MapLocationPicker";
import { fieldPaths } from "@/features/field/paths";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { MarketFlag } from "@/shared/ui/MarketFlag";
import { Modal } from "@/shared/ui/Modal";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { SeasonEditor } from "./SeasonEditor";

export interface PlotGisRecord {
  id: string;
  code: string;
  farmerId: string;
  farmerName?: string;
  areaHa: number;
  geometry?: PlotGeometry;
  version?: number;
  canEdit?: boolean;
}

interface ResolvedPlotPoint {
  lat: number;
  lng: number;
  formatted: string;
  isCentroid: boolean;
}

function resolvePlotPoint(geometry?: PlotGeometry): ResolvedPlotPoint | null {
  if (!geometry) return null;
  if (geometry.type === "Point") {
    const [lng, lat] = geometry.coordinates;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return {
      lat,
      lng,
      formatted: `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
      isCentroid: false,
    };
  }
  if (geometry.type === "Polygon") {
    const ring = geometry.coordinates[0];
    if (!ring?.length) return null;
    const isClosed =
      ring.length > 1 &&
      ring[0][0] === ring[ring.length - 1][0] &&
      ring[0][1] === ring[ring.length - 1][1];
    const vertices = isClosed ? ring.slice(0, -1) : ring;
    if (!vertices.length) return null;
    const sum = vertices.reduce(
      (acc, [lng, lat]) => ({ lng: acc.lng + lng, lat: acc.lat + lat }),
      { lng: 0, lat: 0 },
    );
    const lat = sum.lat / vertices.length;
    const lng = sum.lng / vertices.length;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return {
      lat,
      lng,
      formatted: `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
      isCentroid: true,
    };
  }
  return null;
}

function QuickNavLink({
  to,
  children,
}: {
  to: string;
  children: React.ReactNode;
}) {
  const inRouter = useInRouterContext();
  const className =
    "inline-flex items-center gap-1 rounded-lg border border-ink-tertiary/20 bg-surface-base px-2.5 py-1 text-[11px] font-semibold text-accent-primary transition-colors hover:border-accent-primary/40 hover:bg-accent-primary/5 dark:bg-surface-overlay/50";
  if (inRouter) {
    return (
      <Link to={to} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a href={to} className={className}>
      {children}
    </a>
  );
}

function PlotRelatedSeasons({
  plot,
  canWrite,
}: {
  plot: PlotGisRecord;
  canWrite: boolean;
}) {
  const text = useWorkflowText();
  const cache = useQueryClient();
  const userId = useAuthStore((state) => state.user?.id ?? "");
  const companyId = useAuthStore((state) => state.user?.organizationId);
  const [choosing, setChoosing] = useState(false);
  const [seasonId, setSeasonId] = useState("");
  const [editing, setEditing] = useState<CropSeasonReference | null>(null);
  const [savedName, setSavedName] = useState("");
  const allowed = useAuthStore((state) =>
    state.user?.permissions.some(
      (p) => p === "farms.read" || p === "farms.write",
    ),
  );
  const linksKey = ["field-plot-related-seasons", plot.id, userId, companyId];
  const links = useQuery({
    queryKey: linksKey,
    queryFn: () =>
      collectPages((paging) =>
        procurementEndpoints.getPlotSeasons({ ...paging, plotId: plot.id }),
      ),
    enabled: Boolean(allowed),
  });
  const seasons = useQuery({
    queryKey: ["plot-link-season-options", userId, companyId],
    queryFn: () =>
      collectPages((paging) =>
        procurementEndpoints.getCropSeasons({
          ...paging,
          sortBy: "startsOn",
          sortDirection: "desc",
        }),
      ),
    enabled: canWrite && choosing,
  });
  const linkedIds = new Set(links.data?.map((row) => row.seasonId));
  const available = (seasons.data ?? []).filter(
    (season) => !linkedIds.has(season.id),
  );
  const selected = available.find((season) => season.id === seasonId);

  if (!allowed) return null;

  return (
    <section className="space-y-2.5 rounded-xl border border-ink-tertiary/20 bg-surface-raised/35 p-4 dark:bg-surface-overlay/20">
      <div className="flex items-center justify-between gap-2">
        <h4 className="flex items-center gap-1.5 font-display text-sm font-bold text-ink-primary">
          <CalendarDots
            size={16}
            className="text-accent-primary"
            aria-hidden="true"
          />
          <span>{text("Mùa vụ & canh tác", "Plot seasons & cultivation")}</span>
        </h4>
        {canWrite && !choosing && (
          <button
            type="button"
            onClick={() => {
              setChoosing(true);
              setSavedName("");
            }}
            className="record-button rounded-full"
          >
            <Plus size={14} aria-hidden="true" />
            {text("Gắn mùa vụ", "Link crop season")}
          </button>
        )}
        {!canWrite && links.data && links.data.length > 0 && (
          <span className="rounded-full bg-surface-base px-2 py-0.5 font-mono text-[11px] font-semibold text-ink-secondary dark:bg-surface-overlay">
            {links.data.length}
          </span>
        )}
      </div>

      {canWrite && choosing && (
        <div className="space-y-2 rounded-xl border border-ink-tertiary/15 bg-surface-base p-3">
          <Feedback error={seasons.error} pending={seasons.isPending} />
          {links.isSuccess &&
            seasons.isSuccess &&
            (available.length ? (
              <label className="block space-y-1">
                <span className="font-semibold">
                  {text("Chọn vụ mùa", "Select crop season")}
                </span>
                <select
                  value={selected?.id ?? ""}
                  onChange={(event) => setSeasonId(event.target.value)}
                  className="block h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2"
                >
                  <option value="">{text("Chọn vụ", "Choose a season")}</option>
                  {available.map((season) => (
                    <option key={season.id} value={season.id}>
                      {season.name} · {season.startsOn} – {season.endsOn}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="text-ink-secondary">
                {text(
                  "Không có vụ mùa chưa gắn với thửa này.",
                  "No unlinked crop seasons are available for this plot.",
                )}
              </p>
            ))}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="record-button rounded-full"
              onClick={() => setChoosing(false)}
            >
              {text("Hủy", "Cancel")}
            </button>
            <button
              type="button"
              className="record-button record-primary rounded-full"
              disabled={!links.isSuccess || !selected}
              onClick={() => selected && setEditing(selected)}
            >
              {text("Chọn giống lúa", "Choose rice variety")}
            </button>
          </div>
        </div>
      )}
      {savedName && (
        <p role="status" className="font-semibold text-accent-primary">
          {text(
            `Đã gắn vụ ${savedName} cho thửa ${plot.code}.`,
            `Linked ${savedName} to plot ${plot.code}.`,
          )}
        </p>
      )}
      <Feedback error={links.error} />
      {links.isPending ? (
        <div className="flex justify-center py-4">
          <GrainLoader
            size="sm"
            label={text("Đang tải mùa vụ...", "Loading plot seasons...")}
          />
        </div>
      ) : links.data?.length === 0 ? (
        <p className="rounded-lg border border-dashed border-ink-tertiary/25 px-3 py-3 text-center text-xs text-ink-secondary">
          {text("Chưa có liên kết mùa vụ nào.", "No plot seasons recorded.")}
        </p>
      ) : (
        <ul className="space-y-2">
          {links.data?.map((row) => (
            <li
              key={row.id}
              className="space-y-2 rounded-xl border border-ink-tertiary/15 bg-surface-base p-3 dark:bg-surface-raised"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-ink-primary">
                    {row.seasonName}
                  </p>
                  <p className="text-[11px] text-ink-secondary">
                    {row.riceVariety}
                  </p>
                </div>
                {(row.targetMarketCode || row.targetMarketName) && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-ink-tertiary/20 bg-surface-raised px-2 py-0.5 text-[11px] font-medium text-ink-secondary dark:bg-surface-overlay">
                    <MarketFlag
                      code={row.targetMarketCode}
                      name={row.targetMarketName}
                      size="xs"
                    />
                    <span>{row.targetMarketCode || row.targetMarketName}</span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                <QuickNavLink
                  to={`${fieldPaths.seasons}?seasonId=${encodeURIComponent(row.seasonId)}`}
                >
                  <CalendarDots size={12} aria-hidden="true" />
                  <span>{text("Vụ mùa", "Season")}</span>
                </QuickNavLink>
                <QuickNavLink
                  to={`${fieldPaths.declarations}?plotSeasonId=${encodeURIComponent(row.id)}`}
                >
                  <SprayBottle size={12} aria-hidden="true" />
                  <span>{text("Lịch sử phun", "Spray history")}</span>
                </QuickNavLink>
                <QuickNavLink
                  to={`${fieldPaths.preharvest}?plotSeasonId=${encodeURIComponent(row.id)}`}
                >
                  <ShieldCheck size={12} aria-hidden="true" />
                  <span>{text("Sàng lọc", "Screening")}</span>
                </QuickNavLink>
              </div>
            </li>
          ))}
        </ul>
      )}
      {canWrite && editing && (
        <SeasonEditor
          action={{ type: "createLink", season: editing }}
          fixedPlot={plot}
          userId={userId}
          queryScope={["crop-seasons", userId]}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setSavedName(editing.name ?? "");
            setEditing(null);
            setChoosing(false);
            setSeasonId("");
            void cache.invalidateQueries({ queryKey: linksKey });
            void cache.invalidateQueries({
              queryKey: ["crop-calendar-overview"],
            });
            void cache.invalidateQueries({
              queryKey: ["crop-calendar-season-month"],
            });
          }}
        />
      )}
    </section>
  );
}

export function PlotGisPreviewModal({
  plot,
  canWrite,
  onClose,
  onEdit,
}: {
  plot: PlotGisRecord | null;
  canWrite: boolean;
  onClose: () => void;
  onEdit: (plot: PlotGisRecord) => void;
}) {
  const { t } = useTranslation();
  const text = useWorkflowText();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copied = Boolean(plot && copiedId === plot.id);

  useEffect(() => {
    if (!copiedId) return;
    const timer = setTimeout(() => setCopiedId(null), 2000);
    return () => clearTimeout(timer);
  }, [copiedId]);

  const point = plot ? resolvePlotPoint(plot.geometry) : null;

  const handleCopyCoords = async () => {
    if (!plot || !point) return;
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(point.formatted);
      setCopiedId(plot.id);
    } catch {
      toast.error(
        text(
          "Không thể sao chép toạ độ trên trình duyệt này.",
          "Could not copy coordinates in this browser.",
        ),
      );
    }
  };

  const googleMapsUrl = point
    ? `https://www.google.com/maps?q=${point.lat.toFixed(6)},${point.lng.toFixed(6)}`
    : null;

  return (
    <Modal
      isOpen={Boolean(plot)}
      onClose={onClose}
      ariaLabel={t("field.plot.previewTitle", "Xem vị trí thửa ruộng")}
      className="rounded-2xl shadow-xl overflow-hidden"
    >
      {plot && (
        <div className="flex max-h-[calc(100dvh-2rem)] w-[min(60rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-ink-tertiary/20 bg-surface-base text-xs text-ink-primary dark:bg-surface-raised">
          {/* Sticky Header */}
          <header className="flex shrink-0 items-start justify-between gap-3 border-b border-ink-tertiary/15 bg-surface-raised px-5 py-4 dark:bg-surface-overlay/40">
            <div className="flex min-w-0 items-start gap-3">
              <span
                aria-hidden="true"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-accent-primary"
              >
                <MapPin size={22} weight="duotone" />
              </span>
              <div className="min-w-0">
                <span className="block font-mono text-[11px] font-bold uppercase tracking-wider text-accent-primary">
                  {t("field.plot.previewBadge", "ĐỊNH VỊ GIS")}
                </span>
                <h3 className="truncate font-display text-lg font-bold text-ink-primary">
                  {plot.code}
                </h3>
                <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
                  {plot.farmerName && (
                    <span className="inline-flex items-center gap-1">
                      <User size={13} aria-hidden="true" />
                      <span>{plot.farmerName}</span>
                    </span>
                  )}
                  <span className="rounded-full bg-accent-primary/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-primary">
                    {Number(plot.areaHa).toFixed(2)} ha
                  </span>
                </p>
              </div>
            </div>

            <button
              type="button"
              aria-label={text("Đóng", "Close")}
              onClick={onClose}
              className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full border border-ink-tertiary/25 bg-surface-base text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink-primary dark:bg-surface-raised"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </header>

          {/* Scrollable 2-Column Body */}
          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(18rem,1fr)]">
              {/* Left: Clean Read-only Map Stage */}
              <div className="min-w-0">
                <MapLocationPicker
                  readOnly
                  disabled
                  value={point?.formatted ?? ""}
                  polygon={
                    plot.geometry?.type === "Polygon"
                      ? plot.geometry.coordinates
                      : undefined
                  }
                  onChange={() => {}}
                  height={380}
                />
              </div>

              {/* Right: GIS Metadata & Linked Seasons Sidebar */}
              <div className="min-w-0 space-y-4">
                <section className="space-y-3 rounded-xl border border-ink-tertiary/20 bg-surface-raised/35 p-4 dark:bg-surface-overlay/20">
                  <h4 className="font-display text-sm font-bold text-ink-primary">
                    {text("Thông tin định vị", "Location details")}
                  </h4>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg bg-surface-base p-2.5 dark:bg-surface-raised">
                      <span className="block text-[11px] text-ink-tertiary">
                        {text("Diện tích canh tác", "Cultivated area")}
                      </span>
                      <span className="mt-0.5 block font-mono text-sm font-bold text-ink-primary">
                        {Number(plot.areaHa).toFixed(2)} ha
                      </span>
                    </div>
                  </div>

                  <div className="rounded-lg bg-surface-base p-3 dark:bg-surface-raised">
                    <span className="block text-[11px] text-ink-tertiary">
                      {point?.isCentroid
                        ? text(
                            "Tâm đa giác (Vĩ độ, Kinh độ)",
                            "Polygon centroid (Lat, Lng)",
                          )
                        : text(
                            "Toạ độ GPS (Vĩ độ, Kinh độ)",
                            "GPS coordinates (Lat, Lng)",
                          )}
                    </span>
                    <span className="mt-0.5 block font-mono text-sm font-bold text-accent-primary">
                      {point?.formatted ?? "—"}
                    </span>
                  </div>

                  {point && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyCoords()}
                        className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs font-semibold text-ink-primary transition-colors hover:bg-surface-raised dark:bg-surface-raised"
                      >
                        {copied ? (
                          <>
                            <Check
                              size={14}
                              weight="bold"
                              aria-hidden="true"
                              className="text-accent-primary"
                            />
                            <span className="text-accent-primary">
                              {text("Đã sao chép", "Copied")}
                            </span>
                          </>
                        ) : (
                          <>
                            <Copy size={14} aria-hidden="true" />
                            <span>
                              {text("Sao chép toạ độ", "Copy coordinates")}
                            </span>
                          </>
                        )}
                      </button>

                      {googleMapsUrl && (
                        <a
                          href={googleMapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-accent-primary/35 bg-accent-primary/5 px-3 py-2 text-xs font-semibold text-accent-primary transition-colors hover:bg-accent-primary/10"
                        >
                          <span>
                            {text("Mở Google Maps", "Open in Google Maps")}
                          </span>
                          <ArrowSquareOut size={14} aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  )}
                </section>

                <PlotRelatedSeasons
                  key={plot.id}
                  plot={plot}
                  canWrite={canWrite}
                />
              </div>
            </div>
          </div>

          {/* Sticky Footer */}
          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-ink-tertiary/15 bg-surface-raised/60 px-5 py-3 dark:bg-surface-overlay/30">
            <span className="font-mono text-[11px] text-ink-tertiary">
              {text(
                "Chuẩn GeoJSON RFC 7946 · Hệ toạ độ WGS84",
                "GeoJSON RFC 7946 · WGS84",
              )}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-full border border-ink-tertiary/25 bg-surface-base px-4 py-2 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink-primary dark:bg-surface-raised"
              >
                {text("Đóng", "Close")}
              </button>
              {canWrite && (
                <button
                  type="button"
                  disabled={plot.canEdit === false}
                  onClick={() => onEdit(plot)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-accent-primary px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent-primary-dim disabled:cursor-not-allowed disabled:opacity-50 dark:text-ink-inverse"
                >
                  <PencilSimple size={14} aria-hidden="true" />
                  <span>{t("field.plot.editPlot", "Chỉnh sửa thửa này")}</span>
                </button>
              )}
            </div>
          </footer>
        </div>
      )}
    </Modal>
  );
}
