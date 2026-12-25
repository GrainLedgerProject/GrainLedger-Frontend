import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "@phosphor-icons/react";
import { catalogsEndpoints } from "@/api/catalogs";
import {
  plotSeasonContextEndpoints,
  preharvestEndpoints,
  type PreharvestUseRuleRequest,
} from "@/api/captureExtended";
import { procurementEndpoints } from "@/api/procurement";
import { collectPages } from "@/api/query";
import { useAuthStore } from "@/app/store/authStore";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";

export function PreharvestScreeningPage() {
  const text = useWorkflowText();
  const cache = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const canManage = user?.role === "CUSTOMER_MANAGER";
  const userKey = `${user?.id ?? "anon"}:${user?.organizationId ?? "none"}`;
  const [tab, setTab] = useState<"reviews" | "rules">("reviews");
  const [plotSeasonId, setPlotSeasonId] = useState("");
  const [marketId, setMarketId] = useState("");
  const [harvestOn, setHarvestOn] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [evidenceRef, setEvidenceRef] = useState("");
  const [reason, setReason] = useState("");
  const [harvestDateSource, setHarvestDateSource] = useState("");
  const [ruleMarketFilter, setRuleMarketFilter] = useState("");
  const [quickResult, setQuickResult] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState("");

  const [ruleForm, setRuleForm] = useState<PreharvestUseRuleRequest>(() => ({
    marketId: "",
    substanceId: "",
    productName: "",
    productUnit: "L",
    maxAmountPerHa: 1,
    minimumDaysBeforeHarvest: 14,
    decision: "ALLOWED",
    sourceReference: "",
    effectiveFrom: new Date().toISOString().slice(0, 10),
    effectiveTo: new Date(Date.now() + 365 * 86400_000).toISOString().slice(0, 10),
  }));

  const policy = useQuery({
    queryKey: ["preharvest-policy", userKey],
    queryFn: () => preharvestEndpoints.getPolicy(),
  });
  const plotSeasons = useQuery({
    queryKey: ["preharvest-plot-seasons", userKey],
    queryFn: () => procurementEndpoints.getPlotSeasons({ pageSize: 100 }),
  });
  const markets = useQuery({
    queryKey: ["plot-season-market-options", userKey],
    queryFn: () => plotSeasonContextEndpoints.getMarketOptions(),
  });
  const substances = useQuery({
    queryKey: ["catalog-active-substances", userKey],
    queryFn: () => collectPages(catalogsEndpoints.getActiveSubstances),
    enabled: tab === "rules" && canManage,
    staleTime: 5 * 60_000,
  });
  const reviews = useQuery({
    queryKey: ["preharvest-reviews", userKey, plotSeasonId],
    queryFn: () => preharvestEndpoints.getReviews(plotSeasonId),
    enabled: Boolean(plotSeasonId),
  });
  const rules = useQuery({
    queryKey: ["preharvest-use-rules", userKey, ruleMarketFilter],
    queryFn: () =>
      preharvestEndpoints.getUseRules({
        marketId: ruleMarketFilter || undefined,
      }),
    enabled: tab === "rules",
  });

  const handleTogglePolicy = async () => {
    if (!policy.data || !canManage) return;
    setBusy(true);
    setError(null);
    try {
      await preharvestEndpoints.updatePolicy({
        requireReviewForProcurement: !policy.data.requireReviewForProcurement,
        expectedVersion: policy.data.version,
      });
      setNotice(text("Đã cập nhật chính sách sàng lọc.", "Screening policy updated."));
      await cache.invalidateQueries({ queryKey: ["preharvest-policy", userKey] });
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  };

  const handleQuickCheck = async () => {
    if (!plotSeasonId) return;
    setBusy(true);
    setError(null);
    setQuickResult("");
    try {
      const res = await preharvestEndpoints.quickCheck({ plotSeasonId });
      const findings = "findings" in res ? res.findings : [];
      setQuickResult(`${res.status}${findings.length ? `: ${findings.join(" · ")}` : ""}`);
      await cache.invalidateQueries({
        queryKey: ["preharvest-reviews", userKey, plotSeasonId],
      });
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!plotSeasonId || !marketId) return;
    setBusy(true);
    setError(null);
    try {
      await preharvestEndpoints.createReview({
        plotSeasonId,
        marketId,
        harvestOn,
        evidenceRef: evidenceRef.trim(),
        reason: reason.trim(),
        harvestDateSource: harvestDateSource.trim(),
      });
      setEvidenceRef("");
      setReason("");
      setHarvestDateSource("");
      setNotice(text("Đã ghi nhận đánh giá sàng lọc trước thu hoạch.", "Preharvest review recorded."));
      await cache.invalidateQueries({
        queryKey: ["preharvest-reviews", userKey, plotSeasonId],
      });
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  };

  const handleAddRule = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await preharvestEndpoints.addUseRule(ruleForm);
      setNotice(text("Đã thêm quy tắc sử dụng thuốc.", "Use rule added."));
      setRuleForm((prev) => ({ ...prev, productName: "", sourceReference: "" }));
      await cache.invalidateQueries({
        queryKey: ["preharvest-use-rules", userKey],
      });
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <header className="border-b border-ink-tertiary/15 pb-4">
        <div className="flex items-center gap-2 text-accent-primary">
          <ShieldCheck size={18} weight="bold" aria-hidden="true" />
          <span className="text-xs font-semibold uppercase tracking-wider">
            {text("SÀNG LỌC TRƯỚC THU HOẠCH", "PREHARVEST SCREENING")}
          </span>
        </div>
        <h1 className="mt-1 font-display text-2xl font-bold text-ink-primary">
          {text("Sàng lọc trước thu hoạch & Quy tắc dùng thuốc", "Preharvest screening & use rules")}
        </h1>
      </header>

      <Feedback error={policy.error ?? reviews.error ?? rules.error ?? error} />
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-functional-balanced-border bg-functional-balanced-bg px-4 py-2 text-xs font-semibold text-accent-primary"
        >
          {notice}
        </p>
      )}

      {policy.data && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-4 text-xs shadow-xs dark:bg-surface-raised">
          <div>
            <p className="font-semibold text-ink-primary">
              {text("Chính sách yêu cầu sàng lọc khi thu mua", "Require screening review for procurement")}
            </p>
            <p className="text-[11px] text-ink-secondary">
              v{policy.data.version} ·{" "}
              {policy.data.requireReviewForProcurement
                ? text("Đang bật bắt buộc", "Required")
                : text("Tùy chọn", "Optional")}
            </p>
          </div>
          {canManage && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleTogglePolicy()}
              className="rounded-full border border-accent-primary/40 bg-accent-primary/10 px-4 py-1.5 font-semibold text-accent-primary hover:bg-accent-primary/15 disabled:opacity-50"
            >
              {policy.data.requireReviewForProcurement
                ? text("Chuyển sang tùy chọn", "Set optional")
                : text("Bật bắt buộc", "Require review")}
            </button>
          )}
        </section>
      )}

      <div className="flex gap-2 text-xs">
        <button
          type="button"
          onClick={() => setTab("reviews")}
          className={`rounded-full px-4 py-2 font-semibold ${
            tab === "reviews"
              ? "bg-accent-primary text-ink-inverse"
              : "border border-ink-tertiary/25 text-ink-secondary"
          }`}
        >
          {text("Đánh giá thửa - vụ", "Plot-season reviews")}
        </button>
        <button
          type="button"
          onClick={() => setTab("rules")}
          className={`rounded-full px-4 py-2 font-semibold ${
            tab === "rules"
              ? "bg-accent-primary text-ink-inverse"
              : "border border-ink-tertiary/25 text-ink-secondary"
          }`}
        >
          {text("Quy tắc sử dụng thuốc", "Use rules")}
        </button>
      </div>

      {tab === "reviews" ? (
        <div className="space-y-5 text-xs">
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-[16rem] flex-1 space-y-1">
              <span className="block font-semibold text-ink-secondary">
                {text("Chọn thửa - vụ", "Select plot-season")}
              </span>
              <select
                value={plotSeasonId}
                onChange={(e) => setPlotSeasonId(e.target.value)}
                className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 dark:bg-surface-raised"
              >
                <option value="">{text("— Chọn thửa - vụ —", "— Select plot-season —")}</option>
                {(plotSeasons.data?.items ?? []).map((ps) => (
                  <option key={ps.id} value={ps.id}>
                    {ps.plotCode} · {ps.seasonName} ({ps.riceVariety})
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={busy || !plotSeasonId}
              onClick={() => void handleQuickCheck()}
              className="h-9 rounded-full bg-accent-primary px-4 font-semibold text-ink-inverse disabled:opacity-50"
            >
              {text("Kiểm tra nhanh", "Quick check")}
            </button>
          </div>

          {quickResult && (
            <p
              role="status"
              className="rounded-xl border border-accent-primary/30 bg-accent-primary/5 p-3 font-medium text-ink-primary"
            >
              {quickResult}
            </p>
          )}

          {plotSeasonId && (
            <>
              <section className="space-y-2 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 shadow-xs dark:bg-surface-raised">
                <h2 className="font-display text-sm font-bold text-ink-primary">
                  {text("Lịch sử đánh giá sàng lọc", "Screening history")}
                </h2>
                {(reviews.data?.items ?? []).length === 0 ? (
                  <p className="text-ink-secondary">
                    {text("Chưa có đánh giá sàng lọc nào.", "No screening reviews yet.")}
                  </p>
                ) : (
                  reviews.data?.items.map((r) => (
                    <article
                      key={r.id}
                      className="space-y-1 rounded-xl border border-ink-tertiary/15 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <StatusBadge status="ACTIVE" label={r.status} size="sm" />
                        <span className="font-mono text-[11px] text-ink-secondary">
                          {r.harvestOn} · {new Date(r.reviewedAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-ink-primary">{r.reason}</p>
                      {r.findings.length > 0 && (
                        <p className="text-[11px] text-ink-secondary">
                          {r.findings.join(" · ")}
                        </p>
                      )}
                    </article>
                  ))
                )}
              </section>

              <section className="space-y-3 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 shadow-xs dark:bg-surface-raised">
                <h2 className="font-display text-sm font-bold text-ink-primary">
                  {text("Ghi nhận đánh giá sàng lọc mới", "Record screening review")}
                </h2>
                <form onSubmit={(e) => void handleCreateReview(e)} className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1">
                    <span className="block font-semibold text-ink-secondary">
                      {text("Thị trường đích", "Target market")}
                    </span>
                    <select
                      required
                      value={marketId}
                      onChange={(e) => setMarketId(e.target.value)}
                      className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
                    >
                      <option value="">—</option>
                      {(markets.data?.items ?? []).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.code} · {m.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="block font-semibold text-ink-secondary">
                      {text("Ngày thu hoạch", "Harvest date")}
                    </span>
                    <input
                      type="date"
                      required
                      value={harvestOn}
                      onChange={(e) => setHarvestOn(e.target.value)}
                      className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block font-semibold text-ink-secondary">
                      {text("Nguồn ngày thu hoạch", "Harvest date source")}
                    </span>
                    <input
                      type="text"
                      required
                      value={harvestDateSource}
                      onChange={(e) => setHarvestDateSource(e.target.value)}
                      className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block font-semibold text-ink-secondary">
                      {text("Tham chiếu bằng chứng", "Evidence reference")}
                    </span>
                    <input
                      type="text"
                      required
                      value={evidenceRef}
                      onChange={(e) => setEvidenceRef(e.target.value)}
                      className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
                    />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="block font-semibold text-ink-secondary">
                      {text("Kết luận / lý do", "Finding / reason")}
                    </span>
                    <input
                      type="text"
                      required
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
                    />
                  </label>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-full bg-accent-primary px-5 py-2 font-semibold text-ink-inverse disabled:opacity-50"
                    >
                      {text("Lưu đánh giá", "Save review")}
                    </button>
                  </div>
                </form>
              </section>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-5 text-xs">
          <div className="max-w-xs">
            <select
              value={ruleMarketFilter}
              onChange={(e) => setRuleMarketFilter(e.target.value)}
              className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 dark:bg-surface-raised"
            >
              <option value="">{text("Mọi thị trường", "All markets")}</option>
              {(markets.data?.items ?? []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.code} · {m.name}
                </option>
              ))}
            </select>
          </div>
          <section className="space-y-2 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 shadow-xs dark:bg-surface-raised">
            {(rules.data?.items ?? []).length === 0 ? (
              <p className="text-ink-secondary">
                {text("Chưa có quy tắc sử dụng thuốc nào.", "No use rules yet.")}
              </p>
            ) : (
              rules.data?.items.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-tertiary/15 p-3"
                >
                  <div>
                    <p className="font-semibold text-ink-primary">
                      {r.productName} ({r.decision})
                    </p>
                    <p className="text-[11px] text-ink-secondary">
                      ≤{r.maxAmountPerHa} {r.productUnit}/ha · PHI {r.minimumDaysBeforeHarvest}d ·{" "}
                      {r.effectiveFrom} → {r.effectiveTo}
                    </p>
                  </div>
                  <span className="text-[11px] text-ink-tertiary">{r.sourceReference}</span>
                </div>
              ))
            )}
          </section>
          {canManage && (
            <section className="space-y-3 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 shadow-xs dark:bg-surface-raised">
              <h2 className="font-display text-sm font-bold text-ink-primary">
                {text("Thêm quy tắc sử dụng thuốc", "Add use rule")}
              </h2>
              <form onSubmit={(e) => void handleAddRule(e)} className="grid gap-3 sm:grid-cols-3">
                <select
                  required
                  value={ruleForm.marketId}
                  onChange={(e) =>
                    setRuleForm((prev) => ({ ...prev, marketId: e.target.value }))
                  }
                  className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 dark:bg-surface-overlay"
                >
                  <option value="">{text("Thị trường", "Market")}</option>
                  {(markets.data?.items ?? []).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} · {m.name}
                    </option>
                  ))}
                </select>
                <select
                  required
                  value={ruleForm.substanceId}
                  onChange={(e) =>
                    setRuleForm((prev) => ({ ...prev, substanceId: e.target.value }))
                  }
                  className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 dark:bg-surface-overlay"
                >
                  <option value="">{text("Hoạt chất", "Substance")}</option>
                  {(substances.data ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder={text("Tên sản phẩm", "Product name")}
                  value={ruleForm.productName}
                  onChange={(e) =>
                    setRuleForm((prev) => ({ ...prev, productName: e.target.value }))
                  }
                  className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 dark:bg-surface-overlay"
                />
                <input
                  type="number"
                  required
                  step="any"
                  min="0.0001"
                  value={ruleForm.maxAmountPerHa}
                  onChange={(e) =>
                    setRuleForm((prev) => ({
                      ...prev,
                      maxAmountPerHa: Number(e.target.value),
                    }))
                  }
                  className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 font-mono dark:bg-surface-overlay"
                />
                <select
                  value={ruleForm.productUnit}
                  onChange={(e) =>
                    setRuleForm((prev) => ({
                      ...prev,
                      productUnit: e.target.value as PreharvestUseRuleRequest["productUnit"],
                    }))
                  }
                  className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 dark:bg-surface-overlay"
                >
                  <option value="L">L</option>
                  <option value="ML">ML</option>
                  <option value="KG">KG</option>
                  <option value="G">G</option>
                </select>
                <input
                  type="number"
                  required
                  min="0"
                  placeholder="PHI (days)"
                  value={ruleForm.minimumDaysBeforeHarvest}
                  onChange={(e) =>
                    setRuleForm((prev) => ({
                      ...prev,
                      minimumDaysBeforeHarvest: Number(e.target.value),
                    }))
                  }
                  className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 font-mono dark:bg-surface-overlay"
                />
                <select
                  value={ruleForm.decision}
                  onChange={(e) =>
                    setRuleForm((prev) => ({
                      ...prev,
                      decision: e.target.value as "ALLOWED" | "PROHIBITED",
                    }))
                  }
                  className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 dark:bg-surface-overlay"
                >
                  <option value="ALLOWED">ALLOWED</option>
                  <option value="PROHIBITED">PROHIBITED</option>
                </select>
                <input
                  type="date"
                  required
                  value={ruleForm.effectiveFrom}
                  onChange={(e) =>
                    setRuleForm((prev) => ({
                      ...prev,
                      effectiveFrom: e.target.value,
                    }))
                  }
                  className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 dark:bg-surface-overlay"
                />
                <input
                  type="date"
                  required
                  value={ruleForm.effectiveTo}
                  onChange={(e) =>
                    setRuleForm((prev) => ({
                      ...prev,
                      effectiveTo: e.target.value,
                    }))
                  }
                  className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 dark:bg-surface-overlay"
                />
                <input
                  type="text"
                  required
                  placeholder={text("Nguồn tham chiếu", "Source reference")}
                  value={ruleForm.sourceReference}
                  onChange={(e) =>
                    setRuleForm((prev) => ({
                      ...prev,
                      sourceReference: e.target.value,
                    }))
                  }
                  className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 sm:col-span-3 dark:bg-surface-overlay"
                />
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-full bg-accent-primary px-5 py-2 font-semibold text-ink-inverse disabled:opacity-50"
                  >
                    {text("Thêm quy tắc", "Add rule")}
                  </button>
                </div>
              </form>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
