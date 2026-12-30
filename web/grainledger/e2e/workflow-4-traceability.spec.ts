import { expect, test, type Locator } from "@playwright/test";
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

    const forwardTraceCount = state.traceRequests.length;

    // Open journey section & switch to SVG flow view
    await page.getByRole("button", { name: "Hành trình lô", exact: true }).click();
    await page.getByRole("tab", { name: "Sơ đồ dòng" }).click();
    await expect(
      page.getByRole("img", { name: "Sơ đồ dòng truy vết" }),
    ).toBeVisible();

    expect(state.traceRequests).toHaveLength(forwardTraceCount);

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
    await expect(page.getByText(WF_IDS.labResult1, { exact: true })).not.toBeVisible();
    await expect(page.getByRole("link", { name: "CTN-20261203-000006" })).toBeInViewport();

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


async function expectFirstSourceInViewport(source: Locator) {
  await expect(source.getByText("Hà Văn Khải")).toBeInViewport({ ratio: 1 });
  await expect(source.getByText("PLT-0007-01")).toBeInViewport({ ratio: 1 });
  await expect(source.getByText("Đông Xuân 2026-2027", { exact: false })).toBeInViewport({ ratio: 1 });
  await expect(source.getByText(/kg/, { exact: false }).first()).toBeInViewport({ ratio: 1 });
  await expect(source.getByText(/100\s?%/, { exact: false }).first()).toBeInViewport({ ratio: 1 });
}

for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
  test(`shows WF04 sources and refreshed multi-ingredient declarations at ${viewport.width}px`, async ({ context, page }) => {
    await page.setViewportSize(viewport);
    const state = createWorkflowState("CUSTOMER_MANAGER", { seedExportOrder: true });
    await installWorkflowMockApi(context, state);
    const substances = [
      { id: "33000000-0000-4000-8000-000000000001", code: "A", name: "Substance Alpha", isActive: true },
      { id: "33000000-0000-4000-8000-000000000002", code: "B", name: "Substance Beta", isActive: true },
    ];
    await context.route("**/api/active-substances**", (route) => route.fulfill({
      json: { items: substances, page: 1, pageSize: 100, hasMore: false },
    }));
    await seedWorkflowPage(page, "CUSTOMER_MANAGER");

    await page.goto(`/risk/traceback?lotId=${WF_IDS.lotRaw1}&direction=forward`);
    const destination = page.getByRole("link", { name: "CTN-20261203-000006" });
    await expect(destination).toBeInViewport({ ratio: 1 });
    if (viewport.width < 640) {
      const options = page.getByRole("button", { name: "Tùy chọn" });
      const timeScope = page.getByLabel("Phạm vi thời gian");
      await expect(timeScope).not.toBeVisible();
      await options.focus();
      await page.keyboard.press("Enter");
      await expect(options).toHaveAttribute("aria-expanded", "true");
      await page.keyboard.press("Tab");
      await expect(timeScope).toBeFocused();
      await options.focus();
      await page.keyboard.press("Enter");
      await expect(timeScope).not.toBeVisible();
    } else {
      const control = page.getByLabel("Hướng truy vết");
      const timeScope = page.getByLabel("Phạm vi thời gian");
      const directionBox = await control.boundingBox();
      const timeBox = await timeScope.boundingBox();
      expect(Math.abs(directionBox!.y - timeBox!.y)).toBeLessThan(8);
    }

    const declaration = {
      id: "47000000-0000-4000-8000-000000000001", plotSeasonId: WF_IDS.plotSeason1,
      appliedOn: "2026-12-01", capturedAt: "2026-12-01T08:00:00Z",
      recordedAt: "2026-12-01T08:00:00Z", informationSource: "FARMER_SELF_REPORTED", itemCount: 1,
      items: [{
        id: "47000000-0000-4000-8000-000000000002", productName: "TestProduct",
        substanceId: null, ingredients: substances.map(({ id }) => ({ substanceId: id })),
      }],
    };

    for (const route of [
      { path: `/risk/traceback?lotId=${WF_IDS.lotHead1}&direction=backward`, refresh: "Làm mới dữ liệu" },
      { path: `/risk/container-trace?container=${WF_IDS.cont1}`, refresh: "Tải lại truy vết container" },
    ]) {
      state.sprayDeclarations.length = 0;
      state.sprayDeclarations.push({ ...declaration, id: "different-season", plotSeasonId: "different-season" });
      await page.goto(route.path);
      await page.evaluate(() => window.scrollTo(0, 0));
      const result = page.getByRole("region", { name: "Tóm tắt Truy xuất nhanh" });
      const safety = result.getByRole("region", { name: "Canh tác & An toàn" });
      await expect(safety.getByText("Tổng số: 0", { exact: true })).toBeVisible();
      const source = viewport.width < 640
        ? result.getByRole("listitem").filter({ hasText: "Hà Văn Khải" }).first()
        : result.getByRole("row").filter({ hasText: "Hà Văn Khải" }).first();
      await expectFirstSourceInViewport(source);
      if (viewport.width === 1366) await expect(safety.getByText("Kết quả Lab xác nhận:", { exact: false })).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);

      const beforeRefresh = state.traceRequests.length;
      state.sprayDeclarations.push(declaration);
      await page.getByRole("button", { name: route.refresh, exact: true }).click();
      await expect(safety.getByText("Tổng số: 1", { exact: true })).toBeVisible();
      await expect(safety.getByText("Substance Alpha (1)")).toBeVisible();
      await expect(safety.getByText("Substance Beta (1)")).toBeVisible();
      await expect(safety.getByText("TestProduct", { exact: false })).toHaveCount(0);
      expect(state.traceRequests).toHaveLength(beforeRefresh + 1);

      await result.getByRole("button", { name: "Lịch sử phun", exact: true }).click();
      await result.getByRole("button", { name: "Chi tiết", exact: true }).click();
      await expect(result.getByText("TestProduct", { exact: true })).toBeVisible();
      await expect(result.getByText("Substance Alpha", { exact: true })).toBeVisible();
      await expect(result.getByText("Substance Beta", { exact: true })).toBeVisible();
      await expect(result.getByText("Nông dân tự khai báo")).toBeVisible();
      expect(state.traceRequests).toHaveLength(beforeRefresh + 1);
    }
  });
}


test("keeps the English result controls compact and preserves the selected lot", async ({ context, page }) => {
  const state = createWorkflowState("CUSTOMER_MANAGER", { seedExportOrder: true });
  await installWorkflowMockApi(context, state);
  await seedWorkflowPage(page, "CUSTOMER_MANAGER", "en");
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`/risk/traceback?lotId=${WF_IDS.lotRaw1}&direction=forward`);
  const direction = page.getByLabel("Trace direction");
  const view = page.getByLabel("View", { exact: true });
  await expect(page.getByRole("link", { name: "CTN-20261203-000006" })).toBeInViewport();
  const directionBox = await direction.boundingBox();
  const viewBox = await view.boundingBox();
  expect(Math.abs(directionBox!.y - viewBox!.y)).toBeLessThan(8);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(view).not.toBeVisible();
  await page.getByRole("button", { name: "Options", exact: true }).click();
  await expect(view).toBeVisible();
  await view.selectOption("history");
  await direction.selectOption("backward");
  await expect(page.getByRole("heading", { level: 2, name: "RAW-20261203-000063" })).toBeVisible();
  await expect(view).toHaveValue("history");
  expect(new URL(page.url()).searchParams.get("lotId")).toBe(WF_IDS.lotRaw1);
});
