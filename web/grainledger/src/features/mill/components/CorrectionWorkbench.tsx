import { useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowsClockwise,
  CheckCircle,
  ClipboardText,
  MapPin,
  Scales,
  ShieldCheck,
  ShieldWarning,
  X,
  XCircle,
} from "@phosphor-icons/react";
import { ApiError } from "@/api/client";
import {
  ledgerEndpoints,
  type CorrectionOperation,
  type PhysicalPosition,
} from "@/api/ledger";
import { collectPages, pageItems, type ApiPage } from "@/api/query";
import { useAuthStore } from "@/app/store/authStore";
import { Modal } from "@/shared/ui/Modal";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { toDecimal } from "@/shared/utils/decimalMass";
import { type CorrectionRecord } from "../model/correction";
import { CorrectionStatusBadge } from "./CorrectionStatusBadge";
import {
  CorrectionEvidence,
  CorrectionEvidenceDownload,
} from "./CorrectionEvidence";
import { CorrectionReplacementForm } from "./CorrectionReplacementForm";

type ReviewCommand = {
  action: "reconcile" | "cancel" | "commit" | "confirm";
  evidenceId: string;
  reason: string;
  reconciliation: PhysicalPosition[];
  replacementOperationId: string;
  replacementVersion: string;
};

interface OutputLot {
  id: string;
  code: string;
  positions: { locationId: string; quantityKg: string }[];
}

const fieldLabelClass =
  "flex min-w-0 flex-col gap-1.5 text-xs font-semibold text-ink-secondary";
const controlClass =
  "min-w-0 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs font-normal text-ink-primary focus:border-accent-primary focus:outline-none dark:bg-surface-raised";
const checkboxRowClass =
  "flex cursor-pointer items-start gap-2.5 rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-3 text-xs font-medium leading-relaxed text-ink-primary dark:bg-surface-overlay/20";
const checkboxInputClass =
  "mt-0.5 h-4 w-4 shrink-0 rounded border-ink-tertiary/30 accent-accent-primary";
const secondaryButtonClass =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-ink-tertiary/25 bg-surface-base px-4 py-2 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-50 dark:bg-surface-raised";
const primaryButtonClass =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-accent-primary bg-accent-primary px-4 py-2 text-xs font-semibold text-ink-inverse transition-colors hover:bg-accent-primary-dim disabled:cursor-not-allowed disabled:opacity-50";

function ModalSection({
  title,
  icon,
  children,
}: {
  title: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3.5 rounded-xl border border-ink-tertiary/15 bg-surface-base p-4 dark:bg-surface-raised/60">
      <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink-primary">
        {icon}
        <span>{title}</span>
      </h2>
      {children}
    </section>
  );
}

