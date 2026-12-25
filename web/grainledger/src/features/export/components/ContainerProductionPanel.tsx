import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/app/store/authStore";
import {
  containerExecutionEndpoints,
  type ContainerExecution,
} from "@/api/containerExecution";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { useContainerCommand } from "../hooks/useContainerCommand";
import { ContainerCommandFeedback } from "./ContainerCommandFeedback";
import { Factory, PaperPlaneTilt } from "@phosphor-icons/react";
import { productionStateLabel } from "../model/blendCodeLabels";
import { massLabel } from "../model/exportPresentation";

export function ContainerProductionPanel({
  container: c,
  canWrite,
  canReview = false,
  saved,
}: {
  container: ContainerExecution;
  canWrite: boolean;
  canReview?: boolean;
  saved: () => Promise<void>;
}) {
  const text = useWorkflowText();
  const locale = text("vi", "en");
  const userKey = useAuthStore((s) => s.user?.id ?? "anon");
  const [reason, setReason] = useState("");
  const production = useQuery({
    queryKey: ["container-production", userKey, c.id],
    queryFn: () => containerExecutionEndpoints.getProduction(c.id),
    staleTime: 0,
  });

  const command = useContainerCommand<{
    version: number;
    action: "request";
    proposalId: string;
  } | {
    version: number;
    action: "approve" | "reject";
    reason: string;
  }>((operationId, input) => {
    if (input.action === "request") {
      return containerExecutionEndpoints.requestProduction(c.id, { operationId, version: input.version, proposalId: input.proposalId });
    }
    const body = { operationId, version: input.version, reason: input.reason };
    return input.action === "approve"
      ? containerExecutionEndpoints.approveProduction(c.id, body)
      : containerExecutionEndpoints.rejectProduction(c.id, body);
  }, async () => {
    setReason("");
    await saved();
  }, { persistKey: `container:${c.id}:production` });
  const reviewable = canReview && production.data && ["PRODUCED", "APPROVED", "REJECTED"].includes(production.data.state)
    && Boolean(production.data.outputId) && c.status !== "CLOSED" && !c.holds.length;
  function review(action: "approve" | "reject") {
    if (production.data && reason.trim()) command.submit({ action, version: production.data.version, reason: reason.trim() });
  }

  return (
    <section
      aria-label={text(
        "Bàn giao phối trộn cho nhà máy",
        "Blend production handoff",
      )}
      className="rounded-2xl border border-ink-tertiary/20 bg-surface-base dark:bg-surface-raised p-5 shadow-xs space-y-4"
    >
      <div className="flex items-center gap-2.5 border-b border-ink-tertiary/15 pb-3">
        <Factory size={20} className="text-accent-primary" />
        <h2 className="font-display text-sm font-bold text-ink-primary">
          {text("Bàn giao phối trộn cho nhà máy", "Blend production handoff")}
        </h2>
      </div>

      <Feedback pending={production.isPending} error={production.error} />

      {production.data && (
        <div className="p-3.5 rounded-xl bg-surface-raised/40 dark:bg-surface-overlay/20 border border-ink-tertiary/15 text-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium text-ink-primary flex flex-wrap items-center gap-2">
              <span>
                {text("Trạng thái sản xuất", "Production state")}:
              </span>
              <span className="font-semibold text-accent-primary">
                {productionStateLabel(production.data.state, text)}
              </span>
              {production.data.outputCode && (
                <span className="font-mono text-ink-secondary">
                  · {production.data.outputCode}
                </span>
              )}
            </p>
            {production.data.operationId && (
              <span className="font-mono text-[11px] text-ink-secondary">
                {text("Mã công đoạn", "Operation")}:{" "}
                <strong className="text-ink-primary">{production.data.operationId}</strong>
              </span>
            )}
          </div>

          {(production.data.targetKg || production.data.plannedKg || production.data.remainingProductionKg) && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(production.data.targetKg || production.data.plannedKg) && (
                <div className="rounded-lg border border-ink-tertiary/15 bg-surface-base px-2.5 py-1.5">
                  <span className="block text-[11px] text-ink-tertiary">
                    {text("Khối lượng đầu ra mục tiêu", "Target output")}
                  </span>
                  <span className="font-mono font-bold text-ink-primary">
                    {massLabel(
                      production.data.targetKg ?? production.data.plannedKg,
                      locale,
                    )}{" "}
                    kg
                  </span>
                </div>
              )}
              {production.data.remainingProductionKg && (
                <div className="rounded-lg border border-ink-tertiary/15 bg-surface-base px-2.5 py-1.5">
                  <span className="block text-[11px] text-ink-tertiary">
                    {text("Khối lượng còn cần sản xuất", "Remaining to produce")}
                  </span>
                  <span className="font-mono font-bold text-ink-primary">
                    {massLabel(production.data.remainingProductionKg, locale)} kg
                  </span>
                </div>
              )}
            </div>
          )}

          {production.data.inputs && production.data.inputs.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                {text("Các dòng lô đầu vào đã duyệt", "Approved input lines")} ({production.data.inputs.length})
              </p>
              <ul className="divide-y divide-ink-tertiary/10 rounded-lg border border-ink-tertiary/15 bg-surface-base">
                {production.data.inputs.map((inp, idx) => (
                  <li
                    key={`${inp.lotId}:${inp.locationId}:${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                  >
                    <span className="font-mono font-semibold text-ink-primary">
                      {inp.lotCode || inp.lotId}
                    </span>
                    <span className="font-mono text-ink-secondary">
                      {massLabel(inp.approvedKg ?? inp.quantityKg, locale)} kg
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <p className="text-xs text-ink-secondary">
        {text(
          "Nhân viên vận hành ghi nhận mẻ thực tế, sau đó quản lý duyệt đầu ra trước khi Export xếp hàng.",
          "The operator records the actual batch, then a manager reviews its output before Export loads it.",
        )}
      </p>

      {canWrite &&
        ["NOT_REQUESTED", "APPROVAL_CHANGED"].includes(
          production.data?.state ?? "",
        ) &&
        (c.status === "PLANNED" || c.status === "LOADING") &&
        c.approval &&
        c.holds.length === 0 && (
          <div className="flex justify-end pt-1">
            <button
              type="button"
              disabled={
                command.isPending || command.uncertain || production.isFetching
              }
              onClick={() =>
                command.submit({
                  action: "request",
                  version: c.version,
                  proposalId: c.approval!.proposalId,
                })
              }
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-accent-primary hover:bg-accent-primary/90 text-white text-xs font-semibold shadow-xs transition-all disabled:opacity-50"
            >
              <PaperPlaneTilt size={16} />
              <span>
                {text("Gửi yêu cầu sản xuất", "Request production")}
              </span>
            </button>
          </div>
        )}

      {reviewable && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            review("approve");
          }}
          className="space-y-3 border-t border-ink-tertiary/15 pt-4"
        >
          <fieldset
            disabled={command.isPending || command.uncertain || production.isFetching}
            className="space-y-3"
          >
            <label className="block space-y-1.5 text-xs font-semibold text-ink-secondary">
              <span>
                {text(
                  "Lý do duyệt đầu ra thực tế",
                  "Actual output review reason",
                )}{" "}
                *
              </span>
              <textarea
                className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs font-normal text-ink-primary dark:bg-surface-raised"
                rows={3}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={1000}
                required
                placeholder={text(
                  "Nhập nhận xét kiểm tra chất lượng / lý do duyệt hoặc từ chối...",
                  "Enter review notes or approval/rejection reason...",
                )}
              />
            </label>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={!reason.trim()}
                onClick={() => review("reject")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-functional-rejected-border bg-functional-rejected-bg px-4 py-2 text-xs font-semibold text-accent-danger transition-colors hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {text("Từ chối đầu ra", "Reject output")}
              </button>
              <button
                type="submit"
                disabled={!reason.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-accent-primary px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-accent-primary-dim disabled:cursor-not-allowed disabled:opacity-50 dark:text-ink-inverse"
              >
                {text("Duyệt đầu ra", "Approve output")}
              </button>
            </div>
          </fieldset>
        </form>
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
    </section>
  );
}
