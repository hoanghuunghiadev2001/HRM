// Danh sách mã nhân viên được quyền đặc biệt (dùng chung cho menu và API).
// Muốn đổi người thì sửa ở đây — cả menu lẫn API đều theo danh sách này.

/** Xem / nhập / sửa Bảng lương hệ thống */
export const SALARY_SYSTEM_CODES = ["01375", "00939", "00019", "00016"];

/** Thấy menu Phân quyền xem lương (API vẫn yêu cầu ADMIN) */
export const SALARY_PERMISSION_MENU_CODES = ["01375", "00019"];

/** Xem Báo cáo GSM */
export const GSM_REPORT_CODES = ["01375", "CSKHTBD", "00016", "00019", "CSKHTMP"];

export const canUseSalarySystem = (code?: string | null) =>
  !!code && SALARY_SYSTEM_CODES.includes(code);

export const canViewGsmReport = (code?: string | null) =>
  !!code && GSM_REPORT_CODES.includes(code);
