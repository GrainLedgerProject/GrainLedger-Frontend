import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Users } from "@phosphor-icons/react";
import { Link, useSearchParams } from "react-router-dom";
import { createFarmerCommand, farmerAccessEndpoints } from "@/api/farmerAccess";
import { procurementEndpoints } from "@/api/procurement";
import { pageItems } from "@/api/query";
import { useAuthStore } from "@/app/store/authStore";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { RecordQueryRefresh } from "@/shared/ui/RecordWorkspace";
import { StatusBadge, type StatusType } from "@/shared/ui/StatusBadge";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { fieldPaths } from "../paths";

function accessStatusBadge(status: string): StatusType {
  switch (status.toUpperCase()) {
    case "ACTIVE":
    case "ACCEPTED":
      return "BALANCED";
    case "PENDING":
      return "PENDING";
    case "REVOKED":
    case "EXPIRED":
      return "REJECTED";
    default:
      return "ACTIVE";
  }
}

interface SimpleFarmer {
  id: string;
  code: string;
  name: string;
  email?: string | null;
}

export function FarmerAccessPage() {
  const text = useWorkflowText();
  const cache = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const scopedFarmerId = searchParams.get("farmerId") || "";
  const user = useAuthStore((s) => s.user);
  const userKey = `${user?.id ?? "anon"}:${user?.organizationId ?? "none"}`;
  const [selectedFarmerId, setSelectedFarmerId] = useState("");
  const activeFarmerId = scopedFarmerId || selectedFarmerId;
  const [inviteEmailOverride, setInviteEmailOverride] = useState<string | null>(
    null,
  );
  const [selectedLinkId, setSelectedLinkId] = useState("");
  const [plotSeasonId, setPlotSeasonId] = useState("");
  const [startsOn, setStartsOn] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [endsOn, setEndsOn] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 4);
    return d.toISOString().slice(0, 10);
  });
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState("");

  const scopedFarmer = useQuery({
    queryKey: ["farmer-access-detail", userKey, scopedFarmerId],
    queryFn: async () =>
      (await procurementEndpoints.getFarmer(scopedFarmerId)) as SimpleFarmer,
    enabled: Boolean(scopedFarmerId),
  });
  const farmers = useQuery({
    queryKey: ["farmer-access-farmers", userKey],
    queryFn: async () =>
      pageItems<SimpleFarmer>(
        await procurementEndpoints.getFarmers({ pageSize: 100 }),
      ),
    enabled: !scopedFarmerId,
  });
  const links = useQuery({
    queryKey: ["farmer-access-links", userKey, scopedFarmerId || "all"],
    queryFn: () =>
      farmerAccessEndpoints.getLinks(
        scopedFarmerId ? { farmerId: scopedFarmerId } : undefined,
      ),
  });
  const invitations = useQuery({
    queryKey: ["farmer-access-invitations", userKey, scopedFarmerId || "all"],
    queryFn: () =>
      farmerAccessEndpoints.getInvitations(
        scopedFarmerId ? { farmerId: scopedFarmerId } : undefined,
      ),
  });
  const scopedPlots = useQuery({
    queryKey: ["farmer-access-plots", userKey, scopedFarmerId],
    queryFn: async () =>
      pageItems<{ id: string }>(
        await procurementEndpoints.getPlots({
          farmerId: scopedFarmerId,
          pageSize: 100,
        }),
      ),
    enabled: Boolean(scopedFarmerId),
  });
  const plotSeasons = useQuery({
    queryKey: ["farmer-access-plot-seasons", userKey],
    queryFn: () => procurementEndpoints.getPlotSeasons({ pageSize: 100 }),
  });

  const activeLinkId =
    selectedLinkId &&
    links.data?.items.some((link) => link.id === selectedLinkId)
      ? selectedLinkId
      : scopedFarmerId
        ? (links.data?.items.find((link) => link.status === "ACTIVE")?.id ??
          links.data?.items[0]?.id ??
          "")
        : "";

  const linkAssignments = useQuery({
    queryKey: ["farmer-access-link-assignments", userKey, activeLinkId],
    queryFn: () => farmerAccessEndpoints.getLinkAssignments(activeLinkId),
    enabled: Boolean(activeLinkId),
  });

  const effectiveInviteEmail =
    inviteEmailOverride ??
    (scopedFarmerId ? (scopedFarmer.data?.email ?? "") : "");

  const scopedPlotIds = scopedFarmerId
    ? new Set((scopedPlots.data ?? []).map((p) => p.id))
    : null;
  const availablePlotSeasons = (plotSeasons.data?.items ?? []).filter((ps) =>
    scopedPlotIds ? scopedPlotIds.has(ps.plotId) : true,
  );

  const refresh = async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: ["farmer-access-links", userKey] }),
      cache.invalidateQueries({
        queryKey: ["farmer-access-invitations", userKey],
      }),
      cache.invalidateQueries({
        queryKey: ["farmer-access-link-assignments", userKey],
      }),
    ]);
  };

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeFarmerId) return;
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      await farmerAccessEndpoints.inviteFarmer(
        createFarmerCommand({
          farmerId: activeFarmerId,
          email: effectiveInviteEmail.trim() || null,
        }),
      );
      if (!scopedFarmerId) setInviteEmailOverride(null);
      setNotice(
        text(
          "Đã gửi lời mời liên kết tài khoản nông hộ.",
          "Farmer invitation sent.",
        ),
      );
      await refresh();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeInvite = async (id: string) => {
    const r =
      reason.trim() ||
      text("Thu hồi bởi nhân viên thu mua", "Revoked by procurement staff");
    setBusy(true);
    setError(null);
    try {
      await farmerAccessEndpoints.revokeInvitation(
        id,
        createFarmerCommand({ reason: r }),
      );
      setNotice(text("Đã thu hồi lời mời.", "Invitation revoked."));
      await refresh();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeLink = async (id: string, version: number) => {
    const r =
      reason.trim() ||
      text("Thu hồi quyền truy cập nông hộ", "Revoked farmer access");
    setBusy(true);
    setError(null);
    try {
      await farmerAccessEndpoints.revokeLink(
        id,
        createFarmerCommand({ reason: r }, version),
      );
      setNotice(text("Đã thu hồi liên kết nông hộ.", "Farmer link revoked."));
      await refresh();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  };

  const handleAssign = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeLinkId || !plotSeasonId) return;
    setBusy(true);
    setError(null);
    try {
      await farmerAccessEndpoints.assignPlotSeason(
        activeLinkId,
        createFarmerCommand({ plotSeasonId, startsOn, endsOn }),
      );
      setPlotSeasonId("");
      setNotice(
        text("Đã phân công thửa - vụ cho nông hộ.", "Plot-season assigned."),
      );
      await refresh();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeAssignment = async (id: string, version: number) => {
    const r =
      reason.trim() ||
      text("Thu hồi phân công thửa - vụ", "Revoked plot-season assignment");
    setBusy(true);
    setError(null);
    try {
      await farmerAccessEndpoints.revokeAssignment(
        id,
        createFarmerCommand({ reason: r }, version),
      );
      setNotice(text("Đã thu hồi phân công.", "Assignment revoked."));
      await refresh();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  };

  const farmerHeading = scopedFarmer.data
    ? `${scopedFarmer.data.code} · ${scopedFarmer.data.name}`
    : scopedFarmerId;

  return (
    <div className="space-y-6 pb-8">
      <header className="space-y-2 border-b border-ink-tertiary/15 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-accent-primary">
            <span
              data-ui-detail="secondary"
              className="text-xs font-semibold uppercase tracking-wider"
            >
              {text(
                "QUẢN LÝ QUYỀN TRUY CẬP NÔNG HỘ",
                "FARMER ACCESS MANAGEMENT",
              )}
            </span>
          </div>
          {scopedFarmerId && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Link
                to={`${fieldPaths.farmers}?farmerId=${encodeURIComponent(scopedFarmerId)}`}
                className="inline-flex items-center gap-1 rounded-full border border-ink-tertiary/25 px-3 py-1 font-semibold text-ink-secondary hover:bg-surface-raised"
              >
                <ArrowLeft size={13} aria-hidden="true" />
                {text("Quay lại hồ sơ nông hộ", "Back to farmer profile")}
              </Link>
              <button
                type="button"
                onClick={() => {
                  const next = new URLSearchParams(searchParams);
                  next.delete("farmerId");
                  setSearchParams(next, { replace: true });
                  setSelectedLinkId("");
                  setInviteEmailOverride(null);
                }}
                className="rounded-full border border-ink-tertiary/25 px-3 py-1 font-semibold text-ink-secondary hover:bg-surface-raised"
              >
                {text("Xem tất cả nông hộ", "View all farmers")}
              </button>
            </div>
          )}
        </div>
        <div className="flex items-start justify-between gap-3">
          <h1 className="min-w-0 break-words font-display text-2xl font-bold text-ink-primary">
            {scopedFarmerId
              ? text(
                  `Quyền truy cập: ${farmerHeading}`,
                  `Access for ${farmerHeading}`,
                )
              : text(
                  "Mời & Phân công tài khoản nông hộ",
                  "Farmer invitations & access links",
                )}
          </h1>
          <RecordQueryRefresh
            queries={[scopedFarmer, farmers, links, invitations, scopedPlots, plotSeasons, linkAssignments]}
          />
        </div>
      </header>

      <Feedback
        error={scopedFarmer.error ?? links.error ?? invitations.error ?? error}
      />
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-functional-balanced-border bg-functional-balanced-bg px-4 py-2 text-xs font-semibold text-accent-primary"
        >
          {notice}
        </p>
      )}

      {scopedFarmerId && scopedFarmer.data && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent-primary/25 bg-accent-primary/5 p-4 text-xs">
          <div>
            <p className="font-semibold text-ink-primary">
              {scopedFarmer.data.code} · {scopedFarmer.data.name}
            </p>
            <p className="text-ink-secondary">
              {text("Email hồ sơ:", "Profile email:")}{" "}
              {scopedFarmer.data.email ||
                text(
                  "Chưa ghi nhận — nhập email bên dưới để gửi lời mời",
                  "Not recorded — enter an email below to invite",
                )}
            </p>
          </div>
          <span className="rounded-full bg-surface-base px-3 py-1 font-semibold text-accent-primary">
            {text("Đang xem đúng nông hộ", "Scoped to farmer")}
          </span>
        </div>
      )}

      <section className="space-y-3 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 text-xs shadow-xs dark:bg-surface-raised">
        <h2 className="font-display text-sm font-bold text-ink-primary">
          {text("Gửi lời mời liên kết tài khoản", "Send farmer invitation")}
        </h2>
        <form
          onSubmit={(e) => void handleInvite(e)}
          className="flex flex-wrap items-end gap-3"
        >
          {!scopedFarmerId && (
            <label className="min-w-[14rem] flex-1 space-y-1">
              <span className="block font-semibold text-ink-secondary">
                {text("Nông hộ", "Farmer")}
              </span>
              <select
                required
                value={selectedFarmerId}
                onChange={(e) => {
                  setSelectedFarmerId(e.target.value);
                  const match = farmers.data?.find(
                    (f) => f.id === e.target.value,
                  );
                  if (match?.email) setInviteEmailOverride(match.email);
                }}
                className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
              >
                <option value="">
                  {text("— Chọn nông hộ —", "— Select farmer —")}
                </option>
                {(farmers.data ?? []).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.code} · {f.name} {f.email ? `(${f.email})` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="min-w-[14rem] flex-1 space-y-1">
            <span className="block font-semibold text-ink-secondary">
              {text("Email nhận lời mời", "Invitation email")}
            </span>
            <input
              type="email"
              value={effectiveInviteEmail}
              onChange={(e) => setInviteEmailOverride(e.target.value)}
              placeholder="farmer@example.com"
              className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
            />
          </label>
          <button
            type="submit"
            disabled={busy || !activeFarmerId}
            className="h-9 rounded-full bg-accent-primary px-4 font-semibold text-ink-inverse disabled:opacity-50"
          >
            {text("Gửi lời mời", "Send invitation")}
          </button>
        </form>
        <label className="block max-w-md space-y-1">
          <span className="block font-semibold text-ink-secondary">
            {text("Lý do mặc định khi thu hồi", "Default reason when revoking")}
          </span>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={text(
              "Nhập lý do thu hồi...",
              "Enter revocation reason...",
            )}
            className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
          />
        </label>
      </section>

      <section className="space-y-3 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 text-xs shadow-xs dark:bg-surface-raised">
        <h2 className="font-display text-sm font-bold text-ink-primary">
          {text("Lời mời đã gửi", "Invitations")} (
          {invitations.data?.items.length ?? 0})
        </h2>
        <div className="space-y-2">
          {invitations.isPending ? (
            <GrainLoader
              size="sm"
              label={text("Đang tải lời mời...", "Loading invitations...")}
              className="py-4 text-ink-secondary"
            />
          ) : (invitations.data?.items ?? []).length === 0 ? (
            <p className="text-ink-secondary">
              {text("Chưa có lời mời nào.", "No invitations sent yet.")}
            </p>
          ) : (
            (invitations.data?.items ?? []).map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-tertiary/15 p-3"
              >
                <div>
                  <p className="font-semibold text-ink-primary">{inv.email}</p>
                  <p className="text-[11px] text-ink-secondary">
                    {text("Hết hạn", "Expires")}:{" "}
                    {new Date(inv.expiresAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    status={accessStatusBadge(inv.status)}
                    label={inv.status}
                    size="sm"
                  />
                  {inv.status === "PENDING" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRevokeInvite(inv.id)}
                      className="rounded-lg border border-accent-danger/30 px-2.5 py-1 font-semibold text-accent-danger disabled:opacity-50"
                    >
                      {text("Thu hồi", "Revoke")}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 text-xs shadow-xs dark:bg-surface-raised">
        <h2 className="font-display text-sm font-bold text-ink-primary">
          {text("Liên kết tài khoản nông hộ", "Active & past farmer links")} (
          {links.data?.items.length ?? 0})
        </h2>
        <div className="space-y-2">
          {links.isPending ? (
            <GrainLoader
              size="sm"
              label={text(
                "Đang tải tài khoản liên kết...",
                "Loading linked accounts...",
              )}
              className="py-4 text-ink-secondary"
            />
          ) : (links.data?.items ?? []).length === 0 ? (
            <p className="text-ink-secondary">
              {text("Chưa có liên kết tài khoản nào.", "No farmer links yet.")}
            </p>
          ) : (
            (links.data?.items ?? []).map((link) => (
              <div
                key={link.id}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 ${
                  activeLinkId === link.id
                    ? "border-accent-primary bg-accent-primary/5"
                    : "border-ink-tertiary/15"
                }`}
              >
                <div>
                  <button
                    type="button"
                    onClick={() => setSelectedLinkId(link.id)}
                    className="font-semibold text-accent-primary hover:underline"
                  >
                    {link.farmerCode} · {link.farmerName}
                  </button>
                  <p className="text-[11px] text-ink-secondary">{link.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    status={accessStatusBadge(link.status)}
                    label={link.status}
                    size="sm"
                  />
                  {link.status === "ACTIVE" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleRevokeLink(link.id, link.version)
                      }
                      className="rounded-lg border border-accent-danger/30 px-2.5 py-1 font-semibold text-accent-danger disabled:opacity-50"
                    >
                      {text("Thu hồi liên kết", "Revoke link")}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {activeLinkId && (
          <div className="space-y-3 rounded-xl border border-ink-tertiary/20 bg-surface-raised/40 p-4">
            <h3 className="font-semibold text-ink-primary">
              {text(
                "Phân công thửa - vụ của liên kết",
                "Link plot-season assignments",
              )}
            </h3>
            <form
              onSubmit={(e) => void handleAssign(e)}
              className="flex flex-wrap items-end gap-2"
            >
              <label className="min-w-[14rem] flex-1 space-y-1">
                <span className="block font-semibold text-ink-secondary">
                  {text("Thửa - vụ", "Plot-season")}
                </span>
                <select
                  required
                  value={plotSeasonId}
                  onChange={(e) => setPlotSeasonId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
                >
                  <option value="">
                    {text("— Chọn thửa - vụ —", "— Select plot-season —")}
                  </option>
                  {availablePlotSeasons.map((ps) => (
                    <option key={ps.id} value={ps.id}>
                      {ps.plotCode} · {ps.seasonName} ({ps.riceVariety})
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="block font-semibold text-ink-secondary">
                  {text("Từ ngày", "Starts on")}
                </span>
                <input
                  type="date"
                  required
                  value={startsOn}
                  onChange={(e) => setStartsOn(e.target.value)}
                  className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 dark:bg-surface-overlay"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-semibold text-ink-secondary">
                  {text("Đến ngày", "Ends on")}
                </span>
                <input
                  type="date"
                  required
                  value={endsOn}
                  onChange={(e) => setEndsOn(e.target.value)}
                  className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 dark:bg-surface-overlay"
                />
              </label>
              <button
                type="submit"
                disabled={busy || !plotSeasonId}
                className="h-9 rounded-full bg-accent-primary px-4 font-semibold text-ink-inverse disabled:opacity-50"
              >
                {text("Phân công", "Assign")}
              </button>
            </form>
            <ul className="divide-y divide-ink-tertiary/10">
              {(linkAssignments.data?.items ?? []).map((a) => (
                <li
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <span>
                    <span className="font-mono">
                      {a.code || a.plotSeasonId.slice(0, 8)}
                    </span>{" "}
                    · {a.startsOn} → {a.endsOn} ({a.status})
                  </span>
                  {a.status === "ACTIVE" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleRevokeAssignment(a.id, a.version)
                      }
                      className="rounded-lg border border-accent-danger/30 px-2 py-0.5 font-semibold text-accent-danger disabled:opacity-50"
                    >
                      {text("Thu hồi", "Revoke")}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
