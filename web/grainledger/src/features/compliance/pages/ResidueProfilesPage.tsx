import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  ArrowsClockwise,
  Flask,
  Package,
  Scales,
  ShieldCheck,
  TestTube,
} from "@phosphor-icons/react";
import { catalogsEndpoints } from "@/api/catalogs";
import { collectPages } from "@/api/query";
import { useAuthStore } from "@/app/store/authStore";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { compliancePaths } from "../paths";
import { ResidueMassDefaultsTab } from "../components/ResidueMassDefaultsTab";
import { ResidueMethodsTab } from "../components/ResidueMethodsTab";
import { ResidueFactorsMatrixTab } from "../components/ResidueFactorsMatrixTab";
import { ResiduePacksTab } from "../components/ResiduePacksTab";
import { policyButtonClass } from "../components/PolicyFormHelpers";

type PolicyTab = "mass" | "methods" | "factors" | "packs";

export function ResidueProfilesPage() {
  const text = useWorkflowText();
  const user = useAuthStore((state) => state.user);
  const cache = useQueryClient();
  const [activeTab, setActiveTab] = useState<PolicyTab>("packs");

  const canManageSystem = Boolean(
    user?.permissions.includes("residue.policy.manage"),
  );
  const canManageCompany = Boolean(
    user?.organizationId &&
      user.permissions.includes("residue.company-policy.manage"),
  );

  const catalogs = useQuery({
    queryKey: ["residue-policy-catalogs"],
    retry: false,
    staleTime: 60_000,
    queryFn: async () => {
      const [commodities, substances] = await Promise.all([
        collectPages(catalogsEndpoints.getCommodities).catch(() => []),
        collectPages(catalogsEndpoints.getActiveSubstances).catch(() => []),
      ]);
      return {
        commodities: commodities.filter((c) => !c.isArchived),
        substances,
      };
    },
  });

  const tabs: Array<{
    id: PolicyTab;
    layer: string;
    label: string;
    description: string;
    icon: typeof Scales;
  }> = [
    {
      id: "mass",
      layer: "1",
      label: text("Bảo toàn khối lượng", "Mass Defaults"),
      description: text(
        "Bước trung tính hệ số = 1 theo mặt hàng",
        "Unit factor = 1 conservation defaults",
      ),
      icon: Scales,
    },
    {
      id: "methods",
      layer: "2",
      label: text("Phương pháp & Diễn giải Lab", "Methods & Lab Policies"),
      description: text(
        "Danh mục chuẩn & quy tắc diễn giải số/LOD/LOQ",
        "Controlled catalog & numeric/ND policies",
      ),
      icon: TestTube,
    },
    {
      id: "factors",
      layer: "3",
      label: text("Ma trận hệ số chế biến", "Processing Factors Matrix"),
      description: text(
        "Hoạt chất × 5 bước hóa học (sấy/xay xát)",
        "Substances × 5 chemical steps",
      ),
      icon: Flask,
    },
    {
      id: "packs",
      layer: "4",
      label: text("Gói chính sách mặt hàng", "Commodity Policy Packs"),
      description: text(
        "Ghép tầng 1–3 & công bố phiên bản v1 → v2",
        "Compose layers 1–3 & publish v1 → v2",
      ),
      icon: Package,
    },
  ];

  const handleReload = () => {
    void cache.invalidateQueries({ queryKey: ["residue-policy-catalogs"] });
    void cache.invalidateQueries({ queryKey: ["residue-mass-defaults"] });
    void cache.invalidateQueries({ queryKey: ["analytical-methods"] });
    void cache.invalidateQueries({ queryKey: ["residue-method-policies"] });
    void cache.invalidateQueries({ queryKey: ["residue-substance-factors"] });
    void cache.invalidateQueries({ queryKey: ["residue-packs"] });
  };

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col justify-between gap-4 border-b border-ink-tertiary/15 pb-4 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <span
            data-ui-detail="secondary"
            className="text-xs font-semibold uppercase tracking-wider text-accent-primary"
          >
            {text("TUÂN THỦ & CHÍNH SÁCH DƯ LƯỢNG (SCHEMA 3)", "COMPLIANCE & RESIDUE POLICY PACKS (SCHEMA 3)")}
          </span>
          <h1 className="mt-1 font-display text-2xl font-bold text-ink-primary">
            {text("Gói chính sách dư lượng", "Residue policy packs")}
          </h1>
          <p
            data-ui-detail="secondary"
            className="mt-0.5 max-w-2xl text-xs text-ink-secondary"
          >
            {canManageSystem
              ? text(
                  "Quản trị 4 tầng chính sách dư lượng bất biến theo phiên bản. Hệ thống không hỗ trợ ngừng/rút gói cũ — hãy quản lý qua cửa sổ hiệu lực và chuỗi v1 → v2.",
                  "Manage the 4 immutable residue policy layers. Policy packs have no retirement action — manage lifecycle through effective windows and v1 → v2 versions.",
                )
              : text(
                  "Chế độ chỉ đọc: xem cấu trúc 4 tầng chính sách dư lượng hệ thống đang công bố.",
                  "Read-only view: inspect the 4 published system residue policy layers.",
                )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageCompany && (
            <Link
              to={compliancePaths.companyPolicies}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-accent-primary/30 bg-accent-primary/10 px-3.5 py-1.5 text-xs font-semibold text-accent-primary transition-colors hover:bg-accent-primary/20"
            >
              <ShieldCheck size={15} aria-hidden="true" />
              <span>
                {text(
                  "Áp dụng gói chính sách doanh nghiệp",
                  "Company pack adoptions",
                )}
              </span>
            </Link>
          )}
          {(user?.role === "CUSTOMER_MANAGER" ||
            user?.role === "CUSTOMER_EXPORT_OFFICER") && (
            <Link
              to={compliancePaths.residueRisk}
              className={policyButtonClass}
            >
              <span>{text("Sự kiện rủi ro dư lượng", "Residue risk events")}</span>
            </Link>
          )}
          <button
            type="button"
            onClick={handleReload}
            aria-label={text("Tải lại", "Reload")}
            className={policyButtonClass}
          >
            <ArrowsClockwise size={15} aria-hidden="true" />
            <span>{text("Tải lại", "Reload")}</span>
          </button>
        </div>
      </header>

      <nav
        role="tablist"
        aria-label={text("4 tầng chính sách dư lượng", "4-layer residue policy workspace")}
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-start gap-1.5 rounded-2xl border p-4 text-left transition-all ${
                active
                  ? "border-accent-primary bg-accent-primary/5 ring-2 ring-accent-primary/15 dark:bg-surface-raised"
                  : "border-ink-tertiary/20 bg-surface-base hover:border-accent-primary/40 hover:bg-surface-raised dark:bg-surface-raised"
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="rounded-full bg-accent-primary/10 px-2 py-0.5 font-mono text-[10px] font-bold text-accent-primary">
                  {text(`Tầng ${tab.layer}`, `Layer ${tab.layer}`)}
                </span>
                <Icon
                  size={18}
                  weight={active ? "fill" : "regular"}
                  className={active ? "text-accent-primary" : "text-ink-tertiary"}
                  aria-hidden="true"
                />
              </div>
              <span
                className={`font-display text-sm font-bold ${
                  active ? "text-accent-primary" : "text-ink-primary"
                }`}
              >
                {tab.label}
              </span>
              <span className="text-[11px] text-ink-secondary">
                {tab.description}
              </span>
            </button>
          );
        })}
      </nav>

      {catalogs.isPending ? (
        <div className="flex justify-center py-12">
          <GrainLoader
            label={text("Đang tải danh mục mặt hàng và hoạt chất...", "Loading commodities and substances...")}
          />
        </div>
      ) : (
        <div role="tabpanel">
          {activeTab === "mass" && (
            <ResidueMassDefaultsTab
              commodities={catalogs.data?.commodities ?? []}
              canManage={canManageSystem}
            />
          )}
          {activeTab === "methods" && (
            <ResidueMethodsTab canManage={canManageSystem} />
          )}
          {activeTab === "factors" && (
            <ResidueFactorsMatrixTab
              commodities={catalogs.data?.commodities ?? []}
              substances={catalogs.data?.substances ?? []}
              canManageSystem={canManageSystem}
            />
          )}
          {activeTab === "packs" && (
            <ResiduePacksTab
              commodities={catalogs.data?.commodities ?? []}
              substances={catalogs.data?.substances ?? []}
              canManage={canManageSystem}
            />
          )}
        </div>
      )}
    </div>
  );
}
