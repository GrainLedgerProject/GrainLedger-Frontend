import type { ContainerReadiness as Readiness } from "@/api/containerExecution";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { CheckCircle, ShieldCheck, WarningCircle } from "@phosphor-icons/react";
import { containerReadinessLabel } from "../model/blendCodeLabels";

export function ContainerReadiness({ readiness }: { readiness: Readiness }) {
  const text = useWorkflowText();
  const isPass = readiness.assessmentStatus === "PASS";

  return (
    <section
      aria-label={text(
        "Kiểm tra điều kiện hiện tại",
        "Current readiness checks",
      )}
      className="rounded-2xl border border-ink-tertiary/20 bg-surface-base dark:bg-surface-raised p-5 shadow-xs space-y-4"
    >
      <div className="flex items-center gap-2.5 border-b border-ink-tertiary/15 pb-3">
        <ShieldCheck size={20} className="text-accent-primary" />
        <h2 className="font-display text-sm font-bold text-ink-primary">
          {text("Kiểm tra điều kiện hiện tại", "Current readiness checks")}
        </h2>
      </div>

      <div
        role="status"
        className={`p-3.5 rounded-xl border flex items-center gap-2.5 text-xs ${
          isPass
            ? "border-functional-balanced-border/40 bg-functional-balanced-bg text-accent-primary"
            : "border-functional-stale-border bg-functional-stale-bg/40 text-ink-primary"
        }`}
      >
        {isPass ? (
          <CheckCircle size={18} weight="fill" className="shrink-0" />
        ) : (
          <WarningCircle
            size={20}
            weight="fill"
            className="text-accent-warning shrink-0"
          />
        )}
        <span className="font-medium">
          {isPass
            ? text(
                "Đủ điều kiện ở thời điểm kiểm tra",
                "Checks passed at the recorded time",
              )
            : text(
                "Cần xử lý trước khi tiếp tục",
                "Resolve the following before continuing",
              )}{" "}
          · {new Date(readiness.checkedAt).toLocaleString()}
        </span>
      </div>

      {readiness.findings.length > 0 && (
        <ul className="space-y-1.5 pt-1">
          {readiness.findings.map((code, i) => (
            <li
              key={i}
              className="p-2.5 rounded-lg bg-surface-raised/40 dark:bg-surface-overlay/20 border border-ink-tertiary/15 text-xs text-ink-secondary flex items-center gap-2"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-accent-warning shrink-0" />
              <span>{containerReadinessLabel(code, text)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
