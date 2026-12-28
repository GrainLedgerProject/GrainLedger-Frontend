import { useMemo, useRef, useState, type FormEvent } from "react";
import {
  useIsFetching,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Buildings,
  CalendarDots,
  CaretLeft,
  CaretRight,
  LinkSimpleBreak,
  MagnifyingGlass,
  MapPin,
  Note,
  PencilSimple,
  Plant,
  Plus,
  ShieldCheck,
  SprayBottle,
  Trash,
  X,
} from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { adminEndpoints } from "@/api/admin";
import { preharvestEndpoints } from "@/api/captureExtended";
import {
  procurementEndpoints as procurement,
  type PlotSeasonReference,
} from "@/api/procurement";
import { useAuthStore } from "@/app/store/authStore";
import { MarketFlag } from "@/shared/ui/MarketFlag";
import {
  RecordEmpty,
  RecordFeedback,
  RecordPagination,
  RecordRefresh,
  RecordSuccess,
  RecordWorkspace,
} from "@/shared/ui/RecordWorkspace";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { PlotSeasonPreharvestModal } from "../components/PlotSeasonPreharvestModal";
import { SeasonEditor, type SeasonAction } from "../components/SeasonEditor";
import { SprayHistoryModal } from "../components/SprayHistoryModal";
import {
  computeSeasonTimeline,
  cropSeasonPhaseMeta,
  formatSeasonTimingHint,
  matchesPlotLinkQuery,
  type CropSeasonPhaseFilter,
} from "../model/cropSeasonPresentation";

const seasonPageSize = 50;
const linkPageSize = 10;

export function CropSeasonsPage() {
  const { t } = useTranslation();
  const text = useWorkflowText();
  const client = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const canConfigure =
    user?.permissions.includes("platform.configure") ?? false;
  const canLink = user?.permissions.includes("farms.write") ?? false;
  const canReadLinks =
    !canConfigure &&
    (canLink || (user?.permissions.includes("farms.read") ?? false));
  const [companyId, setCompanyId] = useState("");
  const [editor, setEditor] = useState<{
    scope: string;
    action: SeasonAction;
  } | null>(null);
  const companies = useQuery({
    queryKey: ["season-companies", user?.id],
    queryFn: async () =>
      (await adminEndpoints.getOrganizations()).filter(
        (company) => company.kind === "Customer",
      ),
    enabled: canConfigure,
  });
  const scopedCompanyId = canConfigure ? companyId || undefined : undefined;
  const scope = [
    "crop-seasons",
    user?.id ?? "",
    scopedCompanyId ?? "current-company",
  ];
  const scopeKey = JSON.stringify([
    user?.id,
    user?.organizationId,
    scopedCompanyId,
    canConfigure,
    canLink,
  ]);
  const showSeasons =
    user && (canConfigure ? Boolean(scopedCompanyId) : canReadLinks);
  const fetchingSeasons = useIsFetching({ queryKey: scope, type: "active" });

  function setAction(action: SeasonAction | null) {
    setEditor(action ? { scope: scopeKey, action } : null);
  }

  return (
    <RecordWorkspace
      section={text("Lịch canh tác", "Crop calendar")}
      title={t("field.seasons.title")}
      description={t(
        canConfigure ? "field.seasons.adminIntro" : "field.seasons.fieldIntro",
      )}
      actions={
        (showSeasons || canConfigure) && (
          <>
            <RecordRefresh
              pending={showSeasons ? fetchingSeasons > 0 : companies.isFetching}
              onRefresh={() => {
                if (showSeasons)
                  void client.refetchQueries({
                    queryKey: scope,
                    type: "active",
                  });
                else void companies.refetch();
              }}
            />
            {scopedCompanyId && (
              <button
                type="button"
                className="record-button record-primary rounded-full"
                onClick={() =>
                  setAction({
                    type: "createSeason",
                    companyId: scopedCompanyId,
                  })
                }
              >
                <Plus aria-hidden="true" size={16} weight="bold" />
                {t("field.seasons.createSeason")}
              </button>
            )}
          </>
        )
      }
    >
      {canConfigure && (
        <div className="record-card record-filter p-4 sm:p-5">
          <div className="flex flex-wrap items-end gap-3">
            <label
              htmlFor="season-company"
              className="flex w-full max-w-sm flex-col gap-1.5 text-sm font-semibold text-ink-secondary"
            >
              <span className="inline-flex items-center gap-1.5">
                <Buildings
                  aria-hidden="true"
                  size={16}
                  className="text-accent-primary"
                />
                {t("field.seasons.company")}
              </span>
              <select
                id="season-company"
                name="companyId"
                value={companyId}
                onChange={(event) => {
                  setCompanyId(event.target.value);
                  setAction(null);
                }}
                disabled={companies.isPending}
                className="h-10"
              >
                <option value="">{t("field.seasons.chooseCompany")}</option>
                {companies.data?.map((company) => (
                  <option key={company.id} value={company.id}>
                    {company.name}
                  </option>
                ))}
              </select>
            </label>
            <Feedback error={companies.error} pending={companies.isPending} />
            {companies.data?.length === 0 && (
              <p className="text-sm text-ink-secondary">
                {t("field.seasons.noCompanies")}
              </p>
            )}
          </div>
          {!scopedCompanyId &&
            !companies.isPending &&
            !companies.error &&
            (companies.data?.length ?? 0) > 0 && (
              <div className="mt-4 rounded-xl border border-dashed border-ink-tertiary/25 bg-surface-raised/50 p-6 text-center">
                <span
                  aria-hidden="true"
                  className="mx-auto mb-2 inline-flex text-accent-primary/70"
                >
                  <Buildings size={36} />
                </span>
                <p className="text-sm font-semibold text-ink-primary">
                  {text(
                    "Chọn doanh nghiệp để bắt đầu quản lý vụ mùa",
                    "Select a customer company to manage crop seasons",
                  )}
                </p>
                <p className="mx-auto mt-1 max-w-md text-xs text-ink-secondary">
                  {text(
                    "Sau khi chọn doanh nghiệp, bạn có thể xem tiến độ, tạo mới, chỉnh sửa hoặc xóa các vụ mùa của doanh nghiệp đó.",
                    "Once a company is selected, you can review timelines, create, edit, or delete its crop seasons.",
                  )}
                </p>
              </div>
            )}
        </div>
      )}
      {!canConfigure && !canReadLinks && (
        <p
          role="alert"
          className="rounded-lg border border-functional-rejected-border bg-functional-rejected-bg p-3.5 text-xs text-accent-danger"
        >
          {t("field.seasons.forbidden")}
        </p>
      )}
      {user && showSeasons && (
        <CompanySeasons
          key={scopeKey}
          userId={user.id}
          companyId={scopedCompanyId}
          scope={scope}
          canConfigure={canConfigure}
          canReadLinks={canReadLinks}
          canLink={canLink && canReadLinks}
          action={editor?.scope === scopeKey ? editor.action : null}
          setAction={setAction}
        />
      )}
    </RecordWorkspace>
  );
}

