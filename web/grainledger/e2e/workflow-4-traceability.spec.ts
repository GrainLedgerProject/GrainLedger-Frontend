import { expect, test } from "@playwright/test";
import {
  WF_IDS,
  createWorkflowState,
  installWorkflowMockApi,
  seedWorkflowPage,
} from "./fixtures/workflowMockApi";

test.describe("Report 6 · Workflow 4: Bidirectional Traceability", () => {
  test("traces forward (4A, 4B), backward from finished lot (4C), and backward from container with evidence & handoffs (4D)", async ({
    context,
    page,
  }) => {
    test.setTimeout(90_000);
    const state = createWorkflowState("CUSTOMER_MANAGER", {
      seedExportOrder: true,
    });
    await installWorkflowMockApi(context, state);
    await seedWorkflowPage(page, "CUSTOMER_MANAGER");

    // 4A. Forward trace from source lot (filter Lô thu mua)
    await page.goto("/risk/traceback");
    await page.getByLabel("Hướng truy vết").selectOption("forward");
    await page.getByLabel("Phạm vi thời gian").selectOption("current");
    await page.getByLabel("Loại lô").selectOption("sources");
    await page.getByLabel("Tìm mã lô").fill("RAW-");
    await page
      .getByRole("button", { name: "Truy vết RAW-20261203-000063" })
      .click();

    await expect(
      page.getByText("Container đã thực xếp bị ảnh hưởng"),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "CTN-20261203-000006" }),
    ).toBeVisible();

    // Open journey section & switch to SVG flow view
    await page.getByRole("button", { name: "Hành trình lô", exact: true }).click();
    await page.getByRole("tab", { name: "Sơ đồ dòng" }).click();
    await expect(
      page.getByRole("img", { name: "Sơ đồ dòng truy vết" }),
    ).toBeVisible();

    // UUID manual trace handoff
    await page.getByRole("button", { name: "Đổi lô" }).click();
    await page.locator("summary", { hasText: "Nhập nâng cao (UUID lô)" }).click();
    await page.getByLabel("Nhập UUID lô thủ công").fill(WF_IDS.lotRaw1);
    await page.getByRole("button", { name: "Truy vết UUID" }).click();
    await expect(
      page.getByRole("heading", { level: 2, name: "RAW-20261203-000063" }),
    ).toBeVisible();

    // 4B. Forward trace from confirmed lab result
    await page.getByRole("button", { name: "Chọn kết quả xét nghiệm" }).click();
    await page
      .locator('select[name="reportId"]')
      .selectOption(WF_IDS.labReport1);
    await page
      .locator('select[name="resultId"]')
      .selectOption(WF_IDS.labResult1);
    await page
      .getByRole("button", { name: "Chọn kết quả này để truy vết" })
      .click();
    await page.getByRole("button", { name: "Chạy truy vết" }).click();
    await expect(
      page.getByRole("link", { name: "Kết quả lab khởi đầu" }),
    ).toBeVisible();
    await expect(page.getByLabel("Hướng truy vết")).toBeDisabled();

    // 4C. Backward trace from finished lot (keep Tất cả lô)
    await page.goto("/risk/traceback");
    await page.getByLabel("Loại lô").selectOption("all");
    await page.getByLabel("Tìm mã lô").fill("HDR-");
    await page
      .getByRole("button", { name: "Truy vết HDR-20261203-000063" })
      .click();
    await page.getByLabel("Hướng truy vết").selectOption("backward");
    await expect(page.getByText("Bảng nguồn đóng góp")).toBeVisible();
    await expect(page.getByText("Hà Văn Khải")).toBeVisible();
    await expect(page.getByText("PLT-0007-01")).toBeVisible();

    // 4D. Backward trace from loaded container + inline sample/lab evidence + file download + forward handoff
    await page.goto("/risk/container-trace");
    await page.locator("#trace-order-picker").click();
    await page.getByRole("option", { name: /EXP-20261203-0001/ }).click();
    await page.locator("#trace-container-picker").click();
    await page.getByRole("option", { name: /CTN-20261203-000006/ }).click();

    await expect(page.getByText("Đã đóng niêm").first()).toBeVisible();
    await expect(page.getByText("Bảng nguồn đóng góp")).toBeVisible();

    // Expand farmer row to inspect inline evidence (no modal)
    await page.getByRole("button", { name: /Hà Văn Khải/ }).click();
    await expect(
      page.getByText("Chứng cứ nguồn (mẫu & kết quả kiểm nghiệm)"),
    ).toBeVisible();
    await expect(page.getByText("SMP-20261203-0011")).toBeVisible();

    const [labDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Tải tệp lab" }).click(),
    ]);
    expect(labDownload.suggestedFilename()).toContain("LAB-2026-0011");

    // Handoff back to forward trace from lab result
    await page.getByRole("link", { name: "Truy xuôi từ kết quả" }).click();
    await expect(page).toHaveURL(
      new RegExp(`/risk/traceback\\?reportId=${WF_IDS.labReport1}&resultId=${WF_IDS.labResult1}`),
    );
    await expect(page.getByRole("button", { name: "Chạy truy vết" })).toBeVisible();
    expect(state.holdsCreated).toHaveLength(0);
  });

  test("restricts Export Staff to forward-only trace without placing HOLDs", async ({
    context,
    page,
  }) => {
    const state = createWorkflowState("CUSTOMER_EXPORT_OFFICER", {
      seedExportOrder: true,
    });
    await installWorkflowMockApi(context, state);
    await seedWorkflowPage(page, "CUSTOMER_EXPORT_OFFICER");

    await page.goto(
      `/risk/traceback?lotId=${WF_IDS.lotRaw1}&direction=backward&view=current`,
    );
    const dirSelect = page.getByLabel("Hướng truy vết");
    await expect(dirSelect).toHaveValue("forward");
    await expect(dirSelect.locator('option[value="backward"]')).toHaveCount(0);
    expect(
      state.traceRequests.some(
        (r) =>
          r.path === "/api/ledger/trace" &&
          (r.body as { direction?: string })?.direction === "forward",
      ),
    ).toBe(true);
    expect(state.holdsCreated).toHaveLength(0);
  });
});
