import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { catalogsEndpoints, type ActiveSubstanceDto } from "@/api/catalogs";
import { ApiError } from "@/api/client";
import {
  labReportEndpoints,
  sampleEndpoints,
  type LabReportResponse,
  type SampleRecord,
} from "@/api/compliance";
import {
  procurementEndpoints,
  type SprayDeclarationDetail,
  type SprayDeclarationSummary,
} from "@/api/procurement";
import { collectPages } from "@/api/query";
import { activeSubstanceNames, declaredIngredientIds } from "../model/traceSprayIngredients";

const MAX_CONCURRENCY = 4;
const TARGET_BATCH_SIZE = 5;
const PAGES_PER_BATCH = 2;
const SPRAY_PAGE_SIZE = 10;
const EVIDENCE_PAGE_SIZE = 25;

export interface DeclaredSubstanceStat {
  key: string;
  label: string | null;
  count: number;
}

export interface LabMrlScopeItem {
  reportId: string;
  reportNumber: string;
  assessmentStatus: string | null;
  suggestedMarketCode: string | null;
  scope: "REPORT";
  confirmedResultCount: number;
}

export interface TraceSafetySummaryState {
  isLoading: boolean;
  isSprayLoading: boolean;
  isEvidenceLoading: boolean;
  stopped: boolean;
  spray: {
    canRead: boolean;
    targetCount: number;
    processedTargets: number;
    declarationCount: number;
    isComplete: boolean;
    hasMore: boolean;
    forbiddenCount: number;
    errorCount: number;
    detailErrorCount: number;
    declaredSubstances: DeclaredSubstanceStat[];
    productOnlyItemCount: number;
    catalogError: boolean;
    substancesLoadedCount: number;
  };
  evidence: {
    canReadSamples: boolean;
    canReadLab: boolean;
    targetCount: number;
    processedTargets: number;
    samplesProcessed: number;
    labProcessed: number;
    sampleCount: number;
    samplesWithHandoverCount: number;
    totalReportCount: number;
    confirmedReportCount: number;
    confirmedResultCount: number;
    pendingReportCount: number;
    mrlScopes: LabMrlScopeItem[];
    isComplete: boolean;
    hasMore: boolean;
    samplesHasMore: boolean;
    labHasMore: boolean;
    forbiddenCount: number;
    samplesForbiddenCount: number;
    labForbiddenCount: number;
    errorCount: number;
    samplesErrorCount: number;
    labErrorCount: number;
  };
  loadMore: () => void;
  stopLoading: () => void;
  retry: () => void;
  retrySpray: () => void;
  retryLab: () => void;
}

function isForbiddenError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 403;
}

async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  signal: AbortSignal,
  worker: (item: T) => Promise<void>,
) {
  let cursor = 0;
  const runners = Array.from(
    { length: Math.min(concurrency, items.length) },
    async () => {
      while (!signal.aborted) {
        const idx = cursor;
        cursor += 1;
        if (idx >= items.length) break;
        await worker(items[idx]);
      }
    },
  );
  await Promise.all(runners);
}

interface SafetySnapshot {
  scope: string;
  isSprayLoading: boolean;
  isEvidenceLoading: boolean;
  sprayProcessed: number;
  sprayDeclarations: SprayDeclarationSummary[];
  sprayDetails: Map<string, SprayDeclarationDetail>;
  substances: ActiveSubstanceDto[];
  catalogError: boolean;
  sprayHasMore: boolean;
  sprayForbidden: number;
  sprayErrors: number;
  sprayDetailErrors: number;
  evidenceProcessed: number;
  samplesProcessed: number;
  labProcessed: number;
  samplesBySource: Map<string, SampleRecord[]>;
  reportsBySource: Map<string, LabReportResponse[]>;
  evidenceHasMore: boolean;
  samplesHasMore: boolean;
  labHasMore: boolean;
  evidenceForbidden: number;
  samplesForbidden: number;
  labForbidden: number;
  evidenceErrors: number;
  samplesErrors: number;
  labErrors: number;
}

