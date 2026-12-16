/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { sendEmail } from "./mail";

// ─────────────────────────────────────────────────────────────────────────────
// Khung email dùng chung — responsive (điện thoại / máy tính).
// Dùng bảng (table) + style inline vì Gmail/Outlook không hỗ trợ flex/grid;
// @media trong <style> để xếp nút + dòng thông tin theo chiều dọc trên mobile.
// Không đính kèm / không gửi link file ra ngoài: người nhận xem file trong HRM.
// ─────────────────────────────────────────────────────────────────────────────

const FONT =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/** Thoát ký tự HTML cho dữ liệu người dùng nhập */
const esc = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );

/** Văn bản nhiều dòng (giữ xuống dòng) */
const text = (v: unknown) => esc(v).replace(/\r?\n/g, "<br/>");

/**
 * Mô tả / lý do có thể rất dài → chỉ hiện phần đầu (tối đa `maxChars` ký tự,
 * `maxLines` dòng) để nút Duyệt / Từ chối không bị đẩy xuống quá xa.
 * Nội dung đầy đủ xem trong HRM.
 */
function clipText(v: unknown, maxChars = 300, maxLines = 5) {
  const raw = String(v ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n") // gộp nhiều dòng trống
    .trim();
  let s = raw;
  const lines = s.split("\n");
  if (lines.length > maxLines) s = lines.slice(0, maxLines).join("\n");
  if (s.length > maxChars) {
    s = s.slice(0, maxChars);
    const cut = s.lastIndexOf(" ");
    if (cut > maxChars * 0.7) s = s.slice(0, cut); // không cắt giữa chữ
  }
  if (s.length >= raw.length) return text(raw);
  return `${text(s.trimEnd())}… <span style="color:#6b7280;font-weight:400;font-style:italic;">(đã rút gọn — xem đầy đủ trong HRM)</span>`;
}

const descOf = (p: any) =>
  p?.description ? clipText(p.description) : "Không có mô tả";

/** Tiêu đề quá dài trên header thì rút gọn */
const shortTitle = (t: unknown, max = 140) => {
  const s = String(t ?? "");
  return esc(s.length > max ? `${s.slice(0, max).trimEnd()}…` : s);
};

const detailUrl = (id: number | string) =>
  `${process.env.detailUrlRequest}/proposal/my-proposals/${id}`;

const fmtDate = (d: any) =>
  new Date(d ?? Date.now()).toLocaleDateString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
  });

const fmtDateTime = (d: any) =>
  d
    ? new Date(d).toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
    : "---";

