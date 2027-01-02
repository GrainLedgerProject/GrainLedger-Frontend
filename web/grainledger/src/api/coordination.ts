import { apiFetch } from "./client";
import { withApiQuery, type ApiPage } from "./query";
import type { NotificationQuery } from "./ledger";

type ScheduleEvent = {
  status: string;
  date: string;
  revision: number;
  recordedAt: string;
};
export interface Schedule {
  status: string;
  date: string | null;
  revision: number;
  history: ScheduleEvent[];
  canPropose: boolean;
  canCounter: boolean;
  canConfirm: boolean;
  canCancel: boolean;
}
export type ScheduleChange =
  | { action: "PROPOSE" | "COUNTER"; date: string }
  | { action: "CANCEL" | "CONFIRM" };
export interface WorkItem {
  kind: string;
  farmerCode: string;
  plotCode?: string;
  plotSeasonId?: string;
  procurementCode?: string;
  procurementId?: string;
  dueOn?: string;
}
interface CostRow {
  registeredMassKg: string;
  lineCount: number;
  pricedLineCount: number;
  purchaseVnd: string;
  transportVnd: string;
  handlingVnd: string;
  otherVnd: string;
  recordedTotalVnd: string;
}
type Report = CostRow &
  ApiPage<
    CostRow & {
      procurementId: string;
      procurementCode: string;
      receivedAt: string;
    }
  > & { recordedCostPerKgVnd: string | null };
type Filters = { seasonId: string; from: string; to: string };
type CostFilters = Filters & { farmerId: string };
type Alert = {
  id: string;
  plotSeasonId: string;
  message: string;
  createdAt: string;
  readAt: string | null;
};
const scheduleUrl = (id: string) =>
  `/api/crop-calendar/plot-seasons/${encodeURIComponent(id)}/procurement-schedule`;
const post = (body: object) => ({ method: "POST", body: JSON.stringify(body) });
export const coordination = {
  schedule: (id: string) => apiFetch<Schedule>(scheduleUrl(id)),
  change: (id: string, expectedRevision: number, change: ScheduleChange) =>
    apiFetch(scheduleUrl(id), post({ ...change, expectedRevision })),
  actions: () =>
    apiFetch<{
      items: {
        plotSeasonId: string;
        plotCode: string;
        kind: string;
        date: string;
      }[];
    }>("/api/crop-calendar/farmer/schedule-actions"),
  harvestUpdates: (seasonId: string) =>
    apiFetch<{
      items: {
        id: string;
        plotSeasonId: string;
        plotCode: string;
        farmerName: string;
        kind: string;
        date: string;
        recordedAt: string;
      }[];
    }>(withApiQuery("/api/crop-calendar/harvest-updates", { seasonId })),
  work: (filters: Filters, page: number) =>
    apiFetch<ApiPage<WorkItem>>(
      withApiQuery("/api/capture/work-items", { ...filters, page }),
    ),
  report: (filters: CostFilters, page: number) =>
    apiFetch<Report>(
      withApiQuery("/api/procurement-costs/report", { ...filters, page }),
    ),
  csv: (filters: CostFilters) =>
    apiFetch<Blob>(withApiQuery("/api/procurement-costs/report.csv", filters), {
      responseType: "blob",
    }),
  getNotifications: (
    query: NotificationQuery,
    options: { signal?: AbortSignal },
  ) =>
    apiFetch<ApiPage<Alert>>(
      withApiQuery("/api/capture/notifications", query),
      options,
    ),
  readNotification: (id: string) =>
    apiFetch<{ id: string }>(
      `/api/capture/notifications/${encodeURIComponent(id)}/read`,
      post({}),
    ),
};
