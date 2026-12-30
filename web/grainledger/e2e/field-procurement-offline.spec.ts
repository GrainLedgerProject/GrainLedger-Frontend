import { expect, test, type Page } from "@playwright/test";
import type { RegisterProcurementRequest } from "../src/api/procurement";
import { createWorkflowState, installWorkflowMockApi, seedWorkflowPage, WF_IDS, WORKFLOW_USERS } from "./fixtures/workflowMockApi";

test("loads farmers before health recovers and syncs an offline registration once after reload", async ({ context, page }) => {
  test.setTimeout(90_000);
  const role = "CUSTOMER_PROCUREMENT_OFFICER";
  const state = createWorkflowState(role);
  await installWorkflowMockApi(context, state);
  await seedWorkflowPage(page, role);

  let backendHealthy = false;
  let backendReachable = true;
  await context.route("**/health", (route) => route.fulfill({
    status: backendHealthy ? 200 : 503,
    json: { ok: backendHealthy },
  }));
  await context.route("**/api/**", (route) =>
    backendReachable ? route.fallback() : route.abort("internetdisconnected"),
  );
  const registrations: Array<{ clientOperationId: string }> = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/api/farmers") {
      registrations.push(request.postDataJSON());
    }
  });

  await page.goto("/field/farmers/new");
  await expect(page.getByRole("button", { name: "Hà Văn Khải" })).toBeVisible();

  backendReachable = false;
  await context.setOffline(true);
  await page.getByRole("button", { name: "Thêm Nông hộ mới" }).click();
  const dialog = page.getByRole("dialog", { name: "Đăng ký nông hộ" });
  await dialog.getByLabel("Họ và tên Nông dân *").fill("Nguyễn Văn An Offline");
  await dialog.getByRole("button", { name: "Đăng ký" }).click();
  const farmer = page.getByRole("row", { name: /Nguyễn Văn An Offline/ });
  await expect(farmer.getByText("Chờ đồng bộ")).toBeVisible();
  expect(registrations).toHaveLength(0);

  // Restore the app shell connection while the backend health probe is still failing.
  await context.setOffline(false);
  await page.reload();
  await expect(farmer.getByText("Chờ đồng bộ")).toBeVisible();
  expect(registrations).toHaveLength(0);
  await page.goto("/field/sync");
  await expect(page.getByRole("heading", { name: "Nông hộ chờ đồng bộ (1)" })).toBeVisible();
  await expect(page.getByText("Nguyễn Văn An Offline")).toBeVisible();

  backendHealthy = true;
  backendReachable = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByRole("heading", { name: "Nông hộ chờ đồng bộ (0)" })).toBeVisible();
  await page.goto("/field/farmers/new");
  await expect(page.getByRole("button", { name: "Nguyễn Văn An Offline" })).toHaveCount(1);
  await expect(farmer.getByText("Chờ đồng bộ")).toHaveCount(0);
  expect(registrations).toHaveLength(1);
  expect(registrations[0].clientOperationId).toMatch(/^[\da-f-]{36}$/i);
});

async function pendingIds(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve,reject) => {
      const open = indexedDB.open("grainledger-field");
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      const ids = await Promise.all(["farmer-queue","procurement-queue"].map(name => new Promise<string[]>((resolve,reject) => {
        const req = db.transaction(name).objectStore(name).getAll();
        req.onsuccess = () => resolve(req.result.map(record=>record.request.clientOperationId).sort());
        req.onerror = () => reject(req.error);
      })));
      return ids;
    } finally { db.close(); }
  });
}

async function fillReceipt(page: Page, mass: string) {
  await page.getByRole("button",{name:"Lập Phiếu Thu Mua mới"}).click();
  const dialog = page.getByRole("dialog",{name:"Lập Phiếu Thu Mua Lúa Tươi Mới"});
  const selects = dialog.locator("select");
  await selects.nth(0).selectOption(WF_IDS.farmer1);
  await selects.nth(1).selectOption(WF_IDS.site1+"|"+WF_IDS.locReceiving);
  await selects.nth(2).selectOption(WF_IDS.plotSeason1);
  await dialog.getByPlaceholder("VD: 5000").fill(mass);
  await selects.nth(3).selectOption("KG");
  await dialog.getByPlaceholder("VD: 24.5").fill("23");
  await dialog.getByRole("button",{name:"Lập Phiếu & Tạo Lô Nguồn"}).click();
  await expect(dialog).toBeHidden();
}

