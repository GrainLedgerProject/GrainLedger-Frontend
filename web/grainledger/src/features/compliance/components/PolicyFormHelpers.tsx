import { WarningCircle } from "@phosphor-icons/react";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { type ReviewEnvelopeInput } from "../model/residuePolicies";

export const policyPanelClass =
  "rounded-2xl border border-ink-tertiary/20 bg-surface-base dark:bg-surface-raised shadow-xs";
export const policyFieldClass =
  "mt-1 block w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary placeholder:text-ink-tertiary dark:bg-surface-raised disabled:opacity-60";
export const policyButtonClass =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border border-ink-tertiary/25 bg-surface-base px-3.5 py-1.5 text-xs font-semibold text-ink-primary transition-colors hover:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-50 dark:bg-surface-raised dark:hover:bg-surface-overlay";
export const policyPrimaryButtonClass =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full bg-accent-primary px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-accent-primary-dim disabled:cursor-not-allowed disabled:opacity-50";

export function DisabledReasons({
  reasons,
  id,
}: {
  reasons: string[];
  id?: string;
}) {
  if (!reasons.length) return null;
  return (
    <div
      id={id}
      role="status"
      aria-live="polite"
      className="flex items-start gap-2 rounded-xl border border-ink-tertiary/20 bg-surface-raised/60 px-3 py-2 text-[11px] text-ink-secondary dark:bg-surface-overlay/30"
    >
      <WarningCircle
        size={14}
        weight="fill"
        aria-hidden="true"
        className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400"
      />
      <ul className="space-y-0.5">
        {reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
    </div>
  );
}

export function ReviewEnvelopeFields({
  value,
  onChange,
  disabled = false,
  idPrefix,
  legend,
  formal = true,
  note,
  onNoteChange,
}: {
  value: ReviewEnvelopeInput;
  onChange: (next: ReviewEnvelopeInput) => void;
  disabled?: boolean;
  idPrefix: string;
  legend: string;
  formal?: boolean;
  note?: string;
  onNoteChange?: (next: string) => void;
}) {
  const text = useWorkflowText();
  const patch = (partial: Partial<ReviewEnvelopeInput>) =>
    onChange({ ...value, ...partial });

  return (
    <fieldset
      disabled={disabled}
      className="grid gap-3 rounded-xl border border-ink-tertiary/15 bg-surface-raised/35 p-4 sm:grid-cols-2 dark:bg-surface-overlay/20"
    >
      <legend className="px-1 text-xs font-bold text-ink-primary">
        {legend}
      </legend>
      <label htmlFor={`${idPrefix}-from`} className="block text-xs font-semibold text-ink-secondary">
        <span>
          {text("Hiệu lực từ", "Effective from")}{" "}
          <span className="text-accent-danger">*</span>
        </span>
        <input
          id={`${idPrefix}-from`}
          type="datetime-local"
          required
          className={policyFieldClass}
          value={value.effectiveFrom}
          onChange={(e) => patch({ effectiveFrom: e.target.value })}
        />
      </label>
      <label htmlFor={`${idPrefix}-to`} className="block text-xs font-semibold text-ink-secondary">
        <span>{text("Hiệu lực đến (tùy chọn)", "Effective until (optional)")}</span>
        <input
          id={`${idPrefix}-to`}
          type="datetime-local"
          className={policyFieldClass}
          value={value.effectiveTo}
          onChange={(e) => patch({ effectiveTo: e.target.value })}
        />
      </label>

      <label
        htmlFor={`${idPrefix}-evidence`}
        className={`block text-xs font-semibold text-ink-secondary ${formal ? "sm:col-span-2" : ""}`}
      >
        <span>
          {text("Tài liệu / tham chiếu bằng chứng", "Evidence reference")}{" "}
          {formal && <span className="text-accent-danger">*</span>}
        </span>
        <input
          id={`${idPrefix}-evidence`}
          maxLength={4000}
          required={formal}
          className={policyFieldClass}
          value={value.evidenceRef}
          onChange={(e) => patch({ evidenceRef: e.target.value })}
          placeholder={text("VD: QĐ-QA/2026/014 hoặc nghiên cứu EFSA...", "e.g., QA-REF/2026/014 or EFSA study...")}
        />
      </label>

      {!formal && onNoteChange && (
        <label htmlFor={`${idPrefix}-note`} className="block text-xs font-semibold text-ink-secondary">
          <span>{text("Ghi chú (tùy chọn)", "Note (optional)")}</span>
          <input
            id={`${idPrefix}-note`}
            maxLength={4000}
            className={policyFieldClass}
            value={note ?? ""}
            onChange={(e) => onNoteChange(e.target.value)}
          />
        </label>
      )}

      {formal && (
        <>
          <label htmlFor={`${idPrefix}-applicability`} className="block text-xs font-semibold text-ink-secondary sm:col-span-2">
            <span>
              {text("Tuyên bố phạm vi áp dụng", "Applicability statement")}{" "}
              <span className="text-accent-danger">*</span>
            </span>
            <textarea
              id={`${idPrefix}-applicability`}
              rows={2}
              maxLength={4000}
              required
              className={policyFieldClass}
              value={value.applicabilityStatement}
              onChange={(e) => patch({ applicabilityStatement: e.target.value })}
            />
          </label>
          <label htmlFor={`${idPrefix}-reviewer`} className="block text-xs font-semibold text-ink-secondary">
            <span>
              {text("Người rà soát", "Reviewed by")}{" "}
              <span className="text-accent-danger">*</span>
            </span>
            <input
              id={`${idPrefix}-reviewer`}
              maxLength={4000}
              required
              className={policyFieldClass}
              value={value.reviewedBy}
              onChange={(e) => patch({ reviewedBy: e.target.value })}
            />
          </label>
          <label htmlFor={`${idPrefix}-authority`} className="block text-xs font-semibold text-ink-secondary">
            <span>
              {text("Thẩm quyền rà soát", "Review authority")}{" "}
              <span className="text-accent-danger">*</span>
            </span>
            <input
              id={`${idPrefix}-authority`}
              maxLength={4000}
              required
              className={policyFieldClass}
              value={value.reviewAuthority}
              onChange={(e) => patch({ reviewAuthority: e.target.value })}
            />
          </label>
          <label htmlFor={`${idPrefix}-reviewed-at`} className="block text-xs font-semibold text-ink-secondary sm:col-span-2">
            <span>
              {text("Thời điểm hoàn tất rà soát", "Reviewed at")}{" "}
              <span className="text-accent-danger">*</span>
            </span>
            <input
              id={`${idPrefix}-reviewed-at`}
              type="datetime-local"
              required
              className={policyFieldClass}
              value={value.reviewedAt}
              onChange={(e) => patch({ reviewedAt: e.target.value })}
            />
          </label>
        </>
      )}
    </fieldset>
  );
}