function layout({
  accent,
  heading,
  subheading,
  body,
}: {
  accent: string;
  heading: string;
  subheading?: string;
  body: string;
}) {
  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="x-apple-disable-message-reformatting" />
<style>
  a { color: inherit; }
  @media only screen and (max-width: 620px) {
    .hrm-wrap { padding: 12px 8px !important; }
    .hrm-head { padding: 18px 16px !important; }
    .hrm-body { padding: 20px 16px !important; }
    .hrm-foot { padding: 16px !important; }
    .hrm-h1 { font-size: 18px !important; }
    .hrm-btn { display: block !important; width: 100% !important; box-sizing: border-box !important; margin: 0 0 10px 0 !important; }
    .hrm-info td { display: block !important; width: 100% !important; box-sizing: border-box !important; }
    .hrm-info td.hrm-lbl { padding: 10px 12px 0 !important; }
    .hrm-info td.hrm-val { padding: 2px 12px 10px !important; border-top: 0 !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:#f0f2f5;-webkit-text-size-adjust:100%;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f0f2f5;">
  <tr>
    <td class="hrm-wrap" align="center" style="padding:24px 12px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
        style="max-width:600px;width:100%;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;border-collapse:separate;overflow:hidden;">
        <tr>
          <td class="hrm-head" style="background:${accent};padding:22px 28px;font-family:${FONT};">
            <p style="margin:0 0 4px;font-size:12px;letter-spacing:.6px;text-transform:uppercase;color:rgba(255,255,255,.85);">Hệ thống HRM</p>
            <h1 class="hrm-h1" style="margin:0;font-size:20px;line-height:1.35;font-weight:700;color:#ffffff;">${heading}</h1>
            ${
              subheading
                ? `<p style="margin:6px 0 0;font-size:14px;line-height:1.5;color:rgba(255,255,255,.9);word-break:break-word;">${subheading}</p>`
                : ""
            }
          </td>
        </tr>
        <tr>
          <td class="hrm-body" style="padding:28px;font-family:${FONT};font-size:15px;line-height:1.6;color:#1f2937;word-break:break-word;overflow-wrap:anywhere;">
            ${body}
          </td>
        </tr>
        <tr>
          <td class="hrm-foot" style="padding:18px 28px;background:#f8f9fa;border-top:1px solid #eeeeee;text-align:center;font-family:${FONT};">
            <p style="margin:0;font-size:12px;line-height:1.5;color:#888888;">Email này được gửi tự động từ hệ thống HRM. Vui lòng không trả lời email này.</p>
            <p style="margin:6px 0 0;font-size:12px;line-height:1.5;color:#888888;">© ${new Date().getFullYear()} Công ty cổ phần Toyota Bình Dương.</p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

const para = (html: string) =>
  `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#1f2937;">${html}</p>`;

/** Bảng thông tin nhãn – giá trị (trên mobile tự xếp dọc) */
function infoTable(rows: [string, string][], accent?: string, title?: string) {
  const body = rows
    .map(
      ([label, value], i) => `
      <tr>
        <td class="hrm-lbl" style="padding:9px 12px;width:36%;vertical-align:top;font-size:13px;color:#6b7280;${i ? "border-top:1px solid #eef0f2;" : ""}">${label}</td>
        <td class="hrm-val" style="padding:9px 12px;vertical-align:top;font-size:14px;color:#111827;font-weight:500;${i ? "border-top:1px solid #eef0f2;" : ""}">${value}</td>
      </tr>`,
    )
    .join("");
  return `
  <div style="margin:16px 0;">
    ${
      title
        ? `<p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:.5px;text-transform:uppercase;color:#6b7280;">${title}</p>`
        : ""
    }
    <table role="presentation" class="hrm-info" width="100%" cellpadding="0" cellspacing="0" border="0"
      style="width:100%;background:#f8f9fa;border:1px solid #e9ecef;${accent ? `border-left:4px solid ${accent};` : ""}border-radius:8px;border-collapse:separate;">
      ${body}
    </table>
  </div>`;
}

/** Hộp thông báo màu */
const notice = (bg: string, border: string, color: string, html: string) => `
  <div style="background:${bg};border:1px solid ${border};border-radius:8px;padding:14px 16px;margin:16px 0;color:${color};font-size:14px;line-height:1.6;">
    ${html}
  </div>`;

/** Hàng nút — máy tính nằm ngang, điện thoại xếp dọc full width */
function buttons(list: { href: string; label: string; color: string }[]) {
  return `
  <div style="text-align:center;margin:24px 0 8px;">
    ${list
      .map(
        (b) =>
          `<a class="hrm-btn" href="${b.href}" target="_blank"
             style="display:inline-block;background:${b.color};color:#ffffff;text-decoration:none;font-family:${FONT};font-size:15px;font-weight:700;line-height:1.2;padding:13px 26px;margin:4px 6px;border-radius:8px;text-align:center;">${b.label}</a>`,
      )
      .join("")}
  </div>`;
}

/** Link "xem chi tiết" phụ (dạng nút viền) */
const detailButton = (id: number | string, label: string, color: string) => `
  <div style="text-align:center;margin:8px 0 0;">
    <a class="hrm-btn" href="${detailUrl(id)}" target="_blank"
       style="display:inline-block;background:#ffffff;color:${color};border:1.5px solid ${color};text-decoration:none;font-family:${FONT};font-size:14px;font-weight:600;line-height:1.2;padding:11px 24px;margin:4px 6px;border-radius:8px;text-align:center;">${label}</a>
  </div>`;

const emailOf = (e: any) =>
  e?.contactInfo?.email || `${e?.employeeCode}@company.com`;

/**
 * Thông tin chuyến xe cho đề xuất xe nội bộ (VEHICLE) / GSM (VEHICLE_GRAB).
 * Trả null nếu không phải đề xuất xe. Dùng cho email ký / duyệt / nhắc nhở
 * để mọi người trong luồng đều thấy xe, giờ đi – về, lộ trình, chi phí.
 */
function vehicleInfo(proposal: any) {
  if (proposal?.proposalType !== "VEHICLE" && proposal?.proposalType !== "VEHICLE_GRAB")
    return null;
  const isInternal = proposal.proposalType === "VEHICLE";
  const isGrabCustomer =
    proposal.proposalType === "VEHICLE_GRAB" &&
    proposal.grabSubType === "CUSTOMER";
  const isGrabPersonal =
    proposal.proposalType === "VEHICLE_GRAB" &&
    proposal.grabSubType === "PERSONAL";

  // ── Cấu hình header theo loại ──────────────────────────────────────────────
  const config = isInternal
    ? {
        color: "#7950f2",
        icon: "🚗",
        title: "Điều xe nội bộ",
        subjectPrefix: "Điều xe nội bộ",
      }
    : isGrabCustomer
      ? {
          color: "#f59f00",
          icon: "🛺",
          title: "Đặt xe GSM — Khách hàng",
          subjectPrefix: `GSM Khách hàng${proposal.isException ? " – Ngoại lệ" : ""}`,
        }
      : {
          color: "#1971c2",
          icon: "🚕",
          title: "Đặt xe GSM — Cá nhân",
          subjectPrefix: "GSM Cá nhân",
        };

  // ── Helper: format tiền VND ────────────────────────────────────────────────
  const vnd = (v: any) =>
    v
      ? new Intl.NumberFormat("vi-VN", {
          style: "currency",
          currency: "VND",
        }).format(Number(v))
      : "---";

  const route = `<span style="color:${config.color};font-weight:600;">${esc(proposal.pickupPlace || "---")}</span> → <span style="color:${config.color};font-weight:600;">${esc(proposal.dropoffPlace || "---")}</span>`;

  // ── Nội dung bảng theo từng loại ───────────────────────────────────────────
  const roPercent =
    proposal.roAmount &&
    proposal.vehicleAmount &&
    Number(proposal.roAmount) > 0
      ? (Number(proposal.vehicleAmount) / Number(proposal.roAmount)) * 100
      : null;

  const card = (title: string, rows: [string, string][]) =>
    infoTable(rows, config.color, title);

  const tableContent = isInternal
    ? card("Thông tin chuyến xe", [
        ["Người đề xuất", esc(proposal.proposer?.name || "---")],
        ...(proposal.testDrive
          ? ([["Mục đích", `<b style="color:#7c3aed">Xe lái thử</b>`]] as [string, string][])
          : []),
        ["Lộ trình", route],
        ...((proposal.vehicleBookings?.length
          ? [
              [
                "Xe và khung giờ",
                proposal.vehicleBookings
                  .map(
                    (b: any) =>
                      `${esc(b.vehicle?.name || "Xe")}${b.vehicle?.plateNumber ? ` (${esc(b.vehicle.plateNumber)})` : ""}: ${fmtDateTime(b.startAt)} → ${fmtDateTime(b.endAt)}`,
                  )
                  .join("<br/>"),
              ],
            ]
          : [
              [
                "Phương tiện",
                proposal.vehicle?.name
                  ? esc(proposal.vehicle.name)
                  : "<em style='color:#aaa'>Đang chờ điều phối</em>",
              ],
              ["Thời gian đi", fmtDateTime(proposal.startAt)],
              ["Thời gian về", fmtDateTime(proposal.endAt)],
            ]) as [string, string][]),
      ])
    : isGrabCustomer
      ? card("Thông tin khách hàng & RO", [
          ["Người đề xuất", esc(proposal.proposer?.name || "---")],
          ["Khách hàng", esc(proposal.customerName || "---")],
          ["Số RO", esc(proposal.roNumber || "---")],
        ]) +
        card("Thông tin chuyến đi", [
          ["Lộ trình", route],
          [
            "Số KM ước tính",
            proposal.vehicleKm ? `${esc(proposal.vehicleKm)} km` : "---",
          ],
          ["Tiền xe ước tính", vnd(proposal.vehicleAmount)],
        ]) +
        card("Tài chính", [
          ["Giá trị RO", vnd(proposal.roAmount)],
          [
            "Tỷ lệ tiền xe / RO",
            roPercent !== null
              ? `<span style="color:${roPercent > 5 ? "#c92a2a" : "#2b8a3e"};font-weight:600;">${roPercent.toFixed(2)}%${roPercent > 5 ? " ⚠ Ngoại lệ" : ""}</span>`
              : "---",
          ],
        ])
      : /* isGrabPersonal */
        card("Thông tin chuyến đi", [
          ["Người đề xuất", esc(proposal.proposer?.name || "---")],
          ["Lộ trình", route],
          [
            "Số KM ước tính",
            proposal.vehicleKm ? `${esc(proposal.vehicleKm)} km` : "---",
          ],
          ["Tiền ước tính", vnd(proposal.vehicleAmount)],
        ]);

  // ── Banner ngoại lệ (chỉ GSM khách hàng) ──────────────────────────────────
  const exceptionBanner =
    isGrabCustomer && proposal.isException
      ? notice(
          "#fff3cd",
          "#ffd43b",
          "#856404",
          "⚠ <strong>Trường hợp ngoại lệ</strong> — Chi phí xe vượt ngưỡng 5% giá trị RO. Yêu cầu thêm bước phê duyệt cấp cao.",
        )
      : "";

  // ── Ghi chú (chỉ xe nội bộ & GSM cá nhân) ────────────────────────────────
  const noteBlock =
    !isGrabCustomer && proposal.description
      ? notice(
          isInternal ? "#f5f3ff" : "#e7f5ff",
          isInternal ? "#e5dbff" : "#d0ebff",
          isInternal ? "#5f4dd0" : "#1864ab",
          `<strong>Ghi chú:</strong> ${clipText(proposal.description, 200, 4)}`,
        )
      : "";

  return {
    config,
    html: tableContent + exceptionBanner + noteBlock,
  };
}

