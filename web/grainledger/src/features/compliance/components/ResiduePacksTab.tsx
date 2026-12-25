import { useId, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  CheckCircle,
  Package,
  Plus,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { type ActiveSubstanceDto, type CommodityDto } from "@/api/catalogs";
import {
  residueEndpoints,
  type ResiduePackDetail,
  type ResiduePackVersion,
} from "@/api/residue";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { Modal } from "@/shared/ui/Modal";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import {
  blankReviewEnvelope,
  formatApiError,
  formatDateRange,
  formatFactorRange,
  getReviewEnvelopeReasons,
  localInputToIso,
  nowLocalDateTimeInput,
  resolveSeriesTip,
} from "../model/residuePolicies";
import {
  DisabledReasons,
  policyButtonClass,
  policyFieldClass,
  policyPanelClass,
  policyPrimaryButtonClass,
  ReviewEnvelopeFields,
} from "./PolicyFormHelpers";

export function ResiduePacksTab({
  commodities,
  substances,
  canManage,
}: {
  commodities: CommodityDto[];
  substances: ActiveSubstanceDto[];
  canManage: boolean;
}) {
  const { i18n } = useTranslation();
  const text = useWorkflowText();
  const cache = useQueryClient();
  const [commodityFilter, setCommodityFilter] = useState("");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [editor, setEditor] = useState<{ previous: ResiduePackDetail | null } | null>(
    null,
  );

  const packsQuery = useQuery({
    queryKey: ["residue-packs", commodityFilter || "all"],
    queryFn: () =>
      residueEndpoints.getPacks(
        commodityFilter ? { commodityId: commodityFilter } : undefined,
      ),
    retry: false,
  });

  const commodityById = useMemo(
    () => new Map(commodities.map((c) => [c.id, c])),
    [commodities],
  );
  const substanceById = useMemo(
    () => new Map(substances.map((s) => [s.id, s])),
    [substances],
  );

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const items = (packsQuery.data?.items ?? []).filter((pack) => {
      if (!q) return true;
      const commodity = commodityById.get(pack.commodityId);
      return `${pack.code} ${commodity?.name ?? ""} ${commodity?.code ?? ""} ${pack.evidenceRef}`
        .toLowerCase()
        .includes(q);
    });
    const map = new Map<string, ResiduePackDetail[]>();
    for (const item of items) {
      const list = map.get(item.code) ?? [];
      list.push(item);
      map.set(item.code, list);
    }
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([code, series]) => ({
        code,
        commodity: commodityById.get(series[0].commodityId),
        ...resolveSeriesTip(series),
      }));
  }, [commodityById, packsQuery.data?.items, search]);

  const noEndLabel = text("Không thời hạn", "No end date");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block text-xs font-semibold text-ink-secondary">
            <span>{text("Lọc theo mặt hàng", "Filter by commodity")}</span>
            <select
              className={policyFieldClass + " min-w-[200px]"}
              value={commodityFilter}
              onChange={(e) => setCommodityFilter(e.target.value)}
            >
              <option value="">{text("Tất cả mặt hàng", "All commodities")}</option>
              {commodities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-ink-secondary">
            <span>{text("Tìm mã gói", "Search pack code")}</span>
            <input
              type="search"
              className={policyFieldClass + " min-w-[220px]"}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="RICE-EU-2026"
            />
          </label>
        </div>

        {canManage && (
          <button
            type="button"
            disabled={!commodities.length}
            className={policyPrimaryButtonClass}
            onClick={() => {
              setNotice("");
              setEditor({ previous: null });
            }}
          >
            <Plus size={15} weight="bold" aria-hidden="true" />
            <span>{text("Công bố gói chính sách mới", "Publish new policy pack")}</span>
          </button>
        )}
      </div>

      {notice && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl bg-functional-balanced-bg px-4 py-3 text-xs font-medium text-accent-primary"
        >
          <CheckCircle size={16} weight="fill" aria-hidden="true" />
          <span>{notice}</span>
        </p>
      )}

      {packsQuery.isPending ? (
        <div className="flex justify-center py-10">
          <GrainLoader
            size="sm"
            label={text("Đang tải gói chính sách dư lượng...", "Loading commodity policy packs...")}
          />
        </div>
      ) : packsQuery.isError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-functional-rejected-border bg-functional-rejected-bg p-4 text-xs text-accent-danger"
        >
          <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            {formatApiError(
              packsQuery.error,
              text("Không thể tải gói chính sách.", "Failed to load policy packs."),
            )}
          </span>
        </div>
      ) : grouped.length === 0 ? (
        <div className={policyPanelClass + " p-8 text-center text-xs text-ink-secondary"}>
          <Package size={28} className="mx-auto mb-2 text-ink-tertiary" aria-hidden="true" />
          <p className="font-semibold text-ink-primary">
            {text("Chưa có gói chính sách mặt hàng nào", "No commodity policy packs yet")}
          </p>
          <p className="mt-1">
            {text(
              "Gói chính sách (Tầng 4a) ghép mặc định bảo toàn khối lượng, chính sách phương pháp và các hệ số hoạt chất hệ thống dưới một khung thẩm định.",
              "Policy packs (Layer 4a) compose a mass default, method policies, and system substance factors under one formal review envelope.",
            )}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map((group) => (
            <article key={group.code} className={policyPanelClass + " overflow-hidden"}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-tertiary/15 bg-surface-raised/40 px-5 py-3.5 dark:bg-surface-overlay/20">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-ink-primary">
                      {group.code}
                    </span>
                    {group.tip && (
                      <StatusBadge
                        status="ACTIVE"
                        size="sm"
                        label={`v${group.tip.versionNo}`}
                      />
                    )}
                    {group.commodity && (
                      <span className="text-xs text-ink-secondary">
                        {group.commodity.name} ({group.commodity.code})
                      </span>
                    )}
                  </div>
                  {group.tip && (
                    <p className="mt-0.5 text-[11px] text-ink-secondary">
                      {formatDateRange(
                        group.tip.effectiveFrom,
                        group.tip.effectiveTo,
                        i18n.language,
                        noEndLabel,
                      )}{" "}
                      · {group.tip.methodPolicies.length} {text("phương pháp", "methods")} ·{" "}
                      {group.tip.factors.length} {text("hoạt chất", "substances")}
                    </p>
                  )}
                </div>

                {canManage && group.tip && !group.conflict && (
                  <button
                    type="button"
                    aria-label={text(
                      `Nâng cấp gói ${group.code} lên phiên bản v${group.tip.versionNo + 1}`,
                      `Publish ${group.code} v${group.tip.versionNo + 1}`,
                    )}
                    className={policyButtonClass}
                    onClick={() => {
                      setNotice("");
                      setEditor({ previous: group.tip });
                    }}
                  >
                    <Plus size={14} aria-hidden="true" />
                    <span>
                      {text(`Nâng cấp v${group.tip.versionNo + 1}`, `Publish v${group.tip.versionNo + 1}`)}
                    </span>
                  </button>
                )}
              </div>

              <div className="divide-y divide-ink-tertiary/10">
                {group.history.map((pack) => (
                  <details
                    key={pack.id}
                    open={pack.id === group.tip?.id || undefined}
                    className="px-5 py-3 text-xs"
                  >
                    <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-bold text-ink-primary">
                        v{pack.versionNo}
                        {pack.id === group.tip?.id && (
                          <span className="ml-2 rounded bg-accent-primary/10 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-accent-primary">
                            {text("Mới nhất", "Latest")}
                          </span>
                        )}
                      </span>
                      <span className="text-[11px] text-ink-secondary">
                        {formatDateRange(
                          pack.effectiveFrom,
                          pack.effectiveTo,
                          i18n.language,
                          noEndLabel,
                        )}
                      </span>
                    </summary>

                    <div className="mt-3 space-y-3 border-t border-ink-tertiary/10 pt-3">
                      <dl className="grid gap-2 text-[11px] sm:grid-cols-2">
                        <div>
                          <dt className="font-semibold text-ink-secondary">
                            {text("Thẩm định", "Reviewed by")}
                          </dt>
                          <dd className="text-ink-primary">
                            {pack.reviewedBy} · {pack.reviewAuthority}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-semibold text-ink-secondary">
                            {text("Tham chiếu bằng chứng", "Evidence reference")}
                          </dt>
                          <dd className="text-ink-primary">{pack.evidenceRef}</dd>
                        </div>
                        <div className="sm:col-span-2">
                          <dt className="font-semibold text-ink-secondary">
                            {text("Phạm vi áp dụng", "Applicability statement")}
                          </dt>
                          <dd className="text-ink-primary">{pack.applicabilityStatement}</dd>
                        </div>
                      </dl>

                      <div className="grid gap-2 sm:grid-cols-3 text-[11px]">
                        <div className="rounded-lg border border-ink-tertiary/15 bg-surface-raised/30 p-2.5">
                          <span className="font-bold text-ink-primary block">
                            {text("Tầng 1 · Bảo toàn khối lượng", "Layer 1 · Mass default")}
                          </span>
                          <span className="font-mono text-ink-secondary">
                            {pack.massDefault
                              ? `v${pack.massDefault.versionNo} (${pack.massDefault.steps.length} steps)`
                              : pack.massDefaultVersionId}
                          </span>
                        </div>
                        <div className="rounded-lg border border-ink-tertiary/15 bg-surface-raised/30 p-2.5">
                          <span className="font-bold text-ink-primary block">
                            {text("Tầng 2b · Phương pháp", "Layer 2b · Method policies")}
                          </span>
                          <span className="font-mono text-ink-secondary">
                            {pack.methodPolicies.length
                              ? pack.methodPolicies
                                  .map((mp) => `${mp.methodCode} v${mp.versionNo}`)
                                  .join(", ")
                              : "—"}
                          </span>
                        </div>
                        <div className="rounded-lg border border-ink-tertiary/15 bg-surface-raised/30 p-2.5">
                          <span className="font-bold text-ink-primary block">
                            {text("Tầng 3 · Hệ số hoạt chất", "Layer 3 · System factors")}
                          </span>
                          <ul className="mt-1 space-y-0.5 text-ink-secondary">
                            {pack.factors.map((f) => {
                              const s = substanceById.get(f.substanceId);
                              return (
                                <li key={f.id} className="font-mono">
                                  {s ? `${s.code}` : f.substanceId.slice(0, 8)} v{f.versionNo} (
                                  {f.steps
                                    .map((st) => `${st.outputFraction}:${formatFactorRange(st.factorLower, st.factorUpper)}`)
                                    .join(", ")}
                                  )
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      </div>
                    </div>
                  </details>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}

      {editor && (
        <PackEditorModal
          commodities={commodities}
          substances={substances}
          previous={editor.previous}
          onClose={() => setEditor(null)}
          onSaved={async (created) => {
            setEditor(null);
            setNotice(
              text(
                `Đã công bố gói ${created.code} v${created.versionNo}.`,
                `Published policy pack ${created.code} v${created.versionNo}.`,
              ),
            );
            await cache.invalidateQueries({ queryKey: ["residue-packs"] });
          }}
        />
      )}
    </div>
  );
}

function PackEditorModal({
  commodities,
  substances,
  previous,
  onClose,
  onSaved,
}: {
  commodities: CommodityDto[];
  substances: ActiveSubstanceDto[];
  previous: ResiduePackDetail | null;
  onClose: () => void;
  onSaved: (record: ResiduePackDetail) => void;
}) {
  const text = useWorkflowText();
  const titleId = useId();
  const [requestId] = useState(() => crypto.randomUUID());
  const [code, setCode] = useState(previous?.code ?? "");
  const [commodityId, setCommodityId] = useState(
    previous?.commodityId ?? commodities[0]?.id ?? "",
  );
  const [massDefaultVersionId, setMassDefaultVersionId] = useState(
    previous?.massDefaultVersionId ?? "",
  );
  const [selectedMethodPolicies, setSelectedMethodPolicies] = useState<
    Record<string, string>
  >(() => {
    const initial: Record<string, string> = {};
    for (const mp of previous?.methodPolicies ?? []) {
      initial[mp.methodId] = mp.id;
    }
    return initial;
  });
  const [selectedFactors, setSelectedFactors] = useState<Record<string, string>>(
    () => {
      const initial: Record<string, string> = {};
      for (const f of previous?.factors ?? []) {
        initial[f.substanceId] = f.id;
      }
      return initial;
    },
  );
  const [asReceivedConfirmed, setAsReceivedConfirmed] = useState(false);
  const [review, setReview] = useState(() =>
    blankReviewEnvelope({
      effectiveFrom: nowLocalDateTimeInput(),
      evidenceRef: previous?.evidenceRef ?? "",
      applicabilityStatement: previous?.applicabilityStatement ?? "",
      reviewedBy: previous?.reviewedBy ?? "",
      reviewAuthority: previous?.reviewAuthority ?? "",
    }),
  );

  const components = useQuery({
    queryKey: ["residue-pack-composer-components", commodityId],
    enabled: Boolean(commodityId),
    retry: false,
    queryFn: async () => {
      const [massDefaults, methodPolicies, factors] = await Promise.all([
        residueEndpoints.getMassDefaults({ commodityId }),
        residueEndpoints.getMethodPolicies(),
        residueEndpoints.getSubstanceFactors({ commodityId }),
      ]);
      return {
        massDefaults: massDefaults.items.sort((a, b) => b.versionNo - a.versionNo),
        methodPolicies: methodPolicies.items,
        systemFactors: factors.items.filter((f) => f.companyId === null),
      };
    },
  });

  const methodGroups = useMemo(() => {
    const map = new Map<string, { code: string; items: typeof methodList }>();
    const methodList = components.data?.methodPolicies ?? [];
    for (const mp of methodList) {
      const entry = map.get(mp.methodId) ?? { code: mp.methodCode, items: [] };
      entry.items.push(mp);
      map.set(mp.methodId, entry);
    }
    return [...map.entries()].map(([methodId, g]) => ({
      methodId,
      code: g.code,
      items: g.items.sort((a, b) => b.versionNo - a.versionNo),
    }));
  }, [components.data?.methodPolicies]);

  const factorGroups = useMemo(() => {
    const map = new Map<string, typeof factorList>();
    const factorList = components.data?.systemFactors ?? [];
    for (const f of factorList) {
      const list = map.get(f.substanceId) ?? [];
      list.push(f);
      map.set(f.substanceId, list);
    }
    return [...map.entries()].map(([substanceId, items]) => ({
      substanceId,
      substance: substances.find((s) => s.id === substanceId),
      items: items.sort((a, b) => b.versionNo - a.versionNo),
    }));
  }, [components.data?.systemFactors, substances]);

  const effectiveMassDefaultId =
    massDefaultVersionId ||
    components.data?.massDefaults[0]?.id ||
    "";
  const pinnedMethodIds = Object.values(selectedMethodPolicies).filter(Boolean);
  const pinnedFactorIds = Object.values(selectedFactors).filter(Boolean);

  const publish = useMutation({
    mutationFn: (payload: ResiduePackVersion) =>
      residueEndpoints.createPack(payload),
    onSuccess: onSaved,
  });

  const disabledReasons = useMemo(() => {
    const reasons: string[] = [];
    if (!code.trim()) {
      reasons.push(text("Chưa nhập mã gói chính sách.", "Pack code is required."));
    }
    if (!commodityId) {
      reasons.push(text("Chưa chọn mặt hàng.", "Commodity is required."));
    }
    if (!effectiveMassDefaultId) {
      reasons.push(
        text(
          "Chưa có phiên bản mặc định bảo toàn khối lượng (Tầng 1) cho mặt hàng này.",
          "Select a mass-conservation default (Layer 1) for this commodity.",
        ),
      );
    }
    if (pinnedFactorIds.length === 0) {
      reasons.push(
        text(
          "Cần chọn ít nhất một phiên bản hệ số hoạt chất hệ thống (Tầng 3).",
          "Select at least one system substance factor version (Layer 3).",
        ),
      );
    }
    reasons.push(
      ...getReviewEnvelopeReasons(review, text, {
        requireFormal: true,
        requireAsReceived: true,
        asReceivedConfirmed,
      }),
    );
    return reasons;
  }, [
    asReceivedConfirmed,
    code,
    commodityId,
    effectiveMassDefaultId,
    pinnedFactorIds.length,
    review,
    text,
  ]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (disabledReasons.length || publish.isPending) return;
    publish.mutate({
      id: requestId,
      code: code.trim(),
      commodityId,
      versionNo: previous ? previous.versionNo + 1 : 1,
      supersedesId: previous?.id ?? null,
      massDefaultVersionId: effectiveMassDefaultId,
      methodPolicyVersionIds: pinnedMethodIds,
      factorVersionIds: pinnedFactorIds,
      asReceivedConfirmed: true,
      effectiveFrom: localInputToIso(review.effectiveFrom)!,
      effectiveTo: review.effectiveTo
        ? localInputToIso(review.effectiveTo)
        : null,
      evidenceRef: review.evidenceRef.trim(),
      applicabilityStatement: review.applicabilityStatement.trim(),
      reviewedBy: review.reviewedBy.trim(),
      reviewAuthority: review.reviewAuthority.trim(),
      reviewedAt: localInputToIso(review.reviewedAt)!,
    });
  }

  return (
    <Modal
      isOpen
      ariaLabelledBy={titleId}
      closeOnBackdrop={false}
      onClose={() => {
        if (!publish.isPending) onClose();
      }}
      className="max-w-4xl rounded-2xl shadow-xl"
    >
      <div className="flex max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-ink-tertiary/20 bg-surface-base text-ink-primary dark:bg-surface-raised">
        <header className="flex items-center justify-between gap-3 border-b border-ink-tertiary/15 bg-surface-raised/60 px-5 py-4 dark:bg-surface-overlay/30">
          <div>
            <h2 id={titleId} className="font-display text-lg font-bold">
              {previous
                ? text(
                    `Nâng cấp gói ${previous.code} (v${previous.versionNo + 1})`,
                    `Publish ${previous.code} (v${previous.versionNo + 1})`,
                  )
                : text("Công bố gói chính sách mới (v1)", "Publish new policy pack (v1)")}
            </h2>
            <p className="text-xs text-ink-secondary">
              {text(
                "Ghim Tầng 1, Tầng 2b (tối đa 1 chính sách / phương pháp) và Tầng 3 hệ thống (tối đa 1 phiên bản / hoạt chất).",
                "Pin Layer 1, Layer 2b (max 1 per method), and Layer 3 system factors (max 1 per substance).",
              )}
            </p>
          </div>
          <button
            type="button"
            disabled={publish.isPending}
            onClick={onClose}
            aria-label={text("Đóng", "Close")}
            className="inline-flex size-9 items-center justify-center rounded-full border border-ink-tertiary/20 text-ink-secondary hover:bg-surface-raised"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-ink-secondary">
                <span>
                  {text("Mã gói chính sách", "Pack code")}{" "}
                  <span className="text-accent-danger">*</span>
                </span>
                <input
                  className={policyFieldClass + " font-mono"}
                  maxLength={100}
                  disabled={Boolean(previous) || publish.isPending}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="RICE-EU-2026"
                />
              </label>
              <label className="block text-xs font-semibold text-ink-secondary">
                <span>{text("Mặt hàng", "Commodity")}</span>
                <select
                  className={policyFieldClass}
                  disabled={Boolean(previous) || publish.isPending}
                  value={commodityId}
                  onChange={(e) => {
                    setCommodityId(e.target.value);
                    setMassDefaultVersionId("");
                    setSelectedFactors({});
                  }}
                >
                  {commodities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {components.isPending ? (
              <GrainLoader
                size="sm"
                label={text("Đang tải thành phần gói...", "Loading pack components...")}
              />
            ) : components.isError ? (
              <div
                role="alert"
                className="rounded-xl border border-functional-rejected-border bg-functional-rejected-bg p-3 text-xs text-accent-danger"
              >
                {formatApiError(
                  components.error,
                  text("Không tải được thành phần.", "Failed to load components."),
                )}
              </div>
            ) : (
              <>
                <label className="block text-xs font-semibold text-ink-secondary">
                  <span>
                    {text("Tầng 1 · Mặc định bảo toàn khối lượng", "Layer 1 · Mass-conservation default")}{" "}
                    <span className="text-accent-danger">*</span>
                  </span>
                  <select
                    className={policyFieldClass + " font-mono"}
                    value={effectiveMassDefaultId}
                    onChange={(e) => setMassDefaultVersionId(e.target.value)}
                  >
                    <option value="">{text("— Chọn phiên bản —", "— Select version —")}</option>
                    {components.data?.massDefaults.map((m) => (
                      <option key={m.id} value={m.id}>
                        v{m.versionNo} · {m.steps.length} steps ({m.id.slice(0, 8)})
                      </option>
                    ))}
                  </select>
                </label>

                <fieldset className="space-y-2 rounded-xl border border-ink-tertiary/15 p-3.5">
                  <legend className="px-1 text-xs font-bold text-ink-primary">
                    {text(
                      `Tầng 2b · Chính sách phương pháp phân tích (${pinnedMethodIds.length})`,
                      `Layer 2b · Method policies (${pinnedMethodIds.length})`,
                    )}
                  </legend>
                  {methodGroups.length === 0 ? (
                    <p className="text-[11px] text-ink-tertiary">
                      {text("Chưa có chính sách phương pháp nào.", "No method policies published yet.")}
                    </p>
                  ) : (
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {methodGroups.map((g) => (
                        <label
                          key={g.methodId}
                          className="block text-xs font-semibold text-ink-secondary"
                        >
                          <span className="font-mono text-ink-primary">{g.code}</span>
                          <select
                            className={policyFieldClass + " font-mono"}
                            value={selectedMethodPolicies[g.methodId] ?? ""}
                            onChange={(e) =>
                              setSelectedMethodPolicies((curr) => ({
                                ...curr,
                                [g.methodId]: e.target.value,
                              }))
                            }
                          >
                            <option value="">{text("Không ghim", "Do not include")}</option>
                            {g.items.map((mp) => (
                              <option key={mp.id} value={mp.id}>
                                v{mp.versionNo} · {mp.numericInterpretationKind ?? "NO_NUMERIC"}
                              </option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>
                  )}
                </fieldset>

                <fieldset className="space-y-2 rounded-xl border border-ink-tertiary/15 p-3.5">
                  <legend className="px-1 text-xs font-bold text-ink-primary">
                    {text(
                      `Tầng 3 · Hệ số hoạt chất hệ thống (${pinnedFactorIds.length} ≥ 1)`,
                      `Layer 3 · System substance factors (${pinnedFactorIds.length} ≥ 1)`,
                    )}
                  </legend>
                  {factorGroups.length === 0 ? (
                    <p className="text-[11px] text-ink-tertiary">
                      {text(
                        "Chưa có hệ số hệ thống nào cho mặt hàng này. Hãy tạo ở tab Ma trận hệ số trước.",
                        "No system factors exist for this commodity yet. Create them in the Processing Factors Matrix tab first.",
                      )}
                    </p>
                  ) : (
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {factorGroups.map((g) => (
                        <label
                          key={g.substanceId}
                          className="block text-xs font-semibold text-ink-secondary"
                        >
                          <span>
                            {g.substance
                              ? `${g.substance.name} (${g.substance.code})`
                              : g.substanceId}
                          </span>
                          <select
                            className={policyFieldClass + " font-mono"}
                            value={selectedFactors[g.substanceId] ?? ""}
                            onChange={(e) =>
                              setSelectedFactors((curr) => ({
                                ...curr,
                                [g.substanceId]: e.target.value,
                              }))
                            }
                          >
                            <option value="">{text("Không ghim", "Do not include")}</option>
                            {g.items.map((f) => (
                              <option key={f.id} value={f.id}>
                                v{f.versionNo} · {f.residueDefinition} ({f.steps.length} steps)
                              </option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>
                  )}
                </fieldset>
              </>
            )}

            <ReviewEnvelopeFields
              idPrefix={titleId}
              legend={text(
                "Khung thẩm định chính thức của gói chính sách",
                "Formal pack review envelope",
              )}
              value={review}
              onChange={setReview}
              disabled={publish.isPending}
              formal
            />

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-ink-tertiary/20 bg-surface-raised/40 p-3 text-xs font-medium text-ink-primary">
              <input
                type="checkbox"
                className="mt-0.5 size-4 shrink-0 accent-accent-primary"
                checked={asReceivedConfirmed}
                onChange={(e) => setAsReceivedConfirmed(e.target.checked)}
              />
              <span>
                {text(
                  "Tôi xác nhận gói chính sách áp dụng trên cơ sở nồng độ mẫu nguyên trạng (as-received, mg/kg).",
                  "I confirm this policy pack applies on an as-received concentration basis (mg/kg).",
                )}
              </span>
            </label>

            {publish.isError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-functional-rejected-border bg-functional-rejected-bg p-3 text-xs text-accent-danger"
              >
                <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  {formatApiError(
                    publish.error,
                    text("Không thể công bố gói chính sách.", "Failed to publish policy pack."),
                  )}
                </span>
              </div>
            )}
          </div>

          <footer className="space-y-2.5 border-t border-ink-tertiary/15 bg-surface-raised/40 px-5 py-3.5 dark:bg-surface-overlay/20">
            <DisabledReasons reasons={disabledReasons} />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className={policyButtonClass}
                disabled={publish.isPending}
                onClick={onClose}
              >
                {text("Hủy", "Cancel")}
              </button>
              <button
                type="submit"
                className={policyPrimaryButtonClass}
                disabled={publish.isPending || disabledReasons.length > 0}
              >
                {publish.isPending
                  ? text("Đang công bố...", "Publishing...")
                  : text("Công bố gói chính sách", "Publish policy pack")}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </Modal>
  );
}
