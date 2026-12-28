import { useId, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/app/store/authStore";
import {
  ClockCounterClockwise,
  PencilSimple,
  Plus,
  Scales,
  SlidersHorizontal,
  Trash,
} from "@phosphor-icons/react";
import { ApiError } from "@/api/client";
import {
  exportEndpoints,
  type ExportContainerDto,
  type ExportLimitInput,
  type ExportOrderDetail,
  type UpdateExportOrderRequest,
} from "@/api/exports";
import { Modal } from "@/shared/ui/Modal";
import { Feedback } from "@/shared/ui/Workflow";
import { MarketSelect } from "@/shared/ui/MarketSelect";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { useContainerCommand } from "../hooks/useContainerCommand";
import { useExportOrderCatalogs } from "../hooks/useExportOrderCatalogs";
import {
  exportHistoryEventLabel,
  formatExportEventActor,
  formatExportOrderEventDetail,
} from "../model/blendCodeLabels";
import { ContainerCommandFeedback } from "./ContainerCommandFeedback";
import { ExportDialogFrame } from "./ExportDialogFrame";

export type OrderMaintenance =
  | { type: "order" | "spec"; order: ExportOrderDetail; etag: string }
  | { type: "target"; container: ExportContainerDto };

type Change =
  | { type: "order"; id: string; etag: string; body: Omit<UpdateExportOrderRequest, "operationId"> }
  | { type: "spec"; id: string; etag: string; limits: ExportLimitInput[]; requiredRiceVarietyId: string | null }
  | { type: "target"; id: string; etag: string; targetMass: string; unit: string };

const decimal = String.raw`[0-9]{1,17}(\.[0-9]{1,6})?`;
const RICE_VARIETY_REQUIRED_CODES = new Set([
  "RICE",
  "POLISHED-RICE",
  "RICE_POLISHED",
]);

const fieldLabelClass =
  "flex min-w-0 flex-col gap-1.5 text-xs font-semibold text-ink-secondary";
const secondaryButtonClass =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-ink-tertiary/25 bg-surface-base px-4 py-2 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-50 dark:bg-surface-raised";
const primaryButtonClass =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-accent-primary bg-accent-primary px-5 py-2 text-xs font-semibold text-ink-inverse transition-colors hover:bg-accent-primary-dim disabled:cursor-not-allowed disabled:opacity-50";

export function ExportOrderMaintenance({
  action,
  onClose,
  onSaved,
}: {
  action: OrderMaintenance;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const title = t(`workflows.export.${action.type}`);
  const operation = useContainerCommand<Change>(
    (operationId, input) => {
      switch (input.type) {
        case "order":
          return exportEndpoints.updateOrder(input.id, { operationId, ...input.body }, input.etag);
        case "spec":
          return exportEndpoints.addSpecifications(
            input.id,
            { operationId, limits: input.limits, requiredRiceVarietyId: input.requiredRiceVarietyId },
            input.etag,
          );
        case "target":
          return exportEndpoints.updateContainer(
            input.id,
            { operationId, targetMass: input.targetMass, unit: input.unit },
            input.etag,
          );
      }
    },
    onSaved,
    {
      persistKey: `export-order-maint:${action.type}:${action.type === "target" ? action.container.id : action.order.id}`,
    },
  );
  const stale = operation.error instanceof ApiError && operation.error.status === 412;
  const close = () => {
    if (!operation.isPending) onClose();
  };
  const cancelLabel = t(
    stale || operation.uncertain ? "workflows.closeReload" : "field.seasons.cancel",
  );
  const HeaderIcon =
    action.type === "order"
      ? PencilSimple
      : action.type === "spec"
        ? SlidersHorizontal
        : Scales;

  return (
    <Modal
      isOpen
      ariaLabel={title}
      className="rounded-2xl shadow-xl"
      onClose={close}
      closeOnBackdrop={false}
    >
      <ExportDialogFrame
        kind="order-maintenance"
        title={title}
        subtitle={
          <p className="mt-0.5 font-mono text-xs text-ink-secondary">
            {"order" in action ? action.order.code : action.container.internalCode}
          </p>
        }
        icon={<HeaderIcon size={20} weight="duotone" />}
        closeLabel={t("common.close")}
        closeDisabled={operation.isPending}
        onClose={close}
      >
        <div className="space-y-4">
          <OrderEditorFields
            action={action}
            blocked={operation.isPending || operation.uncertain || stale}
            submit={operation.submit}
            cancelLabel={cancelLabel}
            cancelDisabled={operation.isPending}
            onCancel={close}
          />
          <ContainerCommandFeedback
            error={operation.error}
            uncertain={operation.uncertain}
            retry={operation.retry}
            success={operation.isSuccess}
            isPending={operation.isPending}
            restoredPending={operation.restoredPending}
            discardPending={operation.discardPending}
          />
        </div>
      </ExportDialogFrame>
    </Modal>
  );
}

function OrderEditorFields({
  action,
  blocked,
  submit,
  cancelLabel,
  cancelDisabled,
  onCancel,
}: {
  action: OrderMaintenance;
  blocked: boolean;
  submit: (input: Change) => void;
  cancelLabel: string;
  cancelDisabled: boolean;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const userKey = useAuthStore((s) => s.user?.id ?? "anon");
  const uid = useId();
  const catalogs = useExportOrderCatalogs();
  const targetId = action.type === "target" ? action.container.id : "";
  const target = useQuery({
    queryKey: ["export-target-edit", userKey, targetId],
    queryFn: () => exportEndpoints.getContainerResource(targetId),
    enabled: Boolean(targetId),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: 0,
  });
  const [limits, setLimits] = useState(() =>
    action.type === "spec"
      ? action.order.limits.map((item) => ({ ...item, key: crypto.randomUUID() }))
      : [],
  );
  const [requiredRiceVarietyId, setRequiredRiceVarietyId] = useState(() =>
    action.type === "spec" ? action.order.requiredRiceVarietyId ?? "" : "",
  );
  const [selectedMarketId, setSelectedMarketId] = useState(() =>
    action.type === "order" ? action.order.marketId : "",
  );
  const [starts, setStarts] = useState(
    action.type === "order" ? action.order.shippingFrom : "",
  );
  const [validation, setValidation] = useState("");
  const options = catalogs.data;
  const orderCommodity =
    action.type === "spec"
      ? options?.commodities.find((row) => row.id === action.order.commodityId)
      : undefined;
  const isRiceVarietyRequired = Boolean(
    orderCommodity &&
      RICE_VARIETY_REQUIRED_CODES.has(orderCommodity.code.toUpperCase()),
  );
  const container = target.data?.data;
  const etag = target.data?.etag;
  const available =
    action.type !== "target" ||
    Boolean(container?.status === "PLANNED" && etag && !target.isFetching);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked || !available || !options) return;
    const fields = new FormData(event.currentTarget);
    const value = (name: string) => String(fields.get(name) ?? "").trim();
    setValidation("");
    if (action.type === "target" && etag)
      submit({
        type: "target",
        id: action.container.id,
        etag,
        targetMass: value("mass"),
        unit: value("unit"),
      });
    if (action.type === "order")
      submit({
        type: "order",
        id: action.order.id,
        etag: action.etag,
        body: {
          marketId: value("market"),
          commodityId: value("commodity"),
          requiredMass: value("mass"),
          unit: value("unit"),
          shippingFrom: value("from"),
          shippingTo: value("to"),
        },
      });
    if (action.type === "spec") {
      if (isRiceVarietyRequired && !requiredRiceVarietyId) {
        setValidation(t("workflows.export.riceVarietyRequired"));
        return;
      }
      if (
        !limits.length ||
        new Set(limits.map((line) => line.attributeId)).size !== limits.length ||
        limits.some(
          (line) => !line.attributeId || (!line.minValue?.trim() && !line.maxValue?.trim()),
        )
      ) {
        setValidation(t("workflows.export.invalidLimits"));
        return;
      }
      submit({
        type: "spec",
        id: action.order.id,
        etag: action.etag,
        limits: limits.map(({ attributeId, minValue, maxValue }) => ({
          attributeId,
          minValue: minValue?.trim() || null,
          maxValue: maxValue?.trim() || null,
        })),
        requiredRiceVarietyId: requiredRiceVarietyId || null,
      });
    }
  }

  return (
    <>
      <Feedback
        error={catalogs.error ?? target.error}
        pending={catalogs.isPending || target.isFetching}
      />
      {action.type === "target" && container && !available && !target.isFetching && (
        <p role="alert" className="rounded-lg border border-functional-rejected-border bg-functional-rejected-bg px-3 py-2 text-xs text-accent-danger">
          {t("workflows.export.targetUnavailable")}
        </p>
      )}
      {options && available ? (
        <form method="post" onSubmit={save} className="gl-workflow space-y-4">
          <fieldset disabled={blocked} className="grid gap-3.5 sm:grid-cols-2">
            <legend className="sr-only">{t(`workflows.export.${action.type}`)}</legend>
            {action.type === "order" && (
              <>
                <label htmlFor={`${uid}-market`} className={fieldLabelClass}>
                  {t("workflows.export.market")}
                  <MarketSelect
                    id={`${uid}-market`}
                    name="market"
                    required
                    markets={options.markets}
                    value={
                      options.markets.some((row) => row.id === selectedMarketId)
                        ? selectedMarketId
                        : ""
                    }
                    onChange={setSelectedMarketId}
                    placeholder={t("workflows.choose")}
                    format="name"
                  />
                </label>
                <label htmlFor={`${uid}-commodity`} className={fieldLabelClass}>
                  {t("workflows.export.commodity")}
                  <select
                    id={`${uid}-commodity`}
                    name="commodity"
                    required
                    defaultValue={
                      options.commodities.some((row) => row.id === action.order.commodityId)
                        ? action.order.commodityId
                        : ""
                    }
                  >
                    <option value="">{t("workflows.choose")}</option>
                    {options.commodities.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label htmlFor={`${uid}-from`} className={fieldLabelClass}>
                  {t("workflows.export.from")}
                  <input
                    id={`${uid}-from`}
                    name="from"
                    type="date"
                    value={starts}
                    onChange={(event) => setStarts(event.target.value)}
                    required
                  />
                </label>
                <label htmlFor={`${uid}-to`} className={fieldLabelClass}>
                  {t("workflows.export.to")}
                  <input
                    id={`${uid}-to`}
                    name="to"
                    type="date"
                    min={starts}
                    defaultValue={action.order.shippingTo}
                    required
                  />
                </label>
              </>
            )}
            {action.type !== "spec" && (
              <>
                <label htmlFor={`${uid}-mass`} className={fieldLabelClass}>
                  {t("workflows.export.mass")}
                  <input
                    id={`${uid}-mass`}
                    name="mass"
                    required
                    inputMode="decimal"
                    pattern={decimal}
                    className="font-mono"
                    defaultValue={
                      action.type === "order"
                        ? action.order.originalMass ?? action.order.requiredMassKg
                        : container?.originalMass
                    }
                  />
                </label>
                <label htmlFor={`${uid}-unit`} className={fieldLabelClass}>
                  {t("workflows.export.unit")}
                  <select
                    id={`${uid}-unit`}
                    name="unit"
                    required
                    defaultValue={
                      action.type === "order"
                        ? (action.order.originalUnit ?? "KG").toUpperCase()
                        : container?.originalUnit?.toUpperCase()
                    }
                  >
                    <option value="">{t("workflows.choose")}</option>
                    {options.units.map((row) => (
                      <option key={row.id} value={row.code.toUpperCase()}>
                        {row.name} ({row.code.toUpperCase()})
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {action.type === "spec" && (
              <div className="space-y-3 sm:col-span-2">
                <label htmlFor={`${uid}-rice-variety`} className={fieldLabelClass}>
                  {t("workflows.export.riceVariety")}
                  <select
                    id={`${uid}-rice-variety`}
                    name="requiredRiceVarietyId"
                    value={requiredRiceVarietyId}
                    onChange={(event) => setRequiredRiceVarietyId(event.target.value)}
                    required={isRiceVarietyRequired}
                  >
                    <option value="">{t("workflows.choose")}</option>
                    {options.riceVarieties.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.name} ({row.code})
                      </option>
                    ))}
                  </select>
                </label>
                {limits.map((line, index) => (
                  <fieldset
                    key={line.key}
                    className="grid gap-3 rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-3.5 sm:grid-cols-2 dark:bg-surface-overlay/25"
                  >
                    <legend className="px-1 text-xs font-semibold text-ink-primary">
                      {t("workflows.export.limit", { number: index + 1 })}
                    </legend>
                    <label
                      htmlFor={`${line.key}-attribute`}
                      className={`${fieldLabelClass} sm:col-span-2`}
                    >
                      {t("workflows.export.attribute")}
                      <select
                        id={`${line.key}-attribute`}
                        value={line.attributeId}
                        onChange={(event) =>
                          setLimits(
                            limits.map((item) =>
                              item.key === line.key
                                ? { ...item, attributeId: event.target.value }
                                : item,
                            ),
                          )
                        }
                        required
                      >
                        <option value="">{t("workflows.choose")}</option>
                        {options.attributes.map((row) => (
                          <option key={row.id} value={row.id}>
                            {row.name} ({row.unit})
                          </option>
                        ))}
                      </select>
                    </label>
                    {(["minValue", "maxValue"] as const).map((bound) => (
                      <label
                        key={bound}
                        htmlFor={`${line.key}-${bound}`}
                        className={fieldLabelClass}
                      >
                        {t(`workflows.export.${bound}`)}
                        <input
                          id={`${line.key}-${bound}`}
                          inputMode="decimal"
                          className="font-mono"
                          value={line[bound] ?? ""}
                          onChange={(event) =>
                            setLimits(
                              limits.map((item) =>
                                item.key === line.key
                                  ? { ...item, [bound]: event.target.value }
                                  : item,
                              ),
                            )
                          }
                        />
                      </label>
                    ))}
                    <div className="flex justify-end sm:col-span-2">
                      <button
                        type="button"
                        onClick={() =>
                          setLimits(limits.filter((item) => item.key !== line.key))
                        }
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-functional-rejected-border px-3 py-1.5 text-xs font-semibold text-accent-danger transition-colors hover:bg-functional-rejected-bg"
                      >
                        <Trash size={13} aria-hidden="true" />
                        <span>{t("workflows.remove")}</span>
                      </button>
                    </div>
                  </fieldset>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setLimits([
                      ...limits,
                      {
                        key: crypto.randomUUID(),
                        attributeId: "",
                        minValue: null,
                        maxValue: null,
                      },
                    ])
                  }
                  className={secondaryButtonClass}
                >
                  <Plus size={14} weight="bold" aria-hidden="true" />
                  <span>{t("workflows.export.addLimit")}</span>
                </button>
              </div>
            )}
          </fieldset>
          {validation && (
            <p
              role="alert"
              className="rounded-lg border border-functional-rejected-border bg-functional-rejected-bg px-3 py-2 text-xs text-accent-danger"
            >
              {validation}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-ink-tertiary/15 pt-4">
            <button
              type="button"
              onClick={onCancel}
              disabled={cancelDisabled}
              className={secondaryButtonClass}
            >
              {cancelLabel}
            </button>
            <button
              type="submit"
              disabled={blocked}
              className={primaryButtonClass}
            >
              {t("field.seasons.save")}
            </button>
          </div>
        </form>
      ) : (
        <div className="flex justify-end border-t border-ink-tertiary/15 pt-4">
          <button
            type="button"
            onClick={onCancel}
            disabled={cancelDisabled}
            className={secondaryButtonClass}
          >
            {cancelLabel}
          </button>
        </div>
      )}
    </>
  );
}

export function ExportOrderHistory({ orderId }: { orderId: string }) {
  const { t, i18n } = useTranslation();
  const text = useWorkflowText();
  const userKey = useAuthStore((s) => s.user?.id ?? "anon");
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const history = useQuery({
    queryKey: ["export-order-history", userKey, orderId, page],
    queryFn: () => exportEndpoints.getOrderHistory(orderId, { page, pageSize: 20 }),
    enabled: open,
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
        <span>{t("workflows.export.history")}</span>
      </summary>
      {open && (
        <div className="space-y-3 border-t border-ink-tertiary/15 pt-3">
          <Feedback error={history.error} pending={history.isPending} />
          {history.data?.items.length === 0 && (
            <p className="text-ink-secondary">{t("workflows.empty")}</p>
          )}
          <ol className="divide-y divide-ink-tertiary/15">
            {history.data?.items.map((event, index) => {
              const normalizedAction = event.action
                .trim()
                .toUpperCase()
                .replace(/-/g, "_");
              const fallbackLabel = exportHistoryEventLabel(event.action, text);
              const label = t(`workflows.export.event.${normalizedAction}`, {
                defaultValue: fallbackLabel,
              });
              const detail = formatExportOrderEventDetail(
                normalizedAction,
                event.snapshot,
                text,
              );
              const actor = formatExportEventActor(event.actorName, text);

              return (
                <li key={`${event.recordedAt}:${index}`} className="space-y-1 py-2.5">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <p className="font-semibold text-ink-primary">{label}</p>
                    {detail && (
                      <span className="text-xs font-medium text-ink-secondary">
                        {detail}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-ink-secondary">
                    {actor} ·{" "}
                    <time dateTime={event.recordedAt}>
                      {date.format(new Date(event.recordedAt))}
                    </time>
                  </p>
                </li>
              );
            })}
          </ol>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={page === 1 || history.isFetching}
              onClick={() => setPage(page - 1)}
              className="inline-flex min-h-9 items-center justify-center rounded-full border border-ink-tertiary/25 bg-surface-base px-3.5 py-1.5 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-50 dark:bg-surface-raised"
            >
              {t("field.seasons.prev")}
            </button>
            <button
              type="button"
              disabled={!history.data?.hasMore || history.isFetching}
              onClick={() => setPage(page + 1)}
              className="inline-flex min-h-9 items-center justify-center rounded-full border border-ink-tertiary/25 bg-surface-base px-3.5 py-1.5 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-50 dark:bg-surface-raised"
            >
              {t("field.seasons.next")}
            </button>
          </div>
        </div>
      )}
    </details>
  );
}

export function ExportOrderSpecificationHistory({
  orderId,
}: {
  orderId: string;
}) {
  const { i18n } = useTranslation();
  const text = useWorkflowText();
  const userKey = useAuthStore((s) => s.user?.id ?? "anon");
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const specs = useQuery({
    queryKey: ["export-order-specifications", userKey, orderId, page],
    queryFn: () =>
      exportEndpoints.getSpecifications(orderId, { page, pageSize: 10 }),
    enabled: open,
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
        <span>
          {text(
            "Lịch sử phiên bản chỉ tiêu",
            "Specification version history",
          )}
        </span>
      </summary>
      {open && (
        <div className="space-y-3 border-t border-ink-tertiary/15 pt-3">
          <Feedback error={specs.error} pending={specs.isPending} />
          {specs.data?.items.length === 0 && (
            <p className="text-ink-secondary">
              {text("Chưa có phiên bản chỉ tiêu nào.", "No specification versions yet.")}
            </p>
          )}
          <ol className="space-y-3">
            {specs.data?.items.map((spec) => (
              <li
                key={spec.versionNo}
                className="space-y-2 rounded-lg border border-ink-tertiary/15 bg-surface-base p-3 dark:bg-surface-raised"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-ink-primary">
                    v{spec.versionNo}
                  </span>
                  <time
                    dateTime={spec.recordedAt}
                    className="text-[11px] text-ink-secondary"
                  >
                    {date.format(new Date(spec.recordedAt))}
                  </time>
                </div>
                {spec.requiredRiceVarietyName && (
                  <p className="text-[11px] text-ink-secondary">
                    {text("Giống yêu cầu", "Required variety")}:{" "}
                    <strong className="text-ink-primary">
                      {spec.requiredRiceVarietyName}
                    </strong>
                  </p>
                )}
                {spec.limits.length > 0 ? (
                  <ul className="space-y-1">
                    {spec.limits.map((limit) => (
                      <li
                        key={limit.attributeId}
                        className="flex flex-wrap justify-between gap-2 border-t border-ink-tertiary/10 pt-1 text-[11px]"
                      >
                        <span className="text-ink-primary">
                          {limit.attributeName ??
                            limit.attributeCode ??
                            limit.attributeId}
                        </span>
                        <span className="font-mono text-ink-secondary">
                          {limit.minValue ?? "—"} … {limit.maxValue ?? "—"}{" "}
                          {limit.unit ?? ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[11px] text-ink-secondary">
                    {text("Không có giới hạn chỉ tiêu.", "No attribute limits.")}
                  </p>
                )}
              </li>
            ))}
          </ol>
          {(page > 1 || specs.data?.hasMore) && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={page === 1 || specs.isFetching}
                onClick={() => setPage(page - 1)}
                className="inline-flex min-h-9 items-center justify-center rounded-full border border-ink-tertiary/25 bg-surface-base px-3.5 py-1.5 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-50 dark:bg-surface-raised"
              >
                {text("Trang trước", "Previous")}
              </button>
              <button
                type="button"
                disabled={!specs.data?.hasMore || specs.isFetching}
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
