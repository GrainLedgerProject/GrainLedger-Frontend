import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { catalogEndpoints, type CatalogEntryDto } from "@/api/catalogs";
import { ApiError } from "@/api/client";
import { exportEndpoints, type ExportOrderDetail } from "@/api/exports";
import { collectPages } from "@/api/query";

export interface ExportDestinationSummary {
  orderId: string;
  orderCode: string;
  marketId: string;
  marketLabel: string;
}

export interface TraceExportMarketState {
  status: "idle" | "loading" | "resolved" | "unassigned" | "forbidden" | "unavailable";
  destinations: ExportDestinationSummary[];
}

export function useTraceExportMarket({
  mode,
  enabled,
  userId,
  organizationId,
  canReadOrders,
  containerId,
  knownOrderId,
  linkedContainerIds = [],
}: {
  mode: "lot" | "container";
  enabled: boolean;
  userId?: string | null;
  organizationId?: string | null;
  canReadOrders: boolean;
  containerId?: string;
  knownOrderId?: string | null;
  linkedContainerIds?: string[];
}): TraceExportMarketState {
  const queryClient = useQueryClient();
  const userKey = `${userId ?? "anon"}:${organizationId ?? "none"}`;
  const containerIdsStr = Array.from(
    new Set(linkedContainerIds.filter(Boolean)),
  )
    .slice(0, 10)
    .join(",");
  const scopeKey = `${userKey}:${mode}:${containerId ?? ""}:${knownOrderId ?? ""}:${containerIdsStr}`;

  const [state, setState] = useState<{
    scope: string;
    result: TraceExportMarketState;
  }>({
    scope: "",
    result: { status: "idle", destinations: [] },
  });

  useEffect(() => {
    if (!enabled) return;
    const targetContainerIds = containerIdsStr ? containerIdsStr.split(",") : [];

    if ((mode === "lot" && targetContainerIds.length === 0) || !canReadOrders) {
      return;
    }

    let cancelled = false;

    const load = async () => {
      await Promise.resolve();
      if (cancelled) return;
      setState({
        scope: scopeKey,
        result: { status: "loading", destinations: [] },
      });
      try {
        const orderIds = new Set<string>();
        if (mode === "container") {
          if (knownOrderId) {
            orderIds.add(knownOrderId);
          } else if (containerId) {
            const containerDto = await queryClient.fetchQuery({
              queryKey: ["trace-export-container", userKey, containerId],
              queryFn: () => exportEndpoints.getContainer(containerId),
              staleTime: 60_000,
            });
            if (containerDto?.orderId) orderIds.add(containerDto.orderId);
          }
        } else {
          await Promise.all(
            targetContainerIds.map(async (cid) => {
              try {
                const containerDto = await queryClient.fetchQuery({
                  queryKey: ["trace-export-container", userKey, cid],
                  queryFn: () => exportEndpoints.getContainer(cid),
                  staleTime: 60_000,
                });
                if (containerDto?.orderId) orderIds.add(containerDto.orderId);
              } catch (err) {
                if (err instanceof ApiError && err.status === 403) throw err;
              }
            }),
          );
        }

        if (cancelled) return;
        if (orderIds.size === 0) {
          setState({
            scope: scopeKey,
            result: { status: "unassigned", destinations: [] },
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

        const orders = await Promise.all(
          Array.from(orderIds).map(async (orderId) => {
            const order = await queryClient.fetchQuery({
              queryKey: ["trace-export-order", userKey, orderId],
              queryFn: () => exportEndpoints.getOrder(orderId),
              staleTime: 60_000,
            });
            return order as ExportOrderDetail & { marketName?: string | null };
          }),
        );

        const markets = await marketsPromise;
        if (cancelled) return;

        const marketMap = new Map(markets.map((m) => [m.id, m.name || m.code]));
        const destinations: ExportDestinationSummary[] = orders.map((order) => ({
          orderId: order.id,
          orderCode: order.code,
          marketId: order.marketId,
          marketLabel:
            order.marketName || marketMap.get(order.marketId) || order.marketId,
        }));

        setState({
          scope: scopeKey,
          result: { status: "resolved", destinations },
        });
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 403) {
          setState({
            scope: scopeKey,
            result: { status: "forbidden", destinations: [] },
          });
        } else {
          setState({
            scope: scopeKey,
            result: { status: "unavailable", destinations: [] },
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
    containerIdsStr,
    queryClient,
  ]);

  if (!enabled) return { status: "idle", destinations: [] };
  if (mode === "lot" && !containerIdsStr) {
    return { status: "unassigned", destinations: [] };
  }
  if (!canReadOrders) {
    return { status: "forbidden", destinations: [] };
  }
  if (state.scope !== scopeKey) {
    return { status: "loading", destinations: [] };
  }
  return state.result;
}
