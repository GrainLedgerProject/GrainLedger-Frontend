import { useMemo, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowSquareOut,
  ArrowsLeftRight,
  DownloadSimple,
  Flask,
  SealCheck,
} from "@phosphor-icons/react";
import { Link } from "react-router-dom";
import {
  labReportEndpoints,
  sampleEndpoints,
  type SampleRecord,
} from "@/api/compliance";
import { useAuthStore } from "@/app/store/authStore";
import { saveExportFile } from "@/features/export/model/saveExportFile";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { MarketFlag } from "@/shared/ui/MarketFlag";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { Feedback } from "@/shared/ui/Workflow";
import { riskPaths } from "../paths";

export function TraceSourceEvidence({
  sourceLotId,
  sourceLotCode,
  onTraceFromLab,
}: {
  sourceLotId: string;
  sourceLotCode?: string;
  onTraceFromLab?: (reportId: string, resultId: string) => void;
}) {
  const text = useWorkflowText();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const userId = user?.id ?? "anon";
  const orgId = user?.organizationId ?? "none";
  const permissions = user?.permissions ?? [];
  const canTrace = permissions.some((p) =>
    ["trace.read.tenant", "trace.read.all"].includes(p),
  );
  const canReadSamples = permissions.some((p) =>
    ["purchases.write", "farms.read", "lab.read", "lab.write"].includes(p),
  );
  const canReadLab = permissions.some((p) =>
    ["lab.read", "lab.write"].includes(p),
  );
  const [expandedSampleId, setExpandedSampleId] = useState<string | null>(null);

  const samples = useInfiniteQuery({
    queryKey: ["trace-source-samples-inf", userId, orgId, sourceLotId],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      queryClient.fetchQuery({
        queryKey: ["trace-source-samples", userId, orgId, sourceLotId, pageParam],
        queryFn: () =>
          sampleEndpoints.getSamples({
            sourceLotId,
            page: pageParam,
            pageSize: 25,
          }),
        staleTime: 60_000,
      }),
    getNextPageParam: (lastPage) =>
      lastPage?.hasMore ? (lastPage.page ?? 1) + 1 : undefined,
    enabled: canReadSamples,
  });

  const reports = useInfiniteQuery({
    queryKey: ["trace-source-lab-reports-inf", userId, orgId, sourceLotId],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      queryClient.fetchQuery({
        queryKey: [
          "trace-source-lab-reports",
          userId,
          orgId,
          sourceLotId,
          pageParam,
        ],
        queryFn: () =>
          labReportEndpoints.getLabReports({
            sourceLotId,
            page: pageParam,
            pageSize: 25,
          }),
        staleTime: 60_000,
      }),
    getNextPageParam: (lastPage) =>
      lastPage?.hasMore ? (lastPage.page ?? 1) + 1 : undefined,
    enabled: canReadLab,
  });

  const sampleItems = useMemo(() => {
    const pages = samples.data?.pages ?? [];
    const seen = new Set<string>();
    const list: (typeof pages)[number]["items"] = [];
    for (const p of pages) {
      for (const item of p.items ?? []) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          list.push(item);
        }
      }
    }
    return list;
  }, [samples.data?.pages]);
  const sampleIdSet = useMemo(
    () => new Set(sampleItems.map((s) => s.id)),
    [sampleItems],
  );
  const sampleTotalCount = (
    samples.data?.pages.at(-1) as { totalCount?: number } | undefined
  )?.totalCount;

  const reportItems = useMemo(() => {
    const pages = reports.data?.pages ?? [];
    const seen = new Set<string>();
    const list: (typeof pages)[number]["items"] = [];
    for (const p of pages) {
      for (const item of p.items ?? []) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          list.push(item);
        }
      }
    }
    return list;
  }, [reports.data?.pages]);
  const reportTotalCount = (
    reports.data?.pages.at(-1) as { totalCount?: number } | undefined
  )?.totalCount;

  const downloadFile = useMutation({
    mutationFn: async ({
      reportId,
      reportNumber,
    }: {
      reportId: string;
      reportNumber: string;
    }) => {
      const blob = await labReportEndpoints.getLabReportFile(reportId);
      saveExportFile(blob, `lab-report-${reportNumber || reportId}.pdf`);
    },
  });

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-ink-tertiary/20 bg-surface-raised/40 p-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-tertiary/15 pb-2">
        <p className="flex items-center gap-1.5 font-semibold text-ink-primary">
          <Flask size={15} className="text-accent-primary" aria-hidden="true" />
          <span>
            {text(
              "Chứng cứ nguồn (mẫu & kết quả kiểm nghiệm)",
              "Source evidence (samples & lab reports)",
            )}
            {sourceLotCode ? ` · ${sourceLotCode}` : ""}
          </span>
        </p>
      </div>

      {(samples.isPending || reports.isPending) && (
        <div className="flex justify-center py-4">
          <GrainLoader
            size="sm"
            label={text(
              "Đang tải mẫu và báo cáo kiểm nghiệm...",
              "Loading samples and laboratory reports...",
            )}
          />
        </div>
      )}
      <Feedback error={samples.error ?? reports.error ?? downloadFile.error} />

      {samples.data && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-ink-secondary">
              {text("Mẫu đã thu", "Samples")} ({sampleItems.length}
              {sampleTotalCount != null
                ? `/${sampleTotalCount}`
                : samples.hasNextPage
                  ? "+"
                  : ""}
              )
            </p>
            {samples.hasNextPage && (
              <span className="text-[11px] text-accent-warning">
                {text("Còn thêm mẫu chưa hiển thị", "More samples available")}
              </span>
            )}
          </div>
          {sampleItems.length === 0 ? (
            <p className="text-ink-tertiary">
              {text(
                "Chưa có mẫu nào gắn với lô nguồn này.",
                "No samples attached to this source lot.",
              )}
            </p>
          ) : (
            <>
              <ul className="space-y-1.5">
                {sampleItems.map((sample) => {
                  const handoverOpen = expandedSampleId === sample.id;
                  return (
                    <li
                      key={sample.id}
                      className="space-y-2 rounded-lg border border-ink-tertiary/15 bg-surface-base px-2.5 py-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono font-semibold text-ink-primary">
                            {sample.code || sample.id}
                          </span>
                          {sample.sealCode && (
                            <span className="ml-2 font-mono text-ink-secondary">
                              Seal: {sample.sealCode}
                            </span>
                          )}
                          <p className="text-[11px] text-ink-secondary">
                            {new Date(sample.collectedAt).toLocaleString()} ·{" "}
                            {text("Bàn giao", "Handovers")}: {sample.handoverCount}
                          </p>
                        </div>
                        {sample.handoverCount > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSampleId(handoverOpen ? null : sample.id)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-ink-tertiary/20 bg-surface-raised px-2.5 py-1 text-[11px] font-semibold text-accent-primary hover:bg-surface-overlay"
                          >
                            <ArrowsLeftRight size={12} aria-hidden="true" />
                            <span>
                              {handoverOpen
                                ? text("Ẩn bàn giao mẫu", "Hide handovers")
                                : text("Xem bàn giao mẫu", "View sample handovers")}
                            </span>
                          </button>
                        )}
                      </div>
                      {handoverOpen && (
                        <SampleHandoverList
                          sample={sample}
                          userId={userId}
                          orgId={orgId}
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
              {samples.hasNextPage && (
                <button
                  type="button"
                  disabled={samples.isFetchingNextPage}
                  onClick={() => void samples.fetchNextPage()}
                  className="inline-flex items-center rounded-lg border border-ink-tertiary/20 bg-surface-base px-3 py-1.5 text-[11px] font-semibold text-accent-primary hover:bg-surface-raised disabled:opacity-50"
                >
                  {samples.isFetchingNextPage
                    ? text("Đang tải thêm mẫu…", "Loading more samples…")
                    : text("Tải thêm mẫu", "Load more samples")}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {reports.data && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-ink-secondary">
              {text("Phiếu kết quả lab", "Laboratory reports")} ({reportItems.length}
              {reportTotalCount != null
                ? `/${reportTotalCount}`
                : reports.hasNextPage
                  ? "+"
                  : ""}
              )
            </p>
            {reports.hasNextPage && (
              <span className="text-[11px] text-accent-warning">
                {text(
                  "Còn thêm phiếu kết quả chưa hiển thị",
                  "More lab reports available",
                )}
              </span>
            )}
          </div>
          {reportItems.length === 0 ? (
            <p className="text-ink-tertiary">
              {text(
                "Chưa có kết quả — chưa có phiếu kiểm nghiệm gắn với lô nguồn này.",
                "No results yet — no lab reports linked to this source lot.",
              )}
            </p>
          ) : (
            <div className="space-y-2">
              {reportItems.map((report) => {
                const confirmed =
                  report.confirmedAt != null || report.status === "CONFIRMED";
                const matchedSets = (report.resultSets ?? []).filter((rs) => {
                  if (rs.sourceLotId && rs.sourceLotId === sourceLotId) return true;
                  if (rs.confirmedSampleId && sampleIdSet.has(rs.confirmedSampleId))
                    return true;
                  if (!confirmed && rs.sampleId && sampleIdSet.has(rs.sampleId))
                    return true;
                  return false;
                });
                const flattenedResults = matchedSets.flatMap((rs) =>
                  (rs.results ?? []).map((res) => ({ rs, res })),
                );
                const mrlEvaluated = Boolean(
                  report.assessmentStatus &&
                    report.assessmentStatus.toUpperCase() !== "NOT_ASSESSED",
                );

                return (
                  <div
                    key={report.id}
                    className="space-y-2 rounded-lg border border-ink-tertiary/15 bg-surface-base p-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-ink-primary">
                          {report.reportNumber}
                        </span>
                        <span className="text-ink-secondary">
                          {report.laboratoryName}
                        </span>
                        <StatusBadge
                          status={confirmed ? "COMPLIANT" : "PENDING"}
                          label={
                            confirmed
                              ? text("Đã xác nhận", "Confirmed")
                              : report.status
                          }
                          size="sm"
                        />
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-ink-tertiary/20 bg-surface-raised px-2 py-0.5 text-[11px] text-ink-secondary">
                          {report.suggestedMarketCode && (
                            <MarketFlag code={report.suggestedMarketCode} size="xs" />
                          )}
                          <span>
                            {mrlEvaluated
                              ? `${text("Đánh giá cấp báo cáo", "Report-level MRL")}: ${report.assessmentStatus}${
                                  report.suggestedMarketCode
                                    ? ` (${report.suggestedMarketCode})`
                                    : ""
                                }`
                              : text("Chưa được đánh giá", "Not evaluated yet")}
                          </span>
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={downloadFile.isPending}
                        onClick={() =>
                          downloadFile.mutate({
                            reportId: report.id,
                            reportNumber: report.reportNumber,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-ink-tertiary/20 bg-surface-raised px-2.5 py-1 text-[11px] font-semibold text-ink-primary hover:bg-surface-overlay"
                      >
                        <DownloadSimple size={13} aria-hidden="true" />
                        <span>{text("Tải tệp lab", "Download file")}</span>
                      </button>
                    </div>

                    {flattenedResults.length > 0 ? (
                      <ul className="divide-y divide-ink-tertiary/10 border-t border-ink-tertiary/10 pt-1.5">
                        {flattenedResults.map(({ rs, res }) => (
                          <li
                            key={res.id}
                            className="flex flex-wrap items-center justify-between gap-2 py-1"
                          >
                            <span>
                              <strong>{res.testLabel}</strong>:{" "}
                              <span className="font-mono">
                                {res.numericValue
                                  ? `${res.numericValue} ${res.unit ?? ""}`
                                  : res.originalResultText}
                              </span>
                            </span>
                            {confirmed && rs.confirmedSampleId && canTrace && (
                              onTraceFromLab ? (
                                <button
                                  type="button"
                                  onClick={() => onTraceFromLab(report.id, res.id)}
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent-primary hover:underline"
                                >
                                  <SealCheck size={13} aria-hidden="true" />
                                  <span>
                                    {text(
                                      "Truy xuôi từ kết quả",
                                      "Trace forward from result",
                                    )}
                                  </span>
                                </button>
                              ) : (
                                <Link
                                  to={`${riskPaths.traceback}?reportId=${encodeURIComponent(report.id)}&resultId=${encodeURIComponent(res.id)}`}
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent-primary hover:underline"
                                >
                                  <ArrowSquareOut size={13} aria-hidden="true" />
                                  <span>
                                    {text(
                                      "Truy xuôi từ kết quả",
                                      "Trace forward from result",
                                    )}
                                  </span>
                                </Link>
                              )
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="border-t border-ink-tertiary/10 pt-1.5 text-[11px] text-ink-tertiary">
                        {text(
                          "Chưa có kết quả khớp với mẫu của lô nguồn này.",
                          "No results matched to samples of this source lot yet.",
                        )}
                      </p>
                    )}
                  </div>
                );
              })}
              {reports.hasNextPage && (
                <button
                  type="button"
                  disabled={reports.isFetchingNextPage}
                  onClick={() => void reports.fetchNextPage()}
                  className="inline-flex items-center rounded-lg border border-ink-tertiary/20 bg-surface-base px-3 py-1.5 text-[11px] font-semibold text-accent-primary hover:bg-surface-raised disabled:opacity-50"
                >
                  {reports.isFetchingNextPage
                    ? text("Đang tải thêm phiếu lab…", "Loading more lab reports…")
                    : text("Tải thêm phiếu lab", "Load more lab reports")}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SampleHandoverList({
  sample,
  userId,
  orgId,
}: {
  sample: SampleRecord;
  userId: string;
  orgId: string;
}) {
  const text = useWorkflowText();
  const handovers = useQuery({
    queryKey: ["trace-sample-handovers", userId, orgId, sample.id],
    queryFn: () =>
      sampleEndpoints.getSampleHandovers(sample.id, { page: 1, pageSize: 25 }),
    retry: false,
  });

  if (handovers.isPending) {
    return (
      <GrainLoader
        size="sm"
        label={text("Đang tải lịch sử bàn giao mẫu…", "Loading sample handovers…")}
        className="py-3 text-ink-secondary"
      />
    );
  }
  if (handovers.error) {
    return (
      <p className="text-[11px] text-accent-danger">
        {handovers.error instanceof Error
          ? handovers.error.message
          : String(handovers.error)}
      </p>
    );
  }
  const items = handovers.data?.items ?? [];
  if (items.length === 0) {
    return (
      <p className="text-[11px] text-ink-tertiary">
        {text("Chưa có hồ sơ bàn giao chi tiết.", "No handover records found.")}
      </p>
    );
  }

  return (
    <ul className="space-y-1 border-t border-ink-tertiary/10 pt-1.5 text-[11px] text-ink-secondary">
      {items.map((h) => {
        const hasParties = Boolean(h.fromParty && h.toParty);
        return (
          <li
            key={h.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded bg-surface-raised/50 px-2 py-1"
          >
            <span>
              {hasParties ? (
                <>
                  <strong className="text-ink-primary">
                    {text("Bên giao → Bên nhận", "From → To")}:
                  </strong>{" "}
                  {h.fromParty} → {h.toParty}
                </>
              ) : (
                <>
                  <strong className="text-ink-primary">
                    {text("Bàn giao mẫu", "Sample handover")}:
                  </strong>{" "}
                  {h.fromParty || h.toParty || h.laboratoryName || "—"}
                </>
              )}
              {h.sealCondition ? ` · Seal: ${h.sealCondition}` : ""}
              {h.evidenceRef ? ` · ${h.evidenceRef}` : ""}
            </span>
            <time dateTime={h.handedOverAt} className="font-mono">
              {new Date(h.handedOverAt).toLocaleString()}
            </time>
          </li>
        );
      })}
    </ul>
  );
}
