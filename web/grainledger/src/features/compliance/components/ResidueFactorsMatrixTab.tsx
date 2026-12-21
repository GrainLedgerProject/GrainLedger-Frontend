import { useId, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  CheckCircle,
  MagnifyingGlass,
  PencilSimple,
  Plus,
  SlidersHorizontal,
  Trash,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { type ActiveSubstanceDto, type CommodityDto } from "@/api/catalogs";
import {
  residueEndpoints,
  type ResidueFactorSemantics,
  type ResidueProcessKind,
  type ResidueProcessStep,
  type ResidueSubstanceFactorVersion,
} from "@/api/residue";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { Modal } from "@/shared/ui/Modal";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import {
  allowedAnchorStages,
  blankReviewEnvelope,
  CHEMICAL_PATHS,
  formatApiError,
  formatDateRange,
  formatFactorRange,
  getReviewEnvelopeReasons,
  localInputToIso,
  MASS_PATHS_BY_PROCESS,
  MASS_PROCESS_KINDS,
  nowLocalDateTimeInput,
  parseFactorExpression,
  resolveSeriesTip,
  stepPathKey,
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

export function ResidueFactorsMatrixTab({
  commodities,
  substances,
  canManageSystem,
}: {
  commodities: CommodityDto[];
  substances: ActiveSubstanceDto[];
  canManageSystem: boolean;
}) {
  const { i18n } = useTranslation();
  const text = useWorkflowText();
  const cache = useQueryClient();
  const [selectedCommodityId, setSelectedCommodityId] = useState(
    () => commodities[0]?.id ?? "",
  );
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<{
    substance: ActiveSubstanceDto;
    previous: ResidueSubstanceFactorVersion | null;
    initialCellKey?: string;
    initialExpression?: string;
  } | null>(null);

  const effectiveCommodityId = selectedCommodityId || commodities[0]?.id || "";

  const factorsQuery = useQuery({
    queryKey: ["residue-substance-factors", effectiveCommodityId],
    queryFn: () =>
      residueEndpoints.getSubstanceFactors(
        effectiveCommodityId ? { commodityId: effectiveCommodityId } : undefined,
      ),
    enabled: Boolean(effectiveCommodityId),
    retry: false,
  });

  const rows = useMemo(() => {
    const all = factorsQuery.data?.items ?? [];
    const q = search.trim().toLowerCase();
    return substances
      .filter((s) =>
        !q ? true : `${s.code} ${s.name}`.toLowerCase().includes(q),
      )
      .map((substance) => {
        const systemSeries = all.filter(
          (f) => f.companyId === null && f.substanceId === substance.id,
        );
        const companySeries = all.filter(
          (f) => f.companyId !== null && f.substanceId === substance.id,
        );
        const sysTip = resolveSeriesTip(systemSeries);
        const compTip = resolveSeriesTip(companySeries);
        return {
          substance,
          system: sysTip,
          company: compTip,
          effective: compTip.tip ?? sysTip.tip,
          isOverride: Boolean(compTip.tip),
        };
      });
  }, [factorsQuery.data?.items, search, substances]);

  const activeCommodity = commodities.find((c) => c.id === effectiveCommodityId);
  const noEndLabel = text("Không thời hạn", "No end date");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block text-xs font-semibold text-ink-secondary">
            <span>{text("Mặt hàng", "Commodity")}</span>
            <select
              className={policyFieldClass + " min-w-[220px]"}
              value={effectiveCommodityId}
              onChange={(e) => setSelectedCommodityId(e.target.value)}
            >
              {commodities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </label>
          <label className="relative block text-xs font-semibold text-ink-secondary">
            <span>{text("Tìm hoạt chất", "Search substance")}</span>
            <span className="relative mt-1 block">
              <MagnifyingGlass
                size={14}
                aria-hidden="true"
                className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-tertiary"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={text("Mã hoặc tên hoạt chất...", "Code or substance name...")}
                className="w-60 rounded-lg border border-ink-tertiary/25 bg-surface-base py-2 pe-3 ps-8 text-xs text-ink-primary dark:bg-surface-raised"
              />
            </span>
          </label>
        </div>

        <p className="max-w-md text-[11px] text-ink-secondary">
          {text(
            "Ma trận 5 đường dẫn hóa học (Sấy + 4 phân đoạn Xay xát). Nhập giá trị vô hướng (0.45) hoặc khoảng ([0.40, 0.55]) giữ nguyên độ chính xác thập phân.",
            "5 standard chemical paths (Drying + 4 Milling fractions). Supports exact scalar (0.45) or range ([0.40, 0.55]) notation.",
          )}
        </p>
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

      {factorsQuery.isPending ? (
        <div className="flex justify-center py-10">
          <GrainLoader
            size="sm"
            label={text("Đang tải ma trận hệ số chế biến...", "Loading processing factors matrix...")}
          />
        </div>
      ) : factorsQuery.isError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-functional-rejected-border bg-functional-rejected-bg p-4 text-xs text-accent-danger"
        >
          <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            {formatApiError(
              factorsQuery.error,
              text("Không thể tải hệ số chế biến.", "Failed to load processing factors."),
            )}
          </span>
        </div>
      ) : (
        <div className={policyPanelClass + " overflow-x-auto"}>
          <table className="min-w-full divide-y divide-ink-tertiary/15 text-xs">
            <thead className="bg-surface-raised/60 text-[11px] uppercase tracking-wide text-ink-secondary dark:bg-surface-overlay/30">
              <tr>
                <th scope="col" className="px-4 py-3 text-left">
                  {text("Hoạt chất & Phiên bản", "Substance & Version")}
                </th>
                {CHEMICAL_PATHS.map((path) => (
                  <th key={path.key} scope="col" className="px-3 py-3 text-left whitespace-nowrap">
                    <span className="block font-bold text-ink-primary">{path.process}</span>
                    <span className="block font-mono text-[10px] font-normal normal-case text-ink-tertiary">
                      {path.inputStage} → {path.outputStage}
                    </span>
                  </th>
                ))}
                <th scope="col" className="px-4 py-3 text-right">
                  {text("Cấu hình", "Configure")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-tertiary/10">
              {rows.map(({ substance, system, effective, isOverride }) => (
                <tr key={substance.id} className="align-top">
                  <th scope="row" className="px-4 py-3 text-left">
                    <div className="font-semibold text-ink-primary">{substance.name}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-normal">
                      <span className="font-mono text-[11px] text-ink-tertiary">{substance.code}</span>
                      {effective ? (
                        <StatusBadge
                          status={isOverride ? "COMPLIANT" : "ACTIVE"}
                          size="sm"
                          label={
                            isOverride
                              ? text(`Override v${effective.versionNo}`, `Override v${effective.versionNo}`)
                              : text(`Hệ thống v${effective.versionNo}`, `System v${effective.versionNo}`)
                          }
                        />
                      ) : (
                        <span className="text-[11px] text-ink-tertiary">
                          {text("Chưa có hệ số", "Not configured")}
                        </span>
                      )}
                      {effective && (
                        <span className="text-[10px] text-ink-tertiary">
                          · {effective.residueDefinition} ·{" "}
                          {formatDateRange(
                            effective.effectiveFrom,
                            effective.effectiveTo,
                            i18n.language,
                            noEndLabel,
                          )}
                        </span>
                      )}
                      {effective?.massOverrides.length ? (
                        <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                          +{effective.massOverrides.length} mass override
                        </span>
                      ) : null}
                    </div>
                  </th>
                  {CHEMICAL_PATHS.map((path) => {
                    const matched = effective?.steps.filter(
                      (s) => stepPathKey(s) === path.key,
                    );
                    return (
                      <td key={path.key} className="px-3 py-3 font-mono text-[11px]">
                        {matched && matched.length > 0 ? (
                          <div className="space-y-1">
                            {matched.map((s) => (
                              <div key={s.id}>
                                <span className="font-semibold text-ink-primary">
                                  {formatFactorRange(s.factorLower, s.factorUpper)}
                                </span>
                                {s.factorSemantics === "CUMULATIVE_CONCENTRATION" && (
                                  <span className="block text-[10px] text-accent-primary">
                                    cum ({s.anchorStage})
                                  </span>
                                )}
                                {s.conditions !== "UNCONDITIONAL" && (
                                  <span className="block text-[10px] text-ink-tertiary">
                                    [{s.conditions}]
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-ink-tertiary">—</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="px-4 py-3 text-right">
                    {canManageSystem ? (
                      <button
                        type="button"
                        disabled={system.conflict || !effectiveCommodityId}
                        aria-label={text(
                          `Chỉnh sửa hệ số cho ${substance.name} (${substance.code})`,
                          `Edit processing factors for ${substance.name} (${substance.code})`,
                        )}
                        className={policyButtonClass}
                        onClick={() => {
                          setNotice("");
                          setEditing({ substance, previous: system.tip });
                        }}
                      >
                        <SlidersHorizontal size={14} aria-hidden="true" />
                        <span>
                          {system.tip
                            ? text(`Sửa → v${system.tip.versionNo + 1}`, `Edit → v${system.tip.versionNo + 1}`)
                            : text("Tạo v1", "Create v1")}
                        </span>
                      </button>
                    ) : (
                      <span className="text-[11px] text-ink-tertiary">
                        {text("Chỉ đọc", "Read-only")}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-ink-secondary">
                    {text("Không có hoạt chất khớp bộ lọc.", "No substances match the search.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {editing && activeCommodity && (
        <SubstanceFactorEditorModal
          companyId={null}
          commodity={activeCommodity}
          substance={editing.substance}
          previous={editing.previous}
          seedFrom={editing.previous}
          onClose={() => setEditing(null)}
          onSaved={async (created) => {
            setEditing(null);
            setNotice(
              text(
                `Đã công bố hệ số ${editing.substance.code} v${created.versionNo}.`,
                `Published processing factors for ${editing.substance.code} v${created.versionNo}.`,
              ),
            );
            await cache.invalidateQueries({ queryKey: ["residue-substance-factors"] });
          }}
        />
      )}
    </div>
  );
}

interface ChemicalDraftRow {
  pathKey: string;
  expression: string;
  conditions: string;
  factorSemantics: ResidueFactorSemantics;
  anchorStage: string;
  homogeneousMixing: boolean;
}

/**
 * Reusable modal editor for Layer 3 Substance Processing Factors.
 * - companyId === null: Admin system factor (lightweight review)
 * - companyId !== null: Company override factor (formal review envelope required)
 */
export function SubstanceFactorEditorModal({
  companyId,
  commodity,
  substance,
  previous,
  seedFrom,
  lockedResidueDefinition,
  reviewContextSummary,
  onClose,
  onSaved,
}: {
  companyId: string | null;
  commodity: { id: string; code: string; name: string };
  substance: { id: string; code: string; name: string };
  previous: ResidueSubstanceFactorVersion | null;
  seedFrom?: ResidueSubstanceFactorVersion | null;
  lockedResidueDefinition?: string;
  reviewContextSummary?: string;
  onClose: () => void;
  onSaved: (record: ResidueSubstanceFactorVersion) => void;
}) {
  const text = useWorkflowText();
  const titleId = useId();
  const isCompanyOverride = companyId !== null;
  const [requestId] = useState(() => crypto.randomUUID());

  const source = seedFrom ?? previous;
  const [residueDefinition, setResidueDefinition] = useState(
    lockedResidueDefinition ?? source?.residueDefinition ?? substance.name,
  );
  const [decimalPlaces, setDecimalPlaces] = useState(
    String(source?.decimalPlaces ?? 6),
  );
  const [asReceivedConfirmed, setAsReceivedConfirmed] = useState(false);
  const [review, setReview] = useState(() =>
    blankReviewEnvelope({
      effectiveFrom: nowLocalDateTimeInput(),
      evidenceRef: source?.evidenceRef ?? "",
      applicabilityStatement: isCompanyOverride
        ? previous?.applicabilityStatement ?? ""
        : "",
      reviewedBy: isCompanyOverride ? previous?.reviewedBy ?? "" : "",
      reviewAuthority: isCompanyOverride ? previous?.reviewAuthority ?? "" : "",
    }),
  );
  const [note, setNote] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(() =>
    Boolean(
      source?.steps.some(
        (s) =>
          s.factorSemantics === "CUMULATIVE_CONCENTRATION" ||
          s.conditions !== "UNCONDITIONAL",
      ) || source?.massOverrides.length,
    ),
  );

  const [chemicalRows, setChemicalRows] = useState<ChemicalDraftRow[]>(() =>
    CHEMICAL_PATHS.map((path) => {
      const existing = source?.steps.find((s) => stepPathKey(s) === path.key);
      return {
        pathKey: path.key,
        expression: existing
          ? existing.factorLower === existing.factorUpper
            ? existing.factorLower
            : `[${existing.factorLower}, ${existing.factorUpper}]`
          : "",
        conditions: existing?.conditions ?? "UNCONDITIONAL",
        factorSemantics: existing?.factorSemantics ?? "STEP_CONCENTRATION",
        anchorStage: existing?.anchorStage ?? "",
        homogeneousMixing: existing?.homogeneousMixing ?? false,
      };
    }),
  );

  const [massOverrides, setMassOverrides] = useState<ResidueProcessStep[]>(() =>
    (source?.massOverrides ?? []).map((m) => ({ ...m, id: crypto.randomUUID() })),
  );

  const publish = useMutation({
    mutationFn: (payload: ResidueSubstanceFactorVersion) =>
      residueEndpoints.createSubstanceFactor(payload),
    onSuccess: onSaved,
  });

  const buildStepsAndValidate = (): {
    steps: ResidueProcessStep[];
    error: string | null;
  } => {
    const built: ResidueProcessStep[] = [];
    for (const row of chemicalRows) {
      if (!row.expression.trim()) continue;
      const parsed = parseFactorExpression(row.expression);
      if (!parsed) {
        const path = CHEMICAL_PATHS.find((p) => p.key === row.pathKey)!;
        return {
          steps: [],
          error: text(
            `Cú pháp hệ số không hợp lệ cho ${path.process} (${path.inputStage} → ${path.outputStage}). Nhập số (VD: 0.45) hoặc khoảng (VD: [0.40, 0.55]).`,
            `Invalid factor syntax for ${path.process} (${path.inputStage} → ${path.outputStage}). Enter a scalar (0.45) or range ([0.40, 0.55]).`,
          ),
        };
      }
      const path = CHEMICAL_PATHS.find((p) => p.key === row.pathKey)!;
      built.push({
        id: crypto.randomUUID(),
        process: path.process,
        inputStage: path.inputStage,
        outputStage: path.outputStage,
        outputFraction: path.outputFraction,
        conditions: row.conditions.trim() || "UNCONDITIONAL",
        factorLower: parsed.lower,
        factorUpper: parsed.upper,
        factorSemantics: row.factorSemantics,
        anchorStage:
          row.factorSemantics === "CUMULATIVE_CONCENTRATION"
            ? row.anchorStage || null
            : null,
        homogeneousMixing: row.homogeneousMixing,
      });
    }
    const chemError = validateStepsClient(built, {});
    if (chemError) return { steps: built, error: chemError };
    const massError = validateStepsClient(massOverrides, {});
    if (massError) return { steps: built, error: massError };
    if (built.length + massOverrides.length === 0) {
      return {
        steps: built,
        error: text(
          "Nhập ít nhất một hệ số hóa học hoặc một bước ghi đè bảo toàn khối lượng.",
          "Provide at least one chemical factor or mass override step.",
        ),
      };
    }
    return { steps: built, error: null };
  };
  const builtStepsAndError = buildStepsAndValidate();

  const disabledReasons: string[] = [];
  if (!residueDefinition.trim()) {
    disabledReasons.push(
      text("Thiếu định nghĩa dư lượng.", "Residue definition is required."),
    );
  }
  const dp = Number(decimalPlaces);
  if (!Number.isInteger(dp) || dp < 0 || dp > 18) {
    disabledReasons.push(
      text(
        "Số chữ số thập phân phải là số nguyên từ 0 đến 18.",
        "Decimal places must be an integer between 0 and 18.",
      ),
    );
  }
  if (builtStepsAndError.error) {
    disabledReasons.push(builtStepsAndError.error);
  }
  disabledReasons.push(
    ...getReviewEnvelopeReasons(review, text, {
      requireFormal: isCompanyOverride,
      requireAsReceived: true,
      asReceivedConfirmed,
    }),
  );

  function addMassOverride() {
    const proc: MassProcess = "BLENDING";
    const first = MASS_PATHS_BY_PROCESS[proc][0];
    setMassOverrides((curr) => [
      ...curr,
      {
        id: crypto.randomUUID(),
        process: proc,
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
    const basePayload: ResidueSubstanceFactorVersion = {
      id: requestId,
      companyId,
      commodityId: commodity.id,
      substanceId: substance.id,
      versionNo: previous ? previous.versionNo + 1 : 1,
      supersedesId: previous?.id ?? null,
      residueDefinition: residueDefinition.trim(),
      unit: "mg/kg",
      decimalPlaces: Number(decimalPlaces),
      steps: builtStepsAndError.steps,
      massOverrides: massOverrides.map((m) => ({
        ...m,
        conditions: m.conditions.trim() || "UNCONDITIONAL",
        anchorStage:
          m.factorSemantics === "CUMULATIVE_CONCENTRATION"
            ? m.anchorStage || null
            : null,
      })),
      asReceivedConfirmed: true,
      effectiveFrom: localInputToIso(review.effectiveFrom)!,
      effectiveTo: review.effectiveTo
        ? localInputToIso(review.effectiveTo)
        : null,
      evidenceRef: review.evidenceRef.trim() || null,
      note: note.trim() || null,
      ...(isCompanyOverride
        ? {
            applicabilityStatement: review.applicabilityStatement.trim(),
            reviewedBy: review.reviewedBy.trim(),
            reviewAuthority: review.reviewAuthority.trim(),
            reviewedAt: localInputToIso(review.reviewedAt)!,
          }
        : {}),
    };
    publish.mutate(basePayload);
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
              {isCompanyOverride
                ? text(
                    `Ghi đè hệ số doanh nghiệp: ${substance.name} (${substance.code})`,
                    `Company factor override: ${substance.name} (${substance.code})`,
                  )
                : text(
                    `Hệ số chế biến: ${substance.name} (${substance.code})`,
                    `Processing factors: ${substance.name} (${substance.code})`,
                  )}
            </h2>
            <p className="text-xs text-ink-secondary">
              {commodity.name} ({commodity.code}) · v{previous ? previous.versionNo + 1 : 1}
              {previous ? ` (supersedes v${previous.versionNo})` : ""}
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
            {reviewContextSummary && (
              <p className="rounded-xl border border-accent-primary/25 bg-accent-primary/5 px-3.5 py-2.5 text-xs text-ink-primary">
                {reviewContextSummary}
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-xs font-semibold text-ink-secondary sm:col-span-2">
                <span>
                  {text("Định nghĩa dư lượng", "Residue definition")}{" "}
                  <span className="text-accent-danger">*</span>
                </span>
                <input
                  className={policyFieldClass}
                  value={residueDefinition}
                  disabled={Boolean(lockedResidueDefinition) || publish.isPending}
                  onChange={(e) => setResidueDefinition(e.target.value)}
                />
                {lockedResidueDefinition && (
                  <span className="mt-1 block text-[10px] font-normal text-ink-tertiary">
                    {text(
                      "Giữ nguyên định nghĩa dư lượng của gói hệ thống khi ghi đè.",
                      "Locked to match the pack's residue definition.",
                    )}
                  </span>
                )}
              </label>
              <label className="block text-xs font-semibold text-ink-secondary">
                <span>{text("Số chữ số thập phân (0–18)", "Decimal places (0–18)")}</span>
                <input
                  type="number"
                  min={0}
                  max={18}
                  step={1}
                  className={policyFieldClass + " font-mono"}
                  value={decimalPlaces}
                  onChange={(e) => setDecimalPlaces(e.target.value)}
                />
              </label>
            </div>

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-ink-primary">
                  {text("5 hệ số hóa học chuẩn (DRYING & MILLING)", "5 standard chemical factors (DRYING & MILLING)")}
                </h3>
                <button
                  type="button"
                  className={policyButtonClass}
                  onClick={() => setShowAdvanced((v) => !v)}
                >
                  <PencilSimple size={13} aria-hidden="true" />
                  <span>
                    {showAdvanced
                      ? text("Ẩn tùy chọn nâng cao", "Hide advanced options")
                      : text(
                          "Nâng cao (CUMULATIVE, điều kiện, massOverrides)",
                          "Advanced (CUMULATIVE, conditions, massOverrides)",
                        )}
                  </span>
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {chemicalRows.map((row, idx) => {
                  const path = CHEMICAL_PATHS[idx];
                  const anchors = allowedAnchorStages(path.inputStage);
                  return (
                    <div
                      key={row.pathKey}
                      className="space-y-2 rounded-xl border border-ink-tertiary/15 bg-surface-raised/30 p-3 dark:bg-surface-overlay/20"
                    >
                      <label className="block text-xs font-semibold text-ink-primary">
                        <span>
                          {path.process} · {path.inputStage} → {path.outputStage}
                        </span>
                        <input
                          className={policyFieldClass + " font-mono"}
                          value={row.expression}
                          placeholder="0.45  /  [0.40, 0.55]"
                          aria-label={text(
                            `Hệ số ${substance.code} ${path.process} ${path.inputStage} sang ${path.outputStage}`,
                            `Factor for ${substance.code} ${path.process} ${path.inputStage} to ${path.outputStage}`,
                          )}
                          onChange={(e) =>
                            setChemicalRows((curr) =>
                              curr.map((item, pos) =>
                                pos === idx
                                  ? { ...item, expression: e.target.value }
                                  : item,
                              ),
                            )
                          }
                        />
                      </label>

                      {showAdvanced && (
                        <div className="space-y-2 border-t border-ink-tertiary/10 pt-2">
                          <label className="block text-[11px] font-semibold text-ink-secondary">
                            <span>{text("Điều kiện áp dụng", "Conditions")}</span>
                            <input
                              className={policyFieldClass + " font-mono"}
                              value={row.conditions}
                              onChange={(e) =>
                                setChemicalRows((curr) =>
                                  curr.map((item, pos) =>
                                    pos === idx
                                      ? { ...item, conditions: e.target.value }
                                      : item,
                                  ),
                                )
                              }
                            />
                          </label>
                          <label className="block text-[11px] font-semibold text-ink-secondary">
                            <span>{text("Ngữ nghĩa hệ số", "Factor semantics")}</span>
                            <select
                              className={policyFieldClass}
                              value={row.factorSemantics}
                              onChange={(e) => {
                                const sem = e.target.value as ResidueFactorSemantics;
                                setChemicalRows((curr) =>
                                  curr.map((item, pos) =>
                                    pos === idx
                                      ? {
                                          ...item,
                                          factorSemantics: sem,
                                          anchorStage:
                                            sem === "CUMULATIVE_CONCENTRATION"
                                              ? item.anchorStage || anchors[0]
                                              : "",
                                        }
                                      : item,
                                  ),
                                );
                              }}
                            >
                              <option value="STEP_CONCENTRATION">
                                STEP_CONCENTRATION
                              </option>
                              <option value="CUMULATIVE_CONCENTRATION">
                                CUMULATIVE_CONCENTRATION
                              </option>
                            </select>
                          </label>
                          {row.factorSemantics === "CUMULATIVE_CONCENTRATION" && (
                            <label className="block text-[11px] font-semibold text-ink-secondary">
                              <span>{text("Giai đoạn neo (anchorStage)", "Anchor stage")}</span>
                              <select
                                className={policyFieldClass}
                                value={row.anchorStage}
                                onChange={(e) =>
                                  setChemicalRows((curr) =>
                                    curr.map((item, pos) =>
                                      pos === idx
                                        ? { ...item, anchorStage: e.target.value }
                                        : item,
                                    ),
                                  )
                                }
                              >
                                {anchors.map((a) => (
                                  <option key={a} value={a}>
                                    {a}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {showAdvanced && (
              <div className="space-y-2.5 rounded-xl border border-ink-tertiary/15 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-ink-primary">
                    {text(
                      `Ghi đè bảo toàn khối lượng riêng của hoạt chất (${massOverrides.length})`,
                      `Per-substance mass overrides (${massOverrides.length})`,
                    )}
                  </h3>
                  <button
                    type="button"
                    className={policyButtonClass}
                    onClick={addMassOverride}
                  >
                    <Plus size={13} aria-hidden="true" />
                    <span>{text("Thêm mass override", "Add mass override")}</span>
                  </button>
                </div>
                {massOverrides.map((m, idx) => {
                  const proc = m.process as MassProcess;
                  const options = MASS_PATHS_BY_PROCESS[proc] ?? [];
                  return (
                    <div
                      key={m.id}
                      className="grid gap-2 rounded-lg border border-ink-tertiary/15 bg-surface-raised/25 p-2.5 sm:grid-cols-12 sm:items-end"
                    >
                      <label className="text-[11px] font-semibold text-ink-secondary sm:col-span-3">
                        <span>{text("Công đoạn", "Process")}</span>
                        <select
                          className={policyFieldClass}
                          value={m.process}
                          onChange={(e) => {
                            const nextProc = e.target.value as MassProcess;
                            const first = MASS_PATHS_BY_PROCESS[nextProc][0];
                            setMassOverrides((curr) =>
                              curr.map((item, pos) =>
                                pos === idx
                                  ? {
                                      ...item,
                                      process: nextProc as ResidueProcessKind,
                                      inputStage: first.inputStage,
                                      outputStage: first.outputStage,
                                      outputFraction: first.outputFraction,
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
                          value={`${m.process}:${m.inputStage}:${m.outputStage}:${m.outputFraction}`}
                          onChange={(e) => {
                            const found = options.find((o) => o.key === e.target.value);
                            if (!found) return;
                            setMassOverrides((curr) =>
                              curr.map((item, pos) =>
                                pos === idx
                                  ? {
                                      ...item,
                                      inputStage: found.inputStage,
                                      outputStage: found.outputStage,
                                      outputFraction: found.outputFraction,
                                    }
                                  : item,
                              ),
                            );
                          }}
                        >
                          {options.map((opt) => (
                            <option key={opt.key} value={opt.key}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-[11px] font-semibold text-ink-secondary sm:col-span-2">
                        <span>{text("Cận dưới", "Lower")}</span>
                        <input
                          className={policyFieldClass + " font-mono"}
                          value={m.factorLower}
                          onChange={(e) =>
                            setMassOverrides((curr) =>
                              curr.map((item, pos) =>
                                pos === idx ? { ...item, factorLower: e.target.value } : item,
                              ),
                            )
                          }
                        />
                      </label>
                      <label className="text-[11px] font-semibold text-ink-secondary sm:col-span-2">
                        <span>{text("Cận trên", "Upper")}</span>
                        <input
                          className={policyFieldClass + " font-mono"}
                          value={m.factorUpper}
                          onChange={(e) =>
                            setMassOverrides((curr) =>
                              curr.map((item, pos) =>
                                pos === idx ? { ...item, factorUpper: e.target.value } : item,
                              ),
                            )
                          }
                        />
                      </label>
                      <div className="flex justify-end pb-1 sm:col-span-1">
                        <button
                          type="button"
                          aria-label={text("Xóa mass override", "Remove mass override")}
                          onClick={() =>
                            setMassOverrides((curr) => curr.filter((_, pos) => pos !== idx))
                          }
                          className="inline-flex size-8 items-center justify-center rounded-lg border border-accent-danger/30 text-accent-danger hover:bg-accent-danger/10"
                        >
                          <Trash size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <ReviewEnvelopeFields
              idPrefix={titleId}
              legend={
                isCompanyOverride
                  ? text(
                      "Khung thẩm định chính thức (bắt buộc cho ghi đè doanh nghiệp)",
                      "Formal review envelope (required for company override)",
                    )
                  : text("Cửa sổ hiệu lực & tham chiếu", "Effective window & reference")
              }
              value={review}
              onChange={setReview}
              disabled={publish.isPending}
              formal={isCompanyOverride}
              note={note}
              onNoteChange={setNote}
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
                  "Tôi xác nhận các hệ số được xây dựng trên cơ sở nồng độ mẫu nguyên trạng (as-received, mg/kg).",
                  "I confirm these processing factors apply on an as-received concentration basis (mg/kg).",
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
                    text("Không thể công bố hệ số hoạt chất.", "Failed to publish substance factor."),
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
                  : isCompanyOverride
                    ? text("Công bố hệ số ghi đè", "Publish override factor")
                    : text("Công bố hệ số", "Publish factor")}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </Modal>
  );
}
