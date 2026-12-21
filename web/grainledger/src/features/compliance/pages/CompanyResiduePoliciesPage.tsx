import { useMemo, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  ArrowsClockwise,
  Buildings,
  CheckCircle,
  Flask,
  PencilSimple,
  ShieldCheck,
  WarningCircle,
} from "@phosphor-icons/react";
import { catalogsEndpoints } from "@/api/catalogs";
import { collectPages } from "@/api/query";
import {
  residueEndpoints,
  type ResiduePackAdoptionVersion,
  type ResidueSubstanceFactorVersion,
} from "@/api/residue";
import { useAuthStore } from "@/app/store/authStore";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { compliancePaths } from "../paths";
import {
  buildPackChoices,
  latestCompanyFactorTip,
  packChoiceFingerprint,
  type PackChoice,
} from "../model/companyPolicies";
import {
  blankReviewEnvelope,
  CHEMICAL_PATHS,
  formatApiError,
  formatDateRange,
  formatFactorRange,
  getReviewEnvelopeReasons,
  localInputToIso,
  stepPathKey,
} from "../model/residuePolicies";
import {
  DisabledReasons,
  policyButtonClass,
  policyFieldClass,
  policyPanelClass,
  policyPrimaryButtonClass,
  ReviewEnvelopeFields,
} from "../components/PolicyFormHelpers";
import { SubstanceFactorEditorModal } from "../components/ResidueFactorsMatrixTab";

interface FrozenAdoptionRequest {
  id: string;
  payload: ResiduePackAdoptionVersion;
  serialized: string;
}

export function CompanyResiduePoliciesPage() {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  if (
    !user?.organizationId ||
    !user.permissions.includes("residue.company-policy.manage")
  ) {
    return (
      <p
        role="alert"
        className="rounded-xl border border-ink-tertiary/20 bg-surface-base p-6 text-sm text-ink-secondary"
      >
        {t("apiAudit.policy.denied")}
      </p>
    );
  }
  const scope = [
    user.id,
    user.organizationId,
    [...user.permissions].sort().join("|"),
  ].join(":");
  return (
    <CompanyPackAdoptionsWorkspace
      key={scope}
      scope={scope}
      companyId={user.organizationId}
      companyName={user.organizationName || user.organizationId}
    />
  );
}

