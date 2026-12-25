import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/app/store/authStore";
import { ClockCounterClockwise } from "@phosphor-icons/react";
import { planningEndpoints } from "@/api/planning";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";

const EVENT_LABELS: Record<string, { vi: string; en: string }> = {
  DRAFT_CREATED: { vi: "Tạo bản nháp phương án", en: "Plan draft created" },
  DRAFT_CANCELLED: { vi: "Hủy bản nháp phương án", en: "Plan draft cancelled" },
  PROPOSED: { vi: "Gửi đề xuất phối trộn", en: "Plan proposed" },
  APPROVED: { vi: "Phê duyệt phương án", en: "Plan approved" },
  REJECTED: { vi: "Từ chối phương án", en: "Plan rejected" },
  REVOKED: { vi: "Thu hồi phê duyệt", en: "Approval revoked" },
};

export function BlendPlanHistory({ planId }: { planId: string }) {
  const { i18n } = useTranslation();
  const text = useWorkflowText();
  const userKey = useAuthStore((s) => s.user?.id ?? "anon");
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);

  const history = useQuery({
    queryKey: ["blend-plan-history", userKey, planId, page],
    queryFn: () => planningEndpoints.getHistory(planId, { page, pageSize: 20 }),
    enabled: open && Boolean(planId),
  });

  const date = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="space-y-3 rounded-xl border border-ink-tertiary/15 bg-surface-raised/30 p-4 text-xs dark:bg-surface-overlay/20"
    >
      <summary className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink-primary">
        <ClockCounterClockwise
          size={16}
          className="text-accent-primary"
          aria-hidden="true"
        />
        <span>{text("Lịch sử phương án phối trộn", "Blend plan history")}</span>
      </summary>
      {open && (
        <div className="space-y-3 border-t border-ink-tertiary/15 pt-3">
          <Feedback error={history.error} pending={history.isPending} />
          {history.data?.items.length === 0 && (
            <p className="text-ink-secondary">
              {text("Chưa có sự kiện nào được ghi nhận.", "No plan events recorded.")}
            </p>
          )}
          <ol className="divide-y divide-ink-tertiary/15">
            {history.data?.items.map((event, index) => {
              const normalized = event.action
                .trim()
                .toUpperCase()
                .replace(/-/g, "_");
              const mapped = EVENT_LABELS[normalized];
              const label = mapped ? text(mapped.vi, mapped.en) : event.action;
              return (
                <li
                  key={`${event.recordedAt}:${index}`}
                  className="space-y-1 py-2.5"
                >
                  <p className="font-semibold text-ink-primary">{label}</p>
                  <p className="text-[11px] text-ink-secondary">
                    {event.actorName || text("Hệ thống", "System")} ·{" "}
                    <time dateTime={event.recordedAt}>
                      {date.format(new Date(event.recordedAt))}
                    </time>
                  </p>
                </li>
              );
            })}
          </ol>
          {(page > 1 || history.data?.hasMore) && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={page === 1 || history.isFetching}
                onClick={() => setPage(page - 1)}
                className="inline-flex min-h-9 items-center justify-center rounded-full border border-ink-tertiary/25 bg-surface-base px-3.5 py-1.5 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-50 dark:bg-surface-raised"
              >
                {text("Trang trước", "Previous")}
              </button>
              <button
                type="button"
                disabled={!history.data?.hasMore || history.isFetching}
                onClick={() => setPage(page + 1)}
                className="inline-flex min-h-9 items-center justify-center rounded-full border border-ink-tertiary/25 bg-surface-base px-3.5 py-1.5 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-50 dark:bg-surface-raised"
              >
                {text("Trang sau", "Next")}
              </button>
            </div>
          )}
        </div>
      )}
    </details>
  );
}
