import { dashboardPaths } from "@/features/dashboard/paths";
import { authPaths } from "@/features/auth/paths";
import { auditPaths } from "@/features/audit/paths";
import { adminPaths } from "@/features/admin/paths";
import { catalogsPaths } from "@/features/catalogs/paths";
import { farmerPaths } from "@/features/farmer/paths";
import { fieldPaths } from "@/features/field/paths";
import { millPaths, requestCorrectionPermission } from "@/features/mill/paths";
import { compliancePaths } from "@/features/compliance/paths";
import { exportPaths } from "@/features/export/paths";
import { riskPaths } from "@/features/risk/paths";
import type { UserRole } from "@/shared/types/roles";
import type { TFunction } from "i18next";
import type { ComponentType } from "react";
import {
  ArrowsClockwise,
  BookOpen,
  Buildings,
  CalendarDots,
  CheckSquare,
  ClockCounterClockwise,
  Crosshair,
  Drop,
  Export,
  Factory,
  FileText,
  Flask,
  HandCoins,
  House,
  ListBullets,
  LockSimple,
  MagnifyingGlass,
  MapPin,
  Package,
  Scales,
  ShieldCheck,
  ShieldWarning,
  TestTube,
  Truck,
  Users,
} from "@phosphor-icons/react";

export type NavGroup =
  | "overview"
  | "operations"
  | "compliance"
  | "risk"
  | "config";

export interface NavItem {
  label: string;
  permission?: string;
  anyPermissions?: string[];
  allPermissions?: string[];
  path: string;
  group?: NavGroup;
  icon: ComponentType<{
    size?: number;
    weight?: "bold" | "fill" | "regular";
    className?: string;
  }>;
  badge?: number | string;
  badgeTone?: "danger" | "warning" | "primary";
  isPrimary?: boolean;
  activeMatch?: (pathname: string) => boolean;
}

const NAV_GROUP_ORDER: Record<NavGroup, number> = {
  overview: 0,
  operations: 1,
  compliance: 2,
  risk: 3,
  config: 4,
};

export function inferNavGroup(path: string): NavGroup {
  if (path === dashboardPaths.home || path === authPaths.profile)
    return "overview";
  if (path.startsWith("/admin") || path.startsWith("/catalogs"))
    return "config";
  if (path.startsWith("/compliance")) return "compliance";
  if (path.startsWith("/risk") || path.startsWith("/events")) return "risk";
  return "operations";
}

const isMillOperationPath = (pathname: string) =>
  pathname === millPaths.operation ||
  pathname.startsWith(millPaths.operation + "/") ||
  pathname === millPaths.operationDrafts ||
  pathname.startsWith(millPaths.operationDrafts + "/");

const isStockOverviewPath = (pathname: string) =>
  pathname === millPaths.stock || pathname.startsWith("/stock/lots/");

const isExportDossierPath = (pathname: string) =>
  pathname.startsWith(exportPaths.dossiers) || pathname.includes("/dossier");

const isExportPlansPath = (pathname: string) =>
  pathname.startsWith(exportPaths.plans);

const isExportOrdersWorkspacePath = (pathname: string, includePlans: boolean) =>
  pathname.startsWith(exportPaths.orders) ||
  (includePlans && isExportPlansPath(pathname)) ||
  (pathname.startsWith(exportPaths.containers) &&
    !pathname.includes("/dossier"));

function hasItemPermissions(item: NavItem, permissions: string[]): boolean {
  if (item.permission && !permissions.includes(item.permission)) {
    return false;
  }
  if (
    item.anyPermissions &&
    item.anyPermissions.length > 0 &&
    !item.anyPermissions.some((permission) => permissions.includes(permission))
  ) {
    return false;
  }
  if (
    item.allPermissions &&
    item.allPermissions.length > 0 &&
    !item.allPermissions.every((permission) => permissions.includes(permission))
  ) {
    return false;
  }
  return true;
}

