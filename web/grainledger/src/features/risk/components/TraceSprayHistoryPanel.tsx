import { useState } from "react";
import {
  ArrowLeft,
  CaretLeft,
  CaretRight,
  ClipboardText,
  Eye,
  LockSimple,
  SprayBottle,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/api/client";
import { catalogsEndpoints } from "@/api/catalogs";
import {
  procurementEndpoints,
  type SprayDeclarationSummary,
} from "@/api/procurement";
import { collectPages } from "@/api/query";
import { useAuthStore } from "@/app/store/authStore";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";

import { activeSubstanceNames, declaredIngredientIds } from "../model/traceSprayIngredients";

const PAGE_SIZE = 10;

export function TraceSprayHistoryPanel({
  plotSeasonId,
  plotLabel,
  seasonLabel,
}: {
  plotSeasonId: string | null | undefined;
  plotLabel?: string | null;
  seasonLabel?: string | null;
}) {
  const { i18n } = useTranslation();
  const text = useWorkflowText();
  const user = useAuthStore((s) => s.user);
  const userId = user?.id ?? "anon";
  const orgId = user?.organizationId ?? "none";
  const canReadSpray = Boolean(
    user?.permissions.some((p) => p === "farms.read" || p === "farms.write"),
  );

  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<SprayDeclarationSummary | null>(null);
  const [prevPlotSeasonId, setPrevPlotSeasonId] = useState(plotSeasonId);
  if (plotSeasonId !== prevPlotSeasonId) {
    setPrevPlotSeasonId(plotSeasonId);
    setPage(1);
    setSelected(null);
  }

  const list = useQuery({
    queryKey: [
      "trace-spray-list",
      userId,
      orgId,
      plotSeasonId ?? "",
      page,
      PAGE_SIZE,
    ],
    queryFn: () =>
      procurementEndpoints.getSprayDeclarations({
        plotSeasonId: plotSeasonId!,
        page,
        pageSize: PAGE_SIZE,
      }),
    enabled: Boolean(canReadSpray && plotSeasonId),
    retry: false,
  });

  const detail = useQuery({
    queryKey: ["trace-spray-detail", userId, orgId, selected?.id ?? ""],
    queryFn: () => procurementEndpoints.getSprayDeclaration(selected!.id),
    enabled: Boolean(canReadSpray && selected?.id),
    retry: false,
  });

  const substances = useQuery({
    queryKey: ["field-spray-substances", userId, orgId],
    queryFn: () => collectPages(catalogsEndpoints.getActiveSubstances),
    enabled: Boolean(canReadSpray && selected?.id),
    retry: false,
  });

  const substanceNames = activeSubstanceNames(substances.data);
  const dateFormat = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeZone: "UTC",
  });

  const formatDate = (value: string) => (
    <time dateTime={value} className="whitespace-nowrap">
      {dateFormat.format(new Date(value))}
    </time>
  );

  const listForbidden =
    list.error instanceof ApiError && list.error.status === 403;
  const informationSource = detail.data?.informationSource?.trim();
  const sourceIsCode = Boolean(informationSource && /^[A-Z][A-Z0-9_]+$/.test(informationSource));
  const detailForbidden =
    detail.error instanceof ApiError && detail.error.status === 403;

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-ink-tertiary/20 bg-surface-raised/40 p-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-tertiary/15 pb-2">
        <p className="flex items-center gap-1.5 font-semibold text-ink-primary">
          <SprayBottle size={15} className="text-accent-primary" aria-hidden="true" />
          <span>
            {text("Lịch sử phun thuốc", "Spray history")}
            {[plotLabel, seasonLabel].filter(Boolean).length > 0
              ? ` · ${[plotLabel, seasonLabel].filter(Boolean).join(" · ")}`
              : ""}
          </span>
        </p>
      </div>

      {!plotSeasonId ? (
        <p role="status" className="text-ink-secondary">
          {text(
            "Thiếu mã ruộng–vụ (plotSeasonId) nên không thể tra cứu lịch sử phun thuốc cho dòng này.",
            "Missing plot-season identifier (plotSeasonId); spray history cannot be queried for this row.",
          )}
        </p>
      ) : !canReadSpray || listForbidden ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-ink-tertiary/20 bg-surface-base p-2.5 text-ink-secondary"
        >
          <LockSimple size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            {text(
              "Không có quyền xem khai báo phun thuốc.",
              "No permission to view spray declarations.",
            )}
          </span>
        </div>
      ) : selected ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="inline-flex items-center gap-1.5 rounded-full border border-ink-tertiary/25 bg-surface-base px-3 py-1.5 font-semibold text-ink-primary hover:bg-surface-raised"
            >
              <ArrowLeft size={14} aria-hidden="true" />
              <span>{text("Quay lại danh sách", "Back to list")}</span>
            </button>
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink-secondary">
              <ClipboardText size={14} className="text-accent-primary" aria-hidden="true" />
              <span>{text("Chi tiết khai báo", "Declaration details")}</span>
            </span>
          </div>

          {detail.isPending && (
            <div className="flex justify-center py-4">
              <GrainLoader
                size="sm"
                label={text(
                  "Đang tải chi tiết khai báo phun…",
                  "Loading spray declaration details…",
                )}
              />
            </div>
          )}

          {detail.error && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-functional-rejected-border bg-functional-rejected-bg/40 p-2.5 text-accent-danger"
            >
              <span>
                {detailForbidden
                  ? text(
                      "Không có quyền đọc chi tiết khai báo này (403).",
                      "Permission denied reading this declaration (403).",
                    )
                  : detail.error instanceof Error
                    ? detail.error.message
                    : String(detail.error)}
              </span>
              {!detailForbidden && (
                <button
                  type="button"
                  onClick={() => void detail.refetch()}
                  className="rounded-lg border border-functional-rejected-border bg-surface-base px-2.5 py-1 font-semibold hover:bg-surface-raised"
                >
                  {text("Thử lại", "Retry")}
                </button>
              )}
            </div>
          )}

          {detail.data && (
            <div className="space-y-3 rounded-lg border border-ink-tertiary/15 bg-surface-base p-3">
              <dl className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <dt className="text-[11px] text-ink-secondary">
                    {text("Ngày phun", "Application date")}
                  </dt>
                  <dd className="font-semibold text-ink-primary">
                    {formatDate(detail.data.appliedOn)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-ink-secondary">
                    {text("Nguồn thông tin", "Information source")}
                  </dt>
                  <dd className="font-semibold text-ink-primary">
                    {informationSource === "FARMER_SELF_REPORTED"
                      ? text("Nông dân tự khai báo", "Reported by farmer")
                      : sourceIsCode
                        ? text("Chưa rõ nguồn thông tin", "Unknown information source")
                        : informationSource || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-ink-secondary">
                    {text("Tham chiếu chứng cứ", "Evidence reference")}
                  </dt>
                  <dd className="font-mono text-ink-primary break-all">
                    {detail.data.evidenceRef || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-ink-secondary">
                    {text("Ghi nhận lúc", "Recorded at")}
                  </dt>
                  <dd className="text-ink-primary">
                    <time dateTime={detail.data.recordedAt}>
                      {new Date(detail.data.recordedAt).toLocaleString(i18n.language)}
                    </time>
                  </dd>
                </div>
              </dl>
              {sourceIsCode && (
                <details>
                  <summary className="cursor-pointer font-semibold text-accent-primary">
                    {text("Chi tiết kiểm toán khai báo", "Declaration audit details")}
                  </summary>
                  <p className="break-all font-mono">{informationSource}</p>
                </details>
              )}

              <div className="space-y-1.5 border-t border-ink-tertiary/10 pt-2.5">
                <p className="font-semibold text-ink-primary">
                  {text("Sản phẩm và hoạt chất", "Products and active substances")}
                </p>
                {substances.isError && (
                  <div role="alert" className="flex flex-wrap items-center gap-2 text-accent-danger">
                    {text("Không thể tải danh mục hoạt chất", "Unable to load the active substance catalog")}
                    <button type="button" onClick={() => void substances.refetch()} className="font-semibold underline">
                      {text("Thử tải lại danh mục", "Retry substance catalog")}
                    </button>
                  </div>
                )}
                <ul className="divide-y divide-ink-tertiary/10 rounded-lg border border-ink-tertiary/15 bg-surface-raised/30">
                  {detail.data.items.map((item) => {
                    const ids = declaredIngredientIds(item);
                    return (
                      <li key={item.id} className="space-y-1 px-3 py-2 text-ink-primary">
                        {item.productName && <p className="break-words font-semibold">{item.productName}</p>}
                        {ids.length > 0 ? (
                          <ul className="list-disc space-y-0.5 ps-4">
                            {ids.map((id) => (
                              <li key={id}>
                                {substanceNames.get(id) ||
                                  (substances.isPending
                                    ? text("Đang tải tên hoạt chất…", "Loading active substance name…")
                                    : text("Chưa xác định tên hoạt chất", "Active substance name unavailable"))}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-ink-secondary">
                            {text("Chưa khai báo hoạt chất", "No active substance declared")}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {list.isPending && (
            <div className="flex justify-center py-4">
              <GrainLoader
                size="sm"
                label={text("Đang tải lịch sử phun…", "Loading spray history…")}
              />
            </div>
          )}

          {list.error && !listForbidden && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-functional-rejected-border bg-functional-rejected-bg/40 p-2.5 text-accent-danger"
            >
              <span>
                {list.error instanceof Error
                  ? list.error.message
                  : String(list.error)}
              </span>
              <button
                type="button"
                onClick={() => void list.refetch()}
                className="rounded-lg border border-functional-rejected-border bg-surface-base px-2.5 py-1 font-semibold hover:bg-surface-raised"
              >
                {text("Thử lại", "Retry")}
              </button>
            </div>
          )}

          {list.data && (
            <>
              {list.data.items.length === 0 ? (
                <p
                  role="status"
                  className="rounded-lg border border-dashed border-ink-tertiary/20 bg-surface-base px-3 py-3 text-ink-secondary"
                >
                  {text(
                    "Chưa có khai báo phun thuốc, không đồng nghĩa với không sử dụng thuốc",
                    "No spray declarations recorded; this does not mean no pesticides were used",
                  )}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-ink-tertiary/15 bg-surface-base">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="border-b border-ink-tertiary/15 bg-surface-raised text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                      <tr>
                        <th scope="col" className="px-3 py-2">
                          {text("Ngày phun", "Application date")}
                        </th>
                        <th scope="col" className="px-3 py-2 text-right">
                          {text("Số mục", "Items")}
                        </th>
                        <th scope="col" className="px-3 py-2">
                          {text("Ghi nhận lúc", "Recorded at")}
                        </th>
                        <th scope="col" className="px-3 py-2 text-right">
                          {text("Chi tiết", "Details")}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink-tertiary/10">
                      {list.data.items.map((row) => (
                        <tr key={row.id} className="hover:bg-surface-raised/50">
                          <td className="px-3 py-2 font-medium text-ink-primary">
                            {formatDate(row.appliedOn)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {row.itemCount}
                          </td>
                          <td className="px-3 py-2 text-ink-secondary">
                            <time dateTime={row.recordedAt}>
                              {new Date(row.recordedAt).toLocaleString(i18n.language)}
                            </time>
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => setSelected(row)}
                              className="inline-flex items-center gap-1 rounded-lg border border-ink-tertiary/20 bg-surface-raised px-2.5 py-1 font-semibold text-accent-primary hover:bg-surface-overlay"
                            >
                              <Eye size={13} aria-hidden="true" />
                              <span>{text("Chi tiết", "Details")}</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {(page > 1 || list.data.hasMore) && (
                <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-ink-secondary">
                  <button
                    type="button"
                    disabled={page <= 1 || list.isFetching}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-ink-tertiary/20 bg-surface-base px-2.5 py-1 font-semibold text-ink-primary disabled:opacity-40"
                  >
                    <CaretLeft size={12} aria-hidden="true" />
                    <span>{text("Trước", "Prev")}</span>
                  </button>
                  <span className="font-mono">
                    {text(`Trang ${page}`, `Page ${page}`)}
                  </span>
                  <button
                    type="button"
                    disabled={!list.data.hasMore || list.isFetching}
                    onClick={() => setPage((p) => p + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-ink-tertiary/20 bg-surface-base px-2.5 py-1 font-semibold text-ink-primary disabled:opacity-40"
                  >
                    <span>{text("Sau", "Next")}</span>
                    <CaretRight size={12} aria-hidden="true" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
