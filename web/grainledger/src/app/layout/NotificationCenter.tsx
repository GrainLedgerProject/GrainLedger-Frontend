import { coordination } from "@/api/coordination";
import { fieldPaths } from "@/features/field/paths";
import { farmerPaths } from "@/features/farmer/paths";
import { useState } from "react";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { BellIcon, ArrowClockwiseIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Link, useInRouterContext } from "react-router-dom";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { ledgerEndpoints, type SetupApiResponse } from "@/api/ledger";
import { useAuthStore } from "@/app/store/authStore";
import { useUiStore } from "@/app/store/uiStore";
import { isPendingUserAccess } from "@/features/auth/api/sessionUser";
import { millPaths } from "@/features/mill/paths";
import { riskPaths } from "@/features/risk/paths";

export function NotificationCenter({ onOpen }: { onOpen?: () => void }) {
  const { t, i18n } = useTranslation();
  const inRouter = useInRouterContext();
  const user = useAuthStore((s) => s.user);
  const capture=user?.role==="FARMER"||user?.role==="CUSTOMER_PROCUREMENT_OFFICER";
  const getNotifications=async (...args:Parameters<typeof ledgerEndpoints.getNotifications>)=>{
    if(!capture)return ledgerEndpoints.getNotifications(...args);
    const result=await coordination.getNotifications(args[0]??{},args[1]??{});
    return {...result,items:result.items.map(item=>({...item,ownerName:i18n.language.startsWith("en")?"Crop calendar":"Lịch mùa vụ",lotId:"",holdId:null,ownerId:""}))};
  };
  const hasAssignedAccess = Boolean(user && !isPendingUserAccess(user));
  const canIsolate =
    user?.role === "MILL_MANAGER" &&
    Boolean(user.permissions.includes("holds.process"));
  const canTrace = Boolean(
    user?.permissions.some(
      (p) => p === "trace.read.tenant" || p === "trace.read.all",
    ),
  );
  const canStock = Boolean(
    user?.permissions.some(
      (p) =>
        p === "lots.read.all" ||
        p === "lots.read.facility" ||
        p === "lots.read.tenant",
    ),
  );
  const open = useUiStore((s) => s.isNotificationsOpen);
  const setOpen = useUiStore((s) => s.setNotificationsOpen);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [ownerIdFilter, setOwnerIdFilter] = useState("");
  const [sortBy, setSortBy] = useState<"createdAt" | "readAt">("createdAt");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const cache = useQueryClient();
  const scope = [
    "notifications",
    user?.id,
    user?.organizationId,
    user?.role,
    [...(user?.permissions ?? [])].sort().join("|"),
  ];
  const lookups = useQuery({
    queryKey: [...scope, "owners"],
    queryFn: () =>
      typeof ledgerEndpoints.getLookups === "function"
        ? (ledgerEndpoints.getLookups() as Promise<SetupApiResponse>)
        : Promise.resolve({} as SetupApiResponse),
    enabled: !capture && hasAssignedAccess && open,
    retry: false,
    staleTime: 60_000,
  });
  const unread = useQuery({
    queryKey: [...scope, "count"],
    queryFn: ({ signal }) =>
      getNotifications(
        { status: "UNREAD", pageSize: 1 },
        { signal },
      ),
    enabled: hasAssignedAccess,
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: false,
    gcTime: 0,
  });
  const list = useInfiniteQuery({
    queryKey: [
      ...scope,
      "list",
      unreadOnly,
      searchTerm.trim(),
      ownerIdFilter,
      sortBy,
      sortDirection,
    ],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      getNotifications(
        {
          page: pageParam,
          pageSize: 20,
          sortBy,
          sortDirection,
          status: unreadOnly ? "UNREAD" : undefined,
          search: searchTerm.trim() || undefined,
          ownerId: ownerIdFilter || undefined,
        },
        { signal },
      ),
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled: hasAssignedAccess && open,
    staleTime: 0,
    retry: false,
    gcTime: 0,
  });
  const mark = useMutation({
    mutationFn: capture?coordination.readNotification:ledgerEndpoints.readNotification,
    onSuccess: () => cache.invalidateQueries({ queryKey: scope }),
  });
  const count = unread.data?.totalCount;
  const items = list.data?.pages.flatMap((page) => page.items) ?? [];
  const ownerOptions = lookups.data?.owners ?? [];
  const button =
    "rounded-xl px-3 py-2 text-xs font-medium hover:bg-surface-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary disabled:opacity-50";
  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (!open) onOpen?.();
          setOpen(!open);
        }}
        aria-expanded={open}
        aria-controls="notification-panel"
        aria-label={t("notifications.title")}
        className="relative flex h-10 w-10 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-raised"
      >
        <BellIcon size={18} aria-hidden="true" />
        {count !== undefined && count > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-1 -right-1 rounded-full bg-accent-danger px-1.5 text-xs font-bold text-white"
          >
            {count > 99 ? "99+" : count}
          </span>
        )}
      </button>
      <span className="sr-only" role="status">
        {count !== undefined ? t("notifications.unreadCount", { count }) : ""}
      </span>
      {open && (
        <section
          id="notification-panel"
          aria-label={t("notifications.title")}
          className="fixed left-3 right-3 top-[4.5rem] z-50 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-4 shadow-xl sm:absolute sm:left-auto sm:top-full sm:mt-2 sm:w-96"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold text-ink-primary">
              {t("notifications.title")}
            </h2>
            <button
              type="button"
              className={button}
              aria-label={t("notifications.refresh")}
              disabled={list.isFetching}
              onClick={() => {
                void list.refetch();
                void unread.refetch();
              }}
            >
              <ArrowClockwiseIcon size={18} />
            </button>
          </div>
          <div className="my-3 space-y-2 text-xs">
            <input
              type="search"
              aria-label={
                i18n.language.startsWith("en")
                  ? "Search notifications"
                  : "Tìm thông báo"
              }
              placeholder={
                i18n.language.startsWith("en")
                  ? "Search message, lot..."
                  : "Tìm nội dung thông báo..."
              }
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label={
                  i18n.language.startsWith("en") ? "Sort field" : "Sắp xếp theo"
                }
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as "createdAt" | "readAt")
                }
                className="rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
              >
                <option value="createdAt">
                  {i18n.language.startsWith("en")
                    ? "Created at"
                    : "Thời gian tạo"}
                </option>
                <option value="readAt">
                  {i18n.language.startsWith("en") ? "Read at" : "Thời gian đọc"}
                </option>
              </select>
              <select
                aria-label={
                  i18n.language.startsWith("en")
                    ? "Sort direction"
                    : "Chiều sắp xếp"
                }
                value={sortDirection}
                onChange={(e) =>
                  setSortDirection(e.target.value as "asc" | "desc")
                }
                className="rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
              >
                <option value="desc">
                  {i18n.language.startsWith("en") ? "Newest" : "Mới nhất"}
                </option>
                <option value="asc">
                  {i18n.language.startsWith("en") ? "Oldest" : "Cũ nhất"}
                </option>
              </select>
            </div>
            {ownerOptions.length > 1 && (
              <select
                aria-label={
                  i18n.language.startsWith("en") ? "Owner" : "Chủ sở hữu"
                }
                value={ownerIdFilter}
                onChange={(e) => setOwnerIdFilter(e.target.value)}
                className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised"
              >
                <option value="">
                  {i18n.language.startsWith("en")
                    ? "All owners"
                    : "Tất cả chủ sở hữu"}
                </option>
                {ownerOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            )}
            <label className="flex items-center gap-2 text-sm text-ink-secondary">
              <input
                type="checkbox"
                checked={unreadOnly}
                onChange={(e) => {
                  setUnreadOnly(e.target.checked);
                  mark.reset();
                }}
              />
              {t("notifications.onlyUnread")}
            </label>
          </div>
          {(list.isError || unread.isError) && (
            <p role="alert" className="mb-3 text-sm text-accent-danger">
              {t("notifications.loadError")}
            </p>
          )}
          {mark.isError && (
            <p role="alert" className="mb-3 text-sm text-accent-danger">
              {t("notifications.readError")}
            </p>
          )}
          {list.isPending ? (
            <GrainLoader
              size="sm"
              label={t("notifications.loading")}
              className="py-6 text-ink-secondary"
            />
          ) : !list.isError && items.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-secondary">
              {t("notifications.empty")}
            </p>
          ) : null}
          <ul className="max-h-[55vh] space-y-2 overflow-y-auto">
            {items.map((item) => (
              <li
                key={item.id}
                className={`rounded-xl border p-3 ${item.readAt ? "border-ink-tertiary/15" : "border-accent-primary/30 bg-accent-primary/5"}`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-ink-secondary">
                  <span>{item.ownerName}</span>
                  <span>
                    {t(
                      item.readAt
                        ? "notifications.read"
                        : "notifications.unread",
                    )}
                  </span>
                </div>
                <p className="my-2 break-words text-sm text-ink-primary">
                  {inRouter && "plotSeasonId" in item && typeof item.plotSeasonId==="string" ? <Link className="font-semibold text-accent-primary hover:underline" onClick={()=>setOpen(false)} to={`${user?.role==="FARMER"?farmerPaths.calendar:fieldPaths.cropCalendar}?plotSeasonId=${encodeURIComponent(item.plotSeasonId)}`}>{item.message}</Link>:item.message}
                </p>
                {inRouter &&
                  item.lotId &&
                  (canIsolate || canTrace || canStock) && (
                    <div className="mb-2 flex flex-wrap gap-2 text-xs">
                      {canIsolate && (
                        <Link
                          to={`${millPaths.stockTransfer}?lotId=${encodeURIComponent(item.lotId)}${
                            item.holdId
                              ? `&holdId=${encodeURIComponent(item.holdId)}`
                              : ""
                          }`}
                          onClick={() => setOpen(false)}
                          className="font-semibold text-accent-danger hover:underline"
                        >
                          {i18n.language.startsWith("en")
                            ? "Open isolation for affected lot →"
                            : "Mở cách ly đúng lô →"}
                        </Link>
                      )}
                      {canTrace && (
                        <Link
                          to={`${riskPaths.traceback}?lotId=${encodeURIComponent(item.lotId)}&direction=forward`}
                          onClick={() => setOpen(false)}
                          className="font-semibold text-accent-primary hover:underline"
                        >
                          {i18n.language.startsWith("en")
                            ? "Inspect lot in traceback →"
                            : "Mở lô trong truy vết →"}
                        </Link>
                      )}
                      {!canIsolate && !canTrace && canStock && (
                        <Link
                          to={millPaths.lot.replace(
                            ":lotId",
                            encodeURIComponent(item.lotId),
                          )}
                          onClick={() => setOpen(false)}
                          className="font-semibold text-accent-primary hover:underline"
                        >
                          {i18n.language.startsWith("en")
                            ? "Open affected stock lot →"
                            : "Mở lô tồn kho →"}
                        </Link>
                      )}
                    </div>
                  )}
                <time
                  className="text-xs text-ink-tertiary"
                  dateTime={item.createdAt}
                >
                  {Number.isNaN(Date.parse(item.createdAt))
                    ? "—"
                    : new Intl.DateTimeFormat(
                        i18n.language.startsWith("en") ? "en-GB" : "vi-VN",
                        { dateStyle: "short", timeStyle: "short" },
                      ).format(new Date(item.createdAt))}
                </time>
                {!item.readAt && (
                  <button
                    type="button"
                    disabled={mark.isPending}
                    className={`${button} mt-2 block text-accent-primary`}
                    onClick={() => mark.mutate(item.id)}
                  >
                    {mark.isPending && mark.variables === item.id
                      ? t("notifications.saving")
                      : t("notifications.markRead")}
                  </button>
                )}
              </li>
            ))}
          </ul>
          {list.hasNextPage && (
            <button
              type="button"
              className={`${button} mt-3 w-full`}
              disabled={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              {t(
                list.isFetchingNextPage
                  ? "notifications.loading"
                  : "notifications.more",
              )}
            </button>
          )}
        </section>
      )}
    </>
  );
}
