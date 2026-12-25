import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@/api/client";
import { catalogsEndpoints } from "@/api/catalogs";
import { residueEndpoints } from "@/api/residue";
import { collectPages } from "@/api/query";
import { mrlImportSchema } from "@/features/catalogs/model/mrlImport";
import {
  buildPackChoices,
  latestCompanyFactorTip,
} from "@/features/compliance/model/companyPolicies";
import {
  parseFactorExpression,
  validateStepsClient,
} from "@/features/compliance/model/residuePolicies";
import { parseLabCsv } from "@/features/compliance/model/labCsv";
import {
  auditAdoption,
  auditPack,
  auditSystemFactor,
} from "../fixtures/apiAuditData";

vi.mock("@/api/client", () => ({
  apiFetch: vi.fn(),
  apiFetchResource: vi.fn(),
}));
beforeEach(() => vi.mocked(apiFetch).mockResolvedValue({}));
const request = {
  marketId: "00000000-0000-4000-8000-000000000001",
  commodityId: "00000000-0000-4000-8000-000000000002",
  effectiveFrom: "2026-11-18T10:00:00+07:00",
  sourceRef: "Verified regulation",
  limits: [{ substanceCode: "SUB-1", limitValue: "0.010", unit: "mg/kg" }],
};

describe("Audit API contracts", () => {
  it("sends the decision scope with an encoded explicit time zone", async () => {
    await catalogsEndpoints.resolveMrlVersion({
      marketId: "market",
      commodityId: "rice",
      decisionAt: request.effectiveFrom,
    });
    const [url] = vi.mocked(apiFetch).mock.calls.at(-1)!;
    const query = new URLSearchParams(url.split("?")[1]);
    expect(url.split("?")[0]).toBe("/api/mrl-versions/resolve");
    expect(Object.fromEntries(query)).toEqual({
      marketId: "market",
      commodityId: "rice",
      decisionAt: request.effectiveFrom,
    });
  });

  it("sends the viewed ETag for draft edits, limits and publication", async () => {
    await catalogsEndpoints.updateMrlVersion(
      "version/1",
      { sourceRef: "Updated source" },
      '"7"',
    );
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/mrl-versions/version%2F1",
      expect.objectContaining({
        method: "PATCH",
        headers: { "If-Match": '"7"' },
      }),
    );
    await catalogsEndpoints.upsertMrlLimit(
      "version",
      "substance/1",
      { limitValue: 0, unit: "mg/kg" },
      '"8"',
    );
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/mrl-versions/version/limits/substance%2F1",
      expect.objectContaining({
        method: "PUT",
        headers: { "If-Match": '"8"' },
        body: JSON.stringify({ limitValue: 0, unit: "mg/kg" }),
      }),
    );
    await catalogsEndpoints.publishMrlVersion("version", '"9"');
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/mrl-versions/version/publish",
      { method: "POST", headers: { "If-Match": '"9"' } },
    );
  });

  it("uses bodyless catalog DELETE with the required concurrency header", async () => {
    await catalogsEndpoints.deleteActiveSubstance("sub/1", '"3"');
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/active-substances/sub%2F1",
      { method: "DELETE", headers: { "If-Match": '"3"' } },
    );
    await catalogsEndpoints.deleteCommodity("rice", '"4"');
    expect(apiFetch).toHaveBeenLastCalledWith("/api/commodities/rice", {
      method: "DELETE",
      headers: { "If-Match": '"4"' },
    });
    expect(() => catalogsEndpoints.deleteCommodity("rice", "")).toThrow();
  });

  it("preserves the exact decimal token when writing a reviewed MRL limit", async () => {
    await catalogsEndpoints.upsertMrlLimit(
      "version",
      "substance",
      { limitValue: "123456789012.123456789012", unit: "mg/kg" },
      '"1"',
    );
    expect(vi.mocked(apiFetch).mock.calls.at(-1)![1]?.body).toBe(
      '{"limitValue":123456789012.123456789012,"unit":"mg/kg"}',
    );
    expect(() =>
      catalogsEndpoints.upsertMrlLimit(
        "version",
        "substance",
        { limitValue: "Infinity", unit: "mg/kg" },
        '"1"',
      ),
    ).toThrow();
  });

  it("loads every catalog/limit page and rejects invalid pagination", async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce({ items: ["first"], hasMore: true })
      .mockResolvedValueOnce({ items: ["second"], hasMore: false });
    expect(await collectPages(load)).toEqual(["first", "second"]);
    expect(load).toHaveBeenNthCalledWith(2, { page: 2, pageSize: 100 });
    await expect(
      collectPages(vi.fn().mockResolvedValue({ items: [], hasMore: true })),
    ).rejects.toThrow("pagination");
  });
  it("supports plan history pagination and applicable yield rule lookup", async () => {
    const { planningEndpoints } = await import("@/api/planning");
    await planningEndpoints.getHistory("plan/1", { page: 2, pageSize: 20 });
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/blend-plans/plan%2F1/history?page=2&pageSize=20",
    );

    await planningEndpoints.getApplicableYieldRules({
      ownerId: "owner-1",
      facilityId: "fac-1",
      compatibilityPolicyId: "compat-1",
    });
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/ledger/planning-yield-rules/applicable?ownerId=owner-1&facilityId=fac-1&compatibilityPolicyId=compat-1",
    );
  });

  it("uses the new 4-layer composable policy routes instead of removed Schema-2 routes", async () => {
    await catalogsEndpoints.importMrlVersion({ ...request, effectiveTo: null });
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/mrl-versions/import",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ ...request, effectiveTo: null }),
      }),
    );

    await residueEndpoints.getAnalyticalMethods({ activeOnly: true });
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/analytical-methods?activeOnly=true",
    );

    await residueEndpoints.setAnalyticalMethodStatus("m/1", { isActive: false });
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/analytical-methods/m%2F1/status",
      { method: "PATCH", body: '{"isActive":false}' },
    );

    await residueEndpoints.getMethodPolicies({ methodId: "m-1" });
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/residue-method-policies?methodId=m-1",
    );

    await residueEndpoints.getMassDefaults({ commodityId: "rice-1" });
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/residue-mass-defaults?commodityId=rice-1",
    );

    await residueEndpoints.getSubstanceFactors({
      commodityId: "rice-1",
      substanceId: "sub-1",
    });
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/residue-substance-factors?commodityId=rice-1&substanceId=sub-1",
    );

    await residueEndpoints.getPacks({
      commodityId: "rice-1",
      code: "RICE-FLOW-01",
    });
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/residue-packs?commodityId=rice-1&code=RICE-FLOW-01",
    );

    const error = new Error("Unsupported backend");
    vi.mocked(apiFetch).mockRejectedValueOnce(error);
    await expect(
      residueEndpoints.adoptPack({
        id: "ad-1",
        companyId: "company",
        packCode: "RICE-FLOW-01",
        packVersionId: "pack-1",
        versionNo: 1,
        supersedesId: null,
        overrideFactorVersionIds: [],
        effectiveFrom: "2026-11-18T00:00:00Z",
        effectiveTo: null,
        evidenceRef: "QA/1",
        applicabilityStatement: "Rice",
        reviewedBy: "Reviewer",
        reviewAuthority: "Lab",
        reviewedAt: "2026-11-18T00:00:00Z",
      }),
    ).rejects.toBe(error);
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/residue-pack-adoptions",
      expect.objectContaining({ method: "POST" }),
    );
  });
});

