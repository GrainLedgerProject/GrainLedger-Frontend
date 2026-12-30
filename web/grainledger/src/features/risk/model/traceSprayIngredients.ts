import type { ActiveSubstanceDto } from "@/api/catalogs";
import type { SprayDeclarationDetail } from "@/api/procurement";

export function declaredIngredientIds(item: SprayDeclarationDetail["items"][number]): string[] {
  if (item.ingredients?.length) {
    return [...new Set(item.ingredients.map(({ substanceId }) => substanceId))];
  }
  return item.substanceId ? [item.substanceId] : [];
}

export function activeSubstanceNames(substances: ActiveSubstanceDto[] = []) {
  return new Map(substances.map(({ id, name }) => [id, name.trim()]));
}