function CompanyPackAdoptionsWorkspace({
  scope,
  companyId,
  companyName,
}: {
  scope: string;
  companyId: string;
  companyName: string;
}) {
  const { i18n } = useTranslation();
  const text = useWorkflowText();
  const cache = useQueryClient();

  const [selectedPackCode, setSelectedPackCode] = useState("");
  const [selectedPackVersionId, setSelectedPackVersionId] = useState("");
  const [selectionFingerprint, setSelectionFingerprint] = useState("");
  const [review, setReview] = useState(() => blankReviewEnvelope());
  const [confirmed, setConfirmed] = useState(false);
  const [pendingOverrides, setPendingOverrides] = useState<
    Record<string, ResidueSubstanceFactorVersion>
  >({});
  const [overrideModal, setOverrideModal] = useState<{
    substanceId: string;
    systemFactor: ResidueSubstanceFactorVersion;
    commodity: { id: string; code: string; name: string };
    substance: { id: string; code: string; name: string };
    previousCompanyFactor: ResidueSubstanceFactorVersion | null;
  } | null>(null);
  const [publishedOverrideNotice, setPublishedOverrideNotice] =
    useState<ResidueSubstanceFactorVersion | null>(null);
  const [adoptionRequestId, setAdoptionRequestId] = useState(() =>
    crypto.randomUUID(),
  );
  const [frozenRetry, setFrozenRetry] = useState<FrozenAdoptionRequest | null>(
    null,
  );
  const [sourceChanged, setSourceChanged] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const savingRef = useRef(false);

  const queryKey = ["company-residue-pack-adoptions", scope];

  const loadData = async () => {
    const [packsRes, adoptionsRes, factorsRes, commodities, substances] =
      await Promise.all([
        residueEndpoints.getPacks(),
        residueEndpoints.getPackAdoptions(),
        residueEndpoints.getSubstanceFactors(),
        collectPages(catalogsEndpoints.getCommodities).catch(() => []),
        collectPages(catalogsEndpoints.getActiveSubstances).catch(() => []),
      ]);
    return {
      packs: packsRes.items,
      adoptions: adoptionsRes.items.filter((a) => a.companyId === companyId),
      factors: factorsRes.items,
      commodities,
      substances,
    };
  };

  const query = useQuery({
    queryKey,
    queryFn: loadData,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const commodityById = useMemo(
    () => new Map((query.data?.commodities ?? []).map((c) => [c.id, c])),
    [query.data?.commodities],
  );
  const substanceById = useMemo(
    () => new Map((query.data?.substances ?? []).map((s) => [s.id, s])),
    [query.data?.substances],
  );

  const choices = useMemo(
    () =>
      buildPackChoices(
        query.data?.packs ?? [],
        query.data?.adoptions ?? [],
        companyId,
      ),
    [companyId, query.data?.adoptions, query.data?.packs],
  );

  const activeChoice: PackChoice | null = useMemo(
    () => choices.find((c) => c.code === selectedPackCode) ?? null,
    [choices, selectedPackCode],
  );

  const targetPack = useMemo(() => {
    if (!activeChoice) return null;
    if (selectedPackVersionId) {
      return (
        activeChoice.packHistory.find((p) => p.id === selectedPackVersionId) ??
        activeChoice.latestPack
      );
    }
    return activeChoice.latestPack;
  }, [activeChoice, selectedPackVersionId]);

  const effectiveOverridesMap = useMemo(() => {
    const map = new Map<string, { factor: ResidueSubstanceFactorVersion; isPendingPin: boolean }>();
    if (!activeChoice || !targetPack) return map;
    for (const ov of activeChoice.latestAdoption?.overrides ?? []) {
      if (ov.commodityId === targetPack.commodityId) {
        map.set(ov.substanceId, { factor: ov, isPendingPin: false });
      }
    }
    for (const [subId, ov] of Object.entries(pendingOverrides)) {
      if (ov.commodityId === targetPack.commodityId) {
        map.set(subId, { factor: ov, isPendingPin: true });
      }
    }
    return map;
  }, [activeChoice, pendingOverrides, targetPack]);

  const pinnedOverrideIds = useMemo(
    () => [...effectiveOverridesMap.values()].map((entry) => entry.factor.id),
    [effectiveOverridesMap],
  );

  const clearFrozenIfChanged = () => {
    setConfirmed(false);
    setError("");
    setNotice("");
    if (frozenRetry) {
      setFrozenRetry(null);
      setAdoptionRequestId(crypto.randomUUID());
    }
  };

  const selectPack = (choice: PackChoice) => {
    if (!choice.latestPack) return;
    setSelectedPackCode(choice.code);
    setSelectedPackVersionId(choice.latestPack.id);
    setSelectionFingerprint(packChoiceFingerprint(choice));
    setPendingOverrides({});
    setPublishedOverrideNotice(null);
    setFrozenRetry(null);
    setAdoptionRequestId(crypto.randomUUID());
    setSourceChanged(false);
    setConfirmed(false);
    setError("");
    setNotice("");
    // Show explicit empty company review fields — never silently substitute pack evidence.
    setReview(blankReviewEnvelope());
  };

  const resetSelection = () => {
    setSelectedPackCode("");
    setSelectedPackVersionId("");
    setSelectionFingerprint("");
    setPendingOverrides({});
    setPublishedOverrideNotice(null);
    setFrozenRetry(null);
    setAdoptionRequestId(crypto.randomUUID());
    setSourceChanged(false);
    setConfirmed(false);
    setError("");
    setReview(blankReviewEnvelope());
  };

  const disabledReasons = useMemo(() => {
    if (!activeChoice || !targetPack) {
      return [
        text(
          "Chọn một gói chính sách mặt hàng phía trên để bắt đầu rà soát áp dụng.",
          "Select a commodity policy pack above to start reviewing adoption.",
        ),
      ];
    }
    const reasons: string[] = [];
    if (activeChoice.packConflict || activeChoice.adoptionConflict) {
      reasons.push(
        text(
          "Chuỗi phiên bản gói hoặc lịch sử áp dụng đang xung đột. Vui lòng tải lại.",
          "Pack version chain or adoption history has a conflict. Reload to inspect.",
        ),
      );
    }
    if (sourceChanged) {
      reasons.push(
        text(
          "Gói nguồn hoặc lịch sử áp dụng đã thay đổi trong lúc rà soát. Hãy chọn và rà soát lại.",
          "The source pack or adoption history changed during review. Reselect and review again.",
        ),
      );
    }
    reasons.push(
      ...getReviewEnvelopeReasons(review, text, { requireFormal: true }),
    );
    if (!confirmed) {
      reasons.push(
        text(
          "Cần tick xác nhận đã kiểm tra gói chính sách, thành phần và căn cứ doanh nghiệp.",
          "Confirm that you reviewed the pack, components, and company evidence.",
        ),
      );
    }
    return reasons;
  }, [activeChoice, confirmed, review, sourceChanged, targetPack, text]);

  const submitAdoption = async (event?: FormEvent, useFrozen = false) => {
    event?.preventDefault();
    if (savingRef.current || !activeChoice || !targetPack) return;
    if (!useFrozen && (disabledReasons.length > 0 || busy)) return;

    savingRef.current = true;
    setBusy(true);
    setError("");
    setNotice("");

    try {
      let requestPayload: ResiduePackAdoptionVersion;
      if (useFrozen && frozenRetry) {
        // Exact idempotent replay: same ID and identical payload by the same actor.
        requestPayload = frozenRetry.payload;
      } else {
        const latest = await loadData();
        const latestChoices = buildPackChoices(
          latest.packs,
          latest.adoptions,
          companyId,
        );
        const latestMatch = latestChoices.find(
          (c) => c.code === activeChoice.code,
        );
        if (
          !latestMatch ||
          packChoiceFingerprint(latestMatch) !== selectionFingerprint
        ) {
          cache.setQueryData(queryKey, latest);
          setSourceChanged(true);
          setConfirmed(false);
          throw new Error(
            text(
              "Nguồn gói chính sách hoặc lịch sử áp dụng của doanh nghiệp đã thay đổi. Hãy rà soát lại trước khi công bố.",
              "The source pack or company adoption history changed. Review again before publishing.",
            ),
          );
        }

        requestPayload = {
          id: adoptionRequestId,
          companyId,
          packCode: targetPack.code,
          packVersionId: targetPack.id,
          versionNo: activeChoice.latestAdoption
            ? activeChoice.highestAdoptionVersion + 1
            : 1,
          supersedesId: activeChoice.latestAdoption?.id ?? null,
          overrideFactorVersionIds: pinnedOverrideIds,
          effectiveFrom: localInputToIso(review.effectiveFrom)!,
          effectiveTo: review.effectiveTo
            ? localInputToIso(review.effectiveTo)
            : null,
          evidenceRef: review.evidenceRef.trim(),
          applicabilityStatement: review.applicabilityStatement.trim(),
          reviewedBy: review.reviewedBy.trim(),
          reviewAuthority: review.reviewAuthority.trim(),
          reviewedAt: localInputToIso(review.reviewedAt)!,
        };
        setFrozenRetry({
          id: requestPayload.id,
          payload: requestPayload,
          serialized: JSON.stringify(requestPayload),
        });
      }

      const created = await residueEndpoints.adoptPack(requestPayload);
      setFrozenRetry(null);
      setAdoptionRequestId(crypto.randomUUID());
      setPendingOverrides({});
      setPublishedOverrideNotice(null);
      setSelectedPackCode("");
      setSelectedPackVersionId("");
      setConfirmed(false);
      setReview(blankReviewEnvelope());
      setNotice(
        text(
          `Đã công bố áp dụng gói ${created.packCode} v${created.versionNo} (ghim gói hệ thống v${created.pack?.versionNo ?? "?"} và ${created.overrideFactorVersionIds.length} hệ số ghi đè).`,
          `Published pack adoption ${created.packCode} v${created.versionNo} (pinned pack v${created.pack?.versionNo ?? "?"} with ${created.overrideFactorVersionIds.length} override(s)).`,
        ),
      );
      await cache.invalidateQueries({ queryKey });
    } catch (err) {
      setError(
        formatApiError(
          err,
          text(
            "Không thể công bố áp dụng gói chính sách.",
            "Failed to publish pack adoption.",
          ),
        ),
      );
    } finally {
      savingRef.current = false;
      setBusy(false);
    }
  };

  const noEndLabel = text("Không thời hạn", "No end date");
  const sortedHistory = useMemo(
    () =>
      [...(query.data?.adoptions ?? [])].sort(
        (a, b) =>
          a.packCode.localeCompare(b.packCode) || b.versionNo - a.versionNo,
      ),
    [query.data?.adoptions],
  );

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-ink-tertiary/15 pb-4">
        <div>
          <p
            data-ui-detail="secondary"
            className="text-xs font-semibold uppercase tracking-wider text-accent-primary"
          >
            {text("TUÂN THỦ & CHÍNH SÁCH DƯ LƯỢNG (SCHEMA 3)", "COMPLIANCE & RESIDUE POLICY PACKS (SCHEMA 3)")}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-ink-primary">
            {text(
              "Áp dụng gói chính sách doanh nghiệp",
              "Company residue pack adoptions",
            )}
          </h1>
          <p
            data-ui-detail="secondary"
            className="mt-0.5 max-w-2xl text-xs text-ink-secondary"
          >
            {text(
              "Rà soát căn cứ khoa học, ghim phiên bản gói mặt hàng và (nếu cần) công bố hệ số ghi đè doanh nghiệp. Công bố hệ số ghi đè và ghim vào bản áp dụng là hai thao tác độc lập.",
              "Review scientific basis, pin a commodity policy pack version, and optionally publish company factor overrides. Publishing an override factor and pinning it in an adoption are separate operations.",
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={compliancePaths.profiles} className={policyButtonClass}>
            <Flask size={15} aria-hidden="true" />
            <span>{text("Gói chính sách dư lượng", "Residue policy packs")}</span>
          </Link>
          <button
            type="button"
            className={policyButtonClass}
            disabled={busy || query.isFetching}
            aria-label={text("Tải lại", "Reload")}
            onClick={() => void query.refetch()}
          >
            <ArrowsClockwise size={15} aria-hidden="true" />
            <span>{text("Tải lại", "Reload")}</span>
          </button>
        </div>
      </header>

      <p className="flex items-center gap-2 text-xs font-medium text-ink-secondary">
        <Buildings size={16} className="text-accent-primary" aria-hidden="true" />
        <span>{companyName}</span>
      </p>

      {error && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-xl border border-functional-rejected-border bg-functional-rejected-bg p-4 text-xs text-accent-danger"
        >
          <div className="flex items-start gap-2">
            <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          {frozenRetry && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                className={policyPrimaryButtonClass}
                onClick={() => void submitAdoption(undefined, true)}
              >
                {text(
                  "Thử lại đúng yêu cầu áp dụng gói (không công bố lại override)",
                  "Retry exact pack adoption request (without re-publishing overrides)",
                )}
              </button>
              <span className="font-mono text-[10px] text-ink-secondary">
                ID: {frozenRetry.id}
              </span>
            </div>
          )}
        </div>
      )}

      {publishedOverrideNotice && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-50/70 p-4 text-xs text-ink-primary dark:bg-amber-950/30"
        >
          <CheckCircle size={16} weight="fill" className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              {text(
                `Bước 1 hoàn tất: Đã công bố hệ số ghi đè doanh nghiệp (${substanceById.get(publishedOverrideNotice.substanceId)?.code ?? publishedOverrideNotice.substanceId} v${publishedOverrideNotice.versionNo}).`,
                `Step 1 complete: Published company override factor (${substanceById.get(publishedOverrideNotice.substanceId)?.code ?? publishedOverrideNotice.substanceId} v${publishedOverrideNotice.versionNo}).`,
              )}
            </p>
            <p className="mt-0.5 text-ink-secondary">
              {text(
                "Bước 2: Hoàn tất khung thẩm định và bấm công bố bản áp dụng gói bên dưới để ghim phiên bản hệ số này. Nếu bước 2 thất bại, bạn chỉ cần thử lại bước 2 mà không phải công bố lại hệ số.",
                "Step 2: Complete the formal review fields and publish the pack adoption below to pin this override factor. If Step 2 fails, retry Step 2 without re-publishing the factor.",
              )}
            </p>
          </div>
        </div>
      )}

      {notice && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl bg-functional-balanced-bg p-4 text-xs font-medium text-accent-primary"
        >
          <CheckCircle size={16} weight="fill" aria-hidden="true" />
          <span>{notice}</span>
        </p>
      )}

      {query.isPending ? (
        <div className="flex justify-center py-10">
          <GrainLoader
            label={text(
              "Đang tải gói chính sách và lịch sử áp dụng...",
              "Loading policy packs and adoption history...",
            )}
          />
        </div>
      ) : query.isError ? (
        <p role="alert" className="text-sm text-accent-danger">
          {formatApiError(
            query.error,
            text("Không thể tải dữ liệu chính sách.", "Failed to load policy data."),
          )}
        </p>
      ) : (
        <>
          <section className={policyPanelClass + " space-y-4 p-5 sm:p-6"}>
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink-primary">
              <ShieldCheck size={20} className="text-accent-primary" aria-hidden="true" />
              <span>
                {text(
                  "Chọn gói chính sách mặt hàng để rà soát áp dụng",
                  "Select a commodity policy pack to review for adoption",
                )}
              </span>
            </h2>

            {choices.length === 0 ? (
              <p className="rounded-xl bg-surface-raised/50 p-6 text-center text-xs text-ink-secondary">
                {text(
                  "Chưa có gói chính sách mặt hàng nào do Quản trị hệ thống công bố.",
                  "No commodity policy packs have been published by the administrator yet.",
                )}
              </p>
            ) : (
              <div className="grid gap-3 lg:grid-cols-2">
                {choices.map((choice) => {
                  const pack = choice.latestPack;
                  const commodity = commodityById.get(choice.commodityId);
                  const isSelected = selectedPackCode === choice.code;
                  return (
                    <article
                      key={choice.code}
                      className={`rounded-xl border p-4 space-y-3 transition-all ${
                        isSelected
                          ? "border-accent-primary bg-accent-primary/5 ring-2 ring-accent-primary/15"
                          : "border-ink-tertiary/20 bg-surface-base dark:bg-surface-raised"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className="font-mono text-sm text-ink-primary">
                              {choice.code}
                            </strong>
                            {pack && (
                              <StatusBadge
                                status="ACTIVE"
                                size="sm"
                                label={text(`Gói v${pack.versionNo}`, `Pack v${pack.versionNo}`)}
                              />
                            )}
                            {choice.latestAdoption && (
                              <StatusBadge
                                status="COMPLIANT"
                                size="sm"
                                label={text(
                                  `Đang dùng áp dụng v${choice.latestAdoption.versionNo}`,
                                  `Adopted v${choice.latestAdoption.versionNo}`,
                                )}
                              />
                            )}
                            {(choice.packConflict || choice.adoptionConflict) && (
                              <StatusBadge
                                status="HOLD"
                                size="sm"
                                label={text("Xung đột", "Conflict")}
                              />
                            )}
                          </div>
                          <p className="mt-1 text-xs text-ink-secondary">
                            {commodity
                              ? `${commodity.name} (${commodity.code})`
                              : choice.commodityId}
                            {pack
                              ? ` · ${pack.factors.length} ${text("hoạt chất", "substances")} · ${pack.methodPolicies.length} ${text("phương pháp", "methods")}`
                              : ""}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={
                            !pack ||
                            choice.packConflict ||
                            choice.adoptionConflict ||
                            busy
                          }
                          aria-label={text(
                            `Rà soát áp dụng gói ${choice.code}`,
                            `Review adoption for pack ${choice.code}`,
                          )}
                          className={
                            isSelected ? policyButtonClass : policyPrimaryButtonClass
                          }
                          onClick={() => selectPack(choice)}
                        >
                          {choice.latestAdoption
                            ? text("Rà soát / Nâng cấp", "Review / Upgrade")
                            : text("Rà soát áp dụng", "Review adoption")}
                        </button>
                      </div>

                      {pack && (
                        <div className="space-y-1 text-[11px] text-ink-secondary">
                          <p>
                            <span className="font-semibold text-ink-primary">
                              {text("Hiệu lực gói:", "Pack window:")}
                            </span>{" "}
                            {formatDateRange(
                              pack.effectiveFrom,
                              pack.effectiveTo,
                              i18n.language,
                              noEndLabel,
                            )}
                          </p>
                          <p className="break-words">
                            <span className="font-semibold text-ink-primary">
                              {text("Thẩm định gói:", "Pack review:")}
                            </span>{" "}
                            {pack.reviewedBy} · {pack.reviewAuthority} · {pack.evidenceRef}
                          </p>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {activeChoice && targetPack && (
            <form
              onSubmit={(e) => void submitAdoption(e, false)}
              className={policyPanelClass + " space-y-5 p-5 sm:p-6"}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-tertiary/15 pb-3">
                <div>
                  <h3 className="font-display text-base font-bold text-ink-primary">
                    {text(
                      `Rà soát & ghim gói ${targetPack.code}`,
                      `Review & pin pack ${targetPack.code}`,
                    )}
                  </h3>
                  <p className="text-xs text-ink-secondary">
                    {activeChoice.latestAdoption
                      ? text(
                          `Sẽ tạo bản áp dụng v${activeChoice.highestAdoptionVersion + 1} thay thế v${activeChoice.latestAdoption.versionNo}.`,
                          `Will publish adoption v${activeChoice.highestAdoptionVersion + 1} superseding v${activeChoice.latestAdoption.versionNo}.`,
                        )
                      : text(
                          "Sẽ tạo bản áp dụng đầu tiên (v1) cho doanh nghiệp.",
                          "Will publish initial company pack adoption (v1).",
                        )}
                  </p>
                </div>

                {activeChoice.packHistory.length > 1 && (
                  <label className="text-xs font-semibold text-ink-secondary">
                    <span>{text("Phiên bản gói ghim", "Pinned pack version")}</span>
                    <select
                      className={policyFieldClass + " font-mono"}
                      value={targetPack.id}
                      onChange={(e) => {
                        setSelectedPackVersionId(e.target.value);
                        clearFrozenIfChanged();
                      }}
                    >
                      {activeChoice.packHistory.map((pv) => (
                        <option key={pv.id} value={pv.id}>
                          v{pv.versionNo}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>

              <div className="grid gap-3 rounded-xl border border-ink-tertiary/15 bg-surface-raised/35 p-4 text-xs sm:grid-cols-2 dark:bg-surface-overlay/20">
                <div>
                  <span className="font-semibold text-ink-secondary block">
                    {text("Bằng chứng của gói hệ thống", "Pack evidence reference")}
                  </span>
                  <span className="text-ink-primary break-words">
                    {targetPack.evidenceRef}
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-ink-secondary block">
                    {text("Người / Thẩm quyền thẩm định gói", "Pack reviewer / authority")}
                  </span>
                  <span className="text-ink-primary">
                    {targetPack.reviewedBy} · {targetPack.reviewAuthority}
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <span className="font-semibold text-ink-secondary block">
                    {text("Tuyên bố phạm vi áp dụng của gói", "Pack applicability statement")}
                  </span>
                  <span className="text-ink-primary">
                    {targetPack.applicabilityStatement}
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-ink-secondary block">
                    {text("Tầng 1 · Bảo toàn khối lượng", "Layer 1 · Mass default")}
                  </span>
                  <span className="font-mono text-ink-primary">
                    {targetPack.massDefault
                      ? `v${targetPack.massDefault.versionNo} (${targetPack.massDefault.steps.length} steps)`
                      : targetPack.massDefaultVersionId}
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-ink-secondary block">
                    {text("Tầng 2b · Phương pháp", "Layer 2b · Method policies")}
                  </span>
                  <span className="font-mono text-ink-primary">
                    {targetPack.methodPolicies
                      .map((mp) => `${mp.methodCode} v${mp.versionNo}`)
                      .join(", ") || "—"}
                  </span>
                </div>
              </div>

              {/* Factor breakdown + Inline Company Override controls */}
              <div className="space-y-2.5">
                <div>
                  <h4 className="font-display text-sm font-bold text-ink-primary">
                    {text(
                      "Hệ số chế biến theo hoạt chất & ghi đè riêng của doanh nghiệp",
                      "Substance processing factors & company overrides",
                    )}
                  </h4>
                  <p className="text-[11px] text-ink-secondary">
                    {text(
                      "Bấm ghi đè để công bố phiên bản hệ số mới cho doanh nghiệp (Bước 1), sau đó hoàn tất áp dụng gói bên dưới để ghim phiên bản đó (Bước 2).",
                      "Click Override to publish a company-scoped factor version (Step 1), then publish the pack adoption below to pin it (Step 2).",
                    )}
                  </p>
                </div>

                <div className="overflow-x-auto rounded-xl border border-ink-tertiary/15">
                  <table className="min-w-full divide-y divide-ink-tertiary/15 text-xs">
                    <thead className="bg-surface-raised/60 text-[11px] uppercase text-ink-secondary">
                      <tr>
                        <th scope="col" className="px-3 py-2 text-left">
                          {text("Hoạt chất & Nguồn", "Substance & Source")}
                        </th>
                        {CHEMICAL_PATHS.map((path) => (
                          <th key={path.key} scope="col" className="px-3 py-2 text-left whitespace-nowrap">
                            {path.process} · {path.outputFraction}
                          </th>
                        ))}
                        <th scope="col" className="px-3 py-2 text-right">
                          {text("Ghi đè", "Override")}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink-tertiary/10">
                      {targetPack.factors.map((sysFactor) => {
                        const sub = substanceById.get(sysFactor.substanceId) ?? {
                          id: sysFactor.substanceId,
                          code: sysFactor.substanceId.slice(0, 8),
                          name: sysFactor.residueDefinition,
                        };
                        const commodity = commodityById.get(targetPack.commodityId) ?? {
                          id: targetPack.commodityId,
                          code: "COMMODITY",
                          name: targetPack.commodityId,
                        };
                        const overrideEntry = effectiveOverridesMap.get(
                          sysFactor.substanceId,
                        );
                        const activeFactor = overrideEntry?.factor ?? sysFactor;
                        const companySeriesTip = latestCompanyFactorTip(
                          query.data?.factors ?? [],
                          companyId,
                          targetPack.commodityId,
                          sysFactor.substanceId,
                        );
                        return (
                          <tr key={sysFactor.id}>
                            <th scope="row" className="px-3 py-2.5 text-left align-top">
                              <div className="font-semibold text-ink-primary">
                                {sub.name} ({sub.code})
                              </div>
                              <div className="mt-1 flex flex-wrap gap-1 font-normal">
                                {overrideEntry ? (
                                  <StatusBadge
                                    status={
                                      overrideEntry.isPendingPin ? "PENDING" : "COMPLIANT"
                                    }
                                    size="sm"
                                    label={
                                      overrideEntry.isPendingPin
                                        ? text(
                                            `Override v${overrideEntry.factor.versionNo} (chưa ghim)`,
                                            `Override v${overrideEntry.factor.versionNo} (pending pin)`,
                                          )
                                        : text(
                                            `Override v${overrideEntry.factor.versionNo}`,
                                            `Override v${overrideEntry.factor.versionNo}`,
                                          )
                                    }
                                  />
                                ) : (
                                  <StatusBadge
                                    status="ACTIVE"
                                    size="sm"
                                    label={text(
                                      `Hệ thống v${sysFactor.versionNo}`,
                                      `System v${sysFactor.versionNo}`,
                                    )}
                                  />
                                )}
                              </div>
                            </th>
                            {CHEMICAL_PATHS.map((path) => {
                              const step = activeFactor.steps.find(
                                (s) => stepPathKey(s) === path.key,
                              );
                              return (
                                <td key={path.key} className="px-3 py-2.5 font-mono text-[11px]">
                                  {step ? (
                                    <button
                                      type="button"
                                      disabled={companySeriesTip.conflict || busy}
                                      aria-label={text(
                                        `Ghi đè hệ số ${sub.name} (${sub.code}) công đoạn ${path.process} ${path.outputFraction}`,
                                        `Override ${sub.name} (${sub.code}) ${path.process} ${path.outputFraction} factor`,
                                      )}
                                      onClick={() =>
                                        setOverrideModal({
                                          substanceId: sysFactor.substanceId,
                                          systemFactor: sysFactor,
                                          commodity,
                                          substance: sub,
                                          previousCompanyFactor:
                                            companySeriesTip.tip,
                                        })
                                      }
                                      className="rounded-md border border-transparent px-1.5 py-0.5 text-left text-ink-primary hover:border-accent-primary/40 hover:bg-accent-primary/10 disabled:opacity-50"
                                    >
                                      {formatFactorRange(step.factorLower, step.factorUpper)}
                                    </button>
                                  ) : (
                                    <span className="text-ink-tertiary">—</span>
                                  )}
                                </td>
                              );
                            })}
                            <td className="px-3 py-2.5 text-right align-top">
                              <button
                                type="button"
                                disabled={companySeriesTip.conflict || busy}
                                aria-label={text(
                                  `Chỉnh sửa ghi đè doanh nghiệp cho hoạt chất ${sub.name} (${sub.code})`,
                                  `Edit company override for substance ${sub.name} (${sub.code})`,
                                )}
                                className={policyButtonClass}
                                onClick={() =>
                                  setOverrideModal({
                                    substanceId: sysFactor.substanceId,
                                    systemFactor: sysFactor,
                                    commodity,
                                    substance: sub,
                                    previousCompanyFactor: companySeriesTip.tip,
                                  })
                                }
                              >
                                <PencilSimple size={13} aria-hidden="true" />
                                <span>{text("Ghi đè", "Override")}</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <ReviewEnvelopeFields
                idPrefix="company-pack-adoption"
                legend={text(
                  "Khung thẩm định chính thức của doanh nghiệp (sẽ gửi trực tiếp lên máy chủ)",
                  "Company formal review envelope (submitted directly to the server)",
                )}
                value={review}
                onChange={(next) => {
                  setReview(next);
                  clearFrozenIfChanged();
                }}
                disabled={busy}
                formal
              />

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-ink-tertiary/20 bg-surface-raised/40 p-3 text-xs leading-relaxed text-ink-primary">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 shrink-0 accent-accent-primary"
                  checked={confirmed}
                  disabled={sourceChanged || busy}
                  onChange={(e) => {
                    setConfirmed(e.target.checked);
                    if (frozenRetry) {
                      setFrozenRetry(null);
                      setAdoptionRequestId(crypto.randomUUID());
                    }
                  }}
                />
                <span>
                  {text(
                    "Tôi xác nhận đã rà soát toàn bộ thông tin gói chính sách, các phiên bản thành phần, hệ số ghi đè doanh nghiệp (nếu có) và căn cứ áp dụng trước khi công bố.",
                    "I confirm I have reviewed the policy pack, component versions, company overrides (if any), and company-specific review metadata before publication.",
                  )}
                </span>
              </label>

              <DisabledReasons reasons={disabledReasons} />

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  className={policyButtonClass}
                  disabled={busy}
                  onClick={resetSelection}
                >
                  {text("Chọn lại gói khác", "Choose another pack")}
                </button>
                <button
                  type="submit"
                  className={policyPrimaryButtonClass}
                  disabled={busy || disabledReasons.length > 0}
                >
                  {busy
                    ? text("Đang công bố...", "Publishing...")
                    : activeChoice.latestAdoption
                      ? text(
                          `Công bố áp dụng v${activeChoice.highestAdoptionVersion + 1}`,
                          `Publish adoption v${activeChoice.highestAdoptionVersion + 1}`,
                        )
                      : text("Công bố áp dụng gói v1", "Publish pack adoption v1")}
                </button>
              </div>
            </form>
          )}

          <section className={policyPanelClass + " overflow-hidden"}>
            <h2 className="p-5 font-display text-base font-bold text-ink-primary">
              {text(
                "Lịch sử áp dụng gói chính sách doanh nghiệp",
                "Company pack adoption history",
              )}
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-raised/60 text-ink-secondary">
                  <tr>
                    <th scope="col" className="px-5 py-3">
                      {text("Gói & Phiên bản áp dụng", "Pack & Adoption version")}
                    </th>
                    <th scope="col" className="px-5 py-3">
                      {text("Ghi đè ghim", "Pinned overrides")}
                    </th>
                    <th scope="col" className="px-5 py-3">
                      {text("Cửa sổ hiệu lực", "Effective period")}
                    </th>
                    <th scope="col" className="px-5 py-3">
                      {text("Thẩm định", "Review metadata")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-tertiary/10">
                  {sortedHistory.map((adoption) => (
                    <tr key={adoption.id}>
                      <td className="px-5 py-3.5 font-mono font-bold text-ink-primary">
                        {adoption.packCode} · v{adoption.versionNo}
                        <span className="block font-sans text-[11px] font-normal text-ink-secondary">
                          {text(
                            `Ghim gói hệ thống v${adoption.pack?.versionNo ?? "?"}`,
                            `Pinned pack v${adoption.pack?.versionNo ?? "?"}`,
                          )}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-ink-secondary">
                        {adoption.overrides.length > 0 ? (
                          <ul className="space-y-0.5 font-mono text-[11px]">
                            {adoption.overrides.map((ov) => (
                              <li key={ov.id}>
                                {substanceById.get(ov.substanceId)?.code ??
                                  ov.substanceId.slice(0, 8)}{" "}
                                v{ov.versionNo}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span>{text("Không có ghi đè", "None")}</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-ink-secondary">
                        {formatDateRange(
                          adoption.effectiveFrom,
                          adoption.effectiveTo,
                          i18n.language,
                          noEndLabel,
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-ink-secondary">
                        <p className="font-medium text-ink-primary">
                          {adoption.reviewedBy} · {adoption.reviewAuthority}
                        </p>
                        <details className="mt-1">
                          <summary className="cursor-pointer text-[11px]">
                            {text("Xem bằng chứng", "View evidence")}
                          </summary>
                          <p className="mt-1 break-words text-[11px]">
                            {adoption.evidenceRef} · {adoption.applicabilityStatement}
                          </p>
                        </details>
                      </td>
                    </tr>
                  ))}
                  {sortedHistory.length === 0 && (
                    <tr>
                      <td
                        colSpan={4}
                        className="p-8 text-center text-ink-secondary"
                      >
                        {text(
                          "Doanh nghiệp chưa công bố bản áp dụng gói chính sách nào.",
                          "No pack adoptions published for this company yet.",
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {overrideModal && (
        <SubstanceFactorEditorModal
          companyId={companyId}
          commodity={overrideModal.commodity}
          substance={overrideModal.substance}
          previous={overrideModal.previousCompanyFactor}
          seedFrom={
            overrideModal.previousCompanyFactor ?? overrideModal.systemFactor
          }
          lockedResidueDefinition={overrideModal.systemFactor.residueDefinition}
          reviewContextSummary={text(
            `Đang tạo hệ số ghi đè cho gói ${selectedPackCode} · giữ nguyên định nghĩa dư lượng "${overrideModal.systemFactor.residueDefinition}". Hệ số trước đó trên toàn hệ thống của doanh nghiệp: ${overrideModal.previousCompanyFactor ? `v${overrideModal.previousCompanyFactor.versionNo}` : "chưa có"}.`,
            `Creating company override for pack ${selectedPackCode} · retaining residue definition "${overrideModal.systemFactor.residueDefinition}". Latest company factor across all packs: ${overrideModal.previousCompanyFactor ? `v${overrideModal.previousCompanyFactor.versionNo}` : "none"}.`,
          )}
          onClose={() => setOverrideModal(null)}
          onSaved={(created) => {
            setOverrideModal(null);
            setPublishedOverrideNotice(created);
            setPendingOverrides((curr) => ({
              ...curr,
              [created.substanceId]: created,
            }));
            // A newly pinned override changes the adoption payload, so reset any frozen retry ID.
            setFrozenRetry(null);
            setAdoptionRequestId(crypto.randomUUID());
            setConfirmed(false);
            cache.setQueryData<Awaited<ReturnType<typeof loadData>>>(
              queryKey,
              (prev) =>
                prev
                  ? { ...prev, factors: [...prev.factors, created] }
                  : prev,
            );
          }}
        />
      )}
    </div>
  );
}
