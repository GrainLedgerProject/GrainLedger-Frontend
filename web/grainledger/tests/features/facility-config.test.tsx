import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/app/i18n";
import { adminEndpoints } from "@/api/admin";
import { ledgerEndpoints, type LocationDto } from "@/api/ledger";
import { ApiError } from "@/api/client";
import { useAuthStore } from "@/app/store/authStore";
import { FacilityConfigPage } from "@/features/admin/pages/FacilityConfigPage";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAuthStore.setState({ user: null, isAuthenticated: false, accessToken: null });
});

it("validates and saves silo capacity, preserves it on unrelated edits, and supports clearing it", async () => {
  useAuthStore.setState({
    isAuthenticated: true,
    accessToken: "mock",
    user: {
      id: "admin-1", email: "admin@grainledger.test", displayName: "Admin",
      role: "MILL_ADMIN", permissions: ["platform.configure"], isActive: true,
    },
  });
  const facilities = [{ id: "mill-a", name: "Nhà máy A", version: "v1" }];
  let location: LocationDto | undefined;
  vi.spyOn(ledgerEndpoints, "getSetup").mockImplementation(async () => ({
    facilities, locations: location ? [location] : [],
  }));
  const create = vi.spyOn(ledgerEndpoints, "createLocation").mockImplementation(async (request) => {
    location = {
      ...(request as Pick<LocationDto, "name" | "kind" | "facilityId" | "capacityKg" | "mixedBulk">),
      id: "silo-a", ownerId: null, version: "v1", cleared: true, canEdit: true,
    };
    return location;
  });
  const edit = vi.spyOn(ledgerEndpoints, "updateLocation").mockImplementation(async (_id, request) => {
    if ((request as { capacityKg?: number }).capacityKg === 100) {
      throw new ApiError(409, "Location capacity cannot be less than current on-hand stock");
    }
    location = { ...location!, ...request, version: "v2" };
    return location;
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><FacilityConfigPage /></QueryClientProvider>);
  fireEvent.click(await screen.findByRole("button", { name: "Thêm Silo/Kho" }));
  const createDialog = within(screen.getByRole("dialog"));
  fireEvent.change(createDialog.getByLabelText(/Tên Vị trí/), { target: { value: "Silo A" } });
  fireEvent.change(createDialog.getByLabelText(/Phân loại Vị trí/), { target: { value: "SILO" } });
  const capacity = createDialog.getByLabelText("Sức chứa tối đa (kg)");
  for (const invalid of ["-1", "0", "1.0000001", "1000000000000", "abc"]) {
    fireEvent.change(capacity, { target: { value: invalid } });
    fireEvent.click(createDialog.getByRole("button", { name: "Tạo mới" }));
    expect((await createDialog.findByRole("alert")).textContent).toContain("Sức chứa phải lớn hơn 0");
    expect(create).not.toHaveBeenCalled();
  }
  fireEvent.change(capacity, { target: { value: "5000" } });
  fireEvent.click(createDialog.getByRole("button", { name: "Tạo mới" }));
  expect(await screen.findByText("5.000 kg")).toBeTruthy();
  expect(create).toHaveBeenCalledWith(expect.objectContaining({ kind: "SILO", capacityKg: 5000 }));

  fireEvent.click(screen.getByTitle("Chỉnh sửa vị trí"));
  let editDialog = within(screen.getByRole("dialog"));
  expect(editDialog.getByDisplayValue("5000")).toBeTruthy();
  fireEvent.click(editDialog.getByRole("button", { name: "Lưu thay đổi" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(edit.mock.calls[0][1]).not.toHaveProperty("capacityKg");
  expect(await screen.findByText("5.000 kg")).toBeTruthy();

  fireEvent.click(screen.getByTitle("Chỉnh sửa vị trí"));
  editDialog = within(screen.getByRole("dialog"));
  const editCapacity = editDialog.getByLabelText("Sức chứa tối đa (kg)");
  fireEvent.change(editCapacity, { target: { value: "100" } });
  fireEvent.click(editDialog.getByRole("button", { name: "Lưu thay đổi" }));
  expect((await editDialog.findByRole("alert")).textContent).toContain("current on-hand stock");
  fireEvent.change(editCapacity, { target: { value: "" } });
  fireEvent.click(editDialog.getByRole("button", { name: "Lưu thay đổi" }));
  expect(await screen.findByText("Không giới hạn")).toBeTruthy();
  expect(edit).toHaveBeenLastCalledWith("silo-a", expect.objectContaining({ capacityKg: null }));
});

it("submits the selected facility's version and keeps a rejected edit in its dialog", async () => {
  useAuthStore.setState({
    isAuthenticated: true,
    accessToken: "mock",
    user: {
      id: "admin-1",
      email: "admin@grainledger.test",
      displayName: "Admin",
      role: "MILL_ADMIN",
      permissions: ["platform.configure"],
      isActive: true,
    },
  });
  vi.spyOn(ledgerEndpoints, "getSetup").mockResolvedValue({
    facilities: [{ id: "mill-a", name: "Nhà máy A", version: "revision-12", canEdit: true }],
  });
  const update = vi.spyOn(ledgerEndpoints, "updateFacility").mockRejectedValue(new Error("Version conflict"));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><FacilityConfigPage /></QueryClientProvider>);
  fireEvent.click(await screen.findByTitle("Sửa tên cơ sở nhà máy"));
  const dialog = within(await screen.findByRole("dialog"));
  const name = dialog.getByDisplayValue("Nhà máy A");
  fireEvent.change(name, { target: { value: "Nhà máy B" } });
  fireEvent.submit(name.closest("form")!);
  expect((await dialog.findByRole("alert")).textContent).toContain("Version conflict");
  expect(update).toHaveBeenCalledWith("mill-a", { name: "Nhà máy B", version: "revision-12" });
  expect(dialog.getByDisplayValue("Nhà máy B")).toBeTruthy();
});

it("renders synchronized FacilityAssignments panel, creates and updates staff assignments", async () => {
  useAuthStore.setState({
    isAuthenticated: true,
    accessToken: "mock",
    user: {
      id: "admin-1",
      email: "admin@grainledger.test",
      displayName: "Admin",
      role: "MILL_ADMIN",
      permissions: ["platform.configure"],
      isActive: true,
    },
  });
  vi.spyOn(ledgerEndpoints, "getSetup").mockResolvedValue({
    facilities: [{ id: "fac-1", name: "Nhà máy Thốt Nốt", version: "v1", canEdit: true }],
    assignments: [
      {
        userId: "op-1",
        facilityId: "fac-1",
        version: "a-v1",
        canEdit: true,
        canDelete: true,
      },
    ],
  });
  vi.spyOn(adminEndpoints, "getUsers").mockResolvedValue([
    {
      id: "op-1",
      email: "op@grainledger.test",
      displayName: "Nguyễn Văn Vận Hành",
      role: "MillOperator",
      organizationId: null,
      organizationName: null,
      isActive: true,
    },
    {
      id: "mgr-1",
      email: "mgr@grainledger.test",
      displayName: "Trần Quản Lý",
      role: "MillManager",
      organizationId: null,
      organizationName: null,
      isActive: true,
    },
  ]);
  const updateAssign = vi.spyOn(ledgerEndpoints, "updateAssignment").mockResolvedValue({});

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <FacilityConfigPage />
    </QueryClientProvider>,
  );

  expect(await screen.findByText("Phân công nhân sự theo cơ sở")).toBeTruthy();
  const assignmentsSection = screen.getByRole("region", {
    name: "Phân công nhân sự theo cơ sở",
  });
  expect(
    await within(assignmentsSection).findByText("Nguyễn Văn Vận Hành"),
  ).toBeTruthy();
  expect(within(assignmentsSection).getByText("MillOperator")).toBeTruthy();

  fireEvent.click(within(assignmentsSection).getByRole("button", { name: "Sửa" }));
  expect(within(assignmentsSection).getByText("Đang chỉnh sửa")).toBeTruthy();

  const staffSelect = within(assignmentsSection).getByLabelText(
    /Nhân sự đang hoạt động/,
  );
  fireEvent.change(staffSelect, { target: { value: "mgr-1" } });
  fireEvent.submit(staffSelect.closest("form")!);

  await waitFor(() =>
    expect(updateAssign).toHaveBeenCalledWith("op-1", "fac-1", {
      version: "a-v1",
      newUserId: "mgr-1",
      newFacilityId: "fac-1",
    }),
  );
  expect(
    await within(assignmentsSection).findByText("Đã cập nhật phân công."),
  ).toBeTruthy();
});
