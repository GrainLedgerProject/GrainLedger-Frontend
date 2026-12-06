import { useId, useState } from "react";
import Decimal from "decimal.js";
import {
  CaretDown,
  CaretLeft,
  CaretRight,
  CaretUp,
  CaretUpDown,
  Eye,
  LockSimple,
  MagnifyingGlass,
  Package,
  Scales,
  SlidersHorizontal,
} from "@phosphor-icons/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ledgerEndpoints, type SetupApiResponse } from "@/api/ledger";
import { collectPages, type ApiPage } from "@/api/query";
import { detailValue } from "@/features/audit/model/eventPresentation";
import { MassValue } from "@/shared/ui/MassValue";
import {
  RecordEmpty,
  RecordFeedback,
  RecordRefresh,
  RecordTable,
  RecordWorkspace,
} from "@/shared/ui/RecordWorkspace";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import {
  StockLotDetailModal,
  type StockLot,
} from "../components/StockLotDetailModal";
import { millPaths } from "../paths";

const scope = ["stock-overview"];
const pageSize = 30;
const Exact = Decimal.clone({ precision: 32 });
const stages = [
  "RAW_PADDY",
  "DRIED_PADDY",
  "HEAD_RICE",
  "BROKEN_RICE",
  "BRAN",
  "HUSK",
  "BLENDED_RICE",
  "BAGGED_RICE",
];

type LotSortColumn = "code" | "owner" | "stage" | "quantity";

const MIXED_VARIETY_FILTER = "__MIXED__";
const UNKNOWN_VARIETY_FILTER = "__UNKNOWN__";

function getVarietyFilterKey(item: {
  riceVarietyId?: string | null;
  riceVariety?: string | null;
  varietyStatus?: string | null;
}): string {
  const varietyId = item.riceVarietyId?.trim();
  const varietyName = item.riceVariety?.trim();
  if (varietyId || varietyName) return varietyId || varietyName!;
  if (item.varietyStatus === "MIXED") return MIXED_VARIETY_FILTER;
  return UNKNOWN_VARIETY_FILTER;
}

