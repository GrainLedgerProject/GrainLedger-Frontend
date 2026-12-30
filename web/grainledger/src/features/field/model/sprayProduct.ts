import type { PesticideProductDto } from "@/api/captureExtended";
import type { SprayIngredientInput, SprayItemInput } from "@/api/procurement";

export interface IngredientDraft {
  substanceId: string;
  labelConcentration: string;
  labelConcentrationUnit: string;
}

export interface ProductDraft extends IngredientDraft {
  key: string;
  catalogProductId?: string;
  productName: string;
  appliedAmount: string;
  appliedUnit: string;
  additionalIngredients: IngredientDraft[];
}

export type SprayItemPayload = SprayItemInput;

export function defaultConcentrationUnit(amountUnit: string): string {
  return amountUnit === "L" || amountUnit === "ML" ? "G/L" : "G/KG";
}

export function ingredientDraft(unit = "G/L"): IngredientDraft {
  return {
    substanceId: "",
    labelConcentration: "",
    labelConcentrationUnit: unit,
  };
}

export function blankProduct(key: string = crypto.randomUUID()): ProductDraft {
  return {
    key,
    productName: "",
    substanceId: "",
    appliedAmount: "",
    appliedUnit: "L",
    labelConcentration: "",
    labelConcentrationUnit: "G/L",
    additionalIngredients: [],
  };
}

export function productFromCatalog(
  product: PesticideProductDto,
  existingKey?: string,
): ProductDraft {
  const [first, ...rest] = product.ingredients;
  const amountUnit = product.uses[0]?.productUnit ?? "L";
  const defaultUnit = defaultConcentrationUnit(amountUnit);
  return {
    key: existingKey ?? crypto.randomUUID(),
    catalogProductId: product.id,
    productName: product.name,
    appliedAmount: "",
    appliedUnit: amountUnit,
    substanceId: first?.substanceId ?? "",
    labelConcentration: first ? String(first.concentration) : "",
    labelConcentrationUnit: first?.concentrationUnit ?? defaultUnit,
    additionalIngredients: rest.map((ingredient) => ({
      substanceId: ingredient.substanceId,
      labelConcentration: String(ingredient.concentration),
      labelConcentrationUnit: ingredient.concentrationUnit,
    })),
  };
}

export function productFromPayload(item: SprayItemInput): ProductDraft {
  const ingredients = item.ingredients ?? [];
  const first = ingredients[0];
  const appliedUnit = item.appliedUnit ?? "L";
  const defaultUnit = defaultConcentrationUnit(appliedUnit);
  return {
    key: crypto.randomUUID(),
    productName: item.productName ?? "",
    substanceId: first?.substanceId ?? item.substanceId ?? "",
    appliedAmount: item.appliedAmount ?? "",
    appliedUnit,
    labelConcentration:
      first?.labelConcentration ?? item.labelConcentration ?? "",
    labelConcentrationUnit:
      first?.labelConcentrationUnit ??
      item.labelConcentrationUnit ??
      defaultUnit,
    additionalIngredients: ingredients.slice(1).map((ingredient) => ({
      substanceId: ingredient.substanceId,
      labelConcentration: ingredient.labelConcentration ?? "",
      labelConcentrationUnit: ingredient.labelConcentrationUnit ?? defaultUnit,
    })),
  };
}

export function productToPayload(item: ProductDraft): SprayItemInput {
  const trimmedAmount = item.appliedAmount.trim();
  const common = {
    productName: item.productName.trim() || null,
    appliedAmount: trimmedAmount || null,
    appliedUnit: trimmedAmount ? item.appliedUnit : null,
  };
  if (item.additionalIngredients.length === 0) {
    const trimmedConc = item.labelConcentration.trim();
    return {
      ...common,
      substanceId: item.substanceId || null,
      labelConcentration: trimmedConc || null,
      labelConcentrationUnit: trimmedConc ? item.labelConcentrationUnit : null,
    };
  }
  const all: IngredientDraft[] = [
    {
      substanceId: item.substanceId,
      labelConcentration: item.labelConcentration,
      labelConcentrationUnit: item.labelConcentrationUnit,
    },
    ...item.additionalIngredients,
  ];
  const ingredients: SprayIngredientInput[] = all.map((ingredient) => {
    const trimmedConc = ingredient.labelConcentration.trim();
    return {
      substanceId: ingredient.substanceId,
      labelConcentration: trimmedConc || null,
      labelConcentrationUnit: trimmedConc
        ? ingredient.labelConcentrationUnit
        : null,
    };
  });
  return {
    ...common,
    substanceId: null,
    labelConcentration: null,
    labelConcentrationUnit: null,
    ingredients,
  };
}

export function invalidIngredientSelection(item: ProductDraft): boolean {
  if (item.additionalIngredients.length === 0) return false;
  const ids = [
    item.substanceId,
    ...item.additionalIngredients.map((ingredient) => ingredient.substanceId),
  ];
  return (
    !item.productName.trim() ||
    ids.some((id) => !id) ||
    new Set(ids).size !== ids.length
  );
}

export function isValidConcentration(ingredient: IngredientDraft): boolean {
  const value = ingredient.labelConcentration.trim();
  if (!value) return true;
  if (!ingredient.substanceId) return false;
  if (!/^\d+(?:\.\d{1,12})?$/.test(value)) return false;
  const num = Number(value);
  if (num <= 0) return false;
  if (ingredient.labelConcentrationUnit === "%" && num > 100) return false;
  return true;
}

export function collectProductSubstanceIds(items: ProductDraft[]): string[] {
  const ids = new Set<string>();
  for (const item of items) {
    if (item.substanceId) ids.add(item.substanceId);
    for (const ingredient of item.additionalIngredients) {
      if (ingredient.substanceId) ids.add(ingredient.substanceId);
    }
  }
  return [...ids];
}

export function collectPayloadSubstanceIds(
  items: ReadonlyArray<SprayItemInput>,
): string[] {
  const ids = new Set<string>();
  for (const item of items) {
    if (item.substanceId) ids.add(item.substanceId);
    if (item.ingredients) {
      for (const ingredient of item.ingredients) {
        if (ingredient.substanceId) ids.add(ingredient.substanceId);
      }
    }
  }
  return [...ids];
}

export function concentrationUnitNote(
  amountUnit: string,
  concentrationUnit: string,
  text: (vi: string, en: string) => string,
): string | null {
  if (concentrationUnit === "%") {
    return text(
      "Đơn vị phần trăm trên nhãn chưa nêu rõ theo khối lượng hay thể tích; hệ thống không tự quy đổi lượng hoạt chất.",
      "The label percentage does not state a mass or volume basis; no active-substance amount is calculated.",
    );
  }
  const byVolume = amountUnit === "L" || amountUnit === "ML";
  const concentrationByVolume =
    concentrationUnit === "G/L" || concentrationUnit === "MG/L";
  return byVolume === concentrationByVolume
    ? null
    : text(
        "Đơn vị lượng sản phẩm và đơn vị nồng độ trên nhãn khác hệ (thể tích / khối lượng); cần tỷ trọng để quy đổi.",
        "The product amount and label concentration use different bases; product density is needed to convert them.",
      );
}