function roleNavigation(
  role: UserRole,
  permissions: string[],
  t: TFunction,
  pendingOfflineCount: number,
): NavItem[] {
  switch (role) {
    case "MILL_ADMIN":
      return [
        {
          label: t("nav.home", "Tổng quan hệ thống"),
          path: dashboardPaths.home,
          icon: House,
        },
        {
          label: t("nav.admin.customers", "Khách hàng"),
          path: adminPaths.customers,
          permission: "identity.manage",
          icon: Buildings,
        },
        {
          label: t("nav.field.seasons"),
          path: fieldPaths.seasons,
          permission: "platform.configure",
          icon: CalendarDots,
        },
        {
          label: t("nav.admin.access", "Tài khoản & Quyền"),
          path: adminPaths.access,
          permission: "identity.manage",
          icon: Users,
        },
        {
          label: t("nav.admin.facilities", "Cơ sở & Thiết bị"),
          path: adminPaths.facilities,
          anyPermissions: ["platform.configure", "platform.read"],
          icon: Factory,
        },
        {
          label: t("nav.admin.balancePolicy", "Chính sách cân bằng"),
          path: adminPaths.balancePolicy,
          anyPermissions: ["platform.configure", "blend.yield-policy.manage"],
          icon: Scales,
        },
        {
          label: t("nav.admin.receivingThresholds", "Ngưỡng tiếp nhận"),
          path: adminPaths.receivingThresholds,
          permission: "platform.configure",
          icon: Scales,
        },
        {
          label: t("nav.admin.masterData", "Danh mục vận hành"),
          path: catalogsPaths.masterData,
          permission: "platform.configure",
          icon: ListBullets,
        },
        {
          label: t("nav.compliance.mrlVersions", "Phiên bản MRL"),
          path: catalogsPaths.mrlVersions,
          permission: "platform.configure",
          icon: BookOpen,
        },
        {
          label: t("nav.risk.traceback", "Truy vết hai chiều"),
          path: riskPaths.traceback,
          permission: "trace.read.all",
          icon: Crosshair,
        },
        {
          label: t("nav.events", "Tìm sự kiện"),
          path: auditPaths.events,
          anyPermissions: ["history.read", "identity.manage"],
          icon: MagnifyingGlass,
        },
      ];

    case "MILL_OPERATOR":
      return [
        {
          label: t("nav.mill.today", "Hôm nay tại dây chuyền"),
          path: dashboardPaths.home,
          icon: House,
        },
        {
          label: t("nav.mill.receiving", "Tiếp nhận & Cân đến"),
          path: millPaths.receiving,
          permission: "lots.receive",
          icon: Truck,
        },
        {
          label: t("nav.mill.operations", "Ghi bước chế biến"),
          path: millPaths.operation,
          permission: "conversions.write",
          icon: Scales,
          isPrimary: true,
          activeMatch: isMillOperationPath,
        },
        {
          label: t("nav.mill.containerWork", "Công việc container"),
          path: millPaths.executePlans,
          permission: "containers.operate",
          icon: Factory,
        },
        {
          label: t("nav.mill.corrections", "Yêu cầu sửa"),
          path: millPaths.requestCorrection,
          permission: requestCorrectionPermission,
          icon: ClockCounterClockwise,
        },
        {
          label: t("nav.mill.reconciliations", "Đối soát & Xác nhận"),
          path: millPaths.reconciliations,
          anyPermissions: [
            "conversions.write",
            "corrections.reconcile",
            "reconciliation.read",
          ],
          icon: CheckSquare,
        },
        {
          label: t("nav.admin.facilities", "Cơ sở & Thiết bị"),
          path: adminPaths.facilities,
          anyPermissions: ["platform.read", "platform.configure"],
          icon: Factory,
        },
        {
          label: t("nav.events", "Tìm sự kiện"),
          path: auditPaths.events,
          anyPermissions: ["history.read", "identity.manage"],
          icon: MagnifyingGlass,
        },
        {
          label: t("nav.compliance.safetyMargin", "Biên an toàn MRL"),
          path: compliancePaths.safetyMargin,
          anyPermissions: [
            "blend.assessment-policy.manage",
            "blend.quality-evidence.manage",
          ],
          icon: ShieldCheck,
        },
      ];

    case "MILL_MANAGER":
      return [
        {
          label: t("nav.manager.home", "Bàn điều hành Quản lý"),
          path: dashboardPaths.home,
          icon: House,
        },
        {
          label: t("nav.manager.receiving", "Tiếp nhận & Đối soát cân"),
          path: millPaths.receiving,
          anyPermissions: ["receiving.reconcile", "lots.receive"],
          icon: Truck,
        },
        {
          label: t("nav.stock.overview", "Tồn kho định danh"),
          path: millPaths.stock,
          anyPermissions: ["lots.read.all", "lots.read.facility"],
          icon: Package,
          activeMatch: isStockOverviewPath,
        },
        {
          label: t("nav.mill.reconciliations", "Đối soát & Xác nhận"),
          path: millPaths.reconciliations,
          anyPermissions: ["corrections.reconcile", "reconciliation.read"],
          icon: CheckSquare,
        },
        {
          label: t("nav.risk.holdAlerts", "Cảnh báo & Xử lý HOLD"),
          path: riskPaths.holds,
          anyPermissions: ["holds.process", "lots.read.all"],
          icon: LockSimple,
        },
        {
          label: t("nav.admin.balancePolicy", "Chính sách cân bằng"),
          path: adminPaths.balancePolicy,
          anyPermissions: ["blend.yield-policy.manage", "platform.configure"],
          icon: Scales,
        },
        {
          label: t("nav.admin.facilities", "Cơ sở & Thiết bị"),
          path: adminPaths.facilities,
          anyPermissions: ["platform.read", "platform.configure"],
          icon: Factory,
        },
        {
          label: permissions.includes("conversions.write")
            ? t("nav.mill.operations", "Ghi bước chế biến")
            : t("nav.mill.operationsView", "Xem bước chế biến"),
          path: millPaths.operation,
          anyPermissions: ["conversions.write", "conversions.read"],
          icon: Factory,
          activeMatch: isMillOperationPath,
        },
        {
          label: t("nav.mill.containerWork", "Công việc container"),
          path: millPaths.executePlans,
          anyPermissions: ["holds.process", "containers.operate"],
          icon: Factory,
        },
        {
          label: t("nav.events", "Tìm sự kiện"),
          path: auditPaths.events,
          anyPermissions: ["history.read", "identity.manage"],
          icon: MagnifyingGlass,
        },
      ];

    case "CUSTOMER_PROCUREMENT_OFFICER":
      return [
        {
          label: t("nav.field.home", "Bàn làm việc thu mua"),
          path: dashboardPaths.home,
          icon: House,
        },
        {
          label: t("nav.field.sync", "Đồng bộ / Hàng đợi"),
          path: fieldPaths.sync,
          anyPermissions: ["purchases.write", "farms.write"],
          icon: ArrowsClockwise,
          badge: pendingOfflineCount > 0 ? pendingOfflineCount : undefined,
          badgeTone: pendingOfflineCount > 0 ? "warning" : undefined,
        },
        {
          label: t("nav.field.farmers", "Nông hộ"),
          path: fieldPaths.farmers,
          anyPermissions: ["farms.write", "farms.read"],
          icon: Users,
        },
        {
          label: t("nav.field.plots", "Thửa ruộng"),
          path: fieldPaths.plots,
          anyPermissions: ["farms.write", "farms.read"],
          icon: MapPin,
        },
        {
          label: t("nav.field.seasons"),
          path: fieldPaths.seasons,
          anyPermissions: ["farms.write", "farms.read"],
          icon: CalendarDots,
        },
        {label:t("nav.field.workItems","Điều phối thu mua"),path:fieldPaths.workItems,permission:"procurement-costs.read",icon:CalendarDots},
        {label:t("nav.field.costs","Báo cáo chi phí"),path:fieldPaths.costs,permission:"procurement-costs.read",icon:HandCoins},
        {
          label: t("nav.field.cropCalendar", "Lịch mùa vụ"),
          path: fieldPaths.cropCalendar,
          anyPermissions: ["farms.write", "farms.read"],
          icon: CalendarDots,
        },
        {
          label: t("nav.field.preharvest", "Sàng lọc trước thu hoạch"),
          path: fieldPaths.preharvest,
          anyPermissions: ["farms.write", "farms.read"],
          icon: ShieldCheck,
        },
        {
          label: t("nav.field.pesticideProducts", "Danh mục thuốc BVTV"),
          path: fieldPaths.pesticideProducts,
          anyPermissions: ["farms.write", "farms.read"],
          icon: Drop,
        },
        {
          label: t("nav.field.farmerAccess", "Quyền truy cập nông hộ"),
          path: fieldPaths.farmerAccess,
          permission: "farmer-access.manage",
          icon: Users,
        },
        {
          label: t("nav.field.farmerReviews", "Duyệt khai báo nông hộ"),
          path: fieldPaths.farmerReviews,
          permission: "farmer-submissions.review",
          icon: CheckSquare,
        },
        {
          label: t("nav.field.declarations", "Khai báo thuốc BVTV"),
          path: fieldPaths.declarations,
          anyPermissions: ["farms.write", "farms.read"],
          icon: Drop,
        },
        {
          label: t("nav.field.receipts", "Thu mua lúa"),
          path: fieldPaths.receipts,
          anyPermissions: ["purchases.write", "lots.read.tenant"],
          icon: HandCoins,
        },
        {
          label: t("nav.field.samples", "Lấy mẫu niêm phong"),
          path: fieldPaths.samples,
          anyPermissions: [
            "purchases.write",
            "farms.read",
            "lab.read",
            "lab.write",
          ],
          icon: TestTube,
        },
        {
          label: t("nav.events", "Tìm sự kiện"),
          path: auditPaths.events,
          anyPermissions: ["history.read", "identity.manage"],
          icon: MagnifyingGlass,
        },
      ];

    case "CUSTOMER_MANAGER":
      return [
        {
          label: t("nav.compliance.safetyMargin", "Biên an toàn MRL"),
          path: compliancePaths.safetyMargin,
          permission: "blend.assessment-policy.manage",
          icon: ShieldCheck,
        },
        {
          label: t("nav.customerManager.home", "Điều phối Chất lượng & Rủi ro"),
          path: dashboardPaths.home,
          icon: House,
        },
        {
          label: t("nav.field.sync", "Đồng bộ / Hàng đợi"),
          path: fieldPaths.sync,
          anyPermissions: ["purchases.write", "farms.write"],
          icon: ArrowsClockwise,
          badge: pendingOfflineCount > 0 ? pendingOfflineCount : undefined,
          badgeTone: pendingOfflineCount > 0 ? "warning" : undefined,
        },
        {
          label: t("nav.risk.traceback", "Truy vết hai chiều"),
          path: riskPaths.traceback,
          anyPermissions: ["trace.read.tenant", "trace.read.all"],
          icon: Crosshair,
          isPrimary: true,
        },
        {
          label: t("nav.field.farmers", "Nông hộ"),
          path: fieldPaths.farmers,
          anyPermissions: ["farms.read", "farms.write"],
          icon: Users,
        },
        {
          label: t("nav.field.plots", "Thửa ruộng"),
          path: fieldPaths.plots,
          anyPermissions: ["farms.read", "farms.write"],
          icon: MapPin,
        },
        {
          label: t("nav.field.seasons"),
          path: fieldPaths.seasons,
          anyPermissions: ["farms.read", "farms.write"],
          icon: CalendarDots,
        },
        {label:t("nav.field.workItems","Điều phối thu mua"),path:fieldPaths.workItems,permission:"procurement-costs.read",icon:CalendarDots},
        {label:t("nav.field.costs","Báo cáo chi phí"),path:fieldPaths.costs,permission:"procurement-costs.read",icon:HandCoins},
        {
          label: t("nav.field.cropCalendar", "Lịch mùa vụ"),
          path: fieldPaths.cropCalendar,
          anyPermissions: ["farms.read", "farms.write"],
          icon: CalendarDots,
        },
        {
          label: t("nav.field.preharvest", "Sàng lọc trước thu hoạch"),
          path: fieldPaths.preharvest,
          anyPermissions: ["farms.read", "farms.write"],
          icon: ShieldCheck,
        },
        {
          label: t("nav.field.pesticideProducts", "Danh mục thuốc BVTV"),
          path: fieldPaths.pesticideProducts,
          anyPermissions: ["farms.read", "farms.write"],
          icon: Drop,
        },
        {
          label: t("nav.field.declarations", "Khai báo thuốc BVTV"),
          path: fieldPaths.declarations,
          anyPermissions: ["farms.read", "farms.write"],
          icon: Drop,
        },
        {
          label: t("nav.field.receipts", "Thu mua lúa"),
          path: fieldPaths.receipts,
          anyPermissions: ["purchases.write", "lots.read.tenant"],
          icon: HandCoins,
        },
        {
          label: t("nav.risk.holds", "Lệnh giữ HOLD"),
          path: riskPaths.holds,
          anyPermissions: ["holds.manage", "lots.read.tenant"],
          icon: LockSimple,
        },
        {
          label: t("nav.compliance.labSamples", "Mẫu xét nghiệm"),
          path: compliancePaths.samples,
          anyPermissions: ["lab.write", "lab.read", "farms.read"],
          icon: Flask,
        },
        {
          label: t("nav.compliance.labResults", "Kết quả xét nghiệm"),
          path: compliancePaths.results,
          anyPermissions: ["lab.write", "lab.read"],
          icon: TestTube,
        },
        {
          label: t(
            "nav.compliance.byproductMixing",
            "Trộn phụ phẩm theo giống",
          ),
          path: compliancePaths.byproductMixing,
          permission: "byproduct.variety-policy.manage",
          icon: Scales,
        },
        {
          label: t("nav.export.orders", "Đơn hàng & Điều phối"),
          path: exportPaths.orders,
          permission: "export-orders.read",
          icon: Export,
          activeMatch: (pathname: string) =>
            isExportOrdersWorkspacePath(
              pathname,
              !permissions.includes("blend.approve"),
            ),
        },
        {
          label: t("nav.export.plansPending"),
          path: exportPaths.pending,
          permission: "blend.approve",
          icon: Scales,
          activeMatch: isExportPlansPath,
        },
        {
          label: t("nav.export.dossiers", "Kho hồ sơ xuất khẩu"),
          path: exportPaths.dossiers,
          permission: "export-orders.read",
          icon: FileText,
          activeMatch: isExportDossierPath,
        },
        {
          label: t("nav.events", "Tìm sự kiện"),
          path: auditPaths.events,
          anyPermissions: ["history.read", "identity.manage"],
          icon: MagnifyingGlass,
        },
      ];

    case "CUSTOMER_EXPORT_OFFICER":
      return [
        {
          label: t("nav.exportOfficer.home", "Điều phối Đơn hàng & Xuất khẩu"),
          path: dashboardPaths.home,
          icon: House,
        },
        {
          label: t("nav.export.orders", "Đơn hàng & Điều phối"),
          path: exportPaths.orders,
          permission: "export-orders.read",
          icon: Export,
          isPrimary: true,
          activeMatch: (pathname: string) =>
            isExportOrdersWorkspacePath(pathname, true),
        },
        {
          label: t("nav.export.dossiers", "Kho hồ sơ xuất khẩu"),
          path: exportPaths.dossiers,
          permission: "export-orders.read",
          icon: FileText,
          activeMatch: isExportDossierPath,
        },
        {
          label: t("nav.risk.traceback", "Truy vết hai chiều"),
          path: riskPaths.traceback,
          anyPermissions: ["trace.read.tenant", "trace.read.all"],
          icon: Crosshair,
        },
        {
          label: t("nav.risk.holdAlerts", "Cảnh báo HOLD"),
          path: riskPaths.holds,
          anyPermissions: ["holds.manage", "lots.read.tenant"],
          icon: LockSimple,
        },
        {
          label: t("nav.compliance.mrlVersions", "Phiên bản MRL"),
          path: catalogsPaths.mrlVersions,
          permission: "mrl.read",
          icon: BookOpen,
        },
        {
          label: t("nav.compliance.labSamples", "Mẫu xét nghiệm"),
          path: compliancePaths.samples,
          anyPermissions: ["lab.read", "lab.write"],
          icon: Flask,
        },
        {
          label: t("nav.compliance.labResults", "Kết quả xét nghiệm"),
          path: compliancePaths.results,
          anyPermissions: ["lab.read", "lab.write"],
          icon: TestTube,
        },
        {
          label: t("nav.events", "Tìm sự kiện"),
          path: auditPaths.events,
          anyPermissions: ["history.read", "identity.manage"],
          icon: MagnifyingGlass,
        },
      ];

    case "FARMER":
      return [
        {
          label: t("nav.home", "Trang chủ"),
          path: dashboardPaths.home,
          icon: House,
          isPrimary: true,
        },
        {
          label: t("nav.farmer.submissions", "Khai báo phun thuốc"),
          path: farmerPaths.submissions,
          permission: "farmer.self.read",
          icon: Drop,
        },
        {
          label: t("nav.farmer.calendar", "Lịch mùa vụ"),
          path: farmerPaths.calendar,
          permission: "farmer.self.read",
          icon: CalendarDots,
        },
      ];

    case "AUTHORIZED_STOCK_VIEWER":
      return [
        {
          label: t("nav.stockViewer.home", "Tổng quan tồn kho"),
          path: dashboardPaths.home,
          icon: House,
        },
        {
          label: t("nav.stock.overview", "Tồn kho theo vị trí"),
          path: millPaths.stock,
          anyPermissions: [
            "lots.read.all",
            "lots.read.facility",
            "lots.read.tenant",
          ],
          icon: Package,
          isPrimary: true,
          activeMatch: isStockOverviewPath,
        },
      ];

    default:
      return [
        {
          label: t("nav.home", "Tổng quan"),
          path: dashboardPaths.home,
          icon: House,
        },
        {
          label: t("nav.events", "Tìm sự kiện"),
          path: auditPaths.events,
          anyPermissions: ["history.read", "identity.manage"],
          icon: MagnifyingGlass,
        },
      ];
  }
}

