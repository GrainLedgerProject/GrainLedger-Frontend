/**
 * GrainLedger Operational Roles and Access Control Definitions.
 * Note: The current backend (`Roles.cs`) implements 7 operational roles
 * (Administrator, MillManager, MillOperator, PurchasingStaff, CustomerManager, ExportStaff, Farmer).
 * `AUTHORIZED_STOCK_VIEWER` is retained on the frontend as the SRS read-only stock role / fallback.
 */
export type UserRole =
  | 'MILL_ADMIN'                    // MA — platform administrator
  | 'MILL_MANAGER'                  // MM — operations manager, correction authority
  | 'MILL_OPERATOR'                 // MO — records processing conversions
  | 'CUSTOMER_PROCUREMENT_OFFICER'  // PO — field, offline, smallholder intake
  | 'CUSTOMER_MANAGER'              // EM — lab evidence, plan approval, traceback, HOLD
  | 'CUSTOMER_EXPORT_OFFICER'       // EO — orders, loading, shipment
  | 'FARMER'                        // FM — linked farmer self-declaration portal
  | 'AUTHORIZED_STOCK_VIEWER';      // SV — read-only stock position

export type RoleSide = 'MILL' | 'CUSTOMER' | 'FARMER' | 'QUALIFIED_ACCESS';

export interface RoleMeta {
  code: string;
  labelVi: string;
  labelEn: string;
  side: RoleSide;
  descriptionVi: string;
  defaultPath: string;
}

export const ROLE_DEFINITIONS: Record<UserRole, RoleMeta> = {
  MILL_ADMIN: {
    code: 'MA',
    labelVi: 'Quản trị nhà máy',
    labelEn: 'Mill Administrator',
    side: 'MILL',
    descriptionVi: 'Quản lý khách hàng, tài khoản, silo, dây chuyền và bảng MRL',
    defaultPath: '/admin/customers',
  },
  MILL_MANAGER: {
    code: 'MM',
    labelVi: 'Quản lý nhà máy',
    labelEn: 'Mill Manager',
    side: 'MILL',
    descriptionVi: 'Xác minh đối soát, dung sai đo lường, cách ly và xử lý lệnh HOLD',
    defaultPath: '/mill/stock',
  },
  MILL_OPERATOR: {
    code: 'MO',
    labelVi: 'Nhân viên vận hành',
    labelEn: 'Mill Operator',
    side: 'MILL',
    descriptionVi: 'Ghi bước chế biến (sấy, xay, trộn, đóng bao, hao hụt)',
    defaultPath: '/mill/operations/new',
  },
  CUSTOMER_PROCUREMENT_OFFICER: {
    code: 'PO',
    labelVi: 'Nhân viên thu mua',
    labelEn: 'Procurement Officer',
    side: 'CUSTOMER',
    descriptionVi: 'Đăng ký nông hộ, thửa ruộng, khai báo thuốc và thu mua lúa',
    defaultPath: '/field/sync',
  },
  CUSTOMER_MANAGER: {
    code: 'EM',
    labelVi: 'Quản lý xuất khẩu',
    labelEn: 'Export Manager',
    side: 'CUSTOMER',
    descriptionVi: 'Duyệt phương án phối trộn, đăng ký kết quả lab, phát lệnh HOLD và truy vết',
    defaultPath: '/risk/traceback',
  },
  CUSTOMER_EXPORT_OFFICER: {
    code: 'EO',
    labelVi: 'Nhân viên xuất khẩu',
    labelEn: 'Export Officer',
    side: 'CUSTOMER',
    descriptionVi: 'Tạo đơn xuất khẩu, yêu cầu phương án, giám sát xếp container và đóng niêm',
    defaultPath: '/export/orders',
  },
  FARMER: {
    code: 'FM',
    labelVi: 'Nông hộ',
    labelEn: 'Farmer',
    side: 'FARMER',
    descriptionVi: 'Xem thửa ruộng, lịch mùa vụ, tự khai báo phun thuốc và theo dõi thu mua',
    defaultPath: '/home',
  },
  AUTHORIZED_STOCK_VIEWER: {
    code: 'SV',
    labelVi: 'Người xem tồn kho',
    labelEn: 'Stock Viewer',
    side: 'QUALIFIED_ACCESS',
    descriptionVi: 'Quyền xem tồn kho định danh theo vị trí và thành phần nguồn gốc',
    defaultPath: '/stock',
  },
};

/**
 * Parse a backend role string to a known frontend UserRole, returning null when
 * the user has no assigned role or an unrecognized role string.
 */
export function parseUserRole(rawRole?: string | null): UserRole | null {
  if (!rawRole) return null;
  const upper = rawRole.trim().toUpperCase();
  if (!upper) return null;
  if (upper === 'ADMINISTRATOR' || upper === 'MILL_ADMIN') return 'MILL_ADMIN';
  if (upper === 'MILLMANAGER' || upper === 'MILL_MANAGER') return 'MILL_MANAGER';
  if (upper === 'MILLOPERATOR' || upper === 'MILL_OPERATOR') return 'MILL_OPERATOR';
  if (upper === 'PURCHASINGSTAFF' || upper === 'CUSTOMER_PROCUREMENT_OFFICER' || upper === 'PROCUREMENT') return 'CUSTOMER_PROCUREMENT_OFFICER';
  if (upper === 'CUSTOMERMANAGER' || upper === 'CUSTOMER_MANAGER' || upper === 'EXPORTMANAGER' || upper === 'EXPORT_MANAGER') return 'CUSTOMER_MANAGER';
  if (upper === 'EXPORTSTAFF' || upper === 'CUSTOMER_EXPORT_OFFICER' || upper === 'EXPORT') return 'CUSTOMER_EXPORT_OFFICER';
  if (upper === 'FARMER') return 'FARMER';
  if (upper === 'STOCKVIEWER' || upper === 'AUTHORIZED_STOCK_VIEWER') return 'AUTHORIZED_STOCK_VIEWER';
  return null;
}

/** Normalize backend role strings to frontend UserRole (falls back to AUTHORIZED_STOCK_VIEWER when unassigned; check hasAssignedRole / parseUserRole for pending access). */
export function normalizeUserRole(rawRole?: string | null): UserRole {
  return parseUserRole(rawRole) ?? 'AUTHORIZED_STOCK_VIEWER';
}

export function isMillSide(role: UserRole): boolean {
  return ROLE_DEFINITIONS[role].side === 'MILL';
}

export function isCustomerSide(role: UserRole): boolean {
  return ROLE_DEFINITIONS[role].side === 'CUSTOMER';
}
