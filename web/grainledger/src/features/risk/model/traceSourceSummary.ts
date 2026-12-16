import { Decimal, toDecimal, type MassInput } from "@/shared/utils/decimalMass";

export interface TraceProvenanceInfo {
  sourceRecordId?: string | null;
  procurementId?: string | null;
  procurementCode?: string | null;
  procurementItemId?: string | null;
  plotId?: string | null;
  farmerId?: string | null;
  seasonId?: string | null;
  plotSeasonId?: string | null;
  expectedKg?: string | null;
  originalValue?: string | null;
  originalUnit?: string | null;
  riceVariety?: string | null;
  currentReferenceLabels?: {
    farmerCode?: string | null;
    farmerName?: string | null;
    plotCode?: string | null;
    seasonName?: string | null;
  } | null;
}

export interface FormattedShare {
  exactKg: string;
  compactKg: string;
  exactPercent: string | null;
  compactPercent: string;
  barWidthPercent: number;
}

export interface SourceLotContributionItem {
  sourceLotId: string;
  sourceLotCode: string;
  sourceRecordId: string | null;
  procurementId: string | null;
  procurementCode: string | null;
  expectedKg: string | null;
  compactExpectedKg: string | null;
  originalValue: string | null;
  originalUnit: string | null;
  riceVariety: string | null;
  farmerId: string | null;
  farmerLabel: string;
  plotId: string | null;
  plotLabel: string;
  seasonId: string | null;
  seasonLabel: string | null;
  plotSeasonId: string | null;
  mass: FormattedShare;
  status?: string;
}

export interface PlotSeasonSourceGroup {
  groupKey: string;
  farmerId: string | null;
  farmerLabel: string;
  plotId: string | null;
  plotLabel: string;
  seasonId: string | null;
  seasonLabel: string | null;
  plotSeasonId: string | null;
  varieties: string[];
  lotCount: number;
  lots: SourceLotContributionItem[];
  mass: FormattedShare;
}

export interface MissingProvenanceSourceItem {
  sourceLotId: string;
  sourceLotCode: string;
  sourceRecordId: string | null;
  mass: FormattedShare;
  status?: string;
}

export interface ZeroAllocationSourceItem {
  sourceLotId: string;
  sourceLotCode: string;
  quantityKg: string;
  farmerLabel: string | null;
  plotLabel: string | null;
  seasonLabel: string | null;
}

export interface UnallocatedMassSummary {
  mass: FormattedShare;
}

export interface TraceVarietySummary {
  labels: string[];
  fromSources: boolean;
  isMixed: boolean;
}

export interface TraceHoldSummary {
  hasDirectHold: boolean;
  hasLineageHold: boolean;
  directHoldCount: number;
  lineageHoldCount: number;
  uniqueHoldCount: number | null;
}

export interface UnifiedSourceSummary {
  denominatorKg: string;
  compactDenominatorKg: string;
  totalAllocatedKg: string;
  compactAllocatedKg: string;
  groups: PlotSeasonSourceGroup[];
  missingProvenanceSources: MissingProvenanceSourceItem[];
  unquantifiedSources: SourceLotContributionItem[];
  zeroAllocations: ZeroAllocationSourceItem[];
  unallocated: UnallocatedMassSummary | null;
  identifiedFarmerCount: number;
  identifiedPlotSeasonCount: number;
  positiveSourceLotCount: number;
  isEmptyLoading: boolean;
  contributionsRestricted: boolean;
  uniquePlotSeasonIds: string[];
  uniqueSourceRecordIds: string[];
  varieties: TraceVarietySummary;
}

function localizeNumberString(raw: string, locale: "vi" | "en"): string {
  const [integerPart, fractionPart] = raw.split(".");
  const separator = locale === "vi" ? "." : ",";
  const decimalPoint = locale === "vi" ? "," : ".";
  const formattedInt = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
  return fractionPart ? `${formattedInt}${decimalPoint}${fractionPart}` : formattedInt;
}

function stripTrailingZeros(fixedStr: string): string {
  if (!fixedStr.includes(".")) return fixedStr;
  return fixedStr.replace(/\.?0+$/, "");
}

