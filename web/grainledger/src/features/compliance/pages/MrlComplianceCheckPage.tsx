import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuthStore } from "@/app/store/authStore";
import { LabReportEditor } from "../components/LabReportEditor";
import {
  DeleteLabReportDialog,
  LabReportConfirmation,
} from "../components/LabReportDraftActions";
import { compliancePaths, labResultPath } from "../paths";
import { fieldPaths, sourceLotPath } from "@/features/field/paths";
import { riskPaths } from "@/features/risk/paths";
import { labReportEndpoints, type LabReportResponse } from "@/api/compliance";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { Modal } from "@/shared/ui/Modal";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import {
  TestTube,
  ShieldCheck,
  WarningCircle,
  Clock,
  Plus,
  ArrowsClockwise,
  CheckCircle,
  X,
  MagnifyingGlass,
  Calendar,
  Eye,
  Buildings,
  Tag,
  DownloadSimple,
  SquaresFour,
  Table as TableIcon,
  Check,
  FileText,
  PencilSimple,
  Trash,
} from "@phosphor-icons/react";

export type LabReportItem = LabReportResponse;

function isConfirmed(report: LabReportItem): boolean {
  return report.confirmedAt != null || report.status === "CONFIRMED";
}

function isCompliantStatus(statusStr?: string | null): boolean {
  return ["COMPLIANT", "PASS", "CONFORMING", "WITHIN_ASSESSED_LIMITS"].includes(
    statusStr?.toUpperCase() || "",
  );
}

function isNonCompliantStatus(statusStr?: string | null): boolean {
  return ["NON_COMPLIANT", "FAIL", "REJECTED", "EXCEEDS_LIMIT"].includes(
    statusStr?.toUpperCase() || "",
  );
}

function parseReports(value: unknown): {
  items: LabReportItem[];
  hasMore: boolean;
} {
  if (Array.isArray(value)) {
    return { items: value as LabReportItem[], hasMore: false };
  }
  if (
    value &&
    typeof value === "object" &&
    "items" in value &&
    Array.isArray((value as { items: unknown }).items)
  ) {
    const response = value as { items: LabReportItem[]; hasMore?: boolean };
    return { items: response.items, hasMore: Boolean(response.hasMore) };
  }
  return { items: [], hasMore: false };
}

