export function localizeAuthError(
  error: unknown,
  language: string,
  fallback: string,
): string {
  const raw = error instanceof Error ? error.message : "";
  if (!raw) return fallback;
  if (language.startsWith("en")) {
    if (raw === "Tài khoản hoặc mật khẩu không đúng") {
      return "Invalid email or password.";
    }
    if (/^Lỗi máy chủ \((\d+)\)$/.test(raw)) {
      return raw.replace(/^Lỗi máy chủ/, "Server error");
    }
    return raw;
  }

  if (/smtp|mail server|email service|email delivery|unable to send email|failed to send.*email|not configured/i.test(raw)) {
    return "Dịch vụ gửi email (SMTP) chưa được cấu hình hoặc tạm thời không khả dụng. Vui lòng liên hệ quản trị viên.";
  }
  if (/invalid credentials|invalid email or password|unauthorized/i.test(raw)) {
    return "Email hoặc mật khẩu không chính xác.";
  }
  if (/invalid.*otp|expired.*otp|verification code|invalid code/i.test(raw)) {
    return "Mã xác nhận không hợp lệ hoặc đã hết hạn.";
  }
  if (/too many requests|rate limit/i.test(raw)) {
    return "Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.";
  }
  if (/account.*disabled|account.*inactive|locked/i.test(raw)) {
    return "Tài khoản đang bị khóa hoặc chưa được kích hoạt. Vui lòng liên hệ quản trị viên.";
  }
  if (/already exists|already registered|duplicate/i.test(raw)) {
    return "Địa chỉ email này đã được đăng ký trong hệ thống.";
  }
  return raw;
}
