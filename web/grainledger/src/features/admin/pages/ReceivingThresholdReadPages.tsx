import { useId, useState } from "react";
import { ArrowLeft, ClockCounterClockwise, Funnel, Scales, X } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { adminEndpoints } from "@/api/admin";
import { ledgerEndpoints, type ReceivingThresholdScope } from "@/api/ledger";
import { useAuthStore } from "@/app/store/authStore";
import {
  RecordEmpty,
  RecordFeedback,
  RecordPagination,
  RecordRefresh,
  RecordTable,
  RecordWorkspace,
} from "@/shared/ui/RecordWorkspace";
import { StatusBadge, type StatusType } from "@/shared/ui/StatusBadge";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { adminPaths } from "../paths";

function thresholdActionStatus(action: string): StatusType {
  switch (action) {
    case "DELETE":
      return "REJECTED";
    case "UPDATE":
      return "IN_PROGRESS";
    case "CREATE":
    case "SET":
    case "INITIALIZE":
      return "ACTIVE";
    default:
      return "CLOSED";
  }
}

export function OwnReceivingThresholdPage() {
  const { t } = useTranslation();
  const text = useWorkflowText();
  const user = useAuthStore(state => state.user);
  const query = useQuery({ queryKey: ["own-receiving-threshold", user?.id, user?.organizationId], queryFn: ledgerEndpoints.getOwnCompanyReceivingThreshold });
  return <RecordWorkspace section={text("Chính sách tiếp nhận nguyên liệu", "Material receiving policy")}
    title={t("receivingThreshold.own")} description={t("receivingThreshold.applies")}
    actions={<RecordRefresh pending={query.isFetching} onRefresh={() => { void query.refetch(); }} />}>
    <section aria-labelledby="company-threshold-title" className="record-card rounded-xl">
      <header className="record-card-header">
        <div className="flex min-w-0 items-center gap-3">
          <span className="record-icon-tile"><Scales aria-hidden="true" size={22} weight="bold" /></span>
          <div className="min-w-0 break-words">
            <h2 id="company-threshold-title" className="record-card-title">{t("receivingThreshold.effective")}</h2>
            {user?.organizationName && <p className="mt-0.5 text-xs text-ink-secondary">{user.organizationName}</p>}
          </div>
        </div>
        {query.data && <StatusBadge status="ACTIVE" label={t(`receivingThreshold.scope.${query.data.source}`)} />}
      </header>
      <RecordFeedback error={query.error} pending={query.isPending} label={text("Đang tải ngưỡng tiếp nhận…", "Loading the receiving threshold…")} />
      {query.data && <dl className="flex flex-wrap items-start justify-between gap-4 p-4 sm:p-5">
        <div>
          <dt className="text-xs text-ink-secondary">{text("Tỷ lệ hao hụt cho phép", "Allowed loss percentage")}</dt>
          <dd className="mt-1 font-mono text-3xl font-bold tabular-nums text-accent-primary [overflow-wrap:anywhere]">{query.data.percentage}%</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-ink-secondary">{t("receivingThreshold.revision")}</dt>
          <dd className="mt-1 break-all font-mono text-sm">{query.data.revision}</dd>
        </div>
      </dl>}
    </section>
  </RecordWorkspace>;
}

