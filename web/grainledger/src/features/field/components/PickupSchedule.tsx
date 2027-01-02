import { scheduleLabel } from "../model/scheduleLabel";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { PlotSeasonCalendarDto } from "@/api/captureExtended";
import { coordination, type ScheduleChange } from "@/api/coordination";
import { ApiError } from "@/api/client";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { vietnamToday } from "../model/cropCalendarDates";

export function PickupSchedule({
  calendar,
  userKey,
  initialDate,
}: {
  calendar: PlotSeasonCalendarDto;
  userKey: string;
  initialDate?: string;
}) {
  const text = useWorkflowText();
  const cache = useQueryClient();
  const id = calendar.plotSeasonId;
  const query = useQuery({
    queryKey: ["pickup", userKey, id],
    queryFn: () => coordination.schedule(id),
    retry: false,
  });
  const schedule = query.data;
  const harvest = (kind: string) =>
    calendar.milestones.find((m) => m.kind === kind)?.date;
  const planned = harvest("PLANNED_HARVEST"),
    reported = harvest("HARVEST_REPORTED");
  const earliest = reported || planned;
  const today = vietnamToday();
  const min = earliest && earliest > today ? earliest : today;
  const [choice, setChoice] = useState(initialDate);
  const date = choice ?? min;
  const refresh = () =>
    Promise.all(
      [
        "pickup",
        "crop-calendar-detail",
        "crop-calendar-overview",
        "crop-calendar-season-month",
        "capture-work",
        "farmer-actions",
        "notifications",
      ].map((key) => cache.invalidateQueries({ queryKey: [key] })),
    );
  const save = useMutation({
    mutationFn: (change: ScheduleChange) =>
      coordination.change(id, schedule!.revision, change),
    onSuccess: async () => {
      setChoice(undefined);
      await refresh();
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 412) {
        setChoice(undefined);
        await refresh();
      }
    },
  });
  const stale = save.error instanceof ApiError && save.error.status === 412;
  const inputAllowed = schedule?.canPropose || schedule?.canCounter;
  return (
    <section className="space-y-2 rounded-xl border border-ink-tertiary/20 bg-surface-raised/50 p-3 text-xs">
      <h3 className="font-display text-sm font-bold text-ink-primary">
        {text("Lịch đến nhận và cân lúa", "Collection and weighing")} ·{" "}
        <span className="font-mono">{calendar.plotCode}</span>
      </h3>
      <p className="text-ink-secondary">
        {text("Dự kiến thu hoạch", "Planned harvest")} <span className="font-mono">{planned || "—"}</span> ·{" "}
        {text("Đã báo thu hoạch", "Reported harvest")} <span className="font-mono">{reported || "—"}</span>
      </p>
      <Feedback
        pending={query.isFetching || save.isPending}
        error={query.error ?? (stale ? null : save.error)}
      />
      {stale && (
        <p role="alert">
          {text(
            "Lịch đã thay đổi. Kiểm tra lại ngày mới trước khi tiếp tục.",
            "Schedule changed. Review the latest date before continuing.",
          )}
        </p>
      )}
      {save.isSuccess && (
        <p role="status">
          {text("Đã cập nhật lịch nhận lúa.", "Collection schedule updated.")}
        </p>
      )}
      {schedule && (
        <>
          <p className="font-semibold text-accent-primary">
            {scheduleLabel(schedule.status, text)} <span className="font-mono">{schedule.date}</span>
          </p>
          {schedule.status === "CONFIRMED" &&
            schedule.date &&
            earliest &&
            schedule.date < earliest && (
              <p role="alert" className="text-accent-warning">
                {text(
                  "Lịch nhận sớm hơn ngày thu hoạch mới. Cần hẹn lại.",
                  "Collection precedes the new harvest date. Reschedule.",
                )}
              </p>
            )}
          {inputAllowed && !earliest && (
            <p>
              {text(
                "Ghi ngày thu hoạch dự kiến hoặc thực tế để hẹn nhận lúa.",
                "Record a harvest date before scheduling.",
              )}
            </p>
          )}
          <fieldset
            disabled={query.isFetching || save.isPending || !!query.error}
            className="flex flex-wrap items-end gap-2"
          >
            {schedule.canConfirm && schedule.date && schedule.date<min && <p role="alert">{text("Ngày đề xuất đã qua hoặc sớm hơn ngày thu hoạch. Vui lòng hẹn lại.","The proposed date is past or before harvest. Please reschedule.")}</p>}
          {schedule.canConfirm && (
              <button
                type="button"
                className="record-button record-primary"
                disabled={!earliest || !schedule.date || schedule.date < min}
                onClick={() => save.mutate({ action: "CONFIRM" })}
              >
                {schedule.status === "COUNTERED"
                  ? text("Chấp nhận ngày Farmer đề nghị", "Accept farmer date")
                  : text("Xác nhận ngày này", "Confirm this date")}
              </button>
            )}
            {inputAllowed && earliest && (
              <>
                <label className="font-semibold text-ink-secondary">
                  {text("Ngày nhận", "Pickup date")}
                  <input
                    className="mt-1 block h-11 rounded-lg border border-ink-tertiary/30 bg-surface-base px-2 font-mono font-normal text-ink-primary"
                    type="date"
                    value={date}
                    min={min}
                    onChange={(e) => setChoice(e.target.value)}
                  />
                </label>
                <button
                  className="record-button record-primary"
                  type="button"
                  disabled={
                    !date ||
                    date < min ||
                    (schedule.canCounter && date === schedule.date)
                  }
                  onClick={() =>
                    save.mutate({
                      action: schedule.canPropose ? "PROPOSE" : "COUNTER",
                      date,
                    })
                  }
                >
                  {schedule.canCounter
                    ? text("Đề nghị ngày khác", "Suggest another date")
                    : schedule.status === "NONE"
                      ? text(
                          "Đề xuất ngày đến nhận lúa",
                          "Propose collection date",
                        )
                      : text("Đề xuất lại", "Reschedule")}
                </button>
                {date < min && (
                  <span role="alert">
                    {text("Ngày nhận sớm nhất", "Earliest pickup")} {min}
                  </span>
                )}
              </>
            )}
            {schedule.canCancel && (
              <button
                className="record-button"
                type="button"
                onClick={() => {
                  if (
                    window.confirm(
                      text(
                        "Hủy lịch nhận lúa này?",
                        "Cancel this appointment?",
                      ),
                    )
                  )
                    save.mutate({ action: "CANCEL" });
                }}
              >
                {text("Hủy lịch", "Cancel appointment")}
              </button>
            )}
          </fieldset>
          {schedule.history.length > 0 && (
            <details>
              <summary className="cursor-pointer font-semibold text-ink-primary">
                {text("Lịch sử hẹn nhận", "Appointment history")}
              </summary>
              {schedule.history.map((h) => (
                <p key={h.revision} className="py-1 text-ink-secondary">
                  <span className="font-mono">{new Date(h.recordedAt).toLocaleString()}</span> ·{" "}
                  {scheduleLabel(h.status, text)} · <span className="font-mono">{h.date}</span>
                </p>
              ))}
            </details>
          )}
        </>
      )}
    </section>
  );
}
