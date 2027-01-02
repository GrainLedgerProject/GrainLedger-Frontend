import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarDots,
  CaretLeft,
  CaretRight,
  Plus,
} from "@phosphor-icons/react";
import {
  cropCalendarEndpoints,
  type SeasonCalendarEvent,
} from "@/api/captureExtended";
import { RecordDialog, RecordQueryRefresh } from "@/shared/ui/RecordWorkspace";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import {
  calendarMonthCells,
  formatCalendarMonth,
  shiftCalendarMonth,
  vietnamToday,
} from "../model/cropCalendarDates";
import { CropMilestoneDialog } from "./CropMilestoneDialog";
import { CropMonthCalendar } from "./CropMonthCalendar";

const kinds: Record<string, [vi: string, en: string, tone: string]> = {
  SOWN: [
    "Gieo sạ",
    "Sowing",
    "border-accent-primary/30 bg-accent-primary/10 text-accent-primary",
  ],
  SPRAY: [
    "Phun thuốc",
    "Spraying",
    "border-accent-danger/30 bg-functional-rejected-bg text-accent-danger",
  ],
  PHI_END: [
    "Hết PHI tham khảo",
    "Reference PHI end",
    "border-functional-stale-border bg-functional-stale-bg text-accent-warning",
  ],
  PLANNED_HARVEST: [
    "Dự kiến thu hoạch",
    "Planned harvest",
    "border-functional-stale-border bg-functional-stale-bg text-accent-warning",
  ],
  HARVEST_REPORTED: [
    "Đã báo thu hoạch",
    "Reported harvest",
    "border-functional-balanced-border bg-functional-balanced-bg text-accent-primary",
  ],
  HARVEST_ON_PRC: [
    "Thu hoạch trên phiếu",
    "Harvest on receipt",
    "border-functional-balanced-border bg-functional-balanced-bg text-accent-primary",
  ],
  PROCUREMENT_PROPOSAL:["Chờ phản hồi lịch nhận","Pending collection","border-accent-warning/30 bg-accent-warning/10 text-accent-warning"],
  PLANNED_PROCUREMENT: [
    "Hẹn thu mua",
    "Procurement appointment",
    "border-accent-info/30 bg-accent-info/10 text-accent-info",
  ],
  PROCUREMENT: [
    "Đã thu mua",
    "Purchased",
    "border-accent-info/30 bg-accent-info/10 text-accent-info",
  ],
};

type Panel =
  | { type: "day" | "record"; date: string }
  | { type: "event"; event: SeasonCalendarEvent };
const earliestMonth = "0001-02";
const latestMonth = "9999-11";

