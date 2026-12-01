import { GrainLoader } from "@/shared/ui/GrainLoader";
import { authEndpoints } from "@/api/auth";
import { localizeAuthError } from "../utils/localizeAuthError";
import {
  ArrowLeft,
  CheckCircle,
  EnvelopeSimple,
  ShieldCheck,
} from "@phosphor-icons/react";
import React, { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

export const ForgotPasswordPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const formId = useId();
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isReset, setIsReset] = useState(false);
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setError(null);
    try {
      // The server deliberately returns the same accepted response for known and unknown addresses.
      await authEndpoints.forgotPassword({ email: email.trim() });
      setIsSubmitted(true);
    } catch (requestError) {
      setError(
        localizeAuthError(
          requestError,
          i18n.language,
          t(
            "auth.forgotPasswordError",
            "Không thể gửi yêu cầu khôi phục. Vui lòng thử lại.",
          ),
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetPassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await authEndpoints.resetPassword({ email: email.trim(), otp, newPassword: password });
      setPassword("");
      setOtp("");
      setIsReset(true);
    } catch (cause) {
      setError(
        localizeAuthError(
          cause,
          i18n.language,
          t("auth.resetPasswordError", "Không thể đặt lại mật khẩu."),
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };
  const fieldClass = "w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary dark:bg-surface-raised";

  return (
    <div className="min-h-screen bg-parchment-grain flex flex-col justify-center items-center p-4 sm:p-6 selection:bg-accent-primary/20 selection:text-accent-primary">
      <div className="w-full max-w-md bg-surface-base dark:bg-surface-raised border border-ink-tertiary/20 rounded-xl shadow-lg p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3 border-b border-ink-tertiary/15 pb-4">
          <div className="w-10 h-10 rounded-lg bg-accent-primary text-white flex items-center justify-center shrink-0">
            <img src="/favicon.svg" alt="GrainLedger" className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-xl  font-bold text-ink-primary">
              {t("auth.forgotPasswordTitle", "Khôi phục mật khẩu")}
            </h1>
            <p className="text-xs text-ink-secondary">
              {t(
                "auth.forgotPasswordSubtitle",
                "Yêu cầu đặt lại mật khẩu an toàn qua email",
              )}
            </p>
          </div>
        </div>

        {isReset ? (
          <div className="space-y-4">
            <p role="status" className="text-sm text-accent-primary">
              {t("auth.resetPasswordComplete", "Đã đặt lại mật khẩu. Hãy đăng nhập bằng mật khẩu mới.")}
            </p>
            <Link className="text-sm font-semibold text-accent-primary hover:underline" to="/sign-in">
              {t("auth.backToSignIn", "Quay lại đăng nhập")}
            </Link>
          </div>
        ) : isSubmitted ? (
          <div className="space-y-4">
            <div className="p-4 rounded-md bg-functional-balanced-bg border border-functional-balanced-border text-accent-primary text-sm space-y-2">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle size={20} weight="fill" />
                <span>
                  {t("auth.requestReceived", "Yêu cầu đã được tiếp nhận")}
                </span>
              </div>
              <p className="text-xs text-ink-secondary leading-relaxed">
                {t(
                  "auth.forgotPasswordSuccessDesc",
                  "Nếu địa chỉ email đã được đăng ký trong hệ thống GrainLedger, mã xác nhận khôi phục sẽ được gửi tới hộp thư trong giây lát.",
                )}{" "}
                <strong className="font-mono text-ink-primary">{email}</strong>
              </p>
            </div>

            <div className="p-3 rounded-md bg-surface-raised dark:bg-surface-overlay border border-ink-tertiary/20 text-xs text-ink-tertiary space-y-1">
              <span className="font-semibold text-ink-secondary flex items-center gap-1">
                <ShieldCheck size={14} />
                {t("auth.securityRuleTitle", "Chính sách bảo vệ tài khoản")}
              </span>
              <p className="text-xs">
                {t(
                  "auth.forgotPasswordPrivacy",
                  "Để bảo vệ quyền riêng tư của khách hàng và nhà máy, hệ thống không tiết lộ email có tồn tại hay không.",
                )}
              </p>
            </div>

            <form onSubmit={resetPassword} className="space-y-3">
              {error && <p role="alert" className="rounded-md bg-functional-rejected-bg p-3 text-xs text-accent-danger">{error}</p>}
              <label htmlFor={`${formId}-otp`} className="block text-xs font-semibold text-ink-secondary">
                {t("auth.resetOtpLabel", "Mã OTP gồm 6 chữ số")}
              </label>
              <input className={fieldClass} id={`${formId}-otp`} type="text" inputMode="numeric" autoComplete="one-time-code"
                required pattern="[0-9]{6}" maxLength={6} value={otp} onChange={event => setOtp(event.target.value)} />
              <label htmlFor={`${formId}-password`} className="block text-xs font-semibold text-ink-secondary">
                {t("auth.resetNewPasswordLabel", "Mật khẩu mới")}
              </label>
              <input className={fieldClass} id={`${formId}-password`} type="password" autoComplete="new-password"
                required minLength={12} maxLength={128} aria-describedby={`${formId}-password-help`}
                value={password} onChange={event => setPassword(event.target.value)} />
              <p id={`${formId}-password-help`} className="text-xs text-ink-secondary">
                {t("auth.resetPasswordRequirements", "Dùng từ 12 ký tự, gồm chữ hoa, chữ thường, chữ số và ký hiệu.")}
              </p>
              <button type="submit" disabled={isSubmitting} className="w-full rounded-md bg-accent-primary px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
                {t("auth.resetPasswordButton", "Đặt lại mật khẩu")}
              </button>
              <button type="button" disabled={isSubmitting} onClick={() => { setOtp(""); setPassword(""); setError(null); setIsSubmitted(false); }}
                className="text-xs font-semibold text-ink-secondary hover:text-ink-primary">
                {t("auth.resetRequestNewCode", "Yêu cầu mã mới")}
              </button>
            </form>

            <Link
              to="/sign-in"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-surface-raised dark:bg-surface-overlay hover:bg-surface-overlay text-ink-primary font-semibold text-xs border border-ink-tertiary/20 transition-colors"
            >
              <ArrowLeft size={14} />
              {t("auth.backToSignIn", "Quay lại trang Đăng nhập")}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-xs text-ink-secondary leading-relaxed">
              {t(
                "auth.forgotPasswordDesc",
                "Nhập địa chỉ email tài khoản đã được cấp quyền. Chúng tôi sẽ gửi mã OTP để bạn tiến hành tạo mật khẩu mới.",
              )}
            </p>

            {error && (
              <p role="alert" className="rounded-md border border-functional-rejected-border bg-functional-rejected-bg px-3 py-2 text-xs text-accent-danger">
                {error}
              </p>
            )}

            <div>
              <label htmlFor={`${formId}-email`} className="block text-xs font-semibold text-ink-secondary mb-1">
                {t("auth.emailLabel", "Địa chỉ email")}
              </label>
              <div className="relative">
                <input
                  id={`${formId}-email`}
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t("auth.emailPlaceholder", "ten.ban@congty.com")}
                  className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 pl-9 text-xs text-ink-primary dark:bg-surface-raised"
                />
                <EnvelopeSimple
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-accent-primary text-white font-semibold text-sm hover:bg-accent-primary-dim transition-colors shadow-xs disabled:opacity-60"
            >
              {isSubmitting ? (
                <GrainLoader
                  size="sm"
                  label={t("auth.sendingCode", "Đang gửi mã...")}
                />
              ) : (
                <span>{t("auth.sendOtpButton", "Gửi mã khôi phục")}</span>
              )}
            </button>

            <div className="pt-2 text-center">
              <Link
                to="/sign-in"
                className="inline-flex items-center gap-1.5 text-xs text-ink-secondary hover:text-ink-primary font-medium"
              >
                <ArrowLeft size={14} />
                {t("auth.backToSignIn", "Quay lại đăng nhập")}
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