export function ReceivingThresholdHistoryPage() {
  const { t, i18n } = useTranslation();
  const text = useWorkflowText();
  const historyHeadingId = useId();
  const userId = useAuthStore(state => state.user?.id);
  const [page, setPage] = useState(1);
  const [companyId, setCompany] = useState("");
  const [scope, setScope] = useState<ReceivingThresholdScope | "">("");
  const organizations = useQuery({ queryKey: ["threshold-history-companies", userId], queryFn: async () => (await adminEndpoints.getOrganizations()).filter(org => org.kind === "Customer") });
  const history = useQuery({ queryKey: ["threshold-history", userId, page, scope, companyId], queryFn: () => ledgerEndpoints.getReceivingThresholdHistory({ page, pageSize: 20, scope: scope || undefined, companyId: companyId || undefined }), staleTime: 0 });
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium", timeStyle: "short" });
  const percentage = (value: string | null) => value == null ? "—" : `${value}%`;
  const hasFilters = Boolean(scope || companyId);
  return <RecordWorkspace
    section={text("Chính sách tiếp nhận nguyên liệu", "Material receiving policy")}
    title={t("receivingThreshold.history")}
    description={text(
      "Nhật ký khởi tạo, cập nhật và gỡ bỏ ngưỡng hao hụt tiếp nhận theo mặc định hệ thống và từng doanh nghiệp.",
      "Audit log of receiving loss threshold creations, updates, and removals across system defaults and company overrides.",
    )}
    actions={<>
      <RecordRefresh
        pending={history.isFetching || organizations.isFetching}
        onRefresh={() => {
          void history.refetch();
          void organizations.refetch();
        }}
      />
      <Link to={adminPaths.receivingThresholds} className="record-button rounded-full">
        <ArrowLeft size={16} aria-hidden="true" />
        <span>{t("nav.admin.receivingThresholds")}</span>
      </Link>
    </>}
  >
    <search className="record-card record-filter block p-4" aria-label={text("Bộ lọc lịch sử ngưỡng tiếp nhận", "Receiving threshold history filters")}>
      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <div>
          <label htmlFor="threshold-history-scope" className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
            <Funnel size={14} aria-hidden="true" className="text-accent-primary" />
            {t("receivingThreshold.source")}
          </label>
          <select
            id="threshold-history-scope"
            value={scope}
            onChange={event => {
              setScope(event.target.value as typeof scope);
              setCompany("");
              setPage(1);
            }}
          >
            <option value="">{t("receivingThreshold.all")}</option>
            <option value="SYSTEM_DEFAULT">{t("receivingThreshold.scope.SYSTEM_DEFAULT")}</option>
            <option value="COMPANY_OVERRIDE">{t("receivingThreshold.scope.COMPANY_OVERRIDE")}</option>
          </select>
        </div>
        <div>
          <label htmlFor="threshold-history-company" className="mb-1.5 block text-xs font-semibold text-ink-secondary">
            {t("field.seasons.company")}
          </label>
          <select
            id="threshold-history-company"
            value={companyId}
            disabled={scope === "SYSTEM_DEFAULT" || organizations.isPending}
            className="disabled:cursor-not-allowed disabled:opacity-60"
            onChange={event => {
              setCompany(event.target.value);
              setPage(1);
            }}
          >
            <option value="">{t("receivingThreshold.all")}</option>
            {organizations.data?.map(org => <option key={org.id} value={org.id}>{org.name}</option>)}
          </select>
        </div>
        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setScope("");
              setCompany("");
              setPage(1);
            }}
            className="record-button shrink-0"
          >
            <X size={14} aria-hidden="true" />
            {text("Xóa bộ lọc", "Clear filters")}
          </button>
        )}
      </div>
    </search>

    <section aria-labelledby={historyHeadingId} className="record-card rounded-xl">
      <header className="record-card-header">
        <div className="flex min-w-0 items-center gap-3">
          <span className="record-icon-tile">
            <ClockCounterClockwise aria-hidden="true" size={20} weight="bold" />
          </span>
          <div className="min-w-0 break-words">
            <h2 id={historyHeadingId} className="record-card-title">{t("receivingThreshold.changes")}</h2>
            <p data-ui-detail="secondary" className="mt-0.5 text-xs text-ink-secondary">
              {text(
                "Hiển thị tối đa 20 bản ghi thay đổi mỗi trang theo thời gian gần nhất.",
                "Displays up to 20 threshold change records per page ordered by most recent.",
              )}
            </p>
          </div>
        </div>
        {history.data && (
          <span className="rounded-full bg-accent-primary/10 px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums text-accent-primary">
            {history.data.totalCount}
          </span>
        )}
      </header>
      <RecordFeedback
        error={history.error ?? organizations.error}
        pending={history.isPending}
        label={text("Đang tải lịch sử ngưỡng tiếp nhận…", "Loading receiving threshold history…")}
      />
      {history.data && <>
        {history.data.items.length === 0 ? (
          <RecordEmpty icon={<ClockCounterClockwise size={40} />}>
            {t("receivingThreshold.empty")}
          </RecordEmpty>
        ) : (
          <RecordTable labelledBy={historyHeadingId}>
            <thead className="sticky top-0 z-10">
              <tr>
                <th scope="col">{t("receivingThreshold.time")}</th>
                <th scope="col">{t("receivingThreshold.source")}</th>
                <th scope="col" className="text-end">{t("receivingThreshold.before")}</th>
                <th scope="col" className="text-end">{t("receivingThreshold.after")}</th>
                <th scope="col">{t("receivingThreshold.actor")}</th>
                <th scope="col">{t("receivingThreshold.reason")}</th>
              </tr>
            </thead>
            <tbody>
              {history.data.items.map(item => (
                <tr key={item.revision}>
                  <td className="whitespace-nowrap">
                    <time dateTime={item.recordedAt} className="font-mono tabular-nums text-ink-secondary">
                      {date.format(new Date(item.recordedAt))}
                    </time>
                  </td>
                  <th scope="row" className="min-w-44 font-semibold text-ink-primary">
                    <div className="flex flex-col items-start gap-1">
                      <span className="[overflow-wrap:anywhere]">
                        {item.companyName ?? t(`receivingThreshold.scope.${item.scope}`)}
                      </span>
                      <StatusBadge
                        status={thresholdActionStatus(item.action)}
                        label={t(`receivingThreshold.action.${item.action}`, { defaultValue: item.action })}
                        size="sm"
                      />
                    </div>
                  </th>
                  <td className="whitespace-nowrap text-end font-mono tabular-nums text-ink-secondary">
                    {percentage(item.oldPercentage)}
                  </td>
                  <td className={`whitespace-nowrap text-end font-mono tabular-nums ${item.newPercentage == null ? "text-ink-tertiary" : "font-semibold text-accent-primary"}`}>
                    {percentage(item.newPercentage)}
                  </td>
                  <td className="whitespace-nowrap text-ink-primary">
                    {item.actorName ?? <span className="text-ink-tertiary">—</span>}
                  </td>
                  <td className="min-w-44 max-w-md text-ink-secondary [overflow-wrap:anywhere]">
                    {item.reason || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </RecordTable>
        )}
        <RecordPagination
          label={t("receivingThreshold.history")}
          page={page}
          count={history.data.totalCount}
          hasMore={history.data.hasMore}
          onPage={setPage}
        />
      </>}
    </section>
  </RecordWorkspace>;
}
