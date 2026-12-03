import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle, FloppyDisk, NotePencil } from "@phosphor-icons/react";
import { ledgerEndpoints, type CorrectionOperation } from "@/api/ledger";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { useCommand } from "@/shared/hooks/useCommand";

const labelClass =
  "flex min-w-0 flex-col gap-1.5 text-xs font-semibold text-ink-secondary";
const controlClass =
  "min-w-0 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs font-normal text-ink-primary focus:border-accent-primary focus:outline-none dark:bg-surface-raised";

export function CorrectionReplacementForm({
  original,
  saved,
}: {
  original: CorrectionOperation;
  saved: (id: string) => void;
}) {
  const text = useWorkflowText();
  const cache = useQueryClient();
  const [createdId, setCreatedId] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [outputs, setOutputs] = useState(() =>
    original.outputs.map((o) => ({
      ...o,
      id: crypto.randomUUID(),
      code: undefined,
      originalLotId: o.id,
    })),
  );
  const [loss, setLoss] = useState(original.declaredLossKg);
  const [lossReason, setLossReason] = useState(original.declaredLossReason ?? "");
  const setup = useQuery({
    queryKey: ["ledger-facility-setup"],
    queryFn: ledgerEndpoints.getSetup,
    enabled: expanded,
  });
  const locations = setup.data?.locations?.filter((row) => row.kind !== "ISOLATION");
  const create = useCommand(
    async (
      id,
      input: { outputs: typeof outputs; loss: string; lossReason: string },
    ) => {
      await ledgerEndpoints.recordOperation({
        id,
        ownerId: original.ownerId,
        facilityId: original.facilityId,
        kind: original.kind,
        equipmentId: original.equipmentId,
        occurredAt: original.occurredAt,
        inputs: original.inputs,
        outputs: input.outputs,
        declaredLossKg: input.loss,
        declaredLossReason: input.lossReason,
      });
      setCreatedId(id);
      saved(id);
    },
    async () => {
      await cache.invalidateQueries({ queryKey: ["correction-drafts"] });
    },
  );

  return (
    <details
      onToggle={(e) => {
        if (e.target === e.currentTarget) setExpanded(e.currentTarget.open);
      }}
      className="rounded-xl border border-ink-tertiary/20 bg-surface-raised/30 p-4 text-xs dark:bg-surface-overlay/20"
    >
      <summary className="flex cursor-pointer items-center gap-2 text-xs font-bold text-ink-primary">
        <NotePencil size={16} className="text-accent-primary" aria-hidden="true" />
        <span>{text("Chuẩn bị công đoạn thay thế từ bản gốc", "Prepare replacement from original")}</span>
      </summary>
      {createdId ? (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-functional-balanced-border bg-functional-balanced-bg px-3 py-2 text-xs font-medium text-accent-primary">
          <CheckCircle size={15} weight="fill" aria-hidden="true" className="shrink-0" />
          <p role="status">
            {text("Đã lưu bản nháp thay thế", "Replacement draft saved")}:{" "}
            <span className="font-mono">{createdId}</span>
          </p>
        </div>
      ) : (
        <form
          className="mt-3 space-y-4 border-t border-ink-tertiary/15 pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            create.submit({ outputs, loss, lossReason: lossReason.trim() });
          }}
        >
          <p className="leading-relaxed text-ink-secondary">
            {text(
              "Giữ nguyên chủ sở hữu, cơ sở, loại công đoạn và đầu vào đã tiêu thụ. Nhập khối lượng và vị trí thực tế của đầu ra để quản lý đối soát.",
              "Owner, facility, operation kind and consumed inputs are retained. Enter actual output masses and locations for manager review.",
            )}
          </p>
          <fieldset disabled={create.isPending} className="space-y-3">
            {outputs.map((o, i) => (
              <fieldset
                key={o.id}
                className="grid gap-3 rounded-xl border border-ink-tertiary/15 bg-surface-base p-3.5 sm:grid-cols-2 dark:bg-surface-raised/60"
              >
                <legend className="px-1 font-mono text-xs font-semibold text-ink-primary">
                  {original.outputs.find((row) => row.id === o.originalLotId)?.code ?? o.stage}
                </legend>
                <label className={labelClass}>
                  <span>{text("Khối lượng thay thế (kg)", "Replacement mass (kg)")}</span>
                  <input
                    required
                    inputMode="decimal"
                    pattern="[0-9]+([.][0-9]{1,6})?"
                    className={`${controlClass} font-mono`}
                    value={o.quantityKg}
                    onChange={(e) =>
                      setOutputs((rows) =>
                        rows.map((r, n) =>
                          n === i ? { ...r, quantityKg: e.target.value } : r,
                        ),
                      )
                    }
                  />
                </label>
                <label className={labelClass}>
                  <span>{text("Vị trí thực tế", "Actual location")}</span>
                  <select
                    name={`location-${i}`}
                    required
                    className={controlClass}
                    value={o.locationId}
                    onChange={(e) =>
                      setOutputs((rows) =>
                        rows.map((r, n) =>
                          n === i ? { ...r, locationId: e.target.value } : r,
                        ),
                      )
                    }
                  >
                    {!locations?.some((row) => row.id === o.locationId) && (
                      <option value={o.locationId}>{o.locationId}</option>
                    )}
                    {locations?.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.name} ·{" "}
                        {setup.data?.facilities?.find((facility) => facility.id === row.facilityId)?.name}
                      </option>
                    ))}
                  </select>
                </label>
              </fieldset>
            ))}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={labelClass}>
                <span>{text("Hao hụt khai báo (kg)", "Declared loss (kg)")}</span>
                <input
                  required
                  inputMode="decimal"
                  pattern="[0-9]+([.][0-9]{1,6})?"
                  className={`${controlClass} font-mono`}
                  value={loss}
                  onChange={(e) => setLoss(e.target.value)}
                />
              </label>
              <label className={labelClass}>
                <span>{text("Lý do hao hụt", "Loss reason")}</span>
                <textarea
                  rows={2}
                  className={controlClass}
                  value={lossReason}
                  onChange={(e) => setLossReason(e.target.value)}
                />
              </label>
            </div>
            <div className="flex justify-end pt-1">
              <button
                type="submit"
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-accent-primary bg-accent-primary px-4 py-2 text-xs font-semibold text-ink-inverse transition-colors hover:bg-accent-primary-dim disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FloppyDisk size={14} weight="bold" aria-hidden="true" />
                <span>{text("Lưu bản nháp thay thế", "Save replacement draft")}</span>
              </button>
            </div>
          </fieldset>
          <Feedback
            pending={create.isPending || (expanded && setup.isPending)}
            error={create.error ?? setup.error}
          />
        </form>
      )}
    </details>
  );
}
