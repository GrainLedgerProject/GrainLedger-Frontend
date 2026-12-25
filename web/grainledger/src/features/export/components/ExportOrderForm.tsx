import { useEffect, useId, useState, type FormEvent } from "react";
import { Link, useInRouterContext } from "react-router-dom";
import { Decimal } from "@/shared/utils/decimalMass";
import {
  exportEndpoints,
  type CreateExportOrderRequest,
  type ExportLimitInput,
} from "@/api/exports";
import { useAuthStore } from "@/app/store/authStore";
import { catalogsPaths } from "@/features/catalogs/paths";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { useExportCommand } from "../hooks/useExportCommand";
import { useExportOrderCatalogs } from "../hooks/useExportOrderCatalogs";
import { ContainerCommandFeedback } from "./ContainerCommandFeedback";
import {
  Calendar,
  Export,
  Globe,
  Plus,
  ShieldCheck,
  Trash,
  Truck,
} from "@phosphor-icons/react";

interface DraftLimitRow extends ExportLimitInput {
  key: string;
}

const newLimit = (): DraftLimitRow => ({
  key: crypto.randomUUID(),
  attributeId: "",
  minValue: null,
  maxValue: null,
});

interface DraftContainerRow {
  key: string;
  targetMass: string;
}

const newContainerRow = (targetMass = ""): DraftContainerRow => ({
  key: crypto.randomUUID(),
  targetMass,
});

function parsePositiveDecimal(raw: string): Decimal | null {
  const trimmed = raw.trim();
  if (!trimmed || !/^\d+(\.\d+)?$/.test(trimmed)) return null;
  try {
    const val = new Decimal(trimmed);
    return val.gt(0) ? val : null;
  } catch {
    return null;
  }
}

const RICE_VARIETY_REQUIRED_CODES = new Set([
  "RICE",
  "POLISHED-RICE",
  "RICE_POLISHED",
]);

const inputClass =
  "w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised";
const labelClass = "block text-xs font-semibold text-ink-secondary mb-1.5";
const wrappedLabelClass =
  "flex min-w-0 flex-col gap-1.5 text-xs font-semibold text-ink-secondary";