function CompanySeasons({
  userId,
  companyId,
  scope,
  canConfigure,
  canReadLinks,
  canLink,
  action,
  setAction,
}: {
  userId: string;
  companyId?: string;
  scope: string[];
  canConfigure: boolean;
  canReadLinks: boolean;
  canLink: boolean;
  action: SeasonAction | null;
  setAction: (action: SeasonAction | null) => void;
}) {
  const { t, i18n } = useTranslation();
  const text = useWorkflowText();
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [phaseFilter, setPhaseFilter] = useState<CropSeasonPhaseFilter>("ALL");
  const [plotFilter, setPlotFilter] = useState("");
  const [sort, setSort] = useState<
    "name:asc" | "name:desc" | "startsOn:asc" | "startsOn:desc"
  >("startsOn:desc");
  const sortBy = sort.startsWith("name") ? "name" : "startsOn";
  const sortDirection = sort.endsWith(":asc") ? "asc" : "desc";
  const [page, setPage] = useState(1);
  const [linkPage, setLinkPage] = useState(1);
  const [selected, setSelected] = useState(
    () => new URLSearchParams(window.location.search).get("seasonId") ?? "",
  );
  const [plotSeasonParam] = useState(
    () => new URLSearchParams(window.location.search).get("plotSeasonId") ?? "",
  );
  const linkedPlotSeason = useQuery({
    queryKey: [...scope, "plot-season-target", plotSeasonParam],
    queryFn: () => procurement.getPlotSeason(plotSeasonParam),
    enabled: Boolean(plotSeasonParam && !selected && !canConfigure),
  });
  const list = useQuery({
    queryKey: [...scope, "list", page, search, sort],
    queryFn: () =>
      procurement.getCropSeasons({
        companyId,
        search,
        page,
        pageSize: seasonPageSize,
        sortBy,
        sortDirection,
      }),
  });

  const seasonItemsWithTimeline = useMemo(
    () =>
      (list.data?.items ?? []).map((item) => ({
        item,
        timeline: computeSeasonTimeline(item.startsOn, item.endsOn),
      })),
    [list.data?.items],
  );

  const phaseCounts = useMemo(() => {
    const counts = {
      ALL: seasonItemsWithTimeline.length,
      ONGOING: 0,
      UPCOMING: 0,
      ENDED: 0,
    };
    for (const entry of seasonItemsWithTimeline) {
      counts[entry.timeline.phase] += 1;
    }
    return counts;
  }, [seasonItemsWithTimeline]);

  const visibleSeasons = useMemo(
    () =>
      phaseFilter === "ALL"
        ? seasonItemsWithTimeline
        : seasonItemsWithTimeline.filter(
            (entry) => entry.timeline.phase === phaseFilter,
          ),
    [phaseFilter, seasonItemsWithTimeline],
  );

  const explicitSeasonId = selected || linkedPlotSeason.data?.seasonId || "";
  const defaultSeasonId = useMemo(() => {
    if (visibleSeasons.length === 0) return "";
    return (
      visibleSeasons.find((entry) => entry.timeline.phase === "ONGOING")?.item
        .id ?? visibleSeasons[0].item.id
    );
  }, [visibleSeasons]);
  const activeSeasonId =
    explicitSeasonId &&
    (!list.data ||
      visibleSeasons.some((entry) => entry.item.id === explicitSeasonId) ||
      (phaseFilter === "ALL" && !search))
      ? explicitSeasonId
      : defaultSeasonId;

  const detail = useQuery({
    queryKey: [...scope, "detail", activeSeasonId],
    queryFn: () => procurement.getCropSeason(activeSeasonId),
    enabled: Boolean(activeSeasonId),
  });
  const links = useQuery({
    queryKey: [...scope, "links", activeSeasonId, linkPage],
    queryFn: () =>
      procurement.getPlotSeasons({
        seasonId: activeSeasonId,
        page: linkPage,
        pageSize: linkPageSize,
      }),
    enabled: canReadLinks && Boolean(activeSeasonId),
  });

  const [status, setStatus] = useState("");
  const [sprayHistoryLink, setSprayHistoryLink] =
    useState<PlotSeasonReference | null>(null);
  const [screeningLink, setScreeningLink] =
    useState<PlotSeasonReference | null>(null);
  const queryClient = useQueryClient();
  const screening = useMutation({
    mutationFn: (plotSeasonId: string) =>
      preharvestEndpoints.quickCheck({ plotSeasonId }),
    onSuccess: (_, plotSeasonId) => {
      void queryClient.invalidateQueries({
        queryKey: ["preharvest-reviews-modal", plotSeasonId],
      });
      void queryClient.invalidateQueries({ queryKey: ["preharvest-reviews"] });
    },
  });
  const detailPanel = useRef<HTMLElement>(null);

  const season = detail.data;
  const dateFormat = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  function date(value: string) {
    return (
      <time dateTime={value} className="whitespace-nowrap">
        {dateFormat.format(new Date(value))}
      </time>
    );
  }

  function selectSeason(id: string) {
    setSelected(id);
    setLinkPage(1);
    setPlotFilter("");
  }

  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(searchInput.trim());
    setPage(1);
  }

  function clearSearch() {
    setSearchInput("");
    setSearch("");
    setPhaseFilter("ALL");
    setPage(1);
  }

  const detailTimeline = useMemo(
    () =>
      season ? computeSeasonTimeline(season.startsOn, season.endsOn) : null,
    [season],
  );

  const filteredLinks = useMemo(() => {
    const items = links.data?.items ?? [];
    if (!plotFilter.trim()) return items;
    return items.filter((link) => matchesPlotLinkQuery(link, plotFilter));
  }, [links.data?.items, plotFilter]);

  const phaseTabs: { key: CropSeasonPhaseFilter; label: string }[] = [
    { key: "ALL", label: text("Tất cả", "All") },
    { key: "ONGOING", label: text("Đang diễn ra", "Ongoing") },
    { key: "UPCOMING", label: text("Sắp tới", "Upcoming") },
    { key: "ENDED", label: text("Đã kết thúc", "Ended") },
  ];

  const hasActiveSearch = Boolean(searchInput || search);
  const activeInOptions =
    !activeSeasonId ||
    visibleSeasons.some((entry) => entry.item.id === activeSeasonId);

  return (
    <div className="min-w-0 space-y-6">
      <RecordSuccess message={status} />

      <div className="record-card record-filter space-y-3 p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="min-w-0 flex-1">
            <label
              htmlFor="season-selector"
              className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-ink-secondary"
            >
              <span className="inline-flex items-center gap-1.5">
                <CalendarDots
                  aria-hidden="true"
                  size={15}
                  className="text-accent-primary"
                />
                <span>{text("Chọn vụ mùa", "Crop season")}</span>
              </span>
              {list.data && (
                <span className="flex items-center gap-2 font-medium normal-case tracking-normal text-ink-secondary">
                  <span>
                    {text(
                      `${list.data.totalCount} vụ`,
                      `${list.data.totalCount} seasons`,
                    )}
                  </span>
                  {(page > 1 || list.data.hasMore) && (
                    <span className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={t("field.seasons.prev")}
                        disabled={page === 1 || list.isFetching}
                        onClick={() =>
                          setPage((previous) => Math.max(1, previous - 1))
                        }
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-ink-tertiary/20 bg-surface-base text-ink-primary transition-colors hover:bg-surface-raised disabled:opacity-40"
                      >
                        <CaretLeft aria-hidden="true" size={13} />
                      </button>
                      <button
                        type="button"
                        aria-label={t("field.seasons.next")}
                        disabled={!list.data.hasMore || list.isFetching}
                        onClick={() => setPage((previous) => previous + 1)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-ink-tertiary/20 bg-surface-base text-ink-primary transition-colors hover:bg-surface-raised disabled:opacity-40"
                      >
                        <CaretRight aria-hidden="true" size={13} />
                      </button>
                    </span>
                  )}
                </span>
              )}
            </label>
            <select
              id="season-selector"
              name="seasonId"
              value={activeSeasonId}
              disabled={
                list.isPending ||
                (visibleSeasons.length === 0 && !activeSeasonId)
              }
              onChange={(event) => selectSeason(event.target.value)}
              className="h-10 w-full font-semibold"
            >
              {list.isPending ? (
                <option value="">
                  {text("Đang tải danh sách vụ mùa…", "Loading crop seasons…")}
                </option>
              ) : visibleSeasons.length === 0 && !activeSeasonId ? (
                <option value="">
                  {text("Không có vụ mùa phù hợp", "No matching crop seasons")}
                </option>
              ) : (
                <>
                  {!activeInOptions && (
                    <option value={activeSeasonId}>
                      {season?.name ?? activeSeasonId}
                    </option>
                  )}
                  {visibleSeasons.map(({ item, timeline }) => {
                    const phaseMeta = cropSeasonPhaseMeta(timeline.phase, text);
                    return (
                      <option key={item.id} value={item.id}>
                        {`${item.name} · ${dateFormat.format(new Date(item.startsOn))} – ${dateFormat.format(new Date(item.endsOn))} (${phaseMeta.label})`}
                      </option>
                    );
                  })}
                </>
              )}
            </select>
          </div>

          <search
            aria-label={t("field.seasons.search")}
            className="block lg:shrink-0"
          >
            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={filter}
            >
              <div className="relative w-full min-w-0 sm:w-56">
                <label htmlFor="season-search" className="sr-only">
                  {t("field.seasons.search")}
                </label>
                <MagnifyingGlass
                  aria-hidden="true"
                  size={16}
                  className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-tertiary"
                />
                <input
                  id="season-search"
                  name="search"
                  type="search"
                  enterKeyHint="search"
                  placeholder={t("field.seasons.search")}
                  value={searchInput}
                  maxLength={100}
                  onChange={(event) => setSearchInput(event.target.value)}
                  className="h-10"
                />
              </div>
              <div className="min-w-0 flex-1 basis-40 sm:flex-none">
                <label htmlFor="season-sort" className="sr-only">
                  {text("Sắp xếp", "Sort by")}
                </label>
                <select
                  id="season-sort"
                  name="sort"
                  value={sort}
                  className="h-10 font-semibold"
                  onChange={(event) => {
                    setSort(event.target.value as typeof sort);
                    setPage(1);
                  }}
                >
                  <option value="startsOn:desc">
                    {text("Bắt đầu mới nhất", "Newest start date")}
                  </option>
                  <option value="startsOn:asc">
                    {text("Bắt đầu cũ nhất", "Oldest start date")}
                  </option>
                  <option value="name:asc">
                    {text("Tên A–Z", "Name A–Z")}
                  </option>
                  <option value="name:desc">
                    {text("Tên Z–A", "Name Z–A")}
                  </option>
                </select>
              </div>
              <button
                type="submit"
                className="record-button record-primary h-10 min-h-0 shrink-0"
              >
                {t("field.seasons.find")}
              </button>
              {hasActiveSearch && (
                <button
                  type="button"
                  className="record-button h-10 min-h-0 shrink-0"
                  onClick={clearSearch}
                >
                  <X aria-hidden="true" size={14} />
                  {text("Xóa lọc", "Clear")}
                </button>
              )}
            </form>
          </search>
        </div>

        {list.data && seasonItemsWithTimeline.length > 0 && (
          <div
            role="group"
            aria-label={text(
              "Lọc theo giai đoạn vụ mùa",
              "Filter by season phase",
            )}
            className="flex flex-wrap items-center gap-2 border-t border-ink-tertiary/10 pt-3"
          >
            {phaseTabs.map((tab) => {
              const active = phaseFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPhaseFilter(tab.key)}
                  className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary ${
                    active
                      ? "border-accent-primary bg-accent-primary/10 text-accent-primary"
                      : "border-ink-tertiary/20 bg-surface-base text-ink-secondary hover:border-ink-tertiary/40 hover:text-ink-primary"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                      active
                        ? "bg-accent-primary text-white"
                        : "bg-surface-raised text-ink-secondary"
                    }`}
                  >
                    {phaseCounts[tab.key]}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <section
        ref={detailPanel}
        tabIndex={-1}
        className="record-card overflow-hidden rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary"
        aria-labelledby="season-detail-title"
      >
        {(list.isPending || list.error) && (
          <RecordFeedback
            error={list.error}
            pending={list.isPending}
            label={text("Đang tải danh sách vụ mùa…", "Loading crop seasons…")}
          />
        )}

        {!list.isPending &&
          !list.error &&
          list.data &&
          seasonItemsWithTimeline.length === 0 &&
          !activeSeasonId && (
            <div className="flex flex-col items-center gap-3 p-6">
              <h2 id="season-detail-title" className="sr-only">
                {t("field.seasons.detail")}
              </h2>
              <RecordEmpty icon={<CalendarDots size={44} />}>
                {t(
                  search
                    ? "field.seasons.noResults"
                    : "field.seasons.emptySeasons",
                )}
              </RecordEmpty>
              {search && (
                <button
                  type="button"
                  className="record-button"
                  onClick={clearSearch}
                >
                  {text("Xóa lọc", "Clear")}
                </button>
              )}
            </div>
          )}

        {!list.isPending &&
          !list.error &&
          seasonItemsWithTimeline.length > 0 &&
          visibleSeasons.length === 0 &&
          !activeSeasonId && (
            <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
              <h2 id="season-detail-title" className="sr-only">
                {t("field.seasons.detail")}
              </h2>
              <CalendarDots
                aria-hidden="true"
                size={36}
                className="text-ink-tertiary opacity-60"
              />
              <p className="text-sm font-medium text-ink-secondary">
                {text(
                  "Không có vụ mùa nào thuộc giai đoạn đã chọn trên trang này.",
                  "No crop seasons match the selected phase on this page.",
                )}
              </p>
              <button
                type="button"
                className="record-button"
                onClick={() => setPhaseFilter("ALL")}
              >
                {text("Xem tất cả vụ mùa", "Show all seasons")}
              </button>
            </div>
          )}

        {!list.isPending &&
          !list.error &&
          (activeSeasonId ||
            linkedPlotSeason.isLoading ||
            linkedPlotSeason.error) && (
            <>
              <header className="space-y-4 border-b border-ink-tertiary/15 bg-gradient-to-b from-surface-raised/60 to-transparent p-4 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                    <h2
                      id="season-detail-title"
                      className="font-display text-xl font-bold text-ink-primary [overflow-wrap:anywhere] sm:text-2xl"
                    >
                      {season?.name ?? t("field.seasons.detail")}
                    </h2>
                    {season && detailTimeline && (
                      <StatusBadge
                        size="sm"
                        status={
                          cropSeasonPhaseMeta(detailTimeline.phase, text).badge
                        }
                        label={
                          cropSeasonPhaseMeta(detailTimeline.phase, text).label
                        }
                      />
                    )}
                  </div>
                  {season &&
                    canConfigure &&
                    (season.canEdit || season.canDelete) && (
                      <div className="flex flex-wrap gap-2">
                        {season.canEdit && (
                          <button
                            type="button"
                            className="record-button"
                            onClick={() =>
                              setAction({ type: "editSeason", season })
                            }
                          >
                            <PencilSimple aria-hidden="true" size={16} />
                            {t("field.seasons.editSeason")}
                          </button>
                        )}
                        {season.canDelete && (
                          <button
                            type="button"
                            className="record-button text-accent-danger hover:bg-accent-danger/10"
                            onClick={() =>
                              setAction({ type: "deleteSeason", season })
                            }
                          >
                            <Trash aria-hidden="true" size={16} />
                            {t("field.seasons.deleteSeason")}
                          </button>
                        )}
                      </div>
                    )}
                </div>

                {season && detailTimeline && (
                  <>
                    <dl
                      className={
                        canReadLinks
                          ? "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
                          : "grid grid-cols-1 gap-3 sm:grid-cols-3"
                      }
                    >
                      <div className="rounded-lg border border-ink-tertiary/15 bg-surface-base/80 px-3.5 py-3">
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-ink-tertiary">
                          {t("field.seasons.startsOn")}
                        </dt>
                        <dd className="mt-0.5 text-sm font-semibold text-ink-primary">
                          {date(season.startsOn)}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-ink-tertiary/15 bg-surface-base/80 px-3.5 py-3">
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-ink-tertiary">
                          {t("field.seasons.endsOn")}
                        </dt>
                        <dd className="mt-0.5 text-sm font-semibold text-ink-primary">
                          {date(season.endsOn)}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-ink-tertiary/15 bg-surface-base/80 px-3.5 py-3">
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-ink-tertiary">
                          {text("Thời lượng", "Duration")}
                        </dt>
                        <dd className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-sm font-semibold text-ink-primary">
                          <span>
                            {detailTimeline.totalDays !== null
                              ? text(
                                  `${detailTimeline.totalDays} ngày`,
                                  `${detailTimeline.totalDays} days`,
                                )
                              : "—"}
                          </span>
                          {formatSeasonTimingHint(detailTimeline, text) && (
                            <span className="text-[11px] font-medium text-ink-secondary">
                              {formatSeasonTimingHint(detailTimeline, text)}
                            </span>
                          )}
                        </dd>
                      </div>
                      {canReadLinks && (
                        <div className="rounded-lg border border-ink-tertiary/15 bg-surface-base/80 px-3.5 py-3">
                          <dt className="text-[11px] font-semibold uppercase tracking-wide text-ink-tertiary">
                            {text("Thửa ruộng tham gia", "Linked plots")}
                          </dt>
                          <dd className="mt-0.5 text-sm font-semibold text-ink-primary">
                            {links.data
                              ? text(
                                  `${links.data.totalCount} thửa`,
                                  `${links.data.totalCount} plots`,
                                )
                              : "—"}
                          </dd>
                        </div>
                      )}
                    </dl>

                    {detailTimeline.phase === "ONGOING" &&
                      detailTimeline.totalDays !== null && (
                        <div className="space-y-1.5">
                          <div
                            className="flex items-center justify-between text-xs text-ink-secondary"
                            aria-hidden="true"
                          >
                            <span>
                              {text("Tiến độ vụ mùa", "Season progress")}
                            </span>
                            <span className="font-semibold text-ink-primary">
                              {text(
                                `Đã qua ${detailTimeline.elapsedDays ?? 0} / ${detailTimeline.totalDays} ngày · ${detailTimeline.progressPercent}%`,
                                `Day ${detailTimeline.elapsedDays ?? 0} / ${detailTimeline.totalDays} · ${detailTimeline.progressPercent}%`,
                              )}
                            </span>
                          </div>
                          <div
                            role="progressbar"
                            aria-label={text(
                              "Tiến độ vụ mùa",
                              "Season progress",
                            )}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={detailTimeline.progressPercent}
                            className="h-2 w-full overflow-hidden rounded-full bg-ink-tertiary/15"
                          >
                            <div
                              className="h-full rounded-full bg-accent-primary transition-all"
                              style={{
                                width: `${detailTimeline.progressPercent}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}
                  </>
                )}
              </header>

              <RecordFeedback
                error={detail.error ?? linkedPlotSeason.error}
                pending={detail.isLoading || linkedPlotSeason.isLoading}
                label={text(
                  "Đang tải chi tiết vụ mùa…",
                  "Loading crop season details…",
                )}
              />

              {season && !detail.error && canReadLinks && (
                <>
                  <div className="record-card-header flex-wrap gap-3">
                    <div className="flex items-center gap-2">
                      <h3 id="season-links-title" className="record-card-title">
                        <MapPin
                          aria-hidden="true"
                          size={18}
                          className="text-accent-primary"
                        />
                        {t("field.seasons.plots")}
                      </h3>
                      {links.data && (
                        <span className="inline-flex items-center rounded-full border border-ink-tertiary/20 bg-surface-base px-2.5 py-0.5 text-xs font-semibold text-ink-secondary">
                          {links.data.totalCount}
                        </span>
                      )}
                    </div>
                    <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
                      {links.data && links.data.items.length > 0 && (
                        <div className="record-filter relative w-full sm:w-72">
                          <label
                            htmlFor="season-plot-filter"
                            className="sr-only"
                          >
                            {text(
                              "Lọc nhanh thửa ruộng trong vụ",
                              "Filter linked plots in this season",
                            )}
                          </label>
                          <MagnifyingGlass
                            aria-hidden="true"
                            size={15}
                            className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-tertiary"
                          />
                          <input
                            id="season-plot-filter"
                            type="search"
                            value={plotFilter}
                            onChange={(event) =>
                              setPlotFilter(event.target.value)
                            }
                            placeholder={text(
                              "Lọc nhanh theo mã thửa, giống lúa, thị trường…",
                              "Filter by plot code, rice variety, market…",
                            )}
                            className="h-10"
                          />
                        </div>
                      )}
                      {canLink && (
                        <button
                          type="button"
                          className="record-button record-primary h-10 min-h-0 shrink-0"
                          onClick={() =>
                            setAction({ type: "createLink", season })
                          }
                        >
                          <Plus aria-hidden="true" size={16} weight="bold" />
                          {t("field.seasons.addPlot")}
                        </button>
                      )}
                    </div>
                  </div>

                  <RecordFeedback
                    error={links.error}
                    pending={links.isPending}
                    label={text(
                      "Đang tải thửa ruộng trong vụ…",
                      "Loading linked plots…",
                    )}
                  />

                  {links.data && (
                    <>
                      {links.data.items.length > 0 ? (
                        filteredLinks.length > 0 ? (
                          <ul
                            aria-labelledby="season-links-title"
                            className="grid grid-cols-1 gap-3.5 p-4 sm:p-5 lg:grid-cols-2"
                          >
                            {filteredLinks.map((link) => {
                              const highlighted = plotSeasonParam === link.id;
                              return (
                                <li
                                  key={link.id}
                                  className={`flex flex-col rounded-xl border p-4 transition-colors ${
                                    highlighted
                                      ? "border-accent-primary/50 bg-accent-primary/[0.06]"
                                      : "border-ink-tertiary/15 bg-surface-base hover:border-accent-primary/35"
                                  }`}
                                >
                                  <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                                      <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-accent-primary [overflow-wrap:anywhere]">
                                        <MapPin
                                          aria-hidden="true"
                                          size={15}
                                          className="shrink-0"
                                        />
                                        <span>{link.plotCode}</span>
                                      </span>
                                      <span className="inline-flex items-center gap-1 rounded-full border border-ink-tertiary/20 bg-surface-raised px-2.5 py-0.5 text-xs font-semibold text-ink-primary [overflow-wrap:anywhere]">
                                        <Plant
                                          aria-hidden="true"
                                          size={13}
                                          className="shrink-0 text-accent-success"
                                        />
                                        <span>{link.riceVariety}</span>
                                      </span>
                                      {(link.targetMarketName ||
                                        link.targetMarketCode) && (
                                        <span className="inline-flex items-center gap-1.5 rounded-full border border-ink-tertiary/20 bg-surface-base px-2.5 py-0.5 text-xs font-medium text-ink-secondary">
                                          <MarketFlag
                                            code={link.targetMarketCode}
                                            name={link.targetMarketName}
                                            size="xs"
                                          />
                                          <span>
                                            {link.targetMarketName ||
                                              link.targetMarketCode}
                                          </span>
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex shrink-0 items-center gap-1">
                                      {canLink &&
                                        (link.canEdit ||
                                          link.canAssignRiceVariety) && (
                                          <button
                                            type="button"
                                            title={
                                              !link.canEdit &&
                                              link.canAssignRiceVariety
                                                ? text(
                                                    "Gán giống lúa",
                                                    "Assign rice variety",
                                                  )
                                                : t("field.seasons.edit")
                                            }
                                            aria-label={
                                              !link.canEdit &&
                                              link.canAssignRiceVariety
                                                ? `${text("Gán giống lúa", "Assign rice variety")}: ${link.plotCode}`
                                                : t(
                                                    "field.seasons.editPlotLabel",
                                                    { name: link.plotCode },
                                                  )
                                            }
                                            className="record-row-action"
                                            onClick={() =>
                                              setAction({
                                                type: "editLink",
                                                season,
                                                link,
                                              })
                                            }
                                          >
                                            <PencilSimple
                                              aria-hidden="true"
                                              size={16}
                                            />
                                          </button>
                                        )}
                                      {canLink && link.canDelete && (
                                        <button
                                          type="button"
                                          title={t("field.seasons.unlink")}
                                          aria-label={t(
                                            "field.seasons.unlinkPlotLabel",
                                            {
                                              name: link.plotCode,
                                            },
                                          )}
                                          className="record-row-action text-accent-danger hover:bg-accent-danger/10 hover:text-accent-danger dark:hover:bg-accent-danger/10"
                                          onClick={() =>
                                            setAction({
                                              type: "deleteLink",
                                              link,
                                            })
                                          }
                                        >
                                          <LinkSimpleBreak
                                            aria-hidden="true"
                                            size={16}
                                          />
                                        </button>
                                      )}
                                      {canLink &&
                                        !link.canEdit &&
                                        !link.canAssignRiceVariety &&
                                        !link.canDelete && (
                                          <span className="inline-flex items-center rounded-full border border-ink-tertiary/20 bg-surface-raised px-2.5 py-0.5 text-xs font-medium text-ink-secondary">
                                            {t("field.seasons.readOnly")}
                                          </span>
                                        )}
                                    </div>
                                  </div>

                                  {link.commitmentNote?.trim() && (
                                    <p className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-surface-raised/60 px-2.5 py-1.5 text-xs text-ink-secondary [overflow-wrap:anywhere]">
                                      <Note
                                        aria-hidden="true"
                                        size={14}
                                        className="mt-0.5 shrink-0 text-ink-tertiary"
                                      />
                                      <span>{link.commitmentNote}</span>
                                    </p>
                                  )}

                                  <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-ink-tertiary/10 pt-3">
                                    <button
                                      type="button"
                                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-accent-primary/25 bg-accent-primary/[0.08] px-3 py-1.5 text-xs font-semibold text-accent-primary transition-colors hover:border-accent-primary/45 hover:bg-accent-primary/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary"
                                      disabled={screening.isPending}
                                      onClick={() => {
                                        screening.reset();
                                        setScreeningLink(link);
                                        if (canLink) screening.mutate(link.id);
                                      }}
                                    >
                                      <ShieldCheck
                                        aria-hidden="true"
                                        size={16}
                                      />
                                      <span>
                                        {canLink
                                          ? text(
                                              "Kiểm tra điều kiện thu mua",
                                              "Check purchase eligibility",
                                            )
                                          : text("Lịch sử sàng lọc", "Screening history")}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-ink-tertiary/20 bg-surface-base px-3 py-1.5 text-xs font-semibold text-ink-primary transition-colors hover:border-ink-tertiary/40 hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary"
                                      onClick={() => setSprayHistoryLink(link)}
                                    >
                                      <SprayBottle
                                        aria-hidden="true"
                                        size={16}
                                      />
                                      <span>
                                        {text("Lịch sử phun", "Spray history")}
                                      </span>
                                    </button>
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        ) : (
                          <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
                            <MagnifyingGlass
                              aria-hidden="true"
                              size={28}
                              className="text-ink-tertiary opacity-60"
                            />
                            <p className="text-sm font-medium text-ink-secondary">
                              {text(
                                "Không tìm thấy thửa ruộng phù hợp với từ khóa.",
                                "No linked plots match your filter.",
                              )}
                            </p>
                            <button
                              type="button"
                              className="record-button"
                              onClick={() => setPlotFilter("")}
                            >
                              {text("Xóa lọc", "Clear filter")}
                            </button>
                          </div>
                        )
                      ) : (
                        <RecordEmpty icon={<MapPin size={40} />}>
                          {t("field.seasons.emptyPlots")}
                        </RecordEmpty>
                      )}
                      <RecordPagination
                        page={linkPage}
                        hasMore={links.data.hasMore}
                        count={links.data.totalCount}
                        onPage={setLinkPage}
                        label={t("field.seasons.plots")}
                      />
                    </>
                  )}
                </>
              )}
            </>
          )}
      </section>

      {action && (
        <SeasonEditor
          action={action}
          userId={userId}
          queryScope={scope}
          onClose={() => setAction(null)}
          onSaved={(id) => {
            if (action.type === "createSeason" && id) setSelected(id);
            if (action.type === "deleteSeason") {
              setSelected("");
              if (list.data?.items.length === 1)
                setPage((previous) => Math.max(1, previous - 1));
            }
            if (action.type === "deleteLink" && links.data?.items.length === 1)
              setLinkPage((previous) => Math.max(1, previous - 1));
            if (action.type === "createLink") setLinkPage(1);
            setStatus(t(`field.seasons.saved.${action.type}`));
            setAction(null);
          }}
        />
      )}
      {sprayHistoryLink && (
        <SprayHistoryModal
          link={sprayHistoryLink}
          seasonName={season?.name}
          onClose={() => setSprayHistoryLink(null)}
        />
      )}
      {screeningLink && (
        <PlotSeasonPreharvestModal
          link={screeningLink}
          seasonName={season?.name}
          result={screening.data}
          pending={screening.isPending}
          error={screening.error}
          onRetry={canLink ? () => screening.mutate(screeningLink.id) : undefined}
          onClose={() => setScreeningLink(null)}
        />
      )}
    </div>
  );
}
