import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CalendarDots } from "@phosphor-icons/react";
import { coordination } from "@/api/coordination";
import { cropCalendarEndpoints } from "@/api/captureExtended";
import { procurementEndpoints, type FarmerResponse } from "@/api/procurement";
import { collectPages, type ApiPage } from "@/api/query";
import { useAuthStore } from "@/app/store/authStore";
import { RecordDialog } from "@/shared/ui/RecordWorkspace";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { PickupSchedule } from "../components/PickupSchedule";
import { scheduleLabel } from "../model/scheduleLabel";
import { fieldPaths, receiptPath } from "../paths";

const tasks: Record<string, [string, string]> = {
  SCREENING_NOT_RECORDED: [
    "Chưa kiểm tra điều kiện thu mua",
    "Screening missing",
  ],
  SCREENING_RECHECK: ["Kiểm tra lại điều kiện thu mua", "Repeat screening"],
  APPOINTMENT_COUNTERED: [
    "Nông hộ đề nghị đổi ngày",
    "Farmer suggested another date",
  ],
  APPOINTMENT_CONFLICT: [
    "Lịch nhận xung đột với thu hoạch",
    "Pickup conflicts with harvest",
  ],
  APPOINTMENT_DUE: ["Đến hạn nhận lúa", "Pickup due"],
  APPOINTMENT_UNCONFIRMED: ["Lịch nhận chưa xác nhận", "Unconfirmed pickup"],
  HARVEST_REPORTED_NO_APPOINTMENT: [
    "Đã thu hoạch, chưa hẹn",
    "Harvested, no appointment",
  ],
  HARVEST_NEAR_NO_APPOINTMENT: [
    "Sắp thu hoạch, chưa hẹn",
    "Harvest approaching, no appointment",
  ],
  PURCHASE_PRICE_MISSING: ["Phiếu còn thiếu giá mua", "Missing purchase price"],
};
const input =
  "mt-1 block h-9 w-full min-w-0 rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 text-xs font-normal text-ink-primary dark:bg-surface-raised";
const numeric = "font-mono tabular-nums text-ink-secondary";
const card =
  "rounded-2xl border border-ink-tertiary/20 bg-surface-base p-4 space-y-3";
