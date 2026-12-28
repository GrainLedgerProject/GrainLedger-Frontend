import { useMemo, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CaretLeft,
  CaretRight,
  CheckCircle,
  CheckSquare,
  ClipboardText,
  Drop,
  WarningCircle,
} from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { catalogsEndpoints, type ActiveSubstanceDto } from "@/api/catalogs";
import {
  createFarmerCommand,
  farmerAccessEndpoints,
  farmerReviewEndpoints,
  type FarmerAccessLinkDto,
  type FarmerPlotSeasonAssignmentDto,
  type FarmerReviewInput,
} from "@/api/farmerAccess";
import {
  procurementEndpoints,
  type PlotSeasonReference,
} from "@/api/procurement";
import { collectPages } from "@/api/query";
import { useAuthStore } from "@/app/store/authStore";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { MarketFlag } from "@/shared/ui/MarketFlag";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import {
  formatDateTime,
  formatSprayDate,
  parseFarmerSprayPayload,
  reviewActionLabel,
  reviewStatusMeta,
  summarizeSprayPayload,
} from "../model/farmerSprayReview";

type StatusFilter =
  | "ALL"
  | "SUBMITTED"
  | "APPROVED"
  | "NEEDS_INFORMATION"
  | "CLOSED";

function matchesStatusFilter(status: string, filter: StatusFilter): boolean {
  const upper = status.toUpperCase();
  if (filter === "ALL") return true;
  if (filter === "SUBMITTED") return upper === "SUBMITTED";
  if (filter === "APPROVED")
    return upper === "ACCEPTED" || upper === "RECORDED";
  if (filter === "NEEDS_INFORMATION") return upper === "NEEDS_INFORMATION";
  if (filter === "CLOSED") return upper === "REJECTED" || upper === "WITHDRAWN";
  return true;
}