export class EmailService {
  static async sendSignatureRequest(employee: any, proposal: any) {
    console.log(
      `[EmailService] Sending signature request to ${emailOf(employee)} for proposal ${proposal.title}`,
    );
    const v = vehicleInfo(proposal);
    const accent = v?.config.color ?? "#0d6efd";
    const remind = proposal.isReminder ? "🔔 Nhắc nhở: " : "";
    const html = layout({
      accent,
      heading: `${remind}Yêu cầu đồng ý ${v ? `— ${v.config.icon} ${v.config.title}` : "đề xuất"}`,
      subheading: shortTitle(proposal.title),
      body:
        para(`Xin chào <strong>${esc(employee.name)}</strong>,`) +
        para(
          `Bạn được yêu cầu đồng ý cho đề xuất <strong style="color:${accent};">${esc(proposal.title)}</strong>.`,
        ) +
        (v
          ? v.html
          : infoTable([
              ["Mô tả", descOf(proposal)],
              ["Người đề xuất", esc(proposal.proposer?.name)],
              ["Ngày tạo", fmtDate(proposal.createdAt)],
            ])) +
        para("Vui lòng xem chi tiết và đưa ra quyết định.") +
        buttons([
          { href: proposal.approveLink, label: "✅ Đồng ý", color: "#198754" },
          { href: proposal.rejectLink, label: "❌ Từ chối", color: "#dc3545" },
        ]) +
        detailButton(proposal.id, "Xem đề xuất", accent),
    });

    return sendEmail({
      to: [emailOf(employee)],
      subject: `${proposal.isReminder ? "[Nhắc nhở] " : ""}Yêu cầu đồng ý ${v ? `[${v.config.subjectPrefix}]` : "đề xuất:"} ${proposal.title}`,
      html,
    });
  }

