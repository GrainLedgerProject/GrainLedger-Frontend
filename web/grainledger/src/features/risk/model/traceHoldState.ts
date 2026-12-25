export type NonHoldRestrictionKind =
  | "CORRECTION"
  | "RECEIVING_DISCREPANCY"
  | "SUPERSEDED"
  | "OTHER";

export interface TraceHoldLotLike {
  id: string;
  code?: string;
  directHold?: boolean;
  directHoldIds?: string[];
  effectiveHold?: boolean;
  effectiveHoldIds?: string[];
  restrictions?: string[];
}

export interface ClassifiedLotRestrictions {
  directHold: boolean;
  effectiveHold: boolean;
  inheritedHold: boolean;
  hasHold: boolean;
  nonHoldRestrictions: string[];
}

const HOLD_RESTRICTION_CODES = new Set([
  "HOLD",
  "DIRECT_HOLD",
  "EFFECTIVE_HOLD",
]);

export function isHoldRestrictionCode(code: string): boolean {
  return HOLD_RESTRICTION_CODES.has(code.trim().toUpperCase());
}

export function normalizeRestrictionKind(code: string): NonHoldRestrictionKind {
  const normalized = code.trim().toUpperCase();
  if (normalized === "CORRECTION") return "CORRECTION";
  if (normalized === "RECEIVING_DISCREPANCY") return "RECEIVING_DISCREPANCY";
  if (normalized === "SUPERSEDED") return "SUPERSEDED";
  return "OTHER";
}

export function nonHoldRestrictionLabel(
  code: string,
  locale: "vi" | "en",
): string {
  switch (normalizeRestrictionKind(code)) {
    case "CORRECTION":
      return locale === "vi" ? "Đang điều chỉnh" : "Under correction";
    case "RECEIVING_DISCREPANCY":
      return locale === "vi"
        ? "Sai lệch tiếp nhận"
        : "Receiving discrepancy";
    case "SUPERSEDED":
      return locale === "vi" ? "Lô đã thay thế" : "Superseded lot";
    default:
      return code;
  }
}

export function classifyLotRestrictions(
  lot: TraceHoldLotLike | null | undefined,
): ClassifiedLotRestrictions {
  if (!lot) {
    return {
      directHold: false,
      effectiveHold: false,
      inheritedHold: false,
      hasHold: false,
      nonHoldRestrictions: [],
    };
  }
  const restrictions = (lot.restrictions ?? []).filter(
    (code): code is string => typeof code === "string" && code.trim().length > 0,
  );
  const directHold =
    Boolean(lot.directHold) || Boolean(lot.directHoldIds?.length);
  const explicitEffectiveHold =
    Boolean(lot.effectiveHold) || Boolean(lot.effectiveHoldIds?.length);
  const hasHoldRestriction = restrictions.some(isHoldRestrictionCode);
  const effectiveHold = explicitEffectiveHold || hasHoldRestriction;
  // Only claim "inherited" when there is explicit effective-hold evidence without a direct hold
  const inheritedHold = explicitEffectiveHold && !directHold;
  const nonHoldRestrictions = Array.from(
    new Set(restrictions.filter((code) => !isHoldRestrictionCode(code))),
  );
  return {
    directHold,
    effectiveHold,
    inheritedHold,
    hasHold: directHold || effectiveHold,
    nonHoldRestrictions,
  };
}

export interface LotTraceHoldSummary {
  direct: boolean;
  inherited: boolean;
  effectiveOnly: boolean;
  anyLineageHold: boolean;
  focusNonHoldRestrictions: string[];
  lineageNonHoldRestrictions: string[];
}

export function summarizeLotTraceHoldState(
  focusLot: TraceHoldLotLike | null | undefined,
  orderedLots: TraceHoldLotLike[],
): LotTraceHoldSummary {
  const focus = classifyLotRestrictions(focusLot);
  const lineageNonHold = new Set<string>();
  let anyLineageHold = false;
  for (const item of orderedLots) {
    const classified = classifyLotRestrictions(item);
    if (classified.hasHold) anyLineageHold = true;
    for (const code of classified.nonHoldRestrictions) {
      lineageNonHold.add(code);
    }
  }
  return {
    direct: focus.directHold,
    inherited: focus.inheritedHold,
    effectiveOnly: focus.effectiveHold && !focus.directHold && !focus.inheritedHold,
    anyLineageHold,
    focusNonHoldRestrictions: focus.nonHoldRestrictions,
    lineageNonHoldRestrictions: Array.from(lineageNonHold),
  };
}

export interface ContainerTraceHoldSummary<T extends TraceHoldLotLike> {
  containerHoldCount: number;
  heldLineageLots: T[];
  hasAnyHold: boolean;
  lineageNonHoldRestrictions: string[];
}

export function summarizeContainerTraceHoldState<T extends TraceHoldLotLike>(
  containerHolds: readonly unknown[] | null | undefined,
  orderedAncestryLots: T[],
): ContainerTraceHoldSummary<T> {
  const containerHoldCount = containerHolds?.length ?? 0;
  const heldLineageLots: T[] = [];
  const lineageNonHold = new Set<string>();
  for (const lot of orderedAncestryLots) {
    const classified = classifyLotRestrictions(lot);
    if (classified.hasHold) heldLineageLots.push(lot);
    for (const code of classified.nonHoldRestrictions) {
      lineageNonHold.add(code);
    }
  }
  return {
    containerHoldCount,
    heldLineageLots,
    hasAnyHold: containerHoldCount > 0 || heldLineageLots.length > 0,
    lineageNonHoldRestrictions: Array.from(lineageNonHold),
  };
}