describe("MRL import validation", () => {
  it("preserves precise decimal strings and accepts an explicit offset", () => {
    const result = mrlImportSchema.parse(request);
    expect(result.limits[0].limitValue).toBe("0.010");
    expect(result.effectiveTo).toBeNull();
  });
  it.each([
    { limits: [] },
    { marketId: "not-an-id" },
    { effectiveFrom: "2026-11-18T10:00" },
    { effectiveTo: "2026-11-17T00:00:00Z" },
    { limits: [{ substanceCode: "SUB-1", limitValue: "-0.1", unit: "mg/kg" }] },
    { limits: [{ substanceCode: "SUB-1", limitValue: "NaN", unit: "mg/kg" }] },
    { limits: [{ substanceCode: "SUB-1", limitValue: "1", unit: "ppm" }] },
    {
      limits: [
        request.limits[0],
        { ...request.limits[0], substanceCode: "sub-1" },
      ],
    },
  ])("rejects invalid or duplicate import data: %j", (change) => {
    expect(mrlImportSchema.safeParse({ ...request, ...change }).success).toBe(
      false,
    );
  });
});

describe("Factor precision & CSV method validation", () => {
  it("parses exact scalars and ranges without losing precision", () => {
    expect(parseFactorExpression("0.123456789012345678")).toEqual({
      lower: "0.123456789012345678",
      upper: "0.123456789012345678",
    });
    expect(parseFactorExpression("[0.40, 0.550000000000000001]")).toEqual({
      lower: "0.40",
      upper: "0.550000000000000001",
    });
    expect(parseFactorExpression("0.80..0.40")).toBeNull();
    expect(parseFactorExpression("-0.1")).toBeNull();
  });

  it("enforces unit factor 1 on mass-conservation defaults", () => {
    expect(
      validateStepsClient(
        [
          {
            id: "s-1",
            process: "BLENDING",
            inputStage: "HEAD_RICE",
            outputStage: "BLENDED_RICE",
            outputFraction: "BLENDED_RICE",
            conditions: "UNCONDITIONAL",
            factorLower: "1.01",
            factorUpper: "1.01",
            factorSemantics: "STEP_CONCENTRATION",
            anchorStage: null,
            homogeneousMixing: true,
          },
        ],
        { requireUnitFactor: true },
      ),
    ).toContain("factor = 1");
  });

  it("validates and canonicalizes CSV method codes against active catalog", () => {
    const valid = parseLabCsv(
      "testLabel,originalResultText,resultKind,numericValue,method\nTricyclazole,0.01 mg/kg,NUMERIC,0.01,lc-ms/ms",
      { activeMethodCodes: ["LC-MS/MS"] },
    );
    expect(valid.errors).toEqual([]);
    expect(valid.rows[0].method).toBe("LC-MS/MS");

    const unknown = parseLabCsv(
      "testLabel,originalResultText,resultKind,numericValue,method\nTricyclazole,0.01 mg/kg,NUMERIC,0.01,LEGACY-FREE-TEXT",
      { activeMethodCodes: ["LC-MS/MS"] },
    );
    expect(unknown.errors[0]).toContain("LEGACY-FREE-TEXT");
  });
});

