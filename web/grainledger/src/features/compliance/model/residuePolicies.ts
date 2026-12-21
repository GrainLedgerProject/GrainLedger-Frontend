import { ApiError } from "@/api/client";
import type {
  ResidueProcessKind,
  ResidueProcessStep,
} from "@/api/residue";

export const EXACT_DECIMAL_REGEX = /^[0-9]{1,24}(?:\.[0-9]{1,18})?$/;
const SCALE = 10n ** 18n;

export function isExactDecimal(value: string): boolean {
  return EXACT_DECIMAL_REGEX.test(value.trim());
}

/** Exact nonnegative decimal comparison using BigInt scaling (18 fractional digits). */
export function compareExactDecimals(a: string, b: string): number {
  const sa = toScaledBigInt(a.trim());
  const sb = toScaledBigInt(b.trim());
  if (sa < sb) return -1;
  if (sa > sb) return 1;
  return 0;
}

function toScaledBigInt(value: string): bigint {
  const dot = value.indexOf(".");
  if (dot < 0) return BigInt(value) * SCALE;
  const whole = BigInt(value.slice(0, dot));
  const fracStr = value.slice(dot + 1);
  const frac = BigInt(fracStr || "0");
  return whole * SCALE + frac * 10n ** BigInt(18 - fracStr.length);
}

/**
 * Parses a scalar factor ("0.45") or range ("0.40..0.55", "[0.40, 0.55]", "0.40 - 0.55", "0.40–0.55")
 * while preserving full decimal string precision.
 */
export function parseFactorExpression(
  raw: string,
): { lower: string; upper: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (isExactDecimal(trimmed)) {
    return { lower: trimmed, upper: trimmed };
  }

  const inner =
    trimmed.startsWith("[") && trimmed.endsWith("]")
      ? trimmed.slice(1, -1).trim()
      : trimmed;

  // Accept "..", ",", "–", "—", or "-" surrounded by optional spaces (nonnegative only)
  const parts = inner.split(/\s*(?:\.\.|,|–|—|-)\s*/);
  if (parts.length !== 2) return null;
  const [low, high] = [parts[0].trim(), parts[1].trim()];
  if (!isExactDecimal(low) || !isExactDecimal(high)) return null;
  if (compareExactDecimals(low, high) > 0) return null;
  return { lower: low, upper: high };
}

export function formatFactorRange(lower: string, upper: string): string {
  return lower === upper ? lower : `${lower} – ${upper}`;
}

export function isUnitFactor(lower: string, upper: string): boolean {
  return (
    isExactDecimal(lower) &&
    isExactDecimal(upper) &&
    toScaledBigInt(lower.trim()) === SCALE &&
    toScaledBigInt(upper.trim()) === SCALE
  );
}

export interface ProcessPathOption {
  process: ResidueProcessKind;
  inputStage: string;
  outputStage: string;
  outputFraction: string;
  key: string;
  label: string;
}

export function makePathOption(
  process: ResidueProcessKind,
  inputStage: string,
  outputStage: string,
  outputFraction: string,
): ProcessPathOption {
  return {
    process,
    inputStage,
    outputStage,
    outputFraction,
    key: `${process}:${inputStage}:${outputStage}:${outputFraction}`,
    label:
      outputStage === outputFraction
        ? `${inputStage} → ${outputStage}`
        : `${inputStage} → ${outputStage} (${outputFraction})`,
  };
}

/** Standard 5 chemical processing paths (Layer 3 Matrix). */
export const CHEMICAL_PATHS: ProcessPathOption[] = [
  makePathOption("DRYING", "RAW_PADDY", "DRIED_PADDY", "DRIED_PADDY"),
  makePathOption("MILLING", "DRIED_PADDY", "HEAD_RICE", "HEAD_RICE"),
  makePathOption("MILLING", "DRIED_PADDY", "BROKEN_RICE", "BROKEN_RICE"),
  makePathOption("MILLING", "DRIED_PADDY", "BRAN", "BRAN"),
  makePathOption("MILLING", "DRIED_PADDY", "HUSK", "HUSK"),
];

