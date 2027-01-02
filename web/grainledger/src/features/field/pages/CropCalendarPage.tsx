import {useLocation} from "react-router-dom";
import {scheduleLabel} from "../model/scheduleLabel";
import { Fragment, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarDots,
  CaretLeft,
  CaretRight,
  ShieldCheck,
  WarningCircle,
} from "@phosphor-icons/react";
import { Link, useInRouterContext, useSearchParams } from "react-router-dom";
import { cropCalendarEndpoints, type CropCalendarOverviewItem } from "@/api/captureExtended";
import { procurementEndpoints } from "@/api/procurement";
import { collectPages } from "@/api/query";
import { useAuthStore } from "@/app/store/authStore";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { RecordDialog, RecordPagination, RecordQueryRefresh } from "@/shared/ui/RecordWorkspace";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { CropMonthCalendar } from "../components/CropMonthCalendar";
import { CropMilestoneDialog } from "../components/CropMilestoneDialog";
import { SeasonMonthCalendar } from "../components/SeasonMonthCalendar";
import { initialSeasonMonth, vietnamToday } from "../model/cropCalendarDates";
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

function seasonKey(item: CropCalendarOverviewItem) {
  return item.seasonId ?? JSON.stringify([item.seasonName, item.startsOn, item.endsOn]);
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
 const location=useLocation();
 return <CalendarContent key={location.key}/>;
}
function CalendarContent(){
  const text = useWorkflowText();
  const [searchParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const userKey = `${user?.id ?? "anon"}:${user?.organizationId ?? "none"}`;
  const [search, setSearch] = useState("");
  const [seasonId, setSeasonId] = useState("");
  const [view, setView] = useState<"list" | "month">("list");
  const [statusFilter, setStatusFilter] =
    useState<CropCalendarStatusFilter>("ALL");
  const [month, setMonth] = useState(currentMonth);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(
    () => searchParams.get("plotSeasonId") || "",
  );
  const [appointment, setAppointment] = useState<{ plot: CropCalendarOverviewItem; day: string } | null>(null);
  const seasons = useQuery({
    queryKey: ["crop-calendar-seasons", userKey],
    queryFn: () => collectPages((pagination) =>
      procurementEndpoints.getCropSeasons({ ...pagination, sortBy: "startsOn", sortDirection: "desc" }),
    ),
  });
  const seasonOptions = seasons.data ?? [];
  const calendarSeason = seasonOptions.find((season) => season.id === seasonId) ?? seasonOptions[0];

  const overview = useQuery({
    queryKey: ["crop-calendar-overview", userKey, page, search, from, to, seasonId],
    queryFn: () =>
      cropCalendarEndpoints.getOverview({
        from: from || undefined,
        to: to || undefined,
        q: search.trim() || undefined,
        bySeason: true,
        seasonId: seasonId || undefined,
        page,
        pageSize: 20,
      }),
    enabled: view === "list",
  });

  const detail = useQuery({
    queryKey: ["crop-calendar-detail", userKey, selectedId],
    queryFn: ({ signal }) => cropCalendarEndpoints.getPlotSeasonCalendar(selectedId, signal),
    enabled: view === "list" && Boolean(selectedId),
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
          <span
            data-ui-detail="secondary"
            className="text-xs font-semibold uppercase tracking-wider"
          >
            {text("LỊCH MÙA VỤ & THU HOẠCH", "CROP CALENDAR & HARVEST")}
          </span>
        </div>
        <div className="mt-1 flex items-start justify-between gap-3">
          <h1 className="min-w-0 font-display text-2xl font-bold text-ink-primary">
            {text("Tổng quan lịch mùa vụ", "Crop calendar overview")}
          </h1>
          <RecordQueryRefresh queries={[overview, seasons, detail]} />
        </div>
      </header>

      <Feedback error={seasons.error ?? (view === "list" ? overview.error : null)} />
      <div role="group" aria-label={text("Chế độ xem lịch mùa vụ", "Crop calendar view")} className="flex flex-wrap gap-2">
        <button type="button" className="record-button rounded-full aria-pressed:border-accent-primary aria-pressed:bg-accent-primary/10" aria-pressed={view === "list"}
          onClick={() => setView("list")}>
          {text("Danh sách thửa", "Plot list")}
        </button>
        <button type="button" className="record-button rounded-full aria-pressed:border-accent-primary aria-pressed:bg-accent-primary/10" aria-pressed={view === "month"}
          onClick={() => setView("month")}>
          <CalendarDots size={16} aria-hidden="true" />
          {text("Lịch tháng tổng hợp", "Season month calendar")}
        </button>
      </div>
      <div className="space-y-3 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-4 text-xs shadow-xs sm:p-5 dark:bg-surface-raised">
        <div className="flex flex-wrap items-end gap-3 text-xs">
          <label className="min-w-0 space-y-1">
            <span className="block font-semibold text-ink-secondary">
              {text("Vụ mùa", "Crop season")}
            </span>
            <select
              value={view === "month" ? calendarSeason?.id ?? "" : seasonId}
              disabled={view === "month" && !calendarSeason}
              onChange={(event) => {
                setSeasonId(event.target.value);
                setFrom("");
                setTo("");
                setPage(1);
                setStatusFilter("ALL");
              }}
              className="h-9 max-w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 dark:bg-surface-raised"
            >
              {view === "list" && (
                <option value="">{text("Tất cả vụ mùa", "All crop seasons")}</option>
              )}
              {view === "month" && !calendarSeason && (
                <option value="">{seasons.isPending ? text("Đang tải vụ mùa…", "Loading seasons…") : "—"}</option>
              )}
              {seasonOptions.map((season) => (
                <option key={season.id} value={season.id}>
                  {season.name} · {season.startsOn} – {season.endsOn}
                </option>
              ))}
            </select>
          </label>
          {view === "list" && <>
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
          </>}
        </div>
      </div>

      {view === "month" ? (
        calendarSeason ? (
          <SeasonMonthCalendar
            key={`${userKey}:${calendarSeason.id}`}
            seasonId={calendarSeason.id}
            seasonName={calendarSeason.name ?? ""}
            initialMonth={initialSeasonMonth(calendarSeason.startsOn, calendarSeason.endsOn, from ? from.slice(0, 7) : month)}
            userKey={userKey}
          />
        ) : seasons.isPending ? (
          <GrainLoader label={text("Đang tải vụ mùa…", "Loading seasons…")} />
        ) : seasons.isSuccess ? (
          <p className="rounded-xl border border-ink-tertiary/20 p-4 text-xs text-ink-secondary">
            {text("Chưa có vụ mùa nào để xem lịch.", "There are no crop seasons to display.")}
          </p>
        ) : null
      ) : (
        <>
      {/* Quick status filter tabs */}
      <div
        role="tablist"
        aria-label={text("Lọc trạng thái trên trang này", "Filter status on this page")}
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
              <th className="px-4 py-3">{text("Gieo sạ", "Sown")}</th>
              <th className="px-4 py-3">
                {text("Thu hoạch", "Harvest")}
              </th>
              <th className="px-4 py-3">{text("Phun cuối", "Last spray")}</th>
              <th className="px-4 py-3">
                {text("Thu mua", "Procurement")}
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
                  {text("Không có thửa–vụ nào khớp bộ lọc.", "No plot-seasons match the filters.")}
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
              visibleItems.map((item, index) => {
                const stageMeta = cropCalendarStatusMeta(item.status, text);
                const attentionMeta = item.attention
                  ? cropCalendarAttentionMeta(item.attention, text)
                  : null;
                const attentionCode = item.attention?.toUpperCase() ?? "";
                const previous = visibleItems[index - 1];
                const startsGroup = !previous || seasonKey(item) !== seasonKey(previous);

                return (
                  <Fragment key={item.plotSeasonId}>
                    {startsGroup && (
                      <tr className="bg-surface-raised dark:bg-surface-overlay">
                        <td colSpan={6} className="px-4 py-2.5">
                          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                            <h2 className="font-display text-sm font-bold text-ink-primary">{item.seasonName}</h2>
                            <span className="font-mono text-[11px] text-ink-secondary">
                              <time dateTime={item.startsOn}>{item.startsOn}</time> –{" "}
                              <time dateTime={item.endsOn}>{item.endsOn}</time>
                            </span>
                          </div>
                        </td>
                      </tr>
                    )}
                    <tr
                      className={
                        selectedId === item.plotSeasonId
                          ? "bg-accent-primary/5"
                          : undefined
                      }
                    >
                      <th scope="row" className="px-4 py-3 align-top">
                        <button
                          type="button"
                        aria-haspopup="dialog"
                          onClick={() => setSelectedId(item.plotSeasonId)}
                          className="cursor-pointer font-mono font-bold text-accent-primary hover:underline"
                        >
                          {item.plotCode}
                        </button>
                        <div className="text-[11px] font-normal text-ink-secondary">
                          {item.farmerCode} · {item.farmerName}
                        </div>
                      </th>
                      <td className="px-4 py-3 align-top font-mono text-[11px]">
                        {item.sownOn ?? "—"}
                      </td>
                      <td className="space-y-1 px-4 py-3 align-top text-[11px]">
                        {item.plannedHarvestOn && (
                          <div>{text("Dự kiến", "Planned")} <time className="font-mono" dateTime={item.plannedHarvestOn}>{item.plannedHarvestOn}</time></div>
                        )}
                        {item.reportedHarvestOn && (
                          <div>{text("Thực tế", "Reported")} <time className="font-mono" dateTime={item.reportedHarvestOn}>{item.reportedHarvestOn}</time></div>
                        )}
                        {!item.plannedHarvestOn && !item.reportedHarvestOn && "—"}
                      </td>
                      <td className="px-4 py-3 align-top font-mono text-[11px]">
                        {item.lastSprayOn ?? "—"} ({item.sprayCount})
                      </td>
                      <td className="space-y-1 px-4 py-3 align-top text-[11px]">
                        {item.scheduleStatus && item.scheduleStatus !== "NONE" && (
                          <div>
                            {scheduleLabel(item.scheduleStatus,text)} · {item.scheduleDate}
                            {item.scheduleStatus === "CONFIRMED" && item.scheduleDate &&
                              item.scheduleDate < (item.reportedHarvestOn || item.plannedHarvestOn || "") &&
                              <div className="text-accent-warning">{text("Cần hẹn lại sau thu hoạch","Reschedule after harvest")}</div>}
                          </div>
                        )}
                        {!item.scheduleStatus && item.plannedProcurementOn && (
                          <div>{text("Lịch hẹn", "Planned")} <time className="font-mono" dateTime={item.plannedProcurementOn}>{item.plannedProcurementOn}</time></div>
                        )}
                        {item.purchasedOn && (
                          <div>{text("Đã thu mua", "Purchased")} <time className="font-mono" dateTime={item.purchasedOn}>{item.purchasedOn}</time></div>
                        )}
                        {!item.scheduleDate && !item.plannedProcurementOn && !item.purchasedOn && "—"}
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
                                {item.procurementCount} {text("phiếu PRC", "PRC")}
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
                                  <span>
                                    {text("Sàng lọc ngay", "Screen now")}
                                  </span>
                                </PreharvestLink>
                              )}

                              {attentionCode === "APPOINTMENT_BEFORE_HARVEST" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAppointment({
                                      plot: item,
                                      day: item.reportedHarvestOn || item.plannedHarvestOn || vietnamToday(),
                                    })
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
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {overview.data && (
        <RecordPagination
          label={text("Danh sách thửa–vụ", "Plot-season list")}
          page={overview.data.page}
          count={overview.data.totalCount}
          hasMore={overview.data.hasMore}
          onPage={setPage}
        />
      )}

      {!selectedId && allItems.length > 0 && (
        <p className="text-center text-xs text-ink-secondary">
          {text(
            "Nhấp vào mã thửa ruộng trong bảng để xem lịch tháng chi tiết và hẹn lịch thu mua.",
            "Select a plot code in the table to view its monthly calendar and schedule procurement.",
          )}
        </p>
      )}

      {selectedId && (
        <RecordDialog
          title={text("Lịch tháng của thửa", "Plot monthly calendar")}
          subtitle={detail.data ? `${detail.data.plotCode} · ${detail.data.seasonName}` : undefined}
          icon={<CalendarDots size={22} aria-hidden="true" />}
          onClose={() => setSelectedId("")}
          wide
          dismissOnBackdrop
        >
          <Feedback error={detail.error} pending={detail.isPending} />
          {detail.data && (
            <CropMonthCalendar
              key={detail.data.plotSeasonId}
              calendar={detail.data}
              title={`${detail.data.plotCode} · ${detail.data.seasonName}`}
              milestoneUserKey={userKey}
              queries={[detail]}
            />
          )}
        </RecordDialog>
      )}
      {appointment && (
        <CropMilestoneDialog
          day={appointment.day}
          seasonName={appointment.plot.seasonName}
          userKey={userKey}
          plots={[appointment.plot]}
          canRecordCropDates={false}
          canPlanProcurement
          onClose={() => setAppointment(null)}
          onSaved={() => setAppointment(null)}
        />
      )}
        </>
      )}
    </div>
  );
}
