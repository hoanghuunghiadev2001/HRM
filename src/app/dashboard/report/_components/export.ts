// Xuất báo cáo ra Excel / PDF. Thư viện (exceljs, jspdf, font Roboto ~1.4 MB) chỉ
// được tải khi người dùng bấm nút xuất — không nằm trong gói JS ban đầu của trang.
import type { ReportSummary } from "@/lib/report-summary";
import { LEAVE_LABEL } from "@/lib/leave-shared";

export interface ExportContext {
  data: ReportSummary;
  filterText: string; // mô tả bộ lọc đang áp dụng
  fileBase: string; // tên file không đuôi
}

const fmtDate = (ymd: string) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`;
const pct = (v: number | null) => (v === null ? "—" : `${v}%`);

function kpiRows(d: ReportSummary): [string, string | number][] {
  const k = d.kpi;
  return [
    ["Nhân sự đang làm", k.active],
    ["  • TBD", k.activeTBD],
    ["  • TMP", k.activeTMP],
    ["Ngày làm việc trong kỳ (T2–T7, tính đến hôm nay)", d.range.workingDays],
    ["Ngày công có chấm công / ngày công chuẩn", `${k.presentDays} / ${k.expectedDays}`],
    ["Tỷ lệ chấm công", pct(k.attendanceRate)],
    ["Lượt đi muộn (sau 08:00)", k.late],
    ["Tỷ lệ đi muộn", pct(k.lateRate)],
    ["Lượt về sớm (trước 17:00)", k.early],
    ["Lượt thiếu giờ ra", k.noCheckout],
    ["Đơn nghỉ phép (không tính đơn đã rút)", k.leave.total],
    ["  • Đã duyệt", k.leave.approved],
    ["  • Chờ duyệt", k.leave.pending],
    ["  • Từ chối", k.leave.rejected],
    ["Đơn đã rút", k.leave.revoked],
    ["Giờ nghỉ đã duyệt", k.leave.approvedHours],
  ];
}

const EMP_HEAD = [
  "Mã NV",
  "Họ tên",
  "Phòng ban",
  "Thương hiệu",
  "Ngày công",
  "Đi muộn",
  "Về sớm",
  "Thiếu giờ ra",
  "Đơn nghỉ",
  "Giờ nghỉ đã duyệt",
  "Đơn chờ duyệt",
  "Trạng thái",
];

const empRow = (e: ReportSummary["employees"][number]) => [
  e.code,
  e.name,
  e.department ?? "",
  e.brand ?? "",
  e.workDays,
  e.late,
  e.early,
  e.noCheckout,
  e.leaveRequests,
  e.leaveApprovedHours,
  e.leavePending,
  e.isActive ? "Đang làm" : "Đã nghỉ",
];

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportReportExcel({ data, filterText, fileBase }: ExportContext) {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = "HRM";
  wb.created = new Date();

  const header = (ws: import("exceljs").Worksheet, title: string) => {
    ws.addRow([title]).font = { bold: true, size: 14 };
    ws.addRow([`Kỳ: ${fmtDate(data.range.from)} – ${fmtDate(data.range.to)} · ${filterText}`]).font = {
      italic: true,
      color: { argb: "FF64748B" },
    };
    ws.addRow([]);
  };
  const table = (ws: import("exceljs").Worksheet, head: string[], rows: (string | number)[][]) => {
    const h = ws.addRow(head);
    h.font = { bold: true, color: { argb: "FFFFFFFF" } };
    h.eachCell((c) => {
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFF511A" } };
      c.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    });
    rows.forEach((r) => ws.addRow(r));
    ws.views = [{ state: "frozen", ySplit: h.number }];
  };

  const s1 = wb.addWorksheet("Tổng quan");
  header(s1, "BÁO CÁO NHÂN SỰ – TỔNG QUAN");
  table(s1, ["Chỉ tiêu", "Giá trị"], kpiRows(data));
  s1.getColumn(1).width = 52;
  s1.getColumn(2).width = 18;

  const s2 = wb.addWorksheet("Chấm công");
  header(s2, data.trend.granularity === "day" ? "CHẤM CÔNG THEO NGÀY" : "CHẤM CÔNG THEO THÁNG");
  table(
    s2,
    ["Kỳ", "Có chấm công", "Đúng giờ", "Đi muộn", "Về sớm", "Thiếu giờ ra", "Tỷ lệ chấm công (%)"],
    data.trend.points.map((p) => [p.label, p.present, p.onTime, p.late, p.early, p.noCheckout, p.rate ?? ""]),
  );
  [14, 14, 12, 12, 12, 14, 20].forEach((w, i) => (s2.getColumn(i + 1).width = w));

  const s3 = wb.addWorksheet("Nghỉ phép theo loại");
  header(s3, "NGHỈ PHÉP THEO LOẠI");
  table(
    s3,
    ["Loại phép", "Giờ đã duyệt", "Đơn đã duyệt", "Đơn chờ duyệt"],
    data.leaveByType.map((t) => [LEAVE_LABEL[t.type] ?? t.type, t.approvedHours, t.approvedRequests, t.pendingRequests]),
  );
  [22, 16, 16, 16].forEach((w, i) => (s3.getColumn(i + 1).width = w));

  const s4 = wb.addWorksheet("Nhân sự theo phòng ban");
  header(s4, "NHÂN SỰ ĐANG LÀM THEO PHÒNG BAN");
  table(
    s4,
    ["Phòng ban", "TBD", "TMP", "Tổng"],
    data.headcount.map((h) => [h.department, h.TBD, h.TMP, h.total]),
  );
  [36, 10, 10, 10].forEach((w, i) => (s4.getColumn(i + 1).width = w));

  const s5 = wb.addWorksheet("Chi tiết nhân viên");
  header(s5, "CHI TIẾT THEO NHÂN VIÊN");
  table(s5, EMP_HEAD, data.employees.map(empRow));
  [10, 26, 28, 12, 11, 10, 10, 12, 10, 16, 13, 11].forEach((w, i) => (s5.getColumn(i + 1).width = w));
  s5.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: EMP_HEAD.length } };

  const buf = await wb.xlsx.writeBuffer();
  download(
    new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    `${fileBase}.xlsx`,
  );
}

export async function exportReportPdf({ data, filterText, fileBase }: ExportContext) {
  const [{ default: jsPDF }, { default: autoTable }, fonts] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    import("@/lib/var"),
  ]);
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  doc.addFileToVFS("Roboto-Regular.ttf", fonts.ROBOTO_REGULAR_B64);
  doc.addFont("Roboto-Regular.ttf", "Roboto", "normal");
  doc.addFileToVFS("Roboto-Bold.ttf", fonts.ROBOTO_BOLD_B64);
  doc.addFont("Roboto-Bold.ttf", "Roboto", "bold");

  const W = doc.internal.pageSize.getWidth();
  doc.setFont("Roboto", "bold");
  doc.setFontSize(16);
  doc.text("BÁO CÁO NHÂN SỰ", W / 2, 14, { align: "center" });
  doc.setFont("Roboto", "normal");
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(
    `Kỳ: ${fmtDate(data.range.from)} – ${fmtDate(data.range.to)} · ${filterText} · Xuất lúc ${new Date().toLocaleString("vi-VN")}`,
    W / 2,
    20,
    { align: "center" },
  );
  doc.setTextColor(0);

  const base = {
    styles: { font: "Roboto", fontSize: 8.5, cellPadding: 1.6 },
    headStyles: { font: "Roboto", fontStyle: "bold" as const, fillColor: [255, 81, 26] as [number, number, number], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] as [number, number, number] },
    margin: { left: 10, right: 10 },
  };

  const kpi = kpiRows(data);
  const half = Math.ceil(kpi.length / 2);
  autoTable(doc, {
    ...base,
    startY: 26,
    head: [["Chỉ tiêu", "Giá trị", "Chỉ tiêu", "Giá trị"]],
    body: kpi.slice(0, half).map((r, i) => [r[0], String(r[1]), kpi[half + i]?.[0] ?? "", String(kpi[half + i]?.[1] ?? "")]),
    columnStyles: { 1: { halign: "right" }, 3: { halign: "right" } },
  });

  const last = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

  autoTable(doc, {
    ...base,
    startY: last() + 6,
    head: [["Loại phép", "Giờ đã duyệt", "Đơn đã duyệt", "Đơn chờ duyệt"]],
    body: data.leaveByType.map((t) => [LEAVE_LABEL[t.type] ?? t.type, t.approvedHours, t.approvedRequests, t.pendingRequests]),
    columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } },
    tableWidth: 140,
  });

  autoTable(doc, {
    ...base,
    startY: last() + 6,
    head: [EMP_HEAD],
    body: data.employees.map(empRow),
    columnStyles: Object.fromEntries([4, 5, 6, 7, 8, 9, 10].map((i) => [i, { halign: "right" as const }])),
  });

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(140);
    doc.text(`Trang ${i}/${pages}`, W - 10, doc.internal.pageSize.getHeight() - 6, { align: "right" });
  }
  doc.save(`${fileBase}.pdf`);
}
