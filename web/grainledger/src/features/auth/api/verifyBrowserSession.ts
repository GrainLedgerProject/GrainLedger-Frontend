import { authEndpoints } from "@/api/auth";
import { ApiError } from "@/api/client";
import { useAuthStore } from "@/app/store/authStore";
import { toUserProfile } from "./sessionUser";

export async function verifyBrowserSession() {
  const { sessionVersion } = useAuthStore.getState();
  useAuthStore.setState({ isLoading: true, sessionVerificationUnavailable: false });
  try {
    if (!navigator.onLine) throw new ApiError(0, "Browser offline");
    const user = await authEndpoints.getSession(true);
    if (useAuthStore.getState().sessionVersion === sessionVersion) {
      useAuthStore.getState().restoreBrowserSession(toUserProfile(user));
    }
  } catch (error: unknown) {
    if (useAuthStore.getState().sessionVersion !== sessionVersion) return;
    if (error instanceof ApiError && error.status === 401) {
      useAuthStore.getState().logout();
      return;
    }
    useAuthStore.setState({
      isLoading: false,
      isAuthenticated: false,
      sessionVerificationUnavailable: true,
    });
  }
}
