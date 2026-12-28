import { useMemo, useState } from "react";
import { CaretLeft, CaretRight, Drop, WarningCircle } from "@phosphor-icons/react";
import type {
  CropCalendarEvent,
  PlotSeasonCalendarDto,
} from "@/api/captureExtended";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { cropCalendarStatusMeta } from "../model/cropCalendarStatus";

function vietnamToday(): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function monthKey(date: string): string {
  return date.slice(0, 7);
}

function shiftMonth(month: string, offset: number): string {
  const [year, value] = month.split("-").map(Number);
  return new Date(Date.UTC(year, value - 1 + offset, 1))
    .toISOString()
    .slice(0, 7);
}

function daysInMonth(month: string): number {
  const [year, value] = month.split("-").map(Number);
  return new Date(Date.UTC(year, value, 0)).getUTCDate();
}

function mondayOffset(month: string): number {
  const day = new Date(`${month}-01T00:00:00Z`).getUTCDay();
  return (day + 6) % 7;
}

function eventChipClass(kind: string, active: boolean): string {
  const upper = kind.toUpperCase();
  const base =
    "block w-full truncate rounded-md border px-1.5 py-0.5 text-left text-[10px] font-semibold transition-colors";
  if (active) {
    return `${base} border-accent-primary bg-accent-primary text-ink-inverse`;
  }
  if (upper === "PHI_END") {
    return `${base} border-functional-stale-border bg-functional-stale-bg text-accent-warning hover:opacity-90`;
  }
  if (upper === "SPRAY") {
    return `${base} border-accent-danger/30 bg-functional-rejected-bg text-accent-danger hover:opacity-90`;
  }
  if (upper === "SOWN") {
    return `${base} border-accent-primary/30 bg-accent-primary/10 text-accent-primary hover:bg-accent-primary/15`;
  }
  if (upper === "PLANNED_HARVEST" || upper === "HARVEST_REPORTED") {
    return `${base} border-functional-balanced-border bg-functional-balanced-bg text-accent-primary hover:opacity-90`;
  }
  if (
    upper === "PLANNED_PROCUREMENT" ||
    upper === "PROCUREMENT" ||
    upper === "PURCHASED"
  ) {
    return `${base} border-accent-info/30 bg-accent-info/10 text-accent-info hover:opacity-90`;
  }
  return `${base} border-ink-tertiary/20 bg-surface-raised text-ink-primary hover:bg-surface-overlay/40`;
}

function formatMonthLabel(month: string): string {
  const [year, value] = month.split("-");
  return `${value}/${year}`;
}