/** Format a mass value in kg cleanly while keeping small positive amounts distinct from 0. */
export function formatCompactKg(
  val: MassInput | null | undefined,
  locale: "vi" | "en" = "vi",
): string {
  const d = toDecimal(val);
  if (d.isZero()) return "0";
  const abs = d.abs();
  if (abs.lt("0.000001")) {
    return locale === "vi" ? "< 0,000001" : "< 0.000001";
  }
  for (const decimals of [3, 4, 5, 6] as const) {
    const rounded = d.toDecimalPlaces(decimals);
    if (!rounded.isZero()) {
      return localizeNumberString(stripTrailingZeros(rounded.toFixed(decimals)), locale);
    }
  }
  return localizeNumberString(stripTrailingZeros(d.toDecimalPlaces(6).toFixed(6)), locale);
}

/** Format a percentage cleanly while keeping small positive shares distinct from 0%. */
export function formatCompactPercent(
  percentVal: MassInput | null | undefined,
  locale: "vi" | "en" = "vi",
): string {
  if (percentVal === null || percentVal === undefined || percentVal === "") {
    return "—";
  }
  const d = toDecimal(percentVal);
  if (d.isZero()) return "0%";
  const abs = d.abs();
  if (abs.lt("0.0001")) {
    return locale === "vi" ? "< 0,0001%" : "< 0.0001%";
  }
  for (const decimals of [2, 3, 4, 5, 6] as const) {
    const rounded = d.toDecimalPlaces(decimals);
    if (!rounded.isZero()) {
      return `${localizeNumberString(stripTrailingZeros(rounded.toFixed(decimals)), locale)}%`;
    }
  }
  return `${localizeNumberString(stripTrailingZeros(d.toDecimalPlaces(6).toFixed(6)), locale)}%`;
}

export function buildFormattedShare(
  quantityKg: Decimal,
  denominatorKg: Decimal,
  locale: "vi" | "en" = "vi",
  fallbackPercent?: string | null,
): FormattedShare {
  const exactKg = stripTrailingZeros(quantityKg.toDecimalPlaces(6).toFixed(6));
  const compactKg = formatCompactKg(quantityKg, locale);

  let pctDecimal: Decimal | null = null;
  if (denominatorKg.gt(0)) {
    pctDecimal = quantityKg.div(denominatorKg).times(100);
  } else if (fallbackPercent !== null && fallbackPercent !== undefined && fallbackPercent !== "") {
    pctDecimal = toDecimal(fallbackPercent);
  }

  const exactPercent = pctDecimal ? stripTrailingZeros(pctDecimal.toDecimalPlaces(6).toFixed(6)) : null;
  const compactPercent = pctDecimal ? formatCompactPercent(pctDecimal, locale) : "—";
  const barWidthPercent =
    pctDecimal && pctDecimal.gt(0)
      ? Math.min(100, Math.max(1, Number(pctDecimal.toDecimalPlaces(2).toFixed())))
      : 0;

  return {
    exactKg,
    compactKg,
    exactPercent,
    compactPercent,
    barWidthPercent,
  };
}

interface RawContributionEntry {
  sourceLotId: string;
  sourceLotCode: string;
  quantityKg: Decimal;
  hasQuantity: boolean;
  fallbackPercent?: string | null;
  status?: string;
  provenance: TraceProvenanceInfo | null;
}

function hasUsableProvenance(prov: TraceProvenanceInfo | null): prov is TraceProvenanceInfo {
  if (!prov) return false;
  return Boolean(
    prov.farmerId ||
      prov.currentReferenceLabels?.farmerName ||
      prov.currentReferenceLabels?.farmerCode ||
      prov.plotSeasonId ||
      prov.plotId ||
      prov.currentReferenceLabels?.plotCode ||
      prov.procurementCode,
  );
}

function resolveFarmerLabel(prov: TraceProvenanceInfo, locale: "vi" | "en"): string {
  return (
    prov.currentReferenceLabels?.farmerName ||
    prov.currentReferenceLabels?.farmerCode ||
    prov.farmerId ||
    (locale === "vi" ? "Chưa rõ nông hộ" : "Unknown farmer")
  );
}

