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

const MAX_CONCURRENCY = 4;
const TARGET_BATCH_SIZE = 5;
const PAGES_PER_BATCH = 2;
const SPRAY_PAGE_SIZE = 10;
const EVIDENCE_PAGE_SIZE = 25;

export interface DeclaredSubstanceStat {
  key: string;
  label: string;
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
    topSubstances: DeclaredSubstanceStat[];
    substancesLoadedCount: number;
  };
  evidence: {
    canReadSamples: boolean;
    canReadLab: boolean;
    targetCount: number;
    processedTargets: number;
    sampleCount: number;
    samplesWithHandoverCount: number;
    totalReportCount: number;
    confirmedReportCount: number;
    confirmedResultCount: number;
    pendingReportCount: number;
    mrlScopes: LabMrlScopeItem[];
    isComplete: boolean;
    hasMore: boolean;
    forbiddenCount: number;
    errorCount: number;
  };
  loadMore: () => void;
  stopLoading: () => void;
  retry: () => void;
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
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (!signal.aborted) {
      const idx = cursor;
      cursor += 1;
      if (idx >= items.length) break;
      await worker(items[idx]);
    }
  });
  await Promise.all(runners);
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
}): TraceSafetySummaryState {
  const queryClient = useQueryClient();
  const userScope = `${userId ?? "anon"}:${organizationId ?? "none"}`;
  const plotSeasonIdsKey = plotSeasonIds.join(",");
  const sourceRecordIdsKey = sourceRecordIds.join(",");
  const fullScopeKey = `${userScope}:${scopeKey}:${plotSeasonIdsKey}:${sourceRecordIdsKey}`;

  const [sprayBatchLimit, setSprayBatchLimit] = useState(TARGET_BATCH_SIZE);
  const [sprayPageBudget, setSprayPageBudget] = useState(PAGES_PER_BATCH);
  const [evidenceBatchLimit, setEvidenceBatchLimit] = useState(TARGET_BATCH_SIZE);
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

  const [snapshot, setSnapshot] = useState<{
    scope: string;
    isLoading: boolean;
    sprayProcessed: number;
    sprayDeclarations: SprayDeclarationSummary[];
    sprayDetails: Map<string, SprayDeclarationDetail>;
    substances: ActiveSubstanceDto[];
    sprayHasMore: boolean;
    sprayForbidden: number;
    sprayErrors: number;
    evidenceProcessed: number;
    samplesBySource: Map<string, SampleRecord[]>;
    reportsBySource: Map<string, LabReportResponse[]>;
    evidenceHasMore: boolean;
    evidenceForbidden: number;
    evidenceErrors: number;
  }>(() => ({
    scope: "",
    isLoading: false,
    sprayProcessed: 0,
    sprayDeclarations: [],
    sprayDetails: new Map(),
    substances: [],
    sprayHasMore: false,
    sprayForbidden: 0,
    sprayErrors: 0,
    evidenceProcessed: 0,
    samplesBySource: new Map(),
    reportsBySource: new Map(),
    evidenceHasMore: false,
    evidenceForbidden: 0,
    evidenceErrors: 0,
  }));

  useEffect(() => {
    abortRef.current?.abort();
    if (!enabled || stopped) {
      return;
    }
    const targetsPlotSeasons = plotSeasonIdsKey ? plotSeasonIdsKey.split(",") : [];
    const targetsSourceRecords = sourceRecordIdsKey ? sourceRecordIdsKey.split(",") : [];
    const hasSprayWork = canReadSpray && targetsPlotSeasons.length > 0;
    const hasEvidenceWork = (canReadSamples || canReadLab) && targetsSourceRecords.length > 0;
    if (!hasSprayWork && !hasEvidenceWork) {
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    const runId = ++runIdRef.current;

    const isAlive = () => !controller.signal.aborted && runIdRef.current === runId;

    const run = async () => {
      await Promise.resolve();
      if (!isAlive()) return;
      setSnapshot((prev) => ({
        ...prev,
        scope: fullScopeKey,
        isLoading: true,
      }));
      const declMap = new Map<string, SprayDeclarationSummary>();
      const detailMap = new Map<string, SprayDeclarationDetail>();
      let sprayProcessed = 0;
      let sprayHasMore = false;
      let sprayForbidden = 0;
      let sprayErrors = 0;
      let substancesList: ActiveSubstanceDto[] = [];

      const samplesMap = new Map<string, SampleRecord[]>();
      const reportsMap = new Map<string, LabReportResponse[]>();
      let evidenceProcessed = 0;
      let evidenceHasMore = false;
      let evidenceForbidden = 0;
      let evidenceErrors = 0;

      // 1. Load spray declarations for current batch of plotSeasonIds
      if (hasSprayWork && isAlive()) {
        const targets = targetsPlotSeasons.slice(0, sprayBatchLimit);
        if (targetsPlotSeasons.length > targets.length) {
          sprayHasMore = true;
        }
        await runWithConcurrency(targets, MAX_CONCURRENCY, controller.signal, async (plotSeasonId) => {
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
                  queryFn: () =>
                    procurementEndpoints.getSprayDeclarations(
                      {
                        plotSeasonId,
                        page,
                        pageSize: SPRAY_PAGE_SIZE,
                      },
                      { signal: controller.signal },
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
        });

        // Fetch declaration details & substances only when declarations were read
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
            .catch(() => [] as ActiveSubstanceDto[]);

          await runWithConcurrency(declIds, MAX_CONCURRENCY, controller.signal, async (declId) => {
            if (!isAlive()) return;
            try {
              const detail = await queryClient.fetchQuery({
                queryKey: [
                  "trace-spray-detail",
                  userId ?? "anon",
                  organizationId ?? "none",
                  declId,
                ],
                queryFn: () =>
                  procurementEndpoints.getSprayDeclaration(declId, {
                    signal: controller.signal,
                  }),
                staleTime: 300_000,
              });
              if (isAlive()) {
                detailMap.set(declId, detail);
              }
            } catch {
              // Keep summary count even if detail fails
            }
          });

          const loadedSubs = await substancePromise;
          if (isAlive()) substancesList = loadedSubs;
        }
      }

      // 2. Load samples & lab reports for current batch of sourceRecordIds
      if (hasEvidenceWork && isAlive()) {
        const targets = targetsSourceRecords.slice(0, evidenceBatchLimit);
        if (targetsSourceRecords.length > targets.length) {
          evidenceHasMore = true;
        }
        await runWithConcurrency(targets, MAX_CONCURRENCY, controller.signal, async (sourceRecordId) => {
          if (!isAlive()) return;
          let targetHadError = false;
          let targetMore = false;

          if (canReadSamples) {
            const collectedSamples = new Map<string, SampleRecord>();
            let page = 1;
            let hasMoreSamples = true;
            while (hasMoreSamples && page <= evidencePageBudget && isAlive()) {
              try {
                const res = await queryClient.fetchQuery({
                  queryKey: [
                    "trace-source-samples",
                    userId ?? "anon",
                    organizationId ?? "none",
                    sourceRecordId,
                    page,
                  ],
                  queryFn: () =>
                    sampleEndpoints.getSamples(
                      {
                        sourceLotId: sourceRecordId,
                        page,
                        pageSize: EVIDENCE_PAGE_SIZE,
                      },
                      { signal: controller.signal },
                    ),
                  staleTime: 60_000,
                });
                if (!isAlive()) return;
                for (const s of res.items ?? []) {
                  if (!collectedSamples.has(s.id)) collectedSamples.set(s.id, s);
                }
                hasMoreSamples = Boolean(res.hasMore);
                page += 1;
              } catch (err) {
                if (!isAlive() || controller.signal.aborted) return;
                targetHadError = true;
                if (isForbiddenError(err)) evidenceForbidden += 1;
                else evidenceErrors += 1;
                break;
              }
            }
            if (hasMoreSamples && !targetHadError) targetMore = true;
            samplesMap.set(sourceRecordId, Array.from(collectedSamples.values()));
          }

          if (canReadLab && isAlive()) {
            const collectedReports = new Map<string, LabReportResponse>();
            let page = 1;
            let hasMoreReports = true;
            while (hasMoreReports && page <= evidencePageBudget && isAlive()) {
              try {
                const res = await queryClient.fetchQuery({
                  queryKey: [
                    "trace-source-lab-reports",
                    userId ?? "anon",
                    organizationId ?? "none",
                    sourceRecordId,
                    page,
                  ],
                  queryFn: () =>
                    labReportEndpoints.getLabReports(
                      {
                        sourceLotId: sourceRecordId,
                        page,
                        pageSize: EVIDENCE_PAGE_SIZE,
                      },
                      { signal: controller.signal },
                    ),
                  staleTime: 60_000,
                });
                if (!isAlive()) return;
                for (const r of res.items ?? []) {
                  if (!collectedReports.has(r.id)) collectedReports.set(r.id, r);
                }
                hasMoreReports = Boolean(res.hasMore);
                page += 1;
              } catch (err) {
                if (!isAlive() || controller.signal.aborted) return;
                targetHadError = true;
                if (isForbiddenError(err)) evidenceForbidden += 1;
                else evidenceErrors += 1;
                break;
              }
            }
            if (hasMoreReports && !targetHadError) targetMore = true;
            reportsMap.set(sourceRecordId, Array.from(collectedReports.values()));
          }

          if (!targetHadError) {
            evidenceProcessed += 1;
            if (targetMore) evidenceHasMore = true;
          }
        });
      }

      if (!isAlive()) return;
      setSnapshot({
        scope: fullScopeKey,
        isLoading: false,
        sprayProcessed,
        sprayDeclarations: Array.from(declMap.values()),
        sprayDetails: detailMap,
        substances: substancesList,
        sprayHasMore,
        sprayForbidden,
        sprayErrors,
        evidenceProcessed,
        samplesBySource: samplesMap,
        reportsBySource: reportsMap,
        evidenceHasMore,
        evidenceForbidden,
        evidenceErrors,
      });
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
    queryClient,
  ]);

  const active = snapshot.scope === fullScopeKey ? snapshot : null;

  const substanceFreq = useMemo<DeclaredSubstanceStat[]>(() => {
    if (!active) return [];
    const nameMap = new Map(active.substances.map((s) => [s.id, s.name || s.code]));
    const counts = new Map<string, { label: string; count: number }>();
    for (const detail of active.sprayDetails.values()) {
      const seenInDeclaration = new Set<string>();
      for (const item of detail.items ?? []) {
        const subName = item.substanceId
          ? (nameMap.get(item.substanceId) ?? item.substanceId)
          : null;
        const label = subName || item.productName || "";
        if (!label) continue;
        const key = item.substanceId ?? `product:${label.toLowerCase()}`;
        if (seenInDeclaration.has(key)) continue;
        seenInDeclaration.add(key);
        const cur = counts.get(key);
        if (cur) cur.count += 1;
        else counts.set(key, { label, count: 1 });
      }
    }
    return Array.from(counts.entries())
      .map(([key, val]) => ({ key, ...val }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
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
        const isConfirmed = rep.confirmedAt != null || rep.status === "CONFIRMED";
        if (!isConfirmed) continue;

        let matchedIds = reportResultIds.get(rep.id);
        if (!matchedIds) {
          matchedIds = new Set<string>();
          reportResultIds.set(rep.id, matchedIds);
        }
        for (const rs of rep.resultSets ?? []) {
          const matchesSource =
            (rs.sourceLotId != null && rs.sourceLotId === srcId) ||
            (rs.confirmedSampleId != null && sampleIds.has(rs.confirmedSampleId));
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
      samplesWithHandoverCount: samplesArr.filter((s) => s.handoverCount > 0).length,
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
    setSnapshot((prev) => ({ ...prev, isLoading: false }));
  }, []);

  const loadMore = useCallback(() => {
    setStopped(false);
    setSprayBatchLimit((n) => n + TARGET_BATCH_SIZE);
    setSprayPageBudget((n) => n + PAGES_PER_BATCH);
    setEvidenceBatchLimit((n) => n + TARGET_BATCH_SIZE);
    setEvidencePageBudget((n) => n + PAGES_PER_BATCH);
  }, []);

  const retry = useCallback(() => {
    setStopped(false);
    setRetryNonce((n) => n + 1);
  }, []);

  const sprayProcessed = active?.sprayProcessed ?? 0;
  const sprayHasMore = active?.sprayHasMore ?? false;
  const sprayForbidden = active?.sprayForbidden ?? 0;
  const sprayErrors = active?.sprayErrors ?? 0;

  const evidenceProcessed = active?.evidenceProcessed ?? 0;
  const evidenceHasMore = active?.evidenceHasMore ?? false;
  const evidenceForbidden = active?.evidenceForbidden ?? 0;
  const evidenceErrors = active?.evidenceErrors ?? 0;

  const isLoading = Boolean(active?.isLoading);

  const sprayIsComplete =
    canReadSpray &&
    !isLoading &&
    !stopped &&
    (plotSeasonIds.length === 0 ||
      (sprayProcessed === plotSeasonIds.length &&
        !sprayHasMore &&
        sprayForbidden === 0 &&
        sprayErrors === 0));

  const evidenceIsComplete =
    (canReadSamples || canReadLab) &&
    !isLoading &&
    !stopped &&
    (sourceRecordIds.length === 0 ||
      (evidenceProcessed === sourceRecordIds.length &&
        !evidenceHasMore &&
        evidenceForbidden === 0 &&
        evidenceErrors === 0));

  return {
    isLoading,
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
      topSubstances: substanceFreq,
      substancesLoadedCount: active?.sprayDetails.size ?? 0,
    },
    evidence: {
      canReadSamples,
      canReadLab,
      targetCount: sourceRecordIds.length,
      processedTargets: evidenceProcessed,
      ...evidenceAgg,
      isComplete: evidenceIsComplete,
      hasMore: evidenceHasMore,
      forbiddenCount: evidenceForbidden,
      errorCount: evidenceErrors,
    },
    loadMore,
    stopLoading,
    retry,
  };
}
