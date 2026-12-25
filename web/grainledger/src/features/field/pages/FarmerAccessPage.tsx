import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Users } from "@phosphor-icons/react";
import {
  createFarmerCommand,
  farmerAccessEndpoints,
} from "@/api/farmerAccess";
import { procurementEndpoints } from "@/api/procurement";
import { pageItems } from "@/api/query";
import { useAuthStore } from "@/app/store/authStore";
import { StatusBadge, type StatusType } from "@/shared/ui/StatusBadge";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";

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
  const user = useAuthStore((s) => s.user);
  const userKey = `${user?.id ?? "anon"}:${user?.organizationId ?? "none"}`;
  const [farmerId, setFarmerId] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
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

  const farmers = useQuery({
    queryKey: ["farmer-access-farmers", userKey],
    queryFn: async () =>
      pageItems<SimpleFarmer>(
        await procurementEndpoints.getFarmers({ pageSize: 100 }),
      ),
  });
  const links = useQuery({
    queryKey: ["farmer-access-links", userKey],
    queryFn: () => farmerAccessEndpoints.getLinks(),
  });
  const invitations = useQuery({
    queryKey: ["farmer-access-invitations", userKey],
    queryFn: () => farmerAccessEndpoints.getInvitations(),
  });
  const plotSeasons = useQuery({
    queryKey: ["farmer-access-plot-seasons", userKey],
    queryFn: () => procurementEndpoints.getPlotSeasons({ pageSize: 100 }),
  });
  const linkAssignments = useQuery({
    queryKey: ["farmer-access-link-assignments", userKey, selectedLinkId],
    queryFn: () => farmerAccessEndpoints.getLinkAssignments(selectedLinkId),
    enabled: Boolean(selectedLinkId),
  });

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
    if (!farmerId) return;
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      await farmerAccessEndpoints.inviteFarmer(
        createFarmerCommand({
          farmerId,
          email: inviteEmail.trim() || null,
        }),
      );
      setInviteEmail("");
      setNotice(text("Đã gửi lời mời liên kết tài khoản nông hộ.", "Farmer invitation sent."));
      await refresh();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeInvite = async (id: string) => {
    const r = reason.trim() || text("Thu hồi bởi nhân viên thu mua", "Revoked by procurement staff");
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
    const r = reason.trim() || text("Thu hồi quyền truy cập nông hộ", "Revoked farmer access");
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
    if (!selectedLinkId || !plotSeasonId) return;
    setBusy(true);
    setError(null);
    try {
      await farmerAccessEndpoints.assignPlotSeason(
        selectedLinkId,
        createFarmerCommand({ plotSeasonId, startsOn, endsOn }),
      );
      setNotice(text("Đã phân công thửa - vụ cho nông hộ.", "Plot-season assigned."));
      await refresh();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeAssignment = async (id: string, version: number) => {
    const r = reason.trim() || text("Thu hồi phân công thửa - vụ", "Revoked plot-season assignment");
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

  return (
    <div className="space-y-6 pb-8">
      <header className="border-b border-ink-tertiary/15 pb-4">
        <div className="flex items-center gap-2 text-accent-primary">
          <Users size={18} weight="bold" aria-hidden="true" />
          <span className="text-xs font-semibold uppercase tracking-wider">
            {text("QUẢN LÝ QUYỀN TRUY CẬP NÔNG HỘ", "FARMER ACCESS MANAGEMENT")}
          </span>
        </div>
        <h1 className="mt-1 font-display text-2xl font-bold text-ink-primary">
          {text("Mời & Phân công tài khoản nông hộ", "Farmer invitations & access links")}
        </h1>
      </header>

      <Feedback error={links.error ?? invitations.error ?? error} />
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-functional-balanced-border bg-functional-balanced-bg px-4 py-2 text-xs font-semibold text-accent-primary"
        >
          {notice}
        </p>
      )}

      <section className="space-y-3 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 text-xs shadow-xs dark:bg-surface-raised">
        <h2 className="font-display text-sm font-bold text-ink-primary">
          {text("Gửi lời mời liên kết tài khoản", "Send farmer invitation")}
        </h2>
        <form onSubmit={(e) => void handleInvite(e)} className="flex flex-wrap items-end gap-3">
          <label className="min-w-[14rem] flex-1 space-y-1">
            <span className="block font-semibold text-ink-secondary">
              {text("Nông hộ", "Farmer")}
            </span>
            <select
              required
              value={farmerId}
              onChange={(e) => {
                setFarmerId(e.target.value);
                const match = farmers.data?.find((f) => f.id === e.target.value);
                if (match?.email) setInviteEmail(match.email);
              }}
              className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
            >
              <option value="">{text("— Chọn nông hộ —", "— Select farmer —")}</option>
              {(farmers.data ?? []).map((f) => (
                <option key={f.id} value={f.id}>
                  {f.code} · {f.name} {f.email ? `(${f.email})` : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-[14rem] flex-1 space-y-1">
            <span className="block font-semibold text-ink-secondary">
              {text("Email nhận lời mời", "Invitation email")}
            </span>
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="farmer@example.com"
              className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
            />
          </label>
          <button
            type="submit"
            disabled={busy || !farmerId}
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
            placeholder={text("Nhập lý do thu hồi...", "Enter revocation reason...")}
            className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
          />
        </label>
      </section>

      <section className="space-y-3 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 text-xs shadow-xs dark:bg-surface-raised">
        <h2 className="font-display text-sm font-bold text-ink-primary">
          {text("Lời mời đã gửi", "Invitations")} ({invitations.data?.items.length ?? 0})
        </h2>
        <div className="space-y-2">
          {(invitations.data?.items ?? []).map((inv) => (
            <div
              key={inv.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-tertiary/15 p-3"
            >
              <div>
                <p className="font-semibold text-ink-primary">{inv.email}</p>
                <p className="text-[11px] text-ink-secondary">
                  {text("Hết hạn", "Expires")}: {new Date(inv.expiresAt).toLocaleString()}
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
          ))}
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 text-xs shadow-xs dark:bg-surface-raised">
        <h2 className="font-display text-sm font-bold text-ink-primary">
          {text("Liên kết tài khoản nông hộ", "Active & past farmer links")} ({links.data?.items.length ?? 0})
        </h2>
        <div className="space-y-2">
          {(links.data?.items ?? []).map((link) => (
            <div
              key={link.id}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 ${
                selectedLinkId === link.id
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
                    onClick={() => void handleRevokeLink(link.id, link.version)}
                    className="rounded-lg border border-accent-danger/30 px-2.5 py-1 font-semibold text-accent-danger disabled:opacity-50"
                  >
                    {text("Thu hồi liên kết", "Revoke link")}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {selectedLinkId && (
          <div className="space-y-3 rounded-xl border border-ink-tertiary/20 bg-surface-raised/40 p-4">
            <h3 className="font-semibold text-ink-primary">
              {text("Phân công thửa - vụ của liên kết", "Link plot-season assignments")}
            </h3>
            <form onSubmit={(e) => void handleAssign(e)} className="flex flex-wrap items-end gap-2">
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
                  <option value="">{text("— Chọn thửa - vụ —", "— Select plot-season —")}</option>
                  {(plotSeasons.data?.items ?? []).map((ps) => (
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
                    <span className="font-mono">{a.plotSeasonId.slice(0, 8)}</span> ·{" "}
                    {a.startsOn} → {a.endsOn} ({a.status})
                  </span>
                  {a.status === "ACTIVE" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRevokeAssignment(a.id, a.version)}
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
