import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle, EnvelopeOpen } from "@phosphor-icons/react";
import { authEndpoints } from "@/api/auth";
import {
  createFarmerCommand,
  farmerAccessEndpoints,
} from "@/api/farmerAccess";
import { toUserProfile } from "@/features/auth/api/sessionUser";
import { useAuthStore } from "@/app/store/authStore";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { dashboardPaths } from "@/features/dashboard/paths";

function readInitialInvite(): { token: string; email?: string; name?: string } {
  if (typeof window === "undefined") return { token: "" };
  const hash = window.location.hash;
  if (hash.startsWith("#farmer-invite=")) {
    try {
      const parsed = JSON.parse(
        decodeURIComponent(hash.slice("#farmer-invite=".length)),
      ) as { token?: string; email?: string; name?: string };
      return {
        token: parsed.token ?? "",
        email: parsed.email,
        name: parsed.name,
      };
    } catch {
      return { token: "" };
    }
  }
  const params = new URLSearchParams(window.location.search);
  return { token: params.get("token") ?? "" };
}

export function FarmerAcceptInvitePage() {
  const text = useWorkflowText();
  const navigate = useNavigate();
  const setUser = useAuthStore((s) => s.setUser);
  const [invite] = useState(readInitialInvite);
  const [token, setToken] = useState(invite.token);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = token.trim();
    if (!cleaned) return;
    setSubmitting(true);
    setError(null);
    try {
      await farmerAccessEndpoints.acceptInvitation(
        createFarmerCommand({ token: cleaned }),
      );
      const session = await authEndpoints.getSession();
      setUser(toUserProfile(session));
      setSuccess(true);
      navigate(dashboardPaths.home, { replace: true });
    } catch (cause) {
      setError(cause);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-6 py-6">
      <header className="space-y-1 border-b border-ink-tertiary/15 pb-4">
        <div className="flex items-center gap-2 text-accent-primary">
          <EnvelopeOpen size={20} weight="bold" aria-hidden="true" />
          <span className="text-xs font-semibold uppercase tracking-wider">
            {text("LIÊN KẾT TÀI KHOẢN NÔNG HỘ", "FARMER ACCOUNT LINKING")}
          </span>
        </div>
        <h1 className="font-display text-2xl font-bold text-ink-primary">
          {text("Chấp nhận lời mời nông hộ", "Accept farmer invitation")}
        </h1>
        <p className="text-xs text-ink-secondary">
          {text(
            "Xác nhận mã mời từ đơn vị thu mua để kích hoạt vai trò Nông hộ và truy cập các thửa ruộng được phân công.",
            "Confirm your invitation code from the purchasing company to activate the Farmer role and access assigned plots.",
          )}
        </p>
      </header>

      <section className="space-y-4 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 shadow-xs dark:bg-surface-raised">
        {(invite.name || invite.email) && (
          <div className="rounded-xl border border-accent-primary/25 bg-accent-primary/5 p-3 text-xs text-ink-primary">
            {invite.name && (
              <p>
                {text("Nông hộ", "Farmer")}: <strong>{invite.name}</strong>
              </p>
            )}
            {invite.email && (
              <p className="text-ink-secondary">
                Email: <span className="font-mono">{invite.email}</span>
              </p>
            )}
          </div>
        )}

        <Feedback error={error} pending={submitting} />

        {success && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-functional-balanced-border bg-functional-balanced-bg p-3 text-xs font-semibold text-accent-primary"
          >
            <CheckCircle size={18} weight="fill" aria-hidden="true" />
            <span>
              {text(
                "Đã kích hoạt vai trò Nông hộ thành công.",
                "Farmer role activated successfully.",
              )}
            </span>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <label className="block space-y-1.5 text-xs">
            <span className="font-semibold text-ink-secondary">
              {text("Mã lời mời (token)", "Invitation token")}
            </span>
            <input
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder={text(
                "Dán mã lời mời từ email...",
                "Paste invitation token from email...",
              )}
              className="h-10 w-full rounded-xl border border-ink-tertiary/25 bg-surface-base px-3 font-mono text-xs text-ink-primary dark:bg-surface-overlay"
            />
          </label>
          <button
            type="submit"
            disabled={submitting || !token.trim()}
            className="inline-flex min-h-10 items-center justify-center rounded-full bg-accent-primary px-5 py-2 text-xs font-semibold text-ink-inverse hover:bg-accent-primary-dim disabled:opacity-50"
          >
            {submitting
              ? text("Đang xác nhận...", "Accepting...")
              : text("Chấp nhận lời mời", "Accept invitation")}
          </button>
        </form>
      </section>
    </div>
  );
}
