import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import i18n from "@/app/i18n";
import { useAuthStore } from "@/app/store/authStore";
import { CropSeasonsPage } from "@/features/field/pages/CropSeasonsPage";
import type { UserRole } from "@/shared/types/roles";

const companyId = "10000000-0000-4000-8000-000000000001";
const season = {
  id: "10000000-0000-4000-8000-000000000002", companyId, name: "Winter–Spring 2027",
  startsOn: "2026-12-01", endsOn: "2027-03-31", createdBy: "actor", version: 9, canEdit: true, canDelete: true,
};
const plot = { id: "10000000-0000-4000-8000-000000000003", code: "PLT-100" };
const calls = vi.fn<typeof fetch>();
const requests = (method: string) => calls.mock.calls.filter(([, init]) => (init?.method ?? "GET") === method);
const url = (request: RequestInfo | URL) => new URL(String(request), "http://localhost");
const page = <T,>(items: T[]) => Response.json({ items, page: 1, pageSize: 15, totalCount: items.length, hasMore: false });

function openAs(role: UserRole, permissions: string[]) {
  useAuthStore.setState({ user: { id: "actor", organizationId: companyId, role, permissions, isActive: true, displayName: "Test user", email: "test@example.test" } });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><CropSeasonsPage /></QueryClientProvider>);
}

beforeEach(async () => {
  await i18n.changeLanguage("en");
  calls.mockReset();
  vi.stubGlobal("fetch", calls);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  useAuthStore.setState({ user: null });
});

it("creates a season for the chosen customer and updates it with the loaded reference version", async () => {
  let created = false;
  let current = season;
  calls.mockImplementation(async (input, init) => {
    if (url(input).pathname === "/api/admin/organizations") return Response.json([{ id: companyId, kind: "Customer", name: "Customer One" }, { id: "mill", kind: "Mill", name: "Mill One" }]);
    if (init?.method === "POST") { created = true; return Response.json(season, { status: 201 }); }
    if (init?.method === "PUT") { current = { ...season, name: "Updated season", version: 10 }; return Response.json(current); }
    if (url(input).pathname === `/api/crop-seasons/${season.id}`) return Response.json(current);
    return page(created ? [current] : []);
  });
  openAs("MILL_ADMIN", ["platform.configure"]);
  await screen.findByRole("option", { name: "Customer One" });
  expect(screen.queryByRole("option", { name: "Mill One" })).toBeNull();
  expect(requests("GET").map(([input]) => url(input).pathname)).toEqual(["/api/admin/organizations"]);
  fireEvent.change(screen.getByLabelText("Customer company"), { target: { value: companyId } });
  fireEvent.click(await screen.findByRole("button", { name: "Add season" }));
  const create = within(screen.getByRole("dialog", { name: "Add season" }));
  fireEvent.change(create.getByLabelText("Season name"), { target: { value: season.name } });
  fireEvent.change(create.getByLabelText("Start date"), { target: { value: season.startsOn } });
  fireEvent.change(create.getByLabelText("End date"), { target: { value: "2026-11-30" } });
  fireEvent.click(create.getByRole("button", { name: "Save changes" }));
  expect(requests("POST")).toHaveLength(0);
  fireEvent.change(create.getByLabelText("End date"), { target: { value: season.endsOn } });
  fireEvent.click(create.getByRole("button", { name: "Save changes" }));
  await screen.findByText("Season added.");
  const body = { companyId, name: season.name, startsOn: season.startsOn, endsOn: season.endsOn };
  expect(JSON.parse(String(requests("POST")[0][1]?.body))).toEqual(body);
  expect(requests("GET").find(([input]) => url(input).pathname === "/api/crop-seasons")?.[0]).toContain(`companyId=${companyId}`);
  fireEvent.click(await screen.findByRole("button", { name: "Edit season" }));
  const edit = within(screen.getByRole("dialog", { name: "Edit season" }));
  fireEvent.change(edit.getByLabelText("Season name"), { target: { value: "Updated season" } });
  fireEvent.click(edit.getByRole("button", { name: "Save changes" }));
  await screen.findByText("Season updated.");
  expect(JSON.parse(String(requests("PUT")[0][1]?.body))).toEqual({ ...body, name: "Updated season", expectedVersion: 9 });
  expect(requests("GET").some(([input]) => url(input).pathname === "/api/plot-seasons")).toBe(false);
});