export const CHEMICAL_PROCESS_LABELS: Record<string, { vi: string; en: string }> = {
  DRYING: { vi: "Sấy", en: "Drying" },
  MILLING: { vi: "Xay xát", en: "Milling" },
  BLENDING: { vi: "Phối trộn", en: "Blending" },
  BAGGING: { vi: "Đóng bao", en: "Bagging" },
  MERGE: { vi: "Gộp lô", en: "Merge" },
  CUSTODY_INGRESS: { vi: "Nhập lưu ký", en: "Custody ingress" },
  CUSTODY_WITHDRAW: { vi: "Xuất lưu ký", en: "Custody withdraw" },
};

const RICE_STAGES = ["HEAD_RICE", "BROKEN_RICE", "BLENDED_RICE"] as const;
const ALL_BASE_MATERIALS = [
  "RAW_PADDY",
  "DRIED_PADDY",
  "HEAD_RICE",
  "BROKEN_RICE",
  "BRAN",
  "HUSK",
  "BLENDED_RICE",
] as const;

function stationaryPaths(
  process: "MERGE" | "CUSTODY_INGRESS" | "CUSTODY_WITHDRAW",
): ProcessPathOption[] {
  return [
    ...ALL_BASE_MATERIALS.map((stage) =>
      makePathOption(process, stage, stage, stage),
    ),
    ...RICE_STAGES.map((product) =>
      makePathOption(process, "BAGGED_RICE", "BAGGED_RICE", product),
    ),
  ];
}

export const MASS_PROCESS_KINDS: Array<
  "BLENDING" | "BAGGING" | "MERGE" | "CUSTODY_INGRESS" | "CUSTODY_WITHDRAW"
> = ["BLENDING", "BAGGING", "MERGE", "CUSTODY_INGRESS", "CUSTODY_WITHDRAW"];

export const MASS_PATHS_BY_PROCESS: Record<
  "BLENDING" | "BAGGING" | "MERGE" | "CUSTODY_INGRESS" | "CUSTODY_WITHDRAW",
  ProcessPathOption[]
> = {
  BLENDING: RICE_STAGES.map((input) =>
    makePathOption("BLENDING", input, "BLENDED_RICE", "BLENDED_RICE"),
  ),
  BAGGING: RICE_STAGES.map((input) =>
    makePathOption("BAGGING", input, "BAGGED_RICE", input),
  ),
  MERGE: stationaryPaths("MERGE"),
  CUSTODY_INGRESS: stationaryPaths("CUSTODY_INGRESS"),
  CUSTODY_WITHDRAW: stationaryPaths("CUSTODY_WITHDRAW"),
};

export const ALL_MASS_PATHS: ProcessPathOption[] = MASS_PROCESS_KINDS.flatMap(
  (process) => MASS_PATHS_BY_PROCESS[process],
);

export function buildStandardMassDefaultSteps(): ResidueProcessStep[] {
  return ALL_MASS_PATHS.map((path) => ({
    id: crypto.randomUUID(),
    process: path.process,
    inputStage: path.inputStage,
    outputStage: path.outputStage,
    outputFraction: path.outputFraction,
    conditions: "UNCONDITIONAL",
    factorLower: "1",
    factorUpper: "1",
    factorSemantics: "STEP_CONCENTRATION",
    anchorStage: null,
    homogeneousMixing: path.process === "BLENDING" || path.process === "MERGE",
  }));
}

/** Allowed anchorStage values matching backend ResidueReview.SupportedAnchor. */
export function allowedAnchorStages(inputStage: string): string[] {
  const candidates = [
    "RAW_PADDY",
    "DRIED_PADDY",
    "HEAD_RICE",
    "BROKEN_RICE",
    "BRAN",
    "HUSK",
    "BLENDED_RICE",
    "BAGGED_RICE",
  ];
  return candidates.filter((anchor) => {
    switch (anchor) {
      case "RAW_PADDY":
        return true;
      case "DRIED_PADDY":
        return inputStage !== "RAW_PADDY";
      case "HEAD_RICE":
      case "BROKEN_RICE":
        return (
          anchor === inputStage ||
          inputStage === "BLENDED_RICE" ||
          inputStage === "BAGGED_RICE"
        );
      case "BRAN":
      case "HUSK":
        return anchor === inputStage;
      case "BLENDED_RICE":
        return inputStage === "BLENDED_RICE" || inputStage === "BAGGED_RICE";
      case "BAGGED_RICE":
        return inputStage === "BAGGED_RICE";
      default:
        return false;
    }
  });
}

