import { useId, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { preharvestEndpoints } from "@/api/captureExtended";
import { selectSessionScope } from "@/app/store/sessionOwner";
import { useAuthStore } from "@/app/store/authStore";
import { Modal } from "@/shared/ui/Modal";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { useProcurementHarvestDates } from "../hooks/useProcurementHarvestDates";
import { procurementHarvestIssue, procurementReceiptDate } from "../model/procurementHarvest";
import { completeQueuedProcurementScreening, type QueuedProcurement } from "../offline/procurementQueue";
import { ProcurementLineScreening } from "./ProcurementLineScreening";

export function QueuedProcurementScreeningDialog({ record, onClose, onSaved }: {
  record: QueuedProcurement;
  onClose: () => void;
  onSaved: () => void;
}) {
  const text = useWorkflowText();
  const title = "Bổ sung thông tin thu mua";
  const id = useId();
  const scope = useAuthStore(selectSessionScope);
  const payload = record.request.payload;
  const [lines, setLines] = useState(() => (payload?.items ?? []).map((line) => ({
    ...line,
    harvestedOn: line.harvestedOn ?? "",
    preharvestReviewId: "",
    harvestConfirmation: "",
  })));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const policy = useQuery({
    queryKey: ["procurement-preharvest-policy", scope],
    queryFn: ({ signal }) => preharvestEndpoints.getPolicy(signal),
    staleTime: 0,
    retry: false,
  });
  const dates = useProcurementHarvestDates(lines.map((line) => line.plotSeasonId), true);
  const required = policy.data?.requireReviewForProcurement ?? false;
  const lookupFailed = policy.isError || dates.isError;
  const pending = policy.isFetching || dates.isFetching;

  function updateLine(itemId: string, patch: Partial<Pick<(typeof lines)[number], "harvestedOn" | "preharvestReviewId" | "harvestConfirmation">>) {
    setLines((current) => current.map((line) => line.itemId === itemId ? { ...line, ...patch } : line));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || pending || lookupFailed || !payload || !lines.length || !policy.data || !dates.data) return;
    for (const line of lines) {
      const issue = procurementHarvestIssue(line, dates.data[line.plotSeasonId], required, payload.receivedAt);
      if (issue) {
        setError(`Dòng ${line.lineNo}: ${issue}`);
        document.getElementById(`${id}-${line.itemId}`)?.focus();
        return;
      }
    }
    setSaving(true);
    setError("");
    try {
      await completeQueuedProcurementScreening(record, lines);
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không lưu được thông tin bổ sung.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal isOpen ariaLabel={title} closeOnBackdrop={!saving} onClose={() => { if (!saving) onClose(); }}>
      <form noValidate onSubmit={(event) => void save(event)} className="w-[min(40rem,calc(100vw-2rem))] space-y-4 rounded-xl bg-surface-base p-5 text-xs">
        <h2 className="text-lg font-semibold text-ink-primary">{title}</h2>
        <p className="text-ink-secondary">Đối chiếu ngày thu hoạch và sàng lọc từng dòng trước khi gửi. Khối lượng, độ ẩm và thời điểm cân đã lưu được giữ nguyên.</p>
        {pending && (
          <GrainLoader
            size="sm"
            label={text(
              "Đang tải lịch mùa vụ và chính sách sàng lọc…",
              "Loading crop calendar and screening policy…",
            )}
            className="py-3 text-ink-secondary"
          />
        )}
        {lookupFailed && (
          <div role="alert" className="text-accent-danger">
            Không tải được lịch mùa vụ hoặc chính sách sàng lọc.{" "}
            <button type="button" className="underline" onClick={() => {
              if (policy.isError) void policy.refetch();
              if (dates.isError) void dates.refetch();
            }}>Thử lại</button>
          </div>
        )}
        {error && <p role="alert" className="text-accent-danger">{error}</p>}
        {lines.map((line) => (
          <section key={line.itemId} id={`${id}-${line.itemId}`} tabIndex={-1} className="space-y-2">
            <h3 className="font-semibold">Dòng {line.lineNo} · {line.measuredValue} {line.measuredUnit}</h3>
            <ProcurementLineScreening
              plotSeasonId={line.plotSeasonId}
              harvestedOn={line.harvestedOn}
              reportedHarvest={dates.data?.[line.plotSeasonId]}
              selectedReviewId={line.preharvestReviewId}
              confirmation={line.harvestConfirmation}
              maxHarvestDate={payload ? procurementReceiptDate(payload.receivedAt) : undefined}
              allowSavedReview={false}
              required={required}
              disabled={saving || pending || lookupFailed}
              onChangeHarvestedOn={(date) => updateLine(line.itemId, {
                harvestedOn: date, harvestConfirmation: "", preharvestReviewId: "",
              })}
              onChangeConfirmation={(value) => updateLine(line.itemId, {
                harvestConfirmation: value, preharvestReviewId: "",
              })}
              onSelectReview={(review) => updateLine(line.itemId, { preharvestReviewId: review?.id ?? "" })}
            />
          </section>
        ))}
        <div className="flex justify-end gap-3">
          <button type="button" disabled={saving} onClick={onClose} className="record-button">Đóng</button>
          <button type="submit" disabled={saving || pending || lookupFailed || !lines.length} className="record-button record-primary">
            {saving ? "Đang lưu…" : "Lưu thông tin bổ sung"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
