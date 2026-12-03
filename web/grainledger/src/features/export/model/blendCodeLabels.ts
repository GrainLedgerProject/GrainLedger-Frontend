import type { StatusType } from "@/shared/ui/StatusBadge";

export type WorkflowTextFn = (vi: string, en: string) => string;

export type BilingualPair = readonly [vi: string, en: string];

export interface NamedCatalogEntry {
  name?: string | null;
  code?: string | null;
}

export interface BlendFindingLookups {
  substances?: Record<string, NamedCatalogEntry | string>;
  attributes?: Record<string, NamedCatalogEntry | string>;
}

export interface BlendFindingLike {
  code: string;
  status?: string | null;
  actual?: string | number | null;
  limit?: string | number | null;
  unit?: string | null;
  reference?: string | null;
  substanceId?: string | null;
  attributeId?: string | null;
  substanceName?: string | null;
  substanceCode?: string | null;
  attributeName?: string | null;
  attributeCode?: string | null;
}

export const BLEND_FINDING_LABELS: Record<string, BilingualPair> = {
  // Output & yield
  OUTPUT_MASS: ["Khối lượng đầu ra dự kiến", "Predicted output mass"],
  OUTPUT_MASS_PRECISION_UNRESOLVED: [
    "Độ chính xác khối lượng đầu ra chưa phân giải được",
    "Output mass precision unresolved",
  ],
  OUTPUT_YIELD_POLICY_MISSING: [
    "Thiếu quy tắc hiệu suất đầu ra",
    "Missing facility yield rule",
  ],
  OUTPUT_YIELD_POLICY_INVALID: [
    "Quy tắc hiệu suất đầu ra không hợp lệ",
    "Invalid output yield rule",
  ],
  ALLOCATION_INVALID: [
    "Phân bổ lô nguyên liệu không hợp lệ",
    "Invalid stock allocation",
  ],
  MODE_INVALID: ["Chế độ phối trộn không hợp lệ", "Invalid selection mode"],
  OUTPUT_PRODUCT_IDENTITY_CHANGED: [
    "Định danh sản phẩm đầu ra đã thay đổi so với phương án duyệt",
    "Output product identity changed from the approved plan",
  ],

  // Residue & MRL
  RESIDUE_LIMIT: ["Giới hạn dư lượng hoạt chất (MRL)", "Active substance residue limit (MRL)"],
  RESIDUE_COVERAGE_INCOMPLETE: [
    "Chưa đủ dữ liệu đánh giá dư lượng",
    "Incomplete residue evidence coverage",
  ],
  RESIDUE_INPUT_EVIDENCE_MISSING: [
    "Lô đầu vào thiếu chứng cứ dư lượng",
    "Input lot missing residue evidence",
  ],
  RESIDUE_INPUT_MRL_EXCEEDED: [
    "Dư lượng đầu vào vượt ngưỡng MRL",
    "Input residue exceeds MRL",
  ],
  RESIDUE_INPUT_MRL_UNVERIFIED: [
    "Dư lượng đầu vào chưa xác minh đạt ngưỡng MRL",
    "Input residue unverified against MRL",
  ],
  DIRECT_LOT_RESIDUE_INCOMPLETE: [
    "Chứng cứ dư lượng của lô xuất trực tiếp chưa đầy đủ",
    "Direct lot residue evidence incomplete",
  ],
  SOURCE_LAB_REQUIRED: [
    "Thiếu kết quả kiểm nghiệm phòng lab cho lô nguồn",
    "Source laboratory report required",
  ],
  SOURCE_LAB_SELECTION_MISSING: [
    "Chưa chọn kết quả phòng lab đã rà soát",
    "Missing reviewed lab report selection",
  ],
  SOURCE_LAB_SELECTION_CONFLICT: [
    "Xung đột lựa chọn báo cáo phòng lab",
    "Conflicting lab report selections",
  ],
  ASSESSMENT_POLICY_MISSING: [
    "Chưa có chính sách đánh giá xuất khẩu hiệu lực",
    "Missing active assessment policy",
  ],
  ASSESSMENT_POLICY_INVALID: [
    "Chính sách đánh giá xuất khẩu không hợp lệ",
    "Invalid assessment policy",
  ],
  APPLICABLE_MRL_MISSING: [
    "Chưa có bảng ngưỡng MRL hiệu lực cho thị trường",
    "Missing applicable market MRL version",
  ],
  MRL: ["Kiểm tra dư lượng MRL", "MRL residue check"],

  // Quality
  QUALITY_LIMIT: ["Chỉ tiêu chất lượng", "Quality attribute limit"],
  QUALITY_RULE_MISSING: [
    "Thiếu quy tắc tính chỉ tiêu chất lượng",
    "Missing quality calculation rule",
  ],
  QUALITY_EVIDENCE_MISSING: [
    "Thiếu kết quả kiểm tra chất lượng lô hàng",
    "Missing lot quality observation",
  ],
  QUALITY_SPECIFICATION_MISSING: [
    "Đơn hàng chưa có đặc tả chỉ tiêu chất lượng",
    "Missing order quality specification",
  ],
  QUALITY: ["Kiểm tra chỉ tiêu chất lượng", "Quality attribute check"],

  // Variety
  VARIETY_STOCK_INSUFFICIENT: [
    "Không đủ tồn kho đúng giống lúa yêu cầu",
    "Insufficient stock for required rice variety",
  ],
  VARIETY_MISMATCH: [
    "Khác giống lúa yêu cầu",
    "Rice variety mismatch",
  ],
  VARIETY_MIXED: [
    "Lô chứa hỗn hợp nhiều giống lúa",
    "Mixed rice varieties in lot",
  ],
  VARIETY_UNKNOWN: [
    "Chưa xác định giống lúa",
    "Unknown rice variety",
  ],
  VARIETY_REQUIREMENT_MISSING: [
    "Đặc tả chưa quy định giống lúa yêu cầu",
    "Required rice variety not specified",
  ],

  // Candidate group & propagation
  CANDIDATE_SNAPSHOT_STALE: [
    "Dữ liệu tồn kho ứng viên đã thay đổi",
    "Candidate inventory snapshot is stale",
  ],
  NO_POSITIONS_SELECTED: [
    "Chưa chọn vị trí tồn kho nào",
    "No inventory positions selected",
  ],
  SELECTION_MODE_INVALID: [
    "Phương thức chọn tồn kho không hợp lệ",
    "Invalid stock selection mode",
  ],
  DUPLICATE_POSITION: [
    "Trùng lặp vị trí lô trong danh sách chọn",
    "Duplicate lot/location position selected",
  ],
  POSITION_NOT_IN_SCOPE: [
    "Vị trí tồn kho không thuộc phạm vi nhà máy",
    "Position is outside facility scope",
  ],
  POSITION_NOT_ELIGIBLE: [
    "Vị trí tồn kho không đủ điều kiện sử dụng",
    "Position is not eligible",
  ],
  QUANTITY_INVALID: [
    "Khối lượng chọn không hợp lệ",
    "Invalid selected quantity",
  ],
  QUANTITY_WHOLE_KG_REQUIRED: [
    "Khối lượng phải là số nguyên kg",
    "Whole kilograms required",
  ],
  QUANTITY_EXCEEDS_AVAILABLE: [
    "Khối lượng vượt quá tồn kho khả dụng",
    "Quantity exceeds available stock",
  ],
  MASS_OVERFLOW: [
    "Tổng khối lượng vượt quá giới hạn hệ thống",
    "Total mass overflow",
  ],
  DIRECT_PRODUCT_MISMATCH: [
    "Sản phẩm của lô không khớp sản phẩm đích",
    "Lot product does not match target product",
  ],
  BLEND_INPUT_STAGE_INVALID: [
    "Công đoạn của lô đầu vào không hợp lệ để phối trộn",
    "Invalid product stage for blend input",
  ],
  TARGET_MASS_MISMATCH: [
    "Tổng khối lượng chọn chưa khớp mục tiêu",
    "Selected mass does not match target mass",
  ],
  BLEND_OUTPUT_MISMATCH: [
    "Sản phẩm đầu ra phối trộn không khớp",
    "Blend output product mismatch",
  ],
  TARGET_MASS_EXCEEDS_INPUT: [
    "Khối lượng đầu ra mục tiêu lớn hơn tổng đầu vào",
    "Target output mass exceeds input mass",
  ],
  COMPATIBILITY_POLICY_MISSING: [
    "Thiếu quy tắc tương thích phối trộn",
    "Missing blend compatibility policy",
  ],
  COMPATIBILITY_SET_MISMATCH: [
    "Tập sản phẩm đầu vào không khớp quy tắc tương thích",
    "Input products do not match compatibility rule",
  ],
  BLEND_COMPATIBILITY_UNAVAILABLE: [
    "Quy tắc tương thích phối trộn không khả dụng",
    "Blend compatibility rule unavailable",
  ],
  BLEND_OUTPUT_COMMODITY_MISMATCH: [
    "Hàng hóa đầu ra phối trộn không khớp đơn hàng",
    "Blend output commodity does not match order",
  ],
  EXPORT_CONTEXT_EMPTY: [
    "Ngữ cảnh đánh giá xuất khẩu trống",
    "Export assessment context is empty",
  ],
  DEMAND_CHANGED: [
    "Nhu cầu đơn hàng hoặc container đã thay đổi",
    "Order or container demand changed",
  ],
};

