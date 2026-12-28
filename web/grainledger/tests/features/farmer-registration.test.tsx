import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import i18n from "@/app/i18n";
import { useAuthStore } from "@/app/store/authStore";
import { useUiStore } from "@/app/store/uiStore";
import { FarmerRegistrationPage } from "@/features/field/pages/FarmerRegistrationPage";
import { getQueuedFarmers, syncQueuedFarmers } from "@/features/field/offline/farmerQueue";
import { useProcurementSync } from "@/features/field/offline/useProcurementSync";
import { STORES, withStore } from "@/pwa/db";

vi.mock("@/features/field/offline/offlineCache", () => ({
  getCachedFarmers: vi.fn().mockResolvedValue([]),
  saveCachedFarmers: vi.fn().mockResolvedValue(undefined),
  syncOfflineCache: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/api/health", () => ({ checkBackendHealth: vi.fn().mockResolvedValue(false) }));

const farmer = {
  id: "10000000-0000-4000-8000-000000000001",
  code: "FRM-0042",
  name: "Farmer Example",
  contact: null,
  createdAt: "2026-11-24T03:00:00Z",
  version: 7,
};
const request = vi.fn<typeof fetch>();

beforeEach(async () => {
  await i18n.changeLanguage("en");
  useAuthStore.setState({
    isAuthenticated: true,
    accessToken: "mock",
    user: {
      id: "purchaser-1",
      email: "purchaser@grainledger.test",
      displayName: "Purchaser",
      role: "CUSTOMER_PROCUREMENT_OFFICER",
      permissions: ["farms.write", "purchases.write"],
      isActive: true,
    },
  });
  await useUiStore.getState().checkConnection();
  await withStore(STORES.FARMER_QUEUE, "readwrite", (store) => store.clear());
  useUiStore.setState({ isOnline: true, isBackendConnected: true, procurementSyncMode: "auto" });
  request.mockReset();
  vi.stubGlobal("fetch", request);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  useAuthStore.setState({ user: null, isAuthenticated: false, accessToken: null });
});

describe("Farmer registration modal", () => {
  it("sends schema version 2 with a server-assigned code and replays the same request after a lost response", async () => {
    let attempts = 0;
    request.mockImplementation(async (_url, init) => {
      if (init?.method !== "POST") return Response.json({ items: [] });
      attempts++;
      if (attempts === 1) throw new TypeError("Connection lost");
      return Response.json(farmer);
    });
    render(<FarmerRegistrationPage />);
    await screen.findByText("No farmers yet");
    fireEvent.click(screen.getByRole("button", { name: "Add farmer" }));
    const dialog = within(screen.getByRole("dialog", { name: "Register farmer" }));
    expect(dialog.getByText("The system assigns a code after registration.")).toBeTruthy();
    expect(dialog.getAllByRole("textbox")).toHaveLength(3);
    fireEvent.change(dialog.getByRole("textbox", { name: /Farmer full name/ }), {
      target: { value: "  Farmer Example  " },
    });
    fireEvent.click(dialog.getByRole("button", { name: "Register" }));
    expect(await screen.findByText("Farmer saved on this device and waiting to sync.")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await screen.findByText("Pending sync")).toBeTruthy();
    expect(await syncQueuedFarmers()).toEqual({ synced: 1, failed: 0 });

    const submissions = request.mock.calls.filter(([, init]) => init?.method === "POST");
    expect(submissions).toHaveLength(2);
    expect(new URL(String(submissions[0][0]), "http://localhost").pathname).toBe("/api/farmers");
    const body = JSON.parse(String(submissions[0][1]?.body));
    expect(body).toEqual({
      deviceId: "grainledger-web",
      clientOperationId: expect.stringMatching(/^[\da-f-]{36}$/i),
      capturedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      payloadSchemaVersion: 2,
      payload: {
        entityId: expect.stringMatching(/^[\da-f-]{36}$/i),
        code: null,
        name: "Farmer Example",
        contact: null,
      },
    });
    expect(submissions[1][1]?.body).toBe(submissions[0][1]?.body);
  });

  it("loads farmers while health is offline but the browser can still reach the farmer API", async () => {
    useUiStore.setState({ isOnline: false, isBackendConnected: false });
    request.mockResolvedValue(Response.json({ items: [farmer] }));
    render(<FarmerRegistrationPage />);
    expect(await screen.findByRole("button", { name: farmer.name })).toBeTruthy();
  });

  it("preserves an offline registration across remount and syncs it once on reconnect", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    try {
      useUiStore.setState({ isOnline: false, isBackendConnected: false });
      let saved = false;
      request.mockImplementation(async (_url, init) => {
        if (init?.method === "POST") {
          saved = true;
          const operation = JSON.parse(String(init.body));
          return Response.json({ ...farmer, id: operation.payload.entityId });
        }
        return Response.json({ items: saved ? [farmer] : [] });
      });
      const first = render(<FarmerRegistrationPage />);
      fireEvent.click(screen.getByRole("button", { name: "Add farmer" }));
      const dialog = within(screen.getByRole("dialog", { name: "Register farmer" }));
      fireEvent.change(dialog.getByRole("textbox", { name: /Farmer full name/ }), { target: { value: farmer.name } });
      fireEvent.click(dialog.getByRole("button", { name: "Register" }));
      expect(await screen.findByText("Pending sync")).toBeTruthy();
      expect(request).not.toHaveBeenCalled();
      const [queued] = await getQueuedFarmers();
      first.unmount();

      render(<FarmerRegistrationPage />);
      renderHook(() => useProcurementSync());
      expect(await screen.findByText("Pending sync")).toBeTruthy();
      await waitFor(() => expect(useUiStore.getState().pendingOfflineCount).toBe(1));

      online.mockReturnValue(true);
      act(() => useUiStore.setState({ isOnline: true, isBackendConnected: true }));
      expect(await screen.findByRole("button", { name: farmer.name })).toBeTruthy();
      await waitFor(() => expect(screen.queryByText("Pending sync")).toBeNull());
      await waitFor(() => expect(useUiStore.getState().pendingOfflineCount).toBe(0));
      const posts = request.mock.calls.filter(([, init]) => init?.method === "POST");
      expect(posts).toHaveLength(1);
      expect(JSON.parse(String(posts[0][1]?.body))).toEqual(queued.request);
    } finally {
      online.mockRestore();
    }
  });

  it("updates the current version without changing the code and shows API errors in the modal", async () => {
    request.mockImplementation(async (_url, init) => {
      if (init?.method === "PUT") {
        return Response.json(
          { title: "The farmer changed. Reload before editing.", code: "REFERENCE_STALE" },
          { status: 412, headers: { "Content-Type": "application/problem+json" } },
        );
      }
      return Response.json({ items: [farmer] });
    });
    render(<FarmerRegistrationPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit farmer" }));
    const dialog = within(screen.getByRole("dialog", { name: "Update farmer" }));
    expect(dialog.getByText(farmer.code)).toBeTruthy();
    expect(dialog.getAllByRole("textbox")).toHaveLength(3);
    fireEvent.change(dialog.getByRole("textbox", { name: /Farmer full name/ }), {
      target: { value: "Updated farmer" },
    });
    fireEvent.click(dialog.getByRole("button", { name: "Save changes" }));
    expect((await dialog.findByRole("alert")).textContent).toContain("Reload before editing.");
    const update = request.mock.calls.find(([, init]) => init?.method === "PUT");
    expect(new URL(String(update?.[0]), "http://localhost").pathname).toBe(`/api/farmers/${farmer.id}`);
    expect(JSON.parse(String(update?.[1]?.body))).toEqual({
      code: null,
      name: "Updated farmer",
      contact: null,
      expectedVersion: 7,
    });
  });
});
