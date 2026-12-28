import { expect, test } from "@playwright/test";
import { createWorkflowState, installWorkflowMockApi, seedWorkflowPage, WF_IDS } from "./fixtures/workflowMockApi";

test("returns to a farmer invitation after signing in without putting its token in the sign-in URL", async ({ page }) => {
  const token = "synthetic-farmer-invitation";
  const email = "farmer@example.test";
  const pending = { id: "invited-user", email, displayName: "Nông hộ thử nghiệm", role: null, isActive: true, permissions: [] };
  const mockToken = [
    Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url"),
    Buffer.from(JSON.stringify({ sub: pending.id, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url"),
    "synthetic-signature",
  ].join(".");
  let accepted: string | undefined;
  await page.route("**/health", (route) => route.fulfill({ json: { status: "ok" } }));
  await page.route("**/api/**", (route) => {
    switch (new URL(route.request().url()).pathname) {
      case "/api/auth/login":
        return route.fulfill({ json: { accessToken: mockToken, refreshToken: "mock-refresh", user: pending } });
      case "/api/auth/csrf":
        return route.fulfill({ json: { token: "synthetic-csrf" } });
      case "/api/farmer-access/invitations/accept":
        accepted = route.request().postDataJSON().payload.token;
        return route.fulfill({ json: { id: "farmer-link", role: "Farmer" } });
      case "/api/auth/session":
        return route.fulfill({ json: { ...pending, role: "Farmer", permissions: ["farmer.self.read", "farmer.submissions.write"] } });
      default:
        return route.fulfill({ json: { items: [] } });
    }
  });
  await page.goto(`/#farmer-invite=${encodeURIComponent(JSON.stringify({ token, email }))}`);
  await expect(page).toHaveURL(/\/sign-in\?returnUrl=/, { timeout: 25_000 });
  expect(page.url()).not.toContain(token);
  // Returning to sign-in after account verification can lose the return URL.
  await page.goto("/sign-in");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill("Synthetic-test-password1!");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/farmer\/accept-invite$/, { timeout: 15_000 });
  await expect(page.getByLabel("Mã lời mời (token)")).toHaveValue(token);
  await page.getByRole("button", { name: "Chấp nhận lời mời", exact: true }).click();
  await expect(page).toHaveURL(/\/home$/);
  expect(accepted).toBe(token);
  expect(await page.evaluate(() => sessionStorage.getItem("grainledger:pending-farmer-invite"))).toBeNull();
});

test("completes screening on an offline receipt before sending it to the server", async ({ context, page }) => {
  const role = "CUSTOMER_PROCUREMENT_OFFICER";
  await installWorkflowMockApi(context, createWorkflowState(role));
  await seedWorkflowPage(page, role);
  await page.addInitScript(() => localStorage.setItem("grainledger_procurement_sync_mode", "manual"));
  let registered: { items: Array<{ measuredValue: string; harvestedOn: string; preharvestReviewId: string }> } | undefined;
  await page.route("**/api/preharvest/policy", (route) =>
    route.fulfill({ json: { requireReviewForProcurement: true, version: 1 } }));
  await page.route("**/api/crop-calendar/plot-seasons/*", (route) =>
    route.fulfill({ json: { milestones: [{ kind: "HARVEST_REPORTED", date: "2026-12-03", revision: 1 }], events: [], warnings: [] } }));
  const favorable = { id: "review-offline-1", status: "ELIGIBLE_FOR_SAMPLING", harvestOn: "2026-12-03" };
  await page.route("**/api/preharvest/reviews?*", (route) => route.fulfill({ json: { items: [] } }));
  await page.route("**/api/preharvest/quick-check", (route) => route.fulfill({ json: favorable }));
  await page.route((url) => url.pathname === "/api/procurements", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    registered = route.request().postDataJSON().payload;
    return route.fulfill({ status: 201, json: { id: "receipt-after-screening", code: "PRC-SCREENED" } });
  });

  await page.goto("/field/receipts/new");
  const create = page.getByRole("button", { name: "Lập Phiếu Thu Mua mới" });
  const draft = page.getByRole("dialog", { name: "Lập Phiếu Thu Mua Lúa Tươi Mới" });
  // Warm the lookup data before disconnecting at the weighing site.
  await create.click();
  await expect(draft.getByLabel("Điểm cân bờ ruộng & Trạm tiếp nhận").locator("option").nth(1)).toBeAttached();
  await draft.getByRole("button", { name: "Đóng phiếu thu mua" }).click();
  await context.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await expect(page.getByText(/Chế độ hiện trường ngoại tuyến/i)).toBeVisible();
  await create.click();
  const selects = draft.locator("select");
  await selects.nth(0).selectOption(WF_IDS.farmer1);
  await selects.nth(1).selectOption(`${WF_IDS.site1}|${WF_IDS.locReceiving}`);
  await selects.nth(2).selectOption(WF_IDS.plotSeason1);
  await draft.getByPlaceholder("VD: 5000").fill("1200");
  await selects.nth(3).selectOption("KG");
  await draft.getByPlaceholder("VD: 24.5").fill("23");
  await draft.getByRole("button", { name: "Lập Phiếu & Tạo Lô Nguồn" }).click();
  await expect(draft).toBeHidden();
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await page.getByRole("link", { name: "Đồng bộ / Hàng đợi" }).click();
  await page.getByRole("button", { name: "Đồng bộ (1)", exact: true }).click();
  await expect(page.getByText("CẦN BỔ SUNG", { exact: true })).toBeVisible();
  expect(registered).toBeUndefined();
  await page.getByRole("button", { name: "Bổ sung thông tin" }).click();
  const completion = page.getByRole("dialog", { name: "Bổ sung thông tin thu mua" });
  await expect(completion.getByLabel("Ngày thu hoạch thực tế")).toHaveValue("2026-12-03");
  await completion.getByRole("button", { name: "Kiểm tra điều kiện thu mua" }).click();
  await expect(completion.getByText(/#review-o/)).toBeVisible();
  await completion.getByRole("button", { name: "Lưu thông tin bổ sung" }).click();
  await expect(completion).toBeHidden();
  await page.getByRole("button", { name: "Đồng bộ (1)", exact: true }).click();
  await expect(page.getByText("Không còn phiếu chờ")).toBeVisible();
  expect(registered?.items[0]).toMatchObject({
    measuredValue: "1200", harvestedOn: "2026-12-03", preharvestReviewId: favorable.id,
  });
});