test.describe("Browser session with the service worker", () => {
  test.use({ serviceWorkers: "allow" });

  test("FE-05 explains an unverified offline session and keeps queued writes on retry", async ({page,context,baseURL}) => {
    test.setTimeout(100000);
    const role = "CUSTOMER_PROCUREMENT_OFFICER";
    const state = createWorkflowState(role);
    await installWorkflowMockApi(context,state);
    // The browser-cookie session marker triggers a server session check on a fresh document.
    await context.addCookies([{ name:"grainledger_user_session",value:"1",url:baseURL! }]);
    await page.addInitScript(()=>localStorage.setItem("grainledger_procurement_sync_mode","manual"));
    let mode="online";
    const posts: string[]=[];
    await context.route("**/api/**",async route=>{
      const path=new URL(route.request().url()).pathname;
      if (mode==="offline") return route.abort("internetdisconnected");
      if (mode==="expired" && path==="/api/auth/session") return route.fulfill({status:401,json:{title:"Session expired"}});
      if (route.request().method()==="POST" && ["/api/farmers","/api/procurements"].includes(path)) {
        posts.push(route.request().postDataJSON().clientOperationId);
      }
      return route.fallback();
    });
    await page.goto("/field/farmers/new");
    await expect(page.getByRole("button",{name:"Hà Văn Khải"})).toBeVisible();
    await page.evaluate(async()=>{await navigator.serviceWorker.ready});
    await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true);
    await page.goto("/field/receipts/new");
    await expect(page.getByRole("link",{name:"PRC-20261203-0011"})).toBeVisible();
    await page.getByRole("button",{name:"Lập Phiếu Thu Mua mới"}).click();
    await expect(page.getByRole("dialog").getByRole("option",{name:/Hà Văn Khải/})).toBeAttached();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await page.goto("/field/farmers/new");
    await expect(page.getByRole("button",{name:"Hà Văn Khải"})).toBeVisible();
    mode="offline";
    await context.setOffline(true);
    await page.getByRole("button",{name:"Thêm Nông hộ mới"}).click();
    const dialog=page.getByRole("dialog",{name:"Đăng ký nông hộ"});
    await dialog.getByLabel("Họ và tên Nông dân *").fill("Nông hộ kiểm thử Report 5");
    await dialog.getByRole("button",{name:"Đăng ký"}).click();
    await expect(page.getByRole("row",{name:/Nông hộ kiểm thử Report 5/}).getByText("Chờ đồng bộ")).toBeVisible();
    await page.locator('nav a[href="/field/receipts/new"]').first().click();
    await fillReceipt(page,"1200");
    await fillReceipt(page,"1300");
    const before=await pendingIds(page);
    expect(before.map(x=>x.length)).toEqual([1,2]);
    await page.reload();
    await expect(page).toHaveURL(/sign-in/);
    const after=await pendingIds(page);
    expect(after).toEqual(before);
    await expect(page.getByText("Chưa thể xác minh phiên đăng nhập.")).toBeVisible();
    await expect(page.getByText(/bản ghi đã lưu trong hàng đợi vẫn được giữ/)).toBeVisible();
    expect(posts).toHaveLength(0);
    mode="online";
    await context.setOffline(false);
    await page.getByRole("button", { name: "Thử xác minh lại" }).click();
    await expect(page).toHaveURL(/\/field\/receipts\/new/);
    expect(posts).toHaveLength(0);
    await page.getByRole("link", { name: "Đồng bộ / Hàng đợi" }).click();
    await page.getByRole("button",{name:"Đồng bộ (3)",exact:true}).click();
    await expect.poll(async()=>(await pendingIds(page)).map(x=>x.length)).toEqual([0,0]);
    expect(posts.sort()).toEqual(before.flat().sort());
    mode="expired";
    await page.goto("/field/receipts/new");
    await expect(page).toHaveURL(/sign-in/);
    await expect(page.getByText("Chưa thể xác minh phiên đăng nhập.")).toHaveCount(0);
  });
});

test("FE-07 conflict remains queued with original operation ID", async ({page,context}) => {
  const role="CUSTOMER_PROCUREMENT_OFFICER";
  const state=createWorkflowState(role);
  await installWorkflowMockApi(context,state);
  await seedWorkflowPage(page,role);
  await page.addInitScript(()=>localStorage.setItem("grainledger_procurement_sync_mode","manual"));
  let original: RegisterProcurementRequest | undefined;
  let conflicting: RegisterProcurementRequest | undefined;
  await context.route((url)=>url.pathname==="/api/procurements",async route=>{
    if (route.request().method()!=="POST") return route.fallback();
    if (!original) {original=route.request().postDataJSON();return route.fallback();}
    conflicting=route.request().postDataJSON();
    return route.fulfill({status:409,json:{code:"OPERATION_CONFLICT",title:"The operation ID was used with different content."}});
  });
  await page.goto("/field/receipts/new");
  await expect(page.getByRole("link",{name:"PRC-20261203-0011"})).toBeVisible();
  await fillReceipt(page,"1234");
  if (!original?.payload?.items?.length) throw new Error("No original receipt submitted");
  const request = {
    ...original,
    payload: { ...original.payload, items: original.payload.items.map((line) => ({ ...line, measuredValue: "1235" })) },
  };
  const user=WORKFLOW_USERS[role];
  await page.evaluate(async ({request,ownerKey})=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
      const req=indexedDB.open("grainledger-field");
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    await new Promise<void>((resolve,reject)=>{
      const t=db.transaction("procurement-queue","readwrite");
      t.oncomplete=()=>resolve();
      t.onerror=()=>reject(t.error);
      t.objectStore("procurement-queue").put({id:ownerKey+":"+request.clientOperationId,ownerKey,request,capturedAt:request.capturedAt,attempts:0});
    });
    db.close();
  },{request,ownerKey:user.organizationId+":"+user.id});
  await page.goto("/field/sync");
  await page.getByRole("button",{name:"Đồng bộ (1)",exact:true}).click();
  await expect(page.getByText(/Mã thao tác đã được dùng cho phiếu có nội dung khác/)).toBeVisible();
  await expect(page.getByText(/Đã đồng bộ 0 nông hộ và 0 phiếu thu mua/)).toBeVisible();
  const after=await pendingIds(page);
  expect(after[1]).toEqual([original.clientOperationId]);
  expect(conflicting?.clientOperationId).toBe(original.clientOperationId);
  expect(conflicting?.payload?.items?.[0].measuredValue).toBe("1235");
  expect(original.payload.items[0].measuredValue).toBe("1234");
  await page.getByRole("button", { name: "Toggle language" }).click();
  await expect(page.getByText(/This operation ID was already used for a receipt with different content/)).toBeVisible();
});
