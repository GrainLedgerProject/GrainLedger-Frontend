import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDots, WarningCircle } from "@phosphor-icons/react";
import {
  cropCalendarEndpoints,
  type CropMilestoneInput,
} from "@/api/captureExtended";
import { farmerPortalEndpoints } from "@/api/farmerAccess";
import { useAuthStore } from "@/app/store/authStore";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";

export function FarmerCropCalendarPage() {
  const text = useWorkflowText();
  const cache = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id ?? "anon");
  const [plotSeasonId, setPlotSeasonId] = useState("");
  const [kind, setKind] = useState<CropMilestoneInput["kind"]>("SOWN");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evidenceRef, setEvidenceRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState("");

  const assignments = useQuery({
    queryKey: ["farmer-assignments", userId],
    queryFn: () => farmerPortalEndpoints.getAssignments(),
  });

  const calendar = useQuery({
    queryKey: ["crop-calendar-detail", userId, plotSeasonId],
    queryFn: () => cropCalendarEndpoints.getPlotSeasonCalendar(plotSeasonId),
    enabled: Boolean(plotSeasonId),
  });

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!plotSeasonId || !date) return;
    const latest = calendar.data?.milestones.find((m) => m.kind === kind);
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      await cropCalendarEndpoints.recordMilestone(plotSeasonId, {
        kind,
        date,
        expectedRevision: latest?.revision ?? 0,
        evidenceRef: evidenceRef.trim() || null,
      });
      setEvidenceRef("");
      setNotice(text("Đã lưu mốc mùa vụ.", "Crop milestone saved."));
      await cache.invalidateQueries({
        queryKey: ["crop-calendar-detail", userId, plotSeasonId],
      });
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
            {text("LỊCH MÙA VỤ NÔNG HỘ", "FARMER CROP CALENDAR")}
          </span>
        </div>
        <h1 className="mt-1 font-display text-2xl font-bold text-ink-primary">
          {text("Lịch mùa vụ & Mốc canh tác", "Crop calendar & milestones")}
        </h1>
      </header>

      <div className="max-w-md text-xs">
        <label className="space-y-1">
          <span className="block font-semibold text-ink-secondary">
            {text("Chọn thửa - vụ", "Select plot-season")}
          </span>
          <select
            value={plotSeasonId}
            onChange={(e) => setPlotSeasonId(e.target.value)}
            className="h-10 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 dark:bg-surface-raised"
          >
            <option value="">{text("— Chọn thửa - vụ —", "— Select plot-season —")}</option>
            {(assignments.data?.items ?? []).map((a) => (
              <option key={a.id} value={a.plotSeasonId}>
                {a.code ?? a.plotSeasonId} · {a.name} ({a.companyName})
              </option>
            ))}
          </select>
        </label>
      </div>

      <Feedback error={assignments.error ?? calendar.error ?? error} pending={calendar.isPending && Boolean(plotSeasonId)} />
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-functional-balanced-border bg-functional-balanced-bg px-4 py-2 text-xs font-semibold text-accent-primary"
        >
          {notice}
        </p>
      )}

      {calendar.data && (
        <div className="space-y-5">
          {calendar.data.warnings.length > 0 && (
            <div className="space-y-1 rounded-xl border border-functional-stale-border bg-functional-stale-bg/50 p-4 text-xs">
              {calendar.data.warnings.map((w, idx) => (
                <p key={idx} className="flex items-start gap-2">
                  <WarningCircle size={15} className="mt-0.5 shrink-0 text-accent-warning" />
                  <span>{w}</span>
                </p>
              ))}
            </div>
          )}

          {calendar.data.canRecordFarmerDates && (
            <section className="space-y-3 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 text-xs shadow-xs dark:bg-surface-raised">
              <h2 className="font-display text-sm font-bold text-ink-primary">
                {text("Ghi nhận mốc canh tác", "Record farming milestone")}
              </h2>
              <form onSubmit={(e) => void handleSave(e)} className="flex flex-wrap items-end gap-3">
                <label className="space-y-1">
                  <span className="block font-semibold text-ink-secondary">
                    {text("Loại mốc", "Milestone")}
                  </span>
                  <select
                    value={kind}
                    onChange={(e) =>
                      setKind(e.target.value as CropMilestoneInput["kind"])
                    }
                    className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
                  >
                    <option value="SOWN">{text("Ngày gieo sạ", "Sown date")}</option>
                    <option value="PLANNED_HARVEST">{text("Dự kiến thu hoạch", "Planned harvest")}</option>
                    <option value="HARVEST_REPORTED">{text("Đã thu hoạch", "Harvest reported")}</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="block font-semibold text-ink-secondary">
                    {text("Ngày", "Date")}
                  </span>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
                  />
                </label>
                <label className="min-w-[12rem] flex-1 space-y-1">
                  <span className="block font-semibold text-ink-secondary">
                    {text("Ghi chú / tham chiếu", "Evidence reference")}
                  </span>
                  <input
                    type="text"
                    value={evidenceRef}
                    onChange={(e) => setEvidenceRef(e.target.value)}
                    className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-9 rounded-full bg-accent-primary px-4 font-semibold text-ink-inverse disabled:opacity-50"
                >
                  {text("Lưu mốc", "Save milestone")}
                </button>
              </form>
            </section>
          )}

          <section className="space-y-2 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 text-xs shadow-xs dark:bg-surface-raised">
            <h2 className="font-display text-sm font-bold text-ink-primary">
              {text("Dòng thời gian sự kiện", "Timeline events")} ({calendar.data.status})
            </h2>
            {calendar.data.events.length === 0 ? (
              <p className="text-ink-secondary">{text("Chưa có sự kiện nào.", "No events recorded.")}</p>
            ) : (
              <ol className="divide-y divide-ink-tertiary/10">
                {calendar.data.events.map((ev, idx) => (
                  <li key={`${ev.kind}-${ev.date}-${idx}`} className="py-2.5">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="font-semibold text-ink-primary">{ev.label}</span>
                      <span className="font-mono text-[11px] text-ink-secondary">{ev.date}</span>
                    </div>
                    <p className="text-[11px] text-ink-secondary">
                      {ev.kind} · {ev.source}
                      {ev.reference ? ` · ${ev.reference}` : ""}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