export function CorrectionWorkbench({
  selectedCorrection: correction,
  onClose,
}: {
  selectedCorrection: CorrectionRecord;
  onClose: () => void;
}) {
  const text = useWorkflowText();
  const cache = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const canReview =
    user?.role === "MILL_MANAGER" &&
    user.permissions.includes("corrections.reconcile");
  const canConfirm =
    user?.role === "MILL_MANAGER" &&
    user.permissions.includes("conversions.confirm");
  const canCommit =
    user?.role === "MILL_OPERATOR" &&
    user.permissions.includes("conversions.write");
  const open = ["PENDING_REVIEW", "RECONCILED"].includes(correction.status);
  const [reason, setReason] = useState("");
  const [evidenceId, setEvidenceId] = useState("");
  const [replacementId, setReplacementId] = useState(
    correction.replacementOperationId ?? "",
  );
  const [verified, setVerified] = useState(false);
  const [reviewedVersion, setReviewedVersion] = useState("");
  const [originalCorrect, setOriginalCorrect] = useState(false);
  const [confirmedCommit, setConfirmedCommit] = useState(false);
  const [success, setSuccess] = useState("");
  const busy = useRef(false);
  const setup = useQuery({
    queryKey: ["ledger-setup"],
    queryFn: ledgerEndpoints.getSetup,
  });
  const locationName = (locationId: string) =>
    setup.data?.locations?.find((loc) => loc.id === locationId)?.name ??
    locationId;
  const original = useQuery({
    queryKey: ["correction-original", correction.operationId],
    queryFn: async () =>
      (await ledgerEndpoints.getOperation(
        correction.operationId,
      )) as CorrectionOperation,
  });
  const drafts = useQuery({
    queryKey: [
      "correction-drafts",
      original.data?.ownerId,
      original.data?.facilityId,
    ],
    enabled: Boolean(original.data && open),
    queryFn: async () =>
      collectPages(async (q) => {
        const response = await ledgerEndpoints.getOperations({
          ...q,
          status: "DRAFT",
          ownerId: original.data!.ownerId,
          facilityId: original.data!.facilityId,
        });
        return Array.isArray(response)
          ? { items: pageItems<CorrectionOperation>(response), hasMore: false }
          : (response as ApiPage<CorrectionOperation>);
      }),
  });
  const replacement = useQuery({
    queryKey: ["correction-replacement", replacementId],
    queryFn: async () =>
      (await ledgerEndpoints.getOperation(
        replacementId,
      )) as CorrectionOperation,
    enabled: Boolean(replacementId && open),
  });
  const physical = useQuery({
    queryKey: ["correction-positions", correction.id],
    enabled: false,
    retry: false,
    queryFn: async () => {
      if (!original.data?.outputs.length) {
        throw new Error(
          text(
            "Không có đầu ra gốc để đối soát.",
            "No original outputs to reconcile.",
          ),
        );
      }
      const lots = await Promise.all(
        original.data.outputs.map(
          async (o) => (await ledgerEndpoints.getLot(o.id)) as OutputLot,
        ),
      );
      return lots.flatMap((l) => {
        if (!l.id || !Array.isArray(l.positions)) {
          throw new Error(
            text(
              "Thiếu vị trí đầu ra gốc.",
              "Original output positions are missing.",
            ),
          );
        }
        return l.positions
          .filter((p) => toDecimal(p.quantityKg).gt(0))
          .map((p) => ({
            lotId: l.id,
            locationId: p.locationId,
            quantityKg: p.quantityKg,
          }));
      });
    },
  });
  const [positions, setPositions] = useState<PhysicalPosition[] | null>(null);
  const mutation = useMutation({
    mutationFn: async (cmd: ReviewCommand) => {
      if (cmd.action === "confirm") {
        return ledgerEndpoints.confirmOperation(cmd.replacementOperationId, {
          version: cmd.replacementVersion,
          evidenceId: cmd.evidenceId,
          reason: cmd.reason,
        });
      }
      if (cmd.action === "reconcile") {
        return ledgerEndpoints.reconcileCorrection(correction.id, {
          evidenceId: cmd.evidenceId,
          reason: cmd.reason,
          reconciliation: cmd.reconciliation,
          replacementOperationId: cmd.replacementOperationId,
          replacementVersion: cmd.replacementVersion,
        });
      }
      if (cmd.action === "cancel") {
        return ledgerEndpoints.cancelCorrection(correction.id, {
          evidenceId: cmd.evidenceId,
          reason: cmd.reason,
        });
      }
      return ledgerEndpoints.commitCorrection(correction.id, {
        replacementOperationId: cmd.replacementOperationId,
      });
    },
    onSuccess: async (_result, cmd) => {
      setSuccess(
        cmd.action === "confirm"
          ? text(
              "Đã xác nhận chênh lệch của phiên bản thay thế.",
              "Replacement version variance confirmed.",
            )
          : cmd.action === "commit"
            ? text(
                "Đã chốt gói bút toán bù và công đoạn thay thế.",
                "Compensation and replacement committed.",
              )
            : cmd.action === "cancel"
              ? text(
                  "Đã hủy yêu cầu theo chứng cứ xác minh bản gốc đúng.",
                  "Correction cancelled with verified original-correct evidence.",
                )
              : text(
                  "Đã duyệt đối soát và gắn phiên bản thay thế.",
                  "Reconciliation and replacement version recorded.",
                ),
      );
      setVerified(false);
      setConfirmedCommit(false);
      setOriginalCorrect(false);
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["ledger-corrections"] }),
        cache.invalidateQueries({ queryKey: ["correction-drafts"] }),
        cache.invalidateQueries({ queryKey: ["correction-original"] }),
        cache.invalidateQueries({ queryKey: ["correction-replacement"] }),
      ]);
    },
    onError: (error) => {
      if (error instanceof ApiError && [409, 412].includes(error.status)) {
        setVerified(false);
        setPositions(null);
        setConfirmedCommit(false);
        setOriginalCorrect(false);
        void cache.invalidateQueries({ queryKey: ["ledger-corrections"] });
        void cache.invalidateQueries({ queryKey: ["correction-replacement"] });
      }
    },
    onSettled: () => {
      busy.current = false;
    },
  });

  const r = replacement.data;
  const needsConfirmation =
    r?.varianceKg !== undefined &&
    !toDecimal(r.varianceKg).isZero() &&
    r.confirmedVersion !== r.version;
  const eligible =
    r?.status === "DRAFT" &&
    r.ownerId === original.data?.ownerId &&
    r.facilityId === original.data?.facilityId &&
    (!r.boundCorrectionId || r.boundCorrectionId === correction.id);
  const reviewing =
    mutation.isPending ||
    physical.isFetching ||
    replacement.isFetching ||
    original.isFetching;
  const positionsValid =
    Boolean(positions?.length) &&
    positions!.every(
      (row) =>
        /^[0-9]{1,14}(\.[0-9]{1,6})?$/.test(row.quantityKg) &&
        toDecimal(row.quantityKg).gt(0),
    );
  const ready =
    canReview &&
    open &&
    Boolean(
      reason.trim() &&
      evidenceId &&
      positionsValid &&
      verified &&
      eligible &&
      r?.version &&
      reviewedVersion === r.version,
    ) &&
    !reviewing;

  function submit(action: ReviewCommand["action"]) {
    if (busy.current || !open) return;
    if (action === "reconcile" && (!ready || needsConfirmation)) return;
    if (action === "confirm" && (!ready || !canConfirm)) return;
    if (
      action === "cancel" &&
      (!canReview ||
        !evidenceId ||
        !reason.trim() ||
        !originalCorrect ||
        reviewing)
    ) {
      return;
    }
    if (
      action === "commit" &&
      (!canCommit ||
        correction.status !== "RECONCILED" ||
        !correction.replacementOperationId ||
        !confirmedCommit ||
        reviewing)
    ) {
      return;
    }
    busy.current = true;
    setSuccess("");
    mutation.mutate({
      action,
      evidenceId,
      reason: reason.trim(),
      reconciliation: positions ?? [],
      replacementOperationId:
        action === "commit"
          ? correction.replacementOperationId!
          : replacementId,
      replacementVersion: r?.version ?? "",
    });
  }

  async function loadPositions() {
    setVerified(false);
    setPositions(null);
    const result = await physical.refetch();
    if (result.isSuccess) setPositions(result.data);
  }

  return (
    <Modal
      isOpen
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      closeOnBackdrop={false}
      className="app-workspace max-w-4xl rounded-2xl shadow-xl"
      ariaLabel={text(
        "Đối soát và bút toán bù",
        "Correction review and compensation",
      )}
    >
      <div className="gl-workflow flex max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-ink-tertiary/20 bg-surface-base text-ink-primary dark:bg-surface-raised animate-ledger-in">
        <header className="flex items-center gap-3 border-b border-ink-tertiary/15 bg-surface-raised/60 px-5 py-4 dark:bg-surface-overlay/30">
          <span aria-hidden="true" className="record-icon-tile shrink-0">
            <Scales size={20} weight="duotone" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold text-ink-primary">
                {text("Hồ sơ bút toán bù", "Correction workbench")}
              </h2>
              <CorrectionStatusBadge status={correction.status} />
            </div>
            <p className="mt-0.5 truncate font-mono text-xs text-ink-secondary">
              {correction.id}
            </p>
          </div>
          <button
            autoFocus
            type="button"
            disabled={mutation.isPending}
            onClick={onClose}
            aria-label={text("Đóng hộp thoại", "Close dialog")}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-ink-tertiary/20 bg-surface-base text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink-primary disabled:opacity-50 dark:bg-surface-raised"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 text-xs">
          {/* Request metadata summary */}
          <div className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/60 p-4 space-y-3 dark:bg-surface-overlay/40">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <span className="block text-[11px] font-medium text-ink-tertiary">
                  {text(
                    "Lý do yêu cầu điều chỉnh",
                    "Correction request reason",
                  )}
                </span>
                <p className="mt-0.5 text-xs font-medium text-ink-primary">
                  {correction.reason}
                </p>
              </div>
              <div>
                <span className="block text-[11px] font-medium text-ink-tertiary">
                  {text("Công đoạn gốc", "Original operation")}
                </span>
                <p className="mt-0.5 break-all font-mono text-xs text-ink-primary">
                  {correction.operationId}
                </p>
              </div>
            </div>
            {correction.replacementOperationId && (
              <div className="border-t border-ink-tertiary/15 pt-2.5">
                <p className="font-mono text-xs text-ink-secondary">
                  {text("Công đoạn thay thế đã gắn", "Bound replacement")}:{" "}
                  <span className="font-semibold text-ink-primary">
                    {correction.replacementOperationId}
                  </span>
                </p>
              </div>
            )}
            {correction.evidenceId && (
              <div className="border-t border-ink-tertiary/15 pt-2.5">
                <CorrectionEvidenceDownload
                  id={correction.evidenceId}
                  fileName={correction.evidenceFileName}
                />
              </div>
            )}
          </div>

          <Feedback
            error={
              original.error ??
              drafts.error ??
              replacement.error ??
              physical.error ??
              mutation.error
            }
            pending={original.isPending || mutation.isPending}
          />

          {success && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-functional-balanced-border bg-functional-balanced-bg px-3.5 py-2.5 text-xs font-medium text-accent-primary"
            >
              <CheckCircle
                size={16}
                weight="fill"
                aria-hidden="true"
                className="shrink-0"
              />
              <span>{success}</span>
            </div>
          )}

          {original.data && (
            <ModalSection
              title={text(
                "Công đoạn gốc bất biến",
                "Immutable original operation",
              )}
              icon={
                <ClipboardText
                  size={15}
                  className="text-accent-primary"
                  aria-hidden="true"
                />
              }
            >
              <OperationSummary
                operation={original.data}
                locationName={locationName}
              />
            </ModalSection>
          )}

          {correction.reconciliation && (
            <ModalSection
              title={text(
                "Vị trí đã đối soát",
                "Recorded physical reconciliation",
              )}
              icon={
                <MapPin
                  size={15}
                  className="text-accent-primary"
                  aria-hidden="true"
                />
              }
            >
              <PositionsTable
                positions={correction.reconciliation}
                locationName={locationName}
              />
            </ModalSection>
          )}

          {canCommit && open && original.data && (
            <CorrectionReplacementForm
              original={original.data}
              saved={(id) => {
                setReplacementId(id);
                setSuccess(
                  text(
                    "Đã lưu bản nháp. Bàn giao cho quản lý đối soát trước khi chốt.",
                    "Draft saved. Hand off to a manager for reconciliation before commit.",
                  ),
                );
              }}
            />
          )}

          {canReview && open && original.data && (
            <fieldset disabled={mutation.isPending} className="space-y-4">
              <CorrectionEvidence
                original={original.data}
                value={evidenceId}
                onChange={(id) => {
                  setEvidenceId(id);
                  setVerified(false);
                  setOriginalCorrect(false);
                }}
              />

              <label className={fieldLabelClass}>
                <span>
                  {text(
                    "Kết luận đối soát / lý do hủy",
                    "Review findings / cancellation reason",
                  )}
                </span>
                <textarea
                  rows={3}
                  className={controlClass}
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    setVerified(false);
                    setOriginalCorrect(false);
                  }}
                />
              </label>

              <ModalSection
                title={text("Duyệt đối soát", "Reconcile correction")}
                icon={
                  <CheckCircle
                    size={15}
                    className="text-accent-primary"
                    aria-hidden="true"
                  />
                }
              >
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={physical.isFetching}
                    onClick={() => void loadPositions()}
                    className={secondaryButtonClass}
                  >
                    <ArrowsClockwise
                      size={14}
                      aria-hidden="true"
                      className={physical.isFetching ? "animate-spin" : ""}
                    />
                    <span>
                      {text(
                        "Tải vị trí tồn kho thực tế hiện tại",
                        "Load current physical output positions",
                      )}
                    </span>
                  </button>
                </div>

                <Feedback pending={physical.isFetching} />

                {positions && (
                  <div className="space-y-3">
                    {positions.map((row, i) => (
                      <fieldset
                        key={`${row.lotId}:${row.locationId}`}
                        className="space-y-2 rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-3.5 dark:bg-surface-overlay/20"
                      >
                        <legend className="px-1 font-mono text-xs font-semibold text-ink-primary">
                          {original.data?.outputs.find(
                            (output) => output.id === row.lotId,
                          )?.code ?? row.lotId}{" "}
                          · <span>{locationName(row.locationId)}</span>
                        </legend>
                        <label className={fieldLabelClass}>
                          <span>
                            {text(
                              "Khối lượng thực tế đã kiểm tra (kg)",
                              "Verified physical quantity (kg)",
                            )}
                          </span>
                          <input
                            inputMode="decimal"
                            pattern="[0-9]{1,14}([.][0-9]{1,6})?"
                            required
                            className={`${controlClass} font-mono`}
                            value={row.quantityKg}
                            onChange={(e) => {
                              setPositions(
                                (current) =>
                                  current?.map((position, index) =>
                                    index === i
                                      ? {
                                          ...position,
                                          quantityKg: e.target.value,
                                        }
                                      : position,
                                  ) ?? null,
                              );
                              setVerified(false);
                            }}
                          />
                        </label>
                      </fieldset>
                    ))}
                    {positions.length === 0 && (
                      <p
                        role="alert"
                        className="rounded-lg border border-functional-rejected-border bg-functional-rejected-bg px-3 py-2 text-xs text-accent-danger"
                      >
                        {text(
                          "Không có tồn đầu ra để đối soát.",
                          "No output stock to reconcile.",
                        )}
                      </p>
                    )}
                  </div>
                )}

                <label className={fieldLabelClass}>
                  <span>{text("Bản nháp thay thế", "Replacement draft")}</span>
                  <select
                    className={controlClass}
                    value={replacementId}
                    onChange={(e) => {
                      setReplacementId(e.target.value);
                      setVerified(false);
                    }}
                  >
                    <option value="">
                      {text(
                        "— Chọn bản nháp thay thế —",
                        "— Select replacement draft —",
                      )}
                    </option>
                    {drafts.data
                      ?.filter(
                        (d) =>
                          !d.boundCorrectionId ||
                          d.boundCorrectionId === correction.id,
                      )
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.kind} ·{" "}
                          {d.outputs.map((o) => o.code ?? o.stage).join(", ")} ·{" "}
                          {d.id}
                        </option>
                      ))}
                  </select>
                </label>

                {drafts.data?.length === 0 && (
                  <p className="rounded-lg border border-ink-tertiary/15 bg-surface-raised/40 px-3 py-2 text-xs text-ink-secondary">
                    {text(
                      "Nhân viên vận hành cần tạo bản nháp thay thế cùng chủ sở hữu và cơ sở.",
                      "An operator must prepare a replacement draft with the same owner and facility.",
                    )}
                  </p>
                )}

                {r && (
                  <div className="space-y-2.5 rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-3.5 dark:bg-surface-overlay/20">
                    <OperationSummary
                      operation={r}
                      locationName={locationName}
                    />
                    <p className="break-all font-mono text-[11px] text-ink-secondary">
                      {text("Phiên bản đang xem", "Reviewed version")}:{" "}
                      {r.version}
                    </p>
                  </div>
                )}

                {needsConfirmation && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-xl border border-functional-stale-border/60 bg-functional-stale-bg px-3.5 py-2.5 text-xs text-accent-warning"
                  >
                    <ShieldWarning
                      size={16}
                      weight="fill"
                      aria-hidden="true"
                      className="mt-0.5 shrink-0"
                    />
                    <span>
                      {text(
                        "Công đoạn thay thế có chênh lệch khác 0. Quản lý cần xác nhận đúng phiên bản và chứng cứ trước khi bàn giao chốt.",
                        "The replacement has nonzero variance. A manager must confirm this version and evidence before commit handoff.",
                      )}
                    </span>
                  </div>
                )}

                <label className={checkboxRowClass}>
                  <input
                    type="checkbox"
                    className={checkboxInputClass}
                    checked={verified && reviewedVersion === r?.version}
                    disabled={!positionsValid || !eligible || reviewing}
                    onChange={(e) => {
                      setVerified(e.target.checked);
                      setReviewedVersion(r?.version ?? "");
                    }}
                  />
                  <span>
                    {text(
                      "Tôi đã kiểm tra mọi vị trí thực tế, chứng cứ và đúng phiên bản công đoạn thay thế trên.",
                      "I verified all actual positions, evidence and the replacement version shown above.",
                    )}
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  {needsConfirmation && canConfirm && (
                    <button
                      type="button"
                      disabled={!ready}
                      onClick={() => submit("confirm")}
                      className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-functional-stale-border bg-functional-stale-bg px-4 py-2 text-xs font-semibold text-accent-warning transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <ShieldWarning size={15} aria-hidden="true" />
                      <span>
                        {text(
                          "Xác nhận chênh lệch phiên bản thay thế",
                          "Confirm replacement version variance",
                        )}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!ready || needsConfirmation}
                    onClick={() => submit("reconcile")}
                    className={primaryButtonClass}
                  >
                    <CheckCircle size={15} aria-hidden="true" />
                    <span>
                      {text("Duyệt đối soát", "Record reconciliation")}
                    </span>
                  </button>
                </div>
              </ModalSection>

              <ModalSection
                title={text("Hủy yêu cầu", "Cancel correction")}
                icon={
                  <XCircle
                    size={15}
                    className="text-accent-danger"
                    aria-hidden="true"
                  />
                }
              >
                <label className={checkboxRowClass}>
                  <input
                    type="checkbox"
                    className={checkboxInputClass}
                    checked={originalCorrect}
                    onChange={(e) => setOriginalCorrect(e.target.checked)}
                  />
                  <span>
                    {text(
                      "Chứng cứ xác nhận bản ghi gốc đúng; yêu cầu điều chỉnh không cần thiết.",
                      "Evidence verifies the original record was correct and requires no correction.",
                    )}
                  </span>
                </label>
                <p className="text-xs text-ink-secondary">
                  {text(
                    "Các hạn chế HOLD và tiếp nhận độc lập tiếp tục có hiệu lực.",
                    "Independent HOLD and receiving restrictions remain effective.",
                  )}
                </p>
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={
                      !evidenceId ||
                      !reason.trim() ||
                      !originalCorrect ||
                      reviewing
                    }
                    onClick={() => submit("cancel")}
                    className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-accent-danger/30 bg-accent-danger px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent-danger/90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <XCircle size={15} aria-hidden="true" />
                    <span>
                      {text(
                        "Hủy yêu cầu theo chứng cứ",
                        "Cancel with verified evidence",
                      )}
                    </span>
                  </button>
                </div>
              </ModalSection>
            </fieldset>
          )}

          {canCommit && correction.status === "RECONCILED" && (
            <ModalSection
              title={text("Chốt gói bút toán bù", "Commit correction package")}
              icon={
                <ShieldCheck
                  size={15}
                  className="text-accent-primary"
                  aria-hidden="true"
                />
              }
            >
              <p className="leading-relaxed text-ink-secondary">
                {text(
                  "Máy chủ kiểm tra lại tồn thực tế, phiên bản thay thế, HOLD và hạn chế tiếp nhận trước khi ghi đồng thời bút toán bù và công đoạn thay thế.",
                  "The server revalidates physical stock, replacement version, HOLD and receiving restrictions before atomically recording compensation and replacement.",
                )}
              </p>
              <label className={checkboxRowClass}>
                <input
                  type="checkbox"
                  className={checkboxInputClass}
                  checked={confirmedCommit}
                  disabled={mutation.isPending}
                  onChange={(e) => setConfirmedCommit(e.target.checked)}
                />
                <span>
                  {text(
                    "Tôi xác nhận chốt gói đã đối soát vào sổ cái.",
                    "I confirm committing the reconciled package to the ledger.",
                  )}
                </span>
              </label>
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  disabled={
                    !confirmedCommit ||
                    !correction.replacementOperationId ||
                    reviewing
                  }
                  onClick={() => submit("commit")}
                  className={primaryButtonClass}
                >
                  <ShieldCheck size={15} aria-hidden="true" />
                  <span>{text("Chốt bút toán bù", "Commit compensation")}</span>
                </button>
              </div>
            </ModalSection>
          )}

          {canReview && correction.status === "RECONCILED" && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-functional-balanced-border bg-functional-balanced-bg px-3.5 py-2.5 text-xs font-medium text-accent-primary"
            >
              <CheckCircle
                size={16}
                weight="fill"
                aria-hidden="true"
                className="shrink-0"
              />
              <span>
                {text(
                  "Đã sẵn sàng bàn giao nhân viên vận hành chốt gói.",
                  "Ready for operator handoff and package commit.",
                )}
              </span>
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-tertiary/15 bg-surface-raised/40 px-5 py-3.5 dark:bg-surface-overlay/20">
          <button
            type="button"
            disabled={reviewing}
            onClick={() => {
              setVerified(false);
              setPositions(null);
              setConfirmedCommit(false);
              void cache.invalidateQueries({
                queryKey: ["ledger-corrections"],
              });
              void original.refetch();
              if (replacementId) void replacement.refetch();
              void drafts.refetch();
            }}
            className={secondaryButtonClass}
          >
            <ArrowsClockwise
              size={14}
              aria-hidden="true"
              className={reviewing ? "animate-spin" : ""}
            />
            <span>
              {text("Tải lại hồ sơ và phiên bản", "Reload record and versions")}
            </span>
          </button>
          <button
            type="button"
            disabled={mutation.isPending}
            onClick={onClose}
            className={secondaryButtonClass}
          >
            {text("Đóng", "Close")}
          </button>
        </footer>
      </div>
    </Modal>
  );
}