  static async sendApprovalRequest(employee: any, proposal: any) {
    const v = vehicleInfo(proposal);
    const accent = v?.config.color ?? "#198754";
    const remind = proposal.isReminder ? "🔔 Nhắc nhở: " : "";
    const html = layout({
      accent,
      heading: `${remind}Yêu cầu phê duyệt ${v ? `— ${v.config.icon} ${v.config.title}` : "đề xuất"}`,
      subheading: shortTitle(proposal.title),
      body:
        para(`Xin chào <strong>${esc(employee.name)}</strong>,`) +
        para(
          `Đề xuất <strong style="color:${accent};">${esc(proposal.title)}</strong> đã được tất cả người liên quan đồng ý. Bây giờ cần sự phê duyệt của bạn.`,
        ) +
        (v
          ? v.html
          : infoTable([
              ["Mô tả", descOf(proposal)],
              ["Người đề xuất", esc(proposal.proposer?.name)],
              ["Ngày tạo", fmtDate(proposal.createdAt)],
            ])) +
        notice(
          "#d1e7dd",
          "#badbcc",
          "#0f5132",
          "<strong>✅ Tất cả người đồng ý đã xác nhận.</strong> Đang chờ phê duyệt từ bạn.",
        ) +
        buttons([
          { href: proposal.approveLink, label: "✅ Duyệt", color: "#198754" },
          { href: proposal.rejectLink, label: "❌ Từ chối", color: "#dc3545" },
        ]) +
        detailButton(proposal.id, "Xem chi tiết", accent),
    });

    return sendEmail({
      to: [emailOf(employee)],
      subject: `${proposal.isReminder ? "[Nhắc nhở] " : ""}Yêu cầu phê duyệt ${v ? `[${v.config.subjectPrefix}]` : "đề xuất:"} ${proposal.title}`,
      html,
    });
  }