export function SeasonMonthCalendar({
  seasonId,
  seasonName,
  initialMonth,
  userKey,
}: {
  seasonId: string;
  seasonName: string;
  initialMonth: string;
  userKey: string;
}) {
  const text = useWorkflowText();
  const [month, setMonth] = useState(initialMonth);
  const [view, setView] = useState<"month" | "timeline">("month");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [notice, setNotice] = useState("");
  const calendar = useQuery({
    queryKey: [
      "crop-calendar-season-month",
      userKey,
      seasonId,
      view === "month" ? month : "timeline",
    ],
    queryFn: ({ signal }) =>
      view === "month"
        ? cropCalendarEndpoints.getSeasonMonth(seasonId, `${month}-01`, signal)
        : cropCalendarEndpoints.getSeasonMonth(
            seasonId,
            `${initialMonth}-01`,
            signal,
            true,
          ),
  });
  const plotSeasonId = panel?.type === "event" ? panel.event.plotSeasonId : "";
  const detail = useQuery({
    queryKey: ["crop-calendar-detail", userKey, plotSeasonId],
    queryFn: ({ signal }) =>
      cropCalendarEndpoints.getPlotSeasonCalendar(plotSeasonId, signal),
    enabled: Boolean(plotSeasonId),
  });
  const plots = useMemo(
    () =>
      new Map(calendar.data?.plots.map((plot) => [plot.plotSeasonId, plot])),
    [calendar.data],
  );
  const eventsByDay = useMemo(() => {
    const grouped = new Map<string, SeasonCalendarEvent[]>();
    for (const event of calendar.data?.events ?? []) {
      const day = grouped.get(event.date) ?? [];
      day.push(event);
      grouped.set(event.date, day);
    }
    return new Map([...grouped].sort(([a], [b]) => a.localeCompare(b)));
  }, [calendar.data]);
  const cells = calendarMonthCells(month);
  const day = panel?.type === "event" ? panel.event.date : panel?.date;
  const today = vietnamToday();
  const canRecordCropDates = Boolean(calendar.data?.canRecordCropDates ?? calendar.data?.canRecordFarmerDates);
  const canRecord = Boolean(
    (canRecordCropDates || calendar.data?.canPlanProcurement) && plots.size,
  );
  const weekdays = [
    text("T2", "Mon"),
    text("T3", "Tue"),
    text("T4", "Wed"),
    text("T5", "Thu"),
    text("T6", "Fri"),
    text("T7", "Sat"),
    text("CN", "Sun"),
  ];

  function changeMonth(nextMonth: string) {
    if (
      /^\d{4}-\d{2}$/.test(nextMonth) &&
      nextMonth >= earliestMonth &&
      nextMonth <= latestMonth
    ) {
      setPanel(null);
      setNotice("");
      setMonth(nextMonth);
    }
  }

  function canRecordOnDay(date: string) {
    if (!canRecord) return false;
    const { startsOn, endsOn } = calendar.data ?? {};
    return (
      calendar.data?.canPlanProcurement ||
      ((!startsOn || date >= startsOn) && (!endsOn || date <= endsOn))
    );
  }

  function eventButton(event: SeasonCalendarEvent) {
    const [vi, en, tone] = kinds[event.kind] ?? [
      event.kind,
      event.kind,
      "border-ink-tertiary/20",
    ];
    const plot = plots.get(event.plotSeasonId);
    return (
      <button
        key={`${event.kind}:${event.sourceId}:${event.plotSeasonId}:${event.date}`}
        type="button"
        onClick={() => setPanel({ type: "event", event })}
        className={`block w-full rounded-md border px-1.5 py-1 text-left text-[11px] font-semibold hover:opacity-80 ${tone}`}
        title={plot?.farmerName}
      >
        {text(vi, en)} · {plot?.plotCode ?? event.plotSeasonId}
        {event.productName ? ` · ${event.productName}` : ""}
      </button>
    );
  }

  return (
    <section className="space-y-3 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-3 sm:p-5 dark:bg-surface-raised">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-ink-primary">
            {seasonName}
          </h2>
          {calendar.data && (
            <p className="text-xs text-ink-secondary">
              {text(
                `${plots.size} thửa · ${calendar.data.events.length} mốc ${view === "month" ? "trong tháng" : "cả vụ"}`,
                `${plots.size} plots · ${calendar.data.events.length} events ${view === "month" ? "this month" : "across the season"}`,
              )}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          {view === "month" && (
            <div className="text-xs inline-flex items-center gap-1 rounded-full border border-ink-tertiary/20 px-1 py-0.5">
              <button
                type="button"
                aria-label={text("Tháng trước", "Previous month")}
                onClick={() => changeMonth(shiftCalendarMonth(month, -1))}
                className="rounded-full p-1 text-ink-secondary hover:bg-surface-raised hover:text-ink-primary"
              >
                <CaretLeft size={14} weight="bold" aria-hidden="true" />
              </button>
              <strong className="min-w-[4.5rem] text-center font-mono text-ink-primary">
                {formatCalendarMonth(month)}
              </strong>
              <button
                type="button"
                aria-label={text("Tháng sau", "Next month")}
                onClick={() => changeMonth(shiftCalendarMonth(month, 1))}
                className="rounded-full p-1 text-ink-secondary hover:bg-surface-raised hover:text-ink-primary"
              >
                <CaretRight size={14} weight="bold" aria-hidden="true" />
              </button>
            </div>
          )}
          <div
            role="group"
            aria-label={text("Chế độ xem mốc", "Event view")}
            className="inline-flex rounded-full border border-ink-tertiary/20 bg-surface-raised p-0.5 dark:bg-surface-overlay"
          >
            <button
              type="button"
              aria-pressed={view === "month"}
              onClick={() => setView("month")}
              className="rounded-full px-3 py-1 text-xs font-semibold aria-pressed:bg-accent-primary aria-pressed:text-ink-inverse"
            >
              {text("Lịch tháng", "Month")}
            </button>
            <button
              type="button"
              aria-pressed={view === "timeline"}
              onClick={() => setView("timeline")}
              className="rounded-full px-3 py-1 text-xs font-semibold aria-pressed:bg-accent-primary aria-pressed:text-ink-inverse"
            >
              {text("Dòng thời gian", "Timeline")}
            </button>
          </div>

          <RecordQueryRefresh queries={[calendar]} />
        </div>
      </header>
      <Feedback error={calendar.error} pending={calendar.isPending} />
      {notice && (
        <p role="status" className="text-xs font-semibold text-accent-primary">
          {notice}
        </p>
      )}
      {calendar.data && view === "month" && (
        <div
          className="overflow-x-auto"
          tabIndex={0}
          role="region"
          aria-label={text("Lịch tháng tổng hợp", "Season month calendar")}
        >
          <table
            className="w-full min-w-[42rem] table-fixed border-separate border-spacing-1 text-xs"
            aria-label={text(
              `Lịch tháng ${formatCalendarMonth(month)}`,
              `Calendar ${formatCalendarMonth(month)}`,
            )}
          >
            <thead>
              <tr>
                {weekdays.map((weekday) => (
                  <th
                    key={weekday}
                    scope="col"
                    className="rounded bg-surface-raised py-1.5 text-ink-secondary dark:bg-surface-overlay"
                  >
                    {weekday}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: cells.length / 7 }, (_, week) => (
                <tr key={week}>
                  {cells.slice(week * 7, (week + 1) * 7).map((date, index) => {
                    const events = date ? (eventsByDay.get(date) ?? []) : [];
                    return (
                      <td
                        key={date ?? index}
                        className={`h-24 rounded-lg border p-1 align-top ${date === today ? "border-accent-primary/60 bg-accent-primary/5" : "border-ink-tertiary/15"}`}
                      >
                        {date && (
                          <div className="space-y-1">
                            <button
                              type="button"
                              aria-label={text(`Ngày ${date}`, `Day ${date}`)}
                              aria-current={date === today ? "date" : undefined}
                              onClick={() => setPanel({ type: "day", date })}
                              className="flex w-full items-center justify-between rounded px-1 py-1 font-mono font-bold text-ink-primary hover:bg-surface-raised dark:hover:bg-surface-overlay"
                            >
                              {Number(date.slice(-2))}
                              {canRecordOnDay(date) && (
                                <Plus
                                  size={12}
                                  className="text-accent-primary"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                            {events.slice(0, 3).map(eventButton)}
                            {events.length > 3 && (
                              <button
                                type="button"
                                className="px-1 text-[11px] font-semibold text-accent-primary hover:underline"
                                onClick={() => setPanel({ type: "day", date })}
                              >
                                {text(
                                  `+ ${events.length - 3} mốc`,
                                  `+ ${events.length - 3} more`,
                                )}
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {calendar.data && view === "timeline" && (
        <section
          aria-label={text("Dòng thời gian cả vụ", "Full season timeline")}
          className="space-y-3"
        >
          {eventsByDay.size === 0 && (
            <p className="rounded-lg border border-ink-tertiary/15 p-4 text-xs text-ink-secondary">
              {text("Vụ này chưa có mốc nào.", "This season has no events.")}
            </p>
          )}
          {Array.from(eventsByDay, ([date, events]) => (
            <div
              key={date}
              className="grid gap-2 rounded-lg border border-ink-tertiary/15 p-3 sm:grid-cols-[8rem_minmax(0,1fr)]"
            >
              <button
                type="button"
                onClick={() => setPanel({ type: "day", date })}
                className="self-start text-left font-mono text-xs font-semibold text-accent-primary hover:underline"
              >
                <time dateTime={date}>{date}</time>
              </button>
              <div className="grid gap-1 sm:grid-cols-2">
                {events.map(eventButton)}
              </div>
            </div>
          ))}
        </section>
      )}

      {panel && day && panel.type !== "record" && (
        <RecordDialog
          title={
            panel.type === "event"
              ? text("Chi tiết thửa–vụ", "Plot-season detail")
              : text(`Ngày ${day}`, `Day ${day}`)
          }
          subtitle={
            panel.type === "day" ? seasonName : `${seasonName} · ${day}`
          }
          icon={<CalendarDots size={22} />}
          onClose={() => setPanel(null)}
          wide
        >
          {panel.type === "day" && (
            <div className="space-y-3">
              <div className="max-h-72 space-y-1 overflow-auto">
                {eventsByDay.get(day)?.map(eventButton) ?? (
                  <p className="text-xs text-ink-secondary">
                    {text("Ngày này chưa có mốc.", "No events on this day.")}
                  </p>
                )}
              </div>
              <button
                type="button"
                className="record-button record-primary rounded-full"
                disabled={!canRecordOnDay(day)}
                onClick={() => setPanel({ type: "record", date: day })}
              >
                <Plus size={16} aria-hidden="true" />{" "}
                {text("Ghi nhận mốc canh tác", "Record farming milestone")}
              </button>
              {!canRecord && (
                <p className="text-xs text-ink-secondary">
                  {plots.size
                    ? text(
                        "Tài khoản này có quyền xem lịch.",
                        "This account has read access to the calendar.",
                      )
                    : text(
                        "Vụ này chưa có thửa được liên kết.",
                        "This season has no linked plots.",
                      )}
                </p>
              )}
              {canRecord && !canRecordOnDay(day) && (
                <p className="text-xs text-ink-secondary">
                  {text(
                    "Chỉ ghi nhận mốc canh tác trong thời gian của vụ.",
                    "Record farming milestones within the crop season dates.",
                  )}
                </p>
              )}
            </div>
          )}
          {panel.type === "event" && (
            <div className="space-y-3">
              <Feedback error={detail.error} pending={detail.isPending} />
              {detail.data && (
                <CropMonthCalendar
                  calendar={detail.data}
                  initialEvent={panel.event}
                  milestoneUserKey={userKey}
                  queries={[detail]}
                />
              )}
              <button
                type="button"
                className="record-button rounded-full"
                onClick={() => setPanel({ type: "day", date: day })}
              >
                {text(
                  "Quay lại các mốc trong ngày",
                  "Back to the day’s events",
                )}
              </button>
            </div>
          )}
        </RecordDialog>
      )}
      {panel?.type === "record" && (
        <CropMilestoneDialog
          day={panel.date}
          seasonName={seasonName}
          userKey={userKey}
          plots={Array.from(plots.values())}
          canRecordCropDates={canRecordCropDates}
          canPlanProcurement={Boolean(calendar.data?.canPlanProcurement)}
          onClose={() => setPanel(null)}
          onBack={() => setPanel({ type: "day", date: panel.date })}
          onSaved={(kind) => {
            setPanel(null);
            setNotice(
              kind === "PLANNED_PROCUREMENT"
                ? text(
                    "Đã lưu lịch hẹn thu mua.",
                    "Procurement appointment saved.",
                  )
                : text("Đã lưu mốc mùa vụ.", "Crop milestone saved."),
            );
          }}
        />
      )}
    </section>
  );
}