function createEmptySnapshot(scope = ""): SafetySnapshot {
  return {
    scope,
    isSprayLoading: false,
    isEvidenceLoading: false,
    sprayProcessed: 0,
    sprayDeclarations: [],
    sprayDetails: new Map(),
    substances: [],
    catalogError: false,
    sprayHasMore: false,
    sprayForbidden: 0,
    sprayErrors: 0,
    sprayDetailErrors: 0,
    evidenceProcessed: 0,
    samplesProcessed: 0,
    labProcessed: 0,
    samplesBySource: new Map(),
    reportsBySource: new Map(),
    evidenceHasMore: false,
    samplesHasMore: false,
    labHasMore: false,
    evidenceForbidden: 0,
    samplesForbidden: 0,
    labForbidden: 0,
    evidenceErrors: 0,
    samplesErrors: 0,
    labErrors: 0,
  };
}

export function useTraceSafetySummary({
  scopeKey,
  userId,
  organizationId,
  plotSeasonIds,
  sourceRecordIds,
  canReadSpray,
  canReadSamples,
  canReadLab,
  enabled,
  refreshNonce = 0,
}: {
  scopeKey: string;
  userId?: string | null;
  organizationId?: string | null;
  plotSeasonIds: string[];
  sourceRecordIds: string[];
  canReadSpray: boolean;
  canReadSamples: boolean;
  canReadLab: boolean;
  enabled: boolean;
  refreshNonce?: number;
}): TraceSafetySummaryState {
  const queryClient = useQueryClient();
  const userScope = `${userId ?? "anon"}:${organizationId ?? "none"}`;
  const plotSeasonIdsKey = plotSeasonIds.join(",");
  const sourceRecordIdsKey = sourceRecordIds.join(",");
  const fullScopeKey = `${userScope}:${scopeKey}:${plotSeasonIdsKey}:${sourceRecordIdsKey}`;

  const [sprayBatchLimit, setSprayBatchLimit] = useState(TARGET_BATCH_SIZE);
  const [sprayPageBudget, setSprayPageBudget] = useState(PAGES_PER_BATCH);
  const [evidenceBatchLimit, setEvidenceBatchLimit] =
    useState(TARGET_BATCH_SIZE);
  const [evidencePageBudget, setEvidencePageBudget] = useState(PAGES_PER_BATCH);
  const [retryNonce, setRetryNonce] = useState(0);
  const [stopped, setStopped] = useState(false);

  const [prevScopeKey, setPrevScopeKey] = useState(fullScopeKey);
  if (prevScopeKey !== fullScopeKey) {
    setPrevScopeKey(fullScopeKey);
    setSprayBatchLimit(TARGET_BATCH_SIZE);
    setSprayPageBudget(PAGES_PER_BATCH);
    setEvidenceBatchLimit(TARGET_BATCH_SIZE);
    setEvidencePageBudget(PAGES_PER_BATCH);
    setStopped(false);
  }

  const abortRef = useRef<AbortController | null>(null);
  const runIdRef = useRef(0);

  const [snapshot, setSnapshot] = useState<SafetySnapshot>(() =>
    createEmptySnapshot(),
  );

  useEffect(() => {
    abortRef.current?.abort();
    if (!enabled || stopped) {
      return;
    }
    const targetsPlotSeasons = plotSeasonIdsKey
      ? plotSeasonIdsKey.split(",")
      : [];
    const targetsSourceRecords = sourceRecordIdsKey
      ? sourceRecordIdsKey.split(",")
      : [];
    const hasSprayWork = canReadSpray && targetsPlotSeasons.length > 0;
    const hasEvidenceWork =
      (canReadSamples || canReadLab) && targetsSourceRecords.length > 0;
    if (!hasSprayWork && !hasEvidenceWork) {
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    const runId = ++runIdRef.current;

    const isAlive = () =>
      !controller.signal.aborted && runIdRef.current === runId;

    const loadSpray = async () => {
      if (!hasSprayWork) return;
      const declMap = new Map<string, SprayDeclarationSummary>();
      const detailMap = new Map<string, SprayDeclarationDetail>();
      let sprayProcessed = 0;
      let sprayHasMore = false;
      let sprayForbidden = 0;
      let sprayErrors = 0;
      let sprayDetailErrors = 0;
      let substancesList: ActiveSubstanceDto[] = [];
      let catalogError = false;

      const targets = targetsPlotSeasons.slice(0, sprayBatchLimit);
      if (targetsPlotSeasons.length > targets.length) {
        sprayHasMore = true;
      }

      await runWithConcurrency(
        targets,
        MAX_CONCURRENCY,
        controller.signal,
        async (plotSeasonId) => {
          if (!isAlive()) return;
          let targetFailed = false;
          let page = 1;
          let hasMoreForTarget = true;
          while (hasMoreForTarget && page <= sprayPageBudget && isAlive()) {
            try {
              const res = await queryClient.fetchQuery({
                queryKey: [
                  "trace-spray-list",
                  userId ?? "anon",
                  organizationId ?? "none",
                  plotSeasonId,
                  page,
                  SPRAY_PAGE_SIZE,
                ],
                queryFn: ({ signal }) =>
                  procurementEndpoints.getSprayDeclarations(
                    {
                      plotSeasonId,
                      page,
                      pageSize: SPRAY_PAGE_SIZE,
                    },
                    { signal },
                  ),
                staleTime: 60_000,
              });
              if (!isAlive()) return;
              for (const item of res.items ?? []) {
                if (!declMap.has(item.id)) {
                  declMap.set(item.id, item);
                }
              }
              hasMoreForTarget = Boolean(res.hasMore);
              page += 1;
            } catch (err) {
              if (!isAlive() || controller.signal.aborted) return;
              targetFailed = true;
              if (isForbiddenError(err)) {
                sprayForbidden += 1;
              } else {
                sprayErrors += 1;
              }
              break;
            }
          }
          if (!targetFailed) {
            sprayProcessed += 1;
            if (hasMoreForTarget) {
              sprayHasMore = true;
            }
          }
        },
      );

      if (!isAlive()) return;

      // Publish list summary immediately before fetching details
      setSnapshot((prev) => {
        const base =
          prev.scope === fullScopeKey
            ? prev
            : createEmptySnapshot(fullScopeKey);
        return {
          ...base,
          scope: fullScopeKey,
          sprayProcessed,
          sprayDeclarations: Array.from(declMap.values()),
          sprayHasMore,
          sprayForbidden,
          sprayErrors,
        };
      });

      const declIds = Array.from(declMap.keys());
      if (declIds.length > 0 && isAlive()) {
        const substancePromise = queryClient
          .fetchQuery({
            queryKey: [
              "field-spray-substances",
              userId ?? "anon",
              organizationId ?? "none",
            ],
            queryFn: () => collectPages(catalogsEndpoints.getActiveSubstances),
            staleTime: 300_000,
          })
          .catch(() => {
            catalogError = true;
            return [];
          });

        await runWithConcurrency(
          declIds,
          MAX_CONCURRENCY,
          controller.signal,
          async (declId) => {
            if (!isAlive()) return;
            try {
              const detail = await queryClient.fetchQuery({
                queryKey: [
                  "trace-spray-detail",
                  userId ?? "anon",
                  organizationId ?? "none",
                  declId,
                ],
                queryFn: ({ signal }) =>
                  procurementEndpoints.getSprayDeclaration(declId, {
                    signal,
                  }),
                staleTime: 300_000,
              });
              if (isAlive()) {
                detailMap.set(declId, detail);
              }
            } catch {
              if (isAlive() && !controller.signal.aborted) {
                sprayDetailErrors += 1;
              }
            }
          },
        );

        const loadedSubs = await substancePromise;
        if (isAlive()) substancesList = loadedSubs;
      }

      if (!isAlive()) return;
      setSnapshot((prev) => {
        const base =
          prev.scope === fullScopeKey
            ? prev
            : createEmptySnapshot(fullScopeKey);
        return {
          ...base,
          scope: fullScopeKey,
          isSprayLoading: false,
          sprayProcessed,
          sprayDeclarations: Array.from(declMap.values()),
          sprayDetails: detailMap,
          substances: substancesList,
          catalogError,
          sprayHasMore,
          sprayForbidden,
          sprayErrors,
          sprayDetailErrors,
        };
      });
    };

    const loadEvidence = async () => {
      if (!hasEvidenceWork) return;
      const samplesMap = new Map<string, SampleRecord[]>();
      const reportsMap = new Map<string, LabReportResponse[]>();
      let evidenceProcessed = 0;
      let samplesProcessed = 0;
      let labProcessed = 0;
      let evidenceHasMore = false;
      let samplesHasMore = false;
      let labHasMore = false;
      let samplesForbidden = 0;
      let labForbidden = 0;
      let samplesErrors = 0;
      let labErrors = 0;

      const targets = targetsSourceRecords.slice(0, evidenceBatchLimit);
      if (targetsSourceRecords.length > targets.length) {
        evidenceHasMore = true;
        if (canReadSamples) samplesHasMore = true;
        if (canReadLab) labHasMore = true;
      }

      await runWithConcurrency(
        targets,
        MAX_CONCURRENCY,
        controller.signal,
        async (sourceRecordId) => {
          if (!isAlive()) return;
          let targetHadError = false;
          let targetMore = false;

          if (canReadSamples) {
            const collectedSamples = new Map<string, SampleRecord>();
            let page = 1;
            let hasMoreForSrc = true;
            let sampleFailed = false;
            while (hasMoreForSrc && page <= evidencePageBudget && isAlive()) {
              try {
                const res = await queryClient.fetchQuery({
                  queryKey: [
                    "trace-source-samples",
                    userId ?? "anon",
                    organizationId ?? "none",
                    sourceRecordId,
                    page,
                  ],
                  queryFn: ({ signal }) =>
                    sampleEndpoints.getSamples(
                      {
                        sourceLotId: sourceRecordId,
                        page,
                        pageSize: EVIDENCE_PAGE_SIZE,
                      },
                      { signal },
                    ),
                  staleTime: 60_000,
                });
                if (!isAlive()) return;
                for (const s of res.items ?? []) {
                  if (!collectedSamples.has(s.id)) collectedSamples.set(s.id, s);
                }
                hasMoreForSrc = Boolean(res.hasMore);
                page += 1;
              } catch (err) {
                if (!isAlive() || controller.signal.aborted) return;
                sampleFailed = true;
                targetHadError = true;
                if (isForbiddenError(err)) samplesForbidden += 1;
                else samplesErrors += 1;
                break;
              }
            }
            if (!sampleFailed) {
              samplesProcessed += 1;
              if (hasMoreForSrc) {
                samplesHasMore = true;
                targetMore = true;
              }
            }
            samplesMap.set(sourceRecordId, Array.from(collectedSamples.values()));
          }

          if (canReadLab && isAlive()) {
            const collectedReports = new Map<string, LabReportResponse>();
            let page = 1;
            let hasMoreForSrc = true;
            let labFailed = false;
            while (hasMoreForSrc && page <= evidencePageBudget && isAlive()) {
              try {
                const res = await queryClient.fetchQuery({
                  queryKey: [
                    "trace-source-lab-reports",
                    userId ?? "anon",
                    organizationId ?? "none",
                    sourceRecordId,
                    page,
                  ],
                  queryFn: ({ signal }) =>
                    labReportEndpoints.getLabReports(
                      {
                        sourceLotId: sourceRecordId,
                        page,
                        pageSize: EVIDENCE_PAGE_SIZE,
                      },
                      { signal },
                    ),
                  staleTime: 60_000,
                });
                if (!isAlive()) return;
                for (const r of res.items ?? []) {
                  if (!collectedReports.has(r.id)) collectedReports.set(r.id, r);
                }
                hasMoreForSrc = Boolean(res.hasMore);
                page += 1;
              } catch (err) {
                if (!isAlive() || controller.signal.aborted) return;
                labFailed = true;
                targetHadError = true;
                if (isForbiddenError(err)) labForbidden += 1;
                else labErrors += 1;
                break;
              }
            }
            if (!labFailed) {
              labProcessed += 1;
              if (hasMoreForSrc) {
                labHasMore = true;
                targetMore = true;
              }
            }
            reportsMap.set(sourceRecordId, Array.from(collectedReports.values()));
          }

          if (!targetHadError) {
            evidenceProcessed += 1;
            if (targetMore) evidenceHasMore = true;
          }
        },
      );

      if (!isAlive()) return;
      setSnapshot((prev) => {
        const base =
          prev.scope === fullScopeKey
            ? prev
            : createEmptySnapshot(fullScopeKey);
        return {
          ...base,
          scope: fullScopeKey,
          isEvidenceLoading: false,
          evidenceProcessed,
          samplesProcessed,
          labProcessed,
          samplesBySource: samplesMap,
          reportsBySource: reportsMap,
          evidenceHasMore,
          samplesHasMore,
          labHasMore,
          evidenceForbidden: samplesForbidden + labForbidden,
          samplesForbidden,
          labForbidden,
          evidenceErrors: samplesErrors + labErrors,
          samplesErrors,
          labErrors,
        };
      });
    };

    const run = async () => {
      await Promise.resolve();
      if (!isAlive()) return;
      setSnapshot((prev) => {
        const base =
          prev.scope === fullScopeKey
            ? prev
            : createEmptySnapshot(fullScopeKey);
        return {
          ...base,
          scope: fullScopeKey,
          isSprayLoading: hasSprayWork,
          isEvidenceLoading: hasEvidenceWork,
        };
      });
      await Promise.all([loadSpray(), loadEvidence()]);
    };

    void run();

    return () => {
      controller.abort();
    };
  }, [
    enabled,
    stopped,
    fullScopeKey,
    userId,
    organizationId,
    plotSeasonIdsKey,
    sourceRecordIdsKey,
    canReadSpray,
    canReadSamples,
    canReadLab,
    sprayBatchLimit,
    sprayPageBudget,
    evidenceBatchLimit,
    evidencePageBudget,
    retryNonce,
    refreshNonce,
    queryClient,
  ]);

  const active = snapshot.scope === fullScopeKey ? snapshot : null;

  const sprayIngredients = useMemo(() => {
    const counts = new Map<string, number>();
    const names = activeSubstanceNames(active?.substances);
    let productOnlyItemCount = 0;
    for (const detail of active?.sprayDetails.values() ?? []) {
      const seenInDeclaration = new Set<string>();
      for (const item of detail.items ?? []) {
        const ids = declaredIngredientIds(item);
        if (ids.length === 0 && item.productName?.trim()) productOnlyItemCount += 1;
        ids.forEach((id) => seenInDeclaration.add(id));
      }
      for (const id of seenInDeclaration) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const declaredSubstances: DeclaredSubstanceStat[] = Array.from(counts, ([key, count]) => ({
      key,
      count,
      label: names.get(key) || null,
    }));
    declaredSubstances.sort((a, b) => b.count - a.count || (a.label ?? "").localeCompare(b.label ?? ""));
    return { declaredSubstances, productOnlyItemCount };
  }, [active]);

  const evidenceAgg = useMemo(() => {
    if (!active) {
      return {
        sampleCount: 0,
        samplesWithHandoverCount: 0,
        totalReportCount: 0,
        confirmedReportCount: 0,
        confirmedResultCount: 0,
        pendingReportCount: 0,
        mrlScopes: [] as LabMrlScopeItem[],
      };
    }
    const uniqueSamples = new Map<string, SampleRecord>();
    const sampleIdsBySource = new Map<string, Set<string>>();
    for (const [srcId, list] of active.samplesBySource.entries()) {
      const set = new Set<string>();
      for (const s of list) {
        uniqueSamples.set(s.id, s);
        set.add(s.id);
      }
      sampleIdsBySource.set(srcId, set);
    }

    const reportScopeMap = new Map<string, LabMrlScopeItem>();
    const reportResultIds = new Map<string, Set<string>>();
    const uniqueReports = new Map<string, LabReportResponse>();
    const seenConfirmedResultIds = new Set<string>();

    for (const [srcId, reports] of active.reportsBySource.entries()) {
      const sampleIds = sampleIdsBySource.get(srcId) ?? new Set<string>();
      for (const rep of reports) {
        uniqueReports.set(rep.id, rep);
        const isConfirmed =
          rep.confirmedAt != null || rep.status === "CONFIRMED";
        if (!isConfirmed) continue;

        let matchedIds = reportResultIds.get(rep.id);
        if (!matchedIds) {
          matchedIds = new Set<string>();
          reportResultIds.set(rep.id, matchedIds);
        }
        for (const rs of rep.resultSets ?? []) {
          const matchesSource =
            (rs.sourceLotId != null && rs.sourceLotId === srcId) ||
            (rs.confirmedSampleId != null &&
              sampleIds.has(rs.confirmedSampleId));
          if (matchesSource) {
            for (const res of rs.results ?? []) {
              const resKey = res.id || `${rep.id}:${rs.id}:${res.testLabel}`;
              seenConfirmedResultIds.add(resKey);
              matchedIds.add(resKey);
            }
          }
        }
        const normalizedAssessment =
          rep.assessmentStatus &&
          rep.assessmentStatus.toUpperCase() !== "NOT_ASSESSED"
            ? rep.assessmentStatus
            : null;
        reportScopeMap.set(rep.id, {
          reportId: rep.id,
          reportNumber: rep.reportNumber,
          assessmentStatus: normalizedAssessment,
          suggestedMarketCode: rep.suggestedMarketCode ?? null,
          scope: "REPORT",
          confirmedResultCount: matchedIds.size,
        });
      }
    }
    const confirmedResultCount = seenConfirmedResultIds.size;

    const samplesArr = Array.from(uniqueSamples.values());
    const allReports = Array.from(uniqueReports.values());
    const confirmedReports = allReports.filter(
      (r) => r.confirmedAt != null || r.status === "CONFIRMED",
    );

    return {
      sampleCount: samplesArr.length,
      samplesWithHandoverCount: samplesArr.filter((s) => s.handoverCount > 0)
        .length,
      totalReportCount: allReports.length,
      confirmedReportCount: confirmedReports.length,
      confirmedResultCount,
      pendingReportCount: allReports.length - confirmedReports.length,
      mrlScopes: Array.from(reportScopeMap.values()),
    };
  }, [active]);

  const stopLoading = useCallback(() => {
    abortRef.current?.abort();
    setStopped(true);
    setSnapshot((prev) => ({
      ...prev,
      isSprayLoading: false,
      isEvidenceLoading: false,
    }));
  }, []);

  const loadMore = useCallback(() => {
    setStopped(false);
    setSprayBatchLimit((n) => n + TARGET_BATCH_SIZE);
    setSprayPageBudget((n) => n + PAGES_PER_BATCH);
    setEvidenceBatchLimit((n) => n + TARGET_BATCH_SIZE);
    setEvidencePageBudget((n) => n + PAGES_PER_BATCH);
  }, []);

  const invalidateCurrentSpray = useCallback(() => {
    const uid = userId ?? "anon";
    const oid = organizationId ?? "none";
    for (const psId of plotSeasonIdsKey ? plotSeasonIdsKey.split(",") : []) {
      void queryClient.invalidateQueries({
        queryKey: ["trace-spray-list", uid, oid, psId],
      });
    }
    void queryClient.invalidateQueries({
      queryKey: ["trace-spray-detail", uid, oid],
    });
  }, [queryClient, userId, organizationId, plotSeasonIdsKey]);

  const invalidateCurrentLab = useCallback(() => {
    const uid = userId ?? "anon";
    const oid = organizationId ?? "none";
    for (const srcId of sourceRecordIdsKey
      ? sourceRecordIdsKey.split(",")
      : []) {
      void queryClient.invalidateQueries({
        queryKey: ["trace-source-lab-reports", uid, oid, srcId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["trace-source-lab-reports-inf", uid, oid, srcId],
      });
    }
  }, [queryClient, userId, organizationId, sourceRecordIdsKey]);

  const invalidateCurrentSamples = useCallback(() => {
    const uid = userId ?? "anon";
    const oid = organizationId ?? "none";
    for (const srcId of sourceRecordIdsKey
      ? sourceRecordIdsKey.split(",")
      : []) {
      void queryClient.invalidateQueries({
        queryKey: ["trace-source-samples", uid, oid, srcId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["trace-source-samples-inf", uid, oid, srcId],
      });
    }
  }, [queryClient, userId, organizationId, sourceRecordIdsKey]);

  const retry = useCallback(() => {
    invalidateCurrentSpray();
    invalidateCurrentSamples();
    invalidateCurrentLab();
    setStopped(false);
    setRetryNonce((n) => n + 1);
  }, [invalidateCurrentSpray, invalidateCurrentSamples, invalidateCurrentLab]);

  const retrySpray = useCallback(() => {
    invalidateCurrentSpray();
    setStopped(false);
    setRetryNonce((n) => n + 1);
  }, [invalidateCurrentSpray]);

  const retryLab = useCallback(() => {
    invalidateCurrentLab();
    setStopped(false);
    setRetryNonce((n) => n + 1);
  }, [invalidateCurrentLab]);

  const sprayProcessed = active?.sprayProcessed ?? 0;
  const sprayHasMore = active?.sprayHasMore ?? false;
  const sprayForbidden = active?.sprayForbidden ?? 0;
  const sprayErrors = active?.sprayErrors ?? 0;
  const sprayDetailErrors = active?.sprayDetailErrors ?? 0;

  const evidenceProcessed = active?.evidenceProcessed ?? 0;
  const samplesProcessed = active?.samplesProcessed ?? 0;
  const labProcessed = active?.labProcessed ?? 0;
  const evidenceHasMore = active?.evidenceHasMore ?? false;
  const samplesHasMore = active?.samplesHasMore ?? false;
  const labHasMore = active?.labHasMore ?? false;
  const evidenceForbidden = active?.evidenceForbidden ?? 0;
  const samplesForbidden = active?.samplesForbidden ?? 0;
  const labForbidden = active?.labForbidden ?? 0;
  const evidenceErrors = active?.evidenceErrors ?? 0;
  const samplesErrors = active?.samplesErrors ?? 0;
  const labErrors = active?.labErrors ?? 0;

  const isSprayLoading = Boolean(active?.isSprayLoading);
  const isEvidenceLoading = Boolean(active?.isEvidenceLoading);
  const isLoading = isSprayLoading || isEvidenceLoading;

  const sprayIsComplete =
    canReadSpray &&
    !isSprayLoading &&
    !stopped &&
    (plotSeasonIds.length === 0 ||
      (sprayProcessed === plotSeasonIds.length &&
        !sprayHasMore &&
        sprayForbidden === 0 &&
        sprayErrors === 0));

  const evidenceIsComplete =
    (canReadSamples || canReadLab) &&
    !isEvidenceLoading &&
    !stopped &&
    (sourceRecordIds.length === 0 ||
      (evidenceProcessed === sourceRecordIds.length &&
        !evidenceHasMore &&
        evidenceForbidden === 0 &&
        evidenceErrors === 0));

  return {
    isLoading,
    isSprayLoading,
    isEvidenceLoading,
    stopped,
    spray: {
      canRead: canReadSpray,
      targetCount: plotSeasonIds.length,
      processedTargets: sprayProcessed,
      declarationCount: active?.sprayDeclarations.length ?? 0,
      isComplete: sprayIsComplete,
      hasMore: sprayHasMore,
      forbiddenCount: sprayForbidden,
      errorCount: sprayErrors,
      detailErrorCount: sprayDetailErrors,
      ...sprayIngredients,
      catalogError: active?.catalogError ?? false,
      substancesLoadedCount: active?.sprayDetails.size ?? 0,
    },
    evidence: {
      canReadSamples,
      canReadLab,
      targetCount: sourceRecordIds.length,
      processedTargets: evidenceProcessed,
      samplesProcessed,
      labProcessed,
      ...evidenceAgg,
      isComplete: evidenceIsComplete,
      hasMore: evidenceHasMore,
      samplesHasMore,
      labHasMore,
      forbiddenCount: evidenceForbidden,
      samplesForbiddenCount: samplesForbidden,
      labForbiddenCount: labForbidden,
      errorCount: evidenceErrors,
      samplesErrorCount: samplesErrors,
      labErrorCount: labErrors,
    },
    loadMore,
    stopLoading,
    retry,
    retrySpray,
    retryLab,
  };
}
