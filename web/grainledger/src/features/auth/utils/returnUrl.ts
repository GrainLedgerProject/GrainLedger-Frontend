export function sanitizeInternalReturnUrl(target: string | null): string {
  if (!target) return "";
  const trimmed = target.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    trimmed.startsWith("/sign-in") ||
    ![...trimmed].every((char) => char >= " " && char.charCodeAt(0) !== 127)
  ) {
    return "";
  }
  try {
    const parsed = new URL(trimmed, window.location.origin);
    if (parsed.origin !== window.location.origin) return "";
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "";
  }
}
