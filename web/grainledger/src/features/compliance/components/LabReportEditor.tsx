import { useId, useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Plus,
  TestTube,
  Trash,
  UploadSimple,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { ApiError } from "@/api/client";
import { catalogsEndpoints, type ActiveSubstanceDto } from "@/api/catalogs";
import {
  labReportEndpoints,
  type LabReportInput,
  type LabReportResponse,
  type LabResultInput,
  type LabResultSetInput,
} from "@/api/compliance";
import { collectPages } from "@/api/query";
import { residueEndpoints, type AnalyticalMethod } from "@/api/residue";
import { useCommand } from "@/shared/hooks/useCommand";
import { Modal } from "@/shared/ui/Modal";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { useAuthStore } from "@/app/store/authStore";
import { useLabSamples } from "../hooks/useLabSamples";
import { labCsvHeaders, parseLabCsv } from "../model/labCsv";

const kinds = ["PARTIAL", "FINAL", "SUPPLEMENTARY", "AMENDMENT", "RETEST"];
const resultKinds = [
  "NUMERIC",
  "BELOW_LIMIT",
  "NOT_DETECTED",
  "QUALITATIVE",
  "OTHER",
];
const newResult = (defaultMethod?: string | null) => ({
  key: crypto.randomUUID(),
  testLabel: "",
  originalResultText: "",
  resultKind: "",
  substanceId: null,
  method: defaultMethod ?? null,
});
const newSection = () => ({
  entityId: crypto.randomUUID(),
  sampleId: null,
  laboratorySampleReference: null,
  statedSampleCode: null,
  statedSealCode: null,
  sectionReference: null,
  results: [newResult()],
});
type Result = LabResultInput & { key: string };
type Section = Omit<LabResultSetInput, "results"> & { results: Result[] };

export function LabReportEditor({
  report,
  onClose,
  onSaved,
}: {
  report: LabReportResponse | null;
  onClose: () => void;
  onSaved: (report: LabReportResponse) => void;
}) {
  const { t } = useTranslation();
  const text = useWorkflowText();
  const companyId = useAuthStore((state) => state.user?.organizationId);
  const samples = useLabSamples(report?.companyId ?? companyId);
  const uid = useId();
  const [entityId] = useState(() => report?.id ?? crypto.randomUUID());
  const [kind, setKind] = useState(report?.reportKind ?? "");
  const [relatedReportId, setRelatedReportId] = useState(
    report?.relatedReportId ?? "",
  );
  const [relatedReportSearch, setRelatedReportSearch] = useState("");
  const [sectionDefaultMethods, setSectionDefaultMethods] = useState<
    Record<string, string>
  >({});
  const [sections, setSections] = useState<Section[]>(
    () =>
      report?.resultSets.map(
        ({
          id,
          sampleId,
          laboratorySampleReference,
          statedSampleCode,
          statedSealCode,
          sectionReference,
          results,
        }) => ({
          entityId: id,
          sampleId,
          laboratorySampleReference,
          statedSampleCode,
          statedSealCode,
          sectionReference,
          results: results.map(({ id: resultId, ...row }) => ({
            ...row,
            key: resultId,
          })),
        }),
      ) ?? [newSection()],
  );
  const [csvInputs, setCsvInputs] = useState<Record<string, string>>({});
  const [validation, setValidation] = useState<unknown>(null);
  const [reading, setReading] = useState(false);

  const reportsQuery = useQuery({
    queryKey: ["lab-report-related-options", report?.companyId ?? companyId],
    queryFn: () => collectPages((p) => labReportEndpoints.getLabReports(p)),
    retry: false,
  });

  const methodsQuery = useQuery({
    queryKey: ["analytical-methods", "activeOnly"],
    queryFn: () => residueEndpoints.getAnalyticalMethods({ activeOnly: true }),
    retry: false,
    staleTime: 60_000,
  });

  const substancesQuery = useQuery({
    queryKey: ["lab-report-substances"],
    queryFn: () => collectPages(catalogsEndpoints.getActiveSubstances),
    retry: false,
    staleTime: 5 * 60_000,
  });

  const activeMethods: AnalyticalMethod[] = useMemo(
    () =>
      (methodsQuery.data?.items ?? []).filter((m) => m.isActive !== false),
    [methodsQuery.data?.items],
  );
  const activeMethodLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of activeMethods) {
      map.set(m.code.trim().toUpperCase(), m.code);
    }
    return map;
  }, [activeMethods]);
  const activeMethodCodes = useMemo(
    () => activeMethods.map((m) => m.code),
    [activeMethods],
  );
  const methodsLoaded = methodsQuery.isSuccess;

  const invalidMethodEntries = useMemo(() => {
    if (!methodsLoaded) return [];
    const list: Array<{ sectionIndex: number; rowIndex: number; method: string }> =
      [];
    sections.forEach((section, sectionIndex) => {
      section.results.forEach((row, rowIndex) => {
        const raw = row.method?.trim();
        if (raw && !activeMethodLookup.has(raw.toUpperCase())) {
          list.push({ sectionIndex, rowIndex, method: raw });
        }
      });
    });
    return list;
  }, [activeMethodLookup, methodsLoaded, sections]);

  const availableRelatedReports = useMemo(() => {
    const q = relatedReportSearch.trim().toLowerCase();
    return (reportsQuery.data ?? []).filter((item) => {
      if (item.id === report?.id) return false;
      if (!q) return true;
      return `${item.reportNumber} ${item.laboratoryName} ${item.reportKind} ${item.id}`
        .toLowerCase()
        .includes(q);
    });
  }, [relatedReportSearch, report?.id, reportsQuery.data]);

  const action = useCommand<{ capturedAt: string; payload: LabReportInput }>(
    async (clientOperationId, input) => {
      const request = {
        ...input,
        clientOperationId,
        deviceId: "grainledger-web",
        payloadSchemaVersion: 1,
      };
      const saved = await (report
        ? labReportEndpoints.updateLabReport(report.id, request)
        : labReportEndpoints.createLabReport(request));
      onSaved(saved);
    },
    () => {},
  );

  const serverFieldErrors = useMemo(() => {
    if (
      action.error instanceof ApiError &&
      action.error.problem?.errors &&
      typeof action.error.problem.errors === "object"
    ) {
      return action.error.problem.errors;
    }
    return {} as Record<string, string[]>;
  }, [action.error]);

  const uncertain =
    action.error instanceof ApiError &&
    (action.error.status === 0 ||
      action.error.status === 408 ||
      action.error.status >= 500);
  const title = t(report ? "workflows.lab.edit" : "workflows.lab.create");
  const linked = ["SUPPLEMENTARY", "AMENDMENT", "RETEST"].includes(kind);
  const blocked = action.isPending || reading || uncertain;
  const receipt = localDateTime(report?.receivedAt ?? new Date().toISOString());
  const patchSection = (id: string, change: Partial<Section>) =>
    setSections((previous) =>
      previous.map((section) =>
        section.entityId === id ? { ...section, ...change } : section,
      ),
    );

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked) return;
    if (invalidMethodEntries.length > 0) {
      const first = invalidMethodEntries[0];
      setValidation(
        new Error(
          text(
            `Phần ${first.sectionIndex + 1}, dòng ${first.rowIndex + 1}: phương pháp "${first.method}" không nằm trong danh mục đang hoạt động. Vui lòng chọn phương pháp hợp lệ hoặc xóa trống trước khi lưu.`,
            `Section ${first.sectionIndex + 1}, row ${first.rowIndex + 1}: method "${first.method}" is inactive or unrecognized. Replace or clear it before saving.`,
          ),
        ),
      );
      return;
    }
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "").trim();
    const file = form.get("file");
    const attachment = file instanceof File && file.size ? file : null;
    if (
      (!report && !attachment) ||
      (attachment && attachment.size > 10 * 1024 * 1024)
    ) {
      setValidation(new Error(t("workflows.lab.fileSize")));
      return;
    }
    if (
      !value("laboratoryName") ||
      !value("reportNumber") ||
      sections.some((section) =>
        section.results.some(
          (result) =>
            !result.testLabel?.trim() || !result.originalResultText?.trim(),
        ),
      )
    ) {
      setValidation(new Error(t("workflows.lab.required")));
      return;
    }
    setReading(true);
    setValidation(null);
    try {
      const enteredReceipt = new Date(value("receivedAt"));
      const receivedAt =
        report && enteredReceipt.getTime() === Date.parse(receipt)
          ? report.receivedAt
          : enteredReceipt.toISOString();
      const capturedAt = new Date().toISOString();
      if (Date.parse(receivedAt) > Date.parse(capturedAt)) {
        setValidation(new Error(t("workflows.lab.receiptInvalid")));
        return;
      }
      action.submit({
        capturedAt,
        payload: {
          entityId,
          laboratoryName: value("laboratoryName"),
          reportNumber: value("reportNumber"),
          issuedOn: value("issuedOn"),
          receivedAt,
          reportKind: kind,
          relatedReportId: value("relatedReportId") || null,
          relationshipReason: value("relationshipReason") || null,
          laboratoryConclusion: value("laboratoryConclusion") || null,
          statedStandard: value("statedStandard") || null,
          companyOnlyConfirmed: form.has("companyOnly"),
          fileName: attachment?.name ?? null,
          contentType: attachment
            ? attachment.type || "application/octet-stream"
            : null,
          contentBase64: attachment ? await encodeFile(attachment) : null,
          resultSets: sections.map((section) => ({
            ...section,
            results: section.results.map((row) => {
              const rawMethod = row.method?.trim();
              const canonicalMethod = rawMethod
                ? (activeMethodLookup.get(rawMethod.toUpperCase()) ?? rawMethod)
                : null;
              return {
                testLabel: row.testLabel,
                substanceId: row.substanceId,
                originalResultText: row.originalResultText,
                resultKind: row.resultKind,
                numericValue: row.numericValue,
                unit: row.unit,
                lod: row.lod,
                loq: row.loq,
                method: canonicalMethod,
                uncertainty: row.uncertainty,
                reference: row.reference,
              };
            }),
          })),
        },
      });
    } catch (error) {
      setValidation(error);
    } finally {
      setReading(false);
    }
  }

  const labelClass =
    "flex min-w-0 flex-col gap-1.5 text-xs font-semibold text-ink-secondary";
  const fileInputClass =
    "w-full cursor-pointer rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-1.5 text-xs text-ink-secondary file:mr-3 file:rounded-md file:border-0 file:bg-accent-primary/10 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-accent-primary hover:file:bg-accent-primary/20 dark:bg-surface-raised";
  const textareaClass =
    "min-w-0 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 font-mono text-xs text-ink-primary dark:bg-surface-raised";
  const subtitle = report
    ? `${report.reportNumber} · ${report.laboratoryName}`
    : text(
        "Khai báo thông tin chứng thư gốc, phần mẫu và các chỉ tiêu phân tích.",
        "Record original laboratory report metadata, sample sections, and analytical results.",
      );

  const serverFieldErrorList = Object.entries(serverFieldErrors).flatMap(
    ([fieldKey, messages]) => messages.map((msg) => ({ fieldKey, msg })),
  );

  return (
    <Modal
      isOpen
      ariaLabelledBy={`${uid}-title`}
      onClose={() => {
        if (!reading && !action.isPending) onClose();
      }}
      closeOnBackdrop={false}
      className="max-w-4xl rounded-2xl shadow-xl"
    >
      <div className="gl-workflow flex max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-ink-tertiary/20 bg-surface-base text-ink-primary dark:bg-surface-raised">
        <header className="flex items-center gap-3 border-b border-ink-tertiary/15 bg-surface-raised/60 px-5 py-4 dark:bg-surface-overlay/30">
          <span aria-hidden="true" className="record-icon-tile">
            <TestTube size={20} weight="duotone" />
          </span>
          <div className="min-w-0 flex-1">
            <h2
              id={`${uid}-title`}
              className="font-display text-lg font-bold text-ink-primary sm:text-xl"
            >
              {title}
            </h2>
            <p className="mt-0.5 truncate text-xs font-medium text-ink-secondary">
              {subtitle}
            </p>
          </div>
          <button
            type="button"
            aria-label={text("Đóng", "Close")}
            disabled={reading || action.isPending}
            onClick={onClose}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-ink-tertiary/20 bg-surface-base text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink-primary disabled:opacity-50 dark:bg-surface-raised"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <form
          method="post"
          aria-labelledby={`${uid}-title`}
          onSubmit={save}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            {methodsQuery.isError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-50/70 p-3 text-xs text-ink-primary dark:bg-amber-950/30"
              >
                <WarningCircle
                  size={16}
                  weight="fill"
                  className="mt-0.5 shrink-0 text-amber-600"
                  aria-hidden="true"
                />
                <span>
                  {text(
                    "Không tải được danh mục phương pháp phân tích đang hoạt động. Máy chủ sẽ kiểm tra mã phương pháp khi lưu.",
                    "Could not load active analytical methods. The server will still validate method codes on save.",
                  )}
                </span>
              </div>
            )}

            <fieldset
              disabled={blocked}
              className="grid gap-3.5 sm:grid-cols-2"
            >
              <legend className="sr-only">{title}</legend>
              {(
                [
                  "laboratoryName",
                  "reportNumber",
                  "issuedOn",
                  "receivedAt",
                ] as const
              ).map((key) => (
                <div key={key} className={labelClass}>
                  <span>
                    <label htmlFor={`${uid}-${key}`}>
                      {t(`workflows.lab.${key}`)}
                    </label>{" "}
                    <span aria-hidden="true" className="text-accent-danger">
                      *
                    </span>
                  </span>
                  <input
                    id={`${uid}-${key}`}
                    name={key}
                    type={
                      key === "issuedOn"
                        ? "date"
                        : key === "receivedAt"
                          ? "datetime-local"
                          : "text"
                    }
                    step={key === "receivedAt" ? 1 : undefined}
                    maxLength={200}
                    required
                    defaultValue={
                      key === "receivedAt" ? receipt : report?.[key]
                    }
                    className={key === "reportNumber" ? "font-mono" : undefined}
                  />
                </div>
              ))}
              <div className={labelClass}>
                <span>
                  <label htmlFor={`${uid}-kind`}>
                    {t("workflows.lab.kind")}
                  </label>{" "}
                  <span aria-hidden="true" className="text-accent-danger">
                    *
                  </span>
                </span>
                <select
                  id={`${uid}-kind`}
                  value={kind}
                  onChange={(event) => setKind(event.target.value)}
                  required
                >
                  <option value="">{t("workflows.choose")}</option>
                  {kinds.map((value) => (
                    <option key={value} value={value}>
                      {t(`workflows.lab.values.${value}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div className={labelClass}>
                <span>
                  <label htmlFor={`${uid}-file`}>
                    {t("workflows.lab.original")}
                  </label>
                  {!report && (
                    <>
                      {" "}
                      <span aria-hidden="true" className="text-accent-danger">
                        *
                      </span>
                    </>
                  )}
                </span>
                <input
                  id={`${uid}-file`}
                  name="file"
                  type="file"
                  required={!report}
                  className={fileInputClass}
                />
                {report?.fileName && (
                  <span className="break-all text-[11px] font-normal text-ink-tertiary">
                    {t("workflows.lab.retained", { file: report.fileName })}
                  </span>
                )}
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor={`${uid}-related-search`}
                  className="block text-xs font-semibold text-ink-secondary"
                >
                  {t("workflows.lab.relatedReportId")}
                  {linked && (
                    <>
                      {" "}
                      <span className="text-accent-danger">*</span>
                    </>
                  )}
                </label>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <input
                    id={`${uid}-related-search`}
                    type="search"
                    value={relatedReportSearch}
                    onChange={(event) =>
                      setRelatedReportSearch(event.target.value)
                    }
                    placeholder={text(
                      "Tìm mã báo cáo, phòng lab...",
                      "Search report number or lab...",
                    )}
                  />
                  <select
                    id={`${uid}-related`}
                    name="relatedReportId"
                    required={linked}
                    value={relatedReportId}
                    onChange={(event) => setRelatedReportId(event.target.value)}
                  >
                    <option value="">
                      {text("-- Không liên kết báo cáo --", "-- None --")}
                    </option>
                    {relatedReportId &&
                      !availableRelatedReports.some(
                        (item) => item.id === relatedReportId,
                      ) && (
                        <option value={relatedReportId}>
                          {relatedReportId}
                        </option>
                      )}
                    {availableRelatedReports.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.reportNumber} · {item.laboratoryName} (
                        {item.reportKind})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <label htmlFor={`${uid}-relationship`} className={labelClass}>
                <span>
                  {t("workflows.lab.relationshipReason")}
                  {linked && (
                    <>
                      {" "}
                      <span className="text-accent-danger">*</span>
                    </>
                  )}
                </span>
                <input
                  id={`${uid}-relationship`}
                  name="relationshipReason"
                  required={linked}
                  defaultValue={report?.relationshipReason ?? ""}
                />
              </label>
              {(["laboratoryConclusion", "statedStandard"] as const).map(
                (key) => (
                  <label
                    key={key}
                    htmlFor={`${uid}-${key}`}
                    className={labelClass}
                  >
                    <span>{t(`workflows.lab.${key}`)}</span>
                    <input
                      id={`${uid}-${key}`}
                      name={key}
                      defaultValue={report?.[key] ?? ""}
                    />
                  </label>
                ),
              )}
              <label
                htmlFor={`${uid}-scope`}
                className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-3 text-xs font-medium text-ink-primary dark:bg-surface-overlay/20 sm:col-span-2"
              >
                <input
                  id={`${uid}-scope`}
                  name="companyOnly"
                  type="checkbox"
                  required
                  className="h-4 w-4 shrink-0 rounded border-ink-tertiary/30 accent-accent-primary"
                />
                <span>{t("workflows.lab.companyOnly")}</span>
              </label>
            </fieldset>

            <fieldset
              disabled={blocked}
              className="space-y-4 rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-4 dark:bg-surface-overlay/20"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <legend className="text-xs font-bold uppercase tracking-wider text-ink-primary">
                  {t("workflows.lab.sections")}
                </legend>
                <button
                  type="button"
                  onClick={() => setSections([...sections, newSection()])}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-1.5 text-xs font-semibold text-ink-primary transition-colors hover:bg-surface-raised dark:bg-surface-raised"
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>{t("workflows.lab.addSection")}</span>
                </button>
              </div>

              {sections.map((section, index) => {
                const defaultMethod =
                  sectionDefaultMethods[section.entityId] ?? "";
                return (
                  <fieldset
                    key={section.entityId}
                    className="space-y-3.5 rounded-xl border border-ink-tertiary/20 bg-surface-base p-4 dark:bg-surface-raised"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-tertiary/15 pb-2.5">
                      <legend className="font-display text-sm font-bold text-ink-primary">
                        {t("workflows.lab.section", { number: index + 1 })}
                      </legend>
                      <button
                        type="button"
                        disabled={sections.length === 1}
                        onClick={() =>
                          setSections(
                            sections.filter(
                              (item) => item.entityId !== section.entityId,
                            ),
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-accent-danger/30 bg-accent-danger/5 px-2.5 py-1 text-[11px] font-semibold text-accent-danger transition-colors hover:bg-accent-danger/10 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Trash size={13} aria-hidden="true" />
                        <span>{t("workflows.lab.removeSection")}</span>
                      </button>
                    </div>

                    {/* Section default controlled analytical method */}
                    <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-ink-tertiary/15 bg-surface-raised/35 p-3 dark:bg-surface-overlay/20">
                      <label
                        htmlFor={`${section.entityId}-default-method`}
                        className="flex min-w-[220px] flex-1 flex-col gap-1 text-xs font-semibold text-ink-secondary"
                      >
                        <span>
                          {text(
                            "Phương pháp phân tích mặc định cho phần mẫu",
                            "Section default analytical method",
                          )}
                        </span>
                        <select
                          id={`${section.entityId}-default-method`}
                          value={defaultMethod}
                          onChange={(e) =>
                            setSectionDefaultMethods((prev) => ({
                              ...prev,
                              [section.entityId]: e.target.value,
                            }))
                          }
                        >
                          <option value="">
                            {text("-- Chọn mặc định --", "-- None --")}
                          </option>
                          {activeMethods.map((m) => (
                            <option key={m.id} value={m.code}>
                              {m.code} · {m.displayName}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        disabled={!defaultMethod}
                        onClick={() =>
                          patchSection(section.entityId, {
                            results: section.results.map((r) => ({
                              ...r,
                              method: defaultMethod,
                            })),
                          })
                        }
                        className="inline-flex h-9 items-center rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 text-xs font-semibold text-ink-primary transition-colors hover:bg-surface-raised disabled:opacity-40 dark:bg-surface-raised"
                      >
                        {text(
                          "Áp dụng cho mọi dòng trong phần này",
                          "Apply to all rows in section",
                        )}
                      </button>
                    </div>

                    <details
                      open={index === 0 || undefined}
                      className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-3 dark:bg-surface-overlay/20"
                    >
                      <summary className="cursor-pointer text-xs font-semibold text-ink-primary">
                        {t("workflows.lab.sampleFields")}
                      </summary>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <label
                          htmlFor={`${section.entityId}-sample`}
                          className={labelClass}
                        >
                          <span>{t("workflows.lab.sampleId")}</span>
                          <select
                            id={`${section.entityId}-sample`}
                            value={section.sampleId ?? ""}
                            disabled={samples.isPending}
                            onChange={(event) =>
                              patchSection(section.entityId, {
                                sampleId: event.target.value || null,
                              })
                            }
                          >
                            <option value="">{t("workflows.none")}</option>
                            {section.sampleId &&
                              !samples.data?.some(
                                (sample) => sample.id === section.sampleId,
                              ) && (
                                <option value={section.sampleId}>
                                  {section.sampleId}
                                </option>
                              )}
                            {samples.data?.map((sample) => (
                              <option key={sample.id} value={sample.id}>
                                {sample.code} · {sample.sealCode}
                              </option>
                            ))}
                          </select>
                        </label>
                        {(
                          [
                            "laboratorySampleReference",
                            "statedSampleCode",
                            "statedSealCode",
                            "sectionReference",
                          ] as const
                        ).map((key) => (
                          <label
                            key={key}
                            htmlFor={`${section.entityId}-${key}`}
                            className={labelClass}
                          >
                            <span>{t(`workflows.lab.${key}`)}</span>
                            <input
                              id={`${section.entityId}-${key}`}
                              value={section[key] ?? ""}
                              onChange={(event) =>
                                patchSection(section.entityId, {
                                  [key]: event.target.value || null,
                                })
                              }
                            />
                          </label>
                        ))}
                      </div>
                      <Feedback
                        error={samples.error}
                        pending={samples.isPending}
                      />
                    </details>

                    <details className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-3 text-xs dark:bg-surface-overlay/20">
                      <summary className="flex cursor-pointer items-center gap-1.5 font-semibold text-ink-primary">
                        <UploadSimple
                          size={14}
                          aria-hidden="true"
                          className="text-accent-primary"
                        />
                        <span>
                          {text(
                            "Nhập CSV / dán TSV chỉ tiêu phân tích",
                            "Import CSV / paste TSV results",
                          )}
                        </span>
                      </summary>
                      <div className="mt-3 space-y-2.5">
                        <p className="text-[11px] text-ink-secondary">
                          {text("Cột hỗ trợ", "Expected columns")}:{" "}
                          <code className="rounded bg-surface-overlay/60 px-1.5 py-0.5 font-mono text-xs text-ink-primary">
                            {labCsvHeaders.join(", ")}
                          </code>
                        </p>
                        <input
                          type="file"
                          accept=".csv,.tsv,.txt"
                          aria-label={text(
                            "Chọn tệp CSV hoặc TSV",
                            "Choose CSV or TSV file",
                          )}
                          className={fileInputClass}
                          onChange={async (event) => {
                            const file = event.target.files?.[0];
                            if (!file) return;
                            const content = await file.text();
                            setCsvInputs((prev) => ({
                              ...prev,
                              [section.entityId]: content,
                            }));
                          }}
                        />
                        <textarea
                          rows={4}
                          value={csvInputs[section.entityId] ?? ""}
                          onChange={(event) =>
                            setCsvInputs((prev) => ({
                              ...prev,
                              [section.entityId]: event.target.value,
                            }))
                          }
                          placeholder={`testLabel,originalResultText,resultKind,numericValue,unit,lod,loq,method\nChlorpyrifos,0.008 mg/kg,NUMERIC,0.008,mg/kg,0.002,0.005,LC-MS/MS`}
                          className={textareaClass}
                        />
                        {(() => {
                          const raw = csvInputs[section.entityId] ?? "";
                          if (!raw.trim()) return null;
                          const preview = parseLabCsv(
                            raw,
                            methodsLoaded ? { activeMethodCodes } : undefined,
                          );
                          return (
                            <div className="space-y-2">
                              {preview.errors.length > 0 && (
                                <ul className="list-inside list-disc rounded-lg border border-functional-rejected-border/40 bg-functional-rejected-bg p-2.5 text-accent-danger">
                                  {preview.errors.map((errMsg, idx) => (
                                    <li key={idx}>{errMsg}</li>
                                  ))}
                                </ul>
                              )}
                              {preview.rows.length > 0 && (
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-semibold text-accent-primary">
                                    {text(
                                      `Xem trước: ${preview.rows.length} dòng đã phân tích`,
                                      `Preview: ${preview.rows.length} parsed row(s)`,
                                    )}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={preview.errors.length > 0}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent-primary px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-accent-primary-dim disabled:opacity-50 dark:text-ink-inverse"
                                    onClick={() => {
                                      const parsedResults: Result[] =
                                        preview.rows.map((row) => ({
                                          key: crypto.randomUUID(),
                                          testLabel: row.testLabel,
                                          substanceId: row.substanceId ?? null,
                                          originalResultText:
                                            row.originalResultText,
                                          resultKind: row.resultKind,
                                          numericValue: row.numericValue ?? null,
                                          unit: row.unit ?? null,
                                          lod: row.lod ?? null,
                                          loq: row.loq ?? null,
                                          method:
                                            row.method ??
                                            (defaultMethod || null),
                                          uncertainty: row.uncertainty ?? null,
                                          reference: row.reference ?? null,
                                        }));
                                      const keepExisting =
                                        section.results.filter(
                                          (r) =>
                                            (r.testLabel ?? "").trim() ||
                                            (r.originalResultText ?? "").trim(),
                                        );
                                      patchSection(section.entityId, {
                                        results: [
                                          ...keepExisting,
                                          ...parsedResults,
                                        ],
                                      });
                                      setCsvInputs((prev) => ({
                                        ...prev,
                                        [section.entityId]: "",
                                      }));
                                    }}
                                  >
                                    {text(
                                      "Áp dụng vào phần mẫu",
                                      "Append rows to section",
                                    )}
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    </details>

                    <div className="space-y-3">
                      {section.results.map((result, rowIndex) => (
                        <ResultEditor
                          key={result.key}
                          row={result}
                          index={rowIndex}
                          sectionIndex={index}
                          removable={section.results.length > 1}
                          activeMethods={activeMethods}
                          methodsLoaded={methodsLoaded}
                          activeMethodLookup={activeMethodLookup}
                          substances={substancesQuery.data ?? []}
                          serverMethodError={
                            serverFieldErrors[
                              `payload.resultSets[${index}].results[${rowIndex}].method`
                            ]?.join(" · ") ?? null
                          }
                          change={(updated) =>
                            patchSection(section.entityId, {
                              results: section.results.map((item) =>
                                item.key === result.key ? updated : item,
                              ),
                            })
                          }
                          remove={() =>
                            patchSection(section.entityId, {
                              results: section.results.filter(
                                (item) => item.key !== result.key,
                              ),
                            })
                          }
                        />
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          patchSection(section.entityId, {
                            results: [
                              ...section.results,
                              newResult(defaultMethod || null),
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-1.5 text-xs font-semibold text-ink-primary transition-colors hover:bg-surface-raised dark:bg-surface-raised"
                      >
                        <Plus size={14} aria-hidden="true" />
                        <span>{t("workflows.lab.addResult")}</span>
                      </button>
                    </div>
                  </fieldset>
                );
              })}
            </fieldset>

            {invalidMethodEntries.length > 0 && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-functional-rejected-border bg-functional-rejected-bg p-3 text-xs text-accent-danger"
              >
                <WarningCircle
                  size={16}
                  weight="fill"
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {text(
                    `Có ${invalidMethodEntries.length} dòng đang dùng phương pháp phân tích không hoạt động hoặc không có trong danh mục. Vui lòng thay thế hoặc xóa trống trước khi lưu.`,
                    `${invalidMethodEntries.length} result row(s) reference an inactive or unrecognized analytical method. Replace or clear them before saving.`,
                  )}
                </span>
              </div>
            )}

            {serverFieldErrorList.length > 0 && (
              <ul
                role="alert"
                className="list-disc space-y-1 rounded-xl border border-functional-rejected-border bg-functional-rejected-bg p-3 ps-7 text-xs text-accent-danger"
              >
                {serverFieldErrorList.map(({ fieldKey, msg }, idx) => (
                  <li key={`${fieldKey}-${idx}`}>
                    <code className="font-mono font-semibold">{fieldKey}</code>:{" "}
                    {msg}
                  </li>
                ))}
              </ul>
            )}

            <Feedback
              error={validation ?? action.error}
              pending={reading || action.isPending}
            />
          </div>

          <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-ink-tertiary/15 bg-surface-raised/40 px-5 py-3.5 dark:bg-surface-overlay/20">
            <button
              type="button"
              disabled={reading || action.isPending}
              onClick={onClose}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-ink-tertiary/25 bg-surface-base px-4 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink-primary disabled:opacity-50 dark:bg-surface-raised"
            >
              {t("field.seasons.cancel")}
            </button>
            {uncertain ? (
              <button
                type="button"
                onClick={() => {
                  if (action.variables) action.submit(action.variables);
                }}
                className="inline-flex h-10 items-center justify-center rounded-lg bg-accent-primary px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-primary-dim dark:text-ink-inverse"
              >
                {t("field.seasons.retry")}
              </button>
            ) : (
              <button
                type="submit"
                disabled={blocked || invalidMethodEntries.length > 0}
                className="inline-flex h-10 items-center justify-center rounded-lg bg-accent-primary px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-primary-dim disabled:opacity-50 dark:text-ink-inverse"
              >
                {t("workflows.lab.saveDraft")}
              </button>
            )}
          </footer>
        </form>
      </div>
    </Modal>
  );
}

function ResultEditor({
  row,
  index,
  sectionIndex,
  removable,
  activeMethods,
  methodsLoaded,
  activeMethodLookup,
  substances,
  serverMethodError,
  change,
  remove,
}: {
  row: Result;
  index: number;
  sectionIndex: number;
  removable: boolean;
  activeMethods: AnalyticalMethod[];
  methodsLoaded: boolean;
  activeMethodLookup: Map<string, string>;
  substances: ActiveSubstanceDto[];
  serverMethodError: string | null;
  change: (row: Result) => void;
  remove: () => void;
}) {
  const { t } = useTranslation();
  const text = useWorkflowText();
  const [substanceSearch, setSubstanceSearch] = useState("");
  const numeric =
    row.resultKind === "NUMERIC" || row.resultKind === "BELOW_LIMIT";
  const labelClass =
    "flex min-w-0 flex-col gap-1.5 text-xs font-semibold text-ink-secondary";

  const rawMethod = row.method?.trim() ?? "";
  const canonicalMethod = rawMethod
    ? activeMethodLookup.get(rawMethod.toUpperCase())
    : undefined;
  const methodInvalid = Boolean(methodsLoaded && rawMethod && !canonicalMethod);
  const selectMethodValue = canonicalMethod ?? rawMethod;

  const filteredSubstances = useMemo(() => {
    const q = substanceSearch.trim().toLowerCase();
    return substances.filter(
      (s) =>
        s.id === row.substanceId ||
        !q ||
        `${s.code} ${s.name}`.toLowerCase().includes(q),
    );
  }, [row.substanceId, substanceSearch, substances]);

  const matchedSubstance = substances.find((s) => s.id === row.substanceId);

  return (
    <fieldset className="space-y-3 rounded-xl border border-ink-tertiary/15 bg-surface-raised/50 p-3.5 dark:bg-surface-overlay/25">
      <div className="flex items-center justify-between gap-2 border-b border-ink-tertiary/10 pb-2">
        <legend className="text-xs font-semibold text-ink-primary">
          {t("workflows.lab.row", { number: index + 1 })}
        </legend>
        <button
          type="button"
          disabled={!removable}
          onClick={remove}
          className="inline-flex items-center gap-1 rounded-lg border border-accent-danger/30 bg-accent-danger/5 px-2.5 py-1 text-[11px] font-semibold text-accent-danger transition-colors hover:bg-accent-danger/10 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash size={12} aria-hidden="true" />
          <span>{t("workflows.remove")}</span>
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {(["testLabel", "originalResultText"] as const).map((key) => (
          <label key={key} htmlFor={`${row.key}-${key}`} className={labelClass}>
            <span>
              {t(`workflows.lab.${key}`)}{" "}
              <span className="text-accent-danger">*</span>
            </span>
            <input
              id={`${row.key}-${key}`}
              required
              value={row[key] ?? ""}
              onChange={(event) =>
                change({ ...row, [key]: event.target.value })
              }
            />
          </label>
        ))}
        <label htmlFor={`${row.key}-kind`} className={labelClass}>
          <span>
            {t("workflows.lab.resultKind")}{" "}
            <span className="text-accent-danger">*</span>
          </span>
          <select
            id={`${row.key}-kind`}
            value={row.resultKind ?? ""}
            required
            onChange={(event) =>
              change({ ...row, resultKind: event.target.value })
            }
          >
            <option value="">{t("workflows.choose")}</option>
            {resultKinds.map((kind) => (
              <option key={kind} value={kind}>
                {t(`workflows.lab.values.${kind}`)}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor={`${row.key}-numeric`} className={labelClass}>
          <span>
            {t("workflows.lab.numericValue")}
            {numeric && (
              <>
                {" "}
                <span className="text-accent-danger">*</span>
              </>
            )}
          </span>
          <input
            id={`${row.key}-numeric`}
            inputMode="decimal"
            required={numeric}
            value={row.numericValue ?? ""}
            onChange={(event) =>
              change({ ...row, numericValue: event.target.value || null })
            }
            className="font-mono"
          />
        </label>
      </div>
      <details
        open={methodInvalid || Boolean(serverMethodError) || undefined}
        className="rounded-lg border border-ink-tertiary/15 bg-surface-base/70 p-2.5 dark:bg-surface-raised/60"
      >
        <summary className="cursor-pointer text-xs font-semibold text-ink-secondary">
          {t("workflows.lab.resultDetails")}
          {methodInvalid && (
            <span className="ml-2 text-accent-danger">
              · {text("Phương pháp cần thay thế", "Method requires update")}
            </span>
          )}
        </summary>
        <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
          {/* Controlled searchable catalog substance selector (separate from printed testLabel) */}
          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor={`${row.key}-substanceId`} className={labelClass}>
              <span>{t("workflows.lab.substanceId")}</span>
            </label>
            <div className="grid gap-1.5 sm:grid-cols-2">
              <input
                type="search"
                aria-label={text(
                  `Tìm hoạt chất danh mục cho phần ${sectionIndex + 1} dòng ${index + 1}`,
                  `Search catalog substance for section ${sectionIndex + 1} row ${index + 1}`,
                )}
                placeholder={text(
                  "Tìm mã hoặc tên hoạt chất...",
                  "Search substance code or name...",
                )}
                value={substanceSearch}
                onChange={(e) => setSubstanceSearch(e.target.value)}
              />
              <select
                id={`${row.key}-substanceId`}
                value={row.substanceId ?? ""}
                onChange={(event) =>
                  change({ ...row, substanceId: event.target.value || null })
                }
              >
                <option value="">
                  {text("-- Chưa ánh xạ hoạt chất --", "-- Unmapped --")}
                </option>
                {row.substanceId && !matchedSubstance && (
                  <option value={row.substanceId}>{row.substanceId}</option>
                )}
                {filteredSubstances.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Controlled Analytical Method selector */}
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor={`${row.key}-method`} className={labelClass}>
              <span>{t("workflows.lab.method")}</span>
              <select
                id={`${row.key}-method`}
                value={selectMethodValue}
                aria-invalid={methodInvalid || Boolean(serverMethodError) || undefined}
                aria-describedby={
                  methodInvalid || serverMethodError
                    ? `${row.key}-method-error`
                    : undefined
                }
                onChange={(event) =>
                  change({ ...row, method: event.target.value || null })
                }
              >
                <option value="">
                  {text("-- Không ghi / Xóa trống --", "-- None / Clear --")}
                </option>
                {rawMethod && !canonicalMethod && (
                  <option value={rawMethod}>
                    {methodInvalid
                      ? text(
                          `${rawMethod} (không hoạt động / không hợp lệ)`,
                          `${rawMethod} (inactive / unknown)`,
                        )
                      : rawMethod}
                  </option>
                )}
                {activeMethods.map((m) => (
                  <option key={m.id} value={m.code}>
                    {m.code} · {m.displayName}
                  </option>
                ))}
              </select>
            </label>
            {(methodInvalid || serverMethodError) && (
              <div
                id={`${row.key}-method-error`}
                className="space-y-0.5 text-[11px] font-normal text-accent-danger"
              >
                {methodInvalid && (
                  <p>
                    {text(
                      `Giá trị hiện tại "${rawMethod}" không còn hoạt động trong danh mục. Vui lòng chọn phương pháp khác hoặc xóa trống.`,
                      `Current value "${rawMethod}" is inactive or unrecognized. Replace or clear it before saving.`,
                    )}
                  </p>
                )}
                {serverMethodError && <p>{serverMethodError}</p>}
              </div>
            )}
          </div>

          {(["unit", "lod", "loq", "uncertainty", "reference"] as const).map(
            (key) => (
              <label
                key={key}
                htmlFor={`${row.key}-${key}`}
                className={labelClass}
              >
                <span>{t(`workflows.lab.${key}`)}</span>
                <input
                  id={`${row.key}-${key}`}
                  value={row[key] ?? ""}
                  onChange={(event) =>
                    change({ ...row, [key]: event.target.value || null })
                  }
                  className={
                    key === "lod" || key === "loq" || key === "uncertainty"
                      ? "font-mono"
                      : undefined
                  }
                />
              </label>
            ),
          )}
        </div>
      </details>
    </fieldset>
  );
}

function localDateTime(value: string) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 19);
}

function encodeFile(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