export function getSidebarItems(
  role: UserRole,
  permissions: string[],
  t: TFunction,
  pendingOfflineCount: number,
  options?: { pendingAccess?: boolean },
): NavItem[] {
  if (options?.pendingAccess) {
    return [
      {
        label: t("nav.home", "Tổng quan"),
        path: dashboardPaths.home,
        icon: House,
      },
      {
        label: t("nav.farmer.acceptInvite", "Chấp nhận lời mời nông hộ"),
        path: farmerPaths.acceptInvite,
        icon: Users,
      },
      {
        label: t("nav.profile", "Thông tin cá nhân"),
        path: authPaths.profile,
        icon: Users,
      },
    ];
  }
  const navItems = roleNavigation(role, permissions, t, pendingOfflineCount);
  if (
    (role === "MILL_OPERATOR" && permissions.includes("conversions.write")) ||
    (role === "MILL_MANAGER" && permissions.includes("holds.process"))
  ) {
    navItems.push({
      label: t("workflows.transfer.title"),
      path: millPaths.stockTransfer,
      anyPermissions: ["conversions.write", "holds.process"],
      icon: Truck,
    });
  }
  if (
    (role === "MILL_OPERATOR" && permissions.includes("conversions.write")) ||
    (role === "MILL_MANAGER" && permissions.includes("conversions.confirm"))
  ) {
    navItems.push({
      label: t("workflows.variance.title"),
      path: millPaths.varianceReview,
      anyPermissions: ["conversions.write", "conversions.confirm"],
      icon: Scales,
    });
  }
  if (
    [
      "CUSTOMER_MANAGER",
      "CUSTOMER_EXPORT_OFFICER",
      "CUSTOMER_PROCUREMENT_OFFICER",
    ].includes(role)
  ) {
    navItems.push({
      label: t("receivingThreshold.own"),
      path: adminPaths.companyReceivingThreshold,
      icon: Scales,
    });
  }
  if (
    role === "CUSTOMER_MANAGER" &&
    permissions.includes("residue.evidence.manage")
  ) {
    navItems.push({
      label: t("workflows.residue.title"),
      path: compliancePaths.residueEvidence,
      permission: "residue.evidence.manage",
      icon: Flask,
    });
  }
  if (
    role === "CUSTOMER_EXPORT_OFFICER" ||
    role === "CUSTOMER_MANAGER" ||
    role === "MILL_OPERATOR" ||
    role === "MILL_MANAGER"
  ) {
    navItems.push({
      label: t("nav.export.preparation", "Chuẩn bị container"),
      path: exportPaths.preparation,
      anyPermissions: [
        "containers.write",
        "containers.operate",
        "holds.manage",
        "holds.process",
        "export-orders.read",
      ],
      icon: Package,
    });
  }
  if (role === "CUSTOMER_MANAGER" || role === "MILL_ADMIN") {
    navItems.push({
      label: t("nav.risk.containerTrace", "Truy xuất nguồn container"),
      path: riskPaths.containerTrace,
      anyPermissions: ["trace.read.tenant", "trace.read.all"],
      icon: Crosshair,
    });
  }
  if (permissions.includes("residue.company-policy.manage")) {
    navItems.push({
      label: t("apiAudit.policy.title"),
      path: compliancePaths.companyPolicies,
      permission: "residue.company-policy.manage",
      icon: Flask,
    });
  }
  navItems.push({
    label: t("nav.compliance.residueProfiles", "Gói chính sách dư lượng"),
    path: compliancePaths.profiles,
    anyPermissions: [
      "residue.policy.manage",
      "residue.company-policy.manage",
      "residue.evaluate",
      "residue.evidence.manage",
    ],
    icon: Flask,
  });
  if (role === "CUSTOMER_MANAGER" || role === "CUSTOMER_EXPORT_OFFICER") {
    navItems.push({
      label: t(
        "nav.compliance.residueRisk",
        "Sự kiện đánh giá lại & Rủi ro dư lượng",
      ),
      path: compliancePaths.residueRisk,
      allPermissions: [
        "residue.evaluate",
        "trace.read.tenant",
        "export-orders.read",
      ],
      icon: ShieldWarning,
    });
  }
  if (!navItems.some((item) => item.path === millPaths.stock)) {
    navItems.push({
      label: t("nav.stock.ledger", "Tồn kho sổ cái"),
      path: millPaths.stock,
      anyPermissions: [
        "lots.read.all",
        "lots.read.facility",
        "lots.read.tenant",
      ],
      icon: Package,
      activeMatch: isStockOverviewPath,
    });
  }

  return navItems
    .filter((item) => hasItemPermissions(item, permissions))
    .map((item) => ({ ...item, group: item.group ?? inferNavGroup(item.path) }))
    .sort((a, b) => NAV_GROUP_ORDER[a.group!] - NAV_GROUP_ORDER[b.group!]);
}
