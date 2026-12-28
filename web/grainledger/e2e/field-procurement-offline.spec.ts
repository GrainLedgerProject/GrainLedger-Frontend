import { expect, test } from "@playwright/test";
import { createWorkflowState, installWorkflowMockApi, seedWorkflowPage } from "./fixtures/workflowMockApi";

test("loads farmers before health recovers and syncs an offline registration once after reload", async ({ context, page }) => {
  test.setTimeout(90_000);
  const role = "CUSTOMER_PROCUREMENT_OFFICER";
  const state = createWorkflowState(role);
  await installWorkflowMockApi(context, state);
  await seedWorkflowPage(page, role);

  let backendHealthy = false;
  let backendReachable = true;
  await context.route("**/health", (route) => route.fulfill({
    status: backendHealthy ? 200 : 503,
    json: { ok: backendHealthy },
  }));
  await context.route("**/api/**", (route) =>
    backendReachable ? route.fallback() : route.abort("internetdisconnected"),
  );
  const registrations: Array<{ clientOperationId: string }> = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/api/farmers") {
      registrations.push(request.postDataJSON());
    }
  });

  await page.goto("/field/farmers/new");
  await expect(page.getByRole("button", { name: "Hà Văn Khải" })).toBeVisible();

  backendReachable = false;
  await context.setOffline(true);
  await page.getByRole("button", { name: "Thêm Nông hộ mới" }).click();
  const dialog = page.getByRole("dialog", { name: "Đăng ký nông hộ" });
  await dialog.getByLabel("Họ và tên Nông dân *").fill("Nguyễn Văn An Offline");
  await dialog.getByRole("button", { name: "Đăng ký" }).click();
  const farmer = page.getByRole("row", { name: /Nguyễn Văn An Offline/ });
  await expect(farmer.getByText("Chờ đồng bộ")).toBeVisible();
  expect(registrations).toHaveLength(0);

  // Restore the app shell connection while the backend health probe is still failing.
  await context.setOffline(false);
  await page.reload();
  await expect(farmer.getByText("Chờ đồng bộ")).toBeVisible();
  expect(registrations).toHaveLength(0);
  await page.goto("/field/sync");
  await expect(page.getByRole("heading", { name: "Nông hộ chờ đồng bộ (1)" })).toBeVisible();
  await expect(page.getByText("Nguyễn Văn An Offline")).toBeVisible();

  backendHealthy = true;
  backendReachable = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByRole("heading", { name: "Nông hộ chờ đồng bộ (0)" })).toBeVisible();
  await page.goto("/field/farmers/new");
  await expect(page.getByRole("button", { name: "Nguyễn Văn An Offline" })).toHaveCount(1);
  await expect(farmer.getByText("Chờ đồng bộ")).toHaveCount(0);
  expect(registrations).toHaveLength(1);
  expect(registrations[0].clientOperationId).toMatch(/^[\da-f-]{36}$/i);
});
