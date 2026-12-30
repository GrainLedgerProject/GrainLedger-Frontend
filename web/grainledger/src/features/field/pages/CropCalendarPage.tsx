import { useMemo, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDots,
  CaretLeft,
  CaretRight,
  ShieldCheck,
  WarningCircle,
} from "@phosphor-icons/react";
import { Link, useInRouterContext, useSearchParams } from "react-router-dom";
import { cropCalendarEndpoints } from "@/api/captureExtended";
import { useAuthStore } from "@/app/store/authStore";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { RecordQueryRefresh } from "@/shared/ui/RecordWorkspace";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { CropMonthCalendar } from "../components/CropMonthCalendar";
import {
  cropCalendarAttentionMeta,
  cropCalendarStatusMeta,
  matchesCropCalendarFilter,
  type CropCalendarStatusFilter,
} from "../model/cropCalendarStatus";
import {
  preharvestStatusBadge,
  preharvestStatusLabel,
} from "../model/preharvestStatus";
import { fieldPaths } from "../paths";

function currentMonth(): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
}

function shiftMonth(month: string, offset: number): string {
  const [year, value] = month.split("-").map(Number);
  return new Date(Date.UTC(year, value - 1 + offset, 1))
    .toISOString()
    .slice(0, 7);
}

function monthRange(month: string): { from: string; to: string } {
  const [year, value] = month.split("-").map(Number);
  const last = new Date(Date.UTC(year, value, 0)).getUTCDate();
  return {
    from: `${month}-01`,
    to: `${month}-${String(last).padStart(2, "0")}`,
  };
}

function PreharvestLink({
  plotSeasonId,
  className,
  children,
}: {
  plotSeasonId: string;
  className: string;
  children: React.ReactNode;
}) {
  const inRouter = useInRouterContext();
  const href = `${fieldPaths.preharvest}?plotSeasonId=${encodeURIComponent(plotSeasonId)}`;
  if (inRouter) {
    return (
      <Link to={href} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} className={className}>
      {children}
    </a>
  );
}