export const CONTAINER_READINESS_LABELS: Record<string, BilingualPair> = {
  ...BLEND_FINDING_LABELS,
  CONTAINER_CLOSED: ["Container đã đóng niêm.", "The container is closed."],
  CONTAINER_HOLD: ["Container đang có lệnh HOLD.", "The container is on HOLD."],
  LOT_RESTRICTED: ["Một lô hàng đang bị hạn chế sử dụng.", "A lot is restricted."],
  ACTIVE_APPROVAL_REQUIRED: [
    "Cần phương án được duyệt còn hiệu lực.",
    "An active approved plan is required.",
  ],
  EXACT_TARGET_NOT_LOADED: [
    "Khối lượng thực xếp chưa đủ mục tiêu.",
    "Actual loading has not reached the exact target.",
  ],
  TARGET_ALREADY_LOADED: [
    "Đã xếp đủ mục tiêu. Chuyển sang niêm phong.",
    "The target is loaded. Continue to closure.",
  ],
  SEAL_METADATA_MISSING: [
    "Cần số container và số seal trước khi đóng niêm.",
    "Container and seal numbers are required.",
  ],
  APPROVED_DEMAND_CHANGED: [
    "Nhu cầu đã đổi sau khi duyệt. Cần đánh giá lại.",
    "Demand changed after approval. Reassessment is required.",
  ],
  APPROVAL_EVIDENCE_CHANGED: [
    "Chứng cứ đã đổi sau khi duyệt. Cần đánh giá lại.",
    "Evidence changed after approval. Reassessment is required.",
  ],
  POSITION_OR_SOURCE_HANDOFF_REQUIRED: [
    "Cần bàn giao hàng về vị trí đủ điều kiện xếp.",
    "Stock must be handed off to a loading-ready position.",
  ],
  OUTPUT_REVIEW_REQUIRED: [
    "Cần duyệt đầu ra thực tế trước khi xếp.",
    "Actual output review is required before loading.",
  ],
  OUTPUT_REVIEW_REJECTED: [
    "Đánh giá đầu ra đã bị từ chối.",
    "Output review was rejected.",
  ],
  BLEND_OUTPUT_HANDOFF_REQUIRED: [
    "Cần thực hiện phối trộn và bàn giao đầu ra đã duyệt trước khi xếp.",
    "Produce the approved blend and hand off its reviewed output before loading.",
  ],
  APPROVED_PRODUCTION_PENDING: [
    "Đang chờ vận hành ghi nhận mẻ sản xuất đã yêu cầu.",
    "The requested production batch is awaiting the operator.",
  ],
  RESIDUE_EVALUATE_PERMISSION_REQUIRED: [
    "Tài khoản cần quyền đánh giá dư lượng để ghi nhận.",
    "Residue evaluation permission is required.",
  ],
  CLOSE_SCOPE_REVIEW_REQUIRED: [
    "Cần duyệt phạm vi đóng niêm container.",
    "Container close scope review is required.",
  ],
  NO_ACTUAL_LOADING: [
    "Chưa có lần xếp hàng thực tế nào được ghi nhận.",
    "No actual loading has been recorded.",
  ],
  RESIDUE_ASSESSMENT_FAILED: [
    "Đánh giá dư lượng không đạt tiêu chuẩn.",
    "Residue assessment failed.",
  ],
  RESIDUE_PROFILE_MISSING: [
    "Thiếu hồ sơ dư lượng áp dụng.",
    "Applicable residue profile is missing.",
  ],
  RESIDUE_LIMIT_EXCEEDED: [
    "Nồng độ dư lượng ước tính vượt ngưỡng cho phép.",
    "Estimated residue exceeds the permitted limit.",
  ],
  RESIDUE_INCOMPLETE: [
    "Chưa đủ dữ liệu đánh giá dư lượng.",
    "Residue evidence is incomplete.",
  ],
  REVIEW_SCOPE_EMPTY: [
    "Không có phạm vi tồn kho hoặc đầu ra nào để duyệt.",
    "No stock or output scope to review.",
  ],
  ACTUAL_OUTPUT_REQUIRED: [
    "Cần có đầu ra thực tế đã sản xuất để duyệt phạm vi.",
    "Actual produced output is required for scope review.",
  ],
};

