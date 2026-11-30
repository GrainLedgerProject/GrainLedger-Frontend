import { useId } from "react";
import { ClipboardText } from "@phosphor-icons/react";
import type { ExportOrderSummary } from "@/api/exports";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { shippingDate } from "../model/exportPresentation";
import { ExportIconField } from "./ExportWorkspaceUI";

export function ExportOrderSelector({
  orders,
  value,
  onChange,
}: {
  orders: ExportOrderSummary[];
  value: string;
  onChange: (id: string) => void;
}) {
  const text = useWorkflowText();
  const id = useId();
  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className="mb-1.5 block text-xs font-semibold text-ink-secondary"
      >
        {text("Đơn hàng", "Order")}
      </label>

      <ExportIconField icon={ClipboardText}>
        <select
          className="min-w-0 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 ps-10 font-semibold text-xs text-ink-primary dark:bg-surface-raised"
          id={id}
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="" disabled>
            {text("Chọn đơn hàng", "Select order")}
          </option>

          {orders.map((o) => (
            <option key={o.id} value={o.id}>
              {o.code} · {shippingDate(o.shippingFrom, text("vi", "en"))} –{" "}
              {shippingDate(o.shippingTo, text("vi", "en"))}
            </option>
          ))}
        </select>
      </ExportIconField>
    </div>
  );
}