function SprayEventDetail({ event }: { event: CropCalendarEvent }) {
  const text = useWorkflowText();
  return (
    <div className="mt-2 space-y-2 rounded-lg border border-ink-tertiary/15 bg-surface-raised/50 p-3 text-xs dark:bg-surface-overlay/30">
      <p className="flex items-center gap-1.5 font-semibold text-ink-primary">
        <Drop size={14} className="text-accent-danger" aria-hidden="true" />
        <span>
          {text("Diện tích đã phun:", "Treated area:")}{" "}
          <span className="font-mono">
            {event.treatedAreaHa == null
              ? text("chưa ghi", "not recorded")
              : `${event.treatedAreaHa} ha`}
          </span>
        </span>
      </p>
      {event.sprayProducts && event.sprayProducts.length > 0 ? (
        <ul className="space-y-2">
          {event.sprayProducts.map((product, idx) => (
            <li
              key={`${product.name}-${idx}`}
              className="rounded-md border border-ink-tertiary/15 bg-surface-base p-2.5 dark:bg-surface-raised"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-ink-primary">{product.name}</strong>
                <span className="font-mono text-[11px] text-ink-secondary">
                  {text("Lượng đã phun:", "Amount applied:")}{" "}
                  {product.appliedAmount == null
                    ? text("chưa ghi", "not recorded")
                    : `${product.appliedAmount} ${product.appliedUnit ?? ""}`.trim()}
                </span>
              </div>
              {product.activeSubstances.length > 0 && (
                <p className="mt-0.5 text-[11px] text-ink-secondary">
                  {text("Hoạt chất:", "Active substances:")}{" "}
                  {product.activeSubstances.join(", ")}
                </p>
              )}
              <p className="mt-0.5 text-[11px] text-ink-secondary">
                {text("PHI tham khảo:", "Reference PHI:")}{" "}
                {product.phiDays == null
                  ? text("chưa có", "not available")
                  : `${product.phiDays} ${text("ngày", "days")}${product.phiSimulated ? " (demo)" : ""}`}
                {product.earliestHarvestOn
                  ? ` · ${text("Mốc hết PHI:", "PHI ends:")} ${product.earliestHarvestOn}`
                  : ""}
                {product.phiNote ? `. ${product.phiNote}` : ""}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[11px] text-ink-secondary">
          {text(
            "Chưa có chi tiết sản phẩm đi kèm sự kiện phun này.",
            "No product breakdown attached to this spray event.",
          )}
        </p>
      )}
    </div>
  );
}

export function CropMonthCalendar({
  calendar,
  title,
}: {
  calendar: PlotSeasonCalendarDto;
  title?: string;
}) {
  const text = useWorkflowText();
  const initialMonth = calendar.events.length
    ? monthKey(calendar.events[calendar.events.length - 1].date)
    : monthKey(vietnamToday());
  const [month, setMonth] = useState(initialMonth);
  const [view, setView] = useState<"month" | "timeline">("month");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const keyedEvents = useMemo(
    () =>
      calendar.events.map((event, idx) => ({
        key: `${event.kind}-${event.date}-${idx}`,
        event,
      })),
    [calendar.events],
  );

  const eventsByDate = useMemo(() => {
    const map = new Map<string, Array<{ key: string; event: CropCalendarEvent }>>();
    for (const entry of keyedEvents) {
      const list = map.get(entry.event.date) ?? [];
      list.push(entry);
      map.set(entry.event.date, list);
    }
    return map;
  }, [keyedEvents]);

  const selectedEntry = selectedKey
    ? keyedEvents.find((entry) => entry.key === selectedKey) ?? null
    : null;

  const offset = mondayOffset(month);
  const totalDays = daysInMonth(month);
  const cells = Array.from(
    { length: Math.ceil((offset + totalDays) / 7) * 7 },
    (_, index) => {
      const day = index - offset + 1;
      return day > 0 && day <= totalDays
        ? `${month}-${String(day).padStart(2, "0")}`
        : null;
    },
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
  const today = vietnamToday();
  const statusMeta = cropCalendarStatusMeta(calendar.status, text);

  return (
    <section className="space-y-4 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-4 text-xs shadow-xs sm:p-5 dark:bg-surface-raised">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-sm font-bold text-ink-primary">
              {title ?? text("Lịch mùa vụ", "Crop calendar")}
            </h2>
            <StatusBadge
              status={statusMeta.badge}
              label={statusMeta.label}
              size="sm"
            />
          </div>
          <p className="mt-0.5 text-[11px] text-ink-secondary">
            {calendar.farmerCode} · {calendar.plotCode} · {calendar.seasonName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label={text("Chế độ xem lịch", "Calendar view")}
            className="inline-flex rounded-full border border-ink-tertiary/20 bg-surface-raised p-0.5 dark:bg-surface-overlay"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "month"}
              onClick={() => setView("month")}
              className={`rounded-full px-3 py-1 font-semibold ${
                view === "month"
                  ? "bg-accent-primary text-ink-inverse"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              {text("Lịch tháng", "Month")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "timeline"}
              onClick={() => setView("timeline")}
              className={`rounded-full px-3 py-1 font-semibold ${
                view === "timeline"
                  ? "bg-accent-primary text-ink-inverse"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              {text("Dòng thời gian", "Timeline")}
            </button>
          </div>

          {view === "month" && (
            <div className="inline-flex items-center gap-1 rounded-full border border-ink-tertiary/20 px-1 py-0.5">
              <button
                type="button"
                aria-label={text("Tháng trước", "Previous month")}
                onClick={() => setMonth((val) => shiftMonth(val, -1))}
                className="rounded-full p-1 text-ink-secondary hover:bg-surface-raised hover:text-ink-primary"
              >
                <CaretLeft size={14} weight="bold" aria-hidden="true" />
              </button>
              <strong className="min-w-[4.5rem] text-center font-mono text-ink-primary">
                {formatMonthLabel(month)}
              </strong>
              <button
                type="button"
                aria-label={text("Tháng sau", "Next month")}
                onClick={() => setMonth((val) => shiftMonth(val, 1))}
                className="rounded-full p-1 text-ink-secondary hover:bg-surface-raised hover:text-ink-primary"
              >
                <CaretRight size={14} weight="bold" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>

      {calendar.warnings.length > 0 && (
        <div className="space-y-1 rounded-xl border border-functional-stale-border bg-functional-stale-bg/50 p-3">
          {calendar.warnings.map((warning, idx) => (
            <p key={idx} className="flex items-start gap-2">
              <WarningCircle
                size={15}
                className="mt-0.5 shrink-0 text-accent-warning"
                aria-hidden="true"
              />
              <span>{warning}</span>
            </p>
          ))}
        </div>
      )}

      {view === "month" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2 text-[10px] font-semibold">
            <span className="rounded-full border border-accent-primary/30 bg-accent-primary/10 px-2 py-0.5 text-accent-primary">
              {text("Gieo sạ", "Sown")}
            </span>
            <span className="rounded-full border border-accent-danger/30 bg-functional-rejected-bg px-2 py-0.5 text-accent-danger">
              {text("Phun thuốc", "Spray")}
            </span>
            <span className="rounded-full border border-functional-stale-border bg-functional-stale-bg px-2 py-0.5 text-accent-warning">
              {text("Hết PHI", "PHI end")}
            </span>
            <span className="rounded-full border border-functional-balanced-border bg-functional-balanced-bg px-2 py-0.5 text-accent-primary">
              {text("Thu hoạch", "Harvest")}
            </span>
            <span className="rounded-full border border-accent-info/30 bg-accent-info/10 px-2 py-0.5 text-accent-info">
              {text("Lịch thu mua", "Procurement")}
            </span>
          </div>

          <div
            role="grid"
            aria-label={text(`Lịch ${formatMonthLabel(month)}`, `Calendar ${formatMonthLabel(month)}`)}
            className="grid grid-cols-7 gap-1"
          >
            {weekdays.map((day) => (
              <div
                key={day}
                role="columnheader"
                className="rounded-md bg-surface-raised py-1.5 text-center text-[11px] font-bold text-ink-secondary dark:bg-surface-overlay"
              >
                {day}
              </div>
            ))}
            {cells.map((day, index) => {
              const dayEvents = day ? eventsByDate.get(day) ?? [] : [];
              const isToday = day === today;
              return (
                <div
                  key={day ?? `empty-${index}`}
                  role="gridcell"
                  aria-label={day ?? undefined}
                  className={`min-h-[5.25rem] rounded-lg border p-1.5 ${
                    day
                      ? isToday
                        ? "border-accent-primary bg-accent-primary/5"
                        : "border-ink-tertiary/15 bg-surface-base dark:bg-surface-overlay/20"
                      : "border-transparent bg-surface-raised/30"
                  }`}
                >
                  {day && (
                    <div className="space-y-1">
                      <span
                        className={`block font-mono text-[11px] font-bold ${
                          isToday ? "text-accent-primary" : "text-ink-secondary"
                        }`}
                      >
                        {Number(day.slice(-2))}
                      </span>
                      <div className="space-y-1">
                        {dayEvents.map(({ key, event }) => (
                          <button
                            key={key}
                            type="button"
                            aria-pressed={selectedKey === key}
                            title={`${event.label} · ${event.source}${event.reference ? ` · ${event.reference}` : ""}`}
                            onClick={() =>
                              setSelectedKey((prev) =>
                                prev === key ? null : key,
                              )
                            }
                            className={eventChipClass(
                              event.kind,
                              selectedKey === key,
                            )}
                          >
                            {event.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {selectedEntry && (
            <section
              aria-label={text("Chi tiết sự kiện đã chọn", "Selected event detail")}
              className="rounded-xl border border-accent-primary/30 bg-accent-primary/5 p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-sm text-ink-primary">
                  {selectedEntry.event.label}
                </strong>
                <span className="font-mono text-[11px] text-ink-secondary">
                  {selectedEntry.event.date}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-ink-secondary">
                {selectedEntry.event.kind} · {selectedEntry.event.source}
                {selectedEntry.event.reference
                  ? ` · ${selectedEntry.event.reference}`
                  : ""}
              </p>
              {selectedEntry.event.kind.toUpperCase() === "SPRAY" && (
                <SprayEventDetail event={selectedEntry.event} />
              )}
            </section>
          )}
        </div>
      ) : calendar.events.length === 0 ? (
        <p className="text-ink-secondary">
          {text("Chưa có sự kiện nào.", "No events recorded.")}
        </p>
      ) : (
        <ol className="divide-y divide-ink-tertiary/10">
          {keyedEvents.map(({ key, event }) => (
            <li key={key} className="py-2.5">
              <div className="flex flex-wrap justify-between gap-2">
                <span className="font-semibold text-ink-primary">
                  {event.label}
                </span>
                <span className="font-mono text-[11px] text-ink-secondary">
                  {event.date}
                </span>
              </div>
              <p className="text-[11px] text-ink-secondary">
                {event.kind} · {event.source}
                {event.reference ? ` · ${event.reference}` : ""}
              </p>
              {event.kind.toUpperCase() === "SPRAY" && (
                <SprayEventDetail event={event} />
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
