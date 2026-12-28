import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { catalogEndpoints, type CatalogEntryDto } from "@/api/catalogs";
import { ApiError } from "@/api/client";
import { exportEndpoints, type ExportOrderDetail } from "@/api/exports";
import { collectPages } from "@/api/query";
import { isUuidLike } from "@/shared/utils/workflowRoleLabels";

const CONTAINER_BATCH_SIZE = 10;

export interface ExportDestinationSummary {
  orderId: string;
  orderCode: string;
  marketId: string;
  marketCode?: string | null;
  marketLabel: string;
  kind: "actual" | "planned";
}

export interface TraceExportMarketState {
  status:
    | "idle"
    | "loading"
    | "resolved"
    | "unassigned"
    | "unknown_in_scope"
    | "forbidden"
    | "unavailable";
  destinations: ExportDestinationSummary[];
  totalContainers: number;
  loadedContainers: number;
  failedContainers: number;
  hasMore: boolean;
  loadMore: () => void;
}

export function useTraceExportMarket({
  mode,
  enabled,
  direction,
  userId,
  organizationId,
  canReadOrders,
  containerId,
  knownOrderId,
  linkedContainerIds = [],
  actualContainerIds,
  plannedContainerIds = [],
  refreshNonce = 0,
}: {
  mode: "lot" | "container";
  enabled: boolean;
  direction?: "forward" | "backward";
  userId?: string | null;
  organizationId?: string | null;
  canReadOrders: boolean;
  containerId?: string;
  knownOrderId?: string | null;
  linkedContainerIds?: string[];
  actualContainerIds?: string[];
  plannedContainerIds?: string[];
  refreshNonce?: number;
}): TraceExportMarketState {
  const queryClient = useQueryClient();
  const userKey = `${userId ?? "anon"}:${organizationId ?? "none"}`;

  const actualSet = useMemo(
    () =>
      new Set(
        (actualContainerIds ?? linkedContainerIds).filter(
          (id): id is string => Boolean(id),
        ),
      ),
    [actualContainerIds, linkedContainerIds],
  );
  const plannedSet = useMemo(
    () =>
      new Set(
        plannedContainerIds.filter(
          (id): id is string => Boolean(id) && !actualSet.has(id),
        ),
      ),
    [plannedContainerIds, actualSet],
  );

  const allContainerIds = useMemo(
    () => Array.from(new Set([...actualSet, ...plannedSet])),
    [actualSet, plannedSet],
  );

  const allContainerIdsKey = allContainerIds.join(",");
  const actualIdsKey = Array.from(actualSet).join(",");
  const baseScopeKey = `${userKey}:${mode}:${direction ?? ""}:${containerId ?? ""}:${knownOrderId ?? ""}:${allContainerIdsKey}`;

  const [batchState, setBatchState] = useState({
    scope: baseScopeKey,
    limit: CONTAINER_BATCH_SIZE,
  });
  const effectiveLimit =
    batchState.scope === baseScopeKey
      ? batchState.limit
      : CONTAINER_BATCH_SIZE;

  const targetContainerIds = useMemo(
    () => allContainerIds.slice(0, effectiveLimit),
    [allContainerIds, effectiveLimit],
  );
  const targetIdsKey = targetContainerIds.join(",");
  const hasMore =
    mode === "lot" && allContainerIds.length > targetContainerIds.length;
  const scopeKey = `${baseScopeKey}:${effectiveLimit}:${refreshNonce}`;

  const [state, setState] = useState<{
    scope: string;
    result: Omit<
      TraceExportMarketState,
      "totalContainers" | "hasMore" | "loadMore"
    >;
  }>({
    scope: "",
    result: {
      status: "idle",
      destinations: [],
      loadedContainers: 0,
      failedContainers: 0,
    },
  });

  useEffect(() => {
    if (!enabled) return;
    const batchContainerIds = targetIdsKey ? targetIdsKey.split(",") : [];
    const currentActualSet = new Set(
      actualIdsKey ? actualIdsKey.split(",") : [],
    );

    if ((mode === "lot" && batchContainerIds.length === 0) || !canReadOrders) {
      return;
    }

    let cancelled = false;

    const load = async () => {
      await Promise.resolve();
      if (cancelled) return;
      setState({
        scope: scopeKey,
        result: {
          status: "loading",
          destinations: [],
          loadedContainers: 0,
          failedContainers: 0,
        },
      });
      try {
        const orderKinds = new Map<string, "actual" | "planned">();
        let loadedContainers = 0;
        let failedContainers = 0;

        if (mode === "container") {
          if (knownOrderId) {
            orderKinds.set(knownOrderId, "actual");
            loadedContainers = 1;
          } else if (containerId) {
            const containerDto = await queryClient.fetchQuery({
              queryKey: ["trace-export-container", userKey, containerId],
              queryFn: () => exportEndpoints.getContainer(containerId),
              staleTime: 60_000,
            });
            loadedContainers = 1;
            if (containerDto?.orderId) {
              orderKinds.set(containerDto.orderId, "actual");
            }
          }
        } else {
          await Promise.all(
            batchContainerIds.map(async (cid) => {
              const kind: "actual" | "planned" = currentActualSet.has(cid)
                ? "actual"
                : "planned";
              try {
                const containerDto = await queryClient.fetchQuery({
                  queryKey: ["trace-export-container", userKey, cid],
                  queryFn: () => exportEndpoints.getContainer(cid),
                  staleTime: 60_000,
                });
                loadedContainers += 1;
                if (containerDto?.orderId) {
                  // Promote planned -> actual if any actual container shares the order
                  const existing = orderKinds.get(containerDto.orderId);
                  if (!existing || kind === "actual") {
                    orderKinds.set(containerDto.orderId, kind);
                  }
                }
              } catch (err) {
                if (err instanceof ApiError && err.status === 403) throw err;
                failedContainers += 1;
              }
            }),
          );
        }

        if (cancelled) return;
        if (orderKinds.size === 0) {
          setState({
            scope: scopeKey,
            result: {
              status:
                failedContainers > 0 && loadedContainers === 0
                  ? "unavailable"
                  : "unassigned",
              destinations: [],
              loadedContainers,
              failedContainers,
            },
          });
          return;
        }

        const marketsPromise = queryClient
          .fetchQuery({
            queryKey: ["trace-export-markets", userKey],
            queryFn: () => collectPages(catalogEndpoints.getMarkets),
            staleTime: 300_000,
          })
          .catch(() => [] as CatalogEntryDto[]);

        const orderResults = await Promise.all(
          Array.from(orderKinds.entries()).map(async ([orderId, kind]) => {
            try {
              const order = (await queryClient.fetchQuery({
                queryKey: ["trace-export-order", userKey, orderId],
                queryFn: () => exportEndpoints.getOrder(orderId),
                staleTime: 60_000,
              })) as ExportOrderDetail & {
                marketName?: string | null;
                marketCode?: string | null;
              };
              return { order, kind, error: null as unknown };
            } catch (error) {
              if (error instanceof ApiError && error.status === 403) throw error;
              return { order: null, kind, error };
            }
          }),
        );

        const markets = await marketsPromise;
        if (cancelled) return;

        const marketById = new Map(markets.map((m) => [m.id, m]));
        const destinations: ExportDestinationSummary[] = [];
        for (const entry of orderResults) {
          if (entry.error || !entry.order) {
            failedContainers += 1;
            continue;
          }
          const order = entry.order;
          const catalogMarket = marketById.get(order.marketId);
          const resolvedCode = order.marketCode || catalogMarket?.code || null;
          const resolvedLabel =
            order.marketName ||
            catalogMarket?.name ||
            catalogMarket?.code ||
            order.marketCode ||
            (!isUuidLike(order.marketId) ? order.marketId : "") ||
            order.code;
          destinations.push({
            orderId: order.id,
            orderCode: order.code,
            marketId: order.marketId,
            marketCode: resolvedCode,
            marketLabel: resolvedLabel,
            kind: entry.kind,
          });
        }

        setState({
          scope: scopeKey,
          result: {
            status:
              destinations.length > 0
                ? "resolved"
                : failedContainers > 0
                  ? "unavailable"
                  : "unassigned",
            destinations,
            loadedContainers,
            failedContainers,
          },
        });
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 403) {
          setState({
            scope: scopeKey,
            result: {
              status: "forbidden",
              destinations: [],
              loadedContainers: 0,
              failedContainers: 0,
            },
          });
        } else {
          setState({
            scope: scopeKey,
            result: {
              status: "unavailable",
              destinations: [],
              loadedContainers: 0,
              failedContainers: Math.max(1, batchContainerIds.length),
            },
          });
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [
    enabled,
    mode,
    scopeKey,
    userKey,
    canReadOrders,
    containerId,
    knownOrderId,
    targetIdsKey,
    actualIdsKey,
    queryClient,
  ]);

  const loadMore = useCallback(() => {
    setBatchState((prev) => ({
      scope: baseScopeKey,
      limit:
        (prev.scope === baseScopeKey ? prev.limit : CONTAINER_BATCH_SIZE) +
        CONTAINER_BATCH_SIZE,
    }));
  }, [baseScopeKey]);

  const totalContainers =
    mode === "lot"
      ? allContainerIds.length
      : containerId || knownOrderId
        ? 1
        : 0;

  if (!enabled) {
    return {
      status: "idle",
      destinations: [],
      totalContainers,
      loadedContainers: 0,
      failedContainers: 0,
      hasMore: false,
      loadMore,
    };
  }
  if (!canReadOrders) {
    return {
      status: "forbidden",
      destinations: [],
      totalContainers,
      loadedContainers: 0,
      failedContainers: 0,
      hasMore: false,
      loadMore,
    };
  }
  if (mode === "lot" && allContainerIds.length === 0) {
    return {
      status: direction === "backward" ? "unknown_in_scope" : "unassigned",
      destinations: [],
      totalContainers: 0,
      loadedContainers: 0,
      failedContainers: 0,
      hasMore: false,
      loadMore,
    };
  }
  if (state.scope !== scopeKey) {
    return {
      status: "loading",
      destinations: [],
      totalContainers,
      loadedContainers: 0,
      failedContainers: 0,
      hasMore,
      loadMore,
    };
  }
  return {
    ...state.result,
    totalContainers,
    hasMore,
    loadMore,
  };
}
