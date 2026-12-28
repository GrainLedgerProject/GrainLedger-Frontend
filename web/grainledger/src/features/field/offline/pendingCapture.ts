import { ApiError } from "@/api/client";

export function loadPendingCapture<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

export function clearPendingCapture(key: string) {
  try { localStorage.removeItem(key); } catch { /* Storage can be restricted. */ }
}

export async function submitPendingCapture<T, TResult>(
  key: string, request: T, send: (request: T) => Promise<TResult>,
): Promise<TResult> {
  try { localStorage.setItem(key, JSON.stringify(request)); } catch { /* In-memory retry is still available. */ }
  try {
    const result = await send(request);
    clearPendingCapture(key);
    return result;
  } catch (error) {
    if (captureWasRejected(error)) clearPendingCapture(key);
    throw error;
  }
}

export function captureWasRejected(error: unknown) {
  return error instanceof ApiError && [400, 403, 404, 409, 412, 422].includes(error.status);
}