export const EXTRA_CODE_LABELS: Record<string, BilingualPair> = {
  // Search & selection reasons
  CANDIDATE_LIMIT_EXCEEDED: [
    "Số lượng lô ứng viên vượt giới hạn tìm kiếm (tối đa 100)",
    "Candidate count exceeded search limit (max 100)",
  ],
  ITERATION_LIMIT_REACHED: [
    "Đã đạt giới hạn số vòng lặp tìm kiếm",
    "Search iteration limit reached",
  ],
  SEARCH_SPACE_EXHAUSTED: [
    "Đã duyệt hết các tổ hợp ứng viên khả dụng",
    "Checked all candidate combinations",
  ],
  WHOLE_KG_TARGET_REQUIRED: [
    "Khối lượng mục tiêu phải là số nguyên kg",
    "Whole kilogram target required",
  ],
  INSUFFICIENT_DIRECT_STOCK: [
    "Không đủ tồn kho đạt chuẩn xuất trực tiếp",
    "Insufficient eligible direct stock",
  ],
  INSUFFICIENT_COMPATIBLE_STOCK: [
    "Không đủ tồn kho đầu vào tương thích để phối trộn",
    "Insufficient compatible stock for blending",
  ],
  NO_COMPATIBLE_POLICY: [
    "Không có quy tắc phối trộn tương thích",
    "No compatible blend policy",
  ],
  TARGET_BELOW_INPUT_PRECISION: [
    "Khối lượng mục tiêu nhỏ hơn ngưỡng chia nhỏ đầu vào",
    "Target mass below minimum input precision",
  ],
  COMPATIBILITY_INPUT_MISSING: [
    "Thiếu ít nhất một nhóm nguyên liệu theo công thức phối trộn",
    "Missing required input product for compatibility rule",
  ],
  SOLVER_UNAVAILABLE: [
    "Bộ giải tối ưu tạm thời không khả dụng",
    "Optimization solver unavailable",
  ],

  // Candidate eligibility, restrictions & lineage
  NO_AVAILABLE_STOCK: ["Không còn tồn kho khả dụng", "No available stock"],
  HOLD: ["Đang bị tạm giữ (HOLD)", "On HOLD"],
  HOLD_ACTIVE: ["Đang có lệnh tạm giữ (HOLD)", "Active HOLD"],
  CORRECTION: ["Đang chờ hiệu chỉnh số liệu", "Under correction"],
  CORRECTION_BLOCKED: ["Bị chặn do đang hiệu chỉnh số liệu", "Blocked by correction"],
  RECEIVING_DISCREPANCY: ["Có chênh lệch khi tiếp nhận", "Receiving discrepancy"],
  RECEIVING_RESTRICTED: ["Bị hạn chế do sai lệch tiếp nhận", "Restricted by receiving discrepancy"],
  SUPERSEDED: ["Đã bị thay thế", "Superseded"],
  SUPERSEDED_LOT: ["Lô hàng đã bị thay thế", "Superseded lot"],
  LOCATION_INACTIVE: ["Vị trí kho không còn thuộc quyền sở hữu", "Location inactive or unowned"],
  POOL_GENERATION_CHANGED: ["Lô gộp ở vị trí đã chuyển thế hệ mới", "Pool generation changed"],
  COMMODITY_MAPPING_MISSING: ["Thiếu ánh xạ hàng hóa danh mục", "Missing catalog commodity mapping"],
  SOURCE_MAPPING_MISSING: ["Thiếu ánh xạ nguồn gốc thu mua", "Missing procurement source mapping"],
  POSITION_ATTRIBUTION_UNRESOLVED: [
    "Chưa phân định được tỷ lệ nguồn gốc tại vị trí",
    "Position source attribution unresolved",
  ],
  LINEAGE_INCOMPLETE: ["Chuỗi truy xuất nguồn gốc chưa đầy đủ", "Incomplete lineage"],
  PROCESSING_UNATTRIBUTED: ["Công đoạn chế biến chưa quy nguồn đầy đủ", "Unattributed processing step"],

  // Product compatibility & stock kinds
  DIRECT_MATCH: ["Đáp ứng trực tiếp", "Direct product match"],
  POSSIBLE_BLEND_INPUT: ["Có thể dùng làm nguyên liệu phối trộn", "Eligible blend input"],
  PRODUCT_MISMATCH: ["Khác loại sản phẩm yêu cầu", "Product mismatch"],
  BLEND_POLICY_MISSING: ["Chưa có quy tắc phối trộn cho loại này", "Blend policy missing"],
  NOT_EVALUATED: ["Chưa đánh giá", "Not evaluated"],
  CURRENT_POOL: ["Lô gộp hiện hành", "Current pool"],
  CUSTODY_DERIVED: ["Tạo từ chia tách / lưu ký", "Custody-derived lot"],
  ORDINARY: ["Lô thông thường", "Ordinary lot"],
  PROVEN: ["Đã chứng minh đầy đủ", "Proven"],
  UNRESOLVED: ["Chưa phân giải", "Unresolved"],

  // Operations, provenance & policy rules
  SOURCE: ["Lô nguồn thu mua", "Procurement source"],
  DRYING: ["Sấy lúa", "Drying"],
  MILLING: ["Xay xát", "Milling"],
  BLENDING: ["Phối trộn", "Blending"],
  BAGGING: ["Đóng bao", "Bagging"],
  TRANSFER: ["Điều chuyển kho", "Transfer"],
  DIRECT: ["Kết quả kiểm nghiệm trực tiếp", "Direct lab result"],
  SOURCE_GROUP: ["Nhóm nguồn được rà soát", "Reviewed source group"],
  REPORT_SELECTION: ["Chọn báo cáo kiểm nghiệm", "Report selection"],
  FLOW: ["Quy tắc lan truyền dư lượng", "Residue flow rule"],
  SYSTEM_DEFAULT: ["Mặc định hệ thống", "System default"],
  COMPANY_OVERRIDE: ["Ghi đè theo doanh nghiệp", "Company override"],
  AS_RECEIVED: ["Theo trạng thái nguyên trạng khi nhận", "As received"],
  MASS_WEIGHTED_MEAN: ["Trung bình gia quyền theo khối lượng", "Mass-weighted mean"],
  NUMERIC_ABSOLUTE_UNCERTAINTY: ["Sai số tuyệt đối", "Absolute uncertainty"],
  NUMERIC_RELATIVE_UNCERTAINTY: ["Sai số tương đối (%)", "Relative uncertainty (%)"],

  // Freshness reasons
  PREVIEW_INVALID: ["Ảnh chụp mô phỏng không hợp lệ", "Invalid preview snapshot"],
  PLANNING_INPUTS_CHANGED_OR_UNAVAILABLE: [
    "Tồn kho hoặc chính sách đầu vào đã thay đổi / không khả dụng",
    "Planning inputs changed or unavailable",
  ],
  PREVIEW_DEPENDENCIES_CHANGED: [
    "Chính sách MRL, chất lượng hoặc bằng chứng kiểm nghiệm đã thay đổi",
    "MRL policy, quality, or residue evidence changed",
  ],
  RESIDUE_REASSESSMENT_CHANGED: [
    "Kết quả tái đánh giá dư lượng nền đã thay đổi",
    "Background residue reassessment changed",
  ],
};

