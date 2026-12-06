import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ledgerEndpoints } from "@/api/ledger";
import i18n from "@/app/i18n";
import { useAuthStore } from "@/app/store/authStore";
import { OperationEntryPage } from "@/features/mill/pages/OperationEntryPage";

afterEach(() => {
  cleanup();
  useAuthStore.setState({ user: null, isAuthenticated: false, accessToken: null, hasUnsavedDrafts: false });
});

it.each([
  { title: "retries committing the same saved draft", output: "10", awaitingReview: false },
  { title: "hands the saved draft to the variance queue", output: "9.99", awaitingReview: true },
])("sends the processing contract and $title", async ({ output, awaitingReview }) => {
  await i18n.changeLanguage("en");
  useAuthStore.setState({
    user: { id: "operator", role: "MILL_OPERATOR", isActive: true, email: "operator@example.test", displayName: "Operator", permissions: ["conversions.write"] },
  });
  vi.spyOn(ledgerEndpoints, "getLots").mockResolvedValue({ items: [
    { id: "lot", code: "DRY-01", ownerId: "owner", commodityId: "commodity", productIdentity: "DRIED_PADDY",
      positions: [{ facilityId: "facility", locationId: "input", quantityKg: "10", availableKg: "10", poolRevision: 4 }] },
  ] });
  vi.spyOn(ledgerEndpoints, "getSetup").mockResolvedValue({
    equipment: [{ id: "equipment", facilityId: "facility", name: "Mill", version: "equipment-version" }],
    locations: [{ id: "output", facilityId: "facility", name: "Output silo", kind: "STORE", mixedBulk: false, cleared: true, ownerId: "owner", version: "location-version" }],
    policies: [{ id: "policy", kind: "MILLING", facilityId: "facility", tolerancePercent: "0.1", effectiveFrom: "2026-01-01T00:00:00Z", evidenceId: "evidence" }],
  });
  const save = vi.spyOn(ledgerEndpoints, "recordOperation").mockImplementation(async body => ({ id: (body as { id: string }).id }));
  const commit = vi.spyOn(ledgerEndpoints, "commitOperation")
    .mockRejectedValueOnce(new Error("Lost commit response")).mockResolvedValue({ id: "committed" });
  const screenView = render(<MemoryRouter><OperationEntryPage /></MemoryRouter>);
  await screen.findByRole("option", { name: "Mill" });
  fireEvent.change(screen.getByLabelText("Processing equipment"), { target: { value: "equipment" } });
  fireEvent.change(screen.getByLabelText("Output storage location"), { target: { value: "output" } });
  fireEvent.change(screenView.container.querySelector("#input-mass-field")!, { target: { value: "10" } });
  fireEvent.change(screenView.container.querySelector("#head-rice-field")!, { target: { value: output } });
  const submit = screen.getByRole("button", { name: "Validate & Record in Ledger" });
  fireEvent.click(submit);
  if (awaitingReview) {
    await screen.findByRole("link", { name: "Processing variance review" });
    expect(commit).not.toHaveBeenCalled();
  } else {
    await screen.findByText("Lost commit response");
    fireEvent.click(submit);
    await waitFor(() => expect(commit).toHaveBeenCalledTimes(2));
    expect(commit.mock.calls[1]).toEqual(commit.mock.calls[0]);
  }
  expect(save).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledWith({
    id: expect.any(String), ownerId: "owner", facilityId: "facility", kind: "MILLING",
    equipmentId: "equipment", occurredAt: expect.any(String), declaredLossKg: "0", declaredLossReason: "",
    inputs: [{ lotId: "lot", locationId: "input", quantityKg: "10", poolRevision: 4 }],
    outputs: [{ id: expect.any(String), stage: "HEAD_RICE", productIdentity: "HEAD_RICE", locationId: "output", commodityId: "commodity", quantityKg: output }],
  });
});

