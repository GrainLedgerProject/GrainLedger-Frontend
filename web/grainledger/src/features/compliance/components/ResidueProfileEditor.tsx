import { useId, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Flask, Plus, Trash, X } from "@phosphor-icons/react";
import { catalogsEndpoints } from "@/api/catalogs";
import { collectPages } from "@/api/query";
import {
  residueEndpoints,
  type ResidueLaboratorySettings,
  type ResidueProcessStep,
  type ResidueProfileVersion,
} from "@/api/residue";
import { Modal } from "@/shared/ui/Modal";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";

const rice = ["HEAD_RICE", "BROKEN_RICE", "BLENDED_RICE"];
const materials = [
  "RAW_PADDY",
  "DRIED_PADDY",
  "HEAD_RICE",
  "BROKEN_RICE",
  "BRAN",
  "HUSK",
  "BLENDED_RICE",
];
const stationary = [
  ...materials.map((stage) => [stage, stage, stage]),
  ...rice.map((product) => ["BAGGED_RICE", "BAGGED_RICE", product]),
];
const paths: Record<string, string[][]> = {
  DRYING: [["RAW_PADDY", "DRIED_PADDY", "DRIED_PADDY"]],
  MILLING: ["HEAD_RICE", "BROKEN_RICE", "BRAN", "HUSK"].map((output) => [
    "DRIED_PADDY",
    output,
    output,
  ]),
  BLENDING: rice.map((input) => [input, "BLENDED_RICE", "BLENDED_RICE"]),
  BAGGING: rice.map((input) => [input, "BAGGED_RICE", input]),
  MERGE: stationary,
  CUSTODY_INGRESS: stationary,
  CUSTODY_WITHDRAW: stationary,
};
const decimal = "[0-9]{1,24}([.][0-9]{1,18})?";
const samePath = (a: ResidueProcessStep, b: ResidueProcessStep) =>
  a.process === b.process &&
  a.inputStage === b.inputStage &&
  a.outputStage === b.outputStage &&
  a.outputFraction === b.outputFraction &&
  a.conditions === b.conditions;

