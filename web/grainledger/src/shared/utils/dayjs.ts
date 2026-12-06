import dayjs from "dayjs";
import "dayjs/locale/vi"; // Hỗ trợ tiếng Việt

dayjs.locale("vi");

// Chuẩn hóa hiển thị cho người dùng (VD: 06/12/2026 14:30)
export const formatDisplayDate = (date: string, formatType = "DD/MM/YYYY") => {
  if (!date) return "";
  return dayjs(date).format(formatType);
};

// Chuẩn hóa dữ liệu trước khi gửi lên API/Backend (Chuẩn ISO YYYY-MM-DD)
export const formatApiDate = (date: string) => {
  if (!date) return null;
  return dayjs(date).format("YYYY-MM-DD");
};
