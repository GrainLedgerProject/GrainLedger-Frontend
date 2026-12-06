import { expect, test } from "@playwright/test";
import { installMockApi, seedAuthenticatedPage } from "./fixtures/mockApi";

test.describe("Auth & RBAC journey", () => {
  test("validates sign-in, rejects bad credentials, and restores deep-link returnUrl after login", async ({
    context,
    page,
  }) => {
    await installMockApi(context);

    await page.goto("/stock?riceVariety=var-st25");
    await expect(page).toHaveURL(/\/sign-in\?returnUrl=/);

    await page.getByLabel("Địa chỉ email").fill("viewer@grainledger.test");
    await page.locator("#password").fill("WrongPass123!");
    await page.getByRole("button", { name: "Đăng nhập" }).click();
    await expect(page.getByRole("alert")).toContainText(
      "Tài khoản hoặc mật khẩu không đúng",
    );

    await page.locator("#password").fill("ValidPass123!");
    await page.getByRole("button", { name: "Đăng nhập" }).click();

    await expect(page).toHaveURL(/\/stock\?riceVariety=var-st25/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Tồn kho sổ cái" }),
    ).toBeVisible();
  });

  test("blocks AUTHORIZED_STOCK_VIEWER from admin routes via RBAC guard", async ({
    context,
    page,
  }) => {
    await installMockApi(context, "AUTHORIZED_STOCK_VIEWER");
    await seedAuthenticatedPage(page, "AUTHORIZED_STOCK_VIEWER");

    await page.goto("/admin/customers");
    await expect(
      page.getByText(/Không có quyền truy cập|truy cập bị từ chối/i),
    ).toBeVisible();
  });
});
