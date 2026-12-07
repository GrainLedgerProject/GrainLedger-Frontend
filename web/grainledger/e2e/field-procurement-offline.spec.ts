import { expect, test } from "@playwright/test";
import { installMockApi, seedAuthenticatedPage } from "./fixtures/mockApi";

test.describe("Field procurement & offline sync journey", () => {
  test("creates farmer, captures online procurement, queues offline receipt, and syncs back online", async ({
    context,
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem("grainledger_procurement_sync_mode", "manual");
    });
    await installMockApi(context, "CUSTOMER_PROCUREMENT_OFFICER");
    await seedAuthenticatedPage(page, "CUSTOMER_PROCUREMENT_OFFICER");

    // 1. Register a farmer
    await page.goto("/field/farmers/new");
    await expect(page.getByText("Nguyễn Văn An")).toBeVisible();
    await page.getByRole("button", { name: /Thêm Nông hộ mới/i }).click();
    const farmerDialog = page.getByRole("dialog");
    await farmerDialog.locator('input[type="text"]').first().fill("Lê Thị Bình");
    await farmerDialog.getByRole("button", { name: /Lưu|Đăng ký|Tạo/i }).click();
    await expect(page.getByRole("button", { name: "Lê Thị Bình" })).toBeVisible();

    // 2. Capture online receipt
    await page.goto("/field/receipts/new");
    await expect(page.getByText("PRC-2026-001")).toBeVisible();
    await page.getByRole("button", { name: /Lập Phiếu Thu Mua mới/i }).click();

    const receiptDialog = page.getByRole("dialog");
    const selects = receiptDialog.locator("select");
    await selects.nth(0).selectOption("farmer-1");
    await selects.nth(1).selectOption("site-1|loc-1");
    await selects.nth(2).selectOption("ps-1");
    await receiptDialog.getByPlaceholder("VD: 5000").fill("1800");
    await selects.nth(3).selectOption("KG");
    await receiptDialog.getByPlaceholder("VD: 24.5").fill("21.5");
    await receiptDialog.locator('button[type="submit"]').click();
    await expect(page.getByText("PRC-2026-002")).toBeVisible();

    // 3. Go offline and queue a receipt
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await expect(
      page.getByText(/Chế độ hiện trường ngoại tuyến/i),
    ).toBeVisible();

    await page.getByRole("button", { name: /Lập Phiếu Thu Mua mới/i }).click();
    const offlineDialog = page.getByRole("dialog");
    const offlineSelects = offlineDialog.locator("select");
    await offlineSelects.nth(0).selectOption("farmer-1");
    await offlineSelects.nth(1).selectOption("site-1|loc-1");
    await offlineSelects.nth(2).selectOption("ps-1");
    await offlineDialog.getByPlaceholder("VD: 5000").fill("950");
    await offlineSelects.nth(3).selectOption("KG");
    await offlineDialog.getByPlaceholder("VD: 24.5").fill("22");
    await offlineDialog.locator('button[type="submit"]').click();
    await expect(page.getByText(/950\s*kg/i).first()).toBeVisible();

    // 4. Reconnect online, open sync queue, and sync queued item
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.getByRole("link", { name: "Đồng bộ / Hàng đợi" }).click();
    await expect(page).toHaveURL(/\/field\/sync/);
    await expect(page.getByText(/950\s*KG.*Độ ẩm\s*22%/)).toBeVisible();

    await page.getByRole("button", { name: /Đồng bộ \(1\)/ }).click();
    await expect(page.getByText("Không còn phiếu chờ")).toBeVisible();
  });
});
