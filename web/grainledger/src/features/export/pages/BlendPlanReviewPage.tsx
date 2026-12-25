import { ExportActionLink as Link } from "../components/ExportActionLink";
import { ExportActionProvider } from "../components/ExportActionProvider";
import { useId, useMemo, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowsClockwise,
  CheckCircle,
  Package,
  Scales,
  ShieldCheck,
  XCircle,
} from "@phosphor-icons/react";
import { z } from "zod";
import { planningEndpoints, type BlendPlanDecision } from "@/api/planning";
import { exportEndpoints } from "@/api/exports";
import { catalogsEndpoints } from "@/api/catalogs";
import { collectPages } from "@/api/query";
import { Decimal } from "@/shared/utils/decimalMass";
import { useAuthStore } from "@/app/store/authStore";
import { Modal } from "@/shared/ui/Modal";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { useExportCommand } from "../hooks/useExportCommand";
import { ContainerCommandFeedback } from "../components/ContainerCommandFeedback";
import { BlendPlanHistory } from "../components/BlendPlanHistory";
import { useExportDialogHeaderSlot } from "../model/exportActions";
import {
  assessmentStatusLabel,
  blendCodeLabel,
  blendFindingHint,
  findingBadgeStatus,
  formatCatalogDisplay,
  formatFindingActual,
  formatFindingLimit,
  formatFindingTitle,
  formatResidueBound,
  freshnessReasonLabel,
  isQualityFindingCode,
  isResidueFindingCode,
  productIdentityLabel,
  reservationStatusLabel,
  selectionModeLabel,
  trimDecimalText,
  type NamedCatalogEntry,
} from "../model/blendCodeLabels";
import { massLabel } from "../model/exportPresentation";
import { blendPlanRequestPath, exportPaths } from "../paths";
import {
  ExportEmpty,
  ExportPageHeader,
  ExportSection,
  ExportStat,
  ExportTable,
  ExportWorkspaceNav,
} from "../components/ExportWorkspaceUI";

const assessmentSchema = z.object({
  assessmentStatus: z.string(),
  outcome: z.string().nullable().optional(),
  predictedOutputKg: z.string().nullable().optional(),
  quantityStepKg: z.string().nullable().optional(),
  requiredRiceVarietyId: z.string().nullable().optional(),
  requiredRiceVarietyName: z.string().nullable().optional(),
  selection: z
    .object({
      mode: z.string().nullable().optional(),
      outcome: z.string().nullable().optional(),
      selectedMassKg: z.string().nullable().optional(),
      remainingMassKg: z.string().nullable().optional(),
      allocations: z.array(
        z.object({
          lotId: z.string(),
          lotCode: z.string().optional(),
          locationId: z.string().nullable(),
          locationName: z.string().nullable().optional(),
          quantityKg: z.string(),
        }),
      ),
    })
    .nullable()
    .optional(),
  varietyExclusions: z
    .array(
      z.object({
        code: z.string(),
        lotId: z.string(),
        lotCode: z.string(),
        riceVariety: z.string().nullable().optional(),
        riceVarietyId: z.string().nullable().optional(),
        varietyStatus: z.string().nullable().optional(),
      }),
    )
    .optional(),
  assessmentFindings: z
    .array(
      z.object({
        code: z.string(),
        status: z.string(),
        actual: z.string().nullable(),
        limit: z.string().nullable(),
        unit: z.string().nullable(),
        reference: z.string().nullable().optional(),
        substanceName: z.string().nullable().optional(),
        substanceCode: z.string().nullable().optional(),
        attributeName: z.string().nullable().optional(),
        attributeCode: z.string().nullable().optional(),
      }),
    )
    .optional(),
  evidence: z
    .object({
      applicableMrl: z
        .object({
          status: z.string().nullable().optional(),
          versionNo: z.number().nullable().optional(),
          sourceRef: z.string().nullable().optional(),
          limits: z
            .array(
              z.object({
                substanceId: z.string(),
                limitValue: z.union([z.number(), z.string()]),
                unit: z.string().nullable().optional(),
              }),
            )
            .optional(),
        })
        .nullable()
        .optional(),
      assessmentPolicy: z
        .object({
          versionNo: z.number().nullable().optional(),
          mrlMarginFraction: z
            .union([z.number(), z.string()])
            .nullable()
            .optional(),
          residueBasis: z.string().nullable().optional(),
          requiredSubstanceIds: z.array(z.string()).optional(),
        })
        .nullable()
        .optional(),
      residueBounds: z
        .array(
          z.object({
            substanceId: z.string(),
            status: z.string(),
            lower: z.string().nullable().optional(),
            upper: z.string().nullable().optional(),
            unit: z.string().nullable().optional(),
            profileCode: z.string().nullable().optional(),
            productStage: z.string().nullable().optional(),
            productIdentity: z.string().nullable().optional(),
            reasons: z.array(z.string()).optional(),
            provenance: z
              .array(
                z.object({
                  kind: z.string().nullable().optional(),
                  originalNumericValue: z.string().nullable().optional(),
                  originalAbsoluteUncertainty: z.string().nullable().optional(),
                  originalUnit: z.string().nullable().optional(),
                }),
              )
              .optional(),
          }),
        )
        .nullable()
        .optional(),
      qualityObservations: z
        .array(
          z.object({
            lotId: z.string(),
            attributeId: z.string(),
            value: z.union([z.number(), z.string()]),
            unit: z.string().nullable().optional(),
          }),
        )
        .nullable()
        .optional(),
    })
    .nullable()
    .optional(),
});
type DecisionCommand = {
  action: "approve" | "reject" | "revoke";
  proposalId: string;
  expectedDecisionVersion: number;
  reason: string;
};