function resolvePlotLabel(prov: TraceProvenanceInfo, locale: "vi" | "en"): string {
  return (
    prov.currentReferenceLabels?.plotCode ||
    prov.plotId ||
    (locale === "vi" ? "Chưa rõ thửa" : "Unknown plot")
  );
}

function resolveSeasonLabel(prov: TraceProvenanceInfo): string | null {
  return prov.currentReferenceLabels?.seasonName || prov.seasonId || null;
}

function aggregateEntries({
  entries,
  denominatorKg,
  locale,
  isEmptyLoading,
  contributionsRestricted,
  explicitVarietyLabels,
  explicitVarietyMixed,
}: {
  entries: RawContributionEntry[];
  denominatorKg: Decimal;
  locale: "vi" | "en";
  isEmptyLoading: boolean;
  contributionsRestricted: boolean;
  explicitVarietyLabels: string[];
  explicitVarietyMixed?: boolean;
}): UnifiedSourceSummary {
  const zeroAllocations: ZeroAllocationSourceItem[] = [];
  const missingProvenanceSources: MissingProvenanceSourceItem[] = [];
  const unquantifiedSources: SourceLotContributionItem[] = [];

  const groupAccum = new Map<
    string,
    {
      groupKey: string;
      farmerId: string | null;
      farmerLabel: string;
      plotId: string | null;
      plotLabel: string;
      seasonId: string | null;
      seasonLabel: string | null;
      plotSeasonId: string | null;
      varieties: Set<string>;
      lots: SourceLotContributionItem[];
      mass: Decimal;
    }
  >();

  const farmerIdSet = new Set<string>();
  const plotSeasonIdSet = new Set<string>();
  const uniquePlotSeasonIds: string[] = [];
  const uniquePlotSeasonSeen = new Set<string>();
  const uniqueSourceRecordIds: string[] = [];
  const uniqueSourceRecordSeen = new Set<string>();
  const sourceVarieties = new Set<string>();

  let totalAllocatedPositive = new Decimal(0);
  let positiveSourceLotCount = 0;

  const trackIds = (prov: TraceProvenanceInfo | null) => {
    if (prov?.plotSeasonId && !uniquePlotSeasonSeen.has(prov.plotSeasonId)) {
      uniquePlotSeasonSeen.add(prov.plotSeasonId);
      uniquePlotSeasonIds.push(prov.plotSeasonId);
    }
    if (prov?.sourceRecordId && !uniqueSourceRecordSeen.has(prov.sourceRecordId)) {
      uniqueSourceRecordSeen.add(prov.sourceRecordId);
      uniqueSourceRecordIds.push(prov.sourceRecordId);
    }
    if (prov?.riceVariety) {
      sourceVarieties.add(prov.riceVariety);
    }
  };

  for (const entry of entries) {
    const prov = entry.provenance;
    if (entry.hasQuantity && entry.quantityKg.lte(0)) {
      zeroAllocations.push({
        sourceLotId: entry.sourceLotId,
        sourceLotCode: entry.sourceLotCode,
        quantityKg: stripTrailingZeros(entry.quantityKg.toDecimalPlaces(6).toFixed(6)),
        farmerLabel: prov ? resolveFarmerLabel(prov, locale) : null,
        plotLabel: prov ? resolvePlotLabel(prov, locale) : null,
        seasonLabel: prov ? resolveSeasonLabel(prov) : null,
      });
      continue;
    }

    trackIds(prov);

    if (!entry.hasQuantity) {
      if (hasUsableProvenance(prov)) {
        const farmerLabel = resolveFarmerLabel(prov, locale);
        const plotLabel = resolvePlotLabel(prov, locale);
        const seasonLabel = resolveSeasonLabel(prov);
        unquantifiedSources.push({
          sourceLotId: entry.sourceLotId,
          sourceLotCode: entry.sourceLotCode,
          sourceRecordId: prov.sourceRecordId ?? null,
          procurementId: prov.procurementId ?? null,
          procurementCode: prov.procurementCode ?? null,
          expectedKg: prov.expectedKg ?? null,
          compactExpectedKg: prov.expectedKg ? formatCompactKg(prov.expectedKg, locale) : null,
          originalValue: prov.originalValue ?? null,
          originalUnit: prov.originalUnit ?? null,
          riceVariety: prov.riceVariety ?? null,
          farmerId: prov.farmerId ?? null,
          farmerLabel,
          plotId: prov.plotId ?? null,
          plotLabel,
          seasonId: prov.seasonId ?? null,
          seasonLabel,
          plotSeasonId: prov.plotSeasonId ?? null,
          mass: {
            exactKg: "0",
            compactKg: "—",
            exactPercent: null,
            compactPercent: "—",
            barWidthPercent: 0,
          },
          status: entry.status,
        });
      }
      continue;
    }

    positiveSourceLotCount += 1;
    totalAllocatedPositive = totalAllocatedPositive.plus(entry.quantityKg);

    if (!hasUsableProvenance(prov)) {
      missingProvenanceSources.push({
        sourceLotId: entry.sourceLotId,
        sourceLotCode: entry.sourceLotCode,
        sourceRecordId: entry.provenance?.sourceRecordId ?? null,
        mass: buildFormattedShare(entry.quantityKg, denominatorKg, locale, entry.fallbackPercent),
        status: entry.status,
      });
      continue;
    }

    if (prov.farmerId) {
      farmerIdSet.add(prov.farmerId);
    }
    if (prov.plotSeasonId) {
      plotSeasonIdSet.add(prov.plotSeasonId);
    } else if (prov.plotId) {
      const seasonPart = prov.seasonId ?? prov.currentReferenceLabels?.seasonName ?? "";
      plotSeasonIdSet.add(`${prov.plotId}:${seasonPart}`);
    }

    const farmerLabel = resolveFarmerLabel(prov, locale);
    const plotLabel = resolvePlotLabel(prov, locale);
    const seasonLabel = resolveSeasonLabel(prov);

    const farmerKey =
      prov.farmerId ||
      prov.currentReferenceLabels?.farmerCode ||
      prov.currentReferenceLabels?.farmerName ||
      "__UNKNOWN_FARMER__";
    const plotSeasonKey =
      prov.plotSeasonId ||
      `${prov.plotId || prov.currentReferenceLabels?.plotCode || "__UNKNOWN_PLOT__"}:${
        prov.seasonId || prov.currentReferenceLabels?.seasonName || "__NO_SEASON__"
      }`;
    const groupKey = `${farmerKey}::${plotSeasonKey}`;

    const lotItem: SourceLotContributionItem = {
      sourceLotId: entry.sourceLotId,
      sourceLotCode: entry.sourceLotCode,
      sourceRecordId: prov.sourceRecordId ?? null,
      procurementId: prov.procurementId ?? null,
      procurementCode: prov.procurementCode ?? null,
      expectedKg: prov.expectedKg ?? null,
      compactExpectedKg: prov.expectedKg ? formatCompactKg(prov.expectedKg, locale) : null,
      originalValue: prov.originalValue ?? null,
      originalUnit: prov.originalUnit ?? null,
      riceVariety: prov.riceVariety ?? null,
      farmerId: prov.farmerId ?? null,
      farmerLabel,
      plotId: prov.plotId ?? null,
      plotLabel,
      seasonId: prov.seasonId ?? null,
      seasonLabel,
      plotSeasonId: prov.plotSeasonId ?? null,
      mass: buildFormattedShare(entry.quantityKg, denominatorKg, locale, entry.fallbackPercent),
      status: entry.status,
    };

    const existing = groupAccum.get(groupKey);
    if (existing) {
      existing.lots.push(lotItem);
      existing.mass = existing.mass.plus(entry.quantityKg);
      if (prov.riceVariety) existing.varieties.add(prov.riceVariety);
    } else {
      const varieties = new Set<string>();
      if (prov.riceVariety) varieties.add(prov.riceVariety);
      groupAccum.set(groupKey, {
        groupKey,
        farmerId: prov.farmerId ?? null,
        farmerLabel,
        plotId: prov.plotId ?? null,
        plotLabel,
        seasonId: prov.seasonId ?? null,
        seasonLabel,
        plotSeasonId: prov.plotSeasonId ?? null,
        varieties,
        lots: [lotItem],
        mass: entry.quantityKg,
      });
    }
  }

  const groups: PlotSeasonSourceGroup[] = Array.from(groupAccum.values())
    .map((group) => ({
      groupKey: group.groupKey,
      farmerId: group.farmerId,
      farmerLabel: group.farmerLabel,
      plotId: group.plotId,
      plotLabel: group.plotLabel,
      seasonId: group.seasonId,
      seasonLabel: group.seasonLabel,
      plotSeasonId: group.plotSeasonId,
      varieties: Array.from(group.varieties),
      lotCount: group.lots.length,
      lots: group.lots.sort((a, b) => toDecimal(b.mass.exactKg).cmp(toDecimal(a.mass.exactKg))),
      mass: buildFormattedShare(group.mass, denominatorKg, locale),
    }))
    .sort((a, b) => toDecimal(b.mass.exactKg).cmp(toDecimal(a.mass.exactKg)));

  let unallocated: UnallocatedMassSummary | null = null;
  if (
    !isEmptyLoading &&
    !contributionsRestricted &&
    denominatorKg.gt(0) &&
    positiveSourceLotCount > 0
  ) {
    const diff = denominatorKg.minus(totalAllocatedPositive);
    if (diff.gt("0.000001")) {
      unallocated = {
        mass: buildFormattedShare(diff, denominatorKg, locale),
      };
    }
  }

  const cleanExplicitVarieties = Array.from(new Set(explicitVarietyLabels.filter(Boolean)));
  const sourceVarietyList = Array.from(sourceVarieties);
  const varieties: TraceVarietySummary =
    cleanExplicitVarieties.length > 0
      ? {
          labels: cleanExplicitVarieties,
          fromSources: false,
          isMixed: Boolean(explicitVarietyMixed) || cleanExplicitVarieties.length > 1,
        }
      : {
          labels: sourceVarietyList,
          fromSources: sourceVarietyList.length > 0,
          isMixed: Boolean(explicitVarietyMixed) || sourceVarietyList.length > 1,
        };

  return {
    denominatorKg: stripTrailingZeros(denominatorKg.toDecimalPlaces(6).toFixed(6)),
    compactDenominatorKg: formatCompactKg(denominatorKg, locale),
    totalAllocatedKg: stripTrailingZeros(totalAllocatedPositive.toDecimalPlaces(6).toFixed(6)),
    compactAllocatedKg: formatCompactKg(totalAllocatedPositive, locale),
    groups,
    missingProvenanceSources,
    unquantifiedSources,
    zeroAllocations,
    unallocated,
    identifiedFarmerCount: farmerIdSet.size,
    identifiedPlotSeasonCount: plotSeasonIdSet.size,
    positiveSourceLotCount,
    isEmptyLoading,
    contributionsRestricted,
    uniquePlotSeasonIds,
    uniqueSourceRecordIds,
    varieties,
  };
}

