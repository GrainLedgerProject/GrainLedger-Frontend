import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import i18n from "@/app/i18n";
import { procurementEndpoints, type CropSeasonReference, type PlotGeometry, type PlotSeasonReference } from "@/api/procurement";
import { catalogEndpoints } from "@/api/catalogs";
import { plotSeasonContextEndpoints } from "@/api/captureExtended";
import { useAuthStore } from "@/app/store/authStore";
import { PlotRegistrationPage } from "@/features/field/pages/PlotRegistrationPage";

vi.mock("@/features/field/components/MapLocationPicker", () => ({
  MapLocationPicker: ({ polygon, readOnly, onChange }: {
    polygon?: [number, number][][];
    readOnly?: boolean;
    onChange: (point: { lat: number; lng: number; formatted: string }) => void;
  }) => (
    <div data-testid="mock-map-picker" data-readonly={String(Boolean(readOnly))}>
      {polygon ? <span>Saved polygon</span> : (
        <button type="button" onClick={() => onChange({ lat: 10.3541, lng: 106.0125, formatted: "10.3541, 106.0125" })}>Select test location</button>
      )}
    </div>
  ),
}));

const plot = { id: "plot", farmerId: "farmer", code: "PLT-0042-01", areaHa: 1.5, version: 4, canEdit: true };
const geometry: PlotGeometry = { type: "Polygon", coordinates: [[[106, 10], [106, 11], [107, 11], [106, 10]]] };

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><PlotRegistrationPage /></QueryClientProvider>);
}

beforeEach(async () => {
  await i18n.changeLanguage("en");
  useAuthStore.setState({
    isAuthenticated: true,
    accessToken: "mock",
    user: {
      id: "purchasing-1",
      email: "purchasing@grainledger.test",
      displayName: "Purchaser",
      role: "CUSTOMER_PROCUREMENT_OFFICER",
      permissions: ["farms.write", "purchases.write"],
      isActive: true,
    },
  });
  vi.spyOn(procurementEndpoints, "getPlots").mockResolvedValue({ items: [plot] });
  vi.spyOn(procurementEndpoints, "getFarmers").mockResolvedValue({ items: [{ id: "farmer", code: "FRM-0042", name: "Example farmer" }] });
});
afterEach(() => {
  cleanup();
  useAuthStore.setState({ user: null, isAuthenticated: false, accessToken: null });
});

it("uses schema v2 and displays the server-assigned plot code", async () => {
  const point: PlotGeometry = { type: "Point", coordinates: [106.0125, 10.3541] };
  const create = vi.spyOn(procurementEndpoints, "createPlot").mockResolvedValue({ ...plot, code: "PLT-0042-02", geometry: point });
  mount();
  await screen.findByText(plot.code);
  fireEvent.click(screen.getByRole("button", { name: "Add plot" }));
  const dialog = within(screen.getByRole("dialog", { name: "Register plot" }));
  fireEvent.change(dialog.getByRole("spinbutton"), { target: { value: "1.5" } });
  fireEvent.click(dialog.getByRole("button", { name: "Select test location" }));
  fireEvent.click(dialog.getByRole("button", { name: "Register plot" }));
  expect(await screen.findByText("Registered plot PLT-0042-02")).toBeTruthy();
  expect(create).toHaveBeenCalledWith(expect.objectContaining({
    payloadSchemaVersion: 2,
    payload: expect.objectContaining({ code: null, farmerId: "farmer", areaHa: 1.5, geometry: point }),
  }));
});

it("loads plot detail before editing and keeps the existing polygon and owner", async () => {
  const detail = vi.spyOn(procurementEndpoints, "getPlot").mockResolvedValue({ ...plot, geometry });
  const update = vi.spyOn(procurementEndpoints, "updatePlot").mockResolvedValue({});
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Edit plot" }));
  const dialog = within(await screen.findByRole("dialog", { name: "Update plot" }));
  expect(detail).toHaveBeenCalledWith(plot.id);
  expect(dialog.getByText("Saved polygon")).toBeTruthy();
  expect((dialog.getByRole("combobox") as HTMLSelectElement).disabled).toBe(true);
  fireEvent.change(dialog.getByRole("spinbutton"), { target: { value: "2.5" } });
  fireEvent.click(dialog.getByRole("button", { name: "Save changes" }));
  await waitFor(() => expect(update).toHaveBeenCalledWith(plot.id, {
    farmerId: plot.farmerId, code: null, geometry, areaHa: 2.5, expectedVersion: 4,
  }));
});

