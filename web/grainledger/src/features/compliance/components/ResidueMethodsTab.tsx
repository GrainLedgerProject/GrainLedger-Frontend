import { useId, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  CheckCircle,
  Plus,
  TestTube,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import {
  residueEndpoints,
  type AnalyticalMethod,
  type ResidueMethodPolicyVersion,
  type ResidueNdThresholdKind,
  type ResidueNumericInterpretationKind,
} from "@/api/residue";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { Modal } from "@/shared/ui/Modal";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import {
  blankReviewEnvelope,
  formatApiError,
  formatDateRange,
  getReviewEnvelopeReasons,
  isExactDecimal,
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

export function ResidueMethodsTab({ canManage }: { canManage: boolean }) {
  const { i18n } = useTranslation();
  const text = useWorkflowText();
  const cache = useQueryClient();
  const [newMethodId, setNewMethodId] = useState(() => crypto.randomUUID());
  const [newCode, setNewCode] = useState("");
  const [newDisplayName, setNewDisplayName] = useState("");
  const [notice, setNotice] = useState("");
  const [policyModal, setPolicyModal] = useState<{
    method: AnalyticalMethod;
    previous: ResidueMethodPolicyVersion | null;
  } | null>(null);

  const methodsQuery = useQuery({
    queryKey: ["analytical-methods", "all"],
    queryFn: () => residueEndpoints.getAnalyticalMethods(),
    retry: false,
  });

  const policiesQuery = useQuery({
    queryKey: ["residue-method-policies"],
    queryFn: () => residueEndpoints.getMethodPolicies(),
    retry: false,
  });

  const createMethod = useMutation({
    mutationFn: () =>
      residueEndpoints.createAnalyticalMethod({
        id: newMethodId,
        code: newCode.trim(),
        displayName: newDisplayName.trim(),
      }),
    onSuccess: async (created) => {
      setNewMethodId(crypto.randomUUID());
      setNewCode("");
      setNewDisplayName("");
      setNotice(
        text(
          `Đã thêm phương pháp ${created.code}.`,
          `Created analytical method ${created.code}.`,
        ),
      );
      await cache.invalidateQueries({ queryKey: ["analytical-methods"] });
    },
  });

  const toggleStatus = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      residueEndpoints.setAnalyticalMethodStatus(id, { isActive }),
    onSuccess: async (updated) => {
      setNotice(
        updated.isActive
          ? text(
              `Đã kích hoạt phương pháp ${updated.code}.`,
              `Activated analytical method ${updated.code}.`,
            )
          : text(
              `Đã ngừng kích hoạt phương pháp ${updated.code}. Báo cáo mới không thể chọn mã này.`,
              `Deactivated analytical method ${updated.code}. New reports can no longer select this code.`,
            ),
      );
      await cache.invalidateQueries({ queryKey: ["analytical-methods"] });
    },
  });

  const policySeriesByMethod = useMemo(() => {
    const map = new Map<string, ReturnType<typeof resolveSeriesTip<ResidueMethodPolicyVersion>>>();
    const policies = policiesQuery.data?.items ?? [];
    for (const m of methodsQuery.data?.items ?? []) {
      const series = policies.filter((p) => p.methodId === m.id);
      map.set(m.id, resolveSeriesTip(series));
    }
    return map;
  }, [methodsQuery.data?.items, policiesQuery.data?.items]);

  const noEndLabel = text("Không thời hạn", "No end date");
  const createReasons: string[] = [];
  if (!newCode.trim()) {
    createReasons.push(text("Nhập mã phương pháp (1–100 ký tự).", "Enter method code (1–100 chars)."));
  }
  if (!newDisplayName.trim()) {
    createReasons.push(text("Nhập tên hiển thị (1–200 ký tự).", "Enter display name (1–200 chars)."));
  }

  return (
    <div className="space-y-6">
      {notice && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl bg-functional-balanced-bg px-4 py-3 text-xs font-medium text-accent-primary"
        >
          <CheckCircle size={16} weight="fill" aria-hidden="true" />
          <span>{notice}</span>
        </p>
      )}

      {(createMethod.isError || toggleStatus.isError) && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-functional-rejected-border bg-functional-rejected-bg p-3.5 text-xs text-accent-danger"
        >
          <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            {formatApiError(
              createMethod.error ?? toggleStatus.error,
              text("Thao tác phương pháp thất bại.", "Analytical method action failed."),
            )}
          </span>
        </div>
      )}

      {canManage && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!createReasons.length && !createMethod.isPending) {
              createMethod.mutate();
            }
          }}
          className={policyPanelClass + " space-y-3 p-4 sm:p-5"}
        >
          <h3 className="flex items-center gap-2 font-display text-sm font-bold text-ink-primary">
            <TestTube size={18} className="text-accent-primary" aria-hidden="true" />
            <span>
              {text(
                "Thêm phương pháp phân tích kiểm soát (Tầng 2a)",
                "Register controlled analytical method (Layer 2a)",
              )}
            </span>
          </h3>
          <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
            <label className="text-xs font-semibold text-ink-secondary sm:col-span-3">
              <span>{text("Mã phương pháp", "Method code")}</span>
              <input
                className={policyFieldClass + " font-mono"}
                maxLength={100}
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder="LC-MS/MS"
              />
            </label>
            <label className="text-xs font-semibold text-ink-secondary sm:col-span-6">
              <span>{text("Tên hiển thị", "Display name")}</span>
              <input
                className={policyFieldClass}
                maxLength={200}
                value={newDisplayName}
                onChange={(e) => setNewDisplayName(e.target.value)}
                placeholder="Liquid Chromatography–Tandem Mass Spectrometry"
              />
            </label>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={createMethod.isPending || createReasons.length > 0}
                className={policyPrimaryButtonClass + " w-full"}
              >
                <Plus size={14} weight="bold" aria-hidden="true" />
                <span>
                  {createMethod.isPending
                    ? text("Đang thêm...", "Adding...")
                    : text("Thêm phương pháp", "Add method")}
                </span>
              </button>
            </div>
          </div>
          {newCode.length > 0 || newDisplayName.length > 0 ? (
            <DisabledReasons reasons={createReasons} />
          ) : null}
        </form>
      )}

      {methodsQuery.isPending || policiesQuery.isPending ? (
        <div className="flex justify-center py-10">
          <GrainLoader
            size="sm"
            label={text(
              "Đang tải danh mục phương pháp và chính sách diễn giải...",
              "Loading analytical methods and interpretation policies...",
            )}
          />
        </div>
      ) : methodsQuery.isError || policiesQuery.isError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-functional-rejected-border bg-functional-rejected-bg p-4 text-xs text-accent-danger"
        >
          <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            {formatApiError(
              methodsQuery.error ?? policiesQuery.error,
              text("Không thể tải phương pháp phân tích.", "Failed to load analytical methods."),
            )}
          </span>
        </div>
      ) : (
        <section className="space-y-3">
          {(methodsQuery.data?.items ?? []).map((method) => {
            const series = policySeriesByMethod.get(method.id);
            const tip = series?.tip ?? null;
            return (
              <article key={method.id} className={policyPanelClass + " overflow-hidden"}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-tertiary/15 bg-surface-raised/40 px-5 py-3.5 dark:bg-surface-overlay/20">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-ink-primary">
                        {method.code}
                      </span>
                      <StatusBadge
                        status={method.isActive ? "ACTIVE" : "HOLD"}
                        size="sm"
                        label={
                          method.isActive
                            ? text("Đang hoạt động", "Active")
                            : text("Đã ngừng", "Inactive")
                        }
                      />
                      {tip && (
                        <StatusBadge
                          status="COMPLIANT"
                          size="sm"
                          label={text(`Chính sách v${tip.versionNo}`, `Policy v${tip.versionNo}`)}
                        />
                      )}
                    </div>
                    <p className="text-xs text-ink-secondary">{method.displayName}</p>
                  </div>

                  {canManage && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={toggleStatus.isPending}
                        aria-label={
                          method.isActive
                            ? text(
                                `Ngừng kích hoạt phương pháp ${method.code}`,
                                `Deactivate method ${method.code}`,
                              )
                            : text(
                                `Kích hoạt lại phương pháp ${method.code}`,
                                `Activate method ${method.code}`,
                              )
                        }
                        className={policyButtonClass}
                        onClick={() =>
                          toggleStatus.mutate({
                            id: method.id,
                            isActive: !method.isActive,
                          })
                        }
                      >
                        {method.isActive
                          ? text("Ngừng kích hoạt", "Deactivate")
                          : text("Kích hoạt lại", "Activate")}
                      </button>
                      <button
                        type="button"
                        disabled={!method.isActive || Boolean(series?.conflict)}
                        aria-label={text(
                          `Công bố chính sách diễn giải cho phương pháp ${method.code}`,
                          `Publish interpretation policy for method ${method.code}`,
                        )}
                        className={policyPrimaryButtonClass}
                        title={
                          !method.isActive
                            ? text(
                                "Phương pháp đang ngừng hoạt động nên không thể công bố chính sách mới.",
                                "Inactive method cannot publish a new policy.",
                              )
                            : undefined
                        }
                        onClick={() => {
                          setNotice("");
                          setPolicyModal({ method, previous: tip });
                        }}
                      >
                        <Plus size={14} aria-hidden="true" />
                        <span>
                          {tip
                            ? text(`Chính sách v${tip.versionNo + 1}`, `Publish v${tip.versionNo + 1}`)
                            : text("Tạo chính sách v1", "Publish policy v1")}
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="divide-y divide-ink-tertiary/10 px-5 py-3 text-xs">
                  {!series?.history.length ? (
                    <p className="text-ink-tertiary">
                      {text(
                        "Chưa có chính sách diễn giải (Tầng 2b) cho phương pháp này.",
                        "No interpretation policy (Layer 2b) published for this method yet.",
                      )}
                    </p>
                  ) : (
                    series.history.map((policy) => (
                      <div
                        key={policy.id}
                        className="flex flex-wrap items-start justify-between gap-2 py-2"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-ink-primary">
                              v{policy.versionNo}
                            </span>
                            <span className="rounded bg-surface-raised px-1.5 py-0.5 font-mono text-[11px] text-ink-secondary">
                              {policy.numericInterpretationKind ??
                                text("Không diễn giải số", "No numeric interpretation")}
                              {policy.numericInterpretationKind ===
                                "NUMERIC_RELATIVE_UNCERTAINTY" &&
                                policy.relativeUncertaintyPercent != null &&
                                ` (${policy.relativeUncertaintyPercent}%${policy.relativeUncertaintyAtZero ? ", at 0" : ""})`}
                            </span>
                            {policy.belowLimit && (
                              <span className="rounded bg-accent-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-accent-primary">
                                BELOW_LIMIT
                              </span>
                            )}
                            {policy.ndThresholdKind && (
                              <span className="rounded bg-accent-primary/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-accent-primary">
                                ND: {policy.ndThresholdKind}
                              </span>
                            )}
                          </div>
                          {(policy.evidenceRef || policy.note) && (
                            <p className="text-[11px] text-ink-secondary">
                              {policy.evidenceRef}
                              {policy.evidenceRef && policy.note ? " · " : ""}
                              {policy.note}
                            </p>
                          )}
                        </div>
                        <span className="whitespace-nowrap text-[11px] text-ink-secondary">
                          {formatDateRange(
                            policy.effectiveFrom,
                            policy.effectiveTo,
                            i18n.language,
                            noEndLabel,
                          )}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}

      {policyModal && (
        <MethodPolicyEditorModal
          method={policyModal.method}
          previous={policyModal.previous}
          onClose={() => setPolicyModal(null)}
          onSaved={async (created) => {
            setPolicyModal(null);
            setNotice(
              text(
                `Đã công bố chính sách ${created.methodCode} v${created.versionNo}.`,
                `Published policy ${created.methodCode} v${created.versionNo}.`,
              ),
            );
            await cache.invalidateQueries({ queryKey: ["residue-method-policies"] });
          }}
        />
      )}
    </div>
  );
}

function MethodPolicyEditorModal({
  method,
  previous,
  onClose,
  onSaved,
}: {
  method: AnalyticalMethod;
  previous: ResidueMethodPolicyVersion | null;
  onClose: () => void;
  onSaved: (record: ResidueMethodPolicyVersion) => void;
}) {
  const text = useWorkflowText();
  const titleId = useId();
  const [requestId] = useState(() => crypto.randomUUID());
  const [numericKind, setNumericKind] = useState<
    "" | ResidueNumericInterpretationKind
  >(previous?.numericInterpretationKind ?? "NUMERIC_ABSOLUTE_UNCERTAINTY");
  const [relativePercent, setRelativePercent] = useState(
    previous?.relativeUncertaintyPercent ?? "",
  );
  const [atZero, setAtZero] = useState(
    previous?.relativeUncertaintyAtZero ?? false,
  );
  const [belowLimit, setBelowLimit] = useState(previous?.belowLimit ?? true);
  const [ndKind, setNdKind] = useState<"" | ResidueNdThresholdKind>(
    previous?.ndThresholdKind ?? "LOQ",
  );
  const [review, setReview] = useState(() =>
    blankReviewEnvelope({
      effectiveFrom: nowLocalDateTimeInput(),
      evidenceRef: previous?.evidenceRef ?? "",
    }),
  );
  const [note, setNote] = useState("");

  const publish = useMutation({
    mutationFn: (payload: ResidueMethodPolicyVersion) =>
      residueEndpoints.createMethodPolicy(payload),
    onSuccess: onSaved,
  });

  const disabledReasons = useMemo(() => {
    const reasons: string[] = [];
    if (!numericKind && !belowLimit && !ndKind) {
      reasons.push(
        text(
          "Bật ít nhất một dạng diễn giải kết quả (Số đo, BELOW_LIMIT, hoặc NOT_DETECTED).",
          "Enable at least one result interpretation mode (numeric, BELOW_LIMIT, or NOT_DETECTED).",
        ),
      );
    }
    if (numericKind === "NUMERIC_RELATIVE_UNCERTAINTY") {
      if (!isExactDecimal(relativePercent)) {
        reasons.push(
          text(
            "Cần nhập phần trăm độ không đảm bảo tương đối dạng số thập phân không âm hợp lệ.",
            "Enter a valid nonnegative decimal relative uncertainty percent.",
          ),
        );
      }
    }
    reasons.push(
      ...getReviewEnvelopeReasons(review, text, { requireFormal: false }),
    );
    return reasons;
  }, [belowLimit, ndKind, numericKind, relativePercent, review, text]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (disabledReasons.length || publish.isPending) return;
    const isRelative = numericKind === "NUMERIC_RELATIVE_UNCERTAINTY";
    publish.mutate({
      id: requestId,
      methodId: method.id,
      methodCode: method.code,
      versionNo: previous ? previous.versionNo + 1 : 1,
      supersedesId: previous?.id ?? null,
      numericInterpretationKind: numericKind || null,
      relativeUncertaintyPercent: isRelative ? relativePercent.trim() : null,
      relativeUncertaintyAtZero: isRelative ? atZero : false,
      belowLimit,
      ndThresholdKind: ndKind || null,
      effectiveFrom: localInputToIso(review.effectiveFrom)!,
      effectiveTo: review.effectiveTo
        ? localInputToIso(review.effectiveTo)
        : null,
      evidenceRef: review.evidenceRef.trim() || null,
      note: note.trim() || null,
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
      className="max-w-2xl rounded-2xl shadow-xl"
    >
      <div className="flex max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-ink-tertiary/20 bg-surface-base text-ink-primary dark:bg-surface-raised">
        <header className="flex items-center justify-between gap-3 border-b border-ink-tertiary/15 bg-surface-raised/60 px-5 py-4 dark:bg-surface-overlay/30">
          <div>
            <h2 id={titleId} className="font-display text-lg font-bold">
              {method.code} ·{" "}
              {previous
                ? text(`Chính sách v${previous.versionNo + 1}`, `Policy v${previous.versionNo + 1}`)
                : text("Chính sách v1", "Policy v1")}
            </h2>
            <p className="text-xs text-ink-secondary">{method.displayName}</p>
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
              <label className="block text-xs font-semibold text-ink-secondary sm:col-span-2">
                <span>
                  {text("Diễn giải kết quả số (NUMERIC)", "Numeric interpretation")}
                </span>
                <select
                  className={policyFieldClass}
                  value={numericKind}
                  onChange={(e) =>
                    setNumericKind(
                      e.target.value as "" | ResidueNumericInterpretationKind,
                    )
                  }
                >
                  <option value="">
                    {text("Không hỗ trợ kết quả số", "Disabled")}
                  </option>
                  <option value="NUMERIC_ABSOLUTE_UNCERTAINTY">
                    NUMERIC_ABSOLUTE_UNCERTAINTY
                  </option>
                  <option value="NUMERIC_RELATIVE_UNCERTAINTY">
                    NUMERIC_RELATIVE_UNCERTAINTY
                  </option>
                </select>
              </label>

              {numericKind === "NUMERIC_RELATIVE_UNCERTAINTY" && (
                <>
                  <label className="block text-xs font-semibold text-ink-secondary">
                    <span>
                      {text(
                        "Độ không đảm bảo tương đối (%)",
                        "Relative uncertainty (%)",
                      )}
                    </span>
                    <input
                      className={policyFieldClass + " font-mono"}
                      inputMode="decimal"
                      value={relativePercent}
                      onChange={(e) => setRelativePercent(e.target.value)}
                      placeholder="10"
                    />
                  </label>
                  <label className="flex items-center gap-2 pt-5 text-xs font-medium text-ink-primary">
                    <input
                      type="checkbox"
                      className="size-4 accent-accent-primary"
                      checked={atZero}
                      onChange={(e) => setAtZero(e.target.checked)}
                    />
                    <span>
                      {text(
                        "Áp dụng độ không đảm bảo tại giá trị 0",
                        "Apply relative uncertainty at zero",
                      )}
                    </span>
                  </label>
                </>
              )}

              <label className="flex items-center gap-2 rounded-lg border border-ink-tertiary/15 px-3 py-2.5 text-xs font-medium text-ink-primary">
                <input
                  type="checkbox"
                  className="size-4 accent-accent-primary"
                  checked={belowLimit}
                  onChange={(e) => setBelowLimit(e.target.checked)}
                />
                <span>
                  {text(
                    "Cho phép diễn giải dưới ngưỡng (BELOW_LIMIT)",
                    "Enable BELOW_LIMIT interpretation",
                  )}
                </span>
              </label>

              <label className="block text-xs font-semibold text-ink-secondary">
                <span>
                  {text(
                    "Ngưỡng cho kết quả không phát hiện (NOT_DETECTED)",
                    "NOT_DETECTED threshold kind",
                  )}
                </span>
                <select
                  className={policyFieldClass}
                  value={ndKind}
                  onChange={(e) =>
                    setNdKind(e.target.value as "" | ResidueNdThresholdKind)
                  }
                >
                  <option value="">{text("Không hỗ trợ ND", "Disabled")}</option>
                  <option value="REPORTING_THRESHOLD">REPORTING_THRESHOLD</option>
                  <option value="LOD">LOD</option>
                  <option value="LOQ">LOQ</option>
                </select>
              </label>
            </div>

            <ReviewEnvelopeFields
              idPrefix={titleId}
              legend={text("Cửa sổ hiệu lực & tham chiếu", "Effective window & reference")}
              value={review}
              onChange={setReview}
              disabled={publish.isPending}
              formal={false}
              note={note}
              onNoteChange={setNote}
            />

            {publish.isError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-functional-rejected-border bg-functional-rejected-bg p-3 text-xs text-accent-danger"
              >
                <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  {formatApiError(
                    publish.error,
                    text("Không thể công bố chính sách phương pháp.", "Failed to publish method policy."),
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
                  : text("Công bố chính sách", "Publish policy")}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </Modal>
  );
}
