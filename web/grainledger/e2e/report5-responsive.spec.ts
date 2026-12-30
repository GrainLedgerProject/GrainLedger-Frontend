import { expect, test, type Locator, type Page } from "@playwright/test";
import { createWorkflowState, installWorkflowMockApi, seedWorkflowPage, WF_IDS } from "./fixtures/workflowMockApi";

async function expectPageFits(page: Page) {
  await expect.poll(() => page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    scrollX: window.scrollX,
  }))).toEqual({ overflow: 0, scrollX: 0 });
}

async function expectControlFits(control: Locator, width: number) {
  await expect(control).toBeVisible();
  const bounds = (await control.boundingBox())!;
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 1);
}

for (const viewport of [{ width: 375, height: 812 }, { width: 1440, height: 900 }]) {
  test.describe(`Report 5 · ${viewport.width}px`, () => {
    test.use({ viewport });

    test("FE-02 keeps long order and container pickers inside the viewport", async ({ page, context }) => {
      const role = "CUSTOMER_MANAGER";
      const state = createWorkflowState(role, { seedExportOrder: true });
      Object.assign(state.exportOrders[0], {
        code: "EXP-20261203-0001-SHIPMENT-LONG-2026",
        requiredMassKg: "25000.000000",
        shippingFrom: "2026-12-28",
        shippingTo: "2027-01-15",
      });
      await installWorkflowMockApi(context, state);
      await seedWorkflowPage(page, role);
      await page.goto("/risk/container-trace");
      const order = page.getByRole("button", { name: "Chọn theo đơn xuất khẩu" });
      const container = page.getByRole("button", { name: "Chọn container theo mã" });
      await expectControlFits(order, viewport.width);
      await expectControlFits(container, viewport.width);
      await order.press("Enter");
      const option = page.getByRole("option", { name: /EXP-20261203-0001/ });
      await expectControlFits(option, viewport.width);
      const orderSearch = page.getByRole("searchbox", { name: /Tìm mã đơn xuất khẩu/ });
      await expect(orderSearch).toBeFocused();
      await orderSearch.press("ArrowDown");
      await expect(option).toBeFocused();
      await option.press("Enter");
      await expect(container).toBeEnabled();
      await expectControlFits(order, viewport.width);
      await expectControlFits(container, viewport.width);
      await container.click();
      const search = page.getByRole("searchbox", { name: /Tìm mã container/ });
      await search.fill("000006");
      await expectControlFits(page.getByRole("option", { name: /CTN-20261203-000006/ }), viewport.width);
      await expectPageFits(page);
      await search.press("Escape");
      await expect(container).toBeFocused();
      await container.click();
      await page.getByRole("option", { name: /CTN-20261203-000006/ }).click();
      await expect(page.getByText("Đã đóng niêm").first()).toBeVisible();
      await expectPageFits(page);
    });

    test("FE-03 limits horizontal scrolling to the receipt table", async ({ page, context }) => {
      const role = "CUSTOMER_PROCUREMENT_OFFICER";
      await installWorkflowMockApi(context, createWorkflowState(role));
      await seedWorkflowPage(page, role);
      await page.goto(`/field/receipts/${WF_IDS.receipt1}`);
      const lot = page.getByRole("button", { name: "RAW-20261203-000063" });
      await expectControlFits(lot, viewport.width);
      await expectPageFits(page);
      await lot.click();
      const dialog = page.getByRole("dialog", { name: "RAW-20261203-000063" });
      const detail = dialog.getByRole("link", { name: "Mở trang chi tiết" });
      await expectControlFits(detail, viewport.width);
      await expectPageFits(page);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expectPageFits(page);
      await lot.click();
      await detail.click();
      await expect(page).toHaveURL(new RegExp(`/field/source-lots/${WF_IDS.sourceLot1}`));
      await expectPageFits(page);
    });

    test("FE-04 opens stock details without scrolling the document horizontally", async ({ page, context }) => {
      const role = "MILL_OPERATOR";
      await installWorkflowMockApi(context, createWorkflowState(role));
      await seedWorkflowPage(page, role);
      await page.goto("/stock");
      const lot = page.getByRole("row", { name: /DRY-20261203-000063/ });
      await expect(lot).toBeVisible();
      const detail = lot.getByRole("button", { name: "Xem chi tiết" });
      await expectPageFits(page);
      await detail.scrollIntoViewIfNeeded();
      await expectControlFits(detail, viewport.width);
      await expectPageFits(page);
      await detail.click();
      const dialog = page.getByRole("dialog", { name: "DRY-20261203-000063" });
      await expectControlFits(dialog, viewport.width);
      await dialog.locator("summary", { hasText: "Thành phần lô nguồn" }).click();
      await expect(dialog.getByText("RAW-20261203-000063")).toBeVisible();
      await expectPageFits(page);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expectPageFits(page);
    });
  });
}
