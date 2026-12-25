import { adminEndpoints, type OrganizationDto } from "@/api/admin";
import { ledgerEndpoints } from "@/api/ledger";
import { toast } from "@/app/store/feedbackStore";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { Modal } from "@/shared/ui/Modal";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import {
  ArrowsClockwise,
  Buildings,
  FloppyDisk,
  MagnifyingGlass,
  PencilSimple,
  Plus,
  Sliders,
  Trash,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { adminPaths } from "../paths";

interface ThresholdValue {
  percentage: string;
  version: string;
}
interface CompanyThreshold extends ThresholdValue {
  companyId: string;
  companyName: string;
}
interface ThresholdSettings {
  systemDefault: ThresholdValue;
  companyOverrides: CompanyThreshold[];
}

function parseSettings(value: unknown): ThresholdSettings {
  if (!value || typeof value !== "object")
    throw new Error("Dữ liệu ngưỡng tiếp nhận không hợp lệ.");
  const data = value as Partial<ThresholdSettings>;
  if (
    !data.systemDefault ||
    typeof data.systemDefault.percentage !== "string" ||
    typeof data.systemDefault.version !== "string" ||
    !Array.isArray(data.companyOverrides)
  ) {
    throw new Error("Dữ liệu ngưỡng tiếp nhận không hợp lệ.");
  }
  return data as ThresholdSettings;
}

export const ReceivingThresholdsPage = () => {
  const { t } = useTranslation();
  const text = useWorkflowText();
  const [settings, setSettings] = useState<ThresholdSettings | null>(null);
  const [organizations, setOrganizations] = useState<OrganizationDto[]>([]);
  const [companyPage, setCompanyPage] = useState<{
    items: CompanyThreshold[];
    totalCount: number;
    hasMore: boolean;
  } | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [companiesLoading, setCompaniesLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<
    "default" | "new" | CompanyThreshold | null
  >(null);
  const [companyId, setCompanyId] = useState("");
  const [percentage, setPercentage] = useState("");
  const [reason, setReason] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<CompanyThreshold | null>(
    null,
  );
  const [deleteReason, setDeleteReason] = useState("");

  const COMPANY_PAGE_SIZE = 10;

  const loadCompaniesPage = useCallback(
    async (targetPage: number, targetSearch: string) => {
      setCompaniesLoading(true);
      try {
        const res = await ledgerEndpoints.getReceivingThresholdCompanies({
          search: targetSearch.trim() || undefined,
          page: targetPage,
          pageSize: COMPANY_PAGE_SIZE,
        });
        if (res && Array.isArray(res.items)) {
          setCompanyPage({
            items: res.items,
            totalCount: res.totalCount ?? res.items.length,
            hasMore: Boolean(res.hasMore),
          });
        } else {
          setCompanyPage(null);
        }
      } catch {
        setCompanyPage(null);
      } finally {
        setCompaniesLoading(false);
      }
    },
    [],
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rawSettings, rawOrganizations] = await Promise.all([
        ledgerEndpoints.getReceivingThresholds(),
        adminEndpoints.getOrganizations(),
      ]);
      setSettings(parseSettings(rawSettings));
      setOrganizations(
        Array.isArray(rawOrganizations)
          ? (rawOrganizations as OrganizationDto[]).filter(
              (org) => org.kind === "Customer",
            )
          : [],
      );
      await loadCompaniesPage(page, appliedSearch);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : text(
              "Không thể tải ngưỡng tiếp nhận.",
              "Could not load receiving thresholds.",
            ),
      );
      setSettings(null);
    } finally {
      setLoading(false);
    }
  }, [text, loadCompaniesPage, page, appliedSearch]);

  useEffect(() => {
    let active = true;

    async function initData() {
      try {
        const [rawSettings, rawOrganizations] = await Promise.all([
          ledgerEndpoints.getReceivingThresholds(),
          adminEndpoints.getOrganizations(),
        ]);
        if (!active) return;
        setSettings(parseSettings(rawSettings));
        setOrganizations(
          Array.isArray(rawOrganizations)
            ? (rawOrganizations as OrganizationDto[]).filter(
                (org) => org.kind === "Customer",
              )
            : [],
        );
      } catch (cause) {
        if (!active) return;
        setError(
          cause instanceof Error
            ? cause.message
            : typeof document !== "undefined" &&
                document.documentElement.lang?.toLowerCase().startsWith("en")
              ? "Could not load receiving thresholds."
              : "Không thể tải ngưỡng tiếp nhận.",
        );
        setSettings(null);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void initData();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = searchInput.trim();
      setAppliedSearch((prev) => {
        if (prev === next) return prev;
        setPage(1);
        return next;
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let active = true;
    async function fetchCompanies() {
      try {
        const res = await ledgerEndpoints.getReceivingThresholdCompanies({
          search: appliedSearch || undefined,
          page,
          pageSize: COMPANY_PAGE_SIZE,
        });
        if (!active) return;
        if (res && Array.isArray(res.items)) {
          setCompanyPage({
            items: res.items,
            totalCount: res.totalCount ?? res.items.length,
            hasMore: Boolean(res.hasMore),
          });
        } else {
          setCompanyPage(null);
        }
      } catch {
        if (active) setCompanyPage(null);
      }
    }
    void fetchCompanies();
    return () => {
      active = false;
    };
  }, [appliedSearch, page]);

  const availableOrganizations = organizations.filter(
    (org) =>
      !settings?.companyOverrides.some((item) => item.companyId === org.id),
  );

  const openEditor = (target: "default" | "new" | CompanyThreshold) => {
    setEditing(target);
    setCompanyId(
      target === "new"
        ? availableOrganizations[0]?.id || ""
        : target === "default"
          ? ""
          : target.companyId,
    );
    setPercentage(
      target === "new" || target === "default"
        ? settings?.systemDefault.percentage || ""
        : target.percentage,
    );
    setReason("");
    setError(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!settings || !editing) return;
    if (
      !/^\d+(\.\d{1,6})?$/.test(percentage) ||
      Number(percentage) >= 100 ||
      !reason.trim()
    ) {
      setError(
        text(
          "Nhập tỷ lệ từ 0 đến dưới 100% (tối đa 6 chữ số thập phân) và lý do.",
          "Enter a percentage from 0 to under 100% (max 6 decimal places) and a reason.",
        ),
      );
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = { percentage, reason: reason.trim() };
      if (editing === "default") {
        await ledgerEndpoints.updateDefaultReceivingThreshold({
          ...payload,
          version: settings.systemDefault.version,
        });
      } else if (editing === "new") {
        if (!companyId)
          throw new Error(
            text("Cần chọn doanh nghiệp.", "Please select a company."),
          );
        await ledgerEndpoints.createCompanyReceivingThreshold(
          companyId,
          payload,
        );
      } else {
        await ledgerEndpoints.updateCompanyReceivingThreshold(
          editing.companyId,
          { ...payload, version: editing.version },
        );
      }
      setEditing(null);
      toast.success(
        text("Đã lưu ngưỡng tiếp nhận.", "Receiving threshold saved."),
      );
      await loadData();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : text(
              "Không thể lưu ngưỡng tiếp nhận.",
              "Could not save receiving threshold.",
            ),
      );
    } finally {
      setSaving(false);
    }
  };

  const removeCompany = (item: CompanyThreshold) => {
    setDeleteTarget(item);
    setDeleteReason("");
    setError(null);
  };

  const handleConfirmDelete = async (event: FormEvent) => {
    event.preventDefault();
    if (!deleteTarget) return;
    if (!deleteReason.trim()) {
      setError(
        text(
          "Vui lòng nhập lý do xóa ngưỡng riêng.",
          "Please enter a reason to delete the company override.",
        ),
      );
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await ledgerEndpoints.deleteCompanyReceivingThreshold(
        deleteTarget.companyId,
        {
          version: deleteTarget.version,
          reason: deleteReason.trim(),
        },
      );
      toast.success(text("Đã xóa ngưỡng riêng.", "Company override deleted."));
      setDeleteTarget(null);
      setDeleteReason("");
      await loadData();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : text(
              "Không thể xóa ngưỡng riêng.",
              "Could not delete company override.",
            ),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-tertiary/15 pb-4">
        <div>
          <span
            data-ui-detail="secondary"
            className="text-xs font-semibold uppercase tracking-wider text-accent-primary"
          >
            {text(
              "CHÍNH SÁCH TIẾP NHẬN NGUYÊN LIỆU",
              "RAW MATERIAL RECEIVING POLICY",
            )}
          </span>
          <h2 className="text-2xl font-display font-bold text-ink-primary">
            {text("Ngưỡng hao hụt khi tiếp nhận", "Receiving Loss Thresholds")}
          </h2>
          <p
            data-ui-detail="secondary"
            className="text-xs text-ink-secondary mt-0.5"
          >
            {text(
              "Tỷ lệ hao hụt vận chuyển mặc định và ngưỡng riêng theo doanh nghiệp.",
              "System default transport loss allowance and company-specific overrides.",
            )}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            aria-label={text("Tải lại danh sách", "Reload list")}
            title={text("Tải lại danh sách", "Reload list")}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-ink-tertiary/20 bg-surface-base hover:bg-surface-raised text-ink-secondary hover:text-ink-primary transition-colors disabled:opacity-50"
          >
            <ArrowsClockwise
              size={16}
              aria-hidden="true"
              className={loading ? "motion-safe:animate-spin" : undefined}
            />
          </button>
          <button
            type="button"
            onClick={() => openEditor("new")}
            disabled={
              loading || !settings || availableOrganizations.length === 0
            }
            className="inline-flex min-h-11 items-center gap-2 px-4 py-2.5 rounded-full bg-accent-primary text-white font-semibold text-xs hover:bg-accent-primary-dim transition-colors shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus size={16} weight="bold" aria-hidden="true" />
            <span>{text("Thêm ngưỡng riêng", "Add company override")}</span>
          </button>
        </div>
      </header>
      {error && !editing && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-functional-rejected-bg border border-functional-rejected-border text-accent-danger text-xs flex items-center gap-2"
        >
          <WarningCircle
            size={20}
            weight="fill"
            className="shrink-0"
            aria-hidden="true"
          />
          <span>{error}</span>
        </div>
      )}
      {loading && (
        <div className="py-16 flex justify-center">
          <GrainLoader
            label={text(
              "Đang tải ngưỡng tiếp nhận",
              "Loading receiving thresholds",
            )}
          />
        </div>
      )}
      {settings && !loading && (
        <>
          <section className="p-5 rounded-2xl bg-surface-base dark:bg-surface-raised border border-ink-tertiary/20 shadow-xs space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-accent-primary/10 text-accent-primary flex items-center justify-center shrink-0">
                  <Sliders size={22} weight="bold" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-ink-primary">
                    {text(
                      "Ngưỡng mặc định toàn hệ thống",
                      "System default threshold",
                    )}
                  </h3>
                  <p className="text-xs text-ink-secondary mt-0.5">
                    {text(
                      "Áp dụng cho doanh nghiệp chưa có ngưỡng riêng.",
                      "Applied to companies without an override.",
                    )}
                  </p>
                </div>
              </div>
              <StatusBadge
                status="ACTIVE"
                label={text("Mặc định hệ thống", "System default")}
              />
            </div>
            <div className="flex flex-wrap items-end justify-between gap-4 pt-4 border-t border-ink-tertiary/15">
              <div>
                <p className="text-xs text-ink-secondary">
                  {text("Tỷ lệ hao hụt cho phép", "Allowed loss percentage")}
                </p>
                <p className="mt-1 text-3xl font-mono font-bold text-accent-primary">
                  {settings.systemDefault.percentage}
                  <span className="ml-1 text-lg">%</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => openEditor("default")}
                className="inline-flex min-h-11 items-center gap-1.5 px-3 py-2 rounded-lg border border-ink-tertiary/20 bg-surface-base hover:bg-surface-raised text-ink-primary font-semibold text-xs transition-colors shadow-xs"
              >
                <PencilSimple size={16} aria-hidden="true" />{" "}
                {text("Chỉnh sửa mặc định", "Edit default")}
              </button>
            </div>
          </section>
          <section className="space-y-4">
            {(() => {
              const fallbackQuery = appliedSearch.toLowerCase();
              const visibleOverrides = companyPage
                ? companyPage.items
                : fallbackQuery
                  ? settings.companyOverrides.filter((item) =>
                      item.companyName.toLowerCase().includes(fallbackQuery),
                    )
                  : settings.companyOverrides;
              const visibleTotal = companyPage
                ? companyPage.totalCount
                : visibleOverrides.length;
              return (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-tertiary/15 pb-3">
                    <div className="flex items-center gap-2">
                      <Buildings
                        size={18}
                        className="text-accent-primary"
                        aria-hidden="true"
                      />
                      <h3 className="text-sm font-display font-bold text-ink-primary">
                        {text(
                          "Ngưỡng riêng theo doanh nghiệp",
                          "Company overrides",
                        )}
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-xs bg-accent-primary/10 text-accent-primary font-mono font-bold">
                        {visibleTotal}
                      </span>
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        setAppliedSearch(searchInput.trim());
                        setPage(1);
                      }}
                      className="relative w-full sm:w-64"
                    >
                      <MagnifyingGlass
                        size={15}
                        aria-hidden="true"
                        className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-tertiary"
                      />
                      <input
                        type="search"
                        role="searchbox"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        aria-label={text(
                          "Tìm kiếm doanh nghiệp",
                          "Search companies",
                        )}
                        placeholder={text(
                          "Tìm theo tên doanh nghiệp...",
                          "Search by company name...",
                        )}
                        className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base ps-9 pe-3 text-xs text-ink-primary dark:bg-surface-raised"
                      />
                    </form>
                  </div>
                  {visibleOverrides.length === 0 && (
                    <div className="rounded-2xl border border-ink-tertiary/20 bg-surface-base dark:bg-surface-raised py-12 px-5 flex flex-col items-center text-center shadow-xs">
                      <div className="w-12 h-12 rounded-xl bg-accent-primary/10 text-accent-primary flex items-center justify-center mb-4">
                        <Buildings size={24} aria-hidden="true" />
                      </div>
                      <p className="font-display font-bold text-sm text-ink-primary">
                        {appliedSearch
                          ? text(
                              "Không tìm thấy doanh nghiệp phù hợp",
                              "No matching companies found",
                            )
                          : text("Chưa có ngưỡng riêng", "No company overrides")}
                      </p>
                      <p className="mt-1 text-xs text-ink-secondary">
                        {appliedSearch
                          ? text(
                              "Thử đổi từ khóa tìm kiếm hoặc xóa bộ lọc.",
                              "Try a different search keyword or clear the filter.",
                            )
                          : text(
                              "Mọi doanh nghiệp hiện dùng ngưỡng mặc định của hệ thống.",
                              "All companies currently use the system default threshold.",
                            )}
                      </p>
                    </div>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {visibleOverrides.map((item) => (
                      <article
                        key={item.companyId}
                        className="p-5 rounded-2xl bg-surface-base dark:bg-surface-raised border border-ink-tertiary/20 shadow-xs hover:shadow-md transition-shadow space-y-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="w-10 h-10 rounded-xl bg-accent-primary/10 text-accent-primary flex items-center justify-center shrink-0">
                            <Buildings
                              size={22}
                              weight="bold"
                              aria-hidden="true"
                            />
                          </div>
                          <StatusBadge
                            status="ACTIVE"
                            label={text("Ngưỡng riêng", "Override")}
                          />
                        </div>
                        <h4 className="font-display font-bold text-base text-ink-primary break-words">
                          {item.companyName}
                        </h4>
                        <div>
                          <p className="text-xs text-ink-secondary">
                            {text(
                              "Tỷ lệ hao hụt cho phép",
                              "Allowed loss percentage",
                            )}
                          </p>
                          <p className="mt-1 text-2xl font-mono font-bold text-accent-primary">
                            {item.percentage}
                            <span className="ml-1 text-base">%</span>
                          </p>
                        </div>
                        <div className="pt-3 border-t border-ink-tertiary/15 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditor(item)}
                            className="inline-flex min-h-11 items-center gap-1.5 px-3 py-2 rounded-lg border border-ink-tertiary/20 hover:bg-surface-raised text-xs font-semibold text-ink-primary transition-colors"
                          >
                            <PencilSimple size={14} aria-hidden="true" />{" "}
                            {text("Chỉnh sửa", "Edit")}
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeCompany(item)}
                            className="inline-flex min-h-11 items-center gap-1.5 px-3 py-2 rounded-lg border border-accent-danger/30 hover:bg-accent-danger/10 text-xs font-semibold text-accent-danger transition-colors"
                          >
                            <Trash size={14} aria-hidden="true" />{" "}
                            {text("Xóa", "Delete")}
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                  {companyPage && (page > 1 || companyPage.hasMore) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-ink-secondary">
                      <span>
                        {text("Trang", "Page")} {page} · {visibleTotal}{" "}
                        {text("doanh nghiệp", "companies")}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={page === 1 || companiesLoading}
                          onClick={() => setPage(page - 1)}
                          className="rounded-lg border border-ink-tertiary/25 px-3 py-1.5 font-semibold disabled:opacity-40"
                        >
                          {text("Trang trước", "Previous")}
                        </button>
                        <button
                          type="button"
                          disabled={!companyPage.hasMore || companiesLoading}
                          onClick={() => setPage(page + 1)}
                          className="rounded-lg border border-ink-tertiary/25 px-3 py-1.5 font-semibold disabled:opacity-40"
                        >
                          {text("Trang sau", "Next")}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
          </section>
        </>
      )}
      <Link
        className="inline-flex rounded-lg border border-ink-tertiary/25 px-4 py-2 text-sm font-semibold text-accent-primary hover:bg-surface-overlay"
        to={adminPaths.receivingThresholdHistory}
      >
        {t("receivingThreshold.history")}
      </Link>
      <Modal
        isOpen={editing !== null}
        onClose={() => {
          if (!saving) setEditing(null);
        }}
        ariaLabel={text(
          "Cấu hình ngưỡng tiếp nhận",
          "Configure receiving threshold",
        )}
        closeOnBackdrop={!saving}
      >
        <div className="w-full max-w-md bg-surface-base dark:bg-surface-raised border border-ink-tertiary/20 rounded-2xl shadow-xl overflow-hidden animate-ledger-in focus:rounded-lg">
          <header className="p-5 border-b border-ink-tertiary/15 flex items-center justify-between bg-surface-raised">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-accent-primary/10 text-accent-primary flex items-center justify-center shrink-0">
                <Sliders size={18} weight="bold" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display font-bold text-base text-ink-primary">
                  {editing === "default"
                    ? text("Sửa ngưỡng mặc định", "Edit default threshold")
                    : editing === "new"
                      ? text("Thêm ngưỡng riêng", "Add company override")
                      : text("Sửa ngưỡng riêng", "Edit company override")}
                </h2>
                <p className="text-[11px] text-ink-secondary">
                  {text(
                    "Cấu hình sai số hao hụt tiếp nhận nguyên liệu tại trạm",
                    "Configure transport loss tolerance for receiving raw material",
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setEditing(null)}
              disabled={saving}
              aria-label={text("Đóng hộp thoại", "Close dialog")}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-ink-tertiary hover:text-ink-primary hover:bg-surface-overlay/50 transition-colors disabled:opacity-50"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </header>

          <form
            onSubmit={(event) => void submit(event)}
            className="p-5 space-y-4 text-xs"
          >
            {error && (
              <div
                role="alert"
                className="p-3.5 rounded-lg bg-functional-rejected-bg border border-functional-rejected-border text-accent-danger text-xs flex items-center gap-2"
              >
                <WarningCircle
                  size={18}
                  weight="fill"
                  className="shrink-0"
                  aria-hidden="true"
                />
                <span>{error}</span>
              </div>
            )}
            {editing === "new" && (
              <div>
                <label
                  htmlFor="threshold-company"
                  className="block font-semibold text-ink-secondary mb-1"
                >
                  {text("Doanh nghiệp *", "Company *")}
                </label>
                <select
                  id="threshold-company"
                  required
                  disabled={saving}
                  value={companyId}
                  onChange={(event) => setCompanyId(event.target.value)}
                  className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary disabled:opacity-60 dark:bg-surface-raised"
                >
                  <option value="">
                    {text("Chọn doanh nghiệp", "Select company")}
                  </option>
                  {availableOrganizations.map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label
                htmlFor="threshold-percentage"
                className="block font-semibold text-ink-secondary mb-1"
              >
                {text("Tỷ lệ hao hụt (%) *", "Loss allowance (%) *")}
              </label>
              <input
                id="threshold-percentage"
                required
                disabled={saving}
                type="number"
                min="0"
                max="99.999999"
                step="0.000001"
                value={percentage}
                onChange={(event) => setPercentage(event.target.value)}
                aria-describedby="threshold-percentage-hint"
                className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 text-xs text-ink-primary disabled:opacity-60 dark:bg-surface-raised"
              />
              <p
                id="threshold-percentage-hint"
                className="mt-1.5 text-xs text-ink-tertiary"
              >
                {text(
                  "Từ 0 đến dưới 100%, tối đa 6 chữ số thập phân.",
                  "From 0 to under 100%, up to 6 decimal places.",
                )}
              </p>
            </div>
            <div>
              <label
                htmlFor="threshold-reason"
                className="block font-semibold text-ink-secondary mb-1"
              >
                {text("Lý do thay đổi *", "Change reason *")}
              </label>
              <textarea
                id="threshold-reason"
                required
                disabled={saving}
                maxLength={4000}
                rows={3}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-surface-raised dark:bg-surface-overlay border border-ink-tertiary/20 focus:border-accent-primary focus:outline-none disabled:opacity-60"
              />
            </div>
            <div className="pt-3 border-t border-ink-tertiary/15 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                disabled={saving}
                className="min-h-11 px-4 py-2 rounded-lg border border-ink-tertiary/20 hover:bg-surface-raised font-semibold text-ink-secondary text-xs transition-colors disabled:opacity-60"
              >
                {text("Hủy", "Cancel")}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-11 items-center justify-center gap-2 px-5 py-2 rounded-full bg-accent-primary text-white font-semibold hover:bg-accent-primary-dim transition-colors disabled:opacity-60 text-xs shadow-xs"
              >
                {saving ? (
                  <ArrowsClockwise
                    size={16}
                    className="motion-safe:animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <FloppyDisk size={16} aria-hidden="true" />
                )}
                {saving
                  ? text("Đang lưu...", "Saving...")
                  : text("Lưu ngưỡng", "Save threshold")}
              </button>
            </div>
          </form>
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => !saving && setDeleteTarget(null)}
        ariaLabel={text("Xóa ngưỡng riêng", "Delete company override")}
      >
        <div className="w-full max-w-md bg-surface-base dark:bg-surface-raised border border-ink-tertiary/20 rounded-2xl shadow-xl overflow-hidden animate-ledger-in">
          <header className="p-5 border-b border-ink-tertiary/15 flex items-center justify-between bg-surface-raised">
            <div>
              <h2 className="font-display font-bold text-base text-ink-primary">
                {text("Xóa ngưỡng riêng", "Delete company override")}
              </h2>
              <p className="text-xs text-ink-secondary mt-0.5">
                {deleteTarget
                  ? text(
                      `Áp dụng ngưỡng mặc định trở lại cho ${deleteTarget.companyName}`,
                      `Revert ${deleteTarget.companyName} to the system default threshold`,
                    )
                  : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              disabled={saving}
              aria-label={text("Đóng", "Close")}
              className="p-2 rounded-md text-ink-tertiary hover:text-ink-primary transition-colors disabled:opacity-50"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </header>

          <form
            onSubmit={handleConfirmDelete}
            className="p-5 space-y-4 text-xs"
          >
            {error && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-functional-rejected-bg border border-functional-rejected-border text-accent-danger flex items-center gap-2"
              >
                <WarningCircle size={16} weight="fill" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="threshold-delete-reason"
                className="block font-semibold text-ink-secondary mb-1"
              >
                {text("Lý do xóa ngưỡng riêng *", "Deletion reason *")}
              </label>
              <textarea
                id="threshold-delete-reason"
                required
                disabled={saving}
                maxLength={4000}
                rows={3}
                value={deleteReason}
                onChange={(event) => setDeleteReason(event.target.value)}
                placeholder={text(
                  "Nhập lý do áp dụng lại ngưỡng mặc định...",
                  "Enter reason for reverting to default threshold...",
                )}
                className="w-full px-3 py-2 rounded-xl bg-surface-raised dark:bg-surface-overlay border border-ink-tertiary/20 focus:border-accent-primary focus:outline-none disabled:opacity-60"
              />
            </div>

            <div className="pt-3 border-t border-ink-tertiary/15 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={saving}
                className="min-h-11 px-4 py-2 rounded-lg border border-ink-tertiary/20 hover:bg-surface-raised font-semibold text-ink-secondary text-xs transition-colors disabled:opacity-60"
              >
                {text("Hủy", "Cancel")}
              </button>
              <button
                type="submit"
                disabled={saving || !deleteReason.trim()}
                className="inline-flex min-h-11 items-center justify-center gap-2 px-5 py-2 rounded-full bg-accent-danger text-white font-semibold hover:bg-accent-danger/90 transition-colors disabled:opacity-60 text-xs shadow-xs"
              >
                <Trash size={15} aria-hidden="true" />
                <span>
                  {saving
                    ? text("Đang xóa...", "Deleting...")
                    : text("Xóa ngưỡng", "Delete override")}
                </span>
              </button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
};