export function ResidueProfileEditor({
  source,
  companyId,
  clone = false,
  onClose,
  onSaved,
}: {
  source: ResidueProfileVersion | null;
  companyId: string | null;
  clone?: boolean;
  onClose: () => void;
  onSaved: (record: ResidueProfileVersion) => void;
}) {
  const text = useWorkflowText();
  const titleId = useId();
  const [id] = useState(() => crypto.randomUUID());
  const [effectiveFromValue, setEffectiveFromValue] = useState("");
  const [effectiveToValue, setEffectiveToValue] = useState("");
  const [dateRangeError, setDateRangeError] = useState("");
  const [labs, setLabs] = useState<
    {
      key: string;
      row: ResidueLaboratorySettings | null;
      numericKind: string;
    }[]
  >(() =>
    (source?.laboratory ?? []).map((row) => ({
      key: crypto.randomUUID(),
      row,
      numericKind: row.numericInterpretationKind ?? "",
    })),
  );
  const [steps, setSteps] = useState<
    {
      key: string;
      row: ResidueProcessStep | null;
      process: string;
      semantics: string;
    }[]
  >(() =>
    (source?.steps ?? []).map((row) => ({
      key: crypto.randomUUID(),
      row,
      process: row.process,
      semantics: row.factorSemantics,
    })),
  );
  const catalogs = useQuery({
    queryKey: ["residue-profile-editor-catalogs"],
    queryFn: async () => {
      const [substances, commodities] = await Promise.all([
        collectPages(catalogsEndpoints.getActiveSubstances),
        collectPages(catalogsEndpoints.getCommodities),
      ]);
      return {
        substances,
        commodities: commodities.filter((row) => !row.isArchived),
      };
    },
  });
  const publish = useMutation({
    mutationFn: async (record: ResidueProfileVersion) => {
      if (!record.laboratory.length && !record.steps.length) {
        throw new Error(
          text(
            "Thêm ít nhất một phương pháp xét nghiệm hoặc bước xử lý.",
            "Add at least one laboratory method or processing step.",
          ),
        );
      }
      return residueEndpoints.createRule(record);
    },
    onSuccess: onSaved,
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (publish.isPending || !catalogs.data) return;
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();
    const effectiveFrom = value("effectiveFrom");
    const effectiveTo = value("effectiveTo");
    if (effectiveFrom && effectiveTo && Date.parse(effectiveTo) <= Date.parse(effectiveFrom)) {
      setDateRangeError(
        text(
          "Thời điểm kết thúc hiệu lực phải sau thời điểm bắt đầu hiệu lực.",
          "Effective until must be later than effective from.",
        ),
      );
      return;
    }
    setDateRangeError("");
    publish.mutate({
      id,
      code: source?.code ?? value("code"),
      versionNo: clone ? 1 : Number(source?.versionNo ?? 0) + 1,
      companyId,
      kind: "FLOW",
      schemaVersion: 2,
      substanceId: source?.substanceId ?? value("substanceId"),
      commodityId: source?.commodityId ?? value("commodityId"),
      residueDefinition: value("residueDefinition"),
      unit: "mg/kg",
      decimalPlaces: Number(value("decimalPlaces")),
      asReceivedConfirmed: form.has("confirmed"),
      effectiveFrom: new Date(value("effectiveFrom")).toISOString(),
      effectiveTo: effectiveTo ? new Date(effectiveTo).toISOString() : null,
      supersedesId: clone ? null : (source?.id ?? null),
      evidenceRef: value("evidenceRef"),
      applicabilityStatement: value("applicabilityStatement"),
      reviewedBy: value("reviewedBy"),
      reviewAuthority: value("reviewAuthority"),
      reviewedAt: new Date(value("reviewedAt")).toISOString(),
      laboratory: labs.map(({ key, numericKind }) => ({
        analyticalMethod: value(`method-${key}`),
        numericInterpretationKind: numericKind || null,
        relativeUncertaintyPercent: value(`uncertainty-${key}`) || null,
        relativeUncertaintyAtZero: form.has(`atZero-${key}`),
        belowLimit: form.has(`belowLimit-${key}`),
        ndThresholdKind: value(`nd-${key}`) || null,
      })),
      steps: steps.map(({ key, process, semantics }) => {
        const [inputStage, outputStage, outputFraction] = value(
          `path-${key}`,
        ).split(":");
        const revision = {
          id: key,
          process,
          inputStage,
          outputStage,
          outputFraction,
          conditions: value(`conditions-${key}`),
          factorLower: value(`lower-${key}`),
          factorUpper: value(`upper-${key}`),
          factorSemantics: semantics,
          anchorStage: value(`anchor-${key}`) || null,
          homogeneousMixing: form.has(`homogeneous-${key}`),
        };
        return {
          ...revision,
          id:
            (clone
              ? undefined
              : source?.steps.find((old) => samePath(old, revision))?.id) ??
            key,
        };
      }),
    });
  }

  const title = source
    ? clone
      ? text("Nhân bản thành hồ sơ doanh nghiệp", "Clone as company profile")
      : text("Công bố phiên bản thay thế", "Publish a revised profile")
    : text("Công bố hồ sơ dư lượng mới", "Publish a residue profile");
  const subtitle = source
    ? `${source.code} · v${clone ? 1 : Number(source.versionNo) + 1}${clone ? ` (${text("Phạm vi doanh nghiệp", "Company scope")})` : ""}`
    : companyId
      ? text("Phạm vi doanh nghiệp", "Company scope")
      : text("Phạm vi hệ thống", "System scope");
  const labelClass =
    "flex min-w-0 flex-col gap-1.5 text-xs font-semibold text-ink-secondary";
  const checkboxLabelClass =
    "flex cursor-pointer items-center gap-2.5 text-xs font-medium text-ink-primary";
  const checkboxClass =
    "h-4 w-4 shrink-0 rounded border-ink-tertiary/30 accent-accent-primary";
  const textareaClass =
    "min-w-0 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs font-normal text-ink-primary dark:bg-surface-raised";

  return (
    <Modal
      isOpen
      ariaLabelledBy={titleId}
      onClose={() => {
        if (!publish.isPending) onClose();
      }}
      closeOnBackdrop={false}
      className="max-w-3xl rounded-2xl shadow-xl"
    >
      <div className="gl-workflow flex max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-ink-tertiary/20 bg-surface-base text-ink-primary dark:bg-surface-raised">
        <header className="flex items-center gap-3 border-b border-ink-tertiary/15 bg-surface-raised/60 px-5 py-4 dark:bg-surface-overlay/30">
          <span aria-hidden="true" className="record-icon-tile">
            <Flask size={20} weight="duotone" />
          </span>
          <div className="min-w-0 flex-1">
            <h2
              id={titleId}
              className="font-display text-lg font-bold text-ink-primary sm:text-xl"
            >
              {title}
            </h2>
            <p className="mt-0.5 text-xs font-medium text-ink-secondary">
              {subtitle}
            </p>
          </div>
          <button
            type="button"
            aria-label={text("Đóng", "Close")}
            disabled={publish.isPending}
            onClick={onClose}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-ink-tertiary/20 bg-surface-base text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink-primary disabled:opacity-50 dark:bg-surface-raised"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <form
          method="post"
          aria-labelledby={titleId}
          onSubmit={submit}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            <Feedback error={catalogs.error} pending={catalogs.isPending} />
            <fieldset
              disabled={publish.isPending || !catalogs.data}
              className="space-y-5"
            >
              <legend className="sr-only">
                {text("Hồ sơ đã rà soát", "Reviewed profile")}
              </legend>

              {!source && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className={labelClass}>
                    <span>
                      {text("Mã hồ sơ", "Profile code")}{" "}
                      <span className="text-accent-danger">*</span>
                    </span>
                    <input
                      name="code"
                      required
                      maxLength={100}
                      className="font-mono"
                    />
                  </label>
                  <label className={labelClass}>
                    <span>
                      {text("Hoạt chất", "Active substance")}{" "}
                      <span className="text-accent-danger">*</span>
                    </span>
                    <select name="substanceId" required defaultValue="">
                      <option value="" disabled>
                        —
                      </option>
                      {catalogs.data?.substances.map((row) => (
                        <option key={row.id} value={row.id}>
                          {row.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={labelClass}>
                    <span>
                      {text("Mặt hàng", "Commodity")}{" "}
                      <span className="text-accent-danger">*</span>
                    </span>
                    <select name="commodityId" required defaultValue="">
                      <option value="" disabled>
                        —
                      </option>
                      {catalogs.data?.commodities.map((row) => (
                        <option key={row.id} value={row.id}>
                          {row.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className={labelClass}>
                  <span>
                    {text("Định nghĩa dư lượng", "Residue definition")}{" "}
                    <span className="text-accent-danger">*</span>
                  </span>
                  <input
                    name="residueDefinition"
                    required
                    defaultValue={source?.residueDefinition}
                  />
                </label>
                <label className={labelClass}>
                  <span>
                    {text(
                      "Số chữ số làm tròn khoảng mg/kg",
                      "Outward precision for mg/kg",
                    )}{" "}
                    <span className="text-accent-danger">*</span>
                  </span>
                  <input
                    name="decimalPlaces"
                    type="number"
                    required
                    min="0"
                    max="18"
                    step="1"
                    defaultValue={source?.decimalPlaces}
                    className="font-mono"
                  />
                </label>
                <label className={labelClass}>
                  <span>
                    {text("Hiệu lực từ", "Effective from")}{" "}
                    <span className="text-accent-danger">*</span>
                  </span>
                  <input
                    name="effectiveFrom"
                    type="datetime-local"
                    required
                    value={effectiveFromValue}
                    onChange={(e) => {
                      setEffectiveFromValue(e.target.value);
                      setDateRangeError("");
                    }}
                  />
                </label>
                <label className={labelClass}>
                  <span>{text("Hiệu lực đến", "Effective until")}</span>
                  <input
                    name="effectiveTo"
                    type="datetime-local"
                    min={effectiveFromValue || undefined}
                    aria-invalid={dateRangeError ? "true" : undefined}
                    value={effectiveToValue}
                    onChange={(e) => {
                      setEffectiveToValue(e.target.value);
                      setDateRangeError("");
                    }}
                  />
                  {dateRangeError && (
                    <span role="alert" className="text-xs font-normal text-accent-danger">
                      {dateRangeError}
                    </span>
                  )}
                </label>
              </div>

              <fieldset className="space-y-3 rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-4 dark:bg-surface-overlay/20">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <legend className="text-xs font-bold uppercase tracking-wider text-ink-primary">
                    {text("Phương pháp xét nghiệm", "Laboratory methods")}
                  </legend>
                  <button
                    type="button"
                    onClick={() =>
                      setLabs((items) => [
                        ...items,
                        {
                          key: crypto.randomUUID(),
                          row: null,
                          numericKind: "",
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-1.5 text-xs font-semibold text-ink-primary transition-colors hover:bg-surface-raised dark:bg-surface-raised"
                  >
                    <Plus size={14} aria-hidden="true" />
                    <span>{text("Thêm phương pháp", "Add method")}</span>
                  </button>
                </div>

                {labs.length === 0 && (
                  <p className="text-xs text-ink-tertiary">
                    {text(
                      'Chưa có phương pháp xét nghiệm nào. Nhấn "Thêm phương pháp" để khai báo.',
                      'No laboratory methods yet. Click "Add method" to add one.',
                    )}
                  </p>
                )}

                {labs.map(({ key, row, numericKind }, index) => (
                  <fieldset
                    className="space-y-3 rounded-xl border border-ink-tertiary/20 bg-surface-base p-3.5 dark:bg-surface-raised"
                    key={key}
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-ink-tertiary/10 pb-2">
                      <legend className="text-xs font-semibold text-ink-primary">
                        {text("Phương pháp", "Method")} {index + 1}
                      </legend>
                      <button
                        type="button"
                        onClick={() =>
                          setLabs((items) =>
                            items.filter((item) => item.key !== key),
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-accent-danger/30 bg-accent-danger/5 px-2.5 py-1 text-[11px] font-semibold text-accent-danger transition-colors hover:bg-accent-danger/10"
                      >
                        <Trash size={13} aria-hidden="true" />
                        <span>{text("Bỏ phương pháp", "Remove method")}</span>
                      </button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className={labelClass}>
                        <span>
                          {text(
                            "Tên phương pháp chính xác",
                            "Exact method name",
                          )}{" "}
                          <span className="text-accent-danger">*</span>
                        </span>
                        <input
                          name={`method-${key}`}
                          required
                          defaultValue={row?.analyticalMethod}
                        />
                      </label>
                      <label className={labelClass}>
                        <span>
                          {text(
                            "Diễn giải kết quả định lượng",
                            "Numeric interpretation",
                          )}
                        </span>
                        <select
                          name={`numeric-${key}`}
                          value={numericKind}
                          onChange={(e) =>
                            setLabs((items) =>
                              items.map((item) =>
                                item.key === key
                                  ? { ...item, numericKind: e.target.value }
                                  : item,
                              ),
                            )
                          }
                        >
                          <option value="">—</option>
                          <option value="NUMERIC_ABSOLUTE_UNCERTAINTY">
                            {text(
                              "Độ không đảm bảo tuyệt đối",
                              "Absolute uncertainty",
                            )}
                          </option>
                          <option value="NUMERIC_RELATIVE_UNCERTAINTY">
                            {text(
                              "Độ không đảm bảo tương đối",
                              "Relative uncertainty",
                            )}
                          </option>
                        </select>
                      </label>
                      {numericKind === "NUMERIC_RELATIVE_UNCERTAINTY" && (
                        <>
                          <label className={labelClass}>
                            <span>
                              {text(
                                "Độ không đảm bảo (%)",
                                "Relative uncertainty (%)",
                              )}{" "}
                              <span className="text-accent-danger">*</span>
                            </span>
                            <input
                              name={`uncertainty-${key}`}
                              required
                              inputMode="decimal"
                              pattern={decimal}
                              defaultValue={
                                row?.relativeUncertaintyPercent ?? ""
                              }
                              className="font-mono"
                            />
                          </label>
                          <label
                            className={`${checkboxLabelClass} sm:self-end sm:pb-2`}
                          >
                            <input
                              name={`atZero-${key}`}
                              type="checkbox"
                              defaultChecked={row?.relativeUncertaintyAtZero}
                              className={checkboxClass}
                            />
                            <span>
                              {text(
                                "Đã rà soát tại giá trị 0",
                                "Reviewed at numeric zero",
                              )}
                            </span>
                          </label>
                        </>
                      )}
                      <label className={labelClass}>
                        <span>
                          {text(
                            "Ngưỡng kết quả không phát hiện",
                            "Non-detect threshold",
                          )}
                        </span>
                        <select
                          name={`nd-${key}`}
                          defaultValue={row?.ndThresholdKind ?? ""}
                        >
                          <option value="">—</option>
                          <option>LOD</option>
                          <option>LOQ</option>
                          <option>REPORTING_THRESHOLD</option>
                        </select>
                      </label>
                      <label
                        className={`${checkboxLabelClass} sm:self-end sm:pb-2`}
                      >
                        <input
                          name={`belowLimit-${key}`}
                          type="checkbox"
                          defaultChecked={row?.belowLimit}
                          className={checkboxClass}
                        />
                        <span>
                          {text(
                            "Hỗ trợ kết quả dưới giới hạn",
                            "Supports below-limit results",
                          )}
                        </span>
                      </label>
                    </div>
                  </fieldset>
                ))}
              </fieldset>

              <fieldset className="space-y-3 rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-4 dark:bg-surface-overlay/20">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <legend className="text-xs font-bold uppercase tracking-wider text-ink-primary">
                    {text("Hệ số xử lý", "Processing factors")}
                  </legend>
                  <button
                    type="button"
                    onClick={() =>
                      setSteps((items) => [
                        ...items,
                        {
                          key: crypto.randomUUID(),
                          row: null,
                          process: "",
                          semantics: "STEP_CONCENTRATION",
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-1.5 text-xs font-semibold text-ink-primary transition-colors hover:bg-surface-raised dark:bg-surface-raised"
                  >
                    <Plus size={14} aria-hidden="true" />
                    <span>
                      {text("Thêm bước xử lý", "Add processing step")}
                    </span>
                  </button>
                </div>

                {steps.length === 0 && (
                  <p className="text-xs text-ink-tertiary">
                    {text(
                      'Chưa có bước xử lý nào. Nhấn "Thêm bước xử lý" để khai báo.',
                      'No processing steps yet. Click "Add processing step" to add one.',
                    )}
                  </p>
                )}

                {steps.map(({ key, row, process, semantics }, index) => (
                  <fieldset
                    key={key}
                    className="space-y-3 rounded-xl border border-ink-tertiary/20 bg-surface-base p-3.5 dark:bg-surface-raised"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-ink-tertiary/10 pb-2">
                      <legend className="text-xs font-semibold text-ink-primary">
                        {text("Bước xử lý", "Processing step")} {index + 1}
                      </legend>
                      <button
                        type="button"
                        onClick={() =>
                          setSteps((items) =>
                            items.filter((item) => item.key !== key),
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-accent-danger/30 bg-accent-danger/5 px-2.5 py-1 text-[11px] font-semibold text-accent-danger transition-colors hover:bg-accent-danger/10"
                      >
                        <Trash size={13} aria-hidden="true" />
                        <span>{text("Bỏ bước xử lý", "Remove step")}</span>
                      </button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className={labelClass}>
                        <span>
                          {text("Công đoạn", "Operation")}{" "}
                          <span className="text-accent-danger">*</span>
                        </span>
                        <select
                          name={`process-${key}`}
                          required
                          value={process}
                          onChange={(e) =>
                            setSteps((items) =>
                              items.map((item) =>
                                item.key === key
                                  ? { ...item, process: e.target.value }
                                  : item,
                              ),
                            )
                          }
                        >
                          <option value="" disabled>
                            —
                          </option>
                          {Object.keys(paths).map((value) => (
                            <option key={value}>{value}</option>
                          ))}
                        </select>
                      </label>
                      <label className={labelClass}>
                        <span>
                          {text("Đường xử lý", "Material path")}{" "}
                          <span className="text-accent-danger">*</span>
                        </span>
                        <select
                          key={process}
                          name={`path-${key}`}
                          required
                          defaultValue={
                            row && row.process === process
                              ? [
                                  row.inputStage,
                                  row.outputStage,
                                  row.outputFraction,
                                ].join(":")
                              : ""
                          }
                        >
                          <option value="" disabled>
                            —
                          </option>
                          {paths[process]?.map((path) => (
                            <option key={path.join(":")} value={path.join(":")}>
                              {path[0]} → {path[1]} · {path[2]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className={labelClass}>
                        <span>
                          {text("Điều kiện đã rà soát", "Reviewed conditions")}{" "}
                          <span className="text-accent-danger">*</span>
                        </span>
                        <input
                          name={`conditions-${key}`}
                          required
                          defaultValue={row?.conditions}
                        />
                      </label>
                      <label className={labelClass}>
                        <span>{text("Loại hệ số", "Factor semantics")}</span>
                        <select
                          name={`semantics-${key}`}
                          value={semantics}
                          onChange={(e) =>
                            setSteps((items) =>
                              items.map((item) =>
                                item.key === key
                                  ? { ...item, semantics: e.target.value }
                                  : item,
                              ),
                            )
                          }
                        >
                          <option>STEP_CONCENTRATION</option>
                          <option>CUMULATIVE_CONCENTRATION</option>
                        </select>
                      </label>
                      {semantics === "CUMULATIVE_CONCENTRATION" && (
                        <label className={labelClass}>
                          <span>
                            {text("Giai đoạn tham chiếu", "Anchor stage")}{" "}
                            <span className="text-accent-danger">*</span>
                          </span>
                          <select
                            name={`anchor-${key}`}
                            required
                            defaultValue={row?.anchorStage ?? ""}
                          >
                            <option value="" disabled>
                              —
                            </option>
                            {[...materials, "BAGGED_RICE"].map((value) => (
                              <option key={value}>{value}</option>
                            ))}
                          </select>
                        </label>
                      )}
                      <label className={labelClass}>
                        <span>
                          {text("Hệ số thấp nhất", "Lower factor")}{" "}
                          <span className="text-accent-danger">*</span>
                        </span>
                        <input
                          name={`lower-${key}`}
                          required
                          pattern={decimal}
                          inputMode="decimal"
                          defaultValue={row?.factorLower}
                          className="font-mono"
                        />
                      </label>
                      <label className={labelClass}>
                        <span>
                          {text("Hệ số cao nhất", "Upper factor")}{" "}
                          <span className="text-accent-danger">*</span>
                        </span>
                        <input
                          name={`upper-${key}`}
                          required
                          pattern={decimal}
                          inputMode="decimal"
                          defaultValue={row?.factorUpper}
                          className="font-mono"
                        />
                      </label>
                      <label className={`${checkboxLabelClass} sm:col-span-2`}>
                        <input
                          name={`homogeneous-${key}`}
                          type="checkbox"
                          defaultChecked={row?.homogeneousMixing}
                          className={checkboxClass}
                        />
                        <span>
                          {text(
                            "Đã rà soát điều kiện trộn đồng nhất",
                            "Homogeneous mixing reviewed",
                          )}
                        </span>
                      </label>
                    </div>
                  </fieldset>
                ))}
              </fieldset>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className={labelClass}>
                  <span>
                    {text("Tham chiếu chứng cứ", "Evidence reference")}{" "}
                    <span className="text-accent-danger">*</span>
                  </span>
                  <input
                    name="evidenceRef"
                    required
                    maxLength={4000}
                    defaultValue={source?.evidenceRef}
                  />
                </label>
                <label className={labelClass}>
                  <span>
                    {text("Người rà soát khoa học", "Scientific reviewer")}{" "}
                    <span className="text-accent-danger">*</span>
                  </span>
                  <input name="reviewedBy" required />
                </label>
                <label className={`${labelClass} sm:col-span-2`}>
                  <span>
                    {text("Phạm vi áp dụng", "Applicability statement")}{" "}
                    <span className="text-accent-danger">*</span>
                  </span>
                  <textarea
                    name="applicabilityStatement"
                    rows={2}
                    required
                    maxLength={4000}
                    defaultValue={source?.applicabilityStatement}
                    className={textareaClass}
                  />
                </label>
                <label className={labelClass}>
                  <span>
                    {text("Đơn vị duyệt", "Review authority")}{" "}
                    <span className="text-accent-danger">*</span>
                  </span>
                  <input name="reviewAuthority" required />
                </label>
                <label className={labelClass}>
                  <span>
                    {text("Rà soát lúc", "Reviewed at")}{" "}
                    <span className="text-accent-danger">*</span>
                  </span>
                  <input name="reviewedAt" type="datetime-local" required />
                </label>
              </div>

              <label
                className={`${checkboxLabelClass} rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-3 dark:bg-surface-overlay/20`}
              >
                <input
                  name="confirmed"
                  type="checkbox"
                  required
                  className={checkboxClass}
                />
                <span>
                  {text(
                    "Tôi xác nhận nồng độ theo mẫu nhận và hồ sơ đã được rà soát.",
                    "I confirm the as-received basis and completed scientific review.",
                  )}
                </span>
              </label>
            </fieldset>

            <Feedback error={publish.error} pending={publish.isPending} />
          </div>

          <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-ink-tertiary/15 bg-surface-raised/40 px-5 py-3.5 dark:bg-surface-overlay/20">
            <button
              type="button"
              disabled={publish.isPending}
              onClick={onClose}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-ink-tertiary/25 bg-surface-base px-4 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink-primary disabled:opacity-50 dark:bg-surface-raised"
            >
              {text("Đóng", "Close")}
            </button>
            <button
              type="submit"
              disabled={publish.isPending || !catalogs.data}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-accent-primary px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-primary-dim disabled:opacity-50 dark:text-ink-inverse"
            >
              {text("Công bố hồ sơ", "Publish profile")}
            </button>
          </footer>
        </form>
      </div>
    </Modal>
  );
}