export function buildLotSourceSummary({
  lots,
  sources,
  focusLotId,
  sourceContributionsVisible,
  locale = "vi",
}: {
  lots: {
    id: string;
    code: string;
    producedKg?: string;
    riceVariety?: string | null;
    varietyStatus?: string | null;
    contributions?:
      | {
          sourceLotCode: string;
          sourceLotId: string;
          quantityKg: string;
          denominatorKg: string;
          percentage: string | null;
        }[]
      | null;
  }[];
  sources: {
    lotId: string;
    lotCode?: string;
    provenance: TraceProvenanceInfo | null;
  }[];
  focusLotId?: string;
  sourceContributionsVisible?: boolean;
  locale?: "vi" | "en";
}): UnifiedSourceSummary {
  const focusLot = lots.find((l) => l.id === focusLotId) ?? lots[0];
  const lotCodeMap = new Map(lots.map((l) => [l.id, l.code]));
  const sourceMap = new Map(sources.map((s) => [s.lotId, s]));

  const contributionsRestricted = sourceContributionsVisible === false;
  const contributions = focusLot?.contributions ?? null;

  let denominatorKg = toDecimal(focusLot?.producedKg ?? "0");
  if (contributions?.length) {
    const firstDenom = contributions.find((c) => toDecimal(c.denominatorKg).gt(0))?.denominatorKg;
    if (firstDenom) denominatorKg = toDecimal(firstDenom);
  }

  const entries: RawContributionEntry[] = [];
  if (!contributionsRestricted) {
    if (contributions && contributions.length > 0) {
      for (const c of contributions) {
        const matchedSource = sourceMap.get(c.sourceLotId);
        entries.push({
          sourceLotId: c.sourceLotId,
          sourceLotCode:
            lotCodeMap.get(c.sourceLotId) ||
            matchedSource?.lotCode ||
            c.sourceLotCode ||
            c.sourceLotId,
          quantityKg: toDecimal(c.quantityKg),
          hasQuantity: true,
          fallbackPercent: c.percentage,
          provenance: matchedSource?.provenance ?? null,
        });
      }
    } else if (sources.length === 1 && focusLot && sources[0].lotId === focusLot.id) {
      const selfQty = toDecimal(focusLot.producedKg ?? "0");
      entries.push({
        sourceLotId: sources[0].lotId,
        sourceLotCode: focusLot.code || sources[0].lotCode || sources[0].lotId,
        quantityKg: selfQty,
        hasQuantity: selfQty.gt(0),
        fallbackPercent: selfQty.gt(0) ? "100" : null,
        provenance: sources[0].provenance,
      });
    } else if (sources.length > 0) {
      for (const s of sources) {
        entries.push({
          sourceLotId: s.lotId,
          sourceLotCode: lotCodeMap.get(s.lotId) || s.lotCode || s.lotId,
          quantityKg: new Decimal(0),
          hasQuantity: false,
          provenance: s.provenance,
        });
      }
    }
  }

  return aggregateEntries({
    entries,
    denominatorKg,
    locale,
    isEmptyLoading: false,
    contributionsRestricted,
    explicitVarietyLabels: focusLot?.riceVariety ? [focusLot.riceVariety] : [],
    explicitVarietyMixed: focusLot?.varietyStatus === "MIXED",
  });
}

