import { useState } from "react";
import { Receipt } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { farmerPortalEndpoints } from "@/api/farmerAccess";
import { useAuthStore } from "@/app/store/authStore";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { RecordPagination } from "@/shared/ui/RecordWorkspace";
import { StatusBadge, type StatusType } from "@/shared/ui/StatusBadge";
import { Feedback } from "@/shared/ui/Workflow";
import { text, type Locale } from "../model/dashboardConfig";
import { dashboardPanel as panel } from "../model/dashboardStyles";
import { SectionHeading } from "./DashboardWidgets";

const RECEIPT_PAGE_SIZE = 10;

function formatNumber(value: string | null | undefined, locale: Locale): string {
  if (!value) return "—";
  const [whole, fraction] = value.split(".");
  const sep = locale === "vi" ? "." : ",";
  const decSep = locale === "vi" ? "," : ".";
  const cleaned = fraction?.replace(/0+$/, "");
  const formattedWhole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return cleaned ? `${formattedWhole}${decSep}${cleaned}` : formattedWhole;
}

function receivingStatusMeta(
  status: string,
  locale: Locale,
): { badge: StatusType; label: string } {
  switch (status.toUpperCase()) {
    case "PENDING_ARRIVAL":
      return {
        badge: "IN_PROGRESS",
        label: text(["Chờ về nhà máy", "Pending arrival"], locale),
      };
    case "AWAITING_MANAGER_REVIEW":
      return {
        badge: "PENDING",
        label: text(["Chờ quản lý đối soát", "Awaiting review"], locale),
      };
    case "REMEASUREMENT_REQUESTED":
      return {
        badge: "STALE",
        label: text(["Yêu cầu cân lại", "Remeasurement requested"], locale),
      };
    case "BLOCKED_UNRESOLVED":
      return {
        badge: "HOLD",
        label: text(["Đang chặn nhập kho", "Blocked"], locale),
      };
    case "RECEIVED_MATCHED":
      return {
        badge: "BALANCED",
        label: text(["Đã nhận đúng khối lượng", "Received matched"], locale),
      };
    case "RECEIVED_WITHIN_TOLERANCE":
      return {
        badge: "BALANCED",
        label: text(["Đã nhận trong ngưỡng", "Within tolerance"], locale),
      };
    case "RECEIVED_SHORTAGE_APPROVED":
      return {
        badge: "BALANCED",
        label: text(["Đã duyệt nhập thiếu", "Shortage approved"], locale),
      };
    default:
      return {
        badge: status.toUpperCase().startsWith("RECEIVED_")
          ? "BALANCED"
          : "PENDING",
        label: status || "—",
      };
  }
}