it("allows choosing distinct storage locations per milling fraction and guards separate SILO conflicts", async () => {
  await i18n.changeLanguage("en");
  useAuthStore.setState({
    user: { id: "operator", role: "MILL_OPERATOR", isActive: true, email: "operator@example.test", displayName: "Operator", permissions: ["conversions.write"] },
  });
  vi.spyOn(ledgerEndpoints, "getLots").mockResolvedValue({
    items: [
      {
        id: "lot",
        code: "DRY-01",
        ownerId: "owner",
        commodityId: "commodity",
        productIdentity: "DRIED_PADDY",
        positions: [{ facilityId: "facility", locationId: "input", quantityKg: "100", availableKg: "100", poolRevision: 4 }],
      },
    ],
  });
  vi.spyOn(ledgerEndpoints, "getSetup").mockResolvedValue({
    equipment: [{ id: "equipment", facilityId: "facility", name: "Mill", version: "equipment-version" }],
    locations: [
      { id: "silo-head", facilityId: "facility", name: "Head Silo", kind: "SILO", mixedBulk: false, cleared: true, ownerId: "owner", version: "v1" },
      { id: "store-broken", facilityId: "facility", name: "Broken Store", kind: "STORE", mixedBulk: false, cleared: true, ownerId: "owner", version: "v2" },
      { id: "pool-bran", facilityId: "facility", name: "Bran Pool", kind: "SILO", mixedBulk: true, cleared: true, ownerId: "owner", version: "v3" },
      { id: "store-husk", facilityId: "facility", name: "Husk Store", kind: "STORE", mixedBulk: false, cleared: true, ownerId: "owner", version: "v4" },
    ],
    policies: [{ id: "policy", kind: "MILLING", facilityId: "facility", tolerancePercent: "0.1", effectiveFrom: "2026-01-01T00:00:00Z", evidenceId: "evidence" }],
  });
  const save = vi.spyOn(ledgerEndpoints, "recordOperation").mockImplementation(async (body) => ({ id: (body as { id: string }).id }));
  const commit = vi.spyOn(ledgerEndpoints, "commitOperation").mockResolvedValue({ id: "committed", code: "OP-01" });

  const view = render(<MemoryRouter><OperationEntryPage /></MemoryRouter>);
  await screen.findByRole("option", { name: "Mill" });

  fireEvent.change(screen.getByLabelText("Processing equipment"), { target: { value: "equipment" } });
  fireEvent.change(view.container.querySelector("#input-mass-field")!, { target: { value: "100" } });
  fireEvent.change(view.container.querySelector("#head-rice-field")!, { target: { value: "65" } });
  fireEvent.change(view.container.querySelector("#broken-rice-field")!, { target: { value: "10" } });
  fireEvent.change(view.container.querySelector("#bran-field")!, { target: { value: "10" } });
  fireEvent.change(view.container.querySelector("#husk-field")!, { target: { value: "15" } });

  // Selecting the same separate SILO for two positive fractions warns and blocks commit
  fireEvent.change(view.container.querySelector("#head-rice-location")!, { target: { value: "silo-head" } });
  fireEvent.change(view.container.querySelector("#broken-rice-location")!, { target: { value: "silo-head" } });
  fireEvent.change(view.container.querySelector("#bran-location")!, { target: { value: "pool-bran" } });
  fireEvent.change(view.container.querySelector("#husk-location")!, { target: { value: "store-husk" } });

  expect(screen.getByRole("alert").textContent ?? "").toContain("Head Silo");
  fireEvent.click(screen.getByRole("button", { name: "Validate & Record in Ledger" }));
  expect(save).not.toHaveBeenCalled();

  // Switching broken rice to its own store clears conflict and submits distinct locationId per fraction
  fireEvent.change(view.container.querySelector("#broken-rice-location")!, { target: { value: "store-broken" } });
  fireEvent.click(screen.getByRole("button", { name: "Validate & Record in Ledger" }));

  await waitFor(() => expect(commit).toHaveBeenCalledTimes(1));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      kind: "MILLING",
      outputs: [
        expect.objectContaining({ stage: "HEAD_RICE", locationId: "silo-head", quantityKg: "65" }),
        expect.objectContaining({ stage: "BROKEN_RICE", locationId: "store-broken", quantityKg: "10" }),
        expect.objectContaining({ stage: "BRAN", locationId: "pool-bran", quantityKg: "10" }),
        expect.objectContaining({ stage: "HUSK", locationId: "store-husk", quantityKg: "15" }),
      ],
    }),
  );
});
