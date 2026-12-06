import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/app/store/authStore";
import { useDraftStore } from "@/app/store/draftStore";
import {
  currentOfflineOwnerKey,
  selectSessionOwner,
  selectSessionScope,
} from "@/app/store/sessionOwner";
import { localizeAuthError } from "@/features/auth/utils/localizeAuthError";
import {
  hasExplicitTimezoneOffset,
  toExplicitOffsetIso,
} from "@/features/catalogs/model/mrlDate";
import {
  exportHistoryEventLabel,
  formatExportEventActor,
  formatExportOrderEventDetail,
  formatFindingLimit,
  formatResidueBound,
  trimDecimalText,
} from "@/features/export/model/blendCodeLabels";
import {
  allocationPercent,
  containerStatus,
  massLabel,
  planStatus,
  shippingDate,
  sumMass,
} from "@/features/export/model/exportPresentation";
import {
  clearAuthCookies,
  COOKIE_KEYS,
  deleteCookie,
  getCookie,
  setCookie,
} from "@/shared/utils/cookies";
import { formatApiDate, formatDisplayDate } from "@/shared/utils/dayjs";
import {
  decodeJwtPayload,
  extractUserProfileFromJwt,
  isJwtExpired,
  isJwtValidFormat,
} from "@/shared/utils/jwt";
import { logger } from "@/shared/utils/logger";
import {
  balanceSnap,
  pageTransition,
  scaleIn,
  staggerItem,
  staggerList,
  traceReveal,
} from "@/shared/utils/motion";