export function stepPathKey(step: Pick<ResidueProcessStep, "process" | "inputStage" | "outputStage" | "outputFraction">): string {
  return `${step.process}:${step.inputStage}:${step.outputStage}:${step.outputFraction}`;
}

export function validateStepsClient(
  steps: ResidueProcessStep[],
  options: { requireUnitFactor?: boolean },
): string | null {
  const seenIds = new Set<string>();
  const pathConditions = new Map<string, Set<string>>();
  for (const step of steps) {
    if (!step.id || seenIds.has(step.id)) {
      return "Step IDs must be unique and non-empty.";
    }
    seenIds.add(step.id);
    const conditions = step.conditions.trim();
    if (!conditions) {
      return "Every processing step requires reviewed conditions (e.g. UNCONDITIONAL).";
    }
    if (!isExactDecimal(step.factorLower) || !isExactDecimal(step.factorUpper)) {
      return `Invalid exact decimal factor for ${step.process} (${step.inputStage} → ${step.outputStage}).`;
    }
    if (compareExactDecimals(step.factorLower, step.factorUpper) > 0) {
      return `Lower factor cannot exceed upper factor for ${step.process} (${step.inputStage} → ${step.outputStage}).`;
    }
    if (options.requireUnitFactor) {
      if (
        !isUnitFactor(step.factorLower, step.factorUpper) ||
        step.factorSemantics !== "STEP_CONCENTRATION"
      ) {
        return "Mass-conservation default steps require factor = 1 and STEP_CONCENTRATION semantics.";
      }
    }
    if (step.factorSemantics === "CUMULATIVE_CONCENTRATION") {
      if (
        !step.anchorStage ||
        !allowedAnchorStages(step.inputStage).includes(step.anchorStage)
      ) {
        return `Cumulative factor for ${step.process} (${step.inputStage} → ${step.outputStage}) requires a supported anchor stage.`;
      }
    }
    const key = stepPathKey(step);
    let condSet = pathConditions.get(key);
    if (!condSet) {
      condSet = new Set<string>();
      pathConditions.set(key, condSet);
    }
    if (
      condSet.has(conditions) ||
      (condSet.size > 0 && (conditions === "UNCONDITIONAL" || condSet.has("UNCONDITIONAL")))
    ) {
      return `Overlapping steps for path ${step.process} (${step.inputStage} → ${step.outputStage} / ${step.outputFraction}).`;
    }
    condSet.add(conditions);
  }
  return null;
}

export interface VersionedItem {
  id: string;
  versionNo: number;
  supersedesId: string | null;
}

export interface SeriesTip<T extends VersionedItem> {
  tip: T | null;
  highestVersion: number;
  conflict: boolean;
  history: T[];
}

export function resolveSeriesTip<T extends VersionedItem>(items: T[]): SeriesTip<T> {
  if (!items.length) {
    return { tip: null, highestVersion: 0, conflict: false, history: [] };
  }
  const sorted = [...items].sort((a, b) => b.versionNo - a.versionNo);
  const supersededIds = new Set(
    items.map((item) => item.supersedesId).filter((id): id is string => Boolean(id)),
  );
  const tips = sorted.filter((item) => !supersededIds.has(item.id));
  const highestVersion = sorted[0].versionNo;
  return {
    tip: tips.length === 1 ? tips[0] : null,
    highestVersion,
    conflict: tips.length !== 1,
    history: sorted,
  };
}

export function toLocalDateTimeInput(iso?: string | null): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function localInputToIso(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString();
}

export function nowLocalDateTimeInput(): string {
  return toLocalDateTimeInput(new Date().toISOString());
}

export interface ReviewEnvelopeInput {
  effectiveFrom: string;
  effectiveTo: string;
  evidenceRef: string;
  applicabilityStatement: string;
  reviewedBy: string;
  reviewAuthority: string;
  reviewedAt: string;
}

