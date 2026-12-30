import { Plus, Trash } from "@phosphor-icons/react";
import type { PesticideProductDto } from "@/api/captureExtended";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import {
  blankProduct,
  concentrationUnitNote,
  defaultConcentrationUnit,
  ingredientDraft,
  productFromCatalog,
  type IngredientDraft,
  type ProductDraft,
} from "../model/sprayProduct";

export interface SubstanceOption {
  id: string;
  name: string;
  code?: string;
}

const CONCENTRATION_UNITS = [
  ["G/L", "g/L"],
  ["G/KG", "g/kg"],
  ["MG/L", "mg/L"],
  ["MG/KG", "mg/kg"],
  ["%", "%"],
] as const;

export function SprayProductCard({
  item,
  index,
  substances,
  catalogProducts = [],
  disabled = false,
  amountLabel,
  amountRequired = false,
  onChange,
  onRemove,
}: {
  item: ProductDraft;
  index: number;
  substances: SubstanceOption[];
  catalogProducts?: PesticideProductDto[];
  disabled?: boolean;
  amountLabel?: string;
  amountRequired?: boolean;
  onChange: (next: ProductDraft) => void;
  onRemove?: () => void;
}) {
  const text = useWorkflowText();
  const usesCatalogProduct = Boolean(item.catalogProductId);
  const catalogFieldsDisabled = disabled || usesCatalogProduct;
  const selectedProduct = catalogProducts.find(
    (product) => product.id === item.catalogProductId,
  );
  const ingredients: IngredientDraft[] = [
    {
      substanceId: item.substanceId,
      labelConcentration: item.labelConcentration,
      labelConcentrationUnit: item.labelConcentrationUnit,
    },
    ...item.additionalIngredients,
  ];
  const listedCount = ingredients.filter((row) => row.substanceId).length;
  const resolvedAmountLabel =
    amountLabel ?? text("Lượng sản phẩm", "Amount applied");

  function updateIngredient(position: number, patch: Partial<IngredientDraft>) {
    if (position === 0) {
      onChange({ ...item, ...patch });
      return;
    }
    onChange({
      ...item,
      additionalIngredients: item.additionalIngredients.map((row, i) =>
        i === position - 1 ? { ...row, ...patch } : row,
      ),
    });
  }

  function removeIngredient(position: number) {
    onChange({
      ...item,
      additionalIngredients: item.additionalIngredients.filter(
        (_, i) => i !== position - 1,
      ),
    });
  }

  return (
    <fieldset
      className="min-w-0 space-y-3 rounded-xl border border-ink-tertiary/20 bg-surface-raised/35 p-3.5 dark:bg-surface-overlay/25"
      aria-label={text(`Sản phẩm ${index + 1}`, `Product ${index + 1}`)}
    >
      <legend className="sr-only">
        {text(`Sản phẩm ${index + 1}`, `Product ${index + 1}`)}
      </legend>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-accent-primary">
            {text(`SẢN PHẨM ${index + 1}`, `PRODUCT ${index + 1}`)}
          </span>
          <h4 className="truncate text-sm font-bold text-ink-primary">
            {item.productName.trim() ||
              text("Thông tin sản phẩm thuốc", "Product details")}
          </h4>
        </div>
        {onRemove && (
          <button
            type="button"
            disabled={disabled}
            onClick={onRemove}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-accent-danger hover:bg-accent-danger/10 disabled:opacity-50"
          >
            <Trash aria-hidden="true" size={14} />
            <span>{text("Xóa sản phẩm", "Remove product")}</span>
          </button>
        )}
      </div>

      {(usesCatalogProduct || catalogProducts.length > 0) && (
        <label className="block space-y-1 text-xs">
          <span className="font-semibold text-ink-secondary">
            {text("Chọn nhanh từ danh mục sản phẩm", "Reference product")}
          </span>
          <select
            value={item.catalogProductId ?? ""}
            disabled={disabled}
            onChange={(e) => {
              if (!e.target.value) {
                onChange(blankProduct(item.key));
                return;
              }
              const found = catalogProducts.find(
                (row) => row.id === e.target.value,
              );
              if (found) onChange(productFromCatalog(found, item.key));
            }}
            className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 text-xs text-ink-primary dark:bg-surface-overlay"
          >
            <option value="">{text("Nhập thủ công", "Enter manually")}</option>
            {item.catalogProductId && !selectedProduct && (
              <option value={item.catalogProductId}>{item.productName}</option>
            )}
            {catalogProducts.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name} · {product.ingredients.length}{" "}
                {text("hoạt chất", "active substance(s)")}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block min-w-0 space-y-1 text-xs sm:col-span-1">
          <span className="font-semibold text-ink-secondary">
            {text("Tên sản phẩm", "Product name")}
          </span>
          <input
            type="text"
            name={`product-${index}`}
            maxLength={300}
            required={
              item.additionalIngredients.length > 0 || !item.substanceId
            }
            disabled={catalogFieldsDisabled}
            value={item.productName}
            onChange={(e) => onChange({ ...item, productName: e.target.value })}
            className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 text-xs text-ink-primary dark:bg-surface-overlay"
          />
        </label>
        <label className="block min-w-0 space-y-1 text-xs">
          <span className="font-semibold text-ink-secondary">
            {resolvedAmountLabel}
          </span>
          <input
            type="number"
            name={`amount-${index}`}
            min="0.000000000001"
            step="any"
            required={amountRequired}
            disabled={disabled}
            value={item.appliedAmount}
            onChange={(e) =>
              onChange({ ...item, appliedAmount: e.target.value })
            }
            className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 font-mono text-xs text-ink-primary dark:bg-surface-overlay"
          />
        </label>
        <label className="block min-w-0 space-y-1 text-xs">
          <span className="font-semibold text-ink-secondary">
            {text("Đơn vị lượng", "Amount unit")}
          </span>
          <select
            name={`unit-${index}`}
            disabled={catalogFieldsDisabled}
            value={item.appliedUnit}
            onChange={(e) => {
              const nextUnit = e.target.value;
              onChange({
                ...item,
                appliedUnit: nextUnit,
                ...(!item.labelConcentration.trim()
                  ? {
                      labelConcentrationUnit:
                        defaultConcentrationUnit(nextUnit),
                    }
                  : {}),
              });
            }}
            className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 text-xs text-ink-primary dark:bg-surface-overlay"
          >
            <option value="L">{text("L · lít sản phẩm", "L · litres")}</option>
            <option value="ML">
              {text("mL · mililít sản phẩm", "mL · millilitres")}
            </option>
            <option value="KG">
              {text("kg · kilôgam sản phẩm", "kg · kilograms")}
            </option>
            <option value="G">{text("g · gam sản phẩm", "g · grams")}</option>
          </select>
        </label>
      </div>

      <div className="space-y-2 border-t border-ink-tertiary/15 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-ink-primary">
              {text(
                "Hoạt chất trong cùng sản phẩm",
                "Active substances in this product",
              )}
            </p>
            <p className="text-[11px] text-ink-secondary">
              {text(
                "Lượng sản phẩm phía trên áp dụng cho toàn bộ chai/gói thuốc. Mỗi dòng bên dưới mô tả một hoạt chất.",
                "The amount above applies to the whole product. Each row below describes one ingredient.",
              )}
            </p>
          </div>
          <span className="rounded-full bg-accent-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-accent-primary">
            {listedCount} {text("hoạt chất", "listed")}
          </span>
        </div>

        {usesCatalogProduct && (
          <p className="text-xs text-ink-secondary">
            {text(
              "Tên sản phẩm, hoạt chất, nồng độ và đơn vị lấy từ mẫu. Chọn Nhập thủ công để tự điền các mục này.",
              "The product name, active substances, concentrations and units come from the reference product. Choose Enter manually to fill them in yourself.",
            )}
          </p>
        )}

        <div className="space-y-2">
          {ingredients.map((ingredient, position) => {
            const note = ingredient.labelConcentration.trim()
              ? concentrationUnitNote(
                  item.appliedUnit,
                  ingredient.labelConcentrationUnit,
                  text,
                )
              : null;
            return (
              <div
                key={position}
                className="space-y-1.5 rounded-lg border border-ink-tertiary/15 bg-surface-base p-2.5 dark:bg-surface-raised"
              >
                <div className="grid gap-2 sm:grid-cols-[auto_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)_auto] sm:items-end">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-surface-raised text-[11px] font-bold text-ink-secondary">
                    {position + 1}
                  </span>
                  <label className="block min-w-0 space-y-1 text-xs">
                    <span className="font-semibold text-ink-secondary">
                      {text("Hoạt chất", "Active substance")}
                    </span>
                    <select
                      name={`substance-${index}-${position}`}
                      disabled={catalogFieldsDisabled}
                      value={ingredient.substanceId}
                      onChange={(e) =>
                        updateIngredient(position, {
                          substanceId: e.target.value,
                        })
                      }
                      className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 text-xs text-ink-primary dark:bg-surface-overlay"
                    >
                      <option value="">
                        {text("Chưa xác định", "Not identified")}
                      </option>
                      {usesCatalogProduct &&
                        ingredient.substanceId &&
                        !substances.some(
                          (sub) => sub.id === ingredient.substanceId,
                        ) && (
                          <option value={ingredient.substanceId}>
                            {selectedProduct?.ingredients[position]
                              ?.substanceName || ingredient.substanceId}
                          </option>
                        )}
                      {substances.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.code ? `${sub.name} (${sub.code})` : sub.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block min-w-0 space-y-1 text-xs">
                    <span className="font-semibold text-ink-secondary">
                      {text("Nồng độ trên nhãn", "Concentration on label")}
                    </span>
                    <input
                      type="number"
                      name={`concentration-${index}-${position}`}
                      min="0.000000000001"
                      step="any"
                      disabled={catalogFieldsDisabled}
                      value={ingredient.labelConcentration}
                      onChange={(e) =>
                        updateIngredient(position, {
                          labelConcentration: e.target.value,
                        })
                      }
                      className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 font-mono text-xs text-ink-primary dark:bg-surface-overlay"
                    />
                  </label>
                  <label className="block min-w-0 space-y-1 text-xs">
                    <span className="font-semibold text-ink-secondary">
                      {text("Đơn vị nồng độ", "Concentration unit")}
                    </span>
                    <select
                      name={`concentrationUnit-${index}-${position}`}
                      disabled={catalogFieldsDisabled}
                      value={ingredient.labelConcentrationUnit}
                      onChange={(e) =>
                        updateIngredient(position, {
                          labelConcentrationUnit: e.target.value,
                        })
                      }
                      className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 text-xs text-ink-primary dark:bg-surface-overlay"
                    >
                      {CONCENTRATION_UNITS.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  {position > 0 && (
                    <button
                      type="button"
                      disabled={catalogFieldsDisabled}
                      onClick={() => removeIngredient(position)}
                      aria-label={text(
                        `Xóa hoạt chất ${position + 1}`,
                        `Remove active substance ${position + 1}`,
                      )}
                      className="inline-flex h-9 items-center justify-center rounded-lg px-2 text-xs font-semibold text-accent-danger hover:bg-accent-danger/10 disabled:opacity-50"
                    >
                      <Trash aria-hidden="true" size={14} />
                    </button>
                  )}
                </div>
                {note && (
                  <p
                    role="note"
                    className="text-[11px] font-medium text-accent-warning"
                  >
                    {note}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          disabled={catalogFieldsDisabled || ingredients.length >= 20}
          onClick={() =>
            onChange({
              ...item,
              additionalIngredients: [
                ...item.additionalIngredients,
                ingredientDraft(defaultConcentrationUnit(item.appliedUnit)),
              ],
            })
          }
          className="inline-flex items-center gap-1.5 rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-1.5 text-xs font-semibold text-accent-primary hover:bg-surface-raised disabled:opacity-50 dark:bg-surface-overlay"
        >
          <Plus aria-hidden="true" size={14} />
          <span>{text("+ Thêm hoạt chất", "+ Add active substance")}</span>
        </button>
      </div>
    </fieldset>
  );
}