export function CropCalendarPage() {
  const text = useWorkflowText();
  const cache = useQueryClient();
  const [searchParams] = useSearchParams();
  const detailSectionRef = useRef<HTMLDivElement>(null);
  const user = useAuthStore((s) => s.user);
  const userKey = `${user?.id ?? "anon"}:${user?.organizationId ?? "none"}`;
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] =
    useState<CropCalendarStatusFilter>("ALL");
  const [month, setMonth] = useState(currentMonth);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(
    () => searchParams.get("plotSeasonId") || "",
  );
  const [appointmentDate, setAppointmentDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [evidenceRef, setEvidenceRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState("");

  const overview = useQuery({
    queryKey: ["crop-calendar-overview", userKey, page, search, from, to],
    queryFn: () =>
      cropCalendarEndpoints.getOverview({
        from: from || undefined,
        to: to || undefined,
        q: search.trim() || undefined,
        page,
        pageSize: 20,
      }),
  });

  const detail = useQuery({
    queryKey: ["crop-calendar-detail", userKey, selectedId],
    queryFn: () => cropCalendarEndpoints.getPlotSeasonCalendar(selectedId),
    enabled: Boolean(selectedId),
  });

  const allItems = useMemo(
    () => overview.data?.items ?? [],
    [overview.data?.items],
  );
  const filterCounts = useMemo(
    () => ({
      ALL: allItems.length,
      NEEDS_ATTENTION: allItems.filter((i) =>
        matchesCropCalendarFilter(i, "NEEDS_ATTENTION"),
      ).length,
      GROWING: allItems.filter((i) => matchesCropCalendarFilter(i, "GROWING"))
        .length,
      HARVEST: allItems.filter((i) => matchesCropCalendarFilter(i, "HARVEST"))
        .length,
      PURCHASED: allItems.filter((i) =>
        matchesCropCalendarFilter(i, "PURCHASED"),
      ).length,
    }),
    [allItems],
  );
  const visibleItems = useMemo(
    () =>
      allItems.filter((item) => matchesCropCalendarFilter(item, statusFilter)),
    [allItems, statusFilter],
  );

  const applyMonth = (nextMonth: string) => {
    const range = monthRange(nextMonth);
    setMonth(nextMonth);
    setFrom(range.from);
    setTo(range.to);
    setPage(1);
  };

  const openAppointmentEditor = (
    plotSeasonId: string,
    suggestedDate?: string | null,
  ) => {
    setSelectedId(plotSeasonId);
    if (suggestedDate) setAppointmentDate(suggestedDate);
    setTimeout(() => {
      detailSectionRef.current?.scrollIntoView?.({
        behavior: "smooth",
        block: "start",
      });
    }, 80);
  };

  const handlePlanProcurement = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail.data) return;
    const latest = detail.data.milestones.find(
      (m) => m.kind === "PLANNED_PROCUREMENT",
    );
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      await cropCalendarEndpoints.recordMilestone(detail.data.plotSeasonId, {
        kind: "PLANNED_PROCUREMENT",
        date: appointmentDate,
        expectedRevision: latest?.revision ?? 0,
        evidenceRef: evidenceRef.trim() || null,
      });
      setEvidenceRef("");
      setNotice(
        text("Đã lưu lịch hẹn thu mua.", "Procurement appointment saved."),
      );
      await Promise.all([
        cache.invalidateQueries({
          queryKey: ["crop-calendar-overview", userKey],
        }),
        cache.invalidateQueries({
          queryKey: ["crop-calendar-detail", userKey, selectedId],
        }),
      ]);
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  };

  const statusTabs: Array<{ id: CropCalendarStatusFilter; label: string }> = [
    { id: "ALL", label: text("Tất cả", "All") },
    { id: "NEEDS_ATTENTION", label: text("Cần chú ý", "Needs attention") },
    { id: "GROWING", label: text("Đang canh tác", "Growing") },
    { id: "HARVEST", label: text("Sắp / đã thu hoạch", "Harvest") },
    { id: "PURCHASED", label: text("Đã thu mua", "Purchased") },
  ];

  return (
    <div className="space-y-6 pb-8">
      <header className="border-b border-ink-tertiary/15 pb-4">
        <div className="flex items-center gap-2 text-accent-primary">
          <CalendarDots size={18} weight="bold" aria-hidden="true" />
          <span className="text-xs font-semibold uppercase tracking-wider">
            {text("LỊCH MÙA VỤ & THU HOẠCH", "CROP CALENDAR & HARVEST")}
          </span>
        </div>
        <div className="mt-1 flex items-start justify-between gap-3">
          <h1 className="min-w-0 font-display text-2xl font-bold text-ink-primary">
            {text("Tổng quan lịch mùa vụ", "Crop calendar overview")}
          </h1>
          <RecordQueryRefresh queries={[overview, detail]} />
        </div>
      </header>

      <Feedback error={overview.error ?? detail.error ?? error} />
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-functional-balanced-border bg-functional-balanced-bg px-4 py-2 text-xs font-semibold text-accent-primary"
        >
          {notice}
        </p>
      )}

      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="space-y-1">
          <span className="block font-semibold text-ink-secondary">
            {text("Tìm kiếm", "Search")}
          </span>
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={text(
              "Tìm theo mã thửa, nông hộ...",
              "Search plot or farmer...",
            )}
            className="h-9 w-64 rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 dark:bg-surface-raised"
          />
        </label>
        <div className="space-y-1">
          <span className="block font-semibold text-ink-secondary">
            {text("Chọn nhanh tháng", "Quick month")}
          </span>
          <div className="inline-flex h-9 items-center gap-1 rounded-lg border border-ink-tertiary/25 bg-surface-base px-1.5 dark:bg-surface-raised">
            <button
              type="button"
              aria-label={text("Tháng trước", "Previous month")}
              onClick={() => applyMonth(shiftMonth(month, -1))}
              className="rounded p-1 text-ink-secondary hover:bg-surface-raised hover:text-ink-primary"
            >
              <CaretLeft size={14} weight="bold" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => applyMonth(month)}
              className="min-w-[4.5rem] font-mono font-semibold text-ink-primary hover:text-accent-primary"
            >
              {month.slice(5)}/{month.slice(0, 4)}
            </button>
            <button
              type="button"
              aria-label={text("Tháng sau", "Next month")}
              onClick={() => applyMonth(shiftMonth(month, 1))}
              className="rounded p-1 text-ink-secondary hover:bg-surface-raised hover:text-ink-primary"
            >
              <CaretRight size={14} weight="bold" aria-hidden="true" />
            </button>
          </div>
        </div>
        <label className="space-y-1">
          <span className="block font-semibold text-ink-secondary">
            {text("Từ ngày", "From")}
          </span>
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 dark:bg-surface-raised"
          />
        </label>
        <label className="space-y-1">
          <span className="block font-semibold text-ink-secondary">
            {text("Đến ngày", "To")}
          </span>
          <input
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 dark:bg-surface-raised"
          />
        </label>
        {(from || to) && (
          <button
            type="button"
            onClick={() => {
              setFrom("");
              setTo("");
              setPage(1);
            }}
            className="h-9 rounded-lg border border-ink-tertiary/25 px-3 font-semibold text-ink-secondary hover:bg-surface-raised"
          >
            {text("Xóa lọc ngày", "Clear dates")}
          </button>
        )}
      </div>

      {/* Quick status filter tabs */}
      <div
        role="tablist"
        aria-label={text("Lọc theo trạng thái mùa vụ", "Filter by crop status")}
        className="flex flex-wrap gap-2 text-xs"
      >
        {statusTabs.map((tab) => {
          const active = statusFilter === tab.id;
          const isAttention = tab.id === "NEEDS_ATTENTION";
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStatusFilter(tab.id)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 font-semibold transition-colors ${
                active
                  ? isAttention
                    ? "bg-accent-warning text-white dark:text-ink-inverse"
                    : "bg-accent-primary text-ink-inverse"
                  : "border border-ink-tertiary/25 bg-surface-base text-ink-secondary hover:bg-surface-raised dark:bg-surface-raised"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none ${
                  active
                    ? "bg-white/25 text-current"
                    : "bg-surface-raised text-ink-tertiary dark:bg-surface-overlay"
                }`}
              >
                {filterCounts[tab.id]}
              </span>
            </button>
          );
        })}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-ink-tertiary/20 bg-surface-base shadow-xs dark:bg-surface-raised">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="border-b border-ink-tertiary/15 bg-surface-raised text-[11px] uppercase text-ink-secondary dark:bg-surface-overlay">
            <tr>
              <th className="px-4 py-3">
                {text("Thửa / Nông hộ", "Plot / Farmer")}
              </th>
              <th className="px-4 py-3">{text("Vụ mùa", "Season")}</th>
              <th className="px-4 py-3">
                {text("Gieo / Thu hoạch", "Sown / Harvest")}
              </th>
              <th className="px-4 py-3">{text("Phun cuối", "Last spray")}</th>
              <th className="px-4 py-3">
                {text("Hẹn thu mua", "Appointment")}
              </th>
              <th className="px-4 py-3">{text("Trạng thái", "Status")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-tertiary/10">
            {overview.isPending ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center">
                  <div className="flex justify-center">
                    <GrainLoader
                      label={text(
                        "Đang tải lịch mùa vụ...",
                        "Loading crop calendar...",
                      )}
                    />
                  </div>
                </td>
              </tr>
            ) : allItems.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-10 text-center text-ink-secondary"
                >
                  {text(
                    "Chưa có thửa–vụ nào trong khoảng thời gian này.",
                    "No plot-seasons found in this date range.",
                  )}
                </td>
              </tr>
            ) : visibleItems.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-10 text-center text-ink-secondary"
                >
                  <p>
                    {text(
                      "Không có thửa–vụ nào khớp trạng thái đã chọn.",
                      "No plot-seasons match the selected status.",
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => setStatusFilter("ALL")}
                    className="mt-2 cursor-pointer rounded-full border border-ink-tertiary/25 px-3 py-1 text-xs font-semibold text-accent-primary hover:bg-surface-raised"
                  >
                    {text("Hiện tất cả", "Show all")}
                  </button>
                </td>
              </tr>
            ) : (
              visibleItems.map((item) => {
                const stageMeta = cropCalendarStatusMeta(item.status, text);
                const attentionMeta = item.attention
                  ? cropCalendarAttentionMeta(item.attention, text)
                  : null;
                const attentionCode = item.attention?.toUpperCase() ?? "";

                return (
                  <tr
                    key={item.plotSeasonId}
                    className={
                      selectedId === item.plotSeasonId
                        ? "bg-accent-primary/5"
                        : undefined
                    }
                  >
                    <th scope="row" className="px-4 py-3 align-top">
                      <button
                        type="button"
                        onClick={() => setSelectedId(item.plotSeasonId)}
                        className="cursor-pointer font-mono font-bold text-accent-primary hover:underline"
                      >
                        {item.plotCode}
                      </button>
                      <div className="text-[11px] font-normal text-ink-secondary">
                        {item.farmerCode} · {item.farmerName}
                      </div>
                    </th>
                    <td className="px-4 py-3 align-top">{item.seasonName}</td>
                    <td className="px-4 py-3 align-top font-mono text-[11px]">
                      {item.sownOn ?? "—"} /{" "}
                      {item.reportedHarvestOn ?? item.plannedHarvestOn ?? "—"}
                    </td>
                    <td className="px-4 py-3 align-top font-mono text-[11px]">
                      {item.lastSprayOn ?? "—"} ({item.sprayCount})
                    </td>
                    <td className="px-4 py-3 align-top font-mono text-[11px]">
                      {item.plannedProcurementOn ?? "—"}
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="space-y-1.5">
                        {/* Layer 1: Crop lifecycle stage */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge
                            status={stageMeta.badge}
                            label={stageMeta.label}
                            size="sm"
                          />
                          {item.procurementCount > 0 && (
                            <span className="rounded-full bg-surface-raised px-2 py-0.5 font-mono text-[10px] font-semibold text-ink-secondary dark:bg-surface-overlay">
                              {item.procurementCount}{" "}
                              {text("phiếu PRC", "PRC")}
                            </span>
                          )}
                        </div>

                        {/* Layer 2: Actionable attention alert OR screening status */}
                        {attentionMeta ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              title={attentionMeta.hint ?? undefined}
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                                attentionMeta.tone === "danger"
                                  ? "border-functional-rejected-border bg-functional-rejected-bg text-accent-danger"
                                  : "border-functional-stale-border bg-functional-stale-bg/80 text-accent-warning"
                              }`}
                            >
                              <WarningCircle
                                size={12}
                                weight="fill"
                                aria-hidden="true"
                                className="shrink-0"
                              />
                              <span>{attentionMeta.label}</span>
                            </span>

                            {attentionCode === "SCREENING_NOT_RECORDED" && (
                              <PreharvestLink
                                plotSeasonId={item.plotSeasonId}
                                className="inline-flex items-center gap-1 rounded-md border border-accent-primary/35 bg-accent-primary/5 px-2 py-0.5 text-[11px] font-semibold text-accent-primary transition-colors hover:bg-accent-primary/10"
                              >
                                <ShieldCheck
                                  size={12}
                                  weight="bold"
                                  aria-hidden="true"
                                />
                                <span>{text("Sàng lọc ngay", "Screen now")}</span>
                              </PreharvestLink>
                            )}

                            {attentionCode === "APPOINTMENT_BEFORE_HARVEST" && (
                              <button
                                type="button"
                                onClick={() =>
                                  openAppointmentEditor(
                                    item.plotSeasonId,
                                    item.reportedHarvestOn ||
                                      item.plannedHarvestOn,
                                  )
                                }
                                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-accent-primary/35 bg-accent-primary/5 px-2 py-0.5 text-[11px] font-semibold text-accent-primary transition-colors hover:bg-accent-primary/10"
                              >
                                <CalendarDots size={12} aria-hidden="true" />
                                <span>
                                  {text("Đổi lịch hẹn", "Adjust appointment")}
                                </span>
                              </button>
                            )}

                            {attentionCode === "HARVEST_DATE_MISSING" && (
                              <span className="text-[11px] text-ink-tertiary">
                                {text(
                                  "Chờ nông hộ cập nhật mốc",
                                  "Waiting for harvest date",
                                )}
                              </span>
                            )}
                          </div>
                        ) : item.recordedReviewStatus ? (
                          <PreharvestLink
                            plotSeasonId={item.plotSeasonId}
                            className="inline-flex items-center gap-1 hover:opacity-85"
                          >
                            <StatusBadge
                              status={preharvestStatusBadge(
                                item.recordedReviewStatus,
                              )}
                              label={preharvestStatusLabel(
                                item.recordedReviewStatus,
                                text,
                              )}
                              size="sm"
                            />
                          </PreharvestLink>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {overview.data && (page > 1 || overview.data.hasMore) && (
        <div className="flex justify-end gap-2 text-xs">
          <button
            type="button"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
            className="rounded-lg border border-ink-tertiary/25 px-3 py-1.5 font-semibold disabled:opacity-40"
          >
            {text("Trang trước", "Previous")}
          </button>
          <button
            type="button"
            disabled={!overview.data.hasMore}
            onClick={() => setPage(page + 1)}
            className="rounded-lg border border-ink-tertiary/25 px-3 py-1.5 font-semibold disabled:opacity-40"
          >
            {text("Trang sau", "Next")}
          </button>
        </div>
      )}

      {!selectedId && allItems.length > 0 && (
        <p className="text-center text-xs text-ink-secondary">
          {text(
            "Nhấp vào mã thửa ruộng trong bảng để xem lịch tháng chi tiết và hẹn lịch thu mua.",
            "Select a plot code in the table to view its monthly calendar and schedule procurement.",
          )}
        </p>
      )}

      <div ref={detailSectionRef}>
        {selectedId && detail.data && (
          <div className="space-y-4">
            <CropMonthCalendar
              key={detail.data.plotSeasonId}
              calendar={detail.data}
              title={`${detail.data.plotCode} · ${detail.data.seasonName}`}
            />

            {detail.data.canPlanProcurement && (
              <form
                onSubmit={(e) => void handlePlanProcurement(e)}
                className="flex flex-wrap items-end gap-3 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-4 text-xs shadow-xs dark:bg-surface-raised"
              >
                <label className="space-y-1">
                  <span className="block font-semibold text-ink-secondary">
                    {text("Ngày hẹn thu mua", "Planned procurement date")}
                  </span>
                  <input
                    type="date"
                    required
                    value={appointmentDate}
                    onChange={(e) => setAppointmentDate(e.target.value)}
                    className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 dark:bg-surface-overlay"
                  />
                </label>
                <label className="min-w-[12rem] flex-1 space-y-1">
                  <span className="block font-semibold text-ink-secondary">
                    {text("Ghi chú", "Reference")}
                  </span>
                  <input
                    type="text"
                    value={evidenceRef}
                    onChange={(e) => setEvidenceRef(e.target.value)}
                    className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 dark:bg-surface-overlay"
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-9 rounded-full bg-accent-primary px-4 font-semibold text-ink-inverse disabled:opacity-50"
                >
                  {text("Lưu hẹn thu mua", "Save appointment")}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
