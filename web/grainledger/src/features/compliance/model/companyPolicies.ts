import type {
  ResiduePackAdoptionDetail,
  ResiduePackDetail,
  ResidueSubstanceFactorVersion,
} from "@/api/residue";
import { resolveSeriesTip } from "./residuePolicies";

export interface PackChoice {
  code: string;
  commodityId: string;
  latestPack: ResiduePackDetail | null;
  packConflict: boolean;
  packHistory: ResiduePackDetail[];
  latestAdoption: ResiduePackAdoptionDetail | null;
  adoptionConflict: boolean;
  adoptionHistory: ResiduePackAdoptionDetail[];
  highestAdoptionVersion: number;
}

/**
 * Groups commodity policy packs and company adoptions by pack code.
 * Never falls back from a conflicting series tip to an older version.
 */
export function buildPackChoices(
  packs: ResiduePackDetail[],
  adoptions: ResiduePackAdoptionDetail[],
  companyId: string,
): PackChoice[] {
  const companyAdoptions = adoptions.filter((a) => a.companyId === companyId);
  const codes = [...new Set(packs.map((p) => p.code))].sort((a, b) =>
    a.localeCompare(b),
  );

  return codes.map((code) => {
    const packSeries = packs.filter((p) => p.code === code);
    const packTip = resolveSeriesTip(packSeries);
    const adoptionSeries = companyAdoptions.filter((a) => a.packCode === code);
    const adoptionTip = resolveSeriesTip(adoptionSeries);
    return {
      code,
      commodityId: packTip.tip?.commodityId ?? packSeries[0].commodityId,
      latestPack: packTip.tip,
      packConflict: packTip.conflict,
      packHistory: packTip.history,
      latestAdoption: adoptionTip.tip,
      adoptionConflict: adoptionTip.conflict,
      adoptionHistory: adoptionTip.history,
      highestAdoptionVersion: adoptionTip.highestVersion,
    };
  });
}

/**
 * Resolves the latest company-scoped factor version for a (commodityId, substanceId) pair,
 * across ALL packs so versionNo and supersedesId stay monotonic and conflict-free.
 */
export function latestCompanyFactorTip(
  factors: ResidueSubstanceFactorVersion[],
  companyId: string,
  commodityId: string,
  substanceId: string,
) {
  const series = factors.filter(
    (f) =>
      f.companyId === companyId &&
      f.commodityId === commodityId &&
      f.substanceId === substanceId,
  );
  return resolveSeriesTip(series);
}

export function packChoiceFingerprint(choice: PackChoice): string {
  return JSON.stringify([
    choice.latestPack?.id ?? null,
    choice.latestPack?.versionNo ?? null,
    choice.latestPack?.evidenceRef ?? null,
    choice.latestPack?.applicabilityStatement ?? null,
    choice.latestAdoption?.id ?? null,
    choice.latestAdoption?.versionNo ?? null,
    choice.latestAdoption?.packVersionId ?? null,
    choice.latestAdoption?.overrideFactorVersionIds ?? [],
    choice.packConflict,
    choice.adoptionConflict,
  ]);
}