export const MrlComplianceCheckPage: React.FC = () => {
  const { id } = useParams<{ id?: string }>();
  const { t } = useTranslation();
  const text = useWorkflowText();
  const navigate = useNavigate();
  const canWrite = useAuthStore(
    (state) => state.user?.permissions.includes("lab.write") ?? false,
  );
  const canReadFarms = useAuthStore(
    (state) =>
      state.user?.permissions.some(
        (p) => p === "farms.read" || p === "farms.write",
      ) ?? false,
  );
  const canReadStock = useAuthStore(
    (state) =>
      state.user?.permissions.some(
        (p) =>
          p === "lots.read.tenant" ||
          p === "lots.read.all" ||
          p === "lots.read.facility",
      ) ?? false,
  );
  const canSelectEvidence = useAuthStore(
    (state) =>
      state.user?.permissions.includes("residue.evidence.manage") ?? false,
  );
  const canTrace = useAuthStore(
    (state) =>
      state.user?.permissions.some(
        (p) => p === "trace.read.tenant" || p === "trace.read.all",
      ) ?? false,
  );

  const [reports, setReports] = useState<LabReportItem[]>([]);
  const [selectedReport, setSelectedReport] = useState<LabReportItem | null>(
    null,
  );
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);

  // View mode: Cards vs Table
  const [viewMode, setViewMode] = useState<"CARDS" | "TABLE">("CARDS");

  // Search & Filter
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [assessmentFilter, setAssessmentFilter] = useState<string>("ALL");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim().toLowerCase());
    }, 350);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const [editor, setEditor] = useState<{ report: LabReportItem | null } | null>(
    null,
  );
  const [deleting, setDeleting] = useState<LabReportItem | null>(null);

  // Fetch reports
  useEffect(() => {
    let active = true;
    const request = id
      ? labReportEndpoints.getLabReport(id)
      : labReportEndpoints.getLabReports({ page, pageSize: 20 });

    request
      .then((response) => {
        if (!active) return;
        if (id) {
          const report = response as LabReportItem;
          setReports(report ? [report] : []);
          setSelectedReport(report || null);
          setHasMore(false);
        } else {
          const parsed = parseReports(response);
          setReports(parsed.items);
          setHasMore(parsed.hasMore);
        }
        setError(null);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(
          cause instanceof Error
            ? cause.message
            : t(
                "compliance.mrl.errorLoad",
                "Không thể tải báo cáo kiểm nghiệm.",
              ),
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, page, reloadCount, t]);

  const handleRefresh = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadCount((c) => c + 1);
  }, []);

  // KPI counts
  const kpiTotal = reports.length;
  const kpiCompliant = reports.filter((r) =>
    isCompliantStatus(r.assessmentStatus),
  ).length;
  const kpiNonCompliant = reports.filter((r) =>
    isNonCompliantStatus(r.assessmentStatus),
  ).length;
  const kpiPending = reports.filter(
    (r) =>
      !isConfirmed(r) &&
      !isCompliantStatus(r.assessmentStatus) &&
      !isNonCompliantStatus(r.assessmentStatus),
  ).length;

  // Filtered reports
  const filteredReports = useMemo(() => {
    return reports.filter((report) => {
      const matchSearch =
        !debouncedSearch ||
        report.reportNumber.toLowerCase().includes(debouncedSearch) ||
        report.laboratoryName.toLowerCase().includes(debouncedSearch) ||
        (report.statedStandard &&
          report.statedStandard.toLowerCase().includes(debouncedSearch)) ||
        (report.laboratoryConclusion &&
          report.laboratoryConclusion.toLowerCase().includes(debouncedSearch));

      const matchAssessment =
        assessmentFilter === "ALL" ||
        (assessmentFilter === "COMPLIANT" &&
          isCompliantStatus(report.assessmentStatus)) ||
        (assessmentFilter === "NON_COMPLIANT" &&
          isNonCompliantStatus(report.assessmentStatus)) ||
        (assessmentFilter === "PENDING" &&
          !isCompliantStatus(report.assessmentStatus) &&
          !isNonCompliantStatus(report.assessmentStatus));

      return matchSearch && matchAssessment;
    });
  }, [reports, debouncedSearch, assessmentFilter]);

  // Download Report Attachment File
  const handleDownloadFile = async (
    reportId: string,
    fileName?: string | null,
  ) => {
    try {
      const blob = await labReportEndpoints.getLabReportFile(reportId);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download =
        fileName || `Chung-thu-kiem-nghiem-${reportId.slice(0, 8)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải tệp đính kèm chứng thư kiểm nghiệm.",
      );
    }
  };

  const getStatusBadge = (
    statusStr?: string | null,
    scopeHint?: string | null,
  ) => {
    const upper = statusStr?.toUpperCase() || "";
    if (isCompliantStatus(upper)) {
      const baseLabel = t(
        "compliance.mrl.compliant",
        "ĐẠT MRL THEO PHẠM VI ĐÁNH GIÁ",
      );
      const trimmedScope = scopeHint?.trim();
      return (
        <StatusBadge
          status="COMPLIANT"
          label={trimmedScope ? `${baseLabel} (${trimmedScope})` : baseLabel}
        />
      );
    }
    if (isNonCompliantStatus(upper)) {
      return (
        <StatusBadge
          status="NON_COMPLIANT"
          label={t("compliance.mrl.nonCompliant", "VƯỢT NGƯỠNG MRL")}
        />
      );
    }
    if (["WARNING", "MARGIN_WARNING", "APPROACHING_LIMIT"].includes(upper)) {
      return (
        <StatusBadge
          status="PENDING"
          label={t(
            "compliance.mrl.warningMargin",
            "CẢNH BÁO - TIỆM CẬN BIÊN AN TOÀN",
          )}
        />
      );
    }
    if (["INCOMPLETE", "INSUFFICIENT_EVIDENCE"].includes(upper)) {
      return (
        <StatusBadge
          status="PENDING"
          label={t("compliance.mrl.insufficientEvidence", "CHƯA ĐỦ CĂN CỨ MRL")}
        />
      );
    }
    if (upper === "NO_MRL_IN_VN") {
      return (
        <StatusBadge
          status="PENDING"
          label={t("compliance.mrl.noVnMrl", "CHƯA CÓ NGƯỠNG MRL VN")}
        />
      );
    }
    return (
      <StatusBadge
        status="PENDING"
        label={t("compliance.mrl.notAssessed", "CHƯA ĐÁNH GIÁ MRL")}
      />
    );
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-tertiary/15 pb-4">
        <div>
          <span
            data-ui-detail="secondary"
            className="text-xs font-semibold uppercase tracking-wider text-accent-primary"
          >
            {t(
              "compliance.mrl.badge",
              "KẾT QUẢ PHÂN TÍCH & ĐỐI SOÁT DƯ LƯỢNG MRL",
            )}
          </span>
          <h2 className="text-2xl font-display font-bold text-ink-primary">
            {t("compliance.mrl.title", "Báo Cáo Kiểm Nghiệm (Lab Reports)")}
          </h2>
          <p
            data-ui-detail="secondary"
            className="text-xs text-ink-secondary mt-0.5"
          >
            {t(
              "compliance.mrl.subtitle",
              "Quản lý phiếu kết quả thử nghiệm từ SGS, Eurofins, Quatest; đối soát tự động dư lượng thuốc BVTV và kim loại nặng theo tiêu chuẩn xuất khẩu.",
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="p-2.5 rounded-full border border-ink-tertiary/20 bg-surface-base hover:bg-surface-raised text-ink-secondary hover:text-ink-primary transition-colors"
            title={t("common.reload", "Làm mới danh sách")}
          >
            <ArrowsClockwise
              size={16}
              className={loading ? "motion-safe:animate-spin" : undefined}
            />
          </button>
          {canWrite && (
            <button
              type="button"
              onClick={() => setEditor({ report: null })}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-accent-primary text-white font-semibold text-xs hover:bg-accent-primary-dim transition-all shadow-xs"
            >
              <Plus size={16} weight="bold" />
              <span>{t("compliance.mrl.newReport", "Nhập Báo Cáo Mới")}</span>
            </button>
          )}
        </div>
      </div>

      {/* Alerts */}
      {error && (
        <div className="p-3.5 rounded-lg bg-functional-rejected-bg border border-functional-rejected-border text-accent-danger text-xs flex items-center gap-2">
          <WarningCircle size={18} weight="fill" className="shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-lg bg-functional-balanced-bg border border-functional-balanced-border/40 text-accent-primary text-xs flex items-center gap-2">
          <CheckCircle size={18} weight="fill" className="shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-surface-base dark:bg-surface-raised border border-ink-tertiary/20 shadow-xs">
          <div className="flex items-center justify-between text-ink-secondary mb-1.5">
            <span className="text-xs font-medium">Tổng số báo cáo</span>
            <TestTube size={18} className="text-accent-primary" />
          </div>
          <div className="text-2xl font-bold font-display text-ink-primary">
            {kpiTotal}
          </div>
          <span className="text-[11px] text-ink-tertiary">
            Chứng thư từ các phòng kiểm nghiệm
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-surface-base dark:bg-surface-raised border border-ink-tertiary/20 shadow-xs">
          <div className="flex items-center justify-between text-ink-secondary mb-1.5">
            <span className="text-xs font-medium">Đạt chuẩn MRL</span>
            <ShieldCheck size={18} className="text-accent-primary" />
          </div>
          <div className="text-2xl font-bold font-display text-ink-primary">
            {kpiCompliant}
          </div>
          <span className="text-[11px] text-ink-tertiary">
            {text(
              "Trong giới hạn MRL theo thị trường và phạm vi đã đánh giá",
              "Within MRL limits for the assessed market and scope",
            )}
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-surface-base dark:bg-surface-raised border border-ink-tertiary/20 shadow-xs">
          <div className="flex items-center justify-between text-ink-secondary mb-1.5">
            <span className="text-xs font-medium">Cảnh báo / Vượt ngưỡng</span>
            <WarningCircle size={18} className="text-accent-danger" />
          </div>
          <div className="text-2xl font-bold font-display text-ink-primary">
            {kpiNonCompliant}
          </div>
          <span className="text-[11px] text-ink-tertiary">
            Cần kích hoạt lệnh HOLD cách ly lô
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-surface-base dark:bg-surface-raised border border-ink-tertiary/20 shadow-xs">
          <div className="flex items-center justify-between text-ink-secondary mb-1.5">
            <span className="text-xs font-medium">Chờ xác nhận</span>
            <Clock size={18} className="text-accent-warning" />
          </div>
          <div className="text-2xl font-bold font-display text-ink-primary">
            {kpiPending}
          </div>
          <span className="text-[11px] text-ink-tertiary">
            Cần cán bộ kiểm tra đối soát
          </span>
        </div>
      </div>

      {/* Filter and View Mode Bar */}
      <div className="p-4 rounded-2xl bg-surface-base dark:bg-surface-raised border border-ink-tertiary/20 shadow-xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
          <div className="md:col-span-2 relative">
            <MagnifyingGlass
              aria-hidden="true"
              className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-tertiary"
              size={16}
            />
            <input
              type="text"
              placeholder={t(
                "compliance.mrl.searchPlaceholder",
                "Tìm kiếm theo số báo cáo, đơn vị kiểm nghiệm, quy chuẩn...",
              )}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="min-w-0 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 pe-9 ps-10 text-xs text-ink-primary placeholder:text-ink-tertiary dark:bg-surface-raised"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-ink-tertiary hover:text-ink-primary transition-colors"
                aria-label={text("Xóa tìm kiếm", "Clear search")}
                title={text("Xóa tìm kiếm", "Clear search")}
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div>
            <select
              value={assessmentFilter}
              onChange={(e) => setAssessmentFilter(e.target.value)}
              className="min-w-0 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-3 py-2 font-semibold text-xs text-ink-primary dark:bg-surface-raised"
            >
              <option value="ALL">Tất cả kết quả đánh giá</option>
              <option value="COMPLIANT">Đạt chuẩn MRL ({kpiCompliant})</option>
              <option value="NON_COMPLIANT">
                Vượt ngưỡng MRL ({kpiNonCompliant})
              </option>
              <option value="PENDING">Chờ đối soát ({kpiPending})</option>
            </select>
          </div>

          <div className="flex items-center justify-end gap-1.5">
            <span className="text-xs text-ink-tertiary mr-1">Hiển thị:</span>
            <button
              type="button"
              onClick={() => setViewMode("CARDS")}
              className={`p-2 rounded-lg border text-xs transition-colors ${
                viewMode === "CARDS"
                  ? "bg-accent-primary text-white border-accent-primary"
                  : "bg-surface-base dark:bg-surface-overlay border-ink-tertiary/20 text-ink-secondary hover:text-ink-primary"
              }`}
              title="Xem dạng thẻ"
            >
              <SquaresFour size={16} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("TABLE")}
              className={`p-2 rounded-lg border text-xs transition-colors ${
                viewMode === "TABLE"
                  ? "bg-accent-primary text-white border-accent-primary"
                  : "bg-surface-base dark:bg-surface-overlay border-ink-tertiary/20 text-ink-secondary hover:text-ink-primary"
              }`}
              title="Xem dạng bảng"
            >
              <TableIcon size={16} />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-ink-secondary pt-1 border-t border-ink-tertiary/10">
          <span>
            {t("compliance.mrl.showing", "Hiển thị")}{" "}
            <strong className="text-ink-primary">
              {filteredReports.length}
            </strong>{" "}
            {t("compliance.mrl.ofTotal", "trên tổng số")}{" "}
            <strong className="text-ink-primary">{reports.length}</strong>{" "}
            {t("compliance.mrl.reportsCount", "báo cáo kiểm nghiệm")}
          </span>
          <span className="font-mono text-xs text-accent-primary font-bold">
            {t("compliance.mrl.loqStandard", "Chuẩn định lượng LOQ / LOD")}
          </span>
        </div>
      </div>

      {/* Reports Display: Cards or Table */}
      {loading ? (
        <div className="py-20 flex justify-center">
          <GrainLoader label="Đang tải chứng thư và dữ liệu kiểm nghiệm..." />
        </div>
      ) : filteredReports.length === 0 ? (
        <div className="py-16 text-center border-2 border-dashed border-ink-tertiary/15 rounded-2xl bg-surface-base dark:bg-surface-raised space-y-2">
          <TestTube
            size={40}
            className="mx-auto text-ink-tertiary opacity-60"
          />
          <p className="text-sm font-semibold text-ink-primary">
            Chưa có báo cáo kiểm nghiệm nào phù hợp
          </p>
          <p className="text-xs text-ink-secondary max-w-sm mx-auto">
            Bấm &ldquo;Nhập Báo Cáo Mới&rdquo; để ghi nhận chứng thư kiểm định
            từ các phòng thí nghiệm quốc tế.
          </p>
        </div>
      ) : viewMode === "CARDS" ? (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredReports.map((report) => (
            <article
              key={report.id}
              className="rounded-2xl border border-ink-tertiary/20 bg-surface-base dark:bg-surface-raised p-5 hover:border-accent-primary/40 transition-all shadow-xs space-y-3.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-ink-primary text-base">
                      {report.reportNumber}
                    </span>
                    {isConfirmed(report) && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent-primary bg-functional-balanced-bg px-2 py-0.5 rounded-full">
                        <Check size={12} weight="bold" />
                        <span>Đã xác nhận</span>
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-ink-secondary mt-1">
                    <Buildings size={14} className="text-accent-primary" />
                    <span className="font-medium">{report.laboratoryName}</span>
                  </div>
                </div>
                <div>{getStatusBadge(report.assessmentStatus)}</div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs py-2 border-y border-ink-tertiary/10">
                <div>
                  <span className="text-ink-tertiary block text-[11px]">
                    Ngày phát hành:
                  </span>
                  <div className="flex items-center gap-1 text-ink-primary font-medium mt-0.5">
                    <Calendar size={13} className="text-ink-tertiary" />
                    <span>{report.issuedOn}</span>
                  </div>
                </div>
                <div>
                  <span className="text-ink-tertiary block text-[11px]">
                    Tiêu chuẩn áp dụng:
                  </span>
                  <div className="flex items-center gap-1 text-ink-primary font-medium mt-0.5 truncate">
                    <Tag size={13} className="text-ink-tertiary shrink-0" />
                    <span className="truncate">
                      {report.statedStandard?.trim() ||
                        t(
                          "compliance.mrl.noStatedStandard",
                          "Chưa nêu tiêu chuẩn",
                        )}
                    </span>
                  </div>
                </div>
              </div>

              {report.laboratoryConclusion && (
                <div className="p-2.5 rounded-xl bg-surface-raised dark:bg-surface-overlay text-xs text-ink-secondary flex items-start gap-2">
                  <FileText
                    size={15}
                    className="text-accent-primary shrink-0 mt-0.5"
                  />
                  <span className="line-clamp-2">
                    <strong>Kết luận phòng Lab:</strong>{" "}
                    {report.laboratoryConclusion}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-ink-tertiary">
                  Số bộ kết quả: <strong>{report.resultSets.length}</strong>
                </span>
                <div className="flex items-center gap-2">
                  {report.fileName && (
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadFile(report.id, report.fileName)
                      }
                      className="p-2 rounded-lg border border-ink-tertiary/20 text-ink-secondary hover:text-ink-primary hover:bg-surface-raised transition-colors"
                      title="Tải chứng thư gốc"
                    >
                      <DownloadSimple size={15} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedReport(report)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent-primary/10 hover:bg-accent-primary/20 text-accent-primary font-semibold text-xs transition-colors"
                  >
                    <Eye size={14} />
                    <span>Xem chi tiết & Đối soát</span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-ink-tertiary/20 bg-surface-base dark:bg-surface-raised overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-surface-raised dark:bg-surface-overlay border-b border-ink-tertiary/15 text-ink-secondary font-semibold uppercase tracking-wider text-xs">
                  <th className="py-3.5 px-4">Số báo cáo & Ngày cấp</th>
                  <th className="py-3.5 px-4">Phòng kiểm nghiệm</th>
                  <th className="py-3.5 px-4">Quy chuẩn đối chiếu</th>
                  <th className="py-3.5 px-4">Kết luận đánh giá</th>
                  <th className="py-3.5 px-4">Xác nhận doanh nghiệp</th>
                  <th className="py-3.5 px-4 text-left">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-tertiary/10">
                {filteredReports.map((report) => (
                  <tr
                    key={report.id}
                    className="hover:bg-surface-raised/60 dark:hover:bg-surface-overlay/40 transition-colors"
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-mono font-bold text-ink-primary text-xs">
                        {report.reportNumber}
                      </div>
                      <div className="flex items-center gap-1.5 text-ink-tertiary text-[11px] mt-0.5">
                        <Calendar size={13} />
                        <span>{report.issuedOn}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 text-ink-primary font-medium">
                        <Buildings size={14} className="text-accent-primary" />
                        <span>{report.laboratoryName}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-ink-secondary max-w-[200px] truncate">
                      {report.statedStandard?.trim() ||
                        t(
                          "compliance.mrl.noStatedStandard",
                          "Chưa nêu tiêu chuẩn",
                        )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {getStatusBadge(
                        report.assessmentStatus,
                        report.statedStandard,
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {isConfirmed(report) ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent-primary bg-functional-balanced-bg border border-accent-primary/20 px-2 py-0.5 rounded-full">
                          <Check size={12} weight="bold" />
                          <span>Đã đối chiếu</span>
                        </span>
                      ) : (
                        <span className="text-xs text-ink-tertiary">
                          Chưa xác nhận
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-left whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {report.fileName && (
                          <button
                            type="button"
                            onClick={() =>
                              handleDownloadFile(report.id, report.fileName)
                            }
                            className="p-1.5 rounded-lg border border-ink-tertiary/20 text-ink-secondary hover:text-ink-primary hover:bg-surface-raised transition-colors"
                            title="Tải chứng thư PDF"
                          >
                            <DownloadSimple size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedReport(report)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-ink-tertiary/20 bg-surface-base hover:bg-surface-raised text-ink-primary text-xs font-semibold transition-colors"
                        >
                          <Eye size={14} />
                          <span>Chi tiết</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pagination Bar */}
      {!id && (
        <div className="p-4 border-t border-ink-tertiary/15 flex items-center justify-between text-xs bg-surface-raised/40 rounded-2xl border">
          <span className="text-ink-secondary">
            {t("common.page", "Trang")}{" "}
            <strong className="text-ink-primary">{page}</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page === 1 || loading}
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              className="px-3 py-1.5 rounded-lg border border-ink-tertiary/20 bg-surface-base hover:bg-surface-raised text-ink-primary disabled:opacity-40 disabled:cursor-not-allowed transition-colors font-medium"
            >
              {t("common.prev", "Trang trước")}
            </button>
            <button
              type="button"
              disabled={!hasMore || loading}
              onClick={() => setPage((prev) => prev + 1)}
              className="px-3 py-1.5 rounded-lg border border-ink-tertiary/20 bg-surface-base hover:bg-surface-raised text-ink-primary disabled:opacity-40 disabled:cursor-not-allowed transition-colors font-medium"
            >
              {t("common.next", "Trang sau")}
            </button>
          </div>
        </div>
      )}

      {/* Modal: Chi tiết Báo Cáo Kiểm Nghiệm & Đối Soát MRL */}
      <Modal
        isOpen={Boolean(selectedReport) && !editor && !deleting}
        onClose={() => setSelectedReport(null)}
        ariaLabel="Chi tiết báo cáo kiểm nghiệm"
        className="w-[calc(100vw-2rem)] max-w-3xl rounded-2xl shadow-xl"
      >
        {selectedReport && (
          <div className="flex max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-ink-tertiary/20 bg-surface-base text-ink-primary dark:bg-surface-raised animate-ledger-in">
            <header className="flex items-center gap-3 border-b border-ink-tertiary/15 bg-surface-raised/60 px-5 py-4 dark:bg-surface-overlay/30">
              <span aria-hidden="true" className="record-icon-tile">
                <TestTube size={19} weight="duotone" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-lg font-bold text-ink-primary">
                  Báo cáo: {selectedReport.reportNumber}
                </h2>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Kết quả phân tích sắc ký & đối soát dư lượng MRL thị trường
                  đích
                </p>
              </div>
              <button
                type="button"
                aria-label={t("common.close", "Đóng")}
                onClick={() => setSelectedReport(null)}
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-ink-tertiary/20 bg-surface-base text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink-primary dark:bg-surface-raised"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </header>

            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
              {/* General Report Information */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-ink-tertiary/15 bg-surface-raised/60 p-4 text-xs sm:grid-cols-2 lg:grid-cols-4 dark:bg-surface-overlay/40">
                <div className="min-w-0">
                  <span className="block text-[11px] text-ink-tertiary">
                    Đơn vị thử nghiệm:
                  </span>
                  <span className="mt-0.5 block font-semibold text-ink-primary">
                    {selectedReport.laboratoryName}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="block text-[11px] text-ink-tertiary">
                    Ngày phát hành:
                  </span>
                  <span className="mt-0.5 block font-mono font-medium text-ink-primary">
                    {selectedReport.issuedOn}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="block text-[11px] text-ink-tertiary">
                    Đánh giá MRL:
                  </span>
                  <div className="mt-1 [&>span]:whitespace-nowrap">
                    {getStatusBadge(
                      selectedReport.assessmentStatus,
                      selectedReport.statedStandard,
                    )}
                  </div>
                </div>
                <div className="min-w-0">
                  <span className="block text-[11px] text-ink-tertiary">
                    Quy chuẩn đối chiếu:
                  </span>
                  <span className="mt-0.5 block font-medium text-ink-primary">
                    {selectedReport.statedStandard?.trim() ||
                      t(
                        "compliance.mrl.noStatedStandard",
                        "Chưa nêu tiêu chuẩn",
                      )}
                  </span>
                </div>
              </div>

              {/* Assessment Reasons / Conclusions */}
              {selectedReport.assessmentReasons &&
                selectedReport.assessmentReasons.length > 0 &&
                (() => {
                  const compliant = isCompliantStatus(
                    selectedReport.assessmentStatus,
                  );
                  const nonCompliant = isNonCompliantStatus(
                    selectedReport.assessmentStatus,
                  );
                  const toneBox = compliant
                    ? "bg-functional-balanced-bg/40 border-functional-balanced-border/40"
                    : nonCompliant
                      ? "bg-functional-rejected-bg/60 border-functional-rejected-border/40"
                      : "bg-functional-stale-bg/50 border-functional-stale-border/40";
                  const toneTitle = compliant
                    ? "text-accent-primary"
                    : nonCompliant
                      ? "text-accent-danger"
                      : "text-accent-warning";
                  return (
                    <div
                      className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${toneBox}`}
                    >
                      <span
                        className={`flex items-center gap-1.5 font-bold uppercase tracking-wider ${toneTitle}`}
                      >
                        <ShieldCheck size={16} aria-hidden="true" />
                        <span>Kết luận đánh giá từ hệ thống GrainLedger</span>
                      </span>
                      <ul className="list-inside list-disc space-y-1 text-ink-secondary">
                        {selectedReport.assessmentReasons.map((reason, idx) => (
                          <li
                            key={idx}
                            className="font-mono text-[11px] font-medium text-ink-primary"
                          >
                            {reason}
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })()}

              {/* Test Results Table */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-ink-primary uppercase tracking-wider flex items-center gap-1.5">
                    <TestTube size={16} className="text-accent-primary" />
                    <span>
                      Chỉ tiêu phân tích dư lượng hoạt chất (Test Results)
                    </span>
                  </h4>
                  {selectedReport.fileName && (
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadFile(
                          selectedReport.id,
                          selectedReport.fileName,
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs text-accent-primary hover:underline font-semibold"
                    >
                      <DownloadSimple size={14} />
                      <span>Tải chứng thư gốc ({selectedReport.fileName})</span>
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  {selectedReport.resultSets &&
                  selectedReport.resultSets.length > 0 ? (
                    selectedReport.resultSets.map((rs, rsIdx) => {
                      const sampleId =
                        rs.confirmedSampleId ?? rs.sampleId ?? "";
                      const sampleTargetPath = canReadFarms
                        ? `${fieldPaths.samples}?sampleId=${encodeURIComponent(sampleId)}`
                        : `${compliancePaths.samples}?sampleId=${encodeURIComponent(sampleId)}`;
                      const sourceLotTargetPath = sourceLotPath(
                        rs.sourceLotId ?? "",
                      );
                      return (
                        <div
                          key={rs.id || rsIdx}
                          className="rounded-xl border border-ink-tertiary/15 overflow-hidden bg-surface-base dark:bg-surface-raised"
                        >
                          <div className="p-3 bg-surface-raised/60 dark:bg-surface-overlay/40 border-b border-ink-tertiary/15 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <div className="space-y-1">
                              <div className="font-bold text-ink-primary">
                                Phần mẫu #{rsIdx + 1} ·{" "}
                                {rs.sectionReference || "Bảng phân tích chính"}
                              </div>
                              <div className="flex flex-wrap gap-2 text-ink-secondary">
                                <span>
                                  Mã mẫu in:{" "}
                                  <strong className="font-mono text-ink-primary">
                                    {rs.statedSampleCode?.trim() || "—"}
                                  </strong>
                                </span>
                                <span>·</span>
                                <span>
                                  Niêm chì:{" "}
                                  <strong className="font-mono text-ink-primary">
                                    {rs.statedSealCode?.trim() || "—"}
                                  </strong>
                                </span>
                                <span>·</span>
                                <span>
                                  Mã Lab:{" "}
                                  <strong className="font-mono text-ink-primary">
                                    {rs.laboratorySampleReference?.trim() ||
                                      "—"}
                                  </strong>
                                </span>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              {rs.confirmedSampleId ? (
                                <Link
                                  to={sampleTargetPath}
                                  onClick={() => setSelectedReport(null)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-accent-primary/30 bg-accent-primary/10 px-2.5 py-1 font-semibold text-accent-primary hover:bg-accent-primary/20"
                                >
                                  ✓ Mẫu xác nhận{" "}
                                  {rs.statedSampleCode?.trim() ||
                                    rs.confirmedSampleId.slice(0, 8)}{" "}
                                  ↗
                                </Link>
                              ) : (
                                <span className="rounded-full bg-functional-stale-bg px-2.5 py-0.5 font-semibold text-accent-warning">
                                  Chưa gán mẫu ·{" "}
                                  {rs.statedSampleCode?.trim() ||
                                    rs.sampleId ||
                                    "chưa ghi"}
                                </span>
                              )}
                              {rs.sourceLotId &&
                                (canReadFarms || canReadStock) && (
                                  <Link
                                    to={sourceLotTargetPath}
                                    onClick={() => setSelectedReport(null)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-ink-tertiary/20 bg-surface-base px-2.5 py-1 font-semibold text-ink-primary hover:bg-surface-raised"
                                  >
                                    Lô nguồn ↗
                                  </Link>
                                )}
                            </div>
                          </div>

                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs border-collapse">
                              <thead>
                                <tr className="bg-surface-raised dark:bg-surface-overlay border-b border-ink-tertiary/15 text-ink-secondary font-semibold uppercase text-[11px]">
                                  <th className="py-2.5 px-3">
                                    Hoạt chất / Chỉ tiêu
                                  </th>
                                  <th className="py-2.5 px-3">
                                    Nồng độ đo được
                                  </th>
                                  <th className="py-2.5 px-3">Giới hạn LOQ</th>
                                  <th className="py-2.5 px-3">
                                    Phương pháp thử
                                  </th>
                                  {canTrace && (
                                    <th className="py-2.5 px-3 text-left">
                                      Truy vết
                                    </th>
                                  )}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-ink-tertiary/10">
                                {(rs.results || []).map((res, resIdx) => (
                                  <tr
                                    key={`${rsIdx}-${resIdx}`}
                                    className="hover:bg-surface-raised/40 transition-colors"
                                  >
                                    <td className="py-2.5 px-3 font-semibold text-ink-primary">
                                      {res.testLabel || "Chưa có tên chỉ tiêu"}
                                    </td>
                                    <td className="py-2.5 px-3 font-mono font-bold text-accent-primary">
                                      {res.numericValue
                                        ? `${res.numericValue} ${res.unit ?? ""}`
                                        : res.originalResultText ||
                                          "Chưa có kết quả"}
                                    </td>
                                    <td className="py-2.5 px-3 font-mono text-ink-secondary">
                                      {res.loq ?? "Chưa có dữ liệu"}
                                    </td>
                                    <td className="py-2.5 px-3 text-ink-tertiary">
                                      {res.method || "Chưa có dữ liệu"}
                                    </td>
                                    {canTrace && (
                                      <td className="py-2.5 px-3 text-left whitespace-nowrap">
                                        {isConfirmed(selectedReport) &&
                                        rs.confirmedSampleId ? (
                                          <Link
                                            to={`${riskPaths.traceback}?reportId=${encodeURIComponent(selectedReport.id)}&resultId=${encodeURIComponent(res.id)}`}
                                            onClick={() =>
                                              setSelectedReport(null)
                                            }
                                            className="inline-flex items-center gap-1 rounded-lg border border-accent-primary/30 bg-accent-primary/10 px-2.5 py-1 text-[11px] font-semibold text-accent-primary hover:bg-accent-primary/20 transition-colors"
                                          >
                                            <span>Truy xuôi từ kết quả</span>
                                          </Link>
                                        ) : (
                                          <span className="text-ink-tertiary">
                                            —
                                          </span>
                                        )}
                                      </td>
                                    )}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="rounded-xl border border-ink-tertiary/15 py-4 px-3 text-ink-secondary">
                      Báo cáo chưa có bộ kết quả xét nghiệm.
                    </div>
                  )}
                </div>

                {selectedReport.replacementReportId && (
                  <div className="mt-3 p-3 rounded-xl border border-functional-hold-border bg-functional-hold-bg/50 text-xs flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-ink-primary">
                      Báo cáo thay thế cho chứng thư này:
                    </span>
                    <Link
                      to={labResultPath(selectedReport.replacementReportId)}
                      onClick={() => setSelectedReport(null)}
                      className="font-mono font-bold text-accent-primary underline"
                    >
                      {selectedReport.replacementReportId}
                    </Link>
                  </div>
                )}

                {selectedReport.residueBindings &&
                  selectedReport.residueBindings.length > 0 && (
                    <div className="mt-3 p-3.5 rounded-xl border border-ink-tertiary/15 bg-surface-raised/50 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-ink-primary">
                          Kết quả liên kết tự động lúc xác nhận chứng thư (lịch sử ·{" "}
                          {selectedReport.residueBindings.length})
                        </div>
                        {canSelectEvidence && (
                          <Link
                            to={
                              compliancePaths.residueEvidence +
                              "?report=" +
                              encodeURIComponent(selectedReport.id)
                            }
                            className="text-[11px] font-semibold text-accent-primary underline"
                          >
                            Kiểm tra trạng thái hiện tại
                          </Link>
                        )}
                      </div>
                      <p className="text-[11px] text-ink-secondary">
                        Đây là ảnh chụp kết quả liên kết ngay tại thời điểm xác nhận chứng thư. Nếu bạn đã rà soát ngoại lệ và công bố liên kết sau đó, hãy kiểm tra trạng thái hiện tại trong mục Chứng cứ dư lượng.
                      </p>
                      <ul className="space-y-1.5">
                        {selectedReport.residueBindings.map((binding) => (
                          <li
                            key={`${binding.resultId}-${binding.sourceId}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink-tertiary/15 bg-surface-base px-2.5 py-1.5"
                          >
                            <span className="font-mono text-[11px] text-ink-primary">
                              Result: {binding.resultId.slice(0, 8)}… · Source:{" "}
                              {binding.sourceId.slice(0, 8)}…
                            </span>
                            <StatusBadge
                              status={binding.published ? "ACTIVE" : "PENDING"}
                              size="sm"
                              label={
                                binding.published
                                  ? "Đã liên kết khi xác nhận"
                                  : `Chưa liên kết khi xác nhận (lịch sử): ${binding.reasons?.join(", ") || "Cần rà soát"}`
                              }
                            />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                {selectedReport.relatedReports &&
                  selectedReport.relatedReports.length > 0 && (
                    <div className="mt-3 p-3.5 rounded-xl border border-ink-tertiary/15 bg-surface-raised/50 space-y-1.5 text-xs">
                      <div className="font-bold text-ink-primary">
                        Báo cáo liên quan (
                        {selectedReport.relatedReports.length})
                      </div>
                      <ul className="space-y-1">
                        {selectedReport.relatedReports.map((rel) => (
                          <li
                            key={rel.id}
                            className="flex flex-wrap items-center gap-2"
                          >
                            <Link
                              to={labResultPath(rel.id)}
                              className="font-mono font-semibold text-accent-primary underline"
                            >
                              {rel.reportKind} · {rel.id}
                            </Link>
                            {rel.relationshipReason && (
                              <span className="text-ink-secondary">
                                — {rel.relationshipReason}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
              </div>

              {canWrite &&
                !isConfirmed(selectedReport) &&
                ["UNRESOLVED", "PENDING_REVIEW"].includes(
                  selectedReport.status,
                ) && (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditor({ report: selectedReport })}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-ink-tertiary/25 bg-surface-base px-3.5 text-xs font-semibold text-ink-primary transition-colors hover:bg-surface-raised dark:bg-surface-raised"
                      >
                        <PencilSimple size={14} aria-hidden="true" />
                        <span>{t("workflows.lab.edit")}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(selectedReport)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-accent-danger/30 bg-accent-danger/5 px-3.5 text-xs font-semibold text-accent-danger transition-colors hover:bg-accent-danger/10"
                      >
                        <Trash size={14} aria-hidden="true" />
                        <span>{t("workflows.lab.delete")}</span>
                      </button>
                    </div>
                    {!!selectedReport.resultSets.length && (
                      <LabReportConfirmation
                        key={selectedReport.id}
                        report={selectedReport}
                        onSaved={(report) => {
                          setSelectedReport(report);
                          setSuccessMsg(t("workflows.lab.confirmed"));
                          handleRefresh();
                        }}
                      />
                    )}
                  </>
                )}
              {canSelectEvidence && isConfirmed(selectedReport) && (
                <div>
                  <Link
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-accent-primary/30 bg-accent-primary/10 px-3.5 text-xs font-semibold text-accent-primary transition-colors hover:bg-accent-primary/20"
                    to={
                      compliancePaths.residueEvidence +
                      "?report=" +
                      encodeURIComponent(selectedReport.id)
                    }
                  >
                    <span>{t("workflows.residue.selection")}</span>
                  </Link>
                </div>
              )}
            </div>

            <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-ink-tertiary/15 bg-surface-raised/40 px-5 py-3.5 dark:bg-surface-overlay/20">
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-ink-tertiary/25 bg-surface-base px-4 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink-primary dark:bg-surface-raised"
              >
                {t("common.close", "Đóng")}
              </button>
            </footer>
          </div>
        )}
      </Modal>

      {editor && (
        <LabReportEditor
          key={editor.report?.id ?? "new"}
          report={editor.report}
          onClose={() => setEditor(null)}
          onSaved={(report) => {
            setEditor(null);
            setSelectedReport(report);
            setSuccessMsg(t("workflows.lab.savedDraft"));
            handleRefresh();
            if (id && id !== report.id)
              navigate(labResultPath(report.id), { replace: true });
          }}
        />
      )}
      {deleting && (
        <DeleteLabReportDialog
          report={deleting}
          onClose={() => setDeleting(null)}
          onSaved={() => {
            setDeleting(null);
            setSelectedReport(null);
            setSuccessMsg(t("workflows.lab.deleted"));
            handleRefresh();
            if (id) navigate(compliancePaths.results, { replace: true });
          }}
        />
      )}
    </div>
  );
};
