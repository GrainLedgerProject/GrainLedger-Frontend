import type { useWorkflowText } from "@/shared/ui/useWorkflowText";
const names: Record<string, [string, string]> = {
  NONE: ["Chưa hẹn", "No appointment"],
  PROPOSED: ["Chờ nông hộ phản hồi", "Awaiting farmer response"],
  COUNTERED: ["Chờ bên thu mua phản hồi", "Awaiting purchasing response"],
  CONFIRMED: ["Đã chốt lịch", "Confirmed"],
  CANCELLED: ["Đã hủy", "Cancelled"],
  LEGACY: ["Lịch cũ chưa xác nhận", "Legacy date, unconfirmed"],
};
export function scheduleLabel(
  status: string,
  text: ReturnType<typeof useWorkflowText>,
) {
  const pair = names[status];
  return pair ? text(...pair) : status;
}
