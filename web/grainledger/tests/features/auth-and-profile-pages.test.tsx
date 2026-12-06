import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import i18n from "@/app/i18n";
import { FeedbackHost } from "@/app/layout/FeedbackHost";
import { useAuthStore } from "@/app/store/authStore";
import { useFeedbackStore } from "@/app/store/feedbackStore";
import { useUiStore } from "@/app/store/uiStore";
import { authEndpoints } from "@/api/auth";
import { authApi } from "@/features/auth/api/authApi";
import { AcceptInvitationPage } from "@/features/auth/pages/AcceptInvitationPage";
import { ChangePasswordPage } from "@/features/auth/pages/ChangePasswordPage";
import { EditProfilePage } from "@/features/auth/pages/EditProfilePage";
import { RegisterPage } from "@/features/auth/pages/RegisterPage";
import { SignInPage } from "@/features/auth/pages/SignInPage";
import { LandingPage } from "@/features/landing/pages/LandingPage";

function LocationEcho() {
  const loc = useLocation();
  return <div data-testid="loc">{loc.pathname + loc.search}</div>;
}

function renderWithRouter(ui: React.ReactNode, initialEntry = "/") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <FeedbackHost />
        {ui}
        <LocationEcho />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Auth, Landing, and Profile pages", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("vi");
    useUiStore.setState({ language: "vi", theme: "light" });
    useAuthStore.setState({
      isAuthenticated: false,
      isLoading: false,
      user: null,
      accessToken: null,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useFeedbackStore.setState({ toasts: [], confirmDialog: null });
    useAuthStore.setState({
      isAuthenticated: false,
      isLoading: false,
      user: null,
      accessToken: null,
    });
  });

  it("renders LandingPage and redirects ?authError queries to SignInPage", () => {
    const view = renderWithRouter(
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/sign-in" element={<SignInPage />} />
      </Routes>,
      "/",
    );
    expect(screen.getAllByText(/GrainLedger/i).length).toBeGreaterThan(0);

    view.unmount();
    renderWithRouter(
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/sign-in" element={<SignInPage />} />
      </Routes>,
      "/?authError=access_denied",
    );
    expect(screen.getByTestId("loc").textContent).toBe(
      "/sign-in?authError=access_denied",
    );
  });

  it("validates SignInPage inputs, rejects invalid credentials, and navigates safely on success", async () => {
    const loginSpy = vi
      .spyOn(authApi, "login")
      .mockRejectedValueOnce(new Error("Invalid email or password"))
      .mockResolvedValueOnce({
        user: {
          id: "u-stock",
          email: "viewer@grainledger.test",
          displayName: "Stock Viewer",
          role: "AUTHORIZED_STOCK_VIEWER",
          organizationId: "org-1",
          isActive: true,
          permissions: ["stock.read"],
        },
        tokens: {
          access: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1LXN0b2NrIn0.sig",
          refresh: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJyZWYifQ.sig",
        },
      });

    renderWithRouter(
      <Routes>
        <Route path="/sign-in" element={<SignInPage />} />
        <Route path="/stock" element={<h1>Stock Destination</h1>} />
      </Routes>,
      "/sign-in?returnUrl=%2Fstock%3FriceVariety%3Dvar-st25",
    );

    const form = screen.getByLabelText("Mật khẩu").closest("form")!;
    fireEvent.submit(form);
    await waitFor(() =>
      expect(form.querySelectorAll(".text-accent-danger").length).toBeGreaterThan(0),
    );
    expect(loginSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Địa chỉ email"), {
      target: { value: "viewer@grainledger.test" },
    });
    fireEvent.change(screen.getByLabelText("Mật khẩu"), {
      target: { value: "123" },
    });
    fireEvent.submit(form);
    await waitFor(() =>
      expect(screen.queryAllByText(/8|ký tự/i).length).toBeGreaterThan(0),
    );
    expect(loginSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Mật khẩu"), {
      target: { value: "Password@1234" },
    });
    fireEvent.submit(form);
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Email hoặc mật khẩu không chính xác.",
    );

    fireEvent.submit(form);
    await screen.findByRole("heading", { name: "Stock Destination" });
    expect(screen.getByTestId("loc").textContent).toBe(
      "/stock?riceVariety=var-st25",
    );
  });

  it("completes two-step registration and shows API error when verification fails", async () => {
    const startSpy = vi
      .spyOn(authEndpoints, "register")
      .mockResolvedValueOnce({
        registrationId: "reg-1",
        email: "new@grainledger.test",
        expiresIn: 600,
      });
    const verifySpy = vi
      .spyOn(authEndpoints, "verifyEmail")
      .mockRejectedValueOnce(new Error("Invalid verification code"))
      .mockResolvedValueOnce({
        id: "u-new",
        email: "new@grainledger.test",
        displayName: "New User",
        role: "AUTHORIZED_STOCK_VIEWER",
        hasAssignedRole: false,
        isActive: true,
        permissions: [],
      });

    renderWithRouter(
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
      </Routes>,
      "/register",
    );

    fireEvent.change(screen.getByLabelText("Họ và tên"), {
      target: { value: "Nguyễn Văn Mới" },
    });
    fireEvent.change(screen.getByLabelText("Địa chỉ email"), {
      target: { value: "new@grainledger.test" },
    });
    fireEvent.change(screen.getByLabelText("Mật khẩu mới"), {
      target: { value: "StrongPass#2026" },
    });
    fireEvent.submit(screen.getByLabelText("Họ và tên").closest("form")!);

    await waitFor(() => expect(startSpy).toHaveBeenCalledTimes(1));
    const otpInput = await screen.findByLabelText(/Mã xác minh|OTP/i);
    fireEvent.change(otpInput, { target: { value: "123456" } });
    fireEvent.submit(otpInput.closest("form")!);

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Mã xác nhận không hợp lệ",
    );

    fireEvent.submit(otpInput.closest("form")!);
    await waitFor(() => expect(verifySpy).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("status")).toBeTruthy();
  });

  it("renders AcceptInvitationPage and ChangePasswordPage links", () => {
    const inv = renderWithRouter(
      <Routes>
        <Route path="/invite" element={<AcceptInvitationPage />} />
      </Routes>,
      "/invite",
    );
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
    inv.unmount();

    renderWithRouter(
      <Routes>
        <Route path="/settings/security" element={<ChangePasswordPage />} />
      </Routes>,
      "/settings/security",
    );
    expect(
      screen.getByRole("link", { name: /Đặt lại mật khẩu/i }),
    ).toBeTruthy();
  });

  it("validates EditProfilePage, saves profile changes, and confirms sign-out everywhere", async () => {
    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: "tok",
      user: {
        id: "u-mgr",
        email: "mgr@grainledger.test",
        displayName: "Trần An",
        phoneNumber: "0901234567",
        role: "CUSTOMER_MANAGER",
        organizationId: "org-1",
        organizationName: "Cty A",
        isActive: true,
        permissions: ["export-orders.read"],
      },
    });
    const updateSpy = vi
      .spyOn(authApi, "updateProfile")
      .mockResolvedValueOnce({
        id: "u-mgr",
        email: "mgr@grainledger.test",
        displayName: "Trần Bình An",
        phoneNumber: "0912345678",
        role: "CUSTOMER_MANAGER",
        organizationId: "org-1",
        organizationName: "Cty A",
        isActive: true,
        permissions: ["export-orders.read"],
      });
    const logoutSpy = vi.spyOn(authApi, "logout").mockResolvedValue();

    renderWithRouter(
      <Routes>
        <Route path="/settings/profile" element={<EditProfilePage />} />
        <Route path="/sign-in" element={<h1>Signed Out</h1>} />
      </Routes>,
      "/settings/profile",
    );

    const nameInput = screen.getByDisplayValue("Trần An");
    fireEvent.change(nameInput, { target: { value: "A" } });
    fireEvent.submit(nameInput.closest("form")!);
    expect(await screen.findByText(/2 ký tự|ít nhất/i)).toBeTruthy();
    expect(updateSpy).not.toHaveBeenCalled();

    fireEvent.change(nameInput, { target: { value: "Trần Bình An" } });
    fireEvent.change(screen.getByDisplayValue("0901234567"), {
      target: { value: "0912345678" },
    });
    fireEvent.submit(nameInput.closest("form")!);

    await waitFor(() =>
      expect(updateSpy).toHaveBeenCalledWith({
        displayName: "Trần Bình An",
        phoneNumber: "0912345678",
      }),
    );
    expect(
      await screen.findByText("Thông tin cá nhân đã được lưu."),
    ).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "Đăng xuất trên mọi thiết bị" }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Đăng xuất mọi thiết bị" }),
    );
    await waitFor(() => expect(logoutSpy).toHaveBeenCalledWith(true));
    await screen.findByRole("heading", { name: "Signed Out" });
  });
});
