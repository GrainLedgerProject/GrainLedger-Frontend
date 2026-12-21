import { useId, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  CheckCircle,
  Plus,
  Scales,
  Trash,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { type CommodityDto } from "@/api/catalogs";
import {
  residueEndpoints,
  type ResidueMassDefaultVersion,
  type ResidueProcessKind,
  type ResidueProcessStep,
} from "@/api/residue";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { Modal } from "@/shared/ui/Modal";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import {
  blankReviewEnvelope,
  buildStandardMassDefaultSteps,
  formatApiError,
  formatDateRange,
  getReviewEnvelopeReasons,
  localInputToIso,
  MASS_PATHS_BY_PROCESS,
  MASS_PROCESS_KINDS,
  nowLocalDateTimeInput,
  resolveSeriesTip,
  validateStepsClient,
} from "../model/residuePolicies";
import {
  DisabledReasons,
  policyButtonClass,
  policyFieldClass,
  policyPanelClass,
  policyPrimaryButtonClass,
  ReviewEnvelopeFields,
} from "./PolicyFormHelpers";

type MassProcess = (typeof MASS_PROCESS_KINDS)[number];

export function ResidueMassDefaultsTab({
  commodities,
  canManage,
}: {
  commodities: CommodityDto[];
  canManage: boolean;
}) {
  const { i18n } = useTranslation();
  const text = useWorkflowText();
  const cache = useQueryClient();
  const [commodityFilter, setCommodityFilter] = useState("");
  const [editorState, setEditorState] = useState<{
    commodityId: string;
    previous: ResidueMassDefaultVersion | null;
  } | null>(null);
  const [notice, setNotice] = useState("");

  const massDefaultsQuery = useQuery({
    queryKey: ["residue-mass-defaults", commodityFilter || "all"],
    queryFn: () =>
      residueEndpoints.getMassDefaults(
        commodityFilter ? { commodityId: commodityFilter } : undefined,
      ),
    retry: false,
  });

  const commodityById = useMemo(
    () => new Map(commodities.map((c) => [c.id, c])),
    [commodities],
  );

  const grouped = useMemo(() => {
    const items = massDefaultsQuery.data?.items ?? [];
    const map = new Map<string, ResidueMassDefaultVersion[]>();
    for (const item of items) {
      const list = map.get(item.commodityId) ?? [];
      list.push(item);
      map.set(item.commodityId, list);
    }
    return [...map.entries()].map(([commodityId, series]) => ({
      commodityId,
      commodity: commodityById.get(commodityId),
      ...resolveSeriesTip(series),
    }));
  }, [commodityById, massDefaultsQuery.data?.items]);

  const noEndLabel = text("Không thời hạn", "No end date");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block text-xs font-semibold text-ink-secondary">
            <span>{text("Lọc theo mặt hàng", "Filter by commodity")}</span>
            <select
              className={policyFieldClass + " min-w-[220px]"}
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
        </div>

        {canManage && (
          <button
            type="button"
            className={policyPrimaryButtonClass}
            disabled={!commodities.length}
            onClick={() => {
              const targetCommodity = commodityFilter || commodities[0]?.id || "";
              const existing = grouped.find((g) => g.commodityId === targetCommodity);
              setNotice("");
              setEditorState({
                commodityId: targetCommodity,
                previous: existing?.tip ?? null,
              });
            }}
          >
            <Plus size={15} weight="bold" aria-hidden="true" />
            <span>
              {text(
                "Công bố mặc định bảo toàn khối lượng",
                "Publish mass-conservation default",
              )}
            </span>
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

      {massDefaultsQuery.isPending ? (
        <div className="flex justify-center py-10">
          <GrainLoader
            size="sm"
            label={text(
              "Đang tải mặc định bảo toàn khối lượng...",
              "Loading mass-conservation defaults...",
            )}
          />
        </div>
      ) : massDefaultsQuery.isError ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-functional-rejected-border bg-functional-rejected-bg p-4 text-xs text-accent-danger"
        >
          <WarningCircle size={16} weight="fill" aria-hidden="true" />
          <span>
            {formatApiError(
              massDefaultsQuery.error,
              text("Không thể tải mặc định bảo toàn.", "Failed to load mass defaults."),
            )}
          </span>
        </div>
      ) : grouped.length === 0 ? (
        <div className={policyPanelClass + " p-8 text-center text-xs text-ink-secondary"}>
          <Scales size={28} className="mx-auto mb-2 text-ink-tertiary" aria-hidden="true" />
          <p className="font-semibold text-ink-primary">
            {text(
              "Chưa có phiên bản mặc định bảo toàn khối lượng",
              "No mass-conservation defaults published yet",
            )}
          </p>
          <p className="mt-1">
            {text(
              "Tầng 1 quy định các bước trung tính khối lượng (hệ số = 1, STEP_CONCENTRATION) cho phối trộn, đóng bao, gộp lô và lưu ký.",
              "Layer 1 defines unit mass-conservation steps (factor = 1, STEP_CONCENTRATION) for blending, bagging, merge, and custody.",
            )}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map((group) => (
            <article key={group.commodityId} className={policyPanelClass + " overflow-hidden"}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-tertiary/15 bg-surface-raised/40 px-5 py-3.5 dark:bg-surface-overlay/20">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-sm font-bold text-ink-primary">
                      {group.commodity
                        ? `${group.commodity.name} (${group.commodity.code})`
                        : group.commodityId}
                    </h3>
                    {group.tip && (
                      <StatusBadge
                        status="ACTIVE"
                        size="sm"
                        label={`v${group.tip.versionNo}`}
                      />
                    )}
                    {group.conflict && (
                      <StatusBadge
                        status="HOLD"
                        size="sm"
                        label={text("Xung đột chuỗi", "Series conflict")}
                      />
                    )}
                  </div>
                  {group.tip && (
                    <p className="mt-0.5 text-[11px] text-ink-secondary">
                      {group.tip.steps.length} {text("bước", "steps")} ·{" "}
                      {formatDateRange(
                        group.tip.effectiveFrom,
                        group.tip.effectiveTo,
                        i18n.language,
                        noEndLabel,
                      )}
                    </p>
                  )}
                </div>

                {canManage && group.tip && !group.conflict && (
                  <button
                    type="button"
                    className={policyButtonClass}
                    aria-label={text(
                      `Công bố phiên bản mới mặc định bảo toàn cho ${group.commodity?.name ?? group.commodityId}`,
                      `Publish new mass default version for ${group.commodity?.name ?? group.commodityId}`,
                    )}
                    onClick={() => {
                      setNotice("");
                      setEditorState({
                        commodityId: group.commodityId,
                        previous: group.tip,
                      });
                    }}
                  >
                    <Plus size={14} aria-hidden="true" />
                    <span>
                      {text(
                        `Nâng cấp v${group.tip.versionNo + 1}`,
                        `Publish v${group.tip.versionNo + 1}`,
                      )}
                    </span>
                  </button>
                )}
              </div>

              <div className="divide-y divide-ink-tertiary/10">
                {group.history.map((version) => (
                  <details
                    key={version.id}
                    open={version.id === group.tip?.id || undefined}
                    className="group px-5 py-3 text-xs"
                  >
                    <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-bold text-ink-primary">
                        v{version.versionNo}
                        {version.id === group.tip?.id && (
                          <span className="ml-2 rounded bg-accent-primary/10 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-accent-primary">
                            {text("Mới nhất", "Latest")}
                          </span>
                        )}
                      </span>
                      <span className="text-[11px] text-ink-secondary">
                        {formatDateRange(
                          version.effectiveFrom,
                          version.effectiveTo,
                          i18n.language,
                          noEndLabel,
                        )}{" "}
                        · {version.steps.length} {text("bước", "steps")}
                      </span>
                    </summary>
                    <div className="mt-3 space-y-2.5">
                      {(version.evidenceRef || version.note) && (
                        <p className="text-[11px] text-ink-secondary">
                          {version.evidenceRef && (
                            <span className="font-semibold text-ink-primary">
                              {version.evidenceRef}
                            </span>
                          )}
                          {version.evidenceRef && version.note && " · "}
                          {version.note}
                        </p>
                      )}
                      <div className="overflow-x-auto rounded-lg border border-ink-tertiary/15">
                        <table className="min-w-full divide-y divide-ink-tertiary/10 text-[11px]">
                          <thead className="bg-surface-raised/60 text-ink-secondary">
                            <tr>
                              <th scope="col" className="px-3 py-1.5 text-left">
                                {text("Công đoạn", "Process")}
                              </th>
                              <th scope="col" className="px-3 py-1.5 text-left">
                                {text("Đường dẫn (đầu vào → đầu ra / tỷ phần)", "Path")}
                              </th>
                              <th scope="col" className="px-3 py-1.5 text-left">
                                {text("Điều kiện", "Conditions")}
                              </th>
                              <th scope="col" className="px-3 py-1.5 text-left">
                                {text("Hệ số", "Factor")}
                              </th>
                              <th scope="col" className="px-3 py-1.5 text-left">
                                {text("Trộn đồng nhất", "Homogeneous")}
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-ink-tertiary/10">
                            {version.steps.map((step) => (
                              <tr key={step.id}>
                                <td className="px-3 py-1.5 font-mono font-semibold text-ink-primary">
                                  {step.process}
                                </td>
                                <td className="px-3 py-1.5 font-mono text-ink-secondary">
                                  {step.inputStage} → {step.outputStage}
                                  {step.outputFraction !== step.outputStage
                                    ? ` (${step.outputFraction})`
                                    : ""}
                                </td>
                                <td className="px-3 py-1.5 font-mono text-ink-secondary">
                                  {step.conditions}
                                </td>
                                <td className="px-3 py-1.5 font-mono font-semibold text-ink-primary">
                                  {step.factorLower} ({step.factorSemantics})
                                </td>
                                <td className="px-3 py-1.5 text-ink-secondary">
                                  {step.homogeneousMixing
                                    ? text("Có", "Yes")
                                    : text("Không", "No")}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="font-mono text-[10px] text-ink-tertiary">
                        ID: {version.id}
                        {version.supersedesId ? ` · supersedes: ${version.supersedesId}` : ""}
                      </p>
                    </div>
                  </details>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}

      {editorState && (
        <MassDefaultEditorModal
          commodities={commodities}
          initialCommodityId={editorState.commodityId}
          previous={editorState.previous}
          onClose={() => setEditorState(null)}
          onSaved={async (created) => {
            setEditorState(null);
            setNotice(
              text(
                `Đã công bố mặc định bảo toàn v${created.versionNo}.`,
                `Published mass-conservation default v${created.versionNo}.`,
              ),
            );
            await cache.invalidateQueries({ queryKey: ["residue-mass-defaults"] });
          }}
        />
      )}
    </div>
  );
}

function MassDefaultEditorModal({
  commodities,
  initialCommodityId,
  previous,
  onClose,
  onSaved,
}: {
  commodities: CommodityDto[];
  initialCommodityId: string;
  previous: ResidueMassDefaultVersion | null;
  onClose: () => void;
  onSaved: (record: ResidueMassDefaultVersion) => void;
}) {
  const text = useWorkflowText();
  const titleId = useId();
  const [requestId] = useState(() => crypto.randomUUID());
  const [commodityId, setCommodityId] = useState(
    previous?.commodityId ?? initialCommodityId,
  );
  const [steps, setSteps] = useState<ResidueProcessStep[]>(() =>
    previous?.steps.length
      ? previous.steps.map((s) => ({ ...s, id: crypto.randomUUID() }))
      : buildStandardMassDefaultSteps(),
  );
  const [review, setReview] = useState(() =>
    blankReviewEnvelope({
      effectiveFrom: nowLocalDateTimeInput(),
      evidenceRef: previous?.evidenceRef ?? "",
    }),
  );
  const [note, setNote] = useState("");

  const publish = useMutation({
    mutationFn: (payload: ResidueMassDefaultVersion) =>
      residueEndpoints.createMassDefault(payload),
    onSuccess: onSaved,
  });

  const stepValidationError = useMemo(
    () =>
      steps.length === 0
        ? text(
            "Cần ít nhất một bước bảo toàn khối lượng.",
            "At least one mass-conservation step is required.",
          )
        : validateStepsClient(steps, { requireUnitFactor: true }),
    [steps, text],
  );

  const disabledReasons = useMemo(() => {
    const reasons: string[] = [];
    if (!commodityId) {
      reasons.push(text("Chưa chọn mặt hàng.", "Select a commodity."));
    }
    if (stepValidationError) reasons.push(stepValidationError);
    reasons.push(
      ...getReviewEnvelopeReasons(review, text, { requireFormal: false }),
    );
    return reasons;
  }, [commodityId, review, stepValidationError, text]);

  function addStep() {
    const process: MassProcess = "BLENDING";
    const first = MASS_PATHS_BY_PROCESS[process][0];
    setSteps((curr) => [
      ...curr,
      {
        id: crypto.randomUUID(),
        process,
        inputStage: first.inputStage,
        outputStage: first.outputStage,
        outputFraction: first.outputFraction,
        conditions: "UNCONDITIONAL",
        factorLower: "1",
        factorUpper: "1",
        factorSemantics: "STEP_CONCENTRATION",
        anchorStage: null,
        homogeneousMixing: true,
      },
    ]);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (disabledReasons.length || publish.isPending) return;
    const effectiveFrom = localInputToIso(review.effectiveFrom)!;
    const effectiveTo = review.effectiveTo
      ? localInputToIso(review.effectiveTo)
      : null;
    publish.mutate({
      id: requestId,
      commodityId,
      versionNo: previous ? previous.versionNo + 1 : 1,
      supersedesId: previous?.id ?? null,
      steps: steps.map((s) => ({
        ...s,
        conditions: s.conditions.trim(),
        factorLower: "1",
        factorUpper: "1",
        factorSemantics: "STEP_CONCENTRATION",
        anchorStage: null,
      })),
      effectiveFrom,
      effectiveTo,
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
      className="max-w-4xl rounded-2xl shadow-xl"
    >
      <div className="flex max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-ink-tertiary/20 bg-surface-base text-ink-primary dark:bg-surface-raised">
        <header className="flex items-center justify-between gap-3 border-b border-ink-tertiary/15 bg-surface-raised/60 px-5 py-4 dark:bg-surface-overlay/30">
          <div>
            <h2 id={titleId} className="font-display text-lg font-bold">
              {previous
                ? text(
                    `Nâng cấp mặc định bảo toàn khối lượng (v${previous.versionNo + 1})`,
                    `Publish mass-conservation default (v${previous.versionNo + 1})`,
                  )
                : text(
                    "Công bố mặc định bảo toàn khối lượng (v1)",
                    "Publish mass-conservation default (v1)",
                  )}
            </h2>
            <p className="text-xs text-ink-secondary">
              {text(
                "Tất cả bước tầng 1 luôn có hệ số cố định = 1 và STEP_CONCENTRATION.",
                "All Layer 1 steps use fixed unit factor = 1 and STEP_CONCENTRATION.",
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
            <label className="block max-w-sm text-xs font-semibold text-ink-secondary">
              <span>{text("Mặt hàng", "Commodity")}</span>
              <select
                className={policyFieldClass}
                value={commodityId}
                disabled={Boolean(previous) || publish.isPending}
                onChange={(e) => setCommodityId(e.target.value)}
              >
                {commodities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </label>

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

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-ink-primary">
                  {text(
                    `Danh sách bước bảo toàn (${steps.length})`,
                    `Mass-conservation steps (${steps.length})`,
                  )}
                </h3>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={publish.isPending}
                    className={policyButtonClass}
                    onClick={() => setSteps(buildStandardMassDefaultSteps())}
                  >
                    {text("Đặt bộ đường dẫn chuẩn", "Reset to standard rice paths")}
                  </button>
                  <button
                    type="button"
                    disabled={publish.isPending}
                    className={policyButtonClass}
                    onClick={addStep}
                  >
                    <Plus size={14} aria-hidden="true" />
                    <span>{text("Thêm bước", "Add step")}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {steps.map((step, idx) => {
                  const proc = step.process as MassProcess;
                  const pathOptions = MASS_PATHS_BY_PROCESS[proc] ?? [];
                  const currentKey = `${step.process}:${step.inputStage}:${step.outputStage}:${step.outputFraction}`;
                  return (
                    <div
                      key={step.id}
                      className="grid gap-2 rounded-xl border border-ink-tertiary/15 bg-surface-raised/30 p-3 sm:grid-cols-12 sm:items-end dark:bg-surface-overlay/20"
                    >
                      <label className="text-[11px] font-semibold text-ink-secondary sm:col-span-3">
                        <span>{text("Công đoạn", "Process")}</span>
                        <select
                          className={policyFieldClass}
                          value={step.process}
                          onChange={(e) => {
                            const nextProc = e.target.value as MassProcess;
                            const firstPath = MASS_PATHS_BY_PROCESS[nextProc][0];
                            setSteps((curr) =>
                              curr.map((item, pos) =>
                                pos === idx
                                  ? {
                                      ...item,
                                      process: nextProc as ResidueProcessKind,
                                      inputStage: firstPath.inputStage,
                                      outputStage: firstPath.outputStage,
                                      outputFraction: firstPath.outputFraction,
                                    }
                                  : item,
                              ),
                            );
                          }}
                        >
                          {MASS_PROCESS_KINDS.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="text-[11px] font-semibold text-ink-secondary sm:col-span-4">
                        <span>{text("Đường dẫn", "Path")}</span>
                        <select
                          className={policyFieldClass}
                          value={currentKey}
                          onChange={(e) => {
                            const chosen = pathOptions.find(
                              (opt) => opt.key === e.target.value,
                            );
                            if (!chosen) return;
                            setSteps((curr) =>
                              curr.map((item, pos) =>
                                pos === idx
                                  ? {
                                      ...item,
                                      inputStage: chosen.inputStage,
                                      outputStage: chosen.outputStage,
                                      outputFraction: chosen.outputFraction,
                                    }
                                  : item,
                              ),
                            );
                          }}
                        >
                          {pathOptions.map((opt) => (
                            <option key={opt.key} value={opt.key}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="text-[11px] font-semibold text-ink-secondary sm:col-span-2">
                        <span>{text("Điều kiện", "Conditions")}</span>
                        <input
                          className={policyFieldClass + " font-mono"}
                          value={step.conditions}
                          onChange={(e) =>
                            setSteps((curr) =>
                              curr.map((item, pos) =>
                                pos === idx
                                  ? { ...item, conditions: e.target.value }
                                  : item,
                              ),
                            )
                          }
                        />
                      </label>

                      <label className="flex items-center gap-1.5 pb-2 text-[11px] font-medium text-ink-primary sm:col-span-2">
                        <input
                          type="checkbox"
                          className="size-4 accent-accent-primary"
                          checked={step.homogeneousMixing}
                          onChange={(e) =>
                            setSteps((curr) =>
                              curr.map((item, pos) =>
                                pos === idx
                                  ? { ...item, homogeneousMixing: e.target.checked }
                                  : item,
                              ),
                            )
                          }
                        />
                        <span>{text("Đồng nhất", "Homogeneous")}</span>
                      </label>

                      <div className="flex justify-end pb-1 sm:col-span-1">
                        <button
                          type="button"
                          disabled={steps.length === 1}
                          aria-label={text(
                            `Xóa bước ${step.process} ${step.inputStage}`,
                            `Remove step ${step.process} ${step.inputStage}`,
                          )}
                          onClick={() =>
                            setSteps((curr) => curr.filter((_, pos) => pos !== idx))
                          }
                          className="inline-flex size-8 items-center justify-center rounded-lg border border-accent-danger/30 text-accent-danger hover:bg-accent-danger/10 disabled:opacity-40"
                        >
                          <Trash size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {publish.isError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-functional-rejected-border bg-functional-rejected-bg p-3 text-xs text-accent-danger"
              >
                <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  {formatApiError(
                    publish.error,
                    text("Không thể công bố mặc định bảo toàn.", "Failed to publish mass default."),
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
                  : text("Công bố phiên bản", "Publish version")}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </Modal>
  );
}
