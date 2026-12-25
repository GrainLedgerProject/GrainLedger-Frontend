import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Drop, Plus, Trash } from "@phosphor-icons/react";
import { pesticideProductEndpoints } from "@/api/captureExtended";
import {
  createFarmerCommand,
  farmerPortalEndpoints,
  type FarmerSprayItemInput,
  type FarmerSubmissionInput,
} from "@/api/farmerAccess";
import { useAuthStore } from "@/app/store/authStore";
import { StatusBadge, type StatusType } from "@/shared/ui/StatusBadge";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";

function submissionStatusBadge(status: string): StatusType {
  switch (status.toUpperCase()) {
    case "ACCEPTED":
    case "RECORDED":
      return "BALANCED";
    case "SUBMITTED":
      return "IN_PROGRESS";
    case "NEEDS_INFORMATION":
      return "STALE";
    case "REJECTED":
    case "WITHDRAWN":
      return "REJECTED";
    default:
      return "PENDING";
  }
}

const blankItem = (): FarmerSprayItemInput => ({
  productName: "",
  substanceId: "",
  appliedAmount: "",
  appliedUnit: "L",
  labelConcentration: "",
  labelConcentrationUnit: "G/L",
});

export function FarmerSpraySubmissionsPage() {
  const text = useWorkflowText();
  const cache = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id ?? "anon");
  const [page, setPage] = useState(1);
  const [assignmentId, setAssignmentId] = useState("");
  const [appliedOn, setAppliedOn] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [treatedAreaHa, setTreatedAreaHa] = useState("");
  const [evidenceRef, setEvidenceRef] = useState("");
  const [noSpraysConfirmed, setNoSpraysConfirmed] = useState(false);
  const [items, setItems] = useState<FarmerSprayItemInput[]>([blankItem()]);
  const [selectedId, setSelectedId] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingVersion, setEditingVersion] = useState(0);
  const [correctionReason, setCorrectionReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState("");

  const assignments = useQuery({
    queryKey: ["farmer-assignments", userId],
    queryFn: () => farmerPortalEndpoints.getAssignments(),
  });
  const substances = useQuery({
    queryKey: ["farmer-substances", userId],
    queryFn: () => farmerPortalEndpoints.getSubstances(),
  });
  const submissions = useQuery({
    queryKey: ["farmer-submissions", userId, page],
    queryFn: () => farmerPortalEndpoints.getSubmissions({ page, pageSize: 20 }),
  });
  const corrections = useQuery({
    queryKey: ["farmer-corrections", userId],
    queryFn: () => farmerPortalEndpoints.getCorrectionRequests(),
  });
  const detail = useQuery({
    queryKey: ["farmer-submission-detail", userId, selectedId],
    queryFn: () => farmerPortalEndpoints.getSubmission(selectedId),
    enabled: Boolean(selectedId),
  });

  const activeAssignment = assignments.data?.items.find(
    (a) => a.id === assignmentId,
  );
  const products = useQuery({
    queryKey: ["farmer-company-products", userId, activeAssignment?.companyId],
    queryFn: () =>
      pesticideProductEndpoints.list({
        companyId: activeAssignment!.companyId,
      }),
    enabled: Boolean(activeAssignment?.companyId),
  });

  const buildPayload = (): FarmerSubmissionInput => ({
    assignmentId,
    appliedOn,
    evidenceRef: evidenceRef.trim() || null,
    noSpraysConfirmed,
    treatedAreaHa: noSpraysConfirmed ? null : treatedAreaHa.trim() || null,
    items: noSpraysConfirmed
      ? []
      : items.map((item) => ({
          productName: item.productName?.trim() || null,
          substanceId: item.substanceId || null,
          appliedAmount: item.appliedAmount?.trim() || null,
          appliedUnit: item.appliedAmount?.trim()
            ? item.appliedUnit || "L"
            : null,
          labelConcentration: item.labelConcentration?.trim() || null,
          labelConcentrationUnit: item.labelConcentration?.trim()
            ? item.labelConcentrationUnit || "G/L"
            : null,
        })),
  });

  const invalidateAll = async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: ["farmer-submissions", userId] }),
      cache.invalidateQueries({ queryKey: ["farmer-submission-detail", userId] }),
      cache.invalidateQueries({ queryKey: ["farmer-corrections", userId] }),
    ]);
  };

  const resetForm = () => {
    setEditingId(null);
    setEditingVersion(0);
    setEvidenceRef("");
    setTreatedAreaHa("");
    setNoSpraysConfirmed(false);
    setItems([blankItem()]);
  };

  const handleSave = async (mode: "draft" | "record", e?: FormEvent) => {
    e?.preventDefault();
    if (!assignmentId) return;
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      const payload = buildPayload();
      if (editingId && mode === "draft") {
        await farmerPortalEndpoints.updateSubmission(
          editingId,
          createFarmerCommand(payload, editingVersion),
        );
        setNotice(text("Đã cập nhật bản nháp khai báo.", "Draft submission updated."));
      } else if (mode === "record") {
        await farmerPortalEndpoints.recordSpray(createFarmerCommand(payload));
        setNotice(text("Đã ghi nhận trực tiếp khai báo phun thuốc.", "Spray declaration recorded."));
      } else {
        await farmerPortalEndpoints.createSubmission(createFarmerCommand(payload));
        setNotice(text("Đã lưu bản nháp khai báo.", "Draft submission saved."));
      }
      resetForm();
      await invalidateAll();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  };

  const handleAction = async (
    action: "submit" | "withdraw" | "record",
    id: string,
    version: number,
  ) => {
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      const cmd = createFarmerCommand({}, version);
      if (action === "submit") await farmerPortalEndpoints.submitSubmission(id, cmd);
      else if (action === "withdraw")
        await farmerPortalEndpoints.withdrawSubmission(id, cmd);
      else await farmerPortalEndpoints.recordExistingSubmission(id, cmd);
      setNotice(text("Đã cập nhật trạng thái tờ khai.", "Submission status updated."));
      await invalidateAll();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  };

  const handleCorrection = async (submissionId: string) => {
    if (!correctionReason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await farmerPortalEndpoints.createCorrectionRequest(
        createFarmerCommand({
          submissionId,
          reason: correctionReason.trim(),
        }),
      );
      setCorrectionReason("");
      setNotice(text("Đã gửi yêu cầu đính chính.", "Correction request submitted."));
      await invalidateAll();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (submission: {
    id: string;
    assignmentId: string;
    version: number;
    payload: string;
  }) => {
    try {
      const parsed = JSON.parse(submission.payload) as FarmerSubmissionInput;
      setEditingId(submission.id);
      setEditingVersion(submission.version);
      setAssignmentId(parsed.assignmentId || submission.assignmentId);
      setAppliedOn(parsed.appliedOn);
      setTreatedAreaHa(parsed.treatedAreaHa ?? "");
      setEvidenceRef(parsed.evidenceRef ?? "");
      setNoSpraysConfirmed(Boolean(parsed.noSpraysConfirmed));
      setItems(parsed.items?.length ? parsed.items : [blankItem()]);
    } catch {
      setError(new Error(text("Không đọc được nội dung bản nháp.", "Could not parse draft payload.")));
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <header className="border-b border-ink-tertiary/15 pb-4">
        <div className="flex items-center gap-2 text-accent-primary">
          <Drop size={18} weight="bold" aria-hidden="true" />
          <span className="text-xs font-semibold uppercase tracking-wider">
            {text("TỰ KHAI BÁO NÔNG HỘ", "FARMER SELF-DECLARATION")}
          </span>
        </div>
        <h1 className="mt-1 font-display text-2xl font-bold text-ink-primary">
          {text("Khai báo phun thuốc BVTV", "Spray declarations")}
        </h1>
      </header>

      <Feedback error={assignments.error ?? submissions.error ?? error} />
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-functional-balanced-border bg-functional-balanced-bg px-4 py-2.5 text-xs font-semibold text-accent-primary"
        >
          {notice}
        </p>
      )}

      <section className="space-y-4 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 shadow-xs dark:bg-surface-raised">
        <h2 className="font-display text-base font-bold text-ink-primary">
          {editingId
            ? text("Chỉnh sửa bản nháp khai báo", "Edit draft declaration")
            : text("Tạo khai báo mới", "New spray declaration")}
        </h2>
        <form onSubmit={(e) => void handleSave("draft", e)} className="space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1">
              <span className="block font-semibold text-ink-secondary">
                {text("Thửa - vụ được phân công", "Assigned plot-season")}
              </span>
              <select
                required
                value={assignmentId}
                disabled={Boolean(editingId)}
                onChange={(e) => setAssignmentId(e.target.value)}
                className="h-10 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
              >
                <option value="">{text("— Chọn phân công —", "— Select assignment —")}</option>
                {(assignments.data?.items ?? []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code ?? a.plotSeasonId} · {a.name} ({a.companyName})
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="block font-semibold text-ink-secondary">
                {text("Ngày áp dụng", "Application date")}
              </span>
              <input
                type="date"
                required
                value={appliedOn}
                onChange={(e) => setAppliedOn(e.target.value)}
                className="h-10 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
              />
            </label>
            <label className="space-y-1">
              <span className="block font-semibold text-ink-secondary">
                {text("Tham chiếu bằng chứng", "Evidence reference")}
              </span>
              <input
                type="text"
                value={evidenceRef}
                onChange={(e) => setEvidenceRef(e.target.value)}
                className="h-10 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
              />
            </label>
          </div>

          <label className="inline-flex items-center gap-2 font-medium text-ink-primary">
            <input
              type="checkbox"
              checked={noSpraysConfirmed}
              onChange={(e) => setNoSpraysConfirmed(e.target.checked)}
            />
            <span>
              {text(
                "Xác nhận vụ này KHÔNG phun thuốc BVTV",
                "Confirm NO pesticide sprays for this plot-season",
              )}
            </span>
          </label>

          {!noSpraysConfirmed && (
            <div className="space-y-3">
              <label className="block max-w-xs space-y-1">
                <span className="block font-semibold text-ink-secondary">
                  {text("Diện tích đã phun (ha)", "Treated area (ha)")}
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={treatedAreaHa}
                  onChange={(e) => setTreatedAreaHa(e.target.value)}
                  placeholder="1.5"
                  className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 font-mono dark:bg-surface-overlay"
                />
              </label>
              {products.data?.items && products.data.items.length > 0 && (
                <p className="text-[11px] text-ink-secondary">
                  {text("Sản phẩm tham khảo từ công ty:", "Company reference products:")}{" "}
                  {products.data.items.map((p) => p.name).join(", ")}
                </p>
              )}
              {items.map((item, idx) => (
                <div
                  key={idx}
                  className="grid gap-2 rounded-xl border border-ink-tertiary/15 bg-surface-raised/30 p-3 sm:grid-cols-6"
                >
                  <input
                    type="text"
                    placeholder={text("Tên thuốc", "Product name")}
                    value={item.productName ?? ""}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, productName: e.target.value } : row,
                        ),
                      )
                    }
                    className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 sm:col-span-2 dark:bg-surface-overlay"
                  />
                  <select
                    value={item.substanceId ?? ""}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, substanceId: e.target.value } : row,
                        ),
                      )
                    }
                    className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 sm:col-span-2 dark:bg-surface-overlay"
                  >
                    <option value="">{text("Hoạt chất (tùy chọn)", "Substance (optional)")}</option>
                    {(substances.data?.items ?? []).map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name} ({sub.code})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder={text("Lượng", "Amount")}
                    value={item.appliedAmount ?? ""}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, appliedAmount: e.target.value } : row,
                        ),
                      )
                    }
                    className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 font-mono dark:bg-surface-overlay"
                  />
                  <div className="flex items-center gap-1">
                    <select
                      value={item.appliedUnit ?? "L"}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, appliedUnit: e.target.value } : row,
                          ),
                        )
                      }
                      className="h-9 flex-1 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 dark:bg-surface-overlay"
                    >
                      <option value="L">L</option>
                      <option value="ML">ML</option>
                      <option value="KG">KG</option>
                      <option value="G">G</option>
                    </select>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={text("Xóa dòng", "Remove item")}
                        className="rounded-lg p-2 text-accent-danger hover:bg-accent-danger/10"
                      >
                        <Trash size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() => setItems((prev) => [...prev, blankItem()])}
                className="inline-flex items-center gap-1.5 rounded-lg border border-ink-tertiary/25 px-3 py-1.5 font-semibold text-ink-primary hover:bg-surface-raised"
              >
                <Plus size={14} />
                {text("Thêm thuốc", "Add item")}
              </button>
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="submit"
              disabled={busy || !assignmentId}
              className="rounded-full border border-ink-tertiary/25 bg-surface-base px-4 py-2 font-semibold text-ink-primary hover:bg-surface-raised disabled:opacity-50 dark:bg-surface-overlay"
            >
              {editingId
                ? text("Cập nhật bản nháp", "Update draft")
                : text("Lưu bản nháp", "Save draft")}
            </button>
            {!editingId && (
              <button
                type="button"
                disabled={busy || !assignmentId}
                onClick={() => void handleSave("record")}
                className="rounded-full bg-accent-primary px-4 py-2 font-semibold text-ink-inverse hover:bg-accent-primary-dim disabled:opacity-50"
              >
                {text("Ghi nhận trực tiếp", "Record directly")}
              </button>
            )}
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-full px-3 py-2 text-ink-secondary hover:text-ink-primary"
              >
                {text("Hủy sửa", "Cancel edit")}
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="space-y-3 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 shadow-xs dark:bg-surface-raised">
        <h2 className="font-display text-base font-bold text-ink-primary">
          {text("Danh sách tờ khai của tôi", "My spray submissions")}
        </h2>
        {!submissions.data?.items.length ? (
          <p className="text-xs text-ink-secondary">
            {text("Chưa có tờ khai nào.", "No submissions yet.")}
          </p>
        ) : (
          <div className="space-y-2">
            {submissions.data.items.map((sub) => (
              <div
                key={sub.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-xs ${
                  selectedId === sub.id
                    ? "border-accent-primary bg-accent-primary/5"
                    : "border-ink-tertiary/15"
                }`}
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedId(sub.id)}
                      className="font-mono font-bold text-accent-primary hover:underline"
                    >
                      {sub.id.slice(0, 8)}
                    </button>
                    <StatusBadge
                      status={submissionStatusBadge(sub.status)}
                      label={sub.status}
                      size="sm"
                    />
                    <span className="text-[11px] text-ink-tertiary">
                      rev {sub.revisionNo} · v{sub.version}
                    </span>
                  </div>
                  <p className="text-[11px] text-ink-secondary">
                    {new Date(sub.updatedAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(sub.status === "DRAFT" || sub.status === "NEEDS_INFORMATION") && (
                    <>
                      <button
                        type="button"
                        onClick={() => startEdit(sub)}
                        className="rounded-lg border border-ink-tertiary/25 px-2.5 py-1 font-semibold hover:bg-surface-raised"
                      >
                        {text("Sửa", "Edit")}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleAction("submit", sub.id, sub.version)}
                        className="rounded-lg bg-accent-primary px-2.5 py-1 font-semibold text-ink-inverse disabled:opacity-50"
                      >
                        {text("Nộp duyệt", "Submit")}
                      </button>
                    </>
                  )}
                  {(sub.status === "DRAFT" ||
                    sub.status === "NEEDS_INFORMATION" ||
                    sub.status === "SUBMITTED") && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleAction("record", sub.id, sub.version)}
                        className="rounded-lg border border-accent-primary/40 px-2.5 py-1 font-semibold text-accent-primary disabled:opacity-50"
                      >
                        {text("Ghi nhận", "Record")}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleAction("withdraw", sub.id, sub.version)}
                        className="rounded-lg border border-accent-danger/30 px-2.5 py-1 font-semibold text-accent-danger disabled:opacity-50"
                      >
                        {text("Thu hồi", "Withdraw")}
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        {(page > 1 || submissions.data?.hasMore) && (
          <div className="flex items-center justify-end gap-2 text-xs">
            <button
              type="button"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
              className="rounded-lg border border-ink-tertiary/25 px-3 py-1 font-semibold disabled:opacity-40"
            >
              {text("Trang trước", "Previous")}
            </button>
            <button
              type="button"
              disabled={!submissions.data?.hasMore}
              onClick={() => setPage(page + 1)}
              className="rounded-lg border border-ink-tertiary/25 px-3 py-1 font-semibold disabled:opacity-40"
            >
              {text("Trang sau", "Next")}
            </button>
          </div>
        )}

        {selectedId && detail.data && (
          <div className="space-y-3 rounded-xl border border-ink-tertiary/20 bg-surface-raised/40 p-4 text-xs">
            <h3 className="font-semibold text-ink-primary">
              {text("Chi tiết tờ khai", "Submission detail")} · {detail.data.submission.id.slice(0, 8)}
            </h3>
            <pre className="max-h-48 overflow-auto rounded-lg bg-surface-base p-2 font-mono text-[11px] dark:bg-surface-overlay">
              {detail.data.submission.payload}
            </pre>
            {detail.data.reviews.length > 0 && (
              <ul className="space-y-1 text-[11px]">
                {detail.data.reviews.map((r) => (
                  <li key={r.id}>
                    <strong>{r.action}</strong> (rev {r.revisionNo})
                    {r.reason ? `: ${r.reason}` : ""} ·{" "}
                    {new Date(r.recordedAt).toLocaleString()}
                  </li>
                ))}
              </ul>
            )}
            {detail.data.submission.status === "ACCEPTED" &&
              Boolean(detail.data.submission.officialDeclarationId) && (
              <div className="flex flex-wrap items-center gap-2 border-t border-ink-tertiary/15 pt-3">
                <input
                  type="text"
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  placeholder={text("Lý do yêu cầu đính chính...", "Correction request reason...")}
                  className="h-9 flex-1 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
                />
                <button
                  type="button"
                  disabled={busy || !correctionReason.trim()}
                  onClick={() => void handleCorrection(detail.data!.submission.id)}
                  className="h-9 rounded-lg bg-accent-primary px-3 font-semibold text-ink-inverse disabled:opacity-50"
                >
                  {text("Gửi yêu cầu đính chính", "Request correction")}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {corrections.data && corrections.data.items.length > 0 && (
        <section className="space-y-2 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 text-xs shadow-xs dark:bg-surface-raised">
          <h2 className="font-display text-sm font-bold text-ink-primary">
            {text("Yêu cầu đính chính đã gửi", "Submitted correction requests")}
          </h2>
          <ul className="divide-y divide-ink-tertiary/10">
            {corrections.data.items.map((c) => (
              <li key={c.id} className="py-2">
                <span className="font-mono font-semibold">{c.submissionId.slice(0, 8)}</span>:{" "}
                {c.reason} ·{" "}
                <span className="text-ink-secondary">
                  {new Date(c.recordedAt).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