export const PRODUCT_IDENTITY_LABELS: Record<string, BilingualPair> = {
  RAW_PADDY: ["Lúa tươi", "Raw paddy"],
  DRIED_PADDY: ["Lúa khô", "Dried paddy"],
  HEAD_RICE: ["Gạo nguyên", "Head rice"],
  BROKEN_RICE: ["Gạo tấm", "Broken rice"],
  BLENDED_RICE: ["Gạo phối trộn", "Blended rice"],
  BAGGED_RICE: ["Gạo đóng bao", "Bagged rice"],
  BRAN: ["Cám gạo", "Rice bran"],
  RICE_BRAN: ["Cám gạo", "Rice bran"],
  HUSK: ["Trấu", "Rice husk"],
  RICE_HUSK: ["Trấu", "Rice husk"],
  RICE: ["Gạo", "Rice"],
  RICE_POLISHED: ["Gạo xát trắng", "Polished rice"],
  PADDY: ["Lúa", "Paddy"],
};

export const ASSESSMENT_STATUS_LABELS: Record<string, BilingualPair> = {
  PASS: ["Đạt", "Pass"],
  COMPLETE: ["Hoàn tất", "Complete"],
  FAIL: ["Không đạt", "Fail"],
  INCOMPLETE: ["Thiếu dữ liệu", "Incomplete"],
  UNRESOLVED: ["Chưa phân giải", "Unresolved"],
  WARN: ["Cảnh báo", "Warning"],
  BLOCKED: ["Bị chặn", "Blocked"],
  MASS_COVERED: ["Đủ khối lượng", "Mass covered"],
  SEARCH_EXHAUSTED: ["Không tìm thấy phương án đạt", "Search exhausted"],
  NOT_ASSESSED: ["Chưa đánh giá", "Not assessed"],
  VALID: ["Hợp lệ", "Valid"],
  INVALID: ["Không hợp lệ", "Invalid"],
  FOUND: ["Đã tìm thấy", "Found"],
  INPUT_BOUNDS_AVAILABLE: ["Đủ cận đầu vào", "Input bounds available"],
  BOUNDS_AVAILABLE: ["Đủ cận ước lượng", "Bounds available"],
};

export const SELECTION_MODE_LABELS: Record<string, BilingualPair> = {
  DIRECT_STOCK: ["Xuất trực tiếp từ tồn kho", "Direct stock allocation"],
  BLEND_INPUT_STOCK: ["Phối trộn từ các lô nguyên liệu", "Blend from input stock"],
};

export const VARIETY_STATUS_LABELS: Record<string, BilingualPair> = {
  SINGLE: ["Đơn giống", "Single variety"],
  MIXED: ["Hỗn hợp giống", "Mixed varieties"],
  UNKNOWN: ["Chưa rõ giống", "Unknown variety"],
};

