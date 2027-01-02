import { PickupSchedule } from "./PickupSchedule";
import { useId, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDots } from "@phosphor-icons/react";
import { ApiError } from "@/api/client";
import { cropCalendarEndpoints, type CropMilestoneInput } from "@/api/captureExtended";
import { RecordDialog } from "@/shared/ui/RecordWorkspace";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { vietnamToday } from "../model/cropCalendarDates";

const farmerKinds = [
  ["SOWN", "Gieo sạ", "Sowing"],
  ["PLANNED_HARVEST", "Dự kiến thu hoạch", "Planned harvest"],
  ["HARVEST_REPORTED", "Đã báo thu hoạch", "Reported harvest"],
] as const;
const procurementKinds = [
  ["PLANNED_PROCUREMENT", "Hẹn thu mua", "Procurement appointment"],
] as const;

export function CropMilestoneDialog({
  day, seasonName, userKey, plots, canRecordCropDates, canPlanProcurement, edit, onClose, onBack, onSaved,
}: {
  day: string;
  seasonName: string;
  userKey: string;
  plots: ReadonlyArray<{ plotSeasonId: string; plotCode: string; farmerName?: string }>;
  canRecordCropDates: boolean;
  canPlanProcurement: boolean;
  edit?: { kind: CropMilestoneInput["kind"]; revision: number; evidenceRef?: string | null };
  onClose: () => void;
  onBack?: () => void;
  onSaved: (kind: CropMilestoneInput["kind"]) => void;
}) {
  const text = useWorkflowText();
  const cache = useQueryClient();
  const today = vietnamToday();
  const dateErrorId = useId();
  const [date, setDate] = useState(day);
  const kinds = [...(canRecordCropDates ? farmerKinds : []), ...(canPlanProcurement ? procurementKinds : [])];
  const [plotId, setPlotId] = useState(plots.length === 1 ? plots[0].plotSeasonId : "");
  const [kind, setKind] = useState<CropMilestoneInput["kind"]>(
    edit?.kind ?? (canPlanProcurement ? "PLANNED_PROCUREMENT" : day > today ? "PLANNED_HARVEST" : "SOWN"),
  );
  const [reference, setReference] = useState(edit?.evidenceRef ?? "");
  const detailKey = ["crop-calendar-detail", userKey, plotId];
  const detail = useQuery({
    queryKey: detailKey,
    queryFn: ({ signal }) => cropCalendarEndpoints.getPlotSeasonCalendar(plotId, signal),
    enabled: Boolean(plotId),
  });
  const existing = detail.data?.milestones.find((milestone) => milestone.kind === kind);
  const cropKind = kind !== "PLANNED_PROCUREMENT";
  const permitted = cropKind
    ? detail.data?.canRecordCropDates ?? detail.data?.canRecordFarmerDates
    : detail.data?.canPlanProcurement;
  const startsOn = cropKind ? detail.data?.startsOn : undefined;
  const endsOn = cropKind ? detail.data?.endsOn : undefined;
  const actual = kind === "SOWN" || kind === "HARVEST_REPORTED";
  const maxDate = actual && (!endsOn || today < endsOn) ? today : endsOn;
  const dateError = date && actual && date > today
    ? text("Mốc thực tế cần ngày hôm nay hoặc trước đó.", "Use today or an earlier date for an actual milestone.")
    : date && ((startsOn && date < startsOn) || (endsOn && date > endsOn))
      ? text("Ngày ghi nhận phải nằm trong thời gian của vụ.", "The date must be within the crop season.")
      : "";
  const stale = Boolean(edit && detail.data && existing?.revision !== edit.revision);
  const canSave = Boolean(cropKind && permitted && !detail.isFetching && !detail.error && date && !dateError && !stale);
  const save = useMutation({
    mutationFn: () => cropCalendarEndpoints.recordMilestone(plotId, {
      kind,
      date,
      expectedRevision: edit?.revision ?? existing?.revision ?? 0,
      evidenceRef: reference.trim() || null,
    }),
    onSuccess: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: detailKey }),
        ...["capture-work","pickup","farmer-actions","notifications","preharvest-calendar-hint","preharvest-reviews"].map(key=>cache.invalidateQueries({queryKey:[key]})),
        cache.invalidateQueries({ queryKey: ["crop-calendar-overview"] }),
        cache.invalidateQueries({ queryKey: ["crop-calendar-season-month", userKey] }),
      ]);
      onSaved(kind);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 412) {
        void cache.invalidateQueries({ queryKey: detailKey });
      }
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (cropKind && canSave && !save.isPending) save.mutate();
  }

  return (
    <RecordDialog title={edit ? text("Chỉnh sửa mốc canh tác", "Edit farming milestone") : text("Ghi nhận mốc canh tác", "Record farming milestone")}
      subtitle={seasonName} icon={<CalendarDots size={22} aria-hidden="true" />}
      onClose={onClose} busy={save.isPending}>
      <form className="space-y-3 text-xs" onSubmit={submit}>
        {plots.length > 1 && (
          <label className="block space-y-1">
            <span className="font-semibold">{text("Thửa ruộng", "Plot")}</span>
            <select required value={plotId} disabled={save.isPending}
              onChange={(event) => { setPlotId(event.target.value); save.reset(); }}
              className="block h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 dark:bg-surface-overlay">
              <option value="">{text("Chọn thửa trong vụ", "Select a plot in this season")}</option>
              {plots.map((plot) => (
                <option key={plot.plotSeasonId} value={plot.plotSeasonId}>
                  {[plot.plotCode, plot.farmerName].filter(Boolean).join(" · ")}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="block space-y-1">
          <span className="font-semibold">{text("Loại mốc", "Milestone")}</span>
          <select value={kind} disabled={save.isPending || Boolean(edit)}
            onChange={(event) => {
              const option = kinds.find(([value]) => value === event.target.value);
              if (option) setKind(option[0]);
              save.reset();
            }}
            className="block h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 dark:bg-surface-overlay">
            {kinds.map(([value, vi, en]) => (
              <option key={value} value={value}>{text(vi, en)}</option>
            ))}
          </select>
        </label>
        {!cropKind ? (detail.data ? <PickupSchedule key={plotId} calendar={detail.data} userKey={userKey} initialDate={day}/> : <Feedback error={detail.error} pending={!!plotId&&detail.isFetching}/>) : <>
        <label className="block space-y-1">
          <span className="font-semibold">{text("Ngày", "Date")}</span>
          <input type="date" required value={date} min={startsOn} max={maxDate}
            disabled={save.isPending} aria-invalid={Boolean(dateError)}
            aria-describedby={dateError ? dateErrorId : undefined}
            onChange={(event) => { setDate(event.target.value); save.reset(); }}
            className="block h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 dark:bg-surface-overlay" />
        </label>
        {dateError && <p id={dateErrorId} role="alert" className="text-accent-warning">{dateError}</p>}
        <dl className="flex flex-wrap gap-x-6 gap-y-1">
          {plots.length === 1 && <div><dt className="font-semibold">{text("Thửa ruộng", "Plot")}</dt><dd>{plots[0].plotCode}</dd></div>}
          {existing && <div><dt className="font-semibold">{text("Ngày đang ghi nhận", "Current recorded date")}</dt><dd><time dateTime={existing.date}>{existing.date}</time></dd></div>}
        </dl>
        <label className="block space-y-1">
          <span className="font-semibold">{text("Ghi chú", "Reference")}</span>
          <input value={reference} maxLength={500} disabled={save.isPending} onChange={(event) => setReference(event.target.value)}
            className="block h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 dark:bg-surface-overlay" />
        </label>
        <Feedback error={save.error ?? detail.error} pending={Boolean(plotId) && detail.isFetching} />
        {stale && <p role="alert" className="text-accent-warning">
          {text("Mốc đã thay đổi. Hãy đóng hộp thoại và mở lại sự kiện mới nhất.", "This milestone changed. Close the dialog and reopen the latest event.")}
        </p>}
        <div className="record-form-footer">
          {onBack && <button type="button" className="record-button rounded-full" disabled={save.isPending} onClick={onBack}>
            {text("Quay lại", "Back")}
          </button>}
          <button type="submit" className="record-button record-primary rounded-full" disabled={save.isPending || !canSave}>
            {save.isPending ? text("Đang lưu…", "Saving…") : text("Lưu mốc", "Save milestone")}
          </button>
        </div>
      </>}
      </form>
    </RecordDialog>
  );
}