export function ExportOrderForm({
  saved,
  onBusyChange,
  embedded = false,
}: {
  saved: (id: string) => void | Promise<void>;
  onBusyChange?: (busy: boolean) => void;
  embedded?: boolean;
}) {
  const text = useWorkflowText();
  const inRouter = useInRouterContext();
  const user = useAuthStore((s) => s.user);
  const canConfigureCatalogs = Boolean(
    user?.role === "MILL_ADMIN" ||
      user?.permissions.includes("catalogs.manage") ||
      user?.permissions.includes("platform.configure"),
  );
  const uid = useId();
  const [selectedCommodityId, setSelectedCommodityId] = useState("");
  const [requiredRiceVarietyId, setRequiredRiceVarietyId] = useState("");
  const [requiredMass, setRequiredMass] = useState("");
  const [unit, setUnit] = useState("");
  const [shippingFrom, setShippingFrom] = useState("");
  const [containers, setContainers] = useState<DraftContainerRow[]>(() => [
    newContainerRow(),
  ]);
  const [limits, setLimits] = useState([newLimit()]);

  const catalogs = useExportOrderCatalogs();
  const activeUnit = (unit || catalogs.data?.units[0]?.code || "KG").toUpperCase();
  const requiredDecimal = parsePositiveDecimal(requiredMass);
  const totalAllocated = containers.reduce((sum, row) => {
    const val = parsePositiveDecimal(row.targetMass);
    return val ? sum.plus(val) : sum;
  }, new Decimal(0));
  const remainingMass = requiredDecimal
    ? requiredDecimal.minus(totalAllocated)
    : null;
  const overAllocated = Boolean(remainingMass && remainingMass.lt(0));
  const selectedCommodity = catalogs.data?.commodities.find(
    (item) => item.id === selectedCommodityId,
  );
  const isRiceVarietyRequired = Boolean(
    selectedCommodity &&
      RICE_VARIETY_REQUIRED_CODES.has(selectedCommodity.code.toUpperCase()),
  );

  const create = useExportCommand(
    async (operationId, body: Omit<CreateExportOrderRequest, "operationId">) => {
      const result = await exportEndpoints.createOrder({
        ...body,
        operationId,
      });
      await saved(result.id);
    },
    () => {},
    { persistKey: "export-order:create" },
  );
  useEffect(() => { onBusyChange?.(create.isPending); }, [create.isPending, onBusyChange]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.currentTarget
      .querySelectorAll("input, select")
      .forEach((field) =>
        (field as HTMLInputElement | HTMLSelectElement).setCustomValidity(""),
      );
    if (!event.currentTarget.reportValidity()) return;
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();
    const required = new Decimal(value("requiredMass"));
    const factor =
      value("unit") === "T" ? "1000" : value("unit") === "G" ? "0.001" : "1";

    const massFieldNames = [
      "requiredMass",
      ...containers.map((_, i) => `containerTarget-${i}`),
    ];
    for (const name of massFieldNames) {
      const field = event.currentTarget.elements.namedItem(
        name,
      ) as HTMLInputElement | null;
      if (!field) continue;
      const kg = new Decimal(value(name)).times(factor);
      field.setCustomValidity(
        kg.lte(0) ||
          kg.gt("99999999999999.999999") ||
          kg.decimalPlaces() > 6
          ? text(
              "Nhập khối lượng dương, quy đổi ra kg với tối đa 6 chữ số thập phân.",
              "Enter a positive mass that converts exactly to kg with at most 6 decimal places.",
            )
          : "",
      );
    }
    if (!event.currentTarget.reportValidity()) return;

    const totalTarget = containers.reduce(
      (sum, row) => sum.plus(new Decimal(row.targetMass.trim())),
      new Decimal(0),
    );
    const lastContainerField = event.currentTarget.elements.namedItem(
      `containerTarget-${containers.length - 1}`,
    ) as HTMLInputElement | null;
    if (lastContainerField) {
      lastContainerField.setCustomValidity(
        totalTarget.gt(required)
          ? containers.length === 1
            ? text(
                "Mục tiêu container không được vượt khối lượng hợp đồng.",
                "The container target cannot exceed the contract mass.",
              )
            : text(
                "Tổng khối lượng mục tiêu các container không được vượt khối lượng hợp đồng.",
                "Total container target mass cannot exceed the contract mass.",
              )
          : "",
      );
    }
    if (!event.currentTarget.reportValidity()) return;

    const varietyField = event.currentTarget.elements.namedItem(
      "requiredRiceVarietyId",
    ) as HTMLSelectElement | null;
    const varietyId = value("requiredRiceVarietyId");
    if (varietyField) {
      varietyField.setCustomValidity(
        isRiceVarietyRequired && !varietyId
          ? text(
              "Vui lòng chọn giống lúa yêu cầu cho đơn hàng gạo.",
              "Choose the rice variety required by this order.",
            )
          : "",
      );
    }
    if (!event.currentTarget.reportValidity()) return;

    const seenAttributes = new Set<string>();
    for (let i = 0; i < limits.length; i++) {
      const row = limits[i];
      const attrField = event.currentTarget.elements.namedItem(
        `limitAttribute-${i}`,
      ) as HTMLSelectElement | null;
      const minField = event.currentTarget.elements.namedItem(
        `limitMin-${i}`,
      ) as HTMLInputElement | null;
      const maxField = event.currentTarget.elements.namedItem(
        `limitMax-${i}`,
      ) as HTMLInputElement | null;
      if (row.attributeId) {
        if (seenAttributes.has(row.attributeId)) {
          attrField?.setCustomValidity(
            text(
              "Không được chọn trùng chỉ tiêu chất lượng.",
              "Duplicate quality attributes are not allowed.",
            ),
          );
          event.currentTarget.reportValidity();
          return;
        }
        seenAttributes.add(row.attributeId);
      }
      const minRaw = row.minValue?.trim() ?? "";
      const maxRaw = row.maxValue?.trim() ?? "";
      const numericPattern = /^-?\d+(\.\d+)?$/;
      if (minRaw && !numericPattern.test(minRaw)) {
        minField?.setCustomValidity(
          text("Giá trị số không hợp lệ.", "Invalid numeric value."),
        );
        event.currentTarget.reportValidity();
        return;
      }
      if (maxRaw && !numericPattern.test(maxRaw)) {
        maxField?.setCustomValidity(
          text("Giá trị số không hợp lệ.", "Invalid numeric value."),
        );
        event.currentTarget.reportValidity();
        return;
      }
      if (minRaw && maxRaw && new Decimal(minRaw).gt(new Decimal(maxRaw))) {
        maxField?.setCustomValidity(
          text(
            "Giới hạn trên phải lớn hơn hoặc bằng giới hạn dưới.",
            "Maximum must be greater than or equal to minimum.",
          ),
        );
        event.currentTarget.reportValidity();
        return;
      }
    }

    create.submit({
      marketId: value("market"),
      commodityId: value("commodity"),
      requiredRiceVarietyId: varietyId || null,
      requiredMass: value("requiredMass"),
      unit: value("unit"),
      shippingFrom: value("from"),
      shippingTo: value("to"),
      limits: limits.map((row) => ({
        attributeId: row.attributeId,
        minValue: row.minValue?.trim() || null,
        maxValue: row.maxValue?.trim() || null,
      })),
      containers: containers.map((row) => ({
        targetMass: row.targetMass.trim(),
        unit: value("unit"),
      })),
    });
  }

  function updateLimit(index: number, patch: Partial<ExportLimitInput>) {
    setLimits((rows) =>
      rows.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );
  }

  function updateContainer(key: string, targetMass: string) {
    setContainers((rows) =>
      rows.map((row) => (row.key === key ? { ...row, targetMass } : row)),
    );
  }

  function fillRemainingContainer() {
    if (!remainingMass || remainingMass.lte(0)) return;
    const nextMass = remainingMass.toString();
    setContainers((rows) => {
      const last = rows.at(-1);
      if (last && !last.targetMass.trim()) {
        return rows.map((row, index) =>
          index === rows.length - 1 ? { ...row, targetMass: nextMass } : row,
        );
      }
      return [...rows, newContainerRow(nextMass)];
    });
  }

  return (
    <section
      aria-label={text("Tạo đơn xuất khẩu", "Create export order")}
      className={
        embedded
          ? "space-y-6"
          : "rounded-2xl border border-ink-tertiary/20 bg-surface-base dark:bg-surface-raised p-6 shadow-sm space-y-6"
      }
    >
      {!embedded && (
        <div className="flex items-center gap-3 border-b border-ink-tertiary/15 pb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-primary/10 text-accent-primary">
            <Export size={22} weight="bold" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-ink-primary">
              {text("Tạo đơn xuất khẩu", "Create export order")}
            </h2>
            <p className="text-xs text-ink-secondary">
              {text(
                "Khai báo thông tin hợp đồng xuất khẩu, lịch trình và các chỉ tiêu kỹ thuật cam kết.",
                "Define export contract specifications, delivery timeline and quality requirements.",
              )}
            </p>
          </div>
        </div>
      )}

      <Feedback pending={catalogs.isPending} error={catalogs.error} />

      {catalogs.data && (() => {
        const missingCatalogs: string[] = [];
        if (!catalogs.data.markets.length) missingCatalogs.push(text("Thị trường", "Markets"));
        if (!catalogs.data.commodities.length) missingCatalogs.push(text("Hàng hóa", "Commodities"));
        if (!catalogs.data.units.length) missingCatalogs.push(text("Đơn vị khối lượng", "Mass units"));
        if (!catalogs.data.attributes.length) missingCatalogs.push(text("Chỉ tiêu chất lượng", "Quality attributes"));
        if (isRiceVarietyRequired && !catalogs.data.riceVarieties.length) {
          missingCatalogs.push(text("Giống lúa", "Rice varieties"));
        }
        return missingCatalogs.length > 0 ? (
          <div
            role="status"
            className="rounded-xl border border-functional-stale-border/40 bg-functional-stale-bg p-3.5 text-xs text-accent-warning"
          >
            <p className="font-semibold">
              {text(
                `Chưa có dữ liệu danh mục bắt buộc: ${missingCatalogs.join(", ")}.`,
                `Missing required master data: ${missingCatalogs.join(", ")}.`,
              )}
            </p>
            <p className="mt-1 text-ink-secondary">
              {canConfigureCatalogs ? (
                <>
                  {text("Vui lòng thiết lập tại ", "Please configure them in ")}
                  {inRouter ? (
                    <Link to={catalogsPaths.masterData} className="font-semibold text-accent-primary underline">
                      {text("Danh mục chuẩn", "Master Data")}
                    </Link>
                  ) : (
                    <a href={catalogsPaths.masterData} className="font-semibold text-accent-primary underline">
                      {text("Danh mục chuẩn", "Master Data")}
                    </a>
                  )}
                  .
                </>
              ) : (
                text(
                  "Vui lòng liên hệ quản trị viên để cấu hình các danh mục chuẩn còn thiếu trước khi tạo đơn.",
                  "Please contact an administrator to configure the missing master data catalogs before creating an order.",
                )
              )}
            </p>
          </div>
        ) : null;
      })()}

      {catalogs.data && (
        <form
          aria-label={text("Tạo đơn xuất khẩu", "Create export order")}
          onSubmit={submit}
          onInput={(e) =>
            e.currentTarget
              .querySelectorAll("input, select")
              .forEach((field) =>
                (field as HTMLInputElement | HTMLSelectElement).setCustomValidity(""),
              )
          }
        >
          <fieldset disabled={create.isPending} className="space-y-6">
            <legend className="sr-only">
              {text("Nhu cầu xuất khẩu", "Export demand")}
            </legend>

            {/* Contract & Commodity Group */}
            <div className="space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-accent-primary flex items-center gap-2">
                <Globe size={16} />
                <span>{text("Hợp đồng & Hàng hóa", "Contract & Commodity")}</span>
              </h3>

              <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
                <div>
                  <label className={wrappedLabelClass}>
                    <span>{text("Thị trường", "Market")}</span>
                    <select
                      required
                      name="market"
                      defaultValue=""
                      className={inputClass}
                    >
                      <option value="">
                        {text("— Chọn thị trường đích —", "— Select market —")}
                      </option>
                      {catalogs.data.markets.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div>
                  <label className={wrappedLabelClass}>
                    <span>{text("Hàng hóa", "Commodity")}</span>
                    <select
                      required
                      name="commodity"
                      value={selectedCommodityId}
                      onChange={(e) => setSelectedCommodityId(e.target.value)}
                      className={inputClass}
                    >
                      <option value="">
                        {text("— Chọn loại hàng hóa —", "— Select commodity —")}
                      </option>
                      {catalogs.data.commodities.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="sm:col-span-2">
                  <label className={wrappedLabelClass}>
                    <span>
                      {text("Giống lúa yêu cầu", "Required rice variety")}
                      {isRiceVarietyRequired && (
                        <span className="ms-1 text-accent-danger">*</span>
                      )}
                    </span>
                    <select
                      required={isRiceVarietyRequired}
                      name="requiredRiceVarietyId"
                      value={requiredRiceVarietyId}
                      onChange={(e) => setRequiredRiceVarietyId(e.target.value)}
                      className={inputClass}
                    >
                      <option value="">
                        {isRiceVarietyRequired
                          ? text(
                              "— Chọn giống lúa yêu cầu —",
                              "— Select required rice variety —",
                            )
                          : text(
                              "— Không bắt buộc / chọn giống lúa —",
                              "— Optional / select rice variety —",
                            )}
                      </option>
                      {catalogs.data.riceVarieties.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name} ({x.code})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div>
                  <label htmlFor={`${uid}-mass`} className={labelClass}>
                    {text("Khối lượng hợp đồng", "Required mass")}
                  </label>
                  <input
                    id={`${uid}-mass`}
                    required
                    name="requiredMass"
                    inputMode="decimal"
                    pattern="[0-9]+([.][0-9]{1,6})?"
                    placeholder="24000"
                    value={requiredMass}
                    onChange={(e) => setRequiredMass(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>

                <div>
                  <label className={wrappedLabelClass}>
                    <span>{text("Đơn vị khối lượng", "Mass unit")}</span>
                    <select
                      required
                      name="unit"
                      value={activeUnit}
                      onChange={(e) => setUnit(e.target.value)}
                      className={inputClass}
                    >
                      {catalogs.data.units.map((x) => (
                        <option key={x.id} value={x.code.toUpperCase()}>
                          {x.code.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            </div>

            {/* Shipping Window */}
            <div className="space-y-4 pt-2 border-t border-ink-tertiary/10">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-accent-primary flex items-center gap-2">
                <Calendar size={16} />
                <span>{text("Thời gian giao hàng", "Shipping timeline")}</span>
              </h3>

              <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
                <div>
                  <label htmlFor={`${uid}-from`} className={labelClass}>
                    {text("Giao hàng từ ngày", "Shipping from")}
                  </label>
                  <input
                    id={`${uid}-from`}
                    required
                    name="from"
                    type="date"
                    value={shippingFrom}
                    onChange={(e) => setShippingFrom(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor={`${uid}-to`} className={labelClass}>
                    {text("Giao hàng đến ngày", "Shipping to")}
                  </label>
                  <input
                    id={`${uid}-to`}
                    required
                    name="to"
                    type="date"
                    min={shippingFrom || undefined}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            {/* Container Allocations */}
            <div className="space-y-4 pt-2 border-t border-ink-tertiary/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-accent-primary flex items-center gap-2">
                  <Truck size={16} />
                  <span>{text("Phân bổ container", "Container allocations")}</span>
                </h3>

                <button
                  type="button"
                  onClick={() =>
                    setContainers((rows) => [...rows, newContainerRow()])
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-raised dark:bg-surface-base hover:bg-accent-primary/10 text-accent-primary text-xs font-semibold border border-ink-tertiary/20 hover:border-accent-primary/30 transition-all"
                >
                  <Plus size={14} weight="bold" aria-hidden="true" />
                  <span>{text("Thêm container", "Add container")}</span>
                </button>
              </div>

              {requiredDecimal && remainingMass && (
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                    overAllocated
                      ? "border-functional-rejected-border bg-functional-rejected-bg/40 text-accent-danger"
                      : "border-ink-tertiary/15 bg-surface-raised/50 text-ink-secondary dark:bg-surface-overlay/30"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span>
                      {text("Tổng mục tiêu", "Total allocated")}:{" "}
                      <strong className="font-mono text-ink-primary">
                        {totalAllocated.toString()} / {requiredDecimal.toString()}{" "}
                        {activeUnit}
                      </strong>
                    </span>
                    {overAllocated ? (
                      <span className="font-semibold text-accent-danger">
                        {text("Vượt khối lượng hợp đồng", "Exceeds contract mass")}:{" "}
                        <span className="font-mono">
                          {remainingMass.abs().toString()} {activeUnit}
                        </span>
                      </span>
                    ) : (
                      <span>
                        {text("Còn lại chưa chia", "Remaining unallocated")}:{" "}
                        <strong className="font-mono text-ink-primary">
                          {remainingMass.toString()} {activeUnit}
                        </strong>
                      </span>
                    )}
                  </div>
                  {remainingMass.gt(0) && (
                    <button
                      type="button"
                      onClick={fillRemainingContainer}
                      className="rounded-lg border border-accent-primary/30 bg-accent-primary/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-accent-primary transition-colors hover:bg-accent-primary/20"
                    >
                      {text(
                        "Thêm container phần còn lại",
                        "Add remaining container",
                      )}
                    </button>
                  )}
                </div>
              )}

              <div className="space-y-3">
                {containers.map((row, i) => (
                  <div
                    key={row.key}
                    className="rounded-xl border border-ink-tertiary/20 bg-surface-raised/40 p-3.5 dark:bg-surface-overlay/20"
                  >
                    <div className="flex flex-wrap items-end gap-3">
                      <div className="min-w-0 flex-1">
                        <label
                          htmlFor={`${uid}-container-${row.key}`}
                          className={labelClass}
                        >
                          {i === 0
                            ? text(
                                "Khối lượng mục tiêu của container đầu tiên",
                                "First container target mass",
                              )
                            : text(
                                `Khối lượng mục tiêu của container ${i + 1}`,
                                `Container ${i + 1} target mass`,
                              )}
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            id={`${uid}-container-${row.key}`}
                            required
                            name={`containerTarget-${i}`}
                            inputMode="decimal"
                            pattern="[0-9]+([.][0-9]{1,6})?"
                            placeholder="24000"
                            value={row.targetMass}
                            onChange={(e) =>
                              updateContainer(row.key, e.target.value)
                            }
                            className={`${inputClass} font-mono`}
                          />
                          <span className="shrink-0 rounded-lg border border-ink-tertiary/20 bg-surface-base px-2.5 py-2 font-mono text-xs font-semibold text-ink-secondary dark:bg-surface-raised">
                            {activeUnit}
                          </span>
                        </div>
                      </div>
                      {containers.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setContainers((rows) =>
                              rows.filter((item) => item.key !== row.key),
                            )
                          }
                          className="inline-flex h-[34px] shrink-0 items-center gap-1 rounded-lg border border-functional-rejected-border px-2.5 text-xs font-semibold text-accent-danger transition-colors hover:bg-functional-rejected-bg"
                        >
                          <Trash size={13} aria-hidden="true" />
                          <span>{text("Xóa container", "Remove container")}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Quality Limits */}
            <div className="space-y-4 pt-2 border-t border-ink-tertiary/10">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-accent-primary flex items-center gap-2">
                  <ShieldCheck size={16} />
                  <span>{text("Chỉ tiêu chất lượng", "Quality limits")}</span>
                </h3>

                <button
                  type="button"
                  onClick={() => setLimits([...limits, newLimit()])}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-raised dark:bg-surface-base hover:bg-accent-primary/10 text-accent-primary text-xs font-semibold border border-ink-tertiary/20 hover:border-accent-primary/30 transition-all"
                >
                  <Plus size={14} weight="bold" />
                  <span>{text("Thêm chỉ tiêu", "Add limit")}</span>
                </button>
              </div>

              <div className="space-y-3">
                {limits.map((row, i) => {
                  const chosenElsewhere = new Set(
                    limits
                      .filter((_, n) => n !== i)
                      .map((item) => item.attributeId)
                      .filter(Boolean),
                  );
                  return (
                  <fieldset
                    key={row.key}
                    className="rounded-xl border border-ink-tertiary/20 bg-surface-raised/40 p-4 space-y-3 dark:bg-surface-overlay/20"
                  >
                    <legend className="sr-only">
                      {text("Chỉ tiêu chất lượng", "Quality limit")} {i + 1}
                    </legend>

                    <div className="flex items-center justify-between gap-2">
                      <span
                        aria-hidden="true"
                        className="text-xs font-semibold text-ink-primary"
                      >
                        {text("Chỉ tiêu chất lượng", "Quality limit")} {i + 1}
                      </span>
                      {limits.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setLimits(limits.filter((_, n) => n !== i))
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-accent-danger hover:text-accent-danger/80"
                        >
                          <Trash size={12} aria-hidden="true" />
                          <span>{text("Xóa chỉ tiêu", "Remove limit")}</span>
                        </button>
                      )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
                      <div>
                        <label className={wrappedLabelClass}>
                          <span>{text("Thuộc tính", "Attribute")}</span>
                          <select
                            name={`limitAttribute-${i}`}
                            required
                            value={row.attributeId}
                            onChange={(e) =>
                              updateLimit(i, { attributeId: e.target.value })
                            }
                            className={inputClass}
                          >
                            <option value="">
                              {text("— Chọn chỉ tiêu —", "— Select attribute —")}
                            </option>
                            {catalogs.data.attributes.map((x) => (
                              <option
                                key={x.id}
                                value={x.id}
                                disabled={chosenElsewhere.has(x.id)}
                              >
                                {x.name} ({x.unit})
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <div>
                        <label className={wrappedLabelClass}>
                          <span>{text("Giới hạn dưới", "Minimum")}</span>
                          <input
                            name={`limitMin-${i}`}
                            inputMode="decimal"
                            required={!row.maxValue}
                            value={row.minValue ?? ""}
                            onChange={(e) =>
                              updateLimit(i, {
                                minValue: e.target.value || null,
                              })
                            }
                            placeholder={text("Giá trị tối thiểu", "Minimum value")}
                            className={`${inputClass} font-mono`}
                          />
                        </label>
                      </div>

                      <div>
                        <label className={wrappedLabelClass}>
                          <span>{text("Giới hạn trên", "Maximum")}</span>
                          <input
                            name={`limitMax-${i}`}
                            inputMode="decimal"
                            required={!row.minValue}
                            value={row.maxValue ?? ""}
                            onChange={(e) =>
                              updateLimit(i, {
                                maxValue: e.target.value || null,
                              })
                            }
                            placeholder={text("Giá trị tối đa", "Maximum value")}
                            className={`${inputClass} font-mono`}
                          />
                        </label>
                      </div>
                    </div>
                  </fieldset>
                  );
                })}
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-ink-tertiary/15">
              <button
                type="submit"
                disabled={create.isPending || create.uncertain}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-accent-primary px-4 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-accent-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus size={16} weight="bold" />
                <span>
                  {create.isPending
                    ? text("Đang tạo...", "Creating...")
                    : text("Tạo đơn", "Create order")}
                </span>
              </button>
            </div>

            <ContainerCommandFeedback
              error={create.error}
              uncertain={create.uncertain}
              retry={create.retry}
              success={create.isSuccess}
              isPending={create.isPending}
              restoredPending={create.restoredPending}
              discardPending={create.discardPending}
            />
          </fieldset>
        </form>
      )}
    </section>
  );
}
