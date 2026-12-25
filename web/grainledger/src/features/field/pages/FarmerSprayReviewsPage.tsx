import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckSquare } from "@phosphor-icons/react";
import {
  createFarmerCommand,
  farmerReviewEndpoints,
  type FarmerReviewInput,
} from "@/api/farmerAccess";
import { useAuthStore } from "@/app/store/authStore";
import { StatusBadge, type StatusType } from "@/shared/ui/StatusBadge";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";

function reviewStatusBadge(status: string): StatusType {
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

function isNoSprayPayload(payload: string): boolean {
  try {
    const parsed = JSON.parse(payload) as { noSpraysConfirmed?: boolean };
    return Boolean(parsed?.noSpraysConfirmed);
  } catch {
    return false;
  }
}

export function FarmerSprayReviewsPage() {
  const text = useWorkflowText();
  const cache = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const userKey = `${user?.id ?? "anon"}:${user?.organizationId ?? "none"}`;
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState("");
  const [action, setAction] = useState<FarmerReviewInput["action"]>("ACCEPT_NEW");
  const [existingDeclarationId, setExistingDeclarationId] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState("");

  const reviews = useQuery({
    queryKey: ["farmer-spray-reviews", userKey, page],
    queryFn: () => farmerReviewEndpoints.getReviews({ page, pageSize: 20 }),
  });

  const detail = useQuery({
    queryKey: ["farmer-spray-review-detail", userKey, selectedId],
    queryFn: () => farmerReviewEndpoints.getReviewDetail(selectedId),
    enabled: Boolean(selectedId),
  });

  const detailIsNoSpray = detail.data
    ? isNoSprayPayload(detail.data.submission.payload)
    : false;
  const reasonRequired = Boolean(
    detail.data &&
      (action !== "ACCEPT_NEW" ||
        detail.data.candidates.length > 0 ||
        detailIsNoSpray),
  );

  const handleDecision = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail.data || (reasonRequired && !reason.trim())) return;
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      await farmerReviewEndpoints.decideReview(
        detail.data.submission.id,
        createFarmerCommand(
          {
            action,
            reason: reason.trim() || null,
            existingDeclarationId:
              action === "LINK_EXISTING" ? existingDeclarationId || null : null,
          },
          detail.data.submission.version,
        ),
      );
      setReason("");
      setExistingDeclarationId("");
      setNotice(text("Đã lưu quyết định duyệt khai báo.", "Review decision saved."));
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["farmer-spray-reviews", userKey] }),
        cache.invalidateQueries({
          queryKey: ["farmer-spray-review-detail", userKey, selectedId],
        }),
      ]);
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
          <CheckSquare size={18} weight="bold" aria-hidden="true" />
          <span className="text-xs font-semibold uppercase tracking-wider">
            {text("DUYỆT KHAI BÁO NÔNG HỘ", "FARMER SPRAY REVIEWS")}
          </span>
        </div>
        <h1 className="mt-1 font-display text-2xl font-bold text-ink-primary">
          {text("Hàng đợi duyệt khai báo phun thuốc", "Farmer spray review queue")}
        </h1>
      </header>

      <Feedback error={reviews.error ?? detail.error ?? error} />
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-functional-balanced-border bg-functional-balanced-bg px-4 py-2 text-xs font-semibold text-accent-primary"
        >
          {notice}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]">
        <section className="space-y-2 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-4 text-xs shadow-xs dark:bg-surface-raised">
          <h2 className="font-display text-sm font-bold text-ink-primary">
            {text("Danh sách tờ khai", "Submissions")}
          </h2>
          {(reviews.data?.items ?? []).length === 0 ? (
            <p className="text-ink-secondary">
              {text("Không có tờ khai nào.", "No farmer submissions.")}
            </p>
          ) : (
            reviews.data?.items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className={`block w-full rounded-xl border p-3 text-left transition-colors ${
                  selectedId === item.id
                    ? "border-accent-primary bg-accent-primary/5"
                    : "border-ink-tertiary/15 hover:bg-surface-raised"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-ink-primary">
                    {item.id.slice(0, 8)}
                  </span>
                  <StatusBadge
                    status={reviewStatusBadge(item.status)}
                    label={item.status}
                    size="sm"
                  />
                </div>
                <p className="mt-1 text-[11px] text-ink-secondary">
                  rev {item.revisionNo} · {new Date(item.updatedAt).toLocaleString()}
                </p>
              </button>
            ))
          )}
          {(page > 1 || reviews.data?.hasMore) && (
            <div className="flex justify-between pt-2">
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
                disabled={!reviews.data?.hasMore}
                onClick={() => setPage(page + 1)}
                className="rounded-lg border border-ink-tertiary/25 px-3 py-1 font-semibold disabled:opacity-40"
              >
                {text("Trang sau", "Next")}
              </button>
            </div>
          )}
        </section>

        <section className="space-y-4 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 text-xs shadow-xs dark:bg-surface-raised">
          {!selectedId ? (
            <p className="text-ink-secondary">
              {text(
                "Chọn một tờ khai ở danh sách bên trái để xem chi tiết và ra quyết định.",
                "Select a submission on the left to inspect and record a decision.",
              )}
            </p>
          ) : detail.data ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-tertiary/15 pb-3">
                <h2 className="font-display text-base font-bold text-ink-primary">
                  {detail.data.submission.id}
                </h2>
                <StatusBadge
                  status={reviewStatusBadge(detail.data.submission.status)}
                  label={detail.data.submission.status}
                  size="sm"
                />
              </div>
              <pre className="max-h-56 overflow-auto rounded-xl bg-surface-raised/60 p-3 font-mono text-[11px]">
                {detail.data.submission.payload}
              </pre>
              {detail.data.candidates.length > 0 && (
                <div className="space-y-1">
                  <h3 className="font-semibold text-ink-secondary">
                    {text("Khai báo chính thức có thể trùng khớp", "Matching official declarations")}
                  </h3>
                  <ul className="space-y-1 text-[11px]">
                    {detail.data.candidates.map((c) => (
                      <li key={c.id} className="font-mono">
                        {c.id.slice(0, 8)} · {c.appliedOn}{" "}
                        {c.evidenceRef ? `· ${c.evidenceRef}` : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {detail.data.submission.status === "SUBMITTED" && (
                <form
                  onSubmit={(e) => void handleDecision(e)}
                  className="space-y-3 border-t border-ink-tertiary/15 pt-4"
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1">
                      <span className="block font-semibold text-ink-secondary">
                        {text("Quyết định", "Decision")}
                      </span>
                      <select
                        value={action}
                        onChange={(e) =>
                          setAction(e.target.value as FarmerReviewInput["action"])
                        }
                        className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
                      >
                        <option value="ACCEPT_NEW">ACCEPT_NEW</option>
                        <option value="LINK_EXISTING">LINK_EXISTING</option>
                        <option value="NEEDS_INFORMATION">NEEDS_INFORMATION</option>
                        <option value="REJECTED">REJECTED</option>
                      </select>
                    </label>
                    {action === "LINK_EXISTING" && (
                      <label className="space-y-1">
                        <span className="block font-semibold text-ink-secondary">
                          {text("Chọn khai báo hiện có", "Existing declaration")}
                        </span>
                        <select
                          required
                          value={existingDeclarationId}
                          onChange={(e) => setExistingDeclarationId(e.target.value)}
                          className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
                        >
                          <option value="">—</option>
                          {detail.data.candidates.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.id.slice(0, 8)} · {c.appliedOn}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                  <label className="block space-y-1">
                    <span className="block font-semibold text-ink-secondary">
                      {text("Lý do / ghi chú", "Reason / note")}
                      {reasonRequired ? " *" : ""}
                    </span>
                    <textarea
                      rows={2}
                      required={reasonRequired}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base p-2.5 dark:bg-surface-overlay"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={busy || (reasonRequired && !reason.trim())}
                    className="rounded-full bg-accent-primary px-5 py-2 font-semibold text-ink-inverse disabled:opacity-50"
                  >
                    {text("Lưu quyết định", "Submit decision")}
                  </button>
                </form>
              )}
              {detail.data.reviews.length > 0 && (
                <div className="space-y-1 border-t border-ink-tertiary/15 pt-3">
                  <h3 className="font-semibold text-ink-secondary">
                    {text("Lịch sử duyệt", "Review history")}
                  </h3>
                  <ul className="space-y-1 text-[11px]">
                    {detail.data.reviews.map((r) => (
                      <li key={r.id}>
                        <strong>{r.action}</strong> (rev {r.revisionNo})
                        {r.reason ? `: ${r.reason}` : ""} ·{" "}
                        {new Date(r.recordedAt).toLocaleString()}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