function PositionsTable({
  positions,
  locationName,
}: {
  positions: PhysicalPosition[];
  locationName: (id: string) => string;
}) {
  const text = useWorkflowText();
  return (
    <div className="overflow-x-auto rounded-xl border border-ink-tertiary/15">
      <table className="min-w-full divide-y divide-ink-tertiary/15 text-xs">
        <caption className="sr-only">
          {text("Vị trí tồn thực tế", "Physical stock positions")}
        </caption>
        <thead className="bg-surface-raised/80 text-[11px] font-semibold uppercase tracking-wider text-ink-secondary dark:bg-surface-overlay/60">
          <tr>
            <th scope="col" className="px-3.5 py-2.5 text-left">
              {text("Lô", "Lot")}
            </th>
            <th scope="col" className="px-3.5 py-2.5 text-left">
              {text("Vị trí", "Location")}
            </th>
            <th scope="col" className="px-3.5 py-2.5 text-right">
              kg
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-tertiary/10 bg-surface-base dark:bg-surface-raised">
          {positions.map((p) => (
            <tr key={p.lotId + p.locationId}>
              <td className="px-3.5 py-2 font-mono text-ink-primary">
                {p.lotId}
              </td>
              <td className="px-3.5 py-2 text-ink-secondary">
                {locationName(p.locationId)}
              </td>
              <td className="px-3.5 py-2 text-right font-mono font-semibold text-ink-primary">
                {p.quantityKg}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OperationSummary({
  operation: o,
  locationName,
}: {
  operation: CorrectionOperation;
  locationName: (id: string) => string;
}) {
  const text = useWorkflowText();
  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-md border border-ink-tertiary/20 bg-surface-raised px-2 py-0.5 font-mono font-semibold text-ink-primary dark:bg-surface-overlay">
          {o.kind}
        </span>
        <span className="rounded-md border border-ink-tertiary/20 bg-surface-raised px-2 py-0.5 font-mono text-ink-secondary dark:bg-surface-overlay">
          {o.status}
        </span>
        <span className="text-ink-secondary">
          {text("Hao hụt", "Loss")}:{" "}
          <strong className="font-mono text-ink-primary">
            {o.declaredLossKg} kg
          </strong>
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5 rounded-lg border border-ink-tertiary/15 bg-surface-raised/40 p-3 dark:bg-surface-overlay/20">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
            {text("Đầu vào", "Inputs")}
          </h3>
          <ul className="space-y-1 font-mono text-xs text-ink-primary">
            {o.inputs.map((l, i) => (
              <li key={i} className="break-all">
                {l.lotId} · {locationName(l.locationId)} · {l.quantityKg} kg
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-1.5 rounded-lg border border-ink-tertiary/15 bg-surface-raised/40 p-3 dark:bg-surface-overlay/20">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
            {text("Đầu ra", "Outputs")}
          </h3>
          <ul className="space-y-1 font-mono text-xs text-ink-primary">
            {o.outputs.map((l) => (
              <li key={l.id} className="break-all">
                {l.code ?? l.id} · {l.stage} · {locationName(l.locationId)} ·{" "}
                {l.quantityKg} kg
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