export function FarmerReceiptsSection({ locale }: { locale: Locale }) {
  const userId = useAuthStore((s) => s.user?.id ?? "anon");
  const [page, setPage] = useState(1);

  const overview = useQuery({
    queryKey: ["dashboard", "farmer-receipts", userId, page],
    queryFn: () =>
      farmerPortalEndpoints.getOverview({
        page,
        pageSize: RECEIPT_PAGE_SIZE,
      }),
    staleTime: 30_000,
    retry: false,
  });

  const rows = (overview.data?.procurements ?? []).flatMap((receipt) =>
    receipt.lines.map((line) => ({ receipt, line })),
  );
  const summary = overview.data?.purchaseSummary;

  return (
    <section
      className={`${panel} min-w-0 overflow-hidden`}
      aria-label={text(
        ["Tất cả phiếu thu mua (PRC)", "All procurement receipts (PRC)"],
        locale,
      )}
    >
      <div className="space-y-2 p-5 sm:p-6">
        <SectionHeading
          title={text(
            ["Tất cả phiếu thu mua (PRC)", "All procurement receipts (PRC)"],
            locale,
          )}
          eyebrow={text(
            ["Lịch sử giao dịch nông hộ", "Farmer transaction history"],
            locale,
          )}
          action={
            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-raised px-3 py-1.5 text-xs font-semibold text-ink-secondary">
              <Receipt size={14} aria-hidden="true" />
              {overview.data?.totalCount ?? 0}{" "}
              {text(["phiếu", "receipt(s)"], locale)}
            </span>
          }
        />
        {summary && (
          <p className="text-xs leading-5 text-ink-secondary">
            {text(
              ["Tổng giá trị ghi nhận trên PRC:", "Recorded PRC purchase value:"],
              locale,
            )}{" "}
            <strong className="font-mono text-ink-primary">
              {summary.pricedLines > 0
                ? `${formatNumber(summary.recordedValue, locale)} ${summary.currency || "VND"}`
                : text(["Chưa ghi nhận đơn giá", "No price recorded"], locale)}
            </strong>{" "}
            · {summary.pricedLines}/{summary.totalLines}{" "}
            {text(["dòng đã có giá.", "lines priced."], locale)}{" "}
            <span className="text-ink-tertiary">
              {text(
                [
                  "Giá trị tính theo khối lượng PRC đã đăng ký, chưa phải chứng từ đã thanh toán.",
                  "Calculated from registered PRC mass, not a payment receipt.",
                ],
                locale,
              )}
            </span>
          </p>
        )}
      </div>

      <Feedback error={overview.error} />

      {overview.isPending ? (
        <div className="flex justify-center py-10">
          <GrainLoader
            label={text(
              ["Đang tải danh sách phiếu thu mua…", "Loading procurement receipts…"],
              locale,
            )}
          />
        </div>
      ) : rows.length === 0 ? (
        <p className="px-5 pb-8 pt-2 text-center text-xs text-ink-secondary">
          {text(
            [
              "Chưa có phiếu thu mua nào được ghi nhận cho nông hộ.",
              "No procurement receipts recorded for this farmer yet.",
            ],
            locale,
          )}
        </p>
      ) : (
        <div className="overflow-x-auto border-t border-ink-tertiary/15">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-ink-tertiary/15 bg-surface-raised text-[11px] uppercase text-ink-secondary dark:bg-surface-overlay">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">
                  {text(["Mã phiếu", "Receipt"], locale)}
                </th>
                <th className="px-4 py-3 whitespace-nowrap">
                  {text(["Ngày ghi nhận", "Recorded at"], locale)}
                </th>
                <th className="px-4 py-3">
                  {text(["Công ty", "Company"], locale)}
                </th>
                <th className="px-4 py-3">
                  {text(["Thửa – vụ / Giống", "Plot – variety"], locale)}
                </th>
                <th className="px-4 py-3 text-end whitespace-nowrap">
                  {text(["Khối lượng (kg)", "Mass (kg)"], locale)}
                </th>
                <th className="px-4 py-3 text-end whitespace-nowrap">
                  {text(["Giá / kg", "Price / kg"], locale)}
                </th>
                <th className="px-4 py-3 text-end whitespace-nowrap">
                  {text(["Giá trị ghi nhận", "Recorded value"], locale)}
                </th>
                <th className="px-4 py-3 whitespace-nowrap">
                  {text(["Trạng thái tiếp nhận", "Receiving status"], locale)}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-tertiary/10">
              {rows.map(({ receipt, line }) => {
                const statusInfo = receivingStatusMeta(receipt.status, locale);
                return (
                  <tr
                    key={line.id}
                    className="hover:bg-surface-raised/50 dark:hover:bg-surface-overlay/30"
                  >
                    <th
                      scope="row"
                      className="px-4 py-3 font-mono font-bold text-accent-primary whitespace-nowrap"
                    >
                      {receipt.code}
                    </th>
                    <td className="px-4 py-3 font-mono text-[11px] text-ink-secondary whitespace-nowrap">
                      {new Date(receipt.receivedAt).toLocaleString(
                        locale === "vi" ? "vi-VN" : "en-GB",
                      )}
                    </td>
                    <td className="px-4 py-3 text-ink-secondary">
                      {receipt.companyName}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono font-semibold text-ink-primary">
                        {line.plotCode}
                      </span>
                      <span className="block text-[11px] text-ink-secondary">
                        {[line.seasonName, line.riceVariety, `${line.moisturePercent}%`]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-end font-mono font-semibold text-ink-primary whitespace-nowrap">
                      {formatNumber(line.netMassKg, locale)} kg
                    </td>
                    <td className="px-4 py-3 text-end font-mono text-ink-secondary whitespace-nowrap">
                      {line.unitPricePerKg
                        ? `${formatNumber(line.unitPricePerKg, locale)} VND`
                        : text(["Chưa ghi", "Not recorded"], locale)}
                    </td>
                    <td className="px-4 py-3 text-end font-mono font-semibold text-ink-primary whitespace-nowrap">
                      {line.purchaseValueVnd
                        ? `${formatNumber(line.purchaseValueVnd, locale)} VND`
                        : text(["Chưa ghi", "Not recorded"], locale)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge
                        status={statusInfo.badge}
                        label={statusInfo.label}
                        size="sm"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {overview.data && (
        <div className="border-t border-ink-tertiary/15 px-4">
          <RecordPagination
            page={page}
            hasMore={overview.data.hasMore}
            count={overview.data.totalCount}
            onPage={setPage}
            label={text(
              ["Tất cả phiếu thu mua (PRC)", "All procurement receipts (PRC)"],
              locale,
            )}
          />
        </div>
      )}
    </section>
  );
}
