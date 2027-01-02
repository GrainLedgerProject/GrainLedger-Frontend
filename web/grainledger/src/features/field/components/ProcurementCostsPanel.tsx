import { useId, useState, type FormEvent } from "react";
import {
  ClockCounterClockwise,
  CurrencyCircleDollar,
  PencilSimple,
  Plus,
  Prohibit,
} from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  procurementCostEndpoints,
  type ProcurementCostCategory,
  type ProcurementCostDto,
} from "@/api/captureExtended";
import type { ProcurementLineResponse } from "@/api/procurement";
import { useAuthStore } from "@/app/store/authStore";
import {
  RecordDialog,
  RecordEmpty,
  RecordFeedback,
  RecordPagination,
  RecordRefresh,
  RecordSuccess,
  RecordTable,
} from "@/shared/ui/RecordWorkspace";
import { StatusBadge, type StatusType } from "@/shared/ui/StatusBadge";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";

const CATEGORIES: ProcurementCostCategory[] = [
  "PURCHASE",
  "TRANSPORT",
  "HANDLING",
  "OTHER",
];

function vietnamToday() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
    dateStyle: "short",
  }).format(new Date());
}

function formatVnd(value: string | null | undefined, locale: string): string {
  if (value == null || value === "") return "—";
  const num = Number(value);
  if (!Number.isFinite(num)) return `${value} VND`;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(num)} VND`;
}

function completenessBadge(status: string): {
  badge: StatusType;
  vi: string;
  en: string;
} {
  switch (status) {
    case "COMPLETE":
      return { badge: "BALANCED", vi: "Đủ chi phí mua", en: "Complete" };
    case "PARTIAL":
      return { badge: "STALE", vi: "Ghi nhận một phần", en: "Partial" };
    default:
      return { badge: "PENDING", vi: "Chưa ghi nhận", en: "Not recorded" };
  }
}

function categoryLabel(
  category: string,
  text: (vi: string, en: string) => string,
): string {
  switch (category) {
    case "PURCHASE":
      return text("Tiền mua hàng", "Purchase");
    case "TRANSPORT":
      return text("Vận chuyển", "Transport");
    case "HANDLING":
      return text("Bốc xếp", "Handling");
    case "OTHER":
      return text("Chi phí khác", "Other");
    default:
      return category;
  }
}

export function ProcurementCostsPanel({
  procurementId,
  items,
}: {
  procurementId: string;
  items: ProcurementLineResponse[];
}) {
  const { i18n } = useTranslation();
  const text = useWorkflowText();
  const headingId = useId();
  const queryClient = useQueryClient();
  const canWrite = useAuthStore((s) =>
    Boolean(s.user?.permissions.includes("procurement-costs.write")),
  );
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const [revising, setRevising] = useState<ProcurementCostDto | null>(null);
  const [voiding, setVoiding] = useState<ProcurementCostDto | null>(null);
  const [historyFor, setHistoryFor] = useState<ProcurementCostDto | null>(null);

  const costsQuery = useQuery({
    queryKey: ["procurement-costs", procurementId, page],
    queryFn: () =>
      procurementCostEndpoints.list(procurementId, { page, pageSize: 20 }),
    enabled: Boolean(procurementId),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({queryKey:["capture-report"]});
    void queryClient.invalidateQueries({queryKey:["capture-work"]});
    void queryClient.invalidateQueries({
      queryKey: ["procurement-costs", procurementId],
    });
  };

  const data = costsQuery.data;
  const completenessMeta = data ? completenessBadge(data.completeness) : null;

  return (
    <section className="record-card rounded-2xl" aria-labelledby={headingId}>
      <header className="record-card-header">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 id={headingId} className="record-card-title">
            <CurrencyCircleDollar
              size={20}
              className="shrink-0 text-accent-primary"
              aria-hidden="true"
            />
            <span>{text("Chi phí thu mua", "Procurement costs")}</span>
          </h2>
          {completenessMeta && (
            <StatusBadge
              status={completenessMeta.badge}
              label={text(completenessMeta.vi, completenessMeta.en)}
              size="sm"
            />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RecordRefresh
            pending={costsQuery.isFetching}
            onRefresh={() => {
              void costsQuery.refetch();
            }}
          />
          {canWrite && (
            <button
              type="button"
              className="record-button record-primary rounded-full"
              onClick={() => {
                setNotice("");
                setCreating(true);
              }}
            >
              <Plus size={15} weight="bold" aria-hidden="true" />
              <span>{text("Thêm chi phí", "Add cost")}</span>
            </button>
          )}
        </div>
      </header>

      <div className="space-y-4 p-4 sm:p-5">
        <RecordSuccess message={notice} />
        <RecordFeedback
          error={costsQuery.error}
          pending={costsQuery.isPending}
          label={text("Đang tải chi phí thu mua…", "Loading procurement costs…")}
        />

        {data && (
          <>
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/60 p-3 dark:bg-surface-overlay/30">
                <dt className="text-xs text-ink-secondary">
                  {text("Tổng tiền mua", "Purchase total")}
                </dt>
                <dd className="mt-1 font-mono text-sm font-bold text-ink-primary">
                  {formatVnd(data.purchaseTotal, i18n.language)}
                </dd>
              </div>
              <div className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/60 p-3 dark:bg-surface-overlay/30">
                <dt className="text-xs text-ink-secondary">
                  {text("Chi phí phát sinh", "Additional costs")}
                </dt>
                <dd className="mt-1 font-mono text-sm font-bold text-ink-primary">
                  {formatVnd(data.additionalTotal, i18n.language)}
                </dd>
              </div>
              <div className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/60 p-3 dark:bg-surface-overlay/30">
                <dt className="text-xs text-ink-secondary">
                  {text("Tổng đã ghi nhận", "Recorded total")}
                </dt>
                <dd className="mt-1 font-mono text-sm font-bold text-accent-primary">
                  {formatVnd(data.recordedTotal, i18n.language)}
                </dd>
              </div>
              <div className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/60 p-3 dark:bg-surface-overlay/30">
                <dt className="text-xs text-ink-secondary">
                  {text("Dòng có đơn giá mua", "Priced purchase lines")}
                </dt>
                <dd className="mt-1 font-mono text-sm font-bold text-ink-primary">
                  {data.purchaseLineCount} / {data.totalLineCount}
                </dd>
              </div>
            </dl>

            {data.items.length === 0 ? (
              <RecordEmpty icon={<CurrencyCircleDollar size={36} />}>
                {text(
                  "Chưa có khoản chi phí nào cho phiếu thu mua này.",
                  "No costs recorded for this procurement receipt yet.",
                )}
              </RecordEmpty>
            ) : (
              <RecordTable labelledBy={headingId}>
                <thead>
                  <tr>
                    <th scope="col">{text("Loại chi phí", "Category")}</th>
                    <th scope="col">{text("Ngày phát sinh", "Occurred on")}</th>
                    <th scope="col" className="text-end">
                      {text("Đơn giá / kg", "Unit price / kg")}
                    </th>
                    <th scope="col" className="text-end">
                      {text("Thành tiền", "Amount")}
                    </th>
                    <th scope="col">{text("Trạng thái", "Status")}</th>
                    <th scope="col">{text("Ghi chú", "Description")}</th>
                    <th scope="col" className="text-end">
                      {text("Thao tác", "Actions")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((cost) => {
                    const isVoid = cost.status === "VOID";
                    const linkedLine = cost.procurementItemId
                      ? items.find((line) => line.id === cost.procurementItemId)
                      : undefined;
                    return (
                      <tr key={cost.id}>
                        <th scope="row" className="whitespace-nowrap">
                          <span className="font-semibold text-ink-primary">
                            {categoryLabel(cost.category, text)}
                          </span>
                          {linkedLine && (
                            <span className="mt-0.5 block font-mono text-xs font-normal text-ink-secondary">
                              #{linkedLine.lineNo} · {linkedLine.lotCode}
                            </span>
                          )}
                        </th>
                        <td className="whitespace-nowrap font-mono text-xs">
                          {cost.occurredOn}
                        </td>
                        <td className="whitespace-nowrap text-end font-mono">
                          {cost.unitPricePerKg
                            ? formatVnd(cost.unitPricePerKg, i18n.language)
                            : "—"}
                        </td>
                        <td className="whitespace-nowrap text-end font-mono font-semibold text-ink-primary">
                          {formatVnd(cost.amount, i18n.language)}
                        </td>
                        <td>
                          <StatusBadge
                            status={isVoid ? "HOLD" : "BALANCED"}
                            label={
                              isVoid
                                ? text("Đã hủy", "Voided")
                                : text("Hiệu lực", "Active")
                            }
                            size="sm"
                          />
                        </td>
                        <td className="max-w-xs [overflow-wrap:anywhere] text-xs text-ink-secondary">
                          {cost.description || cost.evidenceRef || "—"}
                        </td>
                        <td className="text-end">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              className="record-row-action whitespace-nowrap"
                              onClick={() => setHistoryFor(cost)}
                              title={text("Xem lịch sử", "View history")}
                            >
                              <ClockCounterClockwise
                                size={15}
                                aria-hidden="true"
                              />
                              <span className="sr-only sm:not-sr-only">
                                {text("Lịch sử", "History")}
                              </span>
                            </button>
                            {canWrite && !isVoid && (
                              <>
                                <button
                                  type="button"
                                  className="record-row-action whitespace-nowrap"
                                  onClick={() => {
                                    setNotice("");
                                    setRevising(cost);
                                  }}
                                  title={text("Điều chỉnh", "Revise")}
                                >
                                  <PencilSimple size={15} aria-hidden="true" />
                                  <span className="sr-only sm:not-sr-only">
                                    {text("Sửa", "Revise")}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="record-row-action whitespace-nowrap text-accent-danger"
                                  onClick={() => {
                                    setNotice("");
                                    setVoiding(cost);
                                  }}
                                  title={text("Hủy khoản chi", "Void cost")}
                                >
                                  <Prohibit size={15} aria-hidden="true" />
                                  <span className="sr-only sm:not-sr-only">
                                    {text("Hủy", "Void")}
                                  </span>
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </RecordTable>
            )}

            <RecordPagination
              page={page}
              hasMore={data.hasMore}
              count={data.totalCount}
              onPage={setPage}
              label={text("Chi phí thu mua", "Procurement costs")}
            />
          </>
        )}
      </div>

      {creating && (
        <CostCreateDialog
          procurementId={procurementId}
          items={items}
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            setPage(1);
            setNotice(
              text("Đã ghi nhận khoản chi phí mới.", "Cost recorded successfully."),
            );
            invalidate();
          }}
        />
      )}

      {revising && (
        <CostReviseDialog
          procurementId={procurementId}
          cost={revising}
          onClose={() => setRevising(null)}
          onSaved={() => {
            setRevising(null);
            setNotice(
              text("Đã điều chỉnh khoản chi phí.", "Cost revised successfully."),
            );
            invalidate();
          }}
        />
      )}

      {voiding && (
        <CostVoidDialog
          procurementId={procurementId}
          cost={voiding}
          onClose={() => setVoiding(null)}
          onSaved={() => {
            setVoiding(null);
            setNotice(text("Đã hủy khoản chi phí.", "Cost voided successfully."));
            invalidate();
          }}
        />
      )}

      {historyFor && (
        <CostHistoryDialog
          procurementId={procurementId}
          cost={historyFor}
          onClose={() => setHistoryFor(null)}
        />
      )}
    </section>
  );
}

function CostCreateDialog({
  procurementId,
  items,
  onClose,
  onSaved,
}: {
  procurementId: string;
  items: ProcurementLineResponse[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const text = useWorkflowText();
  const titleId = useId();
  const [category, setCategory] = useState<ProcurementCostCategory>("PURCHASE");
  const [procurementItemId, setProcurementItemId] = useState(
    items[0]?.id ?? "",
  );
  const [unitPricePerKg, setUnitPricePerKg] = useState("");
  const [amount, setAmount] = useState("");
  const [occurredOn, setOccurredOn] = useState(vietnamToday());
  const [description, setDescription] = useState("");
  const [evidenceRef, setEvidenceRef] = useState("");
  const [validation, setValidation] = useState("");

  const isPurchase = category === "PURCHASE";

  const mutation = useMutation({
    mutationFn: () =>
      procurementCostEndpoints.create(procurementId, {
        deviceId: "grainledger-web",
        clientOperationId: crypto.randomUUID(),
        capturedAt: new Date().toISOString(),
        payloadSchemaVersion: 1,
        payload: {
          entityId: crypto.randomUUID(),
          category,
          procurementItemId: isPurchase ? procurementItemId : null,
          currency: "VND",
          unitPricePerKg: isPurchase ? unitPricePerKg.trim() : null,
          amount: isPurchase ? null : amount.trim(),
          occurredOn,
          description: description.trim() || null,
          evidenceRef: evidenceRef.trim() || null,
        },
      }),
    onSuccess: onSaved,
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPurchase) {
      if (!procurementItemId) {
        setValidation(
          text("Vui lòng chọn dòng lô nguồn.", "Please select a receipt line."),
        );
        return;
      }
      if (!unitPricePerKg.trim() || Number(unitPricePerKg) <= 0) {
        setValidation(
          text(
            "Vui lòng nhập đơn giá/kg lớn hơn 0.",
            "Enter a unit price per kg greater than 0.",
          ),
        );
        return;
      }
    } else if (!/^\d+$/.test(amount.trim()) || Number(amount.trim()) <= 0) {
      setValidation(
        text(
          "Số tiền phải là số nguyên dương (VND).",
          "Amount must be a positive whole VND integer.",
        ),
      );
      return;
    }
    setValidation("");
    mutation.mutate();
  }

  return (
    <RecordDialog
      title={text("Ghi nhận chi phí thu mua", "Record procurement cost")}
      titleId={titleId}
      icon={<CurrencyCircleDollar size={22} />}
      onClose={onClose}
      busy={mutation.isPending}
    >
      <form
        method="post"
        aria-labelledby={titleId}
        onSubmit={submit}
        className="space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="min-w-0">
            {text("Loại chi phí", "Category")} *
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as ProcurementCostCategory);
                setValidation("");
              }}
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {categoryLabel(cat, text)}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-0">
            {text("Ngày phát sinh", "Occurred on")} *
            <input
              type="date"
              required
              value={occurredOn}
              onChange={(e) => setOccurredOn(e.target.value)}
            />
          </label>
        </div>

        {isPurchase ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="min-w-0">
              {text("Dòng lô nguồn", "Receipt line")} *
              <select
                required
                value={procurementItemId}
                onChange={(e) => setProcurementItemId(e.target.value)}
              >
                <option value="">
                  {text("-- Chọn dòng --", "-- Select line --")}
                </option>
                {items.map((line) => (
                  <option key={line.id} value={line.id}>
                    #{line.lineNo} · {line.lotCode} ({line.netMassKg} kg)
                  </option>
                ))}
              </select>
            </label>
            <label className="min-w-0">
              {text("Đơn giá (VND / kg)", "Unit price (VND / kg)")} *
              <input
                type="number"
                min="0.01"
                step="any"
                required
                value={unitPricePerKg}
                onChange={(e) => setUnitPricePerKg(e.target.value)}
                placeholder="VD: 8500"
              />
            </label>
          </div>
        ) : (
          <label className="block">
            {text("Số tiền (VND, số nguyên)", "Amount (whole VND)")} *
            <input
              type="number"
              min="1"
              step="1"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="VD: 500000"
            />
          </label>
        )}

        <label className="block">
          {text("Diễn giải", "Description")}
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <label className="block">
          {text("Tham chiếu chứng từ", "Evidence reference")}
          <input
            type="text"
            value={evidenceRef}
            onChange={(e) => setEvidenceRef(e.target.value)}
          />
        </label>

        {validation && (
          <p role="alert" className="text-xs text-accent-danger">
            {validation}
          </p>
        )}
        <Feedback error={mutation.error} pending={mutation.isPending} />

        <footer className="record-form-footer">
          <button
            type="button"
            className="record-button"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            {text("Hủy", "Cancel")}
          </button>
          <button
            type="submit"
            className="record-button record-primary"
            disabled={mutation.isPending}
          >
            {text("Lưu chi phí", "Save cost")}
          </button>
        </footer>
      </form>
    </RecordDialog>
  );
}

function CostReviseDialog({
  procurementId,
  cost,
  onClose,
  onSaved,
}: {
  procurementId: string;
  cost: ProcurementCostDto;
  onClose: () => void;
  onSaved: () => void;
}) {
  const text = useWorkflowText();
  const titleId = useId();
  const isPurchase = cost.category === "PURCHASE";
  const [unitPricePerKg, setUnitPricePerKg] = useState(
    cost.unitPricePerKg ?? "",
  );
  const [amount, setAmount] = useState(cost.amount ?? "");
  const [occurredOn, setOccurredOn] = useState(cost.occurredOn);
  const [description, setDescription] = useState(cost.description ?? "");
  const [evidenceRef, setEvidenceRef] = useState(cost.evidenceRef ?? "");
  const [reason, setReason] = useState("");

  const mutation = useMutation({
    mutationFn: () =>
      procurementCostEndpoints.revise(procurementId, cost.id, {
        deviceId: "grainledger-web",
        clientOperationId: crypto.randomUUID(),
        capturedAt: new Date().toISOString(),
        payloadSchemaVersion: 1,
        payload: {
          expectedVersion: cost.version,
          currency: "VND",
          unitPricePerKg: isPurchase ? unitPricePerKg.trim() : null,
          amount: isPurchase ? null : amount.trim(),
          occurredOn,
          description: description.trim() || null,
          evidenceRef: evidenceRef.trim() || null,
          reason: reason.trim(),
        },
      }),
    onSuccess: onSaved,
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reason.trim()) return;
    mutation.mutate();
  }

  return (
    <RecordDialog
      title={text("Điều chỉnh chi phí", "Revise cost")}
      subtitle={categoryLabel(cost.category, text)}
      titleId={titleId}
      icon={<PencilSimple size={22} />}
      onClose={onClose}
      busy={mutation.isPending}
    >
      <form
        method="post"
        aria-labelledby={titleId}
        onSubmit={submit}
        className="space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {isPurchase ? (
            <label className="min-w-0">
              {text("Đơn giá mới (VND / kg)", "New unit price (VND / kg)")} *
              <input
                type="number"
                min="0.01"
                step="any"
                required
                value={unitPricePerKg}
                onChange={(e) => setUnitPricePerKg(e.target.value)}
              />
            </label>
          ) : (
            <label className="min-w-0">
              {text("Số tiền mới (VND)", "New amount (VND)")} *
              <input
                type="number"
                min="1"
                step="1"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
          )}
          <label className="min-w-0">
            {text("Ngày phát sinh", "Occurred on")} *
            <input
              type="date"
              required
              value={occurredOn}
              onChange={(e) => setOccurredOn(e.target.value)}
            />
          </label>
        </div>
        <label className="block">
          {text("Diễn giải", "Description")}
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <label className="block">
          {text("Tham chiếu chứng từ", "Evidence reference")}
          <input
            type="text"
            value={evidenceRef}
            onChange={(e) => setEvidenceRef(e.target.value)}
          />
        </label>
        <label className="block">
          {text("Lý do điều chỉnh", "Revision reason")} *
          <input
            type="text"
            required
            pattern=".*\S.*"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>

        <Feedback error={mutation.error} pending={mutation.isPending} />

        <footer className="record-form-footer">
          <button
            type="button"
            className="record-button"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            {text("Hủy", "Cancel")}
          </button>
          <button
            type="submit"
            className="record-button record-primary"
            disabled={mutation.isPending}
          >
            {text("Lưu điều chỉnh", "Save revision")}
          </button>
        </footer>
      </form>
    </RecordDialog>
  );
}

function CostVoidDialog({
  procurementId,
  cost,
  onClose,
  onSaved,
}: {
  procurementId: string;
  cost: ProcurementCostDto;
  onClose: () => void;
  onSaved: () => void;
}) {
  const text = useWorkflowText();
  const titleId = useId();
  const [reason, setReason] = useState("");

  const mutation = useMutation({
    mutationFn: () =>
      procurementCostEndpoints.voidCost(procurementId, cost.id, {
        deviceId: "grainledger-web",
        clientOperationId: crypto.randomUUID(),
        capturedAt: new Date().toISOString(),
        payloadSchemaVersion: 1,
        payload: {
          expectedVersion: cost.version,
          reason: reason.trim(),
        },
      }),
    onSuccess: onSaved,
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reason.trim()) return;
    mutation.mutate();
  }

  return (
    <RecordDialog
      title={text("Hủy khoản chi phí", "Void cost")}
      subtitle={categoryLabel(cost.category, text)}
      titleId={titleId}
      icon={<Prohibit size={22} className="text-accent-danger" />}
      onClose={onClose}
      busy={mutation.isPending}
    >
      <form
        method="post"
        aria-labelledby={titleId}
        onSubmit={submit}
        className="space-y-4"
      >
        <p className="text-sm text-ink-secondary">
          {text(
            "Khoản chi phí sẽ được đánh dấu đã hủy và vẫn được lưu trong lịch sử kiểm toán.",
            "This cost will be marked voided and kept in the audit history.",
          )}
        </p>
        <label className="block">
          {text("Lý do hủy", "Void reason")} *
          <input
            type="text"
            required
            pattern=".*\S.*"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <Feedback error={mutation.error} pending={mutation.isPending} />
        <footer className="record-form-footer">
          <button
            type="button"
            className="record-button"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            {text("Đóng", "Close")}
          </button>
          <button
            type="submit"
            className="record-button border-accent-danger bg-accent-danger text-white hover:bg-accent-danger/90"
            disabled={mutation.isPending}
          >
            {text("Xác nhận hủy", "Confirm void")}
          </button>
        </footer>
      </form>
    </RecordDialog>
  );
}

function CostHistoryDialog({
  procurementId,
  cost,
  onClose,
}: {
  procurementId: string;
  cost: ProcurementCostDto;
  onClose: () => void;
}) {
  const { i18n } = useTranslation();
  const text = useWorkflowText();
  const titleId = useId();
  const [page, setPage] = useState(1);

  const historyQuery = useQuery({
    queryKey: ["procurement-cost-history", procurementId, cost.id, page],
    queryFn: () =>
      procurementCostEndpoints.getHistory(procurementId, cost.id, {
        page,
        pageSize: 20,
      }),
  });

  return (
    <RecordDialog
      title={text("Lịch sử điều chỉnh chi phí", "Cost revision history")}
      subtitle={categoryLabel(cost.category, text)}
      titleId={titleId}
      icon={<ClockCounterClockwise size={22} />}
      onClose={onClose}
      wide
      dismissOnBackdrop
    >
      <RecordFeedback
        error={historyQuery.error}
        pending={historyQuery.isPending}
        label={text("Đang tải lịch sử…", "Loading history…")}
      />
      {historyQuery.data && (
        <div className="space-y-4">
          {historyQuery.data.items.length === 0 ? (
            <RecordEmpty icon={<ClockCounterClockwise size={32} />}>
              {text("Chưa có lịch sử điều chỉnh.", "No revision history.")}
            </RecordEmpty>
          ) : (
            <RecordTable labelledBy={titleId}>
              <thead>
                <tr>
                  <th scope="col">{text("Phiên bản", "Version")}</th>
                  <th scope="col">{text("Thao tác", "Action")}</th>
                  <th scope="col" className="text-end">
                    {text("Số tiền", "Amount")}
                  </th>
                  <th scope="col">{text("Lý do", "Reason")}</th>
                  <th scope="col">{text("Ghi nhận lúc", "Recorded at")}</th>
                </tr>
              </thead>
              <tbody>
                {historyQuery.data.items.map((entry) => (
                  <tr key={`${entry.id}-${entry.version}`}>
                    <td className="font-mono">v{entry.version}</td>
                    <td>
                      <StatusBadge
                        status={entry.status === "VOID" ? "HOLD" : "BALANCED"}
                        label={entry.action}
                        size="sm"
                      />
                    </td>
                    <td className="whitespace-nowrap text-end font-mono">
                      {formatVnd(entry.amount, i18n.language)}
                    </td>
                    <td className="text-xs text-ink-secondary">
                      {entry.reason || "—"}
                    </td>
                    <td className="whitespace-nowrap font-mono text-xs">
                      {new Date(entry.recordedAt).toLocaleString(i18n.language)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </RecordTable>
          )}
          <RecordPagination
            page={page}
            hasMore={historyQuery.data.hasMore}
            count={historyQuery.data.totalCount}
            onPage={setPage}
            label={text("Lịch sử chi phí", "Cost history")}
          />
        </div>
      )}
    </RecordDialog>
  );
}