export function blankReviewEnvelope(defaults?: Partial<ReviewEnvelopeInput>): ReviewEnvelopeInput {
  return {
    effectiveFrom: defaults?.effectiveFrom ?? "",
    effectiveTo: defaults?.effectiveTo ?? "",
    evidenceRef: defaults?.evidenceRef ?? "",
    applicabilityStatement: defaults?.applicabilityStatement ?? "",
    reviewedBy: defaults?.reviewedBy ?? "",
    reviewAuthority: defaults?.reviewAuthority ?? "",
    reviewedAt: defaults?.reviewedAt ?? "",
  };
}

export function getReviewEnvelopeReasons(
  review: ReviewEnvelopeInput,
  text: (vi: string, en: string) => string,
  options?: {
    requireFormal?: boolean;
    requireAsReceived?: boolean;
    asReceivedConfirmed?: boolean;
  },
): string[] {
  const reasons: string[] = [];
  const fromIso = localInputToIso(review.effectiveFrom);
  const toIso = review.effectiveTo ? localInputToIso(review.effectiveTo) : null;
  if (!fromIso) {
    reasons.push(
      text(
        "Cần chọn thời điểm bắt đầu hiệu lực.",
        "Effective from date/time is required.",
      ),
    );
  }
  if (review.effectiveTo && !toIso) {
    reasons.push(
      text(
        "Thời điểm kết thúc hiệu lực không hợp lệ.",
        "Effective until date/time is invalid.",
      ),
    );
  }
  if (fromIso && toIso && Date.parse(toIso) <= Date.parse(fromIso)) {
    reasons.push(
      text(
        "Thời điểm kết thúc hiệu lực phải sau thời điểm bắt đầu.",
        "Effective until must be later than effective from.",
      ),
    );
  }
  if (options?.requireFormal !== false) {
    if (!review.evidenceRef.trim()) {
      reasons.push(
        text(
          "Thiếu tài liệu/tham chiếu bằng chứng.",
          "Evidence reference is required.",
        ),
      );
    }
    if (!review.applicabilityStatement.trim()) {
      reasons.push(
        text(
          "Thiếu tuyên bố phạm vi áp dụng.",
          "Applicability statement is required.",
        ),
      );
    }
    if (!review.reviewedBy.trim()) {
      reasons.push(
        text("Thiếu tên người rà soát.", "Reviewer name is required."),
      );
    }
    if (!review.reviewAuthority.trim()) {
      reasons.push(
        text("Thiếu thẩm quyền rà soát.", "Review authority is required."),
      );
    }
    const reviewedIso = localInputToIso(review.reviewedAt);
    if (!reviewedIso) {
      reasons.push(
        text("Cần nhập thời điểm rà soát.", "Review timestamp is required."),
      );
    } else if (Date.parse(reviewedIso) > Date.now()) {
      reasons.push(
        text(
          "Thời điểm rà soát không được ở tương lai.",
          "Review timestamp cannot be in the future.",
        ),
      );
    }
  }
  if (options?.requireAsReceived && !options.asReceivedConfirmed) {
    reasons.push(
      text(
        "Cần xác nhận nồng độ theo cơ sở mẫu nguyên trạng (as-received).",
        "As-received concentration confirmation is required.",
      ),
    );
  }
  return reasons;
}

export function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    const fieldErrors = err.problem?.errors;
    if (fieldErrors && Object.keys(fieldErrors).length > 0) {
      return Object.entries(fieldErrors)
        .flatMap(([key, msgs]) => msgs.map((m) => `${key}: ${m}`))
        .join(" · ");
    }
    return err.problem?.title || err.problem?.detail || err.message || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

export function formatDateRange(
  from: string,
  to: string | null | undefined,
  language: string,
  noEndLabel: string,
): string {
  const locale = language.startsWith("en") ? "en-GB" : "vi-VN";
  const fmt = new Intl.DateTimeFormat(locale, {
    dateStyle: "short",
    timeStyle: "short",
  });
  const startText = Number.isNaN(Date.parse(from)) ? from : fmt.format(new Date(from));
  const endText = to
    ? Number.isNaN(Date.parse(to))
      ? to
      : fmt.format(new Date(to))
    : noEndLabel;
  return `${startText} → ${endText}`;
}