export const RESERVATION_STATUS_LABELS: Record<string, BilingualPair> = {
  NOT_RESERVED: ["Chưa bảo lưu", "Not reserved"],
  HELD: ["Đang bảo lưu", "Held"],
  CONSUMED: ["Đã xuất dùng hết", "Consumed"],
  RELEASED: ["Đã giải phóng", "Released"],
  SETTLED: ["Đã tất toán", "Settled"],
};

export const PRODUCTION_STATE_LABELS: Record<string, BilingualPair> = {
  NOT_REQUESTED: ["Chưa yêu cầu sản xuất", "Not requested"],
  REQUESTED: ["Đã gửi yêu cầu sản xuất", "Requested"],
  DRAFT: ["Đang lập phiếu sản xuất", "Draft"],
  PRODUCED: ["Đã sản xuất, chờ duyệt đầu ra", "Produced, awaiting review"],
  APPROVED: ["Đã duyệt đầu ra", "Output approved"],
  REJECTED: ["Đã từ chối đầu ra", "Output rejected"],
  APPROVAL_CHANGED: ["Phương án duyệt đã thay đổi", "Approval changed"],
};

export const OPTIMIZATION_METHOD_LABELS: Record<string, BilingualPair> = {
  MILP: ["Tối ưu tuyến tính (MILP)", "MILP optimization"],
  GREEDY_FALLBACK: ["Tìm kiếm tuần tự dự phòng", "Greedy fallback"],
  MANUAL_ADJUSTMENT: ["Chỉnh tay phân bổ", "Manual adjustment"],
  RATIO_RECHECK: ["Kiểm tra lại tỷ lệ", "Ratio recheck"],
  RECHECK: ["Kiểm tra lại", "Recheck"],
};

export const OPTIMIZATION_OBJECTIVE_LABELS: Record<string, BilingualPair> = {
  MIN_LOCATIONS: ["Ít vị trí nhất", "Minimize locations"],
  MIN_LOTS: ["Ít lô nhất", "Minimize lots"],
  RETAIN_HEAD_RICE: ["Giữ lại gạo nguyên", "Retain head rice"],
  MAX_RESIDUE_HEADROOM: ["Tăng biên an toàn dư lượng", "Maximize residue headroom"],
  MIN_MOISTURE: ["Giảm độ ẩm", "Minimize moisture"],
};

export const PLAN_DRAFT_STATUS_LABELS: Record<string, BilingualPair> = {
  DRAFT: ["Bản nháp", "Draft"],
  CANCELLED: ["Đã hủy", "Cancelled"],
  PROPOSED: ["Đã gửi đề xuất", "Proposed"],
};

export const EXPORT_HISTORY_EVENT_LABELS: Record<string, BilingualPair> = {
  ORDER_CREATED: ["Tạo đơn hàng xuất khẩu", "Export order created"],
  ORDER_UPDATED: ["Cập nhật thông tin đơn hàng", "Export order updated"],
  ORDER_CANCELLED: ["Hủy đơn hàng xuất khẩu", "Export order cancelled"],
  ORDER_COMPLETED: ["Hoàn tất đơn hàng xuất khẩu", "Export order completed"],
  SPECIFICATION_VERSION_ADDED: [
    "Thêm phiên bản quy cách chất lượng",
    "Quality specification version added",
  ],
  CONTAINERS_ADDED: ["Phân bổ mục tiêu container", "Container targets allocated"],
  CONTAINER_UPDATED: ["Cập nhật mục tiêu container", "Container target updated"],
  CONTAINER_CANCELLED: ["Hủy mục tiêu container", "Container target cancelled"],
  BLEND_PLAN_DRAFT_CREATED: [
    "Tạo bản nháp phương án phối trộn",
    "Blend plan draft created",
  ],
  BLEND_PLAN_DRAFT_CANCELLED: [
    "Hủy bản nháp phương án phối trộn",
    "Blend plan draft cancelled",
  ],
  BLEND_PLAN_PROPOSED: [
    "Gửi đề xuất phương án phối trộn",
    "Blend plan proposal submitted",
  ],
  BLEND_PLAN_APPROVED: [
    "Phê duyệt phương án phối trộn",
    "Blend plan approved",
  ],
  BLEND_PLAN_REJECTED: [
    "Từ chối đề xuất phương án phối trộn",
    "Blend plan proposal rejected",
  ],
  BLEND_PLAN_REVOKED: [
    "Thu hồi phê duyệt phương án phối trộn",
    "Blend plan approval revoked",
  ],
  BLEND_PLAN_EXECUTION_STARTED: [
    "Bắt đầu thực thi phương án phối trộn",
    "Blend plan execution started",
  ],
  DRAFT_CREATED: [
    "Tạo bản nháp phương án phối trộn",
    "Blend plan draft created",
  ],
  DRAFT_CANCELLED: [
    "Hủy bản nháp phương án phối trộn",
    "Blend plan draft cancelled",
  ],
  PLAN_PROPOSED: [
    "Gửi đề xuất phương án phối trộn",
    "Blend plan proposal submitted",
  ],
  PLAN_APPROVED: ["Phê duyệt phương án phối trộn", "Blend plan approved"],
  PLAN_REJECTED: [
    "Từ chối đề xuất phương án phối trộn",
    "Blend plan proposal rejected",
  ],
  PLAN_REVOKED: [
    "Thu hồi phê duyệt phương án phối trộn",
    "Blend plan approval revoked",
  ],
  PLAN_EXECUTION_STARTED: [
    "Bắt đầu thực thi phương án phối trộn",
    "Blend plan execution started",
  ],
  METADATA: [
    "Cập nhật số container và số niêm phong (seal)",
    "Updated container and seal numbers",
  ],
  HOLD: ["Đặt lệnh tạm giữ (HOLD) container", "Placed container HOLD"],
  HOLD_RESPONSE: [
    "Ghi nhận phản hồi xử lý tạm giữ (HOLD)",
    "Recorded HOLD response",
  ],
  LOAD: ["Ghi nhận xếp hàng lên container", "Recorded container loading"],
  LOADING_DRAFT: [
    "Lưu bản nháp xếp hàng container",
    "Saved container loading draft",
  ],
  CLOSE: [
    "Đóng niêm phong container và phát hành hồ sơ",
    "Closed container and issued dossier",
  ],
  REVIEW: [
    "Duyệt phạm vi thực thi container",
    "Reviewed container execution scope",
  ],
  INVALIDATE: [
    "Vô hiệu hóa phê duyệt chưa hoàn tất do dữ liệu thay đổi",
    "Invalidated unfinished approval due to changed evidence",
  ],
  HANDOFF_DRAFT: ["Tạo phiếu bàn giao nội bộ", "Created stock handoff draft"],
  HANDOFF_APPROVE: [
    "Phê duyệt phiếu bàn giao nội bộ",
    "Approved stock handoff",
  ],
  HANDOFF_COMMIT: [
    "Chốt thực hiện bàn giao nội bộ",
    "Committed stock handoff",
  ],
  DOCUMENT: ["Đính kèm chứng từ xuất khẩu", "Attached export document"],
  SUPPLEMENT: [
    "Bổ sung chứng cứ sau đóng niêm",
    "Added post-closure supplement",
  ],
  NOTICE_READ: [
    "Đánh dấu đã đọc thông báo container",
    "Marked container notice as read",
  ],
};

