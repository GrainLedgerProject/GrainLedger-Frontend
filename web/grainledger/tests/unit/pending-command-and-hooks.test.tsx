import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import { useCommand } from "@/shared/hooks/useCommand";
import * as pendingStore from "@/shared/hooks/pendingCommandStore";
import {
  buildPendingStorageKey,
  clearPendingCommand,
  extractCommandEtag,
  isUncertainCommandError,
  loadPendingCommand,
  readPendingCommandSync,
  savePendingCommandSync,
} from "@/shared/hooks/pendingCommandStore";

function CommandHarness({
  send,
  saved,
  persistKey = "unit-cmd",
}: {
  send: (operationId: string, input: { count: number; version?: number }) => Promise<unknown>;
  saved: () => void | Promise<void>;
  persistKey?: string;
}) {
  const cmd = useCommand(send, saved, { persistKey });
  return (
    <div>
      <button
        type="button"
        onClick={() => cmd.submit({ count: 1, version: 2 })}
      >
        Submit
      </button>
      <button type="button" onClick={() => cmd.retry()}>
        Retry
      </button>
      <button type="button" onClick={() => void cmd.discardPending()}>
        Discard
      </button>
      <div data-testid="uncertain">{String(cmd.uncertain)}</div>
      <div data-testid="recovery">{String(cmd.hasPendingRecovery)}</div>
    </div>
  );
}

describe("pendingCommandStore and useCommand", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(async () => {
    cleanup();
    await clearPendingCommand(buildPendingStorageKey("unit-cmd"));
    vi.restoreAllMocks();
  });

  it("extracts ETag/version values and classifies uncertain vs definite errors", () => {
    expect(extractCommandEtag({ etag: ' "v4" ' })).toBe('"v4"');
    expect(extractCommandEtag({ version: 7 })).toBe("7");
    expect(extractCommandEtag({ body: { version: 9 } })).toBe("9");
    expect(extractCommandEtag(null)).toBeUndefined();

    expect(isUncertainCommandError(new Error("Network dropped"))).toBe(true);
    expect(isUncertainCommandError(new ApiError(408, "Timeout"))).toBe(true);
    expect(isUncertainCommandError(new ApiError(503, "Server down"))).toBe(true);
    expect(isUncertainCommandError(new ApiError(422, "Validation"))).toBe(false);
    expect(isUncertainCommandError(new ApiError(409, "Conflict"))).toBe(false);
  });

  it("persists and recovers pending command records across sessionStorage and IndexedDB", async () => {
    const key = buildPendingStorageKey("persist-check", "org:user-1");
    savePendingCommandSync({
      storageKey: key,
      operationId: "op-abc-123",
      payload: { qty: 10 },
      payloadJson: '{"qty":10}',
      etag: "3",
      status: "uncertain",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    expect(readPendingCommandSync(key)?.operationId).toBe("op-abc-123");

    sessionStorage.clear();
    const loadedFromIdb = await loadPendingCommand(key);
    expect(loadedFromIdb?.operationId).toBe("op-abc-123");

    await clearPendingCommand(key);
    expect(await loadPendingCommand(key)).toBeNull();
  });

  it("does not restore a pending command from an IndexedDB read that started before clearing it", async () => {
    const key = buildPendingStorageKey("unit-cmd");
    savePendingCommandSync({
      storageKey: key,
      operationId: "old-op",
      payload: {},
      payloadJson: "{}",
      status: "uncertain",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    sessionStorage.clear();
    expect((await loadPendingCommand(key))?.operationId).toBe("old-op");
    sessionStorage.clear();
    const reading = loadPendingCommand(key);
    await clearPendingCommand(key);

    expect(await reading).toBeNull();
    expect(readPendingCommandSync(key)).toBeNull();
    expect(await loadPendingCommand(key)).toBeNull();
  });

  it("reuses the exact operationId across uncertain retries and clears pending state on success", async () => {
    const sentOps: string[] = [];
    const saved = vi.fn();
    const send = vi.fn(async (operationId: string) => {
      sentOps.push(operationId);
      if (sentOps.length === 1) {
        throw new ApiError(504, "Gateway timeout");
      }
      return { ok: true };
    });

    const client = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <CommandHarness send={send} saved={saved} />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() =>
      expect(screen.getByTestId("uncertain").textContent).toBe("true"),
    );
    expect(screen.getByTestId("recovery").textContent).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));

    expect(sentOps).toHaveLength(2);
    expect(sentOps[1]).toBe(sentOps[0]);
    expect(screen.getByTestId("uncertain").textContent).toBe("false");
    expect(screen.getByTestId("recovery").textContent).toBe("false");
  });

  it("keeps recovery when the initial IndexedDB read completes after a 504", async () => {
    const read = vi.spyOn(pendingStore, "loadPendingCommand");
    let settleRead!: (value: null) => void;
    read.mockImplementationOnce(() => new Promise((resolve) => { settleRead = resolve; }));
    const send = vi.fn<Parameters<typeof CommandHarness>[0]["send"]>()
      .mockRejectedValueOnce(new ApiError(504, "Gateway timeout"))
      .mockResolvedValueOnce({ ok: true });
    const saved = vi.fn();
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <CommandHarness send={send} saved={saved} />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() => expect(screen.getByTestId("recovery").textContent).toBe("true"));
    await act(async () => settleRead(null));
    expect(screen.getByTestId("uncertain").textContent).toBe("true");
    expect(screen.getByTestId("recovery").textContent).toBe("true");
    const key = buildPendingStorageKey("unit-cmd");
    expect(readPendingCommandSync(key)?.operationId).toBe(send.mock.calls[0][0]);

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(send.mock.calls[1][0]).toBe(send.mock.calls[0][0]);
    expect(readPendingCommandSync(key)).toBeNull();
    expect(screen.getByTestId("recovery").textContent).toBe("false");
  });

  it("clears pending state immediately when a definite 4xx business error occurs", async () => {
    const saved = vi.fn();
    const send = vi.fn(async () => {
      throw new ApiError(422, "Invalid lot quantity");
    });

    const client = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <CommandHarness send={send} saved={saved} />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));

    expect(saved).not.toHaveBeenCalled();
    expect(screen.getByTestId("uncertain").textContent).toBe("false");
    expect(screen.getByTestId("recovery").textContent).toBe("false");
  });
});
