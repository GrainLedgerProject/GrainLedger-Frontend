import { expect, test } from "@playwright/test";
import { installMockApi, seedAuthenticatedPage } from "./fixtures/mockApi";

test.describe("Mill stock filter, receiving, and operations journey", () => {
  test("filters stock by rice variety, inspects lot modal, and records processing operation", async ({
    context,
    page,
  }) => {
    await installMockApi(context, "MILL_OPERATOR");
    await seedAuthenticatedPage(page, "MILL_OPERATOR");

    await page.goto("/stock");
    await expect(
      page.getByRole("button", { name: "DRY-ST25-01" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "DRY-OM18-01" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "BLD-MIX-01" }),
    ).toBeVisible();

    const varietyFilter = page.getByLabel("Giống lúa");
    await varietyFilter.selectOption("var-st25");
    await expect(page).toHaveURL(/riceVariety=var-st25/);
    await expect(
      page.getByRole("button", { name: "DRY-ST25-01" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "DRY-OM18-01" }),
    ).toBeHidden();

    await varietyFilter.selectOption("__MIXED__");
    await expect(
      page.getByRole("button", { name: "BLD-MIX-01" }),
    ).toBeVisible();

    await varietyFilter.selectOption("");
    await page
      .getByRole("row", { name: /DRY-ST25-01/ })
      .getByRole("button", { name: "Xem chi tiết" })
      .click();
    await expect(
      page.getByRole("dialog", { name: "DRY-ST25-01" }),
    ).toBeVisible();

    // Navigate to receiving tasks
    await page.goto("/mill/receiving");
    await expect(page.getByText("PRC-2026-001")).toBeVisible();

    // Navigate to new processing operation
    await page.goto("/mill/operations/new");
    await page.getByLabel("Thiết bị chế biến").selectOption("eq-1");
    await page.getByLabel("Vị trí lưu đầu ra").selectOption("loc-2");
    await page.locator("#lot-silo-select").selectOption("lot-st25");
    await page.locator("#input-mass-field").fill("100");
    await page.locator("#head-rice-field").fill("100");
    await page
      .getByRole("button", { name: /Kiểm tra & Ghi vào sổ cái/i })
      .click();
    await expect(page.getByText("OP-2026-01", { exact: true })).toBeVisible();
  });
});