function humanizeUpperCode(code: string): string {
  const words = code
    .trim()
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .toLowerCase();
  if (!words) return "—";
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Normalize order, blend plan, and container history event codes into readable text. */
export function exportHistoryEventLabel(
  code: string | null | undefined,
  text: WorkflowTextFn,
): string {
  if (!code || !code.trim()) return "—";
  const normalized = code.trim().toUpperCase().replace(/-/g, "_");
  const entry = EXPORT_HISTORY_EVENT_LABELS[normalized];
  return entry ? text(entry[0], entry[1]) : humanizeUpperCode(code);
}

function formatSnapshotMass(
  value: unknown,
  unit: unknown,
): string | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const clean = trimDecimalText(value);
  if (clean === "—" || clean === "") return null;
  const unitText =
    typeof unit === "string" && unit.trim() !== ""
      ? unit.trim().toUpperCase() === "KG"
        ? "kg"
        : unit.trim()
      : "kg";
  return `${clean} ${unitText}`;
}

/** Extract concise, UUID-free context from an export order history snapshot JSON. */
export function formatExportOrderEventDetail(
  action: string,
  snapshot: string | null | undefined,
  text: WorkflowTextFn,
): string | null {
  if (!snapshot || !snapshot.trim()) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(snapshot);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const record = parsed as Record<string, unknown>;
  const parts: string[] = [];

  if (
    (typeof record.versionNo === "number" ||
      typeof record.versionNo === "string") &&
    String(record.versionNo).trim() !== ""
  ) {
    const version = String(record.versionNo).trim();
    parts.push(text(`Phiên bản v${version}`, `Version v${version}`));
  }

  if (Array.isArray(record.containers) && record.containers.length > 0) {
    const count = record.containers.length;
    parts.push(
      text(
        `${count} container`,
        count === 1 ? "1 container" : `${count} containers`,
      ),
    );
    if (count === 1 && record.containers[0] && typeof record.containers[0] === "object") {
      const first = record.containers[0] as Record<string, unknown>;
      const mass = formatSnapshotMass(first.targetMass, first.unit);
      if (mass) parts.push(mass);
    }
  } else {
    const mass = formatSnapshotMass(record.targetMass, record.unit);
    if (mass) parts.push(mass);
  }

  const normalizedAction = action.trim().toUpperCase().replace(/-/g, "_");
  if (
    normalizedAction === "ORDER_CREATED" ||
    normalizedAction === "ORDER_UPDATED"
  ) {
    const ref =
      typeof record.orderCode === "string" && record.orderCode.trim()
        ? record.orderCode.trim()
        : typeof record.referenceCode === "string" && record.referenceCode.trim()
          ? record.referenceCode.trim()
          : null;
    if (ref) parts.push(ref);
  }

  return parts.length > 0 ? parts.join(" · ") : null;
}

/** Localize fallback actor names returned by history endpoints. */
export function formatExportEventActor(
  actorName: string | null | undefined,
  text: WorkflowTextFn,
): string {
  if (
    !actorName ||
    actorName.trim() === "" ||
    actorName.trim().toLowerCase() === "unknown user"
  ) {
    return text("Người dùng hệ thống", "System user");
  }
  return actorName;
}

function lookupLabel(
  map: Record<string, BilingualPair>,
  code: string | null | undefined,
  text: WorkflowTextFn,
): string {
  if (!code) return "—";
  const entry = map[code];
  return entry ? text(entry[0], entry[1]) : code;
}

export function blendCodeLabel(
  code: string | null | undefined,
  text: WorkflowTextFn,
): string {
  if (!code) return "—";
  const entry =
    BLEND_FINDING_LABELS[code] ??
    CONTAINER_READINESS_LABELS[code] ??
    EXTRA_CODE_LABELS[code] ??
    PRODUCT_IDENTITY_LABELS[code] ??
    ASSESSMENT_STATUS_LABELS[code] ??
    SELECTION_MODE_LABELS[code] ??
    VARIETY_STATUS_LABELS[code] ??
    RESERVATION_STATUS_LABELS[code] ??
    PRODUCTION_STATE_LABELS[code] ??
    OPTIMIZATION_METHOD_LABELS[code] ??
    OPTIMIZATION_OBJECTIVE_LABELS[code] ??
    PLAN_DRAFT_STATUS_LABELS[code];
  return entry ? text(entry[0], entry[1]) : code;
}

export function containerReadinessLabel(
  code: string | null | undefined,
  text: WorkflowTextFn,
): string {
  if (!code) return "—";
  const entry =
    CONTAINER_READINESS_LABELS[code] ??
    BLEND_FINDING_LABELS[code] ??
    EXTRA_CODE_LABELS[code];
  return entry ? text(entry[0], entry[1]) : code;
}

