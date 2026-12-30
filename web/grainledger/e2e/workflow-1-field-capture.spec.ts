import { expect, test } from "@playwright/test";
import {
  WF_IDS,
  createWorkflowState,
  installWorkflowMockApi,
  seedWorkflowPage,
} from "./fixtures/workflowMockApi";

test.describe("Report 6 · Workflow 1: Field Capture", () => {
  test("registers farmer, plot, crop season link, spray declaration, procurement receipt, offline sync, and sample handover", async ({
    context,
    page,
  }) => {
    test.setTimeout(120_000);
    await page.addInitScript(() => {
      localStorage.setItem("grainledger_procurement_sync_mode", "manual");
    });

    const state = createWorkflowState("CUSTOMER_PROCUREMENT_OFFICER");
    await installWorkflowMockApi(context, state);
    await seedWorkflowPage(page, "CUSTOMER_PROCUREMENT_OFFICER");

    // 1. Farmer registration
    await page.goto("/field/farmers/new");
    await expect(page.getByText("Hà Văn Khải")).toBeVisible();
    await page.getByRole("button", { name: "Thêm Nông hộ mới" }).click();
    const farmerDialog = page.getByRole("dialog", { name: "Đăng ký nông hộ" });
    await farmerDialog.getByLabel("Họ và tên Nông dân *").fill("Trần Văn Minh");
    await farmerDialog
      .getByLabel("Số điện thoại / Thông tin liên hệ")
      .fill("0909888777");
    await farmerDialog.getByRole("button", { name: "Đăng ký" }).click();
    await expect(page.getByText(/Đã đăng ký nông hộ Trần Văn Minh/)).toBeVisible();

    // 2. Plot registration with map pin click
    await page.goto("/field/plots/new");
    await page.getByRole("button", { name: "Thêm Thửa ruộng mới" }).click();
    const plotDialog = page.getByRole("dialog", { name: "Đăng ký thửa ruộng" });
    await plotDialog.locator("select").first().selectOption(WF_IDS.farmer1);
    await plotDialog.locator('input[type="number"]').fill("1.8");
    const mapBox = plotDialog.locator(".leaflet-container");
    await expect(mapBox).toBeVisible();
    await mapBox.click({ position: { x: 140, y: 120 } });
    await plotDialog.getByRole("button", { name: "Đăng ký thửa" }).click();
    await expect(page.getByText(/Đã đăng ký thành công thửa ruộng PLT-/)).toBeVisible();

    // 3. Link the newly registered plot from its location modal.
    const newPlot = state.plots[0];
    await page.getByRole("row").filter({ hasText: String(newPlot.code) })
      .getByTitle("Xem vị trí trên bản đồ", { exact: true }).click();
    const locationDialog = page.getByRole("dialog", { name: "Xem vị trí thửa ruộng" });
    await locationDialog.getByRole("button", { name: "Gắn mùa vụ" }).click();
    await locationDialog.getByLabel("Chọn vụ mùa").selectOption(WF_IDS.season1);
    await locationDialog.getByRole("button", { name: "Chọn giống lúa" }).click();
    const seasonDialog = page.getByRole("dialog", { name: "Gắn thửa ruộng" });
    await seasonDialog
      .locator('select[name="riceVarietyId"]')
      .selectOption(WF_IDS.varOm5451);
    await seasonDialog.getByRole("button", { name: "Lưu thay đổi" }).click();
    await expect(
      locationDialog.getByRole("status").filter({ hasText: /Đã gắn vụ/ }),
    ).toBeVisible();
    expect(state.plotSeasons[0]).toMatchObject({ plotId: newPlot.id, seasonId: WF_IDS.season1, riceVarietyId: WF_IDS.varOm5451 });
    await page.keyboard.press("Escape");

    // 4. Pesticide spray declaration
    await page.goto("/field/declarations/new");
    await page.getByRole("button", { name: "Ghi nhận lần phun" }).click();
    const sprayDialog = page.getByRole("dialog", { name: "Ghi nhận lần phun" });
    await sprayDialog
      .locator('select[name="plotSeasonId"]')
      .selectOption(WF_IDS.plotSeason1);
    await sprayDialog.locator('input[name="appliedOn"]').fill("2026-12-01");
    await sprayDialog.locator('input[name="treatedAreaHa"]').fill("1.5");
    await sprayDialog.locator('input[name="informationSource"]').fill("Farmer Note");
    await sprayDialog.locator('input[name="evidenceRef"]').fill("NOTE-001");
    await sprayDialog.locator('input[name="product-0"]').fill("Demo Product A");
    await sprayDialog.locator('input[name="amount-0"]').fill("0.75");
    await sprayDialog
      .locator('select[name="substance-0-0"]')
      .selectOption(WF_IDS.subTri);
    await sprayDialog.getByRole("button", { name: "Lưu khai báo" }).click();
    await expect(
      page.getByRole("main").getByRole("status").filter({ hasText: "Đã lưu khai báo phun thuốc." }),
    ).toBeVisible();

    // 5. Online procurement receipt -> PENDING_ARRIVAL
    await page.goto("/field/receipts/new");
    await expect(page.getByRole("link", { name: "PRC-20261203-0011" })).toBeVisible();
    await page.getByRole("button", { name: "Lập Phiếu Thu Mua mới" }).click();
    const receiptDialog = page.getByRole("dialog", {
      name: "Lập Phiếu Thu Mua Lúa Tươi Mới",
    });
    const rSelects = receiptDialog.locator("select");
    await rSelects.nth(0).selectOption(WF_IDS.farmer1);
    await rSelects
      .nth(1)
      .selectOption(`${WF_IDS.site1}|${WF_IDS.locReceiving}`);
    await rSelects.nth(2).selectOption(WF_IDS.plotSeason1);
    await receiptDialog.getByPlaceholder("VD: 5000").fill("5000");
    await rSelects.nth(3).selectOption("KG");
    await receiptDialog.getByPlaceholder("VD: 24.5").fill("24");
    await receiptDialog
      .getByRole("button", { name: "Lập Phiếu & Tạo Lô Nguồn" })
      .click();
    await expect(page.getByText(/Đã lập thành công Phiếu thu mua PRC-/)).toBeVisible();

    // 6. Offline queue & manual sync
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await expect(page.getByText(/Chế độ hiện trường ngoại tuyến/i)).toBeVisible();

    await page.getByRole("button", { name: "Lập Phiếu Thu Mua mới" }).click();
    const offDialog = page.getByRole("dialog", {
      name: "Lập Phiếu Thu Mua Lúa Tươi Mới",
    });
    const offSelects = offDialog.locator("select");
    await offSelects.nth(0).selectOption(WF_IDS.farmer1);
    await offSelects
      .nth(1)
      .selectOption(`${WF_IDS.site1}|${WF_IDS.locReceiving}`);
    await offSelects.nth(2).selectOption(WF_IDS.plotSeason1);
    await offDialog.getByPlaceholder("VD: 5000").fill("1200");
    await offSelects.nth(3).selectOption("KG");
    await offDialog.getByPlaceholder("VD: 24.5").fill("23");
    await offDialog
      .getByRole("button", { name: "Lập Phiếu & Tạo Lô Nguồn" })
      .click();
    await expect(page.getByText(/1\.200|1200\s*kg/i).first()).toBeVisible();

    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.getByRole("link", { name: "Đồng bộ / Hàng đợi" }).click();
    await expect(page).toHaveURL(/\/field\/sync/);
    await page.getByRole("button", { name: /Đồng bộ \(1\)/ }).click();
    await expect(page.getByText("Không còn phiếu chờ")).toBeVisible();

    // 7. Inspect receipt & source lot detail (PENDING_ARRIVAL)
    await page.goto(`/field/receipts/${WF_IDS.receipt1}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "PRC-20261203-0011" }),
    ).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: "RAW-20261203-000063" }).click();
    const lotDialog = page.getByRole("dialog", { name: "RAW-20261203-000063" });
    await expect(lotDialog).toBeVisible();
    await lotDialog.getByRole("link", { name: "Mở trang chi tiết" }).click();
    await expect(page).toHaveURL(new RegExp(`/field/source-lots/${WF_IDS.sourceLot1}`));
    await expect(page.getByText("Chờ về nhà máy").first()).toBeVisible();

    // 8. Collect sealed sample & record lab acknowledgement handover
    await page.getByRole("link", { name: "Lấy mẫu từ lô này" }).click();
    const sampleDialog = page.getByRole("dialog", { name: "Ghi nhận lấy mẫu" });
    await sampleDialog.locator('input[name="sealCode"]').fill("SEAL-E2E-99");
    await sampleDialog.locator('input[name="collectedAt"]').fill("2026-12-03T10:15");
    await sampleDialog
      .locator('textarea[name="materialDescription"]')
      .fill("Mẫu lúa tươi đóng niêm");
    await sampleDialog.getByRole("button", { name: "Lưu mẫu" }).click();

    await expect(page).toHaveURL(/sampleId=/);
    await expect(page.getByRole("heading", { name: "Ghi nhận bàn giao" })).toBeVisible();
    await page
      .locator('select[name="handoverKind"]')
      .selectOption("LAB_ACKNOWLEDGEMENT");
    await page.locator('input[name="handedOverAt"]').fill("2026-12-03T11:00");
    await page.locator('input[name="fromParty"]').fill("Cán bộ thu mua");
    await page.locator('input[name="toParty"]').fill("Lab SGS Cần Thơ");
    await page.locator('input[name="sealCondition"]').fill("Nguyên vẹn");
    await page.locator('input[name="laboratoryName"]').fill("Lab SGS Cần Thơ");
    await page.locator('input[name="laboratoryReference"]').fill("REF-99");
    await page.getByRole("button", { name: "Lưu bàn giao" }).click();
    await expect(
      page.getByRole("main").getByRole("status").filter({ hasText: "Đã lưu bàn giao." }),
    ).toBeVisible();
    await expect(
      page.locator("li").filter({ hasText: "Phòng xét nghiệm xác nhận nhận mẫu" }).first(),
    ).toBeVisible();
  });
});