it("links a plot with schema v1, replays the exact request after a lost response, and protects referenced links", async () => {
  const varietyId = "10000000-0000-4000-8000-000000000004";
  let linked = false;
  calls.mockImplementation(async (input, init) => {
    const endpoint = url(input);
    if (endpoint.pathname === "/api/plots") return page([plot]);
    if (endpoint.pathname === "/api/rice-varieties") return page([{ id: varietyId, code: "ST25", name: "ST25" }]);
    if (endpoint.pathname === `/api/crop-seasons/${season.id}`) return Response.json(season);
    if (endpoint.pathname === "/api/plot-seasons") {
      if (init?.method === "POST") {
        if (requests("POST").length === 1) throw new TypeError("Connection lost");
        linked = true;
        return Response.json({ id: "link", ...JSON.parse(String(init.body)).payload });
      }
      return page(linked ? [{ id: "link", plotCode: plot.code, riceVarietyId: varietyId, riceVariety: "ST25", canEdit: false, canDelete: false }] : []);
    }
    return page([season]);
  });
  openAs("CUSTOMER_PROCUREMENT_OFFICER", ["farms.write"]);
  expect(await screen.findByLabelText(/Crop season/)).toBeTruthy();
  fireEvent.click(await screen.findByRole("button", { name: "Link plot" }));
  const dialog = within(screen.getByRole("dialog", { name: "Link plot" }));
  await dialog.findByRole("option", { name: plot.code });
  fireEvent.change(dialog.getByLabelText("Plot code"), { target: { value: plot.id } });
  const varietySelect = await dialog.findByRole("combobox", { name: "Rice variety" });
  fireEvent.change(varietySelect, { target: { value: varietyId } });
  fireEvent.click(dialog.getByRole("button", { name: "Save changes" }));
  fireEvent.click(await dialog.findByRole("button", { name: "Retry" }));
  expect(await screen.findByText("Plot linked to the season.")).toBeTruthy();
  expect(await screen.findByText("Read only")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Add season" })).toBeNull();
  expect(screen.queryByRole("button", { name: `Edit plot ${plot.code}` })).toBeNull();
  expect(url(requests("GET").find(([input]) => url(input).pathname === "/api/plot-seasons")![0]).searchParams.get("seasonId")).toBe(season.id);
  const [first, retry] = requests("POST");
  expect(retry[1]?.body).toBe(first[1]?.body);
  expect(JSON.parse(String(first[1]?.body))).toMatchObject({
    payloadSchemaVersion: 1, payload: { plotId: plot.id, seasonId: season.id, riceVarietyId: varietyId, riceVariety: null },
  });
});

it("keeps the season and plot actions read-only for the customer manager", async () => {
  calls.mockImplementation(async input => {
    if (url(input).pathname === `/api/crop-seasons/${season.id}`) return Response.json(season);
    if (url(input).pathname === "/api/plot-seasons") return page([{ id: "link", plotCode: plot.code, riceVariety: "ST25", canEdit: true, canDelete: true }]);
    return page([season]);
  });
  openAs("CUSTOMER_MANAGER", ["farms.read"]);
  expect(await screen.findByText("ST25")).toBeTruthy();
  expect((screen.getByLabelText(/Crop season/) as HTMLSelectElement).value).toBe(season.id);
  expect(screen.queryByText("Loading crop season details…")).toBeNull();
  for (const name of ["Add season", "Edit season", "Link plot", `Edit plot ${plot.code}`, `Unlink plot ${plot.code}`]) {
    expect(screen.queryByRole("button", { name })).toBeNull();
  }
});

it("opens spray history in a modal for a plot link and loads declaration details", async () => {
  calls.mockImplementation(async input => {
    const endpoint = url(input);
    if (endpoint.pathname === `/api/crop-seasons/${season.id}`) return Response.json(season);
    if (endpoint.pathname === "/api/plot-seasons") {
      return page([{ id: "link-spray", plotId: plot.id, seasonId: season.id, plotCode: plot.code, seasonName: season.name, riceVariety: "ST25", canEdit: true, canDelete: true }]);
    }
    if (endpoint.pathname === "/api/spray-declarations") {
      return Response.json({
        items: [{
          id: "decl-1",
          plotSeasonId: "link-spray",
          plotCode: plot.code,
          seasonName: season.name,
          appliedOn: "2027-01-12",
          recordedAt: "2027-01-12T09:00:00Z",
          itemCount: 1,
        }],
        page: 1,
        pageSize: 10,
        hasMore: false,
      });
    }
    if (endpoint.pathname === "/api/spray-declarations/decl-1") {
      return Response.json({
        id: "decl-1",
        plotSeasonId: "link-spray",
        appliedOn: "2027-01-12",
        informationSource: "Farmer diary",
        evidenceRef: "EV-900",
        capturedAt: "2027-01-12T08:50:00Z",
        recordedAt: "2027-01-12T09:00:00Z",
        items: [{ id: "item-1", productName: "BioProtect", substanceId: "sub-1" }],
      });
    }
    if (endpoint.pathname === "/api/active-substances") {
      return Response.json({ items: [{ id: "sub-1", code: "AZO", name: "Azoxystrobin" }], page: 1, pageSize: 50, hasMore: false });
    }
    return page([season]);
  });

  openAs("CUSTOMER_MANAGER", ["farms.read"]);
  fireEvent.click(await screen.findByRole("button", { name: /Spray history/ }));

  const dialog = within(await screen.findByRole("dialog", { name: "Spray history" }));
  expect(await dialog.findByText(/PLT-100 · Winter–Spring 2027 · ST25/)).toBeTruthy();
  const sprayListCall = requests("GET").find(([input]) => url(input).pathname === "/api/spray-declarations");
  expect(url(sprayListCall![0]).searchParams.get("plotSeasonId")).toBe("link-spray");

  fireEvent.click(await dialog.findByRole("button", { name: "Details" }));
  expect(await dialog.findByText("Farmer diary")).toBeTruthy();
  expect(dialog.getByText("EV-900")).toBeTruthy();
  expect(await dialog.findByText("BioProtect")).toBeTruthy();
  expect(await dialog.findByText("Azoxystrobin")).toBeTruthy();

  fireEvent.click(dialog.getByRole("button", { name: "Back to list" }));
  expect(await dialog.findByRole("button", { name: "Details" })).toBeTruthy();

  fireEvent.click(dialog.getAllByRole("button", { name: "Close" })[0]);
  expect(screen.queryByRole("dialog", { name: "Spray history" })).toBeNull();
});

it("filters catalog rice varieties in the link-plot selector by name or code and submits the chosen variety", async () => {
  const varieties = [
    { id: "var-1", code: "ST25", name: "Gạo ST25" },
    { id: "var-2", code: "DT8", name: "Đài Thơm 8" },
    { id: "var-3", code: "OM18", name: "OM 18" },
  ];
  calls.mockImplementation(async (input, init) => {
    const endpoint = url(input);
    if (endpoint.pathname === "/api/plots") return page([plot]);
    if (endpoint.pathname === "/api/rice-varieties") return page(varieties);
    if (endpoint.pathname === `/api/crop-seasons/${season.id}`) return Response.json(season);
    if (endpoint.pathname === "/api/plot-seasons") {
      if (init?.method === "POST") {
        return Response.json({ id: "link-var", ...JSON.parse(String(init.body)).payload }, { status: 201 });
      }
      return page([]);
    }
    return page([season]);
  });

  openAs("CUSTOMER_PROCUREMENT_OFFICER", ["farms.write"]);
  fireEvent.click(await screen.findByRole("button", { name: "Link plot" }));
  const dialog = within(screen.getByRole("dialog", { name: "Link plot" }));
  await dialog.findByRole("option", { name: plot.code });
  await dialog.findByRole("option", { name: "Gạo ST25 (ST25)" });

  const searchInput = dialog.getByLabelText("Search by rice variety name or code");
  fireEvent.change(searchInput, { target: { value: "dai thom" } });
  expect(dialog.queryByRole("option", { name: "Đài Thơm 8 (DT8)" })).not.toBeNull();
  expect(dialog.queryByRole("option", { name: "Gạo ST25 (ST25)" })).toBeNull();
  expect(dialog.queryByRole("option", { name: "OM 18 (OM18)" })).toBeNull();

  fireEvent.keyDown(searchInput, { key: "Enter" });
  expect(requests("POST")).toHaveLength(0);

  fireEvent.change(searchInput, { target: { value: "OM18" } });
  expect(dialog.queryByRole("option", { name: "OM 18 (OM18)" })).not.toBeNull();
  expect(dialog.queryByRole("option", { name: "Đài Thơm 8 (DT8)" })).toBeNull();

  fireEvent.change(searchInput, { target: { value: "unknown-variety" } });
  expect(dialog.getByText("No matching rice varieties were found.")).toBeTruthy();

  fireEvent.change(searchInput, { target: { value: "dai thom" } });
  fireEvent.change(dialog.getByLabelText("Plot code"), { target: { value: plot.id } });
  const varietySelect = dialog.getByLabelText("Rice variety") as HTMLSelectElement;
  fireEvent.change(varietySelect, { target: { value: "var-2" } });

  fireEvent.change(searchInput, { target: { value: "OM18" } });
  expect(varietySelect.value).toBe("var-2");
  expect(dialog.queryByRole("option", { name: "Đài Thơm 8 (DT8)" })).not.toBeNull();

  fireEvent.click(dialog.getByRole("button", { name: "Save changes" }));
  expect(await screen.findByText("Plot linked to the season.")).toBeTruthy();
  expect(JSON.parse(String(requests("POST")[0][1]?.body)).payload).toMatchObject({
    plotId: plot.id,
    seasonId: season.id,
    riceVariety: null,
    riceVarietyId: "var-2",
  });
});

it("runs one-click preharvest purchase eligibility check from a plot-season row", async () => {
  calls.mockImplementation(async (input, init) => {
    const endpoint = url(input);
    if (endpoint.pathname === `/api/crop-seasons/${season.id}`) return Response.json(season);
    if (endpoint.pathname === "/api/plot-seasons") {
      return page([{
        id: "link-check",
        plotId: plot.id,
        seasonId: season.id,
        plotCode: plot.code,
        seasonName: season.name,
        riceVariety: "ST25",
        targetMarketId: "mkt-eu",
        targetMarketName: "European Union",
        canEdit: true,
        canDelete: false,
      }]);
    }
    if (endpoint.pathname === "/api/preharvest/reviews") {
      return Response.json({ items: [] });
    }
    if (endpoint.pathname === "/api/preharvest/quick-check" && init?.method === "POST") {
      return Response.json({
        id: "rev-001",
        plotSeasonId: "link-check",
        marketId: "mkt-eu",
        harvestOn: "2027-02-15",
        status: "ELIGIBLE_FOR_SAMPLING",
        recordedStatus: "ELIGIBLE_FOR_SAMPLING",
        sprayCount: 1,
        pendingFarmerSubmissionCount: 0,
        incompleteSprayItemCount: 0,
        noSpraysConfirmed: false,
        evidenceRef: "AUTO",
        reason: "All spray intervals satisfy market rules.",
        reviewedAt: "2027-02-01T08:00:00Z",
        reviewedBy: "actor",
        findings: ["PHI passed for Tricyclazole (16 days >= 14 days)."],
        harvestDateSource: "HARVEST_REPORTED",
      });
    }
    return page([season]);
  });

  openAs("CUSTOMER_PROCUREMENT_OFFICER", ["farms.write"]);
  expect(await screen.findByText("European Union")).toBeTruthy();
  fireEvent.click(await screen.findByRole("button", { name: /Check purchase eligibility/ }));

  const dialog = within(await screen.findByRole("dialog", { name: "Check purchase eligibility" }));

  expect(await dialog.findByText("All spray intervals satisfy market rules.")).toBeTruthy();
  expect(dialog.getByText("PHI passed for Tricyclazole (16 days >= 14 days).")).toBeTruthy();
  const checks = requests("POST").filter(([input]) => url(input).pathname === "/api/preharvest/quick-check");
  expect(checks).toHaveLength(1);
  expect(JSON.parse(String(checks[0]?.[1]?.body))).toEqual({ plotSeasonId: "link-check" });
});

it("displays season phase badges, filters seasons by phase, and shows duration in detail", async () => {
  const ongoingSeason = {
    ...season,
    id: "season-ongoing",
    name: "Ongoing Season 2026",
    startsOn: "2026-11-01",
    endsOn: "2027-02-28",
  };
  const upcomingSeason = {
    ...season,
    id: "season-upcoming",
    name: "Upcoming Season 2027",
    startsOn: "2027-04-01",
    endsOn: "2027-07-31",
  };
  const endedSeason = {
    ...season,
    id: "season-ended",
    name: "Ended Season 2025",
    startsOn: "2025-01-01",
    endsOn: "2025-04-30",
  };
  const allSeasons = [ongoingSeason, upcomingSeason, endedSeason];

  calls.mockImplementation(async (input) => {
    const endpoint = url(input);
    const matched = allSeasons.find((item) => endpoint.pathname === `/api/crop-seasons/${item.id}`);
    if (matched) return Response.json(matched);
    if (endpoint.pathname === "/api/plot-seasons") return page([]);
    return page(allSeasons);
  });

  openAs("CUSTOMER_MANAGER", ["farms.read"]);
  const seasonSelect = (await screen.findByLabelText(/Crop season/)) as HTMLSelectElement;
  expect(within(seasonSelect).getByRole("option", { name: new RegExp(ongoingSeason.name) })).toBeTruthy();
  expect(within(seasonSelect).getByRole("option", { name: new RegExp(upcomingSeason.name) })).toBeTruthy();
  expect(within(seasonSelect).getByRole("option", { name: new RegExp(endedSeason.name) })).toBeTruthy();
  expect(seasonSelect.value).toBe(ongoingSeason.id);

  const phaseGroup = screen.getByRole("group", { name: "Filter by season phase" });
  fireEvent.click(within(phaseGroup).getByRole("button", { name: /Ongoing/ }));
  expect(within(seasonSelect).getByRole("option", { name: new RegExp(ongoingSeason.name) })).toBeTruthy();
  expect(within(seasonSelect).queryByRole("option", { name: new RegExp(upcomingSeason.name) })).toBeNull();
  expect(within(seasonSelect).queryByRole("option", { name: new RegExp(endedSeason.name) })).toBeNull();

  fireEvent.click(within(phaseGroup).getByRole("button", { name: /Upcoming/ }));
  expect(within(seasonSelect).getByRole("option", { name: new RegExp(upcomingSeason.name) })).toBeTruthy();
  expect(within(seasonSelect).queryByRole("option", { name: new RegExp(ongoingSeason.name) })).toBeNull();

  fireEvent.click(within(phaseGroup).getByRole("button", { name: /Ended/ }));
  expect(within(seasonSelect).getByRole("option", { name: new RegExp(endedSeason.name) })).toBeTruthy();
  fireEvent.change(seasonSelect, { target: { value: endedSeason.id } });
  expect(await screen.findByRole("heading", { name: endedSeason.name })).toBeTruthy();
  expect(await screen.findByText("Duration")).toBeTruthy();
  expect(screen.getAllByText("120 days").length).toBeGreaterThanOrEqual(1);
});

it("renders plot commitment notes and target market flags and filters linked plots inline", async () => {
  calls.mockImplementation(async (input) => {
    const endpoint = url(input);
    if (endpoint.pathname === `/api/crop-seasons/${season.id}`) return Response.json(season);
    if (endpoint.pathname === "/api/plot-seasons") {
      return page([
        {
          id: "link-eu",
          plotId: "plot-1",
          seasonId: season.id,
          plotCode: "PLT-EU-01",
          seasonName: season.name,
          riceVariety: "ST25",
          targetMarketId: "mkt-eu",
          targetMarketCode: "EU",
          targetMarketName: "European Union",
          commitmentNote: "No spraying 14 days before harvest",
          canEdit: true,
          canDelete: false,
        },
        {
          id: "link-jp",
          plotId: "plot-2",
          seasonId: season.id,
          plotCode: "PLT-JP-02",
          seasonName: season.name,
          riceVariety: "Đài Thơm 8",
          targetMarketId: "mkt-jp",
          targetMarketCode: "JP",
          targetMarketName: "Japan",
          canEdit: true,
          canDelete: false,
        },
      ]);
    }
    return page([season]);
  });

  const { container } = openAs("CUSTOMER_MANAGER", ["farms.read"]);

  expect(await screen.findByText("No spraying 14 days before harvest")).toBeTruthy();
  expect(screen.getByText("PLT-EU-01")).toBeTruthy();
  expect(screen.getByText("PLT-JP-02")).toBeTruthy();
  expect(container.querySelector('svg[data-market-flag="EU"]')).not.toBeNull();
  expect(container.querySelector('svg[data-market-flag="JP"]')).not.toBeNull();

  const filterInput = screen.getByLabelText("Filter linked plots in this season");
  fireEvent.change(filterInput, { target: { value: "dai thom" } });
  expect(screen.queryByText("PLT-EU-01")).toBeNull();
  expect(screen.getByText("PLT-JP-02")).toBeTruthy();

  fireEvent.change(filterInput, { target: { value: "non-existent" } });
  expect(screen.getByText("No linked plots match your filter.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Clear filter" }));
  expect(screen.getByText("PLT-EU-01")).toBeTruthy();
  expect(screen.getByText("PLT-JP-02")).toBeTruthy();
});