describe("Company pack selection & factor lineage", () => {
  it("resolves latest pack tip, adoption tip, and flags conflicting series", () => {
    const v3 = {
      ...auditPack,
      id: "pack-3",
      versionNo: 3,
      supersedesId: auditPack.id,
    };
    const choices = buildPackChoices([auditPack, v3], [auditAdoption], "company");
    expect(choices).toHaveLength(1);
    expect(choices[0].latestPack?.id).toBe("pack-3");
    expect(choices[0].latestAdoption?.id).toBe("adoption-1");
    expect(choices[0].packConflict).toBe(false);

    const forked = buildPackChoices(
      [auditPack, { ...auditPack, id: "pack-conflict", versionNo: 3 }],
      [],
      "company",
    );
    expect(forked[0].packConflict).toBe(true);
    expect(forked[0].latestPack).toBeNull();
  });

  it("tracks latest company factor across all packs for monotonic versioning", () => {
    const c1 = {
      ...auditSystemFactor,
      id: "ov-1",
      companyId: "company",
      versionNo: 1,
      supersedesId: null,
    };
    const c2 = {
      ...auditSystemFactor,
      id: "ov-2",
      companyId: "company",
      versionNo: 2,
      supersedesId: "ov-1",
    };
    const tip = latestCompanyFactorTip(
      [auditSystemFactor, c1, c2],
      "company",
      "rice-1",
      "sub-1",
    );
    expect(tip.tip?.id).toBe("ov-2");
    expect(tip.highestVersion).toBe(2);
  });
});