const link = "font-semibold text-accent-primary hover:underline";
const taskRow = "flex w-full flex-wrap justify-between gap-2 border-t border-ink-tertiary/20 py-3 text-left hover:text-accent-primary";
export function WorkPage() {
  return <CoordinationPage report={false} />;
}
export function ReportPage() {
  return <CoordinationPage report />;
}
function CoordinationPage({ report }: { report: boolean }) {
  const text = useWorkflowText();
  const locale = text("vi-VN", "en-GB");
  function formatAmount(value: string) {
    const [whole, decimal] = value.split(".");
    return BigInt(whole).toLocaleString(locale) + (decimal ? text(",", ".") + decimal : "");
  }
  const user = useAuthStore((s) => s.user);
  const scope = [user?.id, user?.organizationId];
  const userKey = `${user?.id ?? "anon"}:${user?.organizationId ?? "none"}`;
  const [season, setSeason] = useState("");
  const [farmerId, setFarmer] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [progressPage, setProgressPage] = useState(1);
  const [pickupPlotId, setPickupPlotId] = useState("");
  const pickupCalendar = useQuery({
    queryKey: ["crop-calendar-detail", userKey, pickupPlotId],
    queryFn: ({ signal }) =>
      cropCalendarEndpoints.getPlotSeasonCalendar(pickupPlotId, signal),
    enabled: Boolean(pickupPlotId),
  });
  const seasons = useQuery({
    queryKey: ["coordination-seasons", ...scope],
    queryFn: () =>
      collectPages((q) =>
        procurementEndpoints.getCropSeasons({
          ...q,
          sortBy: "startsOn",
          sortDirection: "desc",
        }),
      ),
  });
  const farmers = useQuery({
    queryKey: ["coordination-farmers", ...scope],
    enabled: report,
    queryFn: () =>
      collectPages(
        (q) =>
          procurementEndpoints.getFarmers(q) as Promise<
            ApiPage<FarmerResponse>
          >,
      ),
  });
  const seasonId = season || seasons.data?.[0]?.id || "";
  const invalid =
    Boolean(from) !== Boolean(to) ||
    from > to ||
    Date.parse(to) - Date.parse(from) > 366 * 86400000;
  const filters = { seasonId, from, to };
  const costFilters = { ...filters, farmerId };
  const ready = !!seasonId && !invalid;
  const work = useQuery({
    queryKey: ["capture-work", ...scope, filters, page],
    queryFn: () => coordination.work(filters, page),
    enabled: ready && !report,
  });
  const [showUpdates, setShowUpdates] = useState(false);
  const updates = useQuery({
    queryKey: ["harvest-updates", ...scope, seasonId],
    queryFn: () => coordination.harvestUpdates(seasonId),
    enabled: showUpdates && !!seasonId && !report,
  });
  const progress = useQuery({
    queryKey: [
      "crop-calendar-overview",
      ...scope,
      "progress",
      seasonId,
      progressPage,
    ],
    queryFn: () =>
      cropCalendarEndpoints.getOverview({
        seasonId,
        bySeason: true,
        excludePurchased: true,
        page: progressPage,
      }),
    enabled: !!seasonId && !report,
  });
  const costs = useQuery({
    queryKey: ["capture-report", ...scope, costFilters, page],
    queryFn: () => coordination.report(costFilters, page),
    enabled: ready && report && !!farmerId,
  });
  const csv = useMutation({
    mutationFn: () => coordination.csv(costFilters),
    onSuccess: (blob) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "procurement-costs.csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
  });
  const data = costs.data;
  function pages(current: number, more: boolean, set: (p: number) => void) {
    return (
      <div className="flex items-center justify-end gap-3">
        <button
          className="record-button"
          disabled={current === 1}
          onClick={() => set(current - 1)}
        >
          {text("Trước", "Previous")}
        </button>
        <span className={numeric}>{current}</span>
        <button
          className="record-button"
          disabled={!more}
          onClick={() => set(current + 1)}
        >
          {text("Sau", "Next")}
        </button>
      </div>
    );
  }
  const empty = (
    <p className="text-ink-secondary">{text("Không có dữ liệu phù hợp.", "No matching records.")}</p>
  );
  return (
    <main className="space-y-6 pb-8 font-body text-xs text-ink-primary">
      <h1 className="border-b border-ink-tertiary/15 pb-4 font-display text-2xl font-bold text-ink-primary">
        {report
          ? text("Báo cáo chi phí thu mua", "Procurement cost report")
          : text("Điều phối thu mua", "Procurement coordination")}
      </h1>
      <section className={card}>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="min-w-0 font-semibold text-ink-secondary">
            {text("Mùa vụ", "Season")}
            <select
              className={input}
              value={seasonId}
              onChange={(e) => {
                setSeason(e.target.value);
                setPage(1);
                setProgressPage(1);
              }}
            >
              {seasons.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          {report && (
            <label className="min-w-0 font-semibold text-ink-secondary">
              {text("Nông hộ", "Farmer")}
              <select
                className={input}
                value={farmerId}
                onChange={(e) => {
                  setFarmer(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">
                  {text("Chọn nông hộ", "Select farmer")}
                </option>
                {farmers.data?.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} · {f.code}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="min-w-0 font-semibold text-ink-secondary">
            {text("Từ ngày", "From")}
            <input
              className={input + " font-mono tabular-nums"}
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <label className="min-w-0 font-semibold text-ink-secondary">
            {text("Đến ngày", "To")}
            <input
              className={input + " font-mono tabular-nums"}
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
            />
          </label>
        </div>
        {invalid && (
          <p role="alert">
            {text(
              "Chọn đủ hai ngày theo thứ tự, cách nhau tối đa 366 ngày.",
              "Select an ordered date range up to 366 days.",
            )}
          </p>
        )}
        <Feedback
          pending={
            seasons.isLoading ||
            farmers.isLoading ||
            costs.isFetching ||
            csv.isPending
          }
          error={seasons.error ?? farmers.error ?? costs.error ?? csv.error}
        />
        {(seasons.data?.length === 0 || farmers.data?.length === 0) && empty}
      </section>
      {!report && (
        <>
          <section className={card}>
            <h2 className="record-card-title">
              {text("Việc cần xử lý", "Action items")} (
              {work.data?.totalCount ?? 0})
            </h2>
            {!from && !to && (
              <p className="text-ink-secondary">
                {text(
                  "Mặc định từ 7 ngày trước đến 30 ngày tới.",
                  "Default range covers the last 7 and next 30 days.",
                )}
              </p>
            )}
            <Feedback pending={work.isFetching} error={work.error} />
            {work.data?.items.length === 0 && empty}
            {work.data?.items.map((item) => {
              const { kind, procurementId, plotSeasonId } = item;
              const key = kind + (procurementId || plotSeasonId);
              const href = procurementId
                ? receiptPath(procurementId)
                : plotSeasonId && kind.startsWith("SCREENING")
                  ? fieldPaths.preharvest + "?plotSeasonId=" + encodeURIComponent(plotSeasonId)
                  : undefined;
              const content = (
                <>
                  <strong className="font-semibold">
                    {tasks[kind] ? text(...tasks[kind]) : kind}
                  </strong>
                  <span className={numeric}>
                    {item.farmerCode} · {item.plotCode || item.procurementCode} ·{" "}
                    {item.dueOn} →
                  </span>
                </>
              );
              return href ? (
                <Link key={key} className={taskRow} to={href}>{content}</Link>
              ) : (
                <button
                  key={key}
                  type="button"
                  className={taskRow}
                  aria-haspopup="dialog"
                  disabled={!plotSeasonId}
                  onClick={() => setPickupPlotId(plotSeasonId ?? "")}
                >
                  {content}
                </button>
              );
            })}
            {work.data && pages(page, work.data.hasMore, setPage)}
          </section>
          {pickupPlotId && (
            <RecordDialog
              title={text("Lịch hẹn thu mua", "Procurement appointment")}
              subtitle={pickupCalendar.data?.seasonName}
              icon={<CalendarDots size={22} />}
              onClose={() => setPickupPlotId("")}
            >
              {pickupCalendar.data ? (
                <PickupSchedule
                  key={pickupPlotId}
                  calendar={pickupCalendar.data}
                  userKey={userKey}
                />
              ) : (
                <Feedback pending={pickupCalendar.isFetching} error={pickupCalendar.error} />
              )}
            </RecordDialog>
          )}
          <details
            className={card}
            onToggle={(e) => setShowUpdates(e.currentTarget.open)}
          >
            <summary className="cursor-pointer font-display text-base font-bold text-ink-primary">
              {text(
                "Nông hộ cập nhật thu hoạch trong 14 ngày qua",
                "Farmer harvest updates in the last 14 days",
              )}
            </summary>
            <Feedback pending={updates.isFetching} error={updates.error} />
            {updates.data?.items.length === 0 && empty}
            {updates.data?.items.map((item) => (
              <button
                key={item.id}
                type="button"
                className={"block text-left " + link}
                aria-haspopup="dialog"
                onClick={() => setPickupPlotId(item.plotSeasonId)}
              >
                <span className="font-mono font-bold">{item.plotCode}</span> · {item.farmerName} ·{" "}
                {item.kind === "HARVEST_REPORTED"
                  ? text("Đã thu hoạch", "Harvested")
                  : text("Dự kiến", "Planned")}{" "}
                <span className={numeric}>{item.date} · {new Date(item.recordedAt).toLocaleString()}</span>
              </button>
            ))}
          </details>
          <section className={card}>
            <h2 className="record-card-title">
              {text(
                "Tiến độ cả vụ · Thửa chưa lập phiếu",
                "Season progress · Plots without receipts",
              )}{" "}
              ({progress.data?.totalCount ?? 0})
            </h2>
            <Feedback error={progress.error} pending={progress.isFetching} />
            {progress.data?.items.length === 0 ? (
              empty
            ) : (
              <div className="overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-raised text-xs uppercase tracking-wider text-ink-secondary dark:bg-surface-overlay">
                    <tr>
                      {[
                        text("Thửa · Nông hộ", "Plot · Farmer"),
                        text("Dự kiến thu hoạch", "Planned harvest"),
                        text("Đã thu hoạch", "Reported harvest"),
                        text("Ngày nhận", "Collection"),
                        text("Trạng thái lịch", "Schedule"),
                      ].map((s) => (
                        <th className="p-2 font-semibold" key={s}>
                          {s}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {progress.data?.items.map((row) => (
                      <tr
                        className="border-t border-ink-tertiary/20 [&>td]:p-2"
                        key={row.plotSeasonId}
                      >
                        <td>
                          <button
                            type="button"
                            className={link + " text-left"}
                            aria-haspopup="dialog"
                            onClick={() => setPickupPlotId(row.plotSeasonId)}
                          >
                            <span className="font-mono font-bold">{row.plotCode}</span> · {row.farmerName}
                          </button>
                        </td>
                        <td className={numeric}>{row.plannedHarvestOn || "—"}</td>
                        <td className={numeric}>{row.reportedHarvestOn || "—"}</td>
                        <td className={numeric}>{row.scheduleDate || "—"}</td>
                        <td>
                          {scheduleLabel(row.scheduleStatus || "NONE", text)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {progress.data &&
              pages(progressPage, progress.data.hasMore, setProgressPage)}
          </section>
        </>
      )}
      {report && data && (
        <section className={card}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-ink-secondary">
              {text(
                "Chi phí ghi nhận không xác nhận đã thanh toán.",
                "Recorded costs do not confirm payment.",
              )}
            </p>
            <button
              className="record-button record-primary"
              disabled={csv.isPending}
              onClick={() => csv.mutate()}
            >
              {text("Tải CSV", "Download CSV")}
            </button>
          </div>
          <dl className="grid gap-3 sm:grid-cols-3">
            {[
              [
                text("Khối lượng PRC", "Registered mass"),
                formatAmount(data.registeredMassKg) + " kg",
              ],
              [
                text("Dòng có giá", "Priced lines"),
                data.pricedLineCount + " / " + data.lineCount,
              ],
              [
                text("Chi phí/kg", "Cost/kg"),
                data.recordedCostPerKgVnd
                  ? formatAmount(data.recordedCostPerKgVnd) + " VND"
                  : "—",
              ],
              [text("Tiền mua", "Purchase"), formatAmount(data.purchaseVnd) + " VND"],
              [
                text("Vận chuyển", "Transport"),
                formatAmount(data.transportVnd) + " VND",
              ],
              [text("Bốc xếp", "Handling"), formatAmount(data.handlingVnd) + " VND"],
              [text("Khác", "Other"), formatAmount(data.otherVnd) + " VND"],
              [
                text("Tổng đã ghi nhận", "Recorded total"),
                formatAmount(data.recordedTotalVnd) + " VND",
              ],
            ].map(([name, value]) => (
              <div className="rounded-xl bg-surface-raised p-3" key={name}>
                <dt className="text-xs text-ink-secondary">{name}</dt>
                <dd className="mt-1 break-words font-mono text-sm font-bold tabular-nums text-ink-primary">{value}</dd>
              </div>
            ))}
          </dl>
          {data.items.length === 0 && empty}
          {data.items.map((row) => (
            <Link
              className="flex flex-wrap justify-between gap-2 border-t border-ink-tertiary/20 py-3"
              key={row.procurementId}
              to={receiptPath(row.procurementId)}
            >
              <span className="font-mono font-bold text-accent-primary hover:underline">{row.procurementCode}</span>
              <span className={numeric}>
                {new Date(row.receivedAt).toLocaleDateString(locale, {
                  timeZone: "Asia/Ho_Chi_Minh",
                })}{" "}
                · {formatAmount(row.registeredMassKg)} kg
              </span>
              <strong className="font-mono font-bold tabular-nums">{formatAmount(row.recordedTotalVnd)} VND</strong>
            </Link>
          ))}
          {pages(page, data.hasMore, setPage)}
        </section>
      )}
    </main>
  );
}