it("opens redesigned GIS preview modal with read-only map, copy, Google Maps link, seasons, and edit handoff", async () => {
  const point: PlotGeometry = { type: "Point", coordinates: [106.0125, 10.3541] };
  vi.spyOn(procurementEndpoints, "getPlot").mockResolvedValue({ ...plot, geometry: point });
  vi.spyOn(procurementEndpoints, "getPlotSeasons").mockResolvedValue({
    items: [
      {
        id: "ps-1",
        plotId: plot.id,
        seasonId: "s-1",
        plotCode: plot.code,
        seasonName: "Winter-Spring 2027",
        riceVariety: "ST25",
        targetMarketId: "m-eu",
        targetMarketCode: "EU",
        targetMarketName: "European Union",
        canEdit: true,
        canDelete: false,
      },
    ],
    page: 1,
    pageSize: 50,
    totalCount: 1,
    hasMore: false,
  });

  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });

  mount();
  fireEvent.click((await screen.findAllByRole("button", { name: "View on map" }))[0]);
  const dialog = within(await screen.findByRole("dialog", { name: "View plot location" }));

  expect(dialog.getByTestId("mock-map-picker").getAttribute("data-readonly")).toBe("true");
  expect(dialog.getByText(plot.code)).toBeTruthy();
  expect(dialog.getByText("Example farmer")).toBeTruthy();
  expect(dialog.getAllByText("1.50 ha").length).toBeGreaterThan(0);
  expect(dialog.getByText("10.354100, 106.012500")).toBeTruthy();

  const mapsLink = dialog.getByRole("link", { name: "Open in Google Maps" });
  expect(mapsLink.getAttribute("href")).toBe(
    "https://www.google.com/maps?q=10.354100,106.012500",
  );

  fireEvent.click(dialog.getByRole("button", { name: "Copy coordinates" }));
  expect(writeText).toHaveBeenCalledWith("10.354100, 106.012500");
  expect(await dialog.findByText("Copied")).toBeTruthy();

  expect(await dialog.findByText("Winter-Spring 2027")).toBeTruthy();
  expect(dialog.getByText("ST25")).toBeTruthy();
  expect(
    dialog.getByRole("link", { name: "Screening" }).getAttribute("href"),
  ).toContain("plotSeasonId=ps-1");
  expect(
    document.querySelector("svg[data-market-flag='EU']"),
  ).not.toBeNull();

  fireEvent.click(dialog.getByRole("button", { name: "Edit plot" }));
  expect(await screen.findByRole("dialog", { name: "Update plot" })).toBeTruthy();
});

it("links an unassigned season to the plot in its location dialog and refreshes the links", async () => {
  const first: CropSeasonReference = {
    id: "s-1", name: "Winter-Spring 2027", companyId: "company", startsOn: "2026-12-01",
    endsOn: "2027-03-30", createdBy: null, version: 1, canEdit: false, canDelete: false,
  };
  const second = { ...first, id: "s-2", name: "Summer-Autumn 2027", startsOn: "2027-04-01", endsOn: "2027-08-01" };
  const linked: PlotSeasonReference[] = [{
    id: "ps-1", plotId: plot.id, plotCode: plot.code, seasonId: first.id, seasonName: first.name,
    riceVariety: "ST25", version: 1, createdBy: null, canEdit: false, canDelete: false,
  }];
  vi.spyOn(procurementEndpoints, "getPlot").mockResolvedValue({ ...plot, geometry });
  vi.spyOn(procurementEndpoints, "getPlotSeasons").mockImplementation(async () => ({
    items: [...linked], page: 1, pageSize: 100, totalCount: linked.length, hasMore: false,
  }));
  vi.spyOn(procurementEndpoints, "getCropSeasons").mockResolvedValue({
    items: [first, second], page: 1, pageSize: 100, totalCount: 2, hasMore: false,
  });
  vi.spyOn(catalogEndpoints, "getRiceVarieties").mockResolvedValue({
    items: [{ id: "rice-1", name: "ST25", code: "ST25" }], page: 1, pageSize: 50, totalCount: 1, hasMore: false,
  });
  vi.spyOn(plotSeasonContextEndpoints, "getMarketOptions").mockResolvedValue({ items: [] });
  const link = vi.spyOn(procurementEndpoints, "createPlotSeason").mockImplementation(async () => {
    const saved = { ...linked[0], id: "ps-2", seasonId: second.id, seasonName: second.name };
    linked.push(saved);
    return saved;
  });

  mount();
  fireEvent.click((await screen.findAllByRole("button", { name: "View on map" }))[0]);
  const location = within(await screen.findByRole("dialog", { name: "View plot location" }));
  fireEvent.click(location.getByRole("button", { name: "Link crop season" }));
  const seasonSelect = await location.findByRole("combobox", { name: "Select crop season" });
  expect(within(seasonSelect).queryByRole("option", { name: /Winter-Spring/ })).toBeNull();
  fireEvent.change(seasonSelect, { target: { value: second.id } });
  fireEvent.click(location.getByRole("button", { name: "Choose rice variety" }));
  const editor = within(await screen.findByRole("dialog", { name: "Link plot" }));
  expect(editor.getByText(plot.code)).toBeTruthy();
  const variety = await editor.findByRole("combobox", { name: /rice variety/i });
  fireEvent.change(variety, { target: { value: "rice-1" } });
  fireEvent.click(editor.getByRole("button", { name: "Save changes" }));
  expect(await location.findByText(second.name, { exact: true })).toBeTruthy();
  expect(link).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    payload: expect.objectContaining({ plotId: plot.id, seasonId: second.id, riceVarietyId: "rice-1" }),
  }));
});
