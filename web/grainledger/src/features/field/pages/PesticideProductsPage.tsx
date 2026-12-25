import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Drop, Plus, Trash } from "@phosphor-icons/react";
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
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";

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

  const resetForm = () => {
    setEditing(null);
    setName("");
    setCategory("FUNGICIDE");
    setSourceReference("");
    setIsArchived(false);
    setIngredients([blankIngredient()]);
    setUses([blankUse()]);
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
      resetForm();
      setNotice(text("Đã lưu sản phẩm thuốc BVTV.", "Pesticide product saved."));
      await cache.invalidateQueries({ queryKey: ["pesticide-products", userKey] });
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (row: PesticideProductDto) => {
    setEditing(row);
    setMarketId(row.marketId);
    setName(row.name);
    setCategory(row.category);
    setSourceReference(row.sourceReference);
    setIsArchived(row.isArchived);
    setIngredients(
      row.ingredients.map((i) => ({
        substanceId: i.substanceId,
        concentration: i.concentration,
        concentrationUnit: i.concentrationUnit as PesticideIngredientInput["concentrationUnit"],
      })),
    );
    setUses(
      row.uses.map((u) => ({
        targetPest: u.targetPest,
        maxAmountPerHa: u.maxAmountPerHa,
        productUnit: u.productUnit as PesticideUseInput["productUnit"],
        phiDays: u.phiDays ?? null,
        phiSimulated: u.phiSimulated,
      })),
    );
  };

  return (
    <div className="space-y-6 pb-8">
      <header className="border-b border-ink-tertiary/15 pb-4">
        <div className="flex items-center gap-2 text-accent-primary">
          <Drop size={18} weight="bold" aria-hidden="true" />
          <span className="text-xs font-semibold uppercase tracking-wider">
            {text("DANH MỤC THAM KHẢO THUỐC BVTV", "PESTICIDE PRODUCT REFERENCE")}
          </span>
        </div>
        <h1 className="mt-1 font-display text-2xl font-bold text-ink-primary">
          {text("Danh mục sản phẩm thuốc BVTV", "Pesticide products")}
        </h1>
      </header>

      <Feedback error={products.error ?? error} />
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
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={text("Tìm tên sản phẩm...", "Search product name...")}
          className="h-9 w-64 rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 dark:bg-surface-raised"
        />
        <select
          value={marketFilter}
          onChange={(e) => setMarketFilter(e.target.value)}
          className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 dark:bg-surface-raised"
        >
          <option value="">{text("Mọi thị trường", "All markets")}</option>
          {(markets.data?.items ?? []).map((m) => (
            <option key={m.id} value={m.id}>
              {m.code} · {m.name}
            </option>
          ))}
        </select>
        {canManage && (
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
            />
            <span>{text("Hiện cả mục đã lưu trữ", "Include archived")}</span>
          </label>
        )}
      </div>

      <section className="space-y-2 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 text-xs shadow-xs dark:bg-surface-raised">
        {(products.data?.items ?? []).length === 0 ? (
          <p className="text-ink-secondary">
            {text("Chưa có sản phẩm thuốc BVTV nào.", "No pesticide products found.")}
          </p>
        ) : (
          <div className="space-y-3">
            {products.data?.items.map((row) => (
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
                      label={row.isArchived ? text("Lưu trữ", "Archived") : row.category}
                      size="sm"
                    />
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => startEdit(row)}
                      className="rounded-lg border border-ink-tertiary/25 px-3 py-1 font-semibold hover:bg-surface-raised"
                    >
                      {text("Chỉnh sửa", "Edit")}
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-ink-secondary">
                  {text("Nguồn", "Source")}: {row.sourceReference} · v{row.version}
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
            ))}
          </div>
        )}
      </section>

      {canManage && (
        <section className="space-y-4 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 text-xs shadow-xs dark:bg-surface-raised">
          <h2 className="font-display text-base font-bold text-ink-primary">
            {editing
              ? text("Cập nhật sản phẩm thuốc BVTV", "Update pesticide product")
              : text("Thêm sản phẩm thuốc BVTV", "Add pesticide product")}
          </h2>
          <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="space-y-1">
                <span className="block font-semibold text-ink-secondary">
                  {text("Thị trường", "Market")}
                </span>
                <select
                  required
                  value={marketId}
                  onChange={(e) => setMarketId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
                >
                  <option value="">—</option>
                  {(markets.data?.items ?? []).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} · {m.name}
                    </option>
                  ))}
                </select>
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

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-ink-secondary">
                  {text("Hoạt chất thành phần", "Ingredients")}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setIngredients((prev) => [...prev, blankIngredient()])
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-ink-tertiary/25 px-2.5 py-1 font-semibold"
                >
                  <Plus size={13} /> {text("Thêm hoạt chất", "Add ingredient")}
                </button>
              </div>
              {ingredients.map((ing, idx) => (
                <div key={idx} className="grid gap-2 sm:grid-cols-4">
                  <select
                    required
                    value={ing.substanceId}
                    onChange={(e) =>
                      setIngredients((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, substanceId: e.target.value } : row,
                        ),
                      )
                    }
                    className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 sm:col-span-2 dark:bg-surface-overlay"
                  >
                    <option value="">{text("Chọn hoạt chất", "Select substance")}</option>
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
                    value={ing.concentration}
                    onChange={(e) =>
                      setIngredients((prev) =>
                        prev.map((row, i) =>
                          i === idx
                            ? { ...row, concentration: Number(e.target.value) }
                            : row,
                        ),
                      )
                    }
                    className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 font-mono dark:bg-surface-overlay"
                  />
                  <div className="flex gap-1">
                    <select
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
                        onClick={() =>
                          setIngredients((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="p-2 text-accent-danger"
                      >
                        <Trash size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-ink-secondary">
                  {text("Liều lượng & thời gian cách ly (PHI)", "Uses & PHI")}
                </span>
                <button
                  type="button"
                  onClick={() => setUses((prev) => [...prev, blankUse()])}
                  className="inline-flex items-center gap-1 rounded-lg border border-ink-tertiary/25 px-2.5 py-1 font-semibold"
                >
                  <Plus size={13} /> {text("Thêm đối tượng", "Add use")}
                </button>
              </div>
              {uses.map((u, idx) => (
                <div key={idx} className="grid gap-2 sm:grid-cols-5">
                  <input
                    type="text"
                    required
                    placeholder={text("Đối tượng phòng trừ", "Target pest")}
                    value={u.targetPest}
                    onChange={(e) =>
                      setUses((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, targetPest: e.target.value } : row,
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
                    value={u.maxAmountPerHa}
                    onChange={(e) =>
                      setUses((prev) =>
                        prev.map((row, i) =>
                          i === idx
                            ? { ...row, maxAmountPerHa: Number(e.target.value) }
                            : row,
                        ),
                      )
                    }
                    className="h-9 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2 font-mono dark:bg-surface-overlay"
                  />
                  <select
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
                        onClick={() =>
                          setUses((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="p-2 text-accent-danger"
                      >
                        <Trash size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {editing && (
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={isArchived}
                  onChange={(e) => setIsArchived(e.target.checked)}
                />
                <span>{text("Đánh dấu lưu trữ", "Archive product")}</span>
              </label>
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy}
                className="rounded-full bg-accent-primary px-5 py-2 font-semibold text-ink-inverse disabled:opacity-50"
              >
                {editing ? text("Lưu cập nhật", "Save changes") : text("Tạo sản phẩm", "Create product")}
              </button>
              {editing && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-full px-3 py-2 text-ink-secondary hover:text-ink-primary"
                >
                  {text("Hủy", "Cancel")}
                </button>
              )}
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
