import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDots, WarningCircle } from "@phosphor-icons/react";
import { cropCalendarEndpoints } from "@/api/captureExtended";
import { useAuthStore } from "@/app/store/authStore";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";

export function CropCalendarPage() {
  const text = useWorkflowText();
  const cache = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const userKey = `${user?.id ?? "anon"}:${user?.organizationId ?? "none"}`;
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState("");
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
      setNotice(text("Đã lưu lịch hẹn thu mua.", "Procurement appointment saved."));
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["crop-calendar-overview", userKey] }),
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

  return (
    <div className="space-y-6 pb-8">
      <header className="border-b border-ink-tertiary/15 pb-4">
        <div className="flex items-center gap-2 text-accent-primary">
          <CalendarDots size={18} weight="bold" aria-hidden="true" />
          <span className="text-xs font-semibold uppercase tracking-wider">
            {text("LỊCH MÙA VỤ & THU HOẠCH", "CROP CALENDAR & HARVEST")}
          </span>
        </div>
        <h1 className="mt-1 font-display text-2xl font-bold text-ink-primary">
          {text("Tổng quan lịch mùa vụ", "Crop calendar overview")}
        </h1>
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
            placeholder={text("Tìm theo mã thửa, nông hộ...", "Search plot or farmer...")}
            className="h-9 w-64 rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 dark:bg-surface-raised"
          />
        </label>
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

      <div className="overflow-x-auto rounded-2xl border border-ink-tertiary/20 bg-surface-base shadow-xs dark:bg-surface-raised">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="border-b border-ink-tertiary/15 bg-surface-raised text-[11px] uppercase text-ink-secondary dark:bg-surface-overlay">
            <tr>
              <th className="px-4 py-3">{text("Thửa / Nông hộ", "Plot / Farmer")}</th>
              <th className="px-4 py-3">{text("Vụ mùa", "Season")}</th>
              <th className="px-4 py-3">{text("Gieo / Thu hoạch", "Sown / Harvest")}</th>
              <th className="px-4 py-3">{text("Phun cuối", "Last spray")}</th>
              <th className="px-4 py-3">{text("Hẹn thu mua", "Appointment")}</th>
              <th className="px-4 py-3">{text("Trạng thái", "Status")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-tertiary/10">
            {overview.isPending ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center">
                  <div className="flex justify-center">
                    <GrainLoader
                      label={text("Đang tải lịch mùa vụ...", "Loading crop calendar...")}
                    />
                  </div>
                </td>
              </tr>
            ) : (overview.data?.items ?? []).length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-ink-secondary">
                  {text(
                    "Chưa có thửa–vụ nào trong khoảng thời gian này.",
                    "No plot-seasons found in this date range.",
                  )}
                </td>
              </tr>
            ) : (
              (overview.data?.items ?? []).map((item) => (
              <tr
                key={item.plotSeasonId}
                className={
                  selectedId === item.plotSeasonId ? "bg-accent-primary/5" : undefined
                }
              >
                <th scope="row" className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setSelectedId(item.plotSeasonId)}
                    className="font-mono font-bold text-accent-primary hover:underline"
                  >
                    {item.plotCode}
                  </button>
                  <div className="text-[11px] font-normal text-ink-secondary">
                    {item.farmerCode} · {item.farmerName}
                  </div>
                </th>
                <td className="px-4 py-3">{item.seasonName}</td>
                <td className="px-4 py-3 font-mono text-[11px]">
                  {item.sownOn ?? "—"} / {item.reportedHarvestOn ?? item.plannedHarvestOn ?? "—"}
                </td>
                <td className="px-4 py-3 font-mono text-[11px]">
                  {item.lastSprayOn ?? "—"} ({item.sprayCount})
                </td>
                <td className="px-4 py-3 font-mono text-[11px]">
                  {item.plannedProcurementOn ?? "—"}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge
                    status={item.attention ? "STALE" : "ACTIVE"}
                    label={item.attention || item.status}
                    size="sm"
                  />
                </td>
              </tr>
              ))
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

      {selectedId && detail.data && (
        <section className="space-y-4 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 text-xs shadow-xs dark:bg-surface-raised">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-tertiary/15 pb-3">
            <h2 className="font-display text-base font-bold text-ink-primary">
              {detail.data.plotCode} · {detail.data.seasonName}
            </h2>
            <StatusBadge status="ACTIVE" label={detail.data.status} size="sm" />
          </div>
          {detail.data.warnings.length > 0 && (
            <div className="space-y-1 rounded-xl border border-functional-stale-border bg-functional-stale-bg/50 p-3">
              {detail.data.warnings.map((w, idx) => (
                <p key={idx} className="flex items-start gap-2">
                  <WarningCircle size={15} className="mt-0.5 shrink-0 text-accent-warning" />
                  <span>{w}</span>
                </p>
              ))}
            </div>
          )}
          {detail.data.canPlanProcurement && (
            <form
              onSubmit={(e) => void handlePlanProcurement(e)}
              className="flex flex-wrap items-end gap-3 rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-3"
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
          <ol className="divide-y divide-ink-tertiary/10">
            {detail.data.events.map((ev, idx) => (
              <li key={`${ev.kind}-${ev.date}-${idx}`} className="py-2">
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-semibold text-ink-primary">{ev.label}</span>
                  <span className="font-mono text-[11px] text-ink-secondary">{ev.date}</span>
                </div>
                <p className="text-[11px] text-ink-secondary">
                  {ev.kind} · {ev.source}
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
