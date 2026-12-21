import { expect, test } from "@playwright/test";
import {
  WF_IDS,
  createWorkflowState,
  installWorkflowMockApi,
  seedWorkflowPage,
} from "./fixtures/workflowMockApi";

test.describe("Report 6 · Workflow 2: Receive and Process Rice Lots", () => {
  test("receives matched arrival, reconciles shortage exception as manager, commits balanced operation, and inspects stock composition", async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const state = createWorkflowState("MILL_OPERATOR");

    // --- 1. Mill Operator: matched receiving + shortage outside threshold + processing commit ---
    const opCtx = await browser.newContext();
    await installWorkflowMockApi(opCtx, state);
    const opPage = await opCtx.newPage();
    await seedWorkflowPage(opPage, "MILL_OPERATOR");

    await opPage.goto("/mill/receiving");
    await expect(opPage.getByRole("button", { name: "PRC-20261203-0011" })).toBeVisible();

    // 1a. Exact match (5000 kg) -> RECEIVED_MATCHED
    await opPage.getByRole("button", { name: "PRC-20261203-0011" }).click();
    const matchedDialog = opPage.getByRole("dialog");
    await matchedDialog.locator('input[name="mass-1"]').fill("5000");
    await matchedDialog.locator('select[name="unit-1"]').selectOption("KG");
    await matchedDialog.locator('input[name="confirmed"]').check();
    await matchedDialog.getByRole("button", { name: "Ghi nhận số cân" }).click();
    await expect(
      opPage.getByRole("main").getByRole("status").filter({ hasText: "Đã nhận đúng khối lượng" }),
    ).toBeVisible();
    await opPage.getByRole("button", { name: "Đóng cửa sổ" }).click({ timeout: 2_000 }).catch(() => {});

    // 1b. Shortage outside 2% threshold (4500 / 5000 kg) -> AWAITING_MANAGER_REVIEW
    await opPage.getByRole("button", { name: "PRC-20261203-0012" }).click();
    const shortDialog = opPage.getByRole("dialog");
    await shortDialog.locator('input[name="mass-1"]').fill("4500");
    await shortDialog.locator('select[name="unit-1"]').selectOption("KG");
    await expect(shortDialog.getByText("Dự kiến cần đối soát")).toBeVisible();
    await shortDialog.locator('input[name="confirmed"]').check();
    await shortDialog.getByRole("button", { name: "Ghi nhận số cân" }).click();
    await expect(
      opPage.getByRole("main").getByRole("status").filter({ hasText: "Chờ quản lý đối soát" }),
    ).toBeVisible();
    await opCtx.close();

    // --- 2. Mill Manager: reviews evidence & approves shortage ---
    state.currentUser = {
      id: "u-mm",
      email: "mill.manager@grainledger.local",
      displayName: "Quản lý Nhà máy",
      role: "MILL_MANAGER",
      organizationId: WF_IDS.orgMill,
      organizationName: "Nhà máy Thốt Nốt",
      permissions: [
        "stock.read",
        "lots.read.tenant",
        "lots.read.facility",
        "lots.receive",
        "receiving.reconcile",
        "conversions.read",
        "conversions.confirm",
        "corrections.reconcile",
        "holds.process",
        "trace.read.tenant",
      ],
    };
    const mgrCtx = await browser.newContext();
    await installWorkflowMockApi(mgrCtx, state);
    const mgrPage = await mgrCtx.newPage();
    await seedWorkflowPage(mgrPage, "MILL_MANAGER");

    await mgrPage.goto("/mill/receiving");
    await mgrPage.getByRole("button", { name: "PRC-20261203-0012" }).click();
    const reviewDialog = mgrPage.getByRole("dialog");
    await reviewDialog
      .locator('select[name="decision"]')
      .selectOption("APPROVE_SHORTAGE");
    await reviewDialog
      .locator('textarea[name="reason"]')
      .fill("Đã xác minh hao hụt vận chuyển theo biên bản cân.");
    await reviewDialog.locator('input[type="file"]').setInputFiles({
      name: "bien-ban-can.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("evidence"),
    });
    await reviewDialog.getByRole("button", { name: "Tải chứng cứ lên" }).click();
    await expect(reviewDialog.getByRole("status")).toContainText("bien-ban-can.pdf");
    await reviewDialog.getByRole("button", { name: "Lưu quyết định" }).click();
    await expect(
      mgrPage.getByRole("main").getByRole("status").filter({ hasText: "Đã duyệt nhập thiếu" }),
    ).toBeVisible();
    await mgrCtx.close();

    // --- 3. Mill Operator: balanced processing commit & stock composition inspection ---
    state.currentUser = {
      id: "u-mo",
      email: "mill.operator@grainledger.local",
      displayName: "Nhân viên Vận hành",
      role: "MILL_OPERATOR",
      organizationId: WF_IDS.orgMill,
      organizationName: "Nhà máy Thốt Nốt",
      permissions: [
        "stock.read",
        "lots.read.tenant",
        "lots.read.facility",
        "lots.receive",
        "conversions.read",
        "conversions.write",
        "containers.operate",
        "holds.process",
        "blend.quality-evidence.manage",
      ],
    };
    const op2Ctx = await browser.newContext();
    await installWorkflowMockApi(op2Ctx, state);
    const op2Page = await op2Ctx.newPage();
    await seedWorkflowPage(op2Page, "MILL_OPERATOR");

    await op2Page.goto("/mill/operations/new");
    await op2Page.getByLabel("Thiết bị chế biến").selectOption(WF_IDS.eq1);
    await op2Page.getByLabel("Vị trí lưu đầu ra").selectOption(WF_IDS.locStore1);
    await op2Page.locator("#lot-silo-select").selectOption(WF_IDS.lotDry1);
    await op2Page.locator("#input-mass-field").fill("4000");
    await op2Page.locator("#head-rice-field").fill("3950");
    await op2Page.locator("#declared-loss-field").fill("50");
    await op2Page
      .locator("#loss-reason-field")
      .fill("Hao hụt ẩm tự nhiên khi xay xát");
    await expect(
      op2Page.getByText("Đạt điều kiện cân bằng khối lượng"),
    ).toBeVisible();
    await op2Page
      .getByRole("button", { name: "Kiểm tra & Ghi vào sổ cái" })
      .click();
    await expect(
      op2Page.getByText("Giao dịch chế biến đã được ghi vào sổ cái thành công!"),
    ).toBeVisible();
    await expect(op2Page.getByText("OP-20261203-01")).toBeVisible();

    // Inspect stock & collapsed source composition section
    await op2Page.goto("/stock");
    await op2Page
      .getByRole("row", { name: /DRY-20261203-000063/ })
      .getByRole("button", { name: "Xem chi tiết" })
      .click();
    const lotModal = op2Page.getByRole("dialog", { name: "DRY-20261203-000063" });
    await expect(lotModal).toBeVisible();
    await lotModal.locator("summary", { hasText: "Thành phần lô nguồn" }).click();
    await expect(lotModal.getByText("RAW-20261203-000063")).toBeVisible();
    await op2Ctx.close();
  });
});