export function productIdentityLabel(
  code: string | null | undefined,
  text: WorkflowTextFn,
): string {
  return lookupLabel(PRODUCT_IDENTITY_LABELS, code, text);
}

export function assessmentStatusLabel(
  status: string | null | undefined,
  text: WorkflowTextFn,
): string {
  return lookupLabel(ASSESSMENT_STATUS_LABELS, status, text);
}

export function outcomeLabel(
  outcome: string | null | undefined,
  text: WorkflowTextFn,
): string {
  return lookupLabel(ASSESSMENT_STATUS_LABELS, outcome, text);
}

export function selectionModeLabel(
  mode: string | null | undefined,
  text: WorkflowTextFn,
): string {
  return lookupLabel(SELECTION_MODE_LABELS, mode, text);
}

export function varietyStatusLabel(
  status: string | null | undefined,
  text: WorkflowTextFn,
): string {
  return lookupLabel(VARIETY_STATUS_LABELS, status, text);
}

export function reservationStatusLabel(
  status: string | null | undefined,
  text: WorkflowTextFn,
): string {
  return lookupLabel(RESERVATION_STATUS_LABELS, status, text);
}

export function productionStateLabel(
  state: string | null | undefined,
  text: WorkflowTextFn,
): string {
  return lookupLabel(PRODUCTION_STATE_LABELS, state, text);
}

export function optimizationMethodLabel(
  method: string | null | undefined,
  text: WorkflowTextFn,
): string {
  return lookupLabel(OPTIMIZATION_METHOD_LABELS, method, text);
}

export function optimizationObjectiveLabel(
  objective: string | null | undefined,
  text: WorkflowTextFn,
): string {
  return lookupLabel(OPTIMIZATION_OBJECTIVE_LABELS, objective, text);
}

export function planDraftStatusLabel(
  status: string | null | undefined,
  text: WorkflowTextFn,
): string {
  return lookupLabel(PLAN_DRAFT_STATUS_LABELS, status, text);
}

export function freshnessReasonLabel(
  reason: string | null | undefined,
  text: WorkflowTextFn,
): string {
  if (!reason) return "—";
  const entry =
    EXTRA_CODE_LABELS[reason] ??
    BLEND_FINDING_LABELS[reason] ??
    CONTAINER_READINESS_LABELS[reason];
  return entry ? text(entry[0], entry[1]) : reason;
}

export function blendFindingHint(
  code: string,
  status: string | null | undefined,
  text: WorkflowTextFn,
): string | null {
  if (status === "PASS" || status === "COMPLETE") return null;
  switch (code) {
    case "ASSESSMENT_POLICY_MISSING":
    case "ASSESSMENT_POLICY_INVALID":
      return text(
        "Quản lý khách hàng cần công bố chính sách đánh giá xuất khẩu hợp lệ cho thị trường.",
        "Customer Manager: publish a valid market assessment policy.",
      );
    case "APPLICABLE_MRL_MISSING":
      return text(
        "Quản trị danh mục cần công bố phiên bản ngưỡng MRL áp dụng.",
        "MRL administrator: publish an applicable MRL version.",
      );
    case "QUANTITY_WHOLE_KG_REQUIRED":
      return text(
        "Sử dụng số nguyên kg và tính toán lại phương án.",
        "Use whole kilograms and calculate a new plan.",
      );
    case "OUTPUT_YIELD_POLICY_MISSING":
    case "OUTPUT_YIELD_POLICY_INVALID":
      return text(
        "Quản lý nhà máy cần công bố quy tắc hiệu suất chế biến hợp lệ.",
        "Mill Manager: publish a valid facility yield rule.",
      );
    case "QUALITY_RULE_MISSING":
      return text(
        "Quản lý khách hàng cần bổ sung quy tắc tính chỉ tiêu chất lượng đã rà soát.",
        "Customer Manager: add a reviewed quality calculation rule.",
      );
    case "QUALITY_EVIDENCE_MISSING":
      return text(
        "Quản lý khách hàng cần xác nhận kết quả chất lượng lô hàng trên Sổ cái.",
        "Customer Manager: confirm finished-lot quality with Ledger evidence.",
      );
    case "QUALITY_SPECIFICATION_MISSING":
      return text(
        "Bổ sung yêu cầu chất lượng của khách hàng vào đơn hàng xuất khẩu.",
        "Add buyer quality requirements to the export order.",
      );
    case "SOURCE_LAB_SELECTION_MISSING":
      return text(
        "Quản lý khách hàng cần rà soát và chọn báo cáo kiểm nghiệm cho mọi lô nguồn và hoạt chất bắt buộc.",
        "Customer Manager: review and confirm a laboratory report selection for every contributing source and required substance.",
      );
    case "SOURCE_LAB_SELECTION_CONFLICT":
      return text(
        "Quản lý khách hàng cần xử lý các báo cáo kiểm nghiệm xung đột trước khi lập phương án.",
        "Customer Manager: review conflicting laboratory reports and confirm supersession before planning.",
      );
    case "SOURCE_LAB_REQUIRED":
      return text(
        "Quản lý khách hàng cần xác nhận kết quả phòng lab cho từng lô nguồn; không dùng cận nhóm nguồn thay thế.",
        "Customer Manager: confirm laboratory results for every contributing source and required substance.",
      );
    case "RESIDUE_COVERAGE_INCOMPLETE":
    case "RESIDUE_INPUT_EVIDENCE_MISSING":
    case "DIRECT_LOT_RESIDUE_INCOMPLETE":
      return text(
        "Kiểm tra lại chứng cứ dư lượng, quy tắc lan truyền và danh sách hoạt chất bắt buộc.",
        "Review residue evidence, interpretation rules, and required substances.",
      );
    case "OUTPUT_MASS":
      return text(
        "Kiểm tra khối lượng mục tiêu, tồn kho khả dụng và quy tắc hiệu suất.",
        "Check target mass, eligible stock, and the yield rule.",
      );
    case "RESIDUE_LIMIT":
    case "RESIDUE_INPUT_MRL_EXCEEDED":
    case "RESIDUE_INPUT_MRL_UNVERIFIED":
    case "QUALITY_LIMIT":
      return text(
        "Kiểm tra lại các lô đã chọn và ngưỡng yêu cầu; kết quả đánh giá không đạt giới hạn.",
        "Review the selected lots and requirements; the assessed result does not satisfy the limit.",
      );
    default:
      if (code.startsWith("VARIETY_")) {
        return text(
          "Chọn các lô có đúng giống lúa đã đăng ký; lô chưa rõ hoặc trộn giống không đạt yêu cầu đơn giống.",
          "Use lots with the required registered rice variety.",
        );
      }
      return text(
        "Kiểm tra lại lô nguồn, chính sách hoặc chứng cứ liên quan.",
        "Review the source stock, policy, or evidence for this check.",
      );
  }
}

