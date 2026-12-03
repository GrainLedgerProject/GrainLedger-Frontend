import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { ShieldCheck, Trash, X } from "@phosphor-icons/react";
import { ApiError } from "@/api/client";
import {
  labReportEndpoints,
  type ConfirmLabReportInput,
  type LabReportResponse,
} from "@/api/compliance";
import { useCommand } from "@/shared/hooks/useCommand";
import { Modal } from "@/shared/ui/Modal";
import { Feedback } from "@/shared/ui/Workflow";
import { useLabSamples } from "../hooks/useLabSamples";

function uncertain(error: unknown) {
  return (
    error instanceof ApiError &&
    (error.status === 0 || error.status === 408 || error.status >= 500)
  );
}

export function DeleteLabReportDialog({
  report,
  onClose,
  onSaved,
}: {
  report: LabReportResponse;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const action = useCommand<string>(
    (clientOperationId, capturedAt) =>
      labReportEndpoints.deleteLabReport(report.id, {
        clientOperationId,
        capturedAt,
        deviceId: "grainledger-web",
        payloadSchemaVersion: 1,
      }),
    onSaved,
  );
  const title = t("workflows.lab.delete");
  return (
    <Modal
      isOpen
      ariaLabel={title}
      closeOnBackdrop={false}
      onClose={() => {
        if (!action.isPending) onClose();
      }}
      className="w-[calc(100vw-2rem)] max-w-lg rounded-2xl shadow-xl"
    >
      <div className="gl-workflow overflow-hidden rounded-2xl border border-ink-tertiary/20 bg-surface-base text-ink-primary dark:bg-surface-raised">
        <header className="flex items-center gap-3 border-b border-ink-tertiary/15 bg-surface-raised/60 px-5 py-4 dark:bg-surface-overlay/30">
          <span
            aria-hidden="true"
            className="inline-grid size-10 shrink-0 place-items-center rounded-xl bg-accent-danger/10 text-accent-danger"
          >
            <Trash size={19} weight="duotone" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-bold text-ink-primary">
              {title}
            </h2>
            <p className="mt-0.5 truncate font-mono text-xs text-ink-secondary">
              {report.reportNumber}
            </p>
          </div>
          <button
            type="button"
            aria-label={t("field.seasons.close", "Đóng")}
            disabled={action.isPending}
            onClick={onClose}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-ink-tertiary/20 bg-surface-base text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink-primary disabled:opacity-50 dark:bg-surface-raised"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="space-y-4 p-5 text-xs">
          <p className="leading-relaxed text-ink-secondary">
            {t("workflows.lab.deletePrompt", { name: report.reportNumber })}
          </p>
          <Feedback error={action.error} pending={action.isPending} />
        </div>

        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-ink-tertiary/15 bg-surface-raised/40 px-5 py-3.5 dark:bg-surface-overlay/20">
          <button
            type="button"
            disabled={action.isPending}
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-ink-tertiary/25 bg-surface-base px-4 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink-primary disabled:opacity-50 dark:bg-surface-raised"
          >
            {t("field.seasons.cancel")}
          </button>
          <button
            type="button"
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-accent-danger px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-danger/90 disabled:opacity-50"
            disabled={action.isPending}
            onClick={() =>
              action.submit(
                uncertain(action.error) && action.variables
                  ? action.variables
                  : new Date().toISOString(),
              )
            }
          >
            <Trash size={14} aria-hidden="true" />
            <span>
              {t(
                uncertain(action.error)
                  ? "field.seasons.retry"
                  : "workflows.lab.delete",
              )}
            </span>
          </button>
        </footer>
      </div>
    </Modal>
  );
}

export function LabReportConfirmation({
  report,
  onSaved,
}: {
  report: LabReportResponse;
  onSaved: (confirmed: LabReportResponse) => void;
}) {
  const { t } = useTranslation();
  const samples = useLabSamples(report.companyId);
  const [basis, setBasis] = useState<Record<string, string>>({});
  const action = useCommand<{
    capturedAt: string;
    payload: ConfirmLabReportInput;
  }>(
    async (clientOperationId, input) =>
      onSaved(
        await labReportEndpoints.confirmLabReport(report.id, {
          ...input,
          clientOperationId,
          deviceId: "grainledger-web",
          payloadSchemaVersion: 1,
        }),
      ),
    () => {},
  );
  const retry = uncertain(action.error);
  const labelClass =
    "flex min-w-0 flex-col gap-1.5 text-xs font-semibold text-ink-secondary";
  const checkboxLabelClass =
    "flex cursor-pointer items-start gap-2.5 text-xs font-medium leading-relaxed text-ink-primary";
  const checkboxClass =
    "mt-0.5 h-4 w-4 shrink-0 rounded border-ink-tertiary/30 accent-accent-primary";

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (action.isPending || retry) return;
    const form = new FormData(event.currentTarget);
    action.submit({
      capturedAt: new Date().toISOString(),
      payload: {
        identityChecked: form.has("identity"),
        transcriptionChecked: form.has("transcription"),
        asReceivedConfirmed: form.has("asReceived"),
        matches: report.resultSets.map((section) => ({
          resultSetId: section.id,
          sampleId: String(form.get(`${section.id}-sample`) ?? ""),
          identityBasis: basis[section.id],
          evidenceRef:
            String(form.get(`${section.id}-evidence`) ?? "").trim() || null,
        })),
      },
    });
  }
  return (
    <form
      method="post"
      onSubmit={confirm}
      className="gl-workflow space-y-4 rounded-xl border border-ink-tertiary/20 bg-surface-raised/40 p-4 dark:bg-surface-overlay/20"
    >
      <fieldset
        disabled={action.isPending || retry || samples.isPending}
        className="space-y-4"
      >
        <legend className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-primary">
          <ShieldCheck
            size={15}
            aria-hidden="true"
            className="text-accent-primary"
          />
          <span>{t("workflows.lab.confirm")}</span>
        </legend>

        <div className="space-y-3">
          {report.resultSets.map((section, index) => (
            <fieldset
              key={section.id}
              className="space-y-3 rounded-xl border border-ink-tertiary/15 bg-surface-base p-3.5 dark:bg-surface-raised"
            >
              <legend className="text-xs font-semibold text-ink-primary">
                {t("workflows.lab.section", { number: index + 1 })}
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className={labelClass}>
                  <span>
                    <label htmlFor={`${section.id}-sample`}>
                      {t("workflows.lab.sampleId")}
                    </label>{" "}
                    <span aria-hidden="true" className="text-accent-danger">*</span>
                  </span>
                  <select
                    name={`${section.id}-sample`}
                    id={`${section.id}-sample`}
                    defaultValue={section.sampleId ?? ""}
                    required
                  >
                    <option value="">{t("workflows.choose")}</option>
                    {samples.data?.map((sample) => (
                      <option key={sample.id} value={sample.id}>
                        {sample.code} · {sample.sealCode}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={labelClass}>
                  <span>
                    <label htmlFor={`${section.id}-basis`}>
                      {t("workflows.lab.identityBasis")}
                    </label>{" "}
                    <span aria-hidden="true" className="text-accent-danger">*</span>
                  </span>
                  <select
                    id={`${section.id}-basis`}
                    value={basis[section.id] ?? ""}
                    required
                    onChange={(event) =>
                      setBasis((previous) => ({
                        ...previous,
                        [section.id]: event.target.value,
                      }))
                    }
                  >
                    <option value="">{t("workflows.choose")}</option>
                    <option value="SAMPLE_CODE">
                      {t("workflows.lab.statedSampleCode")}
                    </option>
                    <option value="SEAL_CODE">
                      {t("workflows.lab.statedSealCode")}
                    </option>
                    <option value="LAB_REFERENCE">
                      {t("workflows.lab.laboratorySampleReference")}
                    </option>
                  </select>
                </div>
                {basis[section.id] === "LAB_REFERENCE" && (
                  <label
                    htmlFor={`${section.id}-evidence`}
                    className={`${labelClass} sm:col-span-2`}
                  >
                    <span>
                      {t("workflows.residue.evidenceRef")}{" "}
                      <span className="text-accent-danger">*</span>
                    </span>
                    <input
                      name={`${section.id}-evidence`}
                      id={`${section.id}-evidence`}
                      required
                    />
                  </label>
                )}
              </div>
            </fieldset>
          ))}
        </div>

        <div className="space-y-2.5 rounded-xl border border-ink-tertiary/15 bg-surface-base p-3.5 dark:bg-surface-raised">
          <label htmlFor="lab-identity" className={checkboxLabelClass}>
            <input
              id="lab-identity"
              name="identity"
              type="checkbox"
              required
              className={checkboxClass}
            />
            <span>{t("workflows.lab.identityChecked")}</span>
          </label>
          <label htmlFor="lab-transcription" className={checkboxLabelClass}>
            <input
              id="lab-transcription"
              name="transcription"
              type="checkbox"
              required
              className={checkboxClass}
            />
            <span>{t("workflows.lab.transcriptionChecked")}</span>
          </label>
          <label htmlFor="lab-received" className={checkboxLabelClass}>
            <input
              id="lab-received"
              name="asReceived"
              type="checkbox"
              className={checkboxClass}
            />
            <span>{t("workflows.residue.asReceived")}</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {retry && (
            <button
              type="button"
              onClick={() => {
                if (action.variables) action.submit(action.variables);
              }}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-ink-tertiary/25 bg-surface-base px-4 text-xs font-semibold text-ink-primary transition-colors hover:bg-surface-raised dark:bg-surface-raised"
            >
              {t("field.seasons.retry")}
            </button>
          )}
          <button
            type="submit"
            disabled={action.isPending || retry || samples.isPending}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-accent-primary px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-primary-dim disabled:opacity-50 dark:text-ink-inverse"
          >
            <ShieldCheck size={15} aria-hidden="true" />
            <span>{t("workflows.lab.confirm")}</span>
          </button>
        </div>
      </fieldset>
      <Feedback
        error={samples.error ?? action.error}
        pending={samples.isPending || action.isPending}
      />
    </form>
  );
}
