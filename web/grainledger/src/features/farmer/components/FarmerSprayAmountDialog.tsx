import { useRef, useState, type FormEvent } from "react";
import { Drop } from "@phosphor-icons/react";
import { ApiError } from "@/api/client";
import {
  createFarmerCommand,
  farmerPortalEndpoints,
  type FarmerSprayAmountUnit,
  type FarmerSpraySubmissionDto,
} from "@/api/farmerAccess";
import { RecordDialog } from "@/shared/ui/RecordWorkspace";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";

interface ProductOption {
  itemIndex: number;
  name: string;
}

const amountUnits: readonly FarmerSprayAmountUnit[] = ["L", "ML", "KG", "G"];

export function FarmerSprayAmountDialog({ submission, products, onClose, onRefresh }: {
  submission: FarmerSpraySubmissionDto;
  products: ProductOption[];
  onClose: () => void;
  onRefresh: (notice: string) => Promise<void>;
}) {
  const text = useWorkflowText();
  const title = text("Bổ sung lượng phun", "Add spray amount");
  const [itemIndex, setItemIndex] = useState(products[0]?.itemIndex);
  const [amount, setAmount] = useState("");
  const [unit, setUnit] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const field = "block w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 dark:bg-surface-overlay";

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const product = products.find((entry) => entry.itemIndex === itemIndex);
    const appliedAmount = amount.trim().replace(",", ".");
    const appliedUnit = amountUnits.find((entry) => entry === unit);
    if (!product || !appliedUnit || !/^\d+(?:\.\d{1,12})?$/.test(appliedAmount) ||
        !Number.isFinite(Number(appliedAmount)) || Number(appliedAmount) <= 0) {
      setError(new Error(text(
        "Chọn sản phẩm, nhập lượng lớn hơn 0 và chọn đơn vị.",
        "Select a product, enter a positive amount and choose a unit.",
      )));
      return;
    }

    setError(null);
    saving.current = true;
    setBusy(true);
    try {
      await farmerPortalEndpoints.correctSprayAmount(submission.id, createFarmerCommand({
        itemIndex: product.itemIndex, appliedAmount, appliedUnit,
      }, submission.version));
      await onRefresh(text("Đã bổ sung lượng phun.", "Spray amount added."));
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.problem?.code : undefined;
      if (code === "SPRAY_AMOUNT_ALREADY_RECORDED") {
        await onRefresh(text("Lượng phun đã được bổ sung trước đó.", "The spray amount has already been recorded."));
      } else if (code === "FARMER_RECORD_STALE") {
        await onRefresh(text(
          "Khai báo đã thay đổi. Hãy kiểm tra dữ liệu trước khi thử tiếp.",
          "The declaration has changed. Review the data before retrying.",
        ));
      } else if (code === "TREATED_AREA_REQUIRED") {
        setError(new Error(text(
          "Máy chủ yêu cầu khai báo đã có diện tích phun trước khi bổ sung lượng.",
          "The server requires a recorded treated area before adding an amount.",
        )));
      } else {
        setError(cause);
      }
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <RecordDialog title={title} icon={<Drop size={20} />} busy={busy} onClose={onClose}>
      <form noValidate onSubmit={(event) => void save(event)} className="space-y-3 text-sm">
        <Feedback error={error} />
        {products.length > 1 ? (
          <label className="block space-y-1">
            <span>{text("Sản phẩm cần bổ sung", "Product to update")}</span>
            <select className={field} value={itemIndex} disabled={busy}
              onChange={(event) => setItemIndex(Number(event.target.value))}>
              {products.map((product) => (
                <option key={product.itemIndex} value={product.itemIndex}>
                  {product.itemIndex + 1} · {product.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="font-semibold break-words">{products[0]?.name}</p>
        )}
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(6rem,auto)] gap-3">
          <label className="block space-y-1">
            <span>{text("Lượng sản phẩm đã phun", "Product amount applied")}</span>
            <input className={field} inputMode="decimal" required value={amount} disabled={busy}
              onChange={(event) => setAmount(event.target.value)} />
          </label>
          <label className="block space-y-1">
            <span>{text("Đơn vị", "Unit")}</span>
            <select className={field} required value={unit} disabled={busy}
              onChange={(event) => setUnit(event.target.value)}>
              <option value="">{text("Chọn", "Select")}</option>
              {amountUnits.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
            </select>
          </label>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" disabled={busy} className="record-button" onClick={onClose}>
            {text("Hủy", "Cancel")}
          </button>
          <button type="submit" disabled={busy} className="record-button record-primary">
            {busy ? text("Đang lưu…", "Saving…") : text("Lưu lượng phun", "Save spray amount")}
          </button>
        </div>
      </form>
    </RecordDialog>
  );
}
