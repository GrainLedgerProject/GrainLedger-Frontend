import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Drop, PencilSimple, Plus, Trash, X } from "@phosphor-icons/react";
import { catalogsEndpoints } from "@/api/catalogs";
import {
  pesticideProductEndpoints,
  plotSeasonContextEndpoints,
  type PesticideIngredientInput,
  type PesticideProductDto,
  type PesticideUseInput,
} from "@/api/captureExtended";
import { collectPages } from "@/api/query";
import { useAuthStore } from "@/app/store/authStore";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { Modal } from "@/shared/ui/Modal";
import { RecordPagination, RecordQueryRefresh } from "@/shared/ui/RecordWorkspace";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { MarketFlag } from "@/shared/ui/MarketFlag";
import { MarketSelect } from "@/shared/ui/MarketSelect";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

const blankIngredient = (): PesticideIngredientInput => ({
  substanceId: "",
  concentration: 100,
  concentrationUnit: "G/L",
});
const blankUse = (): PesticideUseInput => ({
  targetPest: "",
  maxAmountPerHa: 1,
  productUnit: "L",
  phiDays: 14,
  phiSimulated: false,
});

export function PesticideProductsPage() {
  const text = useWorkflowText();
  const cache = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const canManage = user?.role === "CUSTOMER_MANAGER";
  const userKey = `${user?.id ?? "anon"}:${user?.organizationId ?? "none"}`;
  const [marketFilter, setMarketFilter] = useState("");
  const [search, setSearch] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] =
    useState<(typeof PAGE_SIZE_OPTIONS)[number]>(10);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PesticideProductDto | null>(null);
  const [marketId, setMarketId] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("FUNGICIDE");
  const [sourceReference, setSourceReference] = useState("");
  const [isArchived, setIsArchived] = useState(false);
  const [ingredients, setIngredients] = useState<PesticideIngredientInput[]>([
    blankIngredient(),
  ]);
  const [uses, setUses] = useState<PesticideUseInput[]>([blankUse()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState("");

  const markets = useQuery({
    queryKey: ["plot-season-market-options", userKey],
    queryFn: () => plotSeasonContextEndpoints.getMarketOptions(),
  });
  const substances = useQuery({
    queryKey: ["catalog-active-substances", userKey],
    queryFn: () => collectPages(catalogsEndpoints.getActiveSubstances),
    enabled: canManage,
    staleTime: 5 * 60_000,
  });
  const products = useQuery({
    queryKey: [
      "pesticide-products",
      userKey,
      marketFilter,
      search,
      includeArchived,
    ],
    queryFn: () =>
      pesticideProductEndpoints.list({
        marketId: marketFilter || undefined,
        q: search.trim() || undefined,
        includeArchived: canManage ? includeArchived : undefined,
      }),
  });

  const allItems = products.data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil(allItems.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const pagedItems = allItems.slice(startIndex, startIndex + pageSize);

  const resetForm = () => {
    setEditing(null);
    setMarketId("");
    setName("");
    setCategory("FUNGICIDE");
    setSourceReference("");
    setIsArchived(false);
    setIngredients([blankIngredient()]);
    setUses([blankUse()]);
  };

  const startCreate = () => {
    resetForm();
    setMarketId(marketFilter);
    setError(null);
    setModalOpen(true);
  };

  const startEdit = (row: PesticideProductDto) => {
    setEditing(row);
    setMarketId(row.marketId);
    setName(row.name);
    setCategory(row.category);
    setSourceReference(row.sourceReference);
    setIsArchived(row.isArchived);
    setIngredients(
      row.ingredients.length > 0
        ? row.ingredients.map((i) => ({
            substanceId: i.substanceId,
            concentration: i.concentration,
            concentrationUnit:
              i.concentrationUnit as PesticideIngredientInput["concentrationUnit"],
          }))
        : [blankIngredient()],
    );
    setUses(
      row.uses.length > 0
        ? row.uses.map((u) => ({
            targetPest: u.targetPest,
            maxAmountPerHa: u.maxAmountPerHa,
            productUnit: u.productUnit as PesticideUseInput["productUnit"],
            phiDays: u.phiDays ?? null,
            phiSimulated: u.phiSimulated,
          }))
        : [blankUse()],
    );
    setError(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (busy) return;
    setModalOpen(false);
    setError(null);
    resetForm();
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      const payload = {
        marketId,
        name: name.trim(),
        category: category.trim(),
        sourceReference: sourceReference.trim(),
        isArchived,
        ingredients,
        uses,
        ...(editing ? { expectedVersion: editing.version } : {}),
      };
      if (editing) await pesticideProductEndpoints.update(editing.id, payload);
      else await pesticideProductEndpoints.create(payload);
      setModalOpen(false);
      resetForm();
      setNotice(
        text("Đã lưu sản phẩm thuốc BVTV.", "Pesticide product saved."),
      );
      await cache.invalidateQueries({
        queryKey: ["pesticide-products", userKey],
      });
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  };

  const modalTitle = editing
    ? text("Cập nhật sản phẩm thuốc BVTV", "Update pesticide product")
    : text("Thêm sản phẩm thuốc BVTV", "Add pesticide product");

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col gap-4 border-b border-ink-tertiary/15 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-accent-primary">
            <span
              data-ui-detail="secondary"
              className="text-xs font-semibold uppercase tracking-wider"
            >
              {text(
                "DANH MỤC THAM KHẢO THUỐC BVTV",
                "PESTICIDE PRODUCT REFERENCE",
              )}
            </span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-ink-primary">
            {text("Danh mục sản phẩm thuốc BVTV", "Pesticide products")}
          </h1>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <RecordQueryRefresh queries={[products, markets, substances]} />
          {canManage && (
            <button
              type="button"
              onClick={startCreate}
              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-accent-primary px-5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-accent-primary-dim dark:text-ink-inverse"
            >
              <Plus size={16} weight="bold" aria-hidden="true" />
              <span>
                {text("Thêm sản phẩm thuốc BVTV", "Add pesticide product")}
              </span>
            </button>
          )}
        </div>
      </header>

      <Feedback error={products.error} />
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-functional-balanced-border bg-functional-balanced-bg px-4 py-2 text-xs font-semibold text-accent-primary"
        >
          {notice}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 text-xs">
        <input
          type="search"
          aria-label={text("Tìm tên sản phẩm", "Search product name")}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder={text("Tìm tên sản phẩm...", "Search product name...")}
          className="h-9 w-64 rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 dark:bg-surface-raised"
        />
        <MarketSelect
          aria-label={text("Lọc theo thị trường", "Filter by market")}
          markets={markets.data?.items ?? []}
          value={marketFilter}
          onChange={(next) => {
            setMarketFilter(next);
            setPage(1);
          }}
          placeholder={text("Mọi thị trường", "All markets")}
          format="code-name"
          className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 dark:bg-surface-raised"
        />
        {canManage && (
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => {
                setIncludeArchived(e.target.checked);
                setPage(1);
              }}
            />
            <span>{text("Hiện cả mục đã lưu trữ", "Include archived")}</span>
          </label>
        )}
      </div>

      <section className="overflow-hidden rounded-2xl border border-ink-tertiary/20 bg-surface-base text-xs shadow-xs dark:bg-surface-raised">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-tertiary/15 bg-surface-raised/50 px-5 py-3 dark:bg-surface-overlay/20">
          <p className="text-xs text-ink-secondary">
            {allItems.length > 0
              ? text(
                  `Hiển thị ${startIndex + 1}–${startIndex + pagedItems.length} / ${allItems.length} sản phẩm`,
                  `Showing ${startIndex + 1}–${startIndex + pagedItems.length} of ${allItems.length} products`,
                )
              : text("0 sản phẩm", "0 products")}
          </p>
          <label className="inline-flex items-center gap-2 text-xs text-ink-secondary">
            <span>{text("Số dòng/trang", "Per page")}</span>
            <select
              aria-label={text("Số dòng mỗi trang", "Items per page")}
              value={pageSize}
              onChange={(e) => {
                setPageSize(
                  Number(e.target.value) as (typeof PAGE_SIZE_OPTIONS)[number],
                );
                setPage(1);
              }}
              className="h-8 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 text-xs font-semibold text-ink-primary dark:bg-surface-raised"
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="p-5">
          {products.isPending ? (
            <div className="flex justify-center py-10">
              <GrainLoader
                label={text(
                  "Đang tải danh mục thuốc BVTV...",
                  "Loading pesticide products...",
                )}
              />
            </div>
          ) : allItems.length === 0 ? (
            <p className="py-6 text-center text-ink-secondary">
              {text(
                "Chưa có sản phẩm thuốc BVTV nào.",
                "No pesticide products found.",
              )}
            </p>
          ) : (
            <div className="space-y-3">
              {pagedItems.map((row) => {
                const rowMarket = (markets.data?.items ?? []).find(
                  (m) => m.id === row.marketId,
                );
                return (
                  <article
                    key={row.id}
                    className="space-y-2 rounded-xl border border-ink-tertiary/15 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-sm font-bold text-ink-primary">
                          {row.name}
                        </h3>
                        <StatusBadge
                          status={row.isArchived ? "STALE" : "ACTIVE"}
                          label={
                            row.isArchived
                              ? text("Lưu trữ", "Archived")
                              : row.category
                          }
                          size="sm"
                        />
                        {rowMarket && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-ink-tertiary/20 bg-surface-raised px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                            <MarketFlag
                              code={rowMarket.code}
                              name={rowMarket.name}
                              size="xs"
                            />
                            <span>{rowMarket.code}</span>
                          </span>
                        )}
                      </div>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => startEdit(row)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-ink-tertiary/25 px-3 py-1 font-semibold hover:bg-surface-raised"
                        >
                          <PencilSimple size={13} aria-hidden="true" />
                          <span>{text("Chỉnh sửa", "Edit")}</span>
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-ink-secondary">
                      {text("Nguồn", "Source")}: {row.sourceReference} · v
                      {row.version}
                    </p>
                    <p className="text-[11px]">
                      <strong>{text("Hoạt chất", "Ingredients")}:</strong>{" "}
                      {row.ingredients
                        .map(
                          (i) =>
                            `${i.substanceName ?? i.substanceId} (${i.concentration} ${i.concentrationUnit})`,
                        )
                        .join(", ")}
                    </p>
                    <p className="text-[11px]">
                      <strong>{text("Hướng dẫn / PHI", "Uses / PHI")}:</strong>{" "}
                      {row.uses
                        .map(
                          (u) =>
                            `${u.targetPest}: ≤${u.maxAmountPerHa} ${u.productUnit}/ha${u.phiDays != null ? `, PHI ${u.phiDays}d` : ""}`,
                        )
                        .join("; ")}
                    </p>
                  </article>
                );
              })}
              {products.data?.hasMore && (
                <p
                  role="status"
                  className="rounded-lg border border-functional-stale-border bg-functional-stale-bg/40 px-3 py-2 text-[11px] text-ink-primary"
                >
                  {text(
                    "Máy chủ còn hơn 500 sản phẩm khớp điều kiện. Hãy thu hẹp từ khóa tìm kiếm hoặc chọn thị trường cụ thể.",
                    "More than 500 matching products exist on the server. Narrow your search or select a specific market.",
                  )}
                </p>
              )}
            </div>
          )}
        </div>

        <RecordPagination
          label={text(
            "Phân trang danh mục thuốc BVTV",
            "Pesticide products pagination",
          )}
          page={currentPage}
          count={allItems.length}
          hasMore={currentPage < totalPages}
          onPage={setPage}
        />
      </section>

      {canManage && (
        <Modal
          isOpen={modalOpen}
          onClose={closeModal}
          closeOnBackdrop={!busy}
          ariaLabel={modalTitle}
          className="rounded-2xl shadow-xl overflow-hidden"
        >
          <div className="flex max-h-[calc(100dvh-2rem)] w-[min(48rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-ink-tertiary/20 bg-surface-base text-xs text-ink-primary dark:bg-surface-raised">
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-ink-tertiary/15 bg-surface-raised px-5 py-4 dark:bg-surface-overlay/40">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden="true"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-accent-primary"
                >
                  <Drop size={20} weight="duotone" />
                </span>
                <h2 className="font-display text-base font-bold text-ink-primary">
                  {modalTitle}
                </h2>
              </div>
              <button
                type="button"
                aria-label={text("Đóng", "Close")}
                disabled={busy}
                onClick={closeModal}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-ink-tertiary/25 bg-surface-base text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink-primary disabled:opacity-50 dark:bg-surface-raised"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </header>

            <form
              onSubmit={(e) => void handleSave(e)}
              className="flex min-h-0 flex-1 flex-col overflow-hidden"
            >
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
                <Feedback error={error} />

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1">
                    <span className="block font-semibold text-ink-secondary">
                      {text("Thị trường", "Market")}
                    </span>
                    <MarketSelect
                      required
                      markets={markets.data?.items ?? []}
                      value={marketId}
                      onChange={setMarketId}
                      placeholder="—"
                      format="code-name"
                      className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block font-semibold text-ink-secondary">
                      {text("Tên sản phẩm", "Product name")}
                    </span>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block font-semibold text-ink-secondary">
                      {text("Nhóm thuốc", "Category")}
                    </span>
                    <input
                      type="text"
                      required
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block font-semibold text-ink-secondary">
                      {text("Nguồn tham chiếu", "Source reference")}
                    </span>
                    <input
                      type="text"
                      required
                      value={sourceReference}
                      onChange={(e) => setSourceReference(e.target.value)}
                      className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
                    />
                  </label>
                </div>

                <div className="space-y-2 border-t border-ink-tertiary/15 pt-4">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-ink-secondary">
                      {text("Hoạt chất thành phần", "Ingredients")}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setIngredients((prev) => [...prev, blankIngredient()])
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-ink-tertiary/25 px-2.5 py-1 font-semibold hover:bg-surface-raised"
                    >
                      <Plus size={13} aria-hidden="true" />{" "}
                      {text("Thêm hoạt chất", "Add ingredient")}
                    </button>
                  </div>
                  {ingredients.map((ing, idx) => (
                    <div key={idx} className="grid gap-2 sm:grid-cols-4">
                      <select
                        required
                        aria-label={text("Hoạt chất", "Substance")}
                        value={ing.substanceId}
                        onChange={(e) =>
                          setIngredients((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? { ...row, substanceId: e.target.value }
                                : row,
                            ),
                          )
                        }
                        className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 sm:col-span-2 dark:bg-surface-overlay"
                      >
                        <option value="">
                          {text("Chọn hoạt chất", "Select substance")}
                        </option>
                        {(substances.data ?? []).map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.code})
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        required
                        step="any"
                        min="0.0001"
                        aria-label={text("Hàm lượng", "Concentration")}
                        value={ing.concentration}
                        onChange={(e) =>
                          setIngredients((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? {
                                    ...row,
                                    concentration: Number(e.target.value),
                                  }
                                : row,
                            ),
                          )
                        }
                        className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 font-mono dark:bg-surface-overlay"
                      />
                      <div className="flex gap-1">
                        <select
                          aria-label={text(
                            "Đơn vị hàm lượng",
                            "Concentration unit",
                          )}
                          value={ing.concentrationUnit}
                          onChange={(e) =>
                            setIngredients((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      concentrationUnit: e.target
                                        .value as PesticideIngredientInput["concentrationUnit"],
                                    }
                                  : row,
                              ),
                            )
                          }
                          className="h-9 flex-1 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 dark:bg-surface-overlay"
                        >
                          <option value="G/L">G/L</option>
                          <option value="G/KG">G/KG</option>
                          <option value="MG/L">MG/L</option>
                          <option value="MG/KG">MG/KG</option>
                          <option value="%">%</option>
                        </select>
                        {ingredients.length > 1 && (
                          <button
                            type="button"
                            aria-label={text(
                              "Xóa hoạt chất",
                              "Remove ingredient",
                            )}
                            onClick={() =>
                              setIngredients((prev) =>
                                prev.filter((_, i) => i !== idx),
                              )
                            }
                            className="p-2 text-accent-danger hover:opacity-80"
                          >
                            <Trash size={14} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-2 border-t border-ink-tertiary/15 pt-4">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-ink-secondary">
                      {text(
                        "Liều lượng & thời gian cách ly (PHI)",
                        "Uses & PHI",
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => setUses((prev) => [...prev, blankUse()])}
                      className="inline-flex items-center gap-1 rounded-lg border border-ink-tertiary/25 px-2.5 py-1 font-semibold hover:bg-surface-raised"
                    >
                      <Plus size={13} aria-hidden="true" />{" "}
                      {text("Thêm đối tượng", "Add use")}
                    </button>
                  </div>
                  {uses.map((u, idx) => (
                    <div key={idx} className="grid gap-2 sm:grid-cols-5">
                      <input
                        type="text"
                        required
                        aria-label={text("Đối tượng phòng trừ", "Target pest")}
                        placeholder={text("Đối tượng phòng trừ", "Target pest")}
                        value={u.targetPest}
                        onChange={(e) =>
                          setUses((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? { ...row, targetPest: e.target.value }
                                : row,
                            ),
                          )
                        }
                        className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 sm:col-span-2 dark:bg-surface-overlay"
                      />
                      <input
                        type="number"
                        required
                        step="any"
                        min="0.0001"
                        aria-label={text("Liều tối đa/ha", "Max amount per ha")}
                        value={u.maxAmountPerHa}
                        onChange={(e) =>
                          setUses((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? {
                                    ...row,
                                    maxAmountPerHa: Number(e.target.value),
                                  }
                                : row,
                            ),
                          )
                        }
                        className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 font-mono dark:bg-surface-overlay"
                      />
                      <select
                        aria-label={text("Đơn vị liều", "Dose unit")}
                        value={u.productUnit}
                        onChange={(e) =>
                          setUses((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? {
                                    ...row,
                                    productUnit: e.target
                                      .value as PesticideUseInput["productUnit"],
                                  }
                                : row,
                            ),
                          )
                        }
                        className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 dark:bg-surface-overlay"
                      >
                        <option value="L">L/ha</option>
                        <option value="KG">KG/ha</option>
                      </select>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="0"
                          aria-label={text("PHI (ngày)", "PHI (days)")}
                          placeholder="PHI (d)"
                          value={u.phiDays ?? ""}
                          onChange={(e) =>
                            setUses((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      phiDays: e.target.value
                                        ? Number(e.target.value)
                                        : null,
                                    }
                                  : row,
                              ),
                            )
                          }
                          className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 font-mono dark:bg-surface-overlay"
                        />
                        {uses.length > 1 && (
                          <button
                            type="button"
                            aria-label={text("Xóa đối tượng", "Remove use")}
                            onClick={() =>
                              setUses((prev) =>
                                prev.filter((_, i) => i !== idx),
                              )
                            }
                            className="p-2 text-accent-danger hover:opacity-80"
                          >
                            <Trash size={14} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {editing && (
                  <label className="inline-flex items-center gap-2 pt-2">
                    <input
                      type="checkbox"
                      checked={isArchived}
                      onChange={(e) => setIsArchived(e.target.checked)}
                    />
                    <span>{text("Đánh dấu lưu trữ", "Archive product")}</span>
                  </label>
                )}
              </div>

              <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-ink-tertiary/15 bg-surface-raised/50 px-5 py-3.5 dark:bg-surface-overlay/30">
                <button
                  type="button"
                  disabled={busy}
                  onClick={closeModal}
                  className="inline-flex min-h-10 items-center justify-center rounded-full border border-ink-tertiary/25 bg-surface-base px-4 py-2 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink-primary disabled:opacity-50 dark:bg-surface-raised"
                >
                  {text("Hủy", "Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex min-h-10 items-center justify-center rounded-full bg-accent-primary px-5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-accent-primary-dim disabled:opacity-50 dark:text-ink-inverse"
                >
                  {editing
                    ? text("Lưu cập nhật", "Save changes")
                    : text("Thêm sản phẩm", "Create product")}
                </button>
              </footer>
            </form>
          </div>
        </Modal>
      )}
    </div>
  );
}