  static async sendStatusUpdate(
    employee: any,
    proposal: any,
    status: string,
    reason?: string,
  ) {
    const statusConfig = {
      approved: {
        text: "đã được phê duyệt",
        color: "#198754",
        icon: "✅",
        bgColor: "#d1e7dd",
        borderColor: "#badbcc",
        textColor: "#0f5132",
      },
      rejected: {
        text: "đã bị từ chối",
        color: "#dc3545",
        icon: "❌",
        bgColor: "#f8d7da",
        borderColor: "#f5c2c7",
        textColor: "#842029",
      },
    };
    const config =
      statusConfig[status as keyof typeof statusConfig] ||
      statusConfig.approved;

    console.log(
      `[EmailService] Sending status update to ${emailOf(employee)} for proposal ${proposal.title}. Status: ${status}`,
    );

    const html = layout({
      accent: config.color,
      heading: "Cập nhật trạng thái đề xuất",
      subheading: shortTitle(proposal.title),
      body:
        para(`Xin chào <strong>${esc(employee.name)}</strong>,`) +
        notice(
          config.bgColor,
          config.borderColor,
          config.textColor,
          `<strong>${config.icon} Đề xuất "${esc(proposal.title)}" ${config.text}.</strong>${
            status === "rejected" && reason
              ? `<br/><span style="font-size:14px;"><strong>Lý do từ chối:</strong> ${clipText(reason, 300, 5)}</span>`
              : ""
          }`,
        ) +
        infoTable([
          ["Mô tả", descOf(proposal)],
          ["Người đề xuất", esc(proposal.proposer?.name)],
          ["Ngày cập nhật", fmtDate(new Date())],
        ]) +
        buttons([
          { href: detailUrl(proposal.id), label: "Xem chi tiết", color: config.color },
        ]),
    });

    return sendEmail({
      to: [emailOf(employee)],
      subject: `Cập nhật trạng thái đề xuất: ${proposal.title}`,
      html,
    });
  }