export function BlendPlanReviewPage() {
  const { planId = "" } = useParams();
  return (
    <ExportActionProvider>
      <BlendPlanReviewContent key={planId} planId={planId} />
    </ExportActionProvider>
  );
}

export function BlendPlanReviewContent({
  planId,
  embedded = false,
}: {
  planId: string;
  embedded?: boolean;
}) {
  const text = useWorkflowText();
  const findingsId = useId();
  const headerSlot = useExportDialogHeaderSlot();
  const locale = text("vi", "en");
  const cache = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const userKey = user?.id ?? "anon";
  const canDecide =
    user?.role === "CUSTOMER_MANAGER" &&
    Boolean(user.permissions.includes("blend.approve"));
  const plan = useQuery({
    queryKey: ["blend-plan", userKey, planId],
    queryFn: () => planningEndpoints.getBlendPlan(planId),
    enabled: Boolean(planId),
  });
  const proposal = useQuery({
    queryKey: ["blend-proposal", userKey, planId],
    queryFn: () => planningEndpoints.getProposal(planId),
    enabled: plan.data?.hasProposal === true,
  });
  const decision = useQuery({
    queryKey: ["blend-decision", userKey, planId],
    queryFn: () => planningEndpoints.getDecision(planId),
    enabled: Boolean(proposal.data),
  });
  const containerResource = useQuery({
    queryKey: ["blend-plan-container", userKey, plan.data?.containerId],
    queryFn: () => exportEndpoints.getContainerResource(plan.data!.containerId),
    enabled: Boolean(plan.data?.containerId),
  });
  const parsed = assessmentSchema.safeParse(proposal.data?.assessment);
  const assessment = parsed.success ? parsed.data : undefined;

  const {
    findingSubstances,
    findingAttributes,
    needsSubstances,
    needsAttributes,
  } = useMemo(() => {
    const sub: Record<string, NamedCatalogEntry> = {};
    const attr: Record<string, NamedCatalogEntry> = {};
    for (const f of assessment?.assessmentFindings ?? []) {
      if (
        f.reference &&
        isResidueFindingCode(f.code) &&
        (f.substanceName || f.substanceCode)
      ) {
        sub[f.reference] = { name: f.substanceName, code: f.substanceCode };
      }
      if (
        f.reference &&
        isQualityFindingCode(f.code) &&
        (f.attributeName || f.attributeCode)
      ) {
        attr[f.reference] = { name: f.attributeName, code: f.attributeCode };
      }
    }
    const missingSub =
      (assessment?.evidence?.residueBounds?.some((b) => !sub[b.substanceId]) ??
        false) ||
      (assessment?.assessmentFindings?.some(
        (f) => isResidueFindingCode(f.code) && f.reference && !sub[f.reference],
      ) ??
        false);
    const missingAttr =
      assessment?.assessmentFindings?.some(
        (f) =>
          isQualityFindingCode(f.code) && f.reference && !attr[f.reference],
      ) ?? false;
    return {
      findingSubstances: sub,
      findingAttributes: attr,
      needsSubstances: missingSub,
      needsAttributes: missingAttr,
    };
  }, [assessment]);

  const substancesQuery = useQuery({
    queryKey: ["catalog-active-substances"],
    queryFn: () => collectPages(catalogsEndpoints.getActiveSubstances),
    enabled: needsSubstances,
    retry: false,
    staleTime: 5 * 60_000,
  });

  const attributesQuery = useQuery({
    queryKey: ["catalog-quality-attributes"],
    queryFn: () => collectPages(catalogsEndpoints.getQualityAttributes),
    enabled: needsAttributes,
    retry: false,
    staleTime: 5 * 60_000,
  });

  const substanceMap = useMemo(() => {
    const map: Record<string, NamedCatalogEntry> = { ...findingSubstances };
    for (const s of substancesQuery.data ?? []) {
      map[s.id] = { name: s.name, code: s.code };
    }
    return map;
  }, [findingSubstances, substancesQuery.data]);

  const attributeMap = useMemo(() => {
    const map: Record<string, NamedCatalogEntry> = { ...findingAttributes };
    for (const a of attributesQuery.data ?? []) {
      map[a.id] = { name: a.name, code: a.code };
    }
    return map;
  }, [findingAttributes, attributesQuery.data]);

  const allocationByLot = useMemo(() => {
    const lots = new Map<
      string,
      { lotCode?: string; locationName?: string | null }
    >();
    const locations = new Map<string, string>();
    for (const line of assessment?.selection?.allocations ?? []) {
      lots.set(line.lotId, {
        lotCode: line.lotCode,
        locationName: line.locationName,
      });
      if (line.locationId && line.locationName) {
        locations.set(line.locationId, line.locationName);
      }
    }
    return { lots, locations };
  }, [assessment?.selection?.allocations]);

  const [confirmation, setConfirmation] = useState<DecisionCommand | null>(
    null,
  );
  const [reason, setReason] = useState("");
  const refresh = async () => {
    await Promise.all([
      plan.refetch(),
      proposal.isEnabled ? proposal.refetch() : Promise.resolve(),
      decision.isEnabled ? decision.refetch() : Promise.resolve(),
      containerResource.isEnabled
        ? containerResource.refetch()
        : Promise.resolve(),
    ]);
  };
  const command = useExportCommand(
    async (operationId, input: DecisionCommand) => {
      if (!canDecide)
        throw new Error(
          text(
            "Không có quyền duyệt phương án.",
            "You cannot decide this plan.",
          ),
        );
      const body = {
        operationId,
        proposalId: input.proposalId,
        expectedDecisionVersion: input.expectedDecisionVersion,
      };
      let result: BlendPlanDecision;
      if (input.action === "approve")
        result = await planningEndpoints.approvePlan(planId, body);
      else if (input.action === "reject")
        result = await planningEndpoints.rejectPlan(planId, {
          ...body,
          reason: input.reason,
        });
      else
        result = await planningEndpoints.revokePlan(planId, {
          ...body,
          reason: input.reason,
        });
      cache.setQueryData(["blend-decision", userKey, planId], result);
    },
    async () => {
      setConfirmation(null);
      setReason("");
      await refresh();
    },
    { persistKey: `blend-plan-review:${planId}` },
  );
  const current = decision.data;
  const executionStarted = Boolean(
    (containerResource.data?.data.status &&
      containerResource.data.data.status !== "PLANNED") ||
    current?.reservation.lines.some((line) =>
      new Decimal(line.consumedKg || "0").gt(0),
    ),
  );
  const fresh =
    proposal.data?.freshness === "CURRENT" &&
    proposal.data.demandCurrent &&
    proposal.data.stockAndEvidenceCurrent === true;
  const approving =
    fresh &&
    assessment?.assessmentStatus === "PASS" &&
    current?.status === "PENDING";
  const busy =
    command.isPending ||
    plan.isFetching ||
    proposal.isFetching ||
    decision.isFetching;
  const open = (action: DecisionCommand["action"]) => {
    if (
      !canDecide ||
      !proposal.data ||
      !current ||
      busy ||
      (action === "approve" && !approving) ||
      (action === "revoke" && executionStarted)
    )
      return;
    command.reset();
    setReason("");
    setConfirmation({
      action,
      proposalId: proposal.data.id,
      expectedDecisionVersion: current.decisionVersion,
      reason: "",
    });
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      !confirmation ||
      !canDecide ||
      command.isPending ||
      !event.currentTarget.reportValidity()
    )
      return;
    if (confirmation.action !== "approve" && !reason.trim()) return;
    command.submit({ ...confirmation, reason: reason.trim() });
  };
  const labels = {
    approve: text("Phê duyệt phương án", "Approve plan"),
    reject: text("Từ chối đề xuất", "Reject proposal"),
    revoke: text("Thu hồi phê duyệt", "Revoke approval"),
  };
  const context = new URLSearchParams(
    plan.data
      ? { order: plan.data.orderId, container: plan.data.containerId }
      : {},
  );
  const status =
    current?.status === "APPROVED"
      ? "COMPLIANT"
      : current?.status === "REJECTED" || current?.status === "REVOKED"
        ? "REJECTED"
        : "PENDING";
  const statusLabel =
    current?.status === "APPROVED"
      ? text("Đã phê duyệt", "Approved")
      : current?.status === "REJECTED"
        ? text("Đã từ chối", "Rejected")
        : current?.status === "REVOKED"
          ? text("Đã thu hồi", "Revoked")
          : text("Chờ quyết định", "Pending decision");
  const recheckButton = (
    <button
      type="button"
      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border py-2.5 text-xs font-semibold transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:min-h-12 border-ink-tertiary/25 bg-surface-base text-ink-secondary hover:bg-surface-raised hover:text-ink-primary px-4"
      disabled={busy}
      onClick={() => void refresh()}
    >
      <ArrowsClockwise
        size={16}
        aria-hidden="true"
        className={busy ? "motion-safe:animate-spin" : ""}
      />
      <span>{text("Kiểm tra lại đề xuất", "Recheck proposal")}</span>
    </button>
  );
  return (
    <div
      className={`text-ink-primary [container:workspace/inline-size] space-y-6${embedded ? "" : " pb-12"}`}
    >
      <div hidden={embedded}>
        <ExportPageHeader
          title={text("Chi tiết đề xuất phối trộn", "Blend proposal details")}
          eyebrow={text("ĐỀ XUẤT & QUYẾT ĐỊNH", "PROPOSAL & DECISION")}
          subtitle={text(
            "Đối chiếu đánh giá, quyết định hiện tại và khối lượng bảo lưu của đúng phiên bản đề xuất.",
            "Inspect the assessment, current decision and stock reservation for this proposal version.",
          )}
          actions={!embedded ? recheckButton : undefined}
        />

        <ExportWorkspaceNav view="plans" params={context} />
        <Link
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border py-2.5 text-xs font-semibold transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:min-h-12 border-ink-tertiary/25 bg-surface-base text-ink-secondary hover:bg-surface-raised hover:text-ink-primary px-4"
          to={`${exportPaths.plans}?${context}`}
        >
          <ArrowLeft size={15} aria-hidden="true" />
          {text("Về danh sách phương án", "Back to plans")}
        </Link>
      </div>
      {embedded &&
        (headerSlot ? (
          createPortal(recheckButton, headerSlot)
        ) : (
          <div className="flex justify-end">{recheckButton}</div>
        ))}
      <Feedback error={plan.error ?? proposal.error ?? decision.error} />
      {plan.isPending ? (
        <ExportEmpty
          pending
          title={text("Đang tải phương án…", "Loading plan…")}
        />
      ) : (
        plan.data && (
          <>
            <ExportSection
              title={`${text("Phương án", "Plan")} v${plan.data.versionNo}`}
              description={
                plan.data.targetProductIdentity
                  ? productIdentityLabel(plan.data.targetProductIdentity, text)
                  : undefined
              }
              actions={
                <Link
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border py-2.5 text-xs font-semibold transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:min-h-12 border-ink-tertiary/25 bg-surface-base text-ink-secondary hover:bg-surface-raised hover:text-ink-primary px-4"
                  to={`${blendPlanRequestPath(plan.data.orderId, plan.data.containerId)}?plan=${encodeURIComponent(planId)}`}
                >
                  {text("Mở phiên bản phương án", "Open plan version")}
                </Link>
              }
            >
              <p className="font-mono text-sm">
                {massLabel(plan.data.targetMassKg, locale)} kg
              </p>
              {!plan.data.hasProposal && (
                <ExportEmpty
                  title={text(
                    "Phiên bản chưa gửi đề xuất.",
                    "This version has no proposal.",
                  )}
                  description={text(
                    "Hoàn thành đánh giá và gửi đề xuất từ màn hình lập phương án.",
                    "Complete the assessment and submit it from the planning screen.",
                  )}
                />
              )}
              {proposal.data && (
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <StatusBadge
                    status={fresh ? "ACTIVE" : "STALE"}
                    label={
                      fresh
                        ? text("Dữ liệu hiện hành", "Current evidence")
                        : proposal.data.freshness === "NOT_RECHECKED"
                          ? text(
                              "Chưa kiểm tra lại dữ liệu",
                              "Evidence not rechecked",
                            )
                          : text(
                              "Cần kiểm tra lại dữ liệu",
                              "Evidence needs review",
                            )
                    }
                  />
                  <span className="text-ink-secondary">
                    {text("Đề xuất lúc", "Proposed at")}:{" "}
                    {new Date(proposal.data.proposedAt).toLocaleString(
                      text("vi-VN", "en-GB"),
                    )}
                  </span>
                </div>
              )}
              {proposal.data && !fresh && current?.status !== "APPROVED" && (
                <p className="text-xs text-accent-warning">
                  {proposal.data.freshness === "NOT_RECHECKED"
                    ? text(
                        "Đề xuất đã có quyết định. Điều kiện thực thi được kiểm tra lại tại bước xếp hàng.",
                        "This proposal has a recorded decision. Execution readiness is checked again during loading.",
                      )
                    : text(
                        "Chỉ phê duyệt sau khi nhu cầu, tồn kho và bằng chứng đã được kiểm tra còn hiệu lực.",
                        "Approval requires current demand, stock and evidence.",
                      )}{" "}
                  {proposal.data.freshnessReasons
                    .map((r) => freshnessReasonLabel(r, text))
                    .join(" · ")}
                </p>
              )}
            </ExportSection>
            {proposal.isPending && plan.data.hasProposal && (
              <ExportEmpty
                pending
                title={text("Đang tải đề xuất…", "Loading proposal…")}
              />
            )}
            {proposal.data && (
              <ExportSection
                title={text(
                  "Đánh giá và lô nguyên liệu",
                  "Assessment and source lots",
                )}
                description={
                  assessment
                    ? `${text("Kết quả đánh giá", "Assessment result")}: ${assessmentStatusLabel(assessment.assessmentStatus, text)}`
                    : text(
                        "Chưa có dữ liệu đánh giá có thể hiển thị.",
                        "No displayable assessment data.",
                      )
                }
              >
                {assessment &&
                  (assessment.selection?.mode ||
                    assessment.requiredRiceVarietyName ||
                    assessment.predictedOutputKg) && (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {assessment.selection?.mode && (
                        <span className="rounded-full border border-ink-tertiary/20 bg-surface-raised px-3 py-1 font-medium text-ink-secondary">
                          {text("Phương thức", "Method")}:{" "}
                          <strong className="text-ink-primary">
                            {selectionModeLabel(
                              assessment.selection.mode,
                              text,
                            )}
                          </strong>
                        </span>
                      )}
                      {assessment.requiredRiceVarietyName && (
                        <span className="rounded-full border border-accent-primary/30 bg-accent-primary/10 px-3 py-1 font-semibold text-accent-primary">
                          {text("Giống yêu cầu", "Required variety")}:{" "}
                          {assessment.requiredRiceVarietyName}
                        </span>
                      )}
                      {assessment.predictedOutputKg && (
                        <span className="rounded-full border border-ink-tertiary/20 bg-surface-raised px-3 py-1 font-mono text-ink-secondary">
                          {text("Đầu ra dự kiến", "Predicted output")}:{" "}
                          <strong className="text-ink-primary">
                            {massLabel(assessment.predictedOutputKg, locale)} kg
                          </strong>
                        </span>
                      )}
                    </div>
                  )}
                {assessment?.selection?.allocations.length ? (
                  <ExportTable
                    caption={text(
                      "Phân bổ nguyên liệu đề xuất",
                      "Proposed source allocations",
                    )}
                    columns={[
                      text("Lô nguyên liệu", "Source lot"),
                      text("Vị trí", "Location"),
                      text("Khối lượng (kg)", "Mass (kg)"),
                    ]}
                  >
                    {assessment.selection.allocations.map((line, index) => (
                      <tr key={`${line.lotId}-${line.locationId}-${index}`}>
                        <th scope="row" className="font-mono">
                          {line.lotCode ?? line.lotId}
                        </th>
                        <td className="break-words">
                          {line.locationName ?? line.locationId ?? "—"}
                        </td>
                        <td className="font-mono">
                          {massLabel(line.quantityKg, locale)}
                        </td>
                      </tr>
                    ))}
                  </ExportTable>
                ) : (
                  <p className="text-xs text-ink-secondary">
                    {text(
                      "Không có dòng phân bổ trong snapshot đề xuất.",
                      "No allocation lines in the proposal snapshot.",
                    )}
                  </p>
                )}
                {assessment?.assessmentFindings?.length ? (
                  <div className="space-y-2">
                    <h3
                      id={findingsId}
                      className="text-xs font-semibold uppercase tracking-wider text-ink-secondary"
                    >
                      {text(
                        "Kết quả kiểm tra tiêu chuẩn",
                        "Compliance and quality checks",
                      )}{" "}
                      ({assessment.assessmentFindings.length})
                    </h3>
                    <div
                      role="region"
                      aria-labelledby={findingsId}
                      tabIndex={0}
                      className="max-h-80 overflow-y-auto overscroll-contain rounded-2xl border border-ink-tertiary/20 bg-surface-base p-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40 dark:bg-surface-raised/20"
                    >
                      <ul className="space-y-2 text-xs">
                        {assessment.assessmentFindings.map((finding, index) => {
                          const hint = blendFindingHint(
                            finding.code,
                            finding.status,
                            text,
                          );
                          return (
                            <li
                              key={`${finding.code}-${finding.reference ?? index}`}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink-tertiary/15 bg-surface-raised/30 p-3"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-ink-primary">
                                    {formatFindingTitle(finding, text, {
                                      substances: substanceMap,
                                      attributes: attributeMap,
                                    })}
                                  </span>
                                  <StatusBadge
                                    status={findingBadgeStatus(finding.status)}
                                    label={assessmentStatusLabel(
                                      finding.status,
                                      text,
                                    )}
                                    size="sm"
                                  />
                                </div>
                                {hint && (
                                  <p className="text-[11px] text-ink-secondary">
                                    {hint}
                                  </p>
                                )}
                              </div>
                              <span className="font-mono text-ink-primary">
                                {formatFindingActual(finding.actual)} /{" "}
                                {formatFindingLimit(
                                  finding.code,
                                  finding.limit,
                                )}{" "}
                                {finding.unit ?? ""}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </div>
                ) : null}
                {assessment?.evidence?.residueBounds?.length ? (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                      {text(
                        "Chi tiết kết quả dư lượng theo hoạt chất",
                        "Detailed residue results by active substance",
                      )}
                    </h3>
                    <ExportTable
                      caption={text(
                        "Kết quả dư lượng theo hoạt chất",
                        "Residue results by active substance",
                      )}
                      columns={[
                        text("Hoạt chất", "Active substance"),
                        text("Cận dư lượng ước tính", "Estimated residue"),
                        text("Ngưỡng MRL thị trường", "Market MRL"),
                        text("Hồ sơ & công đoạn", "Profile & stage"),
                        text("Trạng thái", "Status"),
                      ]}
                    >
                      {assessment.evidence.residueBounds.map((bound, index) => {
                        const substance = substanceMap[bound.substanceId];
                        const mrlLimit =
                          assessment.evidence?.applicableMrl?.limits?.find(
                            (l) => l.substanceId === bound.substanceId,
                          );
                        const marginRaw =
                          assessment.evidence?.assessmentPolicy
                            ?.mrlMarginFraction;
                        const effectiveLimit = (() => {
                          if (
                            !mrlLimit ||
                            marginRaw === null ||
                            marginRaw === undefined
                          )
                            return null;
                          try {
                            return new Decimal(mrlLimit.limitValue)
                              .times(new Decimal(1).minus(marginRaw))
                              .toFixed();
                          } catch {
                            return null;
                          }
                        })();
                        const labProv = bound.provenance?.[0];
                        return (
                          <tr key={`${bound.substanceId}-${index}`}>
                            <th
                              scope="row"
                              className="font-semibold text-ink-primary"
                            >
                              {formatCatalogDisplay(
                                substance?.name,
                                substance?.code,
                                bound.substanceId,
                              )}
                            </th>
                            <td className="font-mono">
                              <div>
                                {formatResidueBound(
                                  bound.lower,
                                  bound.upper,
                                  bound.unit,
                                )}
                              </div>
                              {labProv?.originalNumericValue && (
                                <div className="text-[11px] text-ink-secondary">
                                  {text("Lab gốc", "Lab result")}:{" "}
                                  {trimDecimalText(
                                    labProv.originalNumericValue,
                                  )}
                                  {labProv.originalAbsoluteUncertainty
                                    ? ` ± ${trimDecimalText(labProv.originalAbsoluteUncertainty)}`
                                    : ""}{" "}
                                  {labProv.originalUnit ?? bound.unit ?? ""}
                                </div>
                              )}
                            </td>
                            <td className="font-mono">
                              {mrlLimit ? (
                                <div>
                                  <div>
                                    {trimDecimalText(mrlLimit.limitValue)}{" "}
                                    {mrlLimit.unit ?? bound.unit ?? ""}
                                  </div>
                                  {effectiveLimit && (
                                    <div className="text-[11px] text-ink-secondary">
                                      {text("Sau biên an toàn", "With margin")}:{" "}
                                      ≤ {trimDecimalText(effectiveLimit)}{" "}
                                      {mrlLimit.unit ?? bound.unit ?? ""}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                "—"
                              )}
                            </td>
                            <td className="text-ink-secondary">
                              <div>{bound.profileCode ?? "—"}</div>
                              {bound.productStage && (
                                <div className="text-[11px]">
                                  {productIdentityLabel(
                                    bound.productStage,
                                    text,
                                  )}
                                </div>
                              )}
                            </td>
                            <td>
                              <StatusBadge
                                status={findingBadgeStatus(bound.status)}
                                label={assessmentStatusLabel(
                                  bound.status,
                                  text,
                                )}
                                size="sm"
                              />
                              {bound.reasons?.length ? (
                                <p className="mt-1 text-[11px] text-ink-secondary">
                                  {bound.reasons
                                    .map((r) => blendCodeLabel(r, text))
                                    .join(" · ")}
                                </p>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}
                    </ExportTable>
                  </div>
                ) : null}
                {/* {assessment?.varietyExclusions?.length ? (
                  <details className="rounded-xl border border-functional-stale-border bg-functional-stale-bg/30 p-3 text-xs">
                    <summary className="cursor-pointer font-semibold text-ink-primary">
                      {text(
                        `Lô tồn kho bị loại theo điều kiện giống lúa (${assessment.varietyExclusions.length})`,
                        `Lots excluded by rice variety eligibility (${assessment.varietyExclusions.length})`,
                      )}
                    </summary>
                    <ul className="mt-2 list-disc space-y-1 ps-5 text-[11px] text-ink-secondary">
                      {assessment.varietyExclusions.map((ex, idx) => (
                        <li key={`${ex.lotId}-${idx}`}>
                          <span className="font-mono font-semibold text-ink-primary">
                            {ex.lotCode}
                          </span>{" "}
                          ·{" "}
                          {ex.riceVariety ??
                            varietyStatusLabel(ex.varietyStatus, text)}{" "}
                          · {blendCodeLabel(ex.code, text)}
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null} */}
              </ExportSection>
            )}
            {current && (
              <>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <ExportStat
                    label={text("Đã bảo lưu (kg)", "Reserved (kg)")}
                    value={massLabel(current.reservation.reservedKg, locale)}
                    icon={<ShieldCheck size={20} />}
                  />
                  <ExportStat
                    label={text("Còn bảo lưu (kg)", "Remaining reserve (kg)")}
                    value={massLabel(current.reservation.remainingKg, locale)}
                    icon={<Package size={20} />}
                    accent
                  />
                  <ExportStat
                    label={text("Đã sử dụng (kg)", "Consumed (kg)")}
                    value={massLabel(current.reservation.consumedKg, locale)}
                    icon={<Scales size={20} />}
                  />
                  <ExportStat
                    label={text("Đã giải phóng (kg)", "Released (kg)")}
                    value={massLabel(current.reservation.releasedKg, locale)}
                    icon={<XCircle size={20} />}
                  />
                </div>
                <ExportSection
                  title={text("Quyết định hiện tại", "Current decision")}
                  actions={<StatusBadge status={status} label={statusLabel} />}
                >
                  <dl className="grid gap-4 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="text-ink-secondary">
                        {text("Phiên bản quyết định", "Decision version")}
                      </dt>
                      <dd className="mt-1 font-mono">
                        v{current.decisionVersion}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-secondary">
                        {text("Bảo lưu", "Reservation")}
                      </dt>
                      <dd className="mt-1 font-medium">
                        {reservationStatusLabel(
                          current.reservation.status,
                          text,
                        )}
                      </dd>
                    </div>
                    {current.recordedAt && (
                      <div>
                        <dt className="text-ink-secondary">
                          {text("Thời điểm ghi nhận", "Recorded at")}
                        </dt>
                        <dd className="mt-1">
                          {new Date(current.recordedAt).toLocaleString(
                            text("vi-VN", "en-GB"),
                          )}
                        </dd>
                      </div>
                    )}
                    {current.reason && (
                      <div>
                        <dt className="text-ink-secondary">
                          {text("Lý do", "Reason")}
                        </dt>
                        <dd className="mt-1 whitespace-pre-wrap break-words">
                          {current.reason}
                        </dd>
                      </div>
                    )}
                  </dl>
                  {current.reservation.lines.length > 0 && (
                    <ExportTable
                      caption={text(
                        "Chi tiết bảo lưu theo lô",
                        "Reservation by lot",
                      )}
                      columns={[
                        text("Lô", "Lot"),
                        text("Vị trí", "Location"),
                        text("Đã bảo lưu (kg)", "Reserved (kg)"),
                        text("Đã sử dụng (kg)", "Consumed (kg)"),
                        text("Đã giải phóng (kg)", "Released (kg)"),
                        text("Còn bảo lưu (kg)", "Remaining (kg)"),
                      ]}
                    >
                      {current.reservation.lines.map((line, index) => {
                        const lotInfo = allocationByLot.lots.get(line.lotId);
                        const locLabel =
                          line.locationName ??
                          lotInfo?.locationName ??
                          (line.locationId
                            ? allocationByLot.locations.get(line.locationId)
                            : undefined) ??
                          line.locationId ??
                          "—";
                        return (
                          <tr key={`${line.lotId}-${line.locationId}-${index}`}>
                            <th scope="row" className="break-all font-mono">
                              {lotInfo?.lotCode ?? line.lotId}
                            </th>
                            <td className="break-words">{locLabel}</td>
                            <td className="font-mono">
                              {massLabel(line.reservedKg, locale)}
                            </td>
                            <td className="font-mono">
                              {massLabel(line.consumedKg, locale)}
                            </td>
                            <td className="font-mono">
                              {massLabel(line.releasedKg, locale)}
                            </td>
                            <td className="font-mono">
                              {massLabel(line.remainingKg, locale)}
                            </td>
                          </tr>
                        );
                      })}
                    </ExportTable>
                  )}
                  {canDecide && (
                    <div className="flex flex-wrap gap-2 border-t border-ink-tertiary/15 pt-4">
                      {current.status === "PENDING" && (
                        <>
                          <button
                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border py-2.5 text-xs font-semibold transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:min-h-12 border-accent-primary bg-accent-primary px-4 text-ink-inverse hover:bg-accent-primary-dim"
                            disabled={busy || !approving}
                            onClick={() => open("approve")}
                          >
                            <CheckCircle size={16} aria-hidden="true" />
                            {labels.approve}
                          </button>
                          <button
                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border py-2.5 text-xs font-semibold transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:min-h-12 border-ink-tertiary/25 bg-surface-base text-ink-secondary hover:bg-surface-raised hover:text-ink-primary px-4"
                            disabled={busy}
                            onClick={() => open("reject")}
                          >
                            {labels.reject}
                          </button>
                        </>
                      )}
                      {current.activeApproval && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border py-2.5 text-xs font-semibold transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:min-h-12 border-ink-tertiary/25 bg-surface-base text-ink-secondary hover:bg-surface-raised hover:text-ink-primary px-4"
                            disabled={busy || executionStarted}
                            onClick={() => open("revoke")}
                          >
                            {labels.revoke}
                          </button>
                          {executionStarted && (
                            <span className="text-xs text-ink-secondary">
                              {text(
                                "Container đã bắt đầu thực thi — không thể thu hồi phê duyệt.",
                                "Container execution has started — approval cannot be revoked.",
                              )}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </ExportSection>
              </>
            )}
            <BlendPlanHistory planId={plan.data.id} />
          </>
        )
      )}
      {command.hasPendingRecovery && !confirmation && (
        <ContainerCommandFeedback
          error={command.error}
          uncertain={command.uncertain}
          retry={command.retry}
          success={command.isSuccess}
          isPending={command.isPending}
          restoredPending={command.restoredPending}
          discardPending={command.discardPending}
        />
      )}
      <Modal
        isOpen={confirmation !== null}
        className="rounded-2xl shadow-xl overflow-hidden"
        closeOnBackdrop={!command.isPending}
        onClose={() => {
          if (!command.isPending) setConfirmation(null);
        }}
        ariaLabel={confirmation ? labels[confirmation.action] : undefined}
      >
        {confirmation && (
          <form
            onSubmit={submit}
            className="text-ink-primary [container:workspace/inline-size] w-[calc(100vw-2rem)] max-w-lg space-y-4 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-6 dark:bg-surface-raised"
          >
            <h2 className="font-display text-lg font-bold">
              {labels[confirmation.action]}
            </h2>
            <p className="text-xs text-ink-secondary">
              {text(
                "Quyết định áp dụng cho phiên bản đang xem và có thể thay đổi bảo lưu tồn kho.",
                "This decision applies to the displayed version and may change stock reservations.",
              )}
            </p>
            {confirmation.action !== "approve" && (
              <label className="block space-y-1.5 text-xs font-semibold text-ink-secondary">
                <span>{text("Lý do", "Reason")}</span>
                <textarea
                  className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-raised px-3 py-2.5 text-xs font-normal text-ink-primary focus:border-accent-primary focus:outline-none dark:bg-surface-base"
                  required
                  maxLength={1000}
                  rows={3}
                  placeholder={text(
                    "Nhập lý do từ chối hoặc thu hồi...",
                    "Enter rejection or revocation reason...",
                  )}
                  value={reason}
                  disabled={command.isPending}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
            )}
            <ContainerCommandFeedback
              error={command.error}
              uncertain={command.uncertain}
              retry={command.retry}
              success={command.isSuccess}
              isPending={command.isPending}
              restoredPending={command.restoredPending}
              discardPending={command.discardPending}
            />
            {command.isError && (
              <button
                type="button"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border py-2.5 text-xs font-semibold transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:min-h-12 border-ink-tertiary/25 bg-surface-base text-ink-secondary hover:bg-surface-raised hover:text-ink-primary px-4"
                onClick={() => {
                  setConfirmation(null);
                  void refresh();
                }}
              >
                {text("Tải lại quyết định mới nhất", "Reload latest decision")}
              </button>
            )}
            <div className="flex justify-end gap-2">
              <button
                autoFocus
                type="button"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border py-2.5 text-xs font-semibold transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:min-h-12 border-ink-tertiary/25 bg-surface-base text-ink-secondary hover:bg-surface-raised hover:text-ink-primary px-4"
                disabled={command.isPending}
                onClick={() => setConfirmation(null)}
              >
                {text("Quay lại", "Back")}
              </button>
              <button
                type="submit"
                className={
                  confirmation.action === "approve"
                    ? "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border py-2.5 text-xs font-semibold transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:min-h-12 border-accent-primary bg-accent-primary px-4 text-ink-inverse hover:bg-accent-primary-dim"
                    : "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border py-2.5 text-xs font-semibold transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:min-h-12 border-accent-danger bg-accent-danger px-4 text-white hover:opacity-90 dark:text-ink-inverse"
                }
                disabled={
                  command.isPending ||
                  (confirmation.action !== "approve" && !reason.trim())
                }
              >
                {command.isPending
                  ? text("Đang ghi nhận…", "Recording…")
                  : labels[confirmation.action]}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