export function FarmerSprayReviewsPage() {
  const { i18n } = useTranslation();
  const text = useWorkflowText();
  const locale = i18n.language.startsWith("en") ? "en-US" : "vi-VN";
  const cache = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const userKey = `${user?.id ?? "anon"}:${user?.organizationId ?? "none"}`;
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [selectedId, setSelectedId] = useState("");
  const [action, setAction] =
    useState<FarmerReviewInput["action"]>("ACCEPT_NEW");
  const [existingDeclarationId, setExistingDeclarationId] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState("");

  const reviews = useQuery({
    queryKey: ["farmer-spray-reviews", userKey, page],
    queryFn: () => farmerReviewEndpoints.getReviews({ page, pageSize: 50 }),
  });

  // Non-blocking context lookups to replace raw IDs with readable names.
  const substancesQuery = useQuery({
    queryKey: ["farmer-spray-review-substances", userKey],
    queryFn: () =>
      collectPages(catalogsEndpoints.getActiveSubstances).catch(
        () => [] as ActiveSubstanceDto[],
      ),
    staleTime: 5 * 60_000,
    retry: false,
  });

  const linksQuery = useQuery({
    queryKey: ["farmer-spray-review-links", userKey],
    queryFn: () =>
      farmerAccessEndpoints
        .getLinks()
        .then((res) => res.items)
        .catch(() => [] as FarmerAccessLinkDto[]),
    staleTime: 2 * 60_000,
    retry: false,
  });

  const plotSeasonsQuery = useQuery({
    queryKey: ["farmer-spray-review-plot-seasons", userKey],
    queryFn: () =>
      collectPages((q) => procurementEndpoints.getPlotSeasons(q)).catch(
        () => [] as PlotSeasonReference[],
      ),
    staleTime: 2 * 60_000,
    retry: false,
  });

  const allItems = useMemo(
    () => reviews.data?.items ?? [],
    [reviews.data?.items],
  );
  const filterCounts = useMemo(
    () => ({
      ALL: allItems.length,
      SUBMITTED: allItems.filter((i) =>
        matchesStatusFilter(i.status, "SUBMITTED"),
      ).length,
      APPROVED: allItems.filter((i) =>
        matchesStatusFilter(i.status, "APPROVED"),
      ).length,
      NEEDS_INFORMATION: allItems.filter((i) =>
        matchesStatusFilter(i.status, "NEEDS_INFORMATION"),
      ).length,
      CLOSED: allItems.filter((i) => matchesStatusFilter(i.status, "CLOSED"))
        .length,
    }),
    [allItems],
  );

  const visibleItems = useMemo(
    () =>
      allItems.filter((item) => matchesStatusFilter(item.status, statusFilter)),
    [allItems, statusFilter],
  );

  const defaultSubmissionId = useMemo(() => {
    if (visibleItems.length === 0) return "";
    return (
      visibleItems.find((item) => item.status.toUpperCase() === "SUBMITTED")
        ?.id ?? visibleItems[0].id
    );
  }, [visibleItems]);

  const activeSubmissionId =
    selectedId && visibleItems.some((item) => item.id === selectedId)
      ? selectedId
      : defaultSubmissionId;

  const activeIndex = visibleItems.findIndex(
    (item) => item.id === activeSubmissionId,
  );

  const detail = useQuery({
    queryKey: ["farmer-spray-review-detail", userKey, activeSubmissionId],
    queryFn: () => farmerReviewEndpoints.getReviewDetail(activeSubmissionId),
    enabled: Boolean(activeSubmissionId),
  });

  const linkByUserId = useMemo(() => {
    const map = new Map<string, FarmerAccessLinkDto>();
    for (const link of linksQuery.data ?? []) {
      map.set(link.userId, link);
    }
    return map;
  }, [linksQuery.data]);

  const matchedLinkIds = useMemo(() => {
    const ids = new Set<string>();
    for (const item of allItems) {
      const link = linkByUserId.get(item.farmerUserId);
      if (link) ids.add(link.id);
    }
    if (detail.data) {
      const link = linkByUserId.get(detail.data.submission.farmerUserId);
      if (link) ids.add(link.id);
    }
    return Array.from(ids).sort();
  }, [allItems, detail.data, linkByUserId]);

  const assignmentsQuery = useQuery({
    queryKey: ["farmer-spray-review-assignments", userKey, matchedLinkIds],
    queryFn: async () => {
      const results = await Promise.allSettled(
        matchedLinkIds.map((linkId) =>
          farmerAccessEndpoints.getLinkAssignments(linkId),
        ),
      );
      const map: Record<string, FarmerPlotSeasonAssignmentDto> = {};
      for (const result of results) {
        if (result.status === "fulfilled") {
          for (const assignment of result.value.items) {
            map[assignment.id] = assignment;
          }
        }
      }
      return map;
    },
    enabled: matchedLinkIds.length > 0,
    staleTime: 2 * 60_000,
    retry: false,
  });

  const substanceById = useMemo(() => {
    const map = new Map<string, ActiveSubstanceDto>();
    for (const sub of substancesQuery.data ?? []) {
      map.set(sub.id, sub);
    }
    return map;
  }, [substancesQuery.data]);

  const plotSeasonById = useMemo(() => {
    const map = new Map<string, PlotSeasonReference>();
    for (const ps of plotSeasonsQuery.data ?? []) {
      map.set(ps.id, ps);
    }
    return map;
  }, [plotSeasonsQuery.data]);

  const resolveContext = (farmerUserId: string, assignmentId: string) => {
    const link = linkByUserId.get(farmerUserId) ?? null;
    const assignment = assignmentsQuery.data?.[assignmentId] ?? null;
    const plotSeason = assignment?.plotSeasonId
      ? (plotSeasonById.get(assignment.plotSeasonId) ?? null)
      : null;

    return {
      farmerName: link?.farmerName || null,
      farmerCode: link?.farmerCode || null,
      farmerEmail: link?.email || null,
      plotCode: plotSeason?.plotCode || assignment?.code || null,
      seasonName: plotSeason?.seasonName || assignment?.name || null,
      riceVariety: plotSeason?.riceVariety || assignment?.riceVariety || null,
      marketCode: plotSeason?.targetMarketCode || null,
      marketName:
        plotSeason?.targetMarketName || assignment?.targetMarketName || null,
    };
  };

  const detailParsed = detail.data
    ? parseFarmerSprayPayload(detail.data.submission.payload)
    : null;
  const detailIsNoSpray = Boolean(detailParsed?.noSpraysConfirmed);
  const detailContext = detail.data
    ? resolveContext(
        detail.data.submission.farmerUserId,
        detail.data.submission.assignmentId,
      )
    : null;
  const detailStatusMeta = detail.data
    ? reviewStatusMeta(detail.data.submission.status, text)
    : null;

  const canLinkExisting = Boolean(
    detail.data && !detailIsNoSpray && detail.data.candidates.length > 0,
  );
  const effectiveAction: FarmerReviewInput["action"] =
    action === "LINK_EXISTING" && !canLinkExisting ? "ACCEPT_NEW" : action;

  const reasonRequired = Boolean(
    detail.data &&
    (effectiveAction !== "ACCEPT_NEW" ||
      detail.data.candidates.length > 0 ||
      detailIsNoSpray),
  );

  const selectSubmission = (id: string) => {
    setSelectedId(id);
    if (id !== activeSubmissionId) {
      setAction("ACCEPT_NEW");
      setExistingDeclarationId("");
      setReason("");
      setError(null);
      setNotice("");
    }
  };

  const handleDecision = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail.data || (reasonRequired && !reason.trim())) return;
    if (effectiveAction === "LINK_EXISTING" && !existingDeclarationId) return;
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      await farmerReviewEndpoints.decideReview(
        detail.data.submission.id,
        createFarmerCommand(
          {
            action: effectiveAction,
            reason: reason.trim() || null,
            existingDeclarationId:
              effectiveAction === "LINK_EXISTING"
                ? existingDeclarationId || null
                : null,
          },
          detail.data.submission.version,
        ),
      );
      setReason("");
      setExistingDeclarationId("");
      setAction("ACCEPT_NEW");
      setNotice(
        text("Đã lưu quyết định duyệt khai báo.", "Review decision saved."),
      );
      await Promise.all([
        cache.invalidateQueries({
          queryKey: ["farmer-spray-reviews", userKey],
        }),
        cache.invalidateQueries({
          queryKey: ["farmer-spray-review-detail", userKey, activeSubmissionId],
        }),
      ]);
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  };

  const filterTabs: Array<{ id: StatusFilter; label: string }> = [
    { id: "ALL", label: text("Tất cả", "All") },
    { id: "SUBMITTED", label: text("Chờ duyệt", "Pending") },
    { id: "APPROVED", label: text("Đã duyệt", "Approved") },
    { id: "NEEDS_INFORMATION", label: text("Cần bổ sung", "Needs info") },
    { id: "CLOSED", label: text("Từ chối / Rút", "Closed") },
  ];

  return (
    <div className="space-y-6 pb-8">
      <header className="border-b border-ink-tertiary/15 pb-4">
        <div className="flex items-center gap-2 text-accent-primary">
          <CheckSquare size={18} weight="bold" aria-hidden="true" />
          <span className="text-xs font-semibold uppercase tracking-wider">
            {text("DUYỆT KHAI BÁO NÔNG HỘ", "FARMER SPRAY REVIEWS")}
          </span>
        </div>
        <h1 className="mt-1 font-display text-2xl font-bold text-ink-primary">
          {text(
            "Hàng đợi duyệt khai báo phun thuốc",
            "Farmer spray review queue",
          )}
        </h1>
        <p className="mt-1 text-xs text-ink-secondary">
          {text(
            "Xem thông tin nông hộ, thửa – vụ, thuốc và hoạt chất đã khai báo trước khi chấp nhận, liên kết hoặc yêu cầu bổ sung.",
            "Review farmer, plot-season, product, and active substance details before accepting, linking, or requesting more information.",
          )}
        </p>
      </header>

      <Feedback error={reviews.error ?? detail.error ?? error} />
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-functional-balanced-border bg-functional-balanced-bg px-4 py-2 text-xs font-semibold text-accent-primary"
        >
          {notice}
        </p>
      )}

      <div className="space-y-3 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-4 text-xs shadow-xs sm:p-5 dark:bg-surface-raised">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="spray-review-selector"
              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-secondary"
            >
              <ClipboardText
                size={15}
                className="text-accent-primary"
                aria-hidden="true"
              />
              <span>{text("Chọn tờ khai", "Select submission")}</span>
            </label>
            <div className="flex items-center gap-2 text-[11px] font-medium text-ink-secondary">
              <span>
                {visibleItems.length} {text("tờ khai", "items")}
              </span>
              {(page > 1 || reviews.data?.hasMore) && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={page === 1 || reviews.isFetching}
                    onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                    className="rounded-md border border-ink-tertiary/25 px-2 py-0.5 font-semibold hover:bg-surface-raised disabled:opacity-40"
                  >
                    {text("Trang trước", "Previous")}
                  </button>
                  <button
                    type="button"
                    disabled={!reviews.data?.hasMore || reviews.isFetching}
                    onClick={() => setPage((prev) => prev + 1)}
                    className="rounded-md border border-ink-tertiary/25 px-2 py-0.5 font-semibold hover:bg-surface-raised disabled:opacity-40"
                  >
                    {text("Trang sau", "Next")}
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              id="spray-review-selector"
              name="submissionId"
              value={activeSubmissionId}
              disabled={reviews.isPending || visibleItems.length === 0}
              onChange={(event) => selectSubmission(event.target.value)}
              className="h-10 min-w-0 flex-1 rounded-xl border border-ink-tertiary/25 bg-surface-base px-3 text-xs font-semibold text-ink-primary dark:bg-surface-overlay"
            >
              {reviews.isPending ? (
                <option value="">
                  {text("Đang tải danh sách...", "Loading submissions...")}
                </option>
              ) : visibleItems.length === 0 ? (
                <option value="">
                  {text("Không có tờ khai phù hợp", "No matching submissions")}
                </option>
              ) : (
                visibleItems.map((item) => {
                  const parsed = parseFarmerSprayPayload(item.payload);
                  const ctx = resolveContext(
                    item.farmerUserId,
                    item.assignmentId,
                  );
                  const status = reviewStatusMeta(item.status, text);
                  const title =
                    ctx.farmerName ||
                    ctx.plotCode ||
                    text(
                      `Tờ khai #${item.id.slice(0, 8)}`,
                      `Submission #${item.id.slice(0, 8)}`,
                    );
                  const plotPart =
                    ctx.farmerName && ctx.plotCode ? ctx.plotCode : null;
                  const datePart = parsed?.appliedOn
                    ? formatSprayDate(parsed.appliedOn, locale)
                    : null;
                  const summaryText = summarizeSprayPayload(parsed, text);
                  const optionLabel = `${[title, plotPart, datePart, summaryText]
                    .filter(Boolean)
                    .join(" · ")} (${status.label})`;
                  return (
                    <option key={item.id} value={item.id}>
                      {optionLabel}
                    </option>
                  );
                })
              )}
            </select>

            <button
              type="button"
              aria-label={text("Tờ khai trước", "Previous submission")}
              title={text("Tờ khai trước", "Previous submission")}
              disabled={activeIndex <= 0}
              onClick={() => {
                if (activeIndex > 0) {
                  selectSubmission(visibleItems[activeIndex - 1].id);
                }
              }}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-ink-tertiary/25 bg-surface-base text-ink-primary transition-colors hover:bg-surface-raised disabled:opacity-40 dark:bg-surface-overlay"
            >
              <CaretLeft size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={text("Tờ khai tiếp theo", "Next submission")}
              title={text("Tờ khai tiếp theo", "Next submission")}
              disabled={
                activeIndex < 0 || activeIndex >= visibleItems.length - 1
              }
              onClick={() => {
                if (
                  activeIndex >= 0 &&
                  activeIndex < visibleItems.length - 1
                ) {
                  selectSubmission(visibleItems[activeIndex + 1].id);
                }
              }}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-ink-tertiary/25 bg-surface-base text-ink-primary transition-colors hover:bg-surface-raised disabled:opacity-40 dark:bg-surface-overlay"
            >
              <CaretRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          className="flex flex-wrap gap-2 border-t border-ink-tertiary/10 pt-3 text-xs"
          role="tablist"
          aria-label={text("Lọc theo trạng thái", "Filter by status")}
        >
          {filterTabs.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-semibold transition-colors ${
                  active
                    ? "bg-accent-primary text-ink-inverse"
                    : "border border-ink-tertiary/25 bg-surface-base text-ink-secondary hover:bg-surface-raised dark:bg-surface-raised"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none ${
                    active
                      ? "bg-white/20 text-ink-inverse"
                      : "bg-surface-raised text-ink-tertiary dark:bg-surface-overlay"
                  }`}
                >
                  {filterCounts[tab.id]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <section className="space-y-5 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 text-xs shadow-xs sm:p-6 dark:bg-surface-raised">
        {reviews.isPending ? (
          <div className="flex justify-center py-10">
            <GrainLoader
              size="sm"
              label={text("Đang tải danh sách...", "Loading submissions...")}
            />
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <p className="text-sm font-medium text-ink-secondary">
              {allItems.length === 0
                ? text("Không có tờ khai nào.", "No farmer submissions.")
                : text(
                    "Không có tờ khai nào ở trạng thái đã chọn.",
                    "No submissions match the selected status.",
                  )}
            </p>
            {allItems.length > 0 && statusFilter !== "ALL" && (
              <button
                type="button"
                onClick={() => setStatusFilter("ALL")}
                className="rounded-lg border border-ink-tertiary/25 px-3.5 py-1.5 text-xs font-semibold text-ink-primary hover:bg-surface-raised"
              >
                {text("Xem tất cả tờ khai", "Show all submissions")}
              </button>
            )}
          </div>
        ) : detail.isPending ? (
          <div className="flex justify-center py-10">
            <GrainLoader
              size="sm"
              label={text(
                "Đang tải chi tiết tờ khai...",
                "Loading submission detail...",
              )}
            />
          </div>
        ) : detail.data && detailStatusMeta ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink-tertiary/15 pb-3.5">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-ink-primary sm:text-xl">
                  {detailContext?.farmerName
                    ? `${detailContext.farmerName}${detailContext.farmerCode ? ` (${detailContext.farmerCode})` : ""}`
                    : text(
                        `Tờ khai #${detail.data.submission.id.slice(0, 8)}`,
                        `Submission #${detail.data.submission.id.slice(0, 8)}`,
                      )}
                </h2>
                <p className="flex flex-wrap items-center gap-2 text-[11px] text-ink-secondary">
                  <span className="font-mono">
                    #{detail.data.submission.id.slice(0, 8)}
                  </span>
                  <span>·</span>
                  <span>
                    {text(
                      `Lần sửa #${detail.data.submission.revisionNo}`,
                      `Revision #${detail.data.submission.revisionNo}`,
                    )}
                  </span>
                  <span>·</span>
                  <span>
                    {text("Cập nhật", "Updated")}:{" "}
                    {formatDateTime(detail.data.submission.updatedAt, locale)}
                  </span>
                </p>
              </div>
              <StatusBadge
                status={detailStatusMeta.badge}
                label={detailStatusMeta.label}
                size="sm"
              />
            </div>

            <dl className="grid gap-3 rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-4 sm:grid-cols-2 xl:grid-cols-3">
              <div>
                <dt className="text-[11px] font-medium text-ink-tertiary">
                  {text("Nông hộ", "Farmer")}
                </dt>
                <dd className="mt-0.5 font-semibold text-ink-primary">
                  {detailContext?.farmerName ||
                    text("Chưa rõ nông hộ", "Unknown farmer")}
                  {detailContext?.farmerEmail && (
                    <span className="block text-[11px] font-normal text-ink-secondary">
                      {detailContext.farmerEmail}
                    </span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium text-ink-tertiary">
                  {text("Thửa ruộng & Vụ mùa", "Plot & season")}
                </dt>
                <dd className="mt-0.5 font-semibold text-ink-primary">
                  {detailContext?.plotCode || "—"}
                  {(detailContext?.seasonName ||
                    detailContext?.riceVariety) && (
                    <span className="block text-[11px] font-normal text-ink-secondary">
                      {[detailContext.seasonName, detailContext.riceVariety]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium text-ink-tertiary">
                  {text("Thị trường mục tiêu", "Target market")}
                </dt>
                <dd className="mt-0.5 font-semibold text-ink-primary">
                  {detailContext?.marketCode || detailContext?.marketName ? (
                    <span className="inline-flex items-center gap-1.5">
                      <MarketFlag
                        code={detailContext.marketCode}
                        name={detailContext.marketName}
                        size="xs"
                      />
                      <span>
                        {detailContext.marketName || detailContext.marketCode}
                        {detailContext.marketCode &&
                        detailContext.marketName &&
                        detailContext.marketName !== detailContext.marketCode
                          ? ` (${detailContext.marketCode})`
                          : ""}
                      </span>
                    </span>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium text-ink-tertiary">
                  {text("Ngày phun thuốc", "Application date")}
                </dt>
                <dd className="mt-0.5 font-mono font-semibold text-ink-primary">
                  {formatSprayDate(detailParsed?.appliedOn, locale)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium text-ink-tertiary">
                  {text("Diện tích đã phun", "Treated area")}
                </dt>
                <dd className="mt-0.5 font-mono font-semibold text-ink-primary">
                  {detailParsed?.noSpraysConfirmed
                    ? "—"
                    : detailParsed?.treatedAreaHa
                      ? `${detailParsed.treatedAreaHa} ha`
                      : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium text-ink-tertiary">
                  {text("Tham chiếu bằng chứng", "Evidence reference")}
                </dt>
                <dd className="mt-0.5 font-medium text-ink-primary">
                  {detailParsed?.evidenceRef || text("Không có", "None")}
                </dd>
              </div>
              <div className="sm:col-span-2 xl:col-span-3">
                <dt className="text-[11px] font-medium text-ink-tertiary">
                  {text(
                    "Liên kết khai báo chính thức",
                    "Official declaration",
                  )}
                </dt>
                <dd className="mt-0.5 text-ink-primary">
                  {detail.data.submission.officialDeclarationId ? (
                    <span className="inline-flex items-center gap-1.5 font-medium text-accent-primary">
                      <CheckCircle
                        size={14}
                        weight="fill"
                        aria-hidden="true"
                      />
                      <span>
                        {text("Đã liên kết", "Linked")} (#
                        {detail.data.submission.officialDeclarationId.slice(
                          0,
                          8,
                        )}
                        )
                      </span>
                    </span>
                  ) : (
                    <span className="text-ink-secondary">
                      {text("Chưa tạo / chưa liên kết", "Not linked yet")}
                    </span>
                  )}
                </dd>
              </div>
            </dl>

            <div className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-ink-primary">
                <Drop
                  size={16}
                  className="text-accent-primary"
                  aria-hidden="true"
                />
                <span>
                  {text("Nội dung phun thuốc", "Spray declaration details")}
                </span>
              </h3>

              {!detailParsed ? (
                <p className="flex items-center gap-2 rounded-xl border border-functional-stale-border bg-functional-stale-bg/50 px-3.5 py-2.5 text-ink-primary">
                  <WarningCircle
                    size={16}
                    aria-hidden="true"
                    className="shrink-0"
                  />
                  <span>
                    {text(
                      "Không phân tích được nội dung tờ khai. Bạn có thể mở dữ liệu kỹ thuật bên dưới để kiểm tra.",
                      "Could not parse declaration content. Expand the technical payload below to inspect.",
                    )}
                  </span>
                </p>
              ) : detailParsed.noSpraysConfirmed ? (
                <p className="flex items-center gap-2 rounded-xl border border-functional-balanced-border bg-functional-balanced-bg px-3.5 py-2.5 font-medium text-accent-primary">
                  <CheckCircle
                    size={16}
                    weight="fill"
                    aria-hidden="true"
                    className="shrink-0"
                  />
                  <span>
                    {text(
                      "Nông hộ xác nhận KHÔNG phun thuốc BVTV trong vụ mùa này.",
                      "Farmer confirmed NO pesticide spraying for this plot-season.",
                    )}
                  </span>
                </p>
              ) : detailParsed.items.length === 0 ? (
                <p className="text-ink-secondary">
                  {text(
                    "Chưa có sản phẩm thuốc nào được liệt kê.",
                    "No pesticide products listed.",
                  )}
                </p>
              ) : (
                <div
                  className={
                    detailParsed.items.length > 1
                      ? "grid gap-3 md:grid-cols-2"
                      : "space-y-2.5"
                  }
                >
                  {detailParsed.items.map((item, idx) => (
                    <article
                      key={idx}
                      className="space-y-2 rounded-xl border border-ink-tertiary/15 bg-surface-base p-3.5 dark:bg-surface-overlay/30"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-semibold text-ink-primary">
                          {item.productName ||
                            text("Sản phẩm chưa rõ tên", "Unnamed product")}
                        </h4>
                        <span className="rounded-md bg-surface-raised px-2 py-0.5 font-mono font-semibold text-ink-primary dark:bg-surface-overlay">
                          {item.appliedAmount
                            ? `${item.appliedAmount} ${item.appliedUnit ?? ""}`.trim()
                            : text(
                                "Chưa ghi lượng dùng",
                                "Amount not specified",
                              )}
                        </span>
                      </div>

                      {item.ingredients.length > 0 ? (
                        <div className="space-y-1 border-t border-ink-tertiary/10 pt-2">
                          <p className="text-[11px] font-medium text-ink-tertiary">
                            {text(
                              "Hoạt chất & hàm lượng trên nhãn",
                              "Active substances & label concentration",
                            )}
                          </p>
                          <ul className="space-y-1 text-[11px]">
                            {item.ingredients.map((ing, i) => {
                              const sub = substanceById.get(ing.substanceId);
                              const subLabel = sub
                                ? `${sub.name}${sub.code ? ` (${sub.code})` : ""}`
                                : text(
                                    `Hoạt chất #${ing.substanceId.slice(0, 8)}`,
                                    `Substance #${ing.substanceId.slice(0, 8)}`,
                                  );
                              const conc = ing.labelConcentration
                                ? `${ing.labelConcentration} ${ing.labelConcentrationUnit ?? ""}`.trim()
                                : text(
                                    "Chưa ghi hàm lượng",
                                    "No concentration",
                                  );
                              return (
                                <li
                                  key={i}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-raised/60 px-2.5 py-1.5 dark:bg-surface-overlay/50"
                                >
                                  <span className="font-medium text-ink-primary">
                                    {subLabel}
                                  </span>
                                  <span className="font-mono text-ink-secondary">
                                    {conc}
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      ) : (
                        <p className="text-[11px] text-ink-secondary">
                          {text(
                            "Chưa khai báo hoạt chất.",
                            "No active substances listed.",
                          )}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>

            {detail.data.candidates.length > 0 && (
              <div className="space-y-2 rounded-xl border border-functional-stale-border bg-functional-stale-bg/40 p-3.5">
                <h3 className="flex items-center gap-1.5 font-semibold text-ink-primary">
                  <WarningCircle
                    size={15}
                    weight="fill"
                    aria-hidden="true"
                    className="text-accent-warning"
                  />
                  <span>
                    {text(
                      "Khai báo chính thức có thể trùng khớp",
                      "Matching official declarations",
                    )}
                  </span>
                </h3>
                <p className="text-[11px] text-ink-secondary">
                  {text(
                    "Đã tìm thấy bản ghi chính thức cùng thửa – vụ và ngày phun. Vui lòng ghi rõ lý do khi quyết định.",
                    "Official records match this plot-season and spray date. A reason is required for your decision.",
                  )}
                </p>
                <ul className="space-y-1 text-[11px] text-ink-primary">
                  {detail.data.candidates.map((c) => (
                    <li
                      key={c.id}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <span className="font-mono font-semibold">
                        #{c.id.slice(0, 8)}
                      </span>
                      <span>· {formatSprayDate(c.appliedOn, locale)}</span>
                      {c.evidenceRef && (
                        <span className="text-ink-secondary">
                          · {c.evidenceRef}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {detail.data.corrections.length > 0 && (
              <div className="space-y-2 rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-3.5">
                <h3 className="font-semibold text-ink-primary">
                  {text(
                    "Yêu cầu đính chính từ nông hộ",
                    "Farmer correction requests",
                  )}
                </h3>
                <ul className="space-y-1.5 text-[11px]">
                  {detail.data.corrections.map((c) => (
                    <li
                      key={c.id}
                      className="rounded-lg bg-surface-base px-3 py-2 dark:bg-surface-overlay/40"
                    >
                      <p className="font-medium text-ink-primary">
                        {c.reason}
                      </p>
                      <p className="mt-0.5 text-ink-tertiary">
                        {formatDateTime(c.recordedAt, locale)}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {detail.data.submission.status === "SUBMITTED" && (
              <form
                onSubmit={(e) => void handleDecision(e)}
                className="space-y-3 border-t border-ink-tertiary/15 pt-4"
              >
                <h3 className="font-display text-sm font-bold text-ink-primary">
                  {text("Ra quyết định duyệt", "Record review decision")}
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1">
                    <span className="block font-semibold text-ink-secondary">
                      {text("Quyết định", "Decision")}
                    </span>
                    <select
                      value={effectiveAction}
                      onChange={(e) =>
                        setAction(
                          e.target.value as FarmerReviewInput["action"],
                        )
                      }
                      className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
                    >
                      <option value="ACCEPT_NEW">
                        {reviewActionLabel("ACCEPT_NEW", text)}
                      </option>
                      <option
                        value="LINK_EXISTING"
                        disabled={!canLinkExisting}
                      >
                        {reviewActionLabel("LINK_EXISTING", text)}
                      </option>
                      <option value="NEEDS_INFORMATION">
                        {reviewActionLabel("NEEDS_INFORMATION", text)}
                      </option>
                      <option value="REJECTED">
                        {reviewActionLabel("REJECTED", text)}
                      </option>
                    </select>
                  </label>
                  {effectiveAction === "LINK_EXISTING" && (
                    <label className="space-y-1">
                      <span className="block font-semibold text-ink-secondary">
                        {text(
                          "Chọn khai báo hiện có",
                          "Existing declaration",
                        )}
                      </span>
                      <select
                        required
                        value={existingDeclarationId}
                        onChange={(e) =>
                          setExistingDeclarationId(e.target.value)
                        }
                        className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
                      >
                        <option value="">
                          {text(
                            "— Chọn khai báo —",
                            "— Select declaration —",
                          )}
                        </option>
                        {detail.data.candidates.map((c) => (
                          <option key={c.id} value={c.id}>
                            {formatSprayDate(c.appliedOn, locale)} ·{" "}
                            {c.evidenceRef ||
                              text("Không có tham chiếu", "No ref")}{" "}
                            (#
                            {c.id.slice(0, 8)})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                <label className="block space-y-1">
                  <span className="block font-semibold text-ink-secondary">
                    {text("Lý do / ghi chú", "Reason / note")}
                    {reasonRequired ? " *" : ""}
                  </span>
                  <textarea
                    rows={2}
                    required={reasonRequired}
                    placeholder={text(
                      "Nhập lý do chấp nhận, từ chối hoặc thông tin cần nông hộ bổ sung...",
                      "Enter reason for acceptance, rejection, or details needed from the farmer...",
                    )}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base p-2.5 dark:bg-surface-overlay"
                  />
                  {reasonRequired && (
                    <span className="block text-[11px] font-normal text-ink-secondary">
                      {text(
                        "Bắt buộc nhập lý do cho quyết định này hoặc khi tờ khai có cảnh báo trùng / xác nhận không phun.",
                        "A reason is required for this decision, matching records, or no-spray confirmations.",
                      )}
                    </span>
                  )}
                </label>
                <button
                  type="submit"
                  disabled={
                    busy ||
                    (reasonRequired && !reason.trim()) ||
                    (effectiveAction === "LINK_EXISTING" &&
                      !existingDeclarationId)
                  }
                  className="rounded-full bg-accent-primary px-5 py-2 font-semibold text-ink-inverse disabled:opacity-50"
                >
                  {text("Lưu quyết định", "Submit decision")}
                </button>
              </form>
            )}

            {detail.data.reviews.length > 0 && (
              <div className="space-y-2 border-t border-ink-tertiary/15 pt-3.5">
                <h3 className="font-display text-sm font-bold text-ink-primary">
                  {text("Lịch sử duyệt", "Review history")}
                </h3>
                <ul className="space-y-1.5 text-[11px]">
                  {detail.data.reviews.map((r) => (
                    <li
                      key={r.id}
                      className="rounded-lg border border-ink-tertiary/15 px-3 py-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-ink-primary">
                          {reviewActionLabel(r.action, text)}
                        </span>
                        <span className="text-ink-tertiary">
                          {text(
                            `Lần sửa #${r.revisionNo}`,
                            `Rev #${r.revisionNo}`,
                          )}{" "}
                          · {formatDateTime(r.recordedAt, locale)}
                        </span>
                      </div>
                      {r.reason && (
                        <p className="mt-1 text-ink-secondary">{r.reason}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : null}
      </section>
    </div>
  );
}