  static async sendProposalCreatedConfirmation(employee: any, proposal: any) {
    console.log(
      `[EmailService] Sending proposal created confirmation to ${emailOf(employee)} for proposal ${proposal.title}`,
    );
    const accent = "#0d6efd";
    const html = layout({
      accent,
      heading: "Đề xuất đã được tạo thành công",
      subheading: shortTitle(proposal.title),
      body:
        para(`Xin chào <strong>${esc(employee.name)}</strong>,`) +
        para(
          `Đề xuất <strong style="color:${accent};">${esc(proposal.title)}</strong> của bạn đã được tạo thành công.`,
        ) +
        infoTable([
          ["Tên đề xuất", esc(proposal.name)],
          ["Tiêu đề", esc(proposal.title)],
          ["Mô tả", descOf(proposal)],
          ["Ngày tạo", fmtDate(proposal.createdAt)],
          ["Trạng thái", "Đang chờ đồng ý"],
        ]) +
        notice(
          "#cff4fc",
          "#b6effb",
          "#055160",
          "📧 Email đã được gửi đến tất cả người cần đồng ý. Bạn sẽ nhận được thông báo khi có cập nhật.",
        ) +
        buttons([
          { href: detailUrl(proposal.id), label: "Theo dõi đề xuất", color: accent },
        ]),
    });

    return sendEmail({
      to: [emailOf(employee)],
      subject: `Đề xuất đã được tạo thành công: ${proposal.title}`,
      html,
    });
  }

  static async sendSignatureUpdateNotification(
    proposer: any,
    proposal: any,
    signer: any,
    action: string,
  ) {
    const actionConfig = {
      approved: { text: "đã đồng ý", color: "#198754", icon: "✅" },
      rejected: { text: "đã từ chối", color: "#dc3545", icon: "❌" },
    };
    const config =
      actionConfig[action as keyof typeof actionConfig] ||
      actionConfig.approved;
    console.log(
      `[EmailService] Sending signature update notification to ${emailOf(proposer)} for proposal ${proposal.title}. Signer: ${signer.name}, Action: ${action}`,
    );

    const html = layout({
      accent: config.color,
      heading: "Cập nhật đề xuất",
      subheading: shortTitle(proposal.title),
      body:
        para(`Xin chào <strong>${esc(proposer.name)}</strong>,`) +
        notice(
          "#f8f9fa",
          "#e9ecef",
          config.color,
          `<strong>${config.icon} ${esc(signer.name)}</strong> ${config.text} đề xuất <strong>${esc(proposal.title)}</strong>`,
        ) +
        buttons([
          { href: detailUrl(proposal.id), label: "Xem chi tiết đề xuất", color: "#0d6efd" },
        ]),
    });

    return sendEmail({
      to: [emailOf(proposer)],
      subject: `Cập nhật đề xuất: ${signer.name} ${config.text}`,
      html,
    });
  }

  static async sendProposalRejectedBySigner(
    proposer: any,
    proposal: any,
    signer: any,
    reason: string,
  ) {
    const accent = "#dc3545";
    const html = layout({
      accent,
      heading: "Đề xuất bị từ chối",
      subheading: shortTitle(proposal.title),
      body:
        para(`Xin chào <strong>${esc(proposer.name)}</strong>,`) +
        para(
          `Đề xuất <strong style="color:${accent};">"${esc(proposal.title)}"</strong> của bạn đã bị từ chối.`,
        ) +
        notice(
          "#f8d7da",
          "#f5c2c7",
          "#842029",
          `<strong>❌ Trạng thái:</strong> Đề xuất đã bị từ chối và không tiếp tục được phê duyệt.${
            reason
              ? `<br/><strong>Lý do từ chối:</strong> ${clipText(reason, 300, 5)}`
              : ""
          }`,
        ) +
        (proposal.description
          ? infoTable([["Mô tả đề xuất", clipText(proposal.description)]])
          : "") +
        buttons([
          { href: detailUrl(proposal.id), label: "🔍 Xem chi tiết đề xuất", color: accent },
        ]),
    });

    return sendEmail({
      to: [emailOf(proposer)],
      subject: `❌ Đề xuất "${proposal.title}" bị từ chối.`,
      html,
    });
  }