export function isResidueFindingCode(code: string): boolean {
  return (
    code.startsWith("RESIDUE_") ||
    code.startsWith("SOURCE_LAB_") ||
    code === "MRL"
  );
}

export function isQualityFindingCode(code: string): boolean {
  return code.startsWith("QUALITY_") || code === "QUALITY";
}

export function formatCatalogDisplay(
  name?: string | null,
  code?: string | null,
  fallback?: string | null,
): string {
  const cleanName = name?.trim();
  const cleanCode = code?.trim();
  if (cleanName && cleanCode && cleanName !== cleanCode) {
    return `${cleanName} (${cleanCode})`;
  }
  if (cleanName) return cleanName;
  if (cleanCode) return cleanCode;
  return fallback ?? "—";
}

function resolveLookupEntry(
  record: NamedCatalogEntry | string | undefined,
): NamedCatalogEntry | null {
  if (!record) return null;
  if (typeof record === "string") return { name: record };
  return record;
}

export function resolveFindingEntityLabel(
  finding: BlendFindingLike,
  lookups?: BlendFindingLookups,
): string | null {
  const refId =
    finding.reference ?? finding.substanceId ?? finding.attributeId ?? null;

  if (isResidueFindingCode(finding.code)) {
    const lookedUp = refId
      ? resolveLookupEntry(lookups?.substances?.[refId])
      : null;
    const name = finding.substanceName ?? lookedUp?.name ?? null;
    const code = finding.substanceCode ?? lookedUp?.code ?? null;
    if (name || code) return formatCatalogDisplay(name, code, refId);
    return null;
  }

  if (isQualityFindingCode(finding.code)) {
    const lookedUp = refId
      ? resolveLookupEntry(lookups?.attributes?.[refId])
      : null;
    const name = finding.attributeName ?? lookedUp?.name ?? null;
    const code = finding.attributeCode ?? lookedUp?.code ?? null;
    if (name || code) return formatCatalogDisplay(name, code, refId);
    return null;
  }

  return null;
}

export function formatFindingTitle(
  finding: BlendFindingLike,
  text: WorkflowTextFn,
  lookups?: BlendFindingLookups,
): string {
  const base = blendCodeLabel(finding.code, text);
  const entity = resolveFindingEntityLabel(finding, lookups);
  return entity ? `${base} · ${entity}` : base;
}

export function trimDecimalText(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  const raw = String(value).trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(raw)) return raw;
  return raw.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
}

export function formatFindingActual(
  actual: string | number | null | undefined,
): string {
  if (actual === null || actual === undefined || actual === "") return "—";
  const raw = String(actual).trim();
  if (raw.includes("..")) {
    const [low, high] = raw.split("..");
    return `${trimDecimalText(low)} – ${trimDecimalText(high)}`;
  }
  return trimDecimalText(raw);
}

export function formatFindingLimit(
  code: string,
  limit: string | number | null | undefined,
): string {
  if (limit === null || limit === undefined || limit === "") return "—";
  const raw = String(limit).trim();
  if (raw.includes("..")) {
    const [minRaw, maxRaw] = raw.split("..");
    const min = minRaw === "-" || minRaw === "" ? null : trimDecimalText(minRaw);
    const max = maxRaw === "-" || maxRaw === "" ? null : trimDecimalText(maxRaw);
    if (min === null && max === null) return "—";
    if (min === null) return `≤ ${max}`;
    if (max === null) return `≥ ${min}`;
    return `${min} – ${max}`;
  }
  const clean = trimDecimalText(raw);
  if (
    code === "RESIDUE_LIMIT" ||
    code === "RESIDUE_INPUT_MRL_EXCEEDED" ||
    code === "RESIDUE_INPUT_MRL_UNVERIFIED"
  ) {
    return `≤ ${clean}`;
  }
  if (code === "OUTPUT_MASS") {
    return `≥ ${clean}`;
  }
  return clean;
}

export function formatResidueBound(
  lower: string | number | null | undefined,
  upper: string | number | null | undefined,
  unit?: string | null,
): string {
  const unitSuffix = unit ? ` ${unit}` : "";
  const hasLower = lower !== null && lower !== undefined && lower !== "";
  const hasUpper = upper !== null && upper !== undefined && upper !== "";
  if (!hasLower && !hasUpper) return "—";
  if (!hasLower && hasUpper) return `≤ ${trimDecimalText(upper)}${unitSuffix}`;
  if (hasLower && !hasUpper) return `≥ ${trimDecimalText(lower)}${unitSuffix}`;
  const cleanLower = trimDecimalText(lower);
  const cleanUpper = trimDecimalText(upper);
  if (cleanLower === cleanUpper) return `${cleanUpper}${unitSuffix}`;
  return `${cleanLower} – ${cleanUpper}${unitSuffix}`;
}

export function findingBadgeStatus(status: string | null | undefined): StatusType {
  if (status === "PASS" || status === "COMPLETE") return "COMPLIANT";
  if (status === "FAIL") return "REJECTED";
  if (status === "INCOMPLETE" || status === "UNRESOLVED" || status === "WARN")
    return "STALE";
  return "PENDING";
}
