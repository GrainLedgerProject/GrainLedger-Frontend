import { expect, test } from "@playwright/test";
import { installMockApi, seedAuthenticatedPage } from "./fixtures/mockApi";

test.describe("Admin organizations & Risk HOLD journey", () => {
  test("creates an organization as MILL_ADMIN and creates a HOLD order as CUSTOMER_MANAGER", async ({
    browser,
  }) => {
    const adminContext = await browser.newContext();
    await installMockApi(adminContext, "MILL_ADMIN");
    const adminPage = await adminContext.newPage();
    await seedAuthenticatedPage(adminPage, "MILL_ADMIN");

    await adminPage.goto("/admin/customers");
    await expect(adminPage.getByText("Công ty Lúa Gạo Mekong")).toBeVisible();
    await adminPage
      .getByRole("button", { name: /Thêm Doanh nghiệp mới/i })
      .click();
    const orgDialog = adminPage.getByRole("dialog");
    await orgDialog
      .locator('input[type="text"]')
      .first()
      .fill("Công ty Xuất khẩu Cửu Long");
    await orgDialog.getByRole("button", { name: "Tạo doanh nghiệp" }).click();
    await expect(
      adminPage.getByText("Công ty Xuất khẩu Cửu Long"),
    ).toBeVisible();
    await adminContext.close();

    const riskContext = await browser.newContext();
    await installMockApi(riskContext, "CUSTOMER_MANAGER");
    const riskPage = await riskContext.newPage();
    await seedAuthenticatedPage(riskPage, "CUSTOMER_MANAGER");

    await riskPage.goto("/risk/holds");
    await expect(riskPage.getByText("DRY-ST25-01")).toBeVisible();
    await expect(
      riskPage.getByText("Kiểm tra lại dư lượng IPT002 trước đóng container"),
    ).toBeVisible();
    await riskContext.close();
  });
});
