import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle, DownloadSimple, FileArrowUp } from "@phosphor-icons/react";
import { ledgerEndpoints, type CorrectionOperation } from "@/api/ledger";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";

const labelClass =
  "flex min-w-0 flex-col gap-1.5 text-xs font-semibold text-ink-secondary";
const fileInputClass =
  "w-full cursor-pointer rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-1.5 text-xs text-ink-secondary file:mr-3 file:rounded-md file:border-0 file:bg-accent-primary/10 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-accent-primary hover:file:bg-accent-primary/20 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-surface-raised";

export function CorrectionEvidence({
  original,
  value,
  onChange,
}: {
  original: Pick<CorrectionOperation, "ownerId" | "facilityId">;
  value: string;
  onChange: (value: string) => void;
}) {
  const text = useWorkflowText();
  const [file, setFile] = useState<File | null>(null);
  const stored = useRef<{ file: File; id: string } | null>(null);
  const upload = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error(text("Chọn tệp chứng cứ.", "Choose an evidence file."));
      if (stored.current?.file !== file) {
        stored.current = { file, id: crypto.randomUUID() };
      }
      const id = stored.current.id;
      const contentBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error(text("Không đọc được tệp.", "Could not read file.")));
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.readAsDataURL(file);
      });
      await ledgerEndpoints.uploadEvidence({
        id,
        ownerId: original.ownerId,
        facilityId: original.facilityId,
        fileName: file.name,
        contentType: file.type || "application/octet-stream",
        contentBase64,
      });
      return id;
    },
  });

  return (
    <fieldset className="space-y-3 rounded-xl border border-ink-tertiary/15 bg-surface-raised/30 p-4 dark:bg-surface-overlay/20">
      <legend className="px-1 text-xs font-bold uppercase tracking-wider text-ink-primary">
        {text("Chứng cứ bất biến", "Immutable evidence")}
      </legend>
      <label className={labelClass}>
        <span>{text("Tệp biên bản / phiếu cân", "Review document / weighing record")}</span>
        <input
          type="file"
          disabled={upload.isPending}
          className={fileInputClass}
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            onChange("");
            upload.reset();
          }}
        />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!file || upload.isPending || Boolean(value)}
          onClick={() => upload.mutate(undefined, { onSuccess: onChange })}
          className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border border-accent-primary/30 bg-accent-primary/10 px-4 py-1.5 text-xs font-semibold text-accent-primary transition-colors hover:bg-accent-primary/20 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <FileArrowUp size={15} aria-hidden="true" />
          <span>{text("Tải chứng cứ lên", "Upload evidence")}</span>
        </button>
        {value && <CorrectionEvidenceDownload id={value} fileName={file?.name} />}
      </div>
      <Feedback error={upload.error} pending={upload.isPending} />
      {value && (
        <div className="flex items-center gap-2 rounded-lg border border-functional-balanced-border bg-functional-balanced-bg px-3 py-2 text-xs font-medium text-accent-primary">
          <CheckCircle size={15} weight="fill" aria-hidden="true" className="shrink-0" />
          <p role="status">
            {text("Đã lưu chứng cứ", "Evidence stored")} · {file?.name}
          </p>
        </div>
      )}
    </fieldset>
  );
}

export function CorrectionEvidenceDownload({
  id,
  fileName,
}: {
  id: string;
  fileName?: string;
}) {
  const text = useWorkflowText();
  const download = useMutation({
    mutationFn: async () => {
      const blob = await ledgerEndpoints.getEvidence(id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName || `evidence-${id}`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });

  return (
    <div className="inline-flex flex-col gap-1.5">
      <button
        type="button"
        disabled={download.isPending}
        onClick={() => download.mutate()}
        className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border border-ink-tertiary/25 bg-surface-base px-3.5 py-1.5 text-xs font-semibold text-ink-primary transition-colors hover:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-50 dark:bg-surface-raised"
      >
        <DownloadSimple size={14} aria-hidden="true" />
        <span>{text("Tải chứng cứ đã lưu", "Download stored evidence")}</span>
      </button>
      <Feedback error={download.error} />
    </div>
  );
}