export function StockOverviewPage() {
  const { i18n } = useTranslation();
  const text = useWorkflowText();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { lotId: routeLotId } = useParams();
  const [modalLot, setModalLot] = useState<{
    id: string;
    code?: string;
  } | null>(null);
  const [page, setPage] = useState(1);
  const [locPage, setLocPage] = useState(1);
  const scopeHeadingId = useId();
  const lotsHeadingId = useId();
  const locationStockHeadingId = useId();

  const search = params.get("search") ?? "";
  const facilityId = params.get("facilityId") ?? "";
  const locationId = params.get("locationId") ?? "";
  const ownerId = params.get("ownerId") ?? "";
  const stage = params.get("stage") ?? "";
  const riceVariety = params.get("riceVariety") ?? "";
  const sortBy = params.get("sortBy") ?? "";
  const sortDirection = params.get("sortDirection") === "asc" ? "asc" : "desc";

  const lookups = useQuery({
    queryKey: [...scope, "lookups"],
    queryFn: async () =>
      (await ledgerEndpoints.getLookups()) as SetupApiResponse,
  });
  const lots = useQuery({
    queryKey: [
      ...scope,
      "list",
      {
        search,
        facilityId,
        locationId,
        ownerId,
        stage,
        sortBy,
        sortDirection: sortBy ? sortDirection : "",
      },
    ],
    queryFn: () =>
      collectPages<StockLot>(
        async (paging) =>
          (await ledgerEndpoints.getLots({
            ...paging,
            search,
            facilityId,
            locationId,
            ownerId,
            stage,
            ...(sortBy ? { sortBy, sortDirection } : {}),
          })) as ApiPage<StockLot>,
      ),
  });
  const references = lookups.data;
  const locationStock = useQuery({
    queryKey: [...scope, "location-stock", locationId, locPage],
    queryFn: () =>
      ledgerEndpoints.getLocationStock(locationId, {
        page: locPage,
        pageSize: 25,
      }),
    enabled: Boolean(locationId),
  });

  function change(values: Record<string, string>) {
    const next = new URLSearchParams(params);
    for (const [name, value] of Object.entries(values)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    setParams(next);
    setPage(1);
    setLocPage(1);
  }

  function handleSort(column: LotSortColumn) {
    const isSameColumn = sortBy === column;
    const nextDirection =
      isSameColumn && sortDirection === "desc" ? "asc" : "desc";
    change({ sortBy: column, sortDirection: nextDirection });
  }

  function renderSortIcon(column: LotSortColumn) {
    if (sortBy !== column) {
      return (
        <CaretUpDown
          size={13}
          aria-hidden="true"
          className="shrink-0 text-ink-tertiary opacity-70"
        />
      );
    }
    return sortDirection === "asc" ? (
      <CaretUp
        size={13}
        weight="bold"
        aria-hidden="true"
        className="shrink-0 text-accent-primary"
      />
    ) : (
      <CaretDown
        size={13}
        weight="bold"
        aria-hidden="true"
        className="shrink-0 text-accent-primary"
      />
    );
  }

  function closeModal() {
    setModalLot(null);
    if (routeLotId) {
      navigate(millPaths.stock + (params.size ? `?${params}` : ""));
    }
  }

  const riceVarietyOptions = (() => {
    const map = new Map<string, string>();
    for (const lot of lots.data ?? []) {
      const key = getVarietyFilterKey(lot);
      if (map.has(key)) continue;
      if (key === MIXED_VARIETY_FILTER) {
        map.set(key, text("Hỗn hợp", "Mixed"));
      } else if (key === UNKNOWN_VARIETY_FILTER) {
        map.set(key, text("Chưa xác định", "Unspecified"));
      } else {
        map.set(key, lot.riceVariety?.trim() || key);
      }
    }
    if (riceVariety && !map.has(riceVariety)) {
      if (riceVariety === MIXED_VARIETY_FILTER) {
        map.set(riceVariety, text("Hỗn hợp", "Mixed"));
      } else if (riceVariety === UNKNOWN_VARIETY_FILTER) {
        map.set(riceVariety, text("Chưa xác định", "Unspecified"));
      } else {
        map.set(riceVariety, riceVariety);
      }
    }
    return Array.from(map.entries())
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => {
        const rank = (v: string) =>
          v === MIXED_VARIETY_FILTER ? 1 : v === UNKNOWN_VARIETY_FILTER ? 2 : 0;
        const diff = rank(a.value) - rank(b.value);
        return diff !== 0 ? diff : a.label.localeCompare(b.label, i18n.language);
      });
  })();

  const rows = (lots.data ?? [])
    .filter((lot) => !riceVariety || getVarietyFilterKey(lot) === riceVariety)
    .map((lot) => {
      const positions = lot.positions.filter(
        (p) =>
          (!facilityId || p.facilityId === facilityId) &&
          (!locationId || p.locationId === locationId),
      );
      return {
        lot,
        positions,
        quantity: positions.reduce(
          (sum, p) => sum.plus(p.quantityKg),
          new Exact(0),
        ),
        available: positions.reduce(
          (sum, p) => sum.plus(p.availableKg),
          new Exact(0),
        ),
      };
    });

  const filteredLocationItems = (locationStock.data?.items ?? []).filter(
    (item) => !riceVariety || getVarietyFilterKey(item) === riceVariety,
  );

  const total = rows.reduce((sum, row) => sum.plus(row.quantity), new Exact(0));
  const available = rows.reduce(
    (sum, row) => sum.plus(row.available),
    new Exact(0),
  );
  const restricted = total.minus(available);
  const lastPage = Math.max(1, Math.ceil(rows.length / pageSize));
  const shownPage = Math.min(page, lastPage);
  const visibleRows = rows.slice(
    (shownPage - 1) * pageSize,
    shownPage * pageSize,
  );

  const activeLotId = modalLot?.id ?? routeLotId;

  return (
    <RecordWorkspace
      section={text(
        "SỔ CÁI TỒN KHO & ĐỊNH DANH",
        "LEDGER STOCK & TRACEABILITY",
      )}
      title={text("Tồn kho sổ cái", "Ledger stock")}
      description={text(
        "Tra cứu tồn kho khả dụng, vị trí lưu trữ và hồ sơ chi tiết từng lô theo chủ hàng, cơ sở, giai đoạn và giống lúa.",
        "Inspect on-hand and available stock balances, storage positions, and lot profiles by owner, facility, stage, and rice variety.",
      )}
      actions={
        <RecordRefresh
          pending={lookups.isFetching || lots.isFetching}
          onRefresh={() => void client.invalidateQueries({ queryKey: scope })}
        />
      }
    >
      <RecordFeedback
        error={lookups.error}
        pending={lookups.isPending}
        label={text("Đang tải danh mục kho…", "Loading stock lookups…")}
      />

      <section
        className="record-card rounded-2xl"
        aria-labelledby={scopeHeadingId}
      >
        <header className="record-card-header">
          <h2 id={scopeHeadingId} className="record-card-title">
            <SlidersHorizontal
              size={20}
              className="shrink-0 text-accent-primary"
              aria-hidden="true"
            />
            <span>{text("Phạm vi tồn kho", "Stock scope")}</span>
          </h2>
        </header>
        <div className="p-4 sm:p-5">
          <search className="record-filter grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <form
              className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-5"
              onSubmit={(e) => {
                e.preventDefault();
                change({
                  search: String(
                    new FormData(e.currentTarget).get("search") ?? "",
                  ).trim(),
                });
              }}
            >
              <div className="min-w-0 flex-1 w-full">
                <label
                  htmlFor="stock-lot-search"
                  className="mb-1.5 block text-xs font-semibold text-ink-secondary"
                >
                  {text("Tìm lô", "Search lots")}
                </label>
                <div className="relative flex gap-2">
                  <MagnifyingGlass
                    aria-hidden="true"
                    size={16}
                    className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-tertiary"
                  />
                  <input
                    id="stock-lot-search"
                    key={search}
                    type="search"
                    name="search"
                    defaultValue={search}
                    placeholder={text(
                      "Nhập mã lô cần tìm…",
                      "Search by lot code…",
                    )}
                  />
                  <button
                    type="submit"
                    className="text-xs px-2 record-primary shrink-0 rounded-full"
                  >
                    {text("Tìm kiếm", "Search")}
                  </button>
                </div>
              </div>
            </form>
            <label className="space-y-1.5 text-xs font-semibold text-ink-secondary">
              <span>{text("Chủ hàng", "Stock owner")}</span>
              <select
                value={ownerId}
                onChange={(e) => change({ ownerId: e.target.value })}
              >
                <option value="">{text("Tất cả", "All")}</option>
                {references?.owners?.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-semibold text-ink-secondary">
              <span>{text("Cơ sở", "Facility")}</span>
              <select
                value={facilityId}
                onChange={(e) =>
                  change({ facilityId: e.target.value, locationId: "" })
                }
              >
                <option value="">{text("Tất cả", "All")}</option>
                {references?.facilities?.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-semibold text-ink-secondary">
              <span>{text("Vị trí", "Location")}</span>
              <select
                value={locationId}
                onChange={(e) => change({ locationId: e.target.value })}
              >
                <option value="">{text("Tất cả", "All")}</option>
                {references?.locations
                  ?.filter(
                    (row) => !facilityId || row.facilityId === facilityId,
                  )
                  .map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-semibold text-ink-secondary">
              <span>{text("Giai đoạn", "Stage")}</span>
              <select
                value={stage}
                onChange={(e) => change({ stage: e.target.value })}
              >
                <option value="">{text("Tất cả", "All")}</option>
                {stages.map((value) => (
                  <option key={value} value={value}>
                    {detailValue("stage", value, i18n.language)}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-semibold text-ink-secondary">
              <span>{text("Giống lúa", "Rice variety")}</span>
              <select
                value={riceVariety}
                onChange={(e) => change({ riceVariety: e.target.value })}
              >
                <option value="">{text("Tất cả", "All")}</option>
                {riceVarietyOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </search>
        </div>
      </section>

      <RecordFeedback
        error={lots.error}
        pending={lots.isPending}
        label={text("Đang tải danh sách lô tồn kho…", "Loading stock lots…")}
      />

      {lots.data && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-4 shadow-xs dark:bg-surface-raised">
              <div className="flex items-center justify-between text-ink-secondary">
                <span className="text-xs font-medium">
                  {text("Số lô trong phạm vi", "Lots in scope")}
                </span>
                <Package
                  size={18}
                  className="text-accent-primary"
                  aria-hidden="true"
                />
              </div>
              <div className="font-display text-2xl font-bold text-ink-primary">
                {rows.length}
              </div>
            </div>
            <div className="space-y-1 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-4 shadow-xs dark:bg-surface-raised">
              <div className="flex items-center justify-between text-ink-secondary">
                <span className="text-xs font-medium">
                  {text("Tồn (kg)", "On hand (kg)")}
                </span>
                <Scales
                  size={18}
                  className="text-accent-primary"
                  aria-hidden="true"
                />
              </div>
              <div className="font-display text-2xl font-bold text-ink-primary">
                <MassValue value={total} />
              </div>
            </div>
            <div className="space-y-1 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-4 shadow-xs dark:bg-surface-raised">
              <div className="flex items-center justify-between text-ink-secondary">
                <span className="text-xs font-medium">
                  {text("Khả dụng (kg)", "Available (kg)")}
                </span>
                <Package
                  size={18}
                  className="text-accent-primary"
                  aria-hidden="true"
                />
              </div>
              <div className="font-display text-2xl font-bold text-ink-primary">
                <MassValue value={available} />
              </div>
            </div>
            <div className="space-y-1 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-4 shadow-xs dark:bg-surface-raised">
              <div className="flex items-center justify-between text-ink-secondary">
                <span className="text-xs font-medium">
                  {text("Bị hạn chế (kg)", "Restricted (kg)")}
                </span>
                <LockSimple
                  size={18}
                  className={
                    restricted.greaterThan(0)
                      ? "text-accent-danger"
                      : "text-ink-tertiary"
                  }
                  aria-hidden="true"
                />
              </div>
              <div className="font-display text-2xl font-bold text-ink-primary">
                <MassValue value={restricted} />
              </div>
            </div>
          </div>

          {locationId && (
            <section
              className="record-card rounded-2xl"
              aria-labelledby={locationStockHeadingId}
            >
              <header className="record-card-header">
                <h2 id={locationStockHeadingId} className="record-card-title">
                  <Package
                    size={20}
                    className="shrink-0 text-accent-primary"
                    aria-hidden="true"
                  />
                  <span>
                    {text(
                      "Tồn kho tại vị trí đã chọn",
                      "Location stock breakdown",
                    )}
                    {references?.locations?.find((l) => l.id === locationId)
                      ?.name
                      ? ` · ${references.locations.find((l) => l.id === locationId)?.name}`
                      : ""}
                  </span>
                </h2>
                {locationStock.data && (
                  <span className="font-mono text-xs font-semibold text-ink-secondary">
                    {text("Tổng tại vị trí:", "Location total:")}{" "}
                    <MassValue value={locationStock.data.totalKg} /> kg
                  </span>
                )}
              </header>
              <RecordFeedback
                error={locationStock.error}
                pending={locationStock.isPending}
                label={text(
                  "Đang tải tồn kho theo vị trí…",
                  "Loading location stock…",
                )}
              />
              {locationStock.data && filteredLocationItems.length === 0 && (
                <RecordEmpty icon={<Package size={32} />}>
                  {riceVariety
                    ? text(
                        "Không có tồn kho thuộc giống lúa đã chọn tại vị trí này.",
                        "No inventory for the selected rice variety in this location.",
                      )
                    : text(
                        "Vị trí này hiện chưa có tồn kho.",
                        "No inventory stored in this location.",
                      )}
                </RecordEmpty>
              )}
              {locationStock.data && filteredLocationItems.length > 0 && (
                <>
                  <RecordTable labelledBy={locationStockHeadingId}>
                    <thead>
                      <tr>
                        <th scope="col">{text("Lô", "Lot")}</th>
                        <th scope="col">{text("Giống lúa", "Rice variety")}</th>
                        <th scope="col">{text("Chủ hàng", "Owner")}</th>
                        <th scope="col">{text("Giai đoạn", "Stage")}</th>
                        <th scope="col" className="text-end">
                          {text("Tồn (kg)", "On hand (kg)")}
                        </th>
                        <th scope="col" className="text-end">
                          {text("Khả dụng (kg)", "Available (kg)")}
                        </th>
                        <th scope="col">{text("Hạn chế", "Restrictions")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredLocationItems.map((item) => (
                        <tr key={item.lotId}>
                          <th scope="row" className="whitespace-nowrap">
                            <button
                              type="button"
                              className="record-row-action font-mono text-accent-primary"
                              onClick={() =>
                                setModalLot({ id: item.lotId, code: item.code })
                              }
                            >
                              {item.code}
                            </button>
                          </th>
                          <td>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-ink-primary">
                                {item.riceVariety ||
                                  (item.varietyStatus === "MIXED"
                                    ? text("Hỗn hợp", "Mixed")
                                    : "—")}
                              </span>
                              {item.varietyStatus && (
                                <StatusBadge
                                  status={
                                    item.varietyStatus === "MIXED"
                                      ? "PENDING"
                                      : "ACTIVE"
                                  }
                                  size="sm"
                                  label={item.varietyStatus}
                                />
                              )}
                            </div>
                          </td>
                          <td>{item.ownerName || "—"}</td>
                          <td>
                            {detailValue("stage", item.stage, i18n.language)}
                          </td>
                          <td className="text-end whitespace-nowrap">
                            <MassValue value={item.quantityKg} />
                          </td>
                          <td className="text-end whitespace-nowrap">
                            <MassValue value={item.availableKg} />
                          </td>
                          <td>
                            {item.restrictions.length > 0 ? (
                              <StatusBadge
                                status="HOLD"
                                label={item.restrictions.join(" · ")}
                                size="sm"
                              />
                            ) : (
                              <span className="text-ink-tertiary">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </RecordTable>
                  {(locPage > 1 || locationStock.data.hasMore) && (
                    <div className="flex items-center justify-between border-t border-ink-tertiary/15 px-4 py-2.5 text-xs">
                      <button
                        type="button"
                        disabled={locPage <= 1 || locationStock.isFetching}
                        onClick={() => setLocPage((p) => Math.max(1, p - 1))}
                        className="record-button rounded-full px-3 py-1 disabled:opacity-50"
                      >
                        <CaretLeft size={14} aria-hidden="true" />
                        <span>{text("Trước", "Prev")}</span>
                      </button>
                      <span className="font-mono text-ink-secondary">
                        {text(`Trang ${locPage}`, `Page ${locPage}`)}
                      </span>
                      <button
                        type="button"
                        disabled={
                          !locationStock.data.hasMore ||
                          locationStock.isFetching
                        }
                        onClick={() => setLocPage((p) => p + 1)}
                        className="record-button rounded-full px-3 py-1 disabled:opacity-50"
                      >
                        <span>{text("Sau", "Next")}</span>
                        <CaretRight size={14} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          <section
            className="record-card rounded-2xl"
            aria-labelledby={lotsHeadingId}
          >
            <header className="record-card-header">
              <h2 id={lotsHeadingId} className="record-card-title">
                <Package
                  size={20}
                  className="shrink-0 text-accent-primary"
                  aria-hidden="true"
                />
                <span>{text("Lô hàng", "Lots")}</span>
              </h2>
              <span className="text-xs font-medium text-ink-secondary">
                {rows.length} {text("lô", "lots")}
              </span>
            </header>

            {rows.length === 0 ? (
              <RecordEmpty icon={<Package size={36} />}>
                {text(
                  "Không tìm thấy lô trong phạm vi này.",
                  "No lots found in this scope.",
                )}
              </RecordEmpty>
            ) : (
              <>
                <RecordTable labelledBy={lotsHeadingId}>
                  <thead>
                    <tr>
                      <th
                        scope="col"
                        aria-sort={
                          sortBy === "code"
                            ? sortDirection === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                      >
                        <button
                          type="button"
                          onClick={() => handleSort("code")}
                          className="inline-flex items-center gap-1.5 transition-colors hover:text-ink-primary"
                        >
                          <span>{text("Lô", "Lot")}</span>
                          {renderSortIcon("code")}
                        </button>
                      </th>
                      <th
                        scope="col"
                        aria-sort={
                          sortBy === "owner"
                            ? sortDirection === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                      >
                        <button
                          type="button"
                          onClick={() => handleSort("owner")}
                          className="inline-flex items-center gap-1.5 transition-colors hover:text-ink-primary"
                        >
                          <span>{text("Chủ hàng", "Owner")}</span>
                          {renderSortIcon("owner")}
                        </button>
                      </th>
                      <th
                        scope="col"
                        aria-sort={
                          sortBy === "stage"
                            ? sortDirection === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                      >
                        <button
                          type="button"
                          onClick={() => handleSort("stage")}
                          className="inline-flex items-center gap-1.5 transition-colors hover:text-ink-primary"
                        >
                          <span>{text("Giai đoạn", "Stage")}</span>
                          {renderSortIcon("stage")}
                        </button>
                      </th>
                      <th scope="col">{text("Giống lúa", "Rice variety")}</th>
                      <th
                        scope="col"
                        aria-sort={
                          sortBy === "quantity"
                            ? sortDirection === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                        className="text-end"
                      >
                        <button
                          type="button"
                          onClick={() => handleSort("quantity")}
                          className="inline-flex items-center justify-end gap-1.5 transition-colors hover:text-ink-primary"
                        >
                          <span>{text("Tồn (kg)", "On hand (kg)")}</span>
                          {renderSortIcon("quantity")}
                        </button>
                      </th>
                      <th scope="col" className="text-end">
                        {text("Khả dụng (kg)", "Available (kg)")}
                      </th>
                      <th scope="col">{text("Hạn chế", "Restrictions")}</th>
                      <th scope="col" className="text-end">
                        <span className="sr-only sm:not-sr-only">
                          {text("Thao tác", "Action")}
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((row) => (
                      <tr key={row.lot.id}>
                        <th scope="row" className="whitespace-nowrap">
                          <button
                            type="button"
                            className="record-row-action font-mono text-accent-primary"
                            onClick={() =>
                              setModalLot({
                                id: row.lot.id,
                                code: row.lot.code,
                              })
                            }
                          >
                            {row.lot.code}
                          </button>
                        </th>
                        <td className="[overflow-wrap:anywhere]">
                          {row.lot.ownerName ??
                            references?.owners?.find(
                              (o) => o.id === row.lot.ownerId,
                            )?.name ??
                            row.lot.ownerId}
                        </td>
                        <td>
                          {detailValue("stage", row.lot.stage, i18n.language)}
                        </td>
                        <td className="text-ink-secondary">
                          {row.lot.riceVariety ||
                            (row.lot.varietyStatus === "MIXED"
                              ? text("Hỗn hợp", "Mixed")
                              : "—")}
                        </td>
                        <td className="text-end whitespace-nowrap">
                          <MassValue value={row.quantity} />
                        </td>
                        <td className="text-end whitespace-nowrap">
                          <MassValue value={row.available} />
                        </td>
                        <td>
                          {row.lot.restrictions.length > 0 ? (
                            <StatusBadge
                              status="HOLD"
                              label={row.lot.restrictions.join(" · ")}
                              size="sm"
                            />
                          ) : (
                            <span className="text-ink-tertiary">—</span>
                          )}
                        </td>
                        <td className="text-end">
                          <button
                            type="button"
                            className="record-row-action whitespace-nowrap"
                            onClick={() =>
                              setModalLot({
                                id: row.lot.id,
                                code: row.lot.code,
                              })
                            }
                          >
                            <Eye size={16} aria-hidden="true" />
                            <span>{text("Xem chi tiết", "View details")}</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </RecordTable>

                {lastPage > 1 && (
                  <nav
                    aria-label={text(
                      "Phân trang lô tồn kho",
                      "Stock lot pagination",
                    )}
                    className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-tertiary/15 bg-surface-raised/60 px-4 py-2 dark:bg-surface-overlay/30"
                  >
                    <span className="text-xs text-ink-secondary">
                      {shownPage} / {lastPage}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        aria-label={text("Trang trước", "Previous")}
                        disabled={shownPage <= 1}
                        onClick={() => setPage(shownPage - 1)}
                        className="record-icon-button rounded-lg"
                      >
                        <CaretLeft size={16} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={text("Trang sau", "Next")}
                        disabled={shownPage >= lastPage}
                        onClick={() => setPage(shownPage + 1)}
                        className="record-icon-button rounded-lg"
                      >
                        <CaretRight size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </nav>
                )}
              </>
            )}
          </section>
        </>
      )}

      {activeLotId && (
        <StockLotDetailModal
          key={activeLotId}
          lotId={activeLotId}
          initialCode={modalLot?.code}
          references={references}
          onClose={closeModal}
        />
      )}
    </RecordWorkspace>
  );
}