  /**
   * Thông báo đề xuất đã bị rút (kể cả rút đề xuất xe đã duyệt).
   * `to`: email người liên quan; `actorName`: người rút.
   */
  static async sendProposalCancelled({
    to,
    proposal,
    actorName,
    reason,
    wasApproved,
    onBehalf,
  }: {
    to: string[];
    proposal: any;
    actorName: string;
    reason: string | null;
    wasApproved: boolean;
    onBehalf: boolean; // người rút không phải người đề xuất
  }) {
    const v = vehicleInfo(proposal);
    const kind = v ? v.config.title : "Đề xuất";
    const title = proposal.title || proposal.name || `#${proposal.id}`;
    const accent = "#dc3545";

    const html = layout({
      accent,
      heading: wasApproved ? `Đã rút ${kind.toLowerCase()} đã duyệt` : `${kind} đã được rút`,
      subheading: shortTitle(title),
      body:
        para(
          `<strong>${esc(actorName)}</strong> đã rút ${esc(kind.toLowerCase())} <strong>"${esc(title)}"</strong>${
            onBehalf ? ` của <strong>${esc(proposal.proposer?.name)}</strong>` : ""
          }.`,
        ) +
        notice(
          "#f8d7da",
          "#f5c2c7",
          "#842029",
          (wasApproved
            ? `<strong>Đề xuất này đã được duyệt trước đó nhưng nay KHÔNG CÒN HIỆU LỰC.</strong>${
                v ? " Chuyến xe / đặt xe đã bị hủy, lịch xe đã giữ được giải phóng." : ""
              }`
            : "<strong>Anh/Chị không cần ký / duyệt đề xuất này nữa.</strong> Các link duyệt trong email trước đó không còn tác dụng.") +
            (reason ? `<br/><strong>Lý do:</strong> ${clipText(reason, 500, 8)}` : ""),
        ) +
        (v ? v.html : "") +
        buttons([
          { href: detailUrl(proposal.id), label: "Xem đề xuất", color: accent },
        ]),
    });

    return sendEmail({
      to,
      subject: `${wasApproved ? "[ĐÃ HỦY] " : ""}${kind} "${title}" đã được rút`,
      push: {
        title: `${actorName} đã rút ${kind.toLowerCase()}${wasApproved ? " (đã duyệt)" : ""}`,
        body: `"${title}"${reason ? ` · Lý do: ${reason.replace(/[.\s]+$/, "")}` : ""}${
          wasApproved ? ". Đề xuất không còn hiệu lực." : ". Không cần ký / duyệt nữa."
        }`.slice(0, 500),
        link: `/dashboard/proposal/my-proposals/${proposal.id}`,
      },
      html,
    });
  }

  static async sendVehicleRequest(employee: any, proposal: any) {
    const v = vehicleInfo(proposal)!;
    const { config } = v;
    const html = layout({
      accent: config.color,
      heading: `${config.icon} ${config.title}`,
      subheading: shortTitle(proposal.title),
      body:
        para(`Chào <strong>${esc(employee.name)}</strong>,`) +
        para(
          `<span style="color:#4b5563;">Có một yêu cầu mới đang chờ bạn phê duyệt.</span>`,
        ) +
        v.html +
        buttons([
          { href: proposal.approveLink, label: "✓ Phê duyệt", color: "#2b8a3e" },
          { href: proposal.rejectLink, label: "✗ Từ chối", color: "#c92a2a" },
        ]) +
        detailButton(proposal.id, "Xem chi tiết yêu cầu", config.color),
    });

    return sendEmail({
      to: [employee.contactInfo?.email],
      subject: `[${config.subjectPrefix}] ${proposal.title}`,
      html,
    });
  }

  // Helper function để tạo dòng bảng đẹp hơn
  private static renderRow(label: string, value: string) {
    return `<tr>
      <td style="padding: 6px 0; color: #888; width: 120px; vertical-align: top;">${label}:</td>
      <td style="padding: 6px 0; color: #333; font-weight: 500;">${value}</td>
    </tr>`;
  }
}