function encodeBase64Url(obj: object): string {
  const json = JSON.stringify(obj);
  const base64 = btoa(unescape(encodeURIComponent(json)));
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function makeJwt(payload: object): string {
  return `${encodeBase64Url({ alg: "HS256", typ: "JWT" })}.${encodeBase64Url(payload)}.sig`;
}

describe("Shared utilities, stores, and domain formatters", () => {
  beforeEach(() => {
    localStorage.clear();
    clearAuthCookies();
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      accessToken: null,
      sessionVersion: 0,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("formats display dates and API ISO dates using dayjs helpers", () => {
    expect(formatDisplayDate("")).toBe("");
    expect(formatDisplayDate("2026-12-06")).toBe("06/12/2026");
    expect(formatDisplayDate("2026-12-06T14:30:00", "DD/MM/YYYY HH:mm")).toBe(
      "06/12/2026 14:30",
    );
    expect(formatApiDate("")).toBeNull();
    expect(formatApiDate("2026-12-06T14:30:00")).toBe("2026-12-06");
  });

  it("sets, reads, deletes, and clears auth cookies", () => {
    setCookie("custom_key", "hello world", 7);
    expect(getCookie("custom_key")).toBe("hello world");
    deleteCookie("custom_key");
    expect(getCookie("custom_key")).toBeNull();

    setCookie(COOKIE_KEYS.ACCESS_TOKEN, "tok-1");
    setCookie(COOKIE_KEYS.REFRESH_TOKEN, "ref-1");
    setCookie(COOKIE_KEYS.USER, "user-1");
    setCookie(COOKIE_KEYS.USER_SESSION, "sess-1");
    clearAuthCookies();

    expect(getCookie(COOKIE_KEYS.ACCESS_TOKEN)).toBeNull();
    expect(getCookie(COOKIE_KEYS.REFRESH_TOKEN)).toBeNull();
    expect(getCookie(COOKIE_KEYS.USER)).toBeNull();
    expect(getCookie(COOKIE_KEYS.USER_SESSION)).toBeNull();
  });

  it("validates JWT structure, expiry buffer, and reconstructs UserProfile", () => {
    expect(isJwtValidFormat("a.b.c")).toBe(true);
    expect(isJwtValidFormat("invalid")).toBe(false);
    expect(isJwtValidFormat(null)).toBe(false);
    expect(decodeJwtPayload("bad.token")).toBeNull();

    const validExp = Math.floor(Date.now() / 1000) + 3600;
    const validToken = makeJwt({
      sub: "user-42",
      email: "mgr@grainledger.test",
      name: "Nguyễn Quản Lý",
      role: "CUSTOMER_MANAGER",
      organizationId: "org-9",
      organizationName: "Cty Lúa Gạo",
      permissions: ["export-orders.read", "blend.approve"],
      exp: validExp,
    });

    expect(isJwtExpired(validToken)).toBe(false);
    expect(extractUserProfileFromJwt(validToken)).toEqual({
      id: "user-42",
      email: "mgr@grainledger.test",
      displayName: "Nguyễn Quản Lý",
      role: "CUSTOMER_MANAGER",
      hasAssignedRole: true,
      organizationId: "org-9",
      organizationName: "Cty Lúa Gạo",
      isActive: true,
      permissions: ["export-orders.read", "blend.approve"],
    });

    const nearExpiry = makeJwt({
      sub: "user-42",
      role: "MILL_ADMIN",
      exp: Math.floor(Date.now() / 1000) + 5,
    });
    expect(isJwtExpired(nearExpiry, 15)).toBe(true);
    expect(extractUserProfileFromJwt(makeJwt({ sub: "no-role" }))).toBeNull();
  });

  it("invokes logger methods and exports motion variants without throwing", () => {
    expect(() => {
      logger.info("info message");
      logger.warn("warn message");
      logger.error("error message");
    }).not.toThrow();

    expect(pageTransition).toHaveProperty("animate");
    expect(staggerList).toHaveProperty("animate");
    expect(staggerItem).toHaveProperty("animate");
    expect(scaleIn).toHaveProperty("exit");
    expect(balanceSnap).toHaveProperty("animate");
    expect(traceReveal).toHaveProperty("animate");
  });

  it("scopes drafts per authenticated owner and organization in draftStore", () => {
    useDraftStore.getState().saveDraft("op-form", { mass: 120 });
    expect(currentOfflineOwnerKey()).toBeNull();
    expect(useDraftStore.getState().hasDraft("op-form")).toBe(false);

    useAuthStore.setState({
      user: {
        id: "u1",
        organizationId: "org-a",
        email: "u1@test",
        displayName: "U1",
        role: "MILL_OPERATOR",
        isActive: true,
        permissions: ["conversions.write"],
      },
      sessionVersion: 1,
    });
    expect(selectSessionOwner(useAuthStore.getState())).toBe("org-a:u1");
    expect(selectSessionScope(useAuthStore.getState())).toContain("org-a:u1");

    useDraftStore.getState().saveDraft("op-form", { mass: 250 });
    expect(useDraftStore.getState().hasDraft("op-form")).toBe(true);
    expect(useDraftStore.getState().getDraft<{ mass: number }>("op-form")).toEqual({
      mass: 250,
    });

    useAuthStore.setState({
      user: {
        id: "u2",
        organizationId: "org-b",
        email: "u2@test",
        displayName: "U2",
        role: "MILL_OPERATOR",
        isActive: true,
        permissions: [],
      },
      sessionVersion: 2,
    });
    expect(useDraftStore.getState().getDraft("op-form")).toBeNull();

    useAuthStore.setState({
      user: {
        id: "u1",
        organizationId: "org-a",
        email: "u1@test",
        displayName: "U1",
        role: "MILL_OPERATOR",
        isActive: true,
        permissions: ["conversions.write"],
      },
      sessionVersion: 1,
    });
    useDraftStore.getState().clearDraft("op-form");
    expect(useDraftStore.getState().hasDraft("op-form")).toBe(false);
  });

  it("localizes auth errors and formats MRL timestamps", () => {
    expect(
      localizeAuthError(new Error("Invalid email or password"), "vi", "Fallback"),
    ).toBe("Email hoặc mật khẩu không chính xác.");
    expect(
      localizeAuthError(new Error("SMTP connection refused"), "vi", "Fallback"),
    ).toContain("SMTP");
    expect(
      localizeAuthError(new Error("Too many requests"), "vi", "Fallback"),
    ).toContain("quá nhiều yêu cầu");
    expect(
      localizeAuthError(
        new Error("Tài khoản hoặc mật khẩu không đúng"),
        "en",
        "Fallback",
      ),
    ).toBe("Invalid email or password.");
    expect(
      localizeAuthError(new Error("Lỗi máy chủ (503)"), "en", "Fallback"),
    ).toBe("Server error (503)");
    expect(localizeAuthError(null, "vi", "Fallback")).toBe("Fallback");

    expect(hasExplicitTimezoneOffset("2026-12-06T10:00:00Z")).toBe(true);
    expect(hasExplicitTimezoneOffset("2026-12-06T10:00:00+07:00")).toBe(true);
    expect(hasExplicitTimezoneOffset("2026-12-06T10:00")).toBe(false);
    expect(toExplicitOffsetIso("2026-12-06T10:00:00Z")).toBe(
      "2026-12-06T10:00:00Z",
    );
    expect(toExplicitOffsetIso("2026-12-06T10:00")).toMatch(
      /^2026-12-06T10:00:00[+-]\d{2}:\d{2}$/,
    );
    expect(() => toExplicitOffsetIso("  ")).toThrow(/required/i);
  });

  it("formats export presentation values, event history labels, and residue bounds accurately", () => {
    const viText = (vi: string) => vi;
    const enText = (_vi: string, en: string) => en;

    expect(massLabel("10000.25", "vi")).toBe("10.000,25");
    expect(massLabel("10000.25", "en")).toBe("10,000.25");
    expect(sumMass(["10.5", "4.25"])).toBe("14.75");
    expect(allocationPercent("9999", "10000")).toBe(99.9);
    expect(allocationPercent("10000", "10000")).toBe(100);
    expect(shippingDate("2026-12-06", "vi")).toBe("06/12/2026");

    expect(containerStatus("CLOSED").type).toBe("CLOSED");
    expect(
      planStatus({
        id: "p1",
        orderId: "o1",
        containerId: "c1",
        specificationId: "s1",
        versionNo: 1,
        version: 1,
        status: "DRAFT",
        targetMassKg: "100",
        targetProductIdentity: "HEAD_RICE",
        demandSnapshot: "",
        createdAt: "",
        cancelledAt: null,
        demandCurrent: true,
        canCancel: true,
        hasProposal: true,
      }).type,
    ).toBe("PENDING");

    expect(exportHistoryEventLabel("BLEND_PLAN_DRAFT_CREATED", viText)).toBe(
      "Tạo bản nháp phương án phối trộn",
    );
    expect(exportHistoryEventLabel("CUSTOM_FUTURE_EVENT", enText)).toBe(
      "Custom future event",
    );
    expect(
      formatExportOrderEventDetail(
        "BLEND_PLAN_DRAFT_CREATED",
        JSON.stringify({ planId: "uuid", versionNo: 3 }),
        viText,
      ),
    ).toBe("Phiên bản v3");
    expect(formatExportEventActor("Unknown user", viText)).toBe(
      "Người dùng hệ thống",
    );
    expect(trimDecimalText("12.5000")).toBe("12.5");
    expect(formatFindingLimit("RESIDUE_LIMIT", "0.500")).toBe("≤ 0.5");
    expect(formatResidueBound(null, "0.10", "mg/kg")).toBe("≤ 0.1 mg/kg");
  });
});
