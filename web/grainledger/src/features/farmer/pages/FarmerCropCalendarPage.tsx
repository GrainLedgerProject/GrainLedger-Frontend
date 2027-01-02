import {useLocation} from "react-router-dom";
import {coordination} from "@/api/coordination";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDots } from "@phosphor-icons/react";
import { cropCalendarEndpoints } from "@/api/captureExtended";
import { farmerPortalEndpoints } from "@/api/farmerAccess";
import { useAuthStore } from "@/app/store/authStore";
import { CropMonthCalendar } from "@/features/field/components/CropMonthCalendar";
import { SeasonMonthCalendar } from "@/features/field/components/SeasonMonthCalendar";
import { initialSeasonMonth } from "@/features/field/model/cropCalendarDates";
import { RecordQueryRefresh } from "@/shared/ui/RecordWorkspace";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";

function FarmerSeasonOverview({ userId }: { userId: string }) {
  const text = useWorkflowText();
  const [seasonId, setSeasonId] = useState("");
  const seasons = useQuery({
    queryKey: ["farmer-calendar-seasons", userId],
    queryFn: ({ signal }) => cropCalendarEndpoints.getFarmerSeasons(signal),
  });
  const items = seasons.data?.items ?? [];
  const season = items.find((item) => item.id === seasonId) ?? items[0];

  if (seasons.isPending || seasons.error) {
    return <Feedback error={seasons.error} pending={seasons.isPending} />;
  }
  if (!season) {
    return (
      <p className="rounded-xl border border-ink-tertiary/20 p-4 text-xs text-ink-secondary">
        {text(
          "Chưa có vụ mùa nào được phân công.",
          "You have no assigned crop seasons.",
        )}
      </p>
    );
  }
  return (
    <div className="space-y-4">
      <label className="block max-w-md space-y-1 text-xs">
        <span className="font-semibold text-ink-secondary">
          {text("Vụ mùa", "Crop season")}
        </span>
        <select
          value={season.id}
          onChange={(event) => setSeasonId(event.target.value)}
          className="h-10 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 dark:bg-surface-raised"
        >
          {items.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} · {item.companyName} · {item.startsOn} – {item.endsOn}
            </option>
          ))}
        </select>
      </label>
      <SeasonMonthCalendar
        key={`${userId}:${season.id}`}
        seasonId={season.id}
        seasonName={season.name}
        initialMonth={initialSeasonMonth(season.startsOn, season.endsOn)}
        userKey={userId}
      />
    </div>
  );
}

export function FarmerCropCalendarPage() {
 const location=useLocation();
 return <FarmerCalendar key={location.key} initialId={new URLSearchParams(location.search).get("plotSeasonId")||""}/>;
}
function FarmerCalendar({initialId}:{initialId:string}) {
  const text = useWorkflowText();
  const userId = useAuthStore((s) => s.user?.id ?? "anon");
  const [view, setView] = useState<"plot" | "month">("plot");
  const [selectedPlotSeasonId, setSelectedPlotSeasonId] = useState(initialId);
  const actions=useQuery({queryKey:["farmer-actions",userId],queryFn:coordination.actions,retry:false});
  const assignments = useQuery({
    queryKey: ["farmer-assignments", userId],
    queryFn: () => farmerPortalEndpoints.getAssignments(),
    enabled: view === "plot",
  });

  const plotSeasonId =
    selectedPlotSeasonId || assignments.data?.items[0]?.plotSeasonId || "";

  const calendar = useQuery({
    queryKey: ["crop-calendar-detail", userId, plotSeasonId],
    queryFn: () => cropCalendarEndpoints.getPlotSeasonCalendar(plotSeasonId),
    enabled: view === "plot" && Boolean(plotSeasonId),
  });

  return (
    <div className="space-y-6 pb-8">
      <header className="border-b border-ink-tertiary/15 pb-4">
        <div className="flex items-center gap-2 text-accent-primary">
          <span
            data-ui-detail="secondary"
            className="text-xs font-semibold uppercase tracking-wider"
          >
            {text("LỊCH MÙA VỤ NÔNG HỘ", "FARMER CROP CALENDAR")}
          </span>
        </div>
        <h1 className="mt-1 font-display text-2xl font-bold text-ink-primary">
          {text("Lịch mùa vụ & Mốc canh tác", "Crop calendar & milestones")}
        </h1>
        <p
          data-ui-detail="secondary"
          className="mt-1 text-xs text-ink-secondary"
        >
          {text(
            "Theo dõi lịch phun thuốc, thời điểm hết PHI tham khảo, lịch hẹn thu mua và ghi nhận các mốc gieo sạ, dự kiến hoặc đã thu hoạch cho từng thửa – vụ.",
            "Track spray events, reference PHI end dates, and procurement appointments, and record sowing, planned harvest, or actual harvest milestones for your assigned plots.",
          )}
        </p>
      </header>
      <Feedback error={actions.error} pending={actions.isPending}/>
      {actions.data?.items.map(item=><button type="button" className="record-button mr-2" key={item.plotSeasonId+item.kind} onClick={()=>{setView("plot");setSelectedPlotSeasonId(item.plotSeasonId)}}>
        {item.plotCode} · {item.kind==="CONFIRM_APPOINTMENT"?text("Phản hồi lịch nhận","Respond to pickup"):text("Cập nhật thu hoạch","Update harvest")} · {item.date}
      </button>)}

      <div
        role="group"
        aria-label={text("Chế độ xem lịch mùa vụ", "Crop calendar view")}
        className="flex flex-wrap gap-2"
      >
        <button
          type="button"
          className="record-button rounded-full aria-pressed:border-accent-primary aria-pressed:bg-accent-primary/10"
          aria-pressed={view === "plot"}
          onClick={() => setView("plot")}
        >
          {text("Lịch từng thửa", "Plot calendar")}
        </button>
        <button
          type="button"
          className="record-button rounded-full aria-pressed:border-accent-primary aria-pressed:bg-accent-primary/10"
          aria-pressed={view === "month"}
          onClick={() => setView("month")}
        >
          <CalendarDots size={16} aria-hidden="true" />
          {text("Lịch tháng tổng hợp", "Season month calendar")}
        </button>
      </div>

      {view === "month" ? (
        <FarmerSeasonOverview key={userId} userId={userId} />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2 text-xs">
            <label className="w-full max-w-md space-y-1">
              <span className="block font-semibold text-ink-secondary">
                {text("Chọn thửa - vụ", "Select plot-season")}
              </span>
              <select
                value={plotSeasonId}
                onChange={(e) => setSelectedPlotSeasonId(e.target.value)}
                className="h-10 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 dark:bg-surface-raised"
              >
                <option value="">
                  {text("— Chọn thửa - vụ —", "— Select plot-season —")}
                </option>
                {(assignments.data?.items ?? []).map((a) => (
                  <option key={a.id} value={a.plotSeasonId}>
                    {a.code ?? a.plotSeasonId} · {a.name} ({a.companyName})
                  </option>
                ))}
              </select>
            </label>
            {!calendar.data && (
              <RecordQueryRefresh queries={[assignments, calendar]} />
            )}
          </div>

          <Feedback
            error={assignments.error ?? calendar.error}
            pending={calendar.isPending && Boolean(plotSeasonId)}
          />
          {calendar.data && (
            <CropMonthCalendar
              key={calendar.data.plotSeasonId}
              calendar={calendar.data}
              title={text("Lịch mùa vụ theo tháng", "Monthly crop calendar")}
              milestoneUserKey={userId}
              queries={[assignments, calendar]}
            />
          )}
        </>
      )}
    </div>
  );
}
