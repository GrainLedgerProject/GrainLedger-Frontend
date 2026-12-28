const key = "grainledger:pending-farmer-invite";
const lifetimeMs = 30 * 60_000;

interface FarmerInvite {
  token: string;
  email?: string;
  name?: string;
}

let inMemory: { invite: FarmerInvite; expiresAt: number } | undefined;

export function readFarmerInvite(hash: string, search: string): FarmerInvite | undefined {
  const prefix = "#farmer-invite=";
  if (hash.startsWith(prefix)) {
    try {
      const parsed = JSON.parse(decodeURIComponent(hash.slice(prefix.length)));
      if (typeof parsed?.token === "string" && parsed.token.trim()) {
        return {
          token: parsed.token,
          email: typeof parsed.email === "string" ? parsed.email : undefined,
          name: typeof parsed.name === "string" ? parsed.name : undefined,
        };
      }
    } catch { /* An invalid direct link falls back to manual entry. */ }
    return undefined;
  }
  const token = new URLSearchParams(search).get("token");
  return token?.trim() ? { token } : undefined;
}

export function rememberFarmerInvite(invite: FarmerInvite): void {
  inMemory = { invite, expiresAt: Date.now() + lifetimeMs };
  try {
    sessionStorage.setItem(key, JSON.stringify(inMemory));
  } catch { /* In-app sign-in can still use the copy in memory. */ }
}

export function clearFarmerInvite(): void {
  inMemory = undefined;
  try {
    sessionStorage.removeItem(key);
  } catch { /* Storage may be unavailable. */ }
}

export function getPendingFarmerInvite(): FarmerInvite | undefined {
  let pending = inMemory;
  try {
    const saved = sessionStorage.getItem(key);
    if (saved) pending = JSON.parse(saved);
  } catch { /* Use the in-memory copy when storage is unavailable. */ }
  if (pending && pending.expiresAt > Date.now() && typeof pending.invite?.token === "string") {
    return pending.invite;
  }
  clearFarmerInvite();
}
