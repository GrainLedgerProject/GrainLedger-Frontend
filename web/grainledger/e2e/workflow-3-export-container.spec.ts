import { expect, test } from "@playwright/test";
import {
  WF_IDS,
  WORKFLOW_USERS,
  createWorkflowState,
  installWorkflowMockApi,
  seedWorkflowPage,
} from "./fixtures/workflowMockApi";

test.describe("Report 6 · Workflow 3: Export Orders and Container Execution", () => {
  test("executes full order -> blend plan -> approval -> production -> QC -> output approval -> loading -> closure -> dossier flow", async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const state = createWorkflowState("CUSTOMER_EXPORT_OFFICER");

    // 1. Export Staff: Create order + calculate blend plan + propose
    const eoCtx = await browser.newContext();
    await installWorkflowMockApi(eoCtx, state);
    const eoPage = await eoCtx.newPage();
    await seedWorkflowPage(eoPage, "CUSTOMER_EXPORT_OFFICER");

    await eoPage.goto("/export/orders");
    await eoPage.getByRole("button", { name: "Thêm đơn hàng" }).click();
    const orderDialog = eoPage.getByRole("dialog", { name: "Tạo đơn xuất khẩu" });
    await orderDialog.locator('select[name="market"]').selectOption(WF_IDS.mktEu);
    await orderDialog.locator('select[name="commodity"]').selectOption(WF_IDS.comRice);
    await orderDialog
      .locator('select[name="requiredRiceVarietyId"]')
      .selectOption(WF_IDS.varOm5451);
    await orderDialog.locator('input[name="requiredMass"]').fill("2000");
    await orderDialog.locator('select[name="unit"]').selectOption("KG");
    await orderDialog.locator('input[name="from"]').fill("2026-12-10");
    await orderDialog.locator('input[name="to"]').fill("2026-12-20");
    await orderDialog.locator('input[name="containerTarget-0"]').fill("2000");
    await orderDialog.getByLabel("Thuộc tính").selectOption(WF_IDS.attrMoisture);
    await orderDialog.getByLabel("Giới hạn dưới").fill("0");
    await orderDialog.getByLabel("Giới hạn trên").fill("13.8");
    await orderDialog.getByRole("button", { name: "Tạo đơn" }).click();
    await expect(eoPage.getByText("EXP-20261203-0001").first()).toBeVisible();

    // Open blend plan request page directly
    await eoPage.goto(
      `/export/orders/${WF_IDS.order1}/containers/${WF_IDS.cont1}/plan`,
    );
    await eoPage.getByLabel("Sản phẩm đích").selectOption("BLENDED_RICE");
    await eoPage.getByRole("button", { name: "Tạo bản nháp" }).click();
    await expect(eoPage.getByLabel("Nhà máy")).toBeVisible();
    await eoPage.getByLabel("Nhà máy").selectOption(WF_IDS.fac1);
    await eoPage.getByRole("button", { name: "Tính và đánh giá phương án" }).click();
    await expect(eoPage.getByText("HDR-20261203-000063").first()).toBeVisible();
    await expect(eoPage.getByText("Đạt").first()).toBeVisible();
    await eoPage.getByRole("button", { name: "Gửi đề xuất để duyệt" }).click();
    await expect(
      eoPage.getByRole("link", { name: "Xem đề xuất và quyết định" }),
    ).toBeVisible();
    await eoCtx.close();

    // 2. Customer Manager: Approve blend plan -> HELD reservation
    state.currentUser = WORKFLOW_USERS.CUSTOMER_MANAGER;
    const cmCtx = await browser.newContext();
    await installWorkflowMockApi(cmCtx, state);
    const cmPage = await cmCtx.newPage();
    await seedWorkflowPage(cmPage, "CUSTOMER_MANAGER");

    await cmPage.goto(`/export/plans/${WF_IDS.plan1}/review`);
    await expect(cmPage.getByText("Dữ liệu hiện hành")).toBeVisible();
    await cmPage.getByRole("button", { name: "Phê duyệt phương án" }).click();
    const approveDialog = cmPage.getByRole("dialog", {
      name: "Phê duyệt phương án",
    });
    await approveDialog.getByRole("button", { name: "Phê duyệt phương án" }).click();
    await expect(cmPage.getByText("Đã phê duyệt").first()).toBeVisible();
    await expect(cmPage.getByText("Đang bảo lưu").first()).toBeVisible();
    await cmCtx.close();

    // 3. Export Staff: Request production
    state.currentUser = WORKFLOW_USERS.CUSTOMER_EXPORT_OFFICER;
    const eo2Ctx = await browser.newContext();
    await installWorkflowMockApi(eo2Ctx, state);
    const eo2Page = await eo2Ctx.newPage();
    await seedWorkflowPage(eo2Page, "CUSTOMER_EXPORT_OFFICER");

    await eo2Page.goto(`/export/containers/${WF_IDS.cont1}/loading`);
    await eo2Page.getByRole("button", { name: "Gửi yêu cầu sản xuất" }).click();
    await expect(eo2Page.getByText("Đã gửi yêu cầu sản xuất")).toBeVisible();
    await eo2Ctx.close();

    // 4. Mill Operator: Save draft, commit production (PRODUCED + BLD), confirm output QC
    state.currentUser = WORKFLOW_USERS.MILL_OPERATOR;
    const moCtx = await browser.newContext();
    await installWorkflowMockApi(moCtx, state);
    const moPage = await moCtx.newPage();
    await seedWorkflowPage(moPage, "MILL_OPERATOR");

    await moPage.goto("/mill/plan-executions");
    await moPage.getByRole("button", { name: /CTN-20261203-000006/ }).click();
    await moPage.getByLabel("Thiết bị").selectOption(WF_IDS.eq1);
    await moPage.getByLabel("Vị trí đầu ra").selectOption(WF_IDS.locStore2);
    await moPage.getByLabel("Thời điểm sản xuất").fill("2026-12-03T10:30");
    await moPage.getByLabel("Đầu ra thực tế (kg)").fill("2000");
    await moPage.getByLabel("Hao hụt khai báo (kg)").fill("0");
    await moPage.getByRole("button", { name: "Lưu bản nháp" }).click();
    await expect(
      moPage.getByRole("button", { name: "Chốt bản nháp đã lưu" }),
    ).toBeVisible();
    await moPage.getByRole("button", { name: "Chốt bản nháp đã lưu" }).click();
    const commitPopover = moPage.getByRole("alertdialog");
    await commitPopover.getByRole("button", { name: "Chốt sản xuất" }).click();
    await expect(moPage.getByText("PRODUCED · BLD-20261203-000062").first()).toBeVisible();

    // Output QC measurement with immutable evidence
    await moPage.goto("/compliance/safety-margin");
    await expect(
      moPage.getByRole("heading", { name: "Đo chất lượng lô thành phẩm" }),
    ).toBeVisible();
    await moPage.getByLabel("Cơ sở").selectOption(WF_IDS.fac1);
    await moPage.getByLabel("Lô thành phẩm", { exact: true }).selectOption(WF_IDS.lotBlend1);
    await moPage.locator('select[name="attributeId"]').selectOption(WF_IDS.attrMoisture);
    await moPage.locator('input[name="measuredValue"]').fill("13.2");
    await moPage.locator('input[name="measuredAt"]').fill("2026-12-03T11:00");
    await moPage.locator('input[name="reportReference"]').fill("QC-BLD-062");
    await moPage.locator('input[name="reviewedBy"]').fill("Nguyễn QC");
    await moPage.locator('input[name="reviewAuthority"]').fill("QA Nhà máy");
    await moPage.locator('input[name="reviewedAt"]').fill("2026-12-03T11:10");
    await moPage.locator('input[type="file"]').setInputFiles({
      name: "qc-bld-062.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("qc-evidence"),
    });
    await moPage.getByRole("button", { name: "Tải chứng cứ lên" }).click();
    await expect(moPage.getByText("Đã đính kèm chứng cứ").first()).toBeVisible();
    await moPage.locator('input[name="subjectConfirmed"]').check();
    await moPage.getByRole("button", { name: "Xác nhận kết quả đo" }).click();
    await expect(moPage.getByText("Đã xác nhận kết quả đo.").first()).toBeVisible();
    await moCtx.close();

    // 5. Customer Manager: Approve actual output
    state.currentUser = WORKFLOW_USERS.CUSTOMER_MANAGER;
    const cm2Ctx = await browser.newContext();
    await installWorkflowMockApi(cm2Ctx, state);
    const cm2Page = await cm2Ctx.newPage();
    await seedWorkflowPage(cm2Page, "CUSTOMER_MANAGER");

    await cm2Page.goto(`/export/containers/${WF_IDS.cont1}/loading`);
    await cm2Page
      .getByLabel("Lý do duyệt đầu ra thực tế")
      .fill("Đạt chỉ tiêu độ ẩm và MRL");
    await cm2Page.getByRole("button", { name: "Duyệt đầu ra" }).click();
    await expect(cm2Page.getByText("Đã duyệt đầu ra").first()).toBeVisible();
    await cm2Ctx.close();

    // 6. Export Staff: Record actual loading, save container & seal, close, download dossier & packing list
    state.currentUser = WORKFLOW_USERS.CUSTOMER_EXPORT_OFFICER;
    const eo3Ctx = await browser.newContext({ acceptDownloads: true });
    await installWorkflowMockApi(eo3Ctx, state);
    const eo3Page = await eo3Ctx.newPage();
    await seedWorkflowPage(eo3Page, "CUSTOMER_EXPORT_OFFICER");

    await eo3Page.goto(`/export/containers/${WF_IDS.cont1}/loading`);
    await eo3Page.getByRole("button", { name: "Tải lại dữ liệu và điều kiện" }).click();
    await eo3Page.locator('input[name="loadedAt"]').fill("2026-12-03T11:30:00");
    await eo3Page.getByRole("button", { name: /Điền tối đa/ }).click();
    await eo3Page.locator('input[name="confirmed"]').check();
    await eo3Page
      .locator('form[aria-label="Ghi nhận thực xếp"]')
      .getByRole("button", { name: "Ghi nhận thực xếp" })
      .click();
    await expect(eo3Page.getByText("Đang xếp hàng").first()).toBeVisible();

    // Seal & close
    await eo3Page.goto(`/export/containers/${WF_IDS.cont1}/closure`);
    await eo3Page.locator('input[name="containerNumber"]').fill("MSCU1234567");
    await eo3Page.locator('input[name="sealNumber"]').fill("SEAL9988");
    await eo3Page
      .getByRole("button", { name: "Lưu số container và seal" })
      .click();
    await expect(eo3Page.locator('input[name="containerNumber"]')).toHaveValue(
      "MSCU1234567",
    );
    const closeForm = eo3Page.locator('form[aria-label="Đóng niêm container"]');
    await closeForm.locator('input[name="confirmed"]').check();
    await closeForm
      .getByRole("button", { name: "Đóng niêm và phát hành hồ sơ" })
      .click();
    await expect(eo3Page.getByText("Đã niêm phong").first()).toBeVisible();

    // Dossier, JSON snapshot & Packing List
    await eo3Page.goto(`/export/containers/${WF_IDS.cont1}/dossier`);
    const [jsonDownload] = await Promise.all([
      eo3Page.waitForEvent("download"),
      eo3Page.getByRole("button", { name: "Tải snapshot JSON" }).click(),
    ]);
    expect(jsonDownload.suggestedFilename()).toContain("dossier.json");

    await eo3Page
      .getByRole("button", { name: "Sinh Packing List từ hồ sơ niêm phong" })
      .click();
    await expect(
      eo3Page.getByText("CTN-20261203-000006-packing-list.pdf").first(),
    ).toBeVisible();

    const [htmlDownload] = await Promise.all([
      eo3Page.waitForEvent("download"),
      eo3Page.getByRole("button", { name: "Tải bản in Packing List" }).click(),
    ]);
    expect(htmlDownload.suggestedFilename()).toContain("packing-list.html");
    await eo3Ctx.close();
  });
});
