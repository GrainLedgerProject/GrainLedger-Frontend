import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import i18n from "@/app/i18n";
import { catalogsEndpoints } from "@/api/catalogs";
import { residueEndpoints } from "@/api/residue";
import { ResidueProfilesPage } from "@/features/compliance/pages/ResidueProfilesPage";
import {
  auditMassDefault,
  auditMethod,
  auditMethodPolicy,
  auditPack,
  auditPage,
  auditSystemFactor,
} from "../fixtures/apiAuditData";

const auth = vi.hoisted(() => ({
  user: {
    id: "admin-1",
    organizationId: "mill-org",
    role: "MILL_ADMIN" as const,
    permissions: ["residue.policy.manage"],
  },
}));

vi.mock("@/app/store/authStore", () => ({
  useAuthStore: (selector: (state: typeof auth) => unknown) => selector(auth),
}));
vi.mock("@/api/catalogs", () => ({
  catalogsEndpoints: {
    getCommodities: vi.fn(),
    getActiveSubstances: vi.fn(),
  },
}));
vi.mock("@/api/residue", () => ({
  residueEndpoints: {
    getMassDefaults: vi.fn(),
    createMassDefault: vi.fn(),
    getAnalyticalMethods: vi.fn(),
    createAnalyticalMethod: vi.fn(),
    setAnalyticalMethodStatus: vi.fn(),
    getMethodPolicies: vi.fn(),
    createMethodPolicy: vi.fn(),
    getSubstanceFactors: vi.fn(),
    createSubstanceFactor: vi.fn(),
    getPacks: vi.fn(),
    createPack: vi.fn(),
  },
}));

let cache: QueryClient;

beforeEach(async () => {
  vi.resetAllMocks();
  await i18n.changeLanguage("vi");
  auth.user.permissions = ["residue.policy.manage"];
  vi.mocked(catalogsEndpoints.getCommodities).mockResolvedValue(
    auditPage([
      {
        id: "rice-1",
        code: "RICE",
        name: "Gạo",
        createdBy: null,
        version: 1,
        canEdit: true,
        canDelete: true,
        isArchived: false,
      },
    ]),
  );
  vi.mocked(catalogsEndpoints.getActiveSubstances).mockResolvedValue(
    auditPage([{ id: "sub-1", code: "TCZ", name: "Tricyclazole" }]),
  );
  vi.mocked(residueEndpoints.getMassDefaults).mockResolvedValue({
    items: [auditMassDefault],
  });
  vi.mocked(residueEndpoints.getAnalyticalMethods).mockResolvedValue({
    items: [auditMethod],
  });
  vi.mocked(residueEndpoints.getMethodPolicies).mockResolvedValue({
    items: [auditMethodPolicy],
  });
  vi.mocked(residueEndpoints.getSubstanceFactors).mockResolvedValue({
    items: [auditSystemFactor],
  });
  vi.mocked(residueEndpoints.getPacks).mockResolvedValue({
    items: [auditPack],
  });
  cache = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
});

afterEach(() => {
  cleanup();
  cache.clear();
});

function mount() {
  return render(
    <MemoryRouter>
      <QueryClientProvider client={cache}>
        <ResidueProfilesPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("4-layer Residue Policy Packs workspace", () => {
  it("renders all 4 policy layers without legacy retirement buttons", async () => {
    mount();
    expect(await screen.findByText("RICE-FLOW-01")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Ngừng sử dụng hồ sơ/i })).toBeNull();

    // Switch to Layer 1: Mass Defaults
    fireEvent.click(screen.getByRole("tab", { name: /Bảo toàn khối lượng/i }));
    expect(await screen.findByText(/BLENDING/)).toBeTruthy();

    // Switch to Layer 2: Analytical Methods & Lab Policies
    fireEvent.click(screen.getByRole("tab", { name: /Phương pháp & Diễn giải Lab/i }));
    expect(await screen.findByText("LC-MS/MS")).toBeTruthy();
    vi.mocked(residueEndpoints.setAnalyticalMethodStatus).mockResolvedValue({
      ...auditMethod,
      isActive: false,
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Ngừng kích hoạt phương pháp LC-MS\/MS/i }),
    );
    await waitFor(() =>
      expect(residueEndpoints.setAnalyticalMethodStatus).toHaveBeenCalledWith(
        "method-1",
        { isActive: false },
      ),
    );

    // Switch to Layer 3: Processing Factors Matrix
    fireEvent.click(screen.getByRole("tab", { name: /Ma trận hệ số chế biến/i }));
    expect(await screen.findByText("Tricyclazole")).toBeTruthy();
    expect(screen.getByText("0.95 – 1.05")).toBeTruthy();
    expect(screen.getByText("0.40")).toBeTruthy();
  });

  it("hides admin write actions when user only has read permissions", async () => {
    auth.user.permissions = ["residue.evaluate"];
    mount();
    expect(await screen.findByText("RICE-FLOW-01")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: /Công bố gói chính sách mới/i }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /Ma trận hệ số chế biến/i }));
    expect(await screen.findByText("Chỉ đọc")).toBeTruthy();
  });
});
