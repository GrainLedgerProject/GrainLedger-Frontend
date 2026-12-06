import { expect, test } from "@playwright/test";
import { installMockApi, seedAuthenticatedPage } from "./fixtures/mockApi";

test.describe("Export orders & blend proposal review journey", () => {
  test("displays readable order history events and approves a proposed blend plan", async ({
    context,
    page,
  }) => {
    await installMockApi(context, "CUSTOMER_MANAGER");
    await seedAuthenticatedPage(page, "CUSTOMER_MANAGER");

    await page.goto("/export/orders");
    await expect(page.getByText("EXP-2026-001", { exact: true }).first()).toBeVisible();

    await page
      .getByRole("button", { name: /Xem đơn.*EXP-2026-001/ })
      .click();
    const orderDialog = page.getByRole("dialog", { name: "Chi tiết đơn hàng" });
    await expect(orderDialog).toBeVisible();

    await orderDialog.getByText("Lịch sử đơn hàng").click();
    await expect(
      orderDialog.getByText("Gửi đề xuất phương án phối trộn"),
    ).toBeVisible();
    await expect(
      orderDialog.getByText("Tạo bản nháp phương án phối trộn"),
    ).toBeVisible();
    await expect(orderDialog.getByText("Tạo đơn hàng xuất khẩu")).toBeVisible();
    await expect(orderDialog.getByText("Phiên bản v1").first()).toBeVisible();
    await expect(orderDialog.getByText(/Người dùng hệ thống/)).toBeVisible();

    // Open blend plan review page
    await page.goto("/export/plans/plan-1/review");
    await expect(page.getByText("HDR-ST25-001")).toBeVisible();
    await expect(page.getByText("Isoprothiolane (IPT002)").first()).toBeVisible();
    await expect(page.getByText("Khối lượng đầu ra dự kiến")).toBeVisible();

    const approveBtn = page.getByRole("button", { name: /Phê duyệt phương án/i });
    await expect(approveBtn).toBeVisible();
    await approveBtn.click();

    const confirmBtn = page.getByRole("button", {
      name: /Xác nhận phê duyệt|Phê duyệt/i,
    }).last();
    await confirmBtn.click();
    await expect(page.getByText(/Đã phê duyệt/i).first()).toBeVisible();
  });
});