export function buildContainerSourceSummary({
  loadedKg,
  findings,
  sourceContributions,
  graphLots,
  locale = "vi",
}: {
  loadedKg: string;
  findings?: string[];
  sourceContributions: {
    sourceLotId: string;
    quantityKg: string;
    percentage?: string;
    status?: string;
    provenance?: TraceProvenanceInfo | null;
  }[];
  graphLots?: {
    id: string;
    code: string;
    riceVariety?: string | null;
    varietyStatus?: string | null;
  }[];
  locale?: "vi" | "en";
}): UnifiedSourceSummary {
  const lotMap = new Map((graphLots ?? []).map((l) => [l.id, l]));
  const denominatorKg = toDecimal(loadedKg || "0");
  const isEmptyLoading =
    denominatorKg.lte(0) || Boolean(findings?.includes("NO_ACTUAL_LOADING"));

  const entries: RawContributionEntry[] = sourceContributions.map((src) => ({
    sourceLotId: src.sourceLotId,
    sourceLotCode: lotMap.get(src.sourceLotId)?.code || src.sourceLotId,
    quantityKg: toDecimal(src.quantityKg || "0"),
    hasQuantity: true,
    fallbackPercent: src.percentage ?? null,
    status: src.status,
    provenance: src.provenance ?? null,
  }));

  const loadedLotVarieties = (graphLots ?? [])
    .map((l) => l.riceVariety)
    .filter((v): v is string => Boolean(v));
  const anyMixed = (graphLots ?? []).some((l) => l.varietyStatus === "MIXED");

  return aggregateEntries({
    entries,
    denominatorKg,
    locale,
    isEmptyLoading,
    contributionsRestricted: false,
    explicitVarietyLabels: loadedLotVarieties,
    explicitVarietyMixed: anyMixed,
  });
}
